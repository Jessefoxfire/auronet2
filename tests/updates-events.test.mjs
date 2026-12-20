import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const now='2026-12-03T06:00:00Z';
function sidebar(events){
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return Date.parse(now);}}
 const element=()=>({children:[],classList:{add(){},toggle(){}},append(...nodes){this.children.push(...nodes);},setAttribute(name,value){this[name]=value;},replaceChildren(){this.children=[];},contains(){return false;},querySelector(selector){return this.children.find(node=>'.'+node.className===selector)||null;},scrollTop:0});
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
test('Recurring programmes have a separate section, without resurfacing expired series or past one-offs',async()=>{
 const s=sidebar([event('ongoing','2026-12-01T09:00:00+05:30',{endsAt:'2026-12-04T18:00:00+05:30'}),event('recurring','2026-11-01T09:00:00+05:30',{repeated:true,schedule:'Sundays at 9 am'}),event('expired-series','2026-11-01T09:00:00+05:30',{repeated:true,endsAt:'2026-12-02T09:00:00+05:30'}),event('finished-today','2026-12-03T08:00:00+05:30',{endsAt:'2026-12-03T09:00:00+05:30'}),event('no-end','2026-12-03T08:00:00+05:30'),event('tomorrow','2026-12-04T08:00:00+05:30',{repeated:true}),event('upcoming','2026-12-06T08:00:00+05:30'),event('bad','invalid')]);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(ids(s.rail.children),['ongoing','upcoming','tomorrow','recurring']);
 const cards=s.tile.latest.children,split=cards.findIndex(n=>n.textContent==='Recurring events');
 assert.ok(split>0);
 assert.deepEqual(ids(cards.slice(0,split)),['ongoing','upcoming']);assert.match(cards.find(n=>n.href?.includes('/ongoing/')).children.at(-1).textContent,/Ongoing.*ends/);
 assert.deepEqual(ids(cards.slice(split+1)),['tomorrow','recurring']);
 assert.match(cards.at(-1).children.at(-1).textContent,/Sundays at 9 am/);
 assert.equal(s.rail.children.at(-1).children.at(-1).textContent,'Recurring');
});
test('More recurring events retains the remaining series without lengthening the collapsed card',async()=>{
 const s=sidebar(Array.from({length:5},(_,i)=>event('series-'+i,'2026-11-01T09:00:00+05:30',{repeated:true})));
 await new Promise(setImmediate);
 const cards=s.tile.latest.children,more=cards.at(-1);
 assert.deepEqual(ids(cards),['series-0','series-1','series-2']);
 assert.equal(more.children[0].textContent,'More recurring events (2)');
 assert.deepEqual(ids(more.children),['series-3','series-4']);
});
test('Past-only sidebar offers a clear empty state and no past toggle',async()=>{
 const s=sidebar([event('past','2026-11-27T18:30:00+05:30')]);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(ids(s.rail.children),[]);assert.ok(s.tile.latest.children.some(n=>n.textContent==='No upcoming events.'));assert.equal(s.tile.children.length,1);
});

 test('Later published events remain reachable by title beneath More upcoming events',async()=>{
  const s=sidebar([event('soon','2026-12-04T09:00:00+05:30'),event('second','2026-12-05T09:00:00+05:30'),event('third','2026-12-06T09:00:00+05:30'),event('new-event','2027-01-09T08:30:00+05:30',{title:'Love Yourself, Heal Your Life',addedAt:9999})]);await new Promise(setImmediate);const more=s.tile.latest.children.find(n=>n.className==='updates-upcoming-more');assert.equal(more.children[0].textContent,'More upcoming events (1)');assert.deepEqual(ids(more.children),['new-event']);assert.equal(more.children[1].children[1].textContent,'Love Yourself, Heal Your Life');assert.deepEqual(ids(s.rail.children),['soon','second','third','new-event']);
 });
