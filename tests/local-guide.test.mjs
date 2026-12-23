import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const app=createWorker({assets:{},routes:{},privateData:{groups:[{value:"test-group",name:"Test group"}]}}),origin='https://test.example';
const owner={'oai-authenticated-user-id':'owner-subject','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'member-subject','oai-authenticated-user-email':'member@example.test'};
function harness(worker=app){const h=setup();return {...h,async request(path,{method='GET',data,token,form}={},identity=owner){return worker.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','x-csrf-token':token||'',...(form?{}:{'content-type':'application/json'})})},...(form?{body:form}:data===undefined?{}:{body:JSON.stringify(data)})}),h.env);}};}
const data={title:'Cycle repairs',kind:'Service',provider:'Local cycle workshop',description:'Puncture repairs and bicycle servicing.',location:'Auroville main road',mapUrl:'https://www.google.com/maps?q=Auroville',website:'',phone:'',email:'',images:[]};
async function sessions(h){const admin=await(await h.request('/api/session')).json();const r=await h.request('/api/admin/users',{method:'POST',token:admin.csrfToken,data:{name:'Member',email:'member@example.test',role:'User',status:'Approved',groups:[]}});assert.equal(r.status,201);h.env.RESIDENT_ACCESS='enabled';return {admin,user:await(await h.request('/api/session',{},member)).json()};}
async function create(h,session,value=data,identity=member){const r=await h.request('/api/local-guide',{method:'POST',token:session.csrfToken,data:value},identity);assert.equal(r.status,201,await r.clone().text());return(await r.json()).entry;}
async function action(h,p,session,act,identity=owner){return h.request('/api/local-guide/'+p.id+'/'+act,{method:'POST',token:session.csrfToken,data:{version:p.version,confirm:true}},identity);}
test('Guide pending additions are encrypted, can be approved by their owner, and published entries are searchable',async()=>{const h=harness();try{const {admin,user}=await sessions(h),p=await create(h,user);assert.equal(p.status,'Pending');assert.ok(!h.sqlite.prepare('SELECT payload FROM auronet_guide').get().payload.includes(data.title));assert.equal((await(await h.request('/api/local-guide')).json()).entries.length,0);assert.equal((await(await h.request('/api/local-guide?scope=mine',{},member)).json()).entries[0].id,p.id);assert.equal(p.canApprove,true);assert.equal(p.generated,false);let r=await action(h,p,user,'approve',member);assert.equal(r.status,200,await r.clone().text());const approved=(await r.json()).entry;assert.equal(approved.status,'Published');assert.ok(approved.publishedAt>0);const p2=await create(h,user,{...data,title:'Bread at the bakery',description:'Fresh bread available daily.',provider:'Local bakery',kind:'Product',location:'Kuilapalayam'});await action(h,p2,admin,'approve');h.sqlite.prepare('UPDATE auronet_guide SET published_at=published_at+100 WHERE id=?').run(p2.id);let entries=(await(await h.request('/api/local-guide')).json()).entries;assert.equal(entries[0].id,p2.id);entries=(await(await h.request('/api/local-guide?q=REPAIRS',{},member)).json()).entries;assert.equal(entries.length,1);assert.equal(entries[0].id,p.id);assert.equal(entries[0].owner_actor,undefined);assert.equal((await(await h.request('/api/local-guide?q=Kuilapalayam')).json()).entries[0].id,p2.id);
}finally{h.sqlite.close();}});
test('Edits require a fresh version and return published entries to review; removal is reversible',async()=>{const h=harness();try{const {admin,user}=await sessions(h);let p=await create(h,user);p=(await(await action(h,p,admin,'approve')).json()).entry;let r=await h.request('/api/local-guide/'+p.id,{method:'PUT',token:user.csrfToken,data:{...data,description:'Updated service details',version:p.version}},member);assert.equal(r.status,200);p=(await r.json()).entry;assert.equal(p.status,'Pending');assert.equal((await(await h.request('/api/local-guide')).json()).entries.length,0);assert.equal((await h.request('/api/local-guide/'+p.id,{method:'PUT',token:user.csrfToken,data:{...data,version:1}},member)).status,409);p=(await(await action(h,p,user,'remove',member)).json()).entry;assert.equal(p.status,'Removed');p=(await(await action(h,p,user,'restore',member)).json()).entry;assert.equal(p.status,'Pending');assert.equal((await(await h.request('/api/local-guide?scope=review')).json()).entries.length,0);assert.equal((await(await h.request('/api/local-guide?scope=mine',{},member)).json()).entries[0].canApprove,true);
}finally{h.sqlite.close();}});
test('Guide guards membership, cross-account edits, CSRF, map URLs and arbitrary photos',async()=>{const h=harness();try{const {admin,user}=await sessions(h),p=await create(h,admin,data,owner);assert.equal((await h.request('/api/local-guide',{},{})).status,401);assert.equal((await h.request('/api/local-guide?scope=review',{},member)).status,403);assert.equal((await h.request('/api/local-guide/sync',{method:'POST',token:user.csrfToken,data:{}},member)).status,403);assert.equal((await h.request('/api/local-guide',{method:'POST',data})).status,403);assert.equal((await h.request('/api/local-guide/'+p.id,{method:'PUT',token:user.csrfToken,data:{...data,version:1}},member)).status,404);for(const extra of [{status:'Published'},{owner_actor:'forged'},{location:''},{mapUrl:'javascript:alert(1)'},{mapUrl:'https://evil.example/location'},{website:'https://user:pass@example.com'},{images:['https://example.com/image.jpg']},{kind:'Anything'}])assert.equal((await h.request('/api/local-guide',{method:'POST',token:user.csrfToken,data:{...data,...extra}},member)).status,400,JSON.stringify(extra));
}finally{h.sqlite.close();}});
test('Existing published site content and marketplace offers create deduplicated pending suggestions only',async()=>{const h=harness();try{const {admin}=await sessions(h);for(const [title,visibility,status]of [['Bicycle repair service','Public','Published'],['Personal reflection','Public','Published'],['Private shop contact','Private','Published'],['Draft bakery','Public','Draft']]){const r=await h.request('/api/admin/content',{method:'POST',token:admin.csrfToken,data:{title,body:'Useful local information.',type:'General',visibility,group:visibility==='Private'?'test-group':'',status}});assert.equal(r.status,201,await r.clone().text());}for(const kind of ['Sell','Buy']){const r=await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{kind,sellerName:'Contact person',price:1200,title:'Bicycle offer',description:'Locally available bicycle.',location:'Auroville',email:'contact@example.test',phone:'9000012345',images:[],status:'Active'}});assert.equal(r.status,201,await r.clone().text());}let r=await h.request('/api/local-guide/sync',{method:'POST',token:admin.csrfToken,data:{}});assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).added,2);let entries=(await(await h.request('/api/local-guide?scope=review')).json()).entries;assert.equal(entries.length,2);assert.ok(entries.every(p=>p.status==='Pending'&&p.sourceUrl));assert.equal((await(await h.request('/api/local-guide')).json()).entries.length,0);await action(h,entries[0],admin,'remove');r=await h.request('/api/local-guide/sync',{method:'POST',token:admin.csrfToken,data:{}});assert.equal((await r.json()).added,0);assert.equal((await(await h.request('/api/local-guide?scope=review')).json()).entries.length,1);
}finally{h.sqlite.close();}});

test('Pending guide photos stay private, metadata is stripped, and approval makes them readable by members',async()=>{const h=harness();try{const {admin,user}=await sessions(h),jpeg=fs.readFileSync('web/assets/community-together.jpg'),secret=Buffer.from('PRIVATE GPS METADATA'),tagged=Buffer.concat([jpeg.subarray(0,2),Buffer.from([255,225,0,secret.length+2]),secret,jpeg.subarray(2)]),form=new FormData();form.set('photo',new Blob([tagged],{type:'image/jpeg'}),'private.jpg');let r=await h.request('/api/local-guide/photo',{method:'POST',token:admin.csrfToken,form});assert.equal(r.status,201);const {image}=await r.json();const p=await create(h,admin,{...data,images:[image]},owner);assert.equal((await h.request(image,{},member)).status,404);assert.equal((await h.request(image,{},{})).status,401);r=await h.request(image);assert.equal(r.status,200);assert.ok(!Buffer.from(await r.arrayBuffer()).includes(secret));await action(h,p,admin,'approve');assert.equal((await h.request(image,{},member)).status,200);const invalid=new FormData();invalid.set('photo',new Blob(['invalid'],{type:'image/jpeg'}),'invalid.jpg');assert.equal((await h.request('/api/local-guide/photo',{method:'POST',token:user.csrfToken,form:invalid},member)).status,400);}finally{h.sqlite.close();}});
test('A member can read suggested details from an image without creating or publishing guide entries',async()=>{const h=harness();try{const {user}=await sessions(h);h.env.OPENAI_API_KEY='preview-only-key-that-is-not-a-real-secret';let calls=0;const details={title:'Cycle repairs',description:'Bicycle service',kind:'',price:'',location:'Auroville',condition:'',sellerName:'Workshop',email:'',phone:'',notes:''};h.env.OPENAI_FETCH=async()=>{calls++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(details)}]}]});};const image='data:image/jpeg;base64,'+fs.readFileSync('web/assets/community-together.jpg').toString('base64');const r=await h.request('/api/local-guide/assist',{method:'POST',token:user.csrfToken,data:{image}},member);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).suggestion.title,details.title);assert.equal(calls,1);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_guide').get().n,0);assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_market_listings').get().n,0);assert.equal((await h.request('/api/admin/marketplace-assistant',{method:'POST',token:user.csrfToken,data:{image}},member)).status,403);}finally{h.sqlite.close();}});

test('Members publish their own additions and edits directly; generated entries require a separate admin approval',async()=>{const h=harness();try{const {admin,user}=await sessions(h);let p=await create(h,user,{...data,publish:true});assert.equal(p.status,'Published');assert.equal(p.generated,false);assert.equal((await(await h.request('/api/local-guide')).json()).entries[0].id,p.id);let r=await h.request('/api/local-guide/'+p.id,{method:'PUT',token:user.csrfToken,data:{...data,title:'Updated cycle repairs',version:p.version,publish:true}},member);assert.equal(r.status,200,await r.clone().text());p=(await r.json()).entry;assert.equal(p.status,'Published');assert.equal(p.title,'Updated cycle repairs');for(const extra of [{generated:false},{source_key:'manual'},{publish:'yes'}])assert.equal((await h.request('/api/local-guide',{method:'POST',token:user.csrfToken,data:{...data,...extra}},member)).status,400);const listing=await h.request('/api/marketplace',{method:'POST',token:admin.csrfToken,data:{kind:'Sell',sellerName:'Contact person',price:1200,title:'Local bicycle',description:'A useful bicycle.',location:'Auroville',email:'contact@example.test',phone:'9000012345',images:[],status:'Active'}});assert.equal(listing.status,201);r=await h.request('/api/local-guide/sync',{method:'POST',token:admin.csrfToken,data:{}});assert.equal((await r.json()).added,1);const generated=(await(await h.request('/api/local-guide?scope=review')).json()).entries[0];assert.equal(generated.generated,true);assert.equal(generated.status,'Pending');assert.equal(generated.canApprove,true);assert.equal((await action(h,generated,user,'approve',member)).status,404);r=await h.request('/api/local-guide/'+generated.id,{method:'PUT',token:admin.csrfToken,data:{...data,version:generated.version,publish:true}});assert.equal(r.status,403);r=await h.request('/api/local-guide/'+generated.id,{method:'PUT',token:admin.csrfToken,data:{...data,version:generated.version,publish:false}});assert.equal(r.status,200);const edited=(await r.json()).entry;assert.equal(edited.status,'Pending');assert.equal(edited.generated,true);assert.equal((await action(h,edited,admin,'approve')).status,200);}finally{h.sqlite.close();}});

test('Web-researched candidates import as private generated suggestions with provenance and remain deduplicated after dismissal',async()=>{const candidates=JSON.parse(fs.readFileSync('server/local-guide-web-suggestions.json','utf8')),worker=createWorker({assets:{},routes:{},privateData:{localGuideSuggestions:candidates}}),h=harness(worker);try{const {admin,user}=await sessions(h);let r=await h.request('/api/local-guide/sync',{method:'POST',token:admin.csrfToken,data:{}});assert.equal(r.status,200,await r.clone().text());assert.deepEqual(await r.json(),{added:9,pending:9});let entries=(await(await h.request('/api/local-guide?scope=review')).json()).entries;assert.equal(entries.length,9);assert.ok(entries.every(p=>p.generated&&p.status==='Pending'&&p.researchedAt==='2026-12-03'&&p.sourceUrl.startsWith('https://')&&p.researchNote));assert.equal((await(await h.request('/api/local-guide',{},member)).json()).entries.length,0);assert.equal((await h.request('/api/local-guide?scope=review',{},member)).status,403);assert.equal((await h.request('/api/local-guide/sync',{method:'POST',token:user.csrfToken,data:{}},member)).status,403);await action(h,entries[0],admin,'remove');r=await h.request('/api/local-guide/sync',{method:'POST',token:admin.csrfToken,data:{}});assert.deepEqual(await r.json(),{added:0,pending:8});const p=entries.find(p=>p.provider==='FoodLink Market');assert.equal((await action(h,p,admin,'approve')).status,200);entries=(await(await h.request('/api/local-guide',{},member)).json()).entries;assert.equal(entries.length,1);assert.equal(entries[0].provider,'FoodLink Market');assert.equal(entries[0].sourceUrl,'https://www.auroville.org/page/food-link');}finally{h.sqlite.close();}});

test('Only published local services can be rated by other approved members',async()=>{
 const h=harness();
 try{
  const {admin,user}=await sessions(h),service=await create(h,user),product=await create(h,user,{...data,kind:'Product',publish:true});
  const rate=id=>h.request('/api/local-guide/'+id+'/rating',{method:'PUT',token:admin.csrfToken,data:{score:7}});
  assert.equal((await rate(product.id)).status,404);
  assert.equal((await rate(service.id)).status,404);
  const live=(await(await action(h,service,user,'approve',member)).json()).entry;
  assert.deepEqual((await(await rate(live.id)).json()).rating,{count:1,average:7,mine:7});
  const entries=(await(await h.request('/api/local-guide',{},member)).json()).entries;
  assert.deepEqual(entries.find(x=>x.id===service.id).rating,{count:1,average:7,mine:null});
  assert.equal(entries.find(x=>x.id===product.id).rating,undefined);
  assert.equal((await action(h,live,admin,'remove')).status,200);
  assert.equal((await rate(service.id)).status,404);
 }finally{h.sqlite.close();}
});

test('Guide reviews are only available for published services and keep each member’s review separate',async()=>{
 const h=harness();
 try{
  const {admin,user}=await sessions(h),service=await create(h,user),product=await create(h,user,{...data,kind:'Product',publish:true});
  const url='/api/local-guide/'+service.id;
  const put=(suffix,data,session,viewer)=>h.request(url+suffix,{method:'PUT',token:session.csrfToken,data},viewer);
  assert.equal((await h.request('/api/local-guide/'+product.id+'/reviews')).status,404);
  assert.equal((await h.request(url+'/reviews')).status,404);
  const live=(await(await action(h,service,user,'approve',member)).json()).entry;
  for(const [session,viewer,score,review] of [[user,member,8,'Helpful'],[admin,owner,9,'Fast']]){
   assert.equal((await put('/rating',{score},session,viewer)).status,200);
   assert.equal((await put('/reviews',{review},session,viewer)).status,200);
  }
  const read=await(await h.request(url+'/reviews',{},member)).json();
  assert.deepEqual(read.reviews.map(r=>[r.text,r.mine,r.score]),[['Helpful',true,8],['Fast',false,9]]);
  assert.equal(read.more,false);
  const entry=(await(await h.request('/api/local-guide',{},member)).json()).entries.find(x=>x.id===service.id);
  assert.equal(entry.reviewCount,2);
  assert.equal(entry.hasReview,true);
  const remaining=await(await put('/reviews',{review:null},user,member)).json();
  assert.equal(remaining.reviews[0].text,'Fast');
  assert.equal(remaining.reviewCount,1);
  assert.equal(remaining.rating.count,2);
  assert.equal((await action(h,live,admin,'remove')).status,200);
  assert.equal((await h.request(url+'/reviews')).status,404);
 }finally{h.sqlite.close();}
});

test('Pasted Google Maps previews supply address, link and a photo without publishing',async()=>{
 const h=harness();
 try{
  const {user}=await sessions(h),calls=[],jpeg=fs.readFileSync('web/assets/community-together.jpg');
  const short='https://maps.app.goo.gl/Example123',full='https://www.google.com/maps/place/Cycle+Shop',photo='https://lh3.googleusercontent.com/p/example';
  h.env.GUIDE_FETCH=async(url,options)=>{
   calls.push(url);assert.equal(options.headers?.cookie,undefined);
   if(url===short)return Response.redirect(full,302);
   if(url===full)return new Response('<head><meta content="Cycles &amp; Co · 7 Main Road, Auroville 605101" property="og:title"><meta property="og:image" content="'+photo+'"></head>');
   assert.equal(url,photo);return new Response(jpeg,{headers:{'content-type':'image/jpeg'}});
  };
  const read=(text,token=user.csrfToken,who=member)=>h.request('/api/local-guide/import',{method:'POST',token,data:{text}},who);
  assert.equal((await read(short,'',{})).status,401);
  assert.equal((await read(short,'')).status,403);
  assert.equal((await read('https://example.com/maps/place/Bad')).status,400);
  assert.deepEqual(calls,[]);
  const result=await(await read(short)).json();
  assert.deepEqual(calls,[short,full,photo]);
  assert.equal(result.suggestion.provider,'Cycles & Co');
  assert.equal(result.suggestion.mapUrl,short);
  assert.equal(result.suggestion.location,'7 Main Road, Auroville 605101');
  assert.equal(result.suggestion.photo,'data:image/jpeg;base64,'+jpeg.toString('base64'));
  assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM auronet_guide').get().n,0);
  h.env.GUIDE_FETCH=async url=>{calls.push(url);return Response.redirect('https://example.com/',302);};
  const fallback=await(await read('Shop\nAddress: 21 Main Road, Auroville 605101\n'+short)).json();
  assert.equal(fallback.suggestion.location,'21 Main Road, Auroville 605101');
  assert.equal(fallback.suggestion.mapUrl,short);
  assert.deepEqual(calls.slice(3),[short]);
  assert.equal((await(await read(full)).json()).suggestion.location,'Cycle Shop');
  const old=await create(h,user,{...data,location:'Dryfall forestcarpentryRajeshwari College Rd, Auroville 605101maps.app.goo.gl',mapUrl:''});
  assert.equal(old.location,'Dryfall forestcarpentry, Rajeshwari College Rd, Auroville 605101');
 }finally{h.sqlite.close();}
});

test('Maps screenshots separate address and link, accept only bounded crops and fall back to a map search',async()=>{
 const h=harness();
 try{
  const {user}=await sessions(h);
  h.env.OPENAI_API_KEY='synthetic-preview-only-key';
  const info={title:'Cycle repairs',description:'Repairs',kind:'Service',price:'',location:'Main Road, Auroville 605101maps.app.goo.gl',condition:'',sellerName:'Cycle shop',phone:'',email:'',notes:'',photoBounds:'10,100,440,400;500,100,920,400;0,0,1500,200',mapUrl:'https://maps.app.goo.gl/Example123'};
  h.env.OPENAI_FETCH=async()=>Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(info)}]}]});
  const image='data:image/jpeg;base64,'+fs.readFileSync('web/assets/community-together.jpg').toString('base64');
  const read=async()=> (await(await h.request('/api/local-guide/assist',{method:'POST',token:user.csrfToken,data:{image}},member)).json()).suggestion;
  const first=await read();
  assert.equal(first.location,'Main Road, Auroville 605101');
  assert.equal(first.mapUrl,info.mapUrl);
  assert.deepEqual(first.photoBounds,[[10,100,440,400],[500,100,920,400]]);
  info.mapUrl='https://example.org/missing';
  assert.equal((await read()).mapUrl,'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(first.location));
 }finally{h.sqlite.close();}
});

test('Maps gallery needs a published service and key, keeps credentials server-side and attributes photos',async()=>{
 const h=harness();
 try{
  const {admin,user}=await sessions(h);
  const item={...data,mapUrl:'https://maps.app.goo.gl/sample',publish:true};
  const p=await create(h,user,item),pending=await create(h,user,{...item,publish:false}),product=await create(h,user,{...item,kind:'Product'});
  const gallery=(p,identity=member)=>h.request('/api/local-guide/'+p.id+'/gallery',{method:'POST',token:user.csrfToken,data:{}},identity);
  assert.equal(p.mapsGallery,false);
  assert.equal((await gallery(p)).status,404);
  h.env.GOOGLE_PLACES_API_KEY='sample-test-value';
  assert.equal((await gallery(p,{})).status,401);
  for(const other of [pending,product])assert.equal((await gallery(other)).status,404);
  let calls=0;
  h.env.GUIDE_FETCH=async(url,opts)=>{
   calls++;
   if(url===item.mapUrl){
    assert.ok(!opts.headers);
    return Response.redirect('https://www.google.com/maps/search/?api=1&query=shop&query_place_id=ChIJWorkshop',302);
   }
   assert.equal(opts.headers['X-Goog-Api-Key'],h.env.GOOGLE_PLACES_API_KEY);
   assert.equal(opts.redirect,'error');
   if(url==='https://places.googleapis.com/v1/places/ChIJWorkshop')return Response.json({photos:Array.from({length:10},(_,i)=>({name:'places/ChIJWorkshop/photos/img'+i,authorAttributions:[{displayName:'Photographer',uri:'https://www.google.com/maps/contrib/123'}]}))});
   assert.match(url,/^https:\/\/places\.googleapis\.com\/v1\/places\/ChIJWorkshop\/photos\/img\d\/media\?/);
   return Response.json({photoUri:'https://lh3.googleusercontent.com/p/picture'});
  };
  const list=await(await h.request('/api/local-guide')).json();
  assert.equal(list.entries.find(e=>e.id===p.id).mapsGallery,true);
  assert.equal(calls,0);
  const response=await gallery(p);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const result=await response.json();
  assert.equal(result.photos.length,6);
  assert.equal(result.photos[0].authors[0].name,'Photographer');
  assert.ok(!JSON.stringify(result).includes(h.env.GOOGLE_PLACES_API_KEY));
  assert.equal(calls,8);
  h.env.GUIDE_FETCH=async()=>Response.redirect('https://example.com',302);
  assert.deepEqual(await(await gallery(p)).json(),{photos:[]});
  await action(h,p,admin,'remove');
  assert.equal((await gallery(p)).status,404);
 }finally{h.sqlite.close();}
});
test('Maps does not borrow photos for an ambiguous business or address',async()=>{
 const h=harness();
 try{
  const {user}=await sessions(h);
  h.env.GOOGLE_PLACES_API_KEY='sample-test-value';
  const p=await create(h,user,{...data,publish:true,mapUrl:'https://www.google.com/maps/place/Local+cycle+workshop',location:'Workshop Street, Auroville'});
  let places=[];
  h.env.GUIDE_FETCH=async(url,opts)=>{
   if(url.endsWith('places:searchText')){
    assert.equal(JSON.parse(opts.body).textQuery,'Local cycle workshop');
    return Response.json({places});
   }
   return Response.json({photoUri:'https://lh3.googleusercontent.com/p/picture'});
  };
  const read=async()=> (await(await h.request('/api/local-guide/'+p.id+'/gallery',{method:'POST',token:user.csrfToken,data:{}},member)).json()).photos.length;
  const match={displayName:{text:'Local cycle workshop'},formattedAddress:'Workshop Street, Auroville',photos:[{name:'places/test/photos/ref'}]};
  places=[match,match];assert.equal(await read(),0);
  places=[{...match,formattedAddress:'Other city'}];assert.equal(await read(),0);
  places=[match];assert.equal(await read(),1);
 }finally{h.sqlite.close();}
});

test('Shortcuts combine contributed directory trades with published guide categories only',async()=>{
 const h=harness();
 try{
  const {user}=await sessions(h);
  const list=async()=> (await(await h.request('/api/local-guide/categories',{},member)).json()).categories;
  assert.equal((await h.request('/api/local-guide/categories',{},{})).status,401);
  await create(h,user,{...data,serviceCategory:'Pending'});
  await create(h,user,{...data,kind:'Product',serviceCategory:'Product',publish:true});
  assert.deepEqual(await list(),[]);
  const live=await create(h,user,{...data,title:'Carpentry and tree-cutting services',publish:true});
  const other=await create(h,user,{...data,serviceCategory:'Shoe repair',publish:true});
  const add=async(name,contactType,serviceCategory)=>h.request('/api/directory/people',{method:'POST',token:user.csrfToken,data:{
   listingFor:'other',contactType,name,serviceCategory,address:'',photo:'',phone:'9000012345',email:'',subtitle:'',aliasOrType:''
  }},member);
  assert.equal((await add('Example carpenter','auto','')).status,201);
  assert.equal((await add('Example Cleaner','person','')).status,201);
  assert.equal((await add('Example workshop','service','Shoe repair')).status,201);
  assert.deepEqual(await list(),[{label:'Carpentry',guide:true,directory:true},{label:'Shoe repair',guide:true,directory:true},{label:'Tree cutting',guide:true}]);
  const query=await(await h.request('/api/directory?kind=all&serviceCategory=Shoe%20repair',{},member)).json();
  assert.deepEqual(query.entries.map(r=>r.name),['Example workshop']);
  await action(h,live,user,'remove',member);
  await action(h,other,user,'remove',member);
  assert.deepEqual(await list(),[{label:'Carpentry',directory:true},{label:'Shoe repair',directory:true}]);
 }finally{h.sqlite.close();}
});

test('Directory service photos follow published, unambiguous guide matches and stay out of personal cards',async()=>{
 const h=harness();
 try{
  const {user}=await sessions(h);
  const add=async(name,contactType)=>h.request('/api/directory/people',{method:'POST',token:user.csrfToken,data:{
   listingFor:'other',contactType,name,address:'',photo:'',phone:'',email:'',subtitle:'',aliasOrType:'',contacts:[{kind:'phone',label:'Office',value:'9000012345'}]
  }},member);
  await add('Sample plumbing works','service');
  await add('Sample plumbing works personal','person');
  const read=async()=> (await(await h.request('/api/directory?kind=all&q=Sample',{},member)).json()).entries;
  const item={...data,provider:'Sample plumbing works',phone:'+91 90000 12345',images:['/guide-media/'+'a'.repeat(64)+'.jpg']};
  await create(h,user,item);
  await create(h,user,{...item,phone:'9100012345',publish:true});
  assert.equal((await read()).some(p=>p.servicePhoto),false);
  const p=await create(h,user,{...item,publish:true});
  const rows=await read();
  assert.equal(rows.filter(r=>r.servicePhoto).length,1);
  const service=rows.find(r=>r.servicePhoto);
  assert.equal(service.servicePhoto,item.images[0]);
  assert.equal(service.photo,'');
  assert.equal((await(await h.request('/api/directory?kind=people&entry='+service.id,{},member)).json()).entry.servicePhoto,item.images[0]);
  await action(h,p,user,'remove',member);
  assert.equal((await read()).some(r=>r.servicePhoto),false);
 }finally{h.sqlite.close();}
});

test('Places limits cover all members and reserve complete photo batches before external calls',async()=>{
 const h=harness();
 try{
  const {admin,user}=await sessions(h);
  const item=await create(h,user,{...data,publish:true,mapUrl:'https://www.google.com/maps/search/?query_place_id=ChIJWorkshop'});
  const open=(session,actor)=>h.request('/api/local-guide/'+item.id+'/gallery',{method:'POST',token:session.csrfToken,data:{}},actor);
  let lookups=0,photos=0;
  h.env.GOOGLE_PLACES_API_KEY='test-only';
  h.env.GUIDE_FETCH=async url=>{
   if(url.includes('/media?')){
    photos++;
    return Response.json({photoUri:'https://lh3.googleusercontent.com/p/picture'});
   }
   lookups++;
   return Response.json({photos:[{name:'places/ChIJWorkshop/photos/a'},{name:'places/ChIJWorkshop/photos/b'}]});
  };
  assert.equal((await open(user,member)).status,200);
  const update=h.sqlite.prepare("UPDATE auronet_rate_limits SET count=? WHERE bucket LIKE ?");
  assert.equal(update.run(958,'guide:places:photo:%').changes,1);
  const attempts=await Promise.all([open(user,member),open(admin,owner)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,429]);
  assert.equal(photos,4);
  assert.equal(lookups,3);
  assert.equal(update.run(960,'guide:places:lookup:%').changes,1);
  assert.equal((await open(admin,owner)).status,429);
  assert.equal(lookups,3);
  assert.equal(photos,4);
  h.sqlite.prepare("UPDATE auronet_rate_limits SET bucket=bucket||'-previous' WHERE bucket LIKE 'guide:places:%'").run();
  assert.equal((await open(user,member)).status,200);
  assert.equal(photos,6);
 }finally{h.sqlite.close();}
});
