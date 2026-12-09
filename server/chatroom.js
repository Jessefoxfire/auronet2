// One members-only room, using the existing settings store. Message contents
// and the author's identity are encrypted; the sortable key contains only time and a UUID.
export function createChatroom({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit}){
 const prefix='chatroom-message:',upper='chatroom-message;',base='/api/chatroom';
 const keep=7*86400000,visible=60,stored=300;
 const idPattern=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const boundary=time=>prefix+String(time).padStart(13,'0')+'-';
 const moderator=user=>user.role==='Moderator'||user.role==='Admin';
 const owner=(data,user)=>data.actor===user.actor;
 const canRemove=(data,user)=>owner(data,user)||moderator(user);
 const messageFor=(id,data,user)=>({id,text:data.text,author:data.author,at:Number(id.slice(0,13)),mine:owner(data,user),canRemove:canRemove(data,user)});
 const nameFor=user=>String(user.name??'Member').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100)||'Member';
 const query=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
 const cleanup=(env,time=Date.now())=>query(env,'DELETE FROM auronet_settings WHERE key>=? AND key<?',prefix,boundary(time-keep));
 function requireMember(user){
  if(!user||user.isPublic||!user.memberId||!user.actor||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 }
 async function get(env,user){
  await rateLimit(env,user,'chatroom-read',24,60);
  const {results}=await query(env,'SELECT key,value FROM auronet_settings WHERE key>=? AND key<? ORDER BY key DESC LIMIT ?',boundary(Date.now()-keep),upper,visible).all();
  const messages=await Promise.all(results.reverse().map(async ({key,value})=>{
   const id=key.slice(prefix.length);
   return messageFor(id,await decrypt(env,value,key),user);
  }));
  return json({messages});
 }
 async function send(request,env,user){
  const data=await readBody(request,6000);
  exactFields(data,['text']);
  const text=typeof data.text==='string'?data.text.trim().normalize('NFC'):'';
  if(!text||text.length>1000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/.test(text))throw new HttpError(400,'Write a message of 1 to 1,000 characters.');
  await rateLimit(env,user,'chatroom-send-minute',8,60);
  await rateLimit(env,user,'chatroom-send-hour',70,3600);
  const time=Date.now(),id=String(time)+'-'+crypto.randomUUID(),key=prefix+id;
  const value={text,author:nameFor(user),actor:user.actor};
  const encrypted=await encrypt(env,value,key);
  await env.DB.batch([
   query(env,'INSERT INTO auronet_settings (key,value) VALUES (?,?)',key,encrypted),
   cleanup(env,time),
   query(env,'DELETE FROM auronet_settings WHERE key IN (SELECT key FROM auronet_settings WHERE key>=? AND key<? ORDER BY key DESC LIMIT -1 OFFSET ?)',prefix,upper,stored)
  ]);
  return json({message:messageFor(id,value,user)},201);
 }
 async function remove(request,env,user,id,requestId){
  await rateLimit(env,user,'chatroom-remove',12,60);
  const data=await readBody(request,128);
  exactFields(data,['confirm']);
  if(data.confirm!==true)throw new HttpError(400,'Confirm before removing the message.');
  if(!idPattern.test(id)||Number(id.slice(0,13))<Date.now()-keep)throw new HttpError(404,'Message not found.');
  const key=prefix+id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  if(!row||!canRemove(await decrypt(env,row.value,key),user))throw new HttpError(404,'Message not found.');
  await query(env,'DELETE FROM auronet_settings WHERE key=?',key).run();
  await audit(env,user,'chatroom.message.remove','success',requestId);
  return json({removed:true});
 }
 async function api(request,env,user,path,requestId){
  requireMember(user);
  if(path===base){
   if(request.method==='GET')return get(env,user);
   if(request.method==='POST')return send(request,env,user);
   throw new HttpError(405,'Use GET or POST.');
  }
  const id=/^\/api\/chatroom\/([^/]+)\/remove$/.exec(path)?.[1];
  if(id&&request.method==='POST')return remove(request,env,user,id,requestId);
  throw new HttpError(404,'Not found.');
 }
 return {api,cleanup};
}
