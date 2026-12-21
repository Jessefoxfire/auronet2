import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createWorker} from '../server/worker.js';import {createCarousel} from '../server/carousel.js';import {setup} from './support.mjs';
const app=createWorker({publicAccess:false,assets:{},routes:{},privateData:{groups:[]}}),origin='https://photos.test',owner={'oai-authenticated-user-id':'photo-owner','oai-authenticated-user-email':'owner@example.test'};
const jpeg=fs.readFileSync('web/assets/community-together.jpg');
function context(){const h=setup();return {...h,async request(path,options={},identity=owner){return app.fetch(new Request(origin+path,{...options,headers:{...identity,...options.headers}}),h.env,{});},close(){h.sqlite.close();}};}
async function upload(h,token,{credit='anonymous',caption='A community moment',file=jpeg,type='image/jpeg',extra,headers={},identity=owner}={}){const body=new FormData();body.set('photo',new Blob([file],{type}),'original-with-private-name.jpg');body.set('caption',caption);body.set('credit',credit);if(extra)body.set(extra,'spoofed');return h.request('/api/carousel',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin','x-csrf-token':token,...headers},body},identity);}
async function token(h){return (await (await h.request('/api/session')).json()).csrfToken;}
test('Shared photos replace oldest seeds and uploads, stay at five, and anonymous credit never exposes the account',async()=>{const h=context();try{const t=await token(h);let data=await (await h.request('/api/carousel')).json();assert.equal(data.photos.length,5);assert.equal(data.photos[0].id,'seed-together');let first;for(let i=0;i<6;i++){const r=await upload(h,t,{caption:'Moment '+i,credit:i===1?'named':'anonymous'});assert.equal(r.status,201,await r.clone().text());data=await r.json();assert.equal(data.photos.length,5);assert.equal(data.photos.at(-1).caption,'Moment '+i);if(i===0){first=data.photos.at(-1);assert.equal(data.photos[0].id,'seed-garden');assert.equal(first.credit,'Shared anonymously');assert.equal((await h.request(first.src)).status,200);assert.equal((await h.request(first.src,{},{})).status,401);}if(i===1)assert.equal(data.photos.at(-1).credit,'Shared by Jesse');}assert.equal((await h.request(first.src)).status,200);assert.ok(!JSON.stringify(data).includes('photo-owner'));assert.ok(!JSON.stringify(data).includes('owner@example.test'));assert.equal(data.photos[0].caption,'Moment 1');assert.equal((await h.request(data.photos.at(-1).src)).headers.get('content-type'),'image/jpeg');assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_carousel_photos').get().n,6);}finally{h.close();}});
test('Photo writes require CSRF, approved identity, supported images and exact credit fields',async()=>{const h=context();try{const t=await token(h);assert.equal((await upload(h,'')).status,403);assert.equal((await upload(h,t,{headers:{origin:'null'}})).status,403);assert.equal((await upload(h,t,{extra:'display_name'})).status,400);assert.equal((await upload(h,t,{credit:'forged'})).status,400);assert.equal((await upload(h,t,{file:'<svg/>',type:'image/svg+xml'})).status,400);assert.equal((await upload(h,t,{file:new Uint8Array(1600000)})).status,413);const body=new FormData();body.set('photo',new Blob([jpeg],{type:'image/jpeg'}),'x.jpg');assert.equal((await h.request('/api/carousel',{method:'POST',body,headers:{origin}},{})).status,401);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_carousel_photos').get().n,0);}finally{h.close();}});
test('JPEG validation strips metadata independently of the browser and rejects malformed or oversized dimensions',()=>{class HttpError extends Error{}const service=createCarousel({HttpError});const app=Buffer.from('PRIVATE GPS AND EXIF'),segment=Buffer.concat([Buffer.from([255,225,0,app.length+2]),app]),tagged=Buffer.concat([jpeg.subarray(0,2),segment,jpeg.subarray(2)]);const clean=service.cleanJpeg(tagged);assert.ok(!Buffer.from(clean).includes(app));assert.equal(clean[0],255);assert.throws(()=>service.cleanJpeg(Buffer.from('not an image')));const bad=Buffer.from(jpeg);for(let i=2;i<bad.length-8;i++)if(bad[i]===255&&bad[i+1]===192){bad[i+5]=0x20;bad[i+6]=0;break;}assert.throws(()=>service.cleanJpeg(bad));});
test('Inactive retained photos are private and cleaned after thirty days, while active photos survive cleanup',async()=>{const h=context();try{const t=await token(h);for(let i=0;i<6;i++)assert.equal((await upload(h,t,{caption:'Photo '+i})).status,201);h.sqlite.prepare('UPDATE auronet_carousel_photos SET created_at=?').run(Date.now()-31*86400000);assert.equal((await upload(h,t,{caption:'New photo'})).status,201);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_carousel_photos').get().n,5);assert.equal(h.objects.size,5);assert.equal((await (await h.request('/api/carousel')).json()).photos.length,5);}finally{h.close();}});

test('Members can list and remove only their own submissions, including inactive photos, with CSRF protection',async()=>{
 const h=context();try{
  const t=await token(h);h.env.RESIDENT_ACCESS='enabled';
  h.sqlite.prepare('INSERT INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?)').run('other-member','other-id','other@example.test','Other member','User','Approved','[]',Date.now(),Date.now());
  const other={'oai-authenticated-user-id':'other-id','oai-authenticated-user-email':'other@example.test'};
  const otherToken=(await (await h.request('/api/session',{},other)).json()).csrfToken;
  let first,last;for(let i=0;i<6;i++){const r=await upload(h,t,{caption:'Own photo '+i});assert.equal(r.status,201);last=(await r.json()).photos.at(-1);if(i===0)first=last;}
  const mine=(await (await h.request('/api/carousel/mine')).json()).photos;
  assert.equal(mine.length,6);assert.equal(mine.find(p=>p.id===first.id).active,false);
  assert.equal((await h.request(first.src)).status,200);assert.equal((await h.request(first.src,{},other)).status,404);
  assert.equal((await (await h.request('/api/carousel/mine',{},other)).json()).photos.length,0);
  assert.ok(!JSON.stringify(mine).includes('photo-owner'));assert.ok(!JSON.stringify(mine).includes('owner@example.test'));
  const remove=(id,csrf=t,identity=owner,requestOrigin=origin)=>h.request('/api/carousel/'+id+'/remove',{method:'POST',headers:{origin:requestOrigin,'x-csrf-token':csrf,'content-type':'application/json'},body:'{}'},identity);
  assert.equal((await remove(last.id,'')).status,403);assert.equal((await remove(last.id,t,owner,'https://foreign.test')).status,403);
  assert.equal((await remove(last.id,otherToken,other)).status,404);assert.equal((await remove(last.id,t,{})).status,401);
  assert.equal(h.objects.size,6);
  const frame={x:74,y:20,zoom:0};
  const reframe=(update=frame,csrf=t,identity=owner)=>h.request('/api/carousel/'+last.id+'/frame',{method:'PUT',headers:{origin,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(update)},identity);
  assert.equal((await reframe(frame,'')).status,403);
  assert.equal((await reframe(frame,otherToken,other)).status,404);
  for(const update of [{...frame,x:-1},{...frame,zoom:3.1},{...frame,zoom:-.01},{...frame,z:50}])assert.equal((await reframe(update)).status,400);
  const framed=await reframe();assert.equal(framed.status,200,await framed.clone().text());
  const framedData=await framed.json();
  assert.deepEqual(framedData.photos.at(-1).frame,frame);assert.equal(framedData.photos.at(-1).src,last.src);assert.equal(framedData.photos.at(-1).credit,last.credit);
  assert.deepEqual(framedData.mine.find(p=>p.id===last.id).frame,frame);
  assert.deepEqual((await (await h.request('/api/carousel')).json()).photos.at(-1).frame,frame);
  assert.equal(h.objects.size,6,'only framing metadata changes');
  let r=await remove(last.id);assert.equal(r.status,200);let result=await r.json();
  assert.equal(result.photos.length,5);assert.ok(result.photos.some(p=>p.id===first.id));assert.equal(result.mine.length,5);
  assert.equal((await h.request(last.src)).status,404);assert.equal(h.objects.size,5);
  assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('carousel-frame:'+last.id),undefined);
  // Make the oldest remaining submission inactive again, then remove it from the owner's list.
  assert.equal((await upload(h,t)).status,201);assert.equal((await remove(first.id)).status,200);
  assert.equal((await h.request(first.src)).status,404);assert.equal((await remove(first.id)).status,404);
  const ownUpload=await upload(h,otherToken,{identity:other,caption:'Member photo'});assert.equal(ownUpload.status,201);
  const memberPhoto=(await ownUpload.json()).photos.at(-1);assert.equal((await remove(memberPhoto.id,t)).status,404);
  assert.equal((await remove(memberPhoto.id,otherToken,other)).status,200);
  assert.equal((await h.request('/api/carousel/mine',{},{})).status,401);
 }finally{h.close();}
});
