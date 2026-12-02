/* Public headlines are fetched from a fixed feed; community responses stay private. */
export async function parseAurovilleNews(xml){
 const decode=value=>String(value||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,n)=>{if(n[0]==='#'){const num=n[1].toLowerCase()==='x'?parseInt(n.slice(2),16):Number(n.slice(1));return num>0&&num<=0x10ffff?String.fromCodePoint(num):'';}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[n.toLowerCase()];}).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
 const field=(item,name)=>item.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'))?.[1]||'';
 const stories=[],seen=new Set();
 for(const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
  const item=match[1],publisher=decode(field(item,'source')).slice(0,160),title=decode(field(item,'title')).replace(publisher?' - '+publisher:'\u0000','').slice(0,400),publishedAt=Date.parse(decode(field(item,'pubDate')));let url;
  try{url=new URL(decode(field(item,'link')));}catch{continue;}
  if(!title||!publisher||!Number.isFinite(publishedAt)||publishedAt>Date.now()+86400000||url.protocol!=='https:'||url.hostname!=='news.google.com'||url.username||url.password||!/^\/(?:rss\/)?articles\/[A-Za-z0-9_-]+$/.test(url.pathname))continue;
  url.search='';url.hash='';if(seen.has(url.href))continue;seen.add(url.href);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url.href)));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=[...bytes.subarray(0,16)].map(n=>n.toString(16).padStart(2,'0')).join(''),id=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  stories.push({id,title,publisher,publishedAt,url:url.href,kind:'external-news'});if(stories.length>=100)break;
 }
 return stories.sort((a,b)=>b.publishedAt-a.publishedAt).slice(0,12);
}
export function createExternalNews({reactionEmojis,HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit}){
 // Editorial exclusions apply to cached stories as well as refreshed/syndicated headlines.
 const normalizedTitle=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
 const excluded=(story,privateData)=>(privateData.externalNewsSeed?.excludedStories||[]).some(entry=>entry.id===story.id||normalizedTitle(entry.title)===normalizedTitle(story.title));
 const removedKey=id=>'news-removed:'+id;
 async function titleKey(story){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalizedTitle(story.title))));return 'news-removed-title:'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
 async function removedIds(env,stories){if(!stories.length)return new Set();const pairs=await Promise.all(stories.map(async story=>({id:story.id,keys:[removedKey(story.id),await titleKey(story)]}))),keys=[...new Set(pairs.flatMap(p=>p.keys))],rows=(await env.DB.prepare('SELECT key FROM auronet_settings WHERE key IN ('+keys.map(()=>'?').join(',')+')').bind(...keys).all()).results,hidden=new Set(rows.map(r=>r.key));return new Set(pairs.filter(p=>p.keys.some(key=>hidden.has(key))).map(p=>p.id));}
 const feedUrl='https://news.google.com/rss/search?q=Auroville%20when%3A90d&hl=en-IN&gl=IN&ceid=IN:en',choices=[...reactionEmojis];
 async function readFeed(response,limit=524288){if(!response.ok||!response.body||Number(response.headers.get('content-length'))>limit)throw Error('Feed unavailable');const reader=response.body.getReader(),chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Feed too large');}chunks.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return new TextDecoder().decode(bytes);}
 async function persist(env,stories){for(const entry of stories){const old=await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id=?').bind(entry.id).first(),story={...(old?JSON.parse(old.payload):{}),...entry};await env.DB.prepare('INSERT INTO auronet_news_stories (id,payload,published_at,added_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,published_at=excluded.published_at').bind(story.id,JSON.stringify(story),story.publishedAt,Date.now()).run();}}
 async function feed(env,privateData){
  const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('external-news-feed').first();let cache=row?JSON.parse(row.value):null,stale=false;
  if(!cache||Date.now()-cache.checkedAt>600000){
   const now=Date.now(),lease=await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(auronet_settings.value AS INTEGER)<? RETURNING key').bind('external-news-refresh-until',String(now+60000),now).first();
   if(lease)try{
    let xml;try{xml=await readFeed(await (env.EXTERNAL_NEWS_FETCH||fetch)(feedUrl,{headers:{Accept:'application/rss+xml, application/xml'},redirect:'manual',signal:AbortSignal.timeout(10000)}));}catch{if(!env.EVENT_AI_BRIDGE_SECRET)throw Error('Feed unavailable');xml=await readFeed(await (env.EXTERNAL_NEWS_BRIDGE_FETCH||fetch)('https://auronet2-private.vercel.app/api/news-feed',{method:'POST',headers:{Authorization:'Bearer '+env.EVENT_AI_BRIDGE_SECRET},redirect:'manual',signal:AbortSignal.timeout(15000)}));}
    const stories=await parseAurovilleNews(xml);if(!stories.length)throw Error('No news items');await persist(env,stories);cache={ids:stories.map(s=>s.id),checkedAt:Date.now()};await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind('external-news-feed',JSON.stringify(cache)).run();
   }catch{stale=true;}
   else stale=true;
  }
  if(!cache){const seed=privateData.externalNewsSeed;if(seed?.stories?.length){await persist(env,seed.stories);cache={ids:seed.stories.map(s=>s.id),checkedAt:seed.checkedAt};}else return {stories:[],checkedAt:null,stale:true};}
  const placeholders=cache.ids.map(()=>'?').join(','),rows=cache.ids.length?(await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id IN ('+placeholders+')').bind(...cache.ids).all()).results:[],byId=new Map(rows.map(r=>{const s=JSON.parse(r.payload);return [s.id,s];})),stories=cache.ids.map(id=>byId.get(id)).filter(Boolean);return {stories,checkedAt:cache.checkedAt,stale:stale||Date.now()-cache.checkedAt>600000};
 }
 async function enrich(env,stories){
  if(!env.EVENT_AI_BRIDGE_SECRET)return;
  const due=stories.filter(s=>s.summaryVersion!==1||!s.previewCheckedAt||Date.now()-s.previewCheckedAt>86400000).slice(0,2);
  await Promise.all(due.map(async story=>{
   const now=Date.now(),lease=await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(auronet_settings.value AS INTEGER)<? RETURNING key').bind('news-preview:'+story.id,String(now+60000),now).first();if(!lease)return;
   let update={previewCheckedAt:now,summaryVersion:1};
   try{
    const response=await (env.EXTERNAL_NEWS_STORY_FETCH||fetch)('https://auronet2-private.vercel.app/api/news-story',{method:'POST',headers:{Authorization:'Bearer '+env.EVENT_AI_BRIDGE_SECRET,'Content-Type':'application/json'},body:JSON.stringify({url:story.url,title:story.title}),redirect:'manual',signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw Error('Preview unavailable');const input=JSON.parse(await readFeed(response,900000));
    const original=new URL(input.originalUrl);if(original.protocol!=='https:'||original.username||original.password)throw Error('Invalid original link');
    update={...update,summary:typeof input.summary==='string'&&['article','description'].includes(input.summarySource)?input.summary.replace(/\s+/g,' ').trim().slice(0,300)||null:story.summary||null,summarySource:typeof input.summary==='string'&&['article','description'].includes(input.summarySource)?input.summarySource:story.summarySource||null,relevant:input.relevant!==false,originalUrl:original.href,mention:typeof input.mention==='string'&&/\bauroville\b/i.test(input.mention)?input.mention.slice(0,350):story.mention||null,mentionSource:['article','description'].includes(input.mentionSource)?input.mentionSource:story.mentionSource||null};
    if(input.image&&['image/jpeg','image/png','image/webp'].includes(input.image.mime)&&typeof input.image.base64==='string'&&input.image.base64.length<=900000){const raw=Uint8Array.from(atob(input.image.base64),c=>c.charCodeAt(0)),mime=input.image.mime,valid=mime==='image/jpeg'?raw[0]===255&&raw[1]===216&&raw[2]===255:mime==='image/png'?raw.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':new TextDecoder().decode(raw.slice(0,4))==='RIFF'&&new TextDecoder().decode(raw.slice(8,12))==='WEBP';if(valid&&raw.length<=650000){await env.BUCKET.put('news-images/'+story.id,raw,{httpMetadata:{contentType:mime}});update.image='/news-media/'+story.id;update.imageMime=mime;}}
   }catch{} // The article link and community discussion remain usable when a publisher blocks previews.
   const old=await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id=?').bind(story.id).first();if(old)await persist(env,[{...JSON.parse(old.payload),...update}]);
  }));
 }
 async function media(env,path){const id=path.split('/').pop();if(!/^[a-f0-9-]{36}$/.test(id))throw new HttpError(404,'Image unavailable.');const row=await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id=?').bind(id).first(),story=row?JSON.parse(row.payload):null;if(!story||story.image!==path||!['image/jpeg','image/png','image/webp'].includes(story.imageMime)||(await removedIds(env,[story])).has(id))throw new HttpError(404,'Image unavailable.');const object=await env.BUCKET.get('news-images/'+id);if(!object)throw new HttpError(404,'Image unavailable.');return new Response(object.body,{headers:{'Content-Type':story.imageMime}});}
 async function reactions(env,id,actor){const {results}=await env.DB.prepare('SELECT emoji,COUNT(*) AS count,MAX(CASE WHEN actor=? THEN 1 ELSE 0 END) AS mine FROM auronet_news_reactions WHERE story_id=? GROUP BY emoji').bind(actor,id).all();return {counts:Object.fromEntries(results.map(r=>[r.emoji,r.count])),mine:results.find(r=>r.mine)?.emoji||null};}
 async function comments(env,id,user){const {results}=await env.DB.prepare("SELECT * FROM auronet_news_comments WHERE story_id=? AND status='Visible' ORDER BY created_at LIMIT 200").bind(id).all();return Promise.all(results.map(async row=>({...await decrypt(env,row.payload,'news-comment:'+row.id),id:row.id,canDelete:user.role==='Admin'||user.actor===row.owner_actor})));}
 async function api(request,env,user,path,privateData,ctx,requestId){
  if(user.isPublic)throw new HttpError(403,'An approved account is required.');
  if(path==='/api/external-news'&&request.method==='GET'){
   const result=await feed(env,privateData),hidden=await removedIds(env,result.stories);result.stories=result.stories.map(story=>({...privateData.externalNewsSeed?.stories?.find(s=>s.id===story.id),...story,canDelete:user.role==='Admin'})).filter(s=>s.relevant!==false&&!excluded(s,privateData)&&!hidden.has(s.id));if(ctx?.waitUntil)ctx.waitUntil(enrich(env,result.stories));const ids=result.stories.map(s=>s.id);if(!ids.length)return json(result);const marks=ids.map(()=>'?').join(',');
   const counts=(await env.DB.prepare('SELECT story_id,emoji,COUNT(*) AS count FROM auronet_news_reactions WHERE story_id IN ('+marks+') GROUP BY story_id,emoji').bind(...ids).all()).results,mine=(await env.DB.prepare('SELECT story_id,emoji FROM auronet_news_reactions WHERE actor=? AND story_id IN ('+marks+')').bind(user.actor,...ids).all()).results,comments=(await env.DB.prepare("SELECT story_id,COUNT(*) AS count FROM auronet_news_comments WHERE status='Visible' AND story_id IN ("+marks+') GROUP BY story_id').bind(...ids).all()).results;
   return json({...result,stories:result.stories.map(story=>({...story,reactions:{counts:Object.fromEntries(counts.filter(r=>r.story_id===story.id).map(r=>[r.emoji,r.count])),mine:mine.find(r=>r.story_id===story.id)?.emoji||null},commentCount:comments.find(r=>r.story_id===story.id)?.count||0}))});
  }
  const match=path.match(/^\/api\/external-news\/([a-f0-9-]{36})(?:\/(reactions|comments|delete|restore)(?:\/([a-f0-9-]{36})\/delete)?)?$/);if(!match)throw new HttpError(404,'Story not found.');const [,id,action,commentId]=match;
  let row=await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id=?').bind(id).first();if(!row){await feed(env,privateData);row=await env.DB.prepare('SELECT payload FROM auronet_news_stories WHERE id=?').bind(id).first();}if(!row)throw new HttpError(404,'Story not found.');const story={...privateData.externalNewsSeed?.stories?.find(s=>s.id===id),...JSON.parse(row.payload),canDelete:user.role==='Admin'};if(excluded(story,privateData))throw new HttpError(404,'Story not found.');
  if(['delete','restore'].includes(action)&&!commentId){
   if(user.role!=='Admin')throw new HttpError(403,'Administrator access is required.');if(request.method!=='POST')throw new HttpError(405,'Use POST.');
   const input=await readBody(request,64);exactFields(input,['confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm '+(action==='delete'?'deleting':'restoring')+' this story.');await rateLimit(env,user,'news-moderation',20,3600);
   const title=await titleKey(story);
   if(action==='delete'){const value=JSON.stringify({id,title:story.title,removedAt:Date.now(),actor:user.actor});await env.DB.batch([env.DB.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(removedKey(id),value),env.DB.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(title,id)]);}
   else await env.DB.batch([env.DB.prepare('DELETE FROM auronet_settings WHERE key=?').bind(removedKey(id)),env.DB.prepare('DELETE FROM auronet_settings WHERE key=? AND value=?').bind(title,id)]);
   await audit(env,user,action==='delete'?'news.remove':'news.restore','success',requestId);return json({ok:true,id,removed:action==='delete'});
  }
  if((await removedIds(env,[story])).has(id))throw new HttpError(404,'Story not found.');if(ctx?.waitUntil)ctx.waitUntil(enrich(env,[story]));
  if(!action&&request.method==='GET')return json({story,reactions:await reactions(env,id,user.actor),comments:await comments(env,id,user)});
  if(action==='reactions'&&!commentId){if(request.method==='POST'){await rateLimit(env,user,'news-reaction',30,60);const input=await readBody(request,1024);exactFields(input,['emoji']);if(input.emoji!==null&&!choices.includes(input.emoji))throw new HttpError(400,'Choose an available reaction.');if(input.emoji===null)await env.DB.prepare('DELETE FROM auronet_news_reactions WHERE story_id=? AND actor=?').bind(id,user.actor).run();else await env.DB.prepare('INSERT INTO auronet_news_reactions (story_id,actor,emoji,updated_at) VALUES (?,?,?,?) ON CONFLICT(story_id,actor) DO UPDATE SET emoji=excluded.emoji,updated_at=excluded.updated_at').bind(id,user.actor,input.emoji,Date.now()).run();}else if(request.method!=='GET')throw new HttpError(405,'Use GET or POST.');return json(await reactions(env,id,user.actor));}
  if(action==='comments'){
   if(commentId&&request.method==='POST'){const input=await readBody(request,64);exactFields(input,['confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm removing this comment.');const old=await env.DB.prepare("SELECT owner_actor FROM auronet_news_comments WHERE id=? AND story_id=? AND status='Visible'").bind(commentId,id).first();if(!old||user.role!=='Admin'&&old.owner_actor!==user.actor)throw new HttpError(404,'Comment not found.');await env.DB.prepare("UPDATE auronet_news_comments SET status='Removed' WHERE id=?").bind(commentId).run();}
   else if(!commentId&&request.method==='POST'){await rateLimit(env,user,'news-comment',10,600);const input=await readBody(request,10000);exactFields(input,['text']);if(typeof input.text!=='string'||!input.text.trim()||input.text.length>2000)throw new HttpError(400,'Write a comment of up to 2,000 characters.');const cid=crypto.randomUUID(),createdAt=Date.now(),payload=await encrypt(env,{text:input.text.trim(),author:user.name,createdAt},'news-comment:'+cid);await env.DB.prepare("INSERT INTO auronet_news_comments (id,story_id,owner_actor,payload,status,created_at) VALUES (?,?,?,?,'Visible',?)").bind(cid,id,user.actor,payload,createdAt).run();}
   else if(commentId||request.method!=='GET')throw new HttpError(405,'Use GET or POST.');return json({comments:await comments(env,id,user)});
  }
  throw new HttpError(405,'Method not allowed.');
 }
 return {api,feed,media};
}
