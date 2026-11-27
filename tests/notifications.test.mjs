import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNotifications,approvalEmailHtml} from '../server/notifications.js';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const from='notifications@miraculousmedia.org',alertTo='jesse@miraculousmedia.org',replyTo='imajlskp@gmail.com',owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},origin='https://community.test';
const mail=createNotifications({encrypt,decrypt});
const member={id:'11111111-1111-4111-8111-111111111111',name:'New applicant',email:'applicant@example.test',version:2,community:'Auroville',country:'India',community_status:'Aurovilian'};
function config(env){env.RESEND_API_KEY='re_test_only_not_a_real_key';env.NOTIFICATION_FROM_EMAIL=from;env.APPLICATION_NOTIFY_EMAIL=alertTo;env.NOTIFICATION_REPLY_TO_EMAIL=replyTo;}
test('Background outbox dispatch has a shared throttle, sends only due mail, and cannot duplicate concurrent work',async()=>{
 const h=setup();try{
  await mail.notify(h.env,'received',member);await mail.notify(h.env,'received',{...member,id:'second-applicant'});
  config(h.env);let calls=0;h.env.EMAIL_FETCH=async()=>{calls++;return Response.json({id:'delivered-'+calls});};
  await Promise.all([mail.pump(h.env),mail.pump(h.env)]);assert.equal(calls,2);assert.equal((await mail.status(h.env)).pending,0);
  await mail.notify(h.env,'received',{...member,id:'third-applicant'});assert.equal(calls,3);await mail.pump(h.env);assert.equal(calls,3);
  h.sqlite.prepare("UPDATE auronet_settings SET value='0' WHERE key='notification-dispatch-after'").run();
  const key='mail:received:third-applicant:application',row=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);row.state='Queued';row.nextAt=Date.now()+60000;h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify(row),key);
  await mail.pump(h.env);assert.equal(calls,3);assert.equal((await mail.status(h.env)).pending,1);
 }finally{h.sqlite.close();}
});
test('Durable encrypted notifications use the chosen sender and recipients and prevent duplicate delivery',async()=>{
 const h=setup();try{config(h.env);const sent=[];h.env.EMAIL_FETCH=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');sent.push({body:JSON.parse(options.body),key:options.headers['Idempotency-Key']});return Response.json({id:'provider-id-'+sent.length});};
 assert.equal((await mail.notify(h.env,'received',member)).state,'Sent');assert.equal((await mail.notify(h.env,'received',member)).state,'Unchanged');assert.equal(sent.length,1);assert.equal(sent[0].body.from,'Auronet2 <'+from+'>');assert.deepEqual(sent[0].body.to,[alertTo]);assert.match(sent[0].body.text,/Review the application: https:\/\/auronet2-private.vercel.app\/moderation\//);assert.equal(sent[0].body.reply_to,member.email);
 const stored=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'mail:%'").get().value;assert.ok(!stored.includes(member.email));assert.ok(!stored.includes(member.name));
 }finally{h.sqlite.close();}
});
test('Missing configuration and provider failures keep notifications retryable without reporting success',async()=>{
 const h=setup();try{assert.equal((await mail.notify(h.env,'received',member)).state,'Needs setup');assert.equal((await mail.status(h.env)).pending,1);config(h.env);let fail=true,calls=0;h.env.EMAIL_FETCH=async()=>{calls++;return fail?Response.json({error:'private provider details'},{status:503}):Response.json({id:'accepted-on-retry'});};assert.equal((await mail.retry(h.env)).sent,0);assert.equal((await mail.status(h.env)).pending,1);fail=false;assert.equal((await mail.retry(h.env)).sent,1);assert.equal((await mail.retry(h.env)).sent,0);assert.equal(calls,2);assert.equal((await mail.status(h.env)).pending,0);
 }finally{h.sqlite.close();}
});
test('Concurrent delivery claims send once, and queued approval mail is cancelled after suspension',async()=>{
 const h=setup();try{config(h.env);let calls=0;h.env.EMAIL_FETCH=async()=>{calls++;return Response.json({id:'accepted'});};await Promise.all([mail.notify(h.env,'received',member),mail.notify(h.env,'received',member)]);assert.equal(calls,1);assert.equal((await mail.notify(h.env,'approved',member)).state,'Cancelled');assert.equal(calls,1);
 }finally{h.sqlite.close();}
});
test('Registration notifies the owner and successful approval notifies the applicant, without leaking private notes',async()=>{
 const h=setup();try{config(h.env);h.env.RESIDENT_ACCESS='enabled';h.env.FIREBASE_PROJECT_ID='auronet-test';h.env.FIREBASE_API_KEY='test-key-that-is-long-enough';const sent=[];let name='New applicant';h.env.EMAIL_FETCH=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'email-'+sent.length});};h.env.FIREBASE_FETCH=async(url,options)=>{if(url.includes('accounts:signUp'))return Response.json({localId:'applicant-uid',idToken:'id-token',refreshToken:'refresh-token',expiresIn:'3600'});if(url.includes('accounts:update')){name=JSON.parse(options.body).displayName;return Response.json({});}if(url.includes('accounts:lookup'))return Response.json({users:[{localId:'applicant-uid',email:member.email,displayName:name,emailVerified:false,validSince:'0'}]});throw Error('Unexpected provider request');};
 const app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}});async function request(path,{method='GET',body,cookie,csrf}={},identity=owner){const pending=[];const r=await app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':csrf||''}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})}),h.env,{waitUntil:p=>pending.push(p)});await Promise.all(pending);return r;}
 const admin=await (await request('/api/session')).json(),auth=await request('/api/auth/config',{},{}),authCookie=auth.headers.get('set-cookie').split(';')[0],cfg=await auth.json();const registration=await request('/api/auth/sign-up',{method:'POST',csrf:cfg.csrfToken,cookie:authCookie,body:{name:member.name,email:member.email,password:'abcdef',community:'Auroville',country:'India',communityStatus:'Aurovilian',survey:{q1:1,q2:2,q3:8},notifications:{phone:'+919876543210',whatsappConsent:true}}},{});assert.equal(registration.status,200,await registration.clone().text());assert.equal(sent.length,1);assert.deepEqual(sent[0].to,[alertTo]);const application=h.sqlite.prepare('SELECT * FROM auronet_members WHERE email=?').get(member.email);assert.equal(application.status,'Pending');
 let r=await request('/api/moderation/applications/'+application.id,{method:'PUT',csrf:admin.csrfToken,body:{decision:'Approved',version:application.version,note:'PRIVATE COMMITTEE NOTE'}});assert.equal(r.status,200,await r.clone().text());assert.equal(sent.length,3);assert.deepEqual(sent[1].to,[alertTo]);assert.match(sent[1].subject,/new member/);assert.deepEqual(sent[2].to,[member.email]);assert.match(sent[2].subject,/approved/);assert.equal(sent[2].from,'Auronet2 <'+from+'>');assert.equal(sent[2].reply_to,replyTo);assert.ok(!JSON.stringify(sent[2]).includes(alertTo));assert.match(sent[2].text,/https:\/\/auronet2-private.vercel.app\/sign-in\//);assert.ok(!sent[2].text.includes('PRIVATE COMMITTEE NOTE'));assert.equal((await request('/api/whatsapp-outbox')).status,404);assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'whatsapp-draft:%'").get().n,0);r=await request('/api/moderation/applications/'+application.id,{method:'PUT',csrf:admin.csrfToken,body:{decision:'Approved',version:application.version,note:''}});assert.equal(r.status,409);assert.equal(sent.length,3);assert.equal((await request('/api/moderation/email-notifications/retry',{method:'POST',body:{}},{})).status,401);
 }finally{h.sqlite.close();}
});

test('Approval HTML uses Auronet2 branding and a safe personalized sign-in link, with plain text preserved',()=>{
 const html=approvalEmailHtml('A & B <script>bad</script>');
 assert.match(html,/A &amp; B &lt;script&gt;bad&lt;\/script&gt;/);assert.ok(!html.includes('<script>'));assert.match(html,/assets\/email\/auronet2-wordmark-white\.png/);assert.ok(!html.includes("assets/pwa/icon-192.png"));assert.match(html,/#425dd3/);assert.match(html,/#df715c/);assert.match(html,/https:\/\/auronet2-private.vercel.app\/sign-in\//);assert.match(html,/Sign in to Auronet2/);assert.ok(!html.includes(alertTo));assert.match(html,/role="presentation"/);assert.ok(Buffer.byteLength(html)<20000);
});

test('The joined-email relay repair recovers the existing rejected queue once without duplicating sent mail',async()=>{
 const h=setup();try{config(h.env);h.sqlite.prepare("INSERT INTO auronet_members (id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES (?,?,?,'User','Approved','[]',2,1,1)").run(member.id,member.email,member.name);const key=await mail.enqueue(h.env,'joined',member),row=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value);h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify({...row,state:'Failed',attempts:5,errorCode:'provider_400',nextAt:0}),key);let sent=0;h.env.EMAIL_FETCH=async()=>{sent++;return Response.json({id:'accepted-repaired'});};
  await mail.pump(h.env);assert.equal(sent,1);assert.equal(JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(key).value).state,'Sent');assert.ok(h.sqlite.prepare("SELECT key FROM auronet_settings WHERE key='mail-relay-repair:joined-v1'").get());h.sqlite.prepare("UPDATE auronet_settings SET value='0' WHERE key='notification-dispatch-after'").run();await mail.pump(h.env);assert.equal(sent,1);
 }finally{h.sqlite.close();}
});
