import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness({session={authenticated:true,role:'User'},result={totalUsers:52,onlineUsers:3}}={}){
 const events={},windowEvents={},timers=[],calls=[],attributes={},nodes=new Map();let value=result,error=false;
 function node(selector){if(!nodes.has(selector))nodes.set(selector,{textContent:'—',dataset:{},offsetWidth:10,classList:{remove(){},add(){}},parentElement:{setAttribute(key,value){this[key]=value;}}});return nodes.get(selector);}
 const bar={hidden:true,setAttribute(key,value){attributes[key]=value;},removeAttribute(key){delete attributes[key];},querySelector:node},root={after(){}},document={hidden:false,querySelector:()=>root,createElement:()=>bar,addEventListener:(name,fn)=>events[name]=fn},window={AuroSecurity:{session,ready:Promise.resolve(session),async request(path,options){calls.push({path,options});if(error)throw Error('Disconnected');return value;}},addEventListener:(name,fn)=>windowEvents[name]=fn};
 vm.runInNewContext(fs.readFileSync('web/community-status.js','utf8'),{window,document,setInterval(fn,delay){const timer={fn,delay,active:true};timers.push(timer);return timer;},clearInterval(timer){if(timer)timer.active=false;}});return{bar,calls,events,windowEvents,timers,attributes,document,node,setResult(next){value=next;},setError(next){error=next;}};
}
test('The live dashboard paints real totals and online counts and uses a 30-second heartbeat',async()=>{
 const h=harness();await tick();assert.equal(h.bar.hidden,false);assert.equal(h.node('[data-user-total]').textContent,'52');assert.equal(h.node('[data-user-online]').textContent,'3');assert.equal(h.calls[0].path,'/api/community-presence');assert.equal(h.calls[0].options.method,'POST');assert.equal(h.timers[0].delay,30000);
 h.setResult({totalUsers:53,onlineUsers:4});h.timers[0].fn();await tick();assert.equal(h.node('[data-user-total]').textContent,'53');assert.equal(h.node('[data-user-online]').textContent,'4');assert.equal(h.node('[data-live-label]').textContent,'LIVE');assert.ok(!h.calls.some(c=>c.path==='/api/auth/activity'));
});
test('Hidden tabs stop their heartbeat and resume on return; sign-out hides the dashboard',async()=>{
 const h=harness();await tick();h.document.hidden=true;h.events.visibilitychange();assert.equal(h.timers[0].active,false);h.timers[0].fn();await tick();assert.equal(h.calls.length,1);h.document.hidden=false;h.events.visibilitychange();await tick();assert.equal(h.calls.length,2);h.windowEvents['auronet:session']({detail:{authenticated:false,role:'Visitor'}});assert.equal(h.bar.hidden,true);assert.ok(h.timers.every(t=>!t.active));
});
test('Failed or invalid updates show unavailable online data, then recover without showing a false zero',async()=>{
 const h=harness();await tick();h.setError(true);h.timers[0].fn();await tick();assert.equal(h.node('[data-user-online]').textContent,'—');assert.ok('data-stale' in h.attributes);assert.equal(h.node('[data-live-label]').textContent,'RECONNECTING');h.setError(false);h.setResult({totalUsers:52,onlineUsers:99});h.windowEvents.online();await tick();assert.equal(h.node('[data-user-online]').textContent,'—');h.setResult({totalUsers:52,onlineUsers:2});h.windowEvents.online();await tick();assert.equal(h.node('[data-user-online]').textContent,'2');assert.equal('data-stale' in h.attributes,false);
});
test('Signed-out visitors send no presence heartbeat',async()=>{const h=harness({session:{authenticated:false,role:'Visitor'}});await tick();assert.equal(h.bar.hidden,true);assert.equal(h.calls.length,0);assert.equal(h.timers.length,0);});
