import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const id='1796880000000-22222222-2222-4222-8222-222222222222';
const topic='11111111-1111-4111-8111-111111111111';
const needsSubmit={preventDefault(){}};
const flush=()=>new Promise(setImmediate);
const editButton=x=>x.historyFormat.children[0].children.find(node=>node.textContent==='Edit');
const shareButton=x=>x.format.children[0].children.find(node=>node.textContent==='Share');
function ui(){
 class El{
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.value='';this.textContent='';this.isConnected=true;this.nodeType=tag==='#text'?3:1;this.tagName=tag.toUpperCase();const styles=new Set();this.classList={add:name=>styles.add(name),remove:name=>styles.delete(name),toggle:(name,on)=>on?styles.add(name):styles.delete(name),contains:name=>styles.has(name)};}
  get textContent(){return this.children.length?this.children.map(child=>child.textContent).join(''):this._text||'';}
  set textContent(value){this.children=[];this._text=String(value);}
  get childNodes(){
   if(this.nodeType===3||this.children.length||!this._text)return this.children;
   const node=new El('#text');node.textContent=this._text;return [node];
  }
  setAttribute(key,value){this.attrs[key]=value;}
  getAttribute(key){return key==='src'?this.src:this.attrs[key];}
  removeAttribute(key){if(key==='src')delete this.src;else delete this.attrs[key];}
  querySelector(tag){return this.children.find(node=>node.tag===tag||(tag.startsWith('.')&&node.className?.split(' ').includes(tag.slice(1))));}
  contains(candidate){return this===candidate||this.children.some(child=>child.contains(candidate));}
  click(){this.clicked=true;}
  get lastChild(){return this.children.at(-1);}
  insertAdjacentHTML(position,html){assert.equal(position,'beforeend');this.insertedMarkup=html;}
  setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
  setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.setSelectionRange(start+text.length,start+text.length);}
  dispatchEvent(event){this.lastEvent=event;this['on'+event.type]?.(event);}
  append(...kids){for(const node of kids){node.parent=this;this.children.push(node);}}
  replaceChildren(...kids){this.children=[];this._text='';this.append(...kids);}
  insertBefore(node,before){if(node.parent)node.remove();node.parent=this;node.isConnected=true;const i=this.children.indexOf(before);if(i<0)this.children.push(node);else this.children.splice(i,0,node);}
  remove(){this.isConnected=false;if(this.parent){const i=this.parent.children.indexOf(this);if(i!==-1)this.parent.children.splice(i,1);this.parent=null;}}
  focus(){this.focused=true;}
  scrollIntoView(){this.scrolled=true;}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners?.close?.();}
  addEventListener(type,cb){this.listeners??={};this.listeners[type]=cb;}
  get firstElementChild(){return this.children[0]||null;}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
 }
 const e=tag=>new El(tag),list=e('ol'),status=e('p'),form=e('form'),field=e('textarea'),send=e('button'),count=e('span'),format=e('div'),feedback=e('div'),historyFormat=e('div'),refresh=e('button'),filters=e('div'),topicTitle=e('h2'),empty=e('div'),startChat=e('button'),create=e('button'),topicForm=e('form'),topicInput=e('input'),topicSubmit=e('button'),cancel=e('button');
 const root=e('section'),page=e('main'),document={hidden:false,createElement:e,createTextNode(text){const el=e('#text');el.textContent=text;return el;},querySelector:qs=>document.body.children.find(node=>node.className?.split(' ').includes(qs.slice(1))),body:e('body')};
 const nodes={'.chatroom-messages':list,'.chatroom-status':status,'.chatroom-compose':form,'.chatroom-refresh':refresh,'[data-chatroom-topic-filters]':filters,'#chatroom-active-topic':topicTitle,'[data-chatroom-empty]':empty,'[data-chatroom-start]':startChat,'.chatroom-create-topic':create,'.chatroom-topic-form':topicForm,'[data-chat-history-format]':historyFormat};
 const topicModes=e('div'),newMode=e('button'),editMode=e('button'),topicActionLabel=e('span'),topicNotice=e('p'),topicCount=e('span');
 nodes['[data-topic-status]']=topicNotice;
 create.querySelector=key=>key==='[data-topic-action-label]'?topicActionLabel:null;
 for(const [key,tag] of Object.entries({'chat-photo-file':'input','chat-photo-pick':'button','chat-photo-remove':'button','chat-photo-preview':'div','chatroom-topic-media':'div','topic-header':'header','topic-cover':'img','cover-controls':'div','cover-file':'input','cover-pick':'button','cover-preview':'div','cover-save':'button','cover-cancel':'button','cover-status':'p'}))nodes['[data-'+key+']']=e(tag);
 nodes['[data-chat-photo-pick]'].append(e('#text'));
 nodes['[data-chat-photo-preview]'].append(e('img'));nodes['[data-cover-preview]'].append(e('img'));
 root.querySelector=selector=>nodes[selector];root.closest=()=>page;
 form.querySelector=key=>key==='textarea'?field:key==='[data-chatroom-count]'?count:key==='[data-chat-format]'?format:key==='[data-chat-format-feedback]'?feedback:key==='button[type="submit"]'?send:null;
 topicForm.querySelector=key=>({'input':topicInput,'[type=submit]':topicSubmit,'[data-cancel-topic]':cancel,'[data-topic-modes]':topicModes,'[data-topic-new]':newMode,'[data-topic-edit]':editMode,'[data-topic-count]':topicCount}[key]);
 topicForm.hidden=true;
 const calls=[],moves=[],emoji=[],dispatch=[];
 const realEditor={window:{},Event};
 runInNewContext(readFileSync('web/post-editor.js','utf8'),realEditor);
 const location={pathname:'/chatroom/',search:''};
 const item={id,author:'Private Name',at:1796880000000,text:'Do not share this text',mine:true,canRemove:true,reactions:{counts:{},mine:null}};
 let created=false;
 const window={location,history:{pushState(_a,_b,path){moves.push(path);location.search=new URL(path,'https://www.auronet2.com').search;}},
  AuroMarketplace:{async preparePhoto(){return {blob:new Blob(['photo'],{type:'image/jpeg'})};}},
  AuroPostEditor:{...realEditor.window.AuroPostEditor,bindEmoji:(...args)=>emoji.push(args)},
  AuroPostActions:{markup:()=>'<section class="post-actions"></section>',bind(post){dispatch.push(post);return ()=>{};}},
  AuroSecurity:{async request(path,opts){
   calls.push({path,opts});
   if(path.endsWith('/topics')){if(opts?.method==='POST'){created=true;return {topic:{id:topic,title:opts.data.title}};}return {topics:created?[{id:topic,title:'Garden club'}]:[]};}
   if(opts?.method==='PUT')return {message:{...item,text:opts.data.text,editedAt:1796880100000}};
   if(opts?.method==='POST')return {message:{...item,text:opts.data.text}};
   return {messages:path.includes('topic=')?[item]:[]};
  }}};
 const navigator={async share(data){navigator.sent=data;}};
 class FileReader{readAsDataURL(){this.result='data:image/jpeg;base64,cGhvdG8=';this.onload();}}
 const runtime={window,document,navigator,Intl,Date,Event,URL,URLSearchParams,FormData,FileReader,setTimeout(){}};
 runInNewContext(readFileSync('web/chatroom.js','utf8'),runtime);
 return {window,document,navigator,root,list,status,form,field,send,count,format,feedback,historyFormat,filters,topicTitle,empty,startChat,create,topicForm,topicInput,topicModes,newMode,editMode,topicActionLabel,topicNotice,topicSubmit,topicCount,cancel,calls,moves,emoji,dispatch,nodes,item};
}

test('Create Topic opens a separate conversation and its composer sends to that topic',async()=>{
 const x=ui();
 assert.match(x.window.AuroChatroom.markup(),/Create Topic[\s\S]*aria-label="Add emoji"[\s\S]*<span>Add emoji<\/span>/);
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(x.filters.children[0].textContent,'General');
 assert.equal(x.emoji[0][1],x.field);
 x.field.value='Draft for General';
 x.create.onclick();assert.equal(x.topicForm.hidden,false);
 x.topicInput.value='Garden club';
 await x.topicForm.onsubmit(needsSubmit);await flush();
 assert.equal(x.filters.children[1].attrs['aria-pressed'],'true');assert.equal(x.topicTitle.textContent,'Garden club');assert.equal(x.field.value,'');
 assert.equal(x.moves[0],'/chatroom/?topic='+topic);
 const createCall=x.calls.find(call=>call.opts?.method==='POST');
 assert.equal(createCall.path,'/api/chatroom/topics');assert.equal(createCall.opts.data.title,'Garden club');
 x.field.value='Topic only';await x.form.onsubmit(needsSubmit);
 const send=x.calls.at(-1);assert.equal(send.opts.data.topic,topic);assert.equal(send.opts.data.text,'Topic only');
 assert.equal(x.dispatch[0].kind,'chatroom');assert.equal(x.dispatch[0].topic,topic);
 x.filters.children[0].onclick();await flush();
 assert.equal(x.field.value,'Draft for General');
});

test('A message can be edited in place and Share passes a member-only link, not the text',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 const row=x.list.children[0],actions=row.children[2],share=shareButton(x),edit=editButton(x);
 assert.equal(share.textContent,'Share');assert.equal(edit.textContent,'Edit');assert.deepEqual(actions.children.map(n=>n.textContent),['Delete']);
 share.onclick();
 const dialog=x.document.body.children[0],controls=dialog.children[3];await controls.children[1].onclick();
 assert.equal(x.navigator.sent.url,'https://www.auronet2.com/chatroom/?topic='+topic+'&message='+id);
 assert.equal(x.navigator.sent.text,undefined);assert.doesNotMatch(JSON.stringify(x.navigator.sent),/Private Name|Do not share/);
 edit.onclick();
 const body=row.querySelector('.chatroom-message-text'),form=row.querySelector('.chatroom-edit');
 assert.equal(body.contentEditable,'true');assert.equal(form.querySelector('textarea'),undefined);body.textContent='Corrected';
 await form.onsubmit(needsSubmit);
 const save=x.calls.at(-1);assert.equal(save.path,'/api/chatroom/'+id+'?topic='+topic);assert.equal(save.opts.method,'PUT');
 assert.equal(save.opts.data.editedAt,0);assert.equal(row.children[1].textContent,'Corrected');
});

test('The PTDC Chatroom Share button uses the exact topic URL verified in WhatsApp',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 const request=x.window.AuroSecurity.request;
 x.window.AuroSecurity.request=(path,options)=>path==='/api/chatroom/topics'?Promise.resolve({topics:[{id:topic,title:'The PTDC Maze – How to keep track when prices are listed nowhere'}]}):request(path,options);
 x.window.AuroChatroom.bind(x.root);await flush();
 shareButton(x).onclick();
 const dialog=x.document.body.children[0];
 assert.match(dialog.children[1].textContent,/Only members can read the discussion/);
 await dialog.children[3].children[1].onclick();
 assert.equal(x.navigator.sent.url,'https://www.auronet2.com/chatroom/?topic=ptdc-maze&card=1');
 assert.equal(x.navigator.sent.text,undefined);
});

test('A named topic Share dialog connects preview choice to the copied link',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 let options,closed=false;
 x.window.AuroSharePreview={bind(_container,props){options=props;return {destroy(){closed=true;}};}};
 x.window.AuroChatroom.bind(x.root);await flush();
 shareButton(x).onclick();
 assert.equal(options.kind,'topic');assert.equal(options.id,topic);
 assert.equal(options.privateUrl,'https://www.auronet2.com/chatroom/?topic='+topic+'&message='+id);
 const previewUrl='https://www.auronet2.com/share/preview/t-'+topic+'-'+topic+'/';
 options.onLink({url:previewUrl,publicPreview:true,title:'Garden club'});
 const dlg=x.document.body.children[0],actions=dlg.querySelector('.post-share-actions');
 await actions.children[1].onclick();assert.equal(x.navigator.sent.url,previewUrl);
 options.onLink({url:options.privateUrl,publicPreview:false});
 await actions.children[1].onclick();assert.equal(x.navigator.sent.url,options.privateUrl);
 dlg.close();assert.equal(closed,true);
});

test('Sharing a renamed PTDC topic gives the new headline a fresh card URL',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 let title='The PTDC Maze – Can we see prices before checkout?',seen=[];
 const request=x.window.AuroSecurity.request;
 x.window.AuroSecurity.request=(path,options)=>path==='/api/chatroom/topics'?Promise.resolve({topics:[{id:topic,title,aliases:['ptdc-maze','ptdc-maze-how-to-keep-track-when-prices-are-listed-nowhere']}]}):request(path,options);
 x.window.AuroSharePreview={bind(_container,props){seen.push(props.approved);return {destroy(){}};}};
 x.window.AuroChatroom.bind(x.root);await flush();
 shareButton(x).onclick();
 assert.equal(seen[0].title,title);
 assert.match(seen[0].url,/^https:\/\/www\.auronet2\.com\/chatroom\/\?topic=ptdc-maze&card=1&v=[a-f0-9]{8}$/);
 x.document.body.children[0].close();
 title='The PTDC Maze – Prices and balances';
 x.root.querySelector('.chatroom-refresh').onclick();await flush();shareButton(x).onclick();
 assert.equal(seen[1].title,title);assert.notEqual(seen[1].url,seen[0].url);
 assert.equal(seen[1].imageUrl,seen[0].imageUrl);
});

test('Topic title gives up to 160 characters and preserves what was typed beyond the limit',async()=>{
 const x=ui();
 x.window.AuroChatroom.bind(x.root);await flush();
 x.create.onclick();
 assert.match(x.window.AuroChatroom.markup(),/autocomplete="off" aria-describedby="chatroom-topic-count"/);
 assert.equal(x.topicCount.textContent,'0 / 160 characters');
 x.topicInput.value='a'.repeat(161);x.topicInput.oninput();
 assert.equal(x.topicCount.textContent,'1 over the 160-character limit');assert.equal(x.topicSubmit.disabled,true);
 await x.topicForm.onsubmit(needsSubmit);
 assert.equal(x.topicInput.value.length,161);assert.equal(x.calls.some(call=>call.opts?.method==='POST'),false);
 x.topicInput.value='a'.repeat(120);x.topicInput.oninput();
 assert.equal(x.topicSubmit.disabled,false);assert.equal(x.topicCount.textContent,'120 / 160 characters');
 await x.topicForm.onsubmit(needsSubmit);
 assert.equal(x.calls.find(call=>call.opts?.method==='POST').opts.data.title.length,120);
});

test('Only valid chatroom links are retained through member sign-in',()=>{
 const {window}=ui(),location={search:''};
 runInNewContext(readFileSync('web/account.js','utf8'),{window,location,URLSearchParams});
 for(const target of ['/chatroom/?topic=ptdc-maze','/chatroom/?message='+id,'/chatroom/?topic='+topic,'/chatroom/?topic='+topic+'&message='+id]){
  location.search='?return_to='+encodeURIComponent(target);
  assert.equal(window.AuroAccount.signInTarget(),target);
 }
 location.search='?return_to='+encodeURIComponent('/chatroom/?topic='+topic+'&message='+id+'&next=https://other.test');
 assert.equal(window.AuroAccount.signInTarget(),'/');
 location.search='?return_to='+encodeURIComponent('/chatroom/?topic='+topic+'&message='+id+'&card=0');
 assert.equal(window.AuroAccount.signInTarget(),'/chatroom/?topic='+topic+'&message='+id);
 assert.equal(window.AuroChatroom.messagePath('https://other.test',''),null);
});

test('Editing shows a labelled emoji picker bound to the message text, not reactions or the new message',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 x.field.value='Unsent new message';
 const row=x.list.children[0];editButton(x).onclick();
 const form=row.querySelector('.chatroom-edit'),field=row.querySelector('.chatroom-message-text');
 const [boundForm,boundField,insert]=x.emoji[1];
 assert.equal(boundForm,form);assert.equal(boundField,field);
 assert.match(form.querySelector('.chatroom-action').insertedMarkup,/data-message-emojis data-emoji-compact="true"/);
 assert.match(form.querySelector('.chatroom-action').insertedMarkup,/<span>Add emoji<\/span>/);
 x.document.execCommand=(command,_unused,value)=>{assert.equal(command,'insertText');field.textContent='Do not share '+value+' text';return true;};
 assert.equal(insert(boundField,'😊'),true);
 assert.equal(field.textContent,'Do not share 😊 text');
 assert.equal(x.field.value,'Unsent new message');
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
 await form.onsubmit(needsSubmit);
 assert.equal(x.calls.at(-1).opts.method,'PUT');
 assert.equal(x.calls.at(-1).opts.data.text,'Do not share 😊 text');
 assert.equal(row.children[1].textContent,'Do not share 😊 text');
});

test('The Chatroom header restores the protected original photo and preserves the full-width crop',()=>{
 const x=ui(),markup=x.window.AuroChatroom.bannerMarkup(),css=readFileSync('web/chatroom.css','utf8'),nav=readFileSync('web/navigation.js','utf8');
 assert.match(markup,/src="\/chatroom\/community-photo-v1\.jpg"/);
 assert.match(markup,/alt="Adults and children celebrating together outdoors/);
 assert.match(css,/object-fit:cover;object-position:50% 56%/);
 assert.match(css,/\.chatroom-banner-photo\{position:absolute;z-index:-2;inset:0/);
 assert.match(css,/\.chatroom-page-heading::before\{[^}]+linear-gradient/);
 assert.match(nav,/name==='chatroom'[^\n]*AuroChatroom\.bannerMarkup/);
});

test('The homepage spotlight links to the active topic without loading message text',async()=>{
 const x=ui(),e=()=>({textContent:'',href:'/chatroom/'}),label=e(),title=e(),link=e();
 const nodes={'[data-chatroom-spotlight-label]':label,'[data-chatroom-spotlight-title]':title,'[data-chatroom-spotlight-link]':link};
 const root={isConnected:true,querySelector:selector=>nodes[selector]},security=x.window.AuroSecurity,calls=[];
 security.session={role:'Visitor'};security.request=async path=>{calls.push(path);return {topic:{id:topic,title:'Community garden',hot:true}};};
 x.window.AuroChatroom.homeSpotlight(root,true);assert.equal(root.hidden,true);assert.deepEqual(calls,[]);
 security.session={role:'User'};
 x.window.AuroChatroom.homeSpotlight(root,true);await flush();
 assert.deepEqual(calls,['/api/chatroom/spotlight']);assert.equal(root.hidden,false);
 assert.equal(label.textContent,'Hot Chatroom topic');assert.equal(title.textContent,'Community garden');assert.equal(link.href,'/chatroom/?topic='+topic);
 x.window.AuroChatroom.homeSpotlight(root,false);assert.equal(root.hidden,true);
 assert.match(readFileSync('web/index.html','utf8'),/data-chatroom-spotlight-link[^>]*>Join the discussion here/);
});

test('The Chatroom banner text overrides the ordinary dark heading and does not repeat an intro paragraph',()=>{
 const x=ui(),css=readFileSync('web/chatroom.css','utf8');
 assert.match(css,/\.local-page-heading\.chatroom-page-heading h1,\.local-page-heading\.chatroom-page-heading p\{color:#fff/);
 assert.doesNotMatch(x.window.AuroChatroom.markup(),/chatroom-intro|Everyone in the room can read/);
});

test('Topic filters replace the select and a friendly PTDC invite opens the named conversation',async()=>{
 const x=ui();x.window.location.search='?topic=ptdc-maze';
 const request=x.window.AuroSecurity.request;
 x.window.AuroSecurity.request=(path,options)=>path==='/api/chatroom/topics'?Promise.resolve({topics:[{id:topic,title:'The PTDC Maze - How to keep track when prices are listed nowhere'}]}):request(path,options);
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.doesNotMatch(x.window.AuroChatroom.markup(),/<select/);
 assert.match(x.window.AuroChatroom.markup(),/aria-label="Filter chat by topic"/);
 assert.equal(x.filters.children[0].attrs['aria-pressed'],'false');
 assert.equal(x.filters.children[1].attrs['aria-pressed'],'true');
 assert.match(x.topicTitle.textContent,/PTDC Maze/);
 assert.equal(x.calls[0].path,'/api/chatroom?topic='+topic);
 assert.equal(x.list.children.length,1);
});
test('Create / Edit Topic prefills the selected title and renames without touching its draft or link',async()=>{
 const x=ui();x.window.location.search='?topic=ptdc-maze';
 let title='The PTDC Maze – How to keep track when prices are listed nowhere';
 const previousTitle=title,request=x.window.AuroSecurity.request;
 const meta=()=>({id:topic,title,canEditTitle:true,aliases:['ptdc-maze']});
 x.window.AuroSecurity.request=async(path,options)=>{
  if(path==='/api/chatroom/topics')return {topics:[meta()]};
  if(path==='/api/chatroom/topics/'+topic){
   assert.equal(options.method,'PUT');assert.equal(options.data.previousTitle,previousTitle);title=options.data.title;
   return {topic:meta()};
  }
  return request(path,options);
 };
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(x.topicActionLabel.textContent,'Create / Edit Topic');
 x.field.value='My unsent message';
 x.create.onclick();assert.equal(x.topicForm.hidden,false);assert.equal(x.topicModes.hidden,false);
 assert.equal(x.topicInput.value,previousTitle);assert.equal(x.topicSubmit.textContent,'Save title');assert.equal(x.editMode.attrs['aria-pressed'],'true');
 x.newMode.onclick();assert.equal(x.topicInput.value,'');assert.equal(x.topicSubmit.textContent,'Create topic');
 x.editMode.onclick();assert.equal(x.topicInput.value,previousTitle);
 x.topicInput.value='Can we see prices before checkout?';await x.topicForm.onsubmit(needsSubmit);await flush();
 assert.equal(x.topicTitle.textContent,title);
 assert.equal(x.filters.children[1].textContent,title);assert.equal(x.filters.children[1].attrs['aria-pressed'],'true');
 assert.equal(x.topicNotice.textContent,'Topic title saved.');
 assert.equal(x.list.children.length,1);assert.equal(x.field.value,'My unsent message');
 assert.equal(x.moves.length,0);
 const visitor=ui();visitor.window.location.search='?topic=ptdc-maze';
 const read=visitor.window.AuroSecurity.request;
 visitor.window.AuroSecurity.request=(path,options)=>path==='/api/chatroom/topics'?Promise.resolve({topics:[{id:topic,title,aliases:['ptdc-maze']}]}):read(path,options);
 visitor.window.AuroChatroom.bind(visitor.root);await flush();
 assert.equal(visitor.topicTitle.textContent,title);
 assert.equal(visitor.topicActionLabel.textContent,'Create Topic');
 visitor.create.onclick();assert.equal(visitor.topicModes.hidden,true);assert.equal(visitor.topicInput.value,'');
});
test('An empty topic offers a first-message prompt without inserting any message',async()=>{
 const x=ui();x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(x.empty.hidden,false);
 x.startChat.onclick();assert.equal(x.field.focused,true);
 assert.equal(x.calls.some(call=>call.opts?.method),false);
});


test('Create Topic keeps its accessible dark label instead of inheriting the global white button text',()=>{
 const x=ui(),css=readFileSync('web/chatroom.css','utf8');
 const button=x.window.AuroChatroom.markup().match(/<button[^>]+chatroom-create-topic[^>]*>/)?.[0];
 assert.match(button,/class="chatroom-create-topic"/);
 assert.doesNotMatch(button,/local-action/);
 const style=css.match(/\.chatroom \.chatroom-create-topic\{([^}]+)\}/)?.[1];
 const fg=style.match(/;color:(#[0-9a-f]{6})/)?.[1],bg=style.match(/;background:(#[0-9a-f]{6})/)?.[1];
 const luma=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 assert.ok((luma(bg)+.05)/(luma(fg)+.05)>7,'strong contrast against the pale background');
});

test('Photo-only chat drafts survive topic switching and errors; choosing a file never sends',async()=>{
 const x=ui(),get=key=>x.nodes['[data-'+key+']'];
 const req=x.window.AuroSecurity.request;let fail=true,uploads=0;
 x.window.AuroSecurity.request=async(path,opts)=>{
  if(path==='/api/chatroom/topics')return {topics:[{id:topic,title:'Garden'}]};
  if(path==='/api/chatroom'&&opts?.method==='POST'){
   uploads++;assert.deepEqual(JSON.parse(opts.form.get('data')),{text:''});
   assert.equal(opts.form.get('photo').type,'image/jpeg');
   if(fail)throw Error('Network unavailable');
   return {message:{...x.item,text:'',photo:'/api/chatroom/media/message/'+id}};
  }
  return req(path,opts);
 };
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.match(x.window.AuroChatroom.markup(),/Add photo/);
 const file=get('chat-photo-file'),preview=get('chat-photo-preview');
 get('chat-photo-pick').onclick();assert.equal(file.clicked,true);
 file.files=[{type:'image/png',size:100}];await file.onchange();
 assert.equal(uploads,0);assert.equal(preview.hidden,false);
 assert.match(preview.children[0].src,/^data:image\/jpeg;/);
 x.filters.children[1].onclick();await flush();assert.equal(preview.hidden,true);
 x.filters.children[0].onclick();await flush();assert.equal(preview.hidden,false);
 await x.form.onsubmit(needsSubmit);
 assert.equal(preview.hidden,false);assert.equal(x.status.textContent,'Network unavailable');
 fail=false;await x.form.onsubmit(needsSubmit);
 assert.equal(preview.hidden,true);assert.equal(uploads,2);
 const photo=x.list.children[0].querySelector('img');assert.equal(photo.src,'/api/chatroom/media/message/'+id);
 photo.onload();assert.equal(photo.hidden,false);
});

test('Topic banner is opt-in, requires explicit save and uses local paths only',async()=>{
 const x=ui(),get=key=>x.nodes['[data-'+key+']'],url='/api/chatroom/topics/'+topic+'/banner';
 x.window.location.search='?topic='+topic;
 const req=x.window.AuroSecurity.request;let saved=false,writes=0,manager=true;
 const current=()=>({id:topic,title:'Garden',banner:saved?url+'?v=changed':'https://outside.example/photo.jpg',canEditBanner:manager});
 x.window.AuroSecurity.request=async(path,opts)=>{
  if(path===url){
   writes++;assert.equal(opts.method,'PUT');assert.equal(opts.form.get('photo').name,'topic-banner.jpg');assert.equal(opts.form.has('data'),false);
   saved=true;return {topic:current()};
  }
  if(path==='/api/chatroom/topics')return {topics:[current()]};
  return req(path,opts);
 };
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(get('topic-cover').src,undefined);assert.equal(get('cover-controls').hidden,false);
 get('cover-file').files=[{type:'image/png',size:100}];await get('cover-file').onchange();
 assert.equal(writes,0);assert.equal(get('cover-preview').hidden,false);
 await get('cover-save').onclick();
 assert.equal(writes,1);assert.equal(get('cover-preview').hidden,true);
 assert.equal(get('topic-cover').src,url+'?v=changed');
 manager=false;x.root.querySelector('.chatroom-refresh').onclick();await flush();
 assert.equal(get('cover-controls').hidden,true);assert.equal(get('topic-cover').src,url+'?v=changed');
});

test('An edited topic title stays readable over the same image, with an ordinary heading when there is no cover',async()=>{
 const x=ui(),get=key=>x.nodes['[data-'+key+']'],url='/api/chatroom/topics/'+topic+'/banner?v=original';
 const cover=get('topic-cover'),heading=get('topic-header'),original='The PTDC Maze – How to keep track when prices are listed nowhere';
 x.window.location.search='?topic='+topic;
 let title=original,hasBanner=true;
 const topicData=()=>({id:topic,title,...(hasBanner?{banner:url}:{}),canEditTitle:true,canEditBanner:true});
 const request=x.window.AuroSecurity.request;
 x.window.AuroSecurity.request=async(path,opts)=>{
  if(path==='/api/chatroom/topics')return {topics:[topicData()]};
  if(path==='/api/chatroom/topics/'+topic){assert.equal(opts.method,'PUT');title=opts.data.title;return {topic:topicData()};}
  return request(path,opts);
 };
 const markup=x.window.AuroChatroom.markup(),css=readFileSync('web/chatroom.css','utf8');
 assert.match(markup,/<header[^>]*data-topic-header[^>]*><img data-topic-cover alt=""[^>]*>[\s\S]*?<h2 id="chatroom-active-topic">/);
 assert.equal((markup.match(/id="chatroom-active-topic"/g)||[]).length,1);
 assert.match(css,/\.has-topic-cover h2\{[^}]*background:rgba\(7,24,22,\.85\);color:#fff/);
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(x.topicTitle.textContent,original);assert.equal(cover.src,url);
 assert.equal(heading.classList.contains('has-topic-cover'),false);
 cover.onload();assert.equal(heading.classList.contains('has-topic-cover'),true);
 x.create.onclick();x.topicInput.value='PTDC prices and balances';await x.topicForm.onsubmit(needsSubmit);await flush();
 assert.equal(x.topicTitle.textContent,'PTDC prices and balances');assert.equal(cover.src,url);assert.equal(heading.classList.contains('has-topic-cover'),true);
 cover.onerror();assert.equal(heading.classList.contains('has-topic-cover'),false);assert.equal(cover.hidden,true);
 hasBanner=false;x.root.querySelector('.chatroom-refresh').onclick();await flush();
 assert.equal(x.topicTitle.textContent,'PTDC prices and balances');assert.equal(cover.src,undefined);
 x.filters.children[0].onclick();await flush();assert.equal(x.topicTitle.textContent,'General');assert.equal(heading.classList.contains('has-topic-cover'),false);
});

test('The featured topic shows only its own local banner and falls back to the chat icon',async()=>{
 const x=ui(),image=x.document.createElement('img'),icon=x.document.createElement('svg'),label=x.document.createElement('span'),title=x.document.createElement('strong'),link=x.document.createElement('a');
 const nodes={'image':image,'icon':icon,'label':label,'title':title,'link':link};
 const root={isConnected:true,querySelector:selector=>nodes[selector.slice('[data-chatroom-spotlight-'.length,-1)]};
 const security=x.window.AuroSecurity;security.session={role:'User'};
 const url='/api/chatroom/topics/'+topic+'/banner?v=1';
 security.request=async()=>({topic:{id:topic,title:'Garden',banner:url}});
 x.window.AuroChatroom.homeSpotlight(root,true);await flush();
 assert.equal(image.src,url);assert.equal(icon.hidden,false);
 image.onload();assert.equal(icon.hidden,true);assert.equal(image.hidden,false);
 image.onerror();assert.equal(icon.hidden,false);assert.equal(image.hidden,true);
 security.session={role:'Visitor'};x.window.AuroChatroom.homeSpotlight(root,true);
 assert.equal(image.src,undefined);assert.equal(root.hidden,true);
 security.session={role:'User'};security.request=async()=>({topic:{id:topic,title:'Garden',banner:url+'&next=https://outside.example'}});
 x.window.AuroChatroom.homeSpotlight(root,true);await flush();
 assert.equal(image.src,undefined);assert.equal(icon.hidden,false);
});


test('Create and edit accept more than 1,000 characters with a counter and preserve over-limit drafts',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 assert.match(x.count.textContent,/0 \/ 3,000 characters/);
 assert.doesNotMatch(x.window.AuroChatroom.markup(),/name="text"[^>]+maxlength/);
 const row=x.list.children[0],save=editButton(x);save.onclick();
 const form=row.querySelector('.chatroom-edit'),controls=form.querySelector('.chatroom-action'),field=row.querySelector('.chatroom-message-text'),counter=controls.lastChild;
 assert.equal(field.attrs['aria-describedby'],counter.id);
 assert.equal(field.maxLength,undefined);
 field.textContent='Typed after the old cap. '.repeat(60).trim();
 field.oninput();
 assert.equal(save.disabled,false);assert.match(counter.textContent,/1,499 \/ 3,000/);
 const longText='a'.repeat(3001);field.textContent=longText;field.oninput();
 assert.match(counter.textContent,/1 over the 3,000-character limit/);
 assert.equal(field.attrs['aria-invalid'],'true');assert.equal(save.disabled,true);
 await save.onclick();
 assert.equal(field.textContent,longText);assert.equal(x.calls.some(call=>call.opts?.method==='PUT'),false);
 field.textContent=longText.slice(1);field.oninput();await save.onclick();
 assert.equal(x.calls.at(-1).opts.data.text.length,3000);assert.equal(row.children[1].textContent.length,3000);
 x.field.value=longText;x.field.oninput();assert.equal(x.send.disabled,true);await x.form.onsubmit(needsSubmit);
 assert.equal(x.field.value,longText);assert.equal(x.calls.some(call=>call.opts?.method==='POST'),false);
 x.field.value='b'.repeat(1600);x.field.oninput();assert.equal(x.send.disabled,false);await x.form.onsubmit(needsSubmit);
 assert.equal(x.calls.at(-1).opts.data.text.length,1600);assert.equal(x.count.textContent,'0 / 3,000 characters');
});

test('The PTDC spotlight displays its own thumbnail, prefers an uploaded banner and clears on sign-out',async()=>{
 const x=ui(),image=x.document.createElement('img'),icon=x.document.createElement('svg'),label=x.document.createElement('span'),title=x.document.createElement('strong'),link=x.document.createElement('a');
 const nodes={image,icon,label,title,link},root={isConnected:true,querySelector:selector=>nodes[selector.slice('[data-chatroom-spotlight-'.length,-1)]};
 const security=x.window.AuroSecurity,art='/chatroom/ptdc-maze-thumbnail.svg',cover='/api/chatroom/topics/'+topic+'/banner?v=one';
 let banner;
 security.request=async()=>({topic:{id:topic,title:'The PTDC Maze - How to keep track when prices are listed nowhere',banner}});
 security.session={role:'User'};x.window.AuroChatroom.homeSpotlight(root,true);await flush();
 assert.equal(image.src,art);image.onload();assert.equal(image.hidden,false);assert.equal(icon.hidden,true);
 assert.match(readFileSync('web'+art,'utf8'),/viewBox="0 0 112 112"/);
 security.session={role:'Visitor'};x.window.AuroChatroom.homeSpotlight(root,true);assert.equal(image.src,undefined);assert.equal(root.hidden,true);
 security.session={role:'User'};banner=cover;x.window.AuroChatroom.homeSpotlight(root,true);await flush();
 assert.equal(image.src,cover);image.onerror();assert.equal(image.src,art);image.onload();assert.equal(image.hidden,false);
});


test('Compose formats selected text with a live preview and undo',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 const [bar]=x.format.children,[status,preview]=x.feedback.children,[bold,under]=bar.children;
 x.field.value='Hello everyone';x.field.setSelectionRange(6,14);bold.onclick();
 assert.equal(x.field.value,'Hello **everyone**');assert.equal(x.field.selectionStart,8);
 under.onclick();assert.equal(x.field.value,'Hello **__everyone__**');
 assert.equal(preview.hidden,false);
 const strong=preview.children[1].children[1];
 assert.equal(strong.tag,'strong');assert.equal(strong.children[0].tag,'u');assert.equal(strong.children[0].textContent,'everyone');
 under.onclick();assert.equal(x.field.value,'Hello **everyone**');
 x.field.setSelectionRange(3,3);bold.onclick();assert.match(status.textContent,/Select the text/);
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
 await x.form.onsubmit(needsSubmit);
 assert.equal(x.calls.at(-1).opts.data.text,'Hello **everyone**');
 assert.equal(x.list.children[0].children[1].children[1].tag,'strong');
 assert.equal(preview.hidden,true);

});

test('Add link inserts only on request, links paste as plain text, and only HTTP(S) destinations become anchors',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 x.field.value='See this';x.field.setSelectionRange(8,8);
 const link=x.format.children[0].children[2];link.onclick();
 const dialog=x.document.body.children[0],linkForm=dialog.children[1],url=linkForm.children[0].children[0];
 url.value='javascript:alert(1)';linkForm.onsubmit(needsSubmit);
 assert.match(linkForm.children[1].textContent,/Enter a web address/);assert.equal(x.field.value,'See this');
 url.value='auronet2.com/chatroom/?topic=ptdc-maze';linkForm.onsubmit(needsSubmit);
 assert.equal(x.field.value,'See this https://auronet2.com/chatroom/?topic=ptdc-maze');
 assert.equal(x.document.body.children.length,0);
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
 x.field.value+=' and (https://docs.example/guide(X)). Mail me at javascript:alert(1). <b>literal</b>';
 await x.form.onsubmit(needsSubmit);
 const content=x.list.children[0].children[1],anchors=content.children.filter(child=>child.tag==='a');
 assert.deepEqual(anchors.map(a=>a.href),['https://auronet2.com/chatroom/?topic=ptdc-maze','https://docs.example/guide(X)']);
 assert.ok(anchors.every(a=>a.target==='_blank'&&a.rel==='noopener noreferrer'));
 assert.equal(content.children.at(-1).textContent,'). Mail me at javascript:alert(1). <b>literal</b>');
});


function selectPostedText(document,body,start,end){
 const range={startContainer:body,endContainer:body,startOffset:start,endOffset:end,
  toString:()=>'.'.repeat(end-start),cloneRange(){return {...this};}};
 let selection={isCollapsed:false,rangeCount:1,getRangeAt:()=>range,removeAllRanges(){},addRange(){}};
 document.getSelection=()=>selection;
 document.createRange=()=>({selectNodeContents(element){assert.equal(element,body);},setEnd(element,offset){assert.equal(element,body);this.end=offset;},toString(){return '.'.repeat(this.end);}});
 return ()=>{selection=null;};
}

test('Bold saves the styling on the already sent message without opening an editor or changing the draft',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.item.text='The PTDC Maze\n\nPTDC says you pay what you can.';
 x.window.AuroChatroom.bind(x.root);await flush();
 x.field.value='A separate, unsent draft';
 const row=x.list.children[0],body=row.children[1],headline='The PTDC Maze',bold=x.format.children[0].children[0];
 const clear=selectPostedText(x.document,body,0,headline.length);
 bold.onmousedown(needsSubmit);clear();await bold.onclick({detail:1});
 assert.equal(row.querySelector('.chatroom-edit'),undefined);
 assert.equal(x.field.focused,undefined);assert.equal(x.field.value,'A separate, unsent draft');
 assert.equal(x.calls.filter(call=>call.opts?.method).length,1);
 assert.equal(x.calls.at(-1).opts.method,'PUT');
 assert.equal(x.calls.at(-1).path,'/api/chatroom/'+id+'?topic='+topic);
 assert.equal(x.calls.at(-1).opts.data.text,'**The PTDC Maze**\n\nPTDC says you pay what you can.');
 assert.equal(body.children[0].tag,'strong');assert.equal(body.children[0].textContent,headline);
 assert.equal(x.field.value,'A separate, unsent draft');
});

test('A displayed selection spanning existing bold text uses visible offsets and keeps that style',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.item.text='Opening **The PTDC Maze**, a discussion';
 x.window.AuroChatroom.bind(x.root);await flush();
 const row=x.list.children[0],underline=x.format.children[0].children[1];
 selectPostedText(x.document,row.children[1],8,'Opening The PTDC Maze, a'.length);
 await underline.onclick({detail:1});
 assert.equal(row.querySelector('.chatroom-edit'),undefined);
 assert.equal(x.calls.at(-1).opts.data.text,'Opening **__The PTDC Maze__**__, a__ discussion');
 assert.equal(x.calls.filter(call=>call.opts?.method).length,1);
});

test('Selecting another member’s sent text does not open an editor or alter a draft',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;x.item.mine=false;
 x.window.AuroChatroom.bind(x.root);await flush();
 x.field.value='My draft';
 const row=x.list.children[0],bold=x.format.children[0].children[0];
 selectPostedText(x.document,row.children[1],0,4);bold.onclick({detail:1});
 assert.equal(row.children.some(child=>child.className==='chatroom-edit'),false);
 assert.equal(x.field.value,'My draft');
 assert.match(x.feedback.children[0].textContent,/only format your own/);
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
});


test('Bold and Underline sit above the sent messages and work there without sending a new message',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 const markup=x.window.AuroChatroom.markup();
 assert.match(markup,/data-chat-history-format[^>]*><\/div><div class="chatroom-log-shell"/);
 assert.match(markup,/Message the room<\/label><div[^>]+data-chat-format><\/div><textarea/);
 x.item.text='The PTDC Maze\n\nDiscussion';x.window.AuroChatroom.bind(x.root);await flush();
 assert.equal(x.historyFormat.hidden,false);
 const row=x.list.children[0],controls=x.historyFormat.children[0];
 assert.deepEqual(controls.children.map(c=>c.textContent),['Bold','Underline','Edit']);
 const clear=selectPostedText(x.document,row.children[1],0,'The PTDC Maze'.length),bold=controls.children[0];
 bold.onpointerdown(needsSubmit);clear();await bold.onclick({detail:1});
 assert.equal(row.querySelector('.chatroom-edit'),undefined);
 assert.equal(x.calls.at(-1).opts.method,'PUT');assert.equal(x.field.value,'');
 assert.equal(row.querySelector('.chatroom-message-text').children[0].tag,'strong');
 x.filters.children[0].onclick();await flush();assert.equal(x.historyFormat.hidden,true);
});


test('Edit makes the original post visually editable and saves only when asked',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;x.item.text='**The PTDC Maze**\n\nOriginal paragraph';
 x.window.AuroChatroom.bind(x.root);await flush();
 const row=x.list.children[0],body=row.querySelector('.chatroom-message-text'),opener=editButton(x);
 opener.onclick();
 const form=row.querySelector('.chatroom-edit'),toolbar=row.querySelector('.chatroom-inline-tools');
 assert.equal(opener.textContent,'Save');
 assert.equal(x.historyFormat.children[0].lastChild,opener);
 assert.deepEqual(form.querySelector('.chatroom-action').children.map(button=>button.textContent).filter(Boolean),['Cancel',form.querySelector('.chatroom-action').lastChild.textContent]);
 assert.equal(row.querySelector('.chatroom-message-text'),body);
 assert.equal(body.contentEditable,'true');assert.equal(body.attrs.role,'textbox');
 assert.equal(body.textContent,'The PTDC Maze\n\nOriginal paragraph');
 assert.equal(body.children[0].tag,'strong');
 assert.ok(row.children.indexOf(toolbar)<row.children.indexOf(body));assert.equal(form.querySelector('textarea'),undefined);
 x.document.execCommand=(cmd)=>{assert.equal(cmd,'underline');const u=x.document.createElement('u');u.textContent=body.children[0].textContent;body.children[0].replaceChildren(u);return true;};
 selectPostedText(x.document,body,0,'The PTDC Maze'.length);
 x.historyFormat.children[0].children[1].onclick({detail:1});
 assert.equal(body.children[0].children[0].tag,'u');
 assert.doesNotMatch(body.textContent,/\*\*|__/);assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
 await opener.onclick();
 assert.equal(x.calls.at(-1).opts.data.text,'**__The PTDC Maze__**\n\nOriginal paragraph');
 assert.equal(body.contentEditable,'false');assert.equal(row.querySelector('.chatroom-edit'),undefined);
 assert.equal(body.children[0].children[0].tag,'u');
 assert.equal(opener.textContent,'Saved!');
 assert.equal(opener.classList.contains('is-saved-message'),true);
 assert.equal(x.status.textContent,'Saved!');
});

test('Cancel inline editing restores the original formatted post without saving',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;x.item.text='**The PTDC Maze**';
 x.window.AuroChatroom.bind(x.root);await flush();
 const row=x.list.children[0],body=row.querySelector('.chatroom-message-text');
 editButton(x).onclick();
 body.textContent='Not saved';
 row.querySelector('.chatroom-edit').querySelector('.chatroom-action').children[0].onclick();
 assert.equal(body.textContent,'The PTDC Maze');assert.equal(body.children[0].tag,'strong');
 assert.equal(editButton(x).textContent,'Edit');
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
});


test('Inline editing keeps paragraph breaks, and clipboard HTML is pasted only as literal text',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 const row=x.list.children[0],body=row.querySelector('.chatroom-message-text');
 editButton(x).onclick();
 const div=x.document.createElement('div'),blank=x.document.createElement('div'),end=x.document.createElement('div');
 div.textContent='First paragraph';blank.append(x.document.createElement('br'));end.textContent='Second paragraph';
 body.replaceChildren(div,blank,end);
 x.document.execCommand=(command,_unused,value)=>{assert.equal(command,'insertText');end.textContent+=' '+value;return true;};
 body.onpaste({preventDefault(){},clipboardData:{getData(type){assert.equal(type,'text/plain');return '<em>literal</em>';}}});
 const form=row.querySelector('.chatroom-edit');
 await form.onsubmit(needsSubmit);
 assert.equal(x.calls.at(-1).opts.data.text,'First paragraph\n\nSecond paragraph <em>literal</em>');
 assert.equal(body.querySelector('em'),undefined);
});

test('A rejected inline save leaves the written draft in the same message bubble',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 x.window.AuroChatroom.bind(x.root);await flush();
 const request=x.window.AuroSecurity.request;x.window.AuroSecurity.request=async(path,options)=>{if(options?.method==='PUT')throw Error('This message already changed.');return request(path,options);};
 const row=x.list.children[0],body=row.querySelector('.chatroom-message-text');
 const save=editButton(x);save.onclick();
 body.textContent='My unsaved edit';
 const form=row.querySelector('.chatroom-edit');await save.onclick();
 assert.equal(body.contentEditable,'true');assert.equal(body.textContent,'My unsaved edit');
 assert.match(form.lastChild.textContent,/already changed/);
 assert.equal(save.textContent,'Save');assert.equal(save.classList.contains('is-saved-message'),false);
});


test('The far-right toolbar actions operate on the chosen message and never edit another member’s post',async()=>{
 const x=ui();x.window.location.search='?topic='+topic;
 const newest='1796880000100-33333333-3333-4333-8333-333333333333',peer='1796880000200-44444444-4444-4444-8444-444444444444',items=[
  x.item,{...x.item,id:newest,text:'My other message'},{...x.item,id:peer,text:'Their message',mine:false,canRemove:false}
 ];
 const prior=x.window.AuroSecurity.request;x.window.AuroSecurity.request=async(path,options)=>path==='/api/chatroom?topic='+topic?{messages:items}:prior(path,options);
 x.window.AuroChatroom.bind(x.root);await flush();
 const [first,second,theirs]=x.list.children,edit=editButton(x),share=shareButton(x);
 assert.equal(x.historyFormat.children[0].lastChild,edit);assert.equal(x.format.children[0].lastChild,share);
 const css=readFileSync('web/chatroom.css','utf8');assert.match(css,/\.chatroom-message-toolbar-action\{[^}]*margin-inline-start:auto;[^}]*margin-inline-end:\.25rem/);
 edit.onclick();share.onclick();assert.equal(x.document.body.children.length,0);assert.equal(first.querySelector('.chatroom-edit'),undefined);
 theirs.onclick({target:theirs.children[1]});
 assert.equal(theirs.classList.contains('chatroom-action-target'),true);
 edit.onclick();assert.equal(theirs.querySelector('.chatroom-edit'),undefined);assert.equal(first.querySelector('.chatroom-edit'),undefined);
 share.onclick();let dialog=x.document.body.children[0];
 await dialog.children[3].children[1].onclick();
 assert.equal(new URL(x.navigator.sent.url).searchParams.get('message'),peer);
 dialog.close();
 second.onclick({target:second.children[1]});
 edit.onclick();assert.equal(second.querySelector('.chatroom-message-text').contentEditable,'true');
 assert.equal(first.querySelector('.chatroom-message-text').contentEditable,undefined);
 assert.equal(x.calls.filter(call=>call.opts?.method).length,0);
});
