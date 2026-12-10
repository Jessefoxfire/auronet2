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
 return {tile,get reads(){return reads;},get rail(){return tile.children[0];}};
}
const ids=nodes=>Array.from(nodes.filter(n=>n.href),node=>node.href.split('/').filter(Boolean).at(-1));
const event=(id,startsAt,extra={})=>({id,startsAt,title:id,image:'/test.jpg',...extra});
test('Sidebar shows the soonest upcoming events first in both cards and previews',async()=>{
 const events=[event('past','2026-11-27T18:30:00+05:30',{publishedAt:500}),event('afternoon','2026-12-06T16:00:00+05:30',{publishedAt:400}),event('evening','2026-12-06T20:00:00+05:30',{publishedAt:100}),event('same-time','2026-12-06T14:30:00Z',{addedAt:900}),event('today','2026-12-03T12:00:00+05:30',{publishedAt:1000})],s=sidebar(events);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.tile.latest.children[0].textContent,'Upcoming events');assert.deepEqual(ids(s.tile.latest.children),['today','afternoon','evening']);assert.deepEqual(ids(s.rail.children),['today','afternoon','evening','same-time']);
 assert.equal(s.tile.children.length,1);assert.equal(s.reads,1);assert.equal(events[0].id,'past');
});
test('Sidebar excludes starts earlier today, invalid dates and recurring listings with no future start',async()=>{
 const s=sidebar([event('ongoing','2026-12-01T09:00:00+05:30',{endsAt:'2026-12-04T18:00:00+05:30'}),event('recurring','2026-11-01T09:00:00+05:30',{repeated:true}),event('finished-today','2026-12-03T08:00:00+05:30',{endsAt:'2026-12-03T09:00:00+05:30'}),event('no-end','2026-12-03T08:00:00+05:30'),event('tomorrow','2026-12-04T08:00:00+05:30',{repeated:true}),event('bad','invalid')]);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(ids(s.rail.children),['tomorrow']);
});
test('Past-only sidebar offers a clear empty state and no past toggle',async()=>{
 const s=sidebar([event('past','2026-11-27T18:30:00+05:30')]);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(ids(s.rail.children),[]);assert.ok(s.tile.latest.children.some(n=>n.textContent==='No upcoming events.'));assert.equal(s.tile.children.length,1);
});
