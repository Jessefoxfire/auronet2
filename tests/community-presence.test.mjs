import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const origin='https://community.test',owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member','oai-authenticated-user-email':'member@example.test'};
function harness(){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[]}});return{...h,request(path,{method='GET',data,csrf,who=owner,headers={}}={}){return app.fetch(new Request(origin+path,{method,headers:{...who,...(method==='POST'?{origin,'content-type':'application/json','sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{}),...headers},...(data!==undefined?{body:JSON.stringify(data)}:{})}),h.env,{});},async members(){const admin=await(await this.request('/api/session')).json();h.sqlite.prepare("INSERT INTO auronet_members(id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES ('member','member@example.test','Member','User','Approved','[]',1,1,1)").run();h.env.RESIDENT_ACCESS='enabled';return{admin,person:await(await this.request('/api/session',{who:member})).json()};}};}
test('Online counts deduplicate members across tabs/devices and never expose a member list',async()=>{
 const h=harness();try{const {admin,person}=await h.members();assert.deepEqual(await(await h.request('/api/community-stats')).json(),{totalUsers:2,onlineUsers:0});
  const ping=(csrf,who=owner,agent='phone')=>h.request('/api/community-presence',{method:'POST',csrf,who,data:{},headers:{'user-agent':agent}});
  assert.deepEqual(await(await ping(admin.csrfToken)).json(),{totalUsers:2,onlineUsers:1});assert.deepEqual(await(await ping(admin.csrfToken,owner,'desktop')).json(),{totalUsers:2,onlineUsers:1});assert.deepEqual(await(await ping(person.csrfToken,member)).json(),{totalUsers:2,onlineUsers:2});
  assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'presence:%'").get().n,2);const response=await h.request('/api/community-stats');assert.match(response.headers.get('cache-control'),/no-store/);assert.deepEqual(Object.keys(await response.json()),['totalUsers','onlineUsers']);
 }finally{h.sqlite.close();}
});
test('Old, future, unapproved and nonexistent-member presence cannot inflate Now online',async()=>{
 const h=harness();try{await h.members();const put=(key,value)=>h.sqlite.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?)').run(key,String(value)),now=Date.now();put('presence:owner',now-120001);put('presence:member',now+60000);put('presence:ghost',now);assert.deepEqual(await(await h.request('/api/community-stats')).json(),{totalUsers:2,onlineUsers:0});
  h.sqlite.prepare("UPDATE auronet_settings SET value=? WHERE key='presence:member'").run(String(Date.now()));assert.equal((await(await h.request('/api/community-stats')).json()).onlineUsers,1);h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE id='member'").run();assert.deepEqual(await(await h.request('/api/community-stats')).json(),{totalUsers:1,onlineUsers:0});
 }finally{h.sqlite.close();}
});
test('Presence requires approved access, CSRF, an empty body and is rate limited',async()=>{
 const h=harness();try{const {admin,person}=await h.members();const ping=(extra={})=>h.request('/api/community-presence',{method:'POST',csrf:admin.csrfToken,data:{},...extra});assert.equal((await ping({csrf:''})).status,403);assert.equal((await ping({who:{}})).status,401);assert.equal((await ping({data:{memberId:'member'}})).status,400);assert.equal((await ping({headers:{origin:'https://other.test'}})).status,403);
  for(let i=0;i<6;i++)assert.equal((await ping()).status,200);assert.equal((await ping()).status,429);assert.equal((await h.request('/api/community-presence',{method:'POST',csrf:person.csrfToken,data:{},who:member})).status,200);
 }finally{h.sqlite.close();}
});
