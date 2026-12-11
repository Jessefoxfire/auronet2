(() => {
 const route='/api/chatroom',idPattern=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,topicPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const maxText=3000,limitLabel=maxText.toLocaleString('en-IN');
 const maxTopicTitle=160,siteOrigin='https://www.auronet2.com';
 const ptdcLink=siteOrigin+'/chatroom/?topic=ptdc-maze&card=1';
 const ptdcOriginalTitle='The PTDC Maze – How to keep track when prices are listed nowhere';
 const revisionFor=text=>{
  // This only distinguishes cached social cards; it is not an access token.
  let n=2166136261;
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);
  return (n>>>0).toString(16).padStart(8,'0');
 };
 const chatText=value=>value.trim().normalize('NFC');
 function paintTextLimit(field,count,value=field.value){
  const length=chatText(value).length,over=length>maxText;
  if(count){
   count.textContent=over?(length-maxText).toLocaleString('en-IN')+' over the '+limitLabel+'-character limit':length.toLocaleString('en-IN')+' / '+limitLabel+' characters';
   count.classList.toggle('is-over',over);
  }
  if(over)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');
  return over;
 }
 const formatMarker={'**':'strong','__':'u'};
 const inlineTokens=/https?:\/\/[^\s<>"“”‘’`]+|\*\*|__/gi;
 function linkAddress(raw){
  if(!/^https?:\/\/[^/]/i.test(raw)||/[\s\p{Cc}\\<>]/u.test(raw))return '';
  try{const url=new URL(raw);return url.hostname&&!url.username&&!url.password?url.href:'';}catch{return '';}
 }
 function endLink(raw){
  const balance={')':0,']':0,'}':0},closing={'(':')','[':']','{':'}'};
  for(const char of raw){if(char in closing)balance[closing[char]]++;else if(char in balance)balance[char]--;}
  let end=raw.length;
  for(;end>0;end--){
   const last=raw[end-1];
   if(/[.,!?;:'…]/u.test(last))continue;
   if(balance[last]<0){balance[last]++;continue;}
   break;
  }
  return raw.slice(0,end);
 }
 function renderChatText(container,value,offsets){
  let visible=0;
  if(offsets)offsets.length=0;
  const remember=(text,source,used,link=false)=>{
   if(offsets&&text)offsets.push({visible,source,length:text.length,used,link});
   visible+=text.length;
  };
  const appendText=(node,text,source,used)=>{
   remember(text,source,used);node.append(document.createTextNode(text));
  };
  function fill(node,text,used=[],base=0){
   let cursor=0,decorated=false;
   for(const token of text.matchAll(inlineTokens)){
    const at=token.index,part=token[0];if(at<cursor)continue;
    let stop,next,inner=null,display;
    if(formatMarker[part]){
     const close=text.indexOf(part,at+part.length);
     inner=text.slice(at+part.length,close);
     if(used.includes(part)||close<0||!inner.trim()||/^\s|\s$/u.test(inner))continue;
     next=document.createElement(formatMarker[part]);stop=close+part.length;
    }else{
     if(at>0&&!/[\s([{>"'“‘]/u.test(text[at-1]))continue;
     display=endLink(part);const href=linkAddress(display);if(!href)continue;
     next=document.createElement('a');next.href=href;next.target='_blank';next.rel='noopener noreferrer';next.textContent=display;
     stop=at+display.length;
    }
    if(at>cursor)appendText(node,text.slice(cursor,at),base+cursor,used);
    if(inner===null)remember(display,base+at,used,true);
    else fill(next,inner,[...used,part],base+at+part.length);
    node.append(next);cursor=stop;decorated=true;
   }
   if(decorated){if(cursor<text.length)appendText(node,text.slice(cursor),base+cursor,used);}
   else{node.textContent=text;remember(text,base,used);}
   return decorated;
  }
  container.replaceChildren();
  return fill(container,value||'');
 }
 function serializeChatEdit(editor){
  const runs=[],blocks=new Set(['DIV','P','LI','UL','OL','SECTION','BLOCKQUOTE']);
  const push=(text,bold=false,underline=false)=>{
   if(!text)return;
   text=text.replace(/\r\n?/g,'\n');
   const last=runs.at(-1);
   if(last&&last.bold===bold&&last.underline===underline)last.text+=text;
   else runs.push({text,bold,underline});
  };
  const newline=()=>{if(runs.length&&!runs.at(-1).text.endsWith('\n'))push('\n');};
  function walk(node,bold=false,underline=false){
   if(node.nodeType===3){push(node.textContent,bold,underline);return;}
   if(node.nodeType!==1)return;
   const tag=node.tagName;
   if(tag==='BR'){push('\n');return;}
   if(['SCRIPT','STYLE','TEMPLATE'].includes(tag))return;
   const weight=node.style?.fontWeight,line=node.style?.textDecorationLine||node.style?.textDecoration;
   const b=weight?/^(?:bold|bolder|[6-9]00)$/i.test(weight):bold||tag==='STRONG'||tag==='B';
   const u=line?/\bunderline\b/i.test(line):underline||tag==='U';
   if(blocks.has(tag))newline();
   for(const child of node.childNodes)walk(child,b,u);
   if(blocks.has(tag))newline();
  }
  for(const child of editor.childNodes)walk(child);
  return runs.map(({text,bold,underline})=>{
   if(!bold&&!underline)return text;
   return text.replace(/[^\n]+/g,line=>{
    const visible=line.trim();if(!visible)return line;
    const start=line.indexOf(visible),marks=(bold?'**':'')+(underline?'__':''),end=(underline?'__':'')+(bold?'**':'');
    return line.slice(0,start)+marks+visible+end+line.slice(start+visible.length);
   });
  }).join('');
 }
 const clock=new Intl.DateTimeFormat('en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 const query=(topic,message)=>{const params=new URLSearchParams();if(topicPattern.test(topic||''))params.set('topic',topic);if(idPattern.test(message||''))params.set('message',message);return params.size?'?'+params:'';};
 const messagePath=(id,topic)=>idPattern.test(id||'')?'/chatroom/'+query(topic,id):null;
 const messageMedia=(id,scope,url)=>idPattern.test(id||'')&&url===route+'/media/message/'+id+query(scope)?url:'';
 const coverPath=id=>topicPattern.test(id||'')?route+'/topics/'+id+'/banner':'';
 const coverMedia=(id,url)=>{
  const path=coverPath(id);if(!path||typeof url!=='string')return '';
  return url===path||(url.startsWith(path+'?v=')&&/^[a-zA-Z0-9_-]{1,80}$/.test(url.slice(path.length+3)))?url:'';
 };
 function setMedia(img,src,fallback,alternate='',onVisibility){
  if(!img)return;
  const fallbackToIcon=()=>{img.hidden=true;if(fallback)fallback.hidden=false;onVisibility?.(false);};
  if(!src){img.onload=img.onerror=null;img.removeAttribute('src');fallbackToIcon();return;}
  if(img.getAttribute('src')===src)return;
  img.onload=()=>{if(img.getAttribute('src')!==src)return;img.hidden=false;if(fallback)fallback.hidden=true;onVisibility?.(true);};
  img.onerror=()=>{if(img.getAttribute('src')!==src)return;if(alternate&&alternate!==src)setMedia(img,alternate,fallback,'',onVisibility);else fallbackToIcon();};
  fallbackToIcon();img.src=src;
 }
 const mediaData=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not preview this image.'));reader.readAsDataURL(blob);
 });
 const inputMedia=kind=>'<input type="file" data-'+kind+'-file accept="image/jpeg,image/png,image/webp" hidden>';
 const textEmojiMarkup=()=>window.AuroPostEditor?.emojiMarkup(true,true)||'';
 function bannerMarkup(){
  return '<figure class="chatroom-banner-photo"><svg class="chatroom-photo-grade" width="0" height="0" aria-hidden="true" focusable="false"><defs><filter id="chatroom-colour-grade" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues=".022 .294 .555 .792 1"/><feFuncG type="table" tableValues=".018 .279 .54 .781 1"/><feFuncB type="table" tableValues=".017 .271 .529 .775 1"/></feComponentTransfer><feColorMatrix type="saturate" values="1.1"/></filter></defs></svg><img src="/chatroom/community-photo-v1.jpg" width="1024" height="683" decoding="async" alt="Adults and children celebrating together outdoors with their hands raised"></figure>';
 }
 const aliasPattern=/^[a-z][a-z0-9-]{1,79}$/;
 const slug=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/^the\s+/,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 function matchTopic(name,topics,metadata){
  const original=[...metadata].filter(([,item])=>Array.isArray(item.aliases)&&item.aliases.includes(name));
  if(original.length)return original.length===1?original[0][0]:'';
  const exact=[...topics].filter(([id,title])=>id&&slug(title)===name);
  if(exact.length)return exact.length===1?exact[0][0]:'';
  const short=[...topics].filter(([id,title])=>id&&slug(title.split(/\s+[-–—]\s+|:\s+/)[0])===name);
  return short.length===1?short[0][0]:'';
 }
 const homeCards=new WeakMap();
 const ptdcThumbnail='/chatroom/ptdc-maze-thumbnail.svg';
 const invalidateSpotlight=()=>{const home=document.querySelector('[data-chatroom-spotlight]');if(home)homeCards.delete(home);};
 function homeSpotlight(root,show){
  if(!root)return;
  const approved=()=>['Admin','Moderator','User'].includes(window.AuroSecurity?.session?.role);
  root.hidden=!show||!approved();
  if(root.hidden){
   if(!approved()){homeCards.delete(root);setMedia(root.querySelector('[data-chatroom-spotlight-image]'),'',root.querySelector('[data-chatroom-spotlight-icon]'));}
   return;
  }
  let card=homeCards.get(root);
  if(!card){card={checkedAt:0,pending:false};homeCards.set(root,card);}
  if(card.pending||Date.now()-card.checkedAt<120000)return;
  card.pending=true;
  window.AuroSecurity.request('/api/chatroom/spotlight').then(({topic})=>{
   if(!root.isConnected||!approved()||homeCards.get(root)!==card)return;
   const id=topicPattern.test(topic?.id||'')?topic.id:'';
   root.querySelector('[data-chatroom-spotlight-label]').textContent=topic?.hot?'Hot Chatroom topic':'Chatroom';
   root.querySelector('[data-chatroom-spotlight-title]').textContent=String(topic?.title||'Community Chatroom');
   root.querySelector('[data-chatroom-spotlight-link]').href='/chatroom/'+query(id);
   const title=topic?.title,thumbnail=id&&typeof title==='string'&&(slug(title.split(/\s+[-–—]\s+|:\s+/)[0])==='ptdc-maze'||topic.aliases?.includes('ptdc-maze'))?ptdcThumbnail:'';
   setMedia(root.querySelector('[data-chatroom-spotlight-image]'),coverMedia(id,topic?.banner)||thumbnail,root.querySelector('[data-chatroom-spotlight-icon]'),thumbnail);
  }).catch(()=>{}).finally(()=>{card.pending=false;card.checkedAt=Date.now();if(!approved())root.hidden=true;});
 }
 const chatIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 2v-4a7.5 7.5 0 0 1 5-13h3.5a7.5 7.5 0 0 1 7.5 7.5Z"/><path d="M8 9h8M8 13h5"/></svg>';
 function markup(){
  return '<section class="chatroom" data-chatroom aria-label="Community chat"><div class="chatroom-topics"><h2>Topics</h2><button type="button" class="chatroom-create-topic" aria-expanded="false" aria-controls="chatroom-new-topic"><span aria-hidden="true">+</span> <span data-topic-action-label>Create Topic</span></button></div><div class="chatroom-topic-filters" data-chatroom-topic-filters role="group" aria-label="Filter chat by topic"></div><form class="chatroom-topic-form" id="chatroom-new-topic" hidden><div class="chatroom-topic-modes" role="group" aria-label="Topic action" data-topic-modes hidden><button type="button" data-topic-new>Create new topic</button><button type="button" data-topic-edit>Edit selected title</button></div><label for="chatroom-topic-title">Topic name</label><input id="chatroom-topic-title" name="title" autocomplete="off" aria-describedby="chatroom-topic-count" required placeholder="What would you like to discuss?"><span class="chatroom-count" id="chatroom-topic-count" data-topic-count></span><small class="chatroom-count" data-ptdc-share-note hidden>This headline is also used in the public share preview.</small><div><button type="submit" class="local-action">Create</button><button type="button" data-cancel-topic>Cancel</button></div></form><p class="chatroom-topic-status" data-topic-status role="status"></p><section class="chatroom-thread" aria-labelledby="chatroom-active-topic"><header class="chatroom-thread-header" data-topic-header><img data-topic-cover alt="" decoding="async" hidden><span class="chatroom-thread-icon">'+chatIcon+'</span><h2 id="chatroom-active-topic">General</h2><button type="button" class="chatroom-refresh">Refresh chat</button></header><div class="chatroom-topic-media" data-chatroom-topic-media hidden><div class="chatroom-topic-cover-controls" data-cover-controls hidden>'+inputMedia('cover')+'<button type="button" class="chatroom-media-button" data-cover-pick>Add banner</button><div class="chatroom-media-preview" data-cover-preview hidden><img alt="New banner preview" decoding="async"><button type="button" class="chatroom-media-button" data-cover-save>Save banner</button><button type="button" class="chatroom-media-button" data-cover-cancel>Cancel</button></div><p data-cover-status role="status" hidden></p></div></div><div class="chatroom-history-format" data-chat-history-format hidden></div><div class="chatroom-log-shell"><ol class="chatroom-messages" aria-label="Recent chat messages" aria-live="polite" aria-relevant="additions" role="log" tabindex="0"></ol><div class="chatroom-empty" data-chatroom-empty hidden><span class="chatroom-empty-icon">'+chatIcon+'</span><strong>No messages in this topic yet.</strong><button type="button" data-chatroom-start>Start the conversation</button></div></div><p class="chatroom-status" role="status">Loading chat…</p><form class="chatroom-compose"><label for="chatroom-text">Message the room</label><div class="chatroom-format" data-chat-format></div><textarea id="chatroom-text" name="text" rows="2" aria-describedby="chatroom-compose-count" placeholder="Write a message…"></textarea><div class="chatroom-format-feedback" data-chat-format-feedback></div>'+inputMedia('chat-photo')+'<div class="chatroom-media-preview" data-chat-photo-preview hidden><img alt="Attached image preview" decoding="async"><button type="button" class="chatroom-media-button" data-chat-photo-remove>Remove photo</button></div><div class="chatroom-action"><button type="submit" class="local-action chatroom-send">Send</button>'+textEmojiMarkup()+'<button type="button" class="chatroom-media-button" data-chat-photo-pick><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-4 4 3 4-5 5 5"/></svg>Add photo</button><span id="chatroom-compose-count" class="chatroom-count" data-chatroom-count></span></div></form></section></section>';
 }
 function bind(root){
  if(!root||root.dataset.chatroomBound)return;
  root.dataset.chatroomBound='true';
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const list=root.querySelector('.chatroom-messages'),status=root.querySelector('.chatroom-status'),form=root.querySelector('.chatroom-compose')||root.querySelector('form'),field=form.querySelector('textarea')||root.querySelector('textarea'),send=form.querySelector('button[type="submit"]'),refreshButton=root.querySelector('.chatroom-refresh');
  const filters=root.querySelector('[data-chatroom-topic-filters]'),topicTitle=root.querySelector('#chatroom-active-topic'),empty=root.querySelector('[data-chatroom-empty]'),startChat=root.querySelector('[data-chatroom-start]'),create=root.querySelector('.chatroom-create-topic'),topicForm=root.querySelector('.chatroom-topic-form');
  const opening=window.location?new URLSearchParams(window.location.search):null;
  let topic=opening?.get('topic')||'',target=opening?.get('message')||'';
  let alias=!topicPattern.test(topic)&&aliasPattern.test(topic)?topic:'';
  if(!topicPattern.test(topic))topic='';if(!idPattern.test(target))target='';
  let current=[],loaded=false,loading=false,sending=false,creating=false,version=0,poll=0,topicRequest=0,pollFailed=false,stopped=false,ticks=0,sharedOpened=false,filterSignature='',actionMessage='';
  let editAction=null,shareAction=null,savedEdit=0;
  let paintTopicEditor=()=>{},resetTopicEditor=()=>{};
  const rows=new Map(),drafts=new Map(),filterButtons=new Map();
  let topics=new Map([['','General']]),topicMeta=new Map();
  const photos=new Map();
  const photoFile=root.querySelector('[data-chat-photo-file]'),photoPick=root.querySelector('[data-chat-photo-pick]'),photoPreview=root.querySelector('[data-chat-photo-preview]'),photoRemove=root.querySelector('[data-chat-photo-remove]');
  const topicHeader=root.querySelector('[data-topic-header]'),topicMedia=root.querySelector('[data-chatroom-topic-media]'),cover=root.querySelector('[data-topic-cover]'),coverControls=root.querySelector('[data-cover-controls]'),coverFile=root.querySelector('[data-cover-file]'),coverPick=root.querySelector('[data-cover-pick]'),coverPreview=root.querySelector('[data-cover-preview]'),coverSave=root.querySelector('[data-cover-save]'),coverCancel=root.querySelector('[data-cover-cancel]'),coverStatus=root.querySelector('[data-cover-status]');
  let coverDraft=null,coverBusy=false,coverSequence=0;
  const active=()=>root.isConnected&&(!window.location||/^\/chatroom\/?$/.test(window.location.pathname));
  const make=(tag,text,css)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(css)el.className=css;return el;};
  const button=(label,css)=>{const el=make('button',label,css);el.type='button';return el;};
  const say=text=>{if(status.textContent!==text)status.textContent=text;};
  const pathFor=(id,action='',scope=topic)=>route+'/'+id+action+query(scope);
  const setPreview=(element,photo)=>{
   if(!element)return;
   element.hidden=!photo;const img=element.querySelector('img');
   if(photo)img.src=photo.src;else img.removeAttribute('src');
  };
  async function prepare(file){
   const {blob}=await window.AuroMarketplace.preparePhoto(file);
   return {blob,src:await mediaData(blob)};
  }
  const historyFormat=root.querySelector('[data-chat-history-format]');
  wireHistoryFormatting(historyFormat);
  const count=form.querySelector('[data-chatroom-count]'),paintFormat=wireFormatting(form.querySelector('[data-chat-format]'),field,form.querySelector('[data-chat-format-feedback]'));
  const paintPhoto=()=>{
   const draft=photos.get(topic);
   setPreview(photoPreview,!stopped&&draft?.photo);
   if(photoPick){photoPick.disabled=stopped||sending||!!draft?.pending;photoPick.lastChild.textContent=draft?.photo?'Change photo':'Add photo';}
   if(photoRemove)photoRemove.disabled=stopped||sending;
   paintFormat();
   const tooLong=paintTextLimit(field,count);
   send.disabled=stopped||sending||creating||!!draft?.pending||tooLong;
  };
  field.oninput=paintPhoto;paintPhoto();
  if(photoFile&&photoPick&&photoRemove){
   photoPick.onclick=()=>photoFile.click();
   photoRemove.onclick=()=>{photos.delete(topic);paintPhoto();photoPick.focus();};
   photoFile.onchange=async()=>{
    const file=photoFile.files[0];photoFile.value='';if(!file||stopped||sending)return;
    const scope=topic,entry={pending:true,photo:photos.get(scope)?.photo};
    photos.set(scope,entry);paintPhoto();say('Preparing photo…');
    try{const photo=await prepare(file);if(photos.get(scope)===entry)entry.photo=photo;}
    catch(error){if(active()&&topic===scope&&photos.get(scope)===entry)say(error.message||'Could not prepare this photo.');}
    finally{
     entry.pending=false;
     if(photos.get(scope)===entry&&active()&&topic===scope){
      paintPhoto();if(status.textContent==='Preparing photo…')say(entry.photo?'Photo ready to send.':'');
     }
    }
   };
  }
  const sayCover=text=>{if(coverStatus){coverStatus.hidden=!text;coverStatus.textContent=text;}};
  const paintCover=()=>{
   if(!topicMedia)return;
   const meta=topicMeta.get(topic),canEdit=!stopped&&meta?.canEditBanner===true,src=stopped?'':coverMedia(topic,meta?.banner);
   topicMedia.hidden=!canEdit;coverControls.hidden=!canEdit;
   setMedia(cover,src,null,'',visible=>topicHeader?.classList.toggle('has-topic-cover',visible));
   setPreview(coverPreview,canEdit&&coverDraft?.scope===topic&&coverDraft.photo);
   coverPick.textContent=src?'Change banner':'Add banner';coverPick.disabled=coverBusy;
   coverSave.disabled=coverCancel.disabled=coverBusy;
  };
  if(coverFile&&coverSave&&coverCancel){
   coverPick.onclick=()=>coverFile.click();
   coverCancel.onclick=()=>{coverDraft=null;sayCover('');paintCover();coverPick.focus();};
   coverFile.onchange=async()=>{
    const file=coverFile.files[0];coverFile.value='';if(!file||coverBusy||stopped||!topicMeta.get(topic)?.canEditBanner)return;
    const scope=topic,serial=++coverSequence;coverBusy=true;paintCover();sayCover('Preparing banner…');
    try{const photo=await prepare(file);if(active()&&topic===scope&&serial===coverSequence){coverDraft={scope,photo};sayCover('Preview: save to update the banner for this topic.');}}
    catch(error){if(active()&&topic===scope&&serial===coverSequence)sayCover(error.message||'Could not prepare this banner.');}
    finally{if(serial===coverSequence){coverBusy=false;if(active())paintCover();}}
   };
   coverSave.onclick=async()=>{
    if(coverBusy||stopped||!coverDraft||coverDraft.scope!==topic||!topicMeta.get(topic)?.canEditBanner)return;
    const scope=topic,draft=coverDraft,serial=++coverSequence,form=new FormData();
    form.append('photo',draft.photo.blob,'topic-banner.jpg');coverBusy=true;paintCover();sayCover('Saving banner…');
    try{
     const {topic:updated}=await request(coverPath(scope),{method:'PUT',form});
     invalidateSpotlight();
     if(active()&&topic===scope&&serial===coverSequence){
      if(updated?.id===scope&&coverMedia(scope,updated.banner)){topicRequest++;topicMeta.set(scope,updated);}
      coverDraft=null;sayCover('Banner saved.');
     }
     if(active())await refreshTopics();
    }catch(error){if(active()&&topic===scope&&serial===coverSequence)sayCover(error.message||'Could not save this banner.');}
    finally{if(serial===coverSequence){coverBusy=false;if(active())paintCover();}}
   };
  }
  window.AuroPostEditor?.bindEmoji(form,field);
  if(startChat)startChat.onclick=()=>field.focus();
  function paintTopicFilters(){
   const choices=new Map(topics);
   if(topic&&!choices.has(topic))choices.set(topic,'Unavailable topic');
   const title=alias?'Opening topic…':choices.get(topic)||'General';
   if(topicTitle&&topicTitle.textContent!==title)topicTitle.textContent=title;
   paintCover();
   paintTopicEditor();
   if(!filters)return;
   const signature=JSON.stringify([...choices]);
   if(signature!==filterSignature){
    const focused=[...filterButtons].find(([,node])=>node===document.activeElement)?.[0];
    filterSignature=signature;filterButtons.clear();
    for(const [id,label] of choices){
     const chip=button(label,'chatroom-topic-filter');chip.dataset.chatroomTopic=id;chip.title=label;
     chip.onclick=()=>writeTopic(id);filterButtons.set(id,chip);
    }
    filters.replaceChildren(...filterButtons.values());
    if(focused!==undefined)filterButtons.get(focused)?.focus({preventScroll:true});
   }
   for(const [id,chip] of filterButtons){chip.setAttribute('aria-pressed',String(!alias&&id===topic));chip.disabled=stopped||sending||creating;}
  }
  paintTopicFilters();

  function updateLocal(message){
   if(!idPattern.test(message?.id))return;
   version++;
   paint(current.map(item=>item.id===message.id?message:item));
  }
  function readPostedSelection(){
   const selection=document.getSelection?.();
   if(!selection||selection.isCollapsed||selection.rangeCount!==1)return null;
   const range=selection.getRangeAt(0);
   const record=[...rows.values()].find(r=>!r.editor&&r.body.contains(range.startContainer)&&r.body.contains(range.endContainer));
   if(!record)return null;
   try{
    const prefix=document.createRange();prefix.selectNodeContents(record.body);
    prefix.setEnd(range.startContainer,range.startOffset);
    const from=prefix.toString().length,length=range.toString().length;
    return length?{record,from,to:from+length,original:record.item.text}:null;
   }catch{return null;}
  }
  function restorePostedSelection(body,from,to){
   try{
    const selection=document.getSelection?.(),walker=document.createTreeWalker?.(body,4); // NodeFilter.SHOW_TEXT
    if(!selection||!walker)return;
    let position=0,startNode,endNode,startOffset,endOffset,node;
    while((node=walker.nextNode())){
     const length=node.data.length;
     if(!startNode&&from<position+length){startNode=node;startOffset=from-position;}
     if(to<=position+length){endNode=node;endOffset=to-position;break;}
     position+=length;
    }
    if(!startNode||!endNode)return;
    const range=document.createRange();range.setStart(startNode,startOffset);range.setEnd(endNode,endOffset);
    selection.removeAllRanges();selection.addRange(range);
   }catch{/* Selection can disappear when switching topics. */}
  }
  function applySelectedFormat(selection,mark,show){
   if(!selection)return false;
   const {record,from,to,original}=selection;
   if(!record.item.mine){show('You can only format your own messages.');return true;}
   if(stopped||record.editor||!record.row.isConnected||record.item.text!==original){
    show('Select the text in the message again.');return true;
   }
   if(record.formatting){show('Still applying formatting.');return true;}
   // Offsets refer to displayed characters, not the hidden formatting markers.
   const replacements=[];
   for(const span of record.offsets){
    const begin=Math.max(from,span.visible),end=Math.min(to,span.visible+span.length);
    if(end<=begin)continue;
    const start=span.source+(span.link?0:begin-span.visible),stop=span.source+(span.link?span.length:end-span.visible);
    if(span.used.includes(mark))continue;
    const selectionText=original.slice(start,stop),trimmed=selectionText.trim();
    if(!trimmed)continue;
    const trimmedStart=start+selectionText.indexOf(trimmed);
    replacements.push({start:trimmedStart,stop:trimmedStart+trimmed.length,insert:mark+trimmed+mark});
   }
   const label=mark==='**'?'Bold':'Underline';
   if(!replacements.length){show(mark==='**'?'That text is already bold.':'That text is already underlined.');return true;}
   let draft=original;
   for(const part of [...replacements].reverse())draft=draft.slice(0,part.start)+part.insert+draft.slice(part.stop);
   if(chatText(draft).length>maxText){show('This message is too close to the length limit to add formatting.');return true;}
   const {id,editedAt}=record.item,scope=topic;
   record.formatting=true;paintActionMessages();
   show('Applying formatting…');
   return (async()=>{
    const current=()=>active()&&topic===scope&&rows.get(id)===record;
    try{
     const {message}=await request(pathFor(id,'',scope),{method:'PUT',data:{text:draft,editedAt:editedAt||0}});
     if(!current())return;
     const prior=readPostedSelection(),same=prior?.record===record&&prior.from===from&&prior.to===to;
     updateLocal(message);
     if(same)restorePostedSelection(record.body,from,to);
     show(label+' applied.');
    }catch(error){if(current())show(error.message||'Could not apply formatting.');}
    finally{record.formatting=false;paintActionMessages();}
   })();
  }
  function findFormatTarget(){
   for(const record of rows.values())if(record.captureInlineSelection?.())return {inline:record};
   return readPostedSelection();
  }
  function bindStyleButton(control,mark,requiresPosted,fallback,show){
   let pressedSelection=null;
   control.onpointerdown=event=>{pressedSelection=requiresPosted?findFormatTarget():null;event.preventDefault();};
   control.onpointercancel=()=>{pressedSelection=null;};
   control.onmousedown=event=>{pressedSelection=(requiresPosted?findFormatTarget():null)||pressedSelection;event.preventDefault();};
   control.onclick=event=>{
    const picked=requiresPosted?(findFormatTarget()||(event?.detail?pressedSelection:null)):null;
    pressedSelection=null;
    if(picked?.inline)return picked.inline.styleInline?.(mark==='**'?'bold':'underline');
    return applySelectedFormat(picked,mark,show)||fallback();
   };
  }
  function chooseActionMessage(record){
   if(!record||rows.get(record.item.id)!==record)return;
   actionMessage=record.item.id;paintActionMessages();
  }
  function paintActionMessages(){
   if(!rows.has(actionMessage))actionMessage='';
   for(const record of rows.values())record.row.classList.toggle('chatroom-action-target',rows.size>1&&record.item.id===actionMessage);
   if(editAction){
    const editing=[...rows.values()].find(record=>record.editor),saved=!editing&&!!savedEdit;
    editAction.textContent=editing?'Save':saved?'Saved!':'Edit';
    editAction.setAttribute('aria-label',editing?'Save message changes':saved?'Saved! Edit selected message':'Edit selected message');
    editAction.classList.toggle('is-saving-message',!!editing);
    editAction.classList.toggle('is-saved-message',saved);
    editAction.disabled=stopped||(editing?!!editing.saveDisabled:[...rows.values()].some(record=>record.formatting));
   }
   if(shareAction)shareAction.hidden=stopped||(!topic&&!rows.size);
  }
  list.onkeydown=event=>{
   if(!['ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
   const candidates=[...rows.values()];
   if(event.target!==list&&!candidates.some(r=>r.row===event.target))return;
   const index=event.target===list?candidates.findIndex(r=>r.item.id===actionMessage):candidates.findIndex(r=>r.row===event.target);
   if(!candidates.length)return;
   const next=candidates[Math.max(0,Math.min(candidates.length-1,index+(event.key==='ArrowUp'?-1:1)))];
   event.preventDefault();chooseActionMessage(next);next.row.focus({preventScroll:true});next.row.scrollIntoView({block:'nearest'});
  };
  function bindMessageAction(control,eligible,missing,run,show){
   let pressed=null;
   const capture=event=>{pressed=readPostedSelection()?.record||pressed;event.preventDefault();};
   control.onpointerdown=event=>{pressed=null;capture(event);};
   control.onmousedown=capture;
   control.onpointercancel=()=>{pressed=null;};
   control.onclick=event=>{
    if(stopped||control.disabled||control.hidden)return;
    const selected=readPostedSelection()?.record||(event?.detail?pressed:null)||rows.get(actionMessage);
    pressed=null;
    const candidates=[...rows.values()].filter(eligible);
    const record=selected?(candidates.includes(selected)?selected:null):(candidates.length===1?candidates[0]:null);
    if(!record){show(missing);return;}
    chooseActionMessage(record);show('');return run(record);
   };
  }
  function wireHistoryFormatting(host){
   if(!host)return;
   const controls=make('div',undefined,'chatroom-format-tools'),bold=button('Bold','chatroom-format-button chatroom-format-bold'),underline=button('Underline','chatroom-format-button chatroom-format-underline'),status=make('span',undefined,'chatroom-format-status');
   controls.setAttribute('role','group');controls.setAttribute('aria-label','Format selected text in your sent message');
   status.setAttribute('role','status');status.hidden=true;
   const show=value=>{status.textContent=value;status.hidden=!value;};
   for(const [control,mark] of [[bold,'**'],[underline,'__']])bindStyleButton(control,mark,true,()=>show('Select text in one of your sent messages first.'),show);
   editAction=button('Edit','chatroom-format-button chatroom-message-toolbar-action');
   editAction.setAttribute('aria-label','Edit selected message');
   bindMessageAction(editAction,record=>record.item.mine&&!!record.item.text,'Select one of your messages to edit it.',record=>edit(record,editAction),show);
   const openEdit=editAction.onclick;
   editAction.onclick=event=>{
    if(stopped||editAction.disabled)return;
    const editing=[...rows.values()].find(record=>record.editor);
    if(editing)return editing.saveInline?.();
    return openEdit(event);
   };
   controls.append(bold,underline,editAction);host.append(controls,status);
  }
  function wireFormatting(host,text,feedback){
   if(!host)return ()=>{};
   const controls=make('div',undefined,'chatroom-format-tools'),bold=button('Bold','chatroom-format-button'),underline=button('Underline','chatroom-format-button'),link=button('Add link','chatroom-format-button'),status=make('span',undefined,'chatroom-format-status');
   const preview=make('div',undefined,'chatroom-format-preview'),content=make('div');
   const noSelection='Select the text you want to format first.';
   controls.setAttribute('role','group');controls.setAttribute('aria-label','Message formatting');
   bold.classList.add('chatroom-format-bold');underline.classList.add('chatroom-format-underline');
   link.setAttribute('aria-haspopup','dialog');status.setAttribute('role','status');status.hidden=true;
   preview.append(make('strong','Message preview'),content);controls.append(bold,underline,link);host.append(controls);(feedback||host).append(status,preview);
   const show=value=>{status.hidden=!value;status.textContent=value;};
   const paint=()=>{
    const hasFormat=renderChatText(content,text.value);
    preview.hidden=!hasFormat;
    for(const control of [bold,underline,link])control.disabled=stopped;
   };
   const range=()=>[text.selectionStart??text.value.length,text.selectionEnd??text.value.length];
   const commit=(start,end,insert,from,to)=>{
    text.setRangeText(insert,start,end,'end');
    text.focus();text.setSelectionRange(from,to);
    text.dispatchEvent(new Event('input',{bubbles:true}));show('');
   };
   const style=mark=>{
    if(stopped)return;
    let [start,end]=range();
    const value=text.value,trimmed=value.slice(start,end).trim();
    if(!trimmed){show(noSelection);text.focus();return;}
    start+=value.slice(start,end).indexOf(trimmed);end=start+trimmed.length;
    if(value.slice(start-2,start)===mark&&value.slice(end,end+2)===mark)commit(start-2,end+2,trimmed,start-2,end-2);
    else commit(start,end,mark+trimmed+mark,start+2,end+2);
   };
   for(const [control,mark] of [[bold,'**'],[underline,'__']])bindStyleButton(control,mark,text===field,()=>style(mark),show);
   link.onmousedown=event=>event.preventDefault();
   link.onclick=()=>{
    const [start,end]=range(),scope=topic,draft=text.value;
    askChatLink(link,text,draft.slice(start,end),href=>{
     if(!active()||stopped||!text.isConnected||scope!==topic||draft!==text.value)return false;
     const before=draft.slice(0,start),after=draft.slice(end),prefix=before&&!/\s$/u.test(before)?' ':'',suffix=after&&!/^\s/u.test(after)?' ':'';
     const insertion=prefix+href+suffix,caret=start+insertion.length;
     commit(start,end,insertion,caret,caret);return true;
    });
   };
   if(text===field){
    shareAction=button('Share','chatroom-format-button chatroom-message-toolbar-action');
    shareAction.setAttribute('aria-label','Share chat');shareAction.setAttribute('aria-haspopup','dialog');shareAction.hidden=true;
    bindMessageAction(shareAction,()=>true,'Select a message to share it.',record=>showShare(record.item,topic,shareAction),show);
    const shareMessage=shareAction.onclick;
    shareAction.onclick=event=>{
     if(stopped||shareAction.hidden||shareAction.disabled)return;
     const selected=readPostedSelection()?.record||rows.get(actionMessage)||(rows.size===1?[...rows.values()][0]:null);
     if(topic&&(isPtdcTopic(topic)||!rows.size))return showShare(selected?.item,topic,shareAction);
     return shareMessage(event);
    };
    controls.append(shareAction);
   }
   paint();return paint;
  }
  function askChatLink(opener,field,selected,insert){
   if(stopped||document.querySelector('.chatroom-link-dialog'))return;
   const dialog=make('dialog',undefined,'post-share-dialog chatroom-link-dialog'),head=make('header'),close=button('Cancel'),linkForm=make('form'),label=make('label','Web address'),value=make('input'),add=button('Insert link','chatroom-format-button'),feedback=make('p',undefined,'chatroom-format-status');
   dialog.setAttribute('aria-label','Add link');feedback.setAttribute('role','status');
   value.type='text';value.inputMode='url';value.autocomplete='url';value.placeholder='https://example.com';value.required=true;add.type='submit';
   label.append(value);head.append(make('h2','Add link'));linkForm.append(label,feedback,add,close);dialog.append(head,linkForm);
   if(linkAddress(selected.trim()))value.value=selected.trim();
   close.onclick=()=>dialog.close();
   let inserting=false;
   dialog.addEventListener('close',()=>{dialog.remove();if(!inserting&&opener.isConnected)opener.focus();},{once:true});
   linkForm.onsubmit=event=>{
    event.preventDefault();
    const raw=value.value.trim(),candidate=/^(?:[\w-]+\.)+[^/\s]+/u.test(raw)?'https://'+raw:raw,href=linkAddress(candidate);
    if(!href){feedback.textContent='Enter a web address starting with https:// or http://.';value.focus();return;}
    inserting=true;dialog.close();if(field.isConnected)insert(href);
   };
   document.body.append(dialog);dialog.showModal();value.focus();
  }
  const isPtdcTopic=scope=>!!scope&&matchTopic('ptdc-maze',topics,topicMeta)===scope;
  function showShare(item,scope,opener){
   const path=item?messagePath(item.id,scope):scope?'/chatroom/'+query(scope):null;
   if(!path||document.querySelector('.chatroom-share-dialog'))return;
   const ptdcTitle=isPtdcTopic(scope)?topics.get(scope):'';
   const approved=ptdcTitle?{url:ptdcLink+(ptdcTitle===ptdcOriginalTitle?'':'&v='+revisionFor(ptdcTitle)),title:ptdcTitle,imageUrl:siteOrigin+'/share/ptdc-maze/banner-v1.jpg'}:null;
   const privateUrl=siteOrigin+path+(approved?'&card=0':''),subject=approved?'Share The PTDC Maze':item?'Share chat message':'Share topic';
   let selectedLink=approved?.url||privateUrl,cardBinding=null;
   const dialog=make('dialog',undefined,'post-share-dialog chatroom-share-dialog');
   dialog.setAttribute('aria-label',subject);
   const head=make('header'),close=button('Close'),label=make('label'),linkCaption=make('span',approved?'Link with preview':'Member-only link'),value=make('input'),actions=make('div',undefined,'post-share-actions'),copy=button('Copy link'),share=button('Share'),feedback=make('p');
   feedback.setAttribute('role','status');value.value=selectedLink;value.readOnly=true;value.type='url';
   head.append(make('h2',subject),close);label.append(linkCaption,value);actions.append(copy,share);
   const note=make('p',approved?'Share the topic with its headline and image. Only members can read the discussion.':'Only approved AuroNet2 members can open the discussion. Your message text is not included in the link.');
   dialog.append(head,note,label,actions,feedback);
   close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{cardBinding?.destroy();dialog.remove();if(opener.isConnected)opener.focus();},{once:true});
   const show=(control,state,label)=>window.AuroButtonFeedback?.show(control,state,label);
   let busyShare=false;
   async function copyTopic(control){
    if(busyShare)return;
    busyShare=true;show(control,'pending','Copying…');
    try{await navigator.clipboard.writeText(selectedLink);show(control,'success','Copied!');feedback.textContent='Link copied.';}
    catch{show(control,'error','Copy manually');value.focus();value.select();feedback.textContent='Copy the selected link.';}
    finally{busyShare=false;}
   }
   copy.onclick=()=>copyTopic(copy);
   share.onclick=async()=>{
    if(busyShare)return;
    if(!navigator.share)return copyTopic(share);
    busyShare=true;show(share,'pending','Sharing…');
    try{await navigator.share({url:selectedLink});show(share,'success','Shared!');feedback.textContent='Link shared.';}
    catch(error){if(error.name==='AbortError')window.AuroButtonFeedback?.clear(share);else{show(share,'error','Use Copy link');feedback.textContent='Use Copy link to share the link.';}}
    finally{busyShare=false;}
   };
   document.body.append(dialog);dialog.showModal();copy.focus();
   if(scope&&window.AuroSharePreview?.bind){
    const card=make('div');dialog.insertBefore(card,label);
    cardBinding=window.AuroSharePreview.bind(card,{kind:'topic',id:scope,privateUrl,approved,enabled:()=>active()&&!stopped&&dialog.isConnected&&scope===topic,onLink({url,publicPreview}){
     if(!dialog.isConnected)return;
     selectedLink=url;value.value=url;linkCaption.textContent=publicPreview?'Link with preview':'Member-only link';
    }});
   }
  }
  function edit(record,opener){
   if(record.editor||record.formatting||!record.item.mine)return;
   const original=record.item,scope=topic,text=record.body,editor=make('form',undefined,'chatroom-edit'),toolbar=make('div',undefined,'chatroom-format-tools chatroom-inline-tools'),controls=make('div',undefined,'chatroom-action');
   const bold=button('Bold','chatroom-format-button chatroom-format-bold'),underline=button('Underline','chatroom-format-button chatroom-format-underline'),link=button('Add link','chatroom-format-button'),cancel=button('Cancel','chatroom-refresh'),notice=make('p',undefined,'chatroom-format-status'),count=make('span',undefined,'chatroom-count');
   const {row}=record,tools=[bold,underline,link];
   let saving=false,bookmark=null;
   count.id='chatroom-edit-count-'+original.id;notice.setAttribute('role','status');
   toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Format this message');link.setAttribute('aria-haspopup','dialog');
   text.contentEditable='true';text.setAttribute('role','textbox');text.setAttribute('aria-label','Edit message');text.setAttribute('aria-multiline','true');text.setAttribute('aria-describedby',count.id);
   toolbar.append(bold,underline,link);row.insertBefore(toolbar,text);
   controls.append(cancel);controls.insertAdjacentHTML('beforeend',textEmojiMarkup());controls.append(count);
   editor.append(controls,notice);row.insertBefore(editor,text.nextElementSibling);
   savedEdit=0;record.editor=editor;record.saveInline=saveEdit;row.classList.add('chatroom-is-editing');
   const activeEdit=()=>active()&&!stopped&&topic===scope&&record.editor===editor&&editor.isConnected;
   const noticeText=value=>{notice.textContent=value;};
   function paintEdit(){
    const raw=serializeChatEdit(text),value=chatText(raw),tooLong=paintTextLimit(text,count,raw);
    record.saveDisabled=saving||tooLong||!value;cancel.disabled=saving;
    for(const control of tools)control.disabled=saving;
    paintActionMessages();
    return {value,tooLong};
   }
   const isInside=range=>!!range&&text.contains(range.startContainer)&&text.contains(range.endContainer);
   function remember(){
    const selection=document.getSelection?.(),range=selection?.rangeCount===1?selection.getRangeAt(0):null;
    if(!isInside(range))return false;
    bookmark=range.cloneRange();return true;
   }
   function focusAtSelection(){
    text.focus();
    const selection=document.getSelection?.();if(!selection||!document.createRange)return null;
    let range=bookmark;
    if(!isInside(range)){range=document.createRange();range.selectNodeContents(text);range.collapse(false);}
    selection.removeAllRanges();selection.addRange(range);
    return range;
   }
   function command(name,value){
    try{return document.execCommand?.(name,false,value)===true;}catch{return false;}
   }
   function style(name){
    if(!activeEdit()||saving)return;
    remember();const range=focusAtSelection();noticeText('');
    if(!command(name)&&range&&!range.collapsed){
     const wrapper=make(name==='bold'?'strong':'u');wrapper.append(range.extractContents());range.insertNode(wrapper);range.selectNodeContents(wrapper);
    }
    remember();paintEdit();
   }
   function insert(value){
    if(!activeEdit()||saving)return false;
    remember();const range=focusAtSelection();
    if(!command('insertText',value)){
     if(!range)return false;
     range.deleteContents();const inserted=document.createTextNode(value);range.insertNode(inserted);range.setStartAfter(inserted);range.collapse(true);
    }
    remember();paintEdit();return true;
   }
   for(const control of tools){
    control.onpointerdown=event=>{remember();event.preventDefault();};
    control.onmousedown=event=>{remember();event.preventDefault();};
   }
   record.styleInline=style;record.captureInlineSelection=remember;
   bold.onclick=()=>style('bold');underline.onclick=()=>style('underline');
   link.onclick=()=>{
    if(!activeEdit()||saving)return;remember();
    const previous=serializeChatEdit(text);
    askChatLink(link,text,bookmark?.toString()||'',address=>activeEdit()&&!saving&&serializeChatEdit(text)===previous&&insert(' '+address+' '));
   };
   window.AuroPostEditor?.bindEmoji(editor,text,(_field,emoji)=>insert(emoji));
   text.onmouseup=text.onkeyup=text.onpointerup=remember;
   text.oninput=()=>{remember();noticeText('');paintEdit();};
   text.onpaste=event=>{event.preventDefault();const value=event.clipboardData?.getData('text/plain');if(value)insert(value);};
   text.ondrop=event=>event.preventDefault();
   text.onclick=event=>{if(event.target.closest?.('a'))event.preventDefault();};
   const resetBody=()=>{
    text.contentEditable='false';text.removeAttribute('role');text.removeAttribute('aria-label');text.removeAttribute('aria-multiline');text.removeAttribute('aria-describedby');text.removeAttribute('aria-invalid');
    text.onmouseup=text.onkeyup=text.onpointerup=text.oninput=text.onpaste=text.ondrop=text.onclick=text.onkeydown=null;
    renderChatText(text,record.item.text,record.offsets);
   };
   const close=()=>{
    record.editor=null;record.styleInline=record.captureInlineSelection=record.saveInline=null;record.saveDisabled=false;row.classList.remove('chatroom-is-editing');toolbar.remove();editor.remove();resetBody();
    paintActionMessages();if(opener.isConnected)opener.focus({preventScroll:true});
   };
   const handleKey=event=>{
    if(event.key==='Escape'&&!saving&&!document.querySelector('.chatroom-link-dialog')){event.preventDefault();close();return;}
    if((event.metaKey||event.ctrlKey)&&!event.altKey&&['b','u'].includes(event.key.toLowerCase())){
     event.preventDefault();style(event.key.toLowerCase()==='b'?'bold':'underline');
    }
   };
   text.onkeydown=editor.onkeydown=handleKey;
   cancel.onclick=close;
   editor.onsubmit=event=>{event.preventDefault();return saveEdit();};
   async function saveEdit(){
    const {value,tooLong}=paintEdit();if(tooLong||saving||!value||!activeEdit())return;
    if(value===original.text){close();return;}
    saving=true;text.contentEditable='false';paintEdit();noticeText('Saving…');
    try{
     const {message}=await request(pathFor(original.id,'',scope),{method:'PUT',data:{text:value,editedAt:original.editedAt||0}});
     if(!activeEdit())return;
     if(message?.id!==original.id)throw Error('Could not confirm the save. Refresh before trying again.');
     const saved=Date.now();savedEdit=saved;
     close();updateLocal(message);say('Saved!');
     setTimeout(()=>{if(!active()||savedEdit!==saved)return;savedEdit=0;paintActionMessages();if(status.textContent==='Saved!')say('');},2600);
    }catch(error){if(activeEdit()){noticeText(error.message||'Could not save your changes.');saving=false;text.contentEditable='true';paintEdit();}}
   }
   focusAtSelection();remember();paintEdit();
  }
  function makeRecord(item,scope){
   const row=make('li',undefined,item.mine?'chatroom-mine':''),head=make('div',undefined,'chatroom-meta'),time=make('time',clock.format(new Date(item.at))),edited=make('span','Edited','chatroom-edited'),body=make('div',undefined,'chatroom-message-text'),actions=make('div',undefined,'chatroom-message-actions');
   time.dateTime=new Date(item.at).toISOString();edited.hidden=!item.editedAt;row.tabIndex=-1;
   head.append(make('strong',item.mine?'You':item.author),time,edited);const record={row,body,edited,item,offsets:[]};renderChatText(body,item.text,record.offsets);row.append(head,body);
   row.onclick=event=>{
    if(!event.target?.closest?.('button,a,input,textarea,form,details,[contenteditable=true]'))chooseActionMessage(record);
   };
   row.onfocus=()=>chooseActionMessage(record);
   if(item.canRemove){
    const remove=button(item.mine?'Delete':'Remove','chatroom-remove');
    remove.setAttribute('aria-label',(item.mine?'Delete your message':'Remove message by '+item.author));
    remove.onclick=async()=>{
     if(remove.disabled||!window.confirm('Remove this message from the chatroom?'))return;
     remove.disabled=true;
     try{
      await request(pathFor(item.id,'/remove',scope),{method:'POST',data:{confirm:true}});
      if(!root.isConnected||topic!==scope)return;
      version++;paint(current.filter(message=>message.id!==item.id));say('Message removed.');
     }catch(error){if(root.isConnected){remove.disabled=false;say(error.message);}}
    };
    actions.append(remove);
   }
   row.append(actions);
   record.photo=make('img',undefined,'chatroom-message-photo');record.photo.alt='Photo shared in chat';record.photo.decoding='async';record.photo.loading='lazy';
   if(item.photo){row.insertBefore(record.photo,actions);setMedia(record.photo,messageMedia(item.id,scope,item.photo));}
   if(window.AuroPostActions){
    const reactions=make('div',undefined,'chatroom-reactions'),kind='chatroom',post={kind,id:item.id,topic:scope,onSavedReactions(value){
     if(!root.isConnected||topic!==scope)return;
     version++;current=current.map(valueAt=>valueAt.id===item.id?{...valueAt,reactions:value}:valueAt);
    }};
    reactions.innerHTML=window.AuroPostActions.markup(post);row.append(reactions);
    Promise.resolve(window.AuroPostActions.bind(post,reactions.firstElementChild,item.reactions||{counts:{},mine:null})).then(set=>{record.setReactions=set;if(record.item!==item)set?.(record.item.reactions);});
   }
   return record;
  }
  function paint(items,{forceBottom=false}={}){
   const stick=forceBottom||!current.length||list.scrollHeight-list.scrollTop-list.clientHeight<32;
   const keep=new Set(items.map(item=>item.id));
   for(const [id,record] of rows)if(!keep.has(id)){record.row.remove();rows.delete(id);}
   let before=list.firstElementChild;
   for(const item of items){
    let record=rows.get(item.id);
    if(!record){record=makeRecord(item,topic);rows.set(item.id,record);}
    else{
     if(!record.editor&&record.item.text!==item.text)renderChatText(record.body,item.text,record.offsets);
     if(item.photo&&!record.item.photo)record.row.insertBefore(record.photo,record.row.querySelector('.chatroom-message-actions'));
     if(item.photo||record.item.photo)setMedia(record.photo,messageMedia(item.id,topic,item.photo));
     record.item=item;record.edited.hidden=!item.editedAt;record.setReactions?.(item.reactions);
    }
    if(record.row===before)before=before.nextElementSibling;else list.insertBefore(record.row,before);
   }
   current=items;paintActionMessages();
   if(empty)empty.hidden=!loaded||items.length>0;
   if(historyFormat){historyFormat.hidden=stopped||!items.some(item=>item.mine&&item.text);if(historyFormat.lastChild){historyFormat.lastChild.hidden=true;historyFormat.lastChild.textContent='';}}
   if(stick)list.scrollTop=list.scrollHeight;
   if(target&&!sharedOpened){
    const shared=rows.get(target)?.row;
    if(shared){sharedOpened=true;shared.classList.add('chatroom-shared-target');shared.scrollIntoView({block:'nearest'});shared.focus({preventScroll:true});}
   }
  }
  async function refresh(){
   if(stopped||alias||!active()||document.hidden||loading)return;
   loading=true;refreshButton.disabled=true;
   const start=version,requestNo=++poll;
   try{
    const {messages,missingMessage}=await request(route+query(topic,target));
    if(!active()||requestNo!==poll||version!==start)return;
    loaded=true;paint(messages.filter(item=>idPattern.test(item.id)));
    if(missingMessage&&!sharedOpened&&!sending){sharedOpened=true;say('This shared message is no longer available.');}
    else if(!sending&&(pollFailed||status.textContent==='Loading chat…'||!status.textContent||status.textContent.startsWith('No messages yet')))say(messages.length||empty?'':'No messages yet. Start the conversation.');
    pollFailed=false;
   }catch(error){
    if(!root.isConnected||requestNo!==poll)return;
    pollFailed=true;say(error.message||'Chat could not refresh. Try again.');
    if(error.status===401||error.status===403){stopped=true;loaded=false;photos.clear();drafts.clear();field.value='';coverDraft=null;coverSequence++;if(create)create.disabled=true;paintPhoto();paintTopicFilters();paint([]);}
   }finally{if(requestNo===poll){loading=false;if(root.isConnected)refreshButton.disabled=stopped;}}
  }
  function writeTopic(next,replace=false){
   if(!root.isConnected||stopped||next&&!topicPattern.test(next))return;
   if(sending){say('Wait for your message to finish sending.');return;}
   if(creating)return;
   alias='';
   if(next===topic){paintTopicFilters();void refresh();return;}
   resetTopicEditor();
   drafts.set(topic,field.value);actionMessage='';savedEdit=0;topic=next;target='';sharedOpened=false;field.value=drafts.get(topic)||'';
   coverDraft=null;coverSequence++;coverBusy=false;sayCover('');
   version++;poll++;loading=false;loaded=false;paint([]);paintPhoto();paintTopicFilters();
   const nextPath='/chatroom/'+query(topic);
   window.history?.[replace?'replaceState':'pushState']?.(null,'',nextPath);
   const page=root.closest?.('#local-page');if(page)page.dataset.routeKey=nextPath;
   say('Loading chat…');void refresh();
  }
  async function refreshTopics(){
   if(!filters||stopped||!active())return;
   const serial=++topicRequest;
   try{
    const result=await request(route+'/topics');
    if(!active()||serial!==topicRequest)return;
    topics=new Map([['','General']]);topicMeta=new Map();
    for(const item of result.topics||[])if(topicPattern.test(item.id)&&typeof item.title==='string'&&item.title.trim()){topics.set(item.id,item.title);topicMeta.set(item.id,item);}
    if(alias){
     const id=matchTopic(alias,topics,topicMeta);alias='';
     if(id){writeTopic(id,true);return;}
     say('That topic is not available. Showing General.');void refresh();
    }
    paintTopicFilters();
   }catch(error){
    if(!active()||serial!==topicRequest)return;
    if(alias){alias='';paintTopicFilters();void refresh();}
    if(error.status!==401&&error.status!==403)say(error.message||'Could not load topics.');
   }
  }
  if(create&&topicForm){
   const name=topicForm.querySelector('input'),submit=topicForm.querySelector('[type=submit]'),cancel=topicForm.querySelector('[data-cancel-topic]');
   const modes=topicForm.querySelector('[data-topic-modes]'),add=topicForm.querySelector('[data-topic-new]'),editTitle=topicForm.querySelector('[data-topic-edit]'),label=create.querySelector('[data-topic-action-label]'),notice=root.querySelector('[data-topic-status]'),titleCount=topicForm.querySelector('[data-topic-count]'),shareNote=topicForm.querySelector('[data-ptdc-share-note]');
   const normalizedTitle=()=>chatText(name.value).replace(/\s+/g,' ');
   const canEdit=()=>!!topic&&!alias&&topicMeta.get(topic)?.canEditTitle===true;
   let originalTitle=null;
   const note=(text,error=false)=>{if(notice){notice.textContent=text;notice.classList.toggle('is-error',error);}else say(text);};
   const toggle=(open,focus=true)=>{
    topicForm.hidden=!open;create.setAttribute('aria-expanded',String(open));
    if(!open){name.value='';originalTitle=null;}
    if(focus)(open?name:create).focus();
   };
   function choose(edit){
    originalTitle=edit&&canEdit()?topics.get(topic):null;
    name.value=originalTitle??'';
    paintTopicEditor();
    name.focus();
   }
   resetTopicEditor=()=>{toggle(false,false);note('');};
   paintTopicEditor=()=>{
    const allowed=canEdit(),editing=originalTitle!==null;
    if(stopped&&!topicForm.hidden)toggle(false,false);
    create.disabled=stopped||sending||creating;
    if(label)label.textContent=allowed?'Create / Edit Topic':'Create Topic';
    modes.hidden=!allowed;
    add.setAttribute('aria-pressed',String(!editing));
    editTitle.setAttribute('aria-pressed',String(editing));
    add.disabled=editTitle.disabled=name.disabled=cancel.disabled=creating||stopped;
    const length=normalizedTitle().length,over=length>maxTopicTitle;
    if(titleCount){titleCount.textContent=over?(length-maxTopicTitle)+' over the '+maxTopicTitle+'-character limit':length+' / '+maxTopicTitle+' characters';titleCount.classList.toggle('is-over',over);}
    if(shareNote)shareNote.hidden=!(editing&&isPtdcTopic(topic));
    if(over)name.setAttribute('aria-invalid','true');else name.removeAttribute('aria-invalid');
    submit.disabled=creating||sending||stopped||!length||over||(editing&&!allowed);
    submit.textContent=editing?'Save title':'Create topic';
   };
   paintTopicEditor();
   create.onclick=()=>{
    if(creating||stopped||sending)return;
    note('');
    if(topicForm.hidden){toggle(true,false);choose(canEdit());}else toggle(false);
   };
   add.onclick=()=>{if(!creating&&originalTitle!==null){note('');choose(false);}};
   editTitle.onclick=()=>{if(!creating&&canEdit()&&originalTitle===null){note('');choose(true);}};
   cancel.onclick=()=>{if(!creating){note('');toggle(false);}};
   name.oninput=()=>{note('');paintTopicEditor();};
   topicForm.onkeydown=event=>{if(event.key==='Escape'&&!creating){event.preventDefault();cancel.onclick();}};
   topicForm.onsubmit=async event=>{
    event.preventDefault();const title=normalizedTitle();
    if(creating||stopped||sending||!title||title.length>maxTopicTitle){paintTopicEditor();return;}
    const previousTitle=originalTitle,renaming=previousTitle!==null,scope=topic;
    if(renaming&&!canEdit())return;
    creating=true;paintPhoto();paintTopicFilters();note(renaming?'Saving title…':'Creating topic…');
    let saved;
    try{
     const {topic:updated}=await request(route+'/topics'+(renaming?'/'+scope:''),renaming?{method:'PUT',data:{title,previousTitle}}:{method:'POST',data:{title}});
     if(!topicPattern.test(updated?.id)||(renaming&&updated.id!==scope)||typeof updated.title!=='string')throw Error('Could not confirm the topic. Refresh before retrying.');
     saved=updated;
    }catch(error){
     if(active()){note(error.message||(renaming?'Could not save the title.':'Could not create the topic.'),true);if(error.status===409)void refreshTopics();}
    }finally{
     creating=false;
     if(active()&&!stopped){
      if(saved){
       topicRequest++;topicMeta.set(saved.id,saved);topics.set(saved.id,saved.title);
       toggle(false,renaming);
       if(!renaming){writeTopic(saved.id);filterButtons.get(saved.id)?.focus();}
       invalidateSpotlight();note(renaming?'Topic title saved.':'Topic created.');void refreshTopics();
      }
      paintPhoto();paintTopicFilters();
      if(!saved)name.focus();
     }
    }
   };
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const text=chatText(field.value),draft=field.value,scope=topic,entry=photos.get(scope);
   if(sending||creating||stopped||entry?.pending||paintTextLimit(field,count)||(!text&&!entry?.photo))return;
   sending=true;paintPhoto();paintTopicFilters();say('Sending…');
   try{
    const data={text,...(scope?{topic:scope}:{})};
    let options={method:'POST',data};
    if(entry?.photo){
     const payload=new FormData();payload.append('data',JSON.stringify(data));payload.append('photo',entry.photo.blob,'chat-photo.jpg');options={method:'POST',form:payload};
    }
    const {message}=await request(route,options);
    invalidateSpotlight();
    if(!root.isConnected)return;
    if(field.value===draft)field.value='';
    if(photos.get(scope)===entry)photos.delete(scope);
    version++;
    loaded=true;paint([...current.filter(item=>item.id!==message.id),message].sort((a,b)=>a.id.localeCompare(b.id)),{forceBottom:true});
    say('Message sent.');
   }catch(error){if(root.isConnected)say(error.message||'Message was not confirmed. Refresh before trying again.');}
   finally{sending=false;if(root.isConnected){paintPhoto();paintTopicFilters();}}
  };
  refreshButton.onclick=()=>{void refreshTopics();void refresh();};
  const tick=async()=>{
   if(stopped||!active())return;
   if(!document.hidden&&ticks++%3===0)void refreshTopics();
   await refresh();
   if(!stopped&&active())setTimeout(tick,10000);
  };
  tick();
 }
 window.AuroChatroom={markup,bannerMarkup,homeSpotlight,bind,messagePath};
})();
