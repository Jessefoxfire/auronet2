(() => {
 const directoryUrl='/directory/?kind=units&q=Auroville%20Gas%20Service';
 function bookingNumber(entries){
  const gas=entries.filter(entry=>String(entry.name||'').toLowerCase().replace(/[^a-z0-9]/g,'')==='aurovillegasservice');
  if(gas.length!==1)return '';
  const contacts=(gas[0].contacts||[]).filter(contact=>contact.kind==='phone'&&/\bbook(?:ing|ings)?\b/i.test(contact.label||''));
  const contact=contacts.find(contact=>/^bookings?$/i.test(contact.label.trim()))||contacts[0];
  if(!contact||!/^\+?[\d\s().-]+$/.test(contact.value||''))return '';
  const phone=contact.value.replace(/[^\d+]/g,'');
  return /^\+?\d{7,17}$/.test(phone)?phone:'';
 }
 function bind(root){
  const link=root.querySelector('.home-gas-booking'),plumber=root.querySelector('.home-plumber');
  if(!link)return;
  let enabled=false,pending=false;
  const update=()=>{link.hidden=!enabled;if(plumber)plumber.hidden=!enabled;};
  async function refresh(){
   if(!enabled||pending)return;
   pending=true;
   // Read the current member-only record; directory contact details are never embedded in public assets.
   try{const data=await window.AuroSecurity.request('/api/directory?kind=units&q=Auroville%20Gas%20Service');const phone=bookingNumber(data.entries||[]);link.href=phone?'tel:'+phone:directoryUrl;link.title=phone?'Call gas bottle bookings · '+phone:'Find the gas booking contact in the directory';}
   catch{link.href=directoryUrl;link.title='Find the gas booking contact in the directory';}
   finally{pending=false;update();}
  }
  window.AuroSecurity.ready.then(session=>{enabled=['Admin','Moderator','User'].includes(session.role);update();if(enabled)refresh();}).catch(()=>{enabled=false;update();});
  window.addEventListener('focus',refresh);
  document.addEventListener('auronet:directory-saved',refresh);
 }
 window.AuroDirectoryShortcuts={bookingNumber,bind};
 const root=document.querySelector('.home-quick-services');if(root)bind(root);
})();
