import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

const publicFiles=['/assets/email/auronet2-wordmark-white.png','/manifest.webmanifest','/sw.js','/pwa.js','/pwa.css','/offline.html','/offline.css','/offline.js','/assets/pwa/icon-192.png','/assets/pwa/icon-512.png','/assets/pwa/maskable-512.png','/assets/pwa/apple-touch-icon.png'];
publicFiles.push('/aurosocial/manifest.webmanifest','/aurosocial/sw.js','/aurosocial/offline.html','/aurosocial/offline.css','/aurosocial/offline.js','/social/manifest.webmanifest','/social/sw.js','/social/offline.html','/social/offline.css','/social/offline.js','/assets/pwa/social-192.png','/assets/pwa/social-512.png','/assets/pwa/social-maskable-512.png','/assets/pwa/social-apple-touch.png','/assets/pwa/social-icon.svg');
const assets=Object.fromEntries([...publicFiles,'/auth-shell.html','/index.html'].map(path=>[path,{type:path.endsWith('.webmanifest')?'application/manifest+json':path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.png')?'image/png':'text/css',body:fs.readFileSync('web'+path).toString('base64')}]));
test('Installation files are public with correct worker scope and CSP while community access remains protected',async()=>{
 const h=setup(),app=createWorker({assets,routes:{'/':'/index.html'},privateData:{groups:[]}});
 try{
  for(const path of publicFiles){const r=await app.fetch(new Request('https://app.test'+path),h.env,{});assert.equal(r.status,200,path);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('cross-origin-resource-policy'),path.startsWith('/assets/email/')?'cross-origin':'same-origin');if(path==='/aurosocial/sw.js')assert.equal(r.headers.get('service-worker-allowed'),'/aurosocial/');if(path==='/social/sw.js')assert.equal(r.headers.get('service-worker-allowed'),'/social/');if(path==='/sw.js'){assert.match(r.headers.get('content-type'),/javascript/);assert.equal(r.headers.get('service-worker-allowed'),'/');}}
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
 vm.runInNewContext(fs.readFileSync('web/sw.js','utf8'),{self,URL,Response,importScripts(){},caches:{open:async()=>cache,keys:async()=>['auronet2-offline-old','unrelated-cache'],delete:async name=>{removed.push(name);}},fetch:async(request,options)=>{if(offline)throw Error('Offline');if(typeof request==='string'){assert.equal(options.credentials,'omit');return new Response(request==='/offline.html'?'Public offline screen':'Public brand asset');}return new Response('PRIVATE LIVE COMMUNITY CONTENT');}});
 let work;handlers.install({waitUntil:p=>{work=p;}});await work;assert.ok(stored.has('/offline.html'));assert.equal(stored.size,7);
 handlers.activate({waitUntil:p=>{work=p;}});await work;assert.deepEqual(removed,['auronet2-offline-old']);
 function request(path,{method='GET',mode='cors'}={}){let result;handlers.fetch({request:{url:'https://app.test'+path,method,mode},respondWith:p=>{result=p;}});return result;}
 assert.equal(await (await request('/groups/private/',{mode:'navigate'})).text(),'PRIVATE LIVE COMMUNITY CONTENT');assert.equal(stored.size,7);
 for(const path of ['/api/session','/api/drafts','/carousel-media/private.jpg','/profile-media/private.jpg','/account.js'])assert.equal(request(path),undefined,path);
 assert.equal(request('/api/auth/sign-in',{method:'POST'}),undefined);
 offline=true;assert.equal(await (await request('/groups/private/',{mode:'navigate'})).text(),'Public offline screen');assert.equal(stored.size,7);
 for(const path of stored.keys())assert.ok(!path.startsWith('/api/')&&!path.startsWith('/groups/')&&!path.startsWith('/profile-media/'));
});

test('Social has a distinct install identity, scoped launch and public icon assets',()=>{
 const main=JSON.parse(fs.readFileSync('web/manifest.webmanifest')),social=JSON.parse(fs.readFileSync('web/social/manifest.webmanifest'));assert.notEqual(social.id,main.id);assert.equal(social.name,'AuroSocial');assert.equal(social.id,'/social/');assert.deepEqual(social,JSON.parse(fs.readFileSync('web/aurosocial/manifest.webmanifest')));assert.equal(social.start_url,'/aurosocial/');assert.equal(social.scope,'/aurosocial/');assert.equal(social.display,'standalone');for(const icon of social.icons){const bytes=fs.readFileSync('web'+icon.src),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}for(const shortcut of social.shortcuts)assert.ok(shortcut.url.startsWith('/aurosocial/'));
});
test('Social offline storage stays separate from the main app and never saves member content',async()=>{
 const handlers={},stored=new Map(),removed=[],cache={async put(path,response){stored.set(path,response);},async match(path){return stored.get(path)?.clone();}};let offline=false;
 const self={location:{origin:'https://app.test'},addEventListener(name,fn){handlers[name]=fn;},async skipWaiting(){},clients:{async claim(){}}};vm.runInNewContext(fs.readFileSync('web/social/sw.js','utf8'),{self,URL,Response,importScripts(){},caches:{open:async()=>cache,keys:async()=>['auronet2-offline-current','auronet-social-offline-old'],delete:async name=>removed.push(name)},fetch:async request=>{if(offline)throw Error('Offline');return new Response(typeof request==='string'?'Public Social offline screen':'Private social feed');}});
 let work;handlers.install({waitUntil:p=>work=p});await work;assert.equal(stored.size,7);handlers.activate({waitUntil:p=>work=p});await work;assert.deepEqual(removed,['auronet-social-offline-old']);assert.ok(stored.has('/social/offline.html'));let response;handlers.fetch({request:{url:'https://app.test/social/',method:'GET',mode:'navigate'},respondWith:p=>response=p});assert.equal(await(await response).text(),'Private social feed');assert.equal(stored.size,7);offline=true;handlers.fetch({request:{url:'https://app.test/social/',method:'GET',mode:'navigate'},respondWith:p=>response=p});assert.equal(await(await response).text(),'Public Social offline screen');for(const path of ['/api/content','/api/session','/post-media/private.jpg','/profile-media/private.jpg']){let intercepted=false;handlers.fetch({request:{url:'https://app.test'+path,method:'GET',mode:'cors'},respondWith(){intercepted=true;}});assert.equal(intercepted,false,path);}
});
test('The install control selects the Social service worker and name only for its app context',()=>{
 for(const social of [false,true]){const registrations=[],nodes=[],parent={append(){}},element=()=>({setAttribute(){},querySelector:()=>({focus(){}}),addEventListener(){},showModal(){}}),document={documentElement:{classList:{toggle(){}}},readyState:'complete',querySelector:selector=>selector.startsWith('meta[')?social?{}:null:parent,querySelectorAll:()=>[],createElement(){const node=element();nodes.push(node);return node;},body:parent,addEventListener(){}};vm.runInNewContext(fs.readFileSync('web/pwa.js','utf8'),{document,window:{isSecureContext:true,addEventListener(){}},navigator:{serviceWorker:{register(path,options){registrations.push({path,scope:options.scope});return Promise.resolve();}}},matchMedia:()=>({matches:false,addEventListener(){}})});assert.equal(nodes[0].textContent,social?'Install Social':'Install app');assert.equal(registrations[0].path,social?'/aurosocial/sw.js':'/sw.js');assert.equal(registrations[0].scope,social?'/aurosocial/':'/');assert.ok(nodes[1].innerHTML.includes(social?'Install AuroSocial':'Install Auronet2'));}
});

test('Renaming Social reuses an existing device subscription without registering a duplicate',async()=>{
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/existing'},nodes=Object.fromEntries(['state','feedback','enable','disable','test'].map(key=>[key,{}]));
 const root={isConnected:true,querySelector(selector){return nodes[selector.includes('state')?'state':selector.includes('feedback')?'feedback':selector.includes('enable')?'enable':selector.includes('disable')?'disable':'test'];}};
 let registrations=0,permissions=0;const registration={scope:'https://app.test/social/',pushManager:{getSubscription:async()=>subscription}};
 const context={window:{isSecureContext:true,Notification:{},PushManager:{},AuroSecurity:{request:async()=>({devices:[subscription],publicKey:'test'})}},Notification:{permission:'granted',requestPermission(){permissions++;}},document:{querySelector:()=>({})},navigator:{serviceWorker:{getRegistration:async()=>registration,register(){registrations++;throw Error('Unexpected duplicate registration');}}},URL};
 vm.runInNewContext(fs.readFileSync('web/push-client.js','utf8'),context);await context.window.AuroPush.bind(root);
 assert.equal(registrations,0);assert.equal(permissions,0);assert.equal(nodes.enable.hidden,true);assert.equal(nodes.test.hidden,false);assert.match(nodes.state.textContent,/Connected/);
});

test('The dedicated Social installer is public without exposing community content',async()=>{
 const h=setup();try{const {default:app}=await import('../dist/server/index.js');for(const path of ['/aurosocial/install.html','/aurosocial/install.css']){const response=await app.fetch(new Request('https://app.test'+path),h.env,{});assert.equal(response.status,200);if(path.endsWith('html')){const html=await response.text();assert.match(html,/href="\/aurosocial\/manifest.webmanifest"/);assert.match(html,/data-social-install/);assert.ok(!html.includes('id="auronet-bootstrap"'));}}assert.equal((await app.fetch(new Request('https://app.test/aurosocial/'),h.env,{})).status,302);}finally{h.sqlite.close();}
});
test('Social install from the main origin changes origin before offering installation',async()=>{
 for(const hostname of ['auronet2-private.vercel.app','aurosocial.vercel.app']){
  const nodes=[],parent={append(){}},listeners={},assigned=[];let prompts=0;
  const document={documentElement:{classList:{toggle(){}}},readyState:'complete',querySelector:selector=>selector.startsWith('meta[')?{}:parent,querySelectorAll:()=>[],createElement(){const node={setAttribute(){},querySelector:()=>({focus(){}}),addEventListener(){},showModal(){}};nodes.push(node);return node;},body:parent,addEventListener(){}};
  const context={document,window:{location:{hostname,assign:url=>assigned.push(url)},isSecureContext:true,addEventListener:(name,fn)=>listeners[name]=fn},navigator:{serviceWorker:{register:async()=>({})}},matchMedia:()=>({matches:false,addEventListener(){}})};vm.runInNewContext(fs.readFileSync('web/pwa.js','utf8'),context);
  listeners.beforeinstallprompt({preventDefault(){},prompt:async()=>prompts++,userChoice:Promise.resolve({outcome:'accepted'})});await nodes[0].onclick();
  assert.equal(prompts,hostname==='aurosocial.vercel.app'?1:0);assert.deepEqual(assigned,hostname==='aurosocial.vercel.app'?[]:['https://aurosocial.vercel.app/aurosocial/install.html']);
 }
});
