import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

const publicFiles=['/assets/email/auronet2-wordmark-white.png','/manifest.webmanifest','/sw.js','/pwa.js','/pwa.css','/offline.html','/offline.css','/offline.js','/assets/pwa/icon-192.png','/assets/pwa/icon-512.png','/assets/pwa/maskable-512.png','/assets/pwa/apple-touch-icon.png'];
const assets=Object.fromEntries([...publicFiles,'/auth-shell.html','/index.html'].map(path=>[path,{type:path.endsWith('.webmanifest')?'application/manifest+json':path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.png')?'image/png':'text/css',body:fs.readFileSync('web'+path).toString('base64')}]));
test('Installation files are public with correct worker scope and CSP while community access remains protected',async()=>{
 const h=setup(),app=createWorker({assets,routes:{'/':'/index.html'},privateData:{groups:[]}});
 try{
  for(const path of publicFiles){const r=await app.fetch(new Request('https://app.test'+path),h.env,{});assert.equal(r.status,200,path);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('cross-origin-resource-policy'),path.startsWith('/assets/email/')?'cross-origin':'same-origin');if(path==='/sw.js'){assert.match(r.headers.get('content-type'),/javascript/);assert.equal(r.headers.get('service-worker-allowed'),'/');}}
  const signIn=await app.fetch(new Request('https://app.test/sign-in/'),h.env,{}),csp=signIn.headers.get('content-security-policy');assert.equal(signIn.status,200);assert.ok(csp.includes("worker-src 'self'"));assert.ok(csp.includes("manifest-src 'self'"));assert.match(await signIn.text(),/rel="manifest"/);
  assert.equal((await app.fetch(new Request('https://app.test/'),h.env,{})).status,302);
  assert.equal((await app.fetch(new Request('https://app.test/api/drafts'),h.env,{})).status,401);
  assert.equal((await app.fetch(new Request('https://app.test/assets/pwa/private.png'),h.env,{})).status,401);
 }finally{h.sqlite.close();}
});

test('Manifest has standalone launch metadata and correctly sized regular and maskable icons',()=>{
 const manifest=JSON.parse(fs.readFileSync('web/manifest.webmanifest'));assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.display,'standalone');assert.equal(manifest.id,'/');
 for(const size of [192,512])assert.ok(manifest.icons.some(icon=>icon.sizes===`${size}x${size}`&&icon.purpose==='any'));
 assert.ok(manifest.icons.some(icon=>icon.purpose==='maskable'));
 for(const icon of manifest.icons){const bytes=fs.readFileSync('web'+icon.src),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});

test('Service worker stores only offline branding, never caches live pages, APIs or private photos, and falls back offline',async()=>{
 const handlers={},stored=new Map(),removed=[],cache={async put(path,response){stored.set(path,response);},async match(path){return stored.get(path)?.clone();}};
 let offline=false;
 const self={location:{origin:'https://app.test'},addEventListener(name,fn){handlers[name]=fn;},async skipWaiting(){},clients:{async claim(){}}};
 vm.runInNewContext(fs.readFileSync('web/sw.js','utf8'),{self,URL,Response,caches:{open:async()=>cache,keys:async()=>['auronet2-offline-old','unrelated-cache'],delete:async name=>{removed.push(name);}},fetch:async(request,options)=>{if(offline)throw Error('Offline');if(typeof request==='string'){assert.equal(options.credentials,'omit');return new Response(request==='/offline.html'?'Public offline screen':'Public brand asset');}return new Response('PRIVATE LIVE COMMUNITY CONTENT');}});
 let work;handlers.install({waitUntil:p=>{work=p;}});await work;assert.ok(stored.has('/offline.html'));assert.equal(stored.size,7);
 handlers.activate({waitUntil:p=>{work=p;}});await work;assert.deepEqual(removed,['auronet2-offline-old']);
 function request(path,{method='GET',mode='cors'}={}){let result;handlers.fetch({request:{url:'https://app.test'+path,method,mode},respondWith:p=>{result=p;}});return result;}
 assert.equal(await (await request('/groups/private/',{mode:'navigate'})).text(),'PRIVATE LIVE COMMUNITY CONTENT');assert.equal(stored.size,7);
 for(const path of ['/api/session','/api/drafts','/carousel-media/private.jpg','/profile-media/private.jpg','/account.js'])assert.equal(request(path),undefined,path);
 assert.equal(request('/api/auth/sign-in',{method:'POST'}),undefined);
 offline=true;assert.equal(await (await request('/groups/private/',{mode:'navigate'})).text(),'Public offline screen');assert.equal(stored.size,7);
 for(const path of stored.keys())assert.ok(!path.startsWith('/api/')&&!path.startsWith('/groups/')&&!path.startsWith('/profile-media/'));
});
