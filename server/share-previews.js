// Public share cards contain only a separately approved, immutable metadata snapshot.
export function createSharePreviews({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,loadSource,automaticPost}){
 const site='https://www.auronet2.com',prefix='share-preview:',end='share-preview;',maxActive=1000,maxImage=300000;
 const uuid='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',idPattern=new RegExp('^'+uuid+'$'),codes={post:'p',listing:'l',topic:'t'},kinds={p:'post',l:'listing',t:'topic'};
 const publicPath=new RegExp('^/share/preview/([plt])-('+uuid+')-('+uuid+')/(image[.]jpg)?$');
 const enc=new TextEncoder();
 const safeHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
 const prepared=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
 const storageKey=(kind,id)=>prefix+kind+':'+id;
 const urlFor=(kind,id,token)=>site+'/share/preview/'+codes[kind]+'-'+id+'-'+token+'/';
 const esc=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const member=user=>!!user&&!user.isPublic&&!!user.memberId&&!!user.id&&['Admin','Moderator','User'].includes(user.role);
 const owns=(source,user)=>source&&(source.ownerId===user.id||!!user.actor&&source.ownerActor===user.actor);
 const sameSource=(source,record)=>source&&source.path===record.path&&source.ownerId===record.ownerId&&source.ownerActor===record.ownerActor;
 function safeLocal(value){
  if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//')||/[\\\u0000-\u001f\u007f]/.test(value)||value.length>2048)return null;
  try{const url=new URL(value,site);return url.origin===site&&url.pathname!=='/'?url.pathname+url.search+url.hash:null;}catch{return null;}
 }
 async function sourceFor(env,kind,id){
  const entry=await loadSource(env,kind,id);
  if(!entry||!entry.ownerId&&!entry.ownerActor)return null;
  const title=typeof entry.title==='string'?entry.title.replace(/\s+/gu,' ').trim():null,path=safeLocal(entry.path);
  if(!title||title.length>500||!path)return null;
  const imageUrl=typeof entry.image==='function'?safeLocal(entry.imageUrl):null;
  return {title,path,ownerId:entry.ownerId||null,ownerActor:entry.ownerActor||null,imageUrl,image:imageUrl?entry.image:null,version:typeof entry.version==='string'||typeof entry.version==='number'?entry.version:null};
 }
 function sourceVersion(source){return JSON.stringify([source.title,source.path,source.imageUrl,source.ownerId,source.ownerActor,source.version]);}
 const sha256=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
 async function previewJpeg(source){
  if(!source.image)return null;
  let bytes;
  try{bytes=await source.image();}catch{return null;}
  return bytes instanceof Uint8Array&&bytes.length>=4&&bytes.length<=maxImage&&bytes[0]===255&&bytes[1]===216?bytes:null;
 }
 async function recordFor(env,key){
  const row=await prepared(env,'SELECT value FROM auronet_settings WHERE key=?',key).first();
  return row?decrypt(env,row.value,key):null;
 }
 function checked(kind,id){
  if(typeof kind!=='string'||typeof id!=='string'||!Object.hasOwn(codes,kind)||!idPattern.test(id))throw new HttpError(400,'Choose a valid item to share.');
 }
 function encode(bytes){
  let result='';
  for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result);
 }
 async function api(request,env,user){
  if(!member(user))throw new HttpError(403,'An approved account is required.');
  const method=request.method;
  if(!['GET','PUT'].includes(method))throw new HttpError(405,'Use GET or PUT.');
  await rateLimit(env,user,method==='PUT'?'share-preview-write':'share-preview-read',method==='PUT'?12:60,method==='PUT'?3600:60);
  const params=new URL(request.url).searchParams,input=method==='PUT'?await readBody(request,2048):{kind:params.get('kind'),id:params.get('id')};
  exactFields(input,['kind','id','enabled','confirm','version']);
  const {kind,id}=input;checked(kind,id);
  const mode=params.get('mode');
  if(method==='GET'&&kind==='post'&&(mode==='automatic'||mode==='landing')&&automaticPost){
   return json({automaticPreview:await automaticPost(env,id,{legacy:mode==='automatic'})},200,safeHeaders);
  }
  const key=storageKey(kind,id),source=await sourceFor(env,kind,id),canPublish=!!owns(source,user);
  const jpeg=canPublish?await previewJpeg(source):null;
  const candidate=canPublish?{title:source.title,version:await sha256(enc.encode(sourceVersion(source)+(jpeg?await sha256(jpeg):''))),...(jpeg?{imageUrl:source.imageUrl}:{})}:null;
  let record;
  if(method==='PUT'){
   if(typeof input.enabled!=='boolean')throw new HttpError(400,'Choose whether to show the preview.');
   if(!canPublish)throw new HttpError(403,'Only the author can change this preview.');
   if(!input.enabled){
    await prepared(env,'DELETE FROM auronet_settings WHERE key=?',key).run();
   }else{
    if(input.confirm!==true)throw new HttpError(400,'Confirm that anyone with the link can see this preview.');
    if(input.version!==candidate.version)throw new HttpError(409,'The title or image changed. Open Share again to review it.');
    const fresh=await sourceFor(env,kind,id);
    if(!fresh||sourceVersion(fresh)!==sourceVersion(source))throw new HttpError(409,'The title or image changed. Open Share again to review it.');
    record={title:source.title,path:source.path,ownerId:source.ownerId,ownerActor:source.ownerActor,image:jpeg?encode(jpeg):null,token:crypto.randomUUID()};
    const value=await encrypt(env,record,key);
    const result=await prepared(env,'INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM auronet_settings WHERE key=?) OR (SELECT COUNT(*) FROM auronet_settings WHERE key>=? AND key<?)<? ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,value,key,prefix,end,maxActive).run();
    if(!result?.meta?.changes)throw new HttpError(429,'There are too many published previews right now.');
   }
  }else record=await recordFor(env,key);
  const visible=sameSource(source,record??{})&&record?.token;
  const url=visible?urlFor(kind,id,record.token):null;
  return json({canPublish,candidate,preview:url?{url,title:record.title,...(record.image?{imageUrl:url+'image.jpg'}:{})}:null},200,safeHeaders);
 }
 async function publicPage(request,env,path){
  const method=request.method;
  if(!['GET','HEAD'].includes(method))return new Response(null,{status:405,headers:{...safeHeaders,allow:'GET, HEAD'}});
  const match=publicPath.exec(path);
  const notFound=()=>new Response(method==='HEAD'?null:'This preview is not available.',{status:404,headers:{...safeHeaders,'content-type':'text/plain; charset=utf-8'}});
  if(!match)return notFound();
  const [,code,id,token,wantsImage]=match,kind=kinds[code];
  let record,source;
  try{
   record=await recordFor(env,storageKey(kind,id));
   if(record?.token!==token)return notFound();
   source=await sourceFor(env,kind,id);
  }catch{return notFound();}
  if(!sameSource(source,record))return notFound();
  if(wantsImage){
   if(!record.image)return notFound();
   return new Response(method==='HEAD'?null:Uint8Array.from(atob(record.image),c=>c.charCodeAt(0)),{headers:{...safeHeaders,'content-type':'image/jpeg','cross-origin-resource-policy':'cross-origin'}});
  }
  const url=esc(urlFor(kind,id,token)),title=esc(record.title),destination=esc(record.path),image=url+'image.jpg';
  const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/share/ptdc-maze/preview.css"><meta property="og:type" content="website"><meta property="og:site_name" content="AuroNet2"><meta property="og:title" content="'+title+'"><meta property="og:url" content="'+url+'">'+(record.image?'<meta property="og:image" content="'+image+'"><meta property="og:image:type" content="image/jpeg"><meta name="twitter:card" content="summary_large_image">':'')+'</head><body><main>'+(record.image?'<img src="'+image+'" alt="">':'')+'<div class="invite"><p class="label">AuroNet2</p><h1>'+title+'</h1><a href="'+destination+'">Open on AuroNet2</a><p class="member-note">Sign in to see the full item.</p></div></main></body></html>';
  return new Response(method==='HEAD'?null:page,{headers:{...safeHeaders,'content-type':'text/html; charset=utf-8'}});
 }
 return {api,publicPage};
}
