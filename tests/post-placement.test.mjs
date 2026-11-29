import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'},other={'oai-authenticated-user-id':'other-subject','oai-authenticated-user-email':'other@example.test'};
function harness(){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]}}});return {...h,async request(path,method='GET',data,token,who=owner){return app.fetch(new Request('https://community.test'+path,{method,headers:{...who,...(method==='GET'?{}:{origin:'https://community.test','sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':token||''})},...(data?{body:JSON.stringify(data)}:{})}),h.env,{});}};}
async function prepare(h){const admin=await(await h.request('/api/session')).json();for(const identity of [member,other])await h.request('/api/admin/users','POST',{name:'Member',email:identity['oai-authenticated-user-email'],role:'User',status:'Approved',groups:[]},admin.csrfToken);h.env.RESIDENT_ACCESS='enabled';const user=await(await h.request('/api/session','GET',undefined,undefined,member)).json(),stranger=await(await h.request('/api/session','GET',undefined,undefined,other)).json();return {admin,user,stranger};}
const fields={title:'A water update',body:'The full update.',type:'Announcement',visibility:'Public',group:'',image:'/post-media/'+('a'.repeat(64))+'.jpg',video:'https://youtu.be/abcdefghijk',link:'https://example.test/water'};
async function create(h,token,who=member,changes={}){const response=await h.request('/api/content','POST',{...fields,...changes},token,who);assert.equal(response.status,201,await response.clone().text());return (await response.json()).post;}
async function source(h,token){const image='/post-media/'+('b'.repeat(64))+'.jpg';await h.env.BUCKET.put(image.slice(1),'logo');const response=await h.request('/api/news-sources','POST',{name:'Community Updates',website:'https://example.test/',description:'Community source.',image},token);assert.equal(response.status,201);return (await response.json()).source;}

test('Changing placement keeps the same post, author, attachments, comments, reactions and ownership',async()=>{
 const h=harness();try{const {admin,user}=await prepare(h);let post=await create(h,user.csrfToken);const path='/api/content/'+post.id,commentPath='/api/posts/'+post.id+'/comments',reactionPath='/api/posts/'+post.id+'/reactions';
 assert.equal((await h.request(commentPath,'POST',{text:'Keep this response.'},user.csrfToken,member)).status,200);await h.request(reactionPath,'POST',{emoji:'👍🏽'},user.csrfToken,member);
 for(const type of ['General','Discussion','Question','Report','Newsletter','Good news','Blog','Announcement']){const response=await h.request(path,'PUT',{title:post.title,body:post.body,type,version:post.version},user.csrfToken,member);assert.equal(response.status,200,await response.clone().text());post=(await response.json()).post;assert.equal(post.type,type);assert.equal(post.author,'Member');assert.equal(post.canEdit,true);for(const key of ['image','video','link'])assert.equal(post[key],fields[key]);}
 // An admin can move somebody else's post without taking ownership.
 let response=await h.request(path,'PUT',{title:post.title,body:post.body,type:'General',version:post.version},admin.csrfToken);post=(await response.json()).post;assert.equal(post.author,'Member');assert.equal(post.isAuthor,false);
 const visible=(await(await h.request('/api/content','GET',undefined,undefined,member)).json()).posts.find(p=>p.id===post.id);assert.equal(visible.canEdit,true);assert.equal(visible.isAuthor,true);assert.equal(visible.commentCount,1);assert.equal(visible.reactionCount,1);assert.equal((await(await h.request(commentPath)).json()).comments[0].text,'Keep this response.');assert.equal((await(await h.request(reactionPath)).json()).counts['👍🏽'],1);
 assert.equal((await h.request(path,'PUT',{title:post.title,body:post.body,type:'Report',version:1},admin.csrfToken)).status,409);
 }finally{h.sqlite.close();}
});

test('Moving into News requires an admin and a valid source, with source attribution preserved on later moves',async()=>{
 const h=harness();try{const {admin,user,stranger}=await prepare(h),identity=await source(h,admin.csrfToken);let post=await create(h,user.csrfToken);const path='/api/content/'+post.id,edit=extra=>({title:post.title,body:post.body,version:post.version,...extra});
 assert.equal((await h.request(path,'PUT',edit({type:'News',sourceId:identity.id}),user.csrfToken,member)).status,403);
 assert.equal((await h.request(path,'PUT',edit({sourceId:identity.id}),user.csrfToken,member)).status,403);
 assert.equal((await h.request(path,'PUT',edit({type:'General'}),stranger.csrfToken,other)).status,404);
 assert.equal((await h.request(path,'PUT',edit({type:'News'}),admin.csrfToken)).status,400);
 assert.equal((await h.request(path,'PUT',edit({type:'News',sourceId:crypto.randomUUID()}),admin.csrfToken)).status,404);

 assert.equal((await h.request(path,'PUT',edit({type:'Fake'}),admin.csrfToken)).status,400);
 let response=await h.request(path,'PUT',edit({type:'News',sourceId:identity.id}),admin.csrfToken);assert.equal(response.status,200,await response.clone().text());post=(await response.json()).post;assert.equal(post.type,'News');assert.equal(post.author,identity.name);assert.equal(post.sourceId,identity.id);assert.equal(post.authorAvatar.src,identity.image);assert.equal(post.ownerId,undefined);
 response=await h.request(path,'PUT',edit({type:'Announcement'}),admin.csrfToken);assert.equal(response.status,200);post=(await response.json()).post;assert.equal(post.sourceId,identity.id);assert.equal(post.author,identity.name);
 const privatePost=await create(h,admin.csrfToken,owner,{visibility:'Private'});assert.equal((await h.request('/api/content/'+privatePost.id,'PUT',{title:privatePost.title,body:privatePost.body,version:1,type:'News',sourceId:identity.id},admin.csrfToken)).status,400);
 assert.equal((await h.request(path,'PUT',edit({type:'General'}),'',{})).status,401);
 }finally{h.sqlite.close();}
});

function ui(role='Admin',type='Announcement',visibility='Public'){
 const source={id:'source-id',name:'Community Updates'},calls=[],controls=Object.fromEntries(['[data-placement-source]','[data-placement-hint]','[data-placement-source-status]','[data-placement-create-source]'].map(key=>[key,{}]));
 const form={isConnected:true,elements:{type:{value:type},sourceId:{value:''}},querySelector:key=>controls[key]},context={window:{AuroSecurity:{session:{role},request:async path=>{calls.push(path);return {sources:[source]};}},AuroCommunityNews:{openSources:callback=>callback({id:'new-source',name:'New source'})}}};
 vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);return {editor:context.window.AuroPostEditor,form,controls,calls,post:{type,visibility},context};
}
test('The editor keeps source selection visible independently of the post section',async()=>{
 const h=ui();assert.match(h.editor.placementMarkup(h.post),/value="Announcement" selected/);assert.match(h.editor.placementMarkup(h.post),/value="News"/);
 const binding=h.editor.bindPlacement(h.form,h.post);assert.equal(h.calls.length,1);assert.equal(h.controls['[data-placement-source]'].hidden,false);assert.match(h.controls['[data-placement-hint]'].textContent,/Announcements, reports & newsletters/);assert.equal((await binding.values()).type,'Announcement');
 h.form.elements.type.value='News';h.form.elements.type.onchange();await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(h.calls,['/api/news-sources']);assert.equal(h.controls['[data-placement-source]'].hidden,false);assert.equal(h.form.elements.sourceId.required,true);await assert.rejects(binding.values(),/Choose a news source/);
 h.controls['[data-placement-create-source]'].onclick();assert.equal((await binding.values()).sourceId,'new-source');h.form.elements.type.value='General';h.form.elements.type.onchange();assert.equal(h.controls['[data-placement-source]'].hidden,false);assert.equal(h.form.elements.sourceId.required,false);assert.equal((await binding.values()).type,'General');assert.equal((await binding.values()).sourceId,'new-source');
 const user=ui('User');assert.ok(!user.editor.placementMarkup(user.post).includes('value="News"'));const group=ui('Admin','General','Private');assert.ok(!group.editor.placementMarkup(group.post).includes('value="News"'));group.editor.bindPlacement(group.form,group.post);assert.match(group.controls['[data-placement-hint]'].textContent,/Access stays restricted/);
});
test('Admins can choose and change a source on a community conversation without moving it to News',async()=>{
 const h=harness();try{const {admin,user}=await prepare(h),identity=await source(h,admin.csrfToken);let post=await create(h,user.csrfToken,member,{type:'Article'});const path='/api/content/'+post.id;
 let response=await h.request(path,'PUT',{title:post.title,body:post.body,type:'General',sourceId:identity.id,version:post.version},admin.csrfToken);assert.equal(response.status,200,await response.clone().text());post=(await response.json()).post;assert.equal(post.type,'General');assert.equal(post.sourceId,identity.id);assert.equal(post.author,identity.name);assert.equal(post.isAuthor,false);assert.equal(post.authorAvatar.src,identity.image);
 response=await h.request(path,'PUT',{title:post.title,body:post.body,type:'Announcement',sourceId:identity.id,version:post.version},admin.csrfToken);assert.equal(response.status,200);post=(await response.json()).post;assert.equal(post.type,'Announcement');assert.equal(post.sourceId,identity.id);
 assert.equal((await h.request(path,'PUT',{title:post.title,body:post.body,type:'General',sourceId:identity.id,version:post.version},user.csrfToken,member)).status,403);
 const plain=await create(h,user.csrfToken,member,{type:'Article'});response=await h.request('/api/content/'+plain.id,'PUT',{title:plain.title,body:plain.body,type:'General',version:plain.version},admin.csrfToken);assert.equal((await response.json()).post.author,'Member');
 }finally{h.sqlite.close();}
});
test('Every member post type stores a gallery, retains its cover, and supports safe edit/removal',async()=>{
 const h=harness();try{const {user}=await prepare(h),images=['c','d','e'].map(value=>'/post-media/'+value.repeat(64)+'.jpg');for(const image of images)await h.env.BUCKET.put(image.slice(1),'photo');
  for(const type of ['Article','Announcement','Report','Newsletter','Blog','Good news']){const post=await create(h,user.csrfToken,member,{type,images});assert.deepEqual(post.images,images);assert.equal(post.image,images[0]);}
  let post=await create(h,user.csrfToken,member,{images}),path='/api/content/'+post.id;
  let response=await h.request(path,'PUT',{title:post.title,body:'Updated text',version:post.version},user.csrfToken,member);post=(await response.json()).post;assert.deepEqual(post.images,images);
  response=await h.request(path,'PUT',{title:post.title,body:post.body,image:images[0],version:post.version},user.csrfToken,member);post=(await response.json()).post;assert.deepEqual(post.images,images);
  response=await h.request(path,'PUT',{title:post.title,body:post.body,images:images.slice(1),version:post.version},user.csrfToken,member);post=(await response.json()).post;assert.equal(post.image,images[1]);assert.deepEqual(post.images,images.slice(1));
  response=await h.request(path,'PUT',{title:post.title,body:post.body,images:[],image:'',version:post.version},user.csrfToken,member);post=(await response.json()).post;assert.equal(post.image,undefined);assert.equal(post.images,undefined);
 }finally{h.sqlite.close();}
});
test('Gallery media authorization covers every image in private posts and drafts',async()=>{
 const h=harness();try{const {user}=await prepare(h),images=['c','d'].map(value=>'/post-media/'+value.repeat(64)+'.jpg');for(const image of images)await h.env.BUCKET.put(image.slice(1),'photo');
  const post=await create(h,user.csrfToken,member,{visibility:'Private',images});for(const image of images){assert.equal((await h.request(image,'GET',undefined,undefined,member)).status,200);assert.equal((await h.request(image,'GET',undefined,undefined,other)).status,404);assert.equal((await h.request(image,'GET',undefined,undefined,{})).status,401);}
  const third='/post-media/'+'e'.repeat(64)+'.jpg';await h.env.BUCKET.put(third.slice(1),'draft');const response=await h.request('/api/drafts','POST',{...fields,type:'Article',images:[third]},user.csrfToken,member);assert.equal(response.status,201);assert.equal((await h.request(third,'GET',undefined,undefined,member)).status,200);assert.equal((await h.request(third,'GET',undefined,undefined,other)).status,404);
  const draft=(await response.json()).draft;assert.deepEqual(draft.images,[third]);assert.ok(!h.sqlite.prepare('SELECT ciphertext FROM auronet_drafts WHERE id=?').get(draft.id).ciphertext.includes(third));
 }finally{h.sqlite.close();}
});
test('Admin post editing replaces galleries while legacy text-only edits retain them',async()=>{
 const h=harness();try{const {admin}=await prepare(h),images=['c','d'].map(value=>'/post-media/'+value.repeat(64)+'.jpg'),data={title:'An admin gallery',body:'Community story.',type:'Announcement',visibility:'Public',group:'',status:'Published',priority:'Normal',images};
  let response=await h.request('/api/admin/content','POST',data,admin.csrfToken);assert.equal(response.status,201);let record=(await response.json()).record;assert.deepEqual(record.images,images);const path='/api/admin/content/'+record.id;
  const {images:skip,...plain}=data;response=await h.request(path,'PUT',{...plain,version:record.version},admin.csrfToken);record=(await response.json()).record;assert.deepEqual(record.images,images);
  response=await h.request(path,'PUT',{...data,images:[images[1]],version:record.version},admin.csrfToken);record=(await response.json()).record;assert.deepEqual(record.images,[images[1]]);assert.equal(record.image,images[1]);
  response=await h.request(path,'PUT',{...data,images:[],version:record.version},admin.csrfToken);record=(await response.json()).record;assert.equal(record.images,undefined);assert.equal(record.image,undefined);
 }finally{h.sqlite.close();}
});
