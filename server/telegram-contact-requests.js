// A single private message, not a general messaging relay. Telegram sees only a signed-in
// member's display name and the request controls. Message text stays in AuroNet2.
export function createTelegramContactRequests({link,HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit,textField}){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 const root='/api/contact-requests/', site='https://www.auronet2.com';
 const read=(env,key)=>env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first();
 const requestKey=id=>'telegram-contact-message:'+id, dupeKey=id=>'telegram-contact-pause:'+id;
 async function telegram(env,method,data){
  try{
   const response=await (env.TELEGRAM_REPLIES_FETCH||fetch)('https://api.telegram.org/bot'+env.TELEGRAM_REPLIES_BOT_TOKEN+'/'+method,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(6000),headers:{'content-type':'application/json'},body:JSON.stringify(data)});
   return {ok:response.ok&&(await response.json())?.ok===true,definite:response.status>=400&&response.status<500};
  }catch{return {ok:false,definite:false};}
 }
 async function recipient(env,actor){
  if(!actor)return null;
  const {value}=await link.state(env,actor);
  if(!value.enabled||!link.safeChat(value.chat)||!uuid.test(value.linkId||''))return null;
  const member=await env.DB.prepare("SELECT id,provider_user_id FROM auronet_members WHERE id=? AND status='Approved'").bind(value.memberId).first();
  if(!member?.provider_user_id||await digest(env,member.provider_user_id)!==actor)return null;
  return value;
 }
 async function available(request,env,user,actor){
  return link.ready(env)&&link.canonical(request)&&actor!==user.actor&&!!(await recipient(env,actor));
 }
 async function send(request,env,user,actor,stillAvailable){
  if(!link.ready(env)||!link.canonical(request)||!actor||actor===user.actor)throw new HttpError(404,'Telegram requests are not available for this member.');
  const target=await recipient(env,actor);
  if(!target)throw new HttpError(404,'Telegram requests are not available for this member.');
  const input=await readBody(request,8192);exactFields(input,['message']);
  const body=textField(input.message,1000,true);
  const sender=String(user.name||'An AuroNet2 member').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100)||'An AuroNet2 member';
  await rateLimit(env,user,'telegram-contact-send',5,86400);
  const cooldown=dupeKey(await digest(env,user.memberId+':'+target.memberId)),now=Date.now();
  const reserved=await env.DB.prepare("INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE json_extract(auronet_settings.value,'$.expires')<=?").bind(cooldown,JSON.stringify({expires:now+86400000}),now).run();
  if(!reserved.meta.changes)throw new HttpError(429,'You’ve already sent this member a request today.');
  await rateLimit(env,{id:'telegram-contact-recipient:'+target.memberId},'telegram-contact-receive',20,86400);
  const id=crypto.randomUUID(),key=requestKey(id);
  const expires=now+7*86400000;
  const envelope=async value=>JSON.stringify({expires,payload:await encrypt(env,value,key)});
  const value={actor,memberId:target.memberId,linkId:target.linkId,sender,body,status:'pending'};
  const pending=await envelope(value);
  await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').bind(key,pending).run();
  if((await recipient(env,actor))?.linkId!==target.linkId||stillAvailable&&!await stillAvailable())throw new HttpError(409,'This member is no longer available for contact requests.');
  const outcome=await telegram(env,'sendMessage',{
   chat_id:target.chat,text:sender+' wants to send you a message from AuroNet2. Accept?',
   link_preview_options:{is_disabled:true},
   reply_markup:{inline_keyboard:[[{text:'Accept',callback_data:'contact:a:'+id},{text:'Decline',callback_data:'contact:d:'+id}]]}
  });
  // If Telegram timed out, don't repeat the notification. A late delivery still works.
  if(!outcome.ok)throw new HttpError(502,outcome.definite?'Telegram couldn’t deliver the request.':'Telegram didn’t confirm delivery. Please don’t resend today.');
  return json({status:'sent'},201);
 }
 async function load(env,id){
  const key=requestKey(id),row=await read(env,key);
  if(!row)return null;
  const {expires,payload}=JSON.parse(row.value);
  if(expires<=Date.now())return null;
  return {key,row,expires,value:await decrypt(env,payload,key)};
 }
 async function handleCallback(env,callback){
  const match=/^contact:([ad]):([a-f0-9-]{36})$/.exec(callback?.data||'');
  if(!match||!uuid.test(match[2])||typeof callback.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(callback.id))return;
  const chat=callback.message?.chat,messageId=callback.message?.message_id;
  if(chat?.type!=='private'||!Number.isSafeInteger(chat.id)||chat.id!==callback.from?.id||callback.from.is_bot||!Number.isSafeInteger(messageId))return;
  const result=await load(env,match[2]);
  const value=result?.value,target=value?await recipient(env,value.actor):null;
  if(!target||target.chat!==String(chat.id)||target.memberId!==value.memberId||target.linkId!==value.linkId){
   await telegram(env,'answerCallbackQuery',{callback_query_id:callback.id,text:'This request isn’t available.'});return;
  }
  const accept=match[1]==='a',next=accept?'accepted':'declined';
  if(value.status==='pending'){
   const updated={...value,status:next,...(accept?{}:{body:''})};
   const packed=JSON.stringify({expires:result.expires,payload:await encrypt(env,updated,result.key)});
   await env.DB.prepare('UPDATE auronet_settings SET value=? WHERE key=? AND value=?').bind(packed,result.key,result.row.value).run();
  }
  const persisted=(await load(env,match[2]))?.value?.status;
  if(persisted!=='accepted'&&persisted!=='declined'){
   await telegram(env,'answerCallbackQuery',{callback_query_id:callback.id,text:'This request isn’t available.'});return;
  }
  const accepted=persisted==='accepted';
  await Promise.all([
   telegram(env,'answerCallbackQuery',{callback_query_id:callback.id,text:accepted?'Request accepted':'Request declined'}),
   telegram(env,'editMessageText',{chat_id:chat.id,message_id:messageId,
    text:accepted?'Request accepted. Read the message privately on AuroNet2.':'Request declined. No message was shared.',
    link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:accepted?[[{text:'Read on AuroNet2',url:site+'/profile/?contactRequest='+match[2]}]]:[]}})
  ]);
 }
 async function open(request,env,user,id){
  if(request.method!=='GET'||!link.canonical(request)||user.isPublic||!uuid.test(id))throw new HttpError(404,'Message not found.');
  const result=await load(env,id),value=result?.value;
  if(!value||value.status!=='accepted'||value.actor!==user.actor||value.memberId!==user.memberId)throw new HttpError(404,'This message isn’t available.');
  const target=await recipient(env,user.actor);
  if(target?.linkId!==value.linkId)throw new HttpError(404,'This message isn’t available.');
  return json({sender:value.sender,message:value.body});
 }
 const cleanup=env=>env.DB.prepare("DELETE FROM auronet_settings WHERE (key LIKE 'telegram-contact-message:%' OR key LIKE 'telegram-contact-pause:%') AND CASE WHEN json_valid(value) THEN json_extract(value,'$.expires') END<=?").bind(Date.now());
 return {root,send,available,handleCallback,open,cleanup};
}
