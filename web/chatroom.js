(() => {
 const route='/api/chatroom',idPattern=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,topicPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const clock=new Intl.DateTimeFormat('en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 const query=(topic,message)=>{const params=new URLSearchParams();if(topicPattern.test(topic||''))params.set('topic',topic);if(idPattern.test(message||''))params.set('message',message);return params.size?'?'+params:'';};
 const messagePath=(id,topic)=>idPattern.test(id||'')?'/chatroom/'+query(topic,id):null;
 const textEmojiMarkup=()=>window.AuroPostEditor?.emojiMarkup(true,true)||'';
 function bannerMarkup(){
  return '<figure class="chatroom-banner-photo"><svg class="chatroom-photo-grade" width="0" height="0" aria-hidden="true" focusable="false"><defs><filter id="chatroom-colour-grade" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues=".022 .294 .555 .792 1"/><feFuncG type="table" tableValues=".018 .279 .54 .781 1"/><feFuncB type="table" tableValues=".017 .271 .529 .775 1"/></feComponentTransfer><feColorMatrix type="saturate" values="1.1"/></filter></defs></svg><img src="/chatroom/community-photo-v1.jpg" width="1024" height="683" decoding="async" alt="Adults and children celebrating together outdoors with their hands raised"></figure>';
 }
 const aliasPattern=/^[a-z][a-z0-9-]{1,79}$/;
 const slug=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/^the\s+/,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 function matchTopic(name,topics){
  const exact=[...topics].filter(([id,title])=>id&&slug(title)===name);
  if(exact.length)return exact.length===1?exact[0][0]:'';
  const short=[...topics].filter(([id,title])=>id&&slug(title.split(/\s+[-–—]\s+|:\s+/)[0])===name);
  return short.length===1?short[0][0]:'';
 }
 const homeCards=new WeakMap();
 function homeSpotlight(root,show){
  if(!root)return;
  const approved=()=>['Admin','Moderator','User'].includes(window.AuroSecurity?.session?.role);
  root.hidden=!show||!approved();
  if(root.hidden)return;
  let card=homeCards.get(root);
  if(!card){card={checkedAt:0,pending:false};homeCards.set(root,card);}
  if(card.pending||Date.now()-card.checkedAt<120000)return;
  card.pending=true;
  window.AuroSecurity.request('/api/chatroom/spotlight').then(({topic})=>{
   if(!root.isConnected||!approved())return;
   const id=topicPattern.test(topic?.id||'')?topic.id:'';
   root.querySelector('[data-chatroom-spotlight-label]').textContent=topic?.hot?'Hot Chatroom topic':'Chatroom';
   root.querySelector('[data-chatroom-spotlight-title]').textContent=String(topic?.title||'Community Chatroom');
   root.querySelector('[data-chatroom-spotlight-link]').href='/chatroom/'+query(id);
  }).catch(()=>{}).finally(()=>{card.pending=false;card.checkedAt=Date.now();if(!approved())root.hidden=true;});
 }
 const chatIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 2v-4a7.5 7.5 0 0 1 5-13h3.5a7.5 7.5 0 0 1 7.5 7.5Z"/><path d="M8 9h8M8 13h5"/></svg>';
 function markup(){
  return '<section class="chatroom" data-chatroom aria-label="Community chat"><div class="chatroom-topics"><h2>Topics</h2><button type="button" class="local-action chatroom-create-topic" aria-expanded="false" aria-controls="chatroom-new-topic"><span aria-hidden="true">+</span> Create Topic</button></div><div class="chatroom-topic-filters" data-chatroom-topic-filters role="group" aria-label="Filter chat by topic"></div><form class="chatroom-topic-form" id="chatroom-new-topic" hidden><label for="chatroom-topic-title">Topic name</label><input id="chatroom-topic-title" name="title" maxlength="80" required placeholder="What would you like to discuss?"><div><button type="submit" class="local-action">Create</button><button type="button" data-cancel-topic>Cancel</button></div></form><section class="chatroom-thread" aria-labelledby="chatroom-active-topic"><header class="chatroom-thread-header"><span class="chatroom-thread-icon">'+chatIcon+'</span><h2 id="chatroom-active-topic">General</h2><button type="button" class="chatroom-refresh">Refresh chat</button></header><div class="chatroom-log-shell"><ol class="chatroom-messages" aria-label="Recent chat messages" aria-live="polite" aria-relevant="additions" role="log" tabindex="0"></ol><div class="chatroom-empty" data-chatroom-empty hidden><span class="chatroom-empty-icon">'+chatIcon+'</span><strong>No messages in this topic yet.</strong><button type="button" data-chatroom-start>Start the conversation</button></div></div><p class="chatroom-status" role="status">Loading chat…</p><form class="chatroom-compose"><label for="chatroom-text">Message the room</label><textarea id="chatroom-text" name="text" rows="2" maxlength="1000" required placeholder="Write a message…"></textarea><div class="chatroom-action"><button type="submit" class="local-action chatroom-send">Send</button>'+textEmojiMarkup()+'<span>1,000 characters max.</span></div></form></section></section>';
 }
 function bind(root){
  if(!root||root.dataset.chatroomBound)return;
  root.dataset.chatroomBound='true';
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const list=root.querySelector('.chatroom-messages'),status=root.querySelector('.chatroom-status'),form=root.querySelector('.chatroom-compose')||root.querySelector('form'),field=form.querySelector('textarea')||root.querySelector('textarea'),send=form.querySelector('button[type="submit"]'),refreshButton=root.querySelector('.chatroom-refresh');
  const filters=root.querySelector('[data-chatroom-topic-filters]'),topicTitle=root.querySelector('#chatroom-active-topic'),empty=root.querySelector('[data-chatroom-empty]'),startChat=root.querySelector('[data-chatroom-start]'),create=root.querySelector('.chatroom-create-topic'),topicForm=root.querySelector('.chatroom-topic-form');
  const opening=window.location?new URLSearchParams(window.location.search):null;
  let topic=opening?.get('topic')||'',target=opening?.get('message')||'';
  let alias=!topicPattern.test(topic)&&aliasPattern.test(topic)?topic:'';
  if(!topicPattern.test(topic))topic='';if(!idPattern.test(target))target='';
  let current=[],loaded=false,loading=false,sending=false,creating=false,version=0,poll=0,topicRequest=0,pollFailed=false,stopped=false,ticks=0,sharedOpened=false,filterSignature='';
  const rows=new Map(),drafts=new Map(),filterButtons=new Map();
  let topics=new Map([['','General']]);
  const active=()=>root.isConnected&&(!window.location||/^\/chatroom\/?$/.test(window.location.pathname));
  const make=(tag,text,css)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(css)el.className=css;return el;};
  const button=(label,css)=>{const el=make('button',label,css);el.type='button';return el;};
  const say=text=>{if(status.textContent!==text)status.textContent=text;};
  const pathFor=(id,action='',scope=topic)=>route+'/'+id+action+query(scope);
  window.AuroPostEditor?.bindEmoji(form,field);
  if(startChat)startChat.onclick=()=>field.focus();
  function paintTopicFilters(){
   const choices=new Map(topics);
   if(topic&&!choices.has(topic))choices.set(topic,'Unavailable topic');
   const title=alias?'Opening topic…':choices.get(topic)||'General';
   if(topicTitle&&topicTitle.textContent!==title)topicTitle.textContent=title;
   if(!filters)return;
   const signature=JSON.stringify([...choices]);
   if(signature!==filterSignature){
    const focused=[...filterButtons].find(([,node])=>node===document.activeElement)?.[0];
    filterSignature=signature;filterButtons.clear();
    for(const [id,label] of choices){
     const chip=button(label,'chatroom-topic-filter');chip.dataset.chatroomTopic=id;chip.title=label;
     chip.onclick=()=>writeTopic(id);filterButtons.set(id,chip);
    }
    filters.replaceChildren(...filterButtons.values());
    if(focused!==undefined)filterButtons.get(focused)?.focus({preventScroll:true});
   }
   for(const [id,chip] of filterButtons){chip.setAttribute('aria-pressed',String(!alias&&id===topic));chip.disabled=stopped||sending;}
  }
  paintTopicFilters();

  function updateLocal(message){
   if(!idPattern.test(message?.id))return;
   version++;
   paint(current.map(item=>item.id===message.id?message:item));
  }
  function showShare(item,scope,opener){
   const path=messagePath(item.id,scope);if(!path||document.querySelector('.chatroom-share-dialog'))return;
   const url='https://www.auronet2.com'+path,dialog=make('dialog',undefined,'post-share-dialog chatroom-share-dialog');
   dialog.setAttribute('aria-label','Share chat message');
   const head=make('header'),close=button('Close'),label=make('label','Member-only link'),value=make('input'),actions=make('div',undefined,'post-share-actions'),copy=button('Copy link'),share=button('Share'),feedback=make('p');
   feedback.setAttribute('role','status');value.value=url;value.readOnly=true;value.type='url';
   head.append(make('h2','Share chat message'),close);label.append(value);actions.append(copy,share);dialog.append(head,make('p','Only approved AuroNet2 members can open this link. It does not include your message text.'),label,actions,feedback);
   close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();if(opener.isConnected)opener.focus();},{once:true});
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(url);feedback.textContent='Link copied.';}catch{value.focus();value.select();feedback.textContent='Copy the selected link.';}};
   share.onclick=async()=>{if(!navigator.share){await copy.onclick();return;}try{await navigator.share({title:'AuroNet2 chat message',url});feedback.textContent='Link shared.';}catch(error){if(error.name!=='AbortError')feedback.textContent='Use Copy link to share this message.';}};
   document.body.append(dialog);dialog.showModal();copy.focus();
  }
  function edit(record,opener){
   if(record.editor||!record.item.mine)return;
   const original=record.item,scope=topic,editor=make('form',undefined,'chatroom-edit'),label=make('label','Edit message'),text=make('textarea'),controls=make('div',undefined,'chatroom-action'),save=button('Save changes','local-action'),cancel=button('Cancel','chatroom-refresh'),notice=make('p');
   text.name='text';text.rows=3;text.value=original.text;text.required=true;text.maxLength=1000;save.type='submit';notice.setAttribute('role','status');
   label.append(text);controls.append(save,cancel);controls.insertAdjacentHTML('beforeend',textEmojiMarkup());editor.append(label,controls,notice);record.editor=editor;record.body.hidden=true;opener.disabled=true;record.row.append(editor);
   window.AuroPostEditor?.bindEmoji(editor,text);
   text.focus();text.setSelectionRange?.(text.value.length,text.value.length);
   const close=()=>{record.editor=null;record.body.hidden=false;editor.remove();opener.disabled=false;if(opener.isConnected)opener.focus();};
   cancel.onclick=close;
   editor.onkeydown=event=>{if(event.key==='Escape'&&!save.disabled){event.preventDefault();close();}};
   editor.onsubmit=async event=>{
    event.preventDefault();if(save.disabled||!text.value.trim())return;
    save.disabled=cancel.disabled=true;notice.textContent='Saving…';
    try{
     const {message}=await request(pathFor(original.id,'',scope),{method:'PUT',data:{text:text.value,editedAt:original.editedAt||0}});
     if(!root.isConnected||topic!==scope)return;
     close();updateLocal(message);say('Message edited.');
    }catch(error){if(editor.isConnected){notice.textContent=error.message;save.disabled=cancel.disabled=false;}}
   };
  }
  function makeRecord(item,scope){
   const row=make('li',undefined,item.mine?'chatroom-mine':''),head=make('div',undefined,'chatroom-meta'),time=make('time',clock.format(new Date(item.at))),edited=make('span','Edited','chatroom-edited'),body=make('p',item.text),actions=make('div',undefined,'chatroom-message-actions');
   time.dateTime=new Date(item.at).toISOString();edited.hidden=!item.editedAt;row.tabIndex=-1;
   head.append(make('strong',item.mine?'You':item.author),time,edited);row.append(head,body);
   const record={row,body,edited,item};
   const share=button('Share','chatroom-text-action');share.setAttribute('aria-haspopup','dialog');share.onclick=()=>showShare(record.item,scope,share);actions.append(share);
   if(item.mine){const opener=button('Edit','chatroom-text-action');opener.onclick=()=>edit(record,opener);actions.append(opener);}
   if(item.canRemove){
    const remove=button(item.mine?'Delete':'Remove','chatroom-remove');
    remove.setAttribute('aria-label',(item.mine?'Delete your message':'Remove message by '+item.author));
    remove.onclick=async()=>{
     if(remove.disabled||!window.confirm('Remove this message from the chatroom?'))return;
     remove.disabled=true;
     try{
      await request(pathFor(item.id,'/remove',scope),{method:'POST',data:{confirm:true}});
      if(!root.isConnected||topic!==scope)return;
      version++;paint(current.filter(message=>message.id!==item.id));say('Message removed.');
     }catch(error){if(root.isConnected){remove.disabled=false;say(error.message);}}
    };
    actions.append(remove);
   }
   row.append(actions);
   if(window.AuroPostActions){
    const reactions=make('div',undefined,'chatroom-reactions'),kind='chatroom',post={kind,id:item.id,topic:scope,onSavedReactions(value){
     if(!root.isConnected||topic!==scope)return;
     version++;current=current.map(valueAt=>valueAt.id===item.id?{...valueAt,reactions:value}:valueAt);
    }};
    reactions.innerHTML=window.AuroPostActions.markup(post);row.append(reactions);
    Promise.resolve(window.AuroPostActions.bind(post,reactions.firstElementChild,item.reactions||{counts:{},mine:null})).then(set=>{record.setReactions=set;if(record.item!==item)set?.(record.item.reactions);});
   }
   return record;
  }
  function paint(items,{forceBottom=false}={}){
   const stick=forceBottom||!current.length||list.scrollHeight-list.scrollTop-list.clientHeight<32;
   const keep=new Set(items.map(item=>item.id));
   for(const [id,record] of rows)if(!keep.has(id)){record.row.remove();rows.delete(id);}
   let before=list.firstElementChild;
   for(const item of items){
    let record=rows.get(item.id);
    if(!record){record=makeRecord(item,topic);rows.set(item.id,record);}
    else{
     if(record.item.text!==item.text)record.body.textContent=item.text;
     record.item=item;record.edited.hidden=!item.editedAt;record.setReactions?.(item.reactions);
    }
    if(record.row===before)before=before.nextElementSibling;else list.insertBefore(record.row,before);
   }
   current=items;
   if(empty)empty.hidden=!loaded||items.length>0;
   if(stick)list.scrollTop=list.scrollHeight;
   if(target&&!sharedOpened){
    const shared=rows.get(target)?.row;
    if(shared){sharedOpened=true;shared.classList.add('chatroom-shared-target');shared.scrollIntoView({block:'nearest'});shared.focus({preventScroll:true});}
   }
  }
  async function refresh(){
   if(stopped||alias||!active()||document.hidden||loading)return;
   loading=true;refreshButton.disabled=true;
   const start=version,requestNo=++poll;
   try{
    const {messages,missingMessage}=await request(route+query(topic,target));
    if(!active()||requestNo!==poll||version!==start)return;
    loaded=true;paint(messages.filter(item=>idPattern.test(item.id)));
    if(missingMessage&&!sharedOpened&&!sending){sharedOpened=true;say('This shared message is no longer available.');}
    else if(!sending&&(pollFailed||status.textContent==='Loading chat…'||!status.textContent||status.textContent.startsWith('No messages yet')))say(messages.length||empty?'':'No messages yet. Start the conversation.');
    pollFailed=false;
   }catch(error){
    if(!root.isConnected||requestNo!==poll)return;
    pollFailed=true;say(error.message||'Chat could not refresh. Try again.');
    if(error.status===401||error.status===403){stopped=true;loaded=false;send.disabled=true;if(create)create.disabled=true;paintTopicFilters();paint([]);}
   }finally{if(requestNo===poll){loading=false;if(root.isConnected)refreshButton.disabled=stopped;}}
  }
  function writeTopic(next,replace=false){
   if(!root.isConnected||stopped||next&&!topicPattern.test(next))return;
   if(sending){say('Wait for your message to finish sending.');return;}
   alias='';
   if(next===topic){paintTopicFilters();void refresh();return;}
   drafts.set(topic,field.value);topic=next;target='';sharedOpened=false;field.value=drafts.get(topic)||'';
   version++;poll++;loading=false;loaded=false;paint([]);paintTopicFilters();
   const nextPath='/chatroom/'+query(topic);
   window.history?.[replace?'replaceState':'pushState']?.(null,'',nextPath);
   const page=root.closest?.('#local-page');if(page)page.dataset.routeKey=nextPath;
   say('Loading chat…');void refresh();
  }
  async function refreshTopics(){
   if(!filters||stopped||!active())return;
   const serial=++topicRequest;
   try{
    const result=await request(route+'/topics');
    if(!active()||serial!==topicRequest)return;
    topics=new Map([['','General']]);
    for(const item of result.topics||[])if(topicPattern.test(item.id)&&typeof item.title==='string'&&item.title.trim())topics.set(item.id,item.title);
    if(alias){
     const id=matchTopic(alias,topics);alias='';
     if(id){writeTopic(id,true);return;}
     say('That topic is not available. Showing General.');void refresh();
    }
    paintTopicFilters();
   }catch(error){
    if(!active()||serial!==topicRequest)return;
    if(alias){alias='';paintTopicFilters();void refresh();}
    if(error.status!==401&&error.status!==403)say(error.message||'Could not load topics.');
   }
  }
  if(create&&topicForm){
   const name=topicForm.querySelector('input'),submit=topicForm.querySelector('[type=submit]'),cancel=topicForm.querySelector('[data-cancel-topic]');
   const toggle=open=>{topicForm.hidden=!open;create.setAttribute('aria-expanded',String(open));(open?name:create).focus();};
   create.onclick=()=>{if(!creating&&!stopped)toggle(topicForm.hidden);};
   cancel.onclick=()=>{if(!creating)toggle(false);};
   topicForm.onkeydown=event=>{if(event.key==='Escape'&&!creating){event.preventDefault();toggle(false);}};
   topicForm.onsubmit=async event=>{
    event.preventDefault();const title=name.value.trim();
    if(creating||stopped||sending||!title)return;
    creating=true;submit.disabled=true;cancel.disabled=true;
    try{const response=await request(route+'/topics',{method:'POST',data:{title}});if(!root.isConnected)return;name.value='';toggle(false);topics.set(response.topic.id,response.topic.title);writeTopic(response.topic.id);filterButtons.get(response.topic.id)?.focus();await refreshTopics();}
    catch(error){if(root.isConnected)say(error.message||'Topic could not be created.');}
    finally{creating=false;if(root.isConnected)submit.disabled=cancel.disabled=false;}
   };
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const text=field.value.trim(),draft=field.value,scope=topic;
   if(sending||stopped||!text)return;
   sending=true;send.disabled=true;paintTopicFilters();say('Sending…');
   try{
    const {message}=await request(route,{method:'POST',data:{text,...(scope?{topic:scope}:{})}});
    if(!root.isConnected)return;
    if(field.value===draft)field.value='';
    version++;
    loaded=true;paint([...current.filter(item=>item.id!==message.id),message].sort((a,b)=>a.id.localeCompare(b.id)),{forceBottom:true});
    say('Message sent.');
   }catch(error){if(root.isConnected)say(error.message||'Message was not confirmed. Refresh before trying again.');}
   finally{sending=false;if(root.isConnected){send.disabled=stopped;paintTopicFilters();}}
  };
  refreshButton.onclick=()=>{void refreshTopics();void refresh();};
  const tick=async()=>{
   if(stopped||!active())return;
   if(!document.hidden&&ticks++%3===0)void refreshTopics();
   await refresh();
   if(!stopped&&active())setTimeout(tick,10000);
  };
  tick();
 }
 window.AuroChatroom={markup,bannerMarkup,homeSpotlight,bind,messagePath};
})();
