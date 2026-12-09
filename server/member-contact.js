export function createMemberContact({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit}){
 const key=actor=>'member-contact:'+actor;
 const closed=()=>({share:false,whatsapp:'',telegram:''});
 const allowed=user=>!user.isPublic&&['Admin','Moderator','User'].includes(user.role)&&!!user.actor;
 const number=/^\+[1-9][0-9]{6,14}$/,username=/^[A-Za-z0-9_]{5,32}$/;
 const reserved=new Set(['addemoji','addlist','addstickers','addstyle','addtheme','auction','auth','boost','call','confirmphone','contact','giftcode','invoice','joinchat','login','proxy','setlanguage','share','socks','web']);
 function validate(input){
  if(input===undefined)return null;
  if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Check your message options.');
  exactFields(input,['share','whatsapp','telegram']);
  if(typeof input.share!=='boolean')throw new HttpError(400,'Choose whether to share your contact links.');
  if(!input.share)return closed();
  if(typeof input.whatsapp!=='string'||input.whatsapp.length>40||typeof input.telegram!=='string'||input.telegram.length>100)throw new HttpError(400,'Check your WhatsApp number and Telegram username.');
  const whatsapp=input.whatsapp.trim().replace(/[ ().-]/g,''),telegram=input.telegram.trim().replace(/^@/,'').replace(/^(?:https:\/\/)?t\.me\/([A-Za-z0-9_]{5,32})\/?$/i,'$1').replace(/^(?:https:\/\/)?([A-Za-z0-9_]{5,32})\.t\.me\/?$/i,'$1');
  if(whatsapp&&!number.test(whatsapp))throw new HttpError(400,'Enter your WhatsApp number with a + and country code, or leave it blank.');
  if(telegram&&(!username.test(telegram)||reserved.has(telegram.toLowerCase())))throw new HttpError(400,'Enter a Telegram username or public profile link, or leave it blank.');
  if(!whatsapp&&!telegram)throw new HttpError(400,'Add a WhatsApp number or Telegram username to share.');
  return {share:true,whatsapp,telegram};
 }
 async function read(env,actor){
  const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key(actor)).first();
  return row?await decrypt(env,row.value,key(actor)):null;
 }
 async function save(env,actor,memberId,choices){
  if(!choices.share){await env.DB.prepare('DELETE FROM auronet_settings WHERE key=?').bind(key(actor)).run();return;}
  const payload=await encrypt(env,{memberId,...choices},key(actor));
  await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(actor),payload).run();
 }
 async function myOptions(request,env,user,telegramAutofill=false){
  if(!allowed(user))throw new HttpError(403,'Sign in with an approved account.');
  if(request.method==='GET'){
   const saved=await read(env,user.actor);
   return json({contact:saved?{share:saved.share===true,whatsapp:saved.whatsapp||'',telegram:saved.telegram||''}:closed(),...(telegramAutofill?{telegramAutofill:true}:{})});
  }
  if(request.method!=='PUT')throw new HttpError(405,'Use GET or PUT.');
  const contact=validate(await readBody(request,1000));await rateLimit(env,user,'contact-edit',10,600);
  await save(env,user.actor,user.memberId,contact);return json({contact});
 }
 async function authorOptions(env,user,actor){
  if(!allowed(user))throw new HttpError(403,'Sign in with an approved account.');
  if(!actor||actor===user.actor)return json({links:[]});
  const saved=await read(env,actor);if(!saved?.share)return json({links:[]});
  const member=await env.DB.prepare("SELECT provider_user_id FROM auronet_members WHERE id=? AND status='Approved'").bind(saved.memberId).first();
  if(!member?.provider_user_id||await digest(env,member.provider_user_id)!==actor)return json({links:[]});
  const links=[];
  if(number.test(saved.whatsapp))links.push({kind:'whatsapp',href:'https://wa.me/'+saved.whatsapp.slice(1)});
  if(username.test(saved.telegram)&&!reserved.has(saved.telegram.toLowerCase()))links.push({kind:'telegram',href:'https://t.me/'+saved.telegram});
  return json({links});
 }
 return {validate,read,save,myOptions,authorOptions};
}
