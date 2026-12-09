import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

const origin='https://www.auronet2.com',base='/api/notification-preferences/telegram',hook='/api/telegram/replies/webhook';
const owner={'oai-authenticated-user-id':'reply-test-owner','oai-authenticated-user-email':'owner@example.test'};
const member={'oai-authenticated-user-id':'reply-test-member','oai-authenticated-user-email':'reply-member@example.test'};
const token='1234567890:MockBotTokenForTestsDoNotUse00000',secret='MockWebhookSecretForTestsDoNotUse00000';
function fixture(){
 const h=setup(),sent=[],app=createWorker({assets:{},routes:{},privateData:{groups:[]}});
 h.env.RESIDENT_ACCESS='enabled';
 const enable=()=>Object.assign(h.env,{TELEGRAM_REPLIES_BOT_TOKEN:token,TELEGRAM_REPLIES_WEBHOOK_SECRET:secret,TELEGRAM_REPLIES_BOT_USERNAME:'AuroNet2ConnectBot',TELEGRAM_REPLIES_FETCH:async(url,options)=>{sent.push({url,data:JSON.parse(options.body)});return Response.json({ok:true});}});
 const req=(path,identity=owner,{method='GET',data,csrf,headers={}}={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,...headers,...(method==='POST'?{'content-type':'application/json','origin':origin,'sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})}),h.env,{});
 const command=(p,csrf,identity=owner)=>req(base+p,identity,{method:'POST',data:{},csrf});
 const telegram=(challenge,{provided=secret,chat=123456789,type='private',sender=chat}={})=>req(hook,{}, {method:'POST',headers:{'x-telegram-bot-api-secret-token':provided},data:{message:{chat:{id:chat,type},from:{id:sender,username:'Test_Member',is_bot:false},text:'/start '+challenge}}});
 const session=async who=>(await(await req('/api/session',who)).json()).csrfToken;
 const createPost=async(csrf)=>{const response=await req('/api/content',owner,{method:'POST',csrf,data:{title:'A private test title',body:'Content outside Telegram',type:'Article',visibility:'Public',group:''}});assert.equal(response.status,201,await response.clone().text());return (await response.json()).post.id;};
 return {...h,req,enable,command,telegram,session,createPost,sent};
}
test('Telegram reply alerts require real member and explicit opt-in, isolate chat data, and stop after unlinking',async()=>{
 const h=fixture();try{
  const csrf=await h.session(owner);
  const add=await h.req('/api/admin/users',owner,{method:'POST',csrf,data:{name:'Reply member',email:member['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]}});
  assert.equal(add.status,201);
  const memberCsrf=await h.session(member);
  assert.deepEqual(await (await h.req(base)).json(),{configured:false});
  assert.equal((await h.command('/start',csrf)).status,404);
  h.enable();
  assert.equal((await h.req(base,{})).status,401);
  assert.equal((await h.command('/start','')).status,403);
  assert.equal((await h.command('/confirm',csrf)).status,409);
  const id=await h.createPost(csrf);
  const comment=(identity=member)=>h.req('/api/posts/'+id+'/comments',identity,{method:'POST',csrf:identity===owner?csrf:memberCsrf,data:{text:'Do not mirror this reply to Telegram'}});
  assert.equal((await comment()).status,200);assert.equal(h.sent.length,0);
  const bot=await h.command('/start',csrf);assert.equal(bot.status,200,await bot.clone().text());
  const url=new URL((await bot.json()).url);assert.equal(url.origin,'https://t.me');assert.equal(url.pathname,'/AuroNet2ConnectBot');
  const challenge=url.searchParams.get('start');assert.match(challenge,/^[a-zA-Z0-9_-]{43}$/);
  assert.equal((await h.telegram(challenge,{provided:'invalid'})).status,404);
  assert.equal((await h.telegram(challenge,{type:'group'})).status,200);
  assert.equal((await h.telegram(challenge,{sender:98765})).status,200);
  assert.equal((await h.command('/confirm',csrf)).status,409);
  assert.equal((await h.telegram(challenge)).status,200);
  const preview=await(await h.req(base)).json();assert.deepEqual(preview,{configured:true,enabled:false,confirm:true,username:'Test_Member'});
  assert.equal((await comment()).status,200);assert.equal(h.sent.length,0);
  assert.equal((await h.command('/confirm',memberCsrf,member)).status,409);
  assert.equal((await h.command('/confirm',csrf)).status,200);
  assert.equal((await comment(owner)).status,200);assert.equal(h.sent.length,0);
  await h.createPost(csrf);assert.equal(h.sent.length,0);
  assert.equal((await comment()).status,200);assert.equal(h.sent.length,1);
  assert.deepEqual(h.sent[0],{url:'https://api.telegram.org/bot'+token+'/sendMessage',data:{chat_id:'123456789',text:'Someone replied to your AuroNet2 post.\n\n'+origin+'/posts/'+id+'/',link_preview_options:{is_disabled:true}}});
  const stateRows=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'telegram-replies:%'").all();
  assert.equal(stateRows.length,1);assert.doesNotMatch(stateRows[0].value,/123456789|Test_Member/);
  assert.equal((await h.command('/disable',csrf)).status,200);
  assert.equal((await h.telegram(challenge)).status,200);
  assert.equal((await h.command('/confirm',csrf)).status,409);
  assert.equal((await comment()).status,200);assert.equal(h.sent.length,1);
 }finally{h.sqlite.close();}
});
test('Replaced and cancelled pending links cannot activate Telegram delivery',async()=>{
 const h=fixture();try{
  const csrf=await h.session(owner);h.enable();
  const start=async()=>new URL((await(await h.command('/start',csrf)).json()).url).searchParams.get('start');
  const first=await start(),second=await start();assert.notEqual(first,second);
  await h.telegram(first);assert.equal((await h.command('/confirm',csrf)).status,409);
  await h.telegram(second);assert.equal((await(await h.req(base)).json()).confirm,true);
  await h.command('/disable',csrf);assert.equal((await h.command('/confirm',csrf)).status,409);
 }finally{h.sqlite.close();}
});
