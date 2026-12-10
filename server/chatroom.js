// Member-only conversations. The original message namespace remains General.
export function createChatroom({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit,reactionEmojis=new Set()}){
 const prefix='chatroom-message:',upper='chatroom-message;',base='/api/chatroom';
 const topicsPrefix='chatroom-topic:',topicsUpper='chatroom-topic;',threadPrefix='chatroom-thread:',threadUpper='chatroom-thread;';
 const keep=7*86400000,visible=60,stored=300,maxTopics=60,maxReactors=512;
 const uuid='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
 const topicPattern=new RegExp('^'+uuid+'$'),idPattern=new RegExp('^\\d{13}-'+uuid+'$');
 const unsafe=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/;
 const timestamp=time=>String(time).padStart(13,'0');
 const boundary=(space,time)=>space.prefix+timestamp(time)+'-';
 const moderator=user=>user.role==='Moderator'||user.role==='Admin';
 const owner=(data,user)=>data.actor===user.actor;
 const canRemove=(data,user)=>owner(data,user)||moderator(user);
 const nameFor=user=>String(user.name??'Member').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100)||'Member';
 const query=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
 const cleanup=(env,time=Date.now())=>query(env,'DELETE FROM auronet_settings WHERE (key>=? AND key<?) OR (key>=? AND key<? AND substr(key,?,13)<?)',prefix,boundary({prefix},time-keep),threadPrefix,threadUpper,threadPrefix.length+38,timestamp(time-keep));
 const messageFor=(id,data,user)=>({id,text:data.text,author:data.author,at:Number(id.slice(0,13)),mine:owner(data,user),canRemove:canRemove(data,user),reactions:reactionsFor(data,user),...(data.editedAt?{editedAt:data.editedAt}:{})});
 function reactionsFor(data,user){
  const counts={};let mine=null;
  for(const [actor,emoji] of Object.entries(data.reactions??{})){
   if(!reactionEmojis.has(emoji))continue;
   counts[emoji]=(counts[emoji]??0)+1;
   if(actor===user.actor)mine=emoji;
  }
  return {counts,mine};
 }
 function requireMember(user){
  if(!user||user.isPublic||!user.memberId||!user.actor||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 }
 async function roomFor(env,id){
  if(id==null)return {prefix,upper};
  if(typeof id!=='string'||!topicPattern.test(id)||!await query(env,'SELECT value FROM auronet_settings WHERE key=?',topicsPrefix+id).first())throw new HttpError(404,'Topic not found.');
  return {prefix:threadPrefix+id+':',upper:threadPrefix+id+';'};
 }
 async function rowFor(env,room,id){
  if(typeof id!=='string'||!idPattern.test(id)||Number(id.slice(0,13))<Date.now()-keep)return null;
  const key=room.prefix+id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  return row?{key,value:row.value}:null;
 }
 async function get(env,user,topic,id){
  await rateLimit(env,user,'chatroom-read',24,60);
  const room=await roomFor(env,topic);
  const {results}=await query(env,'SELECT key,value FROM auronet_settings WHERE key>=? AND key<? ORDER BY key DESC LIMIT ?',boundary(room,Date.now()-keep),room.upper,visible).all();
  let missingMessage=false;
  if(id!==null&&!results.some(row=>row.key===room.prefix+id)){
   const target=await rowFor(env,room,id);
   if(target){if(results.length===visible)results.pop();results.push(target);}
   else missingMessage=true;
  }
  const messages=await Promise.all(results.reverse().map(async ({key,value})=>messageFor(key.slice(room.prefix.length),await decrypt(env,value,key),user)));
  return json({messages,...(missingMessage?{missingMessage}:{})});
 }
 function validatedText(value){
  const text=typeof value==='string'?value.trim().normalize('NFC'):'';
  if(!text||text.length>1000||unsafe.test(text))throw new HttpError(400,'Write a message of 1 to 1,000 characters.');
  return text;
 }
 async function send(request,env,user){
  const data=await readBody(request,6000);
  exactFields(data,['text','topic']);
  const text=validatedText(data.text);
  await rateLimit(env,user,'chatroom-send-minute',8,60);
  await rateLimit(env,user,'chatroom-send-hour',70,3600);
  const room=await roomFor(env,data.topic);
  const time=Date.now(),id=timestamp(time)+'-'+crypto.randomUUID(),key=room.prefix+id;
  const value={text,author:nameFor(user),actor:user.actor};
  await env.DB.batch([
   query(env,'INSERT INTO auronet_settings (key,value) VALUES (?,?)',key,await encrypt(env,value,key)),
   cleanup(env,time),
   query(env,'DELETE FROM auronet_settings WHERE key IN (SELECT key FROM auronet_settings WHERE key>=? AND key<? ORDER BY key DESC LIMIT -1 OFFSET ?)',room.prefix,room.upper,stored)
  ]);
  return json({message:messageFor(id,value,user)},201);
 }
 async function topics(request,env,user){
  if(request.method==='GET'){
   await rateLimit(env,user,'chatroom-topics-read',24,60);
   const {results}=await query(env,'SELECT key,value FROM auronet_settings WHERE key>=? AND key<? ORDER BY key LIMIT ?',topicsPrefix,topicsUpper,maxTopics).all();
   const entries=await Promise.all(results.map(async ({key,value})=>({id:key.slice(topicsPrefix.length),title:(await decrypt(env,value,key)).title})));
   return json({topics:entries.sort((a,b)=>a.title.localeCompare(b.title))});
  }
  if(request.method!=='POST')throw new HttpError(405,'Use GET or POST.');
  const body=await readBody(request,1024);
  exactFields(body,['title']);
  const title=typeof body.title==='string'?body.title.normalize('NFC').trim().replace(/\s+/g,' '):'';
  if(!title||title.length>80||/[\p{Cc}\p{Cf}]/u.test(title)||title.toLowerCase()==='general')throw new HttpError(400,'Enter a topic name of 1 to 80 characters other than General.');
  await rateLimit(env,user,'chatroom-topic-create',3,3600);
  const id=crypto.randomUUID(),key=topicsPrefix+id;
  const result=await query(env,'INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE (SELECT count(*) FROM auronet_settings WHERE key>=? AND key<?)<?',
   key,await encrypt(env,{title},key),topicsPrefix,topicsUpper,maxTopics).run();
  if(!result.meta.changes)throw new HttpError(409,'This chatroom has reached its topic limit.');
  return json({topic:{id,title}},201);
 }
 async function spotlight(request,env,user){
  if(request.method!=='GET')throw new HttpError(405,'Use GET.');
  await rateLimit(env,user,'chatroom-spotlight-read',15,60);
  const cutoff=Date.now()-86400000,start=threadPrefix.length+38,idStart=threadPrefix.length+1;
  const [named,general]=await Promise.all([
   query(env,"SELECT substr(key,?,36) AS id,count(*) AS amount,max(substr(key,?,13)) AS recent FROM auronet_settings WHERE key>=? AND key<? AND substr(key,?,13)>=? GROUP BY id ORDER BY amount DESC,recent DESC,id ASC LIMIT 1",idStart,start,threadPrefix,threadUpper,start,timestamp(cutoff)).first(),
   query(env,"SELECT count(*) AS amount FROM auronet_settings WHERE key>=? AND key<?",boundary({prefix},cutoff),upper).first()
  ]);
  if(named&&named.amount>=general.amount&&topicPattern.test(named.id)){
   const key=topicsPrefix+named.id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
   if(row){
    const {title}=await decrypt(env,row.value,key);
    if(typeof title==='string'&&title.trim())return json({topic:{id:named.id,title,hot:named.amount>=2}});
   }
  }
  return json({topic:general.amount?{id:'',title:'General',hot:general.amount>=2}:null});
 }
 async function change(env,room,id,apply){
  for(let i=0;i<5;i++){
   const row=await rowFor(env,room,id);
   if(!row)throw new HttpError(404,'Message not found.');
   const old=await decrypt(env,row.value,row.key),next=apply(old);
   if(next===old)return old;
   const value=await encrypt(env,next,row.key);
   const result=await query(env,'UPDATE auronet_settings SET value=? WHERE key=? AND value=?',value,row.key,row.value).run();
   if(result.meta.changes)return next;
  }
  throw new HttpError(409,'Message changed. Please try again.');
 }
 async function edit(request,env,user,room,id){
  await rateLimit(env,user,'chatroom-edit',12,60);
  const body=await readBody(request,6000);
  exactFields(body,['text','editedAt']);
  const text=validatedText(body.text);
  if(!Number.isSafeInteger(body.editedAt)||body.editedAt<0)throw new HttpError(400,'Refresh the message before editing.');
  const data=await change(env,room,id,old=>{
   if(!owner(old,user))throw new HttpError(404,'Message not found.');
   if((old.editedAt??0)!==body.editedAt)throw new HttpError(409,'This message already changed. Refresh it before editing.');
   return text===old.text?old:{...old,text,editedAt:Math.max(Date.now(),body.editedAt+1)};
  });
  return json({message:messageFor(id,data,user)});
 }
 async function react(request,env,user,room,id){
  await rateLimit(env,user,'chatroom-react',40,60);
  const body=await readBody(request,256);
  exactFields(body,['emoji']);
  const emoji=body.emoji;
  if(emoji!==null&&!reactionEmojis.has(emoji))throw new HttpError(400,'Choose an available emoji.');
  const data=await change(env,room,id,old=>{
   const byActor=Object.assign(Object.create(null),old.reactions);
   if((byActor[user.actor]??null)===emoji)return old;
   if(emoji===null)delete byActor[user.actor];
   else {
    if(!Object.hasOwn(byActor,user.actor)&&Object.keys(byActor).length>=maxReactors)throw new HttpError(409,'This message has reached its reaction limit.');
    byActor[user.actor]=emoji;
   }
   return {...old,reactions:byActor};
  });
  return json(reactionsFor(data,user));
 }
 async function remove(request,env,user,room,id,requestId){
  await rateLimit(env,user,'chatroom-remove',12,60);
  const body=await readBody(request,128);
  exactFields(body,['confirm']);
  if(body.confirm!==true)throw new HttpError(400,'Confirm before removing the message.');
  const row=await rowFor(env,room,id);
  if(!row||!canRemove(await decrypt(env,row.value,row.key),user))throw new HttpError(404,'Message not found.');
  await query(env,'DELETE FROM auronet_settings WHERE key=?',row.key).run();
  await audit(env,user,'chatroom.message.remove','success',requestId);
  return json({removed:true});
 }
 async function api(request,env,user,path,requestId){
  requireMember(user);
  const params=new URL(request.url).searchParams,topic=params.get('topic');
  if(path===base){
   if(request.method==='GET')return get(env,user,topic,params.get('message'));
   if(request.method==='POST')return send(request,env,user);
   throw new HttpError(405,'Use GET or POST.');
  }
  if(path===base+'/topics')return topics(request,env,user);
  if(path===base+'/spotlight')return spotlight(request,env,user);
  const match=/^\/api\/chatroom\/([^/]+)(?:\/(remove|reactions))?$/.exec(path);
  if(match){
   const [,id,action]=match;
   if(!action&&request.method==='PUT')return edit(request,env,user,await roomFor(env,topic),id);
   if(action==='remove'&&request.method==='POST')return remove(request,env,user,await roomFor(env,topic),id,requestId);
   if(action==='reactions'&&request.method==='POST')return react(request,env,user,await roomFor(env,topic),id);
  }
  throw new HttpError(404,'Not found.');
 }
 return {api,cleanup};
}
