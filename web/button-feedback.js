/* Feedback changes the appearance and accessible state, never the action's outcome. */
(() => {
 const controls='button,input[type="button"],input[type="submit"],[role="button"],a.local-action,a[data-button-handoff]';
 const states=new Set(['pending','success','error','handoff']);
 const records=new WeakMap(),presses=new WeakMap();
 let announcement;
 const setCaption=(button,label)=>{if(button.tagName==='INPUT')button.value=label;else button.textContent=label;};
 const caption=button=>button.tagName==='INPUT'?button.value:button.textContent;
 function clear(button){
  const previous=records.get(button);
  if(!previous)return;
  if(previous.timer)clearTimeout(previous.timer);
  if(previous.shown!==null&&caption(button)===previous.shown)setCaption(button,previous.original);
  button.removeAttribute('data-button-feedback');
  if(previous.busy===null)button.removeAttribute('aria-busy');else button.setAttribute('aria-busy',previous.busy);
  records.delete(button);
 }
 function show(button,state,label='',ms=state==='pending'?0:2600){
  if(!button||!states.has(state))return;
  clear(button);
  const record={original:caption(button),shown:null,busy:button.getAttribute('aria-busy'),timer:null};
  button.setAttribute('data-button-feedback',state);
  if(state==='pending')button.setAttribute('aria-busy','true');
  // Do not discard the icon or other accessible markup in compound controls.
  if(label&&(button.tagName==='INPUT'||!button.children.length)){setCaption(button,label);record.shown=label;}
  records.set(button,record);
  if(ms>0)record.timer=setTimeout(()=>{if(records.get(button)===record)clear(button);},ms);
 }
 function announce(label){
  if(!announcement){
   announcement=document.createElement('span');announcement.className='button-feedback-announcement';
   announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');document.body.append(announcement);
  }
  announcement.textContent=label;
 }
 const completed=/^(?:saved|published|posted|copied|shared|sent|added|updated|done|deleted|removed)!$/i;
 const waiting=/^(?:saving|publishing|posting|copying|sharing|sending|adding|updating|working|deleting|removing|uploading)(?:…|\.\.\.)$/i;
 function track(control){
  if(!control?.matches?.(controls))return;
  const value=(caption(control)||'').trim();
  const state=completed.test(value)?'success':waiting.test(value)?'pending':'';
  if(state)control.setAttribute('data-button-label-state',state);else control.removeAttribute('data-button-label-state');
 }
 function scan(root){
  track(root);
  root?.querySelectorAll?.(controls).forEach(track);
 }
 document.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const button=event.target?.closest?.(controls);
  if(!button||button.disabled||button.getAttribute('aria-disabled')==='true')return;
  const prior=presses.get(button);
  if(prior)clearTimeout(prior);
  button.setAttribute('data-button-pressed','');
  presses.set(button,setTimeout(()=>{button.removeAttribute('data-button-pressed');presses.delete(button);},240));
  const handoff=button.getAttribute('data-button-handoff');
  if(handoff){show(button,'handoff',handoff,2300);announce(handoff);}
 },true);
 new MutationObserver(records=>{
  const roots=new Set();
  for(const record of records){
   const target=record.target.nodeType===3?record.target.parentElement:record.target;
   track(target?.closest?.(controls));
   if(record.type==='childList')for(const child of record.addedNodes)if(child.nodeType===1)roots.add(child);
  }
  roots.forEach(scan);
 }).observe(document.body,{childList:true,characterData:true,subtree:true});
 scan(document.body);
 window.AuroButtonFeedback={show,clear};
})();
