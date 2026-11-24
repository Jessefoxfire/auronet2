/* Contact details and prepared WhatsApp messages remain encrypted and private. */
export function createNotificationPreferences({mail,HttpError,json,readBody,exactFields,encrypt,decrypt}){
 const site='https://auronet2-private.vercel.app',events=['approval','reactions','news','events','bulletins','applications'];
 const key=id=>'notification-preferences:'+id,clean=value=>String(value||'').replace(/[\r\n]/g,' ').trim();
 const defaults=owner=>({phone:owner?'+919486623749':'',whatsappConsent:owner,events:Object.fromEntries(events.map(event=>[event,{email:event==='approval'||event==='applications'&&owner,whatsapp:event==='applications'&&owner}]))});
 function validate(input,owner=false){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Check your notification preferences.');exactFields(input,['phone','whatsappConsent','events']);
  if(typeof input.phone!=='string'||typeof input.whatsappConsent!=='boolean'||!input.events||Array.isArray(input.events))throw new HttpError(400,'Check your notification preferences.');
  const phone=input.phone.replace(/[\s()-]/g,'');if(phone&&!/^\+[1-9]\d{7,14}$/.test(phone))throw new HttpError(400,'Enter your WhatsApp number with its country code, for example +91 98765 43210.');
  exactFields(input.events,events);const result={phone,whatsappConsent:input.whatsappConsent,events:{}};
  for(const event of events){const value=input.events[event];if(!value||typeof value!=='object'||Array.isArray(value))throw new HttpError(400,'Choose email and WhatsApp for each notification.');exactFields(value,['email','whatsapp']);if(typeof value.email!=='boolean'||typeof value.whatsapp!=='boolean')throw new HttpError(400,'Choose email and WhatsApp for each notification.');if(event==='applications'&&!owner&&(value.email||value.whatsapp))throw new HttpError(403,'Application alerts are for the site owner.');result.events[event]={email:value.email,whatsapp:value.whatsapp};}
  if(events.some(event=>result.events[event].whatsapp)&&(!phone||!result.whatsappConsent))throw new HttpError(400,'Add your WhatsApp number and consent before enabling WhatsApp messages.');return result;
 }
 async function read(env,member){const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key(member.id)).first();return row?await decrypt(env,row.value,key(member.id)):defaults(member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase());}
 async function save(env,member,prefs){const owner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),value=validate(prefs,owner);await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(member.id),await encrypt(env,{...value,updatedAt:Date.now()},key(member.id))).run();return value;}
 function signup(input){if(input===undefined)return null;const prefs=defaults(false);if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Check the WhatsApp option.');exactFields(input,['phone','whatsappConsent']);prefs.phone=input.phone;prefs.whatsappConsent=input.whatsappConsent;prefs.events.approval.whatsapp=input.whatsappConsent;return validate(prefs);}
 async function whatsapp(env,member,prefs,event,eventId,title,text,path){
  if(!prefs.phone||!prefs.whatsappConsent||!prefs.events[event].whatsapp)return;
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(eventId)))].map(n=>n.toString(16).padStart(2,'0')).join(''),id='whatsapp-draft:'+member.id+':'+hash;
  const payload=await encrypt(env,{memberId:member.id,event,phone:prefs.phone,name:member.name,title,text,path},id),now=Date.now();
  await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind(id,JSON.stringify({payload,state:'Prepared',createdAt:now})).run();
 }
 async function notify(env,kind,member,ctx){
  try{let recipient=member,event='approval';if(kind==='received'){event='applications';recipient=await env.DB.prepare('SELECT * FROM auronet_members WHERE email=?').bind(env.OWNER_EMAIL.trim().toLowerCase()).first();}
  const prefs=recipient?await read(env,recipient):defaults(kind==='received');
  if(recipient){const title=kind==='received'?'New Auronet2 application':kind==='welcome'?'Your Auronet2 account is ready':'Your Auronet2 registration is approved',path=kind==='received'?'/moderation/':'/sign-in/',text=kind==='received'?`A new application is ready to review on Auronet2. Please sign in: ${site}${path}`:`Hi ${clean(member.name)||'there'}, your Auronet2 account is ready. Sign in: ${site}${path}`;
   try{await whatsapp(env,recipient,prefs,event,kind+':'+member.id+':'+(kind==='received'?'application':member.version),title,text,path);}catch{console.error('Prepared WhatsApp notification needs attention.');}
  }
  return prefs.events[event].email?mail.notify(env,kind,member,ctx):{state:'Disabled'};}catch{return {state:'Needs attention'};}
 }
 async function emit(env,{id,event,title,path,ownerId='',sourceId=''}){
  if(!['reactions','news','events','bulletins'].includes(event)||!id||!/^\/(?:posts|events)\/[A-Za-z0-9_-]+\/$|^\/news-notes\/\?issue=\d+$/.test(path))return;
  const members=(await env.DB.prepare("SELECT * FROM auronet_members WHERE status='Approved' ORDER BY id LIMIT 500").all()).results;
  const version=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(n=>n.toString(16).padStart(2,'0')).join('');
  for(const member of members){if(ownerId&&member.provider_user_id!==ownerId)continue;
   const prefs=await read(env,member),emailEvent=event==='bulletins'&&!prefs.events.bulletins.email?'news':event,whatsappEvent=event==='bulletins'&&!prefs.events.bulletins.whatsapp?'news':event;
   const text=event==='reactions'?`Someone reacted to your post on Auronet2.\n\nView your post: ${site}${path}`:`${clean(title)}\n\nRead on Auronet2: ${site}${path}`,subject=event==='reactions'?'Someone reacted to your Auronet2 post':event==='events'?'A new community event on Auronet2':event==='bulletins'?'Auronet2 community bulletin':'New on Auronet2';
   if(prefs.events[emailEvent].email)await mail.enqueue(env,'activity',{...member,version,notification:{event:emailEvent,title:subject,text,path,sourceId}});
   await whatsapp(env,member,prefs,whatsappEvent,id,subject,text,path);
  }
  await mail.retry(env,false);
 }
 async function api(request,env,user,path){
  if(user.isPublic)throw new HttpError(403,'An approved account is required.');
  const member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(user.memberId).first();if(!member)throw new HttpError(403,'Your account could not be found.');
  if(path==='/api/notification-preferences'&&request.method==='GET')return json({preferences:await read(env,member),owner:user.isOwner,emailConfigured:mail.configured(env),whatsappMode:'manual'});
  if(path==='/api/notification-preferences'&&request.method==='PUT'){const input=await readBody(request,4096);return json({preferences:await save(env,member,input)});}
  if(!user.isOwner)throw new HttpError(403,'Only the site owner can manage prepared WhatsApp messages.');
  if(path==='/api/whatsapp-outbox'&&request.method==='GET'){
   const rows=(await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'whatsapp-draft:%' AND json_extract(value,'$.state')='Prepared' ORDER BY json_extract(value,'$.createdAt') DESC LIMIT 200").all()).results,entries=[];
   for(const row of rows){const state=JSON.parse(row.value);if(state.state!=='Prepared')continue;const draft=await decrypt(env,state.payload,row.key),recipient=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(draft.memberId).first();if(!recipient||draft.event!=='applications'&&recipient.status!=='Approved')continue;const prefs=await read(env,recipient);if(!prefs.whatsappConsent||!prefs.events[draft.event].whatsapp||prefs.phone!==draft.phone)continue;entries.push({id:row.key,name:draft.name,title:draft.title,text:draft.text,createdAt:state.createdAt,href:'https://wa.me/'+draft.phone.slice(1)+'?text='+encodeURIComponent(draft.text)});}
   return json({entries,mode:'manual'});
  }
  if(path==='/api/whatsapp-outbox'&&request.method==='PUT'){const input=await readBody(request,1024);exactFields(input,['id','state']);if(typeof input.id!=='string'||!input.id.startsWith('whatsapp-draft:')||input.id.length>200||!['Sent manually','Dismissed'].includes(input.state))throw new HttpError(400,'Choose a prepared message.');await env.DB.prepare("UPDATE auronet_settings SET value=json_set(value,'$.state',?,'$.updatedAt',?) WHERE key=? AND json_extract(value,'$.state')='Prepared'").bind(input.state,Date.now(),input.id).run();return json({ok:true});}
  throw new HttpError(404,'Not found.');
 }
 return {api,notify,emit,signup,save,read};
}
