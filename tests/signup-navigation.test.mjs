import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Join requests redirect to application status without any email confirmation step',async()=>{
 for(const verificationSent of [true,false]){
  const button={},status={},fields=new Map([['name','New member'],['community','Test community'],['country','India'],['communityStatus','Aurovilian'],['email','member@example.test'],['password','abc123'],['confirmPassword','abc123']]);let target,reset=false;const requests=[];
  const form={querySelector:()=>button,reset(){reset=true;}};
  const root={isConnected:true,querySelectorAll:()=>[],querySelector:selector=>selector==='#account-form'?form:status};
  const context={window:{AuroJoinSurvey:{bind:async()=>({prepare:()=>true,values:()=>({q1:1,q2:2,q3:8})})}},document:{querySelector:()=>root},URL,URLSearchParams,FormData:function(){return fields;},location:{search:'',origin:'https://community.test',assign(value){target=value;}},fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>url.endsWith('/config')?{configured:true,csrfToken:'test-csrf'}:{ok:true,verificationSent}};}};
  vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('create-account');await form.onsubmit({preventDefault(){}});
  assert.equal(target,'/account/?request=submitted');assert.equal(reset,true);assert.ok(requests.some(r=>r.url==='/api/auth/sign-up'));for(const request of requests){assert.equal(request.options.mode,'same-origin');assert.equal(request.options.referrerPolicy,'same-origin');assert.equal(request.options.redirect,'error');}
 }
});
test('Successful sign-in goes straight home, without stopping on Continue or accepting an external return target',async()=>{
 const fields=new Map([['email','member@example.test'],['password','abc123']]);let target,reset=false;const form={querySelector:()=>({}),setAttribute(){},reset(){reset=true;}};const root={isConnected:true,querySelectorAll:()=>[],querySelector:selector=>selector==='#account-form'?form:{}};
 const context={window:{},document:{querySelector:()=>root},URL,URLSearchParams,FormData:function(){return fields;},location:{search:'?return_to=https%3A%2F%2Fother.example',origin:'https://community.test',replace(value){target=value;}},fetch:async()=>({ok:true,json:async()=>({configured:true,csrfToken:'test-csrf',ok:true})})};
 vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('sign-in');await form.onsubmit({preventDefault(){}});assert.equal(target,'/');assert.equal(reset,false);
});
test('Approved account status redirects home while pending and suspended accounts retain their status screen',async()=>{
 for(const session of [{authenticated:true,role:'Admin'},{authenticated:true,role:'User'},{authenticated:true,role:'Moderator'},{authenticated:true,role:'Visitor',mode:'pending'},{authenticated:true,role:'Visitor',mode:'suspended'}]){
  let target;const state={innerHTML:'',append(){}};const root={isConnected:true,querySelectorAll:()=>[],querySelector:()=>state};const context={window:{AuroSecurity:{ready:Promise.resolve(session)}},document:{querySelector:()=>root,createElement:()=>({})},URL,URLSearchParams,location:{search:'',origin:'https://community.test',replace(value){target=value;}},fetch:async()=>({ok:true,json:async()=>({configured:true,csrfToken:'test-csrf'})})};
  vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('account');if(session.role==='Visitor'){assert.equal(target,undefined);assert.ok(!state.innerHTML.includes('Continue'));assert.match(state.innerHTML,session.mode==='pending'?/Thanks for registering an account on Auronet2!/:/Account access is paused/);}else assert.equal(target,'/');
 }
});
test('A shared post link returns to that post after sign-in',async()=>{
 const post='/posts/30ef1286-29f9-4a5f-84fd-e54c8861b5db/';let target;const fields=new Map([['email','member@example.test'],['password','abc123']]);const form={querySelector:()=>({}),setAttribute(){},reset(){}};const root={isConnected:true,querySelectorAll:()=>[],querySelector:selector=>selector==='#account-form'?form:{}};
 const context={window:{},document:{querySelector:()=>root},URL,URLSearchParams,FormData:function(){return fields;},location:{search:'?return_to='+encodeURIComponent(post),origin:'https://community.test',replace(value){target=value;}},fetch:async()=>({ok:true,json:async()=>({configured:true,csrfToken:'test-csrf',ok:true})})};
 vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('sign-in');await form.onsubmit({preventDefault(){}});assert.equal(target,post);
});
test('A valid approved session resumes a shared post without asking for another password',async()=>{for(const returnTo of ['/posts/30ef1286-29f9-4a5f-84fd-e54c8861b5db/','/news/30ef1286-29f9-4a5f-84fd-e54c8861b5db/','/notifications/','https://other.example/']){let target;const root={isConnected:true,querySelectorAll:()=>[],querySelector:()=>({})},context={window:{AuroSecurity:{ready:Promise.resolve({authenticated:true,role:'User'})}},document:{querySelector:()=>root},URL,URLSearchParams,location:{search:'?return_to='+encodeURIComponent(returnTo),origin:'https://community.test',replace(value){target=value;}},fetch:async()=>({ok:true,json:async()=>({configured:true,csrfToken:'test-csrf'})})};vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);await context.window.AuroAccount.bind('sign-in');assert.equal(target,returnTo.startsWith('/')?returnTo:'/');}});
