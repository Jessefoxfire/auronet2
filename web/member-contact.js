(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const id=/^[a-f0-9-]{36}$/;
 const telegramSetupOrigin='https://www.auronet2.com';
 function signupFields(){
  return `<fieldset class="member-contact-signup" aria-describedby="signup-contact-help">
   <legend>Messaging (optional)</legend>
   <p id="signup-contact-help">You can skip this and set it up later in My profile.</p>
   <div class="signup-contact-channels">
    <details class="contact-channel signup-contact-choice" data-channel="whatsapp">
     <summary class="local-action contact-channel-toggle">${channelIcon('whatsapp')} WhatsApp</summary>
     <div class="member-contact-fields"><p>A WhatsApp link reveals the phone number you enter to approved members.</p>
      <label>WhatsApp number with country code<input type="tel" name="contactWhatsapp" maxlength="40" placeholder="+91 …" autocomplete="off"></label>
      <label class="member-contact-check"><input type="checkbox" name="contactShare"><span>Share my WhatsApp link with approved members once my account is approved.</span></label>
     </div>
    </details>
    <details class="contact-channel signup-contact-choice" data-channel="telegram">
     <summary class="local-action contact-channel-toggle">${channelIcon('telegram')} Telegram</summary>
     <p>Once your account is approved, go to <strong>My profile → Message options</strong> to connect Telegram and allow contact requests. No username or phone number needed.</p>
    </details>
   </div>
  </fieldset>`;
 }
 function choice(form){
  const share=!!form.querySelector('[name="contactShare"]')?.checked;
  return share?{share:true,whatsapp:form.querySelector('[name="contactWhatsapp"]').value.trim(),telegram:form.querySelector('[name="contactTelegram"]')?.value.trim()||''}:{share:false};
 }
 const channelNames={whatsapp:'WhatsApp',telegram:'Telegram'};
 const icons={
  whatsapp:'<path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.5l-4.4 1.1 1.2-4.2a8.5 8.5 0 1 1 15.8-4.4Z"/><path d="M9 8.8c-.5.3-.8.9-.6 1.5.5 1.9 2.2 3.6 4.1 4.1.6.2 1.2-.1 1.5-.6l.3-.6-1.4-.7-.6.6a6.9 6.9 0 0 1-2.5-2.5l.6-.6-.7-1.4-.7.2Z"/>',
  telegram:'<path d="m21 4-5 16-5-5-4 3v-5l-4-2 18-7Z"/><path d="m7 13 10-5-6 7"/>'
 };
 function channelIcon(channel){
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[channel]}</svg>`;
 }
 function channelPanel(channel,connected,requests,canonical){
  const name=channelNames[channel],wa=channel==='whatsapp';
  const requestSetup=wa?'':requests
   ?'<section class="contact-request-setup" data-request-setup><p>Approved members can ask to message you. You can accept or decline in Telegram. No username or phone number is shared.</p><button type="button" class="local-action" data-pair-contact></button><a class="local-action" hidden data-open-contact-bot target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-external>Open Telegram</a><p role="status"></p></section>'
   :canonical
    ?'<p role="status">Telegram contact requests are temporarily unavailable. You don’t need to add a username. Try again later, or use the optional direct chat below.</p>'
    :`<section class="contact-request-setup"><p>Set up Telegram contact requests on www.auronet2.com. You don’t need to share a username or phone number. You may need to sign in there.</p><a class="local-action" href="${telegramSetupOrigin}/profile/?edit=contact&amp;messaging=telegram" target="_blank" rel="noopener noreferrer" data-external>Set up Telegram on AuroNet2</a></section>`;
  const editor=`<form class="contact-channel-editor" novalidate>
    <label>${wa?'WhatsApp number with country code':'Telegram username or profile link'}<input name="contactValue" ${wa?'type="tel" maxlength="40" placeholder="+91 …"':'maxlength="100" placeholder="@username or t.me/username" autocapitalize="none" spellcheck="false"'} autocomplete="off"></label>
    <div class="contact-channel-actions"><button type="submit" class="local-action">${wa?'Agree and enable':'Agree and share username'}</button><button type="button" class="local-action" data-disable hidden>Turn off ${wa?name:'direct chat'}</button></div>
   </form>`;
  const direct=`<p>Let approved members open a direct chat with your public @username, without sharing your phone number.</p>
   ${connected?'<p>Telegram sends basic profile details, but AuroNet2 uses only your @username. It won’t change your sign-in.</p><button type="button" class="local-action" data-connect-telegram>Find my Telegram username</button><p data-import-status role="status"></p>':''}
   ${editor}<p data-status role="status"></p>`;
  return `<section class="contact-channel" data-channel="${channel}">
  <button type="button" class="local-action contact-channel-toggle" aria-expanded="false" aria-controls="channel-${channel}" data-open>${channelIcon(channel)}<span data-toggle-text></span></button>
  <div id="channel-${channel}" class="contact-channel-panel" data-panel hidden>
   ${wa?'<p>Enter your WhatsApp number with its country code. If you agree and enable it, approved AuroNet2 members can see your number when they choose to message you.</p>'+editor:requestSetup+'<details class="contact-direct-option" data-direct-option><summary>Direct chat with a username (optional)</summary>'+direct+'</details>'}
   ${wa?'<p data-status role="status"></p>':''}
  </div></section>`;
 }
 function author(name,postId,commentId,enabled){
  return !enabled||!id.test(postId)||commentId&&!id.test(commentId)?esc(name):
   `<button type="button" class="member-contact-author" data-contact-author="${postId}" ${commentId?'data-contact-comment="'+commentId+'"':''} aria-haspopup="dialog" aria-label="Message options for ${esc(name)}">${esc(name)}</button>`;
 }
 function requestMessage(body,endpoint){
  const form=document.createElement('form');form.className='contact-request-compose';
  form.innerHTML='<label>Your message<textarea name="note" rows="3" maxlength="1000" required></textarea></label><p>The recipient will see your AuroNet2 name in Telegram. Your message stays on AuroNet2 and is only shown if they accept.</p><button class="local-action" type="submit">Send contact request</button><p role="status"></p>';
  const field=form.elements.note,send=form.querySelector('button'),status=form.querySelector('[role=status]');
  form.onsubmit=async event=>{
   event.preventDefault();if(send.disabled||!field.value.trim())return;
   send.disabled=true;status.textContent='Sending…';
   try{
    await window.AuroSecurity.request(endpoint,{method:'POST',data:{message:field.value.trim()}});
    form.replaceChildren();const success=document.createElement('p');success.setAttribute('role','status');success.textContent='Request sent. They can accept or decline in Telegram.';form.append(success);
   }catch(error){status.textContent=error.message;send.disabled=false;}
  };
  body.append(form);field.focus();
 }
 function bindContactRequestSetup(root,state,changed){
  const button=root.querySelector('[data-pair-contact]'),open=root.querySelector('[data-open-contact-bot]'),status=root.querySelector('[role=status]');
  const api='/api/profile/telegram-contact-requests',request=(path,options)=>window.AuroSecurity.request(api+path,options);
  function render(){
   button.textContent=state.enabled?'Turn off contact requests':state.confirm?'Allow contact requests':state.pending?'Check connection':'Connect to the Telegram bot';
   button.disabled=!state.enabled&&!state.configured;
   if(state.confirm||state.enabled)open.hidden=true;
   button.hidden=!open.hidden;
   status.textContent=state.enabled?(state.configured?'Contact requests are on.':'The bot is currently unavailable.'):state.confirm?'Telegram is connected. Allow requests to finish.':state.pending?'Tap Start in Telegram, then return to check the connection.':'';
   changed(!!state.enabled);
  }
  open.onclick=()=>{open.hidden=true;render();};
  button.onclick=async()=>{
   if(button.disabled)return;button.disabled=true;
   try{
    if(state.enabled){await request('/disable',{method:'POST',data:{}});state={configured:state.configured};open.hidden=true;}
    else if(state.confirm){await request('/confirm',{method:'POST',data:{}});state={configured:true,enabled:true};}
    else{
     if(state.pending){state=await request('');if(state.confirm||state.enabled||state.pending&&open.getAttribute('href')){render();return;}open.hidden=true;}
     const {url}=await request('/start',{method:'POST',data:{}}),target=new URL(url);
     if(target.origin!=='https://t.me'||!/^\/[A-Za-z0-9_]+bot$/i.test(target.pathname)||!(/^[A-Za-z0-9_-]{43}$/).test(target.searchParams.get('start')||''))throw Error('Telegram connection is unavailable.');
     open.href=target.href;open.hidden=false;state={configured:true,pending:true};open.focus();
    }
    render();
   }catch(error){status.textContent=error.message;button.disabled=false;}
  };
  render();
 }
 function bindSearchVisibility(root,enabled){
  const button=root.querySelector('button'),status=root.querySelector('[role=status]');
  function render(){button.textContent=enabled?'Stop letting members find me':'Allow members to find me';status.textContent=enabled?'Members can find you by your display name.':'Name search is off.';}
  button.onclick=async()=>{
   if(button.disabled)return;
   button.disabled=true;
   try{({enabled}=await window.AuroSecurity.request('/api/profile/member-search',{method:'PUT',data:{enabled:!enabled}}));render();}
   catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  };
  render();
 }
 async function openAuthor(button){
  const postId=button.dataset.contactAuthor,commentId=button.dataset.contactComment;
  if(!id.test(postId)||commentId&&!id.test(commentId))return;
  return openContact(button.textContent.trim(),'/api/posts/'+postId+(commentId?'/comments/'+commentId:'')+'/contact',()=>{if(button.isConnected)button.focus();});
 }
 function openByMember(member,name,button,channel){
  if(!/^(?:owner|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(member)||typeof name!=='string')return;
  return openContact(name,'/api/member-search/'+member+'/contact',()=>{if(button?.isConnected)button.focus();},channel);
 }
 async function openContact(name,endpoint,onClose,channel){
  if(document.querySelector('.member-contact-dialog'))return;
  const dialog=document.createElement('dialog');dialog.className='member-contact-dialog';dialog.setAttribute('aria-labelledby','member-contact-title');
  dialog.innerHTML=`<header><h2 id="member-contact-title">Message ${esc(name)}</h2><button type="button" data-close>Close</button></header><div data-contact-links><p role="status">Checking shared contact links…</p></div>`;
  const close=dialog.querySelector('[data-close]');close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();onClose();},{once:true});
  document.body.append(dialog);dialog.showModal();close.focus();
  const body=dialog.querySelector('[data-contact-links]');
  try{
   const {links,telegramRequest}=await window.AuroSecurity.request(endpoint);
   if(!dialog.isConnected)return;
   body.replaceChildren();
   const labels={whatsapp:'Message on WhatsApp',telegram:'Message on Telegram'};
   for(const {kind,href} of links){
    if(channel==='telegram'&&kind!=='telegram')continue;
    if(!labels[kind]||!(kind==='whatsapp'?/^https:\/\/wa\.me\/[1-9][0-9]{6,14}$/:/^https:\/\/t\.me\/[a-zA-Z0-9_]{5,32}$/).test(href))continue;
    const a=document.createElement('a');a.className='local-action';a.href=href;a.textContent=labels[kind];a.target='_blank';a.rel='noopener noreferrer';a.dataset.external='';body.append(a);
   }
   if(telegramRequest===true){
    const request=document.createElement('button');request.type='button';request.className='local-action';request.textContent='Request contact on Telegram';request.onclick=()=>{request.remove();requestMessage(body,endpoint);};body.append(request);
   }
   if(!body.children.length){const p=document.createElement('p');p.textContent=channel==='telegram'?'Telegram isn’t available for this member.':'This member hasn’t shared a WhatsApp or Telegram link.';body.append(p);}
  }catch(error){if(dialog.isConnected)body.textContent=error.message;}
 }
 function messagingReady({contact,contactRequests}){
  return Boolean(contact?.share&&(contact.whatsapp||contact.telegram)||contactRequests?.enabled);
 }
 async function openMessaging(button,openPeople){
  if(button.disabled||document.querySelector('.messaging-setup-dialog'))return;
  button.disabled=true;
  let state;
  try{state=await window.AuroSecurity.request('/api/profile/contact');}catch{}finally{button.disabled=false;}
  if(!button.isConnected||button.closest('[hidden]'))return;
  if(state&&messagingReady(state)){openPeople();return;}
  const dialog=document.createElement('dialog');dialog.className='member-contact-dialog messaging-setup-dialog';
  dialog.setAttribute('aria-labelledby','messaging-setup-title');
  dialog.innerHTML='<header><h2 id="messaging-setup-title">Set up messaging</h2><button type="button" data-close>Close</button></header><div data-messaging-setup></div><div data-contact-links><button type="button" class="local-action" data-continue-messaging hidden>Find someone to message</button></div>';
  const close=dialog.querySelector('[data-close]'),next=dialog.querySelector('[data-continue-messaging]');
  let proceed=false;
  close.onclick=()=>dialog.close();
  next.onclick=()=>{proceed=true;dialog.close();};
  dialog.addEventListener('close',()=>{dialog.remove();if(!button.isConnected||button.closest('[hidden]'))return;if(proceed)openPeople();else button.focus();},{once:true});
  document.body.append(dialog);dialog.showModal();close.focus();
  await bindProfile(dialog.querySelector('[data-messaging-setup]'),{state,onReady:ready=>{next.hidden=!ready;}});
 }
 async function bindProfile(root,options={}){
  if(!root||root.dataset.bound)return;root.dataset.bound='true';
  root.innerHTML='<p role="status">Loading your message options…</p>';
  const request=(path,opts)=>window.AuroSecurity.request(path,opts);
  const contactPath='/api/profile/contact',importPath='/api/profile/telegram/';
  try{
   const {contact,telegramAutofill,contactRequests,findByName}=options.state||await request(contactPath);if(!root.isConnected)return;
   const query=new URLSearchParams(location.search);
   root.innerHTML=`<div class="member-contact-profile"><p>Messaging is optional. You can turn either option off at any time. AuroNet2 can’t read your chats or contacts.</p><div class="contact-channels">${channelPanel('whatsapp',false)}${channelPanel('telegram',telegramAutofill,contactRequests,location.origin===telegramSetupOrigin)}</div><section class="contact-request-setup member-search-setting" data-member-search-setting><h3>Find me by name</h3><p>Let approved members find your display name in search and use the messaging options you’ve enabled. Nothing is listed unless you allow it.</p><button type="button" class="local-action"></button><p role="status"></p></section></div>`;
   const searchSetting=root.querySelector('[data-member-search-setting]');if(searchSetting)bindSearchVisibility(searchSetting,!!findByName);
   let saved=contact,busy=false,requestsEnabled=!!contactRequests?.enabled;
   const channels={};
   const name=channel=>channelNames[channel];
   const show=(ui,open)=>{
    ui.panel.hidden=!open;ui.open.setAttribute('aria-expanded',String(open));
   };
   function sync(){
    options.onReady?.(messagingReady({contact:saved,contactRequests:{enabled:requestsEnabled}}));
    for(const [channel,ui] of Object.entries(channels)){
     ui.label.textContent=(saved[channel]||channel==='telegram'&&requestsEnabled?'Manage ':'Enable ')+name(channel);
     ui.disable.hidden=!saved[channel];
     ui.field.disabled=ui.submit.disabled=ui.open.disabled=busy;
     ui.disable.disabled=busy;if(ui.connect)ui.connect.disabled=busy;
    }
   }
   async function update(channel,disable=false){
    if(busy)return;
    const ui=channels[channel],value=disable?'':ui.field.value.trim();
    if(!disable&&!value){ui.status.textContent=channel==='whatsapp'?'Enter your WhatsApp number with a + and country code.':'Enter your public Telegram username or profile link.';ui.field.focus();return;}
    busy=true;sync();ui.status.textContent='Saving…';
    try{
     const previous=saved;
     ({contact:saved}=await request(contactPath,{method:'PUT',data:{channel,value}}));
     for(const [other,element] of Object.entries(channels)){
      if(other===channel||element.field.value===(previous[other]||''))element.field.value=saved[other]||'';
     }
     ui.status.textContent=disable?(channel==='telegram'?'Direct Telegram chat':name(channel))+' is off.':(channel==='telegram'?'Direct Telegram chat':name(channel))+' enabled. Approved members can open a chat with you.';
    }catch(error){ui.status.textContent=error.message;}finally{busy=false;sync();}
   }
   for(const channel of Object.keys(channelNames)){
    const section=root.querySelector('[data-channel="'+channel+'"]'),q=selector=>section.querySelector(selector),form=q('form');
    const ui=channels[channel]={direct:channel==='telegram'?q('[data-direct-option]'):null,open:q('[data-open]'),label:q('[data-toggle-text]'),panel:q('[data-panel]'),status:q('[data-status]'),field:form.elements.contactValue,submit:q('[type=submit]'),disable:q('[data-disable]'),connect:q('[data-connect-telegram]'),importStatus:q('[data-import-status]')};
    ui.field.value=saved[channel]||'';
    ui.open.onclick=()=>show(ui,ui.panel.hidden);
    form.onsubmit=event=>{event.preventDefault();return update(channel);};
    ui.disable.onclick=()=>update(channel,true);
   }
   sync();
   if(contactRequests)bindContactRequestSetup(root.querySelector('[data-request-setup]'),contactRequests,enabled=>{requestsEnabled=enabled;sync();});
   const telegram=channels.telegram;
   if(query.get('edit')==='contact'&&query.get('messaging')==='telegram')show(telegram,true);
   if(!telegram.connect)return;
   telegram.connect.onclick=async()=>{
    if(busy)return;
    busy=true;sync();telegram.importStatus.textContent='Opening Telegram…';
    try{
     const data={};
     for(const [channel,ui] of Object.entries(channels))if(ui.field.value!==(saved[channel]||''))data[channel]=ui.field.value;
     const {url}=await request(importPath+'start',{method:'POST',data});
     const target=new URL(url);
     if(target.origin!=='https://oauth.telegram.org'||target.pathname!=='/auth')throw Error('Telegram could not be opened safely.');
     location.assign(target.href);
    }catch(error){telegram.importStatus.textContent=error.message;busy=false;sync();}
   };
   const result=query.get('telegram');
   if(!result)return;
   show(telegram,true);if(telegram.direct)telegram.direct.open=true;
   const feedback={missing:'Telegram didn’t return a public username.'+(contactRequests?.configured?' You can still use contact requests without one.':' You can add one in Telegram Settings, or skip direct chat.'),cancelled:'Telegram connection was cancelled. You can enter your public username yourself.',expired:'The Telegram request expired. Try again or paste your public profile link.',failed:'Your Telegram username wasn’t imported. Try again or paste your public profile link.'};
   telegram.importStatus.textContent=result==='ready'?'Checking your Telegram username…':feedback[result]||feedback.failed;
   busy=true;sync();
   try{
    const {username,draft}=await request(importPath+'take',{method:'POST',data:{}});
    if(!root.isConnected)return;
    for(const [channel,ui] of Object.entries(channels))if(typeof draft?.[channel]==='string'){ui.field.value=draft[channel];show(ui,true);}
    if(result==='ready'){
     if(!/^[A-Za-z0-9_]{5,32}$/.test(username||'')){telegram.importStatus.textContent=feedback.expired;return;}
     if(typeof draft?.telegram!=='string'){telegram.field.value=username;telegram.importStatus.textContent='Telegram username filled in. Check it, then choose Agree and share username if you want to share it.';}
     else{telegram.importStatus.textContent='Your draft was kept. Telegram confirmed @'+username+'; you can enter that instead if you prefer.';}
    }
   }catch{if(result==='ready')telegram.importStatus.textContent=feedback.failed;}
   finally{
    busy=false;sync();
    query.delete('telegram');history.replaceState(null,'',location.pathname+(query.toString()?'?'+query.toString():'')+location.hash);
   }
  }catch(error){
   if(!root.isConnected)return;
   delete root.dataset.bound;
   root.innerHTML='<p data-status role="status"></p><button type="button" class="local-action" data-contact-retry>Try again</button>';
   root.querySelector('[data-status]').textContent=error.message;
   root.querySelector('[data-contact-retry]').onclick=()=>bindProfile(root,{...options,state:undefined});
  }
 }
 document.addEventListener('click',event=>{const button=event.target.closest?.('[data-contact-author]');if(button){event.preventDefault();openAuthor(button);}});
 window.AuroMemberContact={choice,signupFields,author,bindProfile,openByMember,openMessaging,messagingReady};
})();
