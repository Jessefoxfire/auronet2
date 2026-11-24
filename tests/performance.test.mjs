import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {createNewsletterSearch} from '../server/newsletter-search.js';
import {setup} from './support.mjs';
import builtApp from '../dist/server/index.js';
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},origin='https://app.test';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('Community posts render while newsletter, radio and private-feed requests are still pending',async()=>{
 const source=fs.readFileSync('web/app.js','utf8'),boot=source.slice(source.indexOf('window.AuroSecurity.ready.then(session=>{'),source.indexOf('\n\nfunction renderRadio()')),paint=source.slice(source.indexOf('function paintManagedPosts(){'),source.indexOf('\n\nwindow.refreshPublishingGroups='));let resolveContent,painted=0;const calls=[],context={data:null,postsReady:false,managedPosts:[],snapshotGroupPosts:[],groupPosts:[],newsletterIssues:[],issues:[],episodes:[],window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),request(path){calls.push(path);return path==='/api/content'?new Promise(resolve=>resolveContent=resolve):new Promise(()=>{});}},refreshPublishingGroups:async()=>{},applySiteCopy(){},dispatchEvent(){}},fetch:()=>new Promise(()=>{}),render(){painted++;},renderSidebar(){},CustomEvent:class{},Intl,Date};
 vm.runInNewContext(paint+'\n'+boot,context);await tick();assert.equal(calls[0],'/api/content');resolveContent({posts:[{id:'one',author:'Member',title:'Welcome',type:'General',status:'Published',visibility:'Public',updatedAt:Date.now()}]});await tick();assert.equal(painted,1);assert.equal(context.data.discussions[0].title,'Welcome');assert.ok(calls.includes('/api/news-notes/issues'));
});
test('Concurrent readers share one network request, while writes and later reads remain fresh',async()=>{
 let reads=0,writes=0,resolveRead;const context={window:{addEventListener(){},dispatchEvent(){}},document:{hidden:false,querySelector(){return null;},querySelectorAll(){return [];},addEventListener(){}},URLSearchParams,location:{},fetch:async(path,options)=>{if(path==='/api/session')return Response.json({authenticated:true,role:'User',csrfToken:'csrf'});if(options.method==='GET'){reads++;return new Promise(resolve=>resolveRead=()=>resolve(Response.json({posts:[]})));}writes++;return Response.json({saved:true});}};
 vm.runInNewContext(fs.readFileSync('web/security-client.js','utf8'),context);await context.window.AuroSecurity.ready;
 const a=context.window.AuroSecurity.request('/api/content'),b=context.window.AuroSecurity.request('/api/content');await tick();assert.equal(reads,1);resolveRead();await Promise.all([a,b]);
 await Promise.all([context.window.AuroSecurity.request('/api/content',{method:'POST',data:{}}),context.window.AuroSecurity.request('/api/content',{method:'POST',data:{}})]);assert.equal(writes,2);
 const fresh=context.window.AuroSecurity.request('/api/content');await tick();assert.equal(reads,2);resolveRead();await fresh;
});
test('A protected page supplies a safe initial session and visible posts without exposing them to visitors',async()=>{
 const h=setup(),html='<html><head></head><body></body></html>',app=createWorker({assets:{'/index.html':{type:'text/html',body:Buffer.from(html).toString('base64')}},routes:{'/':'/index.html'},privateData:{groups:[]}});
 const request=(path,method='GET',data,csrf,identity=owner,ctx={})=>app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':csrf})},...(data?{body:JSON.stringify(data)}:{})}),h.env,ctx);
 try{const session=await (await request('/api/session')).json();await request('/api/profile','PUT',{kind:'emoji',emoji:'🦊'},session.csrfToken);await request('/api/content','POST',{title:'Welcome',body:'Safe </script><script>bad()</script> text',type:'Article',visibility:'Public',group:''},session.csrfToken);
  const response=await request('/'),body=await response.text(),match=body.match(/<script nonce="[^"]+" type="application\/json" id="auronet-bootstrap">([\s\S]*?)<\/script>/);assert.ok(match);assert.ok(!match[1].includes('<'));const state=JSON.parse(match[1]);assert.equal(state.session.authenticated,true);assert.equal(state.posts[0].title,'Welcome');assert.equal(state.posts[0].authorAvatar.emoji,'🦊');assert.match(state.posts[0].body,/<script>/);assert.match(response.headers.get('cache-control'),/private, no-store/);assert.equal(state.session.idToken,undefined);
  const visitor=await request('/','GET',undefined,undefined,{});assert.equal(visitor.status,302);assert.ok(!(await visitor.text()).includes('Welcome'));
  let requests=0;const node={textContent:match[1],remove(){}},context={window:{addEventListener(){},dispatchEvent(){}},document:{querySelector:()=>node,querySelectorAll:()=>[],addEventListener(){}},fetch:async()=>{requests++;return Response.json({posts:[]});}};vm.runInNewContext(fs.readFileSync('web/security-client.js','utf8'),context);await context.window.AuroSecurity.ready;const content=await context.window.AuroSecurity.request('/api/content');assert.equal(content.posts[0].title,'Welcome');assert.equal(requests,0);await context.window.AuroSecurity.request('/api/content');assert.equal(requests,1);
 }finally{h.sqlite.close();}
});
test('Saving and publishing finish after the database commit while the protected backup completes afterward',async()=>{
 const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[]}}),jobs=[],ctx={waitUntil(p){jobs.push(p);}},put=h.env.BUCKET.put;let release,backupStarted=false;const blocked=new Promise(resolve=>release=resolve);
 const request=(path,method='GET',data,csrf,context={})=>app.fetch(new Request(origin+path,{method,headers:{...owner,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':csrf})},...(data?{body:JSON.stringify(data)}:{})}),h.env,context);
 try{const session=await (await request('/api/session')).json();h.env.BUCKET.put=async(key,value)=>{if(key.startsWith('management-backups/')){backupStarted=true;await blocked;}return put(key,value);};
  let timer;const response=await Promise.race([request('/api/content','POST',{title:'Quick save',body:'A committed post.',type:'Article',visibility:'Public',group:''},session.csrfToken,ctx),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Publishing waited for backup')),2000))]);clearTimeout(timer);assert.equal(response.status,201);const post=(await response.json()).post;assert.equal(jobs.length,1);assert.equal((await (await request('/api/content')).json()).posts[0].id,post.id);await tick();assert.equal(backupStarted,true);
  const edited=await request('/api/content/'+post.id,'PUT',{title:'Edited quickly',body:post.body,version:post.version},session.csrfToken,ctx);assert.equal(edited.status,200);assert.equal((await edited.json()).backupPending,true);release();await Promise.all(jobs);assert.ok([...h.objects.keys()].some(key=>key.startsWith('management-backups/')));
 }finally{release();await Promise.allSettled(jobs);h.sqlite.close();}
});
test('Newsletter metadata and PDF selection do not decompress or transfer the full search index',async()=>{
 const h=setup(),index=createNewsletterSearch({HttpError:Error,json:Response.json}),privateData={newsNotesIndexGzip:'intentionally-not-a-gzip',newsNotesMetadata:[{issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'https://auroville.org/current.pdf',mobileUrl:'https://auroville.org/mobile.pdf',pageNumbers:[1,2]}]};
 try{await h.env.DB.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?)').bind('news-notes-pages:1158',JSON.stringify({issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'https://auroville.org/current.pdf',pages:[{pageNumber:2,text:'Existing page'},{pageNumber:3,text:'New page'}]})).run();const result=await index.metadata(h.env,privateData);assert.equal(result[0].indexedPages,3);assert.equal(result[0].mobileUrl,'https://auroville.org/mobile.pdf');assert.ok(!JSON.stringify(result).includes('Existing page'));assert.equal((await index.issue(h.env,privateData,1158)).pdfUrl,'https://auroville.org/current.pdf');}finally{h.sqlite.close();}
});
test('The built application loads one ordered script and one stylesheet, both still protected',async()=>{
 const h=setup();try{const response=await builtApp.fetch(new Request(origin+'/',{headers:owner}),h.env,{}),html=await response.text(),scripts=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)],styles=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)];assert.equal(response.status,200);assert.equal(scripts.length,1);assert.equal(styles.length,1);
  for(const file of [scripts[0][1],styles[0][1]]){assert.match(file,/^\/assets\/app-[a-f0-9]{12}\.(js|css)$/);assert.equal((await builtApp.fetch(new Request(origin+file,{headers:owner}),h.env,{})).status,200);assert.equal((await builtApp.fetch(new Request(origin+file),h.env,{})).status,401);}
  assert.ok(html.includes('auronet-bootstrap'));
 }finally{h.sqlite.close();}
});
