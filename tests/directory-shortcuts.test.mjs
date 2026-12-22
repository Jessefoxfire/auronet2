import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync('web/directory-shortcuts.js','utf8');
test('Gas shortcut uses a purpose-labelled booking number, never the general office or another service',()=>{
 const context={window:{},document:{querySelector:()=>null}};vm.runInNewContext(code,context);
 const number=context.window.AuroDirectoryShortcuts.bookingNumber;
 const entry={name:'Auroville Gas Service',phone:'0413 2622000',contacts:[{kind:'email',label:'Bookings',value:'book@example.test'},{kind:'phone',label:'Office',value:'0413 2622000'},{kind:'phone',label:'Gas bottle booking',value:'+1 202 555 0142'}]};
 assert.equal(number([entry]),'+12025550142');assert.equal(number([{...entry,contacts:[]}]),'');assert.equal(number([{...entry,name:'Another gas service'}]),'');assert.equal(number([entry,entry]),'');assert.equal(number([{...entry,contacts:[{kind:'phone',label:'Bookings',value:'javascript:123456789'}]}]),'');
});
test('Gas shortcut remains available without a search field and refreshes only for approved members',async()=>{
 async function setup(role){
  const link={hidden:true},plumber={hidden:true},listeners={},requests=[];
  const root={querySelector:selector=>selector==='.home-gas-booking'?link:selector==='.home-plumber'?plumber:null};
  let entries=[{name:'Auroville Gas Service',contacts:[{kind:'phone',label:'Bookings',value:'+1 202 555 0142'}]}];
  const context={document:{querySelector:()=>root,addEventListener(name,fn){listeners[name]=fn;}},window:{addEventListener(name,fn){listeners[name]=fn;},AuroSecurity:{ready:Promise.resolve({role}),async request(url){requests.push(url);return {entries};}}}};
  vm.runInNewContext(code,context);await new Promise(resolve=>setImmediate(resolve));
  return {link,plumber,listeners,requests,setEntries(value){entries=value;}};
 }
 const member=await setup('User');assert.equal(member.link.hidden,false);assert.equal(member.plumber.hidden,false);assert.equal(member.link.href,'tel:+12025550142');
 member.setEntries([]);await member.listeners['auronet:directory-saved']();assert.match(member.link.href,/^\/directory\//);assert.ok(!member.link.href.startsWith('tel:'));
 const visitor=await setup('Visitor');assert.equal(visitor.link.hidden,true);assert.equal(visitor.plumber.hidden,true);assert.equal(visitor.requests.length,0);
 const pending=await setup('Guest');assert.equal(pending.plumber.hidden,true);assert.equal(pending.requests.length,0);
});

test('Plumber shortcut sits directly after Gas and finds all directory matches without dialling anyone',()=>{
 const html=fs.readFileSync('web/index.html','utf8');
 assert.match(html,/<span>Gas booking<\/span><\/a><a class="home-plumber" href="\/directory\/\?kind=all&amp;q=plumber"[^>]*hidden>/);
 assert.match(html,/<span>Plumber<\/span><\/a><a class="home-emergency-call"/);
});
