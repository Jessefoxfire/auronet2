import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync('web/unified-search.js','utf8'),{window,URL,URLSearchParams,encodeURIComponent});
const key='11111111-1111-4111-8111-111111111111',post='22222222-2222-4222-8222-222222222222';
const service='33333333-3333-4333-8333-333333333333',product='44444444-4444-4444-8444-444444444444';
const fixture=(seen=[])=>({
 member:true,
 async request(path,options){
  seen.push([path,options]);
  const url=new URL(path,'https://test.example');
  if(path==='/api/member-search')return {members:[{id:key,name:'AVD Person'}]};
  if(url.pathname==='/api/directory'){
   const kind=url.searchParams.get('kind'),listing=url.searchParams.get('listing');
   if(kind==='people')return {entries:[{id:'person-1',name:'AVD Person',entryKind:'people'}]};
   if(listing==='unit')return {entries:[{id:'unit-2',name:'AVD Studio',entryKind:'units'}]};
   if(listing==='service')return {entries:[{id:'service-3',name:'Auroville Design Service (AV DZINES)',entryKind:'units'}]};
  }
  if(url.pathname==='/api/local-guide')return {entries:[{id:service,title:'AVD poster printing',kind:'Service'},{id:product,title:'AVD supplies',kind:'Product'}]};
  if(url.pathname==='/api/news-notes/search')return {results:[{title:'AVD in News & Notes',issueNumber:12,pageNumber:3,url:'/news-notes/?issue=12&page=3'},{title:'Unsafe URL',url:'//example.test/'}]};
  return {};
 },
 posts:()=>[{id:post,title:'Update from AVD',body:''}],
 references:()=>({pages:{}}),
});
const paths=result=>Array.from(result.groups.flatMap(group=>group.items.map(item=>item.href)));

test('All keeps people, units, services and posts, with directory matches ahead of newsletters',async()=>{
 const seen=[];
 const result=await window.AuroUnifiedSearch.queryAll('Avd',fixture(seen));
 assert.deepEqual(paths(result),[
  '/directory/?member='+key,'/directory/?kind=people&entry=person-1','/directory/?kind=units&entry=unit-2',
  '/directory/?kind=units&entry=service-3','/directory/?guideEntry='+service,'/directory/?guideEntry='+product,
  '/posts/'+post+'/','/news-notes/?issue=12&page=3'
 ]);
 const directoryQueries=seen.filter(([path])=>path.startsWith('/api/directory?'));
 assert.equal(directoryQueries.length,3);
 assert.ok(directoryQueries.every(([path])=>new URL(path,'https://example.test').searchParams.get('view')==='search'));
 assert.equal(seen.find(([path])=>path==='/api/member-search')[1].data.query,'Avd');
});

test('Each top filter fetches only its result types and Services excludes local-guide products',async()=>{
 for(const [filter,expected] of [
  ['people',['/directory/?member='+key,'/directory/?kind=people&entry=person-1']],
  ['units',['/directory/?kind=units&entry=unit-2']],
  ['services',['/directory/?kind=units&entry=service-3','/directory/?guideEntry='+service]],
 ]){
  const seen=[];
  const result=await window.AuroUnifiedSearch.queryAll('Avd',{...fixture(seen),filter,posts:()=>{throw Error('Do not query posts');},references:()=>{throw Error('Do not query references');}});
  assert.deepEqual(paths(result),expected,filter);
  assert.equal(result.unavailable,0);
  assert.ok(seen.every(([p])=>p.startsWith('/api/directory?')||p==='/api/member-search'&&filter==='people'||p.startsWith('/api/local-guide?')&&filter==='services'));
 }
});

test('Visitor search never reads the member directory, and one failing source does not hide other results',async()=>{
 const attempted=[];
 const visitor=await window.AuroUnifiedSearch.queryAll('road',{member:false,request:async path=>(attempted.push(path),{}),posts:()=>[{id:post,title:'Road work notice'}],references:()=>{throw new Error('must not load');}});
 assert.deepEqual(attempted,['/api/events']);
 assert.equal(visitor.groups[0].items[0].title,'Road work notice');
 const privateFilter=await window.AuroUnifiedSearch.queryAll('Avd',{...fixture(),member:false,filter:'people'});
 assert.equal(privateFilter.groups.length,0);
 const partial=await window.AuroUnifiedSearch.queryAll('road',{
  member:true,request:async path=>{if(path.startsWith('/api/directory?'))throw Error('Unavailable');return {};},
  posts:()=>[{id:post,title:'Road work notice'}],references:()=>({pages:{}}),
 });
 assert.ok(partial.unavailable>0);
 assert.equal(partial.groups[0].items[0].href,'/posts/'+post+'/');
});

test('Share uses the current origin and sends only the direct URL, with safe clipboard/manual fallbacks',async()=>{
 const origin='https://auronet2.example',path='/directory/?member='+key,seen=[];
 let result=await window.AuroUnifiedSearch.shareResult(path,origin,{share:async payload=>seen.push(payload)});
 assert.equal(result.message,'Link shared.');
 assert.equal(seen[0].url,origin+path);
 assert.equal(seen[0].title,'Auronet2 Directory Listing');
 assert.equal(seen[0].text,undefined);
 assert.equal(await window.AuroUnifiedSearch.shareResult('//other.example/x',origin,{}),null);
 result=await window.AuroUnifiedSearch.shareResult(path,origin,{clipboard:{writeText:async value=>seen.push(value)}});
 assert.equal(result.message,'Link copied.');
 assert.equal(seen[1],origin+path);
 result=await window.AuroUnifiedSearch.shareResult(path,origin,{});
 assert.equal(result.url,origin+path);
 assert.equal(await window.AuroUnifiedSearch.shareResult(path,origin,{share:async()=>{throw {name:'AbortError'};},clipboard:{writeText:async()=>seen.push('unexpected')}}),null);
 assert.equal(seen.length,2);
});

test('Search filter controls are directly underneath the single search form',()=>{
 const markup=readFileSync('web/index.html','utf8').split('<dialog class="search-dialog"')[1].split('</dialog>')[0];
 assert.equal((markup.match(/type="search"/g)||[]).length,1);
 assert.ok(markup.indexOf('</form>')<markup.indexOf('data-search-filters'));
 assert.doesNotMatch(markup,/<button[^>]*type="submit"/);
 assert.match(markup,/enterkeyhint="search"/);
 assert.deepEqual(Array.from(markup.matchAll(/data-search-filter="([^"]+)"/g),m=>m[1]),['all','people','units','services','posts','marketplace']);
});

test('Directory and the magnifying glass open and focus the same search on the current page',()=>{
 const markup=readFileSync('web/index.html','utf8');
 assert.match(markup,/<a href="\/\?search=1" data-open-unified-search aria-haspopup="dialog">Directory<\/a>/);
 assert.match(markup,/<button class="header-search icon-button" aria-label="Open search" aria-haspopup="dialog">/);
 const clickHarness=path=>{
  let click,shown=0,focused=0,collapsed=0,menuFocus=0;
  const writes=[],attrs={},modes=[];
  const nav={classList:{remove:()=>collapsed++},contains:trigger=>trigger.inMenu};
  const toggle={setAttribute:(key,value)=>{attrs[key]=value;},focus:()=>menuFocus++};
  const document={addEventListener:(type,cb)=>{assert.equal(type,'click');click=cb;},querySelector:sel=>sel==='#main-nav.expanded'?(collapsed?null:nav):sel==='.nav-toggle'?toggle:null};
  const dialog={open:false,showModal(){shown++;this.open=true;},querySelector:()=>({focus:()=>focused++})};
  const runtime={window:{AuroMemberContact:{openMessaging:(_button,openPeople)=>{if(path==='/setup-done')openPeople();}}},document,URL,location:{href:'https://example.test'+path},history:{state:{},replaceState:(...args)=>writes.push(args)}};
  runInNewContext(readFileSync('web/unified-search.js','utf8'),runtime);
  runtime.window.AuroUnifiedSearch.bindLaunchers(dialog,mode=>modes.push(mode));
  return {writes,attrs,modes,counts:()=>[shown,focused,collapsed,menuFocus],activate(selector,options={}){
   let prevented=false;click({button:0,...options,target:{closest:selectors=>selectors.split(',').includes(selector)?{inMenu:selector==='[data-open-unified-search]',hasAttribute:name=>selector==='['+name+']',dataset:{searchStartFilter:options.searchStartFilter}}:null},preventDefault(){prevented=true;}});return prevented;
  }};
 };
 const fromMenu=clickHarness('/posts/abc/');
 assert.equal(fromMenu.activate('[data-open-unified-search]'),true);
 assert.deepEqual(fromMenu.counts(),[1,1,1,1]);
 assert.equal(fromMenu.attrs['aria-expanded'],'false');
 assert.equal(fromMenu.writes.length,0);
 const fromIcon=clickHarness('/posts/abc/');
 assert.equal(fromIcon.activate('.header-search'),true);
 assert.deepEqual(fromIcon.counts(),[1,1,1,0]);
 assert.equal(fromIcon.activate('[data-open-unified-search]',{ctrlKey:true}),false);
 const fromPosts=clickHarness('/');
 assert.ok(fromPosts.activate('[data-open-unified-search]',{searchStartFilter:'posts'}));
 assert.deepEqual(fromPosts.modes,['posts']);
 assert.deepEqual(fromIcon.counts(),[1,1,1,0]);
 const unconfigured=clickHarness('/');
 assert.ok(unconfigured.activate('[data-message-someone]'));
 assert.equal(unconfigured.counts()[0],0);
 const configured=clickHarness('/setup-done');
 assert.ok(configured.activate('[data-message-someone]'));
 assert.deepEqual(configured.modes,['people']);
 const fromOldUrl=clickHarness('/?search=1&scope=private#main');
 assert.deepEqual(fromOldUrl.counts(),[1,1,0,0]);
 assert.equal(fromOldUrl.writes[0][2],'/?scope=private#main');
});

test('Empty People, Units and Services suggest only other categories with confirmed matches',async()=>{
 const names={people:'Example Resident',units:'Example Studio',services:'Example Repairs'};
 const options={member:true,async request(path,options){
  const url=new URL(path,'https://test.example'),q=url.searchParams.get('q');
  if(path==='/api/member-search')return {members:options.data.query===names.people?[{id:key,name:names.people}]:[]};
  if(url.pathname==='/api/directory'){
   const filter=url.searchParams.get('kind')==='people'?'people':url.searchParams.get('listing')==='unit'?'units':'services';
   return {entries:q===names[filter]?[{name:q,id:'entry-'+filter}]:[]};
  }
  return {};
 },posts:()=>[],references:()=>({pages:{}})};
 for(const selected of Object.keys(names)){
  for(const [correct,query] of Object.entries(names)){
   const value=await window.AuroUnifiedSearch.queryWithAlternatives(query,{...options,filter:selected});
   assert.deepEqual(Array.from(value.alternatives),selected===correct?[]:[correct],selected+' → '+correct);
   assert.equal(value.groups.length>0,selected===correct);
  }
 }
 const noMatch=await window.AuroUnifiedSearch.queryWithAlternatives('Missing name',{...options,filter:'services'});
 assert.equal(noMatch.groups.length,0);assert.equal(noMatch.alternatives.length,0);
 const all=await window.AuroUnifiedSearch.queryWithAlternatives(names.people,{...options,filter:'all'});
 assert.ok(all.groups.length);assert.equal(all.alternatives.length,0);
 const routes=[];
 const partial=await window.AuroUnifiedSearch.queryWithAlternatives(names.people,{...options,filter:'services',request:async(p,o)=>{
  routes.push(p);if(p.startsWith('/api/directory?'))throw Error('Unavailable');return options.request(p,o);
 }});
 assert.equal(partial.unavailable,1);assert.equal(partial.alternatives.length,0);
 assert.ok(routes.every(p=>p.startsWith('/api/local-guide?')||p.includes('listing=service')));
 const guest=await window.AuroUnifiedSearch.queryWithAlternatives(names.people,{...options,member:false,filter:'services',request:()=>{throw Error('Unexpected private request');}});
 assert.equal(guest.unavailable,0);assert.equal(guest.alternatives.length,0);
});

function searchUI(request,providers={posts:()=>[],references:()=>({pages:{}})},{role='User',openByMember,openShare}={}){
 const make=()=>({children:[],attrs:{},dataset:{},events:{},textContent:'',append(child){this.children.push(child);},
  replaceChildren(){this.children=[];},insertBefore(child,before){this.children.splice(this.children.indexOf(before),0,child);},setAttribute(key,value){this.attrs[key]=value;},
  addEventListener(type,listener){this.events[type]=listener;},emit(type,e={}){this.events[type]?.(e);},focus(){this.focused=true;},click(){this.onclick?.();}});
 const form=make(),input=make(),status=make(),results=make(),group=make();
 input.value='';
 const filters=['all','people','units','services','posts','marketplace'].map(value=>Object.assign(make(),{dataset:{searchFilter:value}}));
 const nodes={'#global-search':form,'#global-query':input,'[data-search-status]':status,'[data-search-results]':results,'[data-search-filters]':group};
 const dialog={open:false,querySelector:key=>nodes[key],querySelectorAll:()=>filters};
 const documentEvents={};
 const session={role},timers=new Map();
 let nextId=0;
 const sandbox={window:{AuroSecurity:{ready:Promise.resolve(session),request},AuroMemberContact:{openByMember},AuroPostActions:{openShare}},document:{createElement:make,addEventListener:(type,fn)=>{documentEvents[type]=fn;}},URL,URLSearchParams,encodeURIComponent,
  setTimeout(cb,delay){const id=++nextId;timers.set(id,{cb,delay});return id;},clearTimeout:id=>timers.delete(id)};

 runInNewContext(readFileSync('web/unified-search.js','utf8'),sandbox);
 const setMode=sandbox.window.AuroUnifiedSearch.bind(dialog,providers);
 return {form,input,status,results,filters,group,dialog,emitDocument:type=>documentEvents[type]?.(),window:sandbox.window,timers,setMode,runTypingTimer(){for(const [id,{cb}] of timers){timers.delete(id);cb();}}};
}

test('Search Posts uses only the existing post search and keeps older titles searchable',async()=>{
 const requests=[];
 const ui=searchUI(async path=>{requests.push(path);return {};},{posts:()=>[{id:post,title:'Old festival notice'}],references:()=>({pages:{}})});
 ui.setMode('posts');
 ui.input.value='festival';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 assert.equal(ui.filters[4].attrs['aria-pressed'],'true');
 assert.match(ui.status.textContent,/Posts for “festival”/);
 assert.equal(ui.results.children[0].children[0].textContent,'Community posts');
 assert.deepEqual(requests,[]);
 ui.input.value='';
 ui.setMode();
 assert.equal(ui.filters[0].attrs['aria-pressed'],'true');
 ui.setMode('people');
 assert.equal(ui.filters[1].attrs['aria-pressed'],'true');
 ui.setMode();
 assert.equal(ui.filters[0].attrs['aria-pressed'],'true');
});

test('Only contactable member results get Message next to Share; Message opens the existing contact dialog',async()=>{
 const opened=[],requested=[];
 const ui=searchUI(async(path,opts)=>{
  requested.push(path);
  if(path==='/api/member-search'){
   assert.equal(opts.data.query,'Jyotis');
   return {members:[{id:key,name:'Jyotis Example'},{id:'not-an-account',name:'Invalid member'}]};
  }
  if(path.includes('kind=people'))return {entries:[{id:'p-1',name:'Jyotis Directory'}]};
  return {};
 },undefined,{openByMember:(...args)=>opened.push(args)});
 ui.input.value='Jyotis';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 const [members,directory]=ui.results.children;
 assert.equal(members.children[0].textContent,'AuroNet2 members');
 assert.equal(members.children[1].children.length,1);
 const [identity,actions]=members.children[1].children[0].children;
 assert.equal(identity.children[0].href,'/directory/?member='+key);
 const [message,share]=actions.children;
 assert.equal(message.textContent,'Message');
 assert.equal(message.attrs['aria-label'],'Message Jyotis Example');
 assert.equal(message.attrs['aria-haspopup'],'dialog');
 assert.equal(share.textContent,'Share');
 assert.equal(share.attrs['aria-label'],'Share Jyotis Example');
 assert.equal(directory.children[1].children[0].children[1].textContent,'Share');
 const before=requested.length;
 message.click();
 assert.deepEqual(opened,[[key,'Jyotis Example',message]]);
 assert.equal(requested.length,before);
 ui.input.value='';ui.input.emit('input');message.click();
 assert.equal(opened.length,1);
});

test('Guest search never requests member results or exposes a Message action',async()=>{
 const attempted=[];
 const ui=searchUI(async path=>{attempted.push(path);return {};},
  {posts:()=>[{id:post,title:'Jyotis in the news'}],references:()=>({pages:{}})},{role:'Visitor'});
 ui.input.value='Jyotis';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 assert.deepEqual(attempted,['/api/events']);
 const postRow=ui.results.children[0].children[1].children[0];
 assert.equal(postRow.children.length,2);
 assert.equal(postRow.children[1].textContent,'Share');
});

test('A suggested People button keeps the name and shows the preloaded listing without another request',async()=>{
 const queries=[];
 const {input,status,results,filters}=searchUI(async path=>{
  const url=new URL(path,'https://example.test');queries.push(url.searchParams.get('q'));
  if(url.pathname==='/api/directory'&&url.searchParams.get('kind')==='people')return {entries:[{id:'p-1',name:'Example Resident'}]};
  return {};
 });
 input.value='Example Resident';filters[3].click();
 await new Promise(setImmediate);
 assert.match(status.textContent,/No matches.*Services.*Try People instead/);
 assert.equal(results.children[0].children[0].textContent,'Show People');
 const before=queries.length;
 results.children[0].children[0].click();
 await new Promise(setImmediate);
 assert.equal(queries.length,before);
 assert.equal(input.value,'Example Resident');
 assert.equal(filters[1].focused,true);
 assert.equal(filters[1].attrs['aria-pressed'],'true');
 assert.equal(filters[3].attrs['aria-pressed'],'false');
 assert.equal(results.children[0].children[1].children[0].children[0].children[0].href,'/directory/?kind=people&entry=p-1');
 assert.ok(queries.filter(Boolean).every(q=>q===input.value));
});

test('Directory matches are clickable while a slower News & Notes request is still pending',async()=>{
 let finishNews;
 const news=new Promise(resolve=>{finishNews=resolve;});
 const {input,form,status,results}=searchUI(async path=>{
  const url=new URL(path,'https://example.test');
  if(url.pathname==='/api/news-notes/search')return news;
  if(url.pathname==='/api/directory'&&url.searchParams.get('kind')==='people')return {entries:[{id:'p-1',name:'Example Resident'}]};
  return {};
 });
 input.value='Example Resident';
 form.onsubmit({preventDefault(){}});
 await new Promise(setImmediate);
 assert.match(status.textContent,/Looking for more/);
 assert.equal(results.children.length,1);
 const first=results.children[0];
 assert.equal(first.children[1].children[0].children[0].children[0].href,'/directory/?kind=people&entry=p-1');
 finishNews({results:[{title:'Example article',url:'/news-notes/?issue=4&page=1',issueNumber:4,pageNumber:1}]});
 await new Promise(setImmediate);
 assert.equal(results.children.length,2);
 assert.strictEqual(results.children[0],first);
 assert.doesNotMatch(status.textContent,/Looking for more/);
});

test('Typing a name shows matches without submission and quick keystrokes send only the last query',async()=>{
 const queries=[];
 const ui=searchUI(async(path,{data}={})=>{
  const url=new URL(path,'https://example.test'),q=data?.query||url.searchParams.get('q');
  if(q)queries.push(q);
  return url.pathname==='/api/directory'&&url.searchParams.get('kind')==='people'?{entries:[{id:'p-1',name:'Jesse'}]}:{};
 });
 for(const value of ['J','Je','Jes','Jesse']){ui.input.value=value;ui.input.emit('input');}
 assert.equal(ui.timers.size,1);
 assert.equal([...ui.timers.values()][0].delay,300);
 assert.equal(queries.length,0);
 ui.runTypingTimer();
 await new Promise(setImmediate);
 assert.deepEqual([...new Set(queries)],['Jesse']);
 assert.match(ui.status.textContent,/Results for “Jesse”/);
 assert.equal(ui.results.children[0].children[1].children[0].children[0].children[0].textContent,'Jesse');
 ui.input.value='';ui.input.emit('input');ui.runTypingTimer();
 assert.equal(ui.results.children.length,0);
 assert.equal(ui.status.textContent,'');
});

test('Input composition waits for a complete name and the keyboard can start the queued search once',async()=>{
 const queries=[];
 const ui=searchUI(async(path,{data}={})=>{
  if(path==='/api/member-search')queries.push(data.query);
  return {};
 });
 ui.input.emit('compositionstart');
 ui.input.value='Ex';ui.input.emit('input',{isComposing:true});
 ui.runTypingTimer();
 assert.equal(ui.timers.size,0);assert.equal(queries.length,0);
 ui.input.value='Example';ui.input.emit('compositionend');
 assert.equal(ui.timers.size,1);
 ui.form.onsubmit({preventDefault(){}});
 ui.form.onsubmit({preventDefault(){}});
 ui.runTypingTimer();
 await new Promise(setImmediate);
 assert.deepEqual(queries,['Example']);
});

test('Clearing a live search ignores matches from a previous request that finish later',async()=>{
 let finish;
 const directory=new Promise(resolve=>{finish=resolve;});
 const ui=searchUI(async path=>path.includes('kind=people')?directory:{});
 ui.input.value='Jesse';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 ui.input.value='';ui.input.emit('input');
 finish({entries:[{id:'p-1',name:'Jesse'}]});
 await new Promise(setImmediate);
 assert.equal(ui.results.children.length,0);
 assert.equal(ui.status.textContent,'');
});


test('Marketplace is a private filter, appears under All, and suggests the other matching category',async()=>{
 const ids=Array.from({length:7},(_,i)=>'12345678-1111-4111-8111-'+String(i).padStart(12,'0'));
 const listings=ids.map((id,i)=>({id,title:'Bicycle '+i,kind:'Sell',pricePaise:120000}));
 const calls=[],options={member:true,posts:()=>[],references:()=>({pages:{}}),async request(path){
  calls.push(path);
  const url=new URL(path,'https://test.example');
  if(url.pathname==='/api/marketplace/search'&&url.searchParams.get('q')==='bicycle')return {listings};
  if(url.pathname==='/api/directory'&&url.searchParams.get('kind')==='people'&&url.searchParams.get('q')==='Resident')return {entries:[{id:'person',name:'Resident'}]};
  return {};
 }};
 const scoped=await window.AuroUnifiedSearch.queryAll('bicycle',{...options,filter:'marketplace'});
 assert.deepEqual(calls,['/api/marketplace/search?q=bicycle']);
 assert.equal(scoped.groups[0].label,'Marketplace');
 assert.match(scoped.groups[0].items[0].detail,/For sale · ₹1,200/);
 assert.equal(scoped.groups[0].more,'/buy-sell-donate/?q=bicycle');
 assert.deepEqual(paths(scoped),ids.slice(0,6).map(id=>'/buy-sell-donate/?listing='+id));
 const all=await window.AuroUnifiedSearch.queryAll('bicycle',options);
 assert.ok(all.groups.some(group=>group.label==='Marketplace'));
 const fromPeople=await window.AuroUnifiedSearch.queryWithAlternatives('bicycle',{...options,filter:'people'});
 assert.deepEqual(Array.from(fromPeople.alternatives),['marketplace']);
 const fromMarket=await window.AuroUnifiedSearch.queryWithAlternatives('Resident',{...options,filter:'marketplace'});
 assert.deepEqual(Array.from(fromMarket.alternatives),['people']);
 const guest=await window.AuroUnifiedSearch.queryAll('bicycle',{...options,member:false,filter:'marketplace',request(){throw Error('No private request');}});
 assert.equal(guest.groups.length,0);assert.equal(guest.unavailable,0);
});

test('Marketplace result sharing passes only the listing identifier to the link-only share dialog',async()=>{
 const shared=[];
 const ui=searchUI(async path=>path.startsWith('/api/marketplace/search?')?{listings:[{id:key,title:'Private listing title',kind:'Sell',pricePaise:20000,description:'Private listing description',phone:'Private phone'}]}:{},undefined,{openShare:(...args)=>shared.push(args)});
 ui.filters[5].click();ui.input.value='listing';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 const share=ui.results.children[0].children[1].children[0].children[1];
 assert.equal(share.textContent,'Share');
 share.click();
 assert.deepEqual(JSON.parse(JSON.stringify(shared[0][0])),{kind:'marketplace',id:key,linkOnly:true});
 assert.equal(shared[0][1],share);
});

test('Sharing a community post search hit opens the normal post share dialog without navigating',async()=>{
 const shared=[];
 const ui=searchUI(async()=>({}),{posts:()=>[{id:post,title:'Old festival notice'}],references:()=>({pages:{}})},{openShare:(...args)=>shared.push(args)});
 ui.setMode('posts');ui.input.value='festival';ui.input.emit('input');ui.runTypingTimer();await new Promise(setImmediate);
 const button=ui.results.children[0].children[1].children[0].children[1];
 assert.equal(button.textContent,'Share');button.click();
 assert.deepEqual(JSON.parse(JSON.stringify(shared[0][0])),{id:post,linkOnly:true});
 assert.equal(shared[0][1],button);
});

test('Unified search shows optional local thumbnails while preserving action buttons and rejecting remote pictures',async()=>{
 const picture='/market-media/'+'a'.repeat(64)+'.jpg?size=card';
 const portrait='/directory-source-media/p-1/'+'b'.repeat(64)+'.jpg';
 const ui=searchUI(async path=>{
  if(path.startsWith('/api/marketplace/search'))return {listings:[
   {id:key,title:'Pottery table lamp',kind:'Sell',pricePaise:120000,image:picture},
   {id:post,title:'Unpictured lamp',kind:'Sell',image:'https://remote.example/image.jpg'},
  ]};
  if(path.includes('kind=people'))return {entries:[{id:'p-1',name:'Auro Member',photo:portrait}]};
  return {};
 });
 ui.input.value='lamp';ui.input.emit('input');ui.runTypingTimer();await new Promise(setImmediate);
 const [person,market]=ui.results.children;
 const [avatar,name]=person.children[1].children[0].children[0].children;
 assert.equal(avatar.src,portrait);assert.match(avatar.className,/thumbnail-person/);assert.equal(name.children[0].textContent,'Auro Member');
 const [pictured,plain]=market.children[1].children;
 const [image,copy]=pictured.children[0].children;
 assert.equal(image.src,picture);
 assert.equal(image.loading,'lazy');assert.equal(image.decoding,'async');assert.equal(image.alt,'');assert.equal(image.width,44);
 let removed=false;image.remove=()=>{removed=true;};image.onerror();assert.equal(removed,true);
 assert.equal(copy.children[0].textContent,'Pottery table lamp');
 assert.equal(pictured.children[1].textContent,'Share');
 assert.equal(plain.children[0].children[0].textContent,'Unpictured lamp');
});

test('Directory search opens the person editor without a query for approved members only',async()=>{
 const member=searchUI(()=>assert.fail('Adding a person should not require a search'));
 let opened=0;
 member.window.AuroMemberDirectory={addPerson:()=>opened++};
 const guest=searchUI(()=>{},undefined,{role:'Guest'});
 await new Promise(setImmediate);
 assert.equal(guest.group.children.length,0);
 const [browse,create]=member.group.children[0].children;
 assert.equal(browse.href,'/directory/?kind=people');
 assert.equal(create.textContent,'Add to directory');
 create.click();
 assert.equal(opened,1);
});


test('Saving a second contact refreshes the open search and invalidates results when closed',async()=>{
 let entries=[{id:'p-1',name:'First plumber'}];
 const ui=searchUI(async path=>path.includes('kind=people')?{entries:[...entries]}:{});
 ui.dialog.open=true;
 ui.input.value='Plumber';ui.input.emit('input');ui.runTypingTimer();
 await new Promise(setImmediate);
 assert.equal(ui.results.children[0].children[1].children.length,1);
 entries.push({id:'p-2',name:'Second plumber'});
 ui.emitDocument('auronet:directory-saved');
 await new Promise(setImmediate);
 assert.equal(ui.results.children[0].children[1].children.length,2);
 ui.dialog.open=false;entries.push({id:'p-3',name:'Third plumber'});
 ui.emitDocument('auronet:directory-saved');
 ui.setMode();
 await new Promise(setImmediate);
 assert.equal(ui.results.children[0].children[1].children.length,3);
});

test('Unit sharing includes the unit name and canonical domain; people remain generic',async()=>{
 const old='https://auronet2-private.vercel.app';
 const path='/directory/?kind=units&entry=242a98d263dab64f1316c88f',url='https://www.auronet2.com'+path,seen=[];
 await window.AuroUnifiedSearch.shareResult(path,old,{share:async payload=>seen.push(payload)},'Pour Tous Water');
 assert.equal(seen[0].title,'Pour Tous Water');assert.equal(seen[0].text,'Pour Tous Water');assert.equal(seen[0].url,url);
 await window.AuroUnifiedSearch.shareResult(path,old,{clipboard:{writeText:async text=>seen.push(text)}},'Pour Tous Water');
 assert.equal(seen[1],'Pour Tous Water\n'+url);
 const person='/directory/?kind=people&entry=private-person';
 await window.AuroUnifiedSearch.shareResult(person,old,{share:async payload=>seen.push(payload)},'Private Person');
 assert.equal(seen[2].title,'Auronet2 Directory Listing');assert.equal(seen[2].text,undefined);
 assert.equal(seen[2].url,'https://www.auronet2.com'+person);
});
