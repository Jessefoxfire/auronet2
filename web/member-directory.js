(() => {
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const present=v=>v&&v!=='None';
 const emergencyContacts=[
  {name:'Auroville Ambulance',number:'94422 24680',dial:'+919442224680',note:'24/7 medical transport',source:'https://sante.auroville.org.in/auroville-ambulance-service-247-telephone-9442224680/'},
  {name:'Auroville Safety & Security',number:'94430 90107',dial:'+919443090107',note:'24/7 local emergency assistance',source:'https://auroville.org/page/essential-services'},
  {name:'India emergency response',number:'112',dial:'112',note:'Police, fire and medical emergencies',source:'https://www.mha.gov.in/emergency-response-support-system-erss'},
  {name:'Tamil Nadu ambulance',number:'108',dial:'108',note:'Emergency ambulance service',source:'https://nhm.tn.gov.in/trauma-registry/'},
  {name:'Auroville Police Station',number:'0413 2677318',dial:'+914132677318',note:'Local police',source:'https://www.auroville.org/page/emergency-numbers-and-services'},
  {name:'Kottakuppam Police Station',number:'0413 2236148',dial:'+914132236148',note:'Nearby police station',source:'https://www.auroville.org/page/emergency-numbers-and-services'},
  {name:'Vanur Fire Station',number:'0413 2677368',dial:'+914132677368',note:'Fire and rescue',source:'https://auroville.org/page/essential-services'},
  {name:'Santé clinic',number:'0413 2622803',dial:'+914132622803',note:'During clinic hours',source:'https://sante.auroville.org.in/contact-us/'}
 ];
 function openEmergencyContacts(){
  const dialog=document.createElement('dialog');dialog.className='directory-emergency-dialog';dialog.setAttribute('aria-labelledby','directory-emergency-title');dialog.innerHTML=`<header><div><p>Help close at hand</p><h2 id="directory-emergency-title">Emergency contacts</h2></div><button type="button" data-emergency-close aria-label="Close emergency contacts">Close</button></header><p class="directory-emergency-intro">Choose a service to call. In India, dial <a href="tel:112">112</a> for emergency response.</p><div class="directory-emergency-grid">${emergencyContacts.map(contact=>`<article><h3>${esc(contact.name)}</h3><p>${esc(contact.note)}</p><a class="directory-emergency-call" href="tel:${contact.dial}" aria-label="Call ${esc(contact.name)} at ${contact.number}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M8 3H4c-1 0-1 3-1 4 0 8 6 14 14 14 1 0 4 0 4-1v-4l-5-2-2 2a14 14 0 0 1-6-6l2-2Z"/></svg>${contact.number}</a><a class="directory-emergency-source" href="${contact.source}" target="_blank" rel="noopener noreferrer" data-external>Service information</a></article>`).join('')}</div><footer>Numbers checked against official service websites on 3 Dec 2026.</footer>`;document.body.append(dialog);dialog.querySelector('[data-emergency-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function markup(){return `<section class="member-directory" aria-label="People and units directory"><section class="directory-people-controls" aria-labelledby="directory-people-heading"><header><div><h2 id="directory-people-heading">People directory</h2><p>Use the magnifying glass to find people, units and services.</p></div><div class="directory-add-listing"><button type="button" class="directory-edit" data-own-entry hidden>Edit my listing</button><button type="button" class="local-action" data-add-listing><span aria-hidden="true">＋</span> Add to directory</button></div></header><div class="directory-tabs"><button type="button" data-kind="all" aria-pressed="false">All</button><button type="button" data-kind="people" aria-pressed="true">People</button><button type="button" data-kind="units" aria-pressed="false">Units & services</button></div><div class="directory-filters"><label data-category-label>Category<select data-category><option value="">All categories</option></select></label><label>Community / location<select data-address><option value="">All locations</option></select></label></div></section><div class="directory-emergency-bar"><button type="button" data-emergency-contacts><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7Z"/></svg>Emergency contacts</button><a href="tel:+919442224680" aria-label="Call Auroville Ambulance, 94422 24680">Ambulance <strong>94422 24680</strong></a></div><details class="directory-import" hidden><summary>Admin: import directory copy</summary><p>Upload the prepared encrypted copy. Directory records are stored privately and are visible only to approved members.</p><label>Directory copy file<input type="file" accept="application/json,.json" data-import-file></label><p data-import-status role="status"></p><button type="button" data-import-submit disabled>Import directory</button></details><details class="directory-import directory-contact-import" hidden><summary>Admin: add service contacts</summary><p>Choose a prepared JSON list of up to 75 contacts. Phone numbers and emails are checked against people, units and the other contacts in the file. Existing entries stay unchanged.</p><label>Service contact file<input type="file" accept="application/json,.json" data-contact-file></label><p role="status" data-contact-status></p><button type="button" data-contact-add disabled>Add new contacts</button></details><details class="directory-import directory-photo-import" hidden><summary>Admin: import profile photos</summary><p>Import the prepared encrypted photo batches. Photos stay private to approved members. Member-uploaded pictures are kept.</p><label>Profile photo batches<input type="file" multiple accept="application/json,.json" data-photo-import-files></label><p data-photo-import-status role="status"></p><button type="button" data-photo-import-submit disabled>Import profile photos</button></details><p class="directory-status" role="status" aria-live="polite">Loading directory…</p><p class="directory-source"></p><div class="directory-results"></div><div class="directory-pagination"><button type="button" data-prev disabled>Previous</button><span data-page></span><button type="button" data-next disabled>Next</button></div></section>`;}
 function email(value){const addresses=String(value||'').match(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi)||[];return [...new Set(addresses)].map(v=>'<a href="mailto:'+esc(v)+'">'+esc(v)+'</a>').join('');}
 function contactRows(record){return [...[...new Set(String(record.email||'').match(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi)||[])].map(value=>({kind:'email',value,label:''})),...[...new Set(String(record.phone||'').match(/(?:\+|00)?\d[\d ().-]{6,}\d/g)||[])].map(value=>({kind:'phone',value,label:''})),...(Array.isArray(record.contacts)?record.contacts:[])];}
 function contactActions(record,member,myTelegram){
  const rows=contactRows(record),addresses=rows.filter(c=>c.kind==='email');
  const numbers=rows.filter(c=>c.kind==='phone').map(contact=>{const digits=contact.value.replace(/\D/g,'');let international='';if(contact.value.trim().startsWith('+'))international=digits;else if(digits.startsWith('00'))international=digits.slice(2);else if(/^[6-9]\d{9}$/.test(digits))international='91'+digits;return {...contact,number:/^[1-9]\d{7,14}$/.test(international)?international:''};}).filter(item=>item.number);
  const mailIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>',chatIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M21 11.5a9 9 0 0 1-13.5 7.8L3 21l1.6-4.7A9 9 0 1 1 21 11.5Z"/><path d="M8 7.5c0 4 2.5 6.5 6.5 7l1-2-2-1-1 1c-1.5-.7-2.5-1.7-3-3l1-1-1-2Z"/></svg>';
  const links=addresses.map((item,i)=>'<a class="directory-email-action" href="mailto:'+esc(item.value)+'" aria-label="Email '+esc((item.label?item.label+' — ':'')+item.value)+'" title="'+esc(item.value)+'">'+mailIcon+'Email'+(item.label?' · '+esc(item.label):i?' '+(i+1):'')+'</a>').join('')+numbers.map((item,i)=>'<a class="directory-whatsapp-action" href="https://wa.me/'+item.number+'" target="_blank" rel="noopener noreferrer" data-external aria-label="WhatsApp '+esc((item.label?item.label+' — ':'')+item.value)+'" title="WhatsApp '+esc(item.value)+'">'+chatIcon+'WhatsApp'+(item.label?' · '+esc(item.label):i?' '+(i+1):'')+'</a>').join('');
  const telegramIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 18-7-4 16-5-5-4 3 1-5 8-6-10 5z"/></svg>';
  const telegram=member?.telegram?'<button class="directory-telegram-action" type="button" data-directory-telegram aria-haspopup="dialog" aria-label="Telegram options for '+esc(member.name)+'">'+telegramIcon+'Telegram</button>':myTelegram?'<a class="directory-telegram-action" href="/profile/?edit=contact">'+telegramIcon+(myTelegram.mode==='request'?'Telegram requests on':'Telegram enabled')+'</a>':'';
  const note=myTelegram&&!myTelegram.visible?'<p class="directory-telegram-note">Only you can see this status. Turn on Find me by name to show Telegram on your card to approved members.</p>':'';
  return links||telegram?'<div class="directory-contact-actions" aria-label="Contact '+esc(record.name)+'">'+links+telegram+'</div>'+note:'';
 }
 function contacts(record){return (present(record.email)?'<div class="directory-contact"><span>Email</span><div>'+(email(record.email)||esc(record.email))+'</div></div>':'')+(present(record.phone)?'<div class="directory-contact"><span>Phone</span><div>'+esc(record.phone)+'</div></div>':'')+(record.contacts||[]).map(contact=>'<div class="directory-contact directory-labelled-contact"><span>'+(contact.kind==='email'?'Email':'Phone')+'</span><div>'+(contact.label?'<strong>'+esc(contact.label)+'</strong>':'')+'<a href="'+(contact.kind==='email'?'mailto:'+esc(contact.value):'tel:'+esc(contact.value.replace(/[^+\d]/g,'')))+'">'+esc(contact.value)+'</a></div></div>').join('');}

 function marketplaceOffers(listings){
  const offers=(Array.isArray(listings)?listings:[]).filter(item=>item&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(item.id||'')&&['Sell','Donate'].includes(item.kind)&&typeof item.title==='string'&&item.title.trim());
  if(!offers.length)return '';
  const price=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
  const list=items=>'<ul>'+items.map(item=>'<li><a href="/buy-sell-donate/?listing='+item.id+'">'+esc(item.title)+'</a><small>'+esc(item.kind==='Donate'||item.pricePaise===0?'Free':Number.isFinite(item.pricePaise)&&item.pricePaise>0?price.format(item.pricePaise/100):'Contact for price')+'</small></li>').join('')+'</ul>';
  return '<section class="directory-marketplace" aria-label="Marketplace listings"><h3>Marketplace listings</h3>'+list(offers.slice(0,4))+(offers.length>4?'<details><summary>Show '+(offers.length-4)+' more</summary>'+list(offers.slice(4))+'</details>':'')+'</section>';
 }
 function reviewMarkup(){
  return '<section class="service-reviews" aria-label="Service reviews">'+
   '<div class="review-tools"><button type="button" data-read-reviews aria-expanded="false"></button><button type="button" data-write-review aria-expanded="false">Write a review</button></div>'+
   '<div data-review-editor hidden><label>Your review<textarea rows="3" maxlength="1000" placeholder="What was your experience with this service?"></textarea></label>'+
   '<small>Approved members will see your review and star rating without your name.</small>'+
   '<div class="review-tools"><button type="button" data-cancel-review>Cancel</button><button type="button" data-post-review>Post review</button></div></div>'+
   '<div role="status" data-review-status></div><div data-review-list hidden></div>'+
   '<button type="button" data-more-reviews hidden>Show more reviews</button></section>';
 }
 function ratingMarkup(record){
  if(!record.rating)return '';
  const stars=Array.from({length:10},(_,i)=>'<button type="button" data-score="'+(i+1)+'" aria-label="'+(i+1)+' out of 10 stars" title="'+(i+1)+' / 10"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 2 3 6.3 7 .9-5.1 4.9 1.3 7-6.2-3.4-6.2 3.4 1.3-7L2 9.2l7-.9Z"/></svg></button>').join('');
  return '<section class="service-rating" data-rating-id="'+esc(record.id)+'" aria-label="Rate '+esc(record.title||record.name)+'">'+
   '<div><strong>Service rating</strong><span data-average></span></div>'+
   '<div class="service-stars" role="group" aria-label="Rate this service from 1 to 10">'+stars+'</div>'+
   '<div><span role="status" data-rating-status></span><button type="button" data-clear-score>Remove rating</button></div>'+reviewMarkup()+'</section>';
 }
 function bindRatings(root,records,base){
  const byId=new Map(records.filter(r=>r.rating).map(r=>[r.id,r]));
  root.querySelectorAll('[data-rating-id]').forEach(box=>{
   const record=byId.get(box.dataset.ratingId),stars=[...box.querySelectorAll('[data-score]')];
   const average=box.querySelector('[data-average]'),status=box.querySelector('[data-rating-status]'),clear=box.querySelector('[data-clear-score]');
   let pending=false;
   const url=(typeof base==='function'?base(record):base)+encodeURIComponent(record.id),find=selector=>box.querySelector(selector);
   const read=find('[data-read-reviews]'),write=find('[data-write-review]'),editor=find('[data-review-editor]');
   const input=editor.querySelector('textarea'),post=find('[data-post-review]'),list=find('[data-review-list]');
   const feedback=find('[data-review-status]'),more=find('[data-more-reviews]');
   let reviews=[],hasMore=false,page=0;
   function setBusy(busy){
    pending=busy;
    if(busy)box.setAttribute('aria-busy','true');
    else box.removeAttribute('aria-busy');
    for(const button of box.querySelectorAll('button'))button.disabled=busy;
    reviewControls();
   }
   function showEditor(open){
    editor.hidden=!open;write.setAttribute('aria-expanded',String(open));
    if(open){
     input.value=reviews.find(review=>review.mine)?.text||'';
     input.focus();
    }
   }
   function showReviews(open){
    list.hidden=!open;read.setAttribute('aria-expanded',String(open));more.hidden=!open||!hasMore;
   }
   function reviewControls(){
    const n=record.reviewCount||0;
    read.textContent=n===1?'1 review':n+' reviews';
    read.disabled=pending||!n;
    write.textContent=record.hasReview?'Edit review':'Write a review';
    post.textContent=record.hasReview?'Save changes':'Post review';
    post.disabled=pending||!record.rating.mine;
    editor.querySelector('small').textContent=record.rating.mine?
     'Approved members will see your review and star rating without your name.':'Choose a star rating above before posting.';
    if(!n)showReviews(false);
   }
   function showEntries(){
    list.replaceChildren();
    for(const item of reviews){
     const article=document.createElement('article'),head=document.createElement('div'),score=document.createElement('strong');
     score.textContent='★ '+item.score+' / 10';
     const date=new Date(item.updatedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
     head.append(score,(item.mine?'Your review · ':'')+date);
     const text=document.createElement('p');text.textContent=item.text;
     article.append(head,text);
     if(item.mine){
      const remove=document.createElement('button');remove.type='button';remove.textContent='Remove review';
      remove.onclick=()=>{if(!pending&&confirm('Remove your written review and keep your star rating?'))loadReviews(1,null);};
      article.append(remove);
     }
     list.append(article);
    }
   }
   function update(data){
    record.rating=data.rating;record.hasReview=data.hasReview;record.reviewCount=data.reviewCount;
    render();
   }
   async function loadReviews(next=1,review,editing=false){
    if(pending)return;
    const saving=review!==undefined;
    setBusy(true);feedback.textContent=saving?'Saving review…':'Loading reviews…';
    if(saving)input.readOnly=true;
    try{
     const data=await window.AuroSecurity.request(url+'/reviews'+(saving?'':'?page='+next),saving?{method:'PUT',data:{review}}:{});
     reviews=next===1?data.reviews:reviews.concat(data.reviews);
     page=data.page;hasMore=data.more;
     update(data);showEntries();showReviews(data.reviewCount>0);
     feedback.textContent='';
     if(saving){
      input.value='';showEditor(false);
      feedback.textContent=review===null?'Review removed. Your rating was kept.':'Review saved.';
     }else if(editing)showEditor(true);
    }catch(error){feedback.textContent=error.message||'Could not load reviews. Try again.';}
    finally{input.readOnly=false;setBusy(false);}
   }
   read.onclick=()=>{if(!pending){if(list.hidden)loadReviews();else showReviews(false);}};
   write.onclick=()=>{
    if(pending)return;
    feedback.textContent='';
    if(!editor.hidden){input.focus();return;}
    if(record.hasReview)return loadReviews(1,undefined,true);
    showEditor(true);
   };
   find('[data-cancel-review]').onclick=()=>{if(!pending){showEditor(false);feedback.textContent='';write.focus();}};
   post.onclick=()=>{
    if(!input.value.trim()){feedback.textContent='Write your review before posting.';input.focus();return;}
    return loadReviews(1,input.value.trim());
   };
   more.onclick=()=>loadReviews(page+1);
   function paint(score){
    stars.forEach((star,i)=>star.classList.toggle('lit',i<score));
   }
   function render(){
    const {mine,average:mean,count}=record.rating;
    average.textContent=count?mean.toFixed(1)+' / 10 · '+count+(count===1?' rating':' ratings'):'No ratings yet';
    status.textContent=mine?'Your rating · '+mine+' / 10':'Choose 1–10 stars';
    clear.hidden=!mine;
    stars.forEach((star,i)=>star.setAttribute('aria-pressed',String(i+1===mine)));
    paint(mine||0);reviewControls();
   }
   async function save(score){
    if(pending)return;
    if(score===null&&record.hasReview&&!confirm('Remove both your star rating and your written review?'))return;
    setBusy(true);status.textContent='Saving…';
    try{
     const data=await window.AuroSecurity.request(url+'/rating',{method:'PUT',data:{score}});
     update(data);feedback.textContent='';
     if(!score){
      status.textContent='Rating removed';reviews=reviews.filter(item=>!item.mine);showEditor(false);
     }else for(const item of reviews)if(item.mine)item.score=score;
     showEntries();
    }catch(error){render();status.textContent=error.message||'Could not save your rating.';}
    finally{setBusy(false);}
   }
   stars.forEach((star,i)=>{
    star.onclick=()=>save(i+1);
    star.onpointerenter=()=>{if(!pending)paint(i+1);};
   });
   box.querySelector('.service-stars').onpointerleave=()=>paint(record.rating.mine||0);
   clear.onclick=()=>save(null);
   render();
  });
 }
 function card(record,kind,member,myTelegram,marketplaceListings){
  const initials=record.name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join(''),person=kind==='people';
  const image=record.servicePhoto||((record.rating||!person)&&record.photo);
  const servicePhoto=image?'<a class="directory-service-photo" href="'+esc(image)+'" target="_blank" rel="noopener noreferrer"><img src="'+esc(image)+'" alt="View full photo of '+esc(record.name)+'" loading="lazy"></a>':'';
  const avatar=record.photo&&!image?'<img class="directory-avatar" src="'+esc(record.photo)+'" alt="" loading="lazy">':'<span class="directory-initials" aria-hidden="true">'+esc(initials)+'</span>';
  const photoSource=person&&/^https:\/\/aiis\.auroville\.org\.in\/(?:private\/)?files\//.test(record.photoSourceUrl||'')&&!/auroville\.png/.test(record.photoSourceUrl)&&/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(record.photoSourceUrl);
  return `<article class="directory-card"><div class="directory-card-heading">${avatar}<div><h2>${esc(record.name)}</h2>${present(record.subtitle)?'<span class="directory-category">'+esc(record.subtitle)+'</span>':''}</div></div><div class="directory-card-body">${servicePhoto}${person&&present(record.aliasOrType)?'<p class="directory-alias">Known as <strong>'+esc(record.aliasOrType)+'</strong></p>':''}${present(record.address)?'<p class="directory-address"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'+esc(record.address)+'</p>':''}${!person&&present(record.category)?'<p class="directory-unit-category">'+esc((present(record.aliasOrType)?record.aliasOrType+' · ':'')+record.category)+'</p>':''}${!person&&present(record.scope)?'<p class="directory-scope">'+esc(record.scope)+'</p>':''}${contacts(record)}${!person&&present(record.website)&&/^https?:\/\//i.test(record.website)?'<p class="directory-website"><a href="'+esc(record.website)+'" target="_blank" rel="noopener noreferrer" data-external>Website ↗</a></p>':''}</div>${member?'<div class="directory-contact-actions"><button class="local-action" type="button" data-message-member>Message '+esc(member.name)+'</button></div>':''}${contactActions(record,member,myTelegram)}${person?marketplaceOffers(marketplaceListings):''}${!person&&record.executives?.length?'<details class="directory-executives"><summary>Executive / manager information ('+record.executives.length+')</summary>'+record.executives.map(p=>'<div><strong>'+esc(p.name)+'</strong><p>'+esc(p.details.startsWith(p.name+'\n')?p.details.slice(p.name.length+1):p.details)+'</p></div>').join('')+'</details>':''}${ratingMarkup(record)}<footer class="directory-card-footer"><div>${record.createdByMember?'<span class="directory-original">Added by a community member</span>':record.sourceUrl?'<a class="directory-original" href="'+esc(record.sourceUrl)+'" target="_blank" rel="noopener noreferrer" data-external>AIIS record</a>':member?'<span class="directory-original">AuroNet2 member</span>':''}${photoSource?' <a class="directory-original" href="'+esc(record.photoSourceUrl)+'" target="_blank" rel="noopener noreferrer" data-external>Original photo</a>':''}</div><div><button type="button" class="directory-edit" data-share-listing>Share</button>${record.canEdit?'<button type="button" class="directory-edit" data-edit-entry="'+esc(record.id)+'" data-edit-kind="'+(person?'people':'units')+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m15 4 5 5M4 20l5-1L20 8a3.5 3.5 0 0 0-5-5L4 14Z"/></svg>Edit listing</button>':''}</div></footer><div class="directory-share-feedback" role="status" hidden></div></article>`;
 }
 const showNewEntry=entry=>window.AuroNetNavigation.go('/directory/?kind=people&entry='+encodeURIComponent(entry.id));
 function addPerson(){openEditor(null,showNewEntry,'other');}
 function bind(root){
  if(!root)return;const emergency=root.querySelector('[data-emergency-contacts]');if(emergency)emergency.onclick=openEmergencyContacts;const category=root.querySelector('[data-category]'),address=root.querySelector('[data-address]'),status=root.querySelector('.directory-status'),results=root.querySelector('.directory-results'),source=root.querySelector('.directory-source'),prev=root.querySelector('[data-prev]'),next=root.querySelector('[data-next]'),position=root.querySelector('[data-page]');const params=new URL(location.href).searchParams;
  const add=root.querySelector('[data-add-listing]');
  if(add)add.onclick=addPerson;
  let serviceCategory=(params.get('serviceCategory')||'').slice(0,40);
  let kind=['all','units'].includes(params.get('kind'))?params.get('kind'):'people',page=1,revision=0,optionsKind='',query=(params.get('q')||'').slice(0,200).trim();let listing=kind==='units'&&['unit','service'].includes(params.get('listing'))?params.get('listing'):'';const memberId=params.get('member'),entryId=params.get('entry');
  function bindEditors(refresh,records){
   bindRatings(results,records,r=>r.entryKind==='units'?'/api/directory/units/':'/api/directory/people/');
   results.querySelectorAll('[data-share-listing]').forEach((button,index)=>{
    const record=records[index],params=memberId?{member:memberId}:{kind:record.entryKind||kind,entry:record.id};
    const href='/directory/?'+new URLSearchParams(params);
    const feedback=button.closest('article').querySelector('.directory-share-feedback');
    button.onclick=async()=>{
     feedback.hidden=true;
     const result=await window.AuroUnifiedSearch.shareResult(href,location.origin,navigator,record.name);
     if(!result)return;
     feedback.textContent=result.message;
     if(result.url){
      const input=document.createElement('input');input.readOnly=true;input.value=result.url;
      input.setAttribute('aria-label','Directory listing link');feedback.append(input);
      feedback.hidden=false;input.select();
     }else feedback.hidden=false;
    };
   });
   results.querySelectorAll('[data-edit-entry]').forEach(b=>b.onclick=()=>editEntry(b.dataset.editEntry,refresh,status,b.dataset.editKind||'people'));}
  async function loadDetail(){
   root.classList.add('directory-detail');
   status.textContent='Opening directory listing…';
   const breadcrumb='<a class="directory-back" href="/?search=1" data-open-unified-search aria-haspopup="dialog">← Back to search</a>';
   try{
    const path=memberId?'/api/member-search/'+encodeURIComponent(memberId)+'/entry':'/api/directory?'+new URLSearchParams({kind,entry:entryId});
    const data=await window.AuroSecurity.request(path);if(!root.isConnected)return;
    const member=memberId?{id:memberId,name:data.name,telegram:data.telegram===true}:data.messageMember||null,record=data.entry||(member?{name:member.name}:null);
    if(!record)throw Error('Directory entry not found.');
    results.innerHTML=card(record,member?'people':kind,member,data.myTelegram,data.marketplaceListings);
    bindEditors(loadDetail,[record]);
    const message=results.querySelector('[data-message-member]');
    if(message)message.onclick=async()=>{try{await window.AuroMemberContact.openByMember(member.id,member.name,message);}catch(e){status.textContent=e.message||'Could not open message options.';}};
    const telegram=results.querySelector('[data-directory-telegram]');
    if(telegram&&member?.telegram)telegram.onclick=()=>window.AuroMemberContact.openByMember(member.id,member.name,telegram,'telegram');
    status.innerHTML=breadcrumb;
   }catch(e){if(root.isConnected){results.replaceChildren();status.innerHTML=breadcrumb;const feedback=document.createElement('p');feedback.textContent=e.message;status.append(feedback);}}
  }
  if(memberId||entryId){window.AuroSecurity.ready.then(loadDetail).catch(e=>status.textContent=e.message);return;}
  function options(select,values,label){const selected=select.value;select.innerHTML='<option value="">'+label+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');if(values.includes(selected))select.value=selected;}
  async function load(){const serial=++revision;status.textContent='Searching directory…';prev.disabled=next.disabled=true;try{const q=new URLSearchParams({kind,page:String(page),q:query,...(serviceCategory?{serviceCategory}:{}),category:category.value,address:address.value,...(listing?{listing}:{})}),data=await window.AuroSecurity.request('/api/directory?'+q);if(serial!==revision||!root.isConnected)return;page=data.page;results.innerHTML=data.entries.map(r=>card(r,r.entryKind||kind)).join('')||'<p class="directory-empty">No matching entries. Try changing the filters or use the magnifying glass to search again.</p>';const own=root.querySelector('[data-own-entry]');if(own){
   own.hidden=false;
   own.textContent=data.ownEntryId?'Edit my listing':'Add my listing';
   own.onclick=data.ownEntryId?()=>editEntry(data.ownEntryId,load,status):()=>openEditor(null,showNewEntry,'self');
  }bindEditors(load,data.entries);root.querySelectorAll('[data-kind]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.kind===kind));b.textContent=(b.dataset.kind==='all'?'All':b.dataset.kind==='people'?'People':'Units & services')+' · '+(b.dataset.kind==='all'?data.counts.people+data.counts.units:data.counts[b.dataset.kind]).toLocaleString();});if(optionsKind!==kind){options(category,data.categories,'All categories');options(address,data.addresses,'All locations');optionsKind=kind;}status.textContent=data.total.toLocaleString()+' '+(kind==='all'?(data.total===1?'entry':'entries'):kind==='people'?(data.total===1?'person':'people'):(listing==='service'?(data.total===1?'service':'services'):data.total===1?'unit':'units'))+(query||category.value||address.value?' found':' in this directory');source.innerHTML=(serviceCategory?'Showing '+esc(serviceCategory)+' services. <a href="/directory/?kind=all">Clear category</a>. ':query?'Showing results for <strong>'+esc(query)+'</strong>. <a href="/directory/?kind='+encodeURIComponent(kind)+'">Clear search</a>. ':'')+(data.copiedAt?'Copied from <a href="'+esc(data.sourceUrl)+'" target="_blank" rel="noopener noreferrer" data-external>AIIS</a> on '+esc(data.copiedAt)+'. ':'')+'You can edit your own listing and those you add for others. AIIS links may require a separate sign-in.';position.textContent='Page '+page+' of '+data.pages;prev.disabled=page<=1;next.disabled=page>=data.pages;}catch(e){if(serial===revision){status.textContent=e.message;results.replaceChildren();position.textContent='';}}}
  root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;serviceCategory=listing='';page=1;category.value=address.value='';optionsKind='';history.replaceState(null,'','/directory/?'+new URLSearchParams(query?{kind,q:query}:{kind}));const route=root.closest('#local-page');if(route)route.dataset.routeKey=location.pathname+location.search;load();});category.onchange=address.onchange=()=>{page=1;load();};prev.onclick=()=>{if(page>1){page--;load();}};next.onclick=()=>{page++;load();};window.AuroSecurity.ready.then(async session=>{if(session.role==='Admin'){bindContactImport(root,async()=>{optionsKind='';await load();});bindPhotoImport(root,load);const box=root.querySelector('.directory-import'),file=root.querySelector('[data-import-file]'),submit=root.querySelector('[data-import-submit]'),feedback=root.querySelector('[data-import-status]');box.hidden=false;let snapshot=null,importRevision='';try{importRevision=(await window.AuroSecurity.request('/api/admin/directory-import')).revision;}catch(e){feedback.textContent=e.message;}
   file.onchange=async()=>{snapshot=null;submit.disabled=true;const chosen=file.files?.[0];if(!chosen)return;try{if(chosen.size>4*1024*1024)throw Error('Choose a directory copy under 4 MB.');const value=JSON.parse(await chosen.text());if(value.v!==1||!value.counts||typeof value.payload!=='string')throw Error('Choose the prepared encrypted directory copy.');snapshot=value;feedback.textContent=value.counts.people.toLocaleString()+' people and '+value.counts.units.toLocaleString()+' units, copied '+value.copiedAt+'. Ready to import for approved members.';submit.disabled=false;}catch(e){feedback.textContent=e.message;}};
   submit.onclick=async()=>{if(!snapshot)return;submit.disabled=file.disabled=true;feedback.textContent='Importing the private directory copy…';try{const result=await window.AuroSecurity.request('/api/admin/directory-import',{method:'POST',data:{snapshot,expectedRevision:importRevision,confirm:true}});importRevision=result.revision;snapshot=null;file.value='';feedback.textContent='Directory imported. Available to approved members.';box.open=false;optionsKind='';page=1;await load();}catch(e){feedback.textContent=e.message;}finally{file.disabled=false;submit.disabled=!snapshot;}};
  }await load();}).catch(e=>status.textContent=e.message);
 }
 function bindContactImport(root,onSaved){
  const box=root.querySelector('.directory-contact-import');
  if(!box)return;
  box.hidden=false;
  const file=box.querySelector('[data-contact-file]'),button=box.querySelector('[data-contact-add]'),feedback=box.querySelector('[data-contact-status]');
  let entries=null;
  const send=(rows,confirm)=>window.AuroSecurity.request('/api/admin/directory-contacts',{method:'POST',data:{entries:rows,confirm}});
  file.onchange=async()=>{
   entries=null;button.disabled=true;feedback.textContent='';
   const chosen=file.files?.[0];if(!chosen)return;
   file.disabled=true;
   try{
    if(chosen.size>96000)throw Error('Choose a contact file under 96 KB.');
    const rows=JSON.parse(await chosen.text());
    feedback.textContent='Checking for existing contacts…';
    const {ready,skipped}=await send(rows,false);
    feedback.textContent=ready+' new contacts for approved members. '+skipped.length+' already listed or repeated.'+(skipped.length?' Skipped file entries: '+skipped.join(', ')+'.':'');
    if(ready){entries=rows;button.disabled=false;}
   }catch(e){feedback.textContent=e.message;}
   finally{file.disabled=false;}
  };
  button.onclick=async()=>{
   if(!entries)return;
   file.disabled=button.disabled=true;feedback.textContent='Adding new contacts…';
   try{
    const {added,total}=await send(entries,true);
    feedback.textContent=added+' contacts added. '+(total-added)+' skipped. Existing listings unchanged.';
    file.value='';entries=null;
    await onSaved();
   }catch(e){feedback.textContent=e.message;}
   finally{file.disabled=false;button.disabled=!entries;}
  };
 }
 function bindPhotoImport(root,onSaved){
  const box=root.querySelector('.directory-photo-import');if(!box)return;box.hidden=false;const files=box.querySelector('[data-photo-import-files]'),submit=box.querySelector('[data-photo-import-submit]'),status=box.querySelector('[data-photo-import-status]');let chosen=[];
  window.AuroSecurity.request('/api/admin/directory-photos').then(data=>status.textContent=data.importedCount.toLocaleString()+' imported profile photos.').catch(error=>status.textContent=error.message);
  files.onchange=()=>{chosen=[...(files.files||[])].sort((a,b)=>a.name.localeCompare(b.name));submit.disabled=!chosen.length;status.textContent=chosen.length+' photo batches selected.';};
  submit.onclick=async()=>{if(!chosen.length)return;submit.disabled=files.disabled=true;let complete=0;try{for(const file of chosen){status.textContent='Importing photo batch '+(complete+1)+' of '+chosen.length+'…';if(file.size>4*1024*1024)throw Error('Choose photo batches under 4 MB.');const batch=JSON.parse(await file.text());const result=await window.AuroSecurity.request('/api/admin/directory-photos',{method:'POST',data:{batch}});complete++;status.textContent=result.importedCount.toLocaleString()+' profile photos imported ('+complete+' of '+chosen.length+' batches).';}chosen=[];files.value='';box.open=false;await onSaved();}catch(error){status.textContent=error.message+' Completed '+complete+' batches. Retrying is safe.';}finally{files.disabled=false;submit.disabled=!chosen.length;}};
 }
 async function editEntry(id,onSaved,feedback,kind='people'){
  try{const {entry}=await window.AuroSecurity.request('/api/directory/'+kind+'/'+encodeURIComponent(id));openEditor(entry,onSaved);}catch(error){feedback.textContent=error.message;}
 }
 function autofillMarkup(){
  return '<section class="directory-autofill" tabindex="0" aria-label="Autofill contact details">'+
   '<div><button class="local-action" type="button" data-autofill-paste>Paste image &amp; autofill</button>'+
   '<label class="directory-upload-button">Upload image &amp; autofill<input type="file" data-autofill-file accept="image/jpeg,image/png,image/webp"></label></div>'+
   '<small>Paste here with ⌘V / Ctrl+V or upload a contact card. OpenAI reads the image to fill empty fields. The image stays off the listing.</small>'+
   '<p role="status" data-autofill-status></p></section>';
 }
 function fillContactFields(form,suggestion,contacts,addContact){
  let filled=0;
  for(const key of ['name','aliasOrType','subtitle','address']){
   const input=form.elements[key];
   if(suggestion[key]&&!input.value.trim()){input.value=suggestion[key];filled++;}
  }
  const id=(kind,value)=>kind==='phone'?value.replace(/\D/g,''):value.trim().toLowerCase();
  const seen=new Set(contacts.map(c=>id(c.kind,c.value)));
  for(const kind of ['phone','email']){
   for(const value of form.elements[kind].value.split(/[\n,;]+/))seen.add(id(kind,value));
  }
  let rows=contacts.length,skipped=0;
  for(const contact of suggestion.contacts){
   const {kind,value,label}=contact,key=id(kind,value);
   if(seen.has(key))continue;
   const field=form.elements[kind],next=[field.value.trim(),value].filter(Boolean).join('\n');
   if(!label&&next.length<=field.maxLength)field.value=next;
   else if(rows<20){addContact(kind,contact);rows++;}
   else{skipped++;continue;}
   seen.add(key);filled++;
  }
  return {filled,skipped};
 }
 function bindAutofill(form,readContacts,addContact){
  const box=form.querySelector('.directory-autofill');
  if(!box)return ()=>false;
  const paste=box.querySelector('[data-autofill-paste]'),file=box.querySelector('[data-autofill-file]'),
   feedback=box.querySelector('[data-autofill-status]'),submit=form.querySelector('[type="submit"]');
  let reading=false;
  async function detect(getFile){
   if(reading||submit.disabled)return;
   reading=true;submit.disabled=paste.disabled=file.disabled=true;
   feedback.textContent='Reading contact details…';
   try{
    const image=await window.AuroPostEditor.prepare(await getFile());
    if(!form.isConnected)return;
    const data=new FormData();data.set('image',image,'contact.jpg');
    const {suggestion}=await window.AuroSecurity.request('/api/directory/autofill',{method:'POST',form:data});
    if(!form.isConnected)return;
    const {filled,skipped}=fillContactFields(form,suggestion,readContacts(),addContact);
    feedback.textContent=(filled?'Details filled in. Check names and numbers before saving.':'No new details to fill. Existing entries were kept.')+(skipped?' Some contacts did not fit.':'');
   }catch(error){feedback.textContent=error.message||'Could not read this image. Try a clearer screenshot.';}
   finally{reading=false;file.value='';submit.disabled=paste.disabled=file.disabled=false;}
  }
  paste.onclick=()=>detect(()=>window.AuroPostEditor.readClipboardImage());
  file.onchange=()=>{if(file.files[0])return detect(()=>file.files[0]);};
  box.addEventListener('paste',event=>{
   const data=event.clipboardData;
   const image=[...(data?.files||[])].find(f=>f.type.startsWith('image/'))||
    [...(data?.items||[])].find(i=>i.kind==='file'&&i.type.startsWith('image/'))?.getAsFile();
   if(!image)return;
   event.preventDefault();event.stopPropagation();return detect(()=>image);
  });
  return ()=>reading;
 }
 function openEditor(entry,onSaved,listingFor='self'){
  const unit=entry?.entryKind==='units';let creating=!entry;entry=entry||{version:0,name:listingFor==='self'?window.AuroSecurity.session?.displayName||'':''};
  const dialog=document.createElement('dialog');dialog.className='directory-edit-dialog';dialog.setAttribute('aria-labelledby','directory-edit-title');
  const text=(name,label,max,required=false,type='text')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(present(entry[name])?entry[name]:'')}" maxlength="${max}" ${required?'required':''}></label>`;
  dialog.innerHTML=`<form><header><div><p>${unit?'Community unit / service':'People directory'}</p><h2 id="directory-edit-title">${unit?'Edit unit / service listing':creating?(listingFor==='other'?'Add someone to the directory':'Add my listing'):'Edit directory listing'}</h2></div><button type="button" data-close aria-label="Close directory editor">Close</button></header>${creating&&listingFor==='other'?'<p class="directory-add-note">Only share details and photos you have permission to share. Approved members can see this listing.</p>':''}${unit?'':autofillMarkup()}<section class="directory-photo-editor"><img data-photo-preview alt="Photo preview" ${entry.photo?'src="'+esc(entry.photo)+'"':'hidden'}><div><label class="directory-upload-button">Add photo<input type="file" accept="image/jpeg,image/png,image/webp" data-photo-file></label><div class="directory-paste-target" tabindex="0">Paste photo here with ⌘V / Ctrl+V</div><button type="button" data-remove-photo ${entry.photo?'':'hidden'}>Remove photo</button><small>JPG, PNG or WebP · Up to 8 MB. You can also paste with ⌘V / Ctrl+V.</small></div></section><div class="directory-edit-fields">${text('name','Name',180,true)}${text('aliasOrType',unit?'Unit type':'Preferred name',180)}${text('subtitle',unit?'Trust / service type':'Community status',120)}${text('address','Community / location',240)}${unit?text('category','Category',180)+text('website','Website',2000,false,'url')+'<label class="directory-unit-scope">Products / services / description<textarea name="scope" rows="4" maxlength="4000">'+esc(present(entry.scope)?entry.scope:'')+'</textarea></label>':''}<label>Email addresses<textarea name="email" rows="3" maxlength="1000" placeholder="One email address per line">${esc(present(entry.email)?entry.email:'')}</textarea></label><label>Phone numbers<textarea name="phone" rows="3" maxlength="500" placeholder="One number per line; include country codes">${esc(present(entry.phone)?entry.phone:'')}</textarea><small>Indian mobile numbers use +91 for WhatsApp. Include the country code for other numbers.</small></label><section class="directory-extra-contacts" aria-label="Additional contact details"><h3>Additional contact details</h3><p>Add a name or purpose, such as Bookings, Office or Reservations.</p><div data-extra-contacts></div><div class="directory-contact-add"><button type="button" data-add-contact="phone">＋ Add phone number</button><button type="button" data-add-contact="email">＋ Add email</button></div></section></div><p class="directory-save-status" role="status" aria-live="polite"></p><footer><button type="button" data-close>Cancel</button><button type="submit" class="local-action">${creating?'Add listing':'Save changes'}</button></footer></form>`;
  document.body.append(dialog);dialog.showModal();const form=dialog.querySelector('form'),status=dialog.querySelector('.directory-save-status'),preview=dialog.querySelector('[data-photo-preview]'),remove=dialog.querySelector('[data-remove-photo]'),file=dialog.querySelector('[data-photo-file]');let busy=false,preparing=false,sequence=0,photo=entry.photo||'',blob=null,previewUrl='';
  if(creating&&listingFor==='other'||entry.contactType){
   const label=document.createElement('label');label.className='directory-contact-type';
   label.innerHTML='Listing type<select name="contactType"><option value="auto">Detect from contact details</option><option value="service">Service provider</option><option value="person">Personal contact</option></select><small>Only service providers show ratings and reviews.</small>';
   label.querySelector('select').value=entry.contactType||'auto';
   const category=document.createElement('label');
   category.innerHTML='Service category (optional)<input name="serviceCategory" maxlength="40" placeholder="Detect from name or type a new category">';
   category.querySelector('input').value=entry.serviceCategory||'';
   const type=label.querySelector('select');
   type.onchange=()=>{category.hidden=type.value!=='service';};type.onchange();
   form.querySelector('.directory-edit-fields').prepend(label,category);
  }
  const contactList=form.querySelector('[data-extra-contacts]');let contactSerial=0;
  function addContact(kind,contact={}){if(busy)return;if(contactList.querySelectorAll('[data-contact-row]').length>=20){status.textContent='Add up to 20 additional contact details.';return;}const serial=++contactSerial,row=document.createElement('div');row.className='directory-contact-row';row.dataset.contactRow=kind;row.innerHTML='<label>Description / name<input data-contact-label maxlength="80" value="'+esc(contact.label||'')+'" placeholder="e.g. Bookings"></label><label>'+(kind==='phone'?'Phone number':'Email address')+'<input data-contact-value type="'+(kind==='phone'?'tel':'email')+'" maxlength="'+(kind==='phone'?80:254)+'" value="'+esc(contact.value||'')+'" required placeholder="'+(kind==='phone'?'Include country code if outside India':'name@example.com')+'"></label><button type="button" data-remove-contact aria-label="Remove '+(kind==='phone'?'phone number':'email')+' '+serial+'">Remove</button>';row.querySelector('[data-remove-contact]').onclick=()=>{if(!busy)row.remove();};contactList.append(row);if(!contact.value)row.querySelector('[data-contact-label]').focus();}
  for(const contact of entry.contacts||[])addContact(contact.kind,contact);
  form.querySelectorAll('[data-add-contact]').forEach(button=>button.onclick=()=>addContact(button.dataset.addContact));
  const readContacts=()=>[...contactList.querySelectorAll('[data-contact-row]')].map(row=>({kind:row.dataset.contactRow,label:row.querySelector('[data-contact-label]').value.trim(),value:row.querySelector('[data-contact-value]').value.trim()}));
  const autofilling=bindAutofill(form,readContacts,addContact);
  const release=()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}};
  dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{sequence++;release();dialog.remove();},{once:true});
  async function attach(chosen){if(busy)return;const serial=++sequence;preparing=true;status.textContent='Preparing photo…';try{const prepared=await window.AuroPostEditor.prepare(chosen);if(serial!==sequence||!dialog.isConnected)return;release();blob=prepared;previewUrl=URL.createObjectURL(blob);preview.src=previewUrl;preview.hidden=false;remove.hidden=false;status.textContent='Photo ready. Save to update the listing.';}catch(error){if(serial===sequence)status.textContent=error.message;}finally{if(serial===sequence)preparing=false;file.value='';}}
  file.onchange=()=>{if(file.files?.[0])attach(file.files[0]);};window.AuroPostEditor.bindClipboard(form,attach,status);
  remove.onclick=()=>{if(busy)return;sequence++;preparing=false;release();blob=null;photo='';preview.removeAttribute('src');preview.hidden=true;remove.hidden=true;status.textContent='Photo removed. Save changes to confirm.';};
  form.onsubmit=async event=>{event.preventDefault();if(busy||autofilling())return;if(preparing){status.textContent='Please wait for your photo to finish preparing.';return;}busy=true;form.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);status.textContent='Saving listing…';try{const fields=Object.fromEntries(['name','subtitle','aliasOrType','address','email','phone',...(unit?['category','scope','website']:[])].map(key=>[key,form.elements[key].value.trim()])),wasCreating=creating;fields.contacts=readContacts();if(form.elements.contactType)fields.contactType=form.elements.contactType.value;if(fields.contactType==='service')fields.serviceCategory=form.elements.serviceCategory.value.trim();if(creating){entry=(await window.AuroSecurity.request('/api/directory/people',{method:'POST',data:{...fields,listingFor,photo:''}})).entry;creating=false;dialog.querySelector('#directory-edit-title').textContent='Edit directory listing';form.querySelector('button[type="submit"]').textContent='Save changes';}if(blob){const upload=new FormData();upload.set('photo',blob,'directory-photo.jpg');photo=(await window.AuroSecurity.request('/api/directory/'+(unit?'units':'people')+'/'+encodeURIComponent(entry.id)+'/photo',{method:'POST',form:upload})).photo;blob=null;}if(!wasCreating||photo!==(entry.photo||''))await window.AuroSecurity.request('/api/directory/'+(unit?'units':'people')+'/'+encodeURIComponent(entry.id),{method:'PUT',data:{...fields,version:entry.version,photo}});busy=false;dialog.close();document.dispatchEvent(new CustomEvent('auronet:directory-saved'));await onSaved(entry);}catch(error){status.textContent=error.message;busy=false;form.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=false);}};
 }
 window.AuroMemberDirectory={markup,bind,ratingMarkup,bindRatings,bindAutofill,openEditor,addPerson,contactActions,contacts,emergencyContacts};
})();
