import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync('web/newsletter-search.js','utf8');
test('Newsletter search ignores stale responses when the query changes and reuses completed searches',async()=>{
 const timers=[],requests=[];let rendered=0;const context={URLSearchParams,Date,Map,setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},location:{pathname:'/',search:''},document:{addEventListener(){}},window:{render(){rendered++;},AuroSecurity:{request(url){return new Promise(resolve=>requests.push({url,resolve}));}}}};
 vm.runInNewContext(script,context);const search=context.window.AuroNewsletterSearch;search.markup('water');const old=timers[0]();search.markup('contamination');const recent=timers[1]();requests[1].resolve({total:1,results:[{title:'Test report',excerpt:'Water contamination notice',issueNumber:1158,issueDate:'2026-11-19',pageNumber:5,url:'/news-notes/?issue=1158&page=5'}],issues:[{issueNumber:1158,issueDate:'2026-11-19',indexedPages:40}]});await recent;requests[0].resolve({total:0,results:[],issues:[]});await old;
 const html=search.markup('contamination');assert.match(html,/Test report/);assert.match(html,/issue=1158&amp;page=5/);assert.equal(rendered,1);assert.equal(requests.length,2);
});
test('Opening a newsletter search result uses the selected archive issue and requested source page',async()=>{
 const root={isConnected:true,innerHTML:''};const context={URLSearchParams,Date,Map,setTimeout,clearTimeout,AbortSignal,fetch:async(url,options)=>{assert.equal(url,'/api/news-notes/pdf?issue=1157&edition=desktop');assert.equal(options.method,'HEAD');return new Response(null,{headers:{'content-type':'application/pdf'}});},location:{pathname:'/news-notes/',search:'?issue=1157&page=8'},document:{addEventListener(){},querySelector(){return root;}},window:{AuroSecurity:{request:async()=>({issues:[{issueNumber:1158,issueDate:'2026-11-19'},{issueNumber:1157,issueDate:'2026-11-12',pdfUrl:'https://auroville.org/archive.pdf'}]})}}};
 vm.runInNewContext(script,context);await context.window.AuroNewsletterSearch.bindReader();assert.match(root.innerHTML,/Issue 1157/);assert.match(root.innerHTML,/issue=1157&amp;edition=desktop#page=8/);assert.ok(!root.innerHTML.includes('issue=1158'));
});
test('Reader checks availability before creating an iframe and offers the original PDF when loading fails',async()=>{
 for(const fails of [false,true]){
  const root={isConnected:true,innerHTML:''};let complete;
  const context={URLSearchParams,Date,Map,setTimeout,clearTimeout,AbortSignal,location:{pathname:'/news-notes/',search:'?issue=1158&edition=mobile'},fetch:()=>new Promise(resolve=>{complete=resolve;}),document:{addEventListener(){},querySelector(){return root;}},window:{AuroSecurity:{request:async()=>({issues:[{issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'https://auroville.org/desktop.pdf',mobileUrl:'https://auroville.org/mobile.pdf'}]})}}};
  vm.runInNewContext(script,context);const task=context.window.AuroNewsletterSearch.bindReader();await new Promise(resolve=>setImmediate(resolve));assert.match(root.innerHTML,/Preparing your newsletter/);assert.ok(!root.innerHTML.includes('<iframe'));
  complete(fails?Response.json({error:'raw server error'},{status:503}):new Response(null,{headers:{'content-type':'application/pdf'}}));await task;
  assert.match(root.innerHTML,/href="https:\/\/auroville.org\/mobile.pdf"/);assert.equal(root.innerHTML.includes('<iframe'),!fails);
  if(fails){assert.match(root.innerHTML,/data-retry-reader/);assert.ok(!root.innerHTML.includes('raw server error'));}else assert.match(root.innerHTML,/edition=mobile#page=1/);
 }
});
test('News and Notes issues become newsletter rows with exact issue links and dates',()=>{
 const context={URLSearchParams,Date,Map,setTimeout,clearTimeout,location:{pathname:'/',search:''},document:{addEventListener(){}},window:{}};vm.runInNewContext(script,context);const [row]=context.window.AuroNewsletterSearch.feedRows([{issueNumber:1158,issueDate:'2026-11-19'}]);assert.equal(row.title,'News & Notes · Issue 1158');assert.equal(row.type,'Newsletter');assert.equal(row.url,'/news-notes/?issue=1158');assert.equal(row.date,'19 Nov 2026');
});
test('The newsletter card follows the latest saved issue and never retains an older mobile edition',()=>{
 const downloads=[{href:'old desktop',removeAttribute(){delete this.href;}},{href:'old mobile',removeAttribute(){delete this.href;}}],label={},read={},root={querySelector:selector=>selector==='.issue-label'?label:read,querySelectorAll:()=>downloads};
 const context={URLSearchParams,Date,Map,setTimeout,clearTimeout,encodeURIComponent,document:{addEventListener(){}},window:{}};vm.runInNewContext(script,context);
 const update=context.window.AuroNewsletterSearch.updateCard;
 update([{issueNumber:1158,issueDate:'2026-11-19',pdfUrl:'old'},{issueNumber:1159,issueDate:'2026-11-26',pdfUrl:'https://auroville.org/latest.pdf',mobileUrl:'https://auroville.org/mobile.pdf'}],root);
 assert.match(label.innerHTML,/ISSUE 1159/);assert.match(label.innerHTML,/26 November 2026/);assert.equal(read.href,'/news-notes/?issue=1159');assert.equal(downloads[0].href,'https://auroville.org/latest.pdf');assert.equal(downloads[1].href,'https://auroville.org/mobile.pdf');assert.equal(downloads[1].hidden,false);
 update([{issueNumber:1160,issueDate:'2026-12-03',pdfUrl:'https://auroville.org/newer.pdf'}],root);assert.equal(downloads[1].hidden,true);assert.equal(downloads[1].href,undefined);assert.equal(read.href,'/news-notes/?issue=1160');
});
