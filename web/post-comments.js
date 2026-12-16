(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function imagesOf(comment){return Array.isArray(comment.images)?comment.images:comment.image?[comment.image]:[];}
 function imageMarkup(images=[]){return `<div class="comment-photo-fields">${window.AuroPostEditor.imageUploadMarkup()}<input type="hidden" name="image" value="${esc(images[0]||'')}"><input type="hidden" name="images" value="${esc(JSON.stringify(images))}"><input type="hidden" name="video" value=""><input type="hidden" name="link" value=""><div class="post-image-preview post-image-grid" hidden></div><p data-photo-status role="status" aria-live="polite"></p></div>`;}
 function markup(key=''){const suffix=key?'-'+esc(key):'';return `<section class="post-comments news-comments" id="comments${suffix}" aria-labelledby="post-comments-title${suffix}"><h2 id="post-comments-title${suffix}">Conversation <span data-comment-total></span></h2><p>Share your thoughts with the community.</p><div data-post-comment-list><p role="status">Loading comments…</p></div><form class="news-comment-form"><label for="post-comment${suffix}">Your comment</label><textarea id="post-comment${suffix}" name="text" rows="4" maxlength="2000" placeholder="Add to the conversation…"></textarea>${window.AuroPostEditor.emojiMarkup()}${imageMarkup()}${window.AuroPostEditor.documentFields()}<div><button type="submit" class="local-action">Post comment</button><p data-comment-submit-status role="status" aria-live="polite"></p></div></form></section>`;}
 function confirmPosted(form,button,status){
  if(!form.isConnected)return;
  button.textContent='Posted!';button.classList.add('comment-posted');
  form.elements.text.readOnly=true;
  status.textContent='Comment posted. Returning to the home page…';
  const source=location.href;
  setTimeout(()=>{
   if(!form.isConnected||location.href!==source)return;
   if(window.AuroNetNavigation?.go)window.AuroNetNavigation.go('/',location.pathname!=='/'||Boolean(location.search||location.hash));
   else location.assign('/');
  },1400);
 }
 async function bind(post,root){
  if(!root||root.dataset.bound)return;root.dataset.bound='true';
  const path='/api/posts/'+encodeURIComponent(post.id)+'/comments',list=root.querySelector('[data-post-comment-list]'),total=root.querySelector('[data-comment-total]'),form=root.querySelector('form'),status=form.querySelector('[data-comment-submit-status]'),submit=form.querySelector('[type=submit]');let busy=false,editing=null,comments=[];
  function draw(result){window.updatePostActivity?.(post.id,{commentCount:result.total});if(!root.isConnected)return;comments=result.comments;total.textContent=result.total?'('+result.total+')':'';list.innerHTML=(result.total>comments.length?`<p class="post-comment-coverage">Showing the latest ${comments.length} of ${result.total} comments.</p>`:'')+(comments.length?comments.map(comment=>`<article class="news-comment"><header><strong>${window.AuroMemberContact?.author(comment.author,post.id,comment.id,comment.canContactAuthor)??esc(comment.author)}</strong><time datetime="${new Date(comment.createdAt).toISOString()}">${esc(new Date(comment.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}))} IST</time>${comment.editedAt?'<span class="comment-edited">Edited</span>':''}<span class="comment-controls">${comment.canEdit?`<button type="button" data-edit-comment="${esc(comment.id)}">Edit</button>`:''}${comment.canDelete?`<button type="button" data-remove-comment="${esc(comment.id)}">Delete</button>`:''}</span></header><p>${esc(comment.text)}</p>${imagesOf(comment).length?`<div class="comment-image-gallery">${imagesOf(comment).map((image,index)=>`<a href="${esc(image)}" target="_blank" rel="noopener noreferrer" aria-label="Open comment image ${index+1} of ${imagesOf(comment).length}"><img class="comment-image" src="${esc(image)}" alt="Comment image ${index+1}" loading="lazy" decoding="async"></a>`).join('')}</div>` :''}${window.AuroPostEditor.documentLink(comment,post.id,comment.id)}<div class="comment-reactions" data-comment-reactions="${esc(comment.id)}">${window.AuroPostActions.markup({kind:"comment"})}</div></article>`).join(''):'<p class="news-no-comments">Be the first to comment.</p>');for(const comment of comments)window.AuroPostActions.bind({kind:'comment',id:comment.id,postId:post.id,onReactions:value=>{comment.reactions=value;}},list.querySelector('[data-comment-reactions="'+comment.id+'"] .post-actions'),comment.reactions||{counts:{},mine:null});}
  function editComment(button){
   const comment=comments.find(item=>item.id===button.dataset.editComment);if(!comment?.canEdit)return;
   const article=button.closest('.news-comment'),text=article.querySelector('p'),editor=document.createElement('form');editor.className='news-comment-form comment-edit-form';
   editor.innerHTML=`<label>Edit your comment<textarea name="text" rows="5" maxlength="2000">${esc(comment.text)}</textarea></label>${window.AuroPostEditor.emojiMarkup()}${imageMarkup(imagesOf(comment))}${window.AuroPostEditor.documentFields(comment)}<div><button type="submit" class="local-action">Save changes</button><button type="button" class="comment-edit-cancel">Cancel</button><p data-comment-submit-status role="status" aria-live="polite"></p></div>`;
   editing=editor;submit.disabled=true;text.hidden=true;const oldImages=article.querySelector('.comment-image-gallery');if(oldImages)oldImages.hidden=true;article.append(editor);const attachment=window.AuroPostEditor.bindFields(editor,{uploadPath:path+'/photo'});editor.elements.text.focus();const save=editor.querySelector('[type=submit]'),cancel=editor.querySelector('.comment-edit-cancel'),feedback=editor.querySelector('[data-comment-submit-status]');
   const close=()=>{if(busy)return;editor.remove();text.hidden=false;if(oldImages)oldImages.hidden=false;editing=null;submit.disabled=false;button.focus();};cancel.onclick=close;editor.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();close();}};
   editor.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;save.disabled=cancel.disabled=true;save.textContent='Saving…';feedback.textContent='Saving changes…';try{const media=await attachment.values(),textValue=editor.elements.text.value.trim();if(!textValue&&!media.images.length&&!window.AuroPostEditor.selectedDocument(editor)&&(!comment.document||editor.querySelector('[data-remove-document]')?.checked))throw Error('Write a comment or add an attachment.');const result=await window.AuroPostEditor.documentRequest(path+'/'+encodeURIComponent(comment.id),editor,{method:'PUT',data:{text:textValue,image:media.image,images:media.images}});editing=null;draw(result);status.textContent='Comment updated.';}catch(error){feedback.textContent=error.message;save.textContent='Save changes';}finally{busy=false;save.disabled=cancel.disabled=false;submit.disabled=!!editing;}};
  }
  const attachment=window.AuroPostEditor.bindFields(form,{uploadPath:path+'/photo'});
  form.onsubmit=async event=>{
   event.preventDefault();if(busy||editing)return;busy=true;submit.disabled=true;status.textContent='Posting your comment…';
   let result;
   try{
    const media=await attachment.values(),textValue=form.elements.text.value.trim();
    if(!textValue&&!media.images.length&&!window.AuroPostEditor.selectedDocument(form))throw Error('Write a comment or add an attachment.');
    result=await window.AuroPostEditor.documentRequest(path,form,{method:'POST',data:{text:textValue,image:media.image,images:media.images}});
   }catch(error){if(root.isConnected)status.textContent=error.message;busy=false;submit.disabled=false;return;}
   if(form.isConnected){form.reset();attachment.reset();confirmPosted(form,submit,status);}
   draw(result);
  };
  list.onclick=async event=>{if(busy||editing)return;const edit=event.target.closest('[data-edit-comment]');if(edit){editComment(edit);return;}const button=event.target.closest('[data-remove-comment]');if(!button||!window.confirm('Delete this comment?'))return;busy=true;button.disabled=true;try{draw(await window.AuroSecurity.request(path+'/'+encodeURIComponent(button.dataset.removeComment)+'/delete',{method:'POST',data:{confirm:true}}));status.textContent='Comment deleted.';}catch(error){status.textContent=error.message;button.disabled=false;}finally{busy=false;}};
  try{draw(await window.AuroSecurity.request(path));if(root.isConnected&&location.hash==='#comments')root.scrollIntoView({block:'start'});}catch(error){if(root.isConnected)list.textContent=error.message;}
 }
 window.AuroPostComments={markup,bind,confirmPosted,imageMarkup};
})();
