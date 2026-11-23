/* Show the saved community quote briefly; replay never changes stored content. */
(() => {
 const card=document.querySelector('.banner-quote blockquote');
 const replay=document.querySelector('.quote-replay');
 if(!card||!replay)return;
 let timer;
 function show(){
  clearTimeout(timer);card.classList.remove('quote-faded');replay.hidden=true;
  timer=setTimeout(()=>{card.classList.add('quote-faded');replay.hidden=false;},15000);
 }
 replay.addEventListener('click',()=>{
  show();
  // Re-read only the site's approved public copy when it is available.
  window.AuroSecurity?.request('/api/site-copy').then(copy=>window.applySiteCopy?.(copy)).catch(()=>{});
 });
 if(document.readyState==='complete')show();
 else window.addEventListener('load',show,{once:true});
})();
