import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function ui(){
 const node=()=>({attributes:new Set(),textContent:'',options:[{}],toggleAttribute(key,on){on?this.attributes.add(key):this.attributes.delete(key);},querySelector(){return node();},removeAttribute(){},addEventListener(){}});
 const nodes=new Map(),calls=[],homes=[],timers=[],listeners={};
 const root={isConnected:true,querySelector(key){if(!nodes.has(key))nodes.set(key,node());return nodes.get(key);}};
 const form=root.querySelector('form');
 form.elements=Object.fromEntries(['title','body','type','link','sourceId','groupId','target'].map(k=>[k,{value:'',options:[{}]}]));
 form.addEventListener=(key,cb)=>listeners[key]=cb;
 let accept,reject;
 const response=new Promise((yes,no)=>{accept=yes;reject=no;});
 const window={AuroNetNavigation:{go:href=>homes.push(href)},AuroSecurity:{request:(path,options)=>{calls.push({path,options});return response;}},AuroPostEditor:{bindClipboard(){}},refreshManagedContent:async()=>{},addEventListener(){}};
 const location={href:'https://example.test/admin/paste-publish/?type=News'};
 const context={window,location,URL,crypto,document:{createElement:()=>node()},setTimeout:(fn,delay)=>timers.push({fn,delay})};
 runInNewContext(readFileSync('web/single-import.js','utf8'),context);
 const publish=root.querySelector('[data-publish-item]'),status=root.querySelector('[data-single-status]');status.append=()=>{};
 window.AuroSingleImport.bind(root,{sources:[{id:'source',name:'AuroNet2'}],groups:[]});
 Object.entries({title:'Test story',body:'Draft to keep',type:'News',sourceId:'source'}).forEach(([key,value])=>form.elements[key].value=value);
 listeners.input();
 return {publish,status,form,calls,homes,timers,accept,reject,location,root};
}
test('Single post stays on the form until success, then displays a full-opacity green Published! state and goes home once',async()=>{
 const h=ui(),work=h.publish.onclick();
 assert.equal(h.publish.textContent,'Working…');assert.equal(h.timers.length,0);assert.equal(h.publish.disabled,true);
 await h.publish.onclick();assert.equal(h.calls.length,1);
 h.accept({published:[{url:'/posts/safe-fixture/'}]});await work;
 assert.equal(h.publish.textContent,'Published!');assert.equal(h.publish.disabled,true);assert.ok(h.publish.attributes.has('data-publish-confirmed'));
 assert.match(readFileSync('web/story-import.css','utf8'),/\[data-publish-confirmed\]:disabled\{background:#176a43;[^}]*opacity:1/);
 assert.equal(h.timers[0].delay,1400);assert.deepEqual(h.homes,[]);h.timers[0].fn();assert.deepEqual(h.homes,['/']);
});
test('Failed publishing keeps the draft and does not show success or leave the page',async()=>{
 const h=ui(),work=h.publish.onclick();h.reject(new Error('offline'));await work;
 assert.match(h.status.textContent,/offline/);assert.match(h.publish.textContent,/Retry/);assert.ok(!h.publish.attributes.has('data-publish-confirmed'));
 assert.equal(h.form.elements.body.value,'Draft to keep');assert.equal(h.timers.length,0);
});
test('A finished publish does not interrupt navigation the user started',async()=>{
 const h=ui(),work=h.publish.onclick();h.accept({published:[{url:'/posts/fixture/'}]});await work;
 h.location.href='https://example.test/directory/';h.timers[0].fn();assert.deepEqual(h.homes,[]);
});
