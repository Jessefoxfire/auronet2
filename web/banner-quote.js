/* Show the reviewed daily quote briefly; replay keeps the same quote for the India calendar day. */
(() => {
 const card=document.querySelector('.banner-quote blockquote');
 const replay=document.querySelector('.quote-replay');
 if(!card||!replay)return;
 let timer,dayTimer;
 function refreshQuote(){return window.AuroSecurity?.request('/api/site-copy').then(copy=>window.applySiteCopy?.(copy)).catch(()=>{});}
 window.addEventListener('auronet:quote',event=>{clearTimeout(dayTimer);const next=Date.parse(event.detail.quoteNextUpdateAt);if(Number.isFinite(next))dayTimer=setTimeout(refreshQuote,Math.max(1000,next-Date.now()+1000));});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshQuote();});
 function show(){
  clearTimeout(timer);card.classList.remove('quote-faded');replay.hidden=true;
  timer=setTimeout(()=>{card.classList.add('quote-faded');replay.hidden=false;},15000);
 }
 replay.addEventListener('click',()=>{
  show();
  // Re-read only the site's approved public copy when it is available.
  refreshQuote();
 });
 if(document.readyState==='complete')show();
 else window.addEventListener('load',show,{once:true});
})();
