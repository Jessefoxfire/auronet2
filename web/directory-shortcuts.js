(() => {
 function bind(root){
  const links=['.home-gas-booking','.home-plumber'].map(selector=>root.querySelector(selector)).filter(Boolean);
  // The shortcuts remain normal directory links. Never replace them with a
  // phone number; members choose a contact and action on the listing itself.
  const update=enabled=>links.forEach(link=>{link.hidden=!enabled;});
  window.AuroSecurity.ready.then(session=>update(['Admin','Moderator','User'].includes(session.role))).catch(()=>update(false));
 }
 window.AuroDirectoryShortcuts={bind};
 const root=document.querySelector('.home-quick-services');if(root)bind(root);
})();
