/* Small accessible carousel; no third-party scripts or browser storage. */
(() => {
 const carousel=document.querySelector('.community-carousel');if(!carousel)return;
 const slides=[...carousel.querySelectorAll('.community-slide')],dots=[...carousel.querySelectorAll('[data-photo]')];
 const caption=carousel.querySelector('.community-caption'),status=carousel.querySelector('[data-photo-status]'),playback=carousel.querySelector('[data-photo-pause]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,paused=reduced.matches,hovered=false,focused=false,inView=false,timer;
 function schedule(){clearInterval(timer);if(!paused&&!hovered&&!focused&&inView&&!document.hidden)timer=setInterval(()=>show(index+1,false),5500);}
 function show(next,manual=true){index=(next+slides.length)%slides.length;slides.forEach((slide,i)=>{slide.classList.toggle('is-active',i===index);slide.setAttribute('aria-hidden',String(i!==index));dots[i].classList.toggle('is-active',i===index);dots[i].setAttribute('aria-pressed',String(i===index));});caption.textContent=slides[index].dataset.caption;if(manual)status.textContent=`Photo ${index+1} of ${slides.length}: ${caption.textContent}`;schedule();}
 function updatePlayback(){playback.textContent=paused?'Play':'Pause';playback.setAttribute('aria-label',paused?'Play photo carousel':'Pause photo carousel');schedule();}
 carousel.querySelector('[data-photo-prev]').addEventListener('click',()=>show(index-1));
 carousel.querySelector('[data-photo-next]').addEventListener('click',()=>show(index+1));
 dots.forEach((dot,i)=>dot.addEventListener('click',()=>show(i)));
 playback.addEventListener('click',()=>{paused=!paused;updatePlayback();});
 carousel.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();show(index+(event.key==='ArrowLeft'?-1:1));}});
 carousel.addEventListener('pointerenter',()=>{hovered=true;schedule();});carousel.addEventListener('pointerleave',()=>{hovered=false;schedule();});
 carousel.addEventListener('focusin',()=>{focused=true;schedule();});carousel.addEventListener('focusout',event=>{if(!carousel.contains(event.relatedTarget)){focused=false;schedule();}});
 document.addEventListener('visibilitychange',schedule);
 reduced.addEventListener('change',()=>{paused=reduced.matches;updatePlayback();});
 new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;schedule();},{threshold:.2}).observe(carousel);
 updatePlayback();
})();
