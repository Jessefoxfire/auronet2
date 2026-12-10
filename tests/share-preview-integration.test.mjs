import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';

const origin='https://www.auronet2.com',owner={'oai-authenticated-user-id':'owner-identity','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-identity','oai-authenticated-user-email':'a-member@example.test'};
const api='/api/share-previews';
const uuid='11111111-1111-4111-8111-111111111111';
function fixture(t){
 const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[]}});
 t.after(()=>h.sqlite.close());
 h.env.RESIDENT_ACCESS='enabled';
 const req=(path,{identity=owner,method='GET',data,token}={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,origin,'content-type':'application/json',...(token?{'x-csrf-token':token}:{})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{});
 async function token(identity=owner){return (await(await req('/api/session',{identity})).json()).csrfToken;}
 return {...h,req,token};
}
const forItem=(kind,id)=>api+'?kind='+kind+'&id='+id;
const pathOf=url=>new URL(url).pathname;
test('Share preview routes keep original records private and permit only the author to expose a public-visibility headline and uploaded JPEG',async t=>{
 const h=fixture(t),csrf=await h.token(),id=uuid,postImage='/post-media/'+'a'.repeat(64)+'.jpg',post={title:'Community garden',body:'Unshared private body',status:'Published',visibility:'Public',ownerId:'owner-identity',image:postImage};
 const postData=async value=>encrypt(h.env,value,'record:content:'+id);
 h.sqlite.prepare('INSERT INTO auronet_records VALUES (?, ?, ?, 1, ?, ?)').run(id,'content',await postData(post),Date.now(),'owner-identity');
 await h.env.BUCKET.put(postImage.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));
 const state=await(await h.req(forItem('post',id))).json();assert.equal(state.canPublish,true);assert.equal(state.preview,null);assert.equal(state.candidate.imageUrl,postImage);
 assert.equal((await h.req(api,{method:'PUT',data:{kind:'post',id,enabled:true,confirm:true,version:state.candidate.version}})).status,403);
 assert.equal((await h.req(forItem('post',id),{identity:{}})).status,401);
 const add=await h.req('/api/admin/users',{method:'POST',token:csrf,data:{name:'Member',email:'a-member@example.test',role:'User',status:'Approved',groups:[]}});
 assert.equal(add.status,201,await add.clone().text());
 const mcsrf=await h.token(member);assert.ok(mcsrf);
 const noPermission=await h.req(api,{identity:member,method:'PUT',token:mcsrf,data:{kind:'post',id,enabled:true,confirm:true,version:state.candidate.version}});
 assert.equal(noPermission.status,403);
 const published=await h.req(api,{method:'PUT',token:csrf,data:{kind:'post',id,enabled:true,confirm:true,version:state.candidate.version}});
 assert.equal(published.status,200,await published.clone().text());const {preview}=await published.json();assert.ok(preview.imageUrl);
 const guestPage=await h.req(pathOf(preview.url),{identity:{}});assert.equal(guestPage.status,200);const html=await guestPage.text();
 assert.match(html,/og:title[^>]*Community garden/);assert.doesNotMatch(html,/Unshared private body|owner-identity|\/post-media\//);
 const guestImage=await h.req(pathOf(preview.imageUrl),{identity:{}});assert.equal(guestImage.status,200);assert.equal(guestImage.headers.get('cross-origin-resource-policy'),'cross-origin');
 assert.equal((await h.req(postImage,{identity:{}})).status,401);
 h.sqlite.prepare('UPDATE auronet_records SET payload=?,version=version+1 WHERE id=?').run(await postData({...post,visibility:'Private',group:'private'}),id);
 assert.equal((await h.req(pathOf(preview.url),{identity:{}})).status,404);
 assert.equal((await h.req(pathOf(preview.imageUrl),{identity:{}})).status,404);
 assert.equal((await(await h.req(forItem('post',id))).json()).canPublish,false);
});
test('Named topic titles accept up to 160 code units and only the creator can enable a topic preview',async t=>{
 const h=fixture(t),csrf=await h.token(),title='The PTDC Maze – '+ 'x'.repeat(130);
 const created=await h.req('/api/chatroom/topics',{method:'POST',token:csrf,data:{title}});
 assert.equal(created.status,201,await created.clone().text());const {topic}=await created.json();assert.equal(topic.title,title);
 const rejected=await h.req('/api/chatroom/topics/'+topic.id,{method:'PUT',token:csrf,data:{title:'x'.repeat(161),previousTitle:title}});
 assert.equal(rejected.status,400);assert.match(await rejected.text(),/160/);
 const state=await(await h.req(forItem('topic',topic.id))).json();assert.equal(state.canPublish,true);assert.equal(state.candidate.title,title);
 const published=await h.req(api,{method:'PUT',token:csrf,data:{kind:'topic',id:topic.id,enabled:true,confirm:true,version:state.candidate.version}});
 assert.equal(published.status,200,await published.clone().text());const {preview}=await published.json();
 const html=await(await h.req(pathOf(preview.url),{identity:{}})).text();
 assert.match(html,new RegExp('/chatroom/\\?topic='+topic.id));
 assert.equal((await h.req('/api/chatroom?topic='+topic.id,{identity:{}})).status,401);
});
test('Only an active Marketplace listing can expose its headline and approved first image, never seller contact details',async t=>{
 const h=fixture(t),csrf=await h.token(),image='/market-media/'+'b'.repeat(64)+'.jpg';
 const jpeg=new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg'));
 await h.env.BUCKET.put(image.slice(1),jpeg);
 await h.env.BUCKET.put(image.slice(1).replace('market-media/','market-thumbs/'),jpeg);
 const added=await h.req('/api/marketplace',{method:'POST',token:csrf,data:{title:'Second-hand hardware',description:'Private seller remarks',kind:'Sell',price:500,sellerName:'Seller name',phone:'+91 90000 12345',email:'seller@example.test',image}});
 assert.equal(added.status,201,await added.clone().text());const {listing}=await added.json();
 const state=await(await h.req(forItem('listing',listing.id))).json();assert.equal(state.canPublish,true);assert.equal(state.candidate.imageUrl,image+'?size=card');
 const opt=await h.req(api,{method:'PUT',token:csrf,data:{kind:'listing',id:listing.id,enabled:true,confirm:true,version:state.candidate.version}});
 assert.equal(opt.status,200,await opt.clone().text());const {preview}=await opt.json();
 const response=await h.req(pathOf(preview.url),{identity:{}});assert.equal(response.status,200);const html=await response.text();
 assert.match(html,/og:title[^>]*Second-hand hardware/);assert.doesNotMatch(html,/Seller name|90000|seller@example.test|Private seller remarks|market-media/);
 assert.match(html,new RegExp('/buy-sell-donate/\\?listing='+listing.id));
 const completed=await h.req('/api/marketplace/'+listing.id+'/complete',{method:'POST',token:csrf,data:{version:listing.version}});assert.equal(completed.status,200,await completed.clone().text());
 assert.equal((await h.req(pathOf(preview.url),{identity:{}})).status,404);
 assert.equal((await h.req(pathOf(preview.imageUrl),{identity:{}})).status,404);
});
