import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import app from '../dist/server/index.js';
import {setup} from './support.mjs';
const identity={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
test('The new social URL and legacy blogs URL preserve existing posts and protected bootstrap access',async()=>{
 const h=setup(),request=(path,method='GET',body,csrf,who=identity)=>app.fetch(new Request('https://social.test'+path,{method,headers:{...who,...(method==='GET'?{}:{origin:'https://social.test','sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':csrf})},...(body?{body:JSON.stringify(body)}:{})}),h.env,{});
 try{const session=await(await request('/api/session')).json(),created=await request('/api/content','POST',{title:'An existing personal story',body:'A community story from before the redesign.',type:'Blog',visibility:'Public',group:''},session.csrfToken);assert.equal(created.status,201);const id=(await created.json()).post.id;
  for(const path of ['/social/','/blogs/']){const r=await request(path);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private, no-store/);const html=await r.text(),state=JSON.parse(html.match(/id="auronet-bootstrap">([\s\S]*?)<\/script>/)[1]);assert.equal(state.posts.find(post=>post.id===id).body,'A community story from before the redesign.');assert.match(html,/href="\/social\/">Auronet Social/);const guest=await request(path,'GET',undefined,undefined,{});assert.equal(guest.status,302);assert.ok(!(await guest.text()).includes('A community story from before the redesign.'));}
 }finally{h.sqlite.close();}
});
test('Inline conversations have distinct accessible IDs when several social posts are open',()=>{
 const context={window:{AuroPostEditor:{emojiMarkup:()=>''}}};vm.runInNewContext(fs.readFileSync('web/post-comments.js','utf8'),context);const a=context.window.AuroPostComments.markup('first'),b=context.window.AuroPostComments.markup('second');assert.match(a,/for="post-comment-first"/);assert.match(a,/id="post-comment-first"/);assert.match(b,/id="post-comment-second"/);assert.match(a,/aria-labelledby="post-comments-title-first"/);assert.match(b,/id="post-comments-title-second"/);assert.equal(context.window.AuroPostComments.markup().includes('id="comments"'),true);
});
test('Social pages use their own manifest, and sign-in retains the Social destination',async()=>{
 const h=setup();try{const headers=identity;const response=await app.fetch(new Request('https://social.test/social/',{headers}),h.env,{}),html=await response.text();assert.equal(response.status,200);assert.match(html,/href="\/social\/manifest.webmanifest"/);assert.match(html,/name="auronet-app" content="social"/);assert.match(html,/social-apple-touch.png/);const login=await app.fetch(new Request('https://social.test/sign-in/?return_to=%2Fsocial%2F'),h.env,{});assert.match(await login.text(),/href="\/social\/manifest.webmanifest"/);
 const context={window:{},document:{querySelector:()=>null},location:{search:'?return_to=%2Fsocial%2F'},URLSearchParams};vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);assert.equal(context.window.AuroAccount.signInTarget(),'/social/');context.location.search='?return_to=https%3A%2F%2Fother.test%2Fsocial%2F';assert.equal(context.window.AuroAccount.signInTarget(),'/');
 }finally{h.sqlite.close();}
});
