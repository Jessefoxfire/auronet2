/* Shared by both app workers. No member content is saved in Cache Storage. */
self.addEventListener('push',event=>{
 let note={};try{note=event.data?.json()||{};}catch{}
 const social=note.app==='social',title=social?'AuroSocial':'Auronet2';
 event.waitUntil(self.registration.showNotification(title,{body:typeof note.body==='string'?note.body.slice(0,200):'There’s an update from your community.',icon:social?'/assets/pwa/social-192.png':'/assets/pwa/icon-192.png',badge:social?'/assets/pwa/social-192.png':'/assets/pwa/icon-192.png',tag:typeof note.tag==='string'?note.tag.slice(0,64):'auronet-update',data:{url:note.url,app:social?'social':'main'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
  const data=event.notification.data||{};let url;try{url=new URL(data.url,self.location.origin);}catch{url=new URL(data.app==='social'?'/aurosocial/':'/',self.location.origin);}
  if(url.origin!==self.location.origin||!(/^\/(?:$|(?:aurosocial|social)\/$|notifications\/$|moderation\/$|news-notes\/$|buy-sell-donate\/$|groups\/$|admin\/suggestions\/$)|^\/(?:posts|news|groups)\/[a-f0-9-]{36}\/$|^\/events\/[A-Za-z0-9_-]+\/$/.test(url.pathname)))url=new URL(data.app==='social'?'/aurosocial/':'/',self.location.origin);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true}),existing=windows.find(client=>{try{return new URL(client.url).origin===url.origin&&(data.app!=='social'||/^\/(?:aurosocial|social)(?:\/|$)/.test(new URL(client.url).pathname));}catch{return false;}});
  if(existing){if(existing.url!==url.href&&existing.navigate)await existing.navigate(url.href);await existing.focus();}else await self.clients.openWindow(url.href);
 })());
});
