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

test('Existing-member editor requires consent for new links and saves withdrawal',async()=>{
 const document={addEventListener(){}},calls=[];
 const stored={share:false,whatsapp:'',telegram:''};
 const window={AuroSecurity:{session:{role:'User'},async request(path,options={}){
  assert.equal(path,'/api/profile/contact');
  if(options.method==='PUT'){
   const data=JSON.parse(JSON.stringify(options.data));calls.push(data);
   Object.assign(stored,data.share?data:{share:false,whatsapp:'',telegram:''});
  }
  return {contact:{...stored}};
 }}};
 const context={document,window};
 runInNewContext(readFileSync('web/member-contact.js','utf8'),context);
 runInNewContext(readFileSync('web/profile.js','utf8'),context);
 const page=window.AuroProfile.markup();
 assert.match(page,/aria-controls="profile-message-editor" aria-expanded="false">Edit profile/);
 assert.match(page,/id="profile-message-editor" data-member-contact-profile hidden/);

 let focus=false;
 const consent={checked:false,focus(){focus=true;}},whatsapp={value:''},telegram={value:''};
 const status={},button={},fieldset={},elements={contactShare:consent,contactWhatsapp:whatsapp,contactTelegram:telegram};
 const form={elements,querySelector(selector){return {'[data-status]':status,'[type=submit]':button,fieldset,'[name="contactShare"]':consent,'[name="contactWhatsapp"]':whatsapp,'[name="contactTelegram"]':telegram}[selector];}};
 const root={dataset:{},isConnected:true,querySelector(selector){assert.equal(selector,'form');return form;}};
 await window.AuroMemberContact.bindProfile(root);
 assert.match(root.innerHTML,/I agree to share these contact links/);
 assert.doesNotMatch(root.innerHTML,/name="contactShare" checked/);
 whatsapp.value='+12025550123';
 await form.onsubmit({preventDefault(){}});
 assert.equal(calls.length,0);assert.equal(focus,true);assert.match(status.textContent,/consent box/);
 consent.checked=true;telegram.value='example_contact';
 await form.onsubmit({preventDefault(){}});
 assert.deepEqual(calls[0],{share:true,whatsapp:'+12025550123',telegram:'example_contact'});
 assert.match(status.textContent,/Saved. Approved members/);
 consent.checked=false;
 await form.onsubmit({preventDefault(){}});
 assert.deepEqual(calls[1],{share:false});
 assert.equal(whatsapp.value,'');assert.equal(telegram.value,'');
 assert.match(status.textContent,/aren’t shared/);
 assert.equal(fieldset.disabled,false);
});

test('Only approved sessions show the home hero shortcut and its target stays on the member’s profile',async()=>{
 const home=readFileSync('web/index.html','utf8');
 const hero=home.match(/<section class="community-banner">[\s\S]*?<\/section>/)?.[0];
 assert.ok(hero,"The homepage has a hero");
 assert.match(hero,/quote of the day again<\/button><\/div><a class="hero-message-link" href="\/profile\/\?edit=contact" data-enable-messaging hidden><svg class="icon" aria-hidden="true" focusable="false"><use href="#chat"\/><\/svg>Enable messaging<\/a><\/section>$/);
 assert.equal((home.match(/data-enable-messaging hidden/g)||[]).length,1);
 const code=readFileSync('web/security-client.js','utf8');
 for(const role of ['Admin','Moderator','User','Visitor']){
  const link={hidden:true},listeners={},document={
   querySelector(){return null;},
   querySelectorAll(selector){return selector==='[data-enable-messaging]'?[link]:[];},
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
