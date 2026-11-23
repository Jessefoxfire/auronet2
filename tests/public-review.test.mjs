import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const privateData={...JSON.parse(fs.readFileSync('server/private-data.json')),eventsSeed:JSON.parse(fs.readFileSync('server/events-seed.json'))};
// Isolated group fixtures exercise permission boundaries after the live groups were cleared.
privateData.groups=[{value:'test-group',name:'Test group'}];

const asset=(text,type='text/html')=>({type,body:Buffer.from(text).toString('base64')});
const app=createWorker({publicAccess:true,privateData,assets:{'/index.html':asset('<h1>Public community</h1><script src="/app.js"></script>'),'/app.js':asset('/* client */','text/javascript'),'/assets/references.json':asset('{"confidential":"reference content"}','application/json')},routes:{'/':'/index.html','/events/':'/index.html','/admin/users/':'/index.html','/groups/':'/index.html','/references/':'/index.html'}});
const owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'};
function harness(){const store=setup();return {...store,async request(path,options={},identity={}){const pending=[];const response=await app.fetch(new Request('https://public.example.test'+path,{...options,headers:{...identity,...options.headers}}),store.env,{waitUntil:p=>pending.push(p)});await Promise.all(pending);return response;},close(){store.sqlite.close();}};}
test('Public review serves pages, client assets and read-only events without identity or CSRF credentials',async()=>{
 const h=harness();try{
  for(const path of ['/','/app.js','/events/','/events/AEV00497/'])assert.equal((await h.request(path)).status,200,path);
  const session=await (await h.request('/api/session')).json();assert.equal(session.role,'Visitor');assert.equal(session.authenticated,false);assert.equal(session.csrfToken,undefined);assert.equal(session.isOwner,false);
  assert.equal((await (await h.request('/api/events')).json()).events.length,privateData.eventsSeed.events.length);
  assert.ok((await h.request('/')).headers.get('content-security-policy').includes("object-src 'none'"));
 }finally{h.close();}
});
test('Public reviewers cannot read private resources, write, or impersonate administrators',async()=>{
 const h=harness();try{
  const restricted=['/admin/users/','/api/admin/users','/api/admin/events','/api/admin/content','/api/admin/export','/api/drafts','/api/backups','/api/security','/api/groups','/api/private-feed','/assets/references.json','/references/','/groups/','/front/member/','/?scope=private'];
  for(const path of restricted)assert.equal((await h.request(path)).status,401,path);
  for(const method of ['POST','PUT','DELETE'])for(const path of ['/api/content','/api/admin/users','/api/drafts','/api/site-copy','/api/events'])assert.equal((await h.request(path,{method,body:'{}'})).status,401,method+' '+path);
  const fake={'oai-authenticated-user-id':'stranger','oai-authenticated-user-email':'stranger@example.test'};
  assert.equal((await (await h.request('/api/session',{},fake)).json()).role,'Visitor');
  assert.equal((await h.request('/api/admin/users',{},fake)).status,403);
  assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members').get().n,0);
  assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_drafts').get().n,0);
 }finally{h.close();}
});
test('Public content excludes private posts, drafts and archives while the owner keeps administration',async()=>{
 const h=harness();try{
  for(const [id,visibility,status] of [['public','Public','Published'],['private','Private','Published'],['draft','Public','Draft'],['archived','Public','Archived']]){
   const value={title:id,body:id==='public'?'Approved public text':'Confidential text',visibility,status,group:privateData.groups[0].value};
   const payload=await encrypt(h.env,value,'record:content:'+id);
   h.sqlite.prepare('INSERT INTO auronet_records (id,kind,payload,version,updated_at,updated_by) VALUES (?,?,?,1,1,?)').run(id,'content',payload,'owner-subject');
  }
  const text=await (await h.request('/api/content')).text();assert.ok(!text.includes('Confidential'));assert.deepEqual(JSON.parse(text).posts.map(p=>p.id),['public']);
  const session=await (await h.request('/api/session',{},owner)).json();assert.equal(session.role,'Admin');assert.ok(session.csrfToken);
  assert.equal((await h.request('/api/admin/users',{},owner)).status,200);
  assert.equal((await h.request('/assets/references.json',{},owner)).status,200);
  delete h.env.DATA_ENCRYPTION_KEY;assert.equal((await h.request('/')).status,503);
 }finally{h.close();}
});
