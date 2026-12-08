export function createPostDocuments({HttpError,readBody,requireAdmin,rateLimit,keyBytes}){
 const limit=3*1024*1024, text=new TextEncoder(), decoder=new TextDecoder();
 const validId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const kinds={pdf:null,xlsx:'xl/workbook.xml',docx:'word/document.xml'};
 const typeError=()=>new HttpError(400,'Choose a valid PDF, XLSX or DOCX file without macros or embedded objects.');
 function officeFile(bytes,required){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),names=new Set();
  if(bytes.length<22||v.getUint32(0,true)!==0x04034b50)return false;
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557)&&(v.getUint32(end,true)!==0x06054b50||end+22+v.getUint16(end+20,true)!==bytes.length))end--;
  if(end<Math.max(0,bytes.length-65557))return false;
  let pos=v.getUint32(end+16,true),count=v.getUint16(end+10,true),total=0;
  if(v.getUint16(end+4,true)||v.getUint16(end+6,true)||v.getUint16(end+8,true)!==count||count>2048||pos+v.getUint32(end+12,true)!==end)return false;
  const start=pos;
  for(let i=0;i<count;i++){
   if(pos+46>end||v.getUint32(pos,true)!==0x02014b50||v.getUint16(pos+8,true)&1)return false;
   const len=v.getUint16(pos+28,true),off=v.getUint32(pos+42,true),next=pos+46+len+v.getUint16(pos+30,true)+v.getUint16(pos+32,true);
   if(!len||next>end||off+30>start||v.getUint32(off,true)!==0x04034b50)return false;
   const name=decoder.decode(bytes.subarray(pos+46,pos+46+len));
   if(v.getUint16(off+26,true)!==len||off+30+len+v.getUint16(off+28,true)+v.getUint32(pos+20,true)>start||
    decoder.decode(bytes.subarray(off+30,off+30+len))!==name||name.startsWith('/')||name.split('/').includes('..')||
    /[\\\\\u0000-\u001f]/.test(name)||/(?:vbaProject|activeX|\/embeddings\/)/i.test(name)||names.has(name))return false;
   total+=v.getUint32(pos+24,true);if(total>60*1024*1024)return false;
   names.add(name);pos=next;
  }
  return pos===end&&names.has('[Content_Types].xml')&&names.has(required);
 }
 async function submission(request,user,max=65536){
  const contentType=request.headers.get('content-type')||'';
  if(!/^multipart\/form-data(?:\s*;|$)/i.test(contentType))return{input:await readBody(request,max),file:null};
  requireAdmin(user);
  const cap=limit+max+4096,sizeError=()=>new HttpError(413,'Documents must be 3 MB or smaller.');
  if(Number(request.headers.get('content-length')||0)>cap)throw sizeError();
  const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'A request body is required.');
  const parts=[];let n=0;
  while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>cap){await reader.cancel();throw sizeError();}parts.push(value);}
  let form;try{form=await new Response(new Blob(parts),{headers:{'content-type':contentType}}).formData();}catch{throw new HttpError(400,'The document upload could not be read.');}
  const raw=form.get('data'),file=form.get('document');
  if([...form.keys()].length!==2||typeof raw!=='string'||text.encode(raw).length>max||!file?.arrayBuffer)throw new HttpError(400,'Choose one document.');
  if(!file.size||file.size>limit)throw sizeError();
  let input;try{input=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid post or comment.');}
  if(!input||Array.isArray(input)||typeof input!=='object')throw new HttpError(400,'Invalid post or comment.');
  return{input,file};
 }
 const context=(postId,commentId,id)=>'post-document:'+postId+':'+(commentId||'post')+':'+id;
 const bucketKey=(postId,commentId,id)=>'post-documents/'+postId+'/'+(commentId||'post')+'/'+id;
 async function prepare(env,user,postId,commentId,file,remove,previous){
  if(remove!==undefined&&(remove!==true||file))throw new HttpError(400,'Choose one document change.');
  if(!file&&remove===undefined)return previous;
  requireAdmin(user);
  if(!file)return undefined;
  await rateLimit(env,user,'document-upload',12,3600);
  const name=file.name.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim();
  const ext=name.split('.').at(-1)?.toLowerCase();
  if(!name||name.length>180||/[\\\\/]/.test(name)||!name.includes('.')||!Object.hasOwn(kinds,ext))throw typeError();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(ext==='pdf'?!decoder.decode(bytes.subarray(0,8)).startsWith('%PDF-'):!officeFile(bytes,kinds[ext]))throw typeError();
  const id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12)),key=await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['encrypt']);
  const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text.encode(context(postId,commentId,id))},key,bytes));
  const sealed=new Uint8Array(12+cipher.length);sealed.set(iv);sealed.set(cipher,12);
  await env.BUCKET.put(bucketKey(postId,commentId,id),sealed);
  return{id,name,size:bytes.length};
 }
 async function save(env,user,postId,commentId,file,remove,previous,write){
  const doc=await prepare(env,user,postId,commentId,file,remove,previous);
  try{return await write(doc||null);}
  catch(error){if(file&&doc)await env.BUCKET.delete(bucketKey(postId,commentId,doc.id)).catch(()=>{});throw error;}
 }
 async function download(request,env,postId,commentId,id,doc){
  if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET or HEAD.');
  if(!validId.test(id)||doc?.id!==id)throw new HttpError(404,'Document not found.');
  const stored=await env.BUCKET.get(bucketKey(postId,commentId,id));if(!stored||stored.size!==doc.size+28)throw new HttpError(404,'Document not found.');
  const safeName=doc.name.replace(/[^A-Za-z0-9 ._()\-]/g,'_'),encoded=encodeURIComponent(doc.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
  const headers={'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${safeName}"; filename*=UTF-8''${encoded}`,'Content-Length':String(doc.size)};
  if(request.method==='HEAD')return new Response(null,{headers});
  const sealed=stored.body instanceof Uint8Array?stored.body:new Uint8Array(await new Response(stored.body).arrayBuffer()),key=await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['decrypt']);
  const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:text.encode(context(postId,commentId,id))},key,sealed.subarray(12));
  return new Response(body,{headers});
 }
 return{submission,save,download};
}
