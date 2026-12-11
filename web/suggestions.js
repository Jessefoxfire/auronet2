(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let dialog,browseDialog,busy=false;
 function add(){
  if(dialog?.isConnected){dialog.showModal();return;}
  let id=crypto.randomUUID();dialog=document.createElement('dialog');dialog.className='suggestion-dialog';dialog.setAttribute('aria-labelledby','suggestion-title');
  dialog.innerHTML=`<form class="local-form"><header><div><span class="eyebrow">HELP SHAPE AURONET2</span><h2 id="suggestion-title">Make a suggestion</h2></div><button type="button" data-close aria-label="Close suggestion box">Close</button></header><p>Suggest changes, improvements or additions. We’d love to hear your ideas.</p><label>What kind of suggestion?<select name="category"><option value="Improvement">Improvement</option><option value="Change">Change</option><option value="Addition">Addition</option><option value="Other">Other</option></select></label><label>Your suggestion<textarea name="text" rows="6" maxlength="2000" required placeholder="What would make Auronet2 better for you?"></textarea></label><p class="suggestion-privacy">Your name and email are visible only to the site owner. A paraphrased version of your idea may appear in the suggestion box without names.</p><footer><button class="local-action" type="submit">Send suggestion</button><p role="status" aria-live="polite"></p></footer></form>`;
  document.body.append(dialog);const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
  dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});const currentDialog=dialog;dialog.addEventListener('close',()=>{currentDialog.remove();if(dialog===currentDialog)dialog=null;},{once:true});
  form.addEventListener('input',()=>{if(!busy&&submit.classList.contains('is-saved')){submit.classList.remove('is-saved');submit.textContent='Send suggestion';status.textContent='';}});
  form.onsubmit=async event=>{
   event.preventDefault();if(busy)return;
   const data={id,category:form.elements.category.value,text:form.elements.text.value},fields=[...form.querySelectorAll('textarea,select')];let sent=false;
   busy=true;submit.disabled=true;fields.forEach(field=>field.disabled=true);submit.classList.remove('is-saved');submit.textContent='Sending…';status.textContent='';
   try{
    await window.AuroSecurity.request('/api/suggestions',{method:'POST',data});
    id=crypto.randomUUID();sent=true;form.elements.text.value='';form.elements.text.placeholder='Share another idea…';currentDialog.querySelector('#suggestion-title').textContent='Got any more suggestions?';submit.textContent='Suggestion sent!';submit.classList.add('is-saved');status.textContent='Suggestion sent!';
    currentDialog.close();
   }catch(error){status.textContent=error.message;submit.textContent='Send suggestion';}
   finally{busy=false;submit.disabled=false;fields.forEach(field=>field.disabled=false);if(sent&&currentDialog.isConnected)form.elements.text.focus();}
  };
  dialog.showModal();form.elements.text.focus();
 }
 function open(){
  if(browseDialog?.isConnected){if(!browseDialog.open)browseDialog.showModal();return;}
  const node=document.createElement('dialog');browseDialog=node;node.className='suggestion-dialog suggestion-community-dialog';node.setAttribute('aria-labelledby','community-suggestions-title');
  node.innerHTML='<div class="suggestion-community"><header><div><span class="eyebrow">HELP SHAPE AURONET2</span><h2 id="community-suggestions-title">The suggestion box</h2></div><button type="button" data-close aria-label="Close suggestions">Close</button></header><div class="suggestion-community-intro"><p>Community ideas, paraphrased without names.</p><button type="button" class="local-action" data-add>＋ Add suggestion</button></div><section class="suggestion-own-submissions" data-own-suggestions aria-label="Your private suggestions" hidden></section><h3 class="suggestion-community-heading">Community suggestions</h3><div class="suggestion-community-list" aria-live="polite"></div><p class="suggestion-community-status" role="status">Loading suggestions…</p><button type="button" class="suggestion-retry" data-retry hidden>Refresh suggestions</button></div>';
  document.body.append(node);let timer,attempts=0,serial=0;
  node.querySelector('[data-close]').onclick=()=>node.close();node.querySelector('[data-add]').onclick=()=>{node.close();add();};node.querySelector('[data-retry]').onclick=()=>{attempts=0;load();};node.addEventListener('close',()=>{clearTimeout(timer);serial++;node.remove();if(browseDialog===node)browseDialog=null;},{once:true});
  async function load(){
   const current=++serial,status=node.querySelector('[role=status]'),retry=node.querySelector('[data-retry]');retry.hidden=true;clearTimeout(timer);
   try{const [community,own]=await Promise.allSettled([window.AuroSecurity.request('/api/suggestions/community'),window.AuroSecurity.request('/api/suggestions/mine')]);if(!node.isConnected||current!==serial)return;
    const personal=node.querySelector('[data-own-suggestions]');personal.hidden=own.status==='fulfilled'&&!own.value.suggestions.length;
    personal.innerHTML=own.status==='fulfilled'?(own.value.suggestions.length?'<h3>Your suggestions</h3><p class="suggestion-private-note">Visible only to you and the site owner.</p>'+own.value.suggestions.map(item=>'<article class="suggestion-community-idea suggestion-own-idea"><header><span class="suggestion-category">'+esc(item.category)+'</span><span class="suggestion-receipt">'+(item.published?'Shared anonymously':'Received · Awaiting anonymous version')+'</span></header><p>'+esc(item.text)+'</p></article>').join(''):''):'<h3>Your suggestions</h3><p>Your submissions could not load. Please refresh suggestions.</p>';
    if(community.status==='rejected')throw community.reason;const result=community.value,list=node.querySelector('.suggestion-community-list');
    list.innerHTML=result.suggestions.length?result.suggestions.map(item=>'<article class="suggestion-community-idea"><span class="suggestion-category">'+esc(item.category)+'</span><p>'+esc(item.summary)+'</p></article>').join(''):result.preparing?'':'<div class="suggestion-empty"><h3>'+ ((result.unavailable||result.awaitingSummary)?'Anonymous versions will appear here':'What would make Auronet2 better?')+'</h3><p>'+((result.unavailable||result.awaitingSummary)?'Suggestions are shared after a short anonymous version has been prepared.':'Add the first suggestion and help shape this space.')+'</p></div>';
    status.textContent=result.preparing?'Preparing anonymous versions of the latest ideas…':(result.unavailable||result.awaitingSummary)?'Original messages and sender details stay private.':result.suggestions.length?'Original messages and sender details stay private.':'';
    if(result.preparing&&attempts++<10)timer=setTimeout(load,2500);else retry.hidden=own.status==='fulfilled'&&!result.preparing&&!result.unavailable;
    if(result.awaitingSummary&&window.AuroSecurity.session?.isOwner&&!node.querySelector('[data-review-suggestions]')){const link=document.createElement('a');link.href='/admin/suggestions/';link.dataset.reviewSuggestions='';link.className='suggestion-review-link';link.textContent='Review and publish anonymous versions in your inbox';node.querySelector('.suggestion-community').append(link);}
   }catch(error){if(node.isConnected&&current===serial){status.textContent=error.message;retry.hidden=false;}}
  }
  node.showModal();load();
 }
 function inboxMarkup(){return '<section class="suggestion-inbox" data-suggestion-inbox><p role="status">Loading suggestions…</p></section>';}
 async function bindInbox(root){
  if(!root)return;
  try{const result=await window.AuroSecurity.request('/api/suggestions');if(!root.isConnected)return;root.innerHTML=`<p class="suggestion-inbox-intro">Original messages and sender details are private. Publish a short anonymous paraphrase below to share an idea with the community. You receive an email when a new suggestion arrives.</p>${result.emailConfigured?'':'<p role="status">Email delivery needs attention. Suggestions are still saved here.</p>'}${result.suggestions.length?result.suggestions.map(item=>`<article class="suggestion-item" id="suggestion-${esc(item.id)}"><header><span class="suggestion-category">${esc(item.category)}</span><time datetime="${new Date(item.createdAt).toISOString()}">${esc(new Date(item.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}))} IST</time></header><p class="suggestion-message">${esc(item.text)}</p><footer><strong>${esc(item.author)}</strong><a href="mailto:${encodeURIComponent(item.email)}">${esc(item.email)}</a></footer><form class="suggestion-summary-editor" data-summary="${esc(item.id)}"><label>Anonymous community version<textarea name="summary" rows="3" maxlength="600" required placeholder="Paraphrase the idea without names or identifying details.">${esc(item.summary||'')}</textarea></label><div><button class="local-action" type="submit">${item.summary?'Update anonymous version':'Publish anonymous version'}</button><p role="status" aria-live="polite"></p></div></form></article>`).join(''):'<div class="suggestion-empty"><h2>No suggestions yet</h2><p>Members’ ideas will appear here as they come in.</p></div>'}`;
   root.querySelectorAll('[data-summary]').forEach(form=>{const button=form.querySelector('button'),status=form.querySelector('[role=status]');form.onsubmit=async event=>{event.preventDefault();button.disabled=true;button.textContent='Saving…';status.textContent='';try{await window.AuroSecurity.request('/api/suggestions/'+form.dataset.summary+'/summary',{method:'PUT',data:{summary:form.elements.summary.value}});button.textContent='Saved';button.classList.add('is-saved');status.textContent='The anonymous version is visible in the suggestion box.';}catch(error){button.textContent='Publish anonymous version';status.textContent=error.message;}finally{button.disabled=false;}};form.addEventListener('input',()=>{button.classList.remove('is-saved');button.textContent='Update anonymous version';status.textContent='';});});
   const id=new URLSearchParams(location.search).get('id');if(id&&/^[a-f0-9-]{36}$/.test(id))root.querySelector('#suggestion-'+id)?.scrollIntoView({block:'center'});
  }catch(error){if(root.isConnected)root.textContent=error.message;}
 }
 document.addEventListener('click',event=>{if(event.target.closest('[data-open-suggestion]')){event.preventDefault();open();}});
 window.AuroSecurity.ready.then(session=>{
  if(!['Admin','Moderator','User'].includes(session.role))return;
  const footer=document.querySelector('.footer-inner nav');if(footer){const button=document.createElement('button');button.type='button';button.dataset.openSuggestion='';button.textContent='Suggestion box';footer.append(button);if(session.isOwner){const inbox=document.createElement('a');inbox.href='/admin/suggestions/';inbox.textContent='View suggestions';footer.append(inbox);}}
 }).catch(()=>{});
 window.AuroSuggestions={inboxMarkup,bindInbox,open,add};
})();
