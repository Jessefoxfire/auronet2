import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Password reset search matches names and email, clears hidden selections, and sends only the chosen user',async()=>{
 const search={value:''},select={value:''},button={},status={},requests=[],confirmations=[];
 const form={elements:{memberSearch:search,member:select},querySelector:selector=>selector==='button'?button:status};
 const context={escapeHTML:value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),document:{querySelectorAll:()=>[],querySelector:()=>null},window:{confirm:message=>{confirmations.push(message);return true;},AuroSecurity:{ready:Promise.resolve({role:'Admin'}),request:async(path,options)=>{requests.push({path,...options});return {message:'Reset email sent.'};}}}};
 vm.runInNewContext(fs.readFileSync('web/management.js','utf8'),context);
 context.window.AuroManagement.bindPasswordReset(form,[{id:'one',name:'Renée Allen',email:'renee@example.test',version:3},{id:'two',name:'Jesse Fox',email:'booking@example.test',version:7}]);
 assert.equal(button.disabled,true);search.value='RENEE';search.oninput();assert.ok(select.innerHTML.includes('Renée Allen'));assert.ok(!select.innerHTML.includes('Jesse Fox'));
 select.value='one';select.onchange();assert.equal(button.disabled,false);
 search.value='booking@';search.oninput();assert.equal(select.value,'');assert.equal(button.disabled,true);assert.ok(select.innerHTML.includes('Jesse Fox'));assert.ok(!select.innerHTML.includes('Renée Allen'));
 await form.onsubmit({preventDefault(){}});assert.equal(requests.length,0);
 select.value='two';select.onchange();await form.onsubmit({preventDefault(){}});assert.equal(requests.length,1);assert.equal(requests[0].path,'/api/admin/users/two/reset-password');assert.equal(requests[0].data.version,7);assert.match(confirmations[0],/booking@example.test/);assert.equal(status.textContent,'Reset email sent.');
 search.value='not-a-member';search.oninput();assert.equal(select.value,'');assert.equal(select.disabled,true);assert.equal(button.disabled,true);assert.match(status.textContent,/No users match/);
 search.value='';search.onsearch();assert.equal(select.disabled,false);assert.ok(select.innerHTML.includes('Renée Allen'));assert.ok(select.innerHTML.includes('Jesse Fox'));assert.equal(button.disabled,true);
});
