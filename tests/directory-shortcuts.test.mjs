import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync('web/directory-shortcuts.js','utf8');
test('Gas and Plumber open directory listings without fetching phone numbers, approved members only',async()=>{
 async function setup(role){
  const gas={hidden:true,href:'/directory/?kind=units&q=Auroville%20Gas%20Service'},plumber={hidden:true,href:'/directory/?kind=all&q=plumber'},requests=[];
  const root={querySelector:selector=>selector==='.home-gas-booking'?gas:selector==='.home-plumber'?plumber:null};
  const context={document:{querySelector:()=>root},window:{AuroSecurity:{ready:Promise.resolve({role}),async request(url){requests.push(url);throw Error('No request expected');}}}};
  vm.runInNewContext(code,context);await new Promise(resolve=>setImmediate(resolve));
  return {gas,plumber,requests};
 }
 for(const role of ['Admin','Moderator','User','Visitor','Guest']){
  const {gas,plumber,requests}=await setup(role),enabled=['Admin','Moderator','User'].includes(role);
  assert.equal(gas.hidden,!enabled);assert.equal(plumber.hidden,!enabled);
  assert.equal(gas.href,'/directory/?kind=units&q=Auroville%20Gas%20Service');
  assert.equal(plumber.href,'/directory/?kind=all&q=plumber');
  assert.equal(requests.length,0);
 }
});
test('Both service shortcuts are directory links, and Ambulance remains an emergency call',()=>{
 const html=fs.readFileSync('web/index.html','utf8');
 assert.match(html,/<a class="home-gas-booking" href="\/directory\/\?kind=units&amp;q=Auroville%20Gas%20Service"[^>]*hidden>/);
 assert.match(html,/<span>Gas booking<\/span><\/a><a class="home-plumber" href="\/directory\/\?kind=all&amp;q=plumber"[^>]*hidden>/);
 assert.match(html,/<span>Plumber<\/span><\/a><a class="home-emergency-call" href="tel:/);
});
