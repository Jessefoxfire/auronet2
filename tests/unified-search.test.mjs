import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync('web/unified-search.js','utf8'),{window,URLSearchParams,encodeURIComponent});
const key='11111111-1111-4111-8111-111111111111',post='22222222-2222-4222-8222-222222222222';

test('One name query finds both authorized people and community content, with direct listing links',async()=>{
 const seen=[];
 const result=await window.AuroUnifiedSearch.queryAll('Jyotis',{
  member:true,
  async request(path,options){
   seen.push([path,options]);
   if(path==='/api/member-search')return {members:[{id:key,name:'Jyotis Test'}]};
   if(path.startsWith('/api/directory?'))return {entries:[{id:'person-1',name:'Jyotis Example',entryKind:'people'},{id:'unit-2',name:'Jyotis Repair',entryKind:'units'}]};
   if(path.startsWith('/api/news-notes/search?'))return {results:[{title:'Jyotis in News & Notes',issueNumber:12,pageNumber:3,url:'/news-notes/?issue=12&page=3'},{title:'Unsafe URL',url:'//example.test/'}]};
   return {};
  },
  posts:()=>[{id:post,title:'Update from Jyotis',body:''}],
  references:()=>({pages:{}}),
 });
 const hrefs=Array.from(result.groups.flatMap(group=>group.items.map(item=>item.href)));
 assert.ok(hrefs.includes('/directory/?member='+key));
 assert.ok(hrefs.includes('/directory/?kind=people&entry=person-1'));
 assert.ok(hrefs.includes('/directory/?kind=units&entry=unit-2'));
 assert.ok(hrefs.includes('/posts/'+post+'/'));
 assert.ok(hrefs.includes('/news-notes/?issue=12&page=3'));
 assert.ok(!hrefs.includes('//example.test/'));
 assert.equal(seen.filter(([path])=>path.startsWith('/api/directory?')).length,1);
 assert.equal(seen.find(([path])=>path==='/api/member-search')[1].data.query,'Jyotis');
});

test('Visitor search never reads the member directory, and one failing source does not hide other results',async()=>{
 const attempted=[];
 const visitor=await window.AuroUnifiedSearch.queryAll('road',{member:false,request:async path=>(attempted.push(path),{}),posts:()=>[{id:post,title:'Road work notice'}],references:()=>{throw new Error('must not load');}});
 assert.deepEqual(attempted,['/api/events']);
 assert.equal(visitor.groups[0].items[0].title,'Road work notice');
 const partial=await window.AuroUnifiedSearch.queryAll('road',{
  member:true,request:async path=>{if(path.startsWith('/api/directory?'))throw Error('Unavailable');return {};},
  posts:()=>[{id:post,title:'Road work notice'}],references:()=>({pages:{}}),
 });
 assert.ok(partial.unavailable>0);
 assert.equal(partial.groups[0].items[0].href,'/posts/'+post+'/');
});
