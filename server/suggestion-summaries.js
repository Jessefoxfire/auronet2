/* Community summaries are separate from the encrypted, owner-only originals. */
export function createSuggestionSummaries({HttpError,json,encrypt,decrypt,rateLimit,readBody,exactFields}){
 const prefix='suggestion-summary:';
 const escaped=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function names(item){return [...new Set([item.author,...String(item.author||'').split(/\s+/).filter(name=>name.length>=3)].filter(name=>name&&name.length>=2))];}
 function removeIdentity(text,item){
  let value=String(text||'');
  for(const name of names(item))value=value.replace(new RegExp('(?<![\\p{L}\\p{N}])'+escaped(name)+'(?![\\p{L}\\p{N}])','giu'),'[person]');
  return value.replace(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g,'[contact]').replace(/https?:\/\/\S+|www\.\S+/gi,'[link]').replace(/\+?\d[\d ().-]{5,}\d/g,'[contact]');
 }
 function safeSummary(value,item){
  if(typeof value!=='string'||!value.trim()||value.length>600||/[<>@]|https?:|www\.|\+?\d[\d ().-]{5,}\d|\[(?:person|contact|link)\]/i.test(value))return '';
  const text=value.trim().replace(/\s+/g,' ');if(removeIdentity(text,item)!==text)return '';return text;
 }
 async function read(env,id){const key=prefix+id,row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first();if(!row)return '';const state=JSON.parse(row.value);return state.state==='Ready'?(await decrypt(env,state.payload,key)).summary:'';}
 async function edit(request,env,user,path){
  if(!user.isOwner||user.isPublic)throw new HttpError(403,'Only the site owner can publish anonymous summaries.');if(request.method!=='PUT')throw new HttpError(405,'Use PUT.');const match=path.match(/^\/api\/suggestions\/([a-f0-9-]{36})\/summary$/);if(!match)throw new HttpError(404,'Suggestion not found.');
  const id=match[1],source=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('suggestion:'+id).first();if(!source)throw new HttpError(404,'Suggestion not found.');const item=await decrypt(env,JSON.parse(source.value).payload,'suggestion:'+id),input=await readBody(request,3000);exactFields(input,['summary']);
  const summary=safeSummary(input.summary,item);if(!summary)throw new HttpError(400,'Write a short paraphrase of up to 600 characters without names, contact details or links.');const key=prefix+id;
  await env.DB.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,JSON.stringify({state:'Ready',nextAt:0,payload:await encrypt(env,{summary},key)})).run();return json({summary});
 }
 async function mine(request,env,user){
  if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');if(request.method!=='GET')throw new HttpError(405,'Use GET.');
  const {results}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'suggestion:%' ORDER BY json_extract(value,'$.createdAt') DESC LIMIT 200").all(),items=[];
  for(const row of results){const item=await decrypt(env,JSON.parse(row.value).payload,row.key);if(item.memberId?item.memberId!==user.memberId:item.actor!==user.actor)continue;items.push({id:item.id,category:item.category,text:item.text,createdAt:item.createdAt,published:!!(await read(env,item.id))});}
  return json({suggestions:items});
 }
 async function community(request,env,user){
  if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');if(request.method!=='GET')throw new HttpError(405,'Use GET.');
  const {results}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'suggestion:%' ORDER BY json_extract(value,'$.createdAt') DESC LIMIT 200").all(),summaries=(await env.DB.prepare('SELECT key,value FROM auronet_settings WHERE key LIKE ?').bind(prefix+'%').all()).results,byId=new Map(summaries.map(row=>[row.key.slice(prefix.length),JSON.parse(row.value)])),items=[];
  for(const row of results){const item=await decrypt(env,JSON.parse(row.value).payload,row.key),cached=byId.get(item.id);if(cached?.state==='Ready'){const value=await decrypt(env,cached.payload,prefix+item.id),summary=safeSummary(value.summary,item);if(summary)items.push({id:item.id,category:item.category,summary});}}
  return json({suggestions:items,awaitingSummary:results.length>items.length});
 }
 return {community,mine,edit,read};
}
