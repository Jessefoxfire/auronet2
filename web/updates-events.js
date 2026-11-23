/* Five visible event previews; visitors control scrolling themselves. */
(() => {
 const tile=document.querySelector('.updates-card');if(!tile)return;
 const rail=document.createElement('div');rail.className='updates-event-rail';rail.setAttribute('aria-label','Event previews. Scroll to see more events.');rail.tabIndex=0;tile.append(rail);
 let signature='';
 async function refresh(){try{const {events}=await window.AuroSecurity.request('/api/events');const now=new Date();const upcoming=events.filter(e=>e.image&&window.AuroEventStatus.status(e,now).tone!=='completed').sort((a,b)=>Number(a.repeated)-Number(b.repeated)||a.startsAt.localeCompare(b.startsAt)).slice(0,30);const next=JSON.stringify(upcoming.map(e=>[e.id,e.image,e.title,e.startsAt,e.repeated]));if(next===signature)return;signature=next;
 const previousScroll=rail.scrollTop,focused=rail.contains(document.activeElement)?document.activeElement.closest('a')?.getAttribute('href'):null;rail.replaceChildren();
 for(const event of upcoming){const a=document.createElement('a');a.className='updates-event-thumb';a.href='/events/'+encodeURIComponent(event.id)+'/';const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'}).format(new Date(event.startsAt));const label=event.title+' · '+(event.repeated?'Recurring':date);a.title=label;a.setAttribute('aria-label',label);const image=document.createElement('img');image.src=event.image;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';const caption=document.createElement('span');caption.textContent=event.repeated?'Recurring':date;a.append(image,caption);rail.append(a);}
 tile.classList.toggle('has-event-previews',upcoming.length>0);rail.scrollTop=previousScroll;if(focused){const anchor=Array.from(rail.children).find(a=>a.getAttribute('href')===focused);anchor?.focus({preventScroll:true});}
 }catch{tile.classList.remove('has-event-previews');}}
 window.AuroSecurity.ready.then(refresh).catch(()=>{});setInterval(()=>{if(!document.hidden&&location.pathname==='/')refresh();},300000);
})();
