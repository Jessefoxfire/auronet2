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
  HttpError,json:(data,status=200)=>Response.json(data,{status}),encrypt,decrypt,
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
  try{return await room.api(request,h.env,user,path,'fixture-request');}catch(error){if(error instanceof HttpError)return Response.json({error:error.message},{status:error.status});throw error;}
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
 assert.deepEqual(Object.keys(otherView[0]).sort(),['at','author','canRemove','id','mine','text']);
});

test('Message validation rejects forged author and unsafe controls; posting is throttled',async t=>{
 const h=mock(t);
 for(const text of [null,'  ','z'.repeat(1001),'Control\u202e override','Bell\u0007']){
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
});

test('Chatroom client creates text nodes for messages and gives a clear shared-room warning',async()=>{
 class El{
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.attrs={};}
  setAttribute(key,value){this.attrs[key]=value;}
  append(...kids){for(const node of kids){node.parent=this;this.children.push(node);}}
  insertBefore(node,before){if(node.parent)node.remove();node.parent=this;const i=this.children.indexOf(before);if(i<0)this.children.push(node);else this.children.splice(i,0,node);}
  remove(){const i=this.parent.children.indexOf(this);if(i!==-1)this.parent.children.splice(i,1);this.parent=null;}
  get firstElementChild(){return this.children[0]||null;}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
  set innerHTML(_value){throw Error('Chat data must not be injected as HTML.');}
 }
 const now=Date.now(),sample={id:now+'-'+crypto.randomUUID(),author:'<b>Not markup</b>',at:now,text:'<script>Literal</script>',mine:false,canRemove:false};
 const list=new El('ol'),status=new El('p'),form=new El('form'),text=new El('textarea'),send=new El('button'),refresh=new El('button');
 form.querySelector=()=>send;
 const nodes={'.chatroom-messages':list,'.chatroom-status':status,form,textarea:text,'.chatroom-refresh':refresh};
 const root={dataset:{},querySelector:sel=>nodes[sel],isConnected:true};
 const window={AuroSecurity:{request:async()=>({messages:[sample]})}};
 const document={hidden:false,createElement:tag=>new El(tag)};
 runInNewContext(readFileSync('web/chatroom.js','utf8'),{window,document,Intl,Date,setTimeout(){}});
 assert.match(window.AuroChatroom.markup(),/Everyone in the room can read/);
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
  const headers={...identity,...(method==='POST'?{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':options.csrf||''}:{})};
  return app.fetch(new Request(origin+path,{method,headers,...(method==='POST'?{body:JSON.stringify(options.data)}:{})}),h.env,options.ctx||{});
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
 assert.equal((await req(base+'/'+message.id+'/remove',owner,{method:'POST',csrf:ownerCsrf,data:{confirm:true}})).status,200);
 assert.deepEqual(await (await req(base,sender)).json(),{messages:[]});
 const expiredKey=prefix+(Date.now()-8*86400000)+'-'+crypto.randomUUID();
 h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(expiredKey,'encrypted old row');
 const maintenance=[];
 assert.equal((await req('/api/session',sender,{ctx:{waitUntil(job){maintenance.push(job);}}})).status,200);
 await Promise.all(maintenance);
 assert.equal(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(expiredKey),undefined);
});
