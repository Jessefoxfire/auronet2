import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
function harness({autofill=false,saved,hidden=false,lock=false,allowed=true}={}){
 const events={form:{},document:{},window:{}},timers=[],preferences=new Map();let submitted=0,reads=0;
 const input=value=>({value,matches:()=>autofill}),remember={checked:true,addEventListener:(name,fn)=>events.form['remember-'+name]=fn},form={isConnected:true,elements:{username:input(autofill?'member@example.test':''),password:input(autofill?'test-password':''),rememberDevice:remember},getAttribute:()=>null,checkValidity:()=>true,requestSubmit(){submitted++;},addEventListener:(name,fn)=>events.form[name]=fn};
 const document={hidden,hasFocus:()=>true,addEventListener:(name,fn)=>events.document[name]=fn},context={window:{addEventListener:(name,fn)=>events.window[name]=fn},document,navigator:{credentials:{get:async()=>{reads++;return saved;}}},location:{search:lock?'?reason=idle&idle_lock=1':''},localStorage:{getItem:key=>preferences.get(key),setItem:(key,value)=>preferences.set(key,value)},URLSearchParams,setTimeout:fn=>timers.push(fn)};
 vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);context.window.AuroAccount.bindAutomaticSignIn(form,{automaticSignInAllowed:allowed});return {form,document,events,timers,get submitted(){return submitted;},get reads(){return reads;},flush:async()=>{for(let i=0;i<12;i++)await Promise.resolve();}};
}
test('Browser-autofilled and saved credentials sign in once without a button click',async()=>{
 for(const options of [{autofill:true},{saved:{id:'member@example.test',password:'test-password'}}]){const h=harness(options);await h.flush();assert.equal(h.submitted,1);for(const fn of h.timers)await fn();h.events.form.change();await h.flush();assert.equal(h.submitted,1);}
});
test('No saved credentials, deliberate logout, and a hidden tab never auto-submit',async()=>{
 for(const options of [{},{autofill:true,allowed:false},{autofill:true,hidden:true}]){const h=harness(options);await h.flush();assert.equal(h.submitted,0);}
});
test('Idle sign-in waits for real user return and explicit logout stays locked',async()=>{
 const h=harness({autofill:true,lock:true});await h.flush();assert.equal(h.submitted,0);h.events.document.pointerdown({isTrusted:false});await h.flush();assert.equal(h.submitted,0);h.events.document.pointerdown({isTrusted:true});await h.flush();assert.equal(h.submitted,1);
 const logout=harness({autofill:true,allowed:false,lock:true});await logout.flush();assert.equal(logout.events.document.pointerdown,undefined);assert.equal(logout.submitted,0);
});
test('Typing a different account while credential lookup is pending prevents overwriting or automatic submission',async()=>{
 const h=harness({saved:{id:'old@example.test',password:'test-password'}});h.events.form.input({isTrusted:true,inputType:'insertText'});h.form.elements.username.value='new@example.test';await h.flush();assert.equal(h.form.elements.username.value,'new@example.test');assert.equal(h.submitted,0);
});
