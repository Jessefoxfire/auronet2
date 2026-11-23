/* Keep the enlarged photo available while interacting, then for thirty seconds. */
(() => {
 const carousel=document.querySelector('.community-carousel'),slot=carousel?.closest('.community-photo-slot');if(!slot)return;
 const allowed=matchMedia('(min-width: 761px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'),targets=[carousel,...slot.querySelectorAll('.community-photo-submit')],pointing=new Set(),focusing=new Set();let timer;
 const clear=()=>{clearTimeout(timer);timer=undefined;};
 function reset(){clear();pointing.clear();focusing.clear();carousel.classList.remove('is-photo-expanded');slot.classList.remove('is-photo-expanded');}
 function expand(){if(!allowed.matches)return;clear();carousel.classList.add('is-photo-expanded');slot.classList.add('is-photo-expanded');}
 function hold(){if(!allowed.matches||pointing.size||focusing.size)return;clear();timer=setTimeout(reset,30000);}
 for(const target of targets){
  target.addEventListener('pointerenter',()=>{if(!allowed.matches)return;pointing.add(target);expand();});
  target.addEventListener('pointerleave',()=>{pointing.delete(target);hold();});
  target.addEventListener('focusin',()=>{if(!allowed.matches)return;focusing.add(target);expand();});
  target.addEventListener('focusout',event=>{if(target.contains(event.relatedTarget))return;focusing.delete(target);hold();});
  target.addEventListener('keydown',event=>{if(event.key==='Escape')reset();});
 }
 allowed.addEventListener('change',reset);
 window.addEventListener('auronet:hero-photo-visibility',event=>{if(!event.detail.visible)reset();});
 window.addEventListener('pagehide',reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
})();
