import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync('web/auth-page.js','utf8');
test('A shared-link session check resumes the signed-in user without rendering a password form',async()=>{
 let resolve,target,forms=0;const page={innerHTML:''},context={window:{AuroSecurity:{ready:new Promise(r=>resolve=r)},AuroAccount:{markup(){forms++;return 'form';},bind(){},signInTarget:()=>'/posts/shared/'}},document:{querySelector:()=>page},location:{pathname:'/sign-in/',replace(url){target=url;}}};
 vm.runInNewContext(script,context);assert.match(page.innerHTML,/Checking your existing session/);assert.equal(forms,0);resolve({authenticated:true,role:'User'});await new Promise(r=>setImmediate(r));assert.equal(target,'/posts/shared/');assert.equal(forms,0);
});
test('Only a missing session renders sign-in; a connection failure offers reconnect instead',async()=>{
 for(const fail of [false,true]){let forms=0;const controls={},page={innerHTML:'',querySelector(s){if(s==='h1')return {textContent:'Sign in'};return controls[s]||={};}},context={window:{AuroSecurity:{ready:fail?Promise.reject(Error('Offline')):Promise.resolve({authenticated:false})},AuroAccount:{markup(){forms++;return '<h1>Sign in</h1>';},bind(){}}},document:{querySelector:()=>page},location:{pathname:'/sign-in/'}};vm.runInNewContext(script,context);await new Promise(r=>setImmediate(r));assert.equal(forms,fail?0:1);if(fail)assert.match(page.innerHTML,/Try reconnecting/);}
});
