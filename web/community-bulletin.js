/* The banner has its own versioned selection; normal post publishing stays separate. */
(() => {
 let mounted;
 function mount(){
  const strip=document.querySelector('[data-community-ticker]');if(!strip||mounted===strip)return;mounted=strip;
  const track=strip.querySelector('.community-ticker-track'),pause=strip.querySelector('.community-news-pause'),bar=strip.closest('.community-live-strip'),fallback=bar.querySelector('[data-community-fallback]'),reduced=matchMedia('(prefers-reduced-motion: reduce)');const viewport=track.parentElement;let paused=reduced.matches,signature='',savedIds=[],expiresOn={},selectionVersion=-1,lastPosts=[],refreshId=0;
  function playback(){strip.classList.toggle('is-paused',paused);pause.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true">'+(paused?'<path d="M4 2.5 13 8 4 13.5Z"/>':'<rect x="3" y="2" width="3" height="12" rx=".6"/><rect x="10" y="2" width="3" height="12" rx=".6"/>')+'</svg>';pause.setAttribute('aria-label',(paused?'Play':'Pause')+' important news');pause.setAttribute('aria-pressed',String(paused));pause.title=(paused?'Play':'Pause')+' important news';}
  function sizeTicker(){
   if(!viewport)return;
   const distance=Math.max(0,track.scrollWidth-viewport.clientWidth);
   track.style.setProperty('--community-travel',(-distance)+'px');
   track.style.setProperty('--community-duration',Math.max(5,distance/28)+'s');
   strip.classList.toggle('has-overflow',distance>1);
   pause.hidden=distance<=1;
  }
  const observer=viewport&&typeof ResizeObserver==='function'?new ResizeObserver(sizeTicker):null;
  observer?.observe(viewport);observer?.observe(track);
  function paint(posts){
   const eligible=posts.filter(p=>p.visibility==='Public'&&p.status==='Published');
   const byId=new Map(eligible.map(p=>[p.id,p])),priority={Urgent:0,'Top story':1};
   const selectedStories=savedIds===null?eligible.filter(p=>Object.hasOwn(priority,p.priority)).sort((a,b)=>priority[a.priority]-priority[b.priority]||b.updatedAt-a.updatedAt).slice(0,10):[...new Set(savedIds)].map(id=>byId.get(id)).filter(Boolean);
   const stories=selectedStories.filter(p=>!expiresOn[p.id]||Date.parse(expiresOn[p.id]+'T00:00:00+05:30')>Date.now());
   const next=JSON.stringify(stories.map(p=>[p.id,p.title,p.priority,p.image]));if(next===signature)return;signature=next;
   const focused=track.contains(document.activeElement)?document.activeElement.closest('a')?.getAttribute('href'):null;track.replaceChildren();strip.hidden=!stories.length;fallback.hidden=!!stories.length;bar.classList.toggle('has-important-news',!!stories.length);if(!stories.length)return;
   const group=document.createElement('div');group.className='community-ticker-items';for(const post of stories){const link=document.createElement('a');link.href='/posts/'+encodeURIComponent(post.id)+'/';link.className='community-news-link';const label=document.createElement('span');label.className='community-news-kind';label.textContent=post.priority==='Urgent'?'Urgent':post.priority==='Top story'?'Important':'News';link.append(label);if(post.image){const image=document.createElement('img');image.src=post.image;image.alt='';image.width=28;image.height=21;image.decoding='async';image.loading='lazy';image.onerror=()=>image.remove();link.append(image);}const title=document.createElement('span');title.className='community-news-title';title.textContent=post.title;link.append(title);group.append(link);}
   track.append(group);sizeTicker();playback();if(focused)group.querySelectorAll('a').forEach(link=>{if(link.getAttribute('href')===focused)link.focus({preventScroll:true});});
  }
  pause.onclick=()=>{paused=!paused;playback();};reduced.addEventListener('change',()=>{paused=reduced.matches;playback();});
  // A missing response is not an instruction to show all priority posts.
  // Only a confirmed, never-configured banner uses the legacy defaults.
  let selectionRequest=0,minimumVersion=0;
  function setSelection(result){
   if(!result||!Number.isSafeInteger(result.version)||result.version<Math.max(selectionVersion,minimumVersion))return false;
   if(!Array.isArray(result.storyIds)&&!(result.storyIds===null&&result.version===0))return false;
   savedIds=result.storyIds;expiresOn=result.expiresOn||{};selectionVersion=result.version;
   paint(lastPosts);return true;
  }
  async function checkSelection(){
   const id=++selectionRequest;
   try{
    const result=await window.AuroSecurity.request('/api/news-banner');
    if(id!==selectionRequest)return;
    if(setSelection(result))return;
   }catch{if(id!==selectionRequest)return;}
   savedIds=[];paint(lastPosts);
  }
  async function refresh(event){
   const id=++refreshId,update=event?.detail?.posts;
   if(!update)void checkSelection();
   try{
    const posts=update||(await window.AuroSecurity.request('/api/content')).posts;
    if(id!==refreshId||!Array.isArray(posts))return;
    lastPosts=posts;paint(lastPosts);
   }catch{}
  }
  function resume(){if(!document.hidden){paint(lastPosts);void refresh();}}
  document.addEventListener('visibilitychange',()=>{strip.classList.toggle('is-page-hidden',document.hidden);resume();});
  window.addEventListener('focus',resume);
  window.addEventListener('pageshow',event=>{if(event.persisted)resume();});
  window.AuroSecurity.ready.then(()=>refresh()).catch(()=>{});window.addEventListener('auronet:content',refresh);
  window.addEventListener('auronet:banner-selection',event=>{
   if(!setSelection(event.detail))return;
   selectionRequest++;
   // Share only the revision. Each tab reads its own authorised selection.
   try{window.localStorage.setItem('auronet:banner-version',String(selectionVersion));}catch{}
  });
  window.addEventListener('storage',event=>{
   if(event.key!=='auronet:banner-version')return;
   const version=Number(event.newValue);
   if(!Number.isSafeInteger(version)||version<=Math.max(selectionVersion,minimumVersion))return;
   minimumVersion=version;savedIds=[];paint(lastPosts);void checkSelection();
  });
  setInterval(()=>{if(!document.hidden)paint(lastPosts);},30000);
  setInterval(()=>{if(!document.hidden)void refresh();},60000);
 }
 window.addEventListener('auronet:status-ready',mount);window.AuroSecurity.ready.then(mount).catch(()=>{});mount();
})();
