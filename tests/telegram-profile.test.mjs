import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

const base='https://www.auronet2.com', provider='https://oauth.telegram.org';
const api='/api/profile/telegram/', client='1234567890', secret='fixture-only-not-a-real-secret';
const owner={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.test'};
const other={'oai-authenticated-user-id':'other-id','oai-authenticated-user-email':'other@example.test'};
const app=createWorker({assets:{},routes:{},privateData:{groups:[]}});
const b64=value=>Buffer.from(typeof value==='string'?value:JSON.stringify(value)).toString('base64url');
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key',alg:'RS256',use:'sig'};
async function jwt(nonce,override={}){
 const now=Math.floor(Date.now()/1000);
 const payload={iss:provider,aud:client,sub:'telegram-123',iat:now,exp:now+300,nonce,preferred_username:'member_example',...override};
 const content=b64({alg:'RS256',kid:'test-key'})+'.'+b64(payload);
 return content+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(content))).toString('base64url');
}
function fixture(t){
 const h=setup();t.after(()=>h.sqlite.close());h.env.RESIDENT_ACCESS='enabled';
 Object.assign(h.env,{TELEGRAM_OIDC_CLIENT_ID:client,TELEGRAM_OIDC_CLIENT_SECRET:secret});
 const request=(path,{identity=owner,method='GET',csrf,cookie='',data={},origin=base}={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,...(cookie?{cookie}:{}),...(method!=='GET'?{origin,'content-type':'application/json','sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{})},...(method!=='GET'?{body:JSON.stringify(data)}:{})}),h.env,{waitUntil:p=>p.catch(()=>{})});
 return {...h,request};
}
const token=async(h,identity=owner)=>(await (await h.request('/api/session',{identity})).json()).csrfToken;
const post=(h,action,csrf,{data={},cookie='',identity=owner,origin=base}={})=>h.request(api+action,{method:'POST',csrf,data,cookie,identity,origin});
const cookie=(r,name)=>r.headers.getSetCookie().find(value=>value.startsWith(name+'='))?.split(';')[0];
async function begin(h,csrf){
 const response=await post(h,'start',csrf);assert.equal(response.status,200,await response.clone().text());
 const authorization=new URL((await response.json()).url);
 return {authorization,flow:cookie(response,'__Host-auronet-telegram-flow'),state:authorization.searchParams.get('state'),nonce:authorization.searchParams.get('nonce')};
}

test('Profile import uses the registered return, proof key and minimal scope, and waits for explicit sharing',async t=>{
 const h=fixture(t),csrf=await token(h),{authorization,flow,state,nonce}=await begin(h,csrf);
 assert.equal(authorization.origin,provider);assert.equal(authorization.pathname,'/auth');
 assert.equal(authorization.searchParams.get('client_id'),client);
 assert.equal(authorization.searchParams.get('redirect_uri'),base+api+'callback');
 assert.equal(authorization.searchParams.get('scope'),'openid profile');
 assert.equal(authorization.searchParams.get('code_challenge_method'),'S256');
 assert.match(flow,/^__Host-auronet-telegram-flow=[A-Za-z0-9_-]+$/);
 assert.ok(!flow.includes(state)&&!flow.includes(nonce));
 const calls=[];
 h.env.TELEGRAM_OIDC_FETCH=async(url,options)=>{
  calls.push(url);
  if(url===provider+'/token'){
   assert.equal(options.redirect,'manual');assert.equal(options.method,'POST');
   const body=new URLSearchParams(options.body);
   assert.equal(options.headers.authorization,'Basic '+Buffer.from(client+':'+secret).toString('base64'));
   assert.equal(body.get('redirect_uri'),base+api+'callback');
   assert.equal(body.get('code'),'approved-code');assert.equal(body.get('grant_type'),'authorization_code');
   const challenge=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.get('code_verifier')));
   assert.equal(Buffer.from(challenge).toString('base64url'),authorization.searchParams.get('code_challenge'));
   return Response.json({id_token:await jwt(nonce),access_token:'fixture-never-return'});
  }
  assert.equal(url,provider+'/.well-known/jwks.json');return Response.json({keys:[publicKey]});
 };
 const result=await post(h,'finish',csrf,{cookie:flow,data:{state,code:'approved-code'}});
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{status:'ready'});
 assert.equal(calls.length,2);assert.notEqual(cookie(result,'__Host-auronet-telegram-flow'),flow);assert.equal(result.headers.getSetCookie().length,1);
 const saved=await (await h.request('/api/profile/contact')).json();
 assert.deepEqual(saved,{contact:{share:false,whatsapp:'',telegram:''},telegramAutofill:true});
 const take=await post(h,'take',csrf,{cookie:cookie(result,'__Host-auronet-telegram-flow')});
 assert.deepEqual(await take.json(),{username:'member_example'});
 assert.match(cookie(take,'__Host-auronet-telegram-flow'),/=$/);
 assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'member-contact:%'").get().n,0);
 assert.deepEqual(await (await post(h,'take',csrf)).json(),{username:''});
});

test('Invalid state, another member, a wrong token audience and absent usernames do not import',async t=>{
 const h=fixture(t),csrf=await token(h);
 const {flow,state,nonce}=await begin(h,csrf);
 let calls=0,override={aud:'different-client'};
 h.env.TELEGRAM_OIDC_FETCH=async url=>{calls++;return Response.json(url.endsWith('/token')?{id_token:await jwt(nonce,override)}:{keys:[publicKey]});};
 assert.deepEqual(await (await post(h,'finish',csrf,{cookie:flow,data:{state:'not-the-state',code:'approved-code'}})).json(),{status:'expired'});
 const create=await h.request('/api/admin/users',{method:'POST',csrf,data:{name:'Other',email:'other@example.test',role:'User',status:'Approved',groups:[]}});
 assert.equal(create.status,201,await create.clone().text());
 assert.deepEqual(await (await post(h,'finish',await token(h,other),{identity:other,cookie:flow,data:{state,code:'approved-code'}})).json(),{status:'expired'});
 assert.equal(calls,0);
 assert.deepEqual(await (await post(h,'finish',csrf,{cookie:flow,data:{state,code:'approved-code'}})).json(),{status:'failed'});
 override={preferred_username:null};
 assert.deepEqual(await (await post(h,'finish',csrf,{cookie:flow,data:{state,code:'approved-code'}})).json(),{status:'missing'});
 override={nonce:'different-nonce'};
 assert.deepEqual(await (await post(h,'finish',csrf,{cookie:flow,data:{state,code:'approved-code'}})).json(),{status:'failed'});
 const before=calls;
 assert.deepEqual(await (await post(h,'finish',csrf,{cookie:flow,data:{state,code:'',cancelled:true}})).json(),{status:'cancelled'});
 assert.equal(calls,before);
});

test('Callback is a no-store bridge; no member state changes on cross-site navigation',async t=>{
 const h=fixture(t);let calls=0;h.env.TELEGRAM_OIDC_FETCH=async()=>{calls++;throw Error('Must not run');};
 const response=await h.request(api+'callback?code=do-not-render&state=do-not-render',{identity:{}});
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 assert.equal(response.headers.get('cross-origin-opener-policy'),'same-origin');
 const page=await response.text();assert.ok(!page.includes('do-not-render'));
 assert.match(page,/history.replaceState/);assert.match(page,/\/api\/profile\/telegram\/finish/);assert.match(page,/referrerPolicy:'same-origin'/);
 assert.equal(calls,0);
 const csrf=await token(h);
 assert.equal((await post(h,'start',null)).status,403);
 assert.equal((await post(h,'start',csrf,{identity:{}})).status,401);
 const altOrigin='https://not-the-registered-site.example.test';
 assert.equal((await post(h,'start',await token({...h,request:(path,options)=>h.request(path,{...options,origin:altOrigin})}),{origin:altOrigin})).status,404);
 delete h.env.TELEGRAM_OIDC_CLIENT_SECRET;
 assert.equal((await post(h,'start',csrf)).status,404);
 assert.equal((await h.request(api+'callback')).status,404);
 assert.equal((await (await h.request('/api/profile/contact')).json()).telegramAutofill,undefined);
});

test('Pasting a public Telegram profile link saves only its canonical username',async t=>{
 const h=fixture(t),csrf=await token(h);
 const save=telegram=>h.request('/api/profile/contact',{method:'PUT',csrf,data:{share:true,whatsapp:'',telegram}});
 for(const input of ['https://t.me/member_example','t.me/member_example/','https://member_example.t.me/','@member_example']){
  const response=await save(input);assert.equal(response.status,200,await response.clone().text());
  assert.equal((await response.json()).contact.telegram,'member_example');
 }
 for(const input of ['https://nottelegram.example/member_example','t.me/+1234567890','https://t.me/share?url=https://example.test','https://t.me/member_example/123']){
  const response=await save(input);assert.equal(response.status,400,await response.clone().text());
 }
});

test('The token exchange fails closed on redirects with the legacy Worker fetch mode',async t=>{
 const h=fixture(t),csrf=await token(h),{flow,state}=await begin(h,csrf);
 const calls=[];
 h.env.TELEGRAM_OIDC_FETCH=async(url,options)=>{
  assert.equal(options.redirect,'manual');calls.push(url);
  return new Response(null,{status:302,headers:{Location:'https://unrelated.example/'}});
 };
 const result=await post(h,'finish',csrf,{cookie:flow,data:{state,code:'fixture-code'}});
 assert.deepEqual(await result.json(),{status:'failed'});
 assert.deepEqual(calls,[provider+'/token']);
 assert.deepEqual(await (await post(h,'take',csrf,{cookie:cookie(result,'__Host-auronet-telegram-flow')})).json(),{username:''});
});

test('Raw contact drafts survive Telegram outcomes privately and are never used as sharing consent',async t=>{
 for(const outcome of ['ready','missing','failed']){
  const h=fixture(t),csrf=await token(h);
  const draft={whatsapp:'+91 unfinished',telegram:'@not_saved_yet'};
  const start=await post(h,'start',csrf,{data:draft});
  const authorization=new URL((await start.json()).url);
  const state=authorization.searchParams.get('state'),nonce=authorization.searchParams.get('nonce');
  const flow=cookie(start,'__Host-auronet-telegram-flow'),contactDraft=cookie(start,'__Host-auronet-telegram-contact');
  assert.ok(!authorization.href.includes('not_saved_yet'));
  assert.ok(!contactDraft.includes('not_saved_yet'));
  assert.match(start.headers.getSetCookie().find(x=>x.startsWith('__Host-auronet-telegram-contact')),/Max-Age=300; Secure; HttpOnly/);
  const create=await h.request('/api/admin/users',{method:'POST',csrf,data:{name:'Other',email:'other@example.test',role:'User',status:'Approved',groups:[]}});
  assert.equal(create.status,201,await create.clone().text());
  assert.deepEqual(await (await post(h,'take',await token(h,other),{identity:other,cookie:contactDraft})).json(),{username:''});
  h.env.TELEGRAM_OIDC_FETCH=async url=>outcome==='failed'?new Response('',{status:500}):
   Response.json(url.endsWith('/token')?{id_token:await jwt(nonce,outcome==='missing'?{preferred_username:null}:{})}:{keys:[publicKey]});
  const finish=await post(h,'finish',csrf,{cookie:[flow,contactDraft].join('; '),data:{state,code:'approved-code'}});
  assert.deepEqual(await finish.json(),{status:outcome});
  const take=await post(h,'take',csrf,{cookie:[cookie(finish,'__Host-auronet-telegram-flow'),contactDraft].join('; ')});
  assert.deepEqual(await take.json(),{username:outcome==='ready'?'member_example':'',draft});
  assert.equal(cookie(take,'__Host-auronet-telegram-contact'),'__Host-auronet-telegram-contact=');
  assert.deepEqual((await (await h.request('/api/profile/contact')).json()).contact,{share:false,whatsapp:'',telegram:''});
 }
});
