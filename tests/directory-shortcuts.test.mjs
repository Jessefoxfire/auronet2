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
test('Gas shortcut hides on typing, restores on clearing, refreshes saved contacts, and is unavailable to visitors',async()=>{
 async function setup(role){
  const input={value:'',addEventListener(name,fn){this[name]=fn;}},link={hidden:true},wrap={classList:{toggle(_name,value){this.shown=value;}}},listeners={},requests=[];
  const root={querySelector:selector=>({'[name="q"]':input,'.home-gas-booking':link,'.home-directory-input':wrap})[selector]};
  let entries=[{name:'Auroville Gas Service',contacts:[{kind:'phone',label:'Bookings',value:'+1 202 555 0142'}]}];
  const context={document:{querySelector:()=>root,addEventListener(name,fn){listeners[name]=fn;}},window:{addEventListener(name,fn){listeners[name]=fn;},AuroSecurity:{ready:Promise.resolve({role}),async request(url){requests.push(url);return {entries};}}}};
  vm.runInNewContext(code,context);await new Promise(resolve=>setImmediate(resolve));
  return {input,link,wrap,listeners,requests,setEntries(value){entries=value;}};
 }
 const member=await setup('User');assert.equal(member.link.hidden,false);assert.equal(member.link.href,'tel:+12025550142');
 member.input.value='gas';member.input.input();assert.equal(member.link.hidden,true);assert.equal(member.wrap.classList.shown,false);
 member.input.value='';member.input.search();assert.equal(member.link.hidden,false);
 member.setEntries([]);await member.listeners['auronet:directory-saved']();assert.match(member.link.href,/^\/directory\//);assert.ok(!member.link.href.startsWith('tel:'));
 const visitor=await setup('Visitor');assert.equal(visitor.link.hidden,true);assert.equal(visitor.requests.length,0);
});
