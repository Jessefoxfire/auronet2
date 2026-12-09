(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const id=/^[a-f0-9-]{36}$/;
 function fields(contact={},editing=false,telegramAutofill=false){
  return `<fieldset class="member-contact-fields"><legend>${editing?'Contact details':'Message options (optional)'}</legend><p>Add only the details you want approved AuroNet2 members to see when they tap your name. A WhatsApp link reveals the phone number you enter. ${editing?'You can share either option and turn sharing off here anytime.':'Leave both blank if you prefer not to share.'}</p><label>WhatsApp number with country code<input type="tel" name="contactWhatsapp" maxlength="40" placeholder="+91 …" autocomplete="off" value="${esc(contact.whatsapp||'')}"></label><label>Telegram username${editing?' or profile link':''}<input name="contactTelegram" maxlength="${editing?100:33}" placeholder="${editing?'@username or t.me/username':'@username'}" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(contact.telegram||'')}"></label>${telegramAutofill?'<button type="button" class="local-action member-contact-import" data-connect-telegram>Connect Telegram</button><p class="member-contact-import-feedback" data-import-status role="status" aria-live="polite"></p>':''}<label class="member-contact-check"><input type="checkbox" name="contactShare" ${contact.share?'checked':''}><span>${editing?'I agree to share these contact links with approved AuroNet2 members.':'Share these contact links with approved members. I can turn this off in my profile.'}</span></label></fieldset>`;
 }
 function choice(form){
  const share=!!form.querySelector('[name="contactShare"]')?.checked;
  if(!share)return {share:false};
  return{share:true,whatsapp:form.querySelector('[name="contactWhatsapp"]').value.trim(),telegram:form.querySelector('[name="contactTelegram"]').value.trim()};
 }
 function bindTelegramImport(form,status){
  const button=form.querySelector('[data-connect-telegram]');
  button.onclick=async()=>{
   if(button.disabled)return;
   button.disabled=true;status.textContent='Opening Telegram…';
   try{
    const {url}=await window.AuroSecurity.request('/api/profile/telegram/start',{method:'POST',data:{}});
    const target=new URL(url);
    if(target.origin!=='https://oauth.telegram.org'||target.pathname!=='/auth')throw Error('Telegram could not be opened safely.');
    location.assign(target.href);
   }catch(error){status.textContent=error.message;button.disabled=false;}
  };
  const query=new URLSearchParams(location.search),result=query.get('telegram');
  if(!result)return;
  query.delete('telegram');history.replaceState(null,'',location.pathname+'?'+query.toString()+location.hash);
  const feedback={missing:'Telegram didn’t return a public username. You can leave this blank or add a username in Telegram Settings.',cancelled:'Nothing changed. You can enter your Telegram username yourself.',expired:'The Telegram request expired. Please try again.',failed:'Telegram returned you here, but the username wasn’t imported. Try Connect Telegram again or paste your profile link.'};
  if(result!=='ready'){status.textContent=feedback[result]||feedback.failed;return;}
  const field=form.elements.contactTelegram,previous=field.value;
  window.AuroSecurity.request('/api/profile/telegram/take',{method:'POST',data:{}}).then(({username})=>{
   if(!form.isConnected)return;
   if(!/^[A-Za-z0-9_]{5,32}$/.test(username)){status.textContent=feedback.expired;return;}
   if(field.value!==previous)return;
   field.value=username;status.textContent='Telegram username filled in. Review it and save to share.';
  }).catch(()=>{if(form.isConnected)status.textContent=feedback.failed;});
 }
 function signupFields(){return `<details class="member-contact-signup"><summary>Set how members can message you (optional)</summary>${fields()}</details>`;}
 function author(name,postId,commentId,enabled){
  return !enabled||!id.test(postId)||commentId&&!id.test(commentId)?esc(name):
   `<button type="button" class="member-contact-author" data-contact-author="${postId}" ${commentId?'data-contact-comment="'+commentId+'"':''} aria-haspopup="dialog" aria-label="Message options for ${esc(name)}">${esc(name)}</button>`;
 }
 async function openAuthor(button){
  const postId=button.dataset.contactAuthor,commentId=button.dataset.contactComment;
  if(!id.test(postId)||commentId&&!id.test(commentId)||document.querySelector('.member-contact-dialog'))return;
  const dialog=document.createElement('dialog');dialog.className='member-contact-dialog';dialog.setAttribute('aria-labelledby','member-contact-title');
  dialog.innerHTML=`<header><h2 id="member-contact-title">Message ${esc(button.textContent.trim())}</h2><button type="button" data-close>Close</button></header><div data-contact-links><p role="status">Checking shared contact links…</p></div>`;
  const close=dialog.querySelector('[data-close]');close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus();},{once:true});
  document.body.append(dialog);dialog.showModal();close.focus();
  const body=dialog.querySelector('[data-contact-links]');
  try{
   const {links}=await window.AuroSecurity.request('/api/posts/'+postId+(commentId?'/comments/'+commentId:'')+'/contact');
   if(!dialog.isConnected)return;
   body.replaceChildren();
   const labels={whatsapp:'Message on WhatsApp',telegram:'Message on Telegram'};
   for(const {kind,href} of links){
    if(!labels[kind]||!(kind==='whatsapp'?/^https:\/\/wa\.me\/[1-9][0-9]{6,14}$/:/^https:\/\/t\.me\/[a-zA-Z0-9_]{5,32}$/).test(href))continue;
    const a=document.createElement('a');a.className='local-action';a.href=href;a.textContent=labels[kind];a.target='_blank';a.rel='noopener noreferrer';a.dataset.external='';body.append(a);
   }
   if(!body.children.length){const p=document.createElement('p');p.textContent='This member hasn’t shared a WhatsApp or Telegram link.';body.append(p);}
  }catch(error){if(dialog.isConnected)body.textContent=error.message;}
 }
 async function bindProfile(root){
  if(!root||root.dataset.bound)return;root.dataset.bound='true';
  root.innerHTML='<p role="status">Loading your message options…</p>';
  try{
   const {contact,telegramAutofill}=await window.AuroSecurity.request('/api/profile/contact');if(!root.isConnected)return;
   root.innerHTML=`<form class="member-contact-profile">${fields(contact,true,telegramAutofill)}<button type="submit" class="local-action">Save message options</button><p data-status role="status" aria-live="polite"></p></form>`;
   const form=root.querySelector('form'),status=form.querySelector('[data-status]'),button=form.querySelector('[type=submit]'),fieldset=form.querySelector('fieldset');
   if(telegramAutofill)bindTelegramImport(form,form.querySelector('[data-import-status]')||status);
   let sharing=contact.share;
   form.onsubmit=async event=>{
    event.preventDefault();if(button.disabled)return;
    const data=choice(form);
    if(!data.share&&!sharing&&(form.elements.contactWhatsapp.value.trim()||form.elements.contactTelegram.value.trim())){
     status.textContent='Tick the consent box to save and share your contact links.';form.elements.contactShare.focus();return;
    }
    button.disabled=true;fieldset.disabled=true;status.textContent='Saving…';
    try{
     const r=await window.AuroSecurity.request('/api/profile/contact',{method:'PUT',data});
     sharing=r.contact.share;form.elements.contactShare.checked=sharing;
     form.elements.contactWhatsapp.value=r.contact.whatsapp;form.elements.contactTelegram.value=r.contact.telegram;
     status.textContent=sharing?'Saved. Approved members can open your contact links.':'Saved. Your contact links aren’t shared.';
    }catch(error){status.textContent=error.message;}finally{button.disabled=false;fieldset.disabled=false;}
   };
  }catch(error){
   if(!root.isConnected)return;
   delete root.dataset.bound;
   root.innerHTML='<p data-status role="status"></p><button type="button" class="local-action" data-contact-retry>Try again</button>';
   root.querySelector('[data-status]').textContent=error.message;
   root.querySelector('[data-contact-retry]').onclick=()=>bindProfile(root);
  }
 }
 document.addEventListener('click',event=>{const button=event.target.closest?.('[data-contact-author]');if(button){event.preventDefault();openAuthor(button);}});
 window.AuroMemberContact={choice,signupFields,author,bindProfile};
})();
