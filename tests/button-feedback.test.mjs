import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function fixture(initial='Copy link'){
 const timers=new Map(),attrs=new Map(),nodes=[],handlers={};let count=0;
 const button={tagName:'BUTTON',nodeType:1,textContent:initial,children:[],disabled:false,
  setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k)??null,removeAttribute:k=>attrs.delete(k),
  matches:()=>true,closest:()=>button};
 const body={querySelectorAll:()=>[button],append:element=>nodes.push(element)};
 const window={};let listener;
 const document={body,addEventListener:(event,fn)=>handlers[event]=fn,createElement:()=>({setAttribute:(k,v)=>attrs.set(k,v)})};
 runInNewContext(readFileSync('web/button-feedback.js','utf8'),{window,document,MutationObserver:class{constructor(fn){listener=fn;}observe(){}},
  setTimeout:(fn,delay)=>{timers.set(++count,{fn,delay});return count;},clearTimeout:id=>timers.delete(id)});
 const flush=()=>{for(const [id,timer] of [...timers]){timers.delete(id);timer.fn();}};
 return {button,attrs,nodes,handlers,flush,api:window.AuroButtonFeedback,paint:()=>listener([{target:button,type:'childList',addedNodes:[]}])};
}
test('Feedback changes the label and colour state only when the action reports that result, then resets',()=>{
 const {api,button,attrs,flush}=fixture();
 api.show(button,'pending','Copying…');assert.equal(button.textContent,'Copying…');assert.equal(attrs.get('aria-busy'),'true');
 api.show(button,'success','Copied!');assert.equal(button.textContent,'Copied!');assert.equal(attrs.get('data-button-feedback'),'success');assert.equal(attrs.has('aria-busy'),false);
 assert.match(readFileSync('web/button-feedback.css','utf8'),/background-color:#176a43/);
 flush();assert.equal(button.textContent,'Copy link');assert.equal(attrs.has('data-button-feedback'),false);
});
test('Errors, rapid replacement and changed labels do not get overwritten by an old reset',()=>{
 const {api,button,attrs,flush}=fixture();
 api.show(button,'error','Copy manually');assert.equal(attrs.get('data-button-feedback'),'error');
 api.show(button,'success','Copied!');button.textContent='Copy text';flush();assert.equal(button.textContent,'Copy text');
});
test('Existing confirmed labels and toggles keep their wording while receiving visible state',()=>{
 const {button,attrs,paint}=fixture('Save');
 button.textContent='Saving…';paint();assert.equal(attrs.get('data-button-label-state'),'pending');
 button.textContent='Saved!';paint();assert.equal(attrs.get('data-button-label-state'),'success');
 button.textContent='Edit';paint();assert.equal(attrs.has('data-button-label-state'),false);
});
test('WhatsApp reports a handoff, without cancelling the click or claiming somebody received a message',()=>{
 const {button,attrs,handlers,nodes,flush}=fixture('Share on WhatsApp');
 button.tagName='A';button.href='https://wa.me/?text=story';attrs.set('data-button-handoff','Opening WhatsApp…');
 handlers.click({button:0,target:button,preventDefault(){throw Error('Do not intercept the handoff');}});
 assert.equal(button.href,'https://wa.me/?text=story');
 assert.equal(button.textContent,'Opening WhatsApp…');assert.equal(nodes[0].textContent,'Opening WhatsApp…');assert.equal(attrs.get('data-button-feedback'),'handoff');
 flush();assert.equal(button.textContent,'Share on WhatsApp');assert.equal(attrs.has('data-button-pressed'),false);
});
