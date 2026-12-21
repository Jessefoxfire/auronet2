import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
class Element{
 constructor(tag='div'){this.tag=tag;this.children=[];const classes=new Set();this.classList={add:v=>classes.add(v),remove:v=>classes.delete(v),toggle(v,yes){yes?classes.add(v):classes.delete(v);}};}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}addEventListener(){}setAttribute(name,value){this[name]=value;}contains(){return false;}
 querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tag===tag?[c]:[]),...c.querySelectorAll(tag)]);}cloneNode(deep){const result=new Element(this.tag);for(const [k,v] of Object.entries(this))if(!['children','classList'].includes(k))result[k]=v;if(deep)result.children=this.children.map(c=>c.cloneNode(true));return result;}
}
test('Important thumbnails and safe post links scroll in the status bar while private and ordinary posts stay out',async()=>{
 const strip=new Element(),track=new Element(),pause=new Element(),bar=new Element(),fallback=new Element(),handlers={},intervals=[];strip.querySelector=s=>s==='.community-ticker-track'?track:pause;strip.closest=()=>bar;bar.querySelector=()=>fallback;
 const posts=[{id:'ordinary',title:'Ordinary announcement',visibility:'Public',status:'Published',priority:'Normal',updatedAt:9},{id:'first',title:'First announcement',visibility:'Public',status:'Published',priority:'Top story',updatedAt:2,image:'/post-media/first.jpg'},{id:'urgent',title:'Urgent update',visibility:'Public',status:'Published',priority:'Urgent',updatedAt:1,image:'/post-media/urgent.jpg'},{id:'private',title:'Private announcement',visibility:'Private',status:'Published',priority:'Top story',updatedAt:3,image:'/post-media/private.jpg'}];
 const context={document:{hidden:false,querySelector:()=>strip,createElement:tag=>new Element(tag),addEventListener(){}},window:{addEventListener:(name,fn)=>handlers[name]=fn,AuroSecurity:{ready:Promise.resolve(),request:async path=>path==='/api/news-banner'?{storyIds:null,version:0}:{posts}}},matchMedia:()=>({matches:false,addEventListener(){}}),setInterval(fn,ms){intervals.push({fn,ms});}};
 vm.runInNewContext(fs.readFileSync('web/community-bulletin.js','utf8'),context);await new Promise(resolve=>setImmediate(resolve));assert.equal(strip.hidden,false);assert.equal(fallback.hidden,true);assert.equal(track.children.length,2);const original=track.children[0],duplicate=track.children[1];assert.equal(original.children.length,2);assert.equal(original.children[0].href,'/posts/urgent/');assert.equal(original.children[0].children[1].src,'/post-media/urgent.jpg');assert.equal(original.children[1].children[1].src,'/post-media/first.jpg');assert.equal(duplicate['aria-hidden'],'true');assert.ok(duplicate.querySelectorAll('a').every(a=>a.tabIndex===-1));assert.equal(pause['aria-label'],'Pause important news');pause.onclick();assert.equal(pause['aria-label'],'Play important news');
 await handlers['auronet:content']({detail:{posts:[]}});assert.equal(strip.hidden,true);assert.equal(fallback.hidden,false);assert.equal(track.children.length,0);assert.ok(!fs.readFileSync('web/index.html','utf8').includes('class="container community-bulletin"'));
});

test('Banner selection can replace important stories with any published community story, then clear all',async()=>{
 const strip=new Element(),track=new Element(),pause=new Element(),bar=new Element(),fallback=new Element(),handlers={};strip.querySelector=s=>s==='.community-ticker-track'?track:pause;strip.closest=()=>bar;bar.querySelector=()=>fallback;
 const p=(id,priority='Normal',visibility='Public',status='Published')=>({id,title:id,priority,visibility,status,updatedAt:1});
 const posts=[p('ordinary'),p('important','Top story'),p('private','Top story','Private'),p('archived','Urgent','Public','Archived')];
 const config={storyIds:['ordinary','private','archived'],version:2};
 const context={document:{hidden:false,querySelector:()=>strip,createElement:tag=>new Element(tag),addEventListener(){}},window:{addEventListener:(name,fn)=>handlers[name]=fn,AuroSecurity:{ready:Promise.resolve(),request:async path=>path==='/api/news-banner'?config:{posts}}},matchMedia:()=>({matches:false,addEventListener(){}}),setInterval(){}};
 vm.runInNewContext(fs.readFileSync('web/community-bulletin.js','utf8'),context);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(track.children[0].children.length,1);
 assert.equal(track.children[0].children[0].href,'/posts/ordinary/');
 handlers['auronet:banner-selection']({detail:{storyIds:['important','ordinary'],version:3}});
 assert.equal(track.children[0].children[0].href,'/posts/important/');
 assert.equal(track.children[0].children[1].href,'/posts/ordinary/');
 handlers['auronet:banner-selection']({detail:{storyIds:[],version:4}});
 assert.equal(track.children.length,0);assert.equal(strip.hidden,true);assert.equal(fallback.hidden,false);
 await handlers['auronet:content']({detail:{posts}});
 assert.equal(strip.hidden,true,'clearing the banner does not restore priority-based stories');
});

test('An open banner expires a scheduled story at India midnight without another network request',async()=>{
 let now=Date.parse('2027-01-01T18:29:59.999Z');class Clock extends Date{static now(){return now;}}const strip=new Element(),track=new Element(),pause=new Element(),bar=new Element(),fallback=new Element(),handlers={},intervals=[];strip.querySelector=s=>s==='.community-ticker-track'?track:pause;strip.closest=()=>bar;bar.querySelector=()=>fallback;let reads=0;
 const posts=['expiring','keep'].map(id=>({id,title:id,visibility:'Public',status:'Published',priority:'Normal'})),config={storyIds:['expiring','keep'],expiresOn:{expiring:'2027-01-02'},version:1};
 const context={Date:Clock,document:{hidden:false,querySelector:()=>strip,createElement:tag=>new Element(tag),addEventListener(){}},window:{addEventListener:(name,fn)=>handlers[name]=fn,AuroSecurity:{ready:Promise.resolve(),request:async path=>{reads++;return path==='/api/news-banner'?config:{posts};}}},matchMedia:()=>({matches:false,addEventListener(){}}),setInterval(fn,ms){intervals.push({fn,ms});}};vm.runInNewContext(fs.readFileSync('web/community-bulletin.js','utf8'),context);await new Promise(setImmediate);assert.equal(track.children[0].children.length,2);const before=reads;now++;intervals.find(t=>t.ms===30000).fn();assert.equal(track.children[0].children.length,1);assert.equal(track.children[0].children[0].href,'/posts/keep/');assert.equal(reads,before);assert.equal(posts.length,2);
});

test('A disabled Important post stays off the ticker on failed loads, tab changes and stale responses',async()=>{
 const strip=new Element(),track=new Element(),pause=new Element(),bar=new Element(),fallback=new Element(),handlers={},intervals=[];
 strip.querySelector=s=>s==='.community-ticker-track'?track:pause;strip.closest=()=>bar;bar.querySelector=()=>fallback;
 const posts=[{id:'welcome',title:'Welcome New Members!',visibility:'Public',status:'Published',priority:'Top story'}];
 let selection=null,stored,resolveRead;
 const request=async path=>{
  if(path==='/api/content')return {posts};
  if(!selection)throw Error('Unavailable');
  return selection;
 };
 const context={document:{hidden:false,querySelector:()=>strip,createElement:tag=>new Element(tag),addEventListener:(name,fn)=>handlers[name]=fn},window:{addEventListener:(name,fn)=>handlers[name]=fn,localStorage:{setItem:(key,value)=>stored=[key,value]},AuroSecurity:{ready:Promise.resolve(),request}},matchMedia:()=>({matches:false,addEventListener(){}}),setInterval(fn,ms){intervals.push({fn,ms});}};
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 vm.runInNewContext(fs.readFileSync('web/community-bulletin.js','utf8'),context);await tick();
 assert.equal(strip.hidden,true,'a failed first read must not show priority posts');
 selection={storyIds:['welcome'],version:1};handlers.focus();await tick();assert.equal(strip.hidden,false);
 selection={storyIds:[],version:2};handlers.visibilitychange();await tick();assert.equal(strip.hidden,true);
 selection={storyIds:['welcome'],version:3};handlers.pageshow({persisted:true});await tick();assert.equal(strip.hidden,false);
 selection=new Promise(resolve=>resolveRead=resolve);handlers.focus();
 handlers['auronet:banner-selection']({detail:{storyIds:[],version:4}});
 assert.deepEqual(stored,['auronet:banner-version','4']);
 resolveRead({storyIds:['welcome'],version:3});await tick();assert.equal(strip.hidden,true);
 selection={storyIds:['welcome'],version:5};handlers.focus();await tick();assert.equal(strip.hidden,false);
 handlers.storage({key:'auronet:banner-version',newValue:'6'});await tick();
 assert.equal(strip.hidden,true,'a stale response cannot restore an item cleared in a different tab');
 selection={storyIds:[],version:6};intervals.find(i=>i.ms===60000).fn();await tick();
 await handlers['auronet:content']({detail:{posts}});assert.equal(track.children.length,0);
});
