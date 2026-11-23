/* Identity headers are supplied by Sites dispatch, never by an application login form.
   Owner-only authorization remains enforced here even if hosting access is widened. */
const encoder = new TextEncoder();
const decoder = new TextDecoder();
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {status, headers:{'content-type':'application/json; charset=utf-8', ...headers}});
const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function keyBytes(env) {
 let key; try { key = unb64(env.DATA_ENCRYPTION_KEY || ''); } catch { throw new HttpError(503,'Security configuration is unavailable.'); }
 if(key.length !== 32) throw new HttpError(503,'Security configuration is unavailable.'); return key;
}
async function sign(env, text) {
 const key = await crypto.subtle.importKey('raw',keyBytes(env),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return b64(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(text))));
}
async function digest(env, text) { return (await sign(env,'identifier:'+text)).replaceAll('+','-').replaceAll('/','_').replaceAll('=',''); }
export async function encrypt(env, value, context) {
 const key = await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['encrypt']);
 const iv = crypto.getRandomValues(new Uint8Array(12));
 const ciphertext = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(context)},key,encoder.encode(JSON.stringify(value))));
 // Chunk the base64 encoding for larger account backups.
 let binary=''; for(let i=0;i<ciphertext.length;i+=8192) binary+=String.fromCharCode(...ciphertext.subarray(i,i+8192));
 return JSON.stringify({v:1,iv:b64(iv),data:btoa(binary)});
}
export async function decrypt(env, ciphertext, context) {
 const envelope = JSON.parse(ciphertext); if(envelope.v!==1)throw Error('Unsupported encrypted record');
 const key = await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['decrypt']);
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(envelope.iv),additionalData:encoder.encode(context)},key,unb64(envelope.data))));
}
function headers(nonce) {
 return {
  'Content-Security-Policy':[
   "default-src 'none'", `script-src ${nonce?"'nonce-"+nonce+"' 'strict-dynamic'":"'self'"}`, "script-src-attr 'none'",
   "style-src 'self' https://fonts.googleapis.com", "style-src-attr 'none'", "font-src 'self' https://fonts.gstatic.com",
   "img-src 'self' data: https://auronet.auroville.biz https://www.auroville.org.in https://ci6.googleusercontent.com",
   "connect-src 'self'", "frame-src https://radiofeed.auroville.org.in", "frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
   "form-action 'self'", "base-uri 'none'", "object-src 'none'", 'upgrade-insecure-requests'
  ].join('; '),
  'Strict-Transport-Security':'max-age=31536000', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=()',
  'Cross-Origin-Resource-Policy':'same-origin', 'Cross-Origin-Opener-Policy':'same-origin',
  'Cache-Control':'private, no-store, max-age=0', 'Pragma':'no-cache', 'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Vary':'oai-authenticated-user-id, oai-authenticated-user-email'
 };
}
async function authorize(request, env) {
 if(!env.DB || !env.BUCKET || !env.OWNER_EMAIL) throw new HttpError(503,'Security services are unavailable.');
 keyBytes(env);
 const userId=request.headers.get('oai-authenticated-user-id'), email=request.headers.get('oai-authenticated-user-email');
 if(!userId||!email)throw new HttpError(401,'Sign in to access this private site.');
 if(userId.length>256 || email.trim().toLowerCase()!==env.OWNER_EMAIL.trim().toLowerCase())throw new HttpError(403,'This site is restricted to its owner.');
 // Pin the site-scoped identity at the first owner visit. An email reassignment alone cannot take it over.
 await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('owner_user_id',userId).run();
 const owner=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('owner_user_id').first();
 if(owner?.value!==userId)throw new HttpError(403,'This site is restricted to its owner.');
 return {id:userId,actor:await digest(env,userId)};
}
async function audit(env,user,action,result,requestId) {
 await env.DB.prepare('INSERT OR IGNORE INTO auronet_audit (id,actor,action,result,request_id,created_at) VALUES (?,?,?,?,?,?)')
  .bind(action==='request.reject'?`${user.actor}:${Math.floor(Date.now()/60000)}:${result}`:crypto.randomUUID(),user.actor,action,result,requestId,Date.now()).run();
}
async function rateLimit(env,user,bucket,limit,seconds=60) {
 const now=Math.floor(Date.now()/1000),window=Math.floor(now/seconds);
 const key=await digest(env,`${user.id}:${bucket}:${window}`);
 const row=await env.DB.prepare('INSERT INTO auronet_rate_limits (bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count')
  .bind(key,(window+1)*seconds).first();
 if(!row||row.count>limit)throw new HttpError(429,'Too many requests. Please try again shortly.');
}
async function csrfToken(env,user,origin) {
 const expires=Date.now()+15*60*1000,nonce=b64(crypto.getRandomValues(new Uint8Array(18)));
 return `${expires}.${nonce}.${await sign(env,`csrf:${user.id}:${origin}:${expires}:${nonce}`)}`;
}
async function verifyWrite(request,env,user) {
 const origin=new URL(request.url).origin;
 if(request.headers.get('origin')!==origin || !['same-origin','none',null].includes(request.headers.get('sec-fetch-site')))
  throw new HttpError(403,'This request must come from this site.');
 const token=request.headers.get('x-csrf-token')||'',parts=token.split('.');
 if(parts.length!==3||!/^\d{13}$/.test(parts[0])||!Number.isFinite(+parts[0])||+parts[0]<Date.now()||+parts[0]>Date.now()+16*60*1000)throw new HttpError(403,'Please refresh your session and try again.');
 const key=await crypto.subtle.importKey('raw',keyBytes(env),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 let valid=false;try{valid=await crypto.subtle.verify('HMAC',key,unb64(parts[2]),encoder.encode(`csrf:${user.id}:${origin}:${parts[0]}:${parts[1]}`));}catch{}
 if(!valid)throw new HttpError(403,'Please refresh your session and try again.');
 await rateLimit(env,user,'write',20);
}
async function readBody(request,max=65536) {
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw new HttpError(415,'JSON content is required.');
 const length=Number(request.headers.get('content-length')||0);if(length>max)throw new HttpError(413,'This request is too large.');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'A request body is required.');
 const chunks=[];let size=0;
 while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new HttpError(413,'This request is too large.');}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 let data;try{data=JSON.parse(decoder.decode(bytes));}catch{throw new HttpError(400,'Invalid JSON.');}
 if(!data||Array.isArray(data)||typeof data!=='object')throw new HttpError(400,'A JSON object is required.');return data;
}
export function validateDraft(data, groups) {
 const allowed=new Set(['title','body','type','visibility','group','version']);
 if(Object.keys(data).some(k=>!allowed.has(k)))throw new HttpError(400,'Unexpected draft fields.');
 for(const key of ['title','body','type','visibility','group'])if(typeof data[key]!=='string')throw new HttpError(400,'Invalid draft fields.');
 const title=data.title.trim(),body=data.body.trim();
 if(!title||title.length>180||!body||body.length>20000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(title+body))throw new HttpError(400,'The title or post is missing or too long.');
 if(!['Article','Blog','Good news'].includes(data.type)||!['Public','Private'].includes(data.visibility))throw new HttpError(400,'Invalid post type or visibility.');
 if(data.group&&!groups.some(g=>g.value===data.group))throw new HttpError(403,'You do not have access to that group.');
 if(data.version!==undefined&&(!Number.isSafeInteger(data.version)||data.version<1))throw new HttpError(400,'Invalid draft version.');
 return {title,body,type:data.type,visibility:data.visibility,group:data.group};
}
async function listDrafts(env,user) {
 const {results}=await env.DB.prepare('SELECT id,ciphertext,version,created_at,updated_at FROM auronet_drafts WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100').bind(user.id).all();
 return Promise.all(results.map(async row=>({...await decrypt(env,row.ciphertext,`draft:${user.id}:${row.id}`),id:row.id,version:row.version,createdAt:row.created_at,updatedAt:row.updated_at})));
}
async function backup(env,user,requestId) {
 const drafts=await listDrafts(env,user),date=new Date().toISOString().slice(0,10);
 const data=await encrypt(env,{format:'auronet2-backup-v1',createdAt:new Date().toISOString(),drafts},`backup:${user.id}:${date}`);
 await env.BUCKET.put(`backups/${user.actor}/${date}.json.enc`,data,{httpMetadata:{contentType:'application/octet-stream'}});
 const older=await env.BUCKET.list({prefix:`backups/${user.actor}/`,limit:1000});
 const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 for(const item of older.objects)if(item.key.split('/').pop().slice(0,10)<cutoff)await env.BUCKET.delete(item.key);
 await audit(env,user,'backup.create','success',requestId);
 return date;
}
async function listBackups(env,user) {
 const response=await env.BUCKET.list({prefix:`backups/${user.actor}/`,limit:366});
 return response.objects.map(o=>({date:o.key.split('/').pop().slice(0,10),size:o.size})).sort((a,b)=>b.date.localeCompare(a.date));
}
export function createWorker({assets,routes,privateData}) {
 return {async fetch(request,env,ctx) {
  const requestId=crypto.randomUUID();let user,nonce;const url=new URL(request.url);
  let response;
  try{
   // No public bypass/health/upload endpoint. All app resources require the owner identity.
   user=await authorize(request,env);
   if(request.headers.get('sec-fetch-site')==='cross-site'&&!(request.method==='GET'&&request.headers.get('sec-fetch-mode')==='navigate'&&request.headers.get('sec-fetch-dest')==='document'))throw new HttpError(403,'Cross-site resource requests are not allowed.');
   const path=url.pathname;
   if(path.startsWith('/api/')){
    await rateLimit(env,user,'api',120);
    if(!['GET','HEAD','POST','PUT'].includes(request.method))throw new HttpError(405,'Method not allowed.');
    if(['POST','PUT'].includes(request.method))await verifyWrite(request,env,user);
    if(path==='/api/session'&&request.method==='GET')response=json({displayName:'Jesse',mode:'owner-only',csrfToken:await csrfToken(env,user,url.origin)});
    else if(path==='/api/groups'&&request.method==='GET')response=json(privateData.groups);
    else if(path==='/api/private-feed'&&request.method==='GET')response=json({posts:privateData.groupPosts,issues:privateData.issues});
    else if(path==='/api/drafts'&&request.method==='GET')response=json({drafts:await listDrafts(env,user)});
    else if(path==='/api/drafts'&&request.method==='POST'){
     const data=validateDraft(await readBody(request),privateData.groups),id=crypto.randomUUID(),now=Date.now();
     const encrypted=await encrypt(env,data,`draft:${user.id}:${id}`);
     const result=await env.DB.prepare('INSERT INTO auronet_drafts (id,owner_id,ciphertext,version,created_at,updated_at) SELECT ?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_drafts WHERE owner_id=?)<100')
      .bind(id,user.id,encrypted,now,now,user.id).run();
     if(!result.meta.changes)throw new HttpError(409,'The account draft limit has been reached.');
     await audit(env,user,'draft.create','success',requestId);
     let backupSaved=true;try{await backup(env,user,requestId);}catch{backupSaved=false;await audit(env,user,'backup.create','failed',requestId);}
     response=json({draft:{...data,id,version:1,createdAt:now,updatedAt:now},backupSaved},201);
    }else if(/^\/api\/drafts\/[^/]+$/.test(path)&&request.method==='PUT'){
     const id=path.split('/').pop();if(!idPattern.test(id))throw new HttpError(404,'Draft not found.');
     const input=await readBody(request),data=validateDraft(input,privateData.groups);
     if(!Number.isSafeInteger(input.version))throw new HttpError(400,'The draft version is required.');
     const old=await env.DB.prepare('SELECT ciphertext,version,created_at FROM auronet_drafts WHERE id=? AND owner_id=?').bind(id,user.id).first();
     if(!old)throw new HttpError(404,'Draft not found.');
     if(old.version!==input.version)throw new HttpError(409,'This draft changed elsewhere. Reload it before saving.');
     // Keep the previous ciphertext before overwriting a draft. No plaintext reaches object storage.
     await env.BUCKET.put(`history/${user.actor}/${id}/${old.version}.enc`,old.ciphertext);
     const encrypted=await encrypt(env,data,`draft:${user.id}:${id}`),now=Date.now();
     const result=await env.DB.prepare('UPDATE auronet_drafts SET ciphertext=?,version=version+1,updated_at=? WHERE id=? AND owner_id=? AND version=?')
      .bind(encrypted,now,id,user.id,input.version).run();
     if(!result.meta.changes)throw new HttpError(409,'This draft changed elsewhere. Reload it before saving.');
     if(old.version>20){try{await env.BUCKET.delete(`history/${user.actor}/${id}/${old.version-20}.enc`);}catch{await audit(env,user,'backup.retention','failed',requestId);}}
     await audit(env,user,'draft.update','success',requestId);
     let backupSaved=true;try{await backup(env,user,requestId);}catch{backupSaved=false;await audit(env,user,'backup.create','failed',requestId);}
     response=json({draft:{...data,id,version:old.version+1,createdAt:old.created_at,updatedAt:now},backupSaved});
    }else if(path==='/api/backups'&&request.method==='GET')response=json({backups:await listBackups(env,user)});
    else if(path==='/api/backups'&&request.method==='POST'){
     await rateLimit(env,user,'backup',6,3600);await readBody(request,32);response=json({date:await backup(env,user,requestId)},201);
    }else if(/^\/api\/backups\/\d{4}-\d{2}-\d{2}$/.test(path)&&request.method==='GET'){
     const date=path.split('/').pop(),object=await env.BUCKET.get(`backups/${user.actor}/${date}.json.enc`);
     if(!object)throw new HttpError(404,'Backup not found.');
     await audit(env,user,'backup.download','success',requestId);
     response=new Response(object.body,{headers:{'content-type':'application/octet-stream','content-disposition':`attachment; filename="auronet2-${date}.json.enc"`}});
    }else if(/^\/api\/backups\/\d{4}-\d{2}-\d{2}\/restore$/.test(path)&&request.method==='POST'){
     await rateLimit(env,user,'restore',3,3600);const {confirm}=await readBody(request,64);if(confirm!==true)throw new HttpError(400,'Restore confirmation is required.');
     const date=path.split('/')[3],object=await env.BUCKET.get(`backups/${user.actor}/${date}.json.enc`);if(!object)throw new HttpError(404,'Backup not found.');
     const saved=await decrypt(env,await object.text(),`backup:${user.id}:${date}`);
     if(saved.format!=='auronet2-backup-v1'||!Array.isArray(saved.drafts)||saved.drafts.length>100)throw new HttpError(400,'Invalid backup.');
     const current=await listDrafts(env,user);if(current.length+saved.drafts.length>100)throw new HttpError(409,'Restoring would exceed the account draft limit.');
     const operations=[];const now=Date.now();
     for(const old of saved.drafts){const data=validateDraft(Object.fromEntries(['title','body','type','visibility','group'].map(k=>[k,old[k]])),privateData.groups),id=crypto.randomUUID();
      operations.push(env.DB.prepare('INSERT INTO auronet_drafts (id,owner_id,ciphertext,version,created_at,updated_at) VALUES (?,?,?,1,?,?)').bind(id,user.id,await encrypt(env,data,`draft:${user.id}:${id}`),now,now));}
     if(operations.length)await env.DB.batch(operations);
     await audit(env,user,'backup.restore','success',requestId);response=json({restored:operations.length});
    }else if(path==='/api/security'&&request.method==='GET'){
     const {results}=await env.DB.prepare('SELECT action,result,created_at FROM auronet_audit WHERE actor=? ORDER BY created_at DESC LIMIT 10').bind(user.actor).all();
     response=json({mode:'owner-only',draftStorage:'AES-256-GCM',uploads:'disabled',backups:await listBackups(env,user),recentActivity:results});
    }else throw new HttpError(404,'Not found.');
   }else{
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Method not allowed.');
    const target=routes[path]||path,asset=assets[target];if(!asset)throw new HttpError(404,'Not found.');
    let bytes=unb64(asset.body);
    if(asset.type.startsWith('text/html')){
     nonce=b64(crypto.getRandomValues(new Uint8Array(18)));
     bytes=encoder.encode(decoder.decode(bytes).replace(/<script\b/g,`<script nonce="${nonce}"`));
    }
    response=new Response(bytes,{headers:{'content-type':asset.type}});
   }
  }catch(error){
   const quota=!(error instanceof HttpError)&&String(error?.message).includes('draft_quota_exceeded');
   const status=quota?409:error instanceof HttpError?error.status:503;
   if(user&&status>=400){try{await audit(env,user,'request.reject',String(status),requestId);}catch{}}
   if(status>=500)console.error(JSON.stringify({event:'auronet.security.failure',requestId,status}));
   response=json({error:quota?'The account draft limit has been reached.':error instanceof HttpError?error.message:'The request could not be completed safely.',requestId},status,status===429?{'retry-after':'60'}:{});
  }
  for(const [key,value] of Object.entries(headers(nonce)))response.headers.set(key,value);
  response.headers.set('X-Request-Id',requestId);
  if(request.method==='HEAD')return new Response(null,{status:response.status,headers:response.headers});
  // Bounded housekeeping is not on the request's critical path. No content is included in logs.
  if(user&&url.pathname==='/api/session'&&ctx?.waitUntil)ctx.waitUntil(env.DB.batch([
   env.DB.prepare('DELETE FROM auronet_rate_limits WHERE expires_at<?').bind(Math.floor(Date.now()/1000)-3600),
   env.DB.prepare('DELETE FROM auronet_audit WHERE created_at<?').bind(Date.now()-90*86400000)
  ]).catch(()=>console.error(JSON.stringify({event:'auronet.maintenance.failure',requestId}))));
  return response;
 }};
}
