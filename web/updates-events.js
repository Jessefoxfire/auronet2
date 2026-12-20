/* Upcoming one-off events and recurring programmes are shown separately. */
(() => {
 const tile=document.querySelector('.updates-card');if(!tile)return;
 const rail=document.createElement('div');rail.className='updates-event-rail';rail.setAttribute('aria-label','Event previews. Scroll to see more events.');rail.tabIndex=0;tile.append(rail);
 const latest=document.createElement('section');latest.className='updates-latest-events';latest.setAttribute('aria-label','Upcoming and recurring events');tile.querySelector('h2').insertAdjacentElement('afterend',latest);
 let signature='',cachedEvents=[];
 function timing(event,now){
  if(!event.repeated){if(Date.parse(event.startsAt)<now.getTime()&&Date.parse(event.endsAt)>=now.getTime())return 'Ongoing · ends '+window.AuroEventStatus.relativeWhen({startsAt:event.endsAt},now);return window.AuroEventStatus.relativeWhen(event,now);}
  const schedule=event.schedule?.trim()||(!['None','See schedule',''].includes(event.recurrence||'')?event.recurrence:'');
  return schedule||(Date.parse(event.startsAt)>=now.getTime()?'Next: '+window.AuroEventStatus.relativeWhen(event,now):'See event details for the schedule.');
 }
 function recentCards(events,recurring,now){
  latest.replaceChildren();latest.hidden=false;
  const heading=document.createElement('h3');heading.textContent='Upcoming events';latest.append(heading);
  if(!events.length){const empty=document.createElement('p');empty.className='updates-event-empty';empty.textContent='No upcoming events.';latest.append(empty);}
  appendCards(latest,events.slice(0,3),now);
  if(events.length>3){const details=document.createElement('details'),summary=document.createElement('summary');details.className='updates-upcoming-more';summary.textContent='More upcoming events ('+(events.length-3)+')';details.append(summary);appendCards(details,events.slice(3),now);latest.append(details);}
  if(!recurring.length)return;
  const recurringHeading=document.createElement('h3');recurringHeading.className='updates-recurring-heading';recurringHeading.textContent='Recurring events';latest.append(recurringHeading);
  appendCards(latest,recurring.slice(0,3),now);
  if(recurring.length>3){
   const details=document.createElement('details'),summary=document.createElement('summary');details.className='updates-recurring-more';
   summary.textContent='More recurring events ('+(recurring.length-3)+')';details.append(summary);appendCards(details,recurring.slice(3),now);latest.append(details);
  }
 }
 function appendCards(root,events,now){for(const event of events){const link=document.createElement('a');link.className='updates-latest-event';link.href='/events/'+encodeURIComponent(event.id)+'/';link.title=event.title;
  let image;if(event.image){image=document.createElement('img');image.src=event.image;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';}else{image=tile.querySelector('.side-heading svg').cloneNode(true);image.classList.add('updates-latest-icon');image.setAttribute('aria-hidden','true');}
  const title=document.createElement('strong');title.textContent=event.title;const description=document.createElement('small');description.textContent=event.description?.trim()||[event.category,event.location].filter(Boolean).join(' · ')||'Open this event for details.';const when=document.createElement(event.repeated?'span':'time');when.className='updates-latest-when';if(!event.repeated)when.dateTime=event.startsAt;when.textContent=timing(event,now);link.append(image,title,description,when);root.append(link);
 }}
 async function refresh(){try{const {events}=await window.AuroSecurity.request('/api/events');cachedEvents=events;render();}catch{if(!signature){tile.classList.remove('has-event-previews');latest.hidden=true;}}}
 function render(){const now=new Date();
 const stamp=now.getTime(),dated=cachedEvents.map(event=>({event,start:Date.parse(event.startsAt)})).filter(({start})=>Number.isFinite(start));
 const upcoming=dated.filter(({event,start})=>!event.repeated&&(start>=stamp||Date.parse(event.endsAt)>=stamp)).sort((a,b)=>a.start-b.start).map(({event})=>event);
 const order=item=>item.start>=stamp?item.start:Infinity;
 const recurring=dated.filter(({event})=>event.repeated===true&&(!event.endsAt||Date.parse(event.endsAt)>=stamp)).sort((a,b)=>order(a)-order(b)||a.event.title.localeCompare(b.event.title)).map(({event})=>event);
 const previews=[...upcoming,...recurring].slice(0,30);
 const next=JSON.stringify({previews:previews.map(e=>[e.id,e.image,e.title,e.startsAt,e.repeated]),cards:[...upcoming,...recurring].map(e=>[e.id,e.image,e.title,e.description,e.location,e.category,e.addedAt,timing(e,now)])});if(next===signature)return;signature=next;const moreOpen=latest.querySelector('.updates-upcoming-more')?.open===true;recentCards(upcoming,recurring,now);const more=latest.querySelector('.updates-upcoming-more');if(more)more.open=moreOpen;
 const previousScroll=rail.scrollTop,focused=rail.contains(document.activeElement)?document.activeElement.closest('a')?.getAttribute('href'):null;rail.replaceChildren();
 for(const event of previews){const a=document.createElement('a');a.className='updates-event-thumb';a.href='/events/'+encodeURIComponent(event.id)+'/';const date=event.repeated?'Recurring':new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'}).format(new Date(event.startsAt));const label=event.title+' · '+date;a.title=label;a.setAttribute('aria-label',label);let image;if(event.image){image=document.createElement('img');image.src=event.image;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';}else{image=tile.querySelector('.side-heading svg').cloneNode(true);image.classList.add('updates-thumb-icon');image.setAttribute('aria-hidden','true');a.classList.add('has-no-image');}const caption=document.createElement('span');caption.textContent=date;a.append(image,caption);rail.append(a);}
 tile.classList.toggle('has-event-previews',previews.length>0);tile.classList.toggle('has-latest-events',upcoming.length+recurring.length>0);rail.scrollTop=previousScroll;if(focused){const anchor=Array.from(rail.children).find(a=>a.getAttribute('href')===focused);anchor?.focus({preventScroll:true});}
 }
 window.AuroSecurity.ready.then(refresh).catch(()=>{});window.addEventListener('auronet:events',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&location.pathname==='/')refresh();});setInterval(()=>{if(!document.hidden&&location.pathname==='/')refresh();},300000);
})();
