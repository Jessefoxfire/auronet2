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
 const root={isConnected:true,innerHTML:''};const context={URLSearchParams,Date,Map,setTimeout,clearTimeout,location:{pathname:'/news-notes/',search:'?issue=1157&page=8'},document:{addEventListener(){},querySelector(){return root;}},window:{AuroSecurity:{request:async()=>({issues:[{issueNumber:1158,issueDate:'2026-11-19'},{issueNumber:1157,issueDate:'2026-11-12'}]})}}};
 vm.runInNewContext(script,context);await context.window.AuroNewsletterSearch.bindReader();assert.match(root.innerHTML,/Issue 1157/);assert.match(root.innerHTML,/issue=1157&amp;edition=desktop#page=8/);assert.ok(!root.innerHTML.includes('issue=1158'));
});
