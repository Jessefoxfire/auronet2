import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

test('An admin can upload, save and reopen a replacement carousel photo using the editor response',async()=>{
 const h=setup(),app=createWorker({publicAccess:true,assets:{},routes:{},privateData:{groups:[]}}),origin='https://carousel-admin.test';
 const owner={'oai-authenticated-user-id':'carousel-owner','oai-authenticated-user-email':'owner@example.test'};
 const request=(path,options={},identity=owner)=>app.fetch(new Request(origin+path,{...options,headers:{...identity,...options.headers}}),h.env,{});
 try{
  const {csrfToken}=await (await request('/api/session')).json();
  const data=await (await request('/api/admin/carousel')).json();
  assert.equal(data.slides.length,5);
  for(const slide of data.slides)assert.deepEqual(Object.keys(slide).sort(),['caption','src']);
  const body=new FormData();body.set('photo',new Blob([fs.readFileSync('web/assets/community-garden.jpg')],{type:'image/jpeg'}),'new-carousel.jpg');
  const uploaded=await request('/api/admin/carousel/photo',{method:'POST',headers:{origin,'x-csrf-token':csrfToken},body});
  assert.equal(uploaded.status,201,await uploaded.clone().text());
  const {src}=await uploaded.json();
  // An uploaded image is not publicly readable until the carousel is saved.
  assert.equal((await request(src,{},{})).status,404);
  data.slides[0]={...data.slides[0],src,caption:'Newly uploaded community photo',frame:{x:72,y:29,zoom:1.45}};
  const saved=await request('/api/admin/carousel',{method:'PUT',headers:{origin,'x-csrf-token':csrfToken,'content-type':'application/json'},body:JSON.stringify({slides:data.slides})});
  assert.equal(saved.status,200,await saved.clone().text());
  assert.equal((await saved.json()).photos[0].src,src);
  const reopened=await (await request('/api/admin/carousel')).json();
  assert.deepEqual(reopened.slides,data.slides);
  const publicPhotos=await (await request('/api/carousel',{},{})).json();
  assert.equal(publicPhotos.photos[0].src,src);
  assert.equal(publicPhotos.photos[0].caption,'Newly uploaded community photo');
  assert.deepEqual(publicPhotos.photos[0].frame,{x:72,y:29,zoom:1.45});
  const image=await request(src,{},{});
  assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/jpeg');
  assert.ok((await image.arrayBuffer()).byteLength>100);
  const resaved=await request('/api/admin/carousel',{method:'PUT',headers:{origin,'x-csrf-token':csrfToken,'content-type':'application/json'},body:JSON.stringify(reopened)});
  assert.equal(resaved.status,200,await resaved.clone().text());
  assert.equal((await request('/api/admin/carousel',{},{})).status,401);
 }finally{h.sqlite.close();}
});
