(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={approval:['Account approval & welcome','When your account is ready.'],reactions:['Reactions to my posts','When someone likes or reacts to a story you shared.'],news:['New community posts & news','New posts on the community board and new News & Notes issues.'],events:['New events','When a community event is first published.'],bulletins:['Important community bulletins','Important announcements marked by an administrator.'],applications:['New applications','Private alerts for the site owner.']};
 function markup(){return '<section class="notification-settings" data-notification-settings><p role="status">Loading your notification preferences…</p></section>';}
 async function bind(){
  const root=document.querySelector('[data-notification-settings]');if(!root)return;
  try{
   const result=await window.AuroSecurity.request('/api/notification-preferences');if(!root.isConnected)return;const prefs=result.preferences;
   root.innerHTML=`<form class="notification-form"><div class="notification-intro"><h2>Stay connected, your way.</h2><p>Choose the email updates you’d like to receive. You can change these choices whenever you like.</p><p class="notification-note">Selected notifications are sent automatically to your account email address.</p>${result.emailConfigured?'':'<p role="status">Email delivery needs attention. Your choices will still be saved.</p>'}</div><div class="notification-options"><div class="notification-option notification-column-headings"><span>Notify me about</span><span>Email</span></div>${Object.entries(labels).filter(([event])=>event!=='applications'||result.owner).map(([event,[title,description]])=>`<div class="notification-option"><div><strong>${title}</strong><p>${description}</p></div><label class="notification-check"><span class="sr-only">${esc(title)} by email</span><input type="checkbox" name="${event}-email" ${prefs.events[event].email?'checked':''}></label></div>`).join('')}</div><div class="notification-save"><button type="submit" class="local-action">Save preferences</button><p role="status" aria-live="polite" data-notification-status></p></div></form>`;
   const form=root.querySelector('form'),status=root.querySelector('[data-notification-status]'),button=form.querySelector('[type=submit]');
   form.onsubmit=async e=>{e.preventDefault();button.disabled=true;button.textContent='Saving…';button.classList.remove('is-saved');status.textContent='';
    try{const data=new FormData(form),events=Object.fromEntries(Object.keys(labels).map(event=>[event,{email:event==='applications'&&!result.owner?false:data.has(event+'-email')}]));await window.AuroSecurity.request('/api/notification-preferences',{method:'PUT',data:{events}});button.textContent='Saved';button.classList.add('is-saved');status.textContent='Your notification preferences have been saved.';}
    catch(error){button.textContent='Save preferences';status.textContent=error.message;}finally{button.disabled=false;}
   };
   form.addEventListener('input',()=>{if(!button.disabled){button.textContent='Save preferences';button.classList.remove('is-saved');}});
  }catch(error){root.textContent=error.message;}
 }
 window.AuroNotifications={markup,bind};
})();
