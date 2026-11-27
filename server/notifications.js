/* A durable encrypted outbox keeps email failures separate from membership changes. */
function memberEmailHtml(displayName,{welcome=false,email=''}={}){
 const name=String(displayName||'there').replace(/[\r\n]/g,' ').trim()||'there';
 const escaped=name.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const escapedEmail=String(email).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const site='https://auronet2-private.vercel.app';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Welcome to Auronet2</title></head>
<body style="margin:0;padding:0;background-color:#eef3f0;color:#29493e;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;line-height:1px;color:#eef3f0;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${welcome?'Your Auronet2 account is ready. Your community is waiting.':'Your registration has been approved. Your community is waiting.'}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef3f0"><tr><td align="center" style="padding:32px 16px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:1px solid #dce6df;border-radius:20px;background-color:#ffffff;overflow:hidden">
<tr><td style="padding:26px 28px;background-color:#425dd3;border-radius:19px 19px 0 0">
<img src="${site}/assets/email/auronet2-wordmark-white.png?v=aligned-20261123" width="165" height="60" alt="Auronet2" style="display:block;width:165px;max-width:100%;height:auto;border:0;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:27px"><p style="margin:4px 0 0;color:#d8e7ff;font-size:11px;line-height:17px;letter-spacing:1.6px;text-transform:uppercase">Auroville collective online</p>
</td></tr>
<tr><td style="padding:32px 28px 29px;background-color:#fbf7ef;border-bottom:1px solid #eee7d8">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:6px 11px;border:1px solid #c9dfcf;border-radius:20px;background-color:#e9f3e9;color:#42694a;font-size:11px;line-height:17px;font-weight:600;letter-spacing:1px;text-transform:uppercase">${welcome?'Your account is ready':'Registration approved'}</td></tr></table>
<h1 style="margin:19px 0 14px;color:#293f55;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:40px;font-weight:400">Our community,<br><span style="color:#46785d;font-style:italic">reconnected.</span></h1>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="68" height="2" style="width:68px;height:2px;background-color:#cfa452;font-size:1px;line-height:1px">&nbsp;</td></tr></table>
</td></tr>
<tr><td style="padding:30px 28px 32px">
<p style="margin:0 0 17px;color:#29493e;font-size:17px;line-height:27px">Hi ${escaped},</p>
<p style="margin:0 0 16px;color:#496174;font-size:16px;line-height:27px">${welcome?'An Auronet2 account has been created for you. Welcome to the community!':'Your registration on Auronet2 has been approved. Welcome to the community!'}</p>
<p style="margin:0 0 25px;color:#496174;font-size:16px;line-height:27px">Your place to share, discover, and return to the conversation is ready. ${welcome?'Sign in with <strong>'+escapedEmail+'</strong> and the password your administrator shares with you.':'Sign in using the email address and password you registered with.'}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#df715c" style="border:1px solid #df715c;border-radius:8px;mso-padding-alt:14px 24px"><a href="${site}/sign-in/" style="display:inline-block;padding:14px 24px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:600;text-decoration:none;border-radius:8px">Sign in to Auronet2</a></td></tr></table>
<p style="margin:22px 0 0;color:#718394;font-size:13px;line-height:22px">If the button doesn’t open, use this link:<br><a href="${site}/sign-in/" style="color:#4266a3;text-decoration:underline;word-break:break-all">${site}/sign-in/</a></p>
<p style="margin:26px 0 0;color:#496174;font-size:16px;line-height:26px">See you on Auronet2!<br><strong style="color:#29493e;font-weight:600">The Auronet2 team</strong></p>
</td></tr>
<tr><td style="padding:19px 28px;background-color:#f3f7f4;border-top:1px solid #e2eae3;border-radius:0 0 19px 19px"><p style="margin:0;color:#718475;font-size:13px;line-height:22px">Auroville collective online.<br>Have a question? Simply reply to this email.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
export function approvalEmailHtml(displayName){return memberEmailHtml(displayName);}
export function welcomeEmailHtml(displayName,email){return memberEmailHtml(displayName,{welcome:true,email});}
function activityEmailHtml(note){
 const esc=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const content=note.suggestion?`<p style="font-size:15px;line-height:1.7">From <strong>${esc(note.suggestion.author)}</strong> (${esc(note.suggestion.email)})</p><p style="font-size:13px;color:#527866">${esc(note.suggestion.category)}</p><div style="padding:18px;background:#f3f7f4;border-radius:9px;font-size:16px;line-height:1.8;white-space:pre-wrap">${esc(note.suggestion.text)}</div>`:`<p style="font-size:16px;line-height:1.8;white-space:pre-line">${esc(note.text.split('\n\n')[0])}</p>`;
 return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#eef3f0;color:#29493e;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 16px"><table role="presentation" width="100%" style="max-width:600px;background:white;border:1px solid #dce6df;border-radius:18px;overflow:hidden"><tr><td style="padding:26px 28px;background:#425dd3"><img src="https://auronet2-private.vercel.app/assets/email/auronet2-wordmark-white.png" width="165" alt="Auronet2" style="display:block;border:0"><p style="color:#d8e7ff;font-size:12px;letter-spacing:1px">AUROVILLE COLLECTIVE ONLINE</p></td></tr><tr><td style="padding:30px 28px"><h1 style="font-size:25px;line-height:1.4;font-weight:500;color:#29493e">${esc(note.title)}</h1>${content}<p style="margin:26px 0"><a href="https://auronet2-private.vercel.app${esc(note.path)}" style="display:inline-block;padding:13px 21px;background:#df715c;color:white;text-decoration:none;border-radius:8px">${note.suggestion?'View suggestions':'Open Auronet2'}</a></p><p style="color:#718394;font-size:13px;line-height:1.7">Sign in with your approved account to view this update.</p></td></tr><tr><td style="padding:20px 28px;background:#f3f7f4;color:#718475;font-size:13px;line-height:1.7">${note.suggestion?'A new suggestion was submitted through your Auronet2 suggestion box.':'You chose to receive this notification.<br><a href="https://auronet2-private.vercel.app/notifications/" style="color:#4266a3">Manage notification preferences</a>'}</td></tr></table></td></tr></table></body></html>`;
}
export function createNotifications({encrypt,decrypt}){
 const site='https://auronet2-private.vercel.app',emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
 const clean=value=>String(value||'').replace(/[\r\n]/g,' ').trim();
 function bridge(env){return env.NOTIFICATION_EMAIL_BRIDGE_URL==='https://auronet2-private.vercel.app/api/notification-email'&&typeof env.EVENT_AI_BRIDGE_SECRET==='string'&&env.EVENT_AI_BRIDGE_SECRET.length===64;}
 function configured(env){return (bridge(env)||typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.length>15)&&emailPattern.test(env.NOTIFICATION_FROM_EMAIL||'')&&emailPattern.test(env.APPLICATION_NOTIFY_EMAIL||'')&&(!env.NOTIFICATION_REPLY_TO_EMAIL||emailPattern.test(env.NOTIFICATION_REPLY_TO_EMAIL));}
 function message(env,kind,member){
  if(kind==='suggestion'){const suggestion=member.suggestion,path='/admin/suggestions/?id='+suggestion.id,title='New Auronet2 suggestion: '+suggestion.category;return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[env.APPLICATION_NOTIFY_EMAIL],reply_to:member.email,subject:title,text:`${member.name} sent a suggestion.\n\nCategory: ${suggestion.category}\n\n${suggestion.text}\n\nFrom: ${member.name} <${member.email}>\nView suggestions: ${site}${path}`,html:activityEmailHtml({title,path,suggestion:{...suggestion,author:member.name,email:member.email}})};}
  if(kind==='activity')return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[member.notification.event==='activity'?env.APPLICATION_NOTIFY_EMAIL:member.email],reply_to:env.NOTIFICATION_REPLY_TO_EMAIL||env.NOTIFICATION_FROM_EMAIL,subject:member.notification.title,text:member.notification.text+'\n\nManage notifications: '+site+'/notifications/',html:activityEmailHtml(member.notification)};
  if(kind==='joined')return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[env.APPLICATION_NOTIFY_EMAIL],reply_to:member.email,subject:'Auronet2: new member '+clean(member.name),text:`A new member has joined Auronet2.\n\nName: ${member.name}\nEmail: ${member.email}\nCommunity: ${member.community||'Not supplied'}\nCountry: ${member.country||'Not supplied'}\nJoined through: ${member.joinMethod||'Account approval'}\n\nView members: ${site}/admin/users/`,html:activityEmailHtml({title:'Welcome to Auronet2, '+member.name,text:`${member.name} has joined Auronet2.\n\nEmail: ${member.email}\nCommunity: ${member.community||'Not supplied'}\nJoined through: ${member.joinMethod||'Account approval'}`,path:'/admin/users/'})};
  if(kind==='received')return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[env.APPLICATION_NOTIFY_EMAIL],reply_to:member.email,subject:'Auronet2: new application from '+clean(member.name),text:`A new application to join Auronet2 has been received.\n\nName: ${member.name}\nEmail: ${member.email}\nCommunity: ${member.community||'Not supplied'}\nCountry: ${member.country||'Not supplied'}\nCommunity status: ${member.community_status||'Not supplied'}\n\nReview the application: ${site}/moderation/\n\nPlease sign in with your administrator or moderator account to review it.`};
  if(kind==='welcome')return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[member.email],reply_to:env.NOTIFICATION_REPLY_TO_EMAIL||env.NOTIFICATION_FROM_EMAIL,subject:'Welcome to Auronet2 — your account is ready',html:welcomeEmailHtml(member.name,member.email),text:`Hi ${clean(member.name)||'there'},\n\nWelcome to Auronet2! An account has been created for you.\n\nEmail: ${member.email}\nSign in: ${site}/sign-in/\n\nYour administrator will share your password separately.\n\nYour place to share, discover, and return to the conversation is ready.\n\nSee you on Auronet2!\nThe Auronet2 team`};
  return {from:'Auronet2 <'+env.NOTIFICATION_FROM_EMAIL+'>',to:[member.email],reply_to:env.NOTIFICATION_REPLY_TO_EMAIL||env.NOTIFICATION_FROM_EMAIL,subject:'Your Auronet2 registration has been approved',html:approvalEmailHtml(member.name),text:`Hi ${clean(member.name)||'there'},\n\nYour registration on Auronet2 has been approved. Welcome to the community!\n\nYou can now sign in using the email address and password you registered with:\n${site}/sign-in/\n\nSee you on Auronet2!\nThe Auronet2 team`};
 }
 async function enqueue(env,kind,member){
  if(!['received','joined','approved','welcome','activity','suggestion'].includes(kind)||!member?.id||!emailPattern.test(member.email))return null;
  const id=`mail:${kind}:${member.id}:${kind==='received'?'application':kind==='joined'?'membership':member.version}`,now=Date.now(),payload=await encrypt(env,{kind,member},id);
  const value={kind,memberId:member.id,state:'Queued',attempts:0,nextAt:0,leaseUntil:0,createdAt:now,updatedAt:now,payload};
  await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind(id,JSON.stringify(value)).run();return id;
 }
 async function deliver(env,id,force=false){
  if(!configured(env))return {state:'Needs setup'};
  const now=Date.now(),claimed=await env.DB.prepare("UPDATE auronet_settings SET value=json_set(value,'$.state','Sending','$.leaseUntil',?,'$.attempts',json_extract(value,'$.attempts')+1,'$.updatedAt',?) WHERE key=? AND json_extract(value,'$.state')!='Sent' AND json_extract(value,'$.leaseUntil')<? AND (json_extract(value,'$.nextAt')<=? OR ?) AND (json_extract(value,'$.attempts')<5 OR ?) RETURNING value").bind(now+60000,now,id,now,now,force?1:0,force?1:0).first();
  if(!claimed)return {state:'Unchanged'};const row=JSON.parse(claimed.value);let state='Queued',code='network',providerId='';
  try{
   const {kind,member}=await decrypt(env,row.payload,id);
   if(kind==='suggestion'){
    const record=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('suggestion:'+member.suggestion.id).first(),current=await env.DB.prepare('SELECT status,email FROM auronet_members WHERE id=?').bind(member.id).first();
    const saved=record?await decrypt(env,JSON.parse(record.value).payload,'suggestion:'+member.suggestion.id):null;
    if(!saved||saved.memberId!==member.id||current?.status!=='Approved'||current.email!==member.email){state='Cancelled';code='suggestion_unavailable';}
   }
   if(kind==='activity'){
    const current=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(member.id).first(),preferenceKey='notification-preferences:'+member.id,pref=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(preferenceKey).first(),preferences=pref?await decrypt(env,pref.value,preferenceKey):null;
    if(current?.status!=='Approved'||current.email!==member.email||!(preferences?.events?.[member.notification.event]?.email??(member.notification.event==='activity'&&current?.email?.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase()&&env.OWNER_ACTIVITY_ALERTS==='enabled'))||member.notification.event==='activity'&&(current?.role!=='Admin'||current?.email?.toLowerCase()!==env.OWNER_EMAIL.trim().toLowerCase())){state='Cancelled';code='preferences_changed';}
    if(state!=='Cancelled'&&member.notification.sourceId){const type=member.notification.event==='events'?'event':'content',record=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(member.notification.sourceId,type).first(),source=record?await decrypt(env,record.payload,'record:'+type+':'+member.notification.sourceId):null;if(source?.status!=='Published'||['reactions','comments'].includes(member.notification.event)&&source.ownerId!==current.provider_user_id||!['reactions','comments'].includes(member.notification.event)&&type==='content'&&source.visibility!=='Public'){state='Cancelled';code='access_changed';}}
   }
   if(kind==='approved'||kind==='welcome'||kind==='received'){
    const recipient=kind==='received'||kind==='joined'?await env.DB.prepare('SELECT id FROM auronet_members WHERE email=?').bind(env.OWNER_EMAIL.trim().toLowerCase()).first():member,event=kind==='received'||kind==='joined'?'applications':'approval',preferenceKey='notification-preferences:'+recipient?.id,pref=recipient?await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(preferenceKey).first():null;
    if(pref&&!(await decrypt(env,pref.value,preferenceKey)).events[event].email){state='Cancelled';code='preferences_changed';}
   }
   // Recheck approval before delivering a queued welcome after a later suspension.
   if(kind==='approved'||kind==='welcome'||kind==='joined'){const current=await env.DB.prepare('SELECT status,provider_user_id FROM auronet_members WHERE id=?').bind(member.id).first();if(current?.status!=='Approved'||kind==='welcome'&&!current.provider_user_id){state='Cancelled';code='access_changed';}else code='';}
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
 async function status(env){const rows=(await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'mail:%' AND json_extract(value,'$.state') IN ('Queued','Sending','Failed') ORDER BY json_extract(value,'$.createdAt') LIMIT 1000").all()).results;const entries=rows.map(r=>{const {payload,...row}=JSON.parse(r.value);return {id:r.key,...row};});return {configured:configured(env),pending:entries.filter(e=>['Queued','Sending','Failed'].includes(e.state)).length,entries};}
 async function retry(env,force=true){const current=await status(env);if(!current.configured)return {configured:false,sent:0,pending:current.pending};let sent=0,attempted=0;for(const e of current.entries.filter(e=>['Queued','Failed','Sending'].includes(e.state)&&e.leaseUntil<Date.now()&&(force||e.attempts<5&&e.nextAt<=Date.now())).slice(0,5)){if(attempted++)await new Promise(resolve=>setTimeout(resolve,550));const result=await deliver(env,e.id,force);if(result.state==='Sent')sent++;}return {configured:true,sent,pending:(await status(env)).pending};}
 async function pump(env){
  if(!configured(env))return;
  const now=Date.now(),claim=await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(auronet_settings.value AS INTEGER)<? RETURNING key').bind('notification-dispatch-after',String(now+30000),now).first();
  if(claim){await env.DB.batch([env.DB.prepare("UPDATE auronet_settings SET value=json_set(value,'$.state','Queued','$.attempts',0,'$.nextAt',0,'$.leaseUntil',0,'$.relayRepair','joined-v1') WHERE key LIKE 'mail:joined:%' AND json_extract(value,'$.errorCode')='provider_400' AND json_extract(value,'$.state') IN ('Failed','Queued') AND json_extract(value,'$.relayRepair') IS NULL AND NOT EXISTS (SELECT 1 FROM auronet_settings WHERE key='mail-relay-repair:joined-v1')"),env.DB.prepare("INSERT OR IGNORE INTO auronet_settings(key,value) VALUES ('mail-relay-repair:joined-v1','done')")]);return retry(env,false);}
 }
 return {configured,notify,enqueue,deliver,status,retry,pump};
}
