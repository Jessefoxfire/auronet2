import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Password reset search matches names and email, shows result cards, clears stale selections, and sends only the chosen user',async()=>{
 const search={value:''},selection={value:''},results={},button={},status={},requests=[],confirmations=[];
 const form={elements:{memberSearch:search,member:selection},querySelector:selector=>selector==='button[type="submit"]'?button:selector==='[data-reset-results]'?results:status};
 const choose=value=>results.onchange({target:{name:'resetChoice',checked:true,value}});
 const context={escapeHTML:value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),document:{querySelectorAll:()=>[],querySelector:()=>null},window:{confirm:message=>{confirmations.push(message);return true;},AuroSecurity:{ready:Promise.resolve({role:'Admin'}),request:async(path,options)=>{requests.push({path,...options});return {message:'Reset email sent.'};}}}};
 vm.runInNewContext(fs.readFileSync('web/management.js','utf8'),context);
 context.window.AuroManagement.bindPasswordReset(form,[{id:'one',name:'Renée Allen',email:'renee@example.test',version:3},{id:'two',name:'Jesse Fox',email:'booking@example.test',version:7}]);
 assert.equal(button.disabled,true);assert.equal(results.hidden,true);search.value='RENEE';search.oninput();assert.ok(results.innerHTML.includes('Renée Allen'));assert.ok(!results.innerHTML.includes('Jesse Fox'));
 assert.equal(results.hidden,false);assert.match(results.innerHTML,/type="radio"/);assert.match(results.innerHTML,/renee@example.test/);assert.match(results.innerHTML,/href="\/admin\/users\/\?edit=one#member-form"/);assert.match(results.innerHTML,/Edit user: Renée Allen/);choose('one');assert.equal(button.disabled,false);
 search.value='booking@';search.oninput();assert.equal(selection.value,'');assert.equal(button.disabled,true);assert.ok(results.innerHTML.includes('Jesse Fox'));assert.ok(!results.innerHTML.includes('Renée Allen'));
 await form.onsubmit({preventDefault(){}});assert.equal(requests.length,0);
 choose('two');await form.onsubmit({preventDefault(){}});assert.equal(requests.length,1);assert.equal(requests[0].path,'/api/admin/users/two/reset-password');assert.equal(requests[0].data.version,7);assert.match(confirmations[0],/booking@example.test/);assert.equal(status.textContent,'Reset email sent.');
 search.value='not-a-member';search.oninput();assert.equal(selection.value,'');assert.equal(results.innerHTML,'');assert.equal(button.disabled,true);assert.match(status.textContent,/No users match/);
 search.value='';search.onsearch();assert.equal(results.hidden,true);assert.equal(results.innerHTML,'');assert.equal(button.disabled,true);
});
