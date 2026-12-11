/* Reserve the actual height of the fixed member dock, including wrapped labels and safe areas. */
(() => {
 const dock=document.querySelector('.scope-bar [data-messaging-shortcuts]');
 if(!dock||!('ResizeObserver' in window))return;
 const root=document.documentElement,key='--mobile-messaging-height';
 const mobile=window.matchMedia('(max-width:970px)');
 function alignScrollEnd(){
  const height=mobile.matches?dock.getBoundingClientRect().height:0;
  const size=height>0?Math.ceil(height)+'px':'';
  if(root.style.getPropertyValue(key)===size)return;
  if(size)root.style.setProperty(key,size);
  else root.style.removeProperty(key);
 }
 new ResizeObserver(alignScrollEnd).observe(dock,{box:'border-box'});
 mobile.addEventListener('change',alignScrollEnd);
 alignScrollEnd();
})();
