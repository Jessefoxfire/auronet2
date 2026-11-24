/* Profile changes always target the authenticated account. */
export function createProfile({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit,photos}) {
 const emojis=['🙂','😊','😎','🤗','🧑','👩','👨','🧘','🌻','🌸','🌺','🪷','🌿','🌳','🌴','🍀','🌍','☀️','🌈','⭐','✨','💚','🕊️','🦋','🐝','🐬','🐢','🐘','🦚','🐱','🐶','🦊','🎨','🎵','📚','🚲','🏡','🔥','🌊','🏵️'];
 const key=actor=>'profile:'+actor;
 async function read(env,actor){const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key(actor)).first();return row?await decrypt(env,row.value,key(actor)):{avatar:{kind:'initial'}};}
 async function readMany(env,actors){
  const profiles=new Map(),unique=[...new Set(actors)];
  for(let i=0;i<unique.length;i+=80){const keys=unique.slice(i,i+80).map(key),{results}=await env.DB.prepare('SELECT key,value FROM auronet_settings WHERE key IN ('+keys.map(()=>'?').join(',')+')').bind(...keys).all();await Promise.all(results.map(async row=>profiles.set(row.key.slice(8),(await decrypt(env,row.value,row.key)).avatar)));}
  return profiles;
 }
 async function save(env,user,avatar,requestId){
  const prior=await read(env,user.actor),profile={avatar};
  await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(user.actor),await encrypt(env,profile,key(user.actor))).run();
  if(prior.avatar.kind==='upload'&&prior.avatar.src!==avatar.src){try{await env.BUCKET.delete(prior.avatar.src.slice(1).replace('profile-media/','profile-photos/'));}catch{}}
  try{await audit(env,user,'profile.picture.update','success',requestId);}catch{console.error('Profile picture audit unavailable.');}return json({profile});
 }
 function imageUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/wikipedia\/commons\//.test(u.pathname)&&/\.(jpe?g|png|webp)$/i.test(u.pathname)?u.href:'';}catch{return '';}}
 const plain=value=>String(value||'').replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|#39);/g,m=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[m])).slice(0,300);
 async function search(request,env,user){
  await rateLimit(env,user,'profile-image-search',20,60);
  const q=new URL(request.url).searchParams.get('q')?.trim()||'lotus flower';if(q.length>80)throw new HttpError(400,'Use a shorter image search.');
  const url=new URL('https://commons.wikimedia.org/w/api.php');url.search=new URLSearchParams({action:'query',format:'json',generator:'search',gsrsearch:q+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'18',prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'320',iiextmetadatafilter:'Artist|LicenseShortName'});
  try{
   const r=await (env.PROFILE_IMAGE_FETCH||fetch)(url.href,{headers:{'User-Agent':'Auronet2/1.0 (community profile image search)'},signal:AbortSignal.timeout(12000),redirect:'manual'});if(!r.ok)throw Error();
   const reader=r.body.getReader(),chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>700000){await reader.cancel();throw Error();}chunks.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}const data=JSON.parse(new TextDecoder().decode(bytes));if(data.error)throw Error();
   const images=[];for(const page of Object.values(data.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0))){
    const info=page.imageinfo?.[0],src=imageUrl(info?.thumburl||info?.url),license=plain(info?.extmetadata?.LicenseShortName?.value);if(!src||!['image/jpeg','image/png','image/webp'].includes(info?.mime)||!(/^(?:CC0|CC BY|Public domain)/i.test(license)))continue;
    const title=plain(page.title).replace(/^File:/,''),source='https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title),credit=[plain(info.extmetadata?.Artist?.value),license].filter(Boolean).join(' · ');
    images.push({src,title,source,credit,selection:await encrypt(env,{src,title,source,credit,expires:Date.now()+1800000,actor:user.actor},'profile-image-choice')});if(images.length===12)break;
   }return json({images});
  }catch{throw new HttpError(503,'Internet image search is unavailable right now. Try again, upload a photo or choose an emoji.');}
 }
 async function api(request,env,user,path,requestId){
  if(user.isPublic)throw new HttpError(403,'Sign in with an approved account to change your profile picture.');
  if(path==='/api/profile'&&request.method==='GET')return json({profile:await read(env,user.actor),emojis});
  if(path==='/api/profile/images'&&request.method==='GET')return search(request,env,user);
  if(path==='/api/profile'&&request.method==='PUT'){
   const input=await readBody(request,10000);exactFields(input,['kind','emoji','selection']);let avatar;
   if(input.kind==='initial')avatar={kind:'initial'};
   else if(input.kind==='emoji'&&emojis.includes(input.emoji))avatar={kind:'emoji',emoji:input.emoji};
   else if(input.kind==='internet'){
    let choice;try{choice=await decrypt(env,input.selection,'profile-image-choice');}catch{throw new HttpError(400,'Select an image from the search results.');}
    if(choice.actor!==user.actor||choice.expires<Date.now()||!imageUrl(choice.src))throw new HttpError(400,'Search again and select an image.');
    avatar={kind:'internet',src:choice.src,title:choice.title,source:choice.source,credit:choice.credit};
   }else throw new HttpError(400,'Choose a photo or one of the available emojis.');
   return save(env,user,avatar,requestId);
  }
  if(path==='/api/profile/photo'&&request.method==='POST'){
   await rateLimit(env,user,'profile-photo',10,3600);const form=await photos.readForm(request);
   if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1)throw new HttpError(400,'Choose one profile photo.');const file=form.get('photo');
   if(!file||typeof file.arrayBuffer!=='function'||file.type!=='image/jpeg')throw new HttpError(400,'Choose a JPEG, PNG or WebP photo.');const image=photos.cleanJpeg(new Uint8Array(await file.arrayBuffer()));
   const suffix=user.actor+'/'+crypto.randomUUID()+'.jpg',objectKey='profile-photos/'+suffix;await env.BUCKET.put(objectKey,image,{httpMetadata:{contentType:'image/jpeg'}});
   try{return await save(env,user,{kind:'upload',src:'/profile-media/'+suffix},requestId);}catch(error){await env.BUCKET.delete(objectKey);throw error;}
  }throw new HttpError(404,'Not found.');
 }
 async function media(env,path){const match=path.match(/^\/profile-media\/([A-Za-z0-9_-]{43})\/([a-f0-9-]{36})\.jpg$/);if(!match)throw new HttpError(404,'Photo not found.');const profile=await read(env,match[1]);if(profile.avatar.kind!=='upload'||profile.avatar.src!==path)throw new HttpError(404,'Photo not found.');const object=await env.BUCKET.get(path.slice(1).replace('profile-media/','profile-photos/'));if(!object)throw new HttpError(404,'Photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg'}});}
 return {api,read,readMany,media};
}
