import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

const origin='https://www.auronet2.com',path='/share/ptdc-maze/',image=path+'banner-v1.jpg';
const asset=(file,type)=>({type,body:readFileSync('web/'+file).toString('base64')});
const app=createWorker({assets:{
 '/ptdc-share.html':asset('ptdc-share.html','text/html; charset=utf-8'),
 '/ptdc-share.css':asset('ptdc-share.css','text/css; charset=utf-8'),
 '/assets/ptdc-maze-preview-v1.jpg':asset('assets/ptdc-maze-preview-v1.jpg','image/jpeg'),
},routes:{},privateData:{},publicAccess:false});
const req=(url,env,method='GET')=>app.fetch(new Request(origin+url,{method}),env,{});

test('The one approved teaser serves preview metadata and a small JPEG without a session',async()=>{
 // It must work with no membership database or decryption key at all.
 const page=await req(path,{});assert.equal(page.status,200);assert.equal(page.headers.has('set-cookie'),false);
 const html=await page.text();
 assert.match(html,/<meta property="og:title" content="The PTDC Maze – How to keep track when prices are listed nowhere">/);
 assert.ok(html.includes('<meta property="og:image" content="'+origin+image+'">'));
 assert.ok(html.includes('href="/chatroom/?topic=ptdc-maze">Join the discussion'));
 assert.doesNotMatch(html,/auronet-bootstrap|<script|message=/);
 const banner=await req(image,{});assert.equal(banner.status,200);assert.equal(banner.headers.get('content-type'),'image/jpeg');
 assert.equal(banner.headers.get('cross-origin-resource-policy'),'cross-origin');
 const jpeg=new Uint8Array(await banner.arrayBuffer());assert.equal(jpeg[0],255);assert.equal(jpeg[1],216);assert.ok(jpeg.byteLength<300000);
 const head=await req(image,{},'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
 assert.equal((await req(path+'preview.css',{})).status,200);
 assert.equal((await req(path.slice(0,-1),{})).headers.get('location'),path);
 assert.equal((await req(path,{},'POST')).status,405);
});

test('The approved preview never includes messages, members or any topic’s uploaded media',async t=>{
 const h=setup();t.after(()=>h.sqlite.close());
 const query='?message=private-reference&topic=other';
 assert.equal(await (await req(path+query,h.env)).text(),await (await req(path,h.env)).text());
 const chat=await req('/chatroom/?topic=ptdc-maze',h.env);
 assert.equal(chat.status,302);
 assert.equal(chat.headers.get('location'),'/sign-in/?return_to='+encodeURIComponent('/chatroom/?topic=ptdc-maze'));
 for(const restricted of ['/api/chatroom','/api/chatroom/topics','/api/chatroom/spotlight','/api/chatroom/topics/11111111-1111-4111-8111-111111111111/banner',path+'other-topic.jpg','/share/another-topic/preview.jpg']){
  assert.equal((await req(restricted,h.env)).status,401,restricted);
 }
});
