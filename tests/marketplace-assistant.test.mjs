import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const image='data:image/jpeg;base64,'+fs.readFileSync('web/assets/community-together.jpg').toString('base64');
const details={title:'Bicycle',description:'Used bicycle for sale.',kind:'Sell',price:'2500',location:'Auroville',condition:'Used',sellerName:'Seller',email:'',phone:'+91 90000 12345',notes:''};
async function harness(){const h=setup(),calls=[],app=createWorker({assets:{},routes:{},privateData:{groups:[]}}),origin='https://market-ai.test',owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':'owner@example.test'};h.env.OPENAI_API_KEY='test-only-key-not-a-real-credential';h.env.OPENAI_FETCH=async(url,options)=>{calls.push({url,...JSON.parse(options.body)});return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(details)}]}]});};
 const request=(path,{method='GET',data,token,identity=owner}={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,origin,'content-type':'application/json',...(token?{'x-csrf-token':token}:{})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{});
 const session=await(await request('/api/session')).json();return {...h,calls,request,session,send:(data={image},token=session.csrfToken)=>request('/api/admin/marketplace-assistant',{method:'POST',data,token})};}

test('Screenshot interpretation uses image bytes and populates suggestions without storing or publishing a listing',async()=>{const h=await harness();try{const r=await h.send();assert.equal(r.status,200,await r.clone().text());assert.deepEqual((await r.json()).suggestion,details);const call=h.calls[0];assert.equal(call.store,false);assert.equal(call.text.format.name,'marketplace_assistance');assert.equal(call.input[0].content[1].type,'input_image');assert.match(call.input[0].content[1].image_url,/^data:image\/jpeg;base64,/);assert.match(call.instructions,/untrusted data/);assert.ok(!JSON.stringify(call).includes('owner@example.test'));assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_market_listings').get().n,0);assert.equal(h.objects.size,0);}finally{h.sqlite.close();}});

test('Interpretation requires admin, CSRF and a bounded valid screenshot before contacting AI',async()=>{const h=await harness();try{assert.equal((await h.send({image},'')).status,403);for(const invalid of ['https://other.example/image.jpg','data:image/jpeg;base64,YWJj','data:image/svg+xml;base64,PHN2Zz4='])assert.equal((await h.send({image:invalid})).status,400);assert.equal((await h.send({image,extra:true})).status,400);assert.equal((await h.send({image:'x'.repeat(1100001)})).status,413);assert.equal(h.calls.length,0);
 const added=await h.request('/api/admin/users',{method:'POST',token:h.session.csrfToken,data:{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]}});assert.equal(added.status,201);h.env.RESIDENT_ACCESS='enabled';const identity={'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.test'},s=await(await h.request('/api/session',{identity})).json();assert.equal((await h.request('/api/admin/marketplace-assistant',{method:'POST',identity,token:s.csrfToken,data:{image}})).status,403);assert.equal(h.calls.length,0);}finally{h.sqlite.close();}});

test('Provider failures keep the listing unchanged and invalid extracted contacts and prices are left empty',async()=>{const h=await harness();try{h.env.OPENAI_FETCH=async()=>Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({...details,price:'USD 20',phone:'guess digits',email:'not-email',kind:'Offer',condition:'Probably new'})}]}]});let r=await h.send();assert.equal(r.status,200);const s=(await r.json()).suggestion;for(const key of ['price','phone','email','kind','condition'])assert.equal(s[key],'');h.env.OPENAI_FETCH=async()=>{throw Error('Offline');};r=await h.send();assert.equal(r.status,503);assert.match(await r.text(),/unchanged/);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_market_listings').get().n,0);}finally{h.sqlite.close();}});

test('Screenshot AI requests are rate limited before contacting the provider',async()=>{const h=await harness();try{for(let i=0;i<10;i++)assert.equal((await h.send()).status,200);assert.equal((await h.send()).status,429);assert.equal(h.calls.length,10);}finally{h.sqlite.close();}});

test('Populating a screenshot preserves edits made during interpretation and leaves unknown fields unchanged',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);
 const fields=Object.fromEntries(Object.keys(details).filter(k=>k!=='notes').map(k=>[k,{value:''}])),before=Object.fromEntries(Object.keys(fields).map(k=>[k,'']));
 fields.title.value='My edited title';fields.email.value='my-contact@example.test';
 const result=context.window.AuroMarketplace.populateScreenshot(fields,details,before);
 assert.equal(fields.title.value,'My edited title');assert.equal(fields.email.value,'my-contact@example.test');assert.equal(fields.phone.value,details.phone);assert.equal(fields.price.value,'2500');assert.equal(result.kept,1);assert.equal(result.filled,7);
});

test('Exhausted OpenAI credit explains the billing blocker without retrying or publishing a listing',async()=>{
 const h=await harness();let calls=0;try{
  for(const body of [{code:'credit_balance_exhausted',error:'AI could not complete this request.'},{error:{code:'credit_balance_exhausted',type:'insufficient_quota'}}]){
   h.env.OPENAI_FETCH=async()=>{calls++;return Response.json(body,{status:503});};
   const result=await h.send();assert.equal(result.status,503);const text=await result.text();assert.match(text,/OpenAI API credit has run out/);assert.match(text,/listing is unchanged/);
  }
  assert.equal(calls,2);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_market_listings').get().n,0);assert.equal(h.objects.size,0);
 }finally{h.sqlite.close();}
});
