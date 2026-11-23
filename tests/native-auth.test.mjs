import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';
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
  if(action==='accounts:signUp'){if([...accounts.values()].some(a=>a.email===data.email))return failure('EMAIL_EXISTS');const account={localId:'native-'+(++uid),email:data.email,emailVerified:false,displayName:'',validSince:'0'};accounts.set(account.localId,account);passwords.set(account.localId,data.password);return Response.json(credentials(account));}
  if(action==='accounts:signInWithPassword'){const a=[...accounts.values()].find(a=>a.email===data.email);return a&&data.password===passwords.get(a.localId)?Response.json(credentials(a)):failure('INVALID_LOGIN_CREDENTIALS');}
  if(action==='accounts:lookup'){const a=accounts.get(data.idToken?.replace(/^id-/,''));return a?Response.json({users:[a]}):failure('INVALID_ID_TOKEN');}
  if(action==='accounts:update'){if(data.oobCode==='valid-verification-code'){[...accounts.values()].at(-1).emailVerified=true;return Response.json({});}const a=accounts.get(data.idToken?.replace(/^id-/,''));if(!a)return failure('INVALID_OOB_CODE');a.displayName=data.displayName;return Response.json({});}
  if(action==='accounts:sendOobCode')return Response.json({email:data.email||'preview@example.test'});
  if(action==='accounts:resetPassword')return data.oobCode==='valid-reset-code'?Response.json({email:'preview@example.test'}):failure('INVALID_OOB_CODE');
  if(action==='token'){const a=accounts.get(data.refresh_token?.replace(/^refresh-/,''));return a?Response.json({...credentials(a),id_token:'id-'+a.localId,refresh_token:'refresh-'+a.localId,expires_in:'3600',user_id:a.localId,project_id:'preview-auronet'}):failure('INVALID_REFRESH_TOKEN');}
  throw Error('Unexpected test Firebase action '+action);
 };
 return {...store,jar,accounts,requests,async request(path,{method='GET',data,csrf,headers={},identity={}}={}){
  const pending=[];const r=await worker.fetch(new Request(base+path,{method,headers:{cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...identity,...(method==='POST'?{origin:base,'content-type':'application/json','sec-fetch-site':'same-origin','x-csrf-token':csrf||''}:{}),...headers},...(data!==undefined?{body:JSON.stringify(data)}:{})}),store.env,{waitUntil:p=>pending.push(p)});await Promise.all(pending);
  const cookie=r.headers.get('set-cookie');if(cookie){const [name,...value]=cookie.split(';')[0].split('=');jar.set(name,value.join('='));}
  return r;
 },close(){store.sqlite.close();}};
}
async function config(h){const response=await h.request('/api/auth/config');assert.equal(response.status,200);return response.json();}
async function signup(h,email='reviewer@example.test'){const c=await config(h),r=await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{name:'Reviewer',email,password}});assert.equal(r.status,200,await r.clone().text());return c;}
test('Native sign-up uses Firebase, encrypted secure cookies, and no plaintext passwords or tokens in D1',async()=>{
 const h=context();try{await signup(h);const cookie=h.jar.get('__Host-auronet-account');assert.ok(cookie&&!cookie.includes('id-native')&&!cookie.includes('refresh-native'));const session=await (await h.request('/api/session')).json();assert.equal(session.mode,'verify-email');assert.equal(session.role,'Visitor');assert.equal(session.authenticated,true);assert.equal(session.csrfToken,undefined);assert.equal((await h.request('/references/')).status,403);const dump=JSON.stringify(h.sqlite.prepare('SELECT * FROM auronet_settings').all());assert.ok(!dump.includes(password));assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_members').get().n,1);assert.equal(h.sqlite.prepare('SELECT status FROM auronet_members').get().status,'Pending');assert.ok(h.requests.some(r=>r.action==='accounts:sendOobCode'&&r.data.requestType==='VERIFY_EMAIL'));}finally{h.close();}
});
test('Pre-auth CSRF, field allowlists, password length, and rate limits reject hostile sign-up requests',async()=>{
 const h=context();try{const c=await config(h),input={name:'Reviewer',email:'reviewer@example.test',password};assert.equal((await h.request('/api/auth/sign-up',{method:'POST',data:input})).status,403);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:input,headers:{origin:'https://evil.example'}})).status,403);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,role:'Admin'}})).status,400);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,password:'short'}})).status,400);for(let i=0;i<4;i++)assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,email:`reviewer${i}@example.test`}})).status,200);assert.equal((await h.request('/api/auth/sign-up',{method:'POST',csrf:c.csrfToken,data:{...input,email:'burst@example.test'}})).status,429);}finally{h.close();}
});
test('Verification creates only a pending User and public review never grants account or Admin access',async()=>{
 const h=context();try{const c=await signup(h);assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'verifyEmail',code:'valid-verification-code'}})).status,200);let session=await (await h.request('/api/session')).json();assert.equal(session.mode,'pending');const member=h.sqlite.prepare('SELECT * FROM auronet_members').get();assert.equal(member.role,'User');assert.equal(member.status,'Pending');for(const path of ['/api/admin/users','/api/drafts','/references/'])assert.equal((await h.request(path)).status,403,path);h.sqlite.prepare("UPDATE auronet_members SET status='Approved' WHERE id=?").run(member.id);assert.equal((await (await h.request('/api/session')).json()).mode,'pending');h.env.RESIDENT_ACCESS='enabled';session=await (await h.request('/api/session')).json();assert.equal(session.role,'User');assert.ok(session.csrfToken);assert.equal((await h.request('/api/admin/users')).status,403);h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE id=?").run(member.id);assert.equal((await (await h.request('/api/session')).json()).mode,'suspended');assert.equal((await h.request('/api/drafts')).status,403);}finally{h.close();}
});
test('A native owner reuses the pinned owner identity, and sign-out suppresses an old hosting session',async()=>{
 const h=context();try{const identity={'oai-authenticated-user-id':'old-owner-identity','oai-authenticated-user-email':'owner@example.test'};assert.equal((await h.request('/api/session',{identity})).status,200);const c=await signup(h,'owner@example.test');assert.equal((await (await h.request('/api/session')).json()).role,'Visitor');h.accounts.get('native-1').emailVerified=true;let session=await (await h.request('/api/session')).json();assert.equal(session.role,'Admin');assert.equal(session.authProvider,'firebase');const owner=h.sqlite.prepare("SELECT * FROM auronet_members WHERE id='owner'").get();assert.equal(owner.provider_user_id,'old-owner-identity');assert.equal((await h.request('/api/admin/users')).status,200);const response=await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}});assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);session=await (await h.request('/api/session',{identity})).json();assert.equal(session.role,'Visitor');assert.equal((await h.request('/api/admin/users',{identity})).status,403);}finally{h.close();}
});
test('Tampered, disabled, and password-revoked Firebase sessions fail closed',async()=>{
 const h=context();try{await signup(h);const good=h.jar.get('__Host-auronet-account');h.jar.set('__Host-auronet-account',good.slice(0,-4)+'AAAA');assert.equal((await h.request('/api/drafts')).status,401);h.jar.set('__Host-auronet-account',good);h.accounts.get('native-1').disabled=true;assert.equal((await h.request('/api/drafts')).status,401);h.accounts.get('native-1').disabled=false;h.accounts.get('native-1').validSince=String(Math.ceil(Date.now()/1000)+10);assert.equal((await h.request('/api/drafts')).status,401);}finally{h.close();}
});
test('Password recovery is generic, email actions validate codes, and missing Firebase configuration stays unavailable',async()=>{
 const h=context();try{const c=await config(h);const r=await h.request('/api/auth/reset-password',{method:'POST',csrf:c.csrfToken,data:{email:'unknown@example.test'}});assert.equal(r.status,200);assert.match((await r.json()).message,/If an account matches/);assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'invalid-reset-code',password}})).status,400);assert.equal((await h.request('/api/auth/email-action',{method:'POST',csrf:c.csrfToken,data:{mode:'resetPassword',code:'valid-reset-code',password}})).status,200);delete h.env.FIREBASE_API_KEY;const unavailable=await (await h.request('/api/auth/config')).json();assert.equal(unavailable.configured,false);assert.equal((await h.request('/api/auth/sign-in',{method:'POST',csrf:unavailable.csrfToken,data:{email:'unknown@example.test',password}})).status,503);}finally{h.close();}
});

test('Expired native sessions and cross-project refresh responses fail closed',async()=>{
 const h=context();try{await signup(h);const encode=async value=>{const e=JSON.parse(await encrypt(h.env,value,'firebase-session:preview-auronet'));return [e.iv,e.data].map(v=>v.replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.');};const value={uid:'native-1',email:'reviewer@example.test',idToken:'id-native-1',refreshToken:'refresh-native-1',tokenExpiresAt:0,createdAt:Date.now()-9*60*60*1000};h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await h.request('/api/drafts')).status,401);value.createdAt=Date.now();h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await (await h.request('/api/session')).json()).mode,'verify-email');assert.ok(h.requests.some(r=>r.action==='token'));const original=h.env.FIREBASE_FETCH;h.env.FIREBASE_FETCH=async(url,options)=>url.includes('securetoken.googleapis.com')?Response.json({id_token:'id-native-1',refresh_token:'refresh-native-1',expires_in:'3600',user_id:'native-1',project_id:'wrong-project'}):original(url,options);h.jar.set('__Host-auronet-account',await encode(value));assert.equal((await h.request('/api/drafts')).status,401);}finally{h.close();}
});

test('Six letters, six numbers and mixed passwords work for registration, sign-in and reset; five characters remain rejected',async()=>{
 for(const candidate of ['abcdef','123456','abc123']){
  const h=context();try{
   const c=await config(h);assert.equal(c.minimumPasswordLength,6);
   const input={name:'Reviewer',email:'six@example.test',password:candidate};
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
test('A join request creates an account session but gates all community content until verification and approval',async()=>{
 const h=context(privateMemberApp);try{
  assert.equal((await h.request('/')).status,302);
  const c=await signup(h);
  assert.equal((await h.request('/')).status,302);assert.equal((await h.request('/app.js')).status,403);assert.equal((await h.request('/api/events')).status,403);
  const session=await (await h.request('/api/session')).json();assert.equal(session.authenticated,true);assert.equal(session.mode,'verify-email');assert.equal(session.csrfToken,undefined);
  for(const path of ['/api/admin/users','/api/private-feed','/api/drafts','/api/groups','/assets/references.json'])assert.equal((await h.request(path)).status,403,path);
  assert.equal((await h.request('/api/drafts',{method:'POST',data:{title:'Not approved'}})).status,403);
  assert.equal((await h.request('/?scope=private')).status,302);
  assert.equal((await h.request('/api/auth/logout',{method:'POST',csrf:c.csrfToken,data:{}})).status,200);
  assert.equal((await h.request('/')).status,302);assert.equal((await (await h.request('/api/session')).json()).authenticated,false);
 }finally{h.close();}
});
test('Pending members wait for vetting; only approved verified members can enter and suspension revokes access',async()=>{
 const h=context(privateMemberApp);try{
  await signup(h);const account=h.accounts.get('native-1');account.emailVerified=true;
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
