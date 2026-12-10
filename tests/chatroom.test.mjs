import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setup} from './support.mjs';
import {encrypt,decrypt,createWorker} from '../server/worker.js';
import {createChatroom} from '../server/chatroom.js';

const member={id:'test-member',memberId:'m-1',actor:'test-actor',name:'Community member',role:'User'};
const other={id:'test-other',memberId:'m-2',actor:'other-actor',name:'Other member',role:'User'};
const moderator={id:'test-moderator',memberId:'m-3',actor:'mod-actor',name:'Moderator',role:'Moderator'};
const prefix='chatroom-message:',base='/api/chatroom';
function mock(t){
 const h=setup(),auditLog=[],rateCounts=new Map();
 t.after(()=>h.sqlite.close());
 class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
 const room=createChatroom({
  HttpError,json:(data,status=200)=>Response.json(data,{status}),encrypt,decrypt,reactionEmojis:new Set(['👍','🎉']),
  readBody:async(request,max)=>{
   if(request.headers.get('content-type')!=='application/json')throw new HttpError(415,'JSON is required.');
   const text=await request.text();if(Buffer.byteLength(text)>max)throw new HttpError(413,'Too large.');
   const data=JSON.parse(text);if(!data||Array.isArray(data)||typeof data!=='object')throw new HttpError(400,'Invalid object.');
   return data;
  },
  exactFields:(data,keys)=>{if(Object.keys(data).some(key=>!keys.includes(key)))throw new HttpError(400,'Unexpected field.');},
  rateLimit:async(_env,user,bucket,limit)=>{const key=user.id+':'+bucket,next=(rateCounts.get(key)||0)+1;rateCounts.set(key,next);if(next>limit)throw new HttpError(429,'Slow down.');},
  audit:async(_env,user,action,state,requestId)=>auditLog.push({actor:user.actor,action,state,requestId})
 });
 async function api({user=member,path=base,method='GET',data}={}){
  const request=new Request('https://community.test'+path,{method,...(data!==undefined?{body:JSON.stringify(data),headers:{'Content-Type':'application/json'}}:{})});
  try{return await room.api(request,h.env,user,new URL(request.url).pathname,'fixture-request');}catch(error){if(error instanceof HttpError)return Response.json({error:error.message},{status:error.status});throw error;}
 }
 const send=(text,user=member)=>api({user,method:'POST',data:{text}});
 const remove=(id,user=member,confirm=true)=>api({user,method:'POST',path:base+'/'+id+'/remove',data:{confirm}});
 return {...h,api,send,remove,room,auditLog};
}

test('Shared chat accepts approved accounts only',async t=>{
 const h=mock(t);
 for(const user of [{isPublic:true},{...member,isPublic:true},{...member,role:'Visitor'},{...member,role:'Pending'},{...member,role:'Suspended'},{...member,memberId:''},null]){
  assert.equal((await h.api({user})).status,403);
  assert.equal((await h.send('Invisible',user)).status,403);
 }
 assert.deepEqual(await (await h.api()).json(),{messages:[]});
});

test('A posted message is encrypted, shared with approved peers and uses only the authenticated display name',async t=>{
 const h=mock(t),literal='<img src=x onerror=alert(1)>\nThis is ordinary text.';
 const response=await h.send(literal);
 assert.equal(response.status,201);
 const sent=(await response.json()).message;
 assert.equal(sent.author,'Community member');
 assert.equal(sent.text,literal);
 assert.equal(sent.mine,true);
 assert.equal(sent.canRemove,true);
 const row=h.sqlite.prepare('SELECT key,value FROM auronet_settings WHERE key=?').get(prefix+sent.id);
 assert.doesNotMatch(row.value,/ordinary|Community member|test-actor/);
 const otherView=(await (await h.api({user:other})).json()).messages;
 assert.deepEqual(otherView,[{...sent,mine:false,canRemove:false}]);
 assert.equal((await (await h.api({user:moderator})).json()).messages[0].canRemove,true);
 assert.deepEqual(Object.keys(otherView[0]).sort(),['at','author','canRemove','id','mine','reactions','text']);
});

test('Message validation rejects forged author and unsafe controls; posting is throttled',async t=>{
 const h=mock(t);
 for(const text of [null,'  ','z'.repeat(3001),'Control\u202e override','Bell\u0007']){
  assert.equal((await h.send(text)).status,400);
 }
 assert.equal((await h.api({method:'POST',data:{text:'Hello',author:'Fake author'}})).status,400);
 for(let i=0;i<8;i++)assert.equal((await h.send('Message '+i)).status,201);
 assert.equal((await h.send('Over limit')).status,429);
 assert.equal((await (await h.api()).json()).messages.length,8);
});

test('Only the sender or a moderator can remove, with explicit confirmation and audit',async t=>{
 const h=mock(t),id=(await (await h.send('First')).json()).message.id,second=(await (await h.send('Second')).json()).message.id;
 assert.equal((await h.remove(id,other)).status,404);
 assert.equal((await h.remove(id,member,false)).status,400);
 assert.equal((await h.remove(id,moderator)).status,200);
 assert.equal((await h.remove(second,member)).status,200);
 assert.equal((await h.remove(id,moderator)).status,404);
 assert.deepEqual(h.auditLog,[
  {actor:moderator.actor,action:'chatroom.message.remove',state:'success',requestId:'fixture-request'},
  {actor:member.actor,action:'chatroom.message.remove',state:'success',requestId:'fixture-request'}
 ]);
 assert.deepEqual((await (await h.api()).json()).messages,[]);
});

test('Only recent messages display and stale or excess storage is pruned',async t=>{
 const h=mock(t),now=Date.now(),put=h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)');
 const oldKey=prefix+(now-8*86400000)+'-'+crypto.randomUUID();
 put.run(oldKey,await encrypt(h.env,{text:'Expired',author:'Member',actor:member.actor},oldKey));
 const malformedOlder=prefix+(now-3000)+'-'+crypto.randomUUID();
 put.run(malformedOlder,'an old fixture that will never be rendered');
 const oldPhoto='chatroom-photo:'+oldKey,trimmedPhoto='chatroom-photo:'+malformedOlder;
 put.run(oldPhoto,'Expired photo');
 put.run(trimmedPhoto,'Trimmed photo');
 for(let i=0;i<310;i++){
  const key=prefix+(now-2000+i)+'-'+crypto.randomUUID();
  put.run(key,await encrypt(h.env,{text:'Recent '+i,author:'Member',actor:member.actor},key));
 }
 assert.equal((await (await h.api()).json()).messages.length,60);
 assert.equal((await h.send('Newest')).status,201);
 const latest=(await (await h.api()).json()).messages;
 assert.equal(latest.length,60);
 assert.equal(latest.at(-1).text,'Newest');
 assert.equal(h.sqlite.prepare('SELECT count(*) as n FROM auronet_settings WHERE key LIKE ?').get(prefix+'%').n,300);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(oldKey),undefined);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(oldPhoto),undefined);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(trimmedPhoto),undefined);
});

test('Chatroom client creates text nodes for messages without reintroducing the intro paragraph',async()=>{
 class El{
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.attrs={};this.value='';}
  setAttribute(key,value){this.attrs[key]=value;}
  removeAttribute(key){delete this.attrs[key];}
  replaceChildren(...kids){this.children=[];this.append(...kids);}
  append(...kids){for(const node of kids){node.parent=this;this.children.push(node);}}
  insertBefore(node,before){if(node.parent)node.remove();node.parent=this;const i=this.children.indexOf(before);if(i<0)this.children.push(node);else this.children.splice(i,0,node);}
  remove(){const i=this.parent.children.indexOf(this);if(i!==-1)this.parent.children.splice(i,1);this.parent=null;}
  get firstElementChild(){return this.children[0]||null;}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
  set innerHTML(_value){throw Error('Chat data must not be injected as HTML.');}
 }
 const now=Date.now(),sample={id:now+'-'+crypto.randomUUID(),author:'<b>Not markup</b>',at:now,text:'<script>Literal</script>',mine:false,canRemove:false};
 const list=new El('ol'),status=new El('p'),form=new El('form'),text=new El('textarea'),send=new El('button'),refresh=new El('button');
 form.querySelector=selector=>selector==='textarea'?text:selector==='button[type="submit"]'?send:null;
 const nodes={'.chatroom-messages':list,'.chatroom-status':status,form,textarea:text,'.chatroom-refresh':refresh};
 const root={dataset:{},querySelector:sel=>nodes[sel],isConnected:true};
 const window={AuroSecurity:{request:async()=>({messages:[sample]})}};
 const document={hidden:false,createElement:tag=>new El(tag)};
 runInNewContext(readFileSync('web/chatroom.js','utf8'),{window,document,Intl,Date,URLSearchParams,setTimeout(){}});
 assert.doesNotMatch(window.AuroChatroom.markup(),/Everyone in the room can read/);
 window.AuroChatroom.bind(root);
 await new Promise(setImmediate);
 assert.equal(list.children[0].children[0].children[0].textContent,sample.author);
 assert.equal(list.children[0].children[1].textContent,sample.text);
});

test('The real Worker keeps chat private and applies the regular write protection',async t=>{
 const h=setup();t.after(()=>h.sqlite.close());
 h.env.RESIDENT_ACCESS='enabled';
 const app=createWorker({assets:{},routes:{},privateData:{groups:[]}});
 const origin='https://www.auronet2.com';
 const who=(id,email)=>({'oai-authenticated-user-id':id,'oai-authenticated-user-email':email});
 const owner=who('chat-demo-admin','owner@example.test'),sender=who('chat-demo-sender','chat-demo@example.test'),pending=who('chat-pending','chat-pending@example.test');
 const req=(path,identity={},options={})=>{
  const method=options.method||'GET';
  const writing=['POST','PUT'].includes(method);
  const headers={...identity,...(writing?{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':options.csrf||''}:{})};
  return app.fetch(new Request(origin+path,{method,headers,...(writing?{body:JSON.stringify(options.data)}:{})}),h.env,options.ctx||{});
 };
 const ownerCsrf=(await (await req('/api/session',owner)).json()).csrfToken;
 for(const [name,identity,status] of [['Sender',sender,'Approved'],['Pending',pending,'Pending']]){
  const create=await req('/api/admin/users',owner,{method:'POST',csrf:ownerCsrf,data:{name,email:identity['oai-authenticated-user-email'],role:'User',status,groups:[]}});
  assert.equal(create.status,201,await create.clone().text());
 }
 assert.equal((await req(base)).status,401);
 assert.equal((await req(base,pending)).status,403);
 assert.equal((await req(base,sender,{method:'POST',data:{text:'Not accepted'}})).status,403);
 const senderCsrf=(await (await req('/api/session',sender)).json()).csrfToken;
 const posted=await req(base,sender,{method:'POST',csrf:senderCsrf,data:{text:'In the room'}});
 assert.equal(posted.status,201,await posted.clone().text());
 const {message}=await posted.json();
 assert.equal(message.author,'Sender');
 assert.equal(message.text,'In the room');
 const listing=await req(base,owner);
 assert.equal(listing.status,200);
 assert.match(listing.headers.get('cache-control'),/no-store/);
 assert.equal((await listing.json()).messages[0].mine,false);
 const edit=base+'/'+message.id;
 assert.equal((await req(edit,sender,{method:'PUT',data:{text:'Changed',editedAt:0}})).status,403);
 const updated=await req(edit,sender,{method:'PUT',csrf:senderCsrf,data:{text:'Changed',editedAt:0}});
 assert.equal(updated.status,200,await updated.clone().text());
 assert.equal((await updated.json()).message.text,'Changed');
 const reaction=await req(edit+'/reactions',owner,{method:'POST',csrf:ownerCsrf,data:{emoji:'👍'}});
 assert.equal(reaction.status,200,await reaction.clone().text());
 assert.deepEqual(await reaction.json(),{counts:{'👍':1},mine:'👍'});

 assert.equal((await req(base+'/'+message.id+'/remove',owner,{method:'POST',csrf:ownerCsrf,data:{confirm:true}})).status,200);
 assert.deepEqual(await (await req(base,sender)).json(),{messages:[]});
 const expiredKey=prefix+(Date.now()-8*86400000)+'-'+crypto.randomUUID();
 h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(expiredKey,'encrypted old row');
 const maintenance=[];
 assert.equal((await req('/api/session',sender,{ctx:{waitUntil(job){maintenance.push(job);}}})).status,200);
 await Promise.all(maintenance);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(expiredKey),undefined);
});

test('Topic conversations are separate, metadata encrypted, and messages can only be read by approved members',async t=>{
 const h=mock(t),call=(path,method,data,user)=>h.api({path,method,data,user});
 const {topic}=await (await call(base+'/topics','POST',{title:'Community gardens'})).json();
 const query='?topic='+topic.id;
 assert.deepEqual(await (await call(base+'/topics','GET')).json(),{topics:[topic]});
 const metadata=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('chatroom-topic:'+topic.id);
 assert.doesNotMatch(metadata.value,/Community gardens/);
 assert.equal((await call(base+'/topics','POST',{title:'General'})).status,400);
 assert.equal((await call(base+'/topics','GET',undefined,null)).status,403);
 assert.equal((await call(base+'/topics','POST',{title:'No'},null)).status,403);
 const {message}=await (await call(base,'POST',{text:'Topic only',topic:topic.id})).json();
 assert.deepEqual(await (await h.api()).json(),{messages:[]});
 assert.deepEqual(await (await call(base+query+'&message='+message.id,'GET')).json(),{messages:[message]});
 assert.deepEqual(await (await call(base+'?message='+message.id,'GET')).json(),{messages:[],missingMessage:true});
 assert.equal((await call(base+query+'&message='+message.id,'GET',undefined,null)).status,403);
 const now=Date.now(),oldKey='chatroom-thread:'+topic.id+':'+(now-8*86400000)+'-'+crypto.randomUUID();
 h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(oldKey,'stale fixture');
 await h.room.cleanup(h.env,now).run();
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(oldKey),undefined);
 assert.equal((await call(base+'/'+message.id+'/remove','POST',{confirm:true})).status,404);
 assert.equal((await call(base+'/'+message.id+'/remove'+query,'POST',{confirm:true},moderator)).status,200);
});

test('Shared link can include an older retained message, but not an expired or removed one',async t=>{
 const h=mock(t),now=Date.now();
 const older=(now-5000)+'-'+crypto.randomUUID(),expired=(now-8*86400000)+'-'+crypto.randomUUID();
 const insert=async(id,text)=>{
  const key=prefix+id;
  h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(key,await encrypt(h.env,{text,author:'Member',actor:member.actor},key));
 };
 await insert(older,'Old but retained');
 await insert(expired,'Expired');
 for(let i=0;i<61;i++)await insert((now-1000+i)+'-'+crypto.randomUUID(),'Recent '+i);
 const get=id=>h.api({path:base+'?message='+id,user:other});
 assert.equal((await (await h.api()).json()).messages.some(message=>message.id===older),false);
 const linked=await (await get(older)).json();
 assert.equal(linked.messages.length,60);
 assert.equal(linked.messages[0].id,older);
 assert.equal(linked.messages[0].text,'Old but retained');
 assert.equal((await (await get(expired)).json()).missingMessage,true);
 await h.remove(older);
 assert.equal((await (await get(older)).json()).missingMessage,true);
});

test('Only a topic creator or administrator can rename it, without changing the thread or original invite',async t=>{
 const h=mock(t),admin={...moderator,role:'Admin'};
 const title='The PTDC Maze – How to keep track when prices are listed nowhere';
 const {topic}=await (await h.api({path:base+'/topics',method:'POST',data:{title}})).json();
 const named=base+'/topics/'+topic.id,thread=base+'?topic='+topic.id;
 const rename=(user,title,previousTitle=topic.title)=>h.api({path:named,method:'PUT',data:{title,previousTitle},user});
 const {message}=await (await h.api({method:'POST',data:{topic:topic.id,text:'Existing message'}})).json();
 const peer=(await (await h.api({path:base+'/topics',user:other})).json()).topics[0];
 assert.equal(peer.canEditTitle,undefined);assert.equal(topic.canEditTitle,true);
 for(const user of [other,moderator,null])assert.equal((await rename(user,'Not authorised')).status,403);
 for(const name of ['General',' ','x'.repeat(161)])assert.equal((await rename(member,name)).status,400);
 assert.equal((await rename(member,'Stale title','Out of date')).status,409);
 const saved=await rename(member,'Can we see prices before checkout?');
 assert.equal(saved.status,200);
 const updated=(await saved.json()).topic;
 assert.equal(updated.id,topic.id);assert.equal(updated.title,'Can we see prices before checkout?');
 assert.ok(updated.aliases.includes('ptdc-maze'));
 const {topic:fromHome}=await (await h.api({path:base+'/spotlight',user:other})).json();
 assert.equal(fromHome.title,updated.title);assert.ok(fromHome.aliases.includes('ptdc-maze'));
 assert.equal((await (await h.api({path:thread+'&message='+message.id,user:other})).json()).messages[0].id,message.id);
 const adminEdit=await rename(admin,'Prices and balances',updated.title);
 assert.equal(adminEdit.status,200);assert.deepEqual((await adminEdit.json()).topic.aliases,updated.aliases);
 assert.equal(h.auditLog.filter(entry=>entry.action==='chatroom.topic.rename').length,2);
 const encrypted=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('chatroom-topic:'+topic.id).value;
 assert.doesNotMatch(encrypted,/Prices and balances|ptdc-maze/);
});

test('Only authors edit their messages; reactions survive edits, use the allowlist, and do not identify reactors',async t=>{
 const h=mock(t),{message:{id}}=await (await h.send('Before')).json();
 const edit=(user,text,editedAt)=>h.api({path:base+'/'+id,method:'PUT',data:{text,editedAt},user});
 const react=(user,emoji)=>h.api({path:base+'/'+id+'/reactions',method:'POST',data:{emoji},user});
 assert.equal((await edit(other,'Not allowed',0)).status,404);
 assert.equal((await edit(moderator,'Not allowed',0)).status,404);
 assert.equal((await edit(member,'',0)).status,400);
 assert.equal((await react(other,'not an emoji')).status,400);
 assert.equal((await react(null,'👍')).status,403);
 const [a,b]=await Promise.all([react(member,'👍'),react(other,'👍')]);
 assert.equal(a.status,200);
 assert.equal(b.status,200);
 const afterEdit=await edit(member,'After',0);
 assert.equal(afterEdit.status,200);
 const edited=(await afterEdit.json()).message;
 assert.equal(edited.text,'After');
 assert.equal(Number.isSafeInteger(edited.editedAt),true);
 assert.deepEqual(edited.reactions,{counts:{'👍':2},mine:'👍'});
 assert.equal((await edit(member,'Stale editor',0)).status,409);
 assert.deepEqual(await (await react(other,'🎉')).json(),{counts:{'👍':1,'🎉':1},mine:'🎉'});
 assert.deepEqual(await (await react(member,null)).json(),{counts:{'🎉':1},mine:null});
 const moderatorView=(await (await h.api({user:moderator})).json()).messages[0];
 assert.deepEqual(moderatorView.reactions,{counts:{'🎉':1},mine:null});
 assert.doesNotMatch(JSON.stringify(moderatorView),/other-actor|test-actor/);
 const stored=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(prefix+id).value;
 assert.doesNotMatch(stored,/other-actor|test-actor|After|🎉/);
 assert.equal((await edit(member,'Again',edited.editedAt)).status,200);
});

test('Homepage spotlight picks the busiest recent topic and keeps message text private',async t=>{
 const h=mock(t),spotlight=base+'/spotlight';
 assert.equal((await h.api({path:spotlight,user:{...member,role:'Visitor'}})).status,403);
 assert.deepEqual(await (await h.api({path:spotlight})).json(),{topic:null});
 const create=async title=>(await (await h.api({path:base+'/topics',method:'POST',data:{title}})).json()).topic;
 const quiet=await create('A quiet topic'),busy=await create('Community garden');
 const send=async(topic,text)=>h.api({method:'POST',data:{topic:topic.id,text}});
 await send(quiet,'This private chat text stays in the chat.');
 for(let i=0;i<3;i++)await send(busy,'A private note '+i);
 await h.send('General message');
 const key='chatroom-thread:'+quiet.id+':'+String(Date.now()-2*86400000)+'-'+crypto.randomUUID();
 h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(key,'not read');
 const result=await (await h.api({path:spotlight})).json();
 assert.deepEqual(result,{topic:{id:busy.id,title:busy.title,hot:true}});
 assert.doesNotMatch(JSON.stringify(result),/private note|General message/);
});

test('Worker protects message photos and topic covers, strips metadata and prunes attachments with their messages',async t=>{
 const h=setup();t.after(()=>h.sqlite.close());
 h.env.RESIDENT_ACCESS='enabled';
 const app=createWorker({assets:{},routes:{},privateData:{groups:[]}});
 const origin='https://www.auronet2.com';
 const identity=(name,email)=>({'oai-authenticated-user-id':name,'oai-authenticated-user-email':email});
 const admin=identity('owner-1','owner@example.test'),sender=identity('photo-sender','sender@example.test'),peer=identity('photo-peer','peer@example.test'),pending=identity('photo-pending','pending@example.test');
 const req=(path,user={},method='GET',data,csrf='',ctx={})=>app.fetch(new Request(origin+path,{method,headers:{
  ...user,...(['POST','PUT'].includes(method)?{origin,'sec-fetch-site':'same-origin','x-csrf-token':csrf,...(data instanceof FormData?{}:{'content-type':'application/json'})}:{})
 },...(data!==undefined?{body:data instanceof FormData?data:JSON.stringify(data)}:{})}),h.env,ctx);
 const token=async user=>(await (await req('/api/session',user)).json()).csrfToken;
 const adminCsrf=await token(admin);
 for(const [name,user,status] of [['Sender',sender,'Approved'],['Peer',peer,'Approved'],['Pending',pending,'Pending']]){
  const create=await req('/api/admin/users',admin,'POST',{name,email:user['oai-authenticated-user-email'],role:'User',status,groups:[]},adminCsrf);
  assert.equal(create.status,201,await create.clone().text());
 }
 const senderCsrf=await token(sender),peerCsrf=await token(peer);
 const jpeg=readFileSync('web/assets/community-together.jpg'),secret=Buffer.from('PRIVATE GPS DATA');
 const tagged=Buffer.concat([jpeg.subarray(0,2),Buffer.from([255,225,0,secret.length+2]),secret,jpeg.subarray(2)]);
 const form=(data,bytes=tagged,type='image/jpeg')=>{
  const body=new FormData();
  body.set('photo',new Blob([bytes],{type}),'private-filename.jpg');
  if(data!==undefined)body.set('data',JSON.stringify(data));
  return body;
 };
 const create=await req(base+'/topics',sender,'POST',{title:'Photo room'},senderCsrf);
 const {topic}=await create.json();
 assert.equal(topic.canEditBanner,true);
 const banner=base+'/topics/'+topic.id+'/banner';
 const findTopic=async user=>(await (await req(base+'/topics',user)).json()).topics.find(entry=>entry.id===topic.id);
 assert.equal((await findTopic(peer)).canEditBanner,undefined);
 assert.equal((await req(banner,peer,'PUT',form(),peerCsrf)).status,403);
 assert.equal((await req(banner,sender,'PUT',form())).status,403);
 const uploadCover=await req(banner,sender,'PUT',form(),senderCsrf);
 assert.equal(uploadCover.status,200,await uploadCover.clone().text());
 const cover=(await uploadCover.json()).topic.banner;
 assert.ok(cover.startsWith(banner+'?v='));
 assert.equal((await findTopic(peer)).banner,cover);
 assert.equal((await req(cover)).status,401);
 assert.equal((await req(cover,pending)).status,403);
 const renamePath=base+'/topics/'+topic.id,rename={title:'Room with photos',previousTitle:topic.title};
 assert.equal((await req(renamePath,sender,'PUT',rename)).status,403);
 assert.equal((await req(renamePath,peer,'PUT',rename,peerCsrf)).status,403);
 const renamed=await req(renamePath,sender,'PUT',rename,senderCsrf);
 assert.equal(renamed.status,200,await renamed.clone().text());
 assert.equal((await renamed.json()).topic.banner,cover);
 const safeImage=async path=>{
  const res=await req(path,peer);
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/private, no-store/);
  assert.equal(res.headers.get('content-type'),'image/jpeg');
  assert.equal(res.headers.get('x-content-type-options'),'nosniff');
  assert.doesNotMatch(res.headers.get('content-disposition'),/private-filename/);
  const image=Buffer.from(await res.arrayBuffer());
  assert.equal(image[0],255);
  assert.equal(image.includes(secret),false);
 };
 await safeImage(cover);
 const coverAgain=await req(banner,admin,'PUT',form(),adminCsrf);
 assert.equal(coverAgain.status,200,await coverAgain.clone().text());
 const latestCover=(await coverAgain.json()).topic.banner;
 assert.notEqual(latestCover,cover);
 assert.equal((await findTopic(peer)).title,rename.title);
 const legacyId=crypto.randomUUID(),legacyTopic='chatroom-topic:'+legacyId,legacyBanner=base+'/topics/'+legacyId+'/banner';
 h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(legacyTopic,await encrypt(h.env,{title:'Old topic'},legacyTopic));
 assert.equal((await req(legacyBanner,sender,'PUT',form(),senderCsrf)).status,403);
 assert.equal((await req(legacyBanner,admin,'PUT',form(),adminCsrf)).status,200);
 assert.equal((await req(base,sender,'POST',form({topic:topic.id},'not jpeg'),senderCsrf)).status,400);
 assert.equal((await req(base,sender,'POST',form({topic:topic.id},new Uint8Array(510*1024)),senderCsrf)).status,413);
 const posted=await req(base,sender,'POST',form({topic:topic.id,text:''}),senderCsrf);
 assert.equal(posted.status,201,await posted.clone().text());
 const {message}=await posted.json();
 assert.equal(message.text,'');
 const expected=base+'/media/message/'+message.id+'?topic='+topic.id;
 assert.equal(message.photo,expected);
 assert.equal((await req(expected)).status,401);
 assert.equal((await req(expected,pending)).status,403);
 assert.equal((await req(expected.split('?')[0],peer)).status,404);
 await safeImage(expected);
 assert.equal((await req(expected,peer,'HEAD')).status,200);
 const {topic:spotlight}=await (await req(base+'/spotlight',peer)).json();
 assert.deepEqual(spotlight,{id:topic.id,title:rename.title,hot:false,banner:latestCover,aliases:['photo-room']});
 const photoKey='chatroom-photo:chatroom-thread:'+topic.id+':'+message.id;
 const row=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(photoKey);
 assert.equal(typeof row.value,'string');
 assert.doesNotMatch(row.value,/PRIVATE GPS|private-filename/);
 assert.match(JSON.stringify(await (await req(base+'?topic='+topic.id,peer)).json()),/media\/message/);
 const edited=await req(base+'/'+message.id+'?topic='+topic.id,sender,'PUT',{text:'Caption',editedAt:0},senderCsrf);
 assert.equal(edited.status,200,await edited.clone().text());
 assert.equal((await edited.json()).message.photo,expected);
 assert.equal((await req(base+'/'+message.id+'/remove?topic='+topic.id,sender,'POST',{confirm:true},senderCsrf)).status,200);
 assert.equal((await req(expected,peer)).status,404);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(photoKey),undefined);
 const expired=String(Date.now()-8*86400000)+'-'+crypto.randomUUID();
 for(const [space,id] of [['chatroom-thread:'+topic.id+':'+expired,expired],['chatroom-message:'+expired,expired]]){
  const media='chatroom-photo:'+space,photo=base+'/media/message/'+id+(space.startsWith('chatroom-thread:')?'?topic='+topic.id:'');
  h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(space,await encrypt(h.env,{photo:true},space));
  h.sqlite.prepare('INSERT INTO auronet_settings VALUES (?,?)').run(media,'Fixture expired');
  assert.equal((await req(photo,peer)).status,404);
  const maintenance=[];
  await req('/api/session',peer,'GET',undefined,'',{waitUntil(job){maintenance.push(job);}});
  await Promise.all(maintenance);
  assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(media),undefined);
 }
});


test('Long multilingual chat text can be sent and edited, but not beyond 3,000 characters',async t=>{
 const h=mock(t),text='அ'.repeat(3000);
 const posted=await h.send(text);
 assert.equal(posted.status,201,await posted.clone().text());
 const {message}=await posted.json();assert.equal(message.text,text);
 const edit=text=>h.api({path:base+'/'+message.id,method:'PUT',data:{text,editedAt:0}});
 const attempted=await edit('z'.repeat(3001));assert.equal(attempted.status,400);assert.match((await attempted.json()).error,/3,000/);
 const edited=await edit('∑'.repeat(3000));assert.equal(edited.status,200,await edited.clone().text());assert.equal((await edited.json()).message.text,'∑'.repeat(3000));
 assert.equal((await (await h.api()).json()).messages[0].text.length,3000);
});
