import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {createNotifications} from '../server/notifications.js';
import {createNotificationPreferences} from '../server/notification-preferences.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},person={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'},origin='https://test.example';
function harness(){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}});return {...h,async request(path,{method='GET',data,token}={},identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':token||''})},...(data===undefined?{}:{body:JSON.stringify(data)})}),h.env,{});}};}
async function session(h,identity=owner){const r=await h.request('/api/session',{},identity);assert.equal(r.status,200,await r.clone().text());return r.json();}
async function addMember(h,admin){const r=await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'A member',email:person['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]}});assert.equal(r.status,201);h.env.RESIDENT_ACCESS='enabled';return session(h,person);}
async function preferences(h,identity=owner){return (await (await h.request('/api/notification-preferences',{},identity)).json()).preferences;}
async function save(h,prefs,token,identity=owner){const r=await h.request('/api/notification-preferences',{method:'PUT',token,data:prefs},identity);assert.equal(r.status,200,await r.clone().text());}
function configured(h,sent){h.env.RESEND_API_KEY='re_test_only_not_real';h.env.NOTIFICATION_FROM_EMAIL='notifications@miraculousmedia.org';h.env.APPLICATION_NOTIFY_EMAIL='jesse@miraculousmedia.org';h.env.EMAIL_FETCH=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'accepted-'+sent.length});};}
async function publish(h,token,extra={}){const r=await h.request('/api/content',{method:'POST',token,data:{title:'A new story',body:'A community story.',type:'Article',visibility:'Public',group:'',...extra}});assert.equal(r.status,201,await r.clone().text());return (await r.json()).post;}
test('Notification settings are self-only, encrypted, consent-based and enforce the owner-only application option',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);assert.equal(prefs.phone,'');assert.equal(prefs.events.news.email,false);assert.equal(prefs.events.approval.email,true);
  assert.equal((await h.request('/api/notification-preferences',{},{})).status,401);assert.equal((await h.request('/api/whatsapp-outbox',{},person)).status,403);assert.equal((await h.request('/api/notification-preferences',{method:'PUT',data:prefs},person)).status,403);
  prefs.phone='+91 98765 43210';prefs.whatsappConsent=true;prefs.events.reactions={email:true,whatsapp:true};await save(h,prefs,member.csrfToken,person);assert.equal((await preferences(h,person)).phone,'+919876543210');assert.equal((await preferences(h)).phone,'+919486623749');
  const rows=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'notification-preferences:%'").all();assert.ok(rows.every(r=>!r.value.includes('98765')&&!r.value.includes('reactions')));
  for(const bad of [{...prefs,phone:'9876543210'},{...prefs,whatsappConsent:false},{...prefs,memberId:'owner'},{...prefs,events:{...prefs.events,applications:{email:true,whatsapp:false}}}])assert.ok([400,403].includes((await h.request('/api/notification-preferences',{method:'PUT',token:member.csrfToken,data:bad},person)).status));
 }finally{h.sqlite.close();}
});
test('Reactions notify the post owner once, do not notify self or spam on tone changes, and prepare WhatsApp without sending it',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h);prefs.events.reactions={email:true,whatsapp:true};await save(h,prefs,admin.csrfToken);const post=await publish(h,admin.csrfToken),sent=[];configured(h,sent);
  const react=emoji=>h.request('/api/posts/'+post.id+'/reactions',{method:'POST',token:member.csrfToken,data:{emoji}},person);
  assert.equal((await react('👍🏽')).status,200);assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['owner@example.test']);assert.match(sent[0].text,new RegExp('/posts/'+post.id+'/'));assert.match(sent[0].html,/Manage notification preferences/);
  await react('👍🏿');await react(null);await react('❤️');assert.equal(sent.length,1);await h.request('/api/posts/'+post.id+'/reactions',{method:'POST',token:admin.csrfToken,data:{emoji:'❤️'}});assert.equal(sent.length,1);
  let drafts=(await (await h.request('/api/whatsapp-outbox')).json()).entries;assert.equal(drafts.length,1);assert.match(drafts[0].href,/^https:\/\/wa.me\/919486623749\?text=/);const stored=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'whatsapp-draft:%'").get().value;assert.ok(!stored.includes('919486623749')&&!stored.includes('Someone reacted'));
  assert.equal((await h.request('/api/whatsapp-outbox',{method:'PUT',token:member.csrfToken,data:{id:drafts[0].id,state:'Sent manually'}},person)).status,403);
  await h.request('/api/whatsapp-outbox',{method:'PUT',token:admin.csrfToken,data:{id:drafts[0].id,state:'Sent manually'}});drafts=(await (await h.request('/api/whatsapp-outbox')).json()).entries;assert.equal(drafts.length,0);
 }finally{h.sqlite.close();}
});
test('New posts notify only subscribers, never fan out private posts, and bulletins respect channel-specific preferences',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);prefs.events.news.email=true;prefs.phone='+919876543210';prefs.whatsappConsent=true;prefs.events.bulletins.whatsapp=true;await save(h,prefs,member.csrfToken,person);const sent=[];configured(h,sent);
  await publish(h,admin.csrfToken,{visibility:'Private',title:'PRIVATE TITLE'});assert.equal(sent.length,0);
  const post=await publish(h,admin.csrfToken,{important:true});assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['member@example.test']);assert.match(sent[0].subject,/bulletin/);assert.ok(!JSON.stringify(sent).includes('PRIVATE TITLE'));
  const drafts=(await (await h.request('/api/whatsapp-outbox')).json()).entries;assert.equal(drafts.length,1);assert.match(drafts[0].text,new RegExp(post.id));
 }finally{h.sqlite.close();}
});
test('Unsubscribing or suspending an account cancels queued mail and hides prepared WhatsApp messages before they are sent',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);prefs.events.news={email:true,whatsapp:true};prefs.phone='+919876543210';prefs.whatsappConsent=true;await save(h,prefs,member.csrfToken,person);await publish(h,admin.csrfToken);
  assert.equal((await (await h.request('/api/whatsapp-outbox')).json()).entries.length,1);prefs.events.news={email:false,whatsapp:false};await save(h,prefs,member.csrfToken,person);assert.equal((await (await h.request('/api/whatsapp-outbox')).json()).entries.length,0);
  const sent=[];configured(h,sent);await createNotifications({encrypt,decrypt}).retry(h.env);assert.equal(sent.length,0);
  const row=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'mail:activity:%'").get();assert.equal(JSON.parse(row.value).state,'Cancelled');
 }finally{h.sqlite.close();}
});
test('Signup approval preference is validated before account creation and approval drafts omit passwords and committee notes',async()=>{
 const h=harness();try{await session(h);const mail=createNotifications({encrypt,decrypt}),service=createNotificationPreferences({mail,encrypt,decrypt,HttpError:class extends Error{},exactFields(input,allowed){if(Object.keys(input).some(k=>!allowed.includes(k)))throw Error('Invalid fields');}}),member={id:'new-member',name:'New member',email:'new@example.test',version:2};
  assert.throws(()=>service.signup({phone:'',whatsappConsent:true}));const prefs=service.signup({phone:'+91 98765 43210',whatsappConsent:true});assert.equal(prefs.events.approval.whatsapp,true);assert.equal(prefs.events.news.whatsapp,false);
  h.sqlite.prepare("INSERT INTO auronet_members (id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES (?,?,?,'User','Approved','[]',2,0,0)").run(member.id,member.email,member.name);await service.save(h.env,member,prefs);await service.notify(h.env,'approved',member);const entries=(await (await h.request('/api/whatsapp-outbox')).json()).entries;assert.equal(entries.length,1);assert.match(entries[0].text,/registration|account is ready/);assert.match(entries[0].text,/\/sign-in\//);assert.ok(!entries[0].text.includes('password'));
 }finally{h.sqlite.close();}
});
test('New newsletter issues and imported events notify subscribers once with their original links',async()=>{
 const h=harness();try{const admin=await session(h),prefs=await preferences(h);prefs.events.news.email=true;prefs.events.events.email=true;await save(h,prefs,admin.csrfToken);const sent=[];configured(h,sent);
  const batch={issueNumber:1159,issueDate:'2026-11-26',pdfUrl:'https://auroville.org/auroville-org/1159.pdf',events:[{title:'A community workshop',category:'Workshops',startsAt:'2026-12-01T10:00:00+05:30',sourcePage:3}]};
  const rpc=(name='sync_news_notes_events',args=batch)=>h.request('/mcp',{method:'POST',data:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}});
  let r=await rpc();assert.equal(r.status,200);assert.ok(!(await r.json()).result.isError);assert.equal(sent.length,1);
  const pages={issueNumber:batch.issueNumber,issueDate:batch.issueDate,pdfUrl:batch.pdfUrl,pages:[{pageNumber:1,title:'News & Notes',text:'A new newsletter issue.'}]};await rpc('sync_news_notes_pages',pages);assert.equal(sent.length,2);assert.ok(sent.some(m=>m.text.includes('/news-notes/?issue=1159')));assert.ok(sent.some(m=>m.text.includes('/events/NN-')));
  await rpc();await rpc('sync_news_notes_pages',pages);assert.equal(sent.length,2);
 }finally{h.sqlite.close();}
});
