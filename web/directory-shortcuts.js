(() => {
 const icons={
  'Carpentry':'M4 21l10-10m-6-4 5-5 9 9-5 5zM3 20l1 1',
  'Tree cutting':'M12 22v-6M5 17l4-6H6l6-9 6 9h-3l4 6z',
  'Electrician':'M14 2 4 14h7l-1 8 10-13h-7z',
  'Gardening':'M4 21c2-6 6-9 11-12M6 17C2 7 12 5 21 3c0 12-5 18-15 14Z',
  'Appliance repair':'M4 3h16v18H4zM4 8h16M7 5.5h1M13 5.5h3M16 14.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  'Mechanic':'M4 11l2-6h12l2 6M3 11h18v7H3zM5 18v2m14-2v2M6 14h2m8 0h2'
 };
 function bind(root){
  const links=['.home-gas-booking','.home-plumber'].map(selector=>root.querySelector(selector)).filter(Boolean);
  const emergency=root.querySelector('.home-emergency-call'),plumber=root.querySelector('.home-plumber');
  let version=0;
  const refresh=async()=>{
   const serial=++version;
   try{
    const {categories}=await window.AuroSecurity.request('/api/local-guide/categories');
    if(serial!==version)return;
    const items=document.createDocumentFragment();
    const plumbing=new URLSearchParams({kind:'all',q:'plumber'});
    for(const {label,guide,directory} of categories){
     if(/^(gas booking|ambulance)$/i.test(label))continue;
     const isPlumber=label==='Plumber',params=isPlumber?plumbing:new URLSearchParams();
     if(guide){params.set('guideKind','Service');params.set('guideCategory',label);}
     if(isPlumber)continue;
     params.set('kind','all');
     params.set(directory?'serviceCategory':'q',label);
     const link=document.createElement('a');
     link.className='home-plumber home-category-link';
     link.href='/directory/?'+params;
     const path=Object.hasOwn(icons,label)?icons[label]:'M3 8h18v12H3zM8 8V4h8v4M3 13h18M12 12v3';
     link.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg><span></span>';
     link.querySelector('span').textContent=label;
     items.append(link);
    }
    if(plumber)plumber.href='/directory/?'+plumbing;
    root.querySelectorAll('.home-category-link').forEach(link=>link.remove());
    emergency.after(items);
   }catch{/* Existing directory and emergency links remain usable offline. */}
  };
  const update=enabled=>{
   links.forEach(link=>{link.hidden=!enabled;});
   if(!enabled||!emergency)return;
   window.AuroDirectoryShortcuts.refresh=refresh;
   document.addEventListener('auronet:directory-saved',refresh);
   refresh();
  };
  window.AuroSecurity.ready.then(session=>update(['Admin','Moderator','User'].includes(session.role))).catch(()=>update(false));
 }
 window.AuroDirectoryShortcuts={bind};
 const root=document.querySelector('.home-quick-services');if(root)bind(root);
})();
