export function createLocalGuide({serviceRatings,HttpError,json,readBody,exactFields,textField,encrypt,decrypt,rateLimit,audit,photos,listContent}){
 const ids=/^[a-f0-9-]{36}$/,imagePattern=/^\/guide-media\/[a-f0-9]{64}\.jpg$/;
 const allowed=u=>{if(u.isPublic||!['Admin','Moderator','User'].includes(u.role))throw new HttpError(403,'An approved account is required.');};
 const generated=r=>r.source_key!==r.id;
 const editable=(r,u)=>u.role==='Admin'||r.owner_actor===u.actor&&!generated(r);
 const approvable=(r,u)=>u.role==='Admin'||r.owner_actor===u.actor&&!generated(r);
 async function output(env,r,u){return {...await decrypt(env,r.payload,'guide:'+r.id),id:r.id,status:r.status,version:r.version,createdAt:r.created_at,publishedAt:r.published_at,canEdit:editable(r,u),generated:generated(r),canApprove:r.status==='Pending'&&approvable(r,u)};}
 function validate(input){
  exactFields(input,['title','kind','provider','description','location','mapUrl','website','phone','email','images','version','publish']);
  if(input.publish!==undefined&&typeof input.publish!=='boolean')throw new HttpError(400,'Confirm whether to publish this entry.');
  const data=Object.fromEntries(Object.entries({title:120,provider:120,description:3000,location:250,mapUrl:1000,website:1000,phone:60,email:254}).map(([k,max])=>[k,textField(input[k]||'',max,['title','description','location'].includes(k))]));
  if(!['Product','Service'].includes(input.kind))throw new HttpError(400,'Choose product or service.');data.kind=input.kind;
  for(const key of ['mapUrl','website'])if(data[key]){let url;try{url=new URL(data[key]);}catch{throw new HttpError(400,'Enter a complete HTTPS '+(key==='mapUrl'?'map':'website')+' link.');}if(url.protocol!=='https:'||url.username||url.password)throw new HttpError(400,'Use a secure HTTPS link without login details.');if(key==='mapUrl'&&!['maps.google.com','maps.app.goo.gl','goo.gl','google.com','www.google.com','openstreetmap.org','www.openstreetmap.org','maps.apple.com'].includes(url.hostname))throw new HttpError(400,'Use a Google Maps, Apple Maps or OpenStreetMap location link.');data[key]=url.href;}
  if(data.email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(data.email))throw new HttpError(400,'Check the contact email.');
  data.images=input.images||[];if(!Array.isArray(data.images)||data.images.length>4||data.images.some(p=>typeof p!=='string'||!imagePattern.test(p)))throw new HttpError(400,'Choose up to four guide photos.');data.images=[...new Set(data.images)];return data;
 }
 async function insert(env,u,data,sourceKey='',publish=false){
  const id=crypto.randomUUID(),now=Date.now(),payload=await encrypt(env,{...data,author:u.name},'guide:'+id);
  const result=await env.DB.prepare("INSERT OR IGNORE INTO auronet_guide (id,owner_actor,payload,status,version,source_key,created_at,updated_at,published_at) SELECT ?,?,?,?,1,?,?,?,? WHERE (SELECT COUNT(*) FROM auronet_guide)<2000").bind(id,u.actor,payload,publish&&!sourceKey?'Published':'Pending',sourceKey||id,now,now,publish&&!sourceKey?now:0).run();return result.meta.changes?id:null;
 }
 async function sync(env,u,webSuggestions){
  await rateLimit(env,u,'guide-scan-hour',12,3600);let added=0;const {results:known}=await env.DB.prepare('SELECT source_key FROM auronet_guide').all(),seen=new Set(known.map(r=>r.source_key));
  for(const item of webSuggestions.slice(0,50)){const sourceKey='web:'+item.key;if(seen.has(sourceKey))continue;const data=validate(Object.fromEntries(['title','kind','provider','description','location','mapUrl','website','phone','email','images'].map(k=>[k,item[k]])));if(await insert(env,u,{...data,sourceUrl:item.sourceUrl,sourceLabel:item.sourceLabel,researchedAt:item.researchedAt,researchNote:item.researchNote},sourceKey))added++;}
  const {results}=await env.DB.prepare("SELECT id,payload FROM auronet_market_listings WHERE status='Active' ORDER BY created_at DESC LIMIT 200").all();
  for(const row of results){if(seen.has('market:'+row.id))continue;const p=await decrypt(env,row.payload,'market:'+row.id);if(p.kind==='Buy')continue;if(await insert(env,u,{title:p.title,description:p.description,kind:'Product',provider:p.sellerName||'',location:p.location||'',phone:p.phone||'',email:p.email||'',website:'',mapUrl:'',images:[],sourceUrl:'/buy-sell-donate/?listing='+row.id,sourceLabel:'Marketplace listing'},'market:'+row.id))added++;}
  for(const p of await listContent(env)){
   if(seen.has('post:'+p.id))continue;
   if(!/\b(shop|store|buy|sale|products?|services?|repair|plumb|electrician|carpenter|delivery|bakery|restaurant|grocer|workshop|massage|therapy)\b/i.test((p.title||'')+' '+(p.body||'')))continue;
   if(await insert(env,u,{title:(p.title||'Community recommendation').slice(0,120),description:(p.body||'').slice(0,3000),kind:/\b(service|repair|plumb|electrician|carpenter|massage|therapy)\b/i.test((p.title||'')+' '+(p.body||''))?'Service':'Product',provider:'',location:'',mapUrl:'',website:'',phone:'',email:'',images:[],sourceUrl:'/posts/'+p.id+'/',sourceLabel:'Community post'},'post:'+p.id))added++;
  }const pending=await env.DB.prepare("SELECT COUNT(*) AS n FROM auronet_guide WHERE status='Pending' AND source_key<>id").first();return json({added,pending:pending.n});
 }
 async function api(request,env,u,path,requestId,webSuggestions=[]){
  allowed(u);const admin=u.role==='Admin',url=new URL(request.url);
  if(path==='/api/local-guide/sync'&&request.method==='POST'){if(!admin)throw new HttpError(403,'Administrator access is required.');exactFields(await readBody(request),[]);return sync(env,u,webSuggestions);}
  if(path==='/api/local-guide/photo'&&request.method==='POST'){
   await rateLimit(env,u,'guide-photo-hour',20,3600);const form=await photos.readForm(request);if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1)throw new HttpError(400,'Choose one photo.');const file=form.get('photo');if(!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function'||file.size>1572864)throw new HttpError(400,'Choose a prepared photo under 1.5 MB.');const bytes=photos.cleanJpeg(new Uint8Array(await file.arrayBuffer())),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key='guide-media/'+hash+'.jpg';await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});return json({image:'/'+key},201);
  }
  if(path==='/api/local-guide'&&request.method==='GET'){
   const scope=url.searchParams.get('scope')||'published';if(!['published','mine','review','removed'].includes(scope))throw new HttpError(400,'Choose a guide view.');if(['review','removed'].includes(scope)&&!admin)throw new HttpError(403,'Administrator access is required.');
   const stmt=env.DB.prepare('SELECT * FROM auronet_guide WHERE '+(scope==='review'?"status='Pending' AND source_key<>id":scope==='removed'?"status='Removed'":scope==='mine'?'owner_actor=?':"status='Published'")+' ORDER BY '+(scope==='published'?'published_at':'created_at')+' DESC,id DESC LIMIT 2000');const {results}=await(scope==='mine'?stmt.bind(u.actor):stmt).all();let entries=await Promise.all(results.map(r=>output(env,r,u)));const q=(url.searchParams.get('q')||'').slice(0,200).trim().toLocaleLowerCase();if(q)entries=entries.filter(p=>[p.title,p.description,p.provider,p.location,p.kind].join(' ').toLocaleLowerCase().includes(q));await serviceRatings.load(env,u,'guide',entries.filter(p=>p.status==='Published'&&p.kind==='Service'));
   return json({entries,canReview:admin});
  }
  const rate=path.match(/^\/api\/local-guide\/([a-f0-9-]{36})\/(rating|reviews)$/);
  if(rate){
   const row=await env.DB.prepare("SELECT * FROM auronet_guide WHERE id=? AND status='Published'").bind(rate[1]).first();
   if(!row||(await output(env,row,u)).kind!=='Service')throw new HttpError(404,'Service not found.');
   return serviceRatings[rate[2]==='reviews'?'reviews':'save'](request,env,u,'guide',row.id);
  }
  const m=path.match(/^\/api\/local-guide\/([a-f0-9-]{36})(?:\/(approve|remove|restore))?$/),creating=path==='/api/local-guide'&&request.method==='POST';if(!creating&&(!m||!ids.test(m[1])))throw new HttpError(404,'Guide entry not found.');
  if(!creating&&request.method!==(m[2]?'POST':'PUT'))throw new HttpError(405,'Method not allowed.');
  const input=await readBody(request,18000);if(creating){await rateLimit(env,u,'guide-create-day',20,86400);const data=validate(input),id=await insert(env,u,data,'',input.publish===true);if(!id)throw new HttpError(409,'The guide entry limit has been reached.');await audit(env,u,'guide.suggest','success',requestId);return json({entry:await output(env,await env.DB.prepare('SELECT * FROM auronet_guide WHERE id=?').bind(id).first(),u)},201);}
  const row=await env.DB.prepare('SELECT * FROM auronet_guide WHERE id=?').bind(m[1]).first();if(!row||!editable(row,u))throw new HttpError(404,'Guide entry not found.');if(input.version!==row.version)throw new HttpError(409,'This entry changed. Reload before saving.');
  let data=await decrypt(env,row.payload,'guide:'+row.id),status=row.status,published=row.published_at;
  if(m[2]){exactFields(input,['version','confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm this action.');if(m[2]==='approve'){if(!approvable(row,u))throw new HttpError(403,'Generated suggestions require admin approval.');if(row.status!=='Pending')throw new HttpError(409,'Only pending suggestions can be approved.');validate(Object.fromEntries(['title','kind','provider','description','location','mapUrl','website','phone','email','images'].map(k=>[k,data[k]])));status='Published';published=Date.now();}else status=m[2]==='restore'?'Pending':'Removed';}
  else{if(generated(row)&&input.publish===true)throw new HttpError(403,'Generated suggestions must be approved separately by an admin.');const edited=validate(input);data={...data,...edited};status=!generated(row)&&input.publish===true?'Published':'Pending';if(status==='Published'&&!published)published=Date.now();}
  const payload=await encrypt(env,data,'guide:'+row.id),r=await env.DB.prepare('UPDATE auronet_guide SET payload=?,status=?,published_at=?,version=version+1,updated_at=? WHERE id=? AND version=?').bind(payload,status,published,Date.now(),row.id,row.version).run();if(!r.meta.changes)throw new HttpError(409,'This entry changed. Reload before saving.');await audit(env,u,'guide.'+(m[2]||'edit'),'success',requestId);return json({entry:await output(env,await env.DB.prepare('SELECT * FROM auronet_guide WHERE id=?').bind(row.id).first(),u)});
 }
 async function media(env,u,path){allowed(u);if(!imagePattern.test(path))throw new HttpError(404,'Photo not found.');const {results}=await env.DB.prepare("SELECT * FROM auronet_guide WHERE status='Published' OR owner_actor=? OR ?='Admin' LIMIT 2000").bind(u.actor,u.role).all();let found=false;for(const r of results)if((await decrypt(env,r.payload,'guide:'+r.id)).images?.includes(path)){found=true;break;}if(!found)throw new HttpError(404,'Photo not found.');const object=await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg'}});}
 return {api,media};
}
