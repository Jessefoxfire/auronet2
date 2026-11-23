import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
const fixture={issues:[{issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'https://auroville.org/auroville-org/current.pdf',pages:[{pageNumber:7,title:'Community report',text:'The community report describes water testing and contamination measurements.',headings:[]}]},{issueNumber:1157,issueDate:'2026-11-12',pdfUrl:'https://auroville.org/auroville-org/previous.pdf',pages:[{pageNumber:4,title:'Earlier notice',text:'Earlier water testing at a different location.',headings:[]}]}]};
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
function harness(index=fixture){const h=setup(),app=createWorker({assets:{},routes:{},privateData:{groups:[],eventsSeed:{events:[]},newsNotesIndexGzip:gzipSync(JSON.stringify(index)).toString('base64')}});return {...h,async request(path,options={},identity=owner){return app.fetch(new Request('https://community.test'+path,{...options,headers:{...identity,...options.headers}}),h.env,{});},async rpc(name,args={},identity=owner){return this.request('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})},identity);}};}
test('Newsletter search matches full page text, keeps issue/page provenance and protects the index from anonymous access',async()=>{
 const h=harness();try{const result=await h.request('/api/news-notes/search?q=water%20contamination');assert.equal(result.status,200);const data=await result.json();assert.equal(data.total,1);assert.equal(data.results[0].title,'Community report');assert.match(data.results[0].excerpt,/water testing/);assert.equal(data.results[0].url,'/news-notes/?issue=1158&page=7');assert.equal(data.results[0].issueDate,'2026-11-19');assert.equal((await (await h.request('/api/news-notes/search?q=unrelated')).json()).total,0);assert.equal((await (await h.request('/api/news-notes/search?q=water')).json()).total,2);
 for(const path of ['/api/news-notes/search?q=water','/api/news-notes/issues','/api/news-notes/pdf?issue=1157'])assert.equal((await h.request(path,{},{})).status,401);
 }finally{h.sqlite.close();}
});
test('Reader serves the exact indexed issue rather than silently replacing an archive result with the latest issue',async()=>{
 const h=harness();try{const visited=[];h.env.NEWSLETTER_FETCH=async url=>{visited.push(url);return new Response('%PDF-1.7 test',{headers:{'content-type':'application/pdf'}});};assert.equal((await h.request('/api/news-notes/pdf?issue=1157')).status,200);assert.equal(visited[0],'https://auroville.org/auroville-org/previous.pdf');assert.equal((await h.request('/api/news-notes/pdf?issue=https://attacker.test')).status,404);assert.equal((await h.request('/api/news-notes/pdf?issue=1157&edition=mobile')).status,404);assert.equal(visited.length,1);
 }finally{h.sqlite.close();}
});
test('Owner page indexing is repeatable, immediately searchable and validates every source page before writing',async()=>{
 const h=harness();try{const batch={issueNumber:1159,issueDate:'2026-11-26',pdfUrl:'https://auroville.org/auroville-org/1159.pdf',pages:[{pageNumber:5,title:'New report',text:'A new community water supply report.'}]};assert.equal((await h.rpc('sync_news_notes_pages',batch,{})).status,401);for(let i=0;i<2;i++){const r=await (await h.rpc('sync_news_notes_pages',batch)).json();assert.equal(r.result.structuredContent.indexedPages,1);}assert.equal((await (await h.request('/api/news-notes/search?q=water%20supply')).json()).results[0].issueNumber,1159);const state=await (await h.rpc('get_news_notes_sync_state')).json();assert.equal(state.result.structuredContent.newsletterIndex[0].indexedPages,1);
 for(const bad of [{...batch,pdfUrl:'https://attacker.test/a.pdf'},{...batch,pages:[{pageNumber:0,title:'Bad',text:'Bad'}]},{...batch,pages:[{pageNumber:6,title:'Valid',text:'Valid'},{pageNumber:101,title:'Bad',text:'Bad'}]}])assert.equal((await (await h.rpc('sync_news_notes_pages',bad)).json()).result.isError,true);assert.equal((await (await h.request('/api/news-notes/search?q=water%20supply')).json()).total,1);
 }finally{h.sqlite.close();}
});
test('Every seeded newsletter page is indexed and searches return the original issue/page links',async()=>{
 const index=JSON.parse(fs.readFileSync('server/news-notes-index.json','utf8')),h=harness(index);try{const all=await (await h.request('/api/news-notes/issues')).json();assert.equal(all.issues.reduce((n,i)=>n+i.indexedPages,0),164);const result=await (await h.request('/api/news-notes/search?q=water')).json();assert.ok(result.total>0);for(const match of result.results){const issue=index.issues.find(i=>i.issueNumber===match.issueNumber);assert.ok(issue.pages.some(p=>p.pageNumber===match.pageNumber&&p.text.toLowerCase().includes('water')));assert.ok(!('text' in match));}
 }finally{h.sqlite.close();}
});
