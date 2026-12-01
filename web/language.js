/* Only the language choice is persisted. Original and translated text stay in memory. */
(() => {
 const header=document.querySelector('.utility-inner nav');if(!header)return;
 const languages=[['en','English'],['fr','Français'],['de','Deutsch'],['nl','Nederlands'],['it','Italiano'],['pt-PT','Português (Portugal)'],['es','Español'],['ru','Русский'],['hi','हिन्दी'],['ta','தமிழ்'],['zh-CN','中文']];
 const control=document.createElement('label');control.className='language-switcher';control.setAttribute('translate','no');control.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg><span class="sr-only">Language</span><select aria-label="Choose language">'+languages.map(([code,label])=>'<option value="'+code+'" lang="'+code+'">'+label+'</option>').join('')+'</select><svg class="language-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';header.append(control);
 const select=control.querySelector('select'),notice=document.createElement('aside');notice.className='language-notice';notice.hidden=true;notice.setAttribute('translate','no');notice.innerHTML='<p role="status" aria-live="polite"></p><button type="button" data-language-retry hidden>Try again</button><button type="button" aria-label="Dismiss translation message" data-language-dismiss>×</button>';document.body.append(notice);
 const message=notice.querySelector('p'),retry=notice.querySelector('[data-language-retry]');notice.querySelector('[data-language-dismiss]').onclick=()=>notice.hidden=true;
 const records=new Set(),known=new WeakMap(),cache=new Map(),attributes=['placeholder','aria-label','title','alt'];let language='en',revision=0,timer,working=false,failedLanguage='';
 const excluded='script,style,noscript,svg,textarea,[contenteditable],code,pre,[translate="no"],.notranslate,.post-author,.news-source-name,.news-source-profile a,.account-menu,.group-detail-heading h2,.group-profile-picture,select[name="sourceId"],select[name="group"],#publish-group,[data-source-edit]';
 const valid=text=>typeof text==='string'&&text.trim().length>0&&text.trim().length<=50000&&/\p{L}/u.test(text)&&!/^\s*(?:https?:\/\/|[^\s@]+@[^\s@]+\.[^\s@]+\s*$)/i.test(text);
 function parts(text){const result=[];while(text.length>2500){let end=Math.max(text.lastIndexOf('\n',2500),text.lastIndexOf(' ',2500));if(end<1000)end=2500;if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;result.push(text.slice(0,end));text=text.slice(end);}if(text)result.push(text);return result;}
 function read(record){return record.attribute?record.node.getAttribute(record.attribute):record.node.nodeValue;}
 function write(record,text){record.rendered=text;if(record.attribute)record.node.setAttribute(record.attribute,text);else record.node.nodeValue=text;}
 function remember(node,attribute=''){
  const value=attribute?node.getAttribute(attribute):node.nodeValue;if(typeof value!=='string')return;
  let entries=known.get(node);if(!entries){entries=new Map();known.set(node,entries);}let record=entries.get(attribute);
  if(!record){if(!valid(value))return;record={node,attribute,original:value,rendered:value};entries.set(attribute,record);}else if(value!==record.rendered){record.original=value;record.rendered=value;}records.add(record);
 }
 function visible(element){return element&&!element.closest(excluded)&&element.getClientRects().length>0&&getComputedStyle(element).visibility!=='hidden';}
 function collect(){
  for(const record of records)if(!record.node.isConnected||record.attribute&&!record.node.hasAttribute(record.attribute))records.delete(record);
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode())if(visible(node.parentElement))remember(node);
  for(const element of document.body.querySelectorAll(attributes.map(a=>'['+a+']').join(',')))if(visible(element))for(const attribute of attributes)if(element.hasAttribute(attribute))remember(element,attribute);
 }
 function restore(){for(const record of records){if(!record.node.isConnected)continue;const current=read(record);if(typeof current!=='string'){records.delete(record);continue;}if(current===record.rendered)write(record,record.original);else{record.original=current;record.rendered=current;}}}
 function show(text,error=false){message.textContent=text;notice.hidden=!text;retry.hidden=!error;}
 function schedule(){clearTimeout(timer);if(language!=='en')timer=setTimeout(translate,250);}
 async function translate(){
  if(working||language==='en')return;working=true;const serial=revision,target=language;let error;
  try{
   collect();let pending=[...new Set([...records].filter(r=>r.node.isConnected&&visible(r.attribute?r.node:r.node.parentElement)&&valid(r.original)).flatMap(r=>parts(r.original)).filter(valid).map(text=>text.trim()))];
   applyCached(target);
   pending=pending.filter(text=>!cache.has(target+'\n'+text));if(pending.length)show('Translating into '+languages.find(([code])=>code===target)[1]+'…');
   while(pending.length&&serial===revision){let size=0;const texts=[];while(pending.length&&texts.length<24&&size+pending[0].length<=5000){const text=pending.shift();texts.push(text);size+=text.length;}
    const result=await window.AuroSecurity.request('/api/translate',{method:'POST',data:{language:target,texts}});if(serial!==revision)return;
    if(!Array.isArray(result.translations)||result.translations.length!==texts.length)throw Error('Translation returned incomplete text.');
    texts.forEach((text,index)=>cache.set(target+'\n'+text,result.translations[index]));applyCached(target);
   }
   if(serial===revision)show('');
  }catch(failure){if(serial===revision){failedLanguage=target;revision++;restore();language='en';select.value='en';document.documentElement.lang='en';try{localStorage.removeItem('auronet-language');}catch{}error=failure.message||'Translation is temporarily unavailable.';show(error+' The original English text is shown.',true);}}
  finally{working=false;if(serial!==revision&&!error&&language!=='en')schedule();}
 }
 function applyCached(target){for(const record of records){if(!record.node.isConnected||!valid(record.original)||read(record)!==record.rendered)continue;const pieces=parts(record.original);if(pieces.some(text=>valid(text)&&!cache.has(target+'\n'+text.trim())))continue;write(record,pieces.map(text=>valid(text)?text.match(/^\s*/)[0]+cache.get(target+'\n'+text.trim())+text.match(/\s*$/)[0]:text).join(''));}}
 function choose(value){revision++;restore();language=value;select.value=value;document.documentElement.lang=value;try{localStorage.setItem('auronet-language',value);}catch{}show('');if(value!=='en')schedule();}
 select.onchange=()=>choose(select.value);retry.onclick=()=>choose(failedLanguage);
 new MutationObserver(mutations=>{if(mutations.some(m=>!control.contains(m.target)&&!notice.contains(m.target)))schedule();}).observe(document.body,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:[...attributes,'hidden','open']});
 window.addEventListener('auronet:content',schedule);window.addEventListener('auronet:events',schedule);window.addEventListener('auronet:language',event=>{if(languages.some(([code])=>code===event.detail))choose(event.detail);});
 window.AuroSecurity.ready.then(()=>{let saved='en';try{saved=localStorage.getItem('auronet-language')||'en';}catch{}if(languages.some(([code])=>code===saved))choose(saved);}).catch(()=>{});
})();
