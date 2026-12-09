(() => {
 const labels={activity:['All Auronet2 activity','All posts, comments, reactions, events, listings, groups, photos, suggestions and new members. Includes activity on other people’s posts and overrides individual choices below for owner alerts.'],approval:['Account approval & welcome','Sent by email before phone notifications can be enabled.'],reactions:['Reactions to my posts','When someone likes or reacts to a story you shared.'],comments:['Comments on my posts','When someone adds to a conversation you started.'],news:['New community posts & news','New posts on the community board and new News & Notes issues.'],events:['New events','When a community event is first published.'],bulletins:['Important community bulletins','Important announcements marked by an administrator.'],applications:['New applications','Private alerts for the site owner.']};
 function telegramMarkup(state){
  return state?.configured||state?.enabled?'<section class="notification-intro telegram-reply-settings" aria-labelledby="telegram-replies-title"><h2 id="telegram-replies-title">Telegram reply alerts</h2><p>Get a private Telegram alert when someone replies to one of your posts. Alerts link back to AuroNet2 and never include the reply text.</p><button type="button" class="local-action" data-telegram-action></button><a hidden class="local-action" data-telegram-bot target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-external>Open Telegram</a> <p role="status" aria-live="polite" data-telegram-status></p></section>':'';
 }
 function bindTelegram(root,state){
  const card=root.querySelector('.telegram-reply-settings');if(!card)return;
  const action=card.querySelector('[data-telegram-action]'),link=card.querySelector('[data-telegram-bot]'),notice=card.querySelector('[data-telegram-status]');
  const endpoint='/api/notification-preferences/telegram';let started=false;
  function render(){
   action.hidden=!state.configured&&!state.enabled;
   action.textContent=state.enabled?'Turn off Telegram alerts':state.confirm?'Turn on reply alerts':started?'Check Telegram connection':'Connect Telegram for replies';
   notice.textContent=state.enabled?(state.configured?'Reply alerts are on.':'Telegram delivery is currently unavailable.'):state.confirm?(state.username?'Telegram account: @'+state.username+'. Confirm to turn on alerts.':'Telegram is connected. Confirm to turn on alerts.'):started?'Open Telegram, tap Start, then come back and check the connection.':'Reply alerts are off.';
   if(state.confirm||state.enabled)link.hidden=true;
  }
  render();
  action.onclick=async()=>{
   action.disabled=true;
   try{
    if(state.enabled){await window.AuroSecurity.request(endpoint+'/disable',{method:'POST',data:{}});state={...state,enabled:false,confirm:false};started=false;}
    else if(state.confirm){await window.AuroSecurity.request(endpoint+'/confirm',{method:'POST',data:{}});state={...state,enabled:true,confirm:false};}
    else {
     if(started){state=await window.AuroSecurity.request(endpoint);if(state.pending||state.confirm||state.enabled){render();return;}started=false;}
     const {url}=await window.AuroSecurity.request(endpoint+'/start',{method:'POST',data:{}}),target=new URL(url);
     if(target.origin!=='https://t.me'||!/^\/[A-Za-z0-9_]+bot$/i.test(target.pathname)||!(/^[A-Za-z0-9_-]{43}$/).test(target.searchParams.get('start')||''))throw new Error('Telegram connection is unavailable.');
     link.href=target.href;link.hidden=false;started=true;
    }
    render();
   }catch(error){notice.textContent=error.message;}
   finally{action.disabled=false;}
  };
 }
 function markup(){return '<section class="notification-settings" data-notification-settings><p role="status">Loading your notification preferences…</p></section>';}
 async function bind(root=document.querySelector('[data-notification-settings]')){
  if(!root)return;
  try{
   const result=await window.AuroSecurity.request('/api/notification-preferences');if(!root.isConnected)return;let prefs=result.preferences;
   root.innerHTML=`<form class="notification-form"><div class="notification-intro"><h2>Stay connected, your way.</h2><p>Choose email, phone notifications, or both. You’re in control.</p>${result.emailConfigured?'':'<p role="status">Email delivery needs attention. Phone notifications work independently.</p>'}</div>${window.AuroPush.markup()}<div class="notification-options"><div class="notification-option notification-column-headings"><span>Notify me about</span><span>Email</span><span>Phone</span></div>${Object.entries(labels).filter(([event])=>!['applications','activity'].includes(event)||result.owner).map(([event,[title,description]])=>`<div class="notification-option"><div><strong>${title}</strong><p>${description}</p></div><label class="notification-check"><span class="sr-only">${title} by email</span><input type="checkbox" name="${event}-email" ${prefs.events[event].email?'checked':''}></label>${event==='approval'?'<span class="notification-email-only" aria-label="Approval notifications use email">—</span>':`<label class="notification-check"><span class="sr-only">${title} by phone notification</span><input type="checkbox" name="${event}-push" ${prefs.events[event].push?'checked':''}></label>`}</div>`).join('')}</div><p class="notification-phone-note">Phone choices apply to your connected devices. Use “Turn off on this device” to disconnect only this browser or app.</p><div class="notification-save"><button type="submit" class="local-action">Save preferences</button><p role="status" aria-live="polite" data-notification-status></p></div></form>${telegramMarkup(result.telegram)}`;
   const form=root.querySelector('form'),status=root.querySelector('[data-notification-status]'),button=form.querySelector('[type=submit]');
   async function save(){const data=new FormData(form),events=Object.fromEntries(Object.keys(labels).map(event=>[event,{email:['applications','activity'].includes(event)&&!result.owner?false:data.has(event+'-email'),push:event==='approval'||['applications','activity'].includes(event)&&!result.owner?false:data.has(event+'-push')}]));const saved=await window.AuroSecurity.request('/api/notification-preferences',{method:'PUT',data:{events}});prefs=saved.preferences;}
   bindTelegram(root,result.telegram);
   window.AuroPush.bind(root.querySelector('[data-push-device]'),async()=>{if(!Object.keys(labels).some(event=>form.elements[event+'-push']?.checked))for(const event of ['reactions','comments','bulletins',...(result.owner?['applications','activity']:[])])form.elements[event+'-push'].checked=true;await save();status.textContent='Phone notification choices saved.';});
   form.onsubmit=async event=>{event.preventDefault();button.disabled=true;button.textContent='Saving…';button.classList.remove('is-saved');status.textContent='';try{await save();button.textContent='Saved';button.classList.add('is-saved');status.textContent='Your notification preferences have been saved.';}catch(error){button.textContent='Save preferences';status.textContent=error.message;}finally{button.disabled=false;}};
   form.addEventListener('input',()=>{if(!button.disabled){button.textContent='Save preferences';button.classList.remove('is-saved');}});
  }catch(error){root.textContent=error.message;}
 }
 async function offerAfterLogin(session){
  if(!session?.authenticated||!['Admin','Moderator','User'].includes(session.role)||/^\/(?:sign-in|create-account|forgot-password|account|account-action|notifications)(?:\/|$)/.test(location.pathname))return;
  // A prior browser permission choice is already an answer, even in a new sign-in session.
  if(['granted','denied'].includes(window.Notification?.permission))return;
  try{if(sessionStorage.getItem('auronet:push-invited'))return;}catch{}
  try{
   const config=await window.AuroSecurity.request('/api/push'),social=!!document.querySelector('meta[name="auronet-app"][content="social"]');
   if(window.AuroPush.invitationHandled?.(config))return;
   if(navigator.serviceWorker?.getRegistration){for(const scope of social?['/aurosocial/','/social/']:['/']){const registration=await navigator.serviceWorker.getRegistration(scope),subscription=await registration?.pushManager.getSubscription();if(subscription&&config.devices.some(device=>device.endpoint===subscription.endpoint)){window.AuroPush.rememberInvitation?.(config);return;}}}
   if(document.querySelector('.push-welcome-dialog')||document.querySelector('dialog[open]'))return;
   const dialog=document.createElement('dialog');dialog.className='push-welcome-dialog';dialog.setAttribute('aria-labelledby','push-welcome-title');
   dialog.innerHTML='<header><span class="push-welcome-symbol" aria-hidden="true">'+(social?'◎':'◉')+'</span><span>YOUR COMMUNITY, WITH YOU</span></header><h2 id="push-welcome-title">Stay in the conversation.</h2><p>Get replies, reactions and important community updates on this device. You choose what you receive, and you can turn them off any time.</p>'+window.AuroPush.markup()+'<footer><button type="button" data-push-later>Not now</button><a href="/notifications/" data-push-choices>Choose what I receive</a></footer>';
   document.body.append(dialog);let enabled=false;dialog.querySelector('[data-push-later]').onclick=()=>dialog.close();dialog.querySelector('[data-push-choices]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{window.AuroPush.rememberInvitation?.(config,enabled?'handled':'later');dialog.remove();},{once:true});
   await window.AuroPush.bind(dialog.querySelector('[data-push-device]'),async()=>{const value=await window.AuroSecurity.request('/api/notification-preferences'),events=value.preferences.events;if(!Object.values(events).some(event=>event.push)){for(const event of ['reactions','comments','bulletins',...(value.owner?['applications','activity']:[])])events[event].push=true;await window.AuroSecurity.request('/api/notification-preferences',{method:'PUT',data:{events}});}enabled=true;window.AuroPush.rememberInvitation?.(config);dialog.querySelector('[data-push-later]').textContent='Done';});
   if(document.querySelector('dialog[open]')){dialog.remove();return;}
   dialog.showModal();try{sessionStorage.setItem('auronet:push-invited','1');}catch{}
  }catch{} // An unavailable notification service must never prevent sign-in or browsing.
 }
 window.AuroNotifications={markup,bind,offerAfterLogin};
 if(window.AuroSecurity?.ready)window.AuroSecurity.ready.then(offerAfterLogin).catch(()=>{});
})();
