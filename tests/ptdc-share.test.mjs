import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';

const origin='https://www.auronet2.com',path='/share/ptdc-maze/',image=path+'banner-v1.jpg';
const asset=(file,type)=>({type,body:readFileSync('web/'+file).toString('base64')});
const app=createWorker({assets:{
 '/ptdc-share.html':asset('ptdc-share.html','text/html; charset=utf-8'),
 '/ptdc-share.css':asset('ptdc-share.css','text/css; charset=utf-8'),
 '/assets/ptdc-maze-preview-v1.jpg':asset('assets/ptdc-maze-preview-v1.jpg','image/jpeg'),
},routes:{},privateData:{},publicAccess:false});
const req=(url,env,method='GET',headers={})=>app.fetch(new Request(origin+url,{method,headers}),env,{});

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
 assert.equal(chat.status,200);
 assert.match(await chat.text(),/href="\/sign-in\/\?return_to=%2Fchatroom%2F%3Ftopic%3Dptdc-maze"/);
 for(const restricted of ['/api/chatroom','/api/chatroom/topics','/api/chatroom/spotlight','/api/chatroom/topics/11111111-1111-4111-8111-111111111111/banner',path+'other-topic.jpg','/share/another-topic/preview.jpg']){
  assert.equal((await req(restricted,h.env)).status,401,restricted);
 }
});

test('Existing PTDC message links have the public card on the first response and preserve their sign-in destination',async t=>{
 const h=setup();t.after(()=>h.sqlite.close());
 const ptdc='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',msg='1796880000000-33333333-3333-4333-8333-333333333333';
 const insert=async(id,record)=>{
  const key='chatroom-topic:'+id;
  h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(key,await encrypt(h.env,record,key));
 };
 const renamed='The PTDC Maze – Prices & balances before checkout?';
 await insert(ptdc,{title:renamed,creator:'Test member',bannerVersion:other,aliases:['ptdc-maze-how-to-keep-track-when-prices-are-listed-nowhere','ptdc-maze']});
 await insert(other,{title:'Another member-only topic',creator:'Test member'});
 const direct='/chatroom/?topic='+ptdc+'&message='+msg;
 for(const path of [direct,direct+'&card=1',direct+'&card=1&v=1234abcd']){
  const preview=await req(path,h.env,'GET',{'user-agent':'WhatsApp/2.26'});
  assert.equal(preview.status,200);
  assert.equal(preview.headers.get('location'),null);
  const html=await preview.text();
  assert.match(html,/<meta property="og:title" content="The PTDC Maze – Prices &amp; balances before checkout\?"/);
  assert.ok(html.includes('property="og:image" content="'+origin+image+'"'));
  assert.ok(html.includes('property="og:url" content="'+origin+path.replaceAll('&','&amp;')+'"'));
  assert.ok(html.includes('href="/sign-in/?return_to='+encodeURIComponent(direct)+'"'));
  assert.doesNotMatch(html,/Test member|auronet-bootstrap|\/api\/chatroom|Another member-only topic/);
 }
 for(const path of ['/chatroom/?topic=ptdc-maze&card=1&v=112233aa','/share/ptdc-maze/']){
  const publicPage=await req(path,h.env);
  assert.match(await publicPage.text(),/<meta property="og:title" content="The PTDC Maze – Prices &amp; balances before checkout\?"/);
 }
 assert.equal(await (await req(direct,h.env,'HEAD')).text(),'');
 for(const path of ['/chatroom/?message='+msg,'/chatroom/?topic='+other+'&message='+msg,direct+'&topic=ptdc-maze',direct+'&return_to=https://outside.example',direct+'&card=bad',direct+'&card=1&v=too-long'])assert.equal((await req(path,h.env)).status,302);
 assert.equal((await req('/api/chatroom?topic='+ptdc+'&message='+msg,h.env)).status,401);
 const matchingTitle='The PTDC Maze – How to keep track when prices are listed nowhere';
 await insert('99999999-9999-4999-8999-999999999999',{title:matchingTitle,creator:'Different topic'});
 const ambiguous=await (await req('/chatroom/?topic=ptdc-maze',h.env)).text();
 assert.ok(ambiguous.includes(matchingTitle));assert.doesNotMatch(ambiguous,/Prices &amp; balances before checkout/);
});
