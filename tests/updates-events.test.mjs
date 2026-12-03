import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const now='2026-12-03T06:00:00Z';
function sidebar(events){
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return Date.parse(now);}}
 const element=()=>({children:[],classList:{add(){},toggle(){}},append(...nodes){this.children.push(...nodes);},setAttribute(name,value){this[name]=value;},replaceChildren(){this.children=[];},contains(){return false;},scrollTop:0});
 const tile=element(),heading={insertAdjacentElement(_,node){tile.latest=node;}};tile.querySelector=()=>heading;let reads=0;
 const context={Date:Clock,Intl,document:{querySelector:()=>tile,createElement:element,addEventListener(){}},window:{AuroSecurity:{ready:Promise.resolve(),request:async()=>{reads++;return {events};}},addEventListener(){}},setInterval(){}};
 vm.runInNewContext(fs.readFileSync('web/event-status.js','utf8'),context);vm.runInNewContext(fs.readFileSync('web/updates-events.js','utf8'),context);
 return {tile,get reads(){return reads;},get toggle(){return tile.children[1];},get rail(){return tile.children[0];}};
}
const ids=nodes=>Array.from(nodes.filter(n=>n.href),node=>node.href.split('/').filter(Boolean).at(-1));
const event=(id,startsAt,extra={})=>({id,startsAt,title:id,image:'/test.jpg',...extra});
test('Sidebar hides past dates in cards and previews, and toggles them without another request',async()=>{
 const events=[event('past','2026-11-27T18:30:00+05:30',{publishedAt:500}),event('afternoon','2026-12-06T16:00:00+05:30',{publishedAt:400}),event('evening','2026-12-06T20:00:00+05:30',{publishedAt:100}),event('same-time','2026-12-06T14:30:00Z',{addedAt:900}),event('today','2026-12-03T12:00:00+05:30',{publishedAt:1000})],s=sidebar(events);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.tile.latest.children[0].textContent,'By event date');assert.deepEqual(ids(s.tile.latest.children),['evening','same-time','afternoon']);assert.deepEqual(ids(s.rail.children),['evening','same-time','afternoon','today']);assert.equal(s.toggle.textContent,'Show past events');assert.equal(s.toggle['aria-expanded'],'false');
 s.toggle.onclick();assert.equal(s.toggle.textContent,'Hide past events');assert.equal(s.toggle['aria-expanded'],'true');assert.deepEqual(ids(s.rail.children),['evening','same-time','afternoon','today','past']);assert.ok(s.tile.latest.children.some(n=>n.textContent==='Past events'));assert.ok(ids(s.tile.latest.children).includes('past'));assert.equal(s.reads,1);
 s.toggle.onclick();assert.equal(s.toggle.textContent,'Show past events');assert.ok(!ids(s.rail.children).includes('past'));assert.ok(!ids(s.tile.latest.children).includes('past'));assert.equal(events[0].id,'past');
});
test('Sidebar keeps ongoing and recurring events visible while excluding finished events and invalid dates',async()=>{
 const s=sidebar([event('ongoing','2026-12-01T09:00:00+05:30',{endsAt:'2026-12-04T18:00:00+05:30'}),event('recurring','2026-11-01T09:00:00+05:30',{repeated:true}),event('finished-today','2026-12-03T08:00:00+05:30',{endsAt:'2026-12-03T09:00:00+05:30'}),event('yesterday','2026-12-02T19:00:00+05:30'),event('bad','invalid')]);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(ids(s.rail.children),['ongoing','recurring']);s.toggle.onclick();assert.deepEqual(ids(s.rail.children),['ongoing','recurring','finished-today','yesterday']);
});
test('Past-only sidebar offers a clear empty state and can reveal historical events',async()=>{
 const s=sidebar([event('past','2026-11-27T18:30:00+05:30')]);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(ids(s.rail.children),[]);assert.ok(s.tile.latest.children.some(n=>n.textContent==='No upcoming events.'));assert.equal(s.toggle.disabled,false);s.toggle.onclick();assert.deepEqual(ids(s.rail.children),['past']);
 const empty=sidebar([]);await new Promise(resolve=>setImmediate(resolve));assert.equal(empty.toggle.disabled,true);
});
