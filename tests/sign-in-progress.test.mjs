import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function harness(){
 const button={textContent:'Sign in'},status={},progress={hidden:true},attributes={},fields=new Map([['email','member@example.test'],['password','test-password']]);
 let resetCount=0,requests=0,resolveRequest,target;
 const response=new Promise(resolve=>resolveRequest=resolve),form={querySelector:()=>button,setAttribute(name,value){attributes[name]=value;},reset(){resetCount++;fields.clear();}};
 const root={isConnected:true,querySelectorAll:()=>[],querySelector:selector=>selector==='#account-form'?form:selector==='.account-progress'?progress:status};
 const context={window:{},document:{querySelector:()=>root},URL,URLSearchParams,FormData:function(){return fields;},location:{search:'',origin:'https://community.test',replace(value){target=value;}},fetch:async url=>{
  if(url.endsWith('/config'))return {ok:true,json:async()=>({configured:true,csrfToken:'test-csrf'})};
  requests++;return response;
 }};
 vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);
 return {context,form,button,status,progress,attributes,fields,resolveRequest,get requests(){return requests;},get resetCount(){return resetCount;},get target(){return target;}};
}
test('Sign-in immediately shows progress, preserves credentials and prevents duplicate submissions',async()=>{
 const h=harness();await h.context.window.AuroAccount.bind('sign-in');
 const pending=h.form.onsubmit({preventDefault(){}});
 assert.equal(h.button.textContent,'Signing you in…');assert.equal(h.button.disabled,true);assert.equal(h.attributes['aria-busy'],'true');assert.equal(h.progress.hidden,false);
 assert.equal(h.fields.get('email'),'member@example.test');assert.equal(h.fields.get('password'),'test-password');
 await h.form.onsubmit({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.equal(h.requests,1);
 h.resolveRequest({ok:true,json:async()=>({ok:true})});await pending;
 assert.equal(h.target,'/');assert.equal(h.resetCount,0);assert.equal(h.button.disabled,true);assert.equal(h.progress.hidden,false);
 assert.equal(h.status.textContent,'Signed in. Opening Auronet2…');
});
test('Failed sign-in restores the button and hides progress without emptying the fields',async()=>{
 const h=harness();await h.context.window.AuroAccount.bind('sign-in');const pending=h.form.onsubmit({preventDefault(){}});
 h.resolveRequest({ok:false,json:async()=>({error:'Check your email and password.'})});await pending;
 assert.equal(h.target,undefined);assert.equal(h.resetCount,0);assert.equal(h.button.textContent,'Sign in');assert.equal(h.button.disabled,false);
 assert.equal(h.attributes['aria-busy'],'false');assert.equal(h.progress.hidden,true);assert.equal(h.fields.get('email'),'member@example.test');assert.equal(h.fields.get('password'),'test-password');
 assert.equal(h.status.textContent,'Check your email and password.');
});
