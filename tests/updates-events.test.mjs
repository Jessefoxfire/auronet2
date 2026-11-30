import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Events sidebar shows the latest event dates first regardless of publication date',async()=>{
 const events=[
  {id:'past',startsAt:'2026-11-27T18:30:00+05:30',publishedAt:500},
  {id:'afternoon',startsAt:'2026-12-06T16:00:00+05:30',publishedAt:400},
  {id:'evening',startsAt:'2026-12-06T20:00:00+05:30',publishedAt:100},
  {id:'same-time',startsAt:'2026-12-06T14:30:00Z',addedAt:900},
  {id:'today',startsAt:'2026-11-30T12:00:00+05:30',publishedAt:1000},
 ].map(event=>({...event,title:event.id,image:'/test.jpg'}));
 const element=()=>({children:[],classList:{add(){},toggle(){}},append(...nodes){this.children.push(...nodes);},setAttribute(name,value){this[name]=value;},replaceChildren(){this.children=[];},contains(){return false;},scrollTop:0});
 const tile=element(),heading={insertAdjacentElement(_,node){tile.latest=node;}};tile.querySelector=()=>heading;
 const context={Date,Intl,document:{querySelector:()=>tile,createElement:element,addEventListener(){}},window:{AuroSecurity:{ready:Promise.resolve(),request:async()=>({events})},AuroEventStatus:{relativeWhen:event=>event.startsAt},addEventListener(){}},setInterval(){}};
 vm.runInNewContext(fs.readFileSync('web/updates-events.js','utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));
 const ids=nodes=>Array.from(nodes,node=>node.href.split('/').filter(Boolean).at(-1));
 assert.equal(tile.latest.children[0].textContent,'By event date');
 assert.deepEqual(ids(tile.latest.children.slice(1)),['evening','same-time','afternoon']);
 assert.deepEqual(ids(tile.children[0].children),['evening','same-time','afternoon','today','past']);
 assert.equal(events[0].id,'past');
});
