/* The daily quotation displays normally and disappears through soft smoke. */
(() => {
 const card=document.querySelector('.banner-quote blockquote'),replay=document.querySelector('.quote-replay');
 if(!card||!replay)return;
 const stage=card.parentElement,motion=matchMedia('(prefers-reduced-motion: reduce)');
 let timer,phaseTimer,dayTimer,phase='visible',hovered=false,focused=false;
 for(let i=1;i<=6;i++){const puff=document.createElement('span');puff.className='quote-smoke quote-smoke-'+i;puff.setAttribute('aria-hidden','true');stage.append(puff);}
 const sparkle=document.createElementNS('http://www.w3.org/2000/svg','svg');sparkle.setAttribute('viewBox','0 0 24 24');sparkle.setAttribute('aria-hidden','true');sparkle.innerHTML='<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z"/><path d="M20 2v4m-2-2h4"/>';
 replay.replaceChildren(sparkle,document.createTextNode('Show today’s quote again'));replay.setAttribute('aria-label','Show me the quote of the day again');
 function duration(){return Math.max(18000,Math.min(45000,(card.querySelector('p').textContent.trim().split(/\s+/).length/180)*60000+6000));}
 function schedule(){clearTimeout(timer);if(phase==='visible'&&!hovered&&!focused&&!document.hidden)timer=setTimeout(hide,duration());}
 function finishHide(){phase='hidden';stage.classList.remove('quote-leaving');stage.classList.add('quote-hidden');card.inert=true;card.setAttribute('aria-hidden','true');replay.hidden=false;}
 function hide(){clearTimeout(timer);clearTimeout(phaseTimer);phase='leaving';stage.classList.add('quote-leaving');if(motion.matches)finishHide();else phaseTimer=setTimeout(finishHide,1800);}
 function show(){
  clearTimeout(timer);clearTimeout(phaseTimer);phase='visible';stage.classList.remove('quote-hidden','quote-leaving');card.classList.remove('quote-faded');card.inert=false;card.removeAttribute('aria-hidden');replay.hidden=true;
  schedule();
 }
 stage.addEventListener('pointerenter',()=>{hovered=true;if(phase==='leaving'){clearTimeout(phaseTimer);stage.classList.remove('quote-leaving');phase='visible';}schedule();});stage.addEventListener('pointerleave',()=>{hovered=false;schedule();});
 stage.addEventListener('pointerdown',()=>{clearTimeout(timer);});stage.addEventListener('pointerup',schedule);stage.addEventListener('pointercancel',schedule);
 stage.addEventListener('focusin',()=>{focused=true;if(phase==='leaving'){clearTimeout(phaseTimer);stage.classList.remove('quote-leaving');phase='visible';}schedule();});stage.addEventListener('focusout',event=>{if(!stage.contains(event.relatedTarget)){focused=false;schedule();}});
 function refreshQuote(){return window.AuroSecurity?.request('/api/site-copy').then(copy=>window.applySiteCopy?.(copy)).catch(()=>{});}
 window.addEventListener('auronet:quote',event=>{clearTimeout(dayTimer);const next=Date.parse(event.detail.quoteNextUpdateAt);if(Number.isFinite(next))dayTimer=setTimeout(refreshQuote,Math.max(1000,next-Date.now()+1000));schedule();});
 document.addEventListener('visibilitychange',()=>{schedule();if(!document.hidden)refreshQuote();});
 motion.addEventListener('change',()=>{if(!motion.matches)return;clearTimeout(phaseTimer);if(phase==='leaving')finishHide();});
 replay.addEventListener('click',()=>{show();refreshQuote();});
 if(document.readyState==='complete')show();else window.addEventListener('load',show,{once:true});
})();
