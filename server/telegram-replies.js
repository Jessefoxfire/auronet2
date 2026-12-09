export function createTelegramReplies({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit,contacts=false}){
 const origin='https://www.auronet2.com',base=contacts?'/api/profile/telegram-contact-requests':'/api/notification-preferences/telegram',webhook='/api/telegram/replies/webhook';
 const ttl=10*60*1000, retain=7*86400000;
 const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i, token=/^[A-Za-z0-9_-]{43}$/;
 const pref=id=>(contacts?'telegram-contact-optin:':'telegram-replies:')+id, pair=id=>(contacts?'telegram-contact-pair:':'telegram-replies-pair:')+id, delivery=id=>'telegram-replies-delivery:'+id;
 const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const ready=env=>/^\d{5,20}:[\w-]{25,100}$/.test(env.TELEGRAM_REPLIES_BOT_TOKEN||'')&&/^[A-Za-z0-9_-]{32,128}$/.test(env.TELEGRAM_REPLIES_WEBHOOK_SECRET||'')&&/^[A-Za-z][A-Za-z0-9_]{3,28}bot$/i.test(env.TELEGRAM_REPLIES_BOT_USERNAME||'');
 const canonical=request=>new URL(request.url).origin===origin;
 const read=(env,key)=>env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first();
 const remove=(env,key)=>env.DB.prepare('DELETE FROM auronet_settings WHERE key=?').bind(key).run();
 const upsert=(env,key,value)=>env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,value).run();
 const cas=(env,key,old,value)=>env.DB.prepare('UPDATE auronet_settings SET value=? WHERE key=? AND value=?').bind(value,key,old).run();
 const same=(a,b)=>{if(typeof a!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return !diff;};
 const safeChat=x=>typeof x==='string'&&/^[1-9]\d{0,15}$/.test(x);
 async function state(env,memberId){
  const key=pref(memberId),row=await read(env,key),value=row?await decrypt(env,row.value,key):{};
  return {key,row,value};
 }
 async function status(request,env,user){
  const configured=canonical(request)&&ready(env);
  if(!canonical(request))return {configured:false};
  const {value}=await state(env,contacts?user.actor:user.memberId);
  if(value.enabled)return {configured,enabled:true};
  if(!configured)return {configured:false};
  if(value.expires>Date.now()&&safeChat(value.chat))return {configured,enabled:false,confirm:true,username:value.username||''};
  return {configured,enabled:false,pending:value.expires>Date.now()};
 }
 async function api(request,env,user,path){
  if(user.isPublic||!user.memberId||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
  if(path===base&&request.method==='GET')return json(await status(request,env,user));
  if(request.method!=='POST'||!canonical(request))throw new HttpError(404,'Not found.');
  exactFields(await readBody(request,512),[]);
  const memberId=user.memberId,account=contacts?user.actor:memberId,{key,row,value}=await state(env,account);
  if(path===base+'/disable'){
   await remove(env,key);if(value.pairKey)await remove(env,value.pairKey);
   return json({enabled:false});
  }
  if(!ready(env))throw new HttpError(404,'Telegram alerts are not available.');
  if(path===base+'/start'){
   await rateLimit(env,user,contacts?'telegram-contact-link':'telegram-replies-link',6,600);
   if(value.enabled)throw new HttpError(409,'Turn off this Telegram option before connecting again.');
   const challenge=random(),pairKey=pair(await digest(env,challenge)),expires=Date.now()+ttl;
   const pending=await encrypt(env,{pairKey,expires},key);
   if(value.pairKey)await remove(env,value.pairKey);
   await env.DB.batch([
    env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,pending),
    env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').bind(pairKey,JSON.stringify({expires,payload:await encrypt(env,{memberId,...(contacts?{actor:user.actor}:{})},pairKey)}))
   ]);
   return json({url:'https://t.me/'+env.TELEGRAM_REPLIES_BOT_USERNAME+'?start='+challenge});
  }
  if(path===base+'/confirm'){
   if(!value.expires||value.expires<=Date.now()||!safeChat(value.chat)||value.enabled)throw new HttpError(409,contacts?'Open the bot and press Start before allowing requests.':'Open the bot and press Start before turning on alerts.');
   const update=await cas(env,key,row.value,await encrypt(env,{enabled:true,chat:value.chat,...(contacts?{memberId,linkId:crypto.randomUUID()}:{})},key));
   if(!update.meta.changes)throw new HttpError(409,'Your Telegram connection changed. Please try again.');
   return json({enabled:true});
  }
  throw new HttpError(404,'Not found.');
 }
 function verifyHook(request,env){
  if(!ready(env)||!canonical(request)||request.method!=='POST'||!same(request.headers.get('x-telegram-bot-api-secret-token'),env.TELEGRAM_REPLIES_WEBHOOK_SECRET))throw new HttpError(404,'Not found.');
 }
 async function readHook(request,env){verifyHook(request,env);return readBody(request,16384);}
 async function receive(request,env,supplied){
  const update=supplied||await readHook(request,env),message=update.message,from=message?.from,chat=message?.chat;
  if(chat?.type!=='private'||!Number.isSafeInteger(chat.id)||chat.id!==from?.id||from.is_bot||!safeChat(String(chat.id)))return json({ok:true});
  const command=/^\/start ([A-Za-z0-9_-]{43})$/.exec(message.text||'');
  if(!command||!token.test(command[1]))return json({ok:true});
  const pairKey=pair(await digest(env,command[1])),link=await read(env,pairKey);
  if(!link)return json({ok:true});
  const record=JSON.parse(link.value);if(record.expires<=Date.now())return json({ok:true});
  const {memberId,actor}=await decrypt(env,record.payload,pairKey);
  const member=await env.DB.prepare("SELECT id,provider_user_id FROM auronet_members WHERE id=? AND status='Approved'").bind(memberId).first();
  if(!member||contacts&&(!member.provider_user_id||await digest(env,member.provider_user_id)!==actor))return json({ok:true});
  const {key,row,value}=await state(env,contacts?actor:memberId);
  if(!row||value.pairKey!==pairKey||value.expires<=Date.now()||value.enabled||value.chat)return json({ok:true});
  const username=typeof from.username==='string'&&/^[A-Za-z0-9_]{5,32}$/.test(from.username)?from.username:'';
  const changed=await cas(env,key,row.value,await encrypt(env,{expires:value.expires,chat:String(chat.id),username},key));
  if(changed.meta.changes)await remove(env,pairKey);
  return json({ok:true});
 }
 async function emit(env,{id:eventId,event,path,ownerId}){
  if(event!=='comments'||!ownerId||!ready(env)||!/^comment:[a-f0-9-]{36}$/i.test(eventId||''))return;
  const postId=/^\/posts\/([a-f0-9-]{36})\/$/i.exec(path||'')?.[1];
  if(!postId||!id.test(postId))return;
  const member=await env.DB.prepare("SELECT id FROM auronet_members WHERE provider_user_id=? AND status='Approved'").bind(ownerId).first();
  if(!member)return;
  const {key,row,value}=await state(env,member.id);if(!value.enabled||!safeChat(value.chat))return;
  const dedupe=delivery(await digest(env,member.id+':'+eventId));
  const once=await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind(dedupe,JSON.stringify({expires:Date.now()+retain})).run();
  if(!once.meta.changes||(await read(env,key))?.value!==row.value)return;
  // One delivery attempt per event. Do not retry ambiguous upstream failures, or include reply content.
  try{
   const response=await (env.TELEGRAM_REPLIES_FETCH||fetch)('https://api.telegram.org/bot'+env.TELEGRAM_REPLIES_BOT_TOKEN+'/sendMessage',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(6000),headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:value.chat,text:'Someone replied to your AuroNet2 post.\n\n'+origin+path,link_preview_options:{is_disabled:true}})});
   if(!response.ok)console.warn('Telegram reply alert could not be sent.');
  }catch{console.warn('Telegram reply alert could not be sent.');}
 }
 const cleanup=env=>env.DB.prepare("DELETE FROM auronet_settings WHERE (key LIKE 'telegram-replies-pair:%' OR key LIKE 'telegram-replies-delivery:%' OR key LIKE 'telegram-contact-pair:%') AND CASE WHEN json_valid(value) THEN json_extract(value,'$.expires') END<?").bind(Date.now());
 return {base,webhook,status,api,receive,emit,cleanup,readHook,ready,canonical,state,safeChat};
}
