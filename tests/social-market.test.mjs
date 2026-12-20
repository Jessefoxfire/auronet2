import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker,encrypt,decrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const privateData={...JSON.parse(fs.readFileSync('server/private-data.json')),eventsSeed:{events:[]},groups:[{value:'test-group',name:'Test group'}]};
const app=createWorker({assets:{'/index.html':{type:'text/html',body:Buffer.from('App').toString('base64')}},routes:{'/':'/index.html','/buy-sell-donate/':'/index.html','/bazaar/':'/index.html'},privateData});
const origin='https://test.example',owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'};
function harness(){const store=setup();return {...store,async request(path,{method='GET',data,token,form}={},identity=owner){return app.fetch(new Request(origin+path,{method,headers:{...identity,...(method!=='GET'?{origin,'sec-fetch-site':'same-origin','x-csrf-token':token||'',...(form?{}:{'content-type':'application/json'})}:{})},...(form?{body:form}:data===undefined?{}:{body:JSON.stringify(data)})}),store.env);},close(){store.sqlite.close();}};}
async function session(h,identity=owner){const response=await h.request('/api/session',{},identity);assert.equal(response.status,200,await response.clone().text());return response.json();}
async function memberSession(h,admin){const r=await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]}});assert.equal(r.status,201);h.env.RESIDENT_ACCESS='enabled';return session(h,member);}
async function post(h,token,extra={}){const r=await h.request('/api/content',{method:'POST',token,data:{title:'A community story',body:'The whole story.',type:'Article',visibility:'Public',group:'',...extra}});assert.equal(r.status,201,await r.clone().text());return (await r.json()).post;}
const listing={sellerName:'Listing contact',kind:'Sell',title:'Community bicycle',description:'A useful bicycle in good condition.',price:1200.25,location:'Auroville',condition:'Good',email:'contact@example.test',phone:'+91 90000 12345',image:'',status:'Active'};
async function create(h,token,data=listing,identity=owner){const r=await h.request('/api/marketplace',{method:'POST',token,data},identity);assert.equal(r.status,201,await r.clone().text());return (await r.json()).listing;}

test('Reactions persist one choice per account, aggregate skin tones, and can be changed or removed',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),p=await post(h,admin.csrfToken),path='/api/posts/'+p.id+'/reactions';
 for(const emoji of ['👍🏻','👍🏿','❤️']){const r=await h.request(path,{method:'POST',token:admin.csrfToken,data:{emoji}});assert.equal(r.status,200);const state=await r.json();assert.deepEqual(state,{counts:{[emoji]:1},mine:emoji});}
 await Promise.all([1,2].map(()=>h.request(path,{method:'POST',token:user.csrfToken,data:{emoji:'👍🏽'}},member)));
 let state=await (await h.request(path)).json();assert.deepEqual(state,{counts:{'❤️':1,'👍🏽':1},mine:'❤️'});assert.equal((await (await h.request(path,{},member)).json()).mine,'👍🏽');assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_post_reactions').get().n,2);assert.ok(!JSON.stringify(state).includes('subject'));
 assert.equal((await h.request(path,{method:'POST',token:admin.csrfToken,data:{emoji:null}})).status,200);state=await (await h.request(path)).json();assert.deepEqual(state,{counts:{'👍🏽':1},mine:null});
 }finally{h.close();}});
test('Reactions enforce post visibility, membership, CSRF and exact emoji input',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),p=await post(h,admin.csrfToken,{visibility:'Private'}),path='/api/posts/'+p.id+'/reactions';
 for(const method of ['GET','POST'])assert.equal((await h.request(path,{method,token:user.csrfToken,data:method==='POST'?{emoji:'👍'}:undefined},member)).status,404);
 assert.equal((await h.request(path,{},{})).status,401);assert.equal((await h.request(path,{method:'POST',data:{emoji:'👍'}})).status,403);
 for(const data of [{emoji:'not-an-emoji'},{emoji:'👍',actor:'spoofed'},{}])assert.equal((await h.request(path,{method:'POST',token:admin.csrfToken,data})).status,400);
 const r=await h.request('/api/admin/content',{method:'POST',token:admin.csrfToken,data:{title:'Unpublished',body:'Draft',type:'General',visibility:'Public',group:'',status:'Draft'}});assert.equal(r.status,201);const draft=(await r.json()).record;assert.equal((await h.request('/api/posts/'+draft.id+'/reactions')).status,404);
 assert.equal((await h.request('/api/posts/00000000-0000-4000-8000-000000000000/reactions')).status,404);
 }finally{h.close();}});
test('Marketplace creation, search source, completion, removal and relisting preserve ownership and versions',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin);const own=await create(h,user.csrfToken,listing,member);assert.equal(own.pricePaise,120025);assert.equal(own.author,'Member');assert.equal(own.canEdit,true);assert.equal(own.version,1);const saved=h.sqlite.prepare('SELECT payload,owner_actor FROM auronet_market_listings WHERE id=?').get(own.id);assert.ok(!saved.payload.includes('bicycle'));assert.notEqual(saved.owner_actor,'member-subject');
 const viewed=(await (await h.request('/api/marketplace')).json()).listings[0];assert.equal(viewed.id,own.id);assert.equal(viewed.canEdit,true);assert.equal(viewed.owner_actor,undefined);
 let r=await h.request('/api/marketplace/'+own.id,{method:'PUT',token:user.csrfToken,data:{...listing,title:'Updated bicycle',version:1,status:'Completed'}},member);assert.equal(r.status,200);assert.equal((await r.json()).listing.version,2);assert.equal((await (await h.request('/api/marketplace')).json()).listings.length,1);assert.equal((await (await h.request('/api/marketplace?mine=1',{},member)).json()).listings[0].status,'Completed');
 assert.equal((await h.request('/api/marketplace/'+own.id,{method:'PUT',token:user.csrfToken,data:{...listing,version:1}},member)).status,409);
 assert.equal((await h.request('/api/marketplace/'+own.id+'/remove',{method:'POST',token:user.csrfToken,data:{version:2,confirm:true}},member)).status,200);assert.equal((await (await h.request('/api/marketplace?mine=1',{},member)).json()).listings[0].status,'Removed');
 r=await h.request('/api/marketplace/'+own.id,{method:'PUT',token:admin.csrfToken,data:{...listing,version:3}});assert.equal(r.status,200);assert.equal((await r.json()).listing.author,'Member');assert.equal((await (await h.request('/api/marketplace')).json()).listings.length,1);
 }finally{h.close();}});
test('Marketplace rejects cross-account changes, missing contacts, arbitrary images and mass assignment',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),own=await create(h,admin.csrfToken);const visible=(await (await h.request('/api/marketplace',{},member)).json()).listings[0];assert.equal(visible.canEdit,false);assert.equal((await (await h.request('/api/marketplace?mine=1',{},member)).json()).listings.length,0);
 assert.equal((await h.request('/api/marketplace/'+own.id,{method:'PUT',token:user.csrfToken,data:{...listing,version:1}},member)).status,404);assert.equal((await h.request('/api/marketplace/'+own.id+'/remove',{method:'POST',token:user.csrfToken,data:{version:1,confirm:true}},member)).status,404);
 assert.equal((await h.request('/api/marketplace',{method:'POST',data:listing})).status,403);assert.equal((await h.request('/api/marketplace',{},{})).status,401);assert.equal((await h.request('/buy-sell-donate/',{},{})).status,302);
 for(const extra of [{email:'',phone:''},{price:-1},{price:'500'},{image:'https://other.example/photo.jpg'},{image:'/event-media/'+('a'.repeat(64))+'.jpg'},{owner_actor:'forged'},{author:'Forged'},{status:'Removed'}])assert.equal((await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{...listing,...extra}})).status,400,JSON.stringify(extra));
 assert.equal((await h.request('/api/marketplace/'+own.id+'/remove',{method:'POST',token:admin.csrfToken,data:{version:1,confirm:false}})).status,400);assert.equal((await h.request('/api/marketplace/'+own.id,{method:'POST',token:admin.csrfToken,data:listing})).status,405);assert.equal((await h.request('/api/marketplace/photo')).status,404);
 const free=await create(h,admin.csrfToken,{...listing,kind:'Donate',price:42});assert.equal(free.pricePaise,0);
 }finally{h.close();}});
test('Members and admins supply a contact name and phone without changing the accountable author',async()=>{
 const h=harness();try{
  const admin=await session(h),user=await memberSession(h,admin),sellerName='Community Seller',phone='+91 90000 12345';
  const item=await create(h,admin.csrfToken,{...listing,sellerName,phone,email:''});
  assert.equal(item.sellerName,sellerName);assert.equal(item.phone,phone);assert.equal(item.author,admin.displayName);
  const visible=(await(await h.request('/api/marketplace/'+item.id,{},member)).json()).listing;
  assert.equal(visible.sellerName,sellerName);assert.equal(visible.phone,phone);assert.equal(visible.canEdit,false);
  assert.ok(!h.sqlite.prepare('SELECT payload FROM auronet_market_listings WHERE id=?').get(item.id).payload.includes(sellerName));
  const updated=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,sellerName:'Updated Seller',phone,version:1}});
  assert.equal(updated.status,200);assert.equal((await updated.json()).listing.sellerName,'Updated Seller');
  assert.equal((await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{...listing,sellerName,phone:''}})).status,400);
  const memberItem=await create(h,user.csrfToken,{...listing,sellerName,phone},member);assert.equal(memberItem.sellerName,sellerName);assert.equal(memberItem.author,'Member');
 }finally{h.close();}
});
test('Marketplace photos strip metadata and are available only to approved members with a visible listing',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),jpeg=fs.readFileSync('web/assets/community-together.jpg'),secret=Buffer.from('PRIVATE GPS METADATA'),tagged=Buffer.concat([jpeg.subarray(0,2),Buffer.from([255,225,0,secret.length+2]),secret,jpeg.subarray(2)]),form=new FormData();form.set('photo',new Blob([tagged],{type:'image/jpeg'}),'private-name.jpg');
 let r=await h.request('/api/marketplace/photo',{method:'POST',token:admin.csrfToken,form});assert.equal(r.status,201,await r.clone().text());const {image}=await r.json();assert.match(image,/^\/market-media\/[a-f0-9]{64}\.jpg$/);assert.equal((await h.request(image)).status,404);const own=await create(h,admin.csrfToken,{...listing,image});r=await h.request(image,{},member);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store, max-age=0');assert.ok(!Buffer.from(await r.arrayBuffer()).includes(secret));assert.equal((await h.request(image,{},{})).status,401);
 await h.request('/api/marketplace/'+own.id+'/remove',{method:'POST',token:admin.csrfToken,data:{confirm:true,version:1}});assert.equal((await h.request(image,{},member)).status,404);assert.equal((await h.request(image)).status,200);
 const invalid=new FormData();invalid.set('photo',new Blob(['not an image'],{type:'image/jpeg'}),'invalid.jpg');assert.equal((await h.request('/api/marketplace/photo',{method:'POST',token:user.csrfToken,form:invalid},member)).status,400);
 }finally{h.close();}});

test('Sharing separates login-required links from full text without reading identity or exporting extras',()=>{const context={window:{},URL};vm.runInNewContext(fs.readFileSync('web/post-actions.js','utf8'),context);const post={id:'30ef1286-29f9-4a5f-84fd-e54c8861b5db',title:'Community story',body:'Full text\nSecond line',author:'Jesse',date:'23 Nov 2026',ownerId:'private identity',email:'private@example.test'};assert.equal(context.window.AuroPostActions.shareLink(post),'https://www.auronet2.com/posts/'+post.id+'/');const text=context.window.AuroPostActions.shareText(post);assert.ok(text.includes(post.body));assert.ok(text.includes(post.title));assert.ok(!text.includes('private'));});
test('Authors can edit and delete their posts while preserving authorship, audience, priority and version checks',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),content={title:'Member post',body:'Original text',type:'Article',visibility:'Public',group:''};const r=await h.request('/api/content',{method:'POST',token:user.csrfToken,data:content},member);assert.equal(r.status,201);const own=(await r.json()).post;assert.equal(own.canEdit,true);const adminPost=await post(h,admin.csrfToken);const feed=(await (await h.request('/api/content',{},member)).json()).posts;assert.equal(feed.find(p=>p.id===adminPost.id).canEdit,false);assert.equal((await h.request('/api/content/'+adminPost.id,{method:'PUT',token:user.csrfToken,data:{title:'Overwrite',body:'No',version:1}},member)).status,404);assert.equal((await h.request('/api/content/'+own.id+'/delete',{method:'POST',token:user.csrfToken,data:{confirm:false,version:1}},member)).status,400);
 for(const extra of [{ownerId:'forged'},{priority:'Urgent'},{status:'Published'},{visibility:'Private'}])assert.equal((await h.request('/api/content/'+own.id,{method:'PUT',token:user.csrfToken,data:{title:'Edited',body:'Edited text',version:1,...extra}},member)).status,400);
 const edited=await h.request('/api/content/'+own.id,{method:'PUT',token:user.csrfToken,data:{title:'Edited title',body:'Edited text',version:1,video:'https://youtu.be/abcdefghijk',link:'https://auroville.org/'}},member);assert.equal(edited.status,200);const saved=(await edited.json()).post;assert.equal(saved.title,'Edited title');assert.equal(saved.version,2);assert.equal(saved.author,'Member');assert.equal(saved.visibility,'Public');assert.equal(saved.priority,'Normal');assert.equal(saved.ownerId,undefined);assert.equal((await h.request('/api/content/'+own.id,{method:'PUT',token:user.csrfToken,data:{title:'Stale',body:'Stale',version:1}},member)).status,409);
 const moderated=await h.request('/api/content/'+own.id,{method:'PUT',token:admin.csrfToken,data:{title:'Corrected',body:'Corrected text',version:2}});assert.equal(moderated.status,200);assert.equal((await moderated.json()).post.author,'Member');assert.equal((await h.request('/api/content/'+own.id+'/delete',{method:'POST',token:user.csrfToken,data:{confirm:true,version:3}},member)).status,200);assert.ok(!(await (await h.request('/api/content')).json()).posts.some(p=>p.id===own.id));assert.equal((await h.request('/api/posts/'+own.id+'/reactions')).status,404);assert.equal((await h.request('/api/content/'+own.id,{method:'PUT',token:user.csrfToken,data:{title:'Restore',body:'No',version:4}},member)).status,404);
 }finally{h.close();}});
test('Post photos and media links survive publishing and drafts, enforce private access and reject unsafe URLs',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),jpeg=fs.readFileSync('web/assets/community-together.jpg'),form=new FormData();form.set('photo',new Blob([jpeg],{type:'image/jpeg'}),'post.jpg');let r=await h.request('/api/content/photo',{method:'POST',token:admin.csrfToken,form});assert.equal(r.status,201);const {image}=await r.json();assert.match(image,/^\/post-media\/[a-f0-9]{64}\.jpg$/);assert.equal((await h.request(image)).status,404);const input={title:'Post with media',body:'Media story',type:'Article',visibility:'Private',group:'',image,video:'https://www.youtube.com/watch?v=abcdefghijk',link:'https://auroville.org/'};const p=await post(h,admin.csrfToken,input);assert.equal(p.image,image);assert.equal((await h.request(image)).status,200);assert.equal((await h.request(image,{},member)).status,404);assert.equal((await h.request(image,{},{})).status,401);
 const draft=await h.request('/api/drafts',{method:'POST',token:admin.csrfToken,data:input});assert.equal(draft.status,201);assert.equal((await draft.json()).draft.video,input.video);
 for(const extra of [{image:'https://evil.example/image.jpg'},{video:'javascript:alert(1)'},{link:'data:text/html,no'},{video:'https://user:password@example.test/'}])assert.equal((await h.request('/api/content',{method:'POST',token:user.csrfToken,data:{...input,...extra}},member)).status,400);
 r=await h.request('/api/content/'+p.id,{method:'PUT',token:admin.csrfToken,data:{title:p.title,body:p.body,version:1,image:'',video:'',link:''}});assert.equal(r.status,200);const cleared=(await r.json()).post;assert.equal(cleared.image,undefined);assert.equal(cleared.video,undefined);assert.equal(cleared.link,undefined);
 }finally{h.close();}});
test('Marketplace supports six gallery images, serves secondary photos, and removes access with the listing',async()=>{const h=harness();try{const admin=await session(h);await memberSession(h,admin);const images=['a','b'].map(c=>'/market-media/'+c.repeat(64)+'.jpg');for(const path of images)await h.env.BUCKET.put(path.slice(1),fs.readFileSync('web/assets/community-together.jpg'));const item=await create(h,admin.csrfToken,{...listing,image:images[0],images});assert.deepEqual(item.images,images);assert.equal(item.image,images[0]);assert.equal((await h.request(images[1],{},member)).status,200);const edit=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,image:images[1],images:[images[1]],version:1}});assert.equal(edit.status,200);assert.equal((await h.request(images[0],{},member)).status,404);assert.equal((await h.request(images[1],{},member)).status,200);assert.equal((await h.request('/api/marketplace/'+item.id+'/remove',{method:'POST',token:admin.csrfToken,data:{confirm:true,version:2}})).status,200);assert.equal((await h.request(images[1],{},member)).status,404);assert.equal((await h.request(images[1])).status,200);
 for(const invalid of [Array(7).fill(images[0]),['https://other.example/photo.jpg'],['/event-media/'+('a'.repeat(64))+'.jpg']])assert.equal((await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{...listing,images:invalid}})).status,400);
 }finally{h.close();}});
test('Video embeds use only the selected YouTube and Vimeo hosts and escape post media markup',()=>{const context={window:{},URL};vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);const editor=context.window.AuroPostEditor;assert.equal(editor.embedUrl('https://youtu.be/abcdefghijk'),'https://www.youtube-nocookie.com/embed/abcdefghijk');assert.equal(editor.embedUrl('https://vimeo.com/123456'),'https://player.vimeo.com/video/123456');for(const url of ['https://youtube.com.evil.example/watch?v=abcdefghijk','javascript:alert(1)','https://evil.example/video.mp4'])assert.equal(editor.embedUrl(url),'');assert.ok(!editor.fieldsMarkup({link:'"><script>bad</script>'}).includes('<script>'));assert.match(editor.mediaMarkup({video:'https://example.test/movie',title:'Test'}),/data-external/);});
test('Only admins create groups, and assigned members can publish privately to their new group',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin);assert.equal((await h.request('/api/community-groups',{method:'POST',token:user.csrfToken,data:{name:'Not allowed'}},member)).status,403);const r=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'Garden circle',description:'Grow and share together.'}});assert.equal(r.status,201,await r.clone().text());const group=(await r.json()).group;assert.equal(group.joined,true);assert.equal(group.canManage,true);assert.equal(group.author,admin.displayName);h.sqlite.prepare('UPDATE auronet_members SET groups_json=? WHERE email=?').run(JSON.stringify([group.id]),'member@example.test');assert.equal(group.owner_actor,undefined);const stored=h.sqlite.prepare('SELECT payload FROM auronet_groups WHERE id=?').get(group.id);assert.ok(!stored.payload.includes('Garden'));const publishing=await (await h.request('/api/groups',{},member)).json();assert.ok(publishing.some(g=>g.value===group.id&&g.links.some(l=>l.url.includes('visibility=Private'))));const row=h.sqlite.prepare('SELECT groups_json FROM auronet_members WHERE email=?').get('member@example.test');assert.ok(JSON.parse(row.groups_json).includes(group.id));
 const input={title:'Garden update',body:'Members only',type:'Article',visibility:'Private',group:group.id};const published=await h.request('/api/content',{method:'POST',token:user.csrfToken,data:input},member);assert.equal(published.status,201);const id=(await published.json()).post.id;
 const other={'oai-authenticated-user-id':'group-outsider','oai-authenticated-user-email':'other@example.test'};assert.equal((await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'Other',email:'other@example.test',role:'User',status:'Approved',groups:[]}})).status,201);const otherSession=await session(h,other);const directory=(await (await h.request('/api/community-groups',{},other)).json()).groups;assert.equal(directory[0].joined,false);assert.equal(directory[0].canManage,false);assert.ok(!(await (await h.request('/api/content',{},other)).json()).posts.some(p=>p.id===id));assert.equal((await h.request('/api/content',{method:'POST',token:otherSession.csrfToken,data:input},other)).status,403);assert.equal((await h.request('/groups/'+group.id+'/',{},other)).status,200);
 }finally{h.close();}});
test('Group edits require an admin or the existing owner, enforce version conflicts, and never change membership or ownership from input',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin);let r=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'Repair club',description:'Repair together.'}});const group=(await r.json()).group;for(const data of [{name:'',description:''},{name:'repair club',description:'Duplicate'},{name:'Bad',owner_actor:'spoof'}]){r=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data});assert.equal(r.status,data.name==='repair club'?409:400);}assert.equal((await h.request('/api/community-groups',{method:'POST',data:{name:'No CSRF'}})).status,403);assert.equal((await h.request('/api/community-groups',{},{})).status,401);
 r=await h.request('/api/community-groups/'+group.id,{method:'PUT',token:admin.csrfToken,data:{name:'Repair and reuse',description:'Updated',version:1}});assert.equal(r.status,200);assert.equal((await r.json()).group.version,2);assert.equal((await h.request('/api/community-groups/'+group.id,{method:'PUT',token:admin.csrfToken,data:{name:'Stale',version:1}})).status,409);
 r=await h.request('/api/community-groups/'+group.id,{method:'PUT',token:admin.csrfToken,data:{name:'Repair and reuse',description:'Admin correction',version:2}});assert.equal(r.status,200);assert.equal((await r.json()).group.author,admin.displayName);const adminGroup=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'Admin group'}});const adminId=(await adminGroup.json()).group.id;assert.equal((await h.request('/api/community-groups/'+adminId,{method:'PUT',token:user.csrfToken,data:{name:'Unauthorized',version:1}},member)).status,404);
 }finally{h.close();}});
test('The group-creation membership trigger rolls back the group when the creator has reached their membership limit',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin);h.sqlite.prepare('UPDATE auronet_members SET groups_json=? WHERE email=?').run(JSON.stringify(Array.from({length:20},(_,i)=>'existing-'+i)),'owner@example.test');const r=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'No room'}});assert.equal(r.status,409);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_groups').get().n,0);assert.equal(JSON.parse(h.sqlite.prepare('SELECT groups_json FROM auronet_members WHERE email=?').get('owner@example.test').groups_json).length,20);
 }finally{h.close();}});

test('A shared sale listing remains readable while its sold notice is current',async()=>{
 const h=harness();try{const admin=await session(h);await memberSession(h,admin);const item=await create(h,admin.csrfToken),path='/api/marketplace/'+item.id;
  let response=await h.request(path,{},member);assert.equal(response.status,200);const viewed=(await response.json()).listing;assert.equal(viewed.title,listing.title);assert.equal(viewed.canEdit,false);assert.equal(viewed.owner_actor,undefined);
  assert.equal((await h.request(path,{},{})).status,401);assert.equal((await h.request('/api/marketplace/'+crypto.randomUUID(),{},member)).status,404);
  response=await h.request('/buy-sell-donate/?listing='+item.id,{},{});assert.equal(response.status,302);assert.equal(new URL(response.headers.get('location'),'https://test.example').searchParams.get('return_to'),'/buy-sell-donate/?listing='+item.id);
  await h.request(path,{method:'PUT',token:admin.csrfToken,data:{...listing,version:item.version,status:'Completed'}});assert.equal((await h.request(path,{},member)).status,200);
 }finally{h.close();}
});
test('Listing sharing uses the exact member-only destination and a text preview without account or contact fields',()=>{
 const context={window:{},URL};vm.runInNewContext(fs.readFileSync('web/post-actions.js','utf8'),context);const item={kind:'marketplace',id:crypto.randomUUID(),title:'Community bicycle',listingKind:'Sell',price:'₹1,200.25',body:'A useful bicycle.',location:'Auroville',condition:'Good',email:'private@example.test',phone:'+919999999999',ownerId:'private-account'};
 assert.equal(context.window.AuroPostActions.shareLink(item),'https://www.auronet2.com/buy-sell-donate/?listing='+item.id);const text=context.window.AuroPostActions.shareText(item);for(const expected of [item.title,item.body,item.price,item.location])assert.ok(text.includes(expected));for(const privateValue of [item.email,item.phone,item.ownerId])assert.ok(!text.includes(privateValue));
});
test('Sign-in retains safe listing links and rejects arbitrary listing redirects',()=>{
 const context={window:{},document:{querySelector:()=>null},location:{search:''},URLSearchParams};vm.runInNewContext(fs.readFileSync('web/account.js','utf8'),context);const path='/buy-sell-donate/?listing='+crypto.randomUUID();context.location.search='?return_to='+encodeURIComponent(path);assert.equal(context.window.AuroAccount.signInTarget(),path);
 for(const path of ['https://attacker.test/buy-sell-donate/','//attacker.test/','/buy-sell-donate/?listing=bad','/buy-sell-donate/?listing='+crypto.randomUUID()+'&return_to=https://attacker.test']){context.location.search='?return_to='+encodeURIComponent(path);assert.equal(context.window.AuroAccount.signInTarget(),'/');}
});
test('The group reset preserves encrypted records and memberships, clears old groups, and is safe to retry',async()=>{
 const h=harness();try{const admin=await session(h);await memberSession(h,admin);h.sqlite.prepare("DELETE FROM auronet_settings WHERE key='groups-reset:2026-11-26'").run();
 const r=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'Old group',description:'Old description'}});assert.equal(r.status,201);const group=(await r.json()).group,old=h.sqlite.prepare('SELECT * FROM auronet_groups WHERE id=?').get(group.id);h.sqlite.prepare('UPDATE auronet_members SET groups_json=? WHERE email=?').run(JSON.stringify([group.id]),'member@example.test');const content=await post(h,admin.csrfToken,{visibility:'Private',group:group.id});
 const sql=fs.readFileSync('drizzle/0010_reset_working_groups.sql','utf8').replaceAll('--> statement-breakpoint','');h.sqlite.exec(sql);
 assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_groups').get().n,0);assert.equal(h.sqlite.prepare('SELECT groups_json FROM auronet_members WHERE email=?').get('member@example.test').groups_json,'[]');const archive=JSON.parse(h.sqlite.prepare("SELECT value FROM auronet_settings WHERE key='groups-reset:2026-11-26'").get().value);assert.equal(archive.groups[0].payload,old.payload);assert.ok(archive.memberships.some(m=>m.groups.includes(group.id)));assert.ok(h.sqlite.prepare('SELECT id FROM auronet_records WHERE id=?').get(content.id));
 const fresh=await h.request('/api/community-groups',{method:'POST',token:admin.csrfToken,data:{name:'Fresh group'}});assert.equal(fresh.status,201);const newId=(await fresh.json()).group.id;h.sqlite.exec(sql);assert.equal(h.sqlite.prepare('SELECT id FROM auronet_groups').get().id,newId);assert.ok(JSON.parse(h.sqlite.prepare("SELECT groups_json FROM auronet_members WHERE id='owner'").get().groups_json).includes(newId));
 }finally{h.close();}
});
test('The expanded reaction set supports popular, support, nature and skin-tone reactions without accepting arbitrary text',async()=>{
 const h=harness();try{const admin=await session(h),p=await post(h,admin.csrfToken),path='/api/posts/'+p.id+'/reactions';for(const emoji of ['🔥','🤝','🫶🏿','🌸','❤️‍🩹','😢','🕊️']){const r=await h.request(path,{method:'POST',token:admin.csrfToken,data:{emoji}});assert.equal(r.status,200,emoji);assert.equal((await r.json()).mine,emoji);}assert.equal((await h.request(path,{method:'POST',token:admin.csrfToken,data:{emoji:'unsupported arbitrary text'}})).status,400);
 }finally{h.close();}
});
test('Expanding reaction storage preserves existing post and external-news reactions',async()=>{
 const h=harness();try{const admin=await session(h),p=await post(h,admin.csrfToken);h.sqlite.exec('DROP TABLE auronet_post_reactions; DROP TABLE auronet_news_reactions;');h.sqlite.exec(fs.readFileSync('drizzle/0005_post_reactions.sql','utf8').replaceAll('--> statement-breakpoint',''));const external=fs.readFileSync('drizzle/0008_external_news.sql','utf8'),start=external.indexOf('CREATE TABLE auronet_news_reactions'),end=external.indexOf('--> statement-breakpoint',external.indexOf('CREATE INDEX auronet_news_reaction_counts'));h.sqlite.exec(external.slice(start,end).replaceAll('--> statement-breakpoint',''));
 h.sqlite.prepare('INSERT INTO auronet_post_reactions (post_id,actor,emoji,updated_at) VALUES (?,?,?,?)').run(p.id,'original-member','👍🏽',Date.now());h.sqlite.prepare('INSERT INTO auronet_news_stories VALUES (?,?,?,?)').run('news-id','{}',Date.now(),Date.now());h.sqlite.prepare('INSERT INTO auronet_news_reactions VALUES (?,?,?,?)').run('news-id','original-member','❤️',Date.now());h.sqlite.exec(fs.readFileSync('drizzle/0011_expanded_reactions.sql','utf8').replaceAll('--> statement-breakpoint',''));assert.equal(h.sqlite.prepare('SELECT emoji FROM auronet_post_reactions').get().emoji,'👍🏽');assert.equal(h.sqlite.prepare('SELECT emoji FROM auronet_news_reactions').get().emoji,'❤️');h.sqlite.prepare('INSERT INTO auronet_news_reactions VALUES (?,?,?,?)').run('news-id','another-member','🤝',Date.now());assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_news_reactions').get().n,2);
 }finally{h.close();}
});

test('Marketplace cards use a small prepared thumbnail while retaining the full photo and membership checks',async()=>{
 const h=harness();try{const admin=await session(h);await memberSession(h,admin);const full=fs.readFileSync('web/assets/community-together.jpg'),small=fs.readFileSync('web/assets/community-garden.jpg'),form=new FormData();form.set('photo',new Blob([full],{type:'image/jpeg'}),'listing.jpg');form.set('thumbnail',new Blob([small],{type:'image/jpeg'}),'preview.jpg');
  const uploaded=await h.request('/api/marketplace/photo',{method:'POST',token:admin.csrfToken,form});assert.equal(uploaded.status,201,await uploaded.clone().text());const {image}=await uploaded.json();await create(h,admin.csrfToken,{...listing,image});const results=await(await h.request('/api/marketplace/search?q='+encodeURIComponent(listing.title),{},member)).json();
  assert.equal(results.listings[0].image,image+'?size=card');assert.equal(results.listings[0].phone,undefined);
  const card=await h.request(image+'?size=card',{},member),original=await h.request(image,{},member);assert.equal(card.status,200);assert.notDeepEqual(Buffer.from(await card.arrayBuffer()),Buffer.from(await original.arrayBuffer()));assert.equal((await h.request(image+'?size=card',{},{})).status,401);
  const alternate=new FormData();alternate.set('photo',new Blob([full],{type:'image/jpeg'}),'listing.jpg');alternate.set('thumbnail',new Blob([full],{type:'image/jpeg'}),'preview.jpg');const other=await h.request('/api/marketplace/photo',{method:'POST',token:admin.csrfToken,form:alternate});assert.notEqual((await other.json()).image,image);h.objects.delete(image.slice(1).replace('market-media/','market-thumbs/'));const fallback=await h.request(image+'?size=card',{},member);assert.equal(fallback.status,200);assert.ok((await fallback.arrayBuffer()).byteLength>0);
  const tooLarge=new FormData();tooLarge.set('photo',new Blob([full],{type:'image/jpeg'}),'full.jpg');tooLarge.set('thumbnail',new Blob([new Uint8Array(81921)],{type:'image/jpeg'}),'preview.jpg');assert.equal((await h.request('/api/marketplace/photo',{method:'POST',token:admin.csrfToken,form:tooLarge})).status,400);
 }finally{h.close();}
});

test('Marketplace upload preparation preserves proportions and enforces separate photo/thumbnail byte budgets',async()=>{
 for(const [width,height] of [[4000,3000],[3000,4000],[400,200]]){const encoded=[],context={window:{},Image:class{naturalWidth=width;naturalHeight=height;async decode(){}},FileReader:class{readAsDataURL(){this.result='data:image/jpeg;base64,AA';this.onload();}},document:{createElement(){const canvas={width:0,height:0,getContext:()=>({fillRect(){},drawImage(){}}),toBlob(resolve,type,quality){encoded.push({width:this.width,height:this.height,quality});resolve(new Blob([new Uint8Array(Math.round(this.width*this.height*quality*.8))],{type}));}};return canvas;}}};
 vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);const {blob,thumbnail}=await context.window.AuroMarketplace.preparePhoto({type:'image/png',size:3000000});assert.ok(blob.size<=300*1024);assert.ok(thumbnail.size<=80*1024);assert.ok(encoded.every(e=>e.width<=1280&&e.height<=1280&&Math.abs(e.width/e.height-width/height)<.01));assert.ok(encoded.some(e=>e.width<=640&&e.height<=640));assert.ok(encoded.every(e=>e.width<=width&&e.height<=height));
 }
});

test('Per-photo crop positions persist across editing, legacy status updates, and photo removal',async()=>{const h=harness();try{
 const admin=await session(h),images=['a','b'].map(c=>'/market-media/'+c.repeat(64)+'.jpg'),imagePositions={[images[0]]:{x:25,y:80},[images[1]]:{x:75,y:15}};
 let item=await create(h,admin.csrfToken,{...listing,image:images[0],images,imagePositions});assert.deepEqual(item.imagePositions,imagePositions);
 const viewed=(await(await h.request('/api/marketplace/'+item.id)).json()).listing;assert.deepEqual(viewed.imagePositions,imagePositions);
 let r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,image:images[0],images,status:'Completed',version:1}});assert.equal(r.status,200);item=(await r.json()).listing;assert.deepEqual(item.imagePositions,imagePositions);
 r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,image:images[1],images:[images[1]],version:2}});assert.equal(r.status,200);item=(await r.json()).listing;assert.deepEqual(item.imagePositions,{[images[1]]:imagePositions[images[1]]});
 r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,image:images[1],images:[images[1]],imagePositions:{[images[1]]:{x:50,y:50}},version:3}});assert.equal(r.status,200);assert.deepEqual((await r.json()).listing.imagePositions,{[images[1]]:{x:50,y:50}});
 for(const invalid of [null,[],{[images[0]]:{x:101,y:50}},{[images[0]]:{x:20,y:-1}},{[images[0]]:{x:'50',y:50}},{[images[0]]:{x:50}},{[images[0]]:{x:50,y:50,style:'forged'}},{['/market-media/'+ 'c'.repeat(64)+'.jpg']:{x:50,y:50}}])assert.equal((await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{...listing,image:images[0],images,imagePositions:invalid}})).status,400);
 }finally{h.close();}});

test('Existing listing photos default to a centered crop and each gallery photo uses its own position',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);const position=context.window.AuroMarketplace.photoPosition;
 assert.equal(JSON.stringify(position({},'photo')),JSON.stringify({x:50,y:50}));
 const item={imagePositions:{first:{x:10,y:90},second:{x:80,y:20}}};assert.equal(JSON.stringify(position(item,'first')),JSON.stringify({x:10,y:90}));assert.equal(JSON.stringify(position(item,'second')),JSON.stringify({x:80,y:20}));
});

test('Marketplace badge count includes only active unsold for-sale listings and follows completion, removal and relisting',async()=>{const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),first=await create(h,admin.csrfToken),second=await create(h,admin.csrfToken,{...listing,title:'Second bicycle'});await create(h,admin.csrfToken,{...listing,kind:'Donate'});await create(h,admin.csrfToken,{...listing,kind:'Buy'});await create(h,admin.csrfToken,{...listing,status:'Completed'});let r=await h.request('/api/marketplace/count',{},member);assert.equal(r.status,200);assert.deepEqual(await r.json(),{unsoldCount:2});assert.equal((await h.request('/api/marketplace/count',{},{})).status,401);assert.equal((await h.request('/api/marketplace/count',{method:'POST',token:admin.csrfToken,data:{}})).status,405);r=await h.request('/api/marketplace/'+first.id,{method:'PUT',token:admin.csrfToken,data:{...listing,status:'Completed',version:1}});assert.equal(r.status,200);assert.deepEqual(await(await h.request('/api/marketplace/count')).json(),{unsoldCount:1});await h.request('/api/marketplace/'+second.id+'/remove',{method:'POST',token:admin.csrfToken,data:{version:1,confirm:true}});assert.deepEqual(await(await h.request('/api/marketplace/count')).json(),{unsoldCount:0});await h.request('/api/marketplace/'+first.id,{method:'PUT',token:admin.csrfToken,data:{...listing,status:'Active',version:2}});assert.deepEqual(await(await h.request('/api/marketplace/count')).json(),{unsoldCount:1});}finally{h.close();}});

test('Sold listings stay visible for exactly three days without counting as available; editing preserves expiry and relisting resets it',async()=>{const h=harness();try{const admin=await session(h);await memberSession(h,admin);let item=await create(h,admin.csrfToken);let r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,status:'Completed',version:item.version}});item=(await r.json()).listing;assert.ok(item.soldAt);assert.equal(item.expiresAt-item.soldAt,3*86400000);assert.equal((await(await h.request('/api/marketplace',{},member)).json()).listings.length,1);assert.equal((await(await h.request('/api/marketplace/count')).json()).unsoldCount,0);r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,title:'Edited sold listing',status:'Completed',version:item.version}});let edited=(await r.json()).listing;assert.equal(edited.soldAt,item.soldAt);const row=h.sqlite.prepare('SELECT payload FROM auronet_market_listings WHERE id=?').get(item.id),stored=await decrypt(h.env,row.payload,'market:'+item.id);stored.soldAt=Date.now()-3*86400000-1;h.sqlite.prepare('UPDATE auronet_market_listings SET payload=? WHERE id=?').run(await encrypt(h.env,stored,'market:'+item.id),item.id);assert.equal((await(await h.request('/api/marketplace',{},member)).json()).listings.length,0);assert.equal((await h.request('/api/marketplace/'+item.id,{},member)).status,404);const mine=(await(await h.request('/api/marketplace?mine=1')).json()).listings[0];assert.equal(mine.status,'Removed');r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:admin.csrfToken,data:{...listing,status:'Active',version:mine.version}});item=(await r.json()).listing;assert.equal(item.soldAt,null);assert.equal((await(await h.request('/api/marketplace/count')).json()).unsoldCount,1);}finally{h.close();}});
test('Marketplace banner carousel selects only active sale items and offers accessible controls',()=>{const context={window:{}};vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);const marketplace=context.window.AuroMarketplace,active={id:'sale',kind:'Sell',status:'Active'};assert.deepEqual(Array.from(marketplace.availableSales([active,{kind:'Sell',status:'Completed'},{kind:'Sell',status:'Removed'},{kind:'Donate',status:'Active'},{kind:'Buy',status:'Active'}])),[active]);const html=marketplace.bannerMarkup();assert.match(html,/Currently available items for sale/);assert.match(html,/Previous item for sale/);assert.match(html,/Next item for sale/);assert.match(html,/Pause item carousel/);});

test('Marketplace requires a contact name, price, title, description and phone for members and administrators',async()=>{
 const h=harness();try{const admin=await session(h),user=await memberSession(h,admin);
  for(const [identity,account]of [[owner,admin],[member,user]]){
   for(const field of ['sellerName','price','title','description','phone']){const input={...listing};delete input[field];const r=await h.request('/api/marketplace',{method:'POST',token:account.csrfToken,data:input},identity);assert.equal(r.status,400,field);}
   for(const extra of [{sellerName:'   '},{phone:''},{price:null},{price:'123'},{publishedAt:Date.now()+86400000},{renew:'yes'}])assert.equal((await h.request('/api/marketplace',{method:'POST',token:account.csrfToken,data:{...listing,...extra}},identity)).status,400);
   const free=await create(h,account.csrfToken,{...listing,kind:'Donate',price:0},identity);assert.equal(free.pricePaise,0);assert.equal(free.author,account.displayName);
  }
 }finally{h.close();}
});
test('Marketplace warns at day 25 and permanently removes expired posts, shared links, counts and media at day 28',async()=>{
 const original=Date.now,base=original();let now=base;Date.now=()=>now;const h=harness();try{
  const admin=await session(h);await memberSession(h,admin);const image='/market-media/'+ 'd'.repeat(64)+'.jpg';await h.env.BUCKET.put(image.slice(1),fs.readFileSync('web/assets/community-together.jpg'));
  const item=await create(h,admin.csrfToken,{...listing,image});for(const kind of ['Buy','Donate'])await create(h,admin.csrfToken,{...listing,kind});
  assert.equal(item.expiresAt,base+28*86400000);assert.equal(item.warningAt,base+25*86400000);assert.equal(item.expiresSoon,false);
  now=base+25*86400000-1;let data=(await(await h.request('/api/marketplace/'+item.id)).json()).listing;assert.equal(data.expiresSoon,false);
  now++;data=(await(await h.request('/api/marketplace/'+item.id)).json()).listing;assert.equal(data.expiresSoon,true);assert.equal(data.daysRemaining,3);
  now=base+26*86400000;data=(await(await h.request('/api/marketplace/'+item.id)).json()).listing;assert.equal(data.daysRemaining,2);
  now=base+28*86400000-1;assert.equal((await h.request('/api/marketplace/'+item.id)).status,200);
  now++;assert.deepEqual(await(await h.request('/api/marketplace/count')).json(),{unsoldCount:0});assert.equal((await h.request('/api/marketplace/'+item.id)).status,404);assert.equal((await h.request(image)).status,404);assert.equal((await h.request(image,{},member)).status,404);assert.equal((await(await h.request('/api/marketplace?mine=1')).json()).listings.length,0);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_market_listings').get().n,0);
 }finally{h.close();Date.now=original;}
});
test('Marketplace ordinary edits preserve the deadline; explicit owner renewal resets 28 days and preserves ownership',async()=>{
 const original=Date.now,base=original();let now=base;Date.now=()=>now;const h=harness();try{
  let admin=await session(h),user=await memberSession(h,admin);const item=await create(h,user.csrfToken,listing,member),owned=h.sqlite.prepare('SELECT owner_actor FROM auronet_market_listings WHERE id=?').get(item.id).owner_actor;
  now+=26*86400000;user=await session(h,member);let r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:user.csrfToken,data:{...listing,title:'Edited title',version:1}},member);assert.equal(r.status,200,await r.clone().text());let edited=(await r.json()).listing;assert.equal(edited.expiresAt,base+28*86400000);assert.equal(edited.expiresSoon,true);
  r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:user.csrfToken,data:{...listing,version:1,renew:true}},member);assert.equal(r.status,409);
  r=await h.request('/api/marketplace/'+item.id,{method:'PUT',token:user.csrfToken,data:{...listing,title:edited.title,version:2,renew:true}},member);assert.equal(r.status,200,await r.clone().text());const renewed=(await r.json()).listing;assert.equal(renewed.publishedAt,now);assert.equal(renewed.expiresAt,now+28*86400000);assert.equal(renewed.expiresSoon,false);assert.equal(renewed.createdAt,item.createdAt);assert.equal(renewed.author,'Member');assert.equal(h.sqlite.prepare('SELECT owner_actor FROM auronet_market_listings WHERE id=?').get(item.id).owner_actor,owned);
  admin=await session(h);const someoneElse=await create(h,admin.csrfToken);assert.equal((await h.request('/api/marketplace/'+someoneElse.id,{method:'PUT',token:user.csrfToken,data:{...listing,version:1,renew:true}},member)).status,404);
 }finally{h.close();Date.now=original;}
});
test('Legacy marketplace posts use their creation date and can still be marked sold without inventing missing contacts',async()=>{
 const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),item=await create(h,user.csrfToken,listing,member),row=h.sqlite.prepare('SELECT payload FROM auronet_market_listings WHERE id=?').get(item.id),data=await decrypt(h.env,row.payload,'market:'+item.id),start=Date.now()-25*86400000;
  delete data.publishedAt;delete data.sellerName;data.phone='';data.pricePaise=null;h.sqlite.prepare('UPDATE auronet_market_listings SET payload=?,created_at=? WHERE id=?').run(await encrypt(h.env,data,'market:'+item.id),start,item.id);
  const viewed=(await(await h.request('/api/marketplace/'+item.id)).json()).listing;assert.equal(viewed.publishedAt,start);assert.equal(viewed.expiresSoon,true);
  assert.equal((await h.request('/api/marketplace/'+item.id+'/complete',{method:'POST',token:admin.csrfToken,data:{version:1,author:'forged'}})).status,400);
  const r=await h.request('/api/marketplace/'+item.id+'/complete',{method:'POST',token:user.csrfToken,data:{version:1}},member);assert.equal(r.status,200,await r.clone().text());const sold=(await r.json()).listing;assert.equal(sold.status,'Completed');assert.equal(sold.phone,'');assert.equal(sold.author,'Member');assert.equal(sold.expiresAt,start+28*86400000);assert.ok(sold.soldAt>0);
 }finally{h.close();}
});

test('Marketplace search returns limited safe summaries of currently active matched listings',async()=>{
 const h=harness();
 try{
  const admin=await session(h);await memberSession(h,admin);
  const bicycle=await create(h,admin.csrfToken,{...listing,title:'Café bicycle'});
  const sold=await create(h,admin.csrfToken,{...listing,title:'Café bicycle sold',status:'Completed'});
  const expired=await create(h,admin.csrfToken,{...listing,title:'Café bicycle expired'});
  const expiredData=await decrypt(h.env,h.sqlite.prepare('SELECT payload FROM auronet_market_listings WHERE id=?').get(expired.id).payload,'market:'+expired.id);
  expiredData.publishedAt=Date.now()-29*86400000;h.sqlite.prepare('UPDATE auronet_market_listings SET payload=? WHERE id=?').run(await encrypt(h.env,expiredData,'market:'+expired.id),expired.id);
  const removed=await create(h,admin.csrfToken,{...listing,title:'Café bicycle removed'});
  h.sqlite.prepare("UPDATE auronet_market_listings SET status='Removed' WHERE id=?").run(removed.id);
  await create(h,admin.csrfToken,{...listing,title:'Café table',description:'Small oak table'});
  const path='/api/marketplace/search?q=CAFE%20bicycle';
  const response=await h.request(path,{},member);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{listings:[{id:bicycle.id,title:'Café bicycle',kind:'Sell',pricePaise:120025}]});
  assert.equal((await h.request(path,{},{})).status,401);
  assert.equal((await h.request(path,{method:'POST',token:admin.csrfToken,data:{}})).status,405);
  assert.deepEqual(await(await h.request('/api/marketplace/search?q=contact%40example.test',{},member)).json(),{listings:[]});
  assert.deepEqual(await(await h.request('/api/marketplace/search?q=C',{},member)).json(),{listings:[]});
  assert.equal(h.sqlite.prepare('SELECT status FROM auronet_market_listings WHERE id=?').get(sold.id).status,'Completed');
  assert.equal(h.sqlite.prepare('SELECT status FROM auronet_market_listings WHERE id=?').get(expired.id).status,'Active','search is read-only');
 }finally{h.close();}
});

test('Homepage Marketplace cards show only currently available sales, with no seller details or writes',async()=>{
 const h=harness();
 try{
  const admin=await session(h);await memberSession(h,admin);
  const photo='/market-media/'+'9'.repeat(64)+'.jpg';
  const lamp=await create(h,admin.csrfToken,{...listing,title:'Pottery table lamp with tribal design',image:photo});
  await create(h,admin.csrfToken,{...listing,kind:'Buy',title:'Wanted stove'});
  await create(h,admin.csrfToken,{...listing,kind:'Donate',title:'Free chairs'});
  await create(h,admin.csrfToken,{...listing,title:'Sold desk',status:'Completed'});
  const expired=await create(h,admin.csrfToken,{...listing,title:'Expired sofa'});
  const expiredPayload=await decrypt(h.env,h.sqlite.prepare('SELECT payload FROM auronet_market_listings WHERE id=?').get(expired.id).payload,'market:'+expired.id);
  expiredPayload.publishedAt=Date.now()-29*86400000;
  h.sqlite.prepare('UPDATE auronet_market_listings SET payload=? WHERE id=?').run(await encrypt(h.env,expiredPayload,'market:'+expired.id),expired.id);
  const removed=await create(h,admin.csrfToken,{...listing,title:'Removed table'});
  h.sqlite.prepare("UPDATE auronet_market_listings SET status='Removed' WHERE id=?").run(removed.id);
  const path='/api/marketplace/featured-sales',result=await h.request(path,{},member);
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{listings:[{id:lamp.id,title:lamp.title,pricePaise:120025,image:photo+'?size=card'}]});
  assert.equal((await h.request(path,{},{})).status,401);
  assert.equal((await h.request(path,{method:'POST',token:admin.csrfToken,data:{}})).status,405);
  assert.equal(h.sqlite.prepare('SELECT status FROM auronet_market_listings WHERE id=?').get(expired.id).status,'Active');
  const ownerActor=h.sqlite.prepare('SELECT owner_actor FROM auronet_market_listings WHERE id=?').get(lamp.id).owner_actor;
  const insert=h.sqlite.prepare("INSERT INTO auronet_market_listings(id,owner_actor,payload,image_key,status,version,created_at,updated_at) VALUES(?,?,?,'','Active',1,?,?)");
  const now=Date.now();
  for(let i=0;i<13;i++){
   const id=crypto.randomUUID();
   insert.run(id,ownerActor,await encrypt(h.env,{kind:'Sell',title:'Sale '+i,pricePaise:100*i,publishedAt:now},'market:'+id),now,now);
  }
  assert.equal((await (await h.request(path,{},member)).json()).listings.length,12);
 }finally{h.close();}
});

test('Compact carousel sits directly to the right of Latest Comments and uses safe listing cards',()=>{
 const html=fs.readFileSync('web/index.html','utf8');
 assert.match(html,/id="tab-comments"[^>]*>Latest comments<\/button><\/div><section[^>]*data-home-market-carousel/);
 assert.match(html,/data-home-market-carousel aria-label="For sale on Marketplace"/);
 assert.equal((html.match(/data-home-market-carousel/g)||[]).length,1);
 assert.match(html,/data-home-market-prev[^>]*aria-label="Previous item for sale"/);
 assert.match(html,/data-home-market-next[^>]*aria-label="Next item for sale"/);
 assert.match(html,/data-home-market-play[^>]*aria-label="Pause automatic scrolling"/);
 const context={window:{}};
 vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);
 const {homeSaleMarkup}=context.window.AuroMarketplace;
 const id='e1aa5e62-c444-437c-88e5-2141407fcab3',image='/market-media/'+'a'.repeat(64)+'.jpg?size=card';
 const card=homeSaleMarkup({id,title:'Lamp <handmade>',image,pricePaise:120000});
 assert.ok(card.includes('/buy-sell-donate/?listing='+id));
 assert.ok(card.includes('src="'+image+'"'));
 assert.match(card,/Lamp &lt;handmade&gt;/);
 assert.match(card,/₹1,200/);
 assert.doesNotMatch(homeSaleMarkup({id,title:'Table',image:'https://elsewhere.test/photo.jpg'}),/elsewhere\.test|<img/);
 assert.equal(homeSaleMarkup({id:'"other',title:'Invalid'}),'');
});

test('Homepage carousel loads once when enabled, scrolls by one card, and hides when the toolbar is ineligible',async()=>{
 const handlers={},calls=[],scrolls=[],model={window:{AuroSecurity:{request(path){calls.push(path);return Promise.resolve({listings:[{id:'e1aa5e62-c444-437c-88e5-2141407fcab3',title:'Lamp',pricePaise:120000}]});}},matchMedia:()=>({matches:true}),addEventListener:(event,fn)=>{handlers['window:'+event]=fn;}}};
 vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),model);
 const next={},previous={},track={scrollLeft:0,scrollWidth:300,clientWidth:145,dataset:{},addEventListener:(event,fn)=>{handlers[event]=fn;},scrollBy:v=>scrolls.push(v),set innerHTML(value){this.markup=value;this.firstElementChild=value?{offsetLeft:2,nextElementSibling:{offsetLeft:153}}:null;}};
 const play={setAttribute(){}};const root={hidden:true,addEventListener(){},querySelector:selector=>({'[data-home-market-list]':track,'[data-home-market-prev]':previous,'[data-home-market-next]':next,'[data-home-market-play]':play})[selector]};
 const render=model.window.AuroMarketplace.homeCarousel;
 render(root,false);assert.deepEqual(calls,[]);
 render(root,true);render(root,true);await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['/api/marketplace/featured-sales']);
 assert.equal(root.hidden,false);assert.match(track.markup,/Lamp/);
 assert.equal(previous.disabled,true);assert.equal(next.disabled,false);next.onclick();
 assert.equal(scrolls[0].left,151);assert.equal(scrolls[0].behavior,'auto');
 track.scrollLeft=155;handlers.scroll();assert.equal(next.disabled,true);
 render(root,false);assert.equal(root.hidden,true);
 render(root,true);assert.equal(root.hidden,false);assert.equal(calls.length,1);
});

test('Wider toolbar carousel advances and wraps on a timer, and respects pause and reduced motion',async()=>{
 const timers=new Map(),handlers={},requests=[],moves=[];
 let time=0,reduce=false;
 const media={get matches(){return reduce;},addEventListener:(event,fn)=>{handlers['motion:'+event]=fn;}};
 const doc={hidden:false,addEventListener:(event,fn)=>{handlers['doc:'+event]=fn;}};
 const id='e1aa5e62-c444-437c-88e5-2141407fcab3';
 const scope={setTimeout(fn,ms){assert.equal(ms,5500);timers.set(++time,fn);return time;},clearTimeout(n){timers.delete(n);},
  window:{document:doc,location:{pathname:'/'},matchMedia:()=>media,addEventListener(){},AuroSecurity:{request(path){requests.push(path);return Promise.resolve({listings:[{id,title:'Lamp',pricePaise:120000},{id:'b1ee5e62-c444-437c-88e5-2141407fcab3',title:'Chair',pricePaise:140000}]});}}}};
 vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),scope);
 const play={setAttribute(key,value){this[key]=value;}},prev={},next={};
 const track={scrollLeft:0,scrollWidth:640,clientWidth:320,dataset:{},addEventListener(){},scrollBy({left,behavior}){moves.push({left,behavior});this.scrollLeft+=left;},scrollTo({left,behavior}){moves.push({left,behavior});this.scrollLeft=left;},
  set innerHTML(html){this.firstElementChild=html?{offsetLeft:0,nextElementSibling:{offsetLeft:320}}:null;}};
 const root={hidden:true,addEventListener:(event,fn)=>{handlers[event]=fn;},contains:()=>false,querySelector:selector=>({'[data-home-market-list]':track,'[data-home-market-prev]':prev,'[data-home-market-next]':next,'[data-home-market-play]':play})[selector]};
 const tick=()=>{assert.equal(timers.size,1);const [key,fn]=timers.entries().next().value;timers.delete(key);fn();};
 scope.window.AuroMarketplace.homeCarousel(root,true);await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(requests,['/api/marketplace/featured-sales']);assert.equal(play.hidden,false);
 assert.equal(play['aria-label'],'Pause automatic scrolling');
 tick();assert.deepEqual(moves[0],{left:320,behavior:'smooth'});
 tick();assert.deepEqual(moves[1],{left:0,behavior:'instant'});
 handlers.mouseenter();assert.equal(timers.size,0);handlers.mouseleave();assert.equal(timers.size,1);
 handlers.focusin();assert.equal(timers.size,0);handlers.focusout({relatedTarget:null});assert.equal(timers.size,1);
 doc.hidden=true;handlers['doc:visibilitychange']();assert.equal(timers.size,0);
 doc.hidden=false;handlers['doc:visibilitychange']();assert.equal(timers.size,1);
 play.onclick();assert.equal(play['aria-label'],'Start automatic scrolling');assert.equal(timers.size,0);
 play.onclick();assert.equal(timers.size,1);
 reduce=true;handlers['motion:change']({matches:true});assert.equal(timers.size,0);
 next.onclick();assert.equal(moves.at(-1).behavior,'auto');
 scope.window.AuroMarketplace.homeCarousel(root,false);assert.equal(root.hidden,true);
 const css=fs.readFileSync('web/marketplace.css','utf8');assert.match(css,/\.feed-toolbar \.home-market-carousel\{max-width:min\(100%,29rem\)\}/);
});

test('Banner editor lists published community posts and saves only the banner selection',async()=>{
 const h=harness();
 try{
  const admin=await session(h);const usual=await memberSession(h,admin);
  const unfeatured=await post(h,admin.csrfToken,{title:'New ordinary story'});
  const featured=await post(h,admin.csrfToken,{title:'Current headline',important:true});
  const urgent=await h.request('/api/admin/content',{method:'POST',token:admin.csrfToken,data:{title:'Current urgent headline',type:'Announcement',body:'Text body',visibility:'Public',group:'',priority:'Urgent',status:'Published'}});
  assert.equal(urgent.status,201);const urgentId=(await urgent.json()).record.id;
  const draft=await h.request('/api/admin/content',{method:'POST',token:admin.csrfToken,data:{title:'Private draft',type:'Announcement',body:'Not public',visibility:'Public',group:'',status:'Draft'}});
  const draftId=(await draft.json()).record.id;
  const privatePost=await post(h,admin.csrfToken,{title:'Members of a group only',visibility:'Private',group:'test-group'});
  const path='/api/admin/banner',live='/api/news-banner';
  const got=await h.request(path);assert.equal(got.status,200);
  const model=await got.json();assert.equal(model.version,0);
  assert.deepEqual(model.selectedIds,[urgentId,featured.id]);
  assert.deepEqual(new Set(model.stories.map(p=>p.id)),new Set([unfeatured.id,featured.id,urgentId]));
  assert.deepEqual(Object.keys(model.stories[0]).sort(),['id','title','type','updatedAt']);
  assert.deepEqual(await(await h.request(live,{},member)).json(),{storyIds:null,expiresOn:{},version:0});
  assert.equal((await h.request(live,{},{})).status,401);
  assert.equal((await h.request(path,{},member)).status,403);
  const put=(storyIds,version=0,csrfToken=admin.csrfToken,identity=owner)=>h.request(path,{method:'PUT',token:csrfToken,data:{storyIds,version}},identity);
  assert.equal((await put([unfeatured.id],0,usual.csrfToken,member)).status,403);
  assert.equal((await put([unfeatured.id],0,'bad-token')).status,403);
  for(const ids of [[privatePost.id],[draftId],[featured.id,featured.id]])assert.equal((await put(ids)).status,400);
  const saved=await put([unfeatured.id]);assert.equal(saved.status,200,await saved.clone().text());
  assert.deepEqual(await saved.json(),{storyIds:[unfeatured.id],expiresOn:{},version:1});
  assert.deepEqual(await(await h.request(live,{},member)).json(),{storyIds:[unfeatured.id],expiresOn:{},version:1});
  assert.deepEqual((await(await h.request(path)).json()).selectedIds,[unfeatured.id]);
  assert.equal((await put([featured.id])).status,409);
  const feed=(await(await h.request('/api/content',{},member)).json()).posts;
  assert.equal(feed.find(p=>p.id===featured.id).priority,'Top story');assert.equal(feed.find(p=>p.id===featured.id).status,'Published');
  assert.equal(feed.find(p=>p.id===unfeatured.id).priority,'Normal');
  assert.equal((await put([],1)).status,200);
  assert.deepEqual(await(await h.request(live,{},member)).json(),{storyIds:[],expiresOn:{},version:2});
 }finally{h.close();}
});

test('Banner removal dates take effect at midnight IST without unpublishing stories, and can be cleared or extended',async()=>{
 const original=Date.now;let now=Date.parse('2027-01-01T18:29:59.999Z');Date.now=()=>now;const h=harness();try{const admin=await session(h),user=await memberSession(h,admin),a=await post(h,admin.csrfToken,{title:'Expiring banner story'}),b=await post(h,admin.csrfToken,{title:'Permanent banner story'});const path='/api/admin/banner',live=()=>h.request('/api/news-banner',{},member),put=(expiresOn,version)=>h.request(path,{method:'PUT',token:admin.csrfToken,data:{storyIds:[a.id,b.id],expiresOn,version}});
 let response=await put({[a.id]:'2027-01-02'},0);assert.equal(response.status,200,await response.clone().text());assert.deepEqual((await(await live()).json()).storyIds,[a.id,b.id]);now++;let selection=await(await live()).json();assert.deepEqual(selection.storyIds,[b.id]);assert.equal(selection.version,1);assert.equal(selection.expiresOn[a.id],'2027-01-02');
 const model=await(await h.request(path)).json();assert.deepEqual(model.selectedIds,[a.id,b.id]);assert.equal(model.expiresOn[a.id],'2027-01-02');const feed=await(await h.request('/api/content',{},member)).json();assert.equal(feed.posts.find(p=>p.id===a.id).status,'Published');
 response=await h.request(path,{method:'PUT',token:admin.csrfToken,data:{storyIds:[a.id,b.id],version:1}});assert.equal(response.status,200);assert.deepEqual((await(await live()).json()).storyIds,[b.id],'older clients preserve saved expiry dates');
 for(const expiresOn of [{[a.id]:'2027-02-30'},{[a.id]:'2027-1-02'},{[a.id]:123},{bad:'2027-01-03'},[],null])assert.equal((await put(expiresOn,2)).status,400);
 response=await put({[a.id]:'2027-01-03'},2);assert.equal(response.status,200);assert.deepEqual((await(await live()).json()).storyIds,[a.id,b.id]);response=await put({},3);assert.equal(response.status,200);assert.deepEqual((await(await live()).json()).expiresOn,{});assert.equal((await put({},2)).status,409);
 }finally{h.close();Date.now=original;}
});
