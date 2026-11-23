/* Show the reviewed daily quote briefly; replay keeps the same quote for the India calendar day. */
(() => {
 const card=document.querySelector('.banner-quote blockquote');
 const replay=document.querySelector('.quote-replay');
 if(!card||!replay)return;
 let timer,dayTimer;
 const intro=document.querySelector('.banner-intro');
 if(intro){
  const open=document.createElement('button');open.className='mobile-quote-button';open.type='button';open.textContent='Quote of the day';
  const dialog=document.createElement('dialog');dialog.className='mobile-quote-dialog';dialog.setAttribute('aria-labelledby','mobile-quote-title');
  const header=document.createElement('header'),title=document.createElement('h2'),close=document.createElement('button'),body=document.createElement('div');title.id='mobile-quote-title';title.textContent='Quote of the day';close.className='quote-close';close.type='button';close.textContent='Close';close.setAttribute('aria-label','Close quote');header.append(title,close);dialog.append(header,body);document.body.append(dialog);intro.append(open);
  close.onclick=()=>dialog.close();dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  open.onclick=()=>{body.replaceChildren(card.querySelector('p').cloneNode(true),card.querySelector('cite').cloneNode(true));dialog.showModal();};
 }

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
