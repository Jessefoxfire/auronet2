import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const asset=(text,type='text/html')=>({type,body:Buffer.from(text).toString('base64')});
const app=createWorker({publicAccess:false,privateData:{groups:[]},assets:{'/index.html':asset('MEMBER CONTENT'),'/auth-shell.html':asset(fs.readFileSync('web/auth-shell.html','utf8')),'/account.js':asset('account bootstrap','text/javascript'),'/assets/private-photo.jpg':asset('private photo','image/jpeg')},routes:{'/':'/index.html','/library/':'/index.html','/privacy-security/':'/index.html','/events/':'/index.html'}});
test('Signed-out access exposes only account entry points; every content page redirects and data stays denied',async()=>{
 const h=setup();try{
 const get=path=>app.fetch(new Request('https://community.test'+path),h.env,{});
 for(const path of ['/','/events/','/events/test/','/privacy-security/','/library/','/index.html/']){const r=await get(path);assert.equal(r.status,302,path);assert.match(r.headers.get('location'),/^\/sign-in\/\?return_to=/);assert.ok(!(await r.text()).includes('MEMBER CONTENT'));}
 for(const path of ['/api/site-copy','/api/events','/api/content','/assets/private-photo.jpg','/index.html','/auth-shell.html'])assert.equal((await get(path)).status,401,path);
 for(const path of ['/sign-in/','/create-account/','/forgot-password/','/account-action/','/account/']){const r=await get(path);assert.equal(r.status,200,path);assert.ok(!(await r.text()).includes('MEMBER CONTENT'));assert.match(r.headers.get('cache-control'),/no-store/);}
 const session=await (await get('/api/session')).json();assert.equal(session.authenticated,false);assert.equal(session.role,'Visitor');assert.equal(session.csrfToken,undefined);
 assert.equal((await get('/account.js')).status,200);
 }finally{h.sqlite.close();}
});
