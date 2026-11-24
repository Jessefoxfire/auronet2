import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
test('Only admins can add or remove important status while editing public posts, and ordinary edits preserve it',async()=>{
 const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}}),owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'},origin='https://community.test';
 async function request(path,method='GET',data,csrf,identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':csrf||''})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{});}
 try{const admin=await (await request('/api/session')).json();await request('/api/admin/users','POST',{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]},admin.csrfToken);h.env.RESIDENT_ACCESS='enabled';const user=await (await request('/api/session','GET',undefined,undefined,member)).json();let r=await request('/api/content','POST',{title:'Member story',body:'A welcome message.',type:'Article',visibility:'Public',group:''},user.csrfToken,member);const post=(await r.json()).post,path='/api/content/'+post.id;
  for(const important of [true,false])assert.equal((await request(path,'PUT',{title:post.title,body:post.body,version:1,important},user.csrfToken,member)).status,403);
  r=await request(path,'PUT',{title:post.title,body:post.body,version:1,important:true},admin.csrfToken);assert.equal(r.status,200);assert.equal((await r.json()).post.priority,'Top story');
  r=await request(path,'PUT',{title:post.title,body:'Edited welcome.',version:2},user.csrfToken,member);assert.equal(r.status,200);assert.equal((await r.json()).post.priority,'Top story');
  r=await request(path,'PUT',{title:post.title,body:post.body,version:3,important:false},admin.csrfToken);assert.equal((await r.json()).post.priority,'Normal');
  r=await request('/api/content','POST',{title:'Private story',body:'Private welcome.',type:'Article',visibility:'Private',group:''},admin.csrfToken);const privatePost=(await r.json()).post;assert.equal((await request('/api/content/'+privatePost.id,'PUT',{title:privatePost.title,body:privatePost.body,version:1,important:true},admin.csrfToken)).status,400);
 }finally{h.sqlite.close();}
});
