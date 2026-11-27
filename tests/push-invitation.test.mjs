import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function harness({path='/',connected=false,storage=new Map(),openDialog=false}={}){
 const calls=[],nodes=[],controls=new Map();let onEnabled;
 const document={querySelector(selector){if(selector.startsWith('meta'))return null;if(selector==='dialog[open]')return openDialog?{}:null;if(selector==='.push-welcome-dialog')return nodes.find(n=>n.open);return null;},createElement(){const node={isConnected:true,setAttribute(){},querySelector(selector){if(!controls.has(selector))controls.set(selector,{textContent:'',isConnected:true});return controls.get(selector);},addEventListener(name,fn){this[name+'Event']=fn;},showModal(){this.open=true;},close(){this.open=false;this.closeEvent?.();},remove(){this.removed=true;}};nodes.push(node);return node;},body:{append(){}}};
 const events=Object.fromEntries(['approval','comments','reactions','bulletins','news','events','applications','activity'].map(event=>[event,{email:event==='approval',push:false}]));
 const window={AuroSecurity:{async request(path,options){calls.push({path,options});if(path==='/api/push')return{devices:connected?[{endpoint:'device'}]:[]};if(path==='/api/notification-preferences')return{owner:false,preferences:{events}};}},AuroPush:{markup:()=>'<section data-push-device></section>',async bind(root,callback){onEnabled=callback;}}},context={window,document,location:{pathname:path},navigator:{serviceWorker:{getRegistration:async()=>connected?{pushManager:{getSubscription:async()=>({endpoint:'device'})}}:null}},sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
 vm.runInNewContext(fs.readFileSync('web/notifications.js','utf8'),context);return{calls,nodes,controls,events,storage,offer:window.AuroNotifications.offerAfterLogin,enable:()=>onEnabled()};
}
test('All approved roles get a login invitation; permission is never requested automatically and Not now dismisses it',async()=>{
 for(const role of ['User','Moderator','Admin']){const h=harness();await h.offer({authenticated:true,role});assert.equal(h.nodes.length,1);assert.equal(h.nodes[0].open,true);assert.equal(h.calls.length,1);assert.equal(h.calls[0].path,'/api/push');assert.equal(h.storage.get('auronet:push-invited'),'1');h.controls.get('[data-push-later]').onclick();assert.equal(h.nodes[0].open,false);assert.equal(h.nodes[0].removed,true);await h.offer({authenticated:true,role});assert.equal(h.nodes.length,1);}
});
test('Visitors, account pages, connected devices and another open dialog do not receive an invitation',async()=>{
 for(const options of [{session:{authenticated:false,role:'Visitor'}},{session:{authenticated:true,role:'Visitor'}},{path:'/sign-in/'},{path:'/notifications/'},{connected:true},{openDialog:true}]){const h=harness(options);await h.offer(options.session||{authenticated:true,role:'User'});assert.equal(h.nodes.length,0);}
});
test('Opting in saves safe member defaults without granting owner-wide alerts or changing email choices',async()=>{
 const h=harness();await h.offer({authenticated:true,role:'User'});await h.enable();const save=h.calls.find(c=>c.options?.method==='PUT');assert.ok(save);assert.equal(save.options.data.events.comments.push,true);assert.equal(save.options.data.events.reactions.push,true);assert.equal(save.options.data.events.bulletins.push,true);assert.equal(save.options.data.events.activity.push,false);assert.equal(save.options.data.events.applications.push,false);assert.equal(save.options.data.events.approval.email,true);assert.equal(h.controls.get('[data-push-later]').textContent,'Done');
});
test('A temporary notification service failure cannot block signed-in browsing',async()=>{const h=harness();h.calls.push=()=>{throw Error('Offline');};await h.offer({authenticated:true,role:'User'});assert.equal(h.nodes.length,0);});

test('Android asks permission only after Enable; iPhone browser shows the install guide first',async()=>{
 for(const ios of [false,true]){const controls=new Map(),root={isConnected:true,querySelector(selector){if(!controls.has(selector))controls.set(selector,{setAttribute(name){this[name]=true;}});return controls.get(selector);}},requests=[];let permissions=0,subscribed=0;
 const notification={permission:'default',async requestPermission(){permissions++;return this.permission='granted';}},registration={active:true,pushManager:{getSubscription:async()=>null,subscribe:async()=>{subscribed++;return{toJSON:()=>({endpoint:'https://fcm.googleapis.com/device'})};}}},window={isSecureContext:true,Notification:notification,PushManager:{},AuroSecurity:{request:async(path,options)=>{requests.push({path,options});return{devices:[],publicKey:Buffer.alloc(65).toString('base64url')};}}},context={window,document:{querySelector:()=>null},Notification:notification,navigator:{userAgent:ios?'iPhone Version/26 Safari/605':'Android Chrome/140',serviceWorker:{register:async()=>registration}},matchMedia:()=>({matches:false}),URL,Uint8Array,atob,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync('web/push-client.js','utf8'),context);await window.AuroPush.bind(root);assert.equal(permissions,0);
 if(ios){assert.match(controls.get('[data-push-state]').textContent,/Home Screen/);assert.equal(controls.get('[data-push-install]')['data-main-install'],true);assert.equal(requests.length,0);}else{await controls.get('[data-enable-push]').onclick();assert.equal(permissions,1);assert.equal(subscribed,1);assert.equal(controls.get('[data-enable-push]').textContent,'Notifications Enabled!');assert.equal(controls.get('[data-enable-push]').disabled,true);assert.ok(requests.some(r=>r.path==='/api/push/subscribe'));}
 }
});
