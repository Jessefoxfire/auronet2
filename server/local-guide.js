export function createLocalGuide({directory,serviceRatings,HttpError,json,readBody,exactFields,textField,encrypt,decrypt,rateLimit,audit,photos,listContent}){
 const ids=/^[a-f0-9-]{36}$/,imagePattern=/^\/guide-media\/[a-f0-9]{64}\.jpg$/;
 const allowed=u=>{if(u.isPublic||!['Admin','Moderator','User'].includes(u.role))throw new HttpError(403,'An approved account is required.');};
 const generated=r=>r.source_key!==r.id;
 const editable=(r,u)=>u.role==='Admin'||r.owner_actor===u.actor&&!generated(r);
 const approvable=(r,u)=>u.role==='Admin'||r.owner_actor===u.actor&&!generated(r);
 const mapHosts=['maps.google.com','maps.google.co.in','www.google.co.in','google.co.in','maps.app.goo.gl','goo.gl','google.com','www.google.com','openstreetmap.org','www.openstreetmap.org','maps.apple.com'];
 function mapLink(text){
  for(const match of String(text||'').matchAll(/https:\/\/[^\s<>"']+/gi)){
   try{
    const url=new URL(match[0].replace(/[.,;]+$/,''));
    if(!url.username&&!url.password&&!url.port&&mapHosts.includes(url.hostname)&&url.href.length<=1000)return url;
   }catch{}
  }
 }
 function addressFromLink(link){
  if(!link)return '';
  const place=link.pathname.match(/^\/maps\/(?:place|search)\/([^/]+)/)?.[1];
  try{return link.searchParams.get('address')||link.searchParams.get('query')||link.searchParams.get('q')||(place?decodeURIComponent(place.replace(/\+/g,' ')):'');}catch{return '';}
 }
 function locationDetails(location='',mapUrl='',body=''){
  const link=mapLink(mapUrl)||mapLink(location)||mapLink(body);
  const labelled=body.match(/(?:^|\n)\s*(?:address|location|venue)\s*[:–-]\s*([^\n]+)/i)?.[1];
  let address=String(location||labelled||'').replace(/https:\/\/\S+/gi,'').trim();
  // Some pasted place previews concatenate the name, address and Maps hostname.
  if(/maps\.app\.goo\.gl\/?$/i.test(address))
   address=address.replace(/maps\.app\.goo\.gl\/?$/i,'').replace(/([a-z])([A-Z][a-z]+\s+(?:College|Street|Rd|Road|Lane)\b)/g,'$1, $2');
  address=address.replace(/^(?:address|location|venue)\s*:\s*/i,'').replace(/[\s·|,]+$/,'').trim();
  return {location:(address||addressFromLink(link)).slice(0,250),mapUrl:mapUrl||link?.href||''};
 }
 const googlePlace=url=>url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(
  url.hostname==='maps.app.goo.gl'||url.hostname==='goo.gl'&&url.pathname.startsWith('/maps/')||
  ['maps.google.com','maps.google.co.in'].includes(url.hostname)||['google.com','www.google.com','google.co.in','www.google.co.in'].includes(url.hostname)&&/^\/maps(?:\/|$)/.test(url.pathname));
 async function limitedBytes(response,limit){
  if(!response.body||Number(response.headers.get('content-length'))>limit)return null;
  const reader=response.body.getReader(),chunks=[];let size=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.length;if(size>limit){await reader.cancel();return null;}
   chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return bytes;
 }
 function placeTags(html){
  const tags={};
  const decode=s=>s.replace(/&(?:amp|quot|#39|#x27|nbsp|middot|#183);/gi,m=>({'&amp;':'&','&quot;':'"','&#39;':"'",'&#x27;':"'",'&nbsp;':' ','&middot;':'·','&#183;':'·'})[m.toLowerCase()]);
  for(const tag of html.match(/<meta\s[^>]{1,4096}>/gi)||[]){
   const key=tag.match(/(?:property|name)=["']og:(title|description|image)["']/i)?.[1];
   const value=tag.match(/content=(["'])(.*?)\1/i)?.[2];
   if(key&&value)tags[key]=decode(value).trim();
  }
  return tags;
 }
 async function placePreview(env,link){
  const get=env.GUIDE_FETCH||fetch,signal=AbortSignal.timeout(8000);
  let url=link;
  // Only follow Maps redirects. Do not forward cookies or site credentials.
  for(let i=0;i<4&&googlePlace(url);i++){
   const response=await get(url.href,{redirect:'manual',signal,headers:{'Accept-Language':'en'}});
   if(response.status>=300&&response.status<400&&response.headers.get('location')){
    url=new URL(response.headers.get('location'),url);continue;
   }
   if(!response.ok)break;
   const reader=response.body?.getReader();if(!reader)break;
   let html='';const decoder=new TextDecoder();
   try{
    while(html.length<192000){
     const {done,value}=await reader.read();if(done)break;
     html+=decoder.decode(value,{stream:true});if(/<\/head>/i.test(html))break;
    }
   }finally{await reader.cancel();}
   const tags=placeTags(html);
   const [name,...parts]=(tags.title||'').split(/\s+·\s+/);
   const provider=/^(?:Google Maps|Maps|Google)$/i.test(name)?'':name;
   const address=parts.filter(v=>!/[★☆]|^\d[.,]\d\b/.test(v)).join(', ')||(/\d{5,6}\b/.test(tags.description||'')?tags.description:'');
   const result={provider:provider.slice(0,120),location:address.slice(0,250),fallback:addressFromLink(url).slice(0,250)};
   if(!tags.image)return result;
   try{
    const image=new URL(tags.image);
    if(image.protocol!=='https:'||image.username||image.password||image.port||!/^lh\d+\.googleusercontent\.com$/.test(image.hostname)||!/^\/(?:p|gps-cs-s|places)\//.test(image.pathname))return result;
    const photo=await get(image.href,{redirect:'error',signal});
    const type=photo.headers.get('content-type')?.split(';')[0];
    if(!photo.ok||!['image/jpeg','image/png','image/webp'].includes(type))return result;
    const bytes=await limitedBytes(photo,1572864);if(!bytes?.length)return result;
    let binary='';for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
    result.photo='data:'+type+';base64,'+btoa(binary);
   }catch{/* An unavailable photo should not discard the address. */}
   return result;
  }
  return {};
 }
 // Request photos only when a member opens a published service gallery.
 // Never persist Places photos, transient resource names or author data.
 function galleryLink(data){
  const link=mapLink(data.mapUrl);
  return data.kind==='Service'&&link&&googlePlace(link)?link:null;
 }
 // Reserve the full batch atomically before making billable requests. Include
 // failed attempts and share the cap across all users and Worker instances.
 const billingMonth=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'});
 async function reservePlaces(env,kind,count){
  const key='guide:places:'+kind+':'+billingMonth.format(Date.now());
  const reserved=await env.DB.prepare(
   'INSERT INTO auronet_rate_limits (bucket,count,expires_at) VALUES (?,?,?) '+
   'ON CONFLICT(bucket) DO UPDATE SET count=count+excluded.count WHERE count+excluded.count<=960 RETURNING count'
  ).bind(key,count,Math.floor(Date.now()/1000)+35*86400).first();
  if(!reserved)throw new HttpError(429,'This month’s gallery limit has been reached. Open Google Maps to see more photos.');
 }
 async function gallery(request,env,u,id){
  if(request.method!=='POST')throw new HttpError(405,'Method not allowed.');
  exactFields(await readBody(request),[]);
  const row=await env.DB.prepare("SELECT * FROM auronet_guide WHERE id=? AND status='Published'").bind(id).first();
  const item=row&&await output(env,row,u);
  let url=item&&galleryLink(item);
  if(!url||!env.GOOGLE_PLACES_API_KEY)throw new HttpError(404,'Gallery unavailable.');
  await rateLimit(env,u,'guide-gallery',12,3600);
  const get=env.GUIDE_FETCH||fetch,signal=AbortSignal.timeout(12000);
  async function places(path,mask,body){
   if(mask)await reservePlaces(env,'lookup',1);
   const headers={'X-Goog-Api-Key':env.GOOGLE_PLACES_API_KEY};
   if(mask)headers['X-Goog-FieldMask']=mask;
   if(body)headers['Content-Type']='application/json';
   const res=await get('https://places.googleapis.com/v1/'+path,{
    method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'error',signal
   });
   if(!res.ok)throw Error('Places unavailable');
   return res.json();
  }
  const empty=()=>json({photos:[]});
  try{
   for(let hop=0;hop<3&&['goo.gl','maps.app.goo.gl'].includes(url.hostname);hop++){
    const response=await get(url.href,{redirect:'manual',signal});
    const to=response.headers.get('location');
    await response.body?.cancel();
    if(!to||response.status<300||response.status>=400)return empty();
    url=new URL(to,url);
    if(!googlePlace(url))return empty();
   }
   const params=url.searchParams;
   const placeId=params.get('query_place_id')||params.get('place_id')||params.get('q')?.match(/^place_id:(.+)$/)?.[1]||url.pathname.match(/!1s(ChIJ[\w-]+)/)?.[1];
   let place;
   if(placeId&&/^[\w-]{8,255}$/.test(placeId)){
    place=await places('places/'+placeId,'photos');
   }else{
    // Resolve only the business identified by the Maps link. Never send member contacts or reviews.
    const name=addressFromLink(url).trim().slice(0,250);
    const hexCid=url.pathname.match(/!1s0x[\da-f]+:0x([\da-f]{1,16})/i)?.[1];
    const cid=params.get('cid')||(hexCid&&String(BigInt('0x'+hexCid)));
    const normal=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const provider=item.provider?.trim();
    const query=name===item.location&&provider&&!normal(name).includes(normal(provider))?provider+', '+name:name;
    if(!query||/^[-\d.,\s]+$/.test(query))return empty();
    const {places:matches=[]}=await places('places:searchText','places.photos,places.displayName,places.formattedAddress,places.googleMapsUri',
     {textQuery:query.slice(0,400),pageSize:3,languageCode:'en',regionCode:'IN'});
    const exact=matches.filter(p=>{
     if(cid)return p.googleMapsUri&&new URL(p.googleMapsUri).searchParams.get('cid')===cid;
     const label=normal(p.displayName?.text);
     if(label.length<4||![name.split(',')[0],provider,item.location.split(',')[0]].some(x=>normal(x)===label))return false;
     const address=normal(p.formattedAddress);
     return item.location.split(/[,\n]/).map(normal).some(x=>x.length>=5&&x!==label&&address.includes(x));
    });
    if(exact.length!==1)return empty();
    place=exact[0];
   }
   const refs=(place.photos||[]).filter(p=>/^places\/[\w-]+\/photos\/[\w-]+$/.test(p.name)).slice(0,6);
   if(!refs.length)return empty();
   await reservePlaces(env,'photo',refs.length);
   const photos=await Promise.all(refs.map(async ref=>{
    try{
     const {photoUri}=await places(ref.name+'/media?maxWidthPx=960&maxHeightPx=960&skipHttpRedirect=true');
     if(!/^https:\/\/lh3\.googleusercontent\.com\//.test(photoUri))return null;
     const authors=(ref.authorAttributions||[]).map(a=>({
      name:a.displayName||'Google Maps contributor',uri:/^https:\/\/(?:www\.|maps\.)?google\.com\//.test(a.uri)?a.uri:''
     }));
     return {src:photoUri,authors};
    }catch{return null;}
   }));
   if(refs.length&&!photos.some(Boolean))throw Error('Media unavailable');
   return json({photos:photos.filter(Boolean)});
  }catch(error){
   if(error instanceof HttpError)throw error;
   throw new HttpError(502,'Photos are temporarily unavailable. Open Google Maps or try again later.');
  }
 }
 async function importListing(request,env,u){
  const input=await readBody(request,16000);exactFields(input,['text']);
  const text=textField(input.text,4000,true);
  await rateLimit(env,u,'guide-listing',30,3600);
  const link=mapLink(text),lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!link&&/https?:/i.test(text))throw new HttpError(400,'Paste a Google Maps listing or a Maps link.');
  const labelled=lines.find(s=>/^(?:address|location|venue)\s*[:–-]/i.test(s));
  const address=labelled||lines.find(s=>/\b\d{6}\b/.test(s.replace(/https:\/\/\S+/g,'')))||(lines.length===1?text:'');
  const details=locationDetails(address,'',text);
  const plain=lines.filter(s=>!/^https?:|^maps\.app\.goo\.gl/i.test(s));
  if(!address&&plain.length>1)details.location=locationDetails(plain.slice(1).join(', ')).location;
  if(!address&&plain.length===1&&/[0-9,]/.test(plain[0]))details.location=locationDetails(plain[0]).location;
  if(plain.length>1&&plain[0]!==address)details.provider=plain[0].slice(0,120);
  if(link&&googlePlace(link)){
   const preview=await placePreview(env,link).catch(()=>({}));
   details.location=preview.location||details.location||preview.fallback||'';
   if(preview.provider)details.provider=preview.provider;
   if(preview.photo)details.photo=preview.photo;
  }
  return json({suggestion:details});
 }
 const categoriesFor=data=>data.kind==='Service'?directory.categoriesFor(data.title,data.serviceCategory):[];
 async function publishedServices(env){
  const {results}=await env.DB.prepare("SELECT id,payload FROM auronet_guide WHERE status='Published' LIMIT 2000").all();
  const entries=await Promise.all(results.map(r=>decrypt(env,r.payload,'guide:'+r.id)));
  return entries.filter(item=>item.kind==='Service');
 }
 // Keep derived photos separate from editable directory data. Removing a guide entry
 // immediately withdraws its photo, even if a directory entry was edited in between.
 async function attachPhotos(env,entries){
  const missing=entries.filter(e=>!e.photo);
  if(!missing.length)return;
  const normal=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const phone=s=>String(s||'').replace(/\D/g,'').replace(/^(?:91|0)(?=\d{10}$)/,'');
  const guide=(await publishedServices(env)).filter(p=>imagePattern.test(p.images?.[0]));
  for(const entry of missing){
   const name=normal(entry.name);
   const numbers=[...(entry.phone||'').split(/[\n,;]/),...(entry.contacts||[]).filter(c=>c.kind==='phone').map(c=>c.value)].map(phone).filter(v=>v.length>=10);
   const emails=[...(entry.email||'').split(/[\s,;]+/),...(entry.contacts||[]).filter(c=>c.kind==='email').map(c=>c.value)].map(v=>v.toLowerCase()).filter(Boolean);
   const candidates=guide.filter(p=>{
    const provider=normal(p.provider);
    if(!provider||!name)return false;
    const sameContact=numbers.includes(phone(p.phone))||emails.includes(p.email?.toLowerCase());
    if(sameContact)return provider===name||Math.min(name.length,provider.length)>=4&&(name.startsWith(provider)||provider.startsWith(name));
    if((numbers.length&&phone(p.phone))||(emails.length&&p.email))return false;
    return name===provider&&name.length>=8&&entry.name.trim().includes(' ');
   });
   if(candidates.length===1)entry.servicePhoto=candidates[0].images[0];
  }
 }
 async function categoryList(env){
  const categories=new Map();
  function add(label,source){
   const key=label.toLowerCase();
   if(!categories.has(key))categories.set(key,{label});
   categories.get(key)[source]=true;
  }
  for(const item of await publishedServices(env))for(const label of categoriesFor(item))add(label,'guide');
  for(const label of await directory.shortcutCategories(env))add(label,'directory');
  return json({categories:[...categories.values()].sort((a,b)=>a.label.localeCompare(b.label))});
 }
 async function output(env,r,u){
  const data=await decrypt(env,r.payload,'guide:'+r.id);
  return {...data,...locationDetails(data.location,data.mapUrl),serviceCategories:categoriesFor(data),mapsGallery:Boolean(env.GOOGLE_PLACES_API_KEY&&r.status==='Published'&&galleryLink(data)),id:r.id,status:r.status,version:r.version,createdAt:r.created_at,publishedAt:r.published_at,canEdit:editable(r,u),generated:generated(r),canApprove:r.status==='Pending'&&approvable(r,u)};}
 function validate(input){
  exactFields(input,['title','kind','provider','description','location','mapUrl','website','phone','email','images','serviceCategory','version','publish']);
  if(input.publish!==undefined&&typeof input.publish!=='boolean')throw new HttpError(400,'Confirm whether to publish this entry.');
  const parsed=locationDetails(textField(input.location||'',250,true),textField(input.mapUrl||'',1000));
  input={...input,...parsed};
  const data=Object.fromEntries(Object.entries({title:120,provider:120,description:3000,location:250,mapUrl:1000,website:1000,phone:60,email:254}).map(([k,max])=>[k,textField(input[k]||'',max,['title','description','location'].includes(k))]));
  if(!['Product','Service'].includes(input.kind))throw new HttpError(400,'Choose product or service.');data.kind=input.kind;
  data.serviceCategory=data.kind==='Service'?directory.categoryLabel(input.serviceCategory??''):'';
  for(const key of ['mapUrl','website'])if(data[key]){let url;try{url=new URL(data[key]);}catch{throw new HttpError(400,'Enter a complete HTTPS '+(key==='mapUrl'?'map':'website')+' link.');}if(url.protocol!=='https:'||url.username||url.password)throw new HttpError(400,'Use a secure HTTPS link without login details.');if(key==='mapUrl'&&!mapHosts.includes(url.hostname))throw new HttpError(400,'Use a Google Maps, Apple Maps or OpenStreetMap location link.');data[key]=url.href;}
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
  if(path==='/api/local-guide/categories'&&request.method==='GET')return categoryList(env);
  if(path==='/api/local-guide/import'&&request.method==='POST')return importListing(request,env,u);
  if(path==='/api/local-guide/sync'&&request.method==='POST'){if(!admin)throw new HttpError(403,'Administrator access is required.');exactFields(await readBody(request),[]);return sync(env,u,webSuggestions);}
  if(path==='/api/local-guide/photo'&&request.method==='POST'){
   await rateLimit(env,u,'guide-photo-hour',20,3600);const form=await photos.readForm(request);if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1)throw new HttpError(400,'Choose one photo.');const file=form.get('photo');if(!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function'||file.size>1572864)throw new HttpError(400,'Choose a prepared photo under 1.5 MB.');const bytes=photos.cleanJpeg(new Uint8Array(await file.arrayBuffer())),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key='guide-media/'+hash+'.jpg';await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});return json({image:'/'+key},201);
  }
  if(path==='/api/local-guide'&&request.method==='GET'){
   const scope=url.searchParams.get('scope')||'published';if(!['published','mine','review','removed'].includes(scope))throw new HttpError(400,'Choose a guide view.');if(['review','removed'].includes(scope)&&!admin)throw new HttpError(403,'Administrator access is required.');
   const stmt=env.DB.prepare('SELECT * FROM auronet_guide WHERE '+(scope==='review'?"status='Pending' AND source_key<>id":scope==='removed'?"status='Removed'":scope==='mine'?'owner_actor=?':"status='Published'")+' ORDER BY '+(scope==='published'?'published_at':'created_at')+' DESC,id DESC LIMIT 2000');const {results}=await(scope==='mine'?stmt.bind(u.actor):stmt).all();let entries=await Promise.all(results.map(r=>output(env,r,u)));const q=(url.searchParams.get('q')||'').slice(0,200).trim().toLocaleLowerCase();if(q)entries=entries.filter(p=>[p.title,p.description,p.provider,p.location,p.kind].join(' ').toLocaleLowerCase().includes(q));await serviceRatings.load(env,u,'guide',entries.filter(p=>p.status==='Published'&&p.kind==='Service'));
   return json({entries,canReview:admin});
  }
  const galleryPath=path.match(/^\/api\/local-guide\/([a-f0-9-]{36})\/gallery$/);
  if(galleryPath)return gallery(request,env,u,galleryPath[1]);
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
 function cleanSuggestion(suggestion){
  const url=mapLink(suggestion.mapUrl);
  Object.assign(suggestion,locationDetails(suggestion.location,url&&googlePlace(url)?url.href:''));
  if(!suggestion.mapUrl&&suggestion.location){
   const search='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(suggestion.location);
   if(search.length<=1000)suggestion.mapUrl=search;
  }
 }
 return {api,media,cleanSuggestion,attachPhotos};
}
