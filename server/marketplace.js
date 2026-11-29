export function createMarketplace({HttpError,json,readBody,exactFields,textField,encrypt,decrypt,rateLimit,audit,photos}){
 const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const imagePattern=/^\/market-media\/[a-f0-9]{64}\.jpg$/;
 function allowed(user){if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');}
 const canEdit=(row,user)=>row.owner_actor===user.actor||user.role==='Admin';
 async function output(env,row,user){return {...await decrypt(env,row.payload,'market:'+row.id),id:row.id,status:row.status,version:row.version,createdAt:row.created_at,updatedAt:row.updated_at,canEdit:canEdit(row,user)};}
 function validate(input,user){
  exactFields(input,['title','description','kind','price','location','condition','email','phone','image','images','status','version','sellerName']);
  if(input.sellerName!==undefined&&user.role!=='Admin')throw new HttpError(403,'Only administrators can set a seller name.');
  const sellerName=input.sellerName===undefined?undefined:textField(input.sellerName,120,false);
  const title=textField(input.title,120,true),description=textField(input.description,5000,true),location=textField(input.location||'',120,false),email=textField(input.email||'',254,false).toLowerCase(),phone=textField(input.phone||'',35,false),condition=textField(input.condition||'',30,false);
  if(!['Buy','Sell','Donate'].includes(input.kind)||!['','New','Like new','Good','Used'].includes(condition)||!['Active','Completed'].includes(input.status||'Active'))throw new HttpError(400,'Check the listing details.');
  if(email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||phone&&!/^\+?[0-9 ()-]{6,35}$/.test(phone)||!email&&!phone)throw new HttpError(400,'Add a contact email address or phone number.');
  if(sellerName&&!phone)throw new HttpError(400,'Add the seller’s contact number.');
  if(input.price!==null&&input.price!==undefined&&(typeof input.price!=='number'||!Number.isFinite(input.price)||input.price<0||input.price>10000000))throw new HttpError(400,'Enter a valid price in rupees.');
  const images=input.images===undefined?(input.image?[input.image]:[]):input.images;
  if(!Array.isArray(images)||images.length>6||images.some(p=>typeof p!=='string'||!imagePattern.test(p))||input.image!==undefined&&(typeof input.image!=='string'||input.image&&!imagePattern.test(input.image)))throw new HttpError(400,'Choose up to six uploaded listing photos.');
  return {...(sellerName===undefined?{}:{sellerName}),title,description,kind:input.kind,pricePaise:input.kind==='Donate'?0:input.price==null?null:Math.round(input.price*100),location,condition,email,phone,images:[...new Set(images)],image:images[0]||''};
 }
 async function api(request,env,user,path,requestId){
  allowed(user);
  if(path==='/api/marketplace/photo'&&request.method==='POST'){
   await rateLimit(env,user,'market-photo-hour',30,3600);await rateLimit(env,{id:'market-photos'},'market-photo-day',150,86400);
   const form=await photos.readForm(request);if([...form.keys()].some(k=>!['photo','thumbnail'].includes(k))||form.getAll('photo').length!==1||form.getAll('thumbnail').length>1)throw new HttpError(400,'Choose one photo.');
   const file=form.get('photo');if(!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function'||file.size>1572864)throw new HttpError(400,'Choose a JPEG photo under 1.5 MB.');
   const image=photos.cleanJpeg(new Uint8Array(await file.arrayBuffer()));
   const thumbnail=form.get('thumbnail');let preview;if(thumbnail){if(thumbnail.type!=='image/jpeg'||typeof thumbnail.arrayBuffer!=='function'||thumbnail.size>80*1024)throw new HttpError(400,'The listing preview is too large. Please select your photo again.');preview=photos.cleanJpeg(new Uint8Array(await thumbnail.arrayBuffer()));}
   // Address the photo/preview pair together so a different upload cannot replace another listing’s preview.
   const bytes=preview?new Uint8Array(image.length+preview.length):image;if(preview){bytes.set(image);bytes.set(preview,image.length);}const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key='market-media/'+hash+'.jpg';
   await env.BUCKET.put(key,image,{httpMetadata:{contentType:'image/jpeg'}});if(preview)await env.BUCKET.put('market-thumbs/'+hash+'.jpg',preview,{httpMetadata:{contentType:'image/jpeg'}});return json({image:'/'+key},201);
  }
  if(path==='/api/marketplace'&&request.method==='GET'){
   const mine=new URL(request.url).searchParams.get('mine')==='1',query=mine?'SELECT * FROM auronet_market_listings WHERE owner_actor=? ORDER BY updated_at DESC LIMIT 500':"SELECT * FROM auronet_market_listings WHERE status='Active' ORDER BY updated_at DESC LIMIT 500";
   const stmt=env.DB.prepare(query),{results}=await (mine?stmt.bind(user.actor):stmt).all();return json({listings:await Promise.all(results.map(row=>output(env,row,user)))});
  }
  const match=path.match(/^\/api\/marketplace\/([a-f0-9-]{36})(\/remove)?$/),creating=path==='/api/marketplace'&&request.method==='POST';
  if(match&&!match[2]&&request.method==='GET'){if(!idPattern.test(match[1]))throw new HttpError(404,'Listing not found.');const row=await env.DB.prepare('SELECT * FROM auronet_market_listings WHERE id=?').bind(match[1]).first();if(!row||row.status!=='Active')throw new HttpError(404,'This listing is no longer available. Browse the other listings.');return json({listing:await output(env,row,user)});}
  if(!creating){
   if(!match||!idPattern.test(match[1]))throw new HttpError(404,'Listing not found.');
   if(request.method!==(match[2]?'POST':'PUT'))throw new HttpError(405,'Method not allowed.');
  }
  const id=creating?crypto.randomUUID():match[1],old=creating?null:await env.DB.prepare('SELECT * FROM auronet_market_listings WHERE id=?').bind(id).first();
  if(!creating&&(!old||!canEdit(old,user)))throw new HttpError(404,'Listing not found.');
  const input=await readBody(request,16000);let data,status;
  if(match?.[2]){exactFields(input,['version','confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm removing this listing.');data=await decrypt(env,old.payload,'market:'+id);status='Removed';}
  else{const previous=old?await decrypt(env,old.payload,'market:'+id):null;data=validate(input,user);if(input.sellerName===undefined&&previous?.sellerName)data.sellerName=previous.sellerName;if(data.sellerName&&!data.phone)throw new HttpError(400,'Add the seller’s contact number.');data.author=previous?previous.author:user.name;status=input.status||'Active';}
  if(old&&(!Number.isSafeInteger(input.version)||input.version!==old.version))throw new HttpError(409,'This listing changed. Reload before saving.');
  const now=Date.now(),payload=await encrypt(env,data,'market:'+id);let result;
  if(creating){await rateLimit(env,user,'market-create-day',20,86400);result=await env.DB.prepare('INSERT INTO auronet_market_listings (id,owner_actor,payload,image_key,status,version,created_at,updated_at) SELECT ?,?,?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_market_listings)<1000').bind(id,user.actor,payload,data.image||'',status,now,now).run();}
  else result=await env.DB.prepare('UPDATE auronet_market_listings SET payload=?,image_key=?,status=?,version=version+1,updated_at=? WHERE id=? AND version=?').bind(payload,data.image||'',status,now,id,input.version).run();
  if(!result.meta.changes)throw new HttpError(409,'The listing changed or the listing limit was reached.');await audit(env,user,creating?'market.create':status==='Removed'?'market.remove':'market.update','success',requestId);
  return json({listing:await output(env,await env.DB.prepare('SELECT * FROM auronet_market_listings WHERE id=?').bind(id).first(),user)},creating?201:200);
 }
 async function media(env,user,path,{card=false}={}){
  allowed(user);if(!imagePattern.test(path))throw new HttpError(404,'Photo not found.');
  let visible=await env.DB.prepare("SELECT id FROM auronet_market_listings WHERE image_key=? AND (status='Active' OR owner_actor=?) LIMIT 1").bind(path,user.actor).first();
  if(!visible){const {results}=await env.DB.prepare("SELECT id,payload FROM auronet_market_listings WHERE status='Active' OR owner_actor=? LIMIT 1000").bind(user.actor).all();for(const row of results){const item=await decrypt(env,row.payload,'market:'+row.id);if(item.images?.includes(path)){visible=true;break;}}}
  if(!visible)throw new HttpError(404,'Photo not found.');const object=card?await env.BUCKET.get(path.slice(1).replace('market-media/','market-thumbs/'))||await env.BUCKET.get(path.slice(1)):await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg','content-disposition':'inline; filename="listing-photo.jpg"'}});
 }
 return {api,media};
}
