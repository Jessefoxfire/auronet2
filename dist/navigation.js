/* Internal pages share the AuroNet2 header and never open the legacy HTML site. */
(() => {
 const page=$('#local-page');let library={roots:[],pages:{}},libraryReady=false;
 const trimmed=path=>path.replace(/\/+$/,'')||'/';
 const draftKey='auronet2-local-drafts-v1';
 const drafts=()=>{try{return JSON.parse(localStorage.getItem(draftKey)||'[]');}catch{return [];}};
 function localHref(value){
  let url;try{url=new URL(value,location.origin);}catch{return '/';}
  if(url.hostname!==location.hostname&&url.hostname!=='auronet.auroville.biz')return value;
  const p=trimmed(url.pathname);
  if(p.startsWith('/sites/')||p.startsWith('/printpdf/')||/\.(pdf|docx?|xlsx?|zip|png|jpe?g)$/i.test(p))return value;
  const fixed={'/front':'/','/front/member':'/?scope=private','/page/references':'/references/','/page/about-auroville':'/about/','/auronet-guidelines':'/guidelines/','/page/help':'/help/','/directory/userlist':'/directory/','/good-news-thank-you-notes':'/good-news/','/hot-topics':'/?tab=hot','/most-viewed':'/?tab=hot&sort=viewed','/issues':'/issues/','/blog':'/blogs/'};
  if(fixed[p])return fixed[p];
  if(p.startsWith('/page/'))return '/references/'+p.split('/').pop()+'/';
  if(p.startsWith('/profile/'))return '/profile/';
  if(p.startsWith('/group/'))return '/groups/'+p.split('/').pop()+'/';
  if(p.startsWith('/issue/'))return '/issues/'+p.split('/').pop()+'/';
  if(p==='/contact')return '/help/';
  if(p.startsWith('/node/add/'))return '/compose/?type='+encodeURIComponent(p.split('/').pop()==='thank-you'?'Good news':p.split('/').pop())+(url.searchParams.get('gids[]')?'&group='+encodeURIComponent(url.searchParams.get('gids[]')):'');
  if(p==='/og/publish')return '/compose/';
  if(/^\/(article|node|blog)\//.test(p))return '/posts/'+p.split('/').pop()+'/';
  if(p.startsWith('/latest-comments/'))return '/?tab=comments&scope='+p.split('/').pop();
  if(p.startsWith('/search/node'))return '/?q='+encodeURIComponent(decodeURIComponent(p.slice('/search/node/'.length)));
  if(p.startsWith('/category/')||p.startsWith('/listing/')){const type=p.split('/')[2]||'';return '/?filter='+encodeURIComponent(type[0]?.toUpperCase()+type.slice(1));}
  return url.pathname+url.search+url.hash;
 }
 function localizeLinks(){
  $$('a[href]').forEach(a=>{
   if(a.hasAttribute('data-external'))return;
   let u;try{u=new URL(a.href);}catch{return;}
   if(u.hostname==='auronet.auroville.biz'||u.origin===location.origin){
    const next=localHref(a.getAttribute('href'));
    if(!/^https?:/.test(next)){a.setAttribute('href',next);a.removeAttribute('target');a.removeAttribute('rel');}
   }
  });
 }
 const titleMap={references:'References',about:'About Auroville',groups:'Groups',blogs:'Blogs',bazaar:'Bazaar',directory:'Directory',events:'Events',guidelines:'Auronet guidelines',help:'Help',profile:'My profile',drafts:'My drafts',compose:'Create a post','good-news':'Good news & thank you',issues:'Group issues',posts:'Community post',resources:'Resources'};
 function currentRoute(){const bits=location.pathname.split('/').filter(Boolean);return {name:bits[0]||'home',slug:bits[1]||''};}
 function header(title,description,parent=''){
  return `<nav class="page-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>${parent?'<a href="/references/">References</a><span>/</span>':''}<span>${escapeHTML(title)}</span></nav><div class="local-page-heading"><div><span class="eyebrow">AUROVILLE COLLECTIVE</span><h1 tabindex="-1">${escapeHTML(title)}</h1><p>${escapeHTML(description)}</p></div>${icon('file')}</div>`;
 }
 function emptyPage(title,text,iconName='file'){return `<div class="local-empty">${icon(iconName)}<h2>${escapeHTML(title)}</h2><p>${escapeHTML(text)}</p><a class="local-action" href="/">Back to the community board</a></div>`;}
 function referenceCards(items){return items.map((item,i)=>`<a class="reference-card tone-${i%4}" href="${escapeHTML(item.href||'/references/'+item.slug+'/')}"><span class="reference-icon">${icon('file')}</span><span><strong>${escapeHTML(item.title)}</strong><small>Browse documents and information</small></span>${icon('chevron')}</a>`).join('');}
 function renderReferences(slug){
  if(!libraryReady)return header('References','Documents and knowledge for our community.')+'<p class="loading-state">Loading reference library…</p>';
  if(slug){
   const doc=library.pages[slug];
   if(!doc)return header('Reference document','',true)+emptyPage('Document not available','This document has not been added to AuroNet2 yet.');
   return header(doc.title,'Reference library',true)+`<div class="reference-layout"><article class="reference-document">${doc.html||'<p>No document text is available.</p>'}${doc.children.length?'<h2 class="related-title">In this section</h2><div class="related-links">'+referenceCards(doc.children)+'</div>':''}</article><aside class="reference-sidebar"><h2>Reference categories</h2>${library.roots.map(r=>`<a class="${slug===r.slug?'selected':''}" href="/references/${r.slug}/">${escapeHTML(r.title)}</a>`).join('')}</aside></div>`;
  }
  return header('References','Documents, resources, and knowledge for our shared community.')+`<div class="reference-search"><label for="reference-query">Find a reference</label><div class="feed-search">${icon('search')}<input type="search" id="reference-query" placeholder="Search categories and documents…" value="${escapeHTML(new URLSearchParams(location.search).get('q')||'')}"></div></div><div id="reference-results" class="reference-grid">${referenceCards(library.roots)}</div>`;
 }
 function draftCards(){return drafts().map(d=>`<a class="draft-card" href="/compose/?draft=${encodeURIComponent(d.id)}"><span class="post-badge">${escapeHTML(d.type)}</span><strong>${escapeHTML(d.title)}</strong><small>Saved in this browser · ${escapeHTML(d.visibility)}</small></a>`).join('');}
 function composer(){
  const params=new URLSearchParams(location.search),draft=drafts().find(d=>d.id===params.get('draft'));
  const type=draft?.type||params.get('type')||'Article';
  const groups=publishingGroups.map(g=>`<option value="${escapeHTML(g.value)}">${escapeHTML(g.name)}</option>`).join('');
  return header('Create a post','Make a little space for your thoughts, ideas, and community news.')+`<form id="local-composer" class="local-form" data-draft-id="${escapeHTML(draft?.id||'')}"><div class="draft-notice">Drafts are saved in this browser. They are not sent to the original Auronet or shared with other residents.</div><div class="form-row"><label>Post type<select name="type">${['Article','Blog','Good news'].map(t=>`<option ${t.toLowerCase()===type.toLowerCase()?'selected':''}>${t}</option>`).join('')}</select></label><label>Visibility<select name="visibility"><option ${draft?.visibility==='Public'?'selected':''}>Public</option><option ${draft?.visibility==='Private'?'selected':''}>Private</option></select></label></div><label>Group<select name="group"><option value="">As an individual</option>${groups}</select></label><label>Title<input name="title" value="${escapeHTML(draft?.title||'')}" maxlength="180" required></label><label>Your post<textarea name="body" rows="10" required>${escapeHTML(draft?.body||'')}</textarea></label><div class="form-actions"><button class="local-action" type="submit">Save draft</button><a href="/drafts/">View my drafts</a><span id="draft-status" role="status"></span></div></form>`;
 }
 function renderSecondary(){
  const {name,slug}=currentRoute();if(name==='home'||name==='front')return;
  let html='';
  if(name==='references')html=renderReferences(slug);
  else if(name==='compose')html=composer();
  else if(name==='drafts')html=header('My drafts','Ideas you can return to, saved in this browser.')+`<div class="page-actions"><a class="local-action" href="/compose/">Create a draft</a></div><div class="draft-grid">${draftCards()||emptyPage('No drafts yet','Start a post and save it here to return to later.')}</div>`;
  else if(['about','guidelines'].includes(name)){
   const doc=library.pages[name];html=header(titleMap[name],name==='about'?'A shared place. A collective possibility.':'A space for thoughtful participation.')+`<article class="reference-document info-document">${doc?.html||(libraryReady?'<p>This information has not been added yet.</p>':'<p>Loading…</p>')}</article>`;
  }else if(name==='help')html=header('Help','Find your way around AuroNet2.')+`<div class="help-grid"><article class="reference-document"><h2>Browse the community</h2><p>Use Public and Private to switch between the community board and your groups. Search and post-type filters narrow the list. Cleared sections show an empty state.</p><h2>Find a reference</h2><p>The reference library brings categories and documents into this design. Search by title or open a category to browse its documents.</p><h2>Save an idea</h2><p>Choose Publish, then a post type, to create a draft. Drafts stay in this browser and can be reopened from My drafts.</p></article><div class="help-links"><a class="reference-card" href="/references/">${icon('file')}<strong>Browse References</strong></a><a class="reference-card" href="/drafts/">${icon('chat')}<strong>My drafts</strong></a><a class="reference-card" href="/guidelines/">${icon('users')}<strong>Community guidelines</strong></a></div></div>`;
  else if(name==='profile')html=header('My profile','Your space in the community.')+`<article class="profile-card"><span class="avatar">J</span><div><h2>Jesse</h2><p>Auroville community member</p><a class="local-action" href="/drafts/">My drafts</a></div></article>`;
  else if(['groups','directory','blogs','good-news'].includes(name)){
   const text={groups:['No working groups to display.','The copied working-group list has been cleared.'],directory:['No directory entries yet.','Member details have not been added to AuroNet2.'],blogs:['No blog posts yet.','The copied blog posts have been cleared.'],'good-news':['No posts yet.','There are no good news or thank-you posts to display.']}[name];
   html=header(titleMap[name],{groups:'Connect around what matters to you.',directory:'The people and places of our community.',blogs:'Thoughts, stories, and personal perspectives.','good-news':'Small moments that make our community brighter.'}[name])+emptyPage(...text,name==='groups'?'users':'chat');
  }else if(['events','bazaar'].includes(name)){
   const title=titleMap[name],service='https://aiis.auroville.org.in/'+name;
   html=header(title,name==='events'?'Gather, participate, and discover what’s happening.':'A place to exchange and share within the community.')+`<article class="service-panel">${icon(name==='events'?'calendar':'globe')}<h2>${title} service</h2><p>${name==='events'?'The live events calendar is provided by Auroville’s event service.':'Live listings are provided by Auroville’s bazaar service.'}</p><a class="local-action" href="${service}" target="_blank" rel="noopener" data-external>Open the ${name} service</a><small>Opens the separate Auroville service in a new tab.</small></article>`;
  }else if(name==='issues'){
   const selected=issues.find(i=>i.url.split('/').filter(Boolean).pop()===slug);
   html=header(selected?.title||'Group issues','Updates and discussions in your groups.')+(selected?`<article class="reference-document"><p>${escapeHTML(selected.group)} · ${escapeHTML(selected.date)}</p><p>The full text of this issue has not been added to AuroNet2.</p></article>`:`<div class="reference-document">${issues.map(i=>`<div class="issue-row"><span>${escapeHTML(i.group)} · ${escapeHTML(i.date)}</span><a href="${escapeHTML(localHref(i.url))}">${escapeHTML(i.title)}</a></div>`).join('')}</div>`);
  }else if(name==='posts'){
   const selected=groupPosts.find(p=>p.url.split('/').pop()===slug);
   html=header(selected?.title||'Community post','')+`<article class="reference-document"><p>${escapeHTML(selected?selected.author+' · '+selected.date:'')}</p><p>The full text of this post has not been added to AuroNet2.</p></article>`;
  }else html=header('Resources','Community information.')+emptyPage('This resource is not available yet','Return to the reference library to browse the available documents.');
  page.innerHTML=html;document.title=(titleMap[name]||'Reference document')+' | AuroNet2';localizeLinks();
  if(name==='references'&&!slug)bindReferenceSearch();
  if(name==='compose'){
   const group=drafts().find(d=>d.id===new URLSearchParams(location.search).get('draft'))?.group||new URLSearchParams(location.search).get('group');if(group&&publishingGroups.some(g=>g.value===group))$('#local-composer [name="group"]').value=group;
   $('#local-composer').addEventListener('submit',event=>{
    event.preventDefault();const form=event.currentTarget,fields=new FormData(form),list=drafts(),id=form.dataset.draftId||('draft-'+Date.now());
    const draft={id,title:String(fields.get('title')).trim(),body:String(fields.get('body')).trim(),type:fields.get('type'),visibility:fields.get('visibility'),group:fields.get('group')};
    if(!draft.title||!draft.body)return;
    try{localStorage.setItem(draftKey,JSON.stringify([draft,...list.filter(d=>d.id!==id)]));form.dataset.draftId=id;$('#draft-status').textContent='Draft saved in this browser.';}catch{$('#draft-status').textContent='This browser could not save the draft. Please keep a copy of your text.';}
   });
  }
 }
 function bindReferenceSearch(){
  const input=$('#reference-query'),results=$('#reference-results');
  const search=()=>{const q=normal(input.value.trim());const found=q?Object.entries(library.pages).filter(([slug,p])=>!['about','help','guidelines'].includes(slug)&&normal(p.title+' '+p.html.replace(/<[^>]*>/g,' ')).includes(q)).map(([slug,p])=>({slug,title:p.title})):library.roots;results.innerHTML=found.length?referenceCards(found):'<p class="local-no-results">No reference documents match your search.</p>';};
  input.addEventListener('input',search);search();
 }
 function sync(){
  const {name}=currentRoute(),home=name==='home'||name==='front';
  $('#main').hidden=!home;$('.community-banner').hidden=!home;$('.scope-bar').hidden=!home;page.hidden=home;
  $$('#main-nav a').forEach(a=>{const u=new URL(a.href);const active=home?u.pathname==='/':u.pathname.split('/').filter(Boolean)[0]===name;a.classList.toggle('active',active);active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');});
  $('.skip-link')?.setAttribute('href',home?'#main':'#local-page');if(!home)renderSecondary();localizeLinks();
 }
 function go(href,push=true){
  const u=new URL(localHref(href),location.origin);if(u.origin!==location.origin)return;
  $$('dialog[open]').forEach(d=>d.close());if(push)history.pushState(null,'',u.pathname+u.search+u.hash);
  $('#main-nav').classList.remove('expanded');$('.nav-toggle').setAttribute('aria-expanded','false');$('.nav-toggle').setAttribute('aria-label','Show navigation');
  const {name}=currentRoute();if(name==='home'||name==='front'){readURL();render();}sync();window.scrollTo({top:0,behavior:'instant'});if(!page.hidden)$('h1',page)?.focus({preventScroll:true});
 }
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const a=event.target.closest('a[href]');if(!a||a.hasAttribute('data-external')||a.hasAttribute('download'))return;
  const href=localHref(a.getAttribute('href')),u=new URL(href,location.origin);
  if(u.origin!==location.origin||u.pathname==='/welcome.html'||/\.(pdf|png|jpe?g|zip|docx?)$/i.test(u.pathname))return;
  if(a.hasAttribute('data-filter'))return;
  if(u.hash&&u.pathname===location.pathname&&u.search===location.search)return;
  event.preventDefault();go(href);
 });
 document.addEventListener('click',event=>{if(event.target.closest('[data-filter]')&&currentRoute().name!=='home'){history.replaceState(null,'','/');sync();}},true);
 window.addEventListener('popstate',()=>sync());
 new MutationObserver(()=>localizeLinks()).observe(document.body,{childList:true,subtree:true});
 window.AuroNetNavigation={localHref,refresh:sync,go};
 sync();
 fetch('/assets/references.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Reference library unavailable');return r.json();}).then(result=>{library=result;libraryReady=true;sync();}).catch(()=>{libraryReady=true;if(currentRoute().name==='references'){page.innerHTML=header('References','')+emptyPage('Reference library could not load','Please refresh this page and try again.');}});
})();
