/* The public account shell contains no community content. */
window.escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
(() => {
 const page=document.querySelector('#account-page'),name=location.pathname.split('/').filter(Boolean)[0]||'sign-in',route=['sign-in','create-account','forgot-password','account-action','account'].includes(name)?name:'sign-in';
 function showForm(){page.innerHTML=window.AuroAccount.markup(route);document.title=page.querySelector('h1').textContent+' | Auronet2';window.AuroAccount.bind(route);}
 async function resume(retry=false){
  page.innerHTML='<section class="account-resuming" role="status" aria-live="polite"><h1>Opening Auronet2…</h1><p>Checking your existing session.</p></section>';
  try{const session=await (retry?window.AuroSecurity.refresh():window.AuroSecurity.ready);if(session.authenticated&&['Admin','Moderator','User'].includes(session.role)){location.replace(window.AuroAccount.signInTarget());return;}showForm();}
  catch{page.innerHTML='<section class="account-resuming" role="status"><h1>Reconnecting to Auronet2</h1><p>Your connection could not be checked. Try reconnecting to continue with your existing session.</p><button type="button" class="local-action" data-reconnect>Try reconnecting</button><button type="button" class="text-button" data-sign-in-instead>Use the sign-in form</button></section>';page.querySelector('[data-reconnect]').onclick=()=>resume(true);page.querySelector('[data-sign-in-instead]').onclick=showForm;}
 }
 if(route==='sign-in'&&window.AuroSecurity)resume();else showForm();
})();
