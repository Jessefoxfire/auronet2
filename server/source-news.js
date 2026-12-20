/* Source identities are admin-managed; the publishing account remains private. */
export function createSourceNews({postDocuments,HttpError,json,readBody,exactFields,textField,safeLink,requireAdmin,encrypt,decrypt,saveRecord,publicPostWithAvatar,validateDraft,rateLimit,audit,managementBackup,memberNotifications,groupRecords}){
 const prefix='news-source:';
 const nameKey=value=>value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const groupSource=group=>({id:group.id,kind:'group',groupId:group.id,name:group.name,description:group.description||'',website:'',image:group.image||'',version:group.version});
 async function catalog(env){
  const {results}=await env.DB.prepare('SELECT key,value FROM auronet_settings WHERE key LIKE ? ORDER BY key LIMIT 100').bind(prefix+'%').all(),saved=await Promise.all(results.map(async row=>({id:row.key.slice(prefix.length),...await decrypt(env,row.value,row.key)}))),byName=new Map(saved.map(source=>[nameKey(source.name),source])),identities=new Map(saved.map(source=>[source.id,source])),sources=[...saved];
  // Older posts may still reference a group hidden by a matching saved source.
  // Keep those IDs resolvable to the current publisher instead of its old snapshot.
  for(const group of await groupRecords(env)){if(identities.has(group.id))continue;const source=byName.get(nameKey(group.name));identities.set(group.id,source||groupSource(group));if(!source)sources.push(identities.get(group.id));}
  return {sources:sources.sort((a,b)=>a.name.localeCompare(b.name)),identities};
 }
 async function list(env){return (await catalog(env)).sources;}
 async function resolve(env){return (await catalog(env)).identities;}
 async function get(env,id){if(!/^[a-f0-9-]{36}$/.test(id||''))throw new HttpError(400,'Choose a news source.');const source=(await resolve(env)).get(id);if(!source)throw new HttpError(404,'This news source is unavailable.');return source;}
 async function api(request,env,user,path,requestId,ctx){
  if(user.isPublic)throw new HttpError(403,'An approved account is required.');
  if(path==='/api/news-sources'&&request.method==='GET')return json({sources:await list(env)});
  requireAdmin(user);
  if(path==='/api/admin/source-news'&&request.method==='POST'){
   await rateLimit(env,user,'publish-source-news',20,3600);const {input,file}=await postDocuments.submission(request);exactFields(input,['sourceId','type','title','body','image','images','video','link']);const type=input.type??'News';if(!['News','Announcement','General','Discussion','Question','Report','Newsletter','Good news','Blog'].includes(type))throw new HttpError(400,'Choose where this story appears.');const source=await get(env,input.sourceId);
   const fields=validateDraft({title:input.title,body:input.body,type:'Article',visibility:'Public',group:'',image:input.image||'',images:input.images,video:input.video||'',link:input.link||''},[]),id=crypto.randomUUID();
   const post=await postDocuments.save(env,user,id,null,file,undefined,null,document=>saveRecord(env,user,'content',id,{...fields,...(document?{document}:{}),type,status:'Published',priority:'Normal',author:source.name,sourceId:source.id,source,ownerId:user.id},0));
   await audit(env,user,'source-news.publish','success',requestId);const work=async()=>{try{await memberNotifications.emit(env,{id:'post:'+id,event:'news',title:post.title,path:'/posts/'+id+'/',sourceId:id});await managementBackup(env,user);}catch{console.error('News follow-up needs attention.');}};if(ctx?.waitUntil)ctx.waitUntil(work());else await work();return json({post:await publicPostWithAvatar(env,post,user)},201);
  }
  const creating=path==='/api/news-sources'&&request.method==='POST',match=path.match(/^\/api\/news-sources\/([a-f0-9-]{36})$/);
  if(!creating&&(!match||request.method!=='PUT'))throw new HttpError(404,'Source action not found.');
  await rateLimit(env,user,'news-source-save',30,3600);const input=await readBody(request,6000);exactFields(input,['name','website','description','image','version']);
  const id=creating?crypto.randomUUID():match[1],key=prefix+id,old=creating?null:await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first(),prior=old?await decrypt(env,old.value,key):null;
  if(!creating&&(!prior||input.version!==prior.version))throw new HttpError(409,'This source changed. Reload before saving.');
  const website=safeLink(textField(input.website??prior?.website??'',2000)),image=textField(input.image??prior?.image??'',120);
  if(image&&(!/^\/post-media\/[a-f0-9]{64}\.jpg$/.test(image)||!await env.BUCKET.head(image.slice(1))))throw new HttpError(400,'Choose an uploaded profile image, or leave it empty.');
  if(typeof input.name!=='string'||!input.name.trim())throw new HttpError(400,'Add a source name before saving.');
  const source={name:textField(input.name,100,true),website,description:textField(input.description??prior?.description??'',2000),image,version:(prior?.version||0)+1},value=await encrypt(env,source,key);
  const result=creating?await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) SELECT ?,? WHERE (SELECT COUNT(*) FROM auronet_settings WHERE key LIKE ?)<100').bind(key,value,prefix+'%').run():await env.DB.prepare('UPDATE auronet_settings SET value=? WHERE key=? AND value=?').bind(value,key,old.value).run();
  if(!result.meta.changes)throw new HttpError(409,'The source changed or the source limit was reached. Reload before saving.');await audit(env,user,creating?'news-source.create':'news-source.update','success',requestId);
  if(ctx?.waitUntil)ctx.waitUntil(managementBackup(env,user).catch(()=>console.error('Source backup needs attention.')));else await managementBackup(env,user);
  return json({source:{id,...source}},creating?201:200);
 }
 return {api,list,get,resolve};
}
