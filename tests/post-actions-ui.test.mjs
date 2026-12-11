import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.isConnected=true;this.textContent='';}
 setAttribute(k,v){this.attributes[k]=v;}
 append(...nodes){this.children.push(...nodes);nodes.forEach(n=>n.parent=this);}
 replaceChildren(...nodes){this.children=nodes;}
 querySelector(selector){if(this.map?.[selector])return this.map[selector];return this.children.find(c=>selector==='.'+c.className)||null;}
 querySelectorAll(selector){if(selector==='[data-mode]')return this.modes;return this.children.flatMap(c=>[...(selector==='.'+c.className?[c]:[]),...c.querySelectorAll(selector)]);}
 set innerHTML(value){this.html=value;if(this.tag==='dialog'){this.modes=[...value.matchAll(/data-mode="([^"]+)"/g)].map(([,mode])=>Object.assign(new Element('button'),{dataset:{mode}}));this.map=Object.fromEntries(['textarea','[role=status]','[data-copy]','[data-share-hint]','[data-share]','[data-close]','[data-whatsapp]','[data-telegram]','[data-telegram-app]',...(value.includes('data-whatsapp-app')?['[data-whatsapp-app]']:[]),...(value.includes('data-share-preview')?['[data-share-preview]']:[])].map(s=>[s,new Element('div')]));}}
 focus(){}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
 addEventListener(){}
 showModal(){this.open=true;}
 close(){this.open=false;}
}
function ui(){const elements=[],calls=[],shares=[],copies=[],state={counts:{'👍🏻':2,'👍🏿':1,'❤️':4},mine:'👍🏿'},post={id:'30ef1286-29f9-4a5f-84fd-e54c8861b5db',title:'A story',author:'Jesse',date:'23 Nov 2026',body:'The full post.'};const palette=new Element('div'),share=new Element('button'),group=new Element('div'),status=new Element('p'),root=new Element('section');root.map={'.post-share-button':share,'.post-reactions':group,'.post-reaction-status':status,'.post-skin-tones':palette};const context={window:{AuroSecurity:{request:async(path,options)=>{calls.push({path,options});if(options){state.mine=options.data.emoji;state.counts=state.mine?{[state.mine]:1}:{};}return state;}}},document:{addEventListener(){},removeEventListener(){},createElement(tag){const el=new Element(tag);elements.push(el);return el;},body:new Element('body')},navigator:{share:async data=>shares.push(data),clipboard:{writeText:async value=>copies.push(value)}}};vm.runInNewContext(fs.readFileSync('web/post-actions.js','utf8'),context);return {context,elements,calls,shares,copies,post,root,share,group,palette,status};}
test('External news shares use the community story URL and its own reaction endpoint without duplicating preloaded requests',async()=>{
 const h=ui();h.post.kind='external-news';await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});assert.equal(h.calls.length,0);h.group.children[1].children[0].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls[0].path,'/api/external-news/'+h.post.id+'/reactions');assert.equal(h.context.window.AuroPostActions.shareLink(h.post),'https://www.auronet2.com/news/'+h.post.id+'/');
});
test('Clicking either hand opens its six skin tones without a separate selector or zero badges',async()=>{const h=ui();await h.context.window.AuroPostActions.bind(h.post,h.root);const thumbs=h.group.children[0].children[0];assert.equal(thumbs.children[0].textContent,'👍🏿');assert.equal(thumbs.children[1].textContent,'3');assert.equal(h.group.children[3].children[0].children.length,1);assert.ok(!h.context.window.AuroPostActions.markup(h.post).includes('Skin tone for'));thumbs.onclick();assert.equal(h.calls.length,1);let picker=h.group.children.at(-1);assert.equal(picker.className,'post-tone-picker');assert.equal(picker.children.length,7);assert.deepEqual(picker.children.slice(0,6).map(b=>b.textContent),['👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿']);picker.children[3].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls[1].options.data.emoji,'👍🏽');h.group.children[2].children[0].onclick();picker=h.group.children.at(-1);assert.deepEqual(picker.children.map(b=>b.textContent),['🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿']);picker.children[1].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls[2].options.data.emoji,'🙏🏻');h.group.children[2].children[0].onclick();h.group.children.at(-1).children.at(-1).onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls[3].options.data.emoji,null);assert.equal(h.group.children[2].children[0].children.length,1);assert.equal(h.status.textContent,'Reaction removed.');});
test('Share dialog toggles link/text, copies the selected format and invokes the native share sheet',async()=>{const h=ui();await h.context.window.AuroPostActions.bind(h.post,h.root);h.share.onclick();const dialog=h.context.document.body.children[0],field=dialog.querySelector('textarea');assert.equal(dialog.open,true);assert.equal(new URL(dialog.querySelector('[data-whatsapp]').href).searchParams.get('text'),field.value);const telegramLink=new URL(dialog.querySelector('[data-telegram]').href);assert.equal(telegramLink.origin+telegramLink.pathname,'https://t.me/share/url');assert.equal(telegramLink.searchParams.get('url'),field.value);assert.equal(telegramLink.searchParams.get('text'),'');assert.match(field.value,/^https:\/\/www.auronet2.com\/posts\//);assert.match(dialog.querySelector('[data-share-hint]').textContent,/approved Auronet2 account/);await dialog.querySelector('[data-share]').onclick();assert.equal(h.shares[0].url,field.value);assert.equal(h.shares[0].text,undefined);dialog.modes[1].onclick();assert.ok(field.value.includes(h.post.body));assert.equal(new URL(dialog.querySelector('[data-whatsapp]').href).searchParams.get('text'),field.value);const telegramText=new URL(dialog.querySelector('[data-telegram]').href);assert.equal(telegramText.searchParams.get('url'),h.context.window.AuroPostActions.shareLink(h.post));assert.equal(telegramText.searchParams.get('text'),field.value);assert.ok(!telegramText.searchParams.get('text').includes('/posts/'));await dialog.querySelector('[data-copy]').onclick();assert.equal(h.copies[0],field.value);await dialog.querySelector('[data-share]').onclick();assert.equal(h.shares[1].text,field.value);assert.equal(h.shares[1].url,undefined);h.context.navigator.share=async()=>{throw Object.assign(Error('cancelled'),{name:'AbortError'});};dialog.querySelector('[role=status]').textContent='';await dialog.querySelector('[data-share]').onclick();assert.equal(dialog.querySelector('[role=status]').textContent,'');delete h.context.navigator.share;await dialog.querySelector('[data-share]').onclick();assert.equal(h.copies.length,2);assert.equal(h.calls.length,1);});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('The plus menu loads its emoji asset directly and saves the chosen angry reaction through the API',async()=>{
 const h=ui(),loads=[],groups=JSON.parse(fs.readFileSync('web/assets/reaction-options.json','utf8')),request=h.context.window.AuroSecurity.request;
 h.context.window.AuroSecurity.request=(path,options)=>{if(!path.startsWith('/api/'))throw Error('Invalid account request.');return request(path,options);};
 h.context.fetch=async(path,options)=>{loads.push({path,options});return {ok:true,json:async()=>groups};};
 await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});h.group.children.at(-1).onclick();await turn();
 assert.equal(loads.length,1);assert.equal(loads[0].path,'/assets/reaction-options.json');assert.equal(loads[0].options.credentials,'same-origin');assert.equal(loads[0].options.redirect,'error');assert.equal(h.calls.length,0);
 const picker=h.group.children.at(-1),grid=picker.children[1],angry=grid.children.find(button=>button.attributes['aria-label']==='Angry');assert.ok(angry);angry.onclick();await turn();
 assert.equal(h.calls[0].options.data.emoji,'😠');assert.equal(h.group.children[6].children[0].attributes['aria-pressed'],'true');assert.equal(h.status.textContent,'Reaction added.');
 h.group.children[6].children[0].onclick();await turn();assert.equal(h.calls[1].options.data.emoji,null);assert.equal(h.status.textContent,'Reaction removed.');
});
function pendingUi(){const h=ui(),pending=[],updates=[];h.context.window.AuroSecurity.request=(path,options)=>new Promise((resolve,reject)=>pending.push({path,options,resolve,reject}));h.context.window.updatePostActivity=(id,value)=>updates.push(value);return{...h,pending,updates};}
const reaction=(h,index)=>h.group.children[index].children[0];
test('A reaction selects and increments immediately while the request is still pending',async()=>{
 const h=pendingUi();await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{'❤️':4},mine:null});const work=reaction(h,1).onclick();
 assert.equal(h.pending.length,1);assert.equal(reaction(h,1).attributes['aria-pressed'],'true');assert.equal(reaction(h,1).children[1].textContent,'5');assert.equal(reaction(h,3).disabled,false);assert.equal(h.status.textContent,'Saving reaction…');assert.equal(h.updates.at(-1).reactionCount,5);
 h.pending[0].resolve({counts:{'❤️':6},mine:'❤️'});await work;assert.equal(reaction(h,1).children[1].textContent,'6');assert.equal(h.status.textContent,'Reaction added.');
});
test('Rapid changes save in order and keep the latest selection visible over older responses',async()=>{
 const h=pendingUi();await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{'❤️':4,'😊':2},mine:null});const work=reaction(h,1).onclick();reaction(h,3).onclick();reaction(h,4).onclick();assert.equal(h.pending.length,1);assert.equal(reaction(h,4).attributes['aria-pressed'],'true');assert.equal(reaction(h,1).children[1].textContent,'4');
 h.pending[0].resolve({counts:{'❤️':5,'😊':2},mine:'❤️'});await turn();assert.equal(h.pending.length,2);assert.equal(h.pending[1].options.data.emoji,'🎉');assert.equal(reaction(h,4).attributes['aria-pressed'],'true');assert.equal(reaction(h,1).children[1].textContent,'4');
 h.pending[1].resolve({counts:{'❤️':4,'😊':2,'🎉':1},mine:'🎉'});await work;assert.equal(h.status.textContent,'Reaction added.');assert.equal(h.updates.at(-1).reactionCount,7);
});
test('Failed saves restore confirmed counts and selection and allow another attempt',async()=>{
 const h=pendingUi();await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{'❤️':4,'😊':2},mine:'❤️'});const work=reaction(h,1).onclick();assert.equal(reaction(h,1).children[1].textContent,'3');h.pending[0].reject(Error('Offline'));await work;assert.equal(reaction(h,1).attributes['aria-pressed'],'true');assert.equal(reaction(h,1).children[1].textContent,'4');assert.match(h.status.textContent,/could not be saved.*Offline/);assert.equal(h.updates.at(-1).reactionCount,6);
 const retry=reaction(h,3).onclick();h.pending[1].resolve({counts:{'❤️':3,'😊':3},mine:'😊'});await retry;assert.equal(reaction(h,3).attributes['aria-pressed'],'true');
});
test('A newer choice is still saved after an older request fails',async()=>{
 const h=pendingUi();h.post.kind='external-news';await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});const work=reaction(h,1).onclick();reaction(h,3).onclick();h.pending[0].reject(Error('Temporary failure'));await turn();assert.equal(h.pending.length,2);assert.equal(reaction(h,3).attributes['aria-pressed'],'true');h.pending[1].resolve({counts:{'😊':1},mine:'😊'});await work;assert.equal(h.status.textContent,'Reaction added.');assert.equal(h.updates.length,0);
});
test('Comment reactions use their own endpoint and do not alter the parent post activity count',async()=>{
 const h=pendingUi();h.post.kind='comment';h.post.postId='301dd1bc-29f9-4a5f-84fd-e54c8861b5db';await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});const work=reaction(h,1).onclick();assert.match(h.pending[0].path,/\/posts\/301dd1bc-29f9-4a5f-84fd-e54c8861b5db\/comments\/30ef1286-29f9-4a5f-84fd-e54c8861b5db\/reactions$/);assert.ok(!h.context.window.AuroPostActions.markup(h.post).includes('post-share-button'));h.pending[0].resolve({counts:{'❤️':1},mine:'❤️'});await work;assert.equal(h.updates.length,0);
});

test('Copy story link uses the current Auronet origin for pasting into another story',async()=>{const h=ui(),copy=new Element('button');h.root.map['.post-copy-link']=copy;h.context.window.location={origin:'https://www.auronet2.com'};h.context.URL=URL;h.context.setTimeout=setTimeout;h.post.kind='external-news';await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});await copy.onclick();assert.equal(h.copies[0],'https://www.auronet2.com/news/'+h.post.id+'/');assert.match(h.status.textContent,/Paste it into another story/);assert.match(h.context.window.AuroPostActions.markup({...h.post,kind:'Article'}),/Copy story link/);});

test('Blocked clipboard writes still expose a selectable current-site story link',async()=>{const h=ui(),copy=new Element('button');h.root.map['.post-copy-link']=copy;h.context.window.location={origin:'https://www.auronet2.com'};h.context.URL=URL;h.context.setTimeout=setTimeout;h.context.navigator.clipboard.writeText=async()=>{throw Error('blocked');};await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});await copy.onclick();assert.equal(h.root.querySelector('.post-story-link').value,'https://www.auronet2.com/posts/'+h.post.id+'/');assert.match(h.status.textContent,/Copy the selected story link/);});

test('News, posts and listings share canonical Auronet2 links even when opened on the old Vercel host',async()=>{for(const kind of ['external-news','Article','marketplace']){const h=ui();h.context.window.location={origin:'https://auronet2-private.vercel.app'};h.post.kind=kind;await h.context.window.AuroPostActions.bind(h.post,h.root,{counts:{},mine:null});h.share.onclick();const dialog=h.context.document.body.children[0],link=dialog.querySelector('textarea').value;assert.equal(new URL(link).origin,'https://www.auronet2.com');assert.equal(new URL(dialog.querySelector('[data-whatsapp]').href).searchParams.get('text'),link);assert.equal(new URL(dialog.querySelector('[data-telegram]').href).searchParams.get('url'),link);await dialog.querySelector('[data-copy]').onclick();assert.equal(h.copies[0],link);await dialog.querySelector('[data-share]').onclick();assert.equal(h.shares[0].url,link);}});

test('The Share Marketplace action offers the member-only canonical link without listing text',async()=>{
 const h=ui(),actions=h.context.window.AuroPostActions,opener={isConnected:true,focus(){this.focused=true;}};
 const url='https://www.auronet2.com/buy-sell-donate/';
 actions.openShare({kind:'marketplace-page',title:'Private title',body:'Private description'},opener);
 const dialog=h.context.document.body.children[0],field=dialog.querySelector('textarea');
 assert.match(dialog.html,/Share Marketplace/);assert.equal(dialog.modes.length,0);
 assert.equal(field.value,url);assert.match(dialog.querySelector('[data-share-hint]').textContent,/approved AuroNet2 account/);
 assert.equal(new URL(dialog.querySelector('[data-whatsapp]').href).searchParams.get('text'),url);
 const telegram=new URL(dialog.querySelector('[data-telegram]').href);
 assert.equal(telegram.searchParams.get('url'),url);assert.equal(telegram.searchParams.get('text'),'');
 await dialog.querySelector('[data-copy]').onclick();assert.equal(h.copies[0],url);
 await dialog.querySelector('[data-share]').onclick();assert.equal(h.shares[0].url,url);assert.equal(h.shares[0].text,undefined);
});

test('The approved card choice changes all link-based share actions, but Text still uses the private destination',async()=>{
 for(const [kind,service] of [['Article','post'],['marketplace','listing']]){
  const h=ui();
  h.post.kind=kind;
  let state;
  h.context.window.AuroSharePreview={bind(container,options){assert.ok(container);state=options;return {destroy(){}};}};
  h.context.window.AuroPostActions.openShare(h.post);
  const dialog=h.context.document.body.children[0];
  assert.equal(state.kind,service);
  assert.equal(state.id,h.post.id);
  await dialog.querySelector('[data-copy]').onclick();
  assert.equal(h.copies[0],state.privateUrl);
  const approved='https://www.auronet2.com/share/preview/p-11111111-1111-4111-8111-111111111111-22222222-2222-4222-8222-222222222222/';
  state.onLink({url:approved,title:'A public headline',publicPreview:true});
  assert.equal(dialog.querySelector('textarea').value,approved);
  assert.equal(new URL(dialog.querySelector('[data-whatsapp]').href).searchParams.get('text'),approved);
  assert.equal(new URL(dialog.querySelector('[data-telegram]').href).searchParams.get('url'),approved);
  await dialog.querySelector('[data-share]').onclick();
  assert.equal(h.shares[0].url,approved);assert.equal(h.shares[0].title,'A public headline');
  dialog.modes[1].onclick();assert.equal(state.enabled(),false);
  assert.equal(new URL(dialog.querySelector('[data-telegram]').href).searchParams.get('url'),h.context.window.AuroPostActions.shareLink(h.post));
  await dialog.querySelector('[data-share]').onclick();assert.match(h.shares[1].text,/The full post/);
 }
});

test('A standalone post Share button opens the dialog and prevents navigation',()=>{
 const h=ui(),actions=h.context.window.AuroPostActions,button=new Element('button');
 actions.bindShare({...h.post,linkOnly:true},button);
 let prevented=false,stopped=false;
 button.onclick({preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
 assert.equal(prevented,true);assert.equal(stopped,true);
 assert.equal(h.context.document.body.children[0].open,true);
 assert.equal(h.context.document.body.children[0].querySelector('textarea').value,actions.shareLink(h.post)+'?card=1');
});

test('Copy and Share report a confirmed result, including copy fallback, without pretending to share on failure',async()=>{
 const h=ui(),states=[];
 h.context.window.AuroButtonFeedback={show:(button,state,label)=>states.push({button,state,label}),clear:(button)=>states.push({button,state:'clear'})};
 h.context.window.AuroPostActions.openShare(h.post);
 const dialog=h.context.document.body.children[0],copy=dialog.querySelector('[data-copy]'),share=dialog.querySelector('[data-share]');
 await copy.onclick();assert.equal(states.at(-1).label,'Copied!');assert.equal(states.at(-1).button,copy);
 await share.onclick();assert.equal(states.at(-1).label,'Shared!');assert.equal(states.at(-1).button,share);
 delete h.context.navigator.share;await share.onclick();assert.equal(states.at(-1).label,'Copied!');assert.equal(states.at(-1).button,share);
 h.context.navigator.clipboard.writeText=async()=>{throw Error('blocked');};
 await copy.onclick();assert.equal(states.at(-1).state,'error');assert.equal(states.at(-1).label,'Copy manually');
 assert.match(dialog.html,/data-button-handoff="Opening WhatsApp…"/);
});

test('A community post has a native WhatsApp action and a separate browser fallback with the approved preview URL',()=>{
 const h=ui();let onLink;
 h.context.window.AuroSharePreview={bind(_element,options){onLink=options.onLink;}};
 h.context.window.AuroPostActions.openShare(h.post);
 const dialog=h.context.document.body.children[0];
 const publicUrl='https://www.auronet2.com/share/post/'+h.post.id+'/?v=2';
 onLink({url:publicUrl,title:'Story headline'});
 const app=new URL(dialog.querySelector('[data-whatsapp-app]').href);
 assert.equal(app.protocol,'whatsapp:');assert.equal(app.host,'send');
 assert.equal(app.searchParams.get('text'),publicUrl);assert.equal(app.searchParams.has('phone'),false);
 const browser=new URL(dialog.querySelector('[data-whatsapp]').href);
 assert.equal(browser.host,'wa.me');assert.equal(browser.searchParams.get('text'),publicUrl);
 const [anchor]=dialog.html.match(/<a [^>]*data-whatsapp-app[^>]*>/);
 assert.doesNotMatch(anchor,/target="_blank"/);
});
test('Telegram opens the installed app directly with the current share card or chosen text',()=>{
 const h=ui();
 const card='https://www.auronet2.com/share/post/'+h.post.id+'/?v=2';
 h.context.window.AuroSharePreview={bind(_node,{onLink}){onLink({url:card,title:'A story'});return {destroy(){}};}};
 h.context.window.AuroPostActions.openShare(h.post,h.share);
 const dialog=h.context.document.body.children[0];
 const nativeTag=dialog.html.match(/<a [^>]*data-telegram-app[^>]*>Open Telegram app<\/a>/)?.[0];
 assert.ok(nativeTag);assert.doesNotMatch(nativeTag,/target=/);
 const app=()=>new URL(dialog.querySelector('[data-telegram-app]').href);
 assert.equal(app().protocol,'tg:');assert.equal(app().hostname,'msg_url');
 assert.equal(app().searchParams.get('url'),card);assert.equal(app().searchParams.get('text'),'');
 assert.equal(new URL(dialog.querySelector('[data-telegram]').href).searchParams.get('url'),card);
 dialog.modes[1].onclick();
 assert.equal(app().searchParams.get('url'),h.context.window.AuroPostActions.shareLink(h.post));
 assert.equal(app().searchParams.get('text'),dialog.querySelector('textarea').value);
});
