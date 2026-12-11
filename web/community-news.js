(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const admin=()=>window.AuroSecurity?.session?.role==='Admin';
 const pageSize=10;
 const localDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
 const sentenceTools=typeof Intl.Segmenter==='function'?new Intl.Segmenter('en',{granularity:'sentence'}):null;
 const storyId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const priority=post=>post.priority==='Urgent'?2:post.priority==='Top story'?1:0;
 const dateOf=post=>Number(post.publishedAt||post.updatedAt)||0;
 const tidy=text=>String(text||'').replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g,'$1').replace(/https?:\/\/[^\s)]+/g,'').replace(/^\s*(?:#{1,6}\s+|[-*]\s+)/gm,'').replace(/\*\*|__/g,'').replace(/\s+/g,' ').trim();
 const punctuate=value=>/[.!?…][”’"')\]]*$/.test(value)?value:value+'.';
 function oneSentence(post){
  const title=tidy(post.title);
  for(const block of [post.summary,...String(post.body||'').split(/\n\s*\n/)]){
   const text=tidy(block).replace(/^(?:(?:dear(?:\s+[^,.:]+)?|hello everyone|namaste|friends)[,!:]\s*)/i,'');
   if(!text||/^(?:source|editor(?:'s)? note)\s*:/i.test(text))continue;
   const sentence=(sentenceTools?[...sentenceTools.segment(text)][0]?.segment:text.match(/^.*?[.!?](?=\s+[A-Z]|$)/)?.[0]||text||'').trim();
   if(sentence.length>=24&&sentence.length<=300&&sentence.toLocaleLowerCase().replace(/[.!?]$/,'')!==title.toLocaleLowerCase().replace(/[.!?]$/,''))return punctuate(sentence);
  }
  return punctuate(title);
 }

 const suppliedThumb=/^\/(?:post-media|news-media|event-media|assets)\/[a-z0-9_\/-]+\.(?:jpe?g|png|webp)$/i;
 function storyTheme(post){
  const text=(post.title+' '+(post.summary||'')).toLowerCase();
  return /\b(?:electricity|electric|electrical|power|shutdown|outage|grid)\b/.test(text)?'power':/\b(?:concert|jazz|music|quartet|recital|carnatic)\b/.test(text)?'music':/\b(?:art|artwork|exhibitions?|paintings?|photography|gallery)\b/.test(text)?'arts':'general';
 }
 function storyThumbnail(post){
  const theme=storyTheme(post);
  const image=typeof post.image==='string'&&suppliedThumb.test(post.image)?post.image:'';
  return '<span class="daily-news-thumb'+(image?'':' is-fallback')+'" data-thumbnail-theme="'+theme+'" aria-hidden="true">'+(image?'<img src="'+esc(image)+'" width="68" height="68" loading="lazy" decoding="async" alt="">':'')+'</span>';
 }
 function articleVisual(post){
  const none={markup:'',rest:post};
  if(!post||!['News','Announcement'].includes(post.type)||post.visibility!=='Public'||post.group||post.status!=='Published')return none;
  const photos=Array.isArray(post.images)&&post.images.length?post.images:post.image?[post.image]:[];
  const cover=photos[0];
  if(cover&&!(typeof cover==='string'&&suppliedThumb.test(cover)))return none;
  const src=cover||'/share/illustrations/'+storyTheme(post)+'.jpg';
  const credit=cover?post.imageCredit:'Illustration';
  const markup='<figure class="story-lead-image'+(cover?'':' is-illustration')+'"><img src="'+esc(src)+'" alt="'+esc(cover?post.imageAlt||post.title:'')+'" decoding="async">'+(credit?'<figcaption>'+esc(credit)+'</figcaption>':'')+'</figure>';
  return {markup,rest:cover?{...post,image:'',images:photos.slice(1),imageCredit:'',imageAlt:''}:post};
 }
 function bindRundown(root,posts=[]){
  for(const button of root.querySelectorAll('[data-rundown-share]')){
   const post=posts.find(entry=>entry.id===button.dataset.rundownShare&&entry.visibility==='Public'&&entry.status==='Published');
   if(post)window.AuroPostActions.bindShare({id:post.id,linkOnly:true},button);
  }
  root.querySelectorAll('.daily-news-thumb img').forEach(image=>{
   function fallback(){image.hidden=true;image.parentElement.classList.add('is-fallback');}
   if(image.complete&&!image.naturalWidth)fallback();
   else image.addEventListener('error',fallback,{once:true});
  });
 }
 function rundownMarkup(posts,now=Date.now()){
  const eligible=posts.filter(post=>post?.visibility==='Public'&&post.status==='Published'&&['News','Announcement'].includes(post.type)&&storyId.test(post.id||'')&&tidy(post.title)&&dateOf(post)>0&&dateOf(post)<=now);
  if(!eligible.length)return '';
  const today=eligible.filter(post=>localDate.format(dateOf(post))===localDate.format(now));
  const ranked=(today.length?today:eligible).sort((a,b)=>today.length?priority(b)-priority(a)||dateOf(b)-dateOf(a):dateOf(b)-dateOf(a)||priority(b)-priority(a));
  const seen=new Set(),stories=[];
  for(const post of ranked){
   const title=tidy(post.title).toLocaleLowerCase(),key=title.normalize('NFKC');
   if(seen.has(key))continue;
   seen.add(key);stories.push(post);if(stories.length===3)break;
  }
  return '<section class="daily-news-rundown" aria-labelledby="daily-news-heading"><h2 id="daily-news-heading">'+(today.length?'Today’s top stories':'Latest top stories')+'</h2><ul>'+stories.map(post=>{
   const title=tidy(post.title),summary=oneSentence(post),distinct=summary.replace(/[.!?…]$/,'').toLocaleLowerCase()!==title.replace(/[.!?…]$/,'').toLocaleLowerCase();
   return '<li><a href="/posts/'+post.id+'/">'+storyThumbnail(post)+'<span class="daily-news-copy"><strong class="daily-news-headline">'+esc(title)+'</strong>'+(distinct?'<span class="daily-news-summary">'+esc(summary)+'</span>':'')+'</span></a><button type="button" class="daily-news-share" data-rundown-share="'+post.id+'" aria-haspopup="dialog" aria-label="Share '+esc(title)+'">Share</button></li>';
  }).join('')+'</ul></section>';
 }

 const newsRows=posts=>posts.map(post=>row({...post,authorUrl:post.source?.website||''})).join('');
 function sourceMarkup(source,{compact=false}={}){return `<div class="news-source-profile">${source.image?`<img src="${esc(source.image)}" alt="" width="44" height="44">`:`<span class="news-source-initial" aria-hidden="true">${esc(source.name.slice(0,1).toUpperCase())}</span>`}<div>${source.website?`<a href="${esc(source.website)}" target="_blank" rel="noopener noreferrer" data-external>${esc(source.name)}</a>`:`<strong class="news-source-name">${esc(source.name)}</strong>`}${!compact&&source.description?'<p>'+esc(source.description)+'</p>':''}</div></div>`;}
 function markup(posts){return `<section class="community-news" data-community-news aria-labelledby="community-news-heading"><header><div><span class="eyebrow">FROM OUR COMMUNITY SOURCES</span><h2 id="community-news-heading">News &amp; Announcements</h2></div>${admin()?'<div class="community-news-tools"><button type="button" data-news-sources>Sources</button><button type="button" data-post-news>Post news</button><a href="/admin/paste-publish/?type=News">Paste &amp; publish</a>'+(window.AuroSecurity.session?.isOwner?'<a href="/admin/email-stories/">Suggested stories</a>':'')+'</div>':''}</header>${posts.length?'<div class="posts-list community-news-list" id="community-news-list">'+newsRows(posts.slice(0,pageSize))+'</div>':'<p class="community-news-empty">No news or announcements published yet.'+(admin()?' Create a source, then post your first update.':'')+'</p>'}<div class="list-footer community-news-footer"><span data-news-pagination-status role="status">${posts.length?`Showing ${Math.min(pageSize,posts.length)} of ${posts.length} posts`:''}</span><div class="community-news-list-actions">${posts.length>pageSize?'<button type="button" class="show-more" data-previous-news aria-controls="community-news-list">Show Previous Posts</button>':''}<button type="button" class="show-more" data-open-unified-search data-search-start-filter="posts" aria-haspopup="dialog">Search Posts</button></div></div></section>`;}
 function bind(root,posts=[]){
  root.querySelector('[data-news-sources]')?.addEventListener('click',()=>openSources());
  root.querySelector('[data-post-news]')?.addEventListener('click',()=>openPost());
  const more=root.querySelector('[data-previous-news]');
  if(!more)return;
  const list=root.querySelector('#community-news-list'),status=root.querySelector('[data-news-pagination-status]');
  let shown=pageSize;
  more.onclick=()=>{
   if(shown>=posts.length)return;
   const next=posts.slice(shown,shown+pageSize),start=shown;
   list.insertAdjacentHTML('beforeend',newsRows(next));
   shown+=next.length;status.textContent=`Showing ${shown} of ${posts.length} posts`;
   more.hidden=shown>=posts.length;
   list.children[start]?.querySelector('.post-title')?.focus();
  };
 }
 function dialog(title){const node=document.createElement('dialog');node.className='community-news-dialog';node.setAttribute('aria-label',title);node.innerHTML='<header><h2>'+esc(title)+'</h2><button type="button" data-close>Close</button></header><div data-news-content><p role="status">Loading…</p></div>';document.body.append(node);node.querySelector('[data-close]').onclick=()=>node.close();node.addEventListener('close',()=>node.remove(),{once:true});node.showModal();return node;}
 async function openSources(onSaved){
  const node=dialog('News sources'),content=node.querySelector('[data-news-content]');let busy=false,sources;
  try{sources=(await window.AuroSecurity.request('/api/news-sources')).sources;if(!node.isConnected)return;}catch(error){content.textContent=error.message;return;}
  content.innerHTML='<p>Create a publisher identity for news. Its name and image appear instead of your personal profile.</p><label class="news-source-select">Edit a source<select data-source-edit><option value="">Create a new source</option>'+sources.map(source=>'<option value="'+esc(source.id)+'">'+esc(source.name)+'</option>').join('')+'</select></label><div data-source-form></div>';
  const selector=content.querySelector('[data-source-edit]'),slot=content.querySelector('[data-source-form]');
  function draw(source){if(source?.kind==='group'){slot.innerHTML=sourceMarkup(source)+'<p>This publishing identity uses the group’s name, description and picture.</p><a href="/groups/'+encodeURIComponent(source.groupId)+'/" data-external target="_blank" rel="noopener noreferrer">Edit the group</a>';return;}let pending=Promise.resolve(),uploadError='';slot.innerHTML=`<form class="local-form"><label>Source name<input name="name" maxlength="100" required value="${esc(source?.name||'')}" placeholder="e.g. Auroville Community Updates"></label><label>Source website or link (optional)<input type="url" name="website" maxlength="2000" value="${esc(source?.website||'')}" placeholder="https://…"></label><label>About this source (optional)<textarea name="description" rows="3" maxlength="2000">${esc(source?.description||'')}</textarea></label><div class="post-photo-upload-row"><label>Source profile image (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label><button type="button" data-paste-image>Paste image</button></div><input type="hidden" name="image" value="${esc(source?.image||'')}"><img class="news-source-preview" alt="Source profile preview" ${source?.image?'src="'+esc(source.image)+'"':'hidden'} width="72" height="72"><p data-upload-status role="status"></p><p data-save-status role="status"></p><div class="news-source-actions"><button type="button" data-cancel-source>Cancel</button><button type="submit" class="local-action">Save source</button></div></form>`;
   const form=slot.querySelector('form'),button=form.querySelector('[type=submit]'),status=form.querySelector('[data-save-status]'),uploadStatus=form.querySelector('[data-upload-status]');form.querySelector('[data-cancel-source]').onclick=()=>{if(!busy)node.close();};
   const upload=file=>{if(!file)return;uploadError='';uploadStatus.textContent='Uploading image…';button.disabled=true;pending=(async()=>{try{const blob=await window.AuroPostEditor.prepare(file),data=new FormData();data.set('photo',blob,'source.jpg');const result=await window.AuroSecurity.request('/api/content/photo',{method:'POST',form:data});form.elements.image.value=result.image;const reader=new FileReader();reader.onload=()=>{const image=form.querySelector('img');image.src=reader.result;image.hidden=false;};reader.readAsDataURL(blob);uploadStatus.textContent='Image ready.';}catch(error){uploadError=error.message;uploadStatus.textContent=uploadError;}finally{button.disabled=false;}})();return pending;};form.elements.photo.onchange=()=>upload(form.elements.photo.files[0]);window.AuroPostEditor.bindClipboard(form,upload,uploadStatus);
   form.addEventListener('input',()=>{if(!busy){button.disabled=false;button.textContent='Save source';button.classList.remove('is-saved');status.textContent='';}});
   form.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;button.disabled=true;selector.disabled=true;button.textContent='Saving…';status.textContent='';try{await pending;if(uploadError)throw Error(uploadError);const result=await window.AuroSecurity.request('/api/news-sources'+(source?'/'+source.id:''),{method:source?'PUT':'POST',data:{name:form.elements.name.value.trim(),website:form.elements.website.value.trim(),description:form.elements.description.value.trim(),image:form.elements.image.value,...(source?{version:source.version}:{})}});source=result.source;node.close();Promise.resolve().then(()=>onSaved?.(source)).catch(()=>{});window.dispatchEvent(new CustomEvent('auronet:sources-changed',{detail:{source}}));window.refreshManagedContent?.().catch(()=>{});}catch(error){status.textContent=error.message;button.textContent='Save source';button.disabled=false;}finally{busy=false;selector.disabled=false;}};
  }
  selector.onchange=()=>draw(sources.find(source=>source.id===selector.value));draw();node.addEventListener('cancel',event=>{if(busy)event.preventDefault();});node.querySelector('[data-close]').onclick=()=>{if(!busy)node.close();};
 }
 async function openPost(){
  const node=dialog('Post news'),content=node.querySelector('[data-news-content]');let sources,busy=false;
  try{sources=(await window.AuroSecurity.request('/api/news-sources')).sources;if(!node.isConnected)return;}catch(error){content.textContent=error.message;return;}
  content.innerHTML='<form class="local-form"><label>Publish as<select name="sourceId" required><option value="">Choose a news source</option></select></label><div class="news-source-actions"><button type="button" class="news-create-source" data-create-source>Create a source</button><button type="button" data-refresh-sources>Refresh sources</button></div><div data-source-preview></div><label>Headline<input name="title" maxlength="180" required></label><label>News<textarea name="body" rows="7" maxlength="20000" required></textarea></label>'+window.AuroPostEditor.fieldsMarkup({},false)+'<p class="news-publishing-note">Published above Community conversations under the source’s identity.</p><p role="status" data-publish-status></p><button type="submit" class="local-action">Publish news</button></form>';
  const form=content.querySelector('form'),select=form.elements.sourceId,preview=form.querySelector('[data-source-preview]'),button=form.querySelector('[type=submit]'),status=form.querySelector('[data-publish-status]'),media=window.AuroPostEditor.bindFields(form);
  function options(selected){select.innerHTML='<option value="">Choose a news source</option>'+sources.map(source=>'<option value="'+esc(source.id)+'">'+esc(source.name)+'</option>').join('');if(selected)select.value=selected;const source=sources.find(item=>item.id===select.value);preview.innerHTML=source?sourceMarkup(source):'';}
  async function refreshSources(){try{const result=await window.AuroSecurity.request('/api/news-sources');if(!node.isConnected)return;const selected=select.value;sources=result.sources;options(selected);status.textContent='';}catch(error){if(node.isConnected)status.textContent=error.message;}}
  const changed=()=>refreshSources();window.addEventListener('auronet:sources-changed',changed);node.addEventListener('close',()=>window.removeEventListener('auronet:sources-changed',changed),{once:true});form.querySelector('[data-refresh-sources]').onclick=refreshSources;select.addEventListener('focus',refreshSources);
  options();select.onchange=()=>options(select.value);form.querySelector('[data-create-source]').onclick=()=>openSources(source=>{sources=sources.filter(item=>item.id!==source.id);sources.push(source);options(source.id);});
  form.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;button.disabled=true;button.textContent='Publishing…';status.textContent='';try{const fields=await media.values(),result=await window.AuroSecurity.request('/api/admin/source-news',{method:'POST',data:{sourceId:select.value,title:form.elements.title.value.trim(),body:form.elements.body.value.trim(),...fields}});window.applyManagedPost(result.post);node.close();}catch(error){status.textContent=error.message;button.disabled=false;button.textContent='Publish news';}finally{busy=false;}};
  node.addEventListener('cancel',event=>{if(busy)event.preventDefault();});node.querySelector('[data-close]').onclick=()=>{if(!busy)node.close();};
 }
 window.AuroCommunityNews={markup,rundownMarkup,bindRundown,articleVisual,bind,sourceMarkup,openSources};
})();
