/* Tokens and decrypted drafts stay in memory. No new drafts are persisted in browser storage. */
(() => {
 let session,sessionAt=0,refreshTask;const pendingReads=new Map();
 function refresh(){
  if(refreshTask)return refreshTask;
  refreshTask=(async()=>{const response=await fetch('/api/session',{credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error'});
   if(!response.ok)throw Object.assign(Error(response.status===401?'Please sign in again.':'Your account could not reconnect. Please try again.'),{status:response.status});
   session=await response.json();sessionAt=Date.now();if(typeof CustomEvent==='function'&&window.dispatchEvent)window.dispatchEvent(new CustomEvent('auronet:session',{detail:session}));return session;
  })().finally(()=>{refreshTask=null;});return refreshTask;
 }
 let bootstrap;try{const element=document.querySelector('#auronet-bootstrap');if(element){bootstrap=JSON.parse(element.textContent);element.remove();}}catch{}
 const ready=bootstrap?.session?Promise.resolve().then(()=>{session=bootstrap.session;sessionAt=Date.now();if(typeof CustomEvent==='function'&&window.dispatchEvent)window.dispatchEvent(new CustomEvent('auronet:session',{detail:session}));return session;}):refresh();
 function request(path,options={}){
  if((options.method||'GET')!=='GET')return performRequest(path,options);
  if(pendingReads.has(path))return pendingReads.get(path);
  const task=performRequest(path,options).finally(()=>{if(pendingReads.get(path)===task)pendingReads.delete(path);});pendingReads.set(path,task);return task;
 }
 async function performRequest(path,{method='GET',data,form}={}){
  if(!path.startsWith('/api/')||path.includes('://'))throw Error('Invalid account request.');
  if(!session||Date.now()-sessionAt>14*60000)await refresh();
  const approved=()=>{if(session.role==='Visitor'&&method!=='GET')throw Error('Sign in with an approved account to make changes.');};approved();
  if(method==='GET'&&path==='/api/content'&&bootstrap?.posts){const posts=bootstrap.posts;delete bootstrap.posts;return {posts};}
  const send=()=>fetch(path,{method,credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error',headers:method==='GET'?{}:{...(form?{}:{'Content-Type':'application/json'}),'X-CSRF-Token':session.csrfToken},...(form?{body:form}:data!==undefined?{body:JSON.stringify(data)}:{})});
  let response=await send(),value=await response.json();
  // Authentication and CSRF failures happen before any mutation, so one replay is safe.
  if(response.status===401||response.status===403&&value.error==='Please refresh your session and try again.'){
   await refresh();approved();response=await send();value=await response.json();
  }
  if(!response.ok)throw Object.assign(Error(value.error||'The request could not be completed.'),{status:response.status});return value;
 }
 const reconnect=()=>{if(!document.hidden&&Date.now()-sessionAt>60000)refresh().catch(()=>{});};
 window.addEventListener('focus',reconnect);window.addEventListener('pageshow',reconnect);document.addEventListener('visibilitychange',reconnect);
 window.AuroSecurity={ready,request,refresh,get session(){return session;}};
 window.addEventListener('auronet:session',({detail:value})=>{
  const allowed=['Admin','Moderator','User'].includes(value?.role);
  document.querySelectorAll('[data-messaging-shortcuts]').forEach(group=>{group.hidden=!allowed;});
  document.querySelectorAll('[data-member-chat]').forEach(link=>{link.hidden=!allowed;});
 });
 ready.then(value=>{
  const visitor=value.role==='Visitor';
  document.querySelectorAll('.account-menu').forEach(el=>{
   el.hidden=visitor&&!value.authenticated;
   const avatar=el.querySelector('.avatar');if(avatar){const picture=value.avatar;avatar.replaceChildren();if(picture?.src){const img=document.createElement('img');img.src=picture.src;img.alt='';avatar.append(img);}else{const symbol=document.createElement('span');symbol.className='avatar-symbol';symbol.dataset.kind=picture?.emoji?'emoji':'initial';symbol.textContent=picture?.emoji||(value.displayName||'Member').trim().slice(0,1).toUpperCase();avatar.append(symbol);}}
   if(visitor&&value.authenticated){const popover=el.querySelector('.account-popover');if(popover){const account=document.createElement('a');account.href='/account/';account.textContent='My account';const signOut=document.createElement('a');signOut.href='/account/';signOut.dataset.signOut='';signOut.textContent='Sign out';popover.replaceChildren(account,signOut);}}
  });
  if(visitor&&value.authenticated&&['verify-email','pending'].includes(value.mode)&&document.querySelector('.scope-bar')){
   const notice=document.createElement('aside');notice.className='member-welcome-notice';notice.setAttribute('aria-label','Account access');const message=document.createElement('span');message.textContent=value.mode==='verify-email'?"Welcome home. You’re signed in. Publishing and private content require email verification and approval.":"Welcome home. You’re signed in. Publishing and private content will open after your account is approved and member access is enabled.";
   const account=document.createElement('a');account.href='/account/'+(new URLSearchParams(location.search).get('verification')==='retry'?'?email=retry':'');account.textContent=value.mode==='verify-email'?'Verify your email':'My account';notice.append(message,account);document.querySelector('.scope-bar').insertAdjacentElement('afterend',notice);
  }

  document.querySelectorAll('.publish-button').forEach(el=>el.hidden=false);
 }).catch(()=>{});
 document.addEventListener('click',event=>{
  if(session?.role!=='Visitor')return;
  const privateTab=event.target.closest('[data-scope="private"]');
  const link=event.target.closest('a[href]');let target;
  if(link){try{target=new URL(link.href);}catch{return;}}
  const protectedLink=target?.origin===location.origin&&(/^\/(?:admin|security|profile|chatroom|drafts|compose|issues|groups|references|resources|directory)(?:\/|$)/.test(target.pathname)||target.searchParams.get('scope')==='private');
  if(!privateTab&&!protectedLink)return;
  event.preventDefault();event.stopImmediatePropagation();
  const returnTo=privateTab?'/?scope=private':target.pathname+target.search;
  location.assign((session.authenticated?'/account/?return_to=':'/sign-in/?return_to=')+encodeURIComponent(returnTo));
 },true);
 // Retain the rejection for callers, but avoid an unhandled rejection on a blocked session.
 ready.catch(()=>{});
})();
