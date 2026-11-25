importScripts('/push-worker.js');
/* Only this public offline screen and branding enter Cache Storage. */
const CACHE='aurosocial-offline-v20261125-rename-2';
const FILES=['/aurosocial/offline.html','/aurosocial/offline.css','/aurosocial/offline.js','/assets/pwa/social-192.png','/assets/pwa/social-512.png','/assets/pwa/social-maskable-512.png','/assets/pwa/social-apple-touch.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 for(const path of FILES){const response=await fetch(path,{credentials:'omit',cache:'reload',redirect:'error'});if(!response.ok)throw Error('Offline resources are unavailable.');await cache.put(path,response);}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('aurosocial-offline-')&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request,{cache:'no-store'}).catch(async()=>{
   const cache=await caches.open(CACHE),fallback=await cache.match('/aurosocial/offline.html');
   return fallback||new Response('You are offline. Connect to the internet and try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  }));
 }else if(!url.search&&FILES.includes(url.pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(url.pathname)||fetch(request);})());
 }
 // API calls, sign-in, posts, member photos, and all other assets stay network-only.
});
