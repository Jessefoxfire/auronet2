/* Keep Publish and messaging in document order; pin only after both are past the top. */
(() => {
 const slot=document.querySelector('.scope-bar .hero-messaging-slot');
 const dock=slot?.querySelector('[data-messaging-shortcuts]');
 if(!dock||!('ResizeObserver' in window))return;
 const root=document.documentElement,key='--mobile-messaging-height';
 const mobile=window.matchMedia('(max-width:970px)');
 let queued=false;
 function align(){
  queued=false;
  const height=mobile.matches?dock.getBoundingClientRect().height:0;
  const pinned=height>0&&slot.getBoundingClientRect().bottom<=0;
  if(pinned){
   const size=Math.ceil(height)+'px';
   if(root.style.getPropertyValue(key)!==size)root.style.setProperty(key,size);
  }
  slot.classList.toggle('is-pinned',pinned);
  if(!pinned&&root.style.getPropertyValue(key))root.style.removeProperty(key);
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(align);}}
 new ResizeObserver(schedule).observe(dock,{box:'border-box'});
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule,{passive:true});
 mobile.addEventListener('change',schedule);
 align();
})();
