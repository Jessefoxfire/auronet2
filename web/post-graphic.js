(() => {
 const keys=['title','body','type','link'];
 const values=form=>Object.fromEntries(keys.map(key=>[key,form.elements[key]?.value||'']));
 function applySuggestion(form,suggestion,before,replace=false){
  let filled=0,kept=0;
  for(const key of ['title','body','link']){
   const field=form.elements[key],value=String(suggestion[key]||'');if(!field||!value)continue;
   if(field.value!==before[key]||before[key].trim()&&!(replace&&key!=='link')){if(key!=='link')kept++;continue;}
   field.value=value.slice(0,field.maxLength>0?field.maxLength:20000);field.dispatchEvent(new Event('input',{bubbles:true}));if(key!=='link')filled++;
  }
  const type=form.elements.type,mapped=({News:'Announcement',General:'Article'})[suggestion.type]||suggestion.type;
  if(type&&type.value===before.type&&before.type==='Article'&&[...type.options].some(option=>option.value===mapped)){type.value=mapped;type.dispatchEvent(new Event('input',{bubbles:true}));}
  return {filled,kept};
 }
 function markup(){return `<section class="post-graphic" tabindex="0" aria-label="Autofill post from screenshot"><div class="post-graphic-heading"><div><h2>Start with a screenshot</h2><p>Drop a graphic here to fill your title and post text.</p></div><label class="post-graphic-upload">Upload screenshot<input type="file" accept="image/jpeg,image/png,image/webp" data-post-graphic aria-label="Upload post screenshot"></label></div><p class="post-graphic-help">Or click this area and paste with ⌘V / Ctrl+V. JPG, PNG or WebP · Up to 8 MB.</p><small>Your screenshot is sent to AI for editable suggestions. Review the details before publishing.</small><figure data-graphic-preview hidden><img alt="Screenshot for post details"><figcaption></figcaption></figure><div class="post-graphic-actions"><button type="button" data-graphic-retry hidden>Try autofill again</button><button type="button" data-graphic-replace hidden>Replace title and text</button><button type="button" data-graphic-attach hidden>Add screenshot to post</button></div><p data-graphic-status role="status" aria-live="polite"></p></section>`;}
 function bind(form,media){
  const box=form.querySelector('.post-graphic'),input=box.querySelector('[data-post-graphic]'),preview=box.querySelector('[data-graphic-preview]'),status=box.querySelector('[data-graphic-status]'),retry=box.querySelector('[data-graphic-retry]'),replace=box.querySelector('[data-graphic-replace]'),attach=box.querySelector('[data-graphic-attach]');let busy=false,image='',file=null,last=null,attached=false;
  function controls(){input.disabled=busy;for(const button of [retry,replace,attach])button.disabled=busy;retry.hidden=!image;attach.hidden=!file||attached;}
  async function suggest(){if(busy||!image)return;busy=true;last=null;replace.hidden=true;controls();status.textContent='Reading screenshot and preparing your post…';const before=values(form);
   try{const suggestion=await window.AuroSecurity.request('/api/content/assist',{method:'POST',data:{image,mode:'single'}});if(!form.isConnected)return;last=suggestion;const result=applySuggestion(form,suggestion,before);replace.hidden=!result.kept;status.textContent=(result.kept?'Your existing text was kept. Choose Replace title and text to use the screenshot wording.':'Post details filled. Check the title, text and post type before publishing.')+(suggestion.notes?' '+suggestion.notes:'');}
   catch(error){if(form.isConnected)status.textContent=error.message;}finally{busy=false;controls();}
  }
  async function choose(files){if(busy)return;if(files.length!==1){status.textContent='Choose one screenshot at a time.';return;}busy=true;image='';file=null;last=null;attached=false;replace.hidden=true;preview.hidden=true;controls();status.textContent='Preparing screenshot…';
   try{const prepared=await window.AuroStoryImport.prepareScreenshot(files[0]);if(!form.isConnected)return;image=prepared;file=files[0];preview.querySelector('img').src=image;preview.querySelector('figcaption').textContent=file.name||'Pasted screenshot';preview.hidden=false;}
   catch(error){status.textContent=error.message;}finally{busy=false;input.value='';controls();}if(image)await suggest();
  }
  input.onchange=()=>{if(input.files.length)return choose([...input.files]);};
  box.addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files')){event.preventDefault();event.stopPropagation();box.classList.add('is-dragging');}});
  box.addEventListener('dragleave',()=>box.classList.remove('is-dragging'));
  box.addEventListener('drop',event=>{event.preventDefault();event.stopPropagation();box.classList.remove('is-dragging');choose([...event.dataTransfer.files]);});
  box.addEventListener('paste',event=>{const data=event.clipboardData,types=['image/png','image/jpeg','image/webp'];const copied=[...(data?.files||[])].find(file=>types.includes(file.type))||[...(data?.items||[])].filter(item=>item.kind==='file'&&types.includes(item.type)).map(item=>item.getAsFile()).find(Boolean);if(!copied)return;event.preventDefault();event.stopPropagation();choose([copied]);});
  retry.onclick=suggest;replace.onclick=()=>{if(!last||busy)return;applySuggestion(form,last,values(form),true);replace.hidden=true;status.textContent='Screenshot title and text applied. Review before publishing.';};
  attach.onclick=async()=>{if(!file||busy||attached)return;busy=true;controls();status.textContent='Attaching screenshot…';try{await media.attach(file);if(media.values)await media.values();attached=true;const fields=form.querySelector('.post-media-fields');if(fields)fields.open=true;status.textContent='Screenshot added as a post image. You can remove it below.';}catch(error){status.textContent=error.message;}finally{busy=false;controls();}};
  return {isBusy:()=>busy};
 }
 window.AuroPostGraphic={markup,bind,applySuggestion};
})();
