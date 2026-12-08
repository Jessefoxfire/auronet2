import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const application={survey:{q1:1,q2:2,q3:8},community:'Test community',country:'India',communityStatus:'Citizen of the universe'};
const base='https://account.example.test',password='A long preview passphrase 123';
const asset=body=>({type:'text/html',body:Buffer.from(body).toString('base64')});
const app=createWorker({publicAccess:true,assets:{'/index.html':asset('<h1>App</h1>')},routes:{'/':'/index.html','/account/':'/index.html','/admin/users/':'/index.html','/references/':'/index.html'},privateData:{groups:[],groupPosts:[],issues:[],eventsSeed:{events:[]}}});
function context(worker=app){
 const store=setup(),jar=new Map(),accounts=new Map(),passwords=new Map(),requests=[];let uid=0;
 store.env.FIREBASE_API_KEY='preview-api-key-not-a-real-credential';store.env.FIREBASE_PROJECT_ID='preview-auronet';
 store.env.FIREBASE_FETCH=async(url,options)=>{
  const action=new URL(url).pathname.split('/').pop(),data=options.headers['content-type']==='application/json'?JSON.parse(options.body):Object.fromEntries(new URLSearchParams(options.body));requests.push({action,data});
  const failure=code=>new Response(JSON.stringify({error:{message:code}}),{status:400});
  const credentials=account=>({localId:account.localId,idToken:'id-'+account.localId,refreshToken:'refresh-'+account.localId,expiresIn:'3600'});
  if(action==='accounts:signUp'){if([...accounts.values()].some(a=>a.email===data.email))return failure('EMAIL_EXISTS');const account={localId:'native-'+(++uid),email:data.email,emailVerified:data.email==='owner@example.test',displayName:'',validSince:'0'};accounts.set(account.localId,account);passwords.set(account.localId,data.password);return Response.json(credentials(account));}
  if(action==='accounts:signInWithPassword'){const a=[...accounts.values()].find(a=>a.email===data.email);return a&&data.password===passwords.get(a.localId)?Response.json(credentials(a)):failure('INVALID_LOGIN_CREDENTIALS');}
  if(action==='accounts:lookup'){const a=accounts.get(data.idToken?.replace(/^id-/,''));return a?Response.json({users:[a]}):failure('INVALID_ID_TOKEN');}
  if(action==='accounts:update'){if(data.oobCode==='valid-verification-code'){[...accounts.values()].at(-1).emailVerified=true;return Response.json({});}const a=accounts.get(data.idToken?.replace(/^id-/,''));if(!a)return failure('INVALID_OOB_CODE');a.displayName=data.displayName;return Response.json({});}
  if(action==='accounts:delete'){const id=data.idToken?.replace(/^id-/,'');accounts.delete(id);passwords.delete(id);return Response.json({});}
  if(action==='accounts:sendOobCode')return Response.json({email:data.email||'preview@example.test'});
  if(action==='accounts:resetPassword')return data.oobCode==='valid-reset-code'?Response.json({email:'preview@example.test'}):failure('INVALID_OOB_CODE');
  if(action==='token'){const a=accounts.get(data.refresh_token?.replace(/^refresh-/,''));return a?Response.json({...credentials(a),id_token:'id-'+a.localId,refresh_token:'refresh-'+a.localId,expires_in:'3600',user_id:a.localId,project_id:'preview-auronet'}):failure('INVALID_REFRESH_TOKEN');}
  throw Error('Unexpected test Firebase action '+action);
 };
 return {...store,jar,accounts,requests,async request(path,{method='GET',data,csrf,headers={},identity={}}={}){
  const pending=[];const r=await worker.fetch(new Request(base+path,{method,headers:{cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...identity,...(['POST','PUT'].includes(method)?{origin:base,'content-type':'application/json','sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{}),...headers},...(data!==undefined?{body:JSON.stringify(data)}:{})}),store.env,{waitUntil:p=>pending.push(p)});await Promise.all(pending);
  const cookie=r.headers.get('set-cookie');if(cookie){const [name,...value]=cookie.split(';')[0].split('=');jar.set(name,value.join('='));}
  return r;
 },close(){store.sqlite.close();}};
}
async function config(h){const response=await h.request('/api/auth/config');assert.equal(response.status,200);return response.json();}
async function signup(h,email='reviewer@example.test'){const c=await config(h),r=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Reviewer',email,password}});assert.equal(r.status,200,await r.clone().text());return c;}
test('Native sign-up uses Firebase, encrypted secure cookies, and no plaintext passwords or tokens in D1',async()=>{
 const h=context();try{await signup(h);const cookie=h.jar.get('__Host-auronet-account');assert.ok(cookie&&!cookie.includes('id-native')&&!cookie.includes('refresh-native'));const session=await (await h.request('/api/session')).json();assert.equal(session.mode,'pending');assert.equal(session.role,'Visitor');assert.equal(session.authenticated,true);assert.equal(session.csrfToken,undefined);assert.equal((await h.request('/references/')).status,403);const dump=JSON.stringify(h.sqlite.prepare('SELECT * FROM auronet_settings').all());assert.ok(!dump.includes(password));assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members').get().n,1);assert.equal(h.sqlite.prepare('SELECT status FROM auronet_members').get().status,'Pending');assert.ok(!h.requests.some(r=>r.action==='accounts:sendOobCode'));const saved=h.sqlite.prepare('SELECT community,country,community_status FROM auronet_members').get();assert.equal(saved.community,'Test community');assert.equal(saved.country,'India');assert.equal(saved.community_status,'Citizen of the universe');}finally{h.close();}
});
test('Pre-auth CSRF, field allowlists, password length, and rate limits reject hostile sign-up requests',async()=>{
 const h=context();try{const c=await config(h),input={...application,name:'Reviewer',email:'reviewer@example.test',password};assert.equal((await h.request('/api/auth/sign-up',{method:'POST',data:input})).status,403);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:input,headers:{origin:'https://evil.example'}})).status,403);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,role:'Admin'}})).status,400);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,password:'short'}})).status,400);for(let i=0;i<4;i++)assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,email:`reviewer${i}@example.test`}})).status,200);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,email:'burst@example.test'}})).status,429);}finally{h.close();}
});
test('Committee applications create only a pending User; approval opens access without email confirmation',async()=>{
 const h=context();try{await signup(h);let session=await (await h.request('/api/session')).json();assert.equal(session.mode,'pending');const member=h.sqlite.prepare('SELECT * FROM auronet_members').get();assert.equal(member.role,'User');assert.equal(member.status,'Pending');for(const path of ['/api/admin/users','/api/drafts','/references/'])assert.equal((await h.request(path)).status,403,path);h.sqlite.prepare("UPDATE auronet_members SET status='Approved' WHERE id=?").run(member.id);assert.equal((await (await h.request('/api/session')).json()).mode,'pending');h.env.RESIDENT_ACCESS='enabled';session=await (await h.request('/api/session')).json();assert.equal(session.role,'User');assert.ok(session.csrfToken);assert.equal((await h.request('/api/admin/users')).status,403);h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE id=?").run(member.id);assert.equal((await (await h.request('/api/session')).json()).mode,'suspended');assert.equal((await h.request('/api/drafts')).status,403);}finally{h.close();}
});
test('A native owner reuses the pinned owner identity, and sign-out suppresses an old hosting session',async()=>{
 const h=context();try{const identity={'oai-authenticated-user-id':'old-owner-identity','oai-authenticated-user-email':'owner@example.test'};assert.equal((await h.request('/api/session',{identity})).status,200);const c=await signup(h,'owner@example.test');assert.equal((await (await h.request('/api/session')).json()).role,'Admin');let session=await (await h.request('/api/session')).json();assert.equal(session.role,'Admin');assert.equal(session.authProvider,'firebase');const owner=h.sqlite.prepare("SELECT * FROM auronet_members WHERE id='owner'").get();assert.equal(owner.provider_user_id,'old-owner-identity');assert.equal((await h.request('/api/admin/users')).status,200);const response=await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}});assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);session=await (await h.request('/api/session',{identity})).json();assert.equal(session.role,'Visitor');assert.equal((await h.request('/api/admin/users',{identity})).status,403);}finally{h.close();}
});
test('Tampered, disabled, and password-revoked Firebase sessions fail closed',async()=>{
 const h=context();try{await signup(h);const good=h.jar.get('__Host-auronet-account');h.jar.set('__Host-auronet-account',good.slice(0,-4)+'AAAA');assert.equal((await h.request('/api/drafts')).status,401);h.jar.set('__Host-auronet-account',good);h.accounts.get('native-1').disabled=true;assert.equal((await h.request('/api/drafts')).status,401);h.accounts.get('native-1').disabled=false;h.accounts.get('native-1').validSince=String(Math.ceil(Date.now()/1000)+10);assert.equal((await h.request('/api/drafts')).status,401);}finally{h.close();}
});
test('Password recovery is generic, email actions validate codes, and missing Firebase configuration stays unavailable',async()=>{
 const h=context();try{const c=await config(h);const r=await h.request('/api/auth/reset-password',{method:'POST',csrf:c.csrfToken,data:{email:'unknown@example.test'}});assert.equal(r.status,200);assert.match((await r.json()).message,/If an account matches/);assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'invalid-reset-code',password}})).status,400);assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'valid-reset-code',password}})).status,200);delete h.env.FIREBASE_API_KEY;const unavailable=await (await h.request('/api/auth/config')).json();assert.equal(unavailable.configured,false);assert.equal((await h.request('/api/auth/sign-in',{method:'POST',csrf:unavailable.csrfToken,data:{email:'unknown@example.test',password}})).status,503);}finally{h.close();}
});

test('Expired native sessions and cross-project refresh responses fail closed',async()=>{
 const h=context();try{await signup(h);const encode=async value=>{const e=JSON.parse(await encrypt(h.env,value,'firebase-session:preview-auronet'));return [e.iv,e.data].map(v=>v.replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.');};const value={uid:'native-1',email:'reviewer@example.test',idToken:'id-native-1',refreshToken:'refresh-native-1',tokenExpiresAt:0,createdAt:Date.now()-9*60*60*1000};h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await h.request('/api/drafts')).status,401);value.createdAt=Date.now();h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await (await h.request('/api/session')).json()).mode,'pending');assert.ok(h.requests.some(r=>r.action==='token'));const original=h.env.FIREBASE_FETCH;h.env.FIREBASE_FETCH=async(url,options)=>url.includes('securetoken.googleapis.com')?Response.json({id_token:'id-native-1',refresh_token:'refresh-native-1',expires_in:'3600',user_id:'native-1',project_id:'wrong-project'}):original(url,options);h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await h.request('/api/drafts')).status,401);}finally{h.close();}
});

test('Six letters, six numbers and mixed passwords work for registration, sign-in and reset; five characters remain rejected',async()=>{
 for(const candidate of ['abcdef','123456','abc123']){
  const h=context();try{
   const c=await config(h);assert.equal(c.minimumPasswordLength,6);
   const input={...application,name:'Reviewer',email:'six@example.test',password:candidate};
   assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,password:candidate.slice(0,5)}})).status,400);
   assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:input})).status,200);
   assert.equal((await h.request('/api/auth/sign-in',{method:'POST',csrf:c.csrfToken,data:{email:input.email,password:candidate}})).status,200);
   assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'valid-reset-code',password:candidate}})).status,200);
   assert.ok(h.requests.some(r=>r.action==='accounts:resetPassword'&&r.data.newPassword===candidate));
   assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'valid-reset-code',password:candidate.slice(0,5)}})).status,400);
  }finally{h.close();}
 }
});

const privateMemberApp=createWorker({publicAccess:false,assets:{'/index.html':asset('<h1>Member home</h1>'),'/app.js':{type:'text/javascript',body:Buffer.from('/* shared client */').toString('base64')}},routes:{'/':'/index.html','/events/':'/index.html','/references/':'/index.html'},privateData:{groups:[],groupPosts:[],issues:[],eventsSeed:{events:[]}}});
test('A join request creates an account session but gates all community content until committee approval',async()=>{
 const h=context(privateMemberApp);try{
  assert.equal((await h.request('/')).status,302);
  const c=await signup(h);
  assert.equal((await h.request('/')).status,302);assert.equal((await h.request('/app.js')).status,403);assert.equal((await h.request('/api/events')).status,403);
  const session=await (await h.request('/api/session')).json();assert.equal(session.authenticated,true);assert.equal(session.mode,'pending');assert.equal(session.csrfToken,undefined);
  for(const path of ['/api/admin/users','/api/private-feed','/api/drafts','/api/groups','/assets/references.json'])assert.equal((await h.request(path)).status,403,path);
  assert.equal((await h.request('/api/drafts',{method:'POST',data:{title:'Not approved'}})).status,403);
  assert.equal((await h.request('/?scope=private')).status,302);
  assert.equal((await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}})).status,200);
  assert.equal((await h.request('/')).status,302);assert.equal((await (await h.request('/api/session')).json()).authenticated,false);
 }finally{h.close();}
});
test('Pending members wait for vetting; only approved members can enter and suspension revokes access',async()=>{
 const h=context(privateMemberApp);try{
  await signup(h);const account=h.accounts.get('native-1');
  let session=await (await h.request('/api/session')).json();assert.equal(session.mode,'pending');assert.equal((await h.request('/')).status,302);h.env.RESIDENT_ACCESS='enabled';h.sqlite.prepare("UPDATE auronet_members SET status='Approved' WHERE email=?").run('reviewer@example.test');assert.equal((await h.request('/')).status,200);
  h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE email=?").run('reviewer@example.test');
  assert.equal((await h.request('/api/events')).status,403);assert.equal((await h.request('/')).status,302);
  account.emailVerified=false;session=await (await h.request('/api/session')).json();assert.equal(session.mode,'suspended');assert.equal((await h.request('/api/events')).status,403);
  account.disabled=true;assert.equal((await h.request('/api/events')).status,401);
 }finally{h.close();}
});

test('Null and cross-site request origins are still rejected even with a valid CSRF token',async()=>{
 const h=context();try{const c=await config(h);for(const headers of [{origin:'null'},{origin:'https://attacker.example'},{'sec-fetch-site':'cross-site'}])assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{name:'Test',email:'test@example.test',password:'abc123'},headers})).status,403);assert.equal(h.accounts.size,0);}finally{h.close();}
});

test('An unconfirmed email cannot silently claim a pre-created Admin account',async()=>{const h=context(privateMemberApp);try{const identity={'oai-authenticated-user-id':'trusted-owner','oai-authenticated-user-email':'owner@example.test'};const owner=await (await h.request('/api/session',{identity})).json();const added=await h.request('/api/admin/users',{method:'POST',identity,csrf:owner.csrfToken,data:{name:'New admin',email:'reviewer@example.test',role:'Admin',status:'Approved',groups:[],confirmAdmin:true}});assert.equal(added.status,201);h.env.RESIDENT_ACCESS='enabled';await signup(h);const session=await (await h.request('/api/session')).json();assert.equal(session.role,'Visitor');assert.equal(session.mode,'pending');assert.equal((await h.request('/api/admin/users')).status,403);assert.equal(h.sqlite.prepare("SELECT status FROM auronet_members WHERE email='reviewer@example.test'").get().status,'Pending');}finally{h.close();}});
test('Applications require community, country and a recognised community status before contacting Firebase',async()=>{const h=context();try{const c=await config(h);for(const bad of [{community:''},{country:''},{communityStatus:'Admin'}]){const r=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Applicant',email:'applicant@example.test',password,...bad}});assert.equal(r.status,400);}assert.equal(h.accounts.size,0);assert.ok(!h.requests.some(r=>r.action==='accounts:sendOobCode'));}finally{h.close();}});

const creatingAdmin={'oai-authenticated-user-id':'creating-admin','oai-authenticated-user-email':'owner@example.test'};
async function creatingAdminSession(h){h.env.RESIDENT_ACCESS='enabled';return (await h.request('/api/session',{identity:creatingAdmin})).json();}
const managedUser={name:'Amy',email:'amy@example.test',role:'User',status:'Approved',groups:[],password:'A simple shared password'};
test('Admin password reset emails the stored member address without exposing passwords, changing access or replacing the admin session',async()=>{
 const h=context();try{const admin=await creatingAdminSession(h),added=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:managedUser}),member=(await added.json()).member,before=h.sqlite.prepare('SELECT * FROM auronet_members WHERE id=?').get(member.id),cookie=h.jar.get('__Host-auronet-account');
 const response=await h.request('/api/admin/users/'+member.id+'/reset-password',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{version:member.version,confirm:true}});assert.equal(response.status,200,await response.clone().text());const result=await response.json();assert.equal(result.ok,true);assert.match(result.message,/amy@example\.test/);assert.deepEqual(h.requests.filter(r=>r.action==='accounts:sendOobCode').map(r=>r.data),[{requestType:'PASSWORD_RESET',email:managedUser.email}]);assert.equal(h.requests.filter(r=>r.action==='accounts:resetPassword').length,0);assert.equal(h.jar.get('__Host-auronet-account'),cookie);assert.deepEqual(h.sqlite.prepare('SELECT * FROM auronet_members WHERE id=?').get(member.id),before);assert.ok(!JSON.stringify(result).includes(managedUser.password));
 for(const table of ['auronet_settings','auronet_members','auronet_audit'])assert.ok(!JSON.stringify(h.sqlite.prepare('SELECT * FROM '+table).all()).includes(managedUser.password));
 }finally{h.close();}
});
test('Admin reset requires CSRF, confirmation and current member version, ignores client email overrides and limits repeated sends',async()=>{
 const h=context();try{const admin=await creatingAdminSession(h),added=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:managedUser}),member=(await added.json()).member,path='/api/admin/users/'+member.id+'/reset-password',data={version:member.version,confirm:true};
 assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,data})).status,403);
 assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...data,confirm:false}})).status,400);
 assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...data,version:0}})).status,409);
 assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...data,email:'other@example.test'}})).status,400);
 assert.equal(h.requests.filter(r=>r.action==='accounts:sendOobCode').length,0);
 for(let i=0;i<3;i++)assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data})).status,200);
 assert.equal((await h.request(path,{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data})).status,429);assert.equal(h.requests.filter(r=>r.action==='accounts:sendOobCode').length,3);
 const cfg=await config(h);assert.equal((await h.request('/api/auth/sign-in',{method:'POST',csrf:cfg.csrfToken,data:{email:managedUser.email,password:managedUser.password}})).status,200);const session=await(await h.request('/api/session')).json();assert.equal((await h.request(path,{method:'POST',csrf:session.csrfToken,data})).status,403);assert.equal(h.requests.filter(r=>r.action==='accounts:sendOobCode').length,3);
 }finally{h.close();}
});
test('Admin creates an approved login without switching their session; the person signs in directly and passwords stay out of storage',async()=>{
 const h=context();try{
  const admin=await creatingAdminSession(h),before=h.jar.get('__Host-auronet-account');
  let response=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:managedUser});assert.equal(response.status,201,await response.clone().text());
  const saved=await response.json();assert.equal(saved.loginCreated,true);assert.equal(saved.member.loginReady,true);assert.equal(saved.member.status,'Approved');assert.equal(h.jar.get('__Host-auronet-account'),before);assert.ok(!JSON.stringify(saved).includes(managedUser.password));
  for(const table of ['auronet_settings','auronet_members','auronet_audit'])assert.ok(!JSON.stringify(h.sqlite.prepare('SELECT * FROM '+table).all()).includes(managedUser.password));
  assert.ok(!JSON.stringify([...h.objects.values()]).includes(managedUser.password));
  const cfg=await config(h);response=await h.request('/api/auth/sign-in',{method:'POST',csrf:cfg.csrfToken,data:{email:managedUser.email,password:managedUser.password}});assert.equal(response.status,200);
  const session=await (await h.request('/api/session')).json();assert.equal(session.role,'User');assert.equal(session.authenticated,true);assert.notEqual(session.mode,'pending');
  const count=h.requests.filter(r=>r.action==='accounts:signUp').length;
  assert.equal((await h.request('/api/admin/users',{method:'POST',csrf:session.csrfToken,data:{...managedUser,email:'forbidden@example.test'}})).status,403);assert.equal(h.requests.filter(r=>r.action==='accounts:signUp').length,count);
 }finally{h.close();}
});
test('An existing manually added member gets a login on the same record, without an application or approval email',async()=>{
 const h=context();try{
  const admin=await creatingAdminSession(h),legacy={...managedUser,status:'Pending'};delete legacy.password;
  const added=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:legacy});assert.equal(added.status,201);const before=(await added.json()).member;assert.equal(before.loginReady,false);
  const response=await h.request('/api/admin/users/'+before.id,{method:'PUT',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,version:before.version}});assert.equal(response.status,200,await response.clone().text());const saved=await response.json();assert.equal(saved.member.id,before.id);assert.equal(saved.member.version,before.version+1);assert.equal(saved.member.loginReady,true);assert.equal(saved.emailNotification,undefined);
  assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'mail:%' AND key NOT LIKE 'mail:joined:%'").get().n,0);assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'mail:joined:%'").get().n,1);
  const duplicate=await h.request('/api/admin/users/'+before.id,{method:'PUT',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,version:saved.member.version}});assert.equal(duplicate.status,409);assert.equal(h.accounts.size,1);
  const cfg=await config(h);assert.equal((await h.request('/api/auth/sign-in',{method:'POST',csrf:cfg.csrfToken,data:{email:managedUser.email,password:managedUser.password}})).status,200);assert.equal((await (await h.request('/api/session')).json()).role,'User');
 }finally{h.close();}
});
test('Creating passwords requires admin CSRF and valid grants, and never overwrites an existing Firebase account',async()=>{
 const h=context();try{
  const admin=await creatingAdminSession(h);
  assert.equal((await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,data:managedUser})).status,403);
  assert.equal((await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,role:'Admin'}})).status,403);
  assert.equal((await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,password:'short'}})).status,400);
  assert.equal((await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,status:'Pending'}})).status,400);
  assert.equal(h.accounts.size,0);
  h.accounts.set('existing-external',{localId:'existing-external',email:managedUser.email,emailVerified:false});
  const response=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:managedUser});assert.equal(response.status,409);assert.equal(h.accounts.size,1);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members WHERE email=?').get(managedUser.email).n,0);
 }finally{h.close();}
});
test('A failed membership write rolls back the newly created Firebase login',async()=>{
 const h=context();try{
  const admin=await creatingAdminSession(h),batch=h.env.DB.batch;h.env.DB.batch=async()=>{throw Error('Simulated database failure');};
  const response=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:managedUser});assert.equal(response.status,503);assert.equal(h.accounts.size,0);assert.ok(h.requests.some(r=>r.action==='accounts:delete'));assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members WHERE email=?').get(managedUser.email).n,0);h.env.DB.batch=batch;
 }finally{h.close();}
});
test('Admin can opt in to a branded welcome with a sign-in link without emailing or storing the password',async()=>{
 const h=context();try{const admin=await creatingAdminSession(h),sent=[];Object.assign(h.env,{RESEND_API_KEY:'re_fake_test_only_key',NOTIFICATION_FROM_EMAIL:'notifications@miraculousmedia.org',APPLICATION_NOTIFY_EMAIL:'private-owner@example.test',NOTIFICATION_REPLY_TO_EMAIL:'reply@example.test',EMAIL_FETCH:async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'welcome-accepted'});}});
 const r=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,sendWelcome:true}});assert.equal(r.status,201,await r.clone().text());const saved=await r.json();assert.equal(saved.loginCreated,true);assert.equal(saved.welcomeEmailRequested,true);assert.equal(saved.emailNotification.state,'Sent');assert.equal(sent.length,2);assert.deepEqual(sent[1].to,[managedUser.email]);assert.match(sent[1].subject,/Welcome/);assert.match(sent[1].html,/Your account is ready/);assert.match(sent[1].html,/auronet2-private.vercel.app\/sign-in\//);assert.ok(sent[1].html.includes(managedUser.email));assert.match(sent[1].text,/password separately/);assert.ok(!JSON.stringify(sent).includes(managedUser.password));assert.ok(!JSON.stringify(sent[1]).includes(h.env.APPLICATION_NOTIFY_EMAIL));
 for(const table of ['auronet_settings','auronet_members','auronet_audit'])assert.ok(!JSON.stringify(h.sqlite.prepare('SELECT * FROM '+table).all()).includes(managedUser.password));
 const withoutPassword={...managedUser};delete withoutPassword.password;const updated=await h.request('/api/admin/users/'+saved.member.id,{method:'PUT',identity:creatingAdmin,csrf:admin.csrfToken,data:{...withoutPassword,version:saved.member.version,sendWelcome:false}});assert.equal(updated.status,200);assert.equal(sent.length,2);
 }finally{h.close();}
});
test('Welcome requests require an approved sign-in account before changing membership; failed email delivery keeps the login',async()=>{
 const h=context();try{const admin=await creatingAdminSession(h),withoutPassword={...managedUser};delete withoutPassword.password;
 for(const data of [{...withoutPassword,sendWelcome:true},{...managedUser,status:'Suspended',sendWelcome:true},{...managedUser,sendWelcome:'yes'}])assert.equal((await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data})).status,400);assert.equal(h.accounts.size,0);
 Object.assign(h.env,{RESEND_API_KEY:'re_fake_test_only_key',NOTIFICATION_FROM_EMAIL:'notifications@miraculousmedia.org',APPLICATION_NOTIFY_EMAIL:'owner@example.test',EMAIL_FETCH:async()=>Response.json({error:'unavailable'},{status:503})});
 const r=await h.request('/api/admin/users',{method:'POST',identity:creatingAdmin,csrf:admin.csrfToken,data:{...managedUser,sendWelcome:true}});assert.equal(r.status,201);const saved=await r.json();assert.equal(saved.member.loginReady,true);assert.equal(saved.emailNotification.state,'Queued');assert.equal(h.accounts.size,1);assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'mail:welcome:%'").get().n,1);
 const denied=await h.request('/api/admin/users/'+saved.member.id,{method:'PUT',csrf:admin.csrfToken,data:{...withoutPassword,sendWelcome:true,version:saved.member.version}});assert.equal(denied.status,401);
 }finally{h.close();}
});
async function sessionCookie(h,value){const e=JSON.parse(await encrypt(h.env,value,'firebase-session:preview-auronet'));return [e.iv,e.data].map(v=>v.replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.');}
async function openSessionCookie(h){const [iv,data]=h.jar.get('__Host-auronet-account').split('.').map(v=>Buffer.from(v,'base64url').toString('base64'));return decrypt(h.env,JSON.stringify({v:1,iv,data}),'firebase-session:preview-auronet');}
test('Token renewal preserves the original sign-in time and Strict cookie protection while idle expiry is enforced separately',async()=>{const h=context();try{await signup(h);const createdAt=Date.now()-60*60*1000;h.jar.set('__Host-auronet-account',await sessionCookie(h,{uid:'native-1',email:'reviewer@example.test',idToken:'id-native-1',refreshToken:'refresh-native-1',tokenExpiresAt:0,createdAt}));const r=await h.request('/api/session');assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);const age=Number(r.headers.get('set-cookie').match(/Max-Age=(\d+)/)[1]);assert.equal(age,8*60*60);assert.equal((await openSessionCookie(h)).createdAt,createdAt);h.accounts.get('native-1').validSince=String(Math.floor(Date.now()/1000));assert.equal((await h.request('/api/drafts')).status,401);
 }finally{h.close();}});
test('An unexpectedly expired ID token refreshes once; temporary provider throttling preserves the browser login',async()=>{const h=context();try{await signup(h);const original=h.env.FIREBASE_FETCH;let expired=true;h.env.FIREBASE_FETCH=async(url,options)=>{if(url.includes('accounts:lookup')&&expired){expired=false;return Response.json({error:{message:'TOKEN_EXPIRED'}},{status:400});}return original(url,options);};let r=await h.request('/api/session');assert.equal(r.status,200);assert.ok(h.requests.some(r=>r.action==='token'));const cookie=h.jar.get('__Host-auronet-account');h.env.FIREBASE_FETCH=async()=>Response.json({error:{message:'TOO_MANY_ATTEMPTS_TRY_LATER'}},{status:429});r=await h.request('/api/session');assert.equal(r.status,503);assert.equal(h.jar.get('__Host-auronet-account'),cookie);h.env.FIREBASE_FETCH=original;assert.equal((await h.request('/api/session')).status,200);
 }finally{h.close();}});
test('Firebase numeric project responses renew valid tokens and reject a different project, issuer, account or expired token',async()=>{for(const bad of [null,{aud:'wrong-project'},{iss:'https://securetoken.google.com/wrong-project'},{sub:'other-user'},{exp:1}]){const h=context();try{await signup(h);const saved={uid:'native-1',email:'reviewer@example.test',idToken:'id-native-1',refreshToken:'refresh-native-1',tokenExpiresAt:0,createdAt:Date.now()};h.jar.set('__Host-auronet-account',await sessionCookie(h,saved));const payload={aud:'preview-auronet',iss:'https://securetoken.google.com/preview-auronet',sub:'native-1',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,...bad},jwt=[{alg:'RS256',typ:'JWT'},payload].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.test-signature',original=h.env.FIREBASE_FETCH;
 h.env.FIREBASE_FETCH=async(url,options)=>url.includes('securetoken.googleapis.com')?Response.json({id_token:jwt,refresh_token:'refresh-native-1',expires_in:'3600',user_id:'native-1',project_id:'123456789012'}):url.includes('accounts:lookup')&&JSON.parse(options.body).idToken===jwt?Response.json({users:[h.accounts.get('native-1')]}):original(url,options);
 const r=await h.request('/api/session');if(bad){assert.notEqual((await r.json()).authenticated,true);}else{assert.equal(r.status,200);assert.equal((await r.json()).authenticated,true);assert.ok(r.headers.get('set-cookie'));}
 }finally{h.close();}}});
test('A native session expires after one hour of inactivity, with a specific timeout reason and no passive renewal',async()=>{const h=context();try{await signup(h);const saved=await openSessionCookie(h),key='idle-session:'+saved.idleSid;let state=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);state.lastActiveAt=Date.now()-59*60000;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);const active=await h.request('/api/session');assert.equal(active.status,200);assert.equal((await active.json()).idleTimeoutMs,3600000);assert.equal(JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value).lastActiveAt,state.lastActiveAt);state.lastActiveAt=Date.now()-3600001;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);const r=await h.request('/api/drafts');assert.equal(r.status,401);assert.equal((await r.json()).code,'SESSION_IDLE_TIMEOUT');assert.equal((await (await h.request('/api/session')).json()).idleTimedOut,true);
 }finally{h.close();}});
test('Genuine activity renews the shared session, keeps active people signed in beyond eight hours, and cannot revive an expired session',async()=>{const h=context();try{await signup(h);let saved=await openSessionCookie(h);const key='idle-session:'+saved.idleSid;const before=h.jar.get('__Host-auronet-account');const state=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);state.lastActiveAt=Date.now()-59*60000;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);const c=await config(h);let r=await h.request('/api/auth/activity',{method:'POST',csrf:c.csrfToken,data:{active:true}});assert.equal(r.status,200,await r.clone().text());const renewed=await r.json();assert.ok(renewed.idleExpiresAt>Date.now()+3590000);assert.match(r.headers.get('set-cookie'),/SameSite=Strict/);h.jar.set('__Host-auronet-account',before);assert.equal((await (await h.request('/api/session')).json()).idleExpiresAt,renewed.idleExpiresAt);saved.createdAt=Date.now()-12*60*60*1000;saved.tokenExpiresAt=0;h.jar.set('__Host-auronet-account',await sessionCookie(h,saved));assert.equal((await h.request('/api/session')).status,200);assert.equal((await openSessionCookie(h)).createdAt,saved.createdAt);
 state.lastActiveAt=Date.now()-3600001;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);r=await h.request('/api/auth/activity',{method:'POST',csrf:c.csrfToken,data:{active:true}});assert.equal(r.status,401);assert.equal((await r.json()).code,'SESSION_IDLE_TIMEOUT');assert.equal(JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value).lastActiveAt,state.lastActiveAt);
 }finally{h.close();}});
test('Activity updates require CSRF and exact fields; logout invalidates even an older copy of the session cookie',async()=>{const h=context();try{await signup(h);const saved=await openSessionCookie(h),before=h.jar.get('__Host-auronet-account'),key='idle-session:'+saved.idleSid,c=await config(h);assert.equal((await h.request('/api/auth/activity',{method:'POST',data:{active:true}})).status,403);assert.equal((await h.request('/api/auth/activity',{method:'POST',csrf:c.csrfToken,data:{active:true,lastActiveAt:Date.now()+99999999}})).status,400);assert.equal((await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}})).status,200);assert.equal(JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value).revoked,true);h.jar.set('__Host-auronet-account',before);assert.equal((await h.request('/api/drafts')).status,401);
 }finally{h.close();}});

test('Idle expiry on a protected page redirects to sign-in with the security-toast reason',async()=>{const h=context(privateMemberApp);try{await signup(h);const saved=await openSessionCookie(h),key='idle-session:'+saved.idleSid,state=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);state.lastActiveAt=Date.now()-3600001;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);const r=await h.request('/');assert.equal(r.status,302);assert.match(r.headers.get('location'),/reason=idle/);}finally{h.close();}});

test('Replaying a pre-update cookie cannot reset idle expiry or revive a signed-out session',async()=>{const h=context();try{await signup(h);const saved=await openSessionCookie(h);delete saved.idleSid;const legacy=await sessionCookie(h,saved);h.jar.set('__Host-auronet-account',legacy);await h.request('/api/session');const first=await openSessionCookie(h),key='idle-session:'+first.idleSid;h.jar.set('__Host-auronet-account',legacy);await h.request('/api/session');assert.equal((await openSessionCookie(h)).idleSid,first.idleSid);let state=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);state.lastActiveAt=Date.now()-3600001;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);h.jar.set('__Host-auronet-account',legacy);assert.equal((await h.request('/api/drafts')).status,401);const c=await config(h);await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}});h.jar.set('__Host-auronet-account',legacy);assert.equal((await h.request('/api/drafts')).status,401);}finally{h.close();}});

test('The instant-join link approves a new User and emails both the owner and new member',async()=>{
 const token='a'.repeat(43),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(byte=>byte.toString(16).padStart(2,'0')).join(''),worker=createWorker({assets:{'/index.html':asset('<h1>Community</h1>')},routes:{'/':'/index.html'},privateData:{groups:[],eventsSeed:{events:[]},instantJoin:{enabled:true,tokenHash:hash}}}),h=context(worker);
 try{const sent=[];Object.assign(h.env,{RESIDENT_ACCESS:'enabled',RESEND_API_KEY:'re_fake_test_only_key',NOTIFICATION_FROM_EMAIL:'notifications@miraculousmedia.org',APPLICATION_NOTIFY_EMAIL:'private-owner@example.test',EMAIL_FETCH:async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'accepted-'+sent.length});}});
  let c=await config(h),response=await h.request('/api/auth/invite-info',{method:'POST',csrf:c.csrfToken,data:{token}});assert.equal(response.status,200);
  response=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Instant member',email:'instant@example.test',password,inviteToken:token}});assert.equal(response.status,200,await response.clone().text());const result=await response.json();assert.equal(result.instantApproved,true);assert.equal(result.applicationSubmitted,false);
  const member=h.sqlite.prepare('SELECT * FROM auronet_members WHERE email=?').get('instant@example.test');assert.equal(member.status,'Approved');assert.equal(member.role,'User');assert.equal(member.is_moderator,0);assert.equal((await(await h.request('/api/session')).json()).role,'User');assert.equal((await h.request('/')).status,200);
  assert.equal(sent.length,2);assert.deepEqual(sent[0].to,[h.env.APPLICATION_NOTIFY_EMAIL]);assert.match(sent[0].subject,/new member/);assert.deepEqual(sent[1].to,['instant@example.test']);assert.match(sent[1].subject,/approved/);assert.ok(!JSON.stringify(sent).includes(password));assert.ok(!JSON.stringify(h.sqlite.prepare('SELECT * FROM auronet_settings').all()).includes(token));
 }finally{h.close();}
});
test('Additional instant invitations preserve the original link and skip the survey only for registered tokens',async()=>{
 const tokens=['a'.repeat(43),'b'.repeat(43)],hashes=await Promise.all(tokens.map(async token=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(byte=>byte.toString(16).padStart(2,'0')).join('')));
 for(const enabled of [true,false]){const worker=createWorker({assets:{},routes:{},privateData:{groups:[],instantJoin:{enabled,tokenHash:hashes[0],tokenHashes:[hashes[1]]}}}),h=context(worker);try{
  const c=await config(h);
  for(const [index,token] of [...tokens,'c'.repeat(43)].entries()){
   const valid=enabled&&index<2,response=await h.request('/api/auth/invite-info',{method:'POST',csrf:c.csrfToken,data:{token}});assert.equal(response.status,valid?200:400);
   const {survey,...details}=application,email='invite-'+index+'@example.test';
   const joined=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...details,name:'Invited member',email,password,inviteToken:token}});assert.equal(joined.status,valid?200:400,await joined.clone().text());
   const member=h.sqlite.prepare('SELECT role,status FROM auronet_members WHERE email=?').get(email);
   if(valid){assert.equal((await joined.json()).instantApproved,true);assert.equal(member.role,'User');assert.equal(member.status,'Approved');}else assert.equal(member,undefined);
  }
  assert.equal(h.accounts.size,enabled?2:0);
 }finally{h.close();}}
});
test('Instant join rejects invalid, disabled and reserved identities before creating provider accounts',async()=>{
 const token='a'.repeat(43),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
 for(const enabled of [false,true]){const worker=createWorker({assets:{},routes:{},privateData:{groups:[],instantJoin:{enabled,tokenHash:hash}}}),h=context(worker);try{
  const c=await config(h);for(const inviteToken of [enabled?'b'.repeat(43):token,'invalid']){const response=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Test',email:'new@example.test',password,inviteToken}});assert.equal(response.status,400);assert.equal(h.accounts.size,0);}
  if(enabled){h.sqlite.prepare("INSERT INTO auronet_members (id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES ('reserved','reserved@example.test','Reserved','Admin','Approved','[]',1,?,?)").run(Date.now(),Date.now());for(const email of ['owner@example.test','reserved@example.test']){const response=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Imposter',email,password,inviteToken:token}});assert.equal(response.status,409);assert.equal(h.accounts.size,0);}}
 }finally{h.close();}}
});
test('Explicit logout blocks automatic sign-in while idle logout allows a fresh sign-in on return',async()=>{
 const h=context();try{await signup(h);let c=await config(h);assert.equal(c.automaticSignInAllowed,true);let response=await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{reason:'idle'}});assert.equal(response.status,200);assert.equal(h.jar.get('__Host-auronet-account'),'idle-signed-out');assert.equal((await config(h)).automaticSignInAllowed,true);assert.equal((await(await h.request('/api/session')).json()).authenticated,false);
 c=await config(h);response=await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}});assert.equal(response.status,200);assert.equal((await config(h)).automaticSignInAllowed,false);
 }finally{h.close();}
});

test('Both survey routes remain pending, are encrypted, and appear only in review and admin results',async()=>{
 const h=context();try{let c=await config(h);const full={q1:6,q2:5,q3:7,statement:Array(300).fill('community').join(' '),followups:Array(12).fill('I would listen carefully and explain my reasoning.')};
 for(const [index,survey] of [{q1:1,q2:2,q3:10},full].entries()){const r=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Survey applicant '+index,email:'survey'+index+'@example.test',password,survey}});assert.equal(r.status,200,await r.clone().text());c=await config(h);}
 assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_members WHERE status='Pending'").get().n,2);const rows=h.sqlite.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'join-survey:%'").all();assert.equal(rows.length,2);assert.ok(!JSON.stringify(rows).includes('listen carefully'));assert.ok(!JSON.stringify(rows).includes(full.statement));
 assert.equal((await h.request('/api/admin/survey-results')).status,403);const identity={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},headers={cookie:''};let r=await h.request('/api/admin/survey-results',{headers,identity});assert.equal(r.status,200);const report=await r.json();assert.equal(report.total,2);assert.equal(report.questions[0].counts[0],1);assert.equal(report.questions[0].counts[5],1);assert.equal(report.submissions.find(s=>s.survey.followupRequired).survey.followups.length,12);
 r=await h.request('/api/moderation/applications',{headers,identity});const applications=(await r.json()).applications;assert.equal(applications.filter(a=>a.survey).length,2);assert.equal(applications.find(a=>a.survey?.followupRequired).survey.wordCount,300);
 const publicConfig=await(await h.request('/api/auth/join-survey')).json();assert.match(publicConfig.introduction,/participation in this short survey/);assert.equal(publicConfig.questions.length,3);assert.equal(publicConfig.followups.length,12);assert.ok(!JSON.stringify(publicConfig).includes('Survey applicant'));
 }finally{h.close();}
});
test('Survey requirements cannot be bypassed before account creation and instant joining remains separate',async()=>{
 const h=context();try{const c=await config(h),input={...application,name:'Applicant',email:'invalid-survey@example.test',password};for(const survey of [undefined,{q1:1,q2:2,q3:11},{q1:2,q2:2,q3:8},{q1:2,q2:2,q3:8,statement:Array(299).fill('word').join(' '),followups:Array(12).fill('Thoughtful answer.')},{q1:1,q2:2,q3:8,skipFollowup:true}]){const r=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,survey}});assert.equal(r.status,400,await r.clone().text());}assert.equal(h.accounts.size,0);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members').get().n,0);
 }finally{h.close();}
});

test('The online-count heartbeat does not renew the one-hour authentication idle clock',async()=>{
 const h=context();try{await signup(h);h.env.RESIDENT_ACCESS='enabled';h.sqlite.prepare("UPDATE auronet_members SET status='Approved'").run();const session=await(await h.request('/api/session')).json(),saved=await openSessionCookie(h),key='idle-session:'+saved.idleSid,state=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);state.lastActiveAt=Date.now()-10000;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);
  const ping=await h.request('/api/community-presence',{method:'POST',csrf:session.csrfToken,data:{}});assert.equal(ping.status,200,await ping.clone().text());assert.equal((await ping.json()).onlineUsers,1);assert.equal(JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value).lastActiveAt,state.lastActiveAt);
  state.lastActiveAt=Date.now()-3600001;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(state),key);assert.equal((await h.request('/api/community-presence',{method:'POST',csrf:session.csrfToken,data:{}})).status,401);
 }finally{h.close();}
});
test('Pinned native accounts skip repeat binding writes but still check Firebase and fresh member status',async()=>{
 const h=context();try{await signup(h);const account=h.accounts.get('native-1');account.emailVerified=true;h.env.RESIDENT_ACCESS='enabled';h.sqlite.prepare("UPDATE auronet_members SET status='Approved'").run();await h.request('/api/session');const statements=[],prepare=h.env.DB.prepare.bind(h.env.DB);h.env.DB.prepare=sql=>{statements.push(sql);return prepare(sql);};let calls=h.requests.filter(r=>r.action==='accounts:lookup').length;
  assert.equal((await(await h.request('/api/session')).json()).role,'User');assert.ok(h.requests.filter(r=>r.action==='accounts:lookup').length>calls);assert.ok(!statements.some(sql=>sql.startsWith('UPDATE auronet_members SET email_verified')||sql.startsWith('INSERT OR IGNORE INTO auronet_settings')));
  h.sqlite.prepare("UPDATE auronet_members SET status='Suspended'").run();assert.equal((await(await h.request('/api/session')).json()).mode,'suspended');account.disabled=true;assert.equal((await h.request('/api/drafts')).status,401);
 }finally{h.close();}
});

test('Registration contact details are optional, encrypted, and hidden until approval',async()=>{
 const h=context(privateMemberApp);try{
 const c=await config(h);
 const join=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...application,name:'Member',email:'contact@example.test',password,contact:{share:true,whatsapp:'+1 202 555 0123',telegram:'example_contact'}}});
 assert.equal(join.status,200,await join.clone().text());
 assert.equal((await h.request('/api/profile/contact')).status,403);
 const result=h.sqlite.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'member-contact:%'").get();
 assert.ok(result);assert.doesNotMatch(result.value,/12025550123|example_contact/);
 assert.ok(h.requests.every(call=>!JSON.stringify(call).includes('example_contact')));
 h.sqlite.prepare("UPDATE auronet_members SET status='Approved' WHERE email='contact@example.test'").run();h.env.RESIDENT_ACCESS='enabled';
 const p=await h.request('/api/profile/contact');assert.equal(p.status,200);assert.equal((await p.json()).contact.telegram,'example_contact');
 }finally{h.close();}
});
