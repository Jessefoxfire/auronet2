import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {createMemberDirectory} from '../server/member-directory.js';
import {setup} from './support.mjs';
const origin='https://test.example',owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'};
async function harness(){const h=setup();h.env.AIIS_DIRECTORY_IMPORT_KEY=randomBytes(32).toString('base64');const people=Array.from({length:65},(_,i)=>({id:String(i),name:'Person '+i,subtitle:i%2?'Aurovilian':'New comer',aliasOrType:'Community name '+i,address:i%2?'Aspiration':'Aurelec',email:i===31?'member@example.test':'person'+i+'@example.test',phone:'900000'+String(i).padStart(4,'0'),sourceUrl:'https://aiis.auroville.org.in/directory?page='+Math.floor(i/9+1),photoSourceUrl:i===31?'https://aiis.auroville.org.in/private/files/member.jpg':''})),units=[{id:'unit1',name:'Workshop',subtitle:'Service Trust',aliasOrType:'Unit',category:'Equipment Sales, Repairs and Rentals',scope:'Bicycle repair and servicing',address:'Service Area',email:'workshop@example.test',phone:'0413 1234567',executives:[{name:'Executive name',details:'Executive name\nmanager@example.test\n9888888888'}],sourceUrl:'https://aiis.auroville.org.in/units?page=1'}];const payload=await encrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},{copiedAt:'2026-12-03',people,units},'aiis-directory-v1'),app=createWorker({assets:{},routes:{},privateData:{}});await h.env.BUCKET.put('directory-private/fixture.json',JSON.stringify({v:1,copiedAt:'2026-12-03',counts:{people:65,units:1},payload}));await h.env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').bind('directory:current',JSON.stringify({key:'directory-private/fixture.json',revision:'fixture',counts:{people:65,units:1},copiedAt:'2026-12-03'})).run();return {...h,payload,async request(path,{method='GET',data,token,form}={},identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','x-csrf-token':token||'',...(!form?{'content-type':'application/json'}:{})})},...(form?{body:form}:data===undefined?{}:{body:JSON.stringify(data)})}),h.env);}};}
async function sessions(h){const admin=await(await h.request('/api/session')).json();assert.equal((await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]}})).status,201);h.env.RESIDENT_ACCESS='enabled';return {admin,user:await(await h.request('/api/session',{},member)).json()};}
test('Directory snapshot stays encrypted and only approved accounts can read it',async()=>{const h=await harness();try{await sessions(h);assert.ok(!h.payload.includes('person0@example.test'));assert.equal((await h.request('/api/directory',{},{})).status,401);const r=await h.request('/api/directory',{},member);assert.equal(r.status,200);const data=await r.json();assert.deepEqual(data.counts,{people:65,units:1});assert.equal(data.entries.length,30);assert.equal(data.total,65);assert.equal(data.pages,3);assert.equal(data.entries[0]._search,undefined);assert.ok(!JSON.stringify(data).includes(h.env.AIIS_DIRECTORY_IMPORT_KEY));h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE email=?").run('member@example.test');assert.equal((await h.request('/api/directory',{},member)).status,403);}finally{h.sqlite.close();}});
test('Directory searches contacts and executive records, filters communities and categories, and pages bounded results',async()=>{const h=await harness();try{await sessions(h);let r=await h.request('/api/directory?q=member%40example.test',{},member),data=await r.json();assert.equal(data.total,1);assert.equal(data.entries[0].name,'Person 31');data=await(await h.request('/api/directory?address=Aspiration&category=Aurovilian',{},member)).json();assert.equal(data.total,32);data=await(await h.request('/api/directory?page=3',{},member)).json();assert.equal(data.entries.length,5);assert.equal(data.entries[0].name,'Person 60');data=await(await h.request('/api/directory?kind=units&q=9888888888',{},member)).json();assert.equal(data.total,1);assert.equal(data.entries[0].executives[0].name,'Executive name');assert.equal(data.entries[0].scope,'Bicycle repair and servicing');assert.deepEqual(data.categories,['Equipment Sales, Repairs and Rentals']);assert.equal(data.copiedAt,'2026-12-03');for(const path of ['/api/directory?kind=private','/api/directory?page=-1','/api/directory?page=abc'])assert.equal((await h.request(path)).status,400);data=await(await h.request('/api/directory?q=not-present',{},member)).json();assert.equal(data.total,0);assert.deepEqual(data.entries,[]);}finally{h.sqlite.close();}});
test('Directory rejects writes and fails closed when its separate import key is unavailable or wrong',async()=>{const h=await harness();try{const {admin}=await sessions(h);assert.equal((await h.request('/api/directory',{method:'POST',token:admin.csrfToken,data:{name:'Override'}})).status,405);delete h.env.AIIS_DIRECTORY_IMPORT_KEY;let r=await h.request('/api/directory');assert.equal(r.status,503);h.env.AIIS_DIRECTORY_IMPORT_KEY=randomBytes(32).toString('base64');r=await h.request('/api/directory');assert.equal(r.status,503);assert.ok(!(await r.text()).includes('Person 0'));}finally{h.sqlite.close();}});

test('Only an authenticated admin can import a verified encrypted snapshot into private runtime storage',async()=>{const h=await harness();try{const {admin,user}=await sessions(h),snapshot={v:1,copiedAt:'2026-12-03',counts:{people:65,units:1},payload:h.payload};assert.equal((await h.request('/api/admin/directory-import',{},member)).status,403);assert.equal((await h.request('/api/admin/directory-import',{method:'POST',token:user.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}},member)).status,403);assert.equal((await h.request('/api/admin/directory-import',{method:'POST',data:{snapshot,expectedRevision:'fixture',confirm:true}})).status,403);let r=await h.request('/api/admin/directory-import');assert.equal((await r.json()).revision,'fixture');r=await h.request('/api/admin/directory-import',{method:'POST',token:admin.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}});assert.equal(r.status,201,await r.clone().text());const result=await r.json();assert.deepEqual(result.counts,{people:65,units:1});assert.notEqual(result.revision,'fixture');const current=JSON.parse(h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('directory:current').value),stored=await h.env.BUCKET.get(current.key);assert.ok(!(await stored.text()).includes('person0@example.test'));assert.equal((await h.request('/'+current.key,{},member)).status,404);r=await h.request('/api/admin/directory-import',{method:'POST',token:admin.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}});assert.equal(r.status,409);assert.equal((await h.request('/api/directory',{},member)).status,200);}finally{h.sqlite.close();}});

const editFields=entry=>Object.fromEntries(['version','name','subtitle','aliasOrType','address','email','phone','photo'].map(key=>[key,entry[key]??'']));
test('Members edit only their original email-matched listing; contact changes preserve ownership and encrypted edits survive import refreshes',async()=>{const h=await harness();try{const {admin,user}=await sessions(h);let data=await(await h.request('/api/directory',{},member)).json();assert.equal(data.ownEntryId,'31');assert.ok(data.entries.every(e=>!e.canEdit));let r=await h.request('/api/directory/people/31',{},member);assert.equal(r.status,200);let entry=(await r.json()).entry;assert.equal(entry.canEdit,true);assert.equal((await h.request('/api/directory/people/30',{},member)).status,403);assert.equal((await h.request('/api/directory/people/31',{method:'PUT',data:editFields(entry)},member)).status,403);let fields={...editFields(entry),name:'Updated member',address:'New community',email:'new@example.test',phone:'+91 9876543210'};r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:fields},member);assert.equal(r.status,200,await r.clone().text());entry=(await r.json()).entry;assert.equal(entry.version,1);assert.equal((await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:fields},member)).status,409);assert.equal((await h.request('/api/directory/people/30',{method:'PUT',token:user.csrfToken,data:{...fields,version:0}},member)).status,403);data=await(await h.request('/api/directory?q=New%20community',{},member)).json();assert.equal(data.total,1);assert.equal(data.entries[0].name,'Updated member');assert.equal(data.entries[0].canEdit,true);const row=h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key='directory:entry:people:31'").get();assert.ok(!row.value.includes('new@example.test'));assert.ok(!JSON.stringify(data).includes('ownerMemberId'));const snapshot={v:1,copiedAt:'2026-12-03',counts:{people:65,units:1},payload:h.payload};assert.equal((await h.request('/api/admin/directory-import',{method:'POST',token:admin.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}})).status,201);assert.equal((await(await h.request('/api/directory/people/31',{},member)).json()).entry.name,'Updated member');r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),ownerMemberId:'other'}},member);assert.equal(r.status,400);assert.equal((await h.request('/api/directory/people/31',{},{})).status,401);h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE email=?").run('member@example.test');assert.equal((await h.request('/api/directory/people/31',{},member)).status,403);}finally{h.sqlite.close();}});
test('Directory photos require ownership, valid image bytes, CSRF and a saved reference; private photos can be removed',async()=>{const h=await harness();try{const {user}=await sessions(h);const jpeg=fs.readFileSync('web/assets/community-together.jpg'),secret=Buffer.from('PRIVATE GPS'),segment=Buffer.concat([Buffer.from([255,225,0,secret.length+2]),secret]),tagged=Buffer.concat([jpeg.subarray(0,2),segment,jpeg.subarray(2)]);const upload=()=>{const form=new FormData();form.set('photo',new Blob([tagged],{type:'image/jpeg'}),'photo.jpg');return form;};assert.equal((await h.request('/api/directory/people/30/photo',{method:'POST',token:user.csrfToken,form:upload()},member)).status,403);assert.equal((await h.request('/api/directory/people/31/photo',{method:'POST',form:upload()},member)).status,403);let r=await h.request('/api/directory/people/31/photo',{method:'POST',token:user.csrfToken,form:upload()},member);assert.equal(r.status,201,await r.clone().text());const {photo}=await r.json();assert.equal((await h.request(photo,{},member)).status,404);let entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),photo}},member);assert.equal(r.status,200,await r.clone().text());entry=(await r.json()).entry;r=await h.request(photo,{},member);assert.equal(r.status,200);assert.ok(!Buffer.from(await r.arrayBuffer()).includes(secret));assert.equal((await h.request(photo,{},{})).status,401);r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),photo:'https://untrusted.test/image.jpg'}},member);assert.equal(r.status,400);r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),photo:''}},member);assert.equal(r.status,200);assert.equal((await h.request(photo,{},member)).status,404);const bad=new FormData();bad.set('photo',new Blob(['<svg/>'],{type:'image/jpeg'}),'bad.jpg');assert.equal((await h.request('/api/directory/people/31/photo',{method:'POST',token:user.csrfToken,form:bad},member)).status,400);}finally{h.sqlite.close();}});

test('Prepared source profile photos import privately, match original records, retry safely and preserve member pictures',async()=>{const h=await harness();try{const {admin,user}=await sessions(h);const jpeg=fs.readFileSync('web/assets/community-together.jpg').toString('base64'),item={id:'31',sourceUrl:'https://aiis.auroville.org.in/private/files/member.jpg',jpeg};const seal=async photos=>({v:1,kind:'profile-photos',count:photos.length,payload:await encrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},{photos},'aiis-directory-photos-v1')});const batch=await seal([item]);assert.equal((await h.request('/api/admin/directory-photos',{},member)).status,403);assert.equal((await h.request('/api/admin/directory-photos',{method:'POST',token:user.csrfToken,data:{batch}},member)).status,403);assert.equal((await h.request('/api/admin/directory-photos',{method:'POST',data:{batch}})).status,403);let r=await h.request('/api/admin/directory-photos',{method:'POST',token:admin.csrfToken,data:{batch}});assert.equal(r.status,200,await r.clone().text());assert.deepEqual(await r.json(),{added:1,importedCount:1});let entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;assert.match(entry.photo,/^\/directory-source-media\/31\//);const sourcePhoto=entry.photo;assert.equal((await h.request(sourcePhoto,{},member)).status,200);assert.equal((await h.request(sourcePhoto,{},{})).status,401);assert.ok(!h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key='directory:source-photos'").get().value.includes(sourcePhoto));r=await h.request('/api/admin/directory-photos',{method:'POST',token:admin.csrfToken,data:{batch}});assert.equal((await r.json()).added,0);const invalid=await seal([{...item,sourceUrl:'https://unrelated.test/photo.jpg'}]);assert.equal((await h.request('/api/admin/directory-photos',{method:'POST',token:admin.csrfToken,data:{batch:invalid}})).status,400);const corrupt=await seal([{...item,jpeg:Buffer.from('<svg/>').toString('base64')}]);assert.equal((await h.request('/api/admin/directory-photos',{method:'POST',token:admin.csrfToken,data:{batch:corrupt}})).status,400);r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),name:'Still my listing'}},member);assert.equal(r.status,200);assert.equal((await r.json()).entry.photo,sourcePhoto);entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),photo:''}},member);assert.equal(r.status,200);await h.request('/api/admin/directory-photos',{method:'POST',token:admin.csrfToken,data:{batch}});entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;assert.equal(entry.photo,'');assert.equal((await(await h.request('/api/admin/directory-photos')).json()).importedCount,1);}finally{h.sqlite.close();}});
test('Direct photo copy requires a time-limited encrypted batch and keeps photos behind member access',async()=>{const h=await harness();try{await sessions(h);const photos=[{id:'31',sourceUrl:'https://aiis.auroville.org.in/private/files/member.jpg',jpeg:fs.readFileSync('web/assets/community-together.jpg').toString('base64')}];const seal=async expiresAt=>({v:1,kind:'profile-photos',count:1,payload:await encrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},{photos,expiresAt},'aiis-directory-photos-service-v1')});assert.equal((await h.request('/api/directory-photo-copy',{method:'POST',data:{batch:await seal(0)}},{})).status,401);assert.equal((await h.request('/api/directory-photo-copy',{method:'POST',data:{batch:await seal(Date.now()+31*60000)}},{})).status,401);let batch=await seal(Date.now()+10*60000);const payload=JSON.parse(batch.payload);payload.data=payload.data.slice(0,-8)+'AAAAAAAA';assert.equal((await h.request('/api/directory-photo-copy',{method:'POST',data:{batch:{...batch,payload:JSON.stringify(payload)}}},{})).status,400);let r=await h.request('/api/directory-photo-copy',{method:'POST',data:{batch}},{});assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).importedCount,1);const entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;assert.equal((await h.request(entry.photo,{},{})).status,401);assert.equal((await h.request(entry.photo,{},member)).status,200);const found=(await(await h.request('/api/directory?view=search&kind=people&q=Person%2031',{},member)).json()).entries[0];assert.equal(found.photo,entry.photo);assert.equal(found.email,undefined);assert.equal((await h.request('/api/admin/users',{},{})).status,401);}finally{h.sqlite.close();}});
test('The combined directory search finds people and services while retaining entry types and member access',async()=>{const h=await harness();try{await sessions(h);let data=await(await h.request('/api/directory?kind=all&q=Workshop',{},member)).json();assert.equal(data.total,1);assert.equal(data.entries[0].entryKind,'units');assert.equal(data.entries[0].name,'Workshop');data=await(await h.request('/api/directory?kind=all&q=person%2031',{},member)).json();assert.equal(data.total,1);assert.equal(data.entries[0].entryKind,'people');assert.equal(data.entries[0].canEdit,true);data=await(await h.request('/api/directory?kind=all&page=3',{},member)).json();assert.equal(data.total,66);assert.equal(data.entries.length,6);assert.ok(data.entries.some(entry=>entry.entryKind==='units'));assert.equal((await h.request('/api/directory?kind=all',{},{})).status,401);}finally{h.sqlite.close();}});

test('Approved members can add one encrypted personal listing, edit it, and retain it across directory imports',async()=>{
 const h=await harness();try{
  const {admin,user}=await sessions(h),newIdentity={'oai-authenticated-user-id':'new-person','oai-authenticated-user-email':'new-person@example.test'};
  await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'New person',email:'new-person@example.test',role:'User',status:'Approved',groups:[]}});
  const session=await(await h.request('/api/session',{},newIdentity)).json(),fields={name:'New directory neighbour',subtitle:'Aurovilian',aliasOrType:'Neighbour',address:'New community',email:'new-person@example.test',phone:'+91 9876543210',photo:''};
  assert.equal((await h.request('/api/directory/people',{method:'POST',data:fields},newIdentity)).status,403);
  assert.equal((await h.request('/api/directory/people',{method:'POST',token:session.csrfToken,data:{...fields,ownerMemberId:'someone-else'}},newIdentity)).status,400);
  assert.equal((await h.request('/api/directory/people',{method:'POST',token:session.csrfToken,data:{...fields,name:''}},newIdentity)).status,400);
  let r=await h.request('/api/directory/people',{method:'POST',token:session.csrfToken,data:fields},newIdentity);assert.equal(r.status,201,await r.clone().text());const entry=(await r.json()).entry;assert.equal(entry.canEdit,true);assert.equal(entry.createdByMember,true);assert.equal(entry.ownerMemberId,undefined);
  const row=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('directory:entry:people:'+entry.id);assert.ok(!row.value.includes(fields.name));
  assert.equal((await h.request('/api/directory/people',{method:'POST',token:session.csrfToken,data:fields},newIdentity)).status,409);
  assert.equal((await h.request('/api/directory/people',{method:'POST',token:user.csrfToken,data:fields},member)).status,409);
  r=await h.request('/api/directory/people/'+entry.id,{method:'PUT',token:user.csrfToken,data:{...editFields(entry),name:'Not mine'}},member);assert.equal(r.status,403);
  r=await h.request('/api/directory/people/'+entry.id,{method:'PUT',token:session.csrfToken,data:{...editFields(entry),name:'Updated directory neighbour',email:'other-address@example.test'}},newIdentity);assert.equal(r.status,200);
  let data=await(await h.request('/api/directory?kind=all&q=Updated%20directory%20neighbour',{},newIdentity)).json();assert.equal(data.total,1);assert.equal(data.ownEntryId,entry.id);assert.equal(data.entries[0].entryKind,'people');assert.equal(data.counts.people,66);
  const snapshot={v:1,copiedAt:'2026-12-03',counts:{people:65,units:1},payload:h.payload};assert.equal((await h.request('/api/admin/directory-import',{method:'POST',token:admin.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}})).status,201);
  data=await(await h.request('/api/directory?q=Updated%20directory%20neighbour',{},newIdentity)).json();assert.equal(data.total,1);assert.equal(data.ownEntryId,entry.id);assert.equal((await h.request('/api/directory',{},{})).status,401);
  const photo=new FormData();photo.set('photo',new Blob([fs.readFileSync('web/assets/community-together.jpg')],{type:'image/jpeg'}),'profile.jpg');r=await h.request('/api/directory/people/'+entry.id+'/photo',{method:'POST',token:session.csrfToken,form:photo},newIdentity);assert.equal(r.status,201);const uploaded=(await r.json()).photo;
  const current=(await(await h.request('/api/directory/people/'+entry.id,{},newIdentity)).json()).entry;r=await h.request('/api/directory/people/'+entry.id,{method:'PUT',token:session.csrfToken,data:{...editFields(current),photo:uploaded}},newIdentity);assert.equal(r.status,200);assert.equal((await h.request(uploaded,{},newIdentity)).status,200);assert.equal((await h.request(uploaded,{},{})).status,401);
 }finally{h.sqlite.close();}
});
test('Adding a personal listing works before the first directory import and cannot be duplicated by concurrent requests',async()=>{
 const h=await harness();try{const {admin}=await sessions(h);h.sqlite.prepare("DELETE FROM auronet_settings WHERE key='directory:current'").run();const fields={name:'First local member',subtitle:'',aliasOrType:'',address:'',email:'',phone:'',photo:''};const results=await Promise.all([h.request('/api/directory/people',{method:'POST',token:admin.csrfToken,data:fields}),h.request('/api/directory/people',{method:'POST',token:admin.csrfToken,data:fields})]);assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);const data=await(await h.request('/api/directory')).json();assert.equal(data.total,1);assert.equal(data.entries[0].name,fields.name);assert.equal(data.copiedAt,null);assert.ok(data.ownEntryId);}finally{h.sqlite.close();}
});

test('Admins edit unit and service listings while members retain read-only access, and edits survive imports',async()=>{
 const h=await harness();try{const {admin,user}=await sessions(h);let data=await(await h.request('/api/directory?kind=units')).json();assert.equal(data.entries[0].canEdit,true);const original=data.entries[0];data=await(await h.request('/api/directory?kind=units',{},member)).json();assert.equal(data.entries[0].canEdit,false);assert.equal((await h.request('/api/directory/units/unit1',{},member)).status,403);
 const fields={...editFields(original),name:'Community Gas Service',category:'Municipal Services',scope:'Gas bottle collection and delivery',website:'https://example.test/gas',email:'gas@example.test',phone:'0413 2622452'};
 assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',data:fields})).status,403);assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',token:user.csrfToken,data:fields},member)).status,403);assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:{...fields,ownerMemberId:'member'}})).status,400);assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:{...fields,website:'javascript:alert(1)'}})).status,400);
 let r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:fields});assert.equal(r.status,200,await r.clone().text());const saved=(await r.json()).entry;assert.equal(saved.version,1);assert.deepEqual(saved.executives,original.executives);assert.equal(saved.sourceUrl,original.sourceUrl);assert.equal(saved.entryKind,'units');assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:fields})).status,409);
 assert.ok(!h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('directory:entry:units:unit1').value.includes(fields.email));data=await(await h.request('/api/directory?kind=all&q=gas%20bottle',{},member)).json();assert.equal(data.total,1);assert.equal(data.entries[0].name,fields.name);assert.equal(data.entries[0].canEdit,false);data=await(await h.request('/api/directory?kind=units&category=Municipal%20Services',{},member)).json();assert.equal(data.total,1);
 const snapshot={v:1,copiedAt:'2026-12-03',counts:{people:65,units:1},payload:h.payload};assert.equal((await h.request('/api/admin/directory-import',{method:'POST',token:admin.csrfToken,data:{snapshot,expectedRevision:'fixture',confirm:true}})).status,201);data=await(await h.request('/api/directory?kind=units&q=Community%20Gas')).json();assert.equal(data.total,1);assert.equal(data.entries[0].scope,fields.scope);assert.deepEqual(data.entries[0].executives,original.executives);
 }finally{h.sqlite.close();}
});
test('Unit photos are admin-only, tied to their unit, and stay private to approved members',async()=>{
 const h=await harness();try{const {admin,user}=await sessions(h),form=()=>{const f=new FormData();f.set('photo',new Blob([fs.readFileSync('web/assets/community-together.jpg')],{type:'image/jpeg'}),'unit.jpg');return f;};assert.equal((await h.request('/api/directory/units/unit1/photo',{method:'POST',token:user.csrfToken,form:form()},member)).status,403);let r=await h.request('/api/directory/units/unit1/photo',{method:'POST',token:admin.csrfToken,form:form()});assert.equal(r.status,201,await r.clone().text());const photo=(await r.json()).photo;assert.match(photo,/^\/directory-unit-media\/unit1\//);assert.equal((await h.request(photo,{},member)).status,404);
 const entry=(await(await h.request('/api/directory/units/unit1')).json()).entry,fields={...editFields(entry),category:entry.category||'',scope:entry.scope||'',website:'',photo};r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:fields});assert.equal(r.status,200,await r.clone().text());assert.equal((await h.request(photo,{},member)).status,200);assert.equal((await h.request(photo,{},{})).status,401);
 const person=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;assert.equal((await h.request('/api/directory/people/31',{method:'PUT',token:admin.csrfToken,data:{...editFields(person),photo}})).status,400);
 r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:{...fields,version:1,photo:''}});assert.equal(r.status,200);assert.equal((await h.request(photo,{},member)).status,404);
 }finally{h.sqlite.close();}
});

test('Labelled booking phone and email contacts persist, are searchable, and keep existing contact fields',async()=>{
 const h=await harness();try{const {admin,user}=await sessions(h),entry=(await(await h.request('/api/directory/units/unit1')).json()).entry,contacts=[{kind:'phone',label:'Bookings',value:'0413 2622453'},{kind:'email',label:'Reservations',value:'bookings@example.test'}],fields={...editFields(entry),category:entry.category||'',scope:entry.scope||'',website:'',contacts};
 assert.equal((await h.request('/api/directory/units/unit1',{method:'PUT',token:user.csrfToken,data:fields},member)).status,403);
 let r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:fields});assert.equal(r.status,200,await r.clone().text());let saved=(await r.json()).entry;assert.deepEqual(saved.contacts,contacts);assert.equal(saved.email,entry.email);assert.equal(saved.phone,entry.phone);assert.deepEqual(saved.executives,entry.executives);
 const stored=h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('directory:entry:units:unit1').value;assert.ok(!stored.includes('bookings@example.test'));let result=await(await h.request('/api/directory?kind=units&q=Bookings',{},member)).json();assert.equal(result.total,1);assert.deepEqual(result.entries[0].contacts,contacts);
 const oldClient={...fields,version:saved.version,name:'Updated workshop'};delete oldClient.contacts;r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:oldClient});assert.equal(r.status,200);saved=(await r.json()).entry;assert.deepEqual(saved.contacts,contacts);
 r=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:{...fields,version:saved.version,contacts:[contacts[1]]}});assert.equal(r.status,200);saved=(await r.json()).entry;assert.deepEqual(saved.contacts,[contacts[1]]);assert.equal(saved.phone,entry.phone);
 }finally{h.sqlite.close();}
});
test('Additional contacts validate labels, kinds and values and cannot transfer personal-listing ownership',async()=>{
 const h=await harness();try{const {user}=await sessions(h),entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry,send=contacts=>h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),contacts}},member);
 for(const contacts of [null,{},Array.from({length:21},()=>({kind:'phone',label:'Desk',value:'9876543210'})),[{kind:'website',label:'Office',value:'https://example.test'}],[{kind:'phone',label:'Bookings',value:'call this number'}],[{kind:'email',label:'Bookings',value:'not-an-email'}],[{kind:'phone',label:'x'.repeat(81),value:'9876543210'}],[{kind:'phone',label:'Desk',value:'9876543210',ownerMemberId:'owner'}]])assert.equal((await send(contacts)).status,400);
 const contacts=[{kind:'phone',label:'Mobile',value:'+91 9876543210'},{kind:'email',label:'Office',value:'other@example.test'}];let r=await send(contacts);assert.equal(r.status,200,await r.clone().text());let data=await(await h.request('/api/directory?q=Office',{},member)).json();assert.equal(data.ownEntryId,'31');assert.equal(data.entries[0].canEdit,true);r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),version:1,contacts:[]}},member);assert.equal(r.status,200);assert.deepEqual((await r.json()).entry.contacts,[]);
 }finally{h.sqlite.close();}
});

test('Read-only directory detail does not grant access to editing routes',async()=>{
 const h=await harness();try{await sessions(h);
  for(const [kind,id,name] of [['people','30','Person 30'],['units','unit1','Workshop']]){
   const url='/api/directory?kind='+kind+'&entry='+id,response=await h.request(url,{},member);
   assert.equal(response.status,200);const {entry}=await response.json();
   assert.equal(entry.name,name);assert.equal(entry.canEdit,false);assert.equal(entry._search,undefined);
   assert.equal((await h.request('/api/directory/'+kind+'/'+id,{},member)).status,403);
   assert.equal((await h.request(url,{},{})).status,401);
  }
  assert.equal((await h.request('/api/directory?kind=all&entry=30',{},member)).status,404);
  assert.equal((await h.request('/api/directory?kind=people&entry=not-found',{},member)).status,404);
 }finally{h.sqlite.close();}
});
test('Member links use existing protected ownership, not display name or edited email',async()=>{
 const h=await harness();try{const {user}=await sessions(h);
  const directory=createMemberDirectory({HttpError:class extends Error{constructor(status,message){super(message);this.status=status;}},decrypt});
  const id=h.sqlite.prepare('SELECT id FROM auronet_members WHERE email=?').get('member@example.test').id,viewer={role:'User',memberId:'another-member'},target={memberId:id,email:'MEMBER@example.test'};
  assert.equal(await directory.linkedPerson(h.env,viewer,target),null,'Original imports require a verified sign-in email');
  h.sqlite.prepare('UPDATE auronet_members SET email_verified=1 WHERE id=?').run(id);
  const original=await directory.linkedPerson(h.env,viewer,target);
  assert.equal(original.id,'31');assert.equal(original.canEdit,false);
  assert.equal(await directory.linkedPerson(h.env,viewer,{memberId:'other',name:original.name}),null);
  await assert.rejects(directory.linkedPerson(h.env,{role:'User',isPublic:true},target),{status:403});
  const entry=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;
  const r=await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(entry),email:'changed@example.test'}},member);
  assert.equal(r.status,200);
  assert.equal((await directory.linkedPerson(h.env,viewer,{memberId:id})).email,'changed@example.test');
  assert.equal(await directory.linkedPerson(h.env,viewer,{memberId:'other',email:'changed@example.test'}),null);
  assert.equal(await directory.linkedPerson(h.env,viewer,{memberId:'other',email:'member@example.test'}),null);
  const key='directory:entry:people:32',duplicate=await encrypt(h.env,{ownerMemberId:id,fields:{}},key);
  await h.env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').bind(key,duplicate).run();
  assert.equal(await directory.linkedPerson(h.env,viewer,target),null);
 }finally{h.sqlite.close();}
});

test('Unit and service searches classify before pagination and accept compact AV DZINES queries',async()=>{
 const h=await harness();
 try{
  await sessions(h);
  const data=await decrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},h.payload,'aiis-directory-v1');
  for(let i=0;i<35;i++)data.units.push({...data.units[0],id:'avd-unit-'+i,name:'AVD workshop '+i,aliasOrType:'Commercial unit'});
  data.units.push({...data.units[0],id:'avd-service',name:'Auroville Design Service (AV DZINES)',aliasOrType:'Service unit',category:'Planning and design'});
  const payload=await encrypt({DATA_ENCRYPTION_KEY:h.env.AIIS_DIRECTORY_IMPORT_KEY},data,'aiis-directory-v1');
  await h.env.BUCKET.put('directory-private/filtered.json',JSON.stringify({payload}));
  h.sqlite.prepare('UPDATE auronet_settings SET value=? WHERE key=?').run(JSON.stringify({key:'directory-private/filtered.json',revision:'filtered'}),'directory:current');
  const serviceUrl='/api/directory?kind=units&listing=service&q=Avd';
  const services=await(await h.request(serviceUrl,{},member)).json();
  assert.deepEqual(services.entries.map(x=>x.id),['avd-service']);
  const units=await(await h.request('/api/directory?kind=units&listing=unit&q=Avd',{},member)).json();
  assert.equal(units.total,35);assert.equal(units.entries.length,30);assert.ok(units.entries.every(x=>x.id.startsWith('avd-unit-')));
  assert.equal((await h.request(serviceUrl,{},{})).status,401);
  assert.equal((await h.request('/api/directory?kind=people&listing=service',{},member)).status,400);
  assert.equal((await h.request('/api/directory?kind=units&entry=avd-service',{},member)).status,200);
 }finally{h.sqlite.close();}
});

test('Fast unified search shares the snapshot read and returns only bounded, approved directory summaries',async()=>{
 const h=await harness();
 try{
  await sessions(h);
  const root='/api/directory?view=search&',people=root+'kind=people&q=Person',units=root+'kind=units&listing=unit&q=Workshop';
  assert.equal((await h.request(people,{},{})).status,401);
  let reads=0;
  const original=h.env.BUCKET.get.bind(h.env.BUCKET);
  h.env.BUCKET.get=key=>{if(key==='directory-private/fixture.json')reads++;return original(key);};
  const [p,u]=await Promise.all([h.request(people,{},member),h.request(units,{},member)]);
  assert.equal(p.status,200);assert.equal(u.status,200);assert.equal(reads,1);
  const records=await p.json(),unitResult=await u.json();
  assert.deepEqual(Object.keys(records),['entries']);
  assert.equal(records.entries.length,7);
  assert.deepEqual(Object.keys(records.entries[0]).sort(),['aliasOrType','id','name']);
  assert.equal(unitResult.entries[0].id,'unit1');
  assert.ok(!JSON.stringify(records).includes('@example.test'));
  assert.equal((await(await h.request(root+'kind=people&q=P',{},member)).json()).entries.length,0);
 }finally{h.sqlite.close();}
});

test('Contact details join active offers by verified Marketplace owner, independently of messaging opt-in',async()=>{
 const h=await harness();try{
  const {admin,user}=await sessions(h),detail='/api/directory?kind=people&entry=31';
  const ownerId=h.sqlite.prepare('SELECT id FROM auronet_members WHERE email=?').get('member@example.test').id;
  async function add(title,kind='Sell',identity=member,csrf=user.csrfToken){
   const res=await h.request('/api/marketplace',{method:'POST',token:csrf,data:{title,description:'Only shown on Marketplace',kind,price:800,sellerName:'Person 31',phone:'+91 9888888888',email:'only-in-market@example.test'}},identity);
   assert.equal(res.status,201,await res.clone().text());return (await res.json()).listing;
  }
  const sale=await add('Acoustic guitar'),gift=await add('Book shelf','Donate');
  await add('Different account, same seller name','Sell',owner,admin.csrfToken);
  await add('Looking for a mixer','Buy');
  const sold=await add('Sold lamp'),removed=await add('Removed rug'),expired=await add('Expired desk');
  assert.equal((await h.request('/api/marketplace/'+sold.id+'/complete',{method:'POST',token:user.csrfToken,data:{version:sold.version}},member)).status,200);
  assert.equal((await h.request('/api/marketplace/'+removed.id+'/remove',{method:'POST',token:user.csrfToken,data:{version:removed.version,confirm:true}},member)).status,200);
  const payload=await encrypt(h.env,{...expired,publishedAt:Date.now()-29*86400000},'market:'+expired.id);
  h.sqlite.prepare('UPDATE auronet_market_listings SET payload=? WHERE id=?').run(payload,expired.id);
  const get=async(path=detail,identity=owner)=>(await(await h.request(path,{},identity)).json());
  assert.equal((await get()).marketplaceListings,undefined,'Unverified imported emails must not link a Marketplace account');
  h.sqlite.prepare('UPDATE auronet_members SET email_verified=1 WHERE id=?').run(ownerId);
  const card=await get(),ids=card.marketplaceListings.map(row=>row.id).sort();
  assert.deepEqual(ids,[sale.id,gift.id].sort());assert.equal(card.messageMember,undefined);
  const own=await get(detail,member);
  assert.deepEqual(own.marketplaceListings,card.marketplaceListings);
  assert.deepEqual(card.marketplaceListings.find(row=>row.id===sale.id),{id:sale.id,title:'Acoustic guitar',kind:'Sell',pricePaise:80000});
  assert.doesNotMatch(JSON.stringify(card),/9888888888|only-in-market|Only shown on Marketplace/);
  assert.equal((await get('/api/directory?entry=30')).marketplaceListings,undefined);
  assert.equal((await get('/api/directory?kind=units&entry=unit1')).marketplaceListings,undefined);
  assert.doesNotMatch(JSON.stringify(await get('/api/directory?q=Person%2031')),/marketplaceListings|Acoustic guitar/);
  assert.equal((await h.request(detail,{},{})).status,401);
  const searchEntry='/api/member-search/'+ownerId+'/entry';
  assert.equal((await h.request(searchEntry)).status,404,'Search still requires Find me and messaging permission');
  assert.equal((await h.request('/api/profile/contact',{method:'PUT',token:user.csrfToken,data:{channel:'whatsapp',value:'+91 9888888888'}},member)).status,200);
  assert.equal((await h.request('/api/profile/member-search',{method:'PUT',token:user.csrfToken,data:{enabled:true}},member)).status,200);
  assert.deepEqual((await get(searchEntry)).marketplaceListings,card.marketplaceListings);
  const original=(await get(detail,member)).entry;
  assert.equal((await h.request('/api/directory/people/31',{method:'PUT',token:user.csrfToken,data:{...editFields(original),email:'owner@example.test'}},member)).status,200);
  assert.deepEqual((await get()).marketplaceListings,card.marketplaceListings,'Edited contact is not a Marketplace identity');
  h.sqlite.prepare("UPDATE auronet_members SET status='Suspended' WHERE id=?").run(ownerId);
  assert.equal((await get()).marketplaceListings,undefined,'Suspended account is no longer linked');
  assert.equal((await h.request(searchEntry)).status,404);
 }finally{h.sqlite.close();}
});

test('Approved members can add other people without changing account links or their own listing',async()=>{
 const h=await harness();
 try{
  const {admin,user}=await sessions(h);
  const other={'oai-authenticated-user-id':'another-person','oai-authenticated-user-email':'another@example.test'};
  await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'Another member',email:'another@example.test',role:'User',status:'Approved',groups:[]}});
  const stranger=await(await h.request('/api/session',{},other)).json();
  const fields={listingFor:'other',name:'Community neighbour',subtitle:'',aliasOrType:'',address:'',email:'another@example.test',phone:'',photo:'',contacts:[{kind:'phone',label:'Office',value:'9876543210'}]};
  const add=(data,token=user.csrfToken,who=member)=>h.request('/api/directory/people',{method:'POST',token,data},who);
  assert.equal((await add(fields,'',{})).status,401);
  assert.equal((await add(fields,'')).status,403);
  assert.equal((await add({...fields,listingFor:'invalid'})).status,400);
  assert.equal((await add({...fields,editorMemberId:'owner'})).status,400);
  const created=await add(fields);assert.equal(created.status,201,await created.clone().text());
  const {entry}=await created.json(),path='/api/directory/people/'+entry.id;
  assert.equal(entry.canEdit,true);assert.equal(entry.editorMemberId,undefined);
  const second=(await(await add({...fields,name:'Second neighbour'})).json()).entry;
  assert.notEqual(second.id,entry.id);
  const listing=async who=>(await(await h.request('/api/directory?kind=people&q=Community%20neighbour',{},who)).json());
  assert.equal((await listing(member)).ownEntryId,'31');
  assert.equal((await listing(other)).ownEntryId,null);
  assert.equal((await listing(other)).entries[0].canEdit,false);
  const detail=await(await h.request('/api/directory?kind=people&entry='+entry.id,{},other)).json();
  for(const key of ['messageMember','marketplaceListings','myTelegram'])assert.equal(detail[key],undefined);
  assert.equal(detail.entry.editorMemberId,undefined);
  const summary=await(await h.request('/api/directory?kind=people&view=search&q=Community%20neighbour',{},other)).json();
  assert.equal(summary.entries[0].id,entry.id);
  const edit={...editFields(entry),address:'A new location'};
  assert.equal((await h.request(path,{method:'PUT',token:stranger.csrfToken,data:edit},other)).status,403);
  assert.equal((await h.request(path,{method:'PUT',token:admin.csrfToken,data:edit})).status,200);
  const photo=new FormData();photo.set('photo',new Blob([fs.readFileSync('web/assets/community-together.jpg')],{type:'image/jpeg'}),'listing.jpg');
  const uploaded=await h.request(path+'/photo',{method:'POST',form:photo,token:user.csrfToken},member);
  assert.equal(uploaded.status,201);
  const image=(await uploaded.json()).photo;
  assert.equal((await h.request(path,{method:'PUT',token:user.csrfToken,data:{...edit,version:2,photo:image}},member)).status,200);
  assert.equal((await h.request(image,{},other)).status,200);
  assert.equal((await h.request(image,{},{})).status,401);
  const current=await listing(member);
  assert.equal(current.ownEntryId,'31');assert.equal(current.entries[0].canEdit,true);
  assert.deepEqual(current.entries[0].contacts,fields.contacts);
  const directory=createMemberDirectory({decrypt}),viewer={role:'User',memberId:'reader'};
  assert.equal(await directory.linkedAccountId(h.env,viewer,entry.id),null);
  assert.ok(!h.sqlite.prepare('SELECT value FROM auronet_settings WHERE key=?').get('directory:entry:people:'+entry.id).value.includes(fields.name));
 }finally{h.sqlite.close();}
});

test('Adding another person first leaves the personal listing available',async()=>{
 const h=await harness();
 try{
  const {admin}=await sessions(h);
  const add=(listingFor,name)=>h.request('/api/directory/people',{method:'POST',token:admin.csrfToken,data:{listingFor,name,subtitle:'',aliasOrType:'',address:'',email:'',phone:'',photo:''}});
  assert.equal((await add('other','Neighbour')).status,201);
  assert.equal((await(await h.request('/api/directory')).json()).ownEntryId,null);
  const mine=await(await add('self','My profile')).json();
  assert.equal((await(await h.request('/api/directory')).json()).ownEntryId,mine.entry.id);
  assert.equal((await add('other','Another neighbour')).status,201);
  assert.equal((await add('self','Duplicate profile')).status,409);
 }finally{h.sqlite.close();}
});

test('Directory image autofill accepts an approved member image only and cannot save a listing',async()=>{
 const h=await harness();
 try{
  const {user}=await sessions(h),form=new FormData(),path='/api/directory/autofill',calls=[];
  form.set('image',new Blob([fs.readFileSync('web/assets/community-together.jpg')],{type:'image/jpeg'}),'contact.jpg');
  const send=(body=form,token=user.csrfToken)=>h.request(path,{method:'POST',token,form:body},member);
  const suggestion={name:'Sample Contact',aliasOrType:'Sam',subtitle:'',address:'Test Avenue',contacts:[{kind:'phone',value:'0413 2000000',label:'Office'},{kind:'email',value:'sample@example.test',label:''}]};
  h.env.OPENAI_API_KEY='local-only-synthetic-test-credential';
  h.env.OPENAI_FETCH=async(url,opts)=>{
   calls.push(JSON.parse(opts.body));
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(suggestion)}]}]});
  };
  assert.equal((await send(form,'')).status,403);
  const bad=new FormData();bad.set('image',new Blob(['invalid'],{type:'image/jpeg'}),'bad.jpg');
  assert.equal((await send(bad)).status,400);
  assert.equal(calls.length,0);
  const response=await send();assert.equal(response.status,200,await response.clone().text());
  assert.deepEqual((await response.json()).suggestion,suggestion);
  assert.equal(calls[0].store,false);
  assert.match(calls[0].input[0].content[1].image_url,/^data:image\/jpeg;base64,/);
  assert.equal(calls[0].text.format.name,'directory_contact');
  assert.ok(!JSON.stringify(calls[0]).includes('member@example.test'));
  assert.equal(h.sqlite.prepare("SELECT COUNT(*) n FROM auronet_settings WHERE key LIKE 'directory:entry:%'").get().n,0);
  suggestion.contacts[0].value='not a number';assert.equal((await send()).status,422);
  h.env.OPENAI_FETCH=async()=>Response.json({error:{code:'insufficient_quota'}},{status:429});
  assert.match((await(await send()).json()).error,/credit/);
 }finally{h.sqlite.close();}
});

test('One paste fills empty fields, keeps edits and labelled contacts separate, and never attaches the card',async()=>{
 const {runInNewContext}=await import('node:vm');
 const paste={},file={},feedback={},submit={},handlers={},added=[];
 const box={querySelector:q=>q.includes('paste')?paste:q.includes('file')?file:feedback,addEventListener:(key,fn)=>handlers[key]=fn};
 const elements=Object.fromEntries(['name','aliasOrType','subtitle','address','phone','email'].map(k=>[k,{value:'',maxLength:500}]));
 elements.name.value='Existing name';elements.email.value='Me@example.test';
 const form={isConnected:true,elements,querySelector:key=>key.includes('submit')?submit:box};
 const image=new Blob(['sample'],{type:'image/jpeg'});let reads=0,requests=0;
 const window={AuroPostEditor:{readClipboardImage:async()=>{reads++;return image;},prepare:async f=>f},
  AuroSecurity:{request:async(path,options)=>{
   requests++;assert.equal(path,'/api/directory/autofill');assert.deepEqual([...options.form.keys()],['image']);
   assert.equal(submit.disabled,true);elements.address.value='Typed during read';
   return {suggestion:{name:'Test',aliasOrType:'Sam',subtitle:'',address:'Other',contacts:[
    {kind:'email',value:'me@example.test',label:''},{kind:'phone',value:'0413 2000000',label:''},
    {kind:'phone',value:'0413 3000000',label:'Bookings'}]}};
  }}};
 runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),{window,FormData});
 window.AuroMemberDirectory.bindAutofill(form,()=>added,(_,c)=>added.push(c));
 await paste.onclick();
 assert.equal(reads,1);assert.equal(requests,1);assert.equal(submit.disabled,false);
 assert.equal(elements.name.value,'Existing name');assert.equal(elements.address.value,'Typed during read');
 assert.equal(elements.aliasOrType.value,'Sam');assert.equal(elements.email.value,'Me@example.test');
 assert.equal(elements.phone.value,'0413 2000000');assert.equal(added[0].label,'Bookings');
 let stopped=false;
 await handlers.paste({clipboardData:{files:[image]},stopPropagation(){stopped=true;},preventDefault(){}});
 assert.equal(stopped,true);assert.equal(requests,2);assert.equal(added.length,1);
 assert.equal(elements.phone.value,'0413 2000000');
});

test('Services have one editable private rating per member and a shared average',async()=>{
 const h=await harness();
 try{
  const {user,admin}=await sessions(h);
  const edit=(await(await h.request('/api/directory/units/unit1')).json()).entry;
  const rate=(score,viewer=member,token=user.csrfToken)=>h.request('/api/directory/units/unit1/rating',{method:'PUT',data:{score},token},viewer);
  assert.equal((await rate(8)).status,404);
  const changed=await h.request('/api/directory/units/unit1',{method:'PUT',token:admin.csrfToken,data:{...editFields(edit),aliasOrType:'Service',category:edit.category,website:'',scope:edit.scope}});
  assert.equal(changed.status,200,await changed.clone().text());
  const read=async viewer=>(await(await h.request('/api/directory?kind=units&entry=unit1',{},viewer)).json()).entry;
  assert.deepEqual((await read(member)).rating,{count:0,average:null,mine:null});
  for(const v of [0,11,1.2,'7',false])assert.equal((await rate(v)).status,400);
  assert.equal((await rate(3,member,'')).status,403);
  assert.equal((await rate(2,{},'')).status,401);
  assert.deepEqual((await(await rate(1)).json()).rating,{count:1,average:1,mine:1});
  assert.deepEqual((await(await rate(10,owner,admin.csrfToken)).json()).rating,{count:2,average:5.5,mine:10});
  assert.deepEqual((await(await rate(8)).json()).rating,{count:2,average:9,mine:8});
  assert.deepEqual((await read(owner)).rating,{count:2,average:9,mine:10});
  const all=(await(await h.request('/api/directory?kind=all&q=Workshop',{},member)).json()).entries;
  assert.deepEqual(all.find(r=>r.id==='unit1').rating,{count:2,average:9,mine:8});
  assert.equal((await(await h.request('/api/directory?kind=people&entry=31',{},member)).json()).entry.rating,undefined);
  assert.deepEqual((await(await rate(null)).json()).rating,{count:1,average:10,mine:null});
  assert.equal(h.sqlite.prepare('SELECT COUNT(*) n FROM auronet_service_ratings').get().n,1);
 }finally{h.sqlite.close();}
});


test('Both independently saved plumbers appear in full directory and quick search, including plumbing labels',async()=>{
 const h=await harness();
 try{
  const {user}=await sessions(h);
  const base={listingFor:'other',subtitle:'',aliasOrType:'',address:'',email:'',phone:'',photo:''};
  const add=async fields=>{
   const response=await h.request('/api/directory/people',{method:'POST',token:user.csrfToken,data:{...base,...fields}},member);
   assert.equal(response.status,201,await response.clone().text());return (await response.json()).entry;
  };
  const first=await add({name:'First Plumber'});
  const second=await add({name:'Second contact',contacts:[{kind:'phone',label:'Plumbing',value:'9876543210'}]});
  await add({name:'Unrelated contact'});
  for(const q of ['Plumber','plumbers','plumbing']){
   for(const view of ['','&view=search']){
    const result=await(await h.request('/api/directory?kind=people&q='+q+view,{},member)).json();
    assert.deepEqual(new Set(result.entries.map(entry=>entry.id)),new Set([first.id,second.id]));
    if(view)assert.ok(result.entries.every(entry=>!entry.phone&&!entry.contacts));
   }
  }
  assert.equal((await h.request('/api/directory?kind=people&q=plumber&view=search',{},{})).status,401);
 }finally{h.sqlite.close();}
});

test('Directory reviews belong to the signed-in rater and share only the written review, score and date',async()=>{
 const h=await harness();
 try{
  const {user,admin}=await sessions(h),path='/api/directory/units/unit1';
  const edit=(await(await h.request(path)).json()).entry;
  const put=(data,token=user.csrfToken,viewer=member)=>h.request(path+'/reviews',{method:'PUT',data,token},viewer);
  const rate=score=>h.request(path+'/rating',{method:'PUT',data:{score},token:user.csrfToken},member);
  const read=async(viewer=owner)=>(await(await h.request(path+'/reviews',{},viewer)).json());
  assert.equal((await h.request(path+'/reviews')).status,404);
  const changed=await h.request(path,{method:'PUT',token:admin.csrfToken,data:{...editFields(edit),aliasOrType:'Service',category:edit.category,website:'',scope:edit.scope}});
  assert.equal(changed.status,200);
  assert.equal((await h.request(path+'/reviews',{},{})).status,401);
  assert.equal((await put({review:'Good'},'')).status,403);
  assert.equal((await put({review:'Good'})).status,409);
  assert.equal((await rate(8)).status,200);
  for(const data of [{review:' '},{review:'x'.repeat(1001)},{review:false},{review:'Good',score:9},{review:'Good',voter:'someone'}])
   assert.equal((await put(data)).status,400);
  assert.deepEqual((await read()).reviews,[]);
  const saved=await put({review:'Very helpful staff.'});
  assert.equal(saved.status,200,await saved.clone().text());
  assert.ok((await saved.json()).hasReview);
  assert.ok(!h.sqlite.prepare('SELECT review FROM auronet_service_ratings').get().review.includes('Very helpful staff.'));
  const other=await read();
  assert.equal(other.hasReview,false);
  assert.equal(other.reviewCount,1);
  assert.deepEqual(other.reviews,[{score:8,text:'Very helpful staff.',mine:false,updatedAt:other.reviews[0].updatedAt}]);
  assert.ok(other.reviews[0].updatedAt>0);
  assert.equal((await put({review:null},admin.csrfToken,owner)).status,409);
  assert.equal((await rate(9)).status,200);
  assert.equal((await read()).reviews[0].score,9);
  const updated=await(await put({review:'Quick repair.'})).json();
  assert.equal(updated.reviews.length,1);
  assert.equal(updated.reviews[0].text,'Quick repair.');
  assert.equal(updated.reviews[0].mine,true);
  const removed=await(await put({review:null})).json();
  assert.equal(removed.rating.mine,9);
  assert.equal(removed.reviewCount,0);
  assert.equal((await put({review:'Quick repair.'})).status,200);
  assert.equal((await rate(null)).status,200);
  assert.deepEqual((await read()).reviews,[]);
 }finally{h.sqlite.close();}
});

test('Community-added service contacts show ratings in People, All and direct links without rating personal profiles',async()=>{
 const h=await harness();
 try{
  const {user,admin}=await sessions(h);
  const id='person-'+crypto.randomUUID(),key='directory:entry:people:'+id;
  const fields={name:'Shankar Plumber',subtitle:'',aliasOrType:'',address:'',email:'',phone:'',photo:'',contacts:[{kind:'phone',label:'mobile',value:'9876543210'}]};
  // Reproduce a contributed listing that predates the contact type field.
  const value=await encrypt(h.env,{created:true,fields,editorMemberId:'contributor',version:1},key);
  h.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(key,value);
  const path='/api/directory/people/'+id;
  const read=async()=>(await(await h.request('/api/directory?kind=people&entry='+id,{},member)).json()).entry;
  const send=(url,data,token=user.csrfToken,viewer=member)=>h.request(url,{method:'PUT',data,token},viewer);
  const before=await read();
  assert.deepEqual(before.rating,{count:0,mine:null,average:null});
  assert.equal(before.canEdit,false);
  assert.equal((await send(path+'/rating',{score:8})).status,200);
  const written=await send(path+'/reviews',{review:'Helpful and on time.'});
  assert.equal(written.status,200,await written.clone().text());
  assert.equal((await read()).hasReview,true);
  for(const kind of ['people','all']){
   const result=await(await h.request('/api/directory?kind='+kind+'&q=Plumber')).json();
   const listing=result.entries.find(e=>e.id===id);
   assert.deepEqual(listing.rating,{count:1,average:8,mine:null});
   assert.equal(listing.reviewCount,1);
  }
  const review=(await(await h.request(path+'/reviews')).json()).reviews[0];
  assert.equal(review.text,'Helpful and on time.');
  assert.equal(review.mine,false);
  assert.equal((await h.request(path+'/reviews',{},{})).status,401);
  const change=(version,contactType)=>send(path,{...fields,version,contactType},admin.csrfToken,owner);
  assert.equal((await change(1,'person')).status,200);
  assert.equal((await read()).rating,undefined);
  assert.equal((await send(path+'/rating',{score:4})).status,404);
  assert.equal((await h.request(path+'/reviews')).status,404);
  assert.equal((await change(2,'service')).status,200);
  assert.equal((await read()).reviewCount,1);
  const personal=(await(await h.request('/api/directory/people/31',{},member)).json()).entry;
  assert.equal((await send('/api/directory/people/31',{...editFields(personal),contactType:'service'})).status,400);
  assert.equal((await send('/api/directory/people/31/rating',{score:7})).status,404);
  for(const [extra,eligible] of [[{},false],[{contactType:'service'},true],[{contacts:[{kind:'phone',label:'Plumbing',value:'9876543210'}]},true]]){
   const response=await h.request('/api/directory/people',{method:'POST',token:user.csrfToken,data:{...fields,listingFor:'other',name:'New contact',...extra}},member);
   const added=(await response.json()).entry;
   const detail=await(await h.request('/api/directory?kind=people&entry='+added.id,{},member)).json();
   assert.equal(!!detail.entry.rating,eligible);
  }
 }finally{h.sqlite.close();}
});

test('Admin service contact import previews, validates, skips matches and appends encrypted cards once',async()=>{
 const h=await harness();
 try{
  const {admin,user}=await sessions(h);
  const send=(entries,confirm=true,token=admin.csrfToken,who=owner)=>h.request('/api/admin/directory-contacts',{method:'POST',token,data:{entries,confirm}},who);
  const service={name:'Sample repair shop',phone:'+91 81234 55555\n044 12345678',serviceCategory:'Repair'};
  const entries=[service,{...service,phone:'8123455555'},{...service,phone:'9000000001'},{...service,phone:'+91 413 1234567'},{...service,phone:'8888888888',email:'Workshop@example.test'}];
  const count=()=>h.sqlite.prepare("SELECT count(*) n FROM auronet_settings WHERE key LIKE 'directory:entry:people:%'").get().n;
  assert.equal((await send(entries,true,user.csrfToken,member)).status,403);
  assert.equal((await send(entries,true,'')).status,403);
  assert.equal((await send([service,{...service,phone:'--'}])).status,400);
  assert.equal((await send([{...service,ownerMemberId:'someone'}])).status,400);
  const preview=await send(entries,false);
  assert.equal(preview.status,200,await preview.clone().text());
  assert.deepEqual(await preview.json(),{ready:1,skipped:[2,3,4,5]});
  assert.equal(count(),0);
  assert.equal((await (await send(entries)).json()).added,1);
  assert.equal((await (await send(entries)).json()).added,0);
  assert.equal(count(),1);
  assert.ok(!h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key LIKE 'directory:entry:people:%'").get().value.includes(service.name));
  const view=await (await h.request('/api/directory?kind=all&serviceCategory=Repair',{},member)).json();
  assert.equal(view.total,1);
  assert.equal(view.entries[0].phone,service.phone);
  assert.equal(view.entries[0].canEdit,false);
  assert.equal(view.entries[0].contactType,'service');
  assert.deepEqual(view.counts,{people:66,units:1});
 }finally{h.sqlite.close();}
});
