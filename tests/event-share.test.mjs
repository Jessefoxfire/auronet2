import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('event detail shares with or without edit access, without changing permissions',async()=>{
 const event={id:'NN-example',title:'Giving Nature a Voice',category:'Events',startsAt:'2026-12-17T12:30:00Z',links:[]};
 for(const canEdit of [false,true]){
  const root={isConnected:true,innerHTML:'',querySelector(key){return key==='[data-share-event]'?button:null;}},button={},heading={};
  const calls=[];
  const window={AuroSecurity:{ready:Promise.resolve({}),request:async()=>({events:[{...event,canEdit}]})},AuroEventStatus:{status:()=>({tone:'upcoming',label:'Today'})},AuroPostActions:{bindShare:(data,el)=>calls.push([data,el])}};
  vm.runInNewContext(readFileSync('web/management.js','utf8'),{window,escapeHTML:String,$:s=>s==='#events-app'?root:heading,location:{pathname:'/events/NN-example/'},document:{querySelectorAll:()=>[],querySelector:()=>null},icon:()=>''});
  await window.AuroManagement.bindEvents(event.id);
  assert.match(root.innerHTML,/data-share-event>Share event/);
  assert.equal(root.innerHTML.includes('Delete event'),canEdit);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0].kind,'event');
  assert.equal(calls[0][0].id,event.id);
  assert.equal(calls[0][1],button);
 }
});

test('event chooser shares only a canonical event link and title, with no preview mutation',async()=>{
 const nodes=new Map(),sent=[],copies=[];
 const dialog={setAttribute(){},addEventListener(){},showModal(){this.open=true;},querySelector(key){
  if(key==='[data-share-preview]'||key==='[data-whatsapp-app]')return null;
  if(!nodes.has(key))nodes.set(key,{setAttribute(){}});
  return nodes.get(key);
 },querySelectorAll(){return [];}};
 const window={location:{origin:'https://test.vercel.app'},AuroSharePreview:{bind(){throw Error('Unexpected preview mutation');}}};
 const navigator={clipboard:{writeText:async value=>copies.push(value)},share:async data=>sent.push(data)};
 vm.runInNewContext(readFileSync('web/post-actions.js','utf8'),{window,navigator,document:{createElement:()=>dialog,body:{append(){}}},URL});
 const event={kind:'event',id:'NN-example',title:'Giving Nature a Voice',phone:'private-field',description:'private-description'};
 const url='https://www.auronet2.com/events/NN-example/';
 window.AuroPostActions.openShare(event);
 assert.equal(dialog.open,true);
 assert.match(dialog.innerHTML,/Share event announcement/);
 assert.doesNotMatch(dialog.innerHTML,/data-mode|data-share-preview/);
 assert.equal(nodes.get('textarea').value,url);
 assert.equal(new URL(nodes.get('[data-whatsapp]').href).searchParams.get('text'),'Event announcement: '+event.title+'\n'+url);
 assert.equal(new URL(nodes.get('[data-telegram]').href).searchParams.get('url'),url);
 assert.equal(new URL(nodes.get('[data-telegram]').href).searchParams.get('text'),'Event announcement: '+event.title);
 await nodes.get('[data-copy]').onclick();
 await nodes.get('[data-share]').onclick();
 assert.equal(copies[0],url);
 assert.equal(sent[0].url,url);
 assert.equal(sent[0].title,'Event announcement: '+event.title);
});

