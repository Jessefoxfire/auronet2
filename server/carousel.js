/* Shared member photos. Account attribution remains private even for anonymous credit. */
export function createCarousel({HttpError,json,rateLimit,audit,textField,managementBackup}) {
 const seeds=[['together','Together in Auroville'],['garden','Growing together'],['hands','Connected in community'],['ladies','Community moments'],['gathering','Gathering together']].map(([id,caption])=>({id:'seed-'+id,src:'/assets/community-'+id+'.jpg',caption,credit:''}));
 async function rows(env){return (await env.DB.prepare('SELECT id,object_key,caption,credit_mode,display_name FROM auronet_carousel_photos ORDER BY seq DESC LIMIT 5').all()).results;}
 async function adminSlides(env){const {results}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'carousel-default:%'").all();const saved=results.map(row=>{try{return JSON.parse(row.value);}catch{return null;}}).filter(Boolean).sort((a,b)=>a.slot-b.slot);return saved.length===5?saved.map(r=>({src:r.src,caption:r.caption,credit:''})):seeds.map(({src,caption})=>({src,caption,credit:''}));}
 async function photos(env){const latest=await rows(env);return [...(await adminSlides(env)).slice(latest.length),...latest.reverse().map(r=>({id:r.id,src:'/carousel-media/'+r.id+'.jpg',caption:r.caption,credit:r.credit_mode==='named'?'Shared by '+r.display_name:'Shared anonymously'}))];}
 async function saveAdminSlides(env,user,input,requestId){
  if(user.role!=='Admin')throw new HttpError(403,'Administrator access is required.');
  if(Object.keys(input||{}).some(k=>k!=='slides')||!Array.isArray(input?.slides)||input.slides.length!==5)throw new HttpError(400,'Provide all five carousel slides.');
  const slides=input.slides.map((slide,i)=>{
   if(!slide||Object.keys(slide).some(k=>!['src','caption'].includes(k)))throw new HttpError(400,'Check each carousel slide.');
   const src=textField(slide.src,180,true),caption=textField(slide.caption,120,true);
   if(!/^\/assets\/community-(together|garden|hands|ladies|gathering)\.jpg$/.test(src)&&!/^\/carousel-admin-media\/[a-f0-9-]{36}\.jpg$/.test(src))throw new HttpError(400,'Choose an uploaded carousel photo.');
   return {slot:i,src,caption};
  });
  for(const slide of slides)if(slide.src.startsWith('/carousel-admin-media/')&&!await env.BUCKET.head(slide.src.slice(1)))throw new HttpError(400,'A selected carousel photo is no longer available.');
  const old=await adminSlides(env);const now=Date.now();
  await env.DB.batch(slides.map(s=>env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind('carousel-default:'+s.slot,JSON.stringify({...s,updatedAt:now,updatedBy:user.id}))));
  const active=new Set(slides.map(s=>s.src));for(const item of old)if(item.src.startsWith('/carousel-admin-media/')&&!active.has(item.src))await env.BUCKET.delete(item.src.slice(1));
  await audit(env,user,'carousel.edit','success',requestId);let backupSaved=true;try{await managementBackup(env,user);}catch{backupSaved=false;await audit(env,user,'management.backup','failed',requestId);}return json({slides,photos:await photos(env),backupSaved});
 }
 async function adminUpload(request,env,user,requestId){
  if(user.role!=='Admin')throw new HttpError(403,'Administrator access is required.');
  await rateLimit(env,user,'carousel-admin-upload-hour',20,3600);const form=await readForm(request);
  if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1)throw new HttpError(400,'Choose one carousel photo.');
  const file=form.get('photo');if(!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function')throw new HttpError(400,'Choose a prepared JPEG photo.');
  const image=cleanJpeg(new Uint8Array(await file.arrayBuffer())),id=crypto.randomUUID(),key='carousel-admin-media/'+id+'.jpg';await env.BUCKET.put(key,image,{httpMetadata:{contentType:'image/jpeg'}});
  await audit(env,user,'carousel.admin-upload','success',requestId);return json({src:'/'+key},201);
 }
 async function adminMedia(env,id){const src='/carousel-admin-media/'+id+'.jpg',exists=(await adminSlides(env)).some(s=>s.src===src);if(!exists)throw new HttpError(404,'Photo not found.');const object=await env.BUCKET.get(src.slice(1));if(!object)throw new HttpError(404,'Photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg','content-disposition':'inline; filename="carousel-photo.jpg"'}});}
 function approved(user){if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved member account is required.');}
 async function mine(env,user){
  approved(user);
  const active=new Set((await rows(env)).map(r=>r.id));
  const {results}=await env.DB.prepare('SELECT id,caption,created_at FROM auronet_carousel_photos WHERE uploader_id=? ORDER BY seq DESC LIMIT 1000').bind(user.id).all();
  return results.map(r=>({id:r.id,caption:r.caption,src:'/carousel-media/'+r.id+'.jpg',createdAt:r.created_at,active:active.has(r.id)}));
 }
 async function remove(env,user,id,requestId){
  approved(user);
  const row=await env.DB.prepare('SELECT object_key FROM auronet_carousel_photos WHERE id=? AND uploader_id=?').bind(id,user.id).first();
  if(!row)throw new HttpError(404,'Photo not found.');
  await env.BUCKET.delete(row.object_key);
  await env.DB.prepare('DELETE FROM auronet_carousel_photos WHERE id=? AND uploader_id=?').bind(id,user.id).run();
  await audit(env,user,'carousel.remove','success',requestId);
  return json({photos:await photos(env),mine:await mine(env,user)});
 }
 function cleanJpeg(bytes){
  const bad=()=>{throw new HttpError(400,'Choose a valid photo. Please export it as JPEG and try again.');};
  if(bytes.length<20||bytes.length>1572864||bytes[0]!==255||bytes[1]!==216)bad();
  const kept=[bytes.subarray(0,2)];let pos=2,dimensions=false;
  while(pos<bytes.length){
   const start=pos;if(bytes[pos++]!==255)bad();const marker=bytes[pos++];
   if(pos+2>bytes.length)bad();const length=(bytes[pos]<<8)|bytes[pos+1],end=pos+length;if(length<2||end>bytes.length)bad();
   if(marker===192){if(length<11)bad();const h=(bytes[pos+3]<<8)|bytes[pos+4],w=(bytes[pos+5]<<8)|bytes[pos+6];if(!w||!h||w>1600||h>1600||w*h>2560000||bytes[pos+2]!==8)bad();dimensions=true;}
   else if(marker===218){if(!dimensions)bad();let scan=end;while(scan<bytes.length){if(bytes[scan++]!==255)continue;const next=bytes[scan++];if(next===0||next>=208&&next<=215)continue;if(next===217&&scan===bytes.length){kept.push(bytes.subarray(start));const total=kept.reduce((n,b)=>n+b.length,0),out=new Uint8Array(total);let offset=0;for(const b of kept){out.set(b,offset);offset+=b.length;}return out;}bad();}bad();}
   else if(!(marker>=224&&marker<=239||marker===254||[219,196,221].includes(marker)))bad();
   // Strip APP segments (including EXIF/GPS) and comments. Keep only decoding data.
   if(!(marker>=224&&marker<=239||marker===254))kept.push(bytes.subarray(start,end));pos=end;
  }bad();
 }
 async function readForm(request){
  if(!/^multipart\/form-data;\s*boundary=/i.test(request.headers.get('content-type')||''))throw new HttpError(415,'A photo upload is required.');
  const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'Choose a photo.');const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1700000){await reader.cancel();throw new HttpError(413,'The prepared photo is too large.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const b of chunks){bytes.set(b,offset);offset+=b.length;}
  let form;try{form=await new Response(bytes,{headers:{'content-type':request.headers.get('content-type')}}).formData();}catch{throw new HttpError(400,'The photo form could not be read.');}
  return form;
 }
 async function upload(request,env,user,requestId){
  if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved member account is required to submit photos.');
  await rateLimit(env,user,'carousel-hour',10,3600);await rateLimit(env,user,'carousel-day',20,86400);await rateLimit(env,{id:'site-carousel'},'carousel-day',50,86400);
  const form=await readForm(request);
  for(const key of form.keys())if(!['photo','caption','credit'].includes(key)||form.getAll(key).length!==1)throw new HttpError(400,'Unexpected photo fields.');
  const file=form.get('photo'),credit=form.get('credit'),caption=textField(form.get('caption')||'Community moments',120,true);
  if(!file||typeof file.arrayBuffer!=='function'||file.type!=='image/jpeg'||!['anonymous','named'].includes(credit))throw new HttpError(400,'Choose a photo and how you would like to be credited.');
  if(file.size>1572864)throw new HttpError(413,'The prepared photo is too large.');const image=cleanJpeg(new Uint8Array(await file.arrayBuffer()));
  const id=crypto.randomUUID(),key='community-photos/'+id+'.jpg';await env.BUCKET.put(key,image,{httpMetadata:{contentType:'image/jpeg'}});
  try{await env.DB.prepare('INSERT INTO auronet_carousel_photos (id,object_key,caption,credit_mode,display_name,uploader_id,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,key,caption,credit,credit==='named'?user.name:'',user.id,Date.now()).run();}catch(error){await env.BUCKET.delete(key);throw error;}
  await audit(env,user,'carousel.publish','success',requestId);
  // Inactive photos remain private for moderation, with bounded 30-day cleanup.
  const old=(await env.DB.prepare('SELECT id,object_key FROM auronet_carousel_photos WHERE created_at<? AND id NOT IN (SELECT id FROM auronet_carousel_photos ORDER BY seq DESC LIMIT 5) LIMIT 20').bind(Date.now()-30*86400000).all()).results;
  for(const row of old){await env.BUCKET.delete(row.object_key);await env.DB.prepare('DELETE FROM auronet_carousel_photos WHERE id=?').bind(row.id).run();}
  return json({photos:await photos(env)},201);
 }
 async function eventUpload(request,env,user,requestId){
  if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved member account is required.');
  await rateLimit(env,user,'event-image-hour',10,3600);await rateLimit(env,{id:'event-images'},'event-image-day',50,86400);
  const form=await readForm(request);if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1)throw new HttpError(400,'Choose one event image.');
  const file=form.get('photo');if(!file||typeof file.arrayBuffer!=='function'||file.type!=='image/jpeg')throw new HttpError(400,'Choose a JPEG event photo.');if(file.size>1572864)throw new HttpError(413,'The prepared image is too large.');const image=cleanJpeg(new Uint8Array(await file.arrayBuffer()));
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',image))].map(b=>b.toString(16).padStart(2,'0')).join(''),key='event-media/'+hash+'.jpg';await env.BUCKET.put(key,image,{httpMetadata:{contentType:'image/jpeg'}});await audit(env,user,'event.image.upload','success',requestId);return json({image:'/'+key},201);
 }
 async function media(env,id,user){let row=(await rows(env)).find(r=>r.id===id);if(!row&&user?.id&&!user.isPublic)row=await env.DB.prepare('SELECT object_key FROM auronet_carousel_photos WHERE id=? AND uploader_id=?').bind(id,user.id).first();if(!row)throw new HttpError(404,'Photo not found.');const object=await env.BUCKET.get(row.object_key);if(!object)throw new HttpError(404,'Photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg','content-disposition':'inline; filename="community-photo.jpg"'}});}
 return {photos,upload,media,mine,remove,eventUpload,adminSlides,saveAdminSlides,adminUpload,adminMedia,cleanJpeg,readForm};
}
