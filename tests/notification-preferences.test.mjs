import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {createNotifications} from '../server/notifications.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},person={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'},origin='https://test.example';
function harness(){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}});return {...h,async request(path,{method='GET',data,token}={},identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':token||''})},...(data===undefined?{}:{body:JSON.stringify(data)})}),h.env,{});}};}
async function session(h,identity=owner){const r=await h.request('/api/session',{},identity);assert.equal(r.status,200,await r.clone().text());return r.json();}
async function addMember(h,admin){const r=await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'A member',email:person['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]}});assert.equal(r.status,201);
 // Membership alerts are covered separately; this fixture isolates activity notifications.
 h.sqlite.prepare("DELETE FROM auronet_settings WHERE key LIKE 'mail:joined:%'").run();h.env.RESIDENT_ACCESS='enabled';return session(h,person);}
async function preferences(h,identity=owner){return (await (await h.request('/api/notification-preferences',{},identity)).json()).preferences;}
async function save(h,prefs,token,identity=owner){const r=await h.request('/api/notification-preferences',{method:'PUT',token,data:prefs},identity);assert.equal(r.status,200,await r.clone().text());}
function configured(h,sent){h.env.RESEND_API_KEY='re_test_only_not_real';h.env.NOTIFICATION_FROM_EMAIL='notifications@miraculousmedia.org';h.env.APPLICATION_NOTIFY_EMAIL='jesse@miraculousmedia.org';h.env.EMAIL_FETCH=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({id:'accepted-'+sent.length});};}
async function publish(h,token,extra={}){const r=await h.request('/api/content',{method:'POST',token,data:{title:'A new story',body:'A community story.',type:'Article',visibility:'Public',group:'',...extra}});assert.equal(r.status,201,await r.clone().text());return (await r.json()).post;}
test('Email preferences are self-only, encrypted, and restrict application alerts to the owner',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);assert.equal(prefs.phone,undefined);assert.equal(prefs.whatsappConsent,undefined);assert.equal(prefs.events.news.email,false);assert.equal(prefs.events.approval.email,true);
  assert.equal((await h.request('/api/notification-preferences',{},{})).status,401);assert.equal((await h.request('/api/whatsapp-outbox')).status,404);assert.equal((await h.request('/api/notification-preferences',{method:'PUT',data:prefs},person)).status,403);
  prefs.events.reactions.email=true;await save(h,prefs,member.csrfToken,person);assert.equal((await preferences(h,person)).events.reactions.email,true);assert.equal((await preferences(h)).events.reactions.email,false);
  const rows=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'notification-preferences:%'").all();assert.ok(rows.every(r=>!r.value.includes('reactions')));
  for(const bad of [{...prefs,phone:'+919876543210'},{...prefs,memberId:'owner'},{...prefs,events:{...prefs.events,applications:{email:true}}},{...prefs,events:{...prefs.events,news:{email:'true'}}}])assert.ok([400,403].includes((await h.request('/api/notification-preferences',{method:'PUT',token:member.csrfToken,data:bad},person)).status));
 }finally{h.sqlite.close();}
});
test('Reaction emails notify the post owner once without self notifications or duplicate tone-change alerts',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h);prefs.events.reactions.email=true;await save(h,prefs,admin.csrfToken);const post=await publish(h,admin.csrfToken),sent=[];configured(h,sent);
  const react=emoji=>h.request('/api/posts/'+post.id+'/reactions',{method:'POST',token:member.csrfToken,data:{emoji}},person);
  assert.equal((await react('👍🏽')).status,200);assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['owner@example.test']);assert.match(sent[0].text,new RegExp('/posts/'+post.id+'/'));assert.match(sent[0].html,/Manage notification preferences/);
  await react('👍🏿');await react(null);await react('❤️');assert.equal(sent.length,1);await h.request('/api/posts/'+post.id+'/reactions',{method:'POST',token:admin.csrfToken,data:{emoji:'❤️'}});assert.equal(sent.length,1);
  assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'whatsapp-draft:%'").get().n,0);
 }finally{h.sqlite.close();}
});
test('New public posts and bulletins email only subscribers without exposing private posts',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);prefs.events.news.email=true;await save(h,prefs,member.csrfToken,person);const sent=[];configured(h,sent);
  await publish(h,admin.csrfToken,{visibility:'Private',title:'PRIVATE TITLE'});assert.equal(sent.length,0);
  await publish(h,admin.csrfToken,{important:true});assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['member@example.test']);assert.match(sent[0].subject,/bulletin/);assert.ok(!JSON.stringify(sent).includes('PRIVATE TITLE'));
 }finally{h.sqlite.close();}
});
test('Unsubscribing cancels queued email before it is sent',async()=>{
 const h=harness();try{const admin=await session(h),member=await addMember(h,admin),prefs=await preferences(h,person);prefs.events.news.email=true;await save(h,prefs,member.csrfToken,person);await publish(h,admin.csrfToken);
  prefs.events.news.email=false;await save(h,prefs,member.csrfToken,person);const sent=[];configured(h,sent);await createNotifications({encrypt,decrypt}).retry(h.env);assert.equal(sent.length,0);
  const row=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'mail:activity:%'").get();assert.equal(JSON.parse(row.value).state,'Cancelled');
 }finally{h.sqlite.close();}
});
test('Previously saved contact fields are neither exposed nor retained when email preferences are saved',async()=>{
 const h=harness();try{const admin=await session(h),prefs=await preferences(h),k='notification-preferences:owner';prefs.events.news.email=true;
  const legacy={...prefs,phone:'+919876543210',whatsappConsent:true,events:Object.fromEntries(Object.entries(prefs.events).map(([event,value])=>[event,{...value,whatsapp:true}]))};
  h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(k,await encrypt(h.env,legacy,k));const read=await preferences(h);assert.deepEqual(Object.keys(read),['events']);assert.equal(read.events.news.email,true);assert.equal(JSON.stringify(read).includes('whatsapp'),false);assert.equal((await h.request('/api/whatsapp-outbox')).status,404);
  await save(h,read,admin.csrfToken);const stored=await decrypt(h.env,h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get(k).value,k);assert.equal(stored.phone,undefined);assert.equal(stored.whatsappConsent,undefined);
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

test('The requested all-new-members owner alert remains enabled independently of application alerts',async()=>{
 const h=harness();try{const admin=await session(h),prefs=await preferences(h);prefs.events.applications.email=false;await save(h,prefs,admin.csrfToken);const sent=[];configured(h,sent);await addMember(h,admin);assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['jesse@miraculousmedia.org']);assert.match(sent[0].subject,/new member/);
 }finally{h.sqlite.close();}
});
