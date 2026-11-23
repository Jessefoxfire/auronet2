/* A durable encrypted outbox keeps email failures separate from membership changes. */
export function createNotifications({encrypt,decrypt}){
 const site='https://auronet2-private.vercel.app',emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
 const clean=value=>String(value||'').replace(/[\r\n]/g,' ').trim();
 function bridge(env){return env.NOTIFICATION_EMAIL_BRIDGE_URL==='https://auronet2-private.vercel.app/api/notification-email'&&typeof env.EVENT_AI_BRIDGE_SECRET==='string'&&env.EVENT_AI_BRIDGE_SECRET.length===64;}
 function configured(env){return (bridge(env)||typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.length>15)&&emailPattern.test(env.NOTIFICATION_FROM_EMAIL||'')&&emailPattern.test(env.APPLICATION_NOTIFY_EMAIL||'')&&(!env.NOTIFICATION_REPLY_TO_EMAIL||emailPattern.test(env.NOTIFICATION_REPLY_TO_EMAIL));}
 function message(env,kind,member){
  if(kind==='received')return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[env.APPLICATION_NOTIFY_EMAIL],reply_to:member.email,subject:'Auronet2: new application from '+clean(member.name),text:`A new application to join Auronet2 has been received.\n\nName: ${member.name}\nEmail: ${member.email}\nCommunity: ${member.community||'Not supplied'}\nCountry: ${member.country||'Not supplied'}\nCommunity status: ${member.community_status||'Not supplied'}\n\nReview the application: ${site}/moderation/\n\nPlease sign in with your administrator or moderator account to review it.`};
  return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[member.email],reply_to:env.NOTIFICATION_REPLY_TO_EMAIL||env.NOTIFICATION_FROM_EMAIL,subject:'Your Auronet2 registration has been approved',text:`Hi ${clean(member.name)||'there'},\n\nYour registration on Auronet2 has been approved. Welcome to the community!\n\nYou can now sign in using the email address and password you registered with:\n${site}/sign-in/\n\nSee you on Auronet2!\nThe Auronet2 team`};
 }
 async function enqueue(env,kind,member){
  if(!['received','approved'].includes(kind)||!member?.id||!emailPattern.test(member.email))return null;
  const id=`mail:${kind}:${member.id}:${kind==='received'?'application':member.version}`,now=Date.now(),payload=await encrypt(env,{kind,member},id);
  const value={kind,memberId:member.id,state:'Queued',attempts:0,nextAt:0,leaseUntil:0,createdAt:now,updatedAt:now,payload};
  await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind(id,JSON.stringify(value)).run();return id;
 }
 async function deliver(env,id,force=false){
  if(!configured(env))return {state:'Needs setup'};
  const now=Date.now(),claimed=await env.DB.prepare("UPDATE auronet_settings SET value=json_set(value,'$.state','Sending','$.leaseUntil',?,'$.attempts',json_extract(value,'$.attempts')+1,'$.updatedAt',?) WHERE key=? AND json_extract(value,'$.state')!='Sent' AND json_extract(value,'$.leaseUntil')<? AND (json_extract(value,'$.nextAt')<=? OR ?) AND (json_extract(value,'$.attempts')<5 OR ?) RETURNING value").bind(now+60000,now,id,now,now,force?1:0,force?1:0).first();
  if(!claimed)return {state:'Unchanged'};const row=JSON.parse(claimed.value);let state='Queued',code='network',providerId='';
  try{
   const {kind,member}=await decrypt(env,row.payload,id);
   // Recheck approval before delivering a queued welcome after a later suspension.
   if(kind==='approved'){const current=await env.DB.prepare('SELECT status FROM auronet_members WHERE id=?').bind(member.id).first();if(current?.status!=='Approved'){state='Cancelled';code='access_changed';}else code='';}
   if(state!=='Cancelled'){
    const result=await (env.EMAIL_FETCH||fetch)(bridge(env)?env.NOTIFICATION_EMAIL_BRIDGE_URL:'https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+(bridge(env)?env.EVENT_AI_BRIDGE_SECRET:env.RESEND_API_KEY),'Content-Type':'application/json','Idempotency-Key':id},body:JSON.stringify(message(env,kind,member)),signal:AbortSignal.timeout(12000)});
    const response=await result.json();if(result.ok&&typeof response.id==='string'&&response.id.length<100){state='Sent';providerId=response.id;code='';}else{code='provider_'+result.status;state=row.attempts>=5?'Failed':'Queued';}
   }
  }catch{state=row.attempts>=5?'Failed':'Queued';}
  const updated={...row,state,providerId,errorCode:code,leaseUntil:0,nextAt:state==='Sent'||state==='Cancelled'?0:Date.now()+Math.min(3600000,30000*2**row.attempts),updatedAt:Date.now(),...(state==='Sent'?{sentAt:Date.now()}:{})};
  await env.DB.prepare('UPDATE auronet_settings SET value=? WHERE key=?').bind(JSON.stringify(updated),id).run();return {state};
 }
 async function notify(env,kind,member,ctx){
  try{const id=await enqueue(env,kind,member);if(!id)return {state:'Not applicable'};if(!configured(env))return {state:'Needs setup'};const task=deliver(env,id).catch(()=>({state:'Queued'}));if(ctx?.waitUntil){ctx.waitUntil(task);return {state:'Queued'};}return await task;}catch{return {state:'Needs attention'};}
 }
 async function status(env){const rows=(await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'mail:%' LIMIT 1000").all()).results;const entries=rows.map(r=>{const {payload,...row}=JSON.parse(r.value);return {id:r.key,...row};});return {configured:configured(env),pending:entries.filter(e=>['Queued','Sending','Failed'].includes(e.state)).length,entries};}
 async function retry(env,force=true){const current=await status(env);if(!current.configured)return {configured:false,sent:0,pending:current.pending};let sent=0,attempted=0;for(const e of current.entries.filter(e=>['Queued','Failed','Sending'].includes(e.state)&&e.leaseUntil<Date.now()&&(force||e.attempts<5&&e.nextAt<=Date.now())).slice(0,5)){if(attempted++)await new Promise(resolve=>setTimeout(resolve,550));const result=await deliver(env,e.id,force);if(result.state==='Sent')sent++;}return {configured:true,sent,pending:(await status(env)).pending};}
 async function pump(env){
  if(!configured(env))return;
  const now=Date.now(),claim=await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(auronet_settings.value AS INTEGER)<? RETURNING key').bind('notification-dispatch-after',String(now+30000),now).first();
  if(claim)return retry(env,false);
 }
 return {configured,notify,status,retry,pump};
}
