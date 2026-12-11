import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';

const site='https://www.auronet2.com',id='11111111-1111-4111-8111-111111111111';
const route='/posts/'+id+'/',imageRoute='/share/post-image/'+id+'.jpg';
const file='/post-media/'+'e'.repeat(64)+'.jpg';
function fixture(t){
 const {env,sqlite}=setup();t.after(()=>sqlite.close());
 const app=createWorker({assets:{'/session-resume.html':{type:'text/html',body:readFileSync('web/session-resume.html').toString('base64')}},routes:{},privateData:{groups:[]}});
 const read=(path,method='GET',headers={})=>app.fetch(new Request(site+path,{method,headers}),env,{});
 const record={title:'Craft & community <today>',body:'Keep this post body behind sign-in',ownerId:'another-member',status:'Published',visibility:'Public',group:'',image:file,document:{name:'private.pdf'}};
 async function save(fields={},version=1){const payload=await encrypt(env,{...record,...fields},'record:content:'+id);
  sqlite.prepare("INSERT INTO auronet_records VALUES (?,'content',?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,version=excluded.version").run(id,payload,version,Date.now(),'another-member');}
 return {env,save,read};
}
test('An old and a fresh community-wide post link both return the current escaped headline and photo without exposing the body',async t=>{
 const f=fixture(t);await f.save();await f.env.BUCKET.put(file.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));
 for(const suffix of ['', '?card=1', '?card=1&v=1']){
  const res=await f.read(route+suffix);assert.equal(res.status,200);assert.match(res.headers.get('x-robots-tag'),/noindex/);
  const html=await res.text();assert.match(html,/og:title" content="Craft &amp; community &lt;today&gt;"/);assert.match(html,/og:image" content="https:\/\/www\.auronet2\.com\/share\/post-image\//);assert.doesNotMatch(html,/Keep this post body|another-member|private\.pdf|\/post-media\/|Sign in \| AuroNet2/);assert.match(html,/session-resume\.js/);
 }
 const img=await f.read(imageRoute+'?v=1');assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/jpeg');assert.equal(img.headers.get('cross-origin-resource-policy'),'cross-origin');
 assert.ok((await img.arrayBuffer()).byteLength>20);
 assert.equal((await f.read(file)).status,401);
 assert.equal((await f.read('/api/content')).status,401);
 await f.save({title:'Revised craft headline'},2);
 assert.match(await (await f.read(route+'?card=1&v=2')).text(),/Revised craft headline/);
 assert.equal((await f.read(route,'HEAD')).status,200);
});
test('Missing photos use the brand fallback with the real title; private, grouped, archived and unknown posts stay generic',async t=>{
 const f=fixture(t);await f.save();
 const html=await (await f.read(route)).text();assert.match(html,/og:image" content="https:\/\/www\.auronet2\.com\/assets\/pwa\/icon-512\.png"/);assert.match(html,/Craft &amp; community/);
 assert.equal((await f.read(imageRoute)).status,404);
 await f.env.BUCKET.put(file.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));
 for(const fields of [{visibility:'Private'},{group:'group-only'},{status:'Archived'},{status:'Draft'}]){
  await f.save(fields);const res=await f.read(route+'?card=1');assert.equal(res.status,200);const html=await res.text();
  assert.match(html,/Sign in \| AuroNet2/);assert.doesNotMatch(html,/Craft &amp;|post-image/);assert.equal((await f.read(imageRoute)).status,404);
 }
 const unknown=await f.read('/posts/22222222-2222-4222-8222-222222222222/');assert.match(await unknown.text(),/Sign in \| AuroNet2/);
});
test('The in-app preview uses the same versioned link as the signed-out card',async t=>{
 const f=fixture(t);await f.save({title:'A clear headline'},5);
 const path='/api/share-previews?kind=post&id='+id+'&mode=automatic';
 const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
 assert.equal((await f.read(path)).status,401);
 const res=await f.read(path,'GET',owner);assert.equal(res.status,200);const {automaticPreview}=await res.json();
 assert.deepEqual(automaticPreview,{title:'A clear headline',url:site+route+'?card=1&v=5',imageUrl:site+'/assets/pwa/icon-512.png',hasPostImage:false});
 await f.save({visibility:'Private'},6);assert.equal((await (await f.read(path,'GET',owner)).json()).automaticPreview,null);
});
