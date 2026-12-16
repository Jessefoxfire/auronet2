import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
import {readFile} from 'node:fs/promises';

const origin='https://documents.test',owner={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.test'};
const member={'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.test'};
const group='garden', app=createWorker({assets:{},routes:{},privateData:{groups:[{value:group,name:'Garden'}]}});
const pdf=new File(['%PDF-1.7\nDocument fixture for upload checks.\n%%EOF\n'],'Notice.pdf',{type:'application/pdf'});
function harness(){
 const h=setup();h.env.RESIDENT_ACCESS='enabled';
 return {...h,request(path,{method='GET',data,file,token,identity=owner}={}){
  const headers=new Headers(identity);let body;
  if(['POST','PUT'].includes(method)){
   headers.set('origin',origin);headers.set('sec-fetch-site','same-origin');headers.set('x-csrf-token',token);
   if(file){body=new FormData();body.set('document',file);body.set('data',JSON.stringify(data));}
   else{headers.set('content-type','application/json');body=JSON.stringify(data);}
  }
  return app.fetch(new Request(origin+path,{method,headers,body}),h.env,{});
 }};
}
const auth=async(h,identity)=> (await (await h.request('/api/session',{identity})).json()).csrfToken;
const postData={title:'Test notice',body:'Document fixture',type:'Article',visibility:'Public',group:''};
const savedPost=async(h,opts)=>{const r=await h.request('/api/content',{method:'POST',...opts});assert.equal(r.status,201,await r.clone().text());return (await r.json()).post;};
const download=(post,comment)=>'/api/posts/'+post.id+(comment?'/comments/'+comment.id:'')+'/document/'+(comment||post).document.id;
async function addMember(h,token){
 const r=await h.request('/api/admin/users',{method:'POST',token,data:{name:'Approved reader',email:'member@example.test',role:'User',status:'Approved',groups:[],confirmAdmin:false}});
 assert.equal(r.status,201,await r.clone().text());return auth(h,member);
}

test('Admin can attach an encrypted file to a post; approved readers download it as a file',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);await addMember(h,token);
 const post=await savedPost(h,{data:postData,file:pdf,token});
 assert.equal(post.document.name,'Notice.pdf');
 const path=download(post),r=await h.request(path,{identity:member});
 assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/^attachment;.*Notice\.pdf/);
 assert.match(r.headers.get('cache-control'),/no-store/);
 assert.equal(await r.text(),await pdf.text());
 const stored=[...h.objects.entries()].find(([key])=>key.startsWith('post-documents/'));
 assert.ok(stored);assert.notDeepEqual(stored[1],new Uint8Array(await pdf.arrayBuffer()));
 assert.equal((await h.request(path,{identity:{}})).status,401);
 const head=await h.request(path,{method:'HEAD',identity:member});
 assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(pdf.size));assert.equal(await head.text(),'');
});

test('A comment can be posted with just a document and its link stops working after removal',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);await addMember(h,token);
 const post=await savedPost(h,{data:postData,token}),path='/api/posts/'+post.id+'/comments';
 const r=await h.request(path,{method:'POST',data:{text:''},file:pdf,token});
 assert.equal(r.status,200,await r.clone().text());
 const c=(await r.json()).comments[0];assert.equal(c.document.name,pdf.name);
 assert.equal(await (await h.request(download(post,c),{identity:member})).text(),await pdf.text());
 const before=(await (await h.request(path,{identity:member})).json()).comments[0];assert.equal(before.document.id,c.document.id);
 const edit=await h.request(path+'/'+c.id,{method:'PUT',token,data:{text:'Notice superseded',removeDocument:true}});
 assert.equal(edit.status,200,await edit.clone().text());assert.equal((await edit.json()).comments[0].document,null);
 assert.equal((await h.request(download(post,c),{identity:member})).status,404);
});

test('Approved non-admin members can attach a document to a post and to a comment',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner),readerToken=await addMember(h,token);
 const asMember={token:readerToken,identity:member};
 const post=await savedPost(h,{...asMember,data:postData,file:pdf}),path='/api/posts/'+post.id+'/comments';
 assert.equal(await (await h.request(download(post))).text(),await pdf.text());
 const r=await h.request(path,{method:'POST',data:{text:'Hello'},file:pdf,...asMember});assert.equal(r.status,200,await r.clone().text());
 const comment=(await r.json()).comments[0];assert.equal(comment.text,'Hello');
 assert.equal(await (await h.request(download(post,comment))).text(),await pdf.text());
 const edited=await h.request(path+'/'+comment.id,{method:'PUT',data:{text:'Updated',removeDocument:true},...asMember});
 assert.equal(edited.status,200,await edited.clone().text());
 assert.equal((await h.request(download(post,comment))).status,404);
});

test('A document follows the post audience and is unavailable after the post is archived',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);await addMember(h,token);
 const post=await savedPost(h,{data:{...postData,visibility:'Private',group},file:pdf,token});
 assert.equal((await h.request(download(post),{identity:member})).status,404);
 assert.equal((await h.request(download(post))).status,200);
 const r=await h.request('/api/content/'+post.id+'/delete',{method:'POST',token,data:{version:post.version,confirm:true}});assert.equal(r.status,200);
 assert.equal((await h.request(download(post))).status,404);
});

test('The original example spreadsheet round-trips unchanged in isolated testing',{skip:!process.env.POST_DOCUMENT_SAMPLE},async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);
 const bytes=await readFile(process.env.POST_DOCUMENT_SAMPLE);
 const file=new File([bytes],'Holiday List - 2027.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const post=await savedPost(h,{data:postData,token,file});
 assert.deepEqual(Buffer.from(await (await h.request(download(post))).arrayBuffer()),bytes);
});

test('Editing a post can add, preserve and remove an attachment',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);
 const post=await savedPost(h,{data:postData,token}),route='/api/content/'+post.id;
 const put=async (version,data,file)=>{
  const r=await h.request(route,{method:'PUT',token,data:{version,title:post.title,body:post.body,...data},file});
  assert.equal(r.status,200,await r.clone().text());return (await r.json()).post;
 };
 const withDocument=await put(post.version,{},pdf);assert.equal(withDocument.document.name,pdf.name);
 const changed=await put(withDocument.version,{body:'Text updated'});assert.equal(changed.document.id,withDocument.document.id);
 const cleared=await put(changed.version,{removeDocument:true});assert.equal(cleared.document,undefined);
 assert.equal((await h.request(download(withDocument))).status,404);
});

test('Post News and admin Publish store attachments with the post',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner);
 const sourceResp=await h.request('/api/news-sources',{method:'POST',token,data:{name:'Test source'}});
 assert.equal(sourceResp.status,201,await sourceResp.clone().text());const {source}=await sourceResp.json();
 const newsResp=await h.request('/api/admin/source-news',{method:'POST',token,file:pdf,data:{sourceId:source.id,title:'News with file',body:'News body'}});
 assert.equal(newsResp.status,201,await newsResp.clone().text());const {post}=await newsResp.json();
 assert.equal(await (await h.request(download(post))).text(),await pdf.text());
 const adminResp=await h.request('/api/admin/content',{method:'POST',token,file:pdf,data:{...postData,type:'Announcement',status:'Published'}});
 assert.equal(adminResp.status,201,await adminResp.clone().text());const {record}=await adminResp.json();
 assert.equal(await (await h.request(download(record))).text(),await pdf.text());
 const update=await h.request('/api/admin/content/'+record.id,{method:'PUT',token,data:{...postData,type:'Announcement',status:'Published',version:record.version}});
 assert.equal(update.status,200,await update.clone().text());
 assert.equal((await update.json()).record.document.id,record.document.id);
});

test('A linked-news comment attachment is available only to approved readers of a visible comment',async t=>{
 const h=harness();t.after(()=>h.sqlite.close());const token=await auth(h,owner),readerToken=await addMember(h,token);
 const created=await h.request('/api/external-news',{method:'POST',token,data:{url:'https://example.org/tender-news',title:'Sample story',publisher:'Example',date:'2026-01-02',confirm:true}});
 assert.equal(created.status,201,await created.clone().text());const {id}=await created.json();
 const route='/api/external-news/'+id+'/comments',newComment=await h.request(route,{method:'POST',token:readerToken,identity:member,data:{text:''},file:pdf});
 assert.equal(newComment.status,200,await newComment.clone().text());const [comment]=(await newComment.json()).comments;
 const path=route+'/'+comment.id+'/document/'+comment.document.id;
 assert.equal(await (await h.request(path)).text(),await pdf.text());
 assert.equal((await h.request(path,{identity:{}})).status,401);
 const removed=await h.request(route+'/'+comment.id+'/delete',{method:'POST',token:readerToken,identity:member,data:{confirm:true}});
 assert.equal(removed.status,200,await removed.clone().text());assert.equal((await h.request(path)).status,404);
});
