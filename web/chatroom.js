(() => {
 const route='/api/chatroom',idPattern=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,topicPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const clock=new Intl.DateTimeFormat('en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 const query=(topic,message)=>{const params=new URLSearchParams();if(topicPattern.test(topic||''))params.set('topic',topic);if(idPattern.test(message||''))params.set('message',message);return params.size?'?'+params:'';};
 const messagePath=(id,topic)=>idPattern.test(id||'')?'/chatroom/'+query(topic,id):null;
 const textEmojiMarkup=()=>window.AuroPostEditor?.emojiMarkup(true,true)||'';
 function bannerMarkup(){
  return '<figure class="chatroom-banner-photo"><img src="/chatroom/conversation-photo-v1.webp" width="1536" height="1024" decoding="async" alt="Adults and children chatting outdoors in small groups"></figure>';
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
 function markup(){
  return '<section class="chatroom" data-chatroom aria-label="Community chat"><div class="chatroom-topics"><label for="chatroom-topic">Topic</label><select id="chatroom-topic"><option value="">General</option></select><button type="button" class="local-action chatroom-create-topic" aria-expanded="false" aria-controls="chatroom-new-topic">Create Topic</button></div><form class="chatroom-topic-form" id="chatroom-new-topic" hidden><label for="chatroom-topic-title">Topic name</label><input id="chatroom-topic-title" name="title" maxlength="80" required><div><button type="submit" class="local-action">Create</button><button type="button" data-cancel-topic>Cancel</button></div></form><ol class="chatroom-messages" aria-label="Recent chat messages" aria-live="polite" aria-relevant="additions" role="log" tabindex="0"></ol><p class="chatroom-status" role="status">Loading chat…</p><form class="chatroom-compose"><label for="chatroom-text">Message the room</label><textarea id="chatroom-text" name="text" rows="2" maxlength="1000" required placeholder="Write a message…"></textarea><div class="chatroom-action"><button type="submit" class="local-action">Send</button>'+textEmojiMarkup()+'<span>Keep it to 1,000 characters.</span></div></form><button type="button" class="chatroom-refresh">Refresh chat</button></section>';
 }
 function bind(root){
  if(!root||root.dataset.chatroomBound)return;
  root.dataset.chatroomBound='true';
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const list=root.querySelector('.chatroom-messages'),status=root.querySelector('.chatroom-status'),form=root.querySelector('.chatroom-compose')||root.querySelector('form'),field=form.querySelector('textarea')||root.querySelector('textarea'),send=form.querySelector('button[type="submit"]'),refreshButton=root.querySelector('.chatroom-refresh');
  const select=root.querySelector('#chatroom-topic'),create=root.querySelector('.chatroom-create-topic'),topicForm=root.querySelector('.chatroom-topic-form');
  const opening=window.location?new URLSearchParams(window.location.search):null;
  let topic=opening?.get('topic')||'',target=opening?.get('message')||'';
  if(!topicPattern.test(topic))topic='';if(!idPattern.test(target))target='';
  let current=[],loading=false,sending=false,creating=false,version=0,poll=0,pollFailed=false,stopped=false,ticks=0,sharedOpened=false;
  const rows=new Map(),drafts=new Map();
  const active=()=>root.isConnected&&(!window.location||/^\/chatroom\/?$/.test(window.location.pathname));
  const make=(tag,text,css)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(css)el.className=css;return el;};
  const button=(label,css)=>{const el=make('button',label,css);el.type='button';return el;};
  const say=text=>{if(status.textContent!==text)status.textContent=text;};
  const pathFor=(id,action='',scope=topic)=>route+'/'+id+action+query(scope);
  window.AuroPostEditor?.bindEmoji(form,field);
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
   if(stick)list.scrollTop=list.scrollHeight;
   if(target&&!sharedOpened){
    const shared=rows.get(target)?.row;
    if(shared){sharedOpened=true;shared.classList.add('chatroom-shared-target');shared.scrollIntoView({block:'nearest'});shared.focus({preventScroll:true});}
   }
  }
  async function refresh(){
   if(stopped||!active()||document.hidden||loading)return;
   loading=true;refreshButton.disabled=true;
   const start=version,requestNo=++poll;
   try{
    const {messages,missingMessage}=await request(route+query(topic,target));
    if(!active()||requestNo!==poll||version!==start)return;
    paint(messages.filter(item=>idPattern.test(item.id)));
    if(missingMessage&&!sharedOpened&&!sending){sharedOpened=true;say('This shared message is no longer available.');}
    else if(!sending&&(pollFailed||status.textContent==='Loading chat…'||!status.textContent||status.textContent.startsWith('No messages yet')))say(messages.length?'':'No messages yet. Start the conversation.');
    pollFailed=false;
   }catch(error){
    if(!root.isConnected||requestNo!==poll)return;
    pollFailed=true;say(error.message||'Chat could not refresh. Try again.');
    if(error.status===401||error.status===403){stopped=true;send.disabled=true;if(create)create.disabled=true;if(select)select.disabled=true;paint([]);}
   }finally{if(requestNo===poll){loading=false;if(root.isConnected)refreshButton.disabled=stopped;}}
  }
  function writeTopic(next){
   if(!root.isConnected||stopped)return;
   if(sending){if(select)select.value=topic;say('Wait for your message to finish sending.');return;}
   if(next===topic)return;
   drafts.set(topic,field.value);topic=next;target='';sharedOpened=false;field.value=drafts.get(topic)||'';
   version++;poll++;loading=false;paint([]);if(select)select.value=topic;
   const nextPath='/chatroom/'+query(topic);
   window.history?.pushState(null,'',nextPath);
   const page=root.closest?.('#local-page');if(page)page.dataset.routeKey=nextPath;
   say('Loading chat…');void refresh();
  }
  async function refreshTopics(){
   if(!select||stopped||!active())return;
   try{
    const {topics}=await request(route+'/topics');
    if(!root.isConnected)return;
    const options=[{id:'',title:'General'},...topics.filter(item=>topicPattern.test(item.id))];
    if(topic&&!options.some(item=>item.id===topic))options.push({id:topic,title:'Unavailable topic'});
    select.replaceChildren(...options.map(item=>{const option=make('option',item.title);option.value=item.id;return option;}));select.value=topic;
   }catch(error){if(root.isConnected&&error.status!==401&&error.status!==403)say(error.message||'Could not load topics.');}
  }
  if(select)select.onchange=()=>writeTopic(select.value);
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
    try{const response=await request(route+'/topics',{method:'POST',data:{title}});if(!root.isConnected)return;name.value='';toggle(false);writeTopic(response.topic.id);await refreshTopics();}
    catch(error){if(root.isConnected)say(error.message||'Topic could not be created.');}
    finally{creating=false;if(root.isConnected)submit.disabled=cancel.disabled=false;}
   };
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const text=field.value.trim(),draft=field.value,scope=topic;
   if(sending||stopped||!text)return;
   sending=true;send.disabled=true;if(select)select.disabled=true;say('Sending…');
   try{
    const {message}=await request(route,{method:'POST',data:{text,...(scope?{topic:scope}:{})}});
    if(!root.isConnected)return;
    if(field.value===draft)field.value='';
    version++;
    paint([...current.filter(item=>item.id!==message.id),message].sort((a,b)=>a.id.localeCompare(b.id)),{forceBottom:true});
    say('Message sent.');
   }catch(error){if(root.isConnected)say(error.message||'Message was not confirmed. Refresh before trying again.');}
   finally{sending=false;if(root.isConnected){send.disabled=stopped;if(select)select.disabled=stopped;}}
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
