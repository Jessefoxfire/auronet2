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
 assert.equal(seen.filter(([path])=>path.startsWith('/api/directory?')).length,3);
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
 assert.deepEqual(Array.from(markup.matchAll(/data-search-filter="([^"]+)"/g),m=>m[1]),['all','people','units','services']);
});
