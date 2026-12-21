/* Shared, accessible carousel with approved-member photo submissions. */
(() => {
 const carousel=document.querySelector('.community-carousel');if(!carousel)return;
 let slides=[...carousel.querySelectorAll('.community-slide')],dots=[...carousel.querySelectorAll('[data-photo]')];
 const caption=carousel.querySelector('.community-caption'),credit=carousel.querySelector('.community-credit'),status=carousel.querySelector('[data-photo-status]'),playback=carousel.querySelector('[data-photo-pause]'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,paused=reduced.matches,hovered=false,focused=false,inView=false,externallyHidden=matchMedia('(max-width:760px)').matches,timer;
 function schedule(){clearInterval(timer);if(!paused&&!hovered&&!focused&&inView&&!externallyHidden&&!document.hidden)timer=setInterval(()=>show(index+1,false),5500);}
 window.addEventListener('auronet:hero-photo-visibility',event=>{externallyHidden=!event.detail.visible;schedule();});
 function show(next,manual=true){if(!slides.length)return;index=(next+slides.length)%slides.length;slides.forEach((slide,i)=>{slide.classList.toggle('is-active',i===index);slide.setAttribute('aria-hidden',String(i!==index));dots[i].classList.toggle('is-active',i===index);dots[i].setAttribute('aria-pressed',String(i===index));});caption.textContent=slides[index].dataset.caption;credit.textContent=slides[index].dataset.credit||'';credit.hidden=!credit.textContent;if(manual)status.textContent=`Photo ${index+1} of ${slides.length}: ${caption.textContent}`;schedule();}
 const centre=()=>({x:50,y:50,zoom:1});
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function frameGeometry(w,h,iw,ih,frame){
  const fit=Math.min(w/iw,h/ih),cover=Math.max(w/iw,h/ih),zoom=clamp(frame.zoom,0,3);
  const scale=zoom<1?fit+(cover-fit)*zoom:cover*zoom;
  const width=iw*scale,height=ih*scale;
  return {width,height,left:(w-width)*(width<=w?0.5:clamp(frame.x,0,100)/100),top:(h-height)*(height<=h?0.5:clamp(frame.y,0,100)/100)};
 }
 const frames=new WeakMap();
 function paintFrame(image){
  const box=image.parentElement,frame=frames.get(image),iw=image.naturalWidth,ih=image.naturalHeight;
  if(!box||!frame||!iw||!ih||!box.clientWidth||!box.clientHeight)return;
  const layout=frameGeometry(box.clientWidth,box.clientHeight,iw,ih,frame);
  image.classList.add('carousel-framed-image');
  for(const [name,value] of Object.entries(layout))image.style[name]=value+'px';
 }
 function applyFrame(image,frame){
  if(!frame)return;
  if(!frames.has(image))image.addEventListener('load',()=>paintFrame(image));
  frames.set(image,frame);paintFrame(image);
 }
 const frameResize=new ResizeObserver(entries=>{for(const {target} of entries){for(const image of target.querySelectorAll('.community-slide img,.carousel-frame-preview img'))paintFrame(image);}});
 frameResize.observe(carousel.querySelector('.community-slides'));
 function framingControl(image,frame,label){
  const wrap=document.createElement('div');wrap.className='carousel-framing';
  const preview=document.createElement('div');preview.className='carousel-frame-preview';
  const slides=carousel.querySelector('.community-slides');
  if(slides.clientWidth&&slides.clientHeight)preview.style.aspectRatio=slides.clientWidth+'/'+slides.clientHeight;
  preview.tabIndex=0;preview.setAttribute('role','group');preview.setAttribute('aria-label','Position '+label+' with the arrow keys or drag the photo');
  image.draggable=false;preview.append(image);
  const controls=document.createElement('div');controls.className='carousel-frame-controls';
  const zoomLabel=document.createElement('label');zoomLabel.textContent='Zoom';
  const zoom=document.createElement('input');zoom.type='range';zoom.min='0';zoom.max='3';zoom.step='.01';zoom.setAttribute('aria-label','Zoom '+label);
  const reset=document.createElement('button');reset.type='button';reset.textContent='Reset frame';
  const fit=document.createElement('button');fit.type='button';fit.textContent='Fit whole photo';
  zoomLabel.append(zoom);controls.append(zoomLabel,fit,reset);wrap.append(preview,controls);
  function update(){zoom.value=String(frame.zoom);zoom.setAttribute('aria-valuetext',frame.zoom===0?'Fit whole photo':frame.zoom===1?'Fill frame':frame.zoom<1?'Between fit and fill':Math.round(frame.zoom*100)+'%');applyFrame(image,frame);}
  let drag;
  preview.onpointerdown=e=>{if(!e.isPrimary||e.button!==0||!image.naturalWidth||!image.naturalHeight)return;const {clientWidth:w,clientHeight:h}=preview;if(!w||!h)return;const layout=frameGeometry(w,h,image.naturalWidth,image.naturalHeight,frame);drag={id:e.pointerId,x:e.clientX,y:e.clientY,fx:frame.x,fy:frame.y,dx:layout.width-w,dy:layout.height-h};preview.setPointerCapture(e.pointerId);};
  preview.onpointermove=e=>{if(drag?.id!==e.pointerId)return;if(drag.dx>.01)frame.x=clamp(drag.fx-(e.clientX-drag.x)*100/drag.dx,0,100);if(drag.dy>.01)frame.y=clamp(drag.fy-(e.clientY-drag.y)*100/drag.dy,0,100);update();};
  preview.onpointerup=preview.onpointercancel=preview.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
  preview.onkeydown=e=>{const move={ArrowLeft:['x',5],ArrowRight:['x',-5],ArrowUp:['y',5],ArrowDown:['y',-5]}[e.key];if(!move)return;e.preventDefault();frame[move[0]]=clamp(frame[move[0]]+move[1],0,100);update();};
  zoom.oninput=()=>{frame.zoom=Number(zoom.value);drag=null;update();};
  fit.onclick=()=>{frame.zoom=0;drag=null;update();};
  reset.onclick=()=>{Object.assign(frame,centre());drag=null;update();};
  update();return {wrap,reset:update,zoom,preview};
 }
 function render(photos,latest=false){if(!Array.isArray(photos)||photos.length!==5)return;const container=carousel.querySelector('.community-slides'),dotContainer=carousel.querySelector('.community-dots');container.replaceChildren();dotContainer.replaceChildren();for(const [i,p] of photos.entries()){const slide=document.createElement('div');slide.className='community-slide';slide.dataset.caption=p.caption;slide.dataset.credit=p.credit||'';slide.setAttribute('role','group');slide.setAttribute('aria-roledescription','slide');slide.setAttribute('aria-label',`${i+1} of 5`);const image=document.createElement('img');image.src=p.src;image.alt=p.caption;image.width=474;image.height=316;applyFrame(image,p.frame);slide.append(image);container.append(slide);paintFrame(image);const dot=document.createElement('button');dot.type='button';dot.className='community-dot';dot.dataset.photo=String(i);dot.setAttribute('aria-label',`Show community photo ${i+1}`);dot.append(document.createElement('span'));dotContainer.append(dot);}slides=[...container.children];dots=[...dotContainer.children];show(latest?4:0,false);}
 function updatePlayback(){playback.textContent=paused?'Play':'Pause';playback.setAttribute('aria-label',paused?'Play photo carousel':'Pause photo carousel');schedule();}
 carousel.querySelector('[data-photo-prev]').addEventListener('click',()=>show(index-1));carousel.querySelector('[data-photo-next]').addEventListener('click',()=>show(index+1));
 carousel.querySelector('.community-dots').addEventListener('click',e=>{const dot=e.target.closest('[data-photo]');if(dot)show(Number(dot.dataset.photo));});playback.addEventListener('click',()=>{paused=!paused;updatePlayback();});
 carousel.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1));}});
 carousel.addEventListener('pointerenter',()=>{hovered=true;schedule();});carousel.addEventListener('pointerleave',()=>{hovered=false;schedule();});carousel.addEventListener('focusin',()=>{focused=true;schedule();});carousel.addEventListener('focusout',e=>{if(!carousel.contains(e.relatedTarget)){focused=false;schedule();}});document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',()=>{paused=reduced.matches;updatePlayback();});new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;schedule();},{threshold:.2}).observe(carousel);updatePlayback();
 window.AuroSecurity.ready.then(()=>window.AuroSecurity.request('/api/carousel')).then(data=>render(data.photos)).catch(()=>{});
 const manageButton=document.createElement('button');manageButton.type='button';manageButton.className='community-photo-submit community-photo-manage';manageButton.textContent='My submitted photos';manageButton.hidden=true;document.querySelector('.community-photo-slot').append(manageButton);
 const editorButton=document.createElement('button');editorButton.type='button';editorButton.className='community-photo-submit community-photo-manage carousel-edit-button';editorButton.textContent='Edit carousel';editorButton.hidden=true;document.querySelector('.community-photo-slot').append(editorButton);
 const editorDialog=document.createElement('dialog');editorDialog.className='photo-submit-dialog carousel-editor-dialog';editorDialog.setAttribute('aria-labelledby','carousel-editor-title');editorDialog.innerHTML='<header><h2 id="carousel-editor-title">Edit community carousel</h2><button type="button" data-close aria-label="Close carousel editor">Close</button></header><p>Drag each default photo to position it and use Zoom to adjust the framing. Member photos can be edited from My submitted photos.</p><form><div class="carousel-editor-slides"></div><p class="photo-form-status" role="status" aria-live="polite"></p><button type="submit">Save carousel</button></form>';document.body.append(editorDialog);frameResize.observe(editorDialog);
 const editorForm=editorDialog.querySelector('form'),editorList=editorDialog.querySelector('.carousel-editor-slides'),editorMessage=editorDialog.querySelector('[role=status]'),editorSave=editorForm.querySelector('[type=submit]');let editorBusy=false,editorSlides=[],editorFiles=[];
 editorDialog.querySelector('[data-close]').onclick=()=>{if(!editorBusy)editorDialog.close();};editorDialog.addEventListener('cancel',event=>{if(editorBusy)event.preventDefault();});editorDialog.addEventListener('close',()=>{editorFiles=[];});
 window.AuroSecurity.ready.then(s=>{editorButton.hidden=s.role!=='Admin';}).catch(()=>{});
 function drawEditor(slides){editorSlides=slides.map(({src,caption,frame})=>({src,caption,frame:{...centre(),...frame}}));editorFiles=Array(5).fill(null);editorList.replaceChildren();for(const [i,slide] of editorSlides.entries()){const card=document.createElement('section');card.className='carousel-editor-slide';const heading=document.createElement('h3');heading.textContent='Slide '+(i+1);const preview=document.createElement('img');preview.className='carousel-editor-preview';preview.src=slide.src;preview.alt='Preview of slide '+(i+1);preview.width=240;preview.height=160;const frameUI=framingControl(preview,slide.frame,'slide '+(i+1));const fileLabel=document.createElement('label');fileLabel.textContent='Replace image';const file=document.createElement('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.setAttribute('aria-label','Replace image for slide '+(i+1));file.onchange=async()=>{const selected=file.files?.[0];if(!selected)return;if(!['image/jpeg','image/png','image/webp'].includes(selected.type)||selected.size>8*1024*1024){editorMessage.textContent='Choose a JPEG, PNG or WebP photo under 8 MB.';file.value='';return;}editorFiles[i]=selected;try{const source=await read(selected);if(editorFiles[i]!==selected)return;Object.assign(slide.frame,centre());frameUI.reset();preview.src=source;editorMessage.textContent='Photo selected. Save carousel to apply your changes.';}catch(error){editorMessage.textContent=error.message;}};fileLabel.append(file);const captionLabel=document.createElement('label');captionLabel.textContent='Caption';const caption=document.createElement('input');caption.type='text';caption.maxLength=120;caption.required=true;caption.value=slide.caption;caption.setAttribute('aria-label','Caption for slide '+(i+1));captionLabel.append(caption);card.append(heading,frameUI.wrap,fileLabel,captionLabel);editorList.append(card);}}
 async function editorPhoto(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a JPEG, PNG or WebP photo under 8 MB.');const image=new Image();image.src=await read(file);await image.decode();if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>50000000)throw Error('This photo is too large. Please resize it first.');const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);for(const quality of [.84,.7,.55]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=1572864)return blob;}throw Error('Please choose a smaller photo.');}
 editorButton.onclick=async()=>{editorDialog.showModal();editorMessage.textContent='Loading carousel…';editorList.replaceChildren();try{const data=await window.AuroSecurity.request('/api/admin/carousel');drawEditor(data.slides);editorMessage.textContent='';}catch(error){editorMessage.textContent=error.message;}};
 editorForm.onsubmit=async event=>{event.preventDefault();if(editorBusy)return;editorBusy=true;editorSave.disabled=true;editorMessage.textContent='Saving carousel…';try{const captions=[...editorList.querySelectorAll('input[type=text]')],slides=editorSlides.map((slide,i)=>({src:slide.src,caption:captions[i].value.trim(),frame:{...slide.frame}}));for(let i=0;i<5;i++)if(editorFiles[i]){editorMessage.textContent=`Uploading slide ${i+1} of 5…`;const photo=await editorPhoto(editorFiles[i]),body=new FormData();body.set('photo',photo,'carousel-photo.jpg');slides[i].src=(await window.AuroSecurity.request('/api/admin/carousel/photo',{method:'POST',form:body})).src;}const result=await window.AuroSecurity.request('/api/admin/carousel',{method:'PUT',data:{slides}});render(result.photos);status.textContent=result.backupSaved?'The community carousel has been updated.':'The community carousel was updated, but its backup needs attention.';editorMessage.textContent='Carousel saved.';editorDialog.close();}catch(error){editorMessage.textContent=error.message;}finally{editorBusy=false;editorSave.disabled=false;}};
 const manageDialog=document.createElement('dialog');manageDialog.className='photo-submit-dialog photo-manage-dialog';manageDialog.setAttribute('aria-labelledby','photo-manage-title');manageDialog.innerHTML='<header><h2 id="photo-manage-title">My submitted photos</h2><button type="button" data-close aria-label="Close submitted photos">Close</button></header><p>Edit the framing or remove a photo you submitted, even if it is no longer shown.</p><div class="submitted-photo-list"></div><p class="photo-form-status" role="status" aria-live="polite"></p>';document.body.append(manageDialog);
 const ownList=manageDialog.querySelector('.submitted-photo-list'),ownMessage=manageDialog.querySelector('[role=status]');let removing=false;
 manageDialog.querySelector('[data-close]').onclick=()=>{if(!removing)manageDialog.close();};manageDialog.addEventListener('cancel',e=>{if(removing)e.preventDefault();});
 window.AuroSecurity.ready.then(s=>{manageButton.hidden=!['Admin','Moderator','User'].includes(s.role);}).catch(()=>{});
 const frameDialog=document.createElement('dialog');frameDialog.className='photo-submit-dialog carousel-editor-dialog';frameDialog.setAttribute('aria-labelledby','carousel-frame-title');frameDialog.innerHTML='<header><h2 id="carousel-frame-title">Edit photo framing</h2><button type="button" data-close>Cancel</button></header><p>Drag the photo to position it, then adjust Zoom.</p><form><div data-frame-editor></div><p class="photo-form-status" role="status"></p><button type="submit">Save frame</button></form>';document.body.append(frameDialog);frameResize.observe(frameDialog);
 const frameForm=frameDialog.querySelector('form'),frameSave=frameForm.querySelector('[type=submit]'),frameStatus=frameForm.querySelector('[role=status]');let draftFrame,framePhoto;
 frameDialog.querySelector('[data-close]').onclick=()=>{if(!frameSave.disabled)frameDialog.close();};
 frameDialog.addEventListener('cancel',event=>{if(frameSave.disabled)event.preventDefault();});
 function openFrame(photo){
  draftFrame={...centre(),...photo.frame};framePhoto=photo;frameStatus.textContent='';
  const image=document.createElement('img');image.src=photo.src;image.alt=photo.caption;
  frameForm.querySelector('[data-frame-editor]').replaceChildren(framingControl(image,draftFrame,'your photo').wrap);
  frameDialog.showModal();paintFrame(image);
 }
 frameForm.onsubmit=async event=>{
  event.preventDefault();if(frameSave.disabled||!framePhoto)return;
  frameSave.disabled=true;frameStatus.textContent='Saving framing…';
  try{
   const result=await window.AuroSecurity.request('/api/carousel/'+encodeURIComponent(framePhoto.id)+'/frame',{method:'PUT',data:{...draftFrame}});
   const position=result.photos.findIndex(photo=>photo.id===framePhoto.id);
   render(result.photos);if(position>=0)show(position,false);renderOwn(result.mine);ownMessage.textContent='Photo framing saved.';frameDialog.close();
  }catch(error){frameStatus.textContent=error.message;}finally{frameSave.disabled=false;}
 };
 function renderOwn(photos){
  ownList.replaceChildren();
  if(!photos.length){const empty=document.createElement('p');empty.textContent='You have no submitted photos.';ownList.append(empty);return;}
  for(const photo of photos){
   const item=document.createElement('article');item.className='submitted-photo';const image=document.createElement('img');image.src=photo.src;image.alt=photo.caption;image.loading='lazy';image.width=96;image.height=72;
   const details=document.createElement('div'),title=document.createElement('strong'),state=document.createElement('span');title.textContent=photo.caption;state.textContent=photo.active?'Shown in the carousel':'No longer in the carousel';details.append(title,state);
   const button=document.createElement('button');button.type='button';button.textContent='Remove';button.setAttribute('aria-label','Remove photo: '+photo.caption);
   button.onclick=async()=>{
    if(removing||!window.confirm('Remove this submitted photo? This cannot be undone.'))return;
    removing=true;ownList.querySelectorAll('button').forEach(b=>b.disabled=true);ownMessage.textContent='Removing your photo…';
    try{const result=await window.AuroSecurity.request('/api/carousel/'+encodeURIComponent(photo.id)+'/remove',{method:'POST',data:{}});render(result.photos);renderOwn(result.mine);ownMessage.textContent='Your photo has been removed.';status.textContent='Your submitted photo has been removed from the carousel.';}
    catch(error){ownMessage.textContent=error.message;}
    finally{removing=false;ownList.querySelectorAll('button').forEach(b=>b.disabled=false);}
   };
   const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.setAttribute('aria-label','Edit framing: '+photo.caption);edit.onclick=()=>openFrame(photo);
   const actions=document.createElement('div');actions.className='carousel-own-actions';actions.append(edit,button);item.append(image,details,actions);ownList.append(item);
  }
 }
 manageButton.onclick=async()=>{manageDialog.showModal();ownList.replaceChildren();ownMessage.textContent='Loading your photos…';try{const result=await window.AuroSecurity.request('/api/carousel/mine');renderOwn(result.photos);ownMessage.textContent='';}catch(error){ownMessage.textContent=error.message;}};
 const dialog=document.createElement('dialog');dialog.className='photo-submit-dialog';dialog.setAttribute('aria-labelledby','photo-submit-title');dialog.innerHTML='<header><h2 id="photo-submit-title">Share a community photo</h2><button type="button" data-close aria-label="Close photo form">Close</button></header><p>Your photo joins the carousel and replaces the oldest photo. Five photos are shown at a time.</p><form><label>Choose photo<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label><img class="photo-preview" alt="Your selected photo" hidden><label>Caption (optional)<input type="text" name="caption" maxlength="120" placeholder="A moment in our community"></label><fieldset><legend>Photo credit</legend><label><input type="radio" name="credit" value="anonymous" checked>Publish anonymously</label><label><input type="radio" name="credit" value="named">Use my name</label></fieldset><p>Anonymous credit hides your name from other members. Your account is still recorded privately for moderation. Only share photos you have permission to publish.</p><button type="submit">Add photo to carousel</button><p class="photo-form-status" role="status" aria-live="polite"></p></form>';document.body.append(dialog);
 const form=dialog.querySelector('form'),fileInput=form.elements.photo,preview=dialog.querySelector('.photo-preview'),message=dialog.querySelector('.photo-form-status'),submit=form.querySelector('[type=submit]');let previewData='';
 function close(){if(!submit.disabled)dialog.close();}dialog.querySelector('[data-close]').onclick=close;dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});dialog.addEventListener('cancel',e=>{if(submit.disabled)e.preventDefault();});dialog.addEventListener('close',()=>{form.reset();preview.removeAttribute('src');preview.hidden=true;previewData='';message.textContent='';});
 document.querySelector('.community-photo-submit').onclick=async()=>{try{const s=await window.AuroSecurity.ready;if(s.role==='Visitor'){location.assign(s.authenticated?'/account/':'/sign-in/?return_to=%2F');return;}dialog.showModal();}catch{location.assign('/sign-in/?return_to=%2F');}};
 const read=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('The photo could not be read.'));r.readAsDataURL(file);});
 fileInput.onchange=async()=>{preview.hidden=true;previewData='';message.textContent='';const file=fileInput.files[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){message.textContent='Choose a JPEG, PNG or WebP photo under 8 MB.';fileInput.value='';return;}previewData=await read(file);preview.src=previewData;preview.hidden=false;};
 async function prepare(file){if(file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP photo under 8 MB.');const image=new Image();image.src=previewData||await read(file);await image.decode();if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50000000)throw Error('This photo is too large. Please resize it first.');const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);let blob;for(const quality of [.84,.7,.55]){blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=1572864)return blob;}throw Error('Please choose a smaller photo.');}
 form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;message.textContent='Preparing your photo…';try{const file=fileInput.files[0];if(!file)throw Error('Choose a photo.');const photo=await prepare(file),body=new FormData();body.set('photo',photo,'community-photo.jpg');body.set('caption',form.elements.caption.value.trim()||'Community moments');body.set('credit',form.elements.credit.value);message.textContent='Publishing your photo…';const result=await window.AuroSecurity.request('/api/carousel',{method:'POST',form:body});render(result.photos,true);status.textContent='Your photo has been added to the carousel.';submit.disabled=false;dialog.close();}catch(error){message.textContent=error.message;}finally{submit.disabled=false;}};
})();
