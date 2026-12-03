import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function harness({fail=false}={}){
 const timers=[],routes=[],calls=[],status={},classes=new Set(),button={textContent:'Publish',disabled:false,classList:{add:c=>classes.add(c)},setAttribute(){},removeAttribute(){}},elements=[];
 elements.startsAt={value:'2026-12-10T09:00'};elements.endsAt={value:''};elements.status={value:'Published',addEventListener(){}};
 const form={elements,isConnected:true,querySelector:()=>null,reportValidity(){}},root={isConnected:true},nodes={'#record-form':form,'#record-status':status,'#management-search':{value:''},'#management-record-list':{}};
 const context={URLSearchParams,window:{AuroSecurity:{ready:{then:()=>({catch(){}})},request:async(path,options)=>{calls.push(path);if(path==='/api/admin/events')return options?(fail?Promise.reject(Error('Publish failed')):{record:{id:'new-event'}}):{events:[]};return []; }},AuroEventAssistant:{markup:()=>'',bind:()=>({selected:async()=>null})},AuroNetNavigation:{go:path=>routes.push(path)},dispatchEvent(){}},$: (selector)=>selector==='button[type="submit"]'?button:nodes[selector],escapeHTML:String,normal:String,icon:()=>'',location:{search:'',hash:''},FormData:class{get(name){return {title:'Test event',status:'Published',startsAt:'2026-12-10T09:00',recurrence:'None'}[name]||'';}},Event:class{},setTimeout:(fn,delay)=>timers.push({fn,delay})};
 vm.runInNewContext(fs.readFileSync('web/management.js','utf8').replace('window.AuroManagement={','window.AuroManagement={recordsPage,'),context);
 return {context,root,form,button,status,classes,timers,routes,calls};
}
test('Publish shows green Published before closing, and cannot be submitted twice',async()=>{
 const h=harness();await h.context.window.AuroManagement.recordsPage(h.root,'events');
 await h.form.onsubmit({preventDefault(){},currentTarget:h.form});
 assert.equal(h.button.textContent,'Published');assert.equal(h.button.disabled,true);assert.ok(h.classes.has('is-saved'));assert.equal(h.status.textContent,'Published.');assert.deepEqual(h.routes,[]);assert.equal(h.timers[0].delay,650);
 await h.form.onsubmit({preventDefault(){},currentTarget:h.form});assert.equal(h.calls.filter(path=>path==='/api/admin/events').length,2);
 h.timers[0].fn();assert.deepEqual(h.routes,['/']);
});
test('Failed publishing keeps the editor and entered details available for retry',async()=>{
 const h=harness({fail:true});await h.context.window.AuroManagement.recordsPage(h.root,'events');await h.form.onsubmit({preventDefault(){},currentTarget:h.form});
 assert.equal(h.button.textContent,'Publish');assert.equal(h.button.disabled,false);assert.equal(h.status.textContent,'Publish failed');assert.equal(h.classes.size,0);assert.equal(h.timers.length,0);assert.deepEqual(h.routes,[]);
});
test('Success timeout does not redirect after the user has left the editor',async()=>{
 const h=harness();await h.context.window.AuroManagement.recordsPage(h.root,'events');await h.form.onsubmit({preventDefault(){},currentTarget:h.form});h.form.isConnected=false;h.timers[0].fn();assert.deepEqual(h.routes,[]);
});
