/* Every caller is authorized by the Worker before accessing this private cache. */
export function createNewsletterReader({HttpError,newsletterSearch}){
 const maxBytes=20*1024*1024,pending=new WeakMap(),unavailable=(reason='unavailable')=>Object.assign(new HttpError(503,'The newsletter reader is temporarily unavailable. Please open the original PDF below.'),{readerReason:reason});
 async function readPdf(response){
  if(response.status!==200||!response.body){await response.body?.cancel();throw unavailable('http_'+response.status);}
  if(Number(response.headers.get('content-length'))>maxBytes){await response.body.cancel();throw unavailable('too_large');}
  const reader=response.body.getReader(),chunks=[];let size=0;try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw unavailable();chunks.push(value);}}catch(error){await reader.cancel().catch(()=>{});throw error;}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw unavailable('not_pdf');if(!response.headers.get('content-encoding')&&response.headers.has('content-length')&&Number(response.headers.get('content-length'))!==size)throw unavailable('length_mismatch');
  return bytes;
 }
 async function fill(env,key,url){
  let bytes;try{bytes=await readPdf(await (env.NEWSLETTER_FETCH||fetch)(url,{redirect:'manual',headers:{Accept:'application/pdf','User-Agent':'Mozilla/5.0',Referer:'https://auroville.org/'},signal:AbortSignal.timeout(8000)}));}
  catch(originError){
   const originReason=originError.readerReason||originError.name||'fetch';
   if(!env.EVENT_AI_BRIDGE_SECRET)throw unavailable('bridge_unconfigured;origin_'+originReason);
   try{bytes=await readPdf(await (env.NEWSLETTER_BRIDGE_FETCH||fetch)('https://auronet2-private.vercel.app/api/newsletter-fetch',{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.EVENT_AI_BRIDGE_SECRET,'Content-Type':'application/json'},body:JSON.stringify({url}),signal:AbortSignal.timeout(30000)}));}catch(error){throw unavailable('bridge_'+(error.readerReason||error.name||'fetch')+';origin_'+originReason);}
  }
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});return bytes;
 }
 function byteRange(value,size){
  const m=/^bytes=(\d*)-(\d*)$/.exec(value);if(!m||(!m[1]&&!m[2]))return null;
  let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Number(m[2]):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||(!m[1]&&Number(m[2])===0))return null;
  end=Math.min(end,size-1);return {offset:start,length:end-start+1};
 }
 return async function newsletterPdf(request,env,privateData){
  const params=new URL(request.url).searchParams,edition=params.get('edition')||'desktop',issue=await newsletterSearch.issue(env,privateData,params.get('issue')),url=edition==='desktop'?issue.pdfUrl:edition==='mobile'?issue.mobileUrl:null;
  if(!url)throw new HttpError(404,'Newsletter edition not found.');
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url)))].map(n=>n.toString(16).padStart(2,'0')).join(''),key=`newsletter-pdfs/${issue.issueNumber}/${edition}-${hash}.pdf`;
  const object=await env.BUCKET.get(key);let bytes;
  if(!object){
   let jobs=pending.get(env.BUCKET);if(!jobs){jobs=new Map();pending.set(env.BUCKET,jobs);}
   if(!jobs.has(key))jobs.set(key,fill(env,key,url).finally(()=>jobs.delete(key)));bytes=await jobs.get(key);
  }
  else bytes=await readPdf(new Response(object.body));
  if(!bytes)throw unavailable();
  const size=bytes.byteLength;
  const headers={'content-type':'application/pdf','content-disposition':`inline; filename="news-notes-${issue.issueNumber}-${edition}.pdf"`,'accept-ranges':'bytes','content-length':String(size)};
  if(request.method==='HEAD')return new Response(null,{headers});
  const value=request.headers.get('range'),range=value?byteRange(value,size):null;
  if(value&&!range)return new Response(null,{status:416,headers:{...headers,'content-length':'0','content-range':`bytes */${size}`}});
  if(range){headers['content-range']=`bytes ${range.offset}-${range.offset+range.length-1}/${size}`;headers['content-length']=String(range.length);}
  return new Response(range?bytes.subarray(range.offset,range.offset+range.length):bytes,{status:range?206:200,headers});
 };
}
