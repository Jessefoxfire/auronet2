(() => {
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function internalHref(value){try{const origin=window.location?.origin||'https://www.auronet2.com',url=new URL(value,origin),origins=new Set([origin,'https://www.auronet2.com','https://auronet2.com','https://auronet2-private.vercel.app','https://auronet-community-recreation.indispirit.chatgpt.site']);if(url.username||url.password||!origins.has(url.origin)||!/^\/(?:posts|news)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname))return null;return url.pathname+url.search+url.hash;}catch{return null;}}
 function textMarkup(value){const text=String(value??''),pattern=/https?:\/\/[^\s<>"']+|\/(?:posts|news)\/[A-Za-z0-9_-]+\/?(?:#[A-Za-z0-9_-]+)?/g;let html='',last=0;for(const match of text.matchAll(pattern)){const raw=match[0],url=raw.replace(/[.,!?;:)\]}]+$/,''),href=internalHref(url);html+=esc(text.slice(last,match.index))+(href?'<a class="intra-story-link" href="'+esc(href)+'">'+esc(url)+'</a>'+esc(raw.slice(url.length)):esc(raw));last=match.index+raw.length;}return html+esc(text.slice(last));}
 function bindStoryLinks(root){root?.querySelectorAll('.intra-story-link').forEach(link=>link.onclick=event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!window.AuroNetNavigation?.go)return;event.preventDefault();event.stopPropagation();window.AuroNetNavigation.go(link.getAttribute('href'));});}
 const otherEmojiGroups={Smileys:[['🙂','Smile'],['😀','Happy'],['😊','Warm smile'],['😂','Laughing'],['🤣','Laughing hard'],['😍','Heart eyes'],['🥰','Feeling loved'],['😘','Kiss'],['😉','Wink'],['😎','Cool'],['🤗','Hug'],['🤔','Thinking'],['😇','Angel'],['😅','Relieved'],['🥳','Celebrating'],['😢','Sad'],['😭','Crying'],['😮','Surprised'],['🙃','Upside-down smile'],['😴','Sleepy']],Hearts:[['❤️','Red heart'],['🧡','Orange heart'],['💛','Yellow heart'],['💚','Green heart'],['💙','Blue heart'],['💜','Purple heart'],['🤍','White heart'],['💕','Two hearts'],['💖','Sparkling heart'],['💐','Bouquet'],['✨','Sparkles'],['🎉','Celebration'],['🎂','Birthday cake'],['🎁','Gift']],Nature:[['🌸','Blossom'],['🌻','Sunflower'],['🌺','Hibiscus'],['🪷','Lotus'],['🌹','Rose'],['🌿','Herb'],['🌳','Tree'],['🌴','Palm'],['🌈','Rainbow'],['☀️','Sun'],['🌍','Earth'],['🦋','Butterfly'],['🐝','Bee'],['🕊️','Dove'],['🐱','Cat'],['🌊','Wave']],Hands:[['👍','Thumbs up',true],['🙏','Thanks',true],['👏','Clapping',true],['🙌','Raised hands',true],['👋','Waving',true],['🤞','Fingers crossed',true],['✌️','Peace',true],['💪','Strength',true]]};
 const emojiGroups={Popular:[['😂','Laughing'],['❤️','Love'],['🥰','Feeling loved'],['😊','Warm smile'],['🙏','Thank you',true],['👍','Like',true],['😍','Heart eyes'],['🤣','Laughing hard'],['🔥','Amazing'],['✨','Sparkles'],['🎉','Celebrate'],['👏','Well done',true],['🙌','Hooray',true],['🫶','Heart hands',true],['🥹','Touched'],['💚','Green heart'],['💪','Strength',true],['🤗','Hug'],['😎','Cool'],['🤩','Starstruck'],['🤔','Thinking'],['😮','Wow'],['🥳','Party'],['😭','Crying'],['😢','Sad'],['😅','Relieved'],['👋','Hello',true],['🌈','Hope'],['🌻','Sunshine'],['🕊️','Peace']],Support:[['🫶','You have my support',false,'🫶 You have my support'],['🤝','I’m with you',false,'🤝 I’m with you'],['💪','You’ve got this',false,'💪 You’ve got this'],['🌱','Keep growing',false,'🌱 Keep growing — one step at a time'],['🕯️','Holding space',false,'🕯️ Holding space for you'],['🤗','Sending a hug',false,'🤗 Sending you a hug'],['🌟','I believe in you',false,'🌟 I believe in you'],['💛','You’re not alone',false,'💛 You’re not alone'],['🙌','Keep going',false,'🙌 Keep going — you’re doing great'],['🌻','Sending strength',false,'🌻 Sending you strength'],['🙏','Grateful for you',false,'🙏 Grateful for you'],['❤️‍🩹','Here for you',false,'❤️‍🩹 I’m here for you']],...otherEmojiGroups};
 function emojiMarkup(compact=false,showLabel=false){return '<details class="message-emoji-tools" data-message-emojis'+(compact?' data-emoji-compact="true"':' open')+'><summary aria-label="Add emoji" title="Add emoji">'+(compact?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14a4.5 4.5 0 0 0 8 0M8 8.5h.01M16 8.5h.01" stroke-linecap="round"/></svg><span'+(showLabel?'':' class="sr-only"')+'>'+(showLabel?'Add emoji':'Emoji')+'</span>':'🙂 Add emoji')+'</summary><div class="message-emoji-panel"><div class="message-emoji-categories" role="group" aria-label="Emoji categories">'+Object.keys(emojiGroups).map(name=>`<button type="button" data-emoji-category="${name}">${name==='Popular'?'Favourites':name}</button>`).join('')+'</div><div class="message-emoji-grid" role="group" aria-label="Choose an emoji"></div><p role="status" aria-live="polite"></p></div></details>';}
 function insertEmoji(textarea,emoji){const start=textarea.selectionStart??textarea.value.length,end=textarea.selectionEnd??start;if(textarea.maxLength>0&&textarea.value.length-(end-start)+emoji.length>textarea.maxLength)return false;textarea.setRangeText(emoji,start,end,'end');textarea.dispatchEvent(new Event('input',{bubbles:true}));textarea.focus();return true;}
 function bindEmoji(form,textarea=form.querySelector('textarea[name="body"]')||form.querySelector('textarea[name="text"]'),insert=insertEmoji){
  const tools=form.querySelector('[data-message-emojis]');if(!tools||!textarea)return;const grid=tools.querySelector('.message-emoji-grid'),status=tools.querySelector('[role=status]');let category='Popular';
  function show(name){category=name;tools.querySelectorAll('[data-emoji-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.emojiCategory===name)));grid.classList.toggle('is-support',name==='Support');grid.innerHTML=emojiGroups[name].map(([emoji,label,tones,message])=>`<button type="button" data-message-emoji="${esc(message||emoji)}" ${tones?'data-has-tones':''} aria-label="${esc(label)}" title="${esc(label)}">${message?`<span>${emoji}</span><small>${esc(label)}</small>`:emoji}</button>`).join('');status.textContent='';}
  tools.querySelectorAll('[data-emoji-category]').forEach(b=>b.onclick=()=>show(b.dataset.emojiCategory));
  grid.onclick=e=>{const b=e.target.closest('[data-message-emoji]');if(!b)return;const emoji=b.dataset.messageEmoji;if(b.hasAttribute('data-has-tones')){const base=emoji.replace(/\uFE0F/g,''),names=['Default','Light','Medium-light','Medium','Medium-dark','Dark'];grid.innerHTML=['','🏻','🏼','🏽','🏾','🏿'].map((tone,i)=>`<button type="button" data-message-emoji="${tone?base+tone:emoji}" aria-label="${esc(b.getAttribute('aria-label'))}, ${names[i]}">${tone?base+tone:emoji}</button>`).join('');grid.querySelector('button')?.focus();return;}if(insert(textarea,emoji)){if(tools.dataset.emojiCompact==='true')tools.open=false;show(category);}else status.textContent='Your message has reached its length limit.';};
  if(tools.dataset.emojiCompact!=='true')tools.open=true;
  tools.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();tools.open=false;textarea.focus();}});show(category);
 }
 const read=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('The image could not be read.'));r.readAsDataURL(file);});
 async function prepare(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a JPG, PNG, or WebP image under 8 MB.');const img=new Image();img.src=await read(file);await img.decode();const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.85,.7,.55]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',q));if(blob&&blob.size<=1572864)return blob;}throw Error('Try a smaller image.');}
 const imagesOf=post=>Array.isArray(post.images)?post.images:post.image?[post.image]:[];
 function imageFieldsMarkup(post={}){const images=imagesOf(post);return `<input type="hidden" name="image" value="${esc(images[0]||'')}"><input type="hidden" name="images" value="${esc(JSON.stringify(images))}"><div class="post-image-preview post-image-grid" hidden></div><p data-photo-status role="status" aria-live="polite"></p>`;}
 function imageUploadMarkup(){return `<div class="post-photo-upload-row post-image-upload" role="group" aria-label="Image attachments"><label class="post-add-image"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.5"/><path d="m3 16 5-5 4 4 3-3 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Add image</span><input type="file" data-post-photo multiple accept="image/jpeg,image/png,image/webp" aria-label="Add image"></label><button type="button" data-paste-image><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3" stroke-linecap="round"/><rect x="9" y="2" width="6" height="6" rx="2"/><path d="M8 13h8M8 17h5" stroke-linecap="round"/></svg><span>Paste from clipboard</span></button><small class="post-image-help"><span>JPG, PNG or WebP · Up to 10 images</span><span>Paste with ⌘V / Ctrl+V</span></small></div>`;}
 function documentFields(item={}){
  return `<div class="post-document-field"><label class="post-document-label"><span>Attach a document</span><input type="file" data-post-document accept=".pdf,.docx,.xlsx" aria-label="Attach a document"></label><small>PDF, Word (.docx) or Excel (.xlsx), up to 3 MB. Only readers of this post can download it.</small>${item.document?`<label class="inline-check"><input type="checkbox" data-remove-document> Remove ${esc(item.document.name)}</label>`:''}</div>`;
 }
 function selectedDocument(form){return form.querySelector('[data-post-document]')?.files?.[0];}
 function documentRequest(path,form,{method,data}){
  const file=selectedDocument(form);
  if(!file)return window.AuroSecurity.request(path,{method,data:{...data,...(form.querySelector('[data-remove-document]')?.checked?{removeDocument:true}:{})}});
  if(!/\.(?:pdf|docx|xlsx)$/i.test(file.name)||!file.size||file.size>3*1024*1024)throw Error('Choose a PDF, Word (.docx) or Excel (.xlsx) file up to 3 MB.');
  const body=new FormData();body.set('data',JSON.stringify(data));body.set('document',file,file.name);
  return window.AuroSecurity.request(path,{method,form:body});
 }
 function documentLink(item,postId,commentId,base='/api/posts/'){
  const doc=item.document;if(!doc?.name||!/^[a-f0-9-]{36}$/.test(doc.id)||!/^[a-f0-9-]{36}$/.test(postId)||commentId&&!/^[a-f0-9-]{36}$/.test(commentId))return '';
  const href=base+postId+(commentId?'/comments/'+commentId:'')+'/document/'+doc.id;
  return `<a class="post-document-download" href="${href}" download data-external><span>Download ${esc(doc.name)}</span><small>${Math.max(1,Math.ceil(Number(doc.size)/1024))} KB</small></a>`;
 }
 function storyImageMetadataMarkup(post){
  if(!post.emailStory)return '';
  return `<fieldset class="post-editorial-fields" data-story-image-metadata><legend>Story image details</legend><label>Image description<input name="imageAlt" maxlength="300" value="${esc(post.imageAlt||'')}"></label><label>Image credit / caption<input name="imageCredit" maxlength="300" value="${esc(post.imageCredit||'')}"></label><small>Update the description and credit when you know the original image source. Unknown credits are labelled honestly.</small></fieldset>`;
 }
 function fillStoryImageMetadata(form,cover){
  if(!cover||!form.elements.imageAlt||!form.elements.imageCredit)return;
  if(!form.elements.imageAlt.value.trim()){const title=form.elements.title?.value.trim();form.elements.imageAlt.value=title?'Image for '+title:'Story image';}
  if(!form.elements.imageCredit.value.trim())form.elements.imageCredit.value='Image credit not provided';
 }
 function fieldsMarkup(post={}){return emojiMarkup()+documentFields(post)+`<details class="post-media-fields" ${imagesOf(post).length||post.video||post.link?'open':''}><summary>Add images, video or link</summary><div>${imageUploadMarkup()}${imageFieldsMarkup(post)}${storyImageMetadataMarkup(post)}<label>Video link<input type="url" name="video" value="${esc(post.video||'')}" maxlength="2000" placeholder="Paste a YouTube, Vimeo or other video link"></label><label>Website link<input type="url" name="link" value="${esc(post.link||'')}" maxlength="2000" placeholder="https://…"></label></div></details>`;}

 async function readClipboardImage(){
  if(!navigator.clipboard?.read)throw Error('Use Ctrl+V / Cmd+V to paste an image, or upload a photo.');
  let items;try{items=await navigator.clipboard.read();}catch{throw Error('Clipboard access was blocked. Use Ctrl+V / Cmd+V to paste, or upload a photo.');}
  for(const item of items){const type=item.types.find(type=>['image/png','image/jpeg','image/webp'].includes(type));if(type){const blob=await item.getType(type);return new File([blob],'clipboard.'+(type==='image/jpeg'?'jpg':type.split('/')[1]),{type});}}
  throw Error('Copy an image to your clipboard first, then choose Paste from clipboard.');
 }
 function bindClipboard(form,attach,status){
  const button=form.querySelector('[data-paste-image]');
  if(button)button.onclick=async()=>{if(button.disabled)return;button.disabled=true;status.textContent='Reading image…';try{await attach(await readClipboardImage());}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};
  form.addEventListener('paste',event=>{const types=['image/png','image/jpeg','image/webp'],data=event.clipboardData;const file=[...(data?.files||[])].find(file=>types.includes(file.type))||[...(data?.items||[])].filter(item=>item.kind==='file'&&types.includes(item.type)).map(item=>item.getAsFile()).find(Boolean);if(!file)return;if(!data.getData('text/plain'))event.preventDefault();Promise.resolve(attach(file)).catch(error=>{status.textContent=error.message;});});
 }
 function bindFields(form,{uploadPath='/api/content/photo',clipboardRoot=form}={}){
  bindEmoji(form);let queue=Promise.resolve(),nextId=0,selectionError='';const photos=[...form.querySelectorAll('[data-post-photo]')],preview=form.querySelector('.post-image-preview'),status=form.querySelector('[data-photo-status]');
  let initial;try{initial=JSON.parse(form.elements.images?.value||'null');}catch{}if(!Array.isArray(initial))initial=form.elements.image.value?[form.elements.image.value]:[];
  let items=initial.map(url=>({id:++nextId,url,src:url,state:'ready'}));preview.classList.add('post-image-grid');
  function draw(){const ready=items.filter(item=>item.state==='ready').map(item=>item.url);form.elements.image.value=ready[0]||'';if(form.elements.images)form.elements.images.value=JSON.stringify(ready);fillStoryImageMetadata(form,ready[0]);preview.hidden=!items.length;
   preview.innerHTML=items.map((item,index)=>`<figure class="post-image-item ${item.state==='error'?'has-error':''}">${item.src?`<img src="${esc(item.src)}" alt="Image ${index+1} preview">`:'<span class="post-image-placeholder">Preparing…</span>'}<button type="button" data-remove-post-photo="${item.id}" aria-label="Remove image ${index+1}" title="Remove image ${index+1}">×</button><figcaption>${item.state==='error'?esc(item.error):item.state==='uploading'?'Uploading…':index===0?'Cover image':'Image '+(index+1)}</figcaption></figure>`).join('');
   const errors=items.filter(item=>item.state==='error'),waiting=items.some(item=>item.state==='uploading');status.textContent=selectionError||(errors.length?'An image could not upload. Remove it and try again.':waiting?'Uploading images…':items.length?items.length+' of 10 images ready.':'');
  }
  preview.onclick=event=>{const button=event.target.closest('[data-remove-post-photo]');if(!button)return;items=items.filter(item=>item.id!==Number(button.dataset.removePostPhoto));selectionError='';draw();};
  function choose(value){const files=Array.isArray(value)?value:[value];if(!files.length||!files[0])return queue;
   if(items.length+files.length>10){selectionError='Choose up to 10 images per post. Remove an image before adding more.';draw();return queue;}selectionError='';
   const added=files.map(file=>({id:++nextId,file,state:'uploading',src:''}));items.push(...added);draw();
   queue=queue.then(async()=>{for(const item of added){if(!items.includes(item))continue;try{const blob=await prepare(item.file),data=await read(blob);if(!items.includes(item))continue;item.src=data;draw();const upload=new FormData();upload.set('photo',blob,'post.jpg');const result=await window.AuroSecurity.request(uploadPath,{method:'POST',form:upload});if(!items.includes(item))continue;item.url=result.image;item.state='ready';delete item.file;}catch(error){if(items.includes(item)){item.state='error';item.error=error.message;}}draw();}});return queue;
  }
  for(const photo of photos)photo.onchange=()=>{const files=[...photo.files];photo.value='';return choose(files);};bindClipboard(clipboardRoot,choose,status);draw();
  return {attach:choose,reset(){items=[];selectionError='';for(const photo of photos)photo.value='';draw();},async values(){let task;do{task=queue;await task;}while(task!==queue);if(selectionError)throw Error(selectionError);if(items.some(item=>item.state==='error'))throw Error('Remove the image that could not upload, then try again.');const images=items.map(item=>item.url);fillStoryImageMetadata(form,images[0]);return {image:images[0]||'',images,video:form.elements.video.value.trim(),link:form.elements.link.value.trim()};}};
 }

 async function openCamera(onCapture){
  const dialog=document.createElement('dialog');dialog.className='post-camera-dialog';dialog.setAttribute('aria-labelledby','post-camera-title');dialog.innerHTML='<header><h2 id="post-camera-title">Capture a moment</h2><button type="button" data-close aria-label="Close camera">×</button></header><div class="camera-view"><video autoplay muted playsinline></video></div><p role="status">Opening your camera…</p><footer><button type="button" data-capture disabled>Take photo</button></footer>';document.body.append(dialog);const video=dialog.querySelector('video'),status=dialog.querySelector('[role=status]'),capture=dialog.querySelector('[data-capture]');let stream,closed=false,busy=false;
  const stop=()=>{closed=true;if(stream){for(const track of stream.getTracks())track.stop();stream=null;}window.removeEventListener('pagehide',stop);};dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{stop();dialog.remove();},{once:true});window.addEventListener('pagehide',stop,{once:true});dialog.showModal();
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(closed){stop();return;}video.srcObject=stream;await video.play();status.textContent='Your camera is visible only to you until you take a photo.';capture.disabled=false;}catch{status.textContent='Camera access isn’t available. Close this window and use Photo to choose a picture.';return;}
  capture.onclick=async()=>{if(busy)return;if(!video.videoWidth){status.textContent='Wait for the camera picture, then try again.';return;}busy=true;capture.disabled=true;status.textContent='Preparing your photo…';try{const scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight)),canvas=document.createElement('canvas');canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));if(!blob)throw Error();await onCapture(new File([blob],'camera-photo.jpg',{type:'image/jpeg'}));dialog.close();}catch{status.textContent='The photo could not be captured. Please try again.';capture.disabled=false;busy=false;}};
 }
 function embedUrl(value){try{const u=new URL(value);if(u.protocol!=='https:')return '';if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)){const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/)?.[1];if(/^[A-Za-z0-9_-]{11}$/.test(id||''))return 'https://www.youtube-nocookie.com/embed/'+id;}if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(u.hostname)){const id=u.pathname.match(/(?:^\/|\/video\/)(\d+)(?:\/|$)/)?.[1];if(id)return 'https://player.vimeo.com/video/'+id;}}catch{}return '';}
 function imageMarkup(image,post={},index=0,total=1,className=''){
  const title=String(post.title||'Auronet2 image'),extension=image.match(/\.(jpe?g|png|webp)(?:[?#]|$)/i)?.[1]||'jpg',filename=(title.normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').trim().slice(0,100)||'Auronet2 image')+(total>1?'-'+(index+1):'')+'.'+extension;
  const alt=post.imageAlt||title+(total>1?' — image '+(index+1):''),caption=[total>1?(index+1)+' / '+total:'',post.imageCredit||''].filter(Boolean).join(' · ');
  return '<figure'+(className?' class="'+esc(className)+'"':'')+' data-full-size-image><a class="post-image-open" href="'+esc(image)+'" target="_blank" rel="noopener noreferrer" data-external aria-label="Open full-size image '+(index+1)+'"><img src="'+esc(image)+'" alt="'+esc(alt)+'" loading="'+(className==='story-lead-image'?'eager':'lazy')+'" decoding="async"></a>'+(caption?'<figcaption>'+esc(caption)+'</figcaption>':'')+'<div class="post-image-actions"><a href="'+esc(image)+'" target="_blank" rel="noopener noreferrer" data-external>View full size</a><a href="'+esc(image)+'" download="'+esc(filename)+'" data-external>Download image</a></div></figure>';
 }
 function mediaMarkup(post){const images=imagesOf(post);return `<div class="post-media-view">${documentLink(post,post.id)}${images.length>1?`<div class="post-photo-gallery" role="group" aria-label="${images.length} attached images">${images.map((image,index)=>imageMarkup(image,post,index,images.length)).join('')}</div>`:images.length?imageMarkup(images[0],post):''}${post.video?(embedUrl(post.video)?`<div class="post-video"><button type="button" data-video-embed="${esc(embedUrl(post.video))}">▶ Play video</button><small>The video loads from ${new URL(post.video).hostname.includes('vimeo')?'Vimeo':'YouTube'} when you press play.</small></div>`:`<a class="post-link-card" href="${esc(post.video)}" target="_blank" rel="noopener noreferrer" data-external>▶ Watch video <small>${esc(post.video)}</small></a>`):''}${post.link?(internalHref(post.link)?`<a class="post-link-card" href="${esc(internalHref(post.link))}">Read related story <small>${esc(post.link)}</small></a>`:`<a class="post-link-card" href="${esc(post.link)}" target="_blank" rel="noopener noreferrer" data-external>Open link ↗ <small>${esc(post.link)}</small></a>`):''}</div>`;}
 function controlsMarkup(post){return post.canEdit?'<div class="post-owner-controls"><button type="button" data-edit-post>Edit post</button><button type="button" data-delete-post>Delete post</button><p role="status"></p></div>':'';}
 function bindPost(post,root){if(!root)return;bindStoryLinks(root);root.querySelectorAll('[data-video-embed]').forEach(button=>button.onclick=()=>{const frame=document.createElement('iframe');frame.src=button.dataset.videoEmbed;frame.title=post.title+' — video';frame.allow='fullscreen; encrypted-media';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';button.parentElement.replaceChildren(frame);});if(!post.canEdit)return;
 const controls=root.querySelector('.post-owner-controls'),status=controls.querySelector('[role=status]');controls.querySelector('[data-edit-post]').onclick=()=>openEditor(post);controls.querySelector('[data-delete-post]').onclick=async event=>{if(!window.confirm('Delete “'+post.title+'”? It will be removed from the community board.'))return;const button=event.currentTarget;button.disabled=true;status.textContent='Deleting…';try{const result=await window.AuroSecurity.request('/api/content/'+post.id+'/delete',{method:'POST',data:{version:post.version,confirm:true}});const keepFeed=!!root.closest('.social-page');window.applyManagedPost?.(result.post);if(!keepFeed)window.AuroNetNavigation.go('/');}catch(error){status.textContent=error.message;button.disabled=false;}};
 }
 function importantMarkup(post){return window.AuroSecurity?.session?.role==='Admin'&&post.visibility==='Public'?`<div class="composer-bulletin-tools"><label class="inline-check"><input type="checkbox" name="important" ${post.priority==='Top story'?'checked':''}> Mark as important</label><small>Show this public post in the Community bulletin.</small></div>`:'';}
 function eventScheduleMarkup(){
  return `<div class="form-row"><label>Start date<input type="date" name="eventDate" required></label><label>Start time<input type="time" name="eventTime" required></label></div><p class="form-help">All times are in Auroville (IST).</p><small data-schedule-source role="status" hidden></small><div class="form-row"><label>End date (optional)<input type="date" name="eventEndDate"></label><label>End time (optional)<input type="time" name="eventEndTime"></label></div><label>Category<select name="eventCategory"><option>Events</option><option>Classes</option><option>Courses</option><option>Workshops</option><option>Cultural</option><option>Yoga Classes</option><option>Cinema</option></select></label><label>Location<input name="eventLocation" maxlength="240"></label><div class="form-row"><label>Contact email<input type="email" name="eventEmail" maxlength="254"></label><label>Contact phone<input name="eventPhone" maxlength="60"></label></div>`;
 }
 // Use dates in the notice before its publication date. Never infer midnight
 // or an end time from a date alone.
 const monthNames=['january','february','march','april','may','june','july','august','september','october','november','december'];
 const monthPattern=monthNames.map(name=>name.slice(0,3)+'(?:'+name.slice(3)+')?').join('|');
 const writtenDate=new RegExp('\\b(?:(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:[–—-]|to)\\s*\\d{1,2})?\\s+('+monthPattern+')|('+monthPattern+')\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:[–—-]|to)\\s*\\d{1,2})?)(?:,?\\s+(\\d{4}))?\\b','gi');
 function articleSchedule(text,reference){
  // Expand "3–5 pm" so the end of the range isn't mistaken for its start.
  text=text.replace(/\b(\d{1,2})(:\d{2})?\s*(?:[–—-]|to)\s*(\d{1,2})(:\d{2})?\s*([ap])\.?m\b/gi,
   (all,start,minutes,end,endMinutes,period)=>Number(start)%12<Number(end)%12&&Number(start)>0&&Number(start)<=12&&Number(end)<=12?start+(minutes||'')+period+'m to '+end+(endMinutes||'')+period+'m':' ');
  const dates=new Set(),pad=n=>String(n).padStart(2,'0');
  function addDate(year,month,day){
   const value=year+'-'+pad(month)+'-'+pad(day),stamp=Date.parse(value+'T00:00:00Z');
   if(Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value)dates.add(value);
  }
  for(const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})(?=\b|T)/g))addDate(m[1],m[2],m[3]);
  for(const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g))addDate(m[3],m[2],m[1]);
  for(const m of text.matchAll(writtenDate)){
   const day=m[1]||m[4],month=monthNames.findIndex(name=>name.startsWith((m[2]||m[3]).toLowerCase()))+1;
   let year=m[5];
   if(!year){
    // For notices near New Year, use the occurrence closest to the story date.
    const delta=month-Number(reference.slice(5,7));
    year=Number(reference.slice(0,4))+(delta < -6?1:delta > 6?-1:0);
   }
   addDate(year,month,day);
  }
  const clocks=[];
  for(const m of text.matchAll(/(?:\b|T)(\d{1,2})(?::(\d{2}))?(?:[ \t]*([ap])\.?m\b\.?)?(?![\w:])/gi)){
   if(!m[2]&&!m[3]||Number(m[2])>59)continue;
   let hour=Number(m[1]);
   if(m[3]){
    if(hour<1||hour>12)continue;
    hour=hour%12+(m[3].toLowerCase()==='p'?12:0);
   }else if(hour>23)continue;
   clocks.push({time:pad(hour)+':'+(m[2]||'00'),start:m.index,end:m.index+m[0].length});
  }
  const range=clocks.length===2&&/^\s*(?:[-–—]|to|until)\s*$/i.test(text.slice(clocks[0].end,clocks[1].start));
  const date=dates.size===1?[...dates][0]:'';
  const time=dates.size<=1&&(range||clocks.length===1)?clocks[0].time:'';
  return {date,time,endTime:time&&range&&clocks[1].time>time?clocks[1].time:''};
 }
 function bindArticleSchedule(form,post={}){
  const f=form.elements,note=form.querySelector('[data-schedule-source]');
  if(!f.eventDate||post.event)return ()=>{};
  const manual=new Set(),fields=['eventDate','eventTime','eventEndDate','eventEndTime'];
  for(const key of fields){
   if(f[key].value)manual.add(key);
   f[key].addEventListener?.('input',()=>{manual.add(key);update();});
  }
  function update(){
   if(f.type.value!=='Event')return;
   const storyDate=f.storyDate?.value??post.storyDate??'';
   const reference=storyDate||new Date(Date.now()+19800000).toISOString().slice(0,10);
   const text=[f.title?.value,f.body?.value,f.summary?.value].filter(Boolean).join('\n');
   const {date,time,endTime}=articleSchedule(text,reference);
   if(!manual.has('eventDate'))f.eventDate.value=date||storyDate;
   if(!manual.has('eventTime'))f.eventTime.value=time;
   if(!manual.has('eventEndTime'))f.eventEndTime.value=endTime;
   if(!manual.has('eventEndDate'))f.eventEndDate.value=f.eventEndTime.value?f.eventDate.value:'';
   if(note){
    note.textContent=manual.has('eventDate')?'':date?'Start date from the article. Check the schedule before saving.':storyDate?'Using the Story date. Check that it’s the event date.':'';
    note.hidden=!note.textContent;
   }
  }
  for(const input of [f.storyDate,f.title,f.body,f.summary])input?.addEventListener?.('input',update);
  return update;
 }
 function eventScheduleValues(f){
  const endDate=f.eventEndDate.value,endTime=f.eventEndTime.value;
  if(!f.eventDate.value||!f.eventTime.value)throw Error('Add the event start date and time.');
  if(!!endDate!==!!endTime)throw Error('Add both the event end date and end time, or leave both empty.');
  const startsAt=f.eventDate.value+'T'+f.eventTime.value+':00+05:30',endsAt=endDate?endDate+'T'+endTime+':00+05:30':'';
  if(endsAt&&endsAt<=startsAt)throw Error('Choose an end time after the start.');
  return {category:f.eventCategory.value,startsAt,endsAt,location:f.eventLocation.value.trim(),email:f.eventEmail.value.trim(),phone:f.eventPhone.value.trim()};
 }
 function fillEventSchedule(f,event){
  const local=value=>value?new Date(Date.parse(value)+19800000).toISOString():'';
  const start=local(event.startsAt),end=local(event.endsAt);
  f.eventDate.value=start.slice(0,10);f.eventTime.value=start.slice(11,16);
  f.eventEndDate.value=end.slice(0,10);f.eventEndTime.value=end.slice(11,16);
  for(const key of ['Category','Location','Email','Phone'])f['event'+key].value=event[key.toLowerCase()]||'';
 }
 const placementGroups=[['News & Announcements',[['News','News'],['Announcement','Announcement']]],['Community conversations',[['General','General'],['Discussion','Discussion'],['Question','Question']]],['Reports & Newsletters',[['Report','Report'],['Newsletter','Newsletter']]]];
 const placementHint=type=>type==='Event'?'Appears on the public Events calendar. The original post link, attachments and comments stay available.':['News','Announcement'].includes(type)?'Appears in News & Announcements, above Community conversations.':['Report','Newsletter'].includes(type)?'Appears in Reports & Newsletters.':type==='Good news'?'Appears in Good news & thank you and on the Good news page.':type==='Blog'?'Appears only in AuroSocial.':'Appears in Community conversations.';
 function placementMarkup(post){
  const canChooseNews=window.AuroSecurity?.session?.role==='Admin'&&post.visibility==='Public'||post.type==='News',option=([value,label])=>`<option value="${value}" ${post.type===value?'selected':''}>${esc(label)}</option>`;
  const options=placementGroups.map(([label,types],index)=>`<optgroup label="${esc(label)}">${types.filter(([value])=>value!=='News'||canChooseNews).map(option).join('')}</optgroup>`+(index===0&&post.visibility==='Public'?option(['Event','Events']):'')).join('')+[['Good news','Good news & thank you'],['Blog','AuroSocial']].map(option).join('');
  return `<section class="post-placement"><label>Where this appears<select name="type" aria-describedby="post-placement-hint">${options}</select></label><p id="post-placement-hint" data-placement-hint></p>${post.visibility==='Public'?`<fieldset data-event-fields hidden disabled><legend>Event details</legend>${eventScheduleMarkup()}<small>Manage the poster and repeat schedule in Edit event after saving.</small></fieldset>`:''}<div data-placement-source hidden><label>Source / publish as<select name="sourceId"><option value="">Keep current author</option></select></label><button type="button" data-placement-create-source>Create a source</button> <button type="button" data-placement-refresh-sources>Refresh sources</button><p data-placement-source-status role="status"></p></div></section>`;
 }
 function bindPlacement(form,post){
  const select=form.elements.type,sourceSelect=form.elements.sourceId,slot=form.querySelector('[data-placement-source]'),hint=form.querySelector('[data-placement-hint]'),status=form.querySelector('[data-placement-source-status]');
  const admin=window.AuroSecurity?.session?.role==='Admin';let sources=post.source?[post.source]:[],loading=null,loaded=false,failure='';
  // A demoted publisher can still edit their text without changing the news source.
  if(post.type==='News'&&!admin)select.disabled=true;
  function sourceOptions(selected){sourceSelect.innerHTML='<option value="">'+(select.value==='News'?'Choose a source':'Keep current author')+'</option>'+sources.map(source=>`<option value="${esc(source.id)}">${esc(source.name)}</option>`).join('');sourceSelect.value=selected||'';}
  function loadSources(force=false){if(loading||loaded&&!force)return;status.textContent='Loading sources…';loading=(async()=>{try{const result=await window.AuroSecurity.request('/api/news-sources');if(!form.isConnected)return;sources=result.sources;sourceOptions(sourceSelect.value||post.sourceId);loaded=true;failure='';status.textContent='';}catch(error){failure=error.message;status.textContent=failure;}finally{loading=null;}})();}
  const schedule=form.querySelector('[data-event-fields]');
  if(schedule&&post.event)fillEventSchedule(form.elements,post.event);
  const suggestSchedule=bindArticleSchedule(form,post);
  function update(){
   const news=select.value==='News',event=select.value==='Event';
   if(schedule){schedule.hidden=!event;schedule.disabled=!event;if(event)suggestSchedule();}
   if(form.elements.body)form.elements.body.maxLength=event?10000:20000;
   const submit=form.querySelector('[type=submit]');if(submit)submit.textContent=event?'Save event':'Save changes';
   hint.textContent=post.visibility==='Private'?'Appears in the current private feed. Access stays restricted to the current group or audience.':placementHint(select.value);slot.hidden=!admin;sourceSelect.disabled=!admin;sourceSelect.required=news&&admin;if(sourceSelect.options?.[0])sourceSelect.options[0].textContent=news?'Choose a source':'Keep current author';if(admin)loadSources();}
  sourceOptions(post.sourceId);select.onchange=update;update();
  const refresh=form.querySelector('[data-placement-refresh-sources]');if(refresh)refresh.onclick=()=>loadSources(true);sourceSelect.addEventListener?.('focus',()=>loadSources(true));const changed=()=>{if(form.isConnected)loadSources(true);};window.addEventListener?.('auronet:sources-changed',changed);form.closest?.('dialog')?.addEventListener('close',()=>window.removeEventListener('auronet:sources-changed',changed),{once:true});
  const create=form.querySelector('[data-placement-create-source]');create.onclick=()=>window.AuroCommunityNews.openSources(source=>{sources=sources.filter(item=>item.id!==source.id);sources.push(source);sourceOptions(source.id);failure='';status.textContent='';});
  return {async values(){if(loading)await loading;if(select.disabled)return {};if(select.value==='News'&&!sourceSelect.value)throw Error(failure||'Choose a news source before saving.');return {type:select.value,...(select.value==='Event'?{event:eventScheduleValues(form.elements)}:{}),...(admin&&sourceSelect.value?{sourceId:sourceSelect.value}:{})};}};
 }
 function editorialMarkup(post){if(!post.emailStory)return '';const date=post.storyDate||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(post.updatedAt));return `<fieldset class="post-editorial-fields"><legend>Story presentation</legend><label>Introduction / newsletter summary<textarea name="summary" rows="3" maxlength="4000" required>${esc(post.summary||'')}</textarea></label><label>Source label / attribution<input name="attribution" maxlength="120" value="${esc(post.attribution||post.source?.name||post.author||'')}" required></label><label>Story date<input type="date" name="storyDate" value="${esc(date)}"></label><label>Source link text<input name="linkLabel" maxlength="80" value="${esc(post.linkLabel||'Visit the source')}"></label></fieldset>`;}
 function openEditor(post){const suffix='\n\nSource: '+post.attribution,editorBody=post.emailStory&&post.body.endsWith(suffix)?post.body.slice(0,-suffix.length):post.body;const dialog=document.createElement('dialog');dialog.className='post-edit-dialog';dialog.setAttribute('aria-labelledby','post-edit-title');dialog.innerHTML=`<form class="local-form"><header><h2 id="post-edit-title">Edit your post</h2><button type="button" data-close>Close</button></header>${placementMarkup(post)}<label>Title<input name="title" value="${esc(post.title)}" maxlength="180" required></label><label>Your post<textarea name="body" rows="8" maxlength="20000" required>${esc(editorBody)}</textarea></label>${editorialMarkup(post)}${fieldsMarkup(post)}${importantMarkup(post)}<p role="status" data-save-status></p><footer><button type="button" data-close>Cancel</button><button class="local-action" type="submit">Save changes</button></footer></form>`;document.body.append(dialog);const form=dialog.querySelector('form'),media=bindFields(form),placement=bindPlacement(form,post),status=dialog.querySelector('[data-save-status]');let busy=false;dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});form.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;const button=form.querySelector('[type=submit]');button.disabled=true;button.textContent='Saving…';status.textContent='';try{const fields=await media.values();const result=await documentRequest('/api/content/'+post.id,form,{method:'PUT',data:{title:form.elements.title.value.trim(),body:form.elements.body.value.trim(),version:post.version,...fields,...await placement.values(),...(post.emailStory?Object.fromEntries(['summary','attribution','storyDate','imageAlt','imageCredit','linkLabel'].map(key=>[key,form.elements[key].value.trim()])):{}),...(form.elements.important?{important:form.elements.important.checked}:{})}});dialog.close();window.applyManagedPost?.(result.post);
 if(post.type==='Event'||result.post.type==='Event')window.dispatchEvent(new Event('auronet:events'));
 if(result.post.type==='Event')window.AuroNetNavigation?.go('/events/'+result.post.id+'/');}catch(error){status.textContent=error.message;}finally{busy=false;button.disabled=false;button.textContent=form.elements.type.value==='Event'?'Save event':'Save changes';}};dialog.showModal();}
 window.AuroPostEditor={bindArticleSchedule,eventScheduleMarkup,eventScheduleValues,internalHref,textMarkup,bindStoryLinks,readClipboardImage,bindClipboard,prepare,imagesOf,imageFieldsMarkup,imageUploadMarkup,fieldsMarkup,documentFields,selectedDocument,documentRequest,documentLink,bindFields,imageMarkup,mediaMarkup,controlsMarkup,bindPost,embedUrl,emojiMarkup,bindEmoji,insertEmoji,importantMarkup,placementMarkup,bindPlacement,emojiGroups,openCamera};
})();
