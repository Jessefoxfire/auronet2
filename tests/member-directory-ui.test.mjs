import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Directory removes its text search while preserving query deep links and tab routing',async()=>{
 const category={value:''},address={value:''},status={},results={replaceChildren(){},querySelectorAll:()=>[]},source={},prev={},next={},position={},route={dataset:{routeKey:'/directory/'}},buttons=['people','units'].map(kind=>({dataset:{kind},setAttribute(){}})),requests=[],location={href:'https://test.example/directory/?q=repair+workshop',pathname:'/directory/',search:'?q=repair+workshop'};
 const nodes={'[data-category]':category,'[data-address]':address,'.directory-status':status,'.directory-results':results,'.directory-source':source,'[data-prev]':prev,'[data-next]':next,'[data-page]':position};
 const root={isConnected:true,querySelector:s=>nodes[s],querySelectorAll:()=>buttons,closest:()=>route},data={kind:'people',copiedAt:'2026-12-03',sourceUrl:'https://aiis.auroville.org.in/directory',counts:{people:1,units:1},total:0,page:1,pages:1,entries:[],categories:[],addresses:[]};
 const context={URL,URLSearchParams,location,history:{replaceState(_a,_b,url){const u=new URL(url,location.href);location.href=u.href;location.pathname=u.pathname;location.search=u.search;}},window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),async request(url){requests.push(url);return data;}}}};vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);const directory=context.window.AuroMemberDirectory;directory.bind(root);await new Promise(resolve=>setImmediate(resolve));
 assert.doesNotMatch(directory.markup(),/type="search"/);assert.equal(new URL('https://test.example'+requests.at(-1)).searchParams.get('q'),'repair workshop');
 buttons[1].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(route.dataset.routeKey,'/directory/?kind=units&q=repair+workshop');assert.equal(new URL('https://test.example'+requests.at(-1)).searchParams.get('kind'),'units');
});
test('Directory detail shows linked listings or a name-only fallback and opens messaging using the member ID',async()=>{
 const cases=[
  {search:'?member=member-1',response:{name:'Jules O’Neil',entry:null},request:'/api/member-search/member-1/entry',match:/Message Jules O’Neil/,message:true},
  {search:'?member=member-2',response:{name:'Sam',entry:{name:'Sam from AIIS',address:'Aspiration'}},request:'/api/member-search/member-2/entry',match:/Aspiration/,message:true},
  {search:'?kind=units&entry=unit-1',response:{entry:{name:'Community workshop'}},request:'/api/directory?kind=units&entry=unit-1',match:/Community workshop/}
 ];
 for(const example of cases){
  const status={},message={},results={querySelectorAll:()=>[],querySelector:()=>example.message?message:null};let requested,sent;
  const root={isConnected:true,classList:{add:name=>assert.equal(name,'directory-detail')},querySelector:s=>({'.directory-status':status,'.directory-results':results})[s]};
  const context={URL,URLSearchParams,location:{href:'https://test.example/directory/'+example.search},window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),async request(url){requested=url;return example.response;}},AuroMemberContact:{async openByMember(...args){sent=args;}}}};
  vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);context.window.AuroMemberDirectory.bind(root);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requested,example.request);assert.match(results.innerHTML,example.match);assert.match(status.innerHTML,/href="\/\?search=1"[^>]*>← Back to search/);
  if(example.message){await message.onclick();assert.deepEqual(sent,[new URL(context.location.href).searchParams.get('member'),example.response.name,message]);}else assert.doesNotMatch(results.innerHTML,/data-message-member/);
 }
});
test('Directory contact buttons use direct email and international WhatsApp links without treating local landlines as mobile numbers',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);const actions=context.window.AuroMemberDirectory.contactActions;
 const html=actions({name:'Member',email:'one@example.test\ntwo@example.test',phone:'9486623749\n+33 6 12 34 56 78\n0044 7700 900123\n0413 2622000'});
 assert.match(html,/href="mailto:one@example.test"/);assert.match(html,/href="mailto:two@example.test"/);assert.match(html,/https:\/\/wa.me\/919486623749/);assert.match(html,/https:\/\/wa.me\/33612345678/);assert.match(html,/https:\/\/wa.me\/447700900123/);assert.ok(!html.includes('wa.me/0413'));assert.match(html,/WhatsApp 2/);assert.match(html,/Email 2/);assert.equal(actions({name:'Member',email:'None',phone:'None'}),'');assert.equal(actions({name:'Member',email:'javascript:alert(1)',phone:'call the office'}),'');assert.ok(!actions({name:'<script>',email:'one@example.test'}).includes('<script>'));
});
test('Telegram is shown on opted-in cards and opens the Telegram-only contact dialog',async()=>{
 const status={},message={},telegram={},opened=[];
 const results={querySelectorAll:()=>[],querySelector:s=>s==='[data-message-member]'?message:s==='[data-directory-telegram]'?telegram:null};
 const root={isConnected:true,classList:{add(){}},querySelector:s=>({'.directory-status':status,'.directory-results':results})[s]};
 const record={name:'Example Member',email:'member@example.test',phone:'9876543210'};
 let response={entry:record,messageMember:{id:'owner',name:'Example Member',telegram:true}};
 const context={URL,URLSearchParams,location:{href:'https://test.example/directory/?entry=one'},window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),request:async()=>response},AuroMemberContact:{openByMember:(...args)=>opened.push(args)}}};
 vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);
 context.window.AuroMemberDirectory.bind(root);await new Promise(setImmediate);
 assert.match(results.innerHTML,/Email<\/a>[\s\S]*WhatsApp<\/a>[\s\S]*data-directory-telegram[^>]*>[\s\S]*Telegram<\/button>/);
 telegram.onclick();
 assert.deepEqual(opened,[['owner','Example Member',telegram,'telegram']]);
 response={entry:record,myTelegram:{mode:'request',visible:false}};
 context.window.AuroMemberDirectory.bind(root);await new Promise(setImmediate);
 assert.match(results.innerHTML,/href="\/profile\/\?edit=contact"[^>]*>[\s\S]*Telegram requests on/);
 assert.match(results.innerHTML,/Only you can see this status/);
 assert.doesNotMatch(results.innerHTML,/data-directory-telegram|data-message-member/);
});
test('Emergency contacts are prominent before directory tools and preserve the verified dial strings',()=>{const context={window:{}};vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);const directory=context.window.AuroMemberDirectory,contacts=directory.emergencyContacts;assert.equal(contacts.length,8);const byName=new Map(contacts.map(contact=>[contact.name,contact.dial]));assert.equal(byName.get('Auroville Ambulance'),'+919442224680');assert.equal(byName.get('Auroville Safety & Security'),'+919443090107');assert.equal(byName.get('India emergency response'),'112');assert.equal(byName.get('Tamil Nadu ambulance'),'108');assert.equal(byName.get('Auroville Police Station'),'+914132677318');assert.equal(byName.get('Vanur Fire Station'),'+914132677368');assert.ok(contacts.every(contact=>contact.source.startsWith('https://')&&/^\+?\d+$/.test(contact.dial)));const html=directory.markup();assert.ok(html.indexOf('data-emergency-contacts')<html.indexOf('directory-import'));assert.match(html,/href="tel:\+919442224680"/);});
test('Labelled contacts show their purposes with direct call, email and WhatsApp actions',()=>{const context={window:{}};vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);const directory=context.window.AuroMemberDirectory,record={name:'Service',email:'office@example.test',phone:'0413 2622452',contacts:[{kind:'phone',label:'Bookings',value:'0413 2622453'},{kind:'phone',label:'Mobile bookings',value:'9876543210'},{kind:'email',label:'Reservations',value:'booking@example.test'}]},html=directory.contacts(record),actions=directory.contactActions(record);assert.match(html,/Bookings/);assert.match(html,/href="tel:04132622453"/);assert.match(html,/Reservations/);assert.match(html,/href="mailto:booking@example.test"/);assert.match(actions,/WhatsApp · Mobile bookings/);assert.match(actions,/wa.me\/919876543210/);assert.match(actions,/Email · Reservations/);assert.ok(!actions.includes('wa.me/0413'));assert.match(html,/office@example.test/);assert.ok(!directory.contacts({...record,contacts:[{kind:'phone',label:'<img src=x onerror=alert(1)>',value:'9876543210'}]}).includes('<img'));});

test('A contact card lists active offer links and renders the supplied title as text',async()=>{
 const status={},results={querySelectorAll:()=>[],querySelector:()=>null};
 const root={isConnected:true,classList:{add(){}},querySelector:s=>({'.directory-status':status,'.directory-results':results})[s]};
 const id='22222222-2222-4222-8222-222222222222',entry={name:'Seller'};
 const data={entry,marketplaceListings:[{id,title:'Guitar <b>stand</b>',kind:'Sell',pricePaise:120000},{id:'javascript:alert(1)',title:'Invalid link',kind:'Sell'}]};
 const context={URL,URLSearchParams,location:{href:'https://test.example/directory/?entry=31'},window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),request:async()=>data}}};
 vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);
 context.window.AuroMemberDirectory.bind(root);await new Promise(setImmediate);
 assert.match(results.innerHTML,/Marketplace listings/);
 assert.ok(results.innerHTML.includes('href="/buy-sell-donate/?listing='+id+'"'));
 assert.match(results.innerHTML,/Guitar &lt;b&gt;stand&lt;\/b&gt;/);assert.doesNotMatch(results.innerHTML,/javascript:|data-message-member/);
 data.marketplaceListings=[];context.window.AuroMemberDirectory.bind(root);await new Promise(setImmediate);
 assert.doesNotMatch(results.innerHTML,/Marketplace listings/);
});
