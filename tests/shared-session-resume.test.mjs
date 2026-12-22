import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
test('A cross-site shared link receives only a neutral reconnect shell, while all post data still requires approval',async()=>{
 const h=setup(),body='<h1>Opening your post</h1><script src="/session-resume.js"></script>',app=createWorker({assets:{'/session-resume.html':{type:'text/html',body:Buffer.from(body).toString('base64')},'/session-resume.js':{type:'text/javascript',body:Buffer.from('/* public reconnect */').toString('base64')}},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}}),path='/posts/30ef1286-29f9-4a5f-84fd-e54c8861b5db/';
 try{let r=await app.fetch(new Request('https://community.test'+path,{headers:{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}}),h.env,{});assert.equal(r.status,200);assert.equal(r.headers.get('location'),null);assert.equal(await r.text(),body);assert.match(r.headers.get('cache-control'),/private, no-store/);
  r=await app.fetch(new Request('https://community.test/api/content'),h.env,{});assert.equal(r.status,401);r=await app.fetch(new Request('https://community.test'+path),h.env,{});assert.equal(r.status,200);assert.equal(r.headers.get('location'),null);assert.match(await r.text(),/Opening your post/);r=await app.fetch(new Request('https://community.test/session-resume.js'),h.env,{});assert.equal(r.status,200);
 }finally{h.sqlite.close();}
});
test('An active shared-link session reloads the same post without visiting sign-in or storing a credential',async()=>{
 const message={},retry={},open={},replaced=[],history={state:null,replaceState(value){this.state=value;}},location={pathname:'/posts/shared/',search:'',hash:'',href:'https://community.test/posts/shared/',reload(){this.reloaded=true;},replace(url){replaced.push(url);}},context={document:{querySelector:s=>({'[data-resume-message]':message,'[data-resume-retry]':retry,'[data-resume-open]':open}[s])},location,history,AbortSignal,fetch:async()=>Response.json({authenticated:true,role:'User'})};
 vm.runInNewContext(fs.readFileSync('web/session-resume.js','utf8'),context);await new Promise(r=>setImmediate(r));assert.equal(location.reloaded,true);assert.equal(replaced.length,0);assert.deepEqual(Object.keys(history.state),['auronetSessionResumeAttempted']);
});
test('A genuinely unsigned recipient is directed to sign in, while a network error offers retry without requesting a password',async()=>{
 for(const failure of [false,true]){const message={},retry={},open={},location={pathname:'/news/shared/',search:'',hash:'',replace(value){this.target=value;}},context={document:{querySelector:s=>({'[data-resume-message]':message,'[data-resume-retry]':retry,'[data-resume-open]':open}[s])},location,history:{state:null},AbortSignal,fetch:async()=>{if(failure)throw Error('Offline');return Response.json({authenticated:false});}};vm.runInNewContext(fs.readFileSync('web/session-resume.js','utf8'),context);await new Promise(r=>setImmediate(r));if(failure){assert.equal(location.target,undefined);assert.equal(retry.hidden,false);}else assert.match(location.target,/^\/sign-in\/\?return_to=/);}
});

test('Directory previews expose a generic icon and title without disclosing whether a listing exists',async()=>{
 const h=setup(),icon='/assets/directory-listing.png',shell='/session-resume.html';
 const asset=(path,type)=>({type,body:fs.readFileSync('web'+path).toString('base64')});
 const app=createWorker({assets:{[shell]:asset(shell,'text/html'),[icon]:asset(icon,'image/png'),'/index.html':asset('/index.html','text/html')},routes:{'/directory/':'/index.html'},privateData:{groups:[]}});
 const read=(path,options={})=>app.fetch(new Request('https://www.auronet2.com'+path,options),h.env,{});
 try{
  const paths=['?kind=people&entry=test-private-person','?kind=units&entry=private-unit','?member=owner','?guideEntry=283abedf-27ec-4ba1-962b-1589692c918a'];
  let first;
  for(const path of paths){
   const r=await read('/directory/'+path);assert.equal(r.status,200);
   const html=await r.text();
   first??=html;assert.equal(html,first);
   assert.equal(html.match(/property="og:title"/g).length,1);
   assert.ok(html.includes('property="og:title" content="Auronet2 Directory Listing"'));
   assert.ok(html.includes('property="og:image" content="https://www.auronet2.com'+icon+'"'));
   assert.match(html,/session-resume\.js/);
   assert.doesNotMatch(html,/test-private-person|private-unit|auronet-bootstrap|Opening your post|@example/);
  }
  assert.equal((await read('/api/directory'+paths[0])).status,401);
  assert.equal((await read('/directory/?kind=people&q=private')).status,302);
  const image=await read(icon);assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/png');
  assert.equal(image.headers.get('cross-origin-resource-policy'),'cross-origin');
  const png=Buffer.from(await image.arrayBuffer());assert.equal(png.readUInt32BE(16),640);assert.equal(png.readUInt32BE(20),640);
  const signed=await read('/directory/'+paths[0],{headers:{'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'}});
  assert.match(await signed.text(),/auronet-bootstrap/);
 }finally{h.sqlite.close();}
});
