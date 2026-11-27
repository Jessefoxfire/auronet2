/* Important member-visible posts share the compact status bar; originals remain normal posts. */
(() => {
 let mounted;
 function mount(){
  const strip=document.querySelector('[data-community-ticker]');if(!strip||mounted===strip)return;mounted=strip;
  const track=strip.querySelector('.community-ticker-track'),pause=strip.querySelector('.community-news-pause'),bar=strip.closest('.community-live-strip'),fallback=bar.querySelector('[data-community-fallback]'),reduced=matchMedia('(prefers-reduced-motion: reduce)');let paused=reduced.matches,signature='';
  function playback(){strip.classList.toggle('is-paused',paused);pause.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true">'+(paused?'<path d="M4 2.5 13 8 4 13.5Z"/>':'<rect x="3" y="2" width="3" height="12" rx=".6"/><rect x="10" y="2" width="3" height="12" rx=".6"/>')+'</svg>';pause.setAttribute('aria-label',(paused?'Play':'Pause')+' important news');pause.setAttribute('aria-pressed',String(paused));pause.title=(paused?'Play':'Pause')+' important news';}
  function paint(posts){
   const stories=posts.filter(p=>p.visibility==='Public'&&p.status==='Published'&&['Urgent','Top story'].includes(p.priority)).sort((a,b)=>({Urgent:0,'Top story':1}[a.priority]-{Urgent:0,'Top story':1}[b.priority]||b.updatedAt-a.updatedAt)).slice(0,10),next=JSON.stringify(stories.map(p=>[p.id,p.title,p.priority,p.image]));if(next===signature)return;signature=next;
   const focused=track.contains(document.activeElement)?document.activeElement.closest('a')?.getAttribute('href'):null;track.replaceChildren();strip.hidden=!stories.length;fallback.hidden=!!stories.length;bar.classList.toggle('has-important-news',!!stories.length);if(!stories.length)return;
   const group=document.createElement('div');group.className='community-ticker-items';for(const post of stories){const link=document.createElement('a');link.href='/posts/'+encodeURIComponent(post.id)+'/';link.className='community-news-link';const label=document.createElement('span');label.className='community-news-kind';label.textContent=post.priority==='Urgent'?'Urgent':'Important';link.append(label);if(post.image){const image=document.createElement('img');image.src=post.image;image.alt='';image.width=28;image.height=21;image.decoding='async';image.loading='lazy';image.onerror=()=>image.remove();link.append(image);}const title=document.createElement('span');title.className='community-news-title';title.textContent=post.title;link.append(title);group.append(link);}
   const duplicate=group.cloneNode(true);duplicate.setAttribute('aria-hidden','true');duplicate.querySelectorAll('a').forEach(link=>link.tabIndex=-1);duplicate.querySelectorAll('img').forEach(image=>image.onerror=()=>image.remove());track.append(group,duplicate);strip.classList.toggle('has-many-headlines',stories.reduce((n,p)=>n+p.title.length,0)>240);playback();if(focused)group.querySelectorAll('a').forEach(link=>{if(link.getAttribute('href')===focused)link.focus({preventScroll:true});});
  }
  pause.onclick=()=>{paused=!paused;playback();};reduced.addEventListener('change',()=>{paused=reduced.matches;playback();});document.addEventListener('visibilitychange',()=>strip.classList.toggle('is-page-hidden',document.hidden));
  async function refresh(event){try{const data=event?.detail?.posts?event.detail:await window.AuroSecurity.request('/api/content');paint(data.posts);}catch{}}
  window.AuroSecurity.ready.then(refresh).catch(()=>{});window.addEventListener('auronet:content',refresh);setInterval(()=>{if(!document.hidden)refresh();},300000);
 }
 window.addEventListener('auronet:status-ready',mount);window.AuroSecurity.ready.then(mount).catch(()=>{});mount();
})();
