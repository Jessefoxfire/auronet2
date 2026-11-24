/* Email notification preferences remain encrypted and private. */
export function createNotificationPreferences({mail,HttpError,json,readBody,exactFields,encrypt,decrypt}){
 const site='https://auronet2-private.vercel.app',events=['approval','reactions','news','events','bulletins','applications'];
 const key=id=>'notification-preferences:'+id,clean=value=>String(value||'').replace(/[\r\n]/g,' ').trim();
 const defaults=owner=>({events:Object.fromEntries(events.map(event=>[event,{email:event==='approval'||event==='applications'&&owner}]))});
 function validate(input,owner=false){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Check your notification preferences.');exactFields(input,['events']);
  if(!input.events||typeof input.events!=='object'||Array.isArray(input.events))throw new HttpError(400,'Choose your email notifications.');
  exactFields(input.events,events);const result={events:{}};
  for(const event of events){const value=input.events[event];if(!value||typeof value!=='object'||Array.isArray(value))throw new HttpError(400,'Choose email for each notification.');exactFields(value,['email']);if(typeof value.email!=='boolean')throw new HttpError(400,'Choose email for each notification.');if(event==='applications'&&!owner&&value.email)throw new HttpError(403,'Application alerts are for the site owner.');result.events[event]={email:value.email};}return result;
 }
 async function read(env,member){
  const owner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key(member.id)).first(),fallback=defaults(owner);
  if(!row)return fallback;const saved=await decrypt(env,row.value,key(member.id));
  return {events:Object.fromEntries(events.map(event=>[event,{email:event==='applications'&&!owner?false:typeof saved.events?.[event]?.email==='boolean'?saved.events[event].email:fallback.events[event].email}]))};
 }
 async function save(env,member,prefs){const owner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),value=validate(prefs,owner);await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(member.id),await encrypt(env,{...value,updatedAt:Date.now()},key(member.id))).run();return value;}
 async function notify(env,kind,member,ctx){
  try{const event=kind==='received'?'applications':'approval',recipient=kind==='received'?await env.DB.prepare('SELECT * FROM auronet_members WHERE email=?').bind(env.OWNER_EMAIL.trim().toLowerCase()).first():member,prefs=recipient?await read(env,recipient):defaults(kind==='received');
   return prefs.events[event].email?mail.notify(env,kind,member,ctx):{state:'Disabled'};
  }catch{return {state:'Needs attention'};}
 }
 async function emit(env,{id,event,title,path,ownerId='',sourceId=''}){
  if(!['reactions','news','events','bulletins'].includes(event)||!id||!/^\/(?:posts|events)\/[A-Za-z0-9_-]+\/$|^\/news-notes\/\?issue=\d+$/.test(path))return;
  const members=(await env.DB.prepare("SELECT * FROM auronet_members WHERE status='Approved' ORDER BY id LIMIT 500").all()).results;
  const version=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(n=>n.toString(16).padStart(2,'0')).join('');
  for(const member of members){if(ownerId&&member.provider_user_id!==ownerId)continue;
   const prefs=await read(env,member),emailEvent=event==='bulletins'&&!prefs.events.bulletins.email?'news':event;
   const text=event==='reactions'?`Someone reacted to your post on Auronet2.\n\nView your post: ${site}${path}`:`${clean(title)}\n\nRead on Auronet2: ${site}${path}`,subject=event==='reactions'?'Someone reacted to your Auronet2 post':event==='events'?'A new community event on Auronet2':event==='bulletins'?'Auronet2 community bulletin':'New on Auronet2';
   if(prefs.events[emailEvent].email)await mail.enqueue(env,'activity',{...member,version,notification:{event:emailEvent,title:subject,text,path,sourceId}});
  }
  await mail.retry(env,false);
 }
 async function api(request,env,user,path){
  if(user.isPublic)throw new HttpError(403,'An approved account is required.');
  const member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(user.memberId).first();if(!member)throw new HttpError(403,'Your account could not be found.');
  if(path==='/api/notification-preferences'&&request.method==='GET')return json({preferences:await read(env,member),owner:user.isOwner,emailConfigured:mail.configured(env)});
  if(path==='/api/notification-preferences'&&request.method==='PUT'){const input=await readBody(request,4096);return json({preferences:await save(env,member,input)});}
  throw new HttpError(404,'Not found.');
 }
 return {api,notify,emit,save,read};
}
