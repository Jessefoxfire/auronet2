(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let dialog,busy=false;
 function open(){
  if(dialog?.isConnected){dialog.showModal();return;}
  const id=crypto.randomUUID();dialog=document.createElement('dialog');dialog.className='suggestion-dialog';dialog.setAttribute('aria-labelledby','suggestion-title');
  dialog.innerHTML=`<form class="local-form"><header><div><span class="eyebrow">HELP SHAPE AURONET2</span><h2 id="suggestion-title">Make a suggestion</h2></div><button type="button" data-close aria-label="Close suggestion box">Close</button></header><p>Suggest changes, improvements or additions. We’d love to hear your ideas.</p><label>What kind of suggestion?<select name="category"><option value="Improvement">Improvement</option><option value="Change">Change</option><option value="Addition">Addition</option><option value="Other">Other</option></select></label><label>Your suggestion<textarea name="text" rows="6" maxlength="2000" required placeholder="What would make Auronet2 better for you?"></textarea></label><p class="suggestion-privacy">Sent privately to the site owner with your name and account email address.</p><footer><button class="local-action" type="submit">Send suggestion</button><p role="status" aria-live="polite"></p></footer></form>`;
  document.body.append(dialog);const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
  dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>{dialog.remove();dialog=null;},{once:true});
  form.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;submit.disabled=true;submit.textContent='Sending…';status.textContent='';try{await window.AuroSecurity.request('/api/suggestions',{method:'POST',data:{id,category:form.elements.category.value,text:form.elements.text.value}});for(const field of form.querySelectorAll('textarea,select'))field.disabled=true;submit.textContent='Sent';submit.classList.add('is-saved');status.textContent='Thank you! Your suggestion has been received.';}catch(error){status.textContent=error.message;submit.disabled=false;submit.textContent='Send suggestion';}finally{busy=false;}};
  dialog.showModal();form.elements.text.focus();
 }
 function inboxMarkup(){return '<section class="suggestion-inbox" data-suggestion-inbox><p role="status">Loading suggestions…</p></section>';}
 async function bindInbox(root){
  if(!root)return;
  try{const result=await window.AuroSecurity.request('/api/suggestions');if(!root.isConnected)return;root.innerHTML=`<p class="suggestion-inbox-intro">Suggestions are private. You receive an email when a new one arrives.</p>${result.emailConfigured?'':'<p role="status">Email delivery needs attention. Suggestions are still saved here.</p>'}${result.suggestions.length?result.suggestions.map(item=>`<article class="suggestion-item" id="suggestion-${esc(item.id)}"><header><span class="suggestion-category">${esc(item.category)}</span><time datetime="${new Date(item.createdAt).toISOString()}">${esc(new Date(item.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}))} IST</time></header><p class="suggestion-message">${esc(item.text)}</p><footer><strong>${esc(item.author)}</strong><a href="mailto:${encodeURIComponent(item.email)}">${esc(item.email)}</a></footer></article>`).join(''):'<div class="suggestion-empty"><h2>No suggestions yet</h2><p>Members’ ideas will appear here as they come in.</p></div>'}`;
   const id=new URLSearchParams(location.search).get('id');if(id&&/^[a-f0-9-]{36}$/.test(id))root.querySelector('#suggestion-'+id)?.scrollIntoView({block:'center'});
  }catch(error){if(root.isConnected)root.textContent=error.message;}
 }
 document.addEventListener('click',event=>{if(event.target.closest('[data-open-suggestion]')){event.preventDefault();open();}});
 window.AuroSecurity.ready.then(session=>{
  if(!['Admin','Moderator','User'].includes(session.role))return;
  const updates=document.querySelector('.updates-card');if(updates){const card=document.createElement('section');card.className='side-card suggestion-card';card.innerHTML='<h2>Suggestion box</h2><p>Help shape Auronet2.</p><button type="button" data-open-suggestion>Suggest changes, improvements or additions</button>';updates.insertAdjacentElement('afterend',card);}
  const footer=document.querySelector('.footer-inner nav');if(footer){const button=document.createElement('button');button.type='button';button.dataset.openSuggestion='';button.textContent='Suggestion box';footer.append(button);if(session.isOwner){const inbox=document.createElement('a');inbox.href='/admin/suggestions/';inbox.textContent='View suggestions';footer.append(inbox);}}
 }).catch(()=>{});
 window.AuroSuggestions={inboxMarkup,bindInbox};
})();
