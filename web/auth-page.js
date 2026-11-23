/* The public account shell contains no community content. */
window.escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
(() => {const page=document.querySelector('#account-page');const name=location.pathname.split('/').filter(Boolean)[0]||'sign-in';const route=['sign-in','create-account','forgot-password','account-action','account'].includes(name)?name:'sign-in';page.innerHTML=window.AuroAccount.markup(route);document.title=page.querySelector('h1').textContent+' | AuroNet2';window.AuroAccount.bind(route);})();
