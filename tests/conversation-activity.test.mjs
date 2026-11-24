import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},alice={'oai-authenticated-user-id':'alice','oai-authenticated-user-email':'alice@example.test'},bob={'oai-authenticated-user-id':'bob','oai-authenticated-user-email':'bob@example.test'},origin='https://community.test';
function harness(){const h=setup(),html='<html><head></head><body></body></html>',app=createWorker({assets:{'/index.html':{type:'text/html',body:Buffer.from(html).toString('base64')}},routes:{'/':'/index.html'},privateData:{groups:[]}});return {...h,request(path,{method='GET',data,token}={},identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':token||''})},...(data===undefined?{}:{body:JSON.stringify(data)})}),h.env,{});}};}
async function members(h){const admin=await(await h.request('/api/session')).json();for(const [who,name] of [[alice,'Alice'],[bob,'Bob']])assert.equal((await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name,email:who['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]}})).status,201);h.env.RESIDENT_ACCESS='enabled';return {admin,a:await(await h.request('/api/session',{},alice)).json(),b:await(await h.request('/api/session',{},bob)).json()};}
test('Visible comment and reaction totals appear on the feed and initial page without extra per-post requests',async()=>{
 const h=harness();try{const {admin,a,b}=await members(h),created=await(await h.request('/api/content',{method:'POST',token:admin.csrfToken,data:{title:'An active conversation',body:'A community topic.',type:'Article',visibility:'Public',group:''}})).json(),id=created.post.id,path='/api/posts/'+id+'/comments';
  let r=await h.request(path,{method:'POST',token:a.csrfToken,data:{text:'Thanks for starting this conversation.'}},alice);assert.equal(r.status,200);const comment=(await r.json()).comments[0];assert.equal(comment.author,'Alice');assert.equal(comment.canDelete,true);
  await h.request(path,{method:'POST',token:b.csrfToken,data:{text:'Here is another response.'}},bob);
  for(const [who,token,emoji] of [[alice,a.csrfToken,'👍🏽'],[bob,b.csrfToken,'🙏🏿']])assert.equal((await h.request('/api/posts/'+id+'/reactions',{method:'POST',token,data:{emoji}},who)).status,200);
  const list=await(await h.request('/api/content',{},alice)).json();assert.equal(list.posts[0].commentCount,2);assert.equal(list.posts[0].reactionCount,2);
  const body=await(await h.request('/',{},alice)).text(),state=JSON.parse(body.match(/id="auronet-bootstrap">([\s\S]*?)<\/script>/)[1]);assert.equal(state.posts[0].commentCount,2);assert.equal(state.posts[0].reactionCount,2);
  await h.request(path+'/'+comment.id+'/delete',{method:'POST',token:a.csrfToken,data:{confirm:true}},alice);assert.equal((await(await h.request('/api/content')).json()).posts[0].commentCount,1);await h.request('/api/posts/'+id+'/reactions',{method:'POST',token:b.csrfToken,data:{emoji:null}},bob);assert.equal((await(await h.request('/api/content')).json()).posts[0].reactionCount,1);
 }finally{h.sqlite.close();}
});
test('Comments are encrypted, respect post membership, require CSRF and can only be removed by the author or admin',async()=>{
 const h=harness();try{const {admin,a,b}=await members(h),post=(await(await h.request('/api/content',{method:'POST',token:a.csrfToken,data:{title:'Public post',body:'Text',type:'Article',visibility:'Public',group:''}},alice)).json()).post,path='/api/posts/'+post.id+'/comments';
  assert.equal((await h.request(path,{},{})).status,401);assert.equal((await h.request(path,{method:'POST',data:{text:'No CSRF'}},alice)).status,403);
  for(const data of [{text:''},{text:'x'.repeat(2001)},{text:'Hello',author:'Spoofed'}])assert.equal((await h.request(path,{method:'POST',token:a.csrfToken,data},alice)).status,400);
  const text='PRIVATE COMMENT <script>example</script>',comment=(await(await h.request(path,{method:'POST',token:a.csrfToken,data:{text}},alice)).json()).comments[0];assert.ok(!h.sqlite.prepare('SELECT payload FROM auronet_post_comments').get().payload.includes('PRIVATE COMMENT'));
  const remove=path+'/'+comment.id+'/delete';assert.equal((await h.request(remove,{method:'POST',token:b.csrfToken,data:{confirm:true}},bob)).status,404);assert.equal((await h.request(remove,{method:'POST',token:a.csrfToken,data:{confirm:false}},alice)).status,400);assert.equal((await h.request(remove,{method:'POST',token:admin.csrfToken,data:{confirm:true}})).status,200);
  const privatePost=(await(await h.request('/api/content',{method:'POST',token:a.csrfToken,data:{title:'Private',body:'Private text',type:'Article',visibility:'Private',group:''}},alice)).json()).post;assert.equal((await h.request('/api/posts/'+privatePost.id+'/comments',{},bob)).status,404);assert.equal((await h.request('/api/posts/'+privatePost.id+'/comments',{},alice)).status,200);
 }finally{h.sqlite.close();}
});
test('Conversation rows show linked counts beside the date while keeping their right-side thumbnail',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector:()=>({}),querySelectorAll:()=>[]},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.draw=row;',context);
 const post={id:'d0c0136d-72ab-43a2-9cf3-d3360a304789',author:'Member',title:'A conversation',date:'24 Nov 2026',type:'General',url:'/posts/d0c0136d-72ab-43a2-9cf3-d3360a304789/',image:'/post-media/photo.jpg',commentCount:3,reactionCount:8},html=context.draw(post);assert.match(html,/#comments/);assert.match(html,/aria-label="3 comments"/);assert.match(html,/#reactions/);assert.match(html,/aria-label="8 reactions"/);assert.match(html,/class="post-thumbnail"/);assert.ok(html.indexOf('class="post-thumbnail"')>html.indexOf('class="post-activity"'));
 const empty=context.draw({...post,commentCount:0,reactionCount:0});assert.match(empty,/aria-label="0 comments"/);assert.ok(!empty.includes('has-reactions'));
});
