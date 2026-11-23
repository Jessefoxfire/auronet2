import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Join requests redirect to application status without any email confirmation step',async()=>{
 for(const verificationSent of [true,false]){
  const button={},status={},fields=new Map([['name','New member'],['community','Test community'],['country','India'],['communityStatus','Aurovilian'],['email','member@example.test'],['password','abc123'],['confirmPassword','abc123']]);let target,reset=false;const requests=[];
  const form={querySelector:()=>button,reset(){reset=true;}};
  const root={isConnected:true,querySelectorAll:()=>[],querySelector:selector=>selector==='#account-form'?form:status};
  const context={window:{},document:{querySelector:()=>root},URL,URLSearchParams,FormData:function(){return fields;},location:{search:'',origin:'https://community.test',assign(value){target=value;}},fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>url.endsWith('/config')?{configured:true,csrfToken:'test-csrf'}:{ok:true,verificationSent}};}};
  vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('create-account');await form.onsubmit({preventDefault(){}});
  assert.equal(target,'/account/?request=submitted');assert.equal(reset,true);assert.ok(requests.some(r=>r.url==='/api/auth/sign-up'));for(const request of requests){assert.equal(request.options.mode,'same-origin');assert.equal(request.options.referrerPolicy,'same-origin');assert.equal(request.options.redirect,'error');}
 }
});
