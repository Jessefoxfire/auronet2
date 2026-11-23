/* Tokens and decrypted drafts stay in memory. No new drafts are persisted in browser storage. */
(() => {
 let session,sessionAt=0;
 async function refresh(){
  const response=await fetch('/api/session',{credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error('Your private session could not be verified. Please sign in again.');
  session=await response.json();sessionAt=Date.now();return session;
 }
 const ready=refresh();
 async function request(path,{method='GET',data}={}){
  if(!path.startsWith('/api/')||path.includes('://'))throw Error('Invalid account request.');
  await ready;
  if(session.role==='Visitor'&&method!=='GET')throw Error('Sign in with an approved account to make changes.');
  if(method!=='GET'&&Date.now()-sessionAt>14*60000)await refresh();
  const response=await fetch(path,{method,credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error',headers:method==='GET'?{}:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},...(data!==undefined?{body:JSON.stringify(data)}:{})});
  const value=await response.json();if(!response.ok)throw Error(value.error||'The request could not be completed.');return value;
 }
 window.AuroSecurity={ready,request,get session(){return session;}};
 ready.then(value=>{
  const visitor=value.role==='Visitor';
  document.querySelectorAll('.account-menu').forEach(el=>el.hidden=visitor);
  document.querySelectorAll('.visitor-signin').forEach(el=>el.hidden=!visitor);
  document.querySelectorAll('.publish-button').forEach(el=>{el.hidden=false;if(visitor)el.lastChild.textContent=' Sign in to publish';});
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
  location.assign('/signin-with-chatgpt?return_to='+encodeURIComponent(returnTo));
 },true);
 // Retain the rejection for callers, but avoid an unhandled rejection on a blocked session.
 ready.catch(()=>{});
})();
