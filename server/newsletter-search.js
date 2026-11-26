/* Newsletter text stays behind the same membership checks as the online reader. */
export function createNewsletterSearch({HttpError,json}) {
 let seedCache,seedSource;
 const normalize=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f\u00ad]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const official=value=>{let u;try{u=new URL(value);}catch{}if(!u||u.protocol!=='https:'||!['auroville.org','www.auroville.org','files.auroville.org'].includes(u.hostname)||u.username||u.password||!u.pathname.toLowerCase().endsWith('.pdf'))throw new HttpError(400,'Use the official newsletter PDF.');u.hash='';return u.href;};
 const fallback={issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'https://auroville.org/auroville-org/289448_comp-1158-19_November_2026.pdf',mobileUrl:'https://auroville.org/auroville-org/289449_mob-1158-19_November_2026.pdf',pages:[]};
 async function seeds(privateData){
  if(privateData.newsNotesIndex)return privateData.newsNotesIndex.issues;
  if(!privateData.newsNotesIndexGzip)return [fallback];
  if(!seedCache||seedSource!==privateData.newsNotesIndexGzip){seedSource=privateData.newsNotesIndexGzip;seedCache=(async()=>{const bytes=Uint8Array.from(atob(privateData.newsNotesIndexGzip),c=>c.charCodeAt(0)),stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return JSON.parse(await new Response(stream).text()).issues;})();}return seedCache;
 }
 async function issues(env,privateData){
  const map=new Map((await seeds(privateData)).map(i=>[i.issueNumber,{...i,pages:[...i.pages]}]));
  const {results}=await env.DB.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'news-notes-pages:%' LIMIT 100").all();
  for(const row of results){const item=JSON.parse(row.value),prior=map.get(item.issueNumber),pages=new Map((prior?.pages||[]).map(p=>[p.pageNumber,p]));for(const p of item.pages)pages.set(p.pageNumber,p);map.set(item.issueNumber,{...prior,...item,pages:[...pages.values()].sort((a,b)=>a.pageNumber-b.pageNumber)});}
  return [...map.values()].sort((a,b)=>b.issueNumber-a.issueNumber);
 }
 async function issue(env,privateData,number){const all=await metadata(env,privateData),selected=number?all.find(i=>String(i.issueNumber)===String(number)):all[0];if(!selected)throw new HttpError(404,'This newsletter issue is not indexed yet.');return selected;}
 async function metadata(env,privateData){
  // The issue list and PDF reader need URLs and page counts, not 164 pages of search text.
  const seed=privateData.newsNotesMetadata||(await seeds(privateData)).map(({pages,...item})=>({...item,pageNumbers:pages.map(p=>p.pageNumber)}));
  const map=new Map(seed.map(i=>[i.issueNumber,{...i,pageNumbers:new Set(i.pageNumbers)}]));
  const {results}=await env.DB.prepare(`SELECT json_extract(saved.value,'$.issueNumber') AS issueNumber,json_extract(saved.value,'$.issueDate') AS issueDate,json_extract(saved.value,'$.pdfUrl') AS pdfUrl,json_extract(saved.value,'$.mobileUrl') AS mobileUrl,json_extract(saved.value,'$.indexedAt') AS indexedAt,(SELECT json_group_array(json_extract(page.value,'$.pageNumber')) FROM json_each(saved.value,'$.pages') AS page) AS pageNumbers FROM auronet_settings AS saved WHERE key LIKE 'news-notes-pages:%' LIMIT 100`).all();
  for(const row of results){const prior=map.get(row.issueNumber),{pageNumbers,...item}=row,pages=new Set([...(prior?.pageNumbers||[]),...JSON.parse(pageNumbers||'[]')]);map.set(row.issueNumber,{...prior,...Object.fromEntries(Object.entries(item).filter(([,v])=>v!==null)),pageNumbers:pages});}
  return [...map.values()].sort((a,b)=>b.issueNumber-a.issueNumber).map(({pageNumbers,...item})=>({...item,indexedPages:pageNumbers.size}));
 }
 async function search(request,env,privateData){
  const q=new URL(request.url).searchParams.get('q')?.trim()||'';if(q.length>160)throw new HttpError(400,'Use a shorter search.');const query=normalize(q),terms=query.split(' ').filter(Boolean),all=await issues(env,privateData),results=[];
  if(terms.length)for(const issue of all)for(const page of issue.pages){
   const text=page.text,hay=normalize(text),headings=page.headings||[];if(!terms.every(t=>hay.includes(t)))continue;
   const positions=terms.map(t=>text.toLowerCase().indexOf(t)).filter(p=>p>=0),at=positions.length?Math.min(...positions):0;
   const heading=[...headings].filter(h=>h.offset<=at).sort((a,b)=>b.offset-a.offset)[0]||headings[0],title=heading?.text||page.title||'News & Notes';
   const start=Math.max(0,at-85),excerpt=(start?'…':'')+text.slice(start,start+230).replace(/\s+/g,' ').trim()+(start+230<text.length?'…':'');
   const exact=terms.reduce((sum,t)=>sum+((' '+hay+' ').includes(' '+t+' ')?10:1),0),score=exact+(normalize(title).includes(query)?25:0)+(hay.includes(query)?10:0);
   results.push({title,excerpt,issueNumber:issue.issueNumber,issueDate:issue.issueDate,pageNumber:page.pageNumber,url:'/news-notes/?issue='+issue.issueNumber+'&page='+page.pageNumber,score});
  }
  results.sort((a,b)=>b.score-a.score||b.issueNumber-a.issueNumber||a.pageNumber-b.pageNumber);
  const summary=all.map(i=>({issueNumber:i.issueNumber,issueDate:i.issueDate,indexedPages:i.pages.length}));return json({query:q,total:results.length,results:results.slice(0,40).map(({score,...r})=>r),issues:summary});
 }
 async function sync(args,env,privateData){
  if(!Number.isInteger(args.issueNumber)||args.issueNumber<1||!/^\d{4}-\d{2}-\d{2}$/.test(args.issueDate)||!Number.isFinite(Date.parse(args.issueDate+'T00:00:00Z')))throw new HttpError(400,'A valid issue number and date are required.');
  const pdfUrl=official(args.pdfUrl),mobileUrl=args.mobileUrl===undefined?undefined:official(args.mobileUrl);if(!Array.isArray(args.pages)||args.pages.length>10)throw new HttpError(400,'Index at most ten pages per batch.');
  const pages=args.pages.map(p=>{if(!Number.isInteger(p.pageNumber)||p.pageNumber<1||p.pageNumber>100||typeof p.text!=='string'||!p.text.trim()||p.text.length>30000||typeof p.title!=='string'||p.title.length>200)throw new HttpError(400,'Check the page number, title and extracted text.');return {pageNumber:p.pageNumber,title:p.title.trim(),text:p.text.trim(),headings:[]};});
  const key='news-notes-pages:'+args.issueNumber,row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first(),prior=row?JSON.parse(row.value):null;if(prior&&prior.pdfUrl!==pdfUrl)throw new HttpError(409,'The saved issue uses a different source PDF.');
  const existing=new Map((prior?.pages||[]).map(p=>[p.pageNumber,p]));for(const p of pages)existing.set(p.pageNumber,p);const saved={issueNumber:args.issueNumber,issueDate:args.issueDate,pdfUrl,pages:[...existing.values()],indexedAt:new Date().toISOString(),...((mobileUrl||prior?.mobileUrl)?{mobileUrl:mobileUrl||prior.mobileUrl}:{})};if(JSON.stringify(saved).length>1200000)throw new HttpError(413,'This issue contains too much text.');
  await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,JSON.stringify(saved)).run();return {issueNumber:args.issueNumber,indexedPages:existing.size};
 }
 return {search,metadata,issue,sync};
}
