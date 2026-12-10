import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';

const origin='https://www.auronet2.com', config='/api/profile/telegram-contact-requests', hook='/api/telegram/replies/webhook', replies='/api/notification-preferences/telegram';
const owner={'oai-authenticated-user-id':'contact-owner','oai-authenticated-user-email':'owner@example.test'};
const member={'oai-authenticated-user-id':'contact-sender','oai-authenticated-user-email':'sender@example.test'};
const secret='MockWebhookSecretForContactRequests00001', previewChat=55500123;
const privateNote='A private note with <b>literal text</b>.';
async function importedDirectory(h,people){
 h.env.AIIS_DIRECTORY_IMPORT_KEY||=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
 const copiedAt='2026-12-10',key='directory-private/test-'+crypto.randomUUID()+'.json',counts={people:people.length,units:0};
 const payload=await encrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},{copiedAt,people,units:[]},'aiis-directory-v1');
 await h.env.BUCKET.put(key,JSON.stringify({v:1,copiedAt,counts,payload}));
 h.sqlite.prepare('INSERT OR REPLACE INTO auronet_settings (key,value) VALUES (?,?)').run('directory:current',JSON.stringify({key,revision:'fixture',counts,copiedAt}));
}
async function fixture(t){
 const h=setup(),sent=[],app=createWorker({assets:{},routes:{},privateData:{groups:[{value:'garden',name:'Garden'}]}});
 t.after(()=>h.sqlite.close());
 h.env.RESIDENT_ACCESS='enabled';
 const enable=()=>Object.assign(h.env,{
  TELEGRAM_REPLIES_BOT_TOKEN:'1234567890:MockBotTokenForTestsDoNotUse00000',
  TELEGRAM_REPLIES_WEBHOOK_SECRET:secret,
  TELEGRAM_REPLIES_BOT_USERNAME:'AuroNet2ConnectBot',
  TELEGRAM_REPLIES_FETCH:async(url,opts)=>{assert.equal(opts.redirect,'manual');sent.push({method:url.split('/').pop(),data:JSON.parse(opts.body)});return Response.json({ok:true});}
 });
 const req=(path,who=owner,{method='GET',data,csrf,headers={}}={})=>app.fetch(new Request(origin+path,{method,headers:{...who,...headers,...(['POST','PUT'].includes(method)?{'content-type':'application/json','origin':origin,'sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})}),h.env,{});
 const session=async who=>(await(await req('/api/session',who)).json()).csrfToken;
 const adminToken=await session(owner);
 assert.equal((await req('/api/admin/users',owner,{method:'POST',csrf:adminToken,data:{name:'Jesse',email:member['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]}})).status,201);
 const memberToken=await session(member);
 const setting=(part,endpoint=config)=>req(endpoint+part,owner,{method:'POST',csrf:adminToken,data:{}});
 async function post(data={}){
  const response=await req('/api/content',owner,{method:'POST',csrf:adminToken,data:{title:'Do not share this title',body:'Not copied to Telegram',type:'Article',visibility:'Public',group:'',...data}});
  assert.equal(response.status,201,await response.clone().text());
  return (await response.json()).post.id;
 }
 const telegram=(data,key=secret)=>req(hook,{}, {method:'POST',headers:{'x-telegram-bot-api-secret-token':key},data});
 const pushStart=challenge=>telegram({message:{chat:{id:previewChat,type:'private'},from:{id:previewChat,is_bot:false},text:'/start '+challenge}});
 async function start(endpoint=config){
  const response=await setting('/start',endpoint);assert.equal(response.status,200,await response.clone().text());
  const url=new URL((await response.json()).url);assert.equal(url.pathname,'/AuroNet2ConnectBot');
  const challenge=url.searchParams.get('start');assert.match(challenge,/^[A-Za-z0-9_-]{43}$/);
  assert.equal((await pushStart(challenge)).status,200);
 }
 const request=(path,data={message:privateNote},who=member,csrf=memberToken)=>req(path,who,{method:'POST',csrf,data});
 const callback=(data,options={})=>telegram({callback_query:{id:'123456789',from:{id:options.chat??previewChat,is_bot:false},message:{message_id:11,chat:{type:options.type??'private',id:options.chat??previewChat}},data}},options.secret);
 return {...h,enable,sent,req,post,setting,start,request,callback,adminToken,memberToken};
}
test('Private Telegram consent, independent opt-in and safe acceptance work without a username',async t=>{
 const h=await fixture(t),id=await h.post(),endpoint='/api/posts/'+id+'/contact';
 assert.deepEqual(await (await h.req(endpoint,member)).json(),{links:[]});
 assert.equal((await h.request(endpoint)).status,404);
 h.enable();
 await h.start(replies);
 assert.equal((await h.setting('/confirm',replies)).status,200);
 assert.equal((await h.request(endpoint)).status,404,'Reply alerts do not allow contact requests');
 await h.start();
 assert.equal((await h.request(endpoint)).status,404,'Starting the bot does not opt in');
 assert.equal((await h.setting('/confirm')).status,200);
 assert.deepEqual((await (await h.req('/api/profile/contact')).json()).contactRequests,{configured:true,enabled:true});
 assert.deepEqual(await (await h.req(endpoint,member)).json(),{links:[],telegramRequest:true});
 assert.equal((await h.request(endpoint,{},member,'')).status,403);
 assert.equal((await h.request(endpoint,{},owner,h.adminToken)).status,404);
 assert.equal((await h.request(endpoint,{message:'   '})).status,400);
 const [a,b]=await Promise.all([h.request(endpoint),h.request(endpoint)]);
 assert.deepEqual([a.status,b.status].sort(),[201,429]);
 assert.equal(h.sent.length,1);
 const notification=h.sent[0];
 assert.equal(notification.method,'sendMessage');
 assert.equal(notification.data.text,'Jesse wants to send you a message from AuroNet2. Accept?');
 assert.equal(notification.data.chat_id,String(previewChat));
 assert.doesNotMatch(JSON.stringify(notification),/literal text|Do not share this title|sender@example.test/);
 const [accept,decline]=notification.data.reply_markup.inline_keyboard[0];
 assert.equal(accept.text,'Accept');assert.equal(decline.text,'Decline');
 const read='/api/contact-requests/'+accept.callback_data.split(':').at(-1);
 assert.equal((await h.req(read)).status,404);
 assert.equal((await h.callback(accept.callback_data,{secret:'wrong'})).status,404);
 assert.equal((await h.callback(accept.callback_data,{chat:previewChat+1})).status,200);
 assert.equal((await h.callback(accept.callback_data,{type:'group'})).status,200);
 assert.equal((await h.req(read)).status,404);
 assert.equal((await h.callback(accept.callback_data)).status,200);
 assert.deepEqual(await (await h.req(read)).json(),{sender:'Jesse',message:privateNote});
 assert.equal((await h.req(read,member)).status,404);
 assert.equal((await h.req(read,{})).status,401);
 assert.equal((await h.callback(decline.callback_data)).status,200);
 assert.equal((await h.req(read)).status,200,'A replay cannot reverse acceptance');
 assert.doesNotMatch(JSON.stringify(h.sent),/literal text|sender@example.test|Do not share this title/);
 assert.equal((await h.setting('/disable')).status,200);
 assert.equal((await h.req(read)).status,404);
 assert.equal((await (await h.req(replies)).json()).enabled,true);
});
test('Decline cannot be reversed; falling back does not bypass post visibility',async t=>{
 const h=await fixture(t);h.enable();await h.start();await h.setting('/confirm');
 const restricted=await h.post({visibility:'Private',group:'garden'});
 assert.equal((await h.request('/api/posts/'+restricted+'/contact')).status,404);
 const id=await h.post();
 const response=await h.req('/api/posts/'+id+'/comments',owner,{method:'POST',csrf:h.adminToken,data:{text:'An owner comment'}});
 assert.equal(response.status,200,await response.clone().text());
 const comment=(await response.json()).comments[0].id;
 const endpoint='/api/posts/'+id+'/comments/'+comment+'/contact';
 assert.equal((await h.request(endpoint)).status,201);
 const [accept,decline]=h.sent[0].data.reply_markup.inline_keyboard[0];
 const key=accept.callback_data.split(':').at(-1);
 assert.equal((await h.callback(decline.callback_data)).status,200);
 assert.equal((await h.callback(accept.callback_data)).status,200);
 assert.equal((await h.req('/api/contact-requests/'+key)).status,404);
 assert.doesNotMatch(JSON.stringify(h.sent),/literal text|Read on AuroNet2/);
 const row=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('telegram-contact-message:'+key);
 assert.doesNotMatch(row.value,/literal text|55500123|Jesse/);
});

test('Contact requests from a name search honor both opt-ins and still use Accept or Decline',async t=>{
 const h=await fixture(t);
 await h.req('/api/session');
 const target=h.sqlite.prepare("SELECT id,name FROM auronet_members WHERE status='Approved' AND email='owner@example.test'").get();
 assert.ok(target?.name);
 const endpoint='/api/member-search/'+target.id+'/contact';
 const search=()=>h.request('/api/member-search',{query:target.name});
 h.enable();await h.start();await h.setting('/confirm');
 assert.deepEqual((await(await search()).json()).members,[]);
 assert.equal((await h.request(endpoint)).status,404);
 const set=enabled=>h.req('/api/profile/member-search',owner,{method:'PUT',csrf:h.adminToken,data:{enabled}});
 assert.equal((await set(true)).status,200);
 assert.deepEqual((await(await search()).json()).members,[{id:target.id,name:target.name}]);
 assert.deepEqual((await(await h.req(endpoint,member)).json()),{links:[],telegramRequest:true});
 assert.equal((await h.request(endpoint)).status,201);
 assert.equal(h.sent[0].data.text,'Jesse wants to send you a message from AuroNet2. Accept?');
 assert.doesNotMatch(JSON.stringify(h.sent[0].data),/literal text/);
 assert.equal((await set(false)).status,200);
 assert.deepEqual((await(await search()).json()).members,[]);
 assert.equal((await h.request(endpoint)).status,404);
 assert.equal(h.sent.length,1);
});

test('A verified imported contact card shows Telegram without exposing the personal Telegram identity',async t=>{
 const h=await fixture(t),entry='/api/directory?kind=people&entry=matching-person';
 const person={id:'matching-person',name:'Directory Member',email:'owner@example.test\nalias@example.test',phone:'',contacts:[]};
 const sameName={...person,id:'same-name',email:'other@example.test'};
 await importedDirectory(h,[person,sameName]);
 h.enable();await h.start();await h.setting('/confirm');
 const findByName=enabled=>h.req('/api/profile/member-search',owner,{method:'PUT',csrf:h.adminToken,data:{enabled}});
 assert.deepEqual((await(await h.req(entry,owner)).json()).myTelegram,{mode:'request',visible:false});
 assert.equal((await(await h.req(entry,member)).json()).messageMember,undefined);
 await findByName(true);
 assert.deepEqual((await(await h.req(entry,owner)).json()).myTelegram,{mode:'request',visible:true});
 const card=await(await h.req(entry,member)).json();
 assert.deepEqual(card.messageMember,{id:'owner',name:'Jesse',telegram:true});
 assert.doesNotMatch(JSON.stringify(card),/55500123|chat_id|linkId|telegramRequest/);
 assert.equal(card.myTelegram,undefined);
 assert.equal((await(await h.req('/api/directory?entry=same-name',member)).json()).messageMember,undefined);
 const linked=await(await h.req('/api/member-search/owner/entry',member)).json();
 assert.equal(linked.entry.id,person.id);assert.equal(linked.telegram,true);
 assert.equal((await h.req('/api/member-search/owner/contact',owner)).status,404);
 assert.equal((await h.req(entry,{})).status,401);
 await importedDirectory(h,[person,sameName,{...person,id:'ambiguous-email'}]);
 assert.equal((await(await h.req(entry,member)).json()).messageMember,undefined,'duplicate original emails must not attach an account');
 await importedDirectory(h,[person,sameName]);
 await findByName(false);
 assert.equal((await(await h.req(entry,member)).json()).messageMember,undefined);
 assert.equal((await h.req('/api/member-search/owner/contact',member)).status,404);
 assert.equal(h.sent.length,0,'displaying the card does not send a Telegram request');
});
