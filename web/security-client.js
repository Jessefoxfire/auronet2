/* Tokens and decrypted drafts stay in memory. No new drafts are persisted in browser storage. */
(() => {
 let session,sessionAt=0;
 async function refresh(){
  const response=await fetch('/api/session',{credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error('Your private session could not be verified. Please sign in again.');
  session=await response.json();sessionAt=Date.now();return session;
 }
 const ready=refresh();
 async function request(path,{method='GET',data,form}={}){
  if(!path.startsWith('/api/')||path.includes('://'))throw Error('Invalid account request.');
  await ready;
  if(session.role==='Visitor'&&method!=='GET')throw Error('Sign in with an approved account to make changes.');
  if(method!=='GET'&&Date.now()-sessionAt>14*60000)await refresh();
  const response=await fetch(path,{method,credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error',headers:method==='GET'?{}:{...(form?{}:{'Content-Type':'application/json'}),'X-CSRF-Token':session.csrfToken},...(form?{body:form}:data!==undefined?{body:JSON.stringify(data)}:{})});
  const value=await response.json();if(!response.ok)throw Error(value.error||'The request could not be completed.');return value;
 }
 window.AuroSecurity={ready,request,get session(){return session;}};
 ready.then(value=>{
  const visitor=value.role==='Visitor';
  document.querySelectorAll('.account-menu').forEach(el=>{
   el.hidden=visitor&&!value.authenticated;
   const avatar=el.querySelector('.avatar');if(avatar){const picture=value.avatar;avatar.replaceChildren();if(picture?.src){const img=document.createElement('img');img.src=picture.src;img.alt='';avatar.append(img);}else avatar.textContent=picture?.emoji||(value.displayName||'Member').trim().slice(0,1).toUpperCase();}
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
  const protectedLink=target?.origin===location.origin&&(/^\/(?:admin|security|profile|drafts|compose|issues|groups|references|resources|directory)(?:\/|$)/.test(target.pathname)||target.searchParams.get('scope')==='private');
  if(!privateTab&&!protectedLink)return;
  event.preventDefault();event.stopImmediatePropagation();
  const returnTo=privateTab?'/?scope=private':target.pathname+target.search;
  location.assign((session.authenticated?'/account/?return_to=':'/sign-in/?return_to=')+encodeURIComponent(returnTo));
 },true);
 // Retain the rejection for callers, but avoid an unhandled rejection on a blocked session.
 ready.catch(()=>{});
})();
