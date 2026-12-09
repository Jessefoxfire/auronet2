(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const id=/^[a-f0-9-]{36}$/;
 function fields(contact={},editing=false){
  return `<fieldset class="member-contact-fields"><legend>${editing?'Contact details':'Message options (optional)'}</legend><p>Add only the details you want approved AuroNet2 members to see when they tap your name. A WhatsApp link reveals the phone number you enter. ${editing?'You can share either option and turn sharing off here anytime.':'Leave both blank if you prefer not to share.'}</p><label>WhatsApp number with country code<input type="tel" name="contactWhatsapp" maxlength="40" placeholder="+91 …" autocomplete="off" value="${esc(contact.whatsapp||'')}"></label><label>Telegram username<input name="contactTelegram" maxlength="33" placeholder="@username" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(contact.telegram||'')}"></label><label class="member-contact-check"><input type="checkbox" name="contactShare" ${contact.share?'checked':''}><span>${editing?'I agree to share these contact links with approved AuroNet2 members.':'Share these contact links with approved members. I can turn this off in my profile.'}</span></label></fieldset>`;
 }
 function choice(form){
  const share=!!form.querySelector('[name="contactShare"]')?.checked;
  if(!share)return {share:false};
  return{share:true,whatsapp:form.querySelector('[name="contactWhatsapp"]').value.trim(),telegram:form.querySelector('[name="contactTelegram"]').value.trim()};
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
   const {contact}=await window.AuroSecurity.request('/api/profile/contact');if(!root.isConnected)return;
   root.innerHTML=`<form class="member-contact-profile">${fields(contact,true)}<button type="submit" class="local-action">Save message options</button><p data-status role="status" aria-live="polite"></p></form>`;
   const form=root.querySelector('form'),status=form.querySelector('[data-status]'),button=form.querySelector('[type=submit]'),fieldset=form.querySelector('fieldset');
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
