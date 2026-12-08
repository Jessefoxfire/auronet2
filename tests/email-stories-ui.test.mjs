import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function harness(){
 const nodes=new Map(),calls=[];let queue={stories:[],accounts:['preview@example.test'],lastScan:null},sources=[],failure=false,wait;
 const node=selector=>{if(!nodes.has(selector))nodes.set(selector,{textContent:'',innerHTML:'',disabled:false,attributes:{},setAttribute(k,v){this.attributes[k]=v;}});return nodes.get(selector);};
 const filters=['Pending','Published','Dismissed'].map(value=>Object.assign(node(value),{dataset:{storyFilter:value}})),views=['website','newsletter'].map(value=>Object.assign(node(value),{dataset:{storyView:value}}));
 const root={isConnected:true,innerHTML:'',querySelector:node,querySelectorAll:selector=>selector==='[data-story-filter]'?filters:selector==='[data-story-view]'?views:[]};
 const window={AuroSecurity:{ready:Promise.resolve({isOwner:true}),async request(path){calls.push(path);if(wait)await wait;if(failure)throw Error('Connection interrupted.');return path==='/api/news-sources'?{sources}:queue;}}};
 vm.runInNewContext(fs.readFileSync('web/email-stories.js','utf8'),{window,Intl,Date,Map});
 return {root,calls,node,filters,bind:()=>window.AuroEmailStories.bind(root),setQueue(value){queue=value;},setSources(value){sources=value;},fail(value){failure=value;},hold(){let resolve;wait=new Promise(done=>resolve=done);return ()=>{wait=null;resolve();};}};
}
const story={id:'preview-story',status:'Pending',sourceName:'Preview source',title:'Community workshop',summary:'A preview story.',receivedAt:'2026-12-08T06:00:00Z',account:'preview@example.test',messageId:'123'};
test('Reload fetches current stories and sources, shows progress, blocks duplicate clicks and updates counts',async()=>{
 const h=harness();await h.bind();h.setQueue({stories:[story],accounts:['preview@example.test'],lastScan:null});h.setSources([{id:'new-source',name:'New publishing source'}]);const release=h.hold(),button=h.node('[data-reload-stories]'),first=button.onclick();
 assert.equal(button.disabled,true);assert.equal(button.textContent,'Reloading…');assert.equal(h.node('[data-email-story-list]').attributes['aria-busy'],'true');assert.equal(button.onclick(),first);assert.equal(h.calls.length,4);
 release();await first;assert.equal(button.disabled,false);assert.equal(button.textContent,'Reload stories');assert.match(h.node('[data-email-story-list]').innerHTML,/Community workshop/);assert.match(h.node('[data-email-story-list]').innerHTML,/New publishing source/);assert.equal(h.filters[0].textContent,'Pending · 1');assert.match(h.node('[data-queue-status]').textContent,/1 story ready for review/);
});
test('A failed initial load keeps Reload available and a retry recovers the story queue',async()=>{
 const h=harness();h.fail(true);await h.bind();const button=h.node('[data-reload-stories]');assert.equal(typeof button.onclick,'function');assert.equal(button.disabled,false);assert.match(h.node('[data-queue-status]').textContent,/Could not reload stories.*Connection interrupted/);
 h.fail(false);h.setQueue({stories:[story],accounts:['preview@example.test'],lastScan:null});await button.onclick();assert.match(h.node('[data-email-story-list]').innerHTML,/Community workshop/);assert.ok(!h.node('[data-queue-status]').textContent.includes('Could not'));
});
test('A failed refresh preserves existing drafts and the selected filter and can be retried',async()=>{
 const h=harness();h.setQueue({stories:[story],accounts:['preview@example.test'],lastScan:null});await h.bind();h.filters[0].onclick();const before=h.node('[data-email-story-list]').innerHTML;h.fail(true);await h.node('[data-reload-stories]').onclick();assert.equal(h.node('[data-email-story-list]').innerHTML,before);assert.equal(h.filters[0].attributes['aria-pressed'],'true');assert.equal(h.node('[data-email-story-list]').attributes['aria-busy'],'false');
 h.fail(false);await h.node('[data-reload-stories]').onclick();assert.match(h.node('[data-queue-status]').textContent,/Stories reloaded/);
});
