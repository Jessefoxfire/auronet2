import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.test'},origin='https://translation.test';
async function harness(){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[]}}),calls=[];h.env.OPENAI_API_KEY='translation-test-key-not-a-real-credential';h.env.OPENAI_FETCH=async(url,options)=>{const call=JSON.parse(options.body);calls.push(call);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({translations:JSON.parse(call.input).texts.map(text=>'FR '+text)})}]}]});};
 const request=(path,{method='GET',data,token,identity=owner}={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,...(method!=='GET'?{origin,'content-type':'application/json','x-csrf-token':token||''}:{})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{});
 const session=await(await request('/api/session')).json();return {...h,calls,request,session,translate:(data,token=session.csrfToken,identity=owner)=>request('/api/translate',{method:'POST',data,token,identity})};}

test('Translation uses encrypted account-scoped caches and never changes original posts',async()=>{const h=await harness();try{
 const data={language:'fr',texts:['Community conversations','A private community message.','Community conversations']};let r=await h.translate(data);assert.equal(r.status,200,await r.clone().text());assert.deepEqual((await r.json()).translations,data.texts.map(text=>'FR '+text));assert.equal(h.calls.length,1);assert.equal(h.calls[0].store,false);assert.match(h.calls[0].instructions,/untrusted content/);assert.equal(h.calls[0].max_output_tokens,4000);
 r=await h.translate(data);assert.equal(r.status,200);assert.equal(h.calls.length,1);const rows=h.sqlite.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'translation:%'").all();assert.equal(rows.length,2);assert.ok(rows.every(row=>!row.value.includes('private community message')));assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_records').get().n,0);
 const member={'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.test'};h.env.RESIDENT_ACCESS='enabled';const added=await h.request('/api/admin/users',{method:'POST',token:h.session.csrfToken,data:{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]}});assert.equal(added.status,201);const session=await(await h.request('/api/session',{identity:member})).json();assert.equal((await h.translate(data,session.csrfToken,member)).status,200);assert.equal(h.calls.length,2);
 }finally{h.sqlite.close();}});

test('European Portuguese is explicit; unsupported locales, unauthenticated and invalid CSRF requests do not call the provider',async()=>{const h=await harness();try{
 const data={language:'pt-PT',texts:['Community conversations']};assert.equal((await h.translate(data)).status,200);assert.match(h.calls[0].instructions,/European Portuguese \(Portugal\), never Brazilian Portuguese/);
 assert.equal((await h.translate(data,'')).status,403);assert.equal((await h.translate(data,'',{})).status,401);
 for(const invalid of [{...data,language:'pt-BR'},{...data,language:'unsupported'},{...data,texts:[]},{...data,texts:['x'.repeat(3001)]},{...data,texts:Array(33).fill('text')},{...data,texts:['x'.repeat(3000),'y'.repeat(3000),'more']},{...data,extra:true}])assert.equal((await h.translate(invalid)).status,400);
 assert.equal(h.calls.length,1);
 }finally{h.sqlite.close();}});

test('Unavailable and incomplete translations report an error without caching or modifying content',async()=>{const h=await harness();try{
 h.env.OPENAI_FETCH=async()=>Response.json({status:'completed',output:[{content:[{type:'output_text',text:'{"translations":["one"]}'}]}]});assert.equal((await h.translate({language:'de',texts:['one','two']})).status,503);assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'translation:%'").get().n,0);
 delete h.env.OPENAI_API_KEY;assert.equal((await h.translate({language:'de',texts:['one']})).status,503);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_records').get().n,0);
 }finally{h.sqlite.close();}});

test('Translation requests are rate limited while cached translations remain available',async()=>{const h=await harness();try{
 assert.equal((await h.translate({language:'fr',texts:['Cached text']})).status,200);
 const key=await crypto.subtle.importKey('raw',Buffer.from(h.env.DATA_ENCRYPTION_KEY,'base64'),{name:'HMAC',hash:'SHA-256'},false,['sign']),window=Math.floor(Date.now()/3600000),bucket=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('identifier:owner-id:translation-hour:'+window))).toString('base64url');h.sqlite.prepare('UPDATE auronet_rate_limits SET count=60 WHERE bucket=?').run(bucket);
 assert.equal((await h.translate({language:'fr',texts:['New text']})).status,429);assert.equal(h.calls.length,1);
 assert.equal((await h.translate({language:'fr',texts:['Cached text']})).status,200);assert.equal(h.calls.length,1);
 }finally{h.sqlite.close();}});
