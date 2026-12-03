export function createMemberDirectory({HttpError,json,decrypt,readBody,exactFields,rateLimit,audit}){
 let cachedKey,cachedPayload,task;
 const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 async function state(env){const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('directory:current').first();return row?JSON.parse(row.value):null;}
 async function load(env){
  const current=await state(env);if(!current)throw new HttpError(503,'The directory copy is not ready yet.');
  const key=env.AIIS_DIRECTORY_IMPORT_KEY;if(!key)throw new HttpError(503,'The directory copy is not ready yet.');
  if(cachedKey===key&&cachedPayload===current.key&&task)return task;
  const object=await env.BUCKET.get(current.key);if(!object)throw new HttpError(503,'The directory copy is not ready yet.');const sealed=JSON.parse(await object.text());

  if(cachedKey!==key||cachedPayload!==current.key){cachedKey=key;cachedPayload=current.key;task=decrypt({DATA_ENCRYPTION_KEY:key},sealed.payload,'aiis-directory-v1').then(data=>{if(!Array.isArray(data.people)||!Array.isArray(data.units))throw Error('Invalid directory');return {...data,people:data.people.map(index),units:data.units.map(index)};}).catch(()=>{task=null;throw new HttpError(503,'The directory copy could not be opened. Please contact an administrator.');});}
  if(!task){cachedKey=null;return load(env);}return task;
 }
 function index(record){return {...record,_search:clean([record.name,record.subtitle,record.aliasOrType,record.address,record.email,record.phone,record.category,record.scope,record.website,...(record.executives||[]).map(p=>p.name+' '+p.details)].join(' '))};}
 async function api(request,env,user){
  if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required to view the directory.');
  if(request.method!=='GET')throw new HttpError(405,'The copied directory is read-only.');
  const url=new URL(request.url),kind=url.searchParams.get('kind')||'people',rawPage=url.searchParams.get('page')||'1',q=(url.searchParams.get('q')||'').slice(0,200).trim(),category=(url.searchParams.get('category')||'').slice(0,200),address=(url.searchParams.get('address')||'').slice(0,200);
  if(!['people','units'].includes(kind)||!/^\d{1,5}$/.test(rawPage)||Number(rawPage)<1)throw new HttpError(400,'Choose a valid directory page.');
  const data=await load(env),all=data[kind],query=clean(q),categoryOf=r=>kind==='people'?r.subtitle:r.category;
  const matches=all.filter(r=>(!query||r._search.includes(query))&&(!category||categoryOf(r)===category)&&(!address||r.address===address)),pages=Math.max(1,Math.ceil(matches.length/30)),page=Math.min(Number(rawPage),pages),start=(page-1)*30;
  return json({kind,copiedAt:data.copiedAt,sourceUrl:'https://aiis.auroville.org.in/'+(kind==='people'?'directory':'units'),counts:{people:data.people.length,units:data.units.length},total:matches.length,page,pages,entries:matches.slice(start,start+30).map(({_search,...record})=>record),categories:[...new Set(all.map(categoryOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),addresses:[...new Set(all.map(r=>r.address).filter(v=>v&&v!=='None'))].sort((a,b)=>a.localeCompare(b))});
 }
 async function importApi(request,env,user,requestId){
  if(user.isPublic||user.role!=='Admin')throw new HttpError(403,'Administrator access is required.');
  const current=await state(env);if(request.method==='GET')return json({revision:current?.revision||'',counts:current?.counts||null,copiedAt:current?.copiedAt||null});
  if(request.method!=='POST')throw new HttpError(405,'Method not allowed.');
  await rateLimit(env,user,'directory-import-hour',4,3600);const input=await readBody(request,4*1024*1024);exactFields(input,['snapshot','expectedRevision','confirm']);
  if(input.confirm!==true||typeof input.expectedRevision!=='string')throw new HttpError(400,'Confirm importing this directory copy.');
  if(input.expectedRevision!==(current?.revision||''))throw new HttpError(409,'The directory changed. Reload before importing.');
  const sealed=input.snapshot;if(!sealed||typeof sealed!=='object'||Array.isArray(sealed))throw new HttpError(400,'Choose a prepared encrypted directory copy.');exactFields(sealed,['v','copiedAt','counts','payload']);
  if(sealed.v!==1||typeof sealed.payload!=='string'||sealed.payload.length>3600000||!/^\d{4}-\d{2}-\d{2}$/.test(sealed.copiedAt))throw new HttpError(400,'Choose a valid encrypted directory copy.');
  if(!env.AIIS_DIRECTORY_IMPORT_KEY)throw new HttpError(503,'The directory import key is not configured.');
  let data;try{data=await decrypt({DATA_ENCRYPTION_KEY:env.AIIS_DIRECTORY_IMPORT_KEY},sealed.payload,'aiis-directory-v1');}catch{throw new HttpError(400,'This directory copy could not be verified with the configured import key.');}
  for(const [kind,max]of [['people',5000],['units',2000]])if(!Array.isArray(data[kind])||data[kind].length>max||data[kind].length!==sealed.counts?.[kind]||data[kind].some(r=>!r||typeof r.name!=='string'||!r.name.trim()||r.name==='None'||typeof r.sourceUrl!=='string'||!r.sourceUrl.startsWith('https://aiis.auroville.org.in/')))throw new HttpError(400,'The directory copy has incomplete records.');
  if(data.copiedAt!==sealed.copiedAt)throw new HttpError(400,'The directory copy date does not match.');
  const revision=crypto.randomUUID(),key='directory-private/'+revision+'.json',next={key,revision,counts:{people:data.people.length,units:data.units.length},copiedAt:data.copiedAt};await env.BUCKET.put(key,JSON.stringify(sealed),{httpMetadata:{contentType:'application/json'}});
  const result=current?await env.DB.prepare('UPDATE auronet_settings SET value=? WHERE key=? AND value=?').bind(JSON.stringify(next),'directory:current',JSON.stringify(current)).run():await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('directory:current',JSON.stringify(next)).run();
  if(!result.meta.changes){await env.BUCKET.delete(key);throw new HttpError(409,'The directory changed. Reload before importing.');}
  cachedKey=null;task=null;await audit(env,user,'directory.import','success',requestId);return json({revision,counts:next.counts,copiedAt:next.copiedAt},201);
 }
 return {api,importApi};
}
