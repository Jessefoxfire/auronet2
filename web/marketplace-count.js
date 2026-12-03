(() => {
 const link=document.querySelector('#main-nav a[href="/buy-sell-donate/"]');if(!link)return;
 const badge=document.createElement('span');badge.className='market-nav-count';badge.hidden=true;badge.setAttribute('aria-hidden','true');link.append(badge);let pending=null,again=false;
 function refresh(){
  if(pending){again=true;return pending;}
  pending=window.AuroSecurity.request('/api/marketplace/count').then(({unsoldCount})=>{if(!Number.isSafeInteger(unsoldCount)||unsoldCount<0)throw Error('Invalid marketplace count');badge.textContent=String(unsoldCount);badge.hidden=false;const label='MarketPlace, '+unsoldCount+' unsold item'+(unsoldCount===1?'':'s');link.setAttribute('aria-label',label);link.title=unsoldCount+' unsold item'+(unsoldCount===1?'':'s')+' for sale';}).catch(()=>{badge.hidden=true;link.removeAttribute('aria-label');link.removeAttribute('title');}).finally(()=>{pending=null;if(again){again=false;refresh();}});return pending;
 }
 window.AuroSecurity.ready.then(session=>{if(session.role==='Visitor')return;refresh();window.addEventListener('auronet:marketplace-changed',refresh);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setInterval(()=>{if(!document.hidden)refresh();},300000);}).catch(()=>{});
})();
