// Member-only conversations. The original message namespace remains General.
export function createChatroom({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit,photos,reactionEmojis=new Set()}){
 const prefix='chatroom-message:',upper='chatroom-message;',base='/api/chatroom';
 const topicsPrefix='chatroom-topic:',topicsUpper='chatroom-topic;',threadPrefix='chatroom-thread:',threadUpper='chatroom-thread;';
 const photoPrefix='chatroom-photo:',bannerPrefix='chatroom-banner:',maxPhoto=500*1024;
 const maxText=3000,textBodyLimit=20*1024; // Room for JSON escapes and multipart captions without weakening the photo limit.
 const maxTopicTitle=160,topicTitleBodyLimit=4096;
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
 const cleanupRange=(env,stem,time)=>query(env,'DELETE FROM auronet_settings WHERE (key>=? AND key<?) OR (key>=? AND key<? AND substr(key,?,13)<?)',stem+prefix,boundary({prefix:stem+prefix},time-keep),stem+threadPrefix,stem+threadUpper,stem.length+threadPrefix.length+38,timestamp(time-keep));
 const cleanup=(env,time=Date.now())=>cleanupRange(env,'',time);
 const cleanupPhotos=(env,time=Date.now())=>cleanupRange(env,photoPrefix,time);
 const messagePath=(id,topic)=>base+'/media/message/'+id+(topic?'?topic='+topic:'');
 const bannerPath=(id,version)=>base+'/topics/'+id+'/banner?v='+version;
 const canManageTopic=(data,user)=>user.role==='Admin'||data.creator===user.actor;
 const bannerFor=(id,data)=>topicPattern.test(data.bannerVersion??'')?{banner:bannerPath(id,data.bannerVersion)}:{};
 const originalAliases=title=>[...new Set([title,title.split(/\s+[-–—]\s+|:\s+/)[0]].map(text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/^the\s+/,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')).filter(slug=>/^[a-z][a-z0-9-]{1,79}$/.test(slug)))];
 const aliasesFor=data=>Array.isArray(data.aliases)&&data.aliases.length?{aliases:data.aliases}:{};
 const topicFor=(id,data,user)=>({id,title:data.title,...bannerFor(id,data),...aliasesFor(data),...(canManageTopic(data,user)?{canEditBanner:true,canEditTitle:true}:{})});
 // Only this explicitly approved topic updates its public headline from the room.
 // Match its original aliases and return no other field or uploaded media.
 async function approvedPtdcHeadline(env,id){
  if(id!==undefined&&!topicPattern.test(id??''))return null;
  const headline=async row=>{
   try{
    const topic=await decrypt(env,row.value,row.key),title=validatedTitle(topic.title);
    const initial=aliasesFor(topic).aliases??originalAliases(title);
    return initial.includes('ptdc-maze')&&initial.includes('ptdc-maze-how-to-keep-track-when-prices-are-listed-nowhere')?title:null;
   }catch{return null;}
  };
  try{
   if(id){
    const key=topicsPrefix+id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
    if(!row||!await headline({key,value:row.value}))return null;
   }
   const {results}=await query(env,'SELECT key,value FROM auronet_settings WHERE key>=? AND key<? ORDER BY key LIMIT ?',topicsPrefix,topicsUpper,maxTopics).all();
   const matches=(await Promise.all(results.map(async row=>({key:row.key,title:await headline(row)})))).filter(row=>row.title);
   return matches.length===1&&(!id||matches[0].key===topicsPrefix+id)?matches[0].title:null;
  }catch{return null;}
 }
 async function shareSource(env,id){
  if(!topicPattern.test(id??''))return null;
  const key=topicsPrefix+id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  if(!row)return null;
  const item=await decrypt(env,row.value,key);
  if(!item.creator||!item.title?.trim())return null;
  const imageUrl=bannerFor(id,item).banner;
  return {title:item.title,ownerActor:item.creator,version:row.value,path:'/chatroom/?topic='+id,...(imageUrl?{imageUrl,async image(){
   const imageKey=bannerPrefix+id;
   const file=await query(env,'SELECT image.value FROM auronet_settings AS image JOIN auronet_settings AS topic ON topic.key=? AND topic.value=? WHERE image.key=?',key,row.value,imageKey).first();
   if(!file)throw new HttpError(409,'This topic changed. Reopen Share to confirm the current card.');
   const bytes=Uint8Array.from(atob(await decrypt(env,file.value,imageKey)),c=>c.charCodeAt(0));
   return photos.cleanJpeg(bytes);
  }}:{})};
 }
 const messageFor=(id,data,user,topic)=>({id,text:data.text,author:data.author,at:Number(id.slice(0,13)),mine:owner(data,user),canRemove:canRemove(data,user),reactions:reactionsFor(data,user),...(data.editedAt?{editedAt:data.editedAt}:{}),...(data.photo===true?{photo:messagePath(id,topic)}:{})});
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
  return {prefix:threadPrefix+id+':',upper:threadPrefix+id+';',topic:id};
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
  const messages=await Promise.all(results.reverse().map(async ({key,value})=>messageFor(key.slice(room.prefix.length),await decrypt(env,value,key),user,room.topic)));
  return json({messages,...(missingMessage?{missingMessage}:{})});
 }
 function validatedText(value,allowEmpty=false){
  const text=typeof value==='string'?value.trim().normalize('NFC'):'';
  if((typeof value!=='string'&&!(allowEmpty&&value===undefined))||(!text&&!allowEmpty)||text.length>maxText||unsafe.test(text))throw new HttpError(400,'Write a message of 1 to 3,000 characters.');
  return text;
 }
 async function photoForm(request,withData=false){
  if(Number(request.headers.get('content-length'))>maxPhoto+textBodyLimit+2048)throw new HttpError(413,'The prepared photo is too large.');
  const form=await photos.readForm(request);
  const expected=withData?['data','photo']:['photo'];
  if([...form.keys()].some(k=>!expected.includes(k))||expected.some(k=>form.getAll(k).length!==1))throw new HttpError(400,'Choose one photo.');
  const file=form.get('photo');
  if(!file||typeof file.arrayBuffer!=='function'||file.type!=='image/jpeg')throw new HttpError(400,'Choose one JPEG photo.');
  if(file.size>maxPhoto)throw new HttpError(413,'The prepared photo is too large.');
  let data;
  if(withData){
   const raw=form.get('data');
   if(typeof raw!=='string'||new TextEncoder().encode(raw).length>textBodyLimit)throw new HttpError(400,'The message form could not be read.');
   try{data=JSON.parse(raw);}catch{throw new HttpError(400,'The message form could not be read.');}
   if(!data||typeof data!=='object'||Array.isArray(data))throw new HttpError(400,'The message form could not be read.');
  }
  const bytes=photos.cleanJpeg(new Uint8Array(await file.arrayBuffer()));
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {data,image:btoa(binary)};
 }
 async function send(request,env,user){
  const multipart=/^multipart\/form-data(?:;|$)/i.test(request.headers.get('content-type')??'');
  let data,image;
  if(multipart){
   await rateLimit(env,user,'chatroom-photo-hour',12,3600);
   await rateLimit(env,{id:'chatroom-media'},'chatroom-photo-day',100,86400);
   ({data,image}=await photoForm(request,true));
  }else data=await readBody(request,textBodyLimit);
  exactFields(data,['text','topic']);
  const text=validatedText(data.text,!!image);
  await rateLimit(env,user,'chatroom-send-minute',8,60);
  await rateLimit(env,user,'chatroom-send-hour',70,3600);
  const room=await roomFor(env,data.topic);
  const time=Date.now(),id=timestamp(time)+'-'+crypto.randomUUID(),key=room.prefix+id,photoKey=photoPrefix+key;
  const value={text,author:nameFor(user),actor:user.actor,...(image?{photo:true}:{})};
  const trim='SELECT key FROM auronet_settings WHERE key>=? AND key<? ORDER BY key DESC LIMIT -1 OFFSET ?';
  await env.DB.batch([
   query(env,'INSERT INTO auronet_settings (key,value) VALUES (?,?)',key,await encrypt(env,value,key)),
   ...(image?[query(env,'INSERT INTO auronet_settings (key,value) VALUES (?,?)',photoKey,await encrypt(env,image,photoKey))]:[]),
   cleanup(env,time),
   cleanupPhotos(env,time),
   query(env,'DELETE FROM auronet_settings WHERE key IN (SELECT ?||key FROM ('+trim+'))',photoPrefix,room.prefix,room.upper,stored),
   query(env,'DELETE FROM auronet_settings WHERE key IN ('+trim+')',room.prefix,room.upper,stored)
  ]);
  return json({message:messageFor(id,value,user,room.topic)},201);
 }
 function imageResponse(image,method){
  return new Response(method==='HEAD'?null:Uint8Array.from(atob(image),c=>c.charCodeAt(0)),{headers:{
   'content-type':'image/jpeg','content-disposition':'inline; filename="chatroom-photo.jpg"',
   'cache-control':'private, no-store','x-content-type-options':'nosniff'
  }});
 }
 async function messagePhoto(request,env,topic,id){
  if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
  const room=await roomFor(env,topic),row=await rowFor(env,room,id);
  if(!row||(await decrypt(env,row.value,row.key)).photo!==true)throw new HttpError(404,'Photo not found.');
  const key=photoPrefix+row.key,photo=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  if(!photo)throw new HttpError(404,'Photo not found.');
  return imageResponse(await decrypt(env,photo.value,key),request.method);
 }
 async function banner(request,env,user,id,requestId){
  if(!topicPattern.test(id))throw new HttpError(404,'Topic not found.');
  const key=topicsPrefix+id,imageKey=bannerPrefix+id;
  if(['GET','HEAD'].includes(request.method)){
   const row=await query(env,'SELECT image.value FROM auronet_settings AS image JOIN auronet_settings AS topic ON topic.key=? WHERE image.key=?',key,imageKey).first();
   if(!row)throw new HttpError(404,'Photo not found.');
   return imageResponse(await decrypt(env,row.value,imageKey),request.method);
  }
  if(request.method!=='PUT')throw new HttpError(405,'Use GET or PUT.');
  const row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  if(!row)throw new HttpError(404,'Topic not found.');
  const old=await decrypt(env,row.value,key);
  if(!canManageTopic(old,user))throw new HttpError(403,'Only the topic creator or an administrator can change its cover.');
  await rateLimit(env,user,'chatroom-banner-hour',8,3600);
  const {image}=await photoForm(request),next={...old,bannerVersion:crypto.randomUUID()};
  const value=await encrypt(env,next,key),[updated]=await env.DB.batch([
   query(env,'UPDATE auronet_settings SET value=? WHERE key=? AND value=?',value,key,row.value),
   query(env,'INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE EXISTS (SELECT 1 FROM auronet_settings WHERE key=? AND value=?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',imageKey,await encrypt(env,image,imageKey),key,value)
  ]);
  if(!updated.meta.changes)throw new HttpError(409,'This topic changed. Try saving the banner again.');
  await audit(env,user,'chatroom.topic.banner','success',requestId);
  return json({topic:topicFor(id,next,user)});
 }
 function validatedTitle(value){
  const title=typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/g,' '):'';
  if(!title||title.length>maxTopicTitle||/[\p{Cc}\p{Cf}]/u.test(title)||title.toLowerCase()==='general')throw new HttpError(400,'Enter a topic name of 1 to '+maxTopicTitle+' characters other than General.');
  return title;
 }
 async function renameTopic(request,env,user,id,requestId){
  if(!topicPattern.test(id))throw new HttpError(404,'Topic not found.');
  if(request.method!=='PUT')throw new HttpError(405,'Use PUT.');
  const key=topicsPrefix+id,row=await query(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  if(!row)throw new HttpError(404,'Topic not found.');
  const old=await decrypt(env,row.value,key);
  if(!canManageTopic(old,user))throw new HttpError(403,'Only the topic creator or an administrator can edit its title.');
  await rateLimit(env,user,'chatroom-topic-rename',12,60);
  const body=await readBody(request,topicTitleBodyLimit);
  exactFields(body,['title','previousTitle']);
  const title=validatedTitle(body.title);
  if(title===old.title)return json({topic:topicFor(id,old,user)});
  const stale=()=>new HttpError(409,'This topic changed. Close and reopen the title editor before saving.');
  if(body.previousTitle!==old.title)throw stale();
  const next={...old,title,aliases:old.aliases??originalAliases(old.title)};
  const update=await query(env,'UPDATE auronet_settings SET value=? WHERE key=? AND value=?',await encrypt(env,next,key),key,row.value).run();
  if(!update.meta.changes)throw stale();
  await audit(env,user,'chatroom.topic.rename','success',requestId);
  return json({topic:topicFor(id,next,user)});
 }
 async function topics(request,env,user){
  if(request.method==='GET'){
   await rateLimit(env,user,'chatroom-topics-read',24,60);
   const {results}=await query(env,'SELECT key,value FROM auronet_settings WHERE key>=? AND key<? ORDER BY key LIMIT ?',topicsPrefix,topicsUpper,maxTopics).all();
   const entries=await Promise.all(results.map(async ({key,value})=>topicFor(key.slice(topicsPrefix.length),await decrypt(env,value,key),user)));
   return json({topics:entries.sort((a,b)=>a.title.localeCompare(b.title))});
  }
  if(request.method!=='POST')throw new HttpError(405,'Use GET or POST.');
  const body=await readBody(request,topicTitleBodyLimit);
  exactFields(body,['title']);
  const title=validatedTitle(body.title);
  await rateLimit(env,user,'chatroom-topic-create',3,3600);
  const id=crypto.randomUUID(),key=topicsPrefix+id,data={title,creator:user.actor};
  const result=await query(env,'INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE (SELECT count(*) FROM auronet_settings WHERE key>=? AND key<?)<?',
   key,await encrypt(env,data,key),topicsPrefix,topicsUpper,maxTopics).run();
  if(!result.meta.changes)throw new HttpError(409,'This chatroom has reached its topic limit.');
  return json({topic:topicFor(id,data,user)},201);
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
    const data=await decrypt(env,row.value,key),{title}=data;
    if(typeof title==='string'&&title.trim())return json({topic:{id:named.id,title,hot:named.amount>=2,...bannerFor(named.id,data),...aliasesFor(data)}});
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
  const body=await readBody(request,textBodyLimit);
  exactFields(body,['text','editedAt']);
  if(!Number.isSafeInteger(body.editedAt)||body.editedAt<0)throw new HttpError(400,'Refresh the message before editing.');
  const data=await change(env,room,id,old=>{
   if(!owner(old,user))throw new HttpError(404,'Message not found.');
   const text=validatedText(body.text,old.photo===true);
   if((old.editedAt??0)!==body.editedAt)throw new HttpError(409,'This message already changed. Refresh it before editing.');
   return text===old.text?old:{...old,text,editedAt:Math.max(Date.now(),body.editedAt+1)};
  });
  return json({message:messageFor(id,data,user,room.topic)});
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
  await query(env,'DELETE FROM auronet_settings WHERE key IN (?,?)',row.key,photoPrefix+row.key).run();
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
  const media=/^\/api\/chatroom\/media\/message\/([^/]+)$/.exec(path);
  if(media)return messagePhoto(request,env,topic,media[1]);
  const cover=/^\/api\/chatroom\/topics\/([^/]+)\/banner$/.exec(path);
  if(cover)return banner(request,env,user,cover[1],requestId);
  const named=/^\/api\/chatroom\/topics\/([^/]+)$/.exec(path);
  if(named)return renameTopic(request,env,user,named[1],requestId);
  const match=/^\/api\/chatroom\/([^/]+)(?:\/(remove|reactions))?$/.exec(path);
  if(match){
   const [,id,action]=match;
   if(!action&&request.method==='PUT')return edit(request,env,user,await roomFor(env,topic),id);
   if(action==='remove'&&request.method==='POST')return remove(request,env,user,await roomFor(env,topic),id,requestId);
   if(action==='reactions'&&request.method==='POST')return react(request,env,user,await roomFor(env,topic),id);
  }
  throw new HttpError(404,'Not found.');
 }
 return {api,cleanup,cleanupPhotos,approvedPtdcHeadline,shareSource};
}
