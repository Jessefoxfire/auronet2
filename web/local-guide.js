(() => {
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fields=['title','kind','serviceCategory','provider','description','location','mapUrl','website','phone','email'];
 // The workshop's public portfolio belongs to the business, not to a member profile.
 function workshopGallery(p){
  if(p.kind!=='Service'||p.provider?.trim().toLowerCase()!=='mani'||!/^dry\s*fall\s+forest\s*carpentry\b/i.test(p.location?.trim()||''))return '';
  return `<details class="guide-portfolio" open>
   <summary>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 4 4 4-6 5 6"/></svg>
    <span><strong><span class="guide-gallery-open">View gallery</span><span class="guide-gallery-close">Hide gallery</span></strong><small>Dry Fall Forest Carpentry · Instagram</small></span>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 5 5 5-5"/></svg>
   </summary>
   <div class="guide-gallery-frame"><iframe title="Dry Fall Forest Carpentry photo gallery on Instagram" loading="lazy" referrerpolicy="no-referrer" src="https://www.instagram.com/forestcarpentry_av_since_1981/embed/"></iframe></div>
   <nav aria-label="Dry Fall project galleries">
    <a href="https://forestcarpentry.dryfall.org/keeth-house" target="_blank" rel="noopener noreferrer">Keeth House ↗</a>
    <a href="https://forestcarpentry.dryfall.org/aurogreen-auroville" target="_blank" rel="noopener noreferrer">Aurogreen House ↗</a>
    <a href="https://www.instagram.com/forestcarpentry_av_since_1981/" target="_blank" rel="noopener noreferrer">Instagram ↗</a>
   </nav>
  </details>`;
 }
 function mapsGallery(p){
  if(!p.mapsGallery)return '';
  return `<details class="guide-portfolio" data-maps-gallery="${esc(p.id)}">
   <summary><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 4 4 4-6 5 6"/></svg>
    <span><strong><span class="guide-gallery-open">View gallery</span><span class="guide-gallery-close">Hide gallery</span></strong><small>Google Maps</small></span>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 5 5 5-5"/></svg>
   </summary>
   <div class="guide-gallery-frame" aria-live="polite"></div>
   <nav><a href="${esc(p.mapUrl)}" target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a></nav>
  </details>`;
 }
 async function showMapsGallery(box,host){
  const panel=document.createElement('div');
  panel.className='guide-place-photos';
  panel.textContent='Looking for photos…';
  host.replaceChildren(panel);
  try{
   const {photos}=await window.AuroSecurity.request('/api/local-guide/'+box.dataset.mapsGallery+'/gallery',{method:'POST',data:{}});
   if(!panel.isConnected)return;
   if(!photos.length){panel.textContent='No photos could be matched to this listing.';return;}
   panel.innerHTML=photos.map(({src,authors},i)=>`<figure>
    <a href="${esc(src)}" target="_blank" rel="noopener noreferrer"><img src="${esc(src)}" alt="Open service photo ${i+1} in full size" referrerpolicy="no-referrer"></a>
    <figcaption>Google Maps${authors.map(a=>' · '+(a.uri?'<a href="'+esc(a.uri)+'" target="_blank" rel="noopener noreferrer">'+esc(a.name)+'</a>':esc(a.name))).join('')}</figcaption>
   </figure>`).join('');
  }catch(e){panel.textContent=e.message||'Could not load photos. Try Google Maps.';}
 }
 function toggleGallery(event){
  const box=event.target;
  if(!box.matches('details.guide-portfolio'))return;
  const host=box.querySelector('.guide-gallery-frame');
  if(!box.open){host.replaceChildren();return;}
  if(box.dataset?.mapsGallery)return showMapsGallery(box,host);
  if(host.firstElementChild)return;
  const frame=document.createElement('iframe');
  frame.title='Dry Fall Forest Carpentry photo gallery on Instagram';
  frame.referrerPolicy='no-referrer';
  frame.loading='lazy';
  frame.src='https://www.instagram.com/forestcarpentry_av_since_1981/embed/';
  host.replaceChildren(frame);
 }
 function mount(root){
  if(!root||root.dataset.guideMounted)return;root.dataset.guideMounted='true';
  root.innerHTML=`<div class="guide-bar"><h2 class="guide-bar-label">Products &amp; services</h2><button type="button" data-guide-browse aria-controls="local-guide-details" aria-expanded="false">Browse guide</button><button class="guide-primary" data-guide-add aria-label="Add a product or service" title="Add a product or service">＋ Add</button></div><div id="local-guide-details" hidden><div class="guide-heading"><div><h2>Products &amp; services directory</h2><p>Find where to buy things and who offers services in and around Auroville. Share a useful local find — members can publish their own additions. Automatically generated suggestions are reviewed by an admin.</p></div><button type="button" data-guide-close aria-label="Close local guide">Close</button></div><div class="guide-views"><button aria-pressed="true" data-scope="published">Recently added</button><button data-scope="mine">My additions</button><button data-scope="review" hidden>Admin review</button><button data-scope="removed" hidden>Removed</button><button data-guide-scan hidden>Generate local suggestions</button></div><p class="guide-message" role="status"></p><div class="guide-results" aria-live="polite"></div><button data-guide-more hidden>Show more</button></div>`;
  const results=root.querySelector('.guide-results'),message=root.querySelector('.guide-message'),browse=root.querySelector('[data-guide-browse]'),more=root.querySelector('[data-guide-more]');let entries=[],scope='published',limit=6,admin=false,revision=0,query=(new URLSearchParams(location.search).get('guideq')||'').trim().slice(0,200);
  results.addEventListener('toggle',toggleGallery,true);
  const linkParams=new URLSearchParams(location.search);
  let guideCategory=(linkParams.get('guideCategory')||'').slice(0,40),guideEntry=linkParams.get('guideEntry')||'',guideKind=linkParams.get('guideKind')||'';
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(guideEntry))guideEntry='';
  if(!['Service','Product'].includes(guideKind))guideKind='';
  const details=root.querySelector('#local-guide-details');
  function expand(open=true){details.hidden=!open;root.classList.toggle('is-expanded',open);browse.setAttribute('aria-expanded',String(open));}
  const close=()=>{expand(false);browse.focus();};root.querySelector('[data-guide-close]').onclick=close;browse.onclick=()=>expand(details.hidden);if(query||guideEntry||guideKind||guideCategory)expand();root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!details.hidden){e.preventDefault();close();}});
  const map=p=>p.mapUrl||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.location);
  function render(){const q=(scope==='published'?query:'').toLocaleLowerCase(),visible=entries.filter(p=>(scope!=='published'||((!guideEntry||p.id===guideEntry)&&(!guideKind||p.kind===guideKind)&&(!guideCategory||p.serviceCategories?.some(c=>c.toLowerCase()===guideCategory.toLowerCase()))))&&[p.title,p.description,p.provider,p.location,p.kind].join(' ').toLocaleLowerCase().includes(q));results.innerHTML=visible.slice(0,limit).map(p=>`<article class="guide-card"><div class="guide-card-top"><span class="guide-kind">${esc(p.kind)}</span><span>${scope==='published'?'Added '+new Date(p.publishedAt).toLocaleDateString(undefined,{day:'numeric',month:'short'}):esc(p.status)}</span></div><h3>${esc(p.title)}</h3>${p.provider?'<p class="guide-provider">'+esc(p.provider)+'</p>':''}${p.images?.length?'<div class="guide-images">'+p.images.map((src,i)=>'<a href="'+esc(src)+'" target="_blank" rel="noopener"><img src="'+esc(src)+'" alt="'+esc(p.title)+' — photo '+(i+1)+'" loading="lazy"></a>').join('')+'</div>':''}${workshopGallery(p)}${mapsGallery(p)}<p class="guide-description">${esc(p.description)}</p><p class="guide-location">⌖ ${esc(p.location||'Location needs review')}${p.location||p.mapUrl?' · <a href="'+esc(map(p))+'" target="_blank" rel="noopener noreferrer">Open map ↗</a>':''}</p><div class="guide-links">${p.website?'<a href="'+esc(p.website)+'" target="_blank" rel="noopener noreferrer">Website ↗</a>':''}${p.phone?'<span>'+esc(p.phone)+'</span>':''}${p.email?'<a href="mailto:'+esc(p.email)+'">'+esc(p.email)+'</a>':''}${p.sourceUrl?'<a href="'+esc(p.sourceUrl)+'"'+(p.researchedAt?' target="_blank" rel="noopener noreferrer"':'')+'>'+(p.researchedAt?'View web source ↗':'View original '+esc(p.sourceLabel.toLowerCase()))+'</a>':''}</div>${p.rating?window.AuroMemberDirectory.ratingMarkup(p):''}${p.researchNote&&p.status==='Pending'?'<aside class="guide-research-note"><strong>Web-researched · '+esc(p.researchedAt)+'</strong><p>'+esc(p.researchNote)+'</p></aside>':''}${p.canEdit?'<div class="guide-actions"><button data-edit="'+p.id+'">Edit details</button>'+(p.canApprove?'<button class="guide-primary" data-action="approve" data-id="'+p.id+'">Approve & publish</button>':'')+(p.status==='Removed'?'<button data-action="restore" data-id="'+p.id+'">Restore for review</button>':'<button data-action="remove" data-id="'+p.id+'">'+(scope==='review'?'Dismiss':'Remove')+'</button>')+'</div>':''}</article>`).join('')||'<div class="guide-empty">'+(scope==='published'&&guideEntry?'This listing is no longer available.':q?'No matches. Use the magnifying glass to try another product, service or location.':scope==='published'?'Help build our local guide. Suggest a product, service or trusted place to start.':scope==='review'?'No generated suggestions waiting for review.':'Your additions will appear here, including any pending entries.')+'</div>';more.hidden=visible.length<=limit;if(visible.some(p=>p.rating))window.AuroMemberDirectory.bindRatings(results,visible,'/api/local-guide/');}
  async function refresh(note=''){if(note){expand();window.AuroDirectoryShortcuts?.refresh?.();}const serial=++revision;message.textContent=note||'Loading local guide…';try{const data=await window.AuroSecurity.request('/api/local-guide?scope='+scope);if(serial!==revision)return;entries=data.entries;admin=data.canReview;root.querySelector('[data-scope="review"]').hidden=!admin;root.querySelector('[data-scope="removed"]').hidden=!admin;root.querySelector('[data-guide-scan]').hidden=!admin;render();if(scope==='published'&&guideEntry&&!note)root.scrollIntoView({block:'start'});message.textContent=note||(scope==='published'&&guideCategory?guideCategory+' services':scope==='published'&&query?'Guide results for “'+query+'”':'');}catch(e){if(serial===revision)message.textContent=e.message;}}
  more.onclick=()=>{limit+=6;render();};root.querySelector('[data-guide-add]').onclick=()=>editor();
  root.querySelectorAll('[data-scope]').forEach(b=>b.onclick=async()=>{scope=b.dataset.scope;guideCategory=guideEntry=guideKind=query='';limit=6;root.querySelectorAll('[data-scope]').forEach(v=>v.setAttribute('aria-pressed',String(v===b)));await refresh();});
  results.onclick=async e=>{const edit=e.target.closest('[data-edit]');if(edit){editor(entries.find(p=>p.id===edit.dataset.edit));return;}const b=e.target.closest('[data-action]');if(!b)return;const p=entries.find(p=>p.id===b.dataset.id);if(b.dataset.action==='remove'&&!confirm('Remove this entry? It can be restored for review from My suggestions.'))return;b.disabled=true;try{await window.AuroSecurity.request('/api/local-guide/'+p.id+'/'+b.dataset.action,{method:'POST',data:{version:p.version,confirm:true}});await refresh(b.dataset.action==='approve'?'Approved and published in the local guide.':b.dataset.action==='restore'?p.generated?'Restored for admin review.':'Restored. Approve and publish when ready.':'Entry removed.');}catch(e){message.textContent=e.message;b.disabled=false;}};
  async function editor(item){
   const dialog=document.createElement('dialog');dialog.className='guide-dialog';dialog.innerHTML=`<form><header><div><span class="eyebrow">COMMUNITY LOCAL GUIDE</span><h2>${item?'Edit guide entry':'Add a product or service'}</h2></div><button type="button" data-close aria-label="Close guide editor">×</button></header><p>${item?.generated?'This generated suggestion stays private until an admin approves it. Check and save the details, then approve it from Admin review.':'Share facts you know. You can publish your own addition directly to the local guide.'}</p><section class="guide-map-import"><label>Autofill from Google Maps<textarea data-map-source rows="2" maxlength="4000" placeholder="Paste a Google Maps link, copied listing or screenshot here"></textarea></label><div><label class="guide-screenshot">Upload screenshot<input type="file" data-map-file accept="image/jpeg,image/png,image/webp"></label><small>Or paste with ⌘V / Ctrl+V</small></div><p>Screenshots here go to OpenAI for autofill. Check the address, map link and photos before saving.</p><p data-map-status role="status"></p></section><section class="guide-upload" tabindex="0" aria-label="Guide images"><label>Add photos or a notice<input type="file" name="photo" multiple accept="image/jpeg,image/png,image/webp"></label><div><button type="button" data-paste-image>Paste image</button><button type="button" data-autofill disabled>Suggest details from image</button></div><p>Upload or paste with ⌘V / Ctrl+V. Up to 4 images. Choose “Suggest details” to read the first image with AI, then check the fields below.</p></section><div class="guide-previews"></div><div class="guide-form-grid"><label>Product or service<select name="kind"><option>Product</option><option>Service</option></select></label><label>Shop / provider name<input name="provider" maxlength="120"></label></div><label data-category-field hidden>Service category (optional)<input name="serviceCategory" maxlength="40" placeholder="Detect from title or type a new category"><small>Published categories appear as homepage shortcuts.</small></label><label>What can people find here?<input name="title" maxlength="120" required placeholder="For example, bicycle repairs at…"></label><label>Description<textarea name="description" rows="4" maxlength="3000" required></textarea></label><label>Location / address<input name="location" maxlength="250" required placeholder="Shop name, street, area or nearby landmark"></label><label>Map location link (optional)<input type="url" name="mapUrl" maxlength="1000" placeholder="Paste a Google Maps, Apple Maps or OpenStreetMap link"></label><label>Website (optional)<input type="url" name="website" maxlength="1000" placeholder="https://…"></label><div class="guide-form-grid"><label>Phone (optional)<input name="phone" maxlength="60" type="tel"></label><label>Email (optional)<input name="email" maxlength="254" type="email"></label></div><p data-status role="status"></p><footer><button type="button" data-close>Cancel</button><button class="guide-primary" type="submit">${item?.generated?'Save for admin review':item?'Save & publish':'Publish addition'}</button></footer></form>`;
   document.body.append(dialog);const form=dialog.querySelector('form'),f=form.elements,status=dialog.querySelector('[data-status]'),preview=dialog.querySelector('.guide-previews'),autofill=dialog.querySelector('[data-autofill]');let photos=(item?.images||[]).map(image=>({image,preview:image})),busy=false,preparing=false;
   if(item)for(const k of fields)f[k].value=item[k]|| (k==='kind'?'Product':'');
   const toggleCategory=()=>{form.querySelector('[data-category-field]').hidden=f.kind.value!=='Service';};
   f.kind.onchange=toggleCategory;toggleCategory();
   const show=()=>{preview.innerHTML=photos.map((p,i)=>'<div><img src="'+esc(p.preview)+'" alt="Guide image '+(i+1)+'"><button type="button" data-remove-photo="'+i+'">Remove image '+(i+1)+'</button></div>').join('');autofill.disabled=!photos.some(p=>p.blob);};show();
   preview.onclick=e=>{const b=e.target.closest('[data-remove-photo]');if(b&&!busy&&!preparing){photos.splice(Number(b.dataset.removePhoto),1);show();}};
   const source=form.querySelector('[data-map-source]'),readout=form.querySelector('[data-map-status]');
   const screenshot=form.querySelector('[data-map-file]'),submit=form.querySelector('[type=submit]');
   const mapSearch=address=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address.trim());
   let generatedMap=f.mapUrl.value===mapSearch(f.location.value)?f.mapUrl.value:'';
   function updateMap(){
    if(f.mapUrl.value&&f.mapUrl.value!==generatedMap)return;
    const value=f.location.value.trim()?mapSearch(f.location.value):'';
    f.mapUrl.value=generatedMap=value.length<=1000?value:'';
   }
   f.location.addEventListener('input',updateMap);
   updateMap();
   async function prepare(file){
    const {blob}=await window.AuroMarketplace.preparePhoto(file);
    const preview=await new Promise((resolve,reject)=>{
     const reader=new FileReader();reader.onload=()=>resolve(reader.result);
     reader.onerror=()=>reject(Error('Image could not be read.'));reader.readAsDataURL(blob);
    });
    return {blob,preview,image:''};
   }
   async function crops(photo,rectangles){
    const image=new Image();image.src=photo.preview;await image.decode();
    const output=[];
    for(const [x1,y1,x2,y2] of rectangles){
     const w=image.naturalWidth/1000,h=image.naturalHeight/1000;
     const canvas=document.createElement('canvas');
     canvas.width=Math.round((x2-x1)*w);canvas.height=Math.round((y2-y1)*h);
     if(Math.min(canvas.width,canvas.height)<64)continue;
     canvas.getContext('2d').drawImage(image,x1*w,y1*h,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
     if(blob)output.push(await prepare(blob));
    }
    return output;
   }
   function previewFile(url){
    const [header,data]=url.split(',');
    return new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:header.slice(5,-7)});
   }
   async function populate({file,text,original,target=readout}){
    if(busy||preparing)return;
    const before=Object.fromEntries(fields.map(key=>[key,f[key].value]));
    busy=true;submit.disabled=autofill.disabled=source.disabled=screenshot.disabled=true;
    target.textContent=text?'Reading Maps listing…':'Reading screenshot…';
    try{
     const photo=file?await prepare(file):original;
     const {suggestion:s}=await window.AuroSecurity.request('/api/local-guide/'+(photo?'assist':'import'),
      {method:'POST',data:photo?{image:photo.preview}:{text}});
     if(!dialog.isConnected)return;
     const values={title:s.title,description:s.description,provider:s.provider||s.sellerName,location:s.location,mapUrl:s.mapUrl,phone:s.phone,email:s.email};
     // A screenshot can refine the address, but an exact pin beats an address search.
     if(photo&&before.mapUrl&&before.mapUrl!==generatedMap)delete values.mapUrl;
     if(f.location.value!==before.location)delete values.mapUrl;
     for(const [key,value] of Object.entries(values)){
      if(!value||f[key].value!==before[key])continue;
      if(before[key]&&!['location','mapUrl'].includes(key))continue;
      f[key].value=value.slice(0,f[key].maxLength);
     }
     if(s.location&&s.mapUrl===mapSearch(s.location)&&f.mapUrl.value===s.mapUrl)generatedMap=s.mapUrl;
     if(s.location&&!values.mapUrl)updateMap();
     if(f.kind.value===before.kind&&!item){
      if(s.kind)f.kind.value=s.kind;
      else if(/\b(services?|repairs?|plumbers?|electricians?|carpentry|massage|therapy)\b/i.test((s.title||'')+' '+(s.description||'')))f.kind.value='Service';
     }
     toggleCategory();
     let added=[];
     try{
      if(photo&&s.photoBounds?.length)added=await crops(photo,s.photoBounds);
      else if(s.photo)added=[await prepare(previewFile(s.photo))];
     }catch{/* Keep the text fields even if a photo cannot be decoded. */}
     if(original&&added.length&&photos.includes(original))photos.splice(photos.indexOf(original),1);
     const free=4-photos.length;
     added=added.filter(p=>!photos.some(existing=>existing.preview===p.preview)).slice(0,free);
     photos.push(...added);show();
     const note=added.length?added.length+(added.length===1?' photo added.':' photos added.'):!free?'Four photos already selected.':'No new photos found. You can add photos below.';
     target.textContent=(s.location?'Check the address and map before saving. ':s.mapUrl?'Map link added. Please check the address. ':'Please check the address and map link. ')+note+(s.notes?' '+s.notes:'');
    }catch(error){target.textContent=error.message||'Could not read the listing. Try a screenshot.';}
    finally{busy=false;submit.disabled=source.disabled=screenshot.disabled=false;show();}
   }
   function pasteListing(event){
    const clipboard=event.clipboardData;
    if(!clipboard)return;
    const file=[...clipboard.files].find(f=>/^image\/(jpeg|webp|png)$/.test(f.type));
    let text=clipboard.getData('text/plain').trim();
    const html=clipboard.getData('text/html');
    if(html&&html.length<300000){
     const template=document.createElement('template');template.innerHTML=html;
     const link=[...template.content.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).find(url=>/^https:\/\/(?:maps\.app\.goo\.gl|maps\.google\.(?:com|co\.in)|(?:www\.)?google\.(?:com|co\.in)\/maps|goo\.gl\/maps)\//i.test(url));
     if(link&&!text.includes(link))text+='\n'+link;
    }
    if(event.target!==source&&file)return;
    if(event.target!==source&&!/maps\.app\.goo\.gl|google\.(?:com|co\.in)\/maps|maps\.google\.(?:com|co\.in)|goo\.gl\/maps/i.test(text))return;
    if(!text&&!file)return;
    event.preventDefault();
    if(busy||preparing)return;
    source.value=file?'':text;
    populate(file?{file}:{text});
   }
   source.onpaste=pasteListing;
   f.location.onpaste=f.mapUrl.onpaste=pasteListing;
   source.onchange=()=>{if(source.value.trim())populate({text:source.value.trim()});};
   screenshot.onchange=()=>{const file=screenshot.files[0];screenshot.value='';if(file)populate({file});};
   async function attach(files){
    if(busy||preparing)return;
    if(photos.length+files.length>4){status.textContent='Choose up to four images.';return;}
    preparing=true;status.textContent='Preparing images…';
    try{
     const added=[];for(const file of files)added.push(await prepare(file));
     if(!dialog.isConnected)return;
     photos.push(...added);show();status.textContent='Images ready. You can suggest details from the first uploaded image.';
    }catch(e){status.textContent=e.message;}finally{preparing=false;f.photo.value='';}
   }
   f.photo.onchange=()=>attach([...f.photo.files]);
   window.AuroPostEditor.bindClipboard(dialog.querySelector('.guide-upload'),file=>attach([file]),status);
   autofill.onclick=()=>{const original=photos.find(p=>p.blob);if(original)populate({original,target:status});};
   dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)dialog.close();});dialog.oncancel=e=>{if(busy)e.preventDefault();};dialog.onclose=()=>{photos=[];dialog.remove();};
   form.onsubmit=async e=>{e.preventDefault();if(busy||preparing){status.textContent='Wait for image preparation to finish.';return;}const data=Object.fromEntries(fields.map(k=>[k,f[k].value.trim()]));data.images=[];data.publish=!item?.generated;if(item)data.version=item.version;busy=true;const controls=[...form.querySelectorAll('button,input,select,textarea')];controls.forEach(b=>b.disabled=true);status.textContent='Saving suggestion…';try{for(const p of photos){if(p.blob){const upload=new FormData();upload.append('photo',p.blob,'guide.jpg');p.image=(await window.AuroSecurity.request('/api/local-guide/photo',{method:'POST',form:upload})).image;p.blob=null;}data.images.push(p.image);}await window.AuroSecurity.request('/api/local-guide'+(item?'/'+item.id:''),{method:item?'PUT':'POST',data});dialog.close();await refresh(item?.generated?'Saved for admin approval. It has not been published.':'Your addition is published in the local guide.');}catch(e){status.textContent=e.message;}finally{busy=false;controls.forEach(b=>b.disabled=false);show();}};dialog.showModal();
  }
  root.querySelector('[data-guide-scan]').onclick=async e=>{e.target.disabled=true;message.textContent='Loading web-researched suggestions and checking site posts and offers…';try{const r=await window.AuroSecurity.request('/api/local-guide/sync',{method:'POST',data:{}});scope='review';limit=6;root.querySelectorAll('[data-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===scope)));await refresh(r.added+' new suggestions added. '+r.pending+' waiting in Admin review. Nothing has been published.');}catch(error){message.textContent=error.message;}finally{e.target.disabled=false;}};
  window.AuroSecurity.ready.then(async session=>{if(session.role==='Visitor'){root.hidden=true;const tools=root.closest('.home-directory-tools');if(tools)tools.hidden=true;return;}await refresh();if(session.role==='Admin'){try{const r=await window.AuroSecurity.request('/api/local-guide/sync',{method:'POST',data:{}});const b=root.querySelector('[data-scope="review"]');if(r.added)b.textContent='Admin review · '+r.pending+' waiting';if(scope==='review')await refresh();}catch(e){message.textContent='Guide loaded. Automatic suggestions: '+e.message;}}});
 }
 window.AuroLocalGuide={mount,bannerMarkup:()=>'<section id="local-guide" class="local-guide directory-banner-guide" aria-label="Products and services directory"></section>'};const tools=document.querySelector('.home-directory-tools');if(tools)window.AuroSecurity.ready.then(session=>{tools.hidden=session.role==='Visitor';}).catch(()=>{tools.hidden=true;});
})();
