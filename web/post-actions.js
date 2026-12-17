(() => {
 const tones=['','🏻','🏼','🏽','🏾','🏿'],toneNames=['Default','Light','Medium-light','Medium','Medium-dark','Dark'];
 const choices=[['👍','Like',true],['❤️','Love'],['🙏','Thanks',true],['😊','Smile'],['🎉','Celebrate'],['🤔','Thoughtful'],['😠','Angry']];
 let preferredTone='',reactionOptions;
 async function loadReactionOptions(){if(reactionOptions)return reactionOptions;const response=await fetch('/assets/reaction-options.json',{credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error'});if(!response.ok)throw Error([401,403].includes(response.status)?'Please sign in again to load more reactions.':'More reactions could not load. Please try again.');reactionOptions=await response.json();return reactionOptions;}
 const marketURL='https://www.auronet2.com/buy-sell-donate/';
 const shareLink=post=>post.kind==='marketplace-page'?marketURL:post.kind==='marketplace'?marketURL+'?listing='+encodeURIComponent(post.id):'https://www.auronet2.com'+(post.kind==='event'?'/events/':post.kind==='external-news'?'/news/':'/posts/')+encodeURIComponent(post.id)+'/';
 const localLink=post=>{const url=new URL(shareLink(post));return (window.location?.origin||'https://www.auronet2.com')+url.pathname+url.search+url.hash;};
 const shareText=post=>post.kind==='marketplace'?[post.title,[post.listingKind,post.price].filter(Boolean).join(' · '),post.body,[post.location,post.condition].filter(Boolean).join(' · '),'Shared from Auronet2 Buy / Sell / Donate'].filter(Boolean).join('\n\n'):[post.title,[post.author,post.date].filter(Boolean).join(' · '),post.body,post.video,post.link,'Shared from Auronet2'].filter(Boolean).join('\n\n');
 function bindShare(post,button){
  if(!button)return;
  button.setAttribute('aria-haspopup','dialog');
  button.onclick=event=>{event?.preventDefault();event?.stopPropagation();openShare(post,button);};
 }
 const reactionPath=post=>post.kind==='chatroom'?'/api/chatroom/'+encodeURIComponent(post.id)+'/reactions'+(post.topic?'?topic='+encodeURIComponent(post.topic):''):post.kind==='comment'?'/api/posts/'+encodeURIComponent(post.postId)+'/comments/'+encodeURIComponent(post.id)+'/reactions':(post.kind==='external-news'?'/api/external-news/':'/api/posts/')+encodeURIComponent(post.id)+'/reactions';
 function markup(post){return `<section class="post-actions" aria-label="${post.kind==='chatroom'?'Message reactions':'Post reactions and sharing'}"><div><span class="post-actions-label">React</span><div class="post-reactions" role="group" aria-label="Choose your reaction"></div></div>${['comment','chatroom'].includes(post.kind)?'':'<button type="button" class="post-share-button">Share</button>'+(post.kind==='external-news'?'':'<button type="button" class="post-copy-link">Copy story link</button>')}<p class="post-reaction-status" role="status" aria-live="polite">Loading reactions…</p></section>`;}
 function openShare(post,opener){
  const listing=post.kind==='marketplace',market=post.kind==='marketplace-page',event=post.kind==='event',linkOnly=market||event||post.linkOnly===true;
  const subject=market?'Marketplace':event?'event':listing?'listing':'post',heading=event?'Share event announcement':market?'Share Marketplace':'Share this '+subject;
  const baseUrl=shareLink(post),title=event?'Event announcement: '+(post.title||'AuroNet2 event'):market?'AuroNet2 Marketplace':listing?'Auronet2 marketplace listing':'Auronet2 community post';
  const kind=listing?'listing':post.kind==='external-news'||market||event?null:'post';
  // A new card URL avoids reusing previously cached generic previews in messaging apps.
  const url=kind==='post'?baseUrl+'?card=1':baseUrl;
  const dialog=document.createElement('dialog');dialog.className='post-share-dialog';dialog.setAttribute('aria-labelledby','post-share-title');
  dialog.innerHTML='<header><h2 id="post-share-title">'+heading+'</h2><button type="button" data-close>Close</button></header>'+
   (linkOnly?'':'<div class="post-share-modes" role="group" aria-label="Share format"><button type="button" data-mode="link">Link</button><button type="button" data-mode="text">Text</button></div>')+
   (event?'<figure class="event-share-preview" data-event-card hidden><img alt="Event poster"><figcaption></figcaption></figure>':kind?'<div data-share-preview></div>':'')+'<p data-share-hint></p><label>Ready to share<textarea readonly rows="'+(linkOnly?'2':'6')+'" spellcheck="false"></textarea></label><div class="post-share-actions"><button type="button" data-share>Share</button><button type="button" data-copy>Copy link</button>'+(kind==='post'?'<a class="post-whatsapp-share" data-whatsapp-app data-button-handoff="Opening WhatsApp…" data-external>Open WhatsApp app</a>':'')+'<a class="post-whatsapp-share'+(kind==='post'?' post-whatsapp-browser':'')+'" data-whatsapp data-button-handoff="'+(kind==='post'?'Opening WhatsApp in browser…':'Opening WhatsApp…')+'" data-external target="_blank" rel="noopener noreferrer">'+(kind==='post'?'Use WhatsApp Web':'Share on WhatsApp')+'</a><a class="post-telegram-share" data-telegram-app data-button-handoff="Opening Telegram…" data-external>Open Telegram app</a><a class="post-telegram-share" data-telegram data-button-handoff="Opening Telegram share page…" data-external target="_blank" rel="noopener noreferrer">Telegram share page</a></div><p role="status" aria-live="polite"></p>';
  document.body.append(dialog);let mode='link',shareURL=url,activePreviewTitle=null,previewBinding;const field=dialog.querySelector('textarea'),message=dialog.querySelector('[role=status]'),copy=dialog.querySelector('[data-copy]'),native=dialog.querySelector('[data-share]'),whatsapp=dialog.querySelector('[data-whatsapp]'),whatsappApp=dialog.querySelector('[data-whatsapp-app]'),telegram=dialog.querySelector('[data-telegram]'),telegramApp=dialog.querySelector('[data-telegram-app]');
  const show=(button,state,label)=>window.AuroButtonFeedback?.show(button,state,label);let copying=false,sharing=false;
  const update=()=>{
   const link=mode==='link';
   const preview=dialog.querySelector('[data-share-preview]');if(preview)preview.hidden=!link;
   field.value=link?shareURL:shareText(post);
   const encoded=encodeURIComponent(event?title+String.fromCharCode(10)+field.value:field.value);
   if(whatsappApp)whatsappApp.href='whatsapp://send?text='+encoded;
   whatsapp.href='https://wa.me/?text='+encoded;whatsapp.setAttribute('aria-label','Share '+subject+' '+mode+' using '+(whatsappApp?'WhatsApp Web':'WhatsApp'));
   const telegramParams='url='+encodeURIComponent(link?shareURL:baseUrl)+'&text='+encodeURIComponent(event?title:link?'':field.value);
   telegramApp.href='tg://msg_url?'+telegramParams;telegramApp.setAttribute('aria-label','Share '+subject+' '+mode+' using the Telegram app');
   telegram.href='https://t.me/share/url?'+telegramParams;telegram.setAttribute('aria-label','Open the Telegram share page for this '+subject+' '+mode);
   dialog.querySelector('[data-share-hint]').textContent=event?'Anyone with the announcement link can see the event title and poster. The full event still uses AuroNet2’s normal access rules.':market?'An approved AuroNet2 account is required to browse Marketplace.':link?(listing?'An approved Auronet2 account is required to view this listing and its contact details.':'An approved Auronet2 account and access to this post are required to open the link.'):(listing?'Shares the title, price, description and location as text. Telegram also includes the member-only listing link.':'Shares the title and full message as text. Recipients can read it without an Auronet2 account. Telegram also includes the post link.');
   copy.textContent=link?'Copy link':'Copy text';dialog.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));message.textContent='';
  };
  if(!linkOnly)dialog.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;update();});
  async function copyReady(control){
   if(copying)return;
   const copyMode=mode,value=field.value;
   copying=true;show(control,'pending','Copying…');
   try{await navigator.clipboard.writeText(value);show(control,'success','Copied!');message.textContent=copyMode==='link'?'Link copied.':listing?'Listing text copied.':'Post text copied.';}
   catch{show(control,'error','Copy manually');field.focus();field.select?.();message.textContent='Select and copy the text above.';}
   finally{copying=false;}
  }
  copy.onclick=()=>copyReady(copy);
  native.onclick=async()=>{
   if(sharing)return;
   if(!navigator.share)return copyReady(native);
   sharing=true;show(native,'pending','Sharing…');
   try{await navigator.share(mode==='link'?{title:activePreviewTitle||title,url:shareURL}:{title:post.title||title,text:shareText(post)});show(native,'success','Shared!');message.textContent='Shared.';}
   catch(error){if(error.name==='AbortError'){window.AuroButtonFeedback?.clear(native);}else{show(native,'error','Use Copy');message.textContent='Sharing is unavailable here. Use '+(mode==='link'?'Copy link.':'Copy text.');}}
   finally{sharing=false;}
  };
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{previewBinding?.destroy();dialog.remove();if(opener?.isConnected)opener.focus();},{once:true});update();dialog.showModal();
  if(event&&window.AuroSecurity?.request){
   const buttons=dialog.querySelectorAll('[data-share], [data-copy], .post-share-actions a');
   const setPending=(pending)=>buttons.forEach(el=>{if(el.tagName==='A'){if(pending){el.removeAttribute('href');el.setAttribute('aria-disabled','true');}else el.removeAttribute('aria-disabled');}else el.disabled=pending;});
   setPending(true);field.value='Preparing event announcement…';
   Promise.resolve().then(()=>window.AuroSecurity.request('/api/event-share/'+encodeURIComponent(post.id))).then(card=>{
    if(!dialog.open)return;
    const parsed=new URL(card.url);
    if(parsed.origin!=='https://www.auronet2.com'||!parsed.pathname.startsWith('/share/event/'))throw Error('Unexpected share URL');
    shareURL=parsed.href;activePreviewTitle=title;setPending(false);update();
    const preview=dialog.querySelector('[data-event-card]');preview.querySelector('img').src=card.imageUrl;preview.querySelector('figcaption').textContent=title;preview.hidden=false;
   }).catch(()=>{if(dialog.open){setPending(false);update();message.textContent='The announcement card is unavailable. You can still share the event link.';}});
  }
  if(kind)previewBinding=window.AuroSharePreview?.bind(dialog.querySelector('[data-share-preview]'),{kind,id:post.id,privateUrl:url,enabled:()=>mode==='link',onLink(next){shareURL=next.url;activePreviewTitle=next.title;update();}});
 }
 function bindCopy(post,copy,root){if(!copy||!root)return;const status=root.querySelector('.post-reaction-status');if(copy)copy.onclick=async()=>{const url=localLink(post);let field=root.querySelector('.post-story-link');if(!field){field=document.createElement('input');field.className='post-story-link';field.readOnly=true;field.setAttribute('aria-label','Story link');root.append(field);}field.value=url;field.focus();field.select?.();status.textContent='Story link ready. Copy the selected address and paste it into another story.';try{await Promise.race([navigator.clipboard.writeText(url),new Promise((resolve,reject)=>setTimeout(()=>reject(Error('Clipboard unavailable')),1500))]);window.AuroButtonFeedback?.show(copy,'success','Copied!');status.textContent='Story link copied. Paste it into another story.';}catch{window.AuroButtonFeedback?.show(copy,'error','Copy manually');status.textContent='Copy the selected story link and paste it into another story.';}};}
 async function bind(post,root,initialState){
  if(!root)return;const isPost=!['external-news','comment','chatroom'].includes(post.kind);if(isPost&&!root.id)root.id='reactions';const share=root.querySelector('.post-share-button');bindShare(post,share);
  const group=root.querySelector('.post-reactions'),status=root.querySelector('.post-reaction-status');bindCopy(post,root.querySelector('.post-copy-link'),root);let state=initialState||{counts:{},mine:null},loaded=!!initialState,busy=false,confirmed=state,desired=state.mine,revision=0,dismiss=null,picker=null,opener=null;
  const variants=(base,hasTones)=>hasTones?tones.map(t=>base+t):[base];
  function closePicker(){if(picker){picker.remove();picker=null;}if(opener)opener.setAttribute('aria-expanded','false');if(dismiss){document.removeEventListener('pointerdown',dismiss);dismiss=null;}}
  function openPicker(base,label,button){if(picker&&opener===button){closePicker();return;}closePicker();opener=button;picker=document.createElement('div');picker.className='post-tone-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label',label+' skin tone');tones.forEach((tone,i)=>{const option=document.createElement('button'),emoji=base+tone;option.type='button';option.className='post-skin-tone';option.textContent=emoji;option.setAttribute('aria-label',label+': '+toneNames[i]+' skin tone');option.setAttribute('aria-pressed',String(state.mine===emoji));option.onclick=()=>{preferredTone=tone;send(state.mine===emoji?null:emoji);};picker.append(option);});if(variants(base,true).includes(state.mine)){const remove=document.createElement('button');remove.type='button';remove.className='post-remove-reaction';remove.textContent='Remove reaction';remove.onclick=()=>send(null);picker.append(remove);}group.append(picker);button.setAttribute('aria-expanded','true');picker.children[tones.indexOf(preferredTone)]?.focus();dismiss=event=>{if(!group.contains(event.target))closePicker();};document.addEventListener('pointerdown',dismiss);}
  function openMore(button){if(picker&&opener===button){closePicker();return;}closePicker();opener=button;picker=document.createElement('div');picker.className='post-tone-picker post-more-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Choose an emoji reaction');const current=picker;button.setAttribute('aria-expanded','true');group.append(picker);picker.textContent='Loading emojis…';dismiss=event=>{if(!group.contains(event.target))closePicker();};document.addEventListener('pointerdown',dismiss);
   loadReactionOptions().then(groups=>{if(picker!==current)return;picker.replaceChildren();const categories=document.createElement('div');categories.className='reaction-categories';const grid=document.createElement('div');grid.className='reaction-emoji-grid';
    function emojiButton(emoji,label,action){const b=document.createElement('button');b.type='button';b.textContent=emoji;b.setAttribute('aria-label',label);b.title=label;b.onclick=action;grid.append(b);}
    function show(name){grid.replaceChildren();for(const b of categories.children)b.setAttribute('aria-pressed',String(b.textContent===name));for(const [emoji,label,tones] of groups[name])emojiButton(emoji,label,()=>{if(tones){grid.replaceChildren();['','🏻','🏼','🏽','🏾','🏿'].forEach((tone,index)=>{const value=tone?emoji.replace(/\uFE0F/g,'')+tone:emoji;emojiButton(value,label+': '+toneNames[index],()=>{closePicker();send(state.mine===value?null:value);});});}else{closePicker();send(state.mine===emoji?null:emoji);}});}
    for(const name of Object.keys(groups)){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>show(name);categories.append(b);}picker.append(categories,grid);show('Popular');grid.querySelector('button')?.focus();
   }).catch(error=>{if(picker===current)picker.textContent=error.message;});
  }
  group.addEventListener('keydown',event=>{if(event.key==='Escape'&&picker){event.preventDefault();closePicker();opener?.focus();}});
  function draw(){
   closePicker();group.replaceChildren();for(const [base,label,hasTones] of choices){
    const values=variants(base,hasTones),selected=values.includes(state.mine),count=values.reduce((n,e)=>n+(Number(state.counts[e])||0),0),wrap=document.createElement('div');wrap.className='post-reaction-group';
    const button=document.createElement('button');button.type='button';button.className='post-reaction';button.disabled=!loaded;button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',`${label}: ${count}${selected?', your reaction':''}`);button.title=label;const symbol=document.createElement('span');symbol.className='post-reaction-symbol';symbol.setAttribute('aria-hidden','true');symbol.textContent=selected?state.mine:(hasTones?base+preferredTone:base);button.append(symbol);if(count>0){const badge=document.createElement('span');badge.className='post-reaction-count';badge.setAttribute('aria-hidden','true');badge.textContent=String(count);button.append(badge);}if(hasTones)button.setAttribute('aria-expanded','false');button.onclick=()=>hasTones?openPicker(base,label,button):send(selected?null:base);
    wrap.append(button);

    group.append(wrap);
   }

   const primary=new Set(choices.flatMap(([base,,tones])=>variants(base,tones)));for(const [emoji,count] of Object.entries(state.counts||{})){if(primary.has(emoji)||Number(count)<=0)continue;const b=document.createElement('button');b.type='button';b.className='post-reaction';b.disabled=!loaded;b.setAttribute('aria-label',emoji+': '+count);b.setAttribute('aria-pressed',String(state.mine===emoji));const symbol=document.createElement('span');symbol.className='post-reaction-symbol';symbol.textContent=emoji;const badge=document.createElement('span');badge.className='post-reaction-count';badge.textContent=String(count);b.append(symbol,badge);b.onclick=()=>send(state.mine===emoji?null:emoji);group.append(b);}
   const more=document.createElement('button');more.type='button';more.className='post-reaction post-reaction-more';more.textContent='＋';more.disabled=!loaded;more.setAttribute('aria-label','More emoji reactions');more.setAttribute('aria-expanded','false');more.onclick=()=>openMore(more);group.append(more);
  }
  function project(base,emoji){const counts={...base.counts};if(base.mine)counts[base.mine]=Math.max(0,(Number(counts[base.mine])||0)-1);if(emoji)counts[emoji]=(Number(counts[emoji])||0)+1;return{...base,counts,mine:emoji};}
  function paint(){draw();post.onReactions?.(state);if(isPost)window.updatePostActivity?.(post.id,{reactionCount:Object.values(state.counts||{}).reduce((n,count)=>n+Number(count||0),0)});}
  async function send(emoji){
   if(!loaded)return;desired=emoji;revision++;state=project(confirmed,desired);paint();status.textContent='Saving reaction…';if(busy)return;busy=true;
   try{while(root.isConnected){
    const sent=desired,version=revision;let saved=false;
    try{confirmed=await window.AuroSecurity.request(reactionPath(post),{method:'POST',data:{emoji:sent}});saved=true;post.onSavedReactions?.(confirmed);}
    catch(error){if(version===revision){desired=confirmed.mine;state=confirmed;if(root.isConnected){paint();status.textContent='Reaction could not be saved. '+error.message;}return false;}}
    if(!root.isConnected)return;state=project(confirmed,desired);paint();
    if(version===revision||saved&&desired===confirmed.mine){status.textContent=desired?'Reaction added.':'Reaction removed.';return true;}
   }}finally{busy=false;}
  }
  draw();
  if(initialState){
   status.textContent='';
   return next=>{
    if(!next||busy||JSON.stringify(confirmed)===JSON.stringify(next))return;
    state=confirmed=next;desired=next.mine;draw();
   };
  }
  try{const result=await window.AuroSecurity.request(reactionPath(post));if(!root.isConnected)return;state=result;confirmed=result;desired=result.mine;if(isPost)window.updatePostActivity?.(post.id,{reactionCount:Object.values(result.counts||{}).reduce((n,count)=>n+Number(count||0),0)});loaded=true;for(const [base,,hasTones] of choices)if(hasTones&&variants(base,true).includes(state.mine))preferredTone=state.mine.slice(base.length);status.textContent='';draw();if(isPost&&location.hash==='#reactions')root.scrollIntoView({block:'start'});}catch(error){if(root.isConnected)status.textContent=error.message;}
 }
 window.AuroPostActions={markup,bind,bindCopy,bindShare,localLink,shareLink,shareText,openShare};
})();
