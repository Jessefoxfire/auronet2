import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function quoteHarness({mobile=true,reduced=false}={}){
 const timers=new Map(),windowEvents=new Map(),visibility=[];let nextId=0;
 function element(){const events=new Map(),classes=new Set(),attributes=new Map();return {events,dataset:{},inert:false,classList:{add(...values){values.forEach(v=>classes.add(v));},remove(...values){values.forEach(v=>classes.delete(v));},contains:v=>classes.has(v)},setAttribute(k,v){attributes.set(k,v);},removeAttribute(k){attributes.delete(k);},getAttribute:k=>attributes.get(k),append(){},addEventListener(k,f){events.set(k,f);},contains(){return false;}};}
 const card=element(),stage=element(),photo=element(),action=element(),replay=element(),visual=element();
 visual.dataset.view='quote';visual.querySelector=()=>photo;card.parentElement=stage;card.querySelector=()=>({textContent:'In progress lies true joy.'});replay.hidden=true;
 const mobileMedia={matches:mobile,events:new Map(),addEventListener(k,f){this.events.set(k,f);}},reducedMedia={matches:reduced,events:new Map(),addEventListener(k,f){this.events.set(k,f);}};
 const document={hidden:false,readyState:'complete',querySelector:s=>s==='.banner-quote blockquote'?card:s==='.quote-replay'?replay:visual,querySelectorAll:()=>[action],createElement:element,addEventListener(){}};
 const window={AuroSecurity:{request:()=>Promise.resolve({})},addEventListener(k,f){windowEvents.set(k,f);},dispatchEvent(e){if(e.type==='auronet:hero-photo-visibility')visibility.push(e.detail.visible);}};
 const context={document,window,Date,CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},matchMedia:q=>q.includes('reduced-motion')?reducedMedia:mobileMedia,setTimeout:(fn,ms)=>{timers.set(++nextId,{fn,ms});return nextId;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(fs.readFileSync('web/banner-quote.js','utf8'),context);
 return {card,stage,photo,action,replay,visual,mobileMedia,reducedMedia,visibility,timers,run(ms){const entry=[...timers.entries()].find(([,value])=>value.ms===ms);assert.ok(entry,'Expected timer: '+ms);timers.delete(entry[0]);entry[1].fn();},clickReplay(){replay.events.get('click')();}};
}

test('Mobile quote and photo appear sequentially on load and replay, with hidden photo controls disabled',()=>{
 const h=quoteHarness();
 assert.equal(h.visual.dataset.view,'quote');assert.equal(h.photo.inert,true);assert.equal(h.action.inert,true);assert.equal(h.card.inert,false);
 h.run(18000);assert.equal(h.stage.classList.contains('quote-leaving'),true);assert.equal(h.visual.dataset.view,'quote');assert.equal(h.photo.inert,true);
 h.run(600);assert.equal(h.stage.classList.contains('quote-hidden'),true);assert.equal(h.card.inert,true);assert.equal(h.visual.dataset.view,'photo');assert.equal(h.photo.inert,false);assert.equal(h.action.inert,false);assert.equal(h.replay.hidden,false);
 h.clickReplay();assert.equal(h.visual.dataset.view,'photo-leaving');assert.equal(h.photo.inert,true);assert.equal(h.card.inert,true);assert.equal(h.stage.classList.contains('quote-hidden'),true);
 h.run(600);assert.equal(h.visual.dataset.view,'quote');assert.equal(h.stage.classList.contains('quote-hidden'),false);assert.equal(h.card.inert,false);assert.equal(h.photo.inert,true);assert.equal(h.replay.hidden,true);
 assert.ok(h.visibility.includes(true));assert.equal(h.visibility.at(-1),false);
});

test('Reduced motion swaps immediately, and resizing during a replay cannot leave both views hidden',()=>{
 const reduced=quoteHarness({reduced:true});reduced.run(18000);assert.equal(reduced.visual.dataset.view,'photo');assert.equal(reduced.timers.size,0);reduced.clickReplay();assert.equal(reduced.visual.dataset.view,'quote');assert.equal(reduced.card.inert,false);
 const h=quoteHarness();h.run(18000);h.run(600);h.clickReplay();h.mobileMedia.matches=false;h.mobileMedia.events.get('change')();assert.equal(h.visual.dataset.view,'quote');assert.equal(h.card.inert,false);assert.equal(h.photo.inert,false);assert.ok(![...h.timers.values()].some(t=>t.ms===600));
});

test('Desktop keeps the photograph available during the quote and retains the smoky exit duration',()=>{
 const h=quoteHarness({mobile:false});assert.equal(h.photo.inert,false);assert.equal(h.action.inert,false);h.run(18000);assert.equal(h.photo.inert,false);h.run(1800);assert.equal(h.card.inert,true);h.clickReplay();assert.equal(h.card.inert,false);assert.equal(h.photo.inert,false);assert.equal(h.visual.dataset.view,'quote');
});
