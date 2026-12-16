import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const base='https://contact.example.test',group='garden';
const owner={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.test'};
const reader={'oai-authenticated-user-id':'reader-id','oai-authenticated-user-email':'reader@example.test'};
const member={'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.test'};
const app=createWorker({assets:{},routes:{},privateData:{groups:[{value:group,name:'Garden'}]}});
const options={share:true,whatsapp:'+1 (202) 555-0123',telegram:'@example_contact'};
function fixture(){
 const h=setup();h.env.RESIDENT_ACCESS='enabled';
 return {...h,request(path,{identity=owner,csrf,method='GET',data}={}){
  return app.fetch(new Request(base+path,{method,headers:{...identity,...(method==='GET'?{}:{origin:base,'content-type':'application/json','sec-fetch-site':'same-origin','x-csrf-token':csrf||''})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{waitUntil:p=>p.catch(()=>{})});
 }};
}
const token=async(h,identity)=>(await (await h.request('/api/session',{identity})).json()).csrfToken;
const preferences=(h,identity,csrf,data=options)=>h.request('/api/profile/contact',{identity,csrf,method:'PUT',data});
async function register(h,identity,csrf,groups=[]){
 const email=identity['oai-authenticated-user-email'];
 const r=await h.request('/api/admin/users',{csrf,method:'POST',data:{name:email.split('@')[0],email,role:'User',status:'Approved',groups}});
 assert.equal(r.status,201,await r.clone().text());return token(h,identity);
}
async function publish(h,identity,csrf,data={}){
 const r=await h.request('/api/content',{identity,csrf,method:'POST',data:{title:'A post',body:'Contact test',type:'Article',visibility:'Public',group:'',...data}});
 assert.equal(r.status,201,await r.clone().text());return (await r.json()).post;
}
const contact=(h,id,identity,comment)=>h.request('/api/posts/'+id+(comment?'/comments/'+comment:'')+'/contact',{identity});

test('Members must explicitly opt in and can withdraw immediately',async t=>{
 const h=fixture();t.after(()=>h.sqlite.close());const o=await token(h,owner);
 const m=await register(h,member,o),r=await register(h,reader,o);
 const post=await publish(h,member,m);
 const myPreferences=async identity=>(await (await h.request('/api/profile/contact',{identity})).json()).contact;
 assert.deepEqual(await myPreferences(member),{share:false,whatsapp:'',telegram:''});
 assert.deepEqual((await (await contact(h,post.id,reader)).json()).links,[]);
 assert.equal((await preferences(h,member,m,{...options,share:false})).status,200);
 assert.deepEqual((await (await contact(h,post.id,reader)).json()).links,[]);
 const result=await preferences(h,member,m);assert.equal(result.status,200,await result.clone().text());
 assert.equal((await result.json()).contact.whatsapp,'+12025550123');
 assert.deepEqual(await myPreferences(member),{share:true,whatsapp:'+12025550123',telegram:'example_contact'});
 assert.deepEqual(await myPreferences(reader),{share:false,whatsapp:'',telegram:''});
 assert.equal((await contact(h,post.id,{})).status,401);
 assert.deepEqual((await (await contact(h,post.id,reader)).json()).links,[
  {kind:'whatsapp',href:'https://wa.me/12025550123'},{kind:'telegram',href:'https://t.me/example_contact'}
 ]);
 const feed=await (await h.request('/api/content',{identity:reader})).json();
 assert.ok(feed.posts.find(p=>p.id===post.id).canContactAuthor);assert.doesNotMatch(JSON.stringify(feed),/12025550123|example_contact/);
 assert.equal((await preferences(h,member,m,{share:false})).status,200);
 assert.deepEqual(await myPreferences(member),{share:false,whatsapp:'',telegram:''});
 assert.deepEqual((await (await contact(h,post.id,reader)).json()).links,[]);
 assert.equal(h.sqlite.prepare("SELECT COUNT(*) AS n FROM auronet_settings WHERE key LIKE 'member-contact:%'").get().n,0);
 assert.equal((await preferences(h,reader,r,{...options,memberId:'owner'})).status,400);
});

test('Contact options respect the parent post, visible comment and author account status',async t=>{
 const h=fixture();t.after(()=>h.sqlite.close());const o=await token(h,owner);
 const m=await register(h,member,o,[group]);await register(h,reader,o);
 assert.equal((await preferences(h,member,m)).status,200);
 const post=await publish(h,owner,o,{visibility:'Private',group});
 const path='/api/posts/'+post.id+'/comments';
 const response=await h.request(path,{identity:member,csrf:m,method:'POST',data:{text:'A protected comment'}});
 assert.equal(response.status,200,await response.clone().text());const comment=(await response.json()).comments[0];
 assert.equal((await contact(h,post.id,reader,comment.id)).status,404);
 assert.equal((await (await contact(h,post.id,owner,comment.id)).json()).links.length,2);
 h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE email='member@example.test'").run();
 assert.deepEqual((await (await contact(h,post.id,owner,comment.id)).json()).links,[]);
 h.sqlite.prepare("UPDATE auronet_members SET status='Approved' WHERE email='member@example.test'").run();
 const removed=await h.request(path+'/'+comment.id+'/delete',{csrf:o,method:'POST',data:{confirm:true}});
 assert.equal(removed.status,200);assert.equal((await contact(h,post.id,owner,comment.id)).status,404);
});

test('Imported news never discloses the editor’s contact preferences',async t=>{
 const h=fixture();t.after(()=>h.sqlite.close());const o=await token(h,owner);
 await preferences(h,owner,o);await register(h,reader,o);
 const postId=crypto.randomUUID(),post={title:'Imported news',body:'Content',type:'News',visibility:'Public',status:'Published',source:{name:'Bulletin'},ownerId:'owner-id'};
 h.sqlite.prepare('INSERT INTO auronet_records (id,kind,payload,version,updated_at,updated_by) VALUES (?,?,?,?,?,?)').run(postId,'content',await encrypt(h.env,post,'record:content:'+postId),1,Date.now(),'owner-id');
 assert.deepEqual((await (await contact(h,postId,reader)).json()).links,[]);
 const feed=await (await h.request('/api/content',{identity:reader})).json();
 assert.equal(feed.posts.find(p=>p.id===postId).canContactAuthor,false);
});

test('Signup presents a separate, unchecked choice and author controls are accessible',()=>{
 const window={},document={addEventListener(){}};
 runInNewContext(readFileSync('web/member-contact.js','utf8'),{window,document});
 const ui=window.AuroMemberContact;
 assert.match(ui.signupFields(),/optional/);
 assert.match(ui.signupFields(),/A WhatsApp link reveals the phone number/);
 assert.doesNotMatch(ui.signupFields(),/name="contactShare" checked/);
 const post=crypto.randomUUID(),comment=crypto.randomUUID();
 assert.match(ui.author('Example member',post,comment,true),/aria-label="Message options for Example member"/);
 assert.match(ui.author('Example member',post,comment,true),new RegExp('data-contact-comment="'+comment+'"'));
 assert.equal(ui.author('Bulletin',post,null,false),'Bulletin');
});

function contactUi({contact={share:false,whatsapp:'',telegram:''},result='',take={},failSave=false,contactRequests,checkState={configured:true,confirm:true},origin='https://www.auronet2.com',messaging='',telegramAutofill=true}={}){
 const document={addEventListener(){}},calls=[];
 const window={AuroSecurity:{session:{role:'User'},async request(path,options={}){
  calls.push({path,method:options.method,data:options.data?JSON.parse(JSON.stringify(options.data)):undefined});
  if(path.startsWith('/api/profile/telegram-contact-requests')){
   if(path.endsWith('/start'))return {url:'https://t.me/AuroNet2ConnectBot?start='+'a'.repeat(43)};
   if(path.endsWith('/confirm'))return {enabled:true};
   if(path.endsWith('/disable'))return {enabled:false};
   return checkState;
  }
  if(path.endsWith('/take'))return take;
  if(path.endsWith('/start'))return {url:'https://oauth.telegram.org/auth'};
  assert.equal(path,'/api/profile/contact');
  if(options.method==='PUT'){
   if(failSave)throw Error('Enter your number with a + and country code.');
   const {channel,value}=options.data;contact[channel]=value;contact.share=!!(contact.whatsapp||contact.telegram);
  }
  return {contact:{...contact},telegramAutofill,contactRequests};
 }}};
 const location={origin,search:'?edit=contact'+(result?'&telegram='+result:'')+(messaging?'&messaging='+messaging:''),pathname:'/profile/',hash:'',assign(){}},history={replaceState(){}};
 const context={document,window,location,history,URL,URLSearchParams};
 runInNewContext(readFileSync('web/member-contact.js','utf8'),context);
 runInNewContext(readFileSync('web/profile.js','utf8'),context);
 const channels={};
 for(const key of ['whatsapp','telegram']){
  const field={value:'',focus(){this.focused=true;}},form={elements:{contactValue:field}};
  const nodes={form,'[data-open]':{setAttribute(){ }},'[data-toggle-text]':{},'[data-panel]':{hidden:true},'[data-status]':{},'[type=submit]':{},'[data-disable]':{}};
  if(key==='telegram'){
   nodes['[data-direct-option]']={open:false};
   if(telegramAutofill)Object.assign(nodes,{'[data-connect-telegram]':{},'[data-import-status]':{}});
  }
  channels[key]={form,nodes,field,section:{querySelector:s=>nodes[s]}};
 }
 const requestNodes={'[data-pair-contact]':{},'[data-open-contact-bot]':{hidden:true,focus(){},getAttribute(){return this.href;}},'[role=status]':{}};
 const requestArea={querySelector:selector=>requestNodes[selector]};
 const root={dataset:{},isConnected:true,querySelector(selector){return selector==='[data-request-setup]'?requestArea:channels[selector.match(/"(.+)"/)?.[1]]?.section;}};
 return {window,root,calls,requestNodes,...channels};
}
test('Existing-member editor has independent, explicit opt-in and visible save feedback',async()=>{
 const {window,root,calls,whatsapp,telegram}=contactUi();
 const page=window.AuroProfile.markup();
 assert.match(page,/aria-controls="profile-message-editor" aria-expanded="false">Edit profile/);
 assert.match(page,/id="profile-message-editor" data-member-contact-profile hidden/);
 await window.AuroMemberContact.bindProfile(root);
 const w=whatsapp.nodes,g=telegram.nodes;
 assert.match(root.innerHTML,/AuroNet2 can’t read your chats or contacts/);
 assert.match(root.innerHTML,/It won’t change your sign-in/);
 assert.match(root.innerHTML,/can see your number/);
 assert.equal((root.innerHTML.match(/Agree and enable<\/button>/g)||[]).length,1);
 assert.match(root.innerHTML,/Agree and share username<\/button>/);
 assert.equal(w['[data-toggle-text]'].textContent,'Enable WhatsApp');
 assert.equal(g['[data-toggle-text]'].textContent,'Enable Telegram');
 w['[data-open]'].onclick();assert.equal(w['[data-panel]'].hidden,false);
 telegram.field.value='unsaved_telegram';whatsapp.field.value='+12025550123';
 assert.equal(calls.length,1);
 await whatsapp.form.onsubmit({preventDefault(){}});
 assert.deepEqual(calls[1].data,{channel:'whatsapp',value:'+12025550123'});
 assert.equal(telegram.field.value,'unsaved_telegram');
 assert.match(w['[data-status]'].textContent,/WhatsApp enabled/);
 await w['[data-disable]'].onclick();
 assert.deepEqual(calls[2].data,{channel:'whatsapp',value:''});
 assert.equal(telegram.field.value,'unsaved_telegram');
 const error=contactUi({failSave:true});
 await error.window.AuroMemberContact.bindProfile(error.root);
 error.whatsapp.field.value='1234';
 await error.whatsapp.form.onsubmit({preventDefault(){}});
 assert.match(error.whatsapp.nodes['[data-status]'].textContent,/country code/);
 assert.equal(error.whatsapp.field.value,'1234');
});

test('Telegram preserves unsaved input across missing, failed and successful outcomes without saving',async()=>{
 for(const result of ['missing','failed','ready']){
  const {window,root,calls,telegram,whatsapp}=contactUi({result,take:{username:result==='ready'?'provider_handle':'',draft:{whatsapp:'+91 draft',telegram:'unsaved_telegram'}}});
  await window.AuroMemberContact.bindProfile(root);
  assert.deepEqual(calls.map(c=>c.path),['/api/profile/contact','/api/profile/telegram/take']);
  assert.equal(whatsapp.field.value,'+91 draft');
  assert.equal(telegram.field.value,'unsaved_telegram');
  assert.equal(whatsapp.nodes['[data-panel]'].hidden,false);
  assert.equal(telegram.nodes['[data-panel]'].hidden,false);
  assert.match(telegram.nodes['[data-import-status]'].textContent,result==='missing'?/public username/:result==='failed'?/wasn’t imported/:/@provider_handle/);
 }
 const ui=contactUi({result:'ready',contact:{share:true,whatsapp:'+12025550123',telegram:'old_telegram'},take:{username:'provider_handle'}});
 await ui.window.AuroMemberContact.bindProfile(ui.root);
 assert.equal(ui.telegram.field.value,'provider_handle');
 assert.equal(ui.whatsapp.field.value,'+12025550123');
 assert.ok(!ui.calls.some(c=>c.method==='PUT'));
 const outgoing=contactUi();
 await outgoing.window.AuroMemberContact.bindProfile(outgoing.root);
 outgoing.whatsapp.field.value='unfinished number';
 await outgoing.telegram.nodes['[data-connect-telegram]'].onclick();
 assert.deepEqual(outgoing.calls[1].data,{whatsapp:'unfinished number'});
});

test('Saving and withdrawing a single channel preserves the other saved value',async t=>{
 const h=fixture();t.after(()=>h.sqlite.close());const o=await token(h,owner);
 const m=await register(h,member,o);
 async function set(data){const r=await preferences(h,member,m,data);assert.equal(r.status,200,await r.clone().text());return (await r.json()).contact;}
 assert.deepEqual(await set({channel:'telegram',value:'example_contact'}),{share:true,whatsapp:'',telegram:'example_contact'});
 assert.deepEqual(await set({channel:'whatsapp',value:'+12025550123'}),{share:true,whatsapp:'+12025550123',telegram:'example_contact'});
 assert.deepEqual(await set({channel:'telegram',value:''}),{share:true,whatsapp:'+12025550123',telegram:''});
 assert.equal((await preferences(h,member,m,{channel:'whatsapp',value:'123456789'})).status,400);
 assert.deepEqual(await set({channel:'telegram',value:''}),{share:true,whatsapp:'+12025550123',telegram:''});
 assert.deepEqual(await set({channel:'whatsapp',value:''}),{share:false,whatsapp:'',telegram:''});
});

test('Homepage hides Public and Private toggles without hiding messaging or account actions',()=>{
 const home=readFileSync('web/index.html','utf8');
 assert.match(home,/<div class="scope-tabs" role="group" aria-label="Post visibility" hidden>.*?data-scope="public".*?data-scope="private".*?<\/div>/);
 assert.match(home,/<\/button><\/div><div class="account-actions">/);
 assert.match(home,/<div class="account-actions">/);
});

test('The mobile bottom bar contains one centred messaging action',()=>{
 const home=readFileSync('web/index.html','utf8');
 const bar=home.match(/<div class="hero-messaging-actions"[^>]* hidden>(.*?)<\/div>/)?.[1];
 assert.ok(bar);
 assert.equal((bar.match(/<(?:a|button)\b/g)||[]).length,1);
 assert.match(bar,/<button[^>]*data-message-someone[^>]*>.*Message someone<\/button>$/);
 assert.doesNotMatch(home,/mobile-scope-links/);
 assert.match(home,/<nav id="main-nav"[^>]*>.*?<a href="\/events\/"[^>]*>Events<\/a>/);
 assert.match(home,/class="updates-add-event"/);
 const mobile=readFileSync('web/mobile.css','utf8');
 const responsive=mobile.slice(mobile.indexOf('/* Mobile messaging lives below'),mobile.indexOf('/* Compact Community conversations'));
 const dock=home.match(/<div class="hero-messaging-actions home-messaging-dock"[^>]* hidden>(.*?)<\/div>/)?.[1];
 assert.equal(dock,bar);
 assert.match(home,/<footer[\s\S]*?<\/footer>\s*<\/div>\s*<div class="hero-messaging-actions home-messaging-dock"/);
 assert.match(responsive,/grid-template-rows:minmax\(0,1fr\) auto/);
 assert.match(responsive,/\.home-scrollport\{\s*display:block;grid-row:1;[^}]*overflow:auto/);
 assert.match(responsive,/\.home-messaging-dock:not\(\[hidden\]\)\{\s*display:grid;grid-row:2/);
 assert.match(responsive,/#main\.dashboard\{padding-inline:var\(--dock-inline-left\) var\(--dock-inline-right\)/);
 assert.match(responsive,/padding:8px var\(--dock-inline-right\) calc\(8px \+ env\(safe-area-inset-bottom,0px\)\) var\(--dock-inline-left\)/);
 assert.doesNotMatch(responsive,/position:fixed|is-pinned/);
 assert.match(responsive,/grid-template-columns:minmax\(0,1fr\)/);
 assert.match(responsive,/justify-self:center;width:50%;[^}]*min-height:44px/);
 assert.match(home,/<div class="home-first-screen">[\s\S]*?<section class="community-banner">[\s\S]*?<\/section>\s*<\/div>\s*<div class="scope-bar">/);
 assert.match(responsive,/overflow:auto;[^}]*container-type:size/);
 assert.match(responsive,/\.home-first-screen\{\s*display:flex;flex-direction:column;min-block-size:100cqh/);
});

test('Only approved sessions show the messaging launcher',async()=>{
 const home=readFileSync('web/index.html','utf8');
 const hero=home.match(/<section class="community-banner">[\s\S]*?<\/section>/)?.[0];
 assert.ok(hero,"The homepage has a hero");
 assert.doesNotMatch(hero,/Enable messaging|Message someone/);
 assert.match(home,/<\/section>\s*<\/div>\s*<div class="scope-bar"><div class="container scope-inner"><div class="scope-tabs"[^>]*>[\s\S]*?<\/div><div class="account-actions">[\s\S]*?<div class="hero-messaging-slot"><div class="hero-messaging-actions" data-messaging-shortcuts[^>]* hidden>/);
 assert.match(home,/data-message-someone aria-haspopup="dialog"><svg[^>]*><path[^>]*\/><path[^>]*\/><path[^>]*\/><\/svg>Message someone<\/button>/);
 const layout=readFileSync('web/mobile.css','utf8');
 assert.match(layout,/@media\(min-width:1000px\)\{\s*\.scope-bar \.scope-inner\{[^}]*min-height:54px[^}]*flex-wrap:nowrap/);
 const code=readFileSync('web/security-client.js','utf8');
 for(const role of ['Admin','Moderator','User','Visitor']){
  const link={hidden:true},listeners={},document={
   querySelector(){return null;},
   querySelectorAll(selector){return selector==='[data-messaging-shortcuts]'?[link]:[];},
   addEventListener(){}
  };
  const window={addEventListener(name,listener){listeners[name]=listener;},dispatchEvent(event){listeners[event.type]?.(event);}};
  const context={document,window,CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail;}},fetch:async()=>({ok:true,json:async()=>({role,authenticated:true})})};
  runInNewContext(code,context);await window.AuroSecurity.ready;
  assert.equal(link.hidden,role==='Visitor',role);
  window.dispatchEvent(new context.CustomEvent('auronet:session',{detail:{role:'Visitor'}}));
  assert.equal(link.hidden,true,'hidden when the account is no longer approved');
 }
 const window={},location={search:'?return_to='+encodeURIComponent('/profile/?edit=contact')};
 runInNewContext(readFileSync('web/account.js','utf8'),{window,location,URLSearchParams});
 assert.equal(window.AuroAccount.signInTarget(),'/profile/?edit=contact');
 location.search='?return_to='+encodeURIComponent('/profile/?edit=contact&return_to=https://example.test');
 assert.equal(window.AuroAccount.signInTarget(),'/');
});

test('Telegram starts with one main control and one next action; direct chat stays optional',async()=>{
 const {window,root,calls,telegram,whatsapp,requestNodes}=contactUi({contactRequests:{configured:true,enabled:false},contact:{share:true,whatsapp:'+12025550123',telegram:''}});
 await window.AuroMemberContact.bindProfile(root);
 const label=telegram.nodes['[data-toggle-text]'],panel=telegram.nodes['[data-panel]'];
 const action=requestNodes['[data-pair-contact]'],open=requestNodes['[data-open-contact-bot]'];
 assert.equal(label.textContent,'Enable Telegram');assert.equal(panel.hidden,true);assert.equal(whatsapp.nodes['[data-toggle-text]'].textContent,'Manage WhatsApp');
 assert.match(root.innerHTML,/<section class="contact-channel" data-channel="telegram">[\s\S]*data-request-setup[\s\S]*<details class="contact-direct-option" data-direct-option><summary>Direct chat with a username \(optional\)/);
 assert.match(root.innerHTML,/No username or phone number is shared/);
 assert.equal(calls.length,1);
 telegram.nodes['[data-open]'].onclick();assert.equal(panel.hidden,false);
 assert.equal(action.textContent,'Connect to the Telegram bot');assert.equal(open.hidden,true);
 await action.onclick();assert.equal(action.hidden,true);assert.equal(open.hidden,false);
 open.onclick();assert.equal(action.hidden,false);assert.equal(open.hidden,true);assert.equal(action.textContent,'Check connection');
 await action.onclick();assert.equal(action.textContent,'Allow contact requests');
 assert.ok(!calls.some(c=>c.path.endsWith('/confirm')));
 await action.onclick();assert.equal(label.textContent,'Manage Telegram');assert.equal(action.textContent,'Turn off contact requests');
 assert.equal(whatsapp.field.value,'+12025550123');
 await action.onclick();assert.equal(label.textContent,'Enable Telegram');
 assert.ok(!calls.some(c=>c.method==='PUT'));
 const css=readFileSync('web/account.css','utf8');
 assert.match(css,/data-channel="whatsapp"\]>\.contact-channel-toggle\{background:#167447;color:#fff/);
 assert.match(css,/data-channel="telegram"\]>\.contact-channel-toggle,.contact-request-setup>\.local-action\{background:#166d98;color:#fff/);
});

test('Returning from a direct username import opens only the relevant Telegram options',async()=>{
 const ui=contactUi({result:'ready',take:{username:'provider_handle'},contactRequests:{configured:true,enabled:true}});
 await ui.window.AuroMemberContact.bindProfile(ui.root);
 assert.equal(ui.telegram.nodes['[data-panel]'].hidden,false);
 assert.equal(ui.telegram.nodes['[data-direct-option]'].open,true);
 assert.equal(ui.telegram.field.value,'provider_handle');
 assert.equal(ui.whatsapp.nodes['[data-panel]'].hidden,true);
 assert.equal(ui.requestNodes['[data-pair-contact]'].textContent,'Turn off contact requests');
 assert.ok(!ui.calls.some(c=>c.method==='PUT'));
});

test('Alternate site profile offers the username-free setup first and keeps direct chat collapsed',async()=>{
 const alt=contactUi({origin:'https://auronet-community-recreation.indispirit.chatgpt.site',telegramAutofill:false});
 await alt.window.AuroMemberContact.bindProfile(alt.root);
 alt.telegram.nodes['[data-open]'].onclick();
 assert.equal(alt.telegram.nodes['[data-panel]'].hidden,false);
 const target=alt.root.innerHTML.match(/href="(https:\/\/www\.auronet2\.com\/profile\/\?edit=contact&amp;messaging=telegram)"/);
 assert.ok(target);
 assert.match(alt.root.innerHTML,/You don’t need to share a username or phone number/);
 assert.match(alt.root.innerHTML,/Set up Telegram on AuroNet2<\/a><\/section><details class="contact-direct-option" data-direct-option><summary>Direct chat with a username \(optional\)<\/summary>/);
 assert.doesNotMatch(alt.root.innerHTML,/temporarily unavailable|data-pair-contact/);
 assert.equal(alt.telegram.field.value,'');
 assert.equal(alt.calls.length,1);
 const continued=contactUi({messaging:'telegram',contactRequests:{configured:true},telegramAutofill:false});
 await continued.window.AuroMemberContact.bindProfile(continued.root);
 assert.equal(continued.telegram.nodes['[data-panel]'].hidden,false);
 assert.equal(continued.telegram.nodes['[data-direct-option]'].open,false);
 assert.equal(continued.requestNodes['[data-pair-contact]'].textContent,'Connect to the Telegram bot');
 assert.equal(continued.calls.length,1,'following the link never opts the member in');
});

test('Official site shows an unavailable status instead of making the optional username look required',async()=>{
 const ui=contactUi({telegramAutofill:false});
 await ui.window.AuroMemberContact.bindProfile(ui.root);
 assert.match(ui.root.innerHTML,/contact requests are temporarily unavailable\. You don’t need to add a username/);
 assert.match(ui.root.innerHTML,/<details class="contact-direct-option" data-direct-option>/);
 assert.doesNotMatch(ui.root.innerHTML,/Set up Telegram on AuroNet2/);
 assert.equal(ui.calls.length,1);
});

test('Create account shows WhatsApp and Telegram without adding fields to sign-in',()=>{
 const document={addEventListener(){}},window={},location={search:''};
 const context={window,document,location,URLSearchParams};
 runInNewContext(readFileSync('web/member-contact.js','utf8'),context);
 runInNewContext(readFileSync('web/account.js','utf8'),context);
 const signup=window.AuroAccount.markup('create-account'),login=window.AuroAccount.markup('sign-in');
 assert.match(signup,/Messaging \(optional\)/);
 assert.match(signup,/<details[^>]+data-channel="whatsapp">\s*<summary[^>]*>[\s\S]*WhatsApp<\/summary>/);
 assert.match(signup,/<details[^>]+data-channel="telegram">\s*<summary[^>]*>[\s\S]*Telegram<\/summary>/);
 assert.match(signup,/Once your account is approved/);
 assert.doesNotMatch(signup,/name="contactTelegram"|name="contactShare" checked/);
 assert.doesNotMatch(login,/signup-contact-channels|name="contactWhatsapp"|data-channel="telegram"/);
 const fields={'[name="contactShare"]':{checked:false},'[name="contactWhatsapp"]':{value:'+91 1234567890'}};
 const form={querySelector:key=>fields[key]};
 assert.equal(JSON.stringify(window.AuroMemberContact.choice(form)),JSON.stringify({share:false}));
 fields['[name="contactShare"]'].checked=true;
 assert.equal(JSON.stringify(window.AuroMemberContact.choice(form)),JSON.stringify({share:true,whatsapp:'+91 1234567890',telegram:''}));
});

test('Signed-out visitors get a prominent Request to Join link without changing sign-in',()=>{
 const window={},document={addEventListener(){}},location={search:''};
 runInNewContext(readFileSync('web/account.js','utf8'),{window,document,location,URLSearchParams});
 const html=window.AuroAccount.markup('sign-in');
 assert.match(html,/<button type="submit" class="local-action account-submit" disabled>Sign in<\/button>[\s\S]*<a class="join-request-link" href="\/create-account\/">Request to Join/);
 assert.equal((html.match(/class="join-request-link"/g)||[]).length,1);
 assert.match(html,/href="\/forgot-password\/"/);
 assert.doesNotMatch(window.AuroAccount.markup('create-account'),/class="join-request-link"/);
 const css=readFileSync('web/account.css','utf8');
 assert.match(css,/a\.join-request-link\{[^}]*width:100%;min-height:46px/);
 assert.match(css,/a\.join-request-link:focus-visible/);
});

test('Find a member only returns approved, explicitly discoverable members with an active contact method',async t=>{
 const h=fixture();t.after(()=>h.sqlite.close());const o=await token(h,owner);
 const profile='/api/profile/member-search',search='/api/member-search';
 const provision=async(label,display,status='Approved')=>{
  const identity={'oai-authenticated-user-id':'id-'+label,'oai-authenticated-user-email':label+'@example.test'};
  const result=await h.request('/api/admin/users',{method:'POST',csrf:o,data:{name:display,email:identity['oai-authenticated-user-email'],role:'User',status,groups:[]}});
  assert.equal(result.status,201,await result.clone().text());
  const saved=h.sqlite.prepare('SELECT id FROM auronet_members WHERE email=?').get(identity['oai-authenticated-user-email']);
  return {id:saved.id,identity,csrf:status==='Approved'?await token(h,identity):''};
 };
 const mona=await provision('mona','Mona Singh');
 const monica=await provision('monica','Monica Rao');
 const hidden=await provision('hidden','Monique Roy');
 const inactive=await provision('inactive','Monal Das');
 const pending=await provision('pending','Moni Shah','Pending');
 const opt=(user,enabled)=>h.request(profile,{method:'PUT',identity:user.identity,csrf:user.csrf,data:{enabled}});
 const contactInfo=user=>search+'/'+user.id+'/contact';
 const find=(query,identity=owner,csrf=o)=>h.request(search,{method:'POST',identity,csrf,data:{query}});
 await preferences(h,mona.identity,mona.csrf,{share:true,whatsapp:'+12025550123',telegram:''});
 await preferences(h,monica.identity,monica.csrf,{share:true,whatsapp:'',telegram:'monica_public'});
 await preferences(h,hidden.identity,hidden.csrf,{share:true,whatsapp:'',telegram:'not_listed'});
 assert.deepEqual((await(await find('Mon')).json()).members,[]);
 const listing=await h.request('/api/directory/people',{method:'POST',identity:mona.identity,csrf:mona.csrf,data:{name:'Mona Singh',aliasOrType:'',subtitle:'',address:'',email:'',phone:'',photo:''}});
 assert.equal(listing.status,201,await listing.clone().text());
 const directory='/api/directory?'+new URLSearchParams({kind:'people',entry:(await listing.json()).entry.id});
 const memberListing=user=>search+'/'+user.id+'/entry';
 assert.equal((await h.request(memberListing(mona))).status,404);
 assert.equal((await(await h.request(directory)).json()).messageMember,undefined);
 for(const user of [mona,monica,inactive])assert.equal((await opt(user,true)).status,200);
 const owned=await(await h.request(memberListing(mona))).json();
 assert.equal(owned.name,'Mona Singh');
 assert.equal(owned.entry.name,'Mona Singh');
 assert.deepEqual((await(await h.request(directory)).json()).messageMember,{id:mona.id,name:'Mona Singh'});
 assert.deepEqual(await(await h.request(memberListing(monica))).json(),{name:'Monica Rao',entry:null,telegram:true});
 assert.equal((await h.request(memberListing(mona),{identity:{}})).status,401);
 const list=await(await find('mon')).json();
 assert.deepEqual(list.members,[{id:mona.id,name:'Mona Singh'},{id:monica.id,name:'Monica Rao'}]);
 assert.doesNotMatch(JSON.stringify(list),/example\.test|12025550123|monica_public|Monique|Monal/);
 assert.equal((await find('Mon',{},'')).status,401);
 assert.equal((await find('Mon',pending.identity,'')).status,403);
 assert.equal((await find('M')).status,400);
 assert.deepEqual((await(await find('Mon%')).json()).members,[]);
 assert.equal((await h.request(contactInfo(hidden))).status,404);
 assert.deepEqual((await(await h.request(contactInfo(monica))).json()).links,[{kind:'telegram',href:'https://t.me/monica_public'}]);
 assert.equal((await h.request(profile,{method:'PUT',identity:mona.identity,csrf:mona.csrf,data:{enabled:true,memberId:monica.id}})).status,400);
 assert.equal((await opt(mona,false)).status,200);
 assert.equal((await h.request(contactInfo(mona))).status,404);
 assert.equal((await(await h.request(directory)).json()).messageMember,undefined);
 assert.equal((await h.request(memberListing(mona))).status,404);
 assert.deepEqual((await(await find('Mon')).json()).members,[{id:monica.id,name:'Monica Rao'}]);
 const byThemselves=await(await find('Mon',monica.identity,monica.csrf)).json();
 assert.deepEqual(byThemselves.members,[]);
 h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE id=?").run(monica.id);
 assert.deepEqual((await(await find('Mon')).json()).members,[]);
 assert.equal((await h.request(contactInfo(monica))).status,404);
});

test('The shared search dialog covers people and posts without separate inputs',()=>{
 const index=readFileSync('web/index.html','utf8'),script=readFileSync('web/app.js','utf8');
 assert.match(index,/<form id="global-search" role="search"/);
 assert.equal((index.match(/<input[^>]+type="search"/g)||[]).length,1);
 assert.match(index,/Search for people, posts,/);
 assert.match(index,/class="home-gas-booking"/);
 assert.match(index,/class="home-emergency-call"/);
 assert.match(script,/AuroUnifiedSearch.bind\(searchDialog/);
 assert.ok(index.indexOf('src="/unified-search.js"')<index.indexOf('src="/app.js'));
});

test('The member homepage serves the messaging dock at first paint',async t=>{
 const h=setup();t.after(()=>h.sqlite.close());h.env.RESIDENT_ACCESS='enabled';
 const home=readFileSync('web/index.html');
 const worker=createWorker({assets:{'/index.html':{type:'text/html; charset=utf-8',body:home.toString('base64')}},routes:{'/':'/index.html','/profile/':'/index.html'},privateData:{groups:[]}});
 const fetchPage=(path,identity)=>worker.fetch(new Request(base+path,{headers:identity}),h.env,{waitUntil:p=>p.catch(()=>{})});
 const res=await fetchPage('/',owner);assert.equal(res.status,200);
 const html=await res.text();
 assert.equal((html.match(/data-messaging-shortcuts[^>]*>/g)||[]).length,2);
 assert.doesNotMatch(html,/data-messaging-shortcuts[^>]* hidden/);
 assert.match(html,/<button class="publish-button">/);
 const prof=await fetchPage('/profile/',owner);assert.equal(prof.status,200);
 assert.match(await prof.text(),/data-messaging-shortcuts[^>]* hidden/);
 const anon=await fetchPage('/',{});assert.doesNotMatch(await anon.text(),/class="hero-messaging-actions home-messaging-dock"[^>]* data-messaging-shortcuts>/);
});

test('Messaging is ready only when a channel is shared or Telegram requests are enabled',()=>{
 const window={},document={addEventListener(){}};
 runInNewContext(readFileSync('web/member-contact.js','utf8'),{window,document});
 const ready=window.AuroMemberContact.messagingReady;
 assert.equal(ready({contact:{share:false,whatsapp:'+12025550123'}}),false);
 assert.equal(ready({contact:{share:true,whatsapp:''}}),false);
 assert.equal(ready({contact:{share:true,whatsapp:'+12025550123'}}),true);
 assert.equal(ready({contact:{share:true,telegram:'example_contact'}}),true);
 assert.equal(ready({contact:{share:false},contactRequests:{configured:true,enabled:false}}),false);
 assert.equal(ready({contact:{share:false},contactRequests:{configured:true,enabled:true}}),true);
});
