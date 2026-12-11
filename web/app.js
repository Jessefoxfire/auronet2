const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const external = 'target="_blank" rel="noopener noreferrer"';
const state = {scope:'public', tab:'latest', filter:'all', query:'', sort:'commented', expanded:new Set()};
let data,postsReady=false,managedPosts=[];
let newsletterIssues=[];
let publishingGroups = [];
let episodes = [];
let radioStart = 0;
const panel = $('#feed-panel');
const isPrivatePath = () => location.pathname.includes('/member');
const normal = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
function readURL() {
 const params = new URLSearchParams(location.search);
 state.scope = params.has('scope') ? (params.get('scope') === 'private' ? 'private' : 'public') : (isPrivatePath() ? 'private' : 'public');
 state.tab = ['latest','hot','comments'].includes(params.get('tab')) ? params.get('tab') : 'latest';
 state.filter = ['Announcement','Report','Newsletter','Discussion','Question','News','General'].includes(params.get('filter')) ? params.get('filter') : 'all';
 state.query = params.get('q') || '';
 state.sort = params.get('sort') === 'viewed' ? 'viewed' : 'commented';
}
function writeURL() {
 const params = new URLSearchParams();
 if(state.scope !== 'public' || isPrivatePath()) params.set('scope',state.scope);
 if(state.tab !== 'latest') params.set('tab',state.tab);
 if(state.filter !== 'all') params.set('filter',state.filter);
 if(state.query) params.set('q',state.query);
 if(state.tab === 'hot' && state.sort === 'viewed') params.set('sort','viewed');
 history.replaceState(null,'',location.pathname + (params.size ? '?' + params : ''));
}
function setState(change) { Object.assign(state,change); state.expanded.clear(); writeURL(); render(); }
function matches(post) {return (state.filter === 'all' || state.filter === post.type) && (!state.query || normal([post.title,post.body,post.author,post.type].join(' ')).includes(normal(state.query)));}
function postActivityMarkup(post){
 if(!/^[a-f0-9-]{36}$/.test(post.id||''))return '';
 const comments=Math.max(0,Number(post.commentCount)||0),reactions=Math.max(0,Number(post.reactionCount)||0),url=post.url||'/posts/'+post.id+'/';
 return `<a class="conversation-count ${comments?'has-activity':''}" href="${escapeHTML(url)}#comments" aria-label="${comments} ${comments===1?'comment':'comments'}"${comments?` data-comment-preview="${escapeHTML(post.id)}"`:''}>${icon('chat')}<span>${comments}</span><span class="conversation-count-label">${comments===1?'comment':'comments'}</span>${comments?'<span class="comment-hover-preview" role="tooltip" hidden></span>':''}</a>${reactions?`<a class="conversation-count has-reactions" href="${escapeHTML(url)}#reactions" aria-label="${reactions} ${reactions===1?'reaction':'reactions'}"><span aria-hidden="true">♡</span><span>${reactions}</span><span class="conversation-count-label">${reactions===1?'reaction':'reactions'}</span></a>`:''}`;
}
function postAuthorAvatar(post){
 const initials=(post.author||'Member').split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join(''),avatar=post.authorAvatar;
 return `<span class="group-initial post-author-avatar" aria-hidden="true">${avatar?.src?`<img src="${escapeHTML(avatar.src)}" alt="" width="34" height="34" loading="eager" decoding="async" data-author-avatar data-initials="${escapeHTML(initials)}">`:avatar?.emoji?`<span class="post-avatar-emoji">${escapeHTML(avatar.emoji)}</span>`:escapeHTML(initials)}</span>`;
}
function row(post) {
 const publishHere=post.type==='General'&&['Admin','Moderator','User'].includes(window.AuroSecurity.session?.role)?'/compose/?type=Article'+(post.visibility==='Private'?'&visibility=Private'+(post.group?'&group='+encodeURIComponent(post.group):''):''):'';
 // The News & Announcements heading already identifies these two post types.
 const typeBadge=['News','Announcement'].includes(post.type)?'':`<span class="post-badge ${escapeHTML(post.type.toLowerCase())}">${escapeHTML(post.type==='Blog'?'Social':post.type)}</span>`;
 const thumbnail=post.image?`<a class="post-thumbnail" href="${escapeHTML(post.url)}" ${external} aria-label="Open ${escapeHTML(post.title)}"><img src="${escapeHTML(post.image)}" alt="" loading="eager" decoding="async" width="76" height="60"></a>`:'';
 return `<article class="post-row${thumbnail?' has-post-thumbnail':''}"><${post.authorUrl?'a':'div'} class="post-author" ${post.authorUrl?`href="${escapeHTML(post.authorUrl)}" ${external}`:''}>${postAuthorAvatar(post)}<span>${!post.authorUrl&&post.canContactAuthor?(window.AuroMemberContact?.author(post.author,post.id,null,true)??escapeHTML(post.author)):escapeHTML(post.author)}</span></${post.authorUrl?'a':'div'}><div class="post-info"><div class="post-info-copy"><a class="post-title" href="${escapeHTML(post.url)}" ${external}>${escapeHTML(post.title)}</a><div class="post-row-meta"><span class="post-date">${escapeHTML(post.date)}</span><span class="post-activity" data-post-activity="${escapeHTML(post.id||'')}">${postActivityMarkup(post)}</span></div></div></div>${thumbnail}${publishHere?'<div class="post-row-publish">':''}${typeBadge}${publishHere?`<a class="post-publish-here" href="${escapeHTML(publishHere)}">Publish</a></div>`:''}</article>`;
}
function publicationPlacement(type,privateGroup=false){
 if(type==='Paste & publish')return 'Create a single item from a graphic, or review multiple stories before publishing.';
 if(privateGroup)return 'Appears in your group’s private feed, visible only to its members.';
 if(type==='Good news & thank you notes'||type==='Good news')return 'Appears in Good news & thank you, and on the Good news page.';
 if(type==='Blog'||type==='AuroSocial')return 'Appears only in AuroSocial. Use Share to community to add a separate post to Community conversations.';
 if(['News','Announcement'].includes(type))return 'Appears in News & Announcements.';
 if(['Report','Newsletter'].includes(type))return 'Appears in Reports & Newsletters.';
 return 'Choose a post type to publish in News & Announcements, Community conversations, or Reports & Newsletters.';
}
function section(title,posts,id,showEmpty=false) {
 const add=id==='announcements'&&['Admin','Moderator','User'].includes(window.AuroSecurity.session?.role)?'<a class="section-add-post" href="/compose/?type=Report">Add post</a>':'';
 const heading=`<div class="post-section-heading"><h2>${escapeHTML(title)}</h2><span class="section-count" aria-label="${posts.length} posts">${posts.length}</span>${add}</div>`;
 if(!posts.length){if(id==='announcements')return showEmpty?`<section class="post-section post-section-empty" aria-label="${escapeHTML(title)}">${heading}</section>`:'';return showEmpty?`<section class="post-section discussions" aria-label="${escapeHTML(title)}">${heading}<div class="empty-state">${icon('file')}<h2>No posts yet</h2><p>No discussions, questions or general posts to display.</p></div></section>`:'';}
 const isExpanded=state.expanded.has(id),visible=isExpanded?posts:posts.slice(0,8);
 return `<section class="post-section ${id==='discussions'?'discussions':''}" aria-label="${escapeHTML(title)}">${heading}<div class="posts-list">${visible.map(row).join('')}</div><div class="list-footer"><span>Showing ${visible.length} of ${posts.length} posts</span>${posts.length>8?`<button class="show-more" data-expand="${id}" aria-expanded="${isExpanded}">${isExpanded?'Show fewer':'Show more posts'} ${icon('down')}</button>`:''}</div></section>`;
}

function empty(title,description,iconName='chat',link='',label='Open original Auronet') {
 return `<div class="empty-state">${icon(iconName)}<h2>${escapeHTML(title)}</h2><p>${escapeHTML(description)}</p>${link?`<a href="${escapeHTML(link)}" ${external}>${escapeHTML(label)}</a>`:`<button data-reset>Clear filters</button>`}</div>`;
}
let groupPosts = [];
let snapshotGroupPosts = [];
let issues = [];
function render() {
 if(!data||!postsReady) return;
 $$('.scope-tab').forEach(button=>{const selected=button.dataset.scope===state.scope;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
 $$('.feed-tabs button').forEach(button=>{const selected=button.dataset.tab===state.tab;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;});
 panel.setAttribute('aria-labelledby','tab-'+state.tab);
 const latest=state.tab==='latest',publicBoard=state.scope==='public',filtered=state.filter!=='all'||!!state.query;
 const caption=$('[data-feed-query-caption]');caption.textContent=state.query?'Post results for “'+state.query+'”':filtered?state.filter+' posts':'';
 $('[data-feed-query-summary]').hidden=!filtered;
 $('[data-private-post-filters]').hidden=publicBoard||!latest;
 const rundown=$('[data-daily-rundown]'),rundownHtml=publicBoard&&latest&&!filtered?window.AuroCommunityNews?.rundownMarkup(data.news||[])||'':'';
 if(rundown){
  rundown.hidden=!rundownHtml;
  if(rundown.dataset.markup!==rundownHtml){rundown.innerHTML=rundownHtml;rundown.dataset.markup=rundownHtml;window.AuroCommunityNews?.bindRundown(rundown,data.news||[]);}
 }
 window.AuroChatroom?.homeSpotlight($('[data-chatroom-spotlight]'),publicBoard&&latest&&!filtered);
 window.AuroMarketplace?.homeCarousel($('[data-home-market-carousel]'),publicBoard&&!filtered&&/^\/(?:front\/?)?$/.test(location.pathname)&&['Admin','Moderator','User'].includes(window.AuroSecurity.session?.role));
 $('#type-filter').value=state.filter;
 $('#feed-eyebrow').textContent=state.scope==='private'?'YOUR GROUPS, YOUR COMMUNITY':'THE COMMUNITY BOARD';
 document.title=(state.scope==='private'?'Home — Private':state.tab==='hot'?'Hot Topics':state.tab==='comments'?'Latest Comments':'Home')+' | Auronet2';
 if(state.tab==='hot'){
  panel.innerHTML=`<div class="topic-sorts" role="group" aria-label="Topic ranking"><button data-sort="commented" class="${state.sort==='commented'?'selected':''}" aria-pressed="${state.sort==='commented'}">Most commented</button><button data-sort="viewed" class="${state.sort==='viewed'?'selected':''}" aria-pressed="${state.sort==='viewed'}">Most viewed</button></div>${empty('No hot topics this month','There are no '+(state.sort==='viewed'?'most-viewed':'most-commented')+' topics to show for the last month.','chat')}`;
 } else if(state.tab==='comments'){
  renderLatestComments();
 } else if(state.scope==='private'){
  const posts=groupPosts.filter(matches);
  const matchingIssues=issues.filter(issue=>(!state.query||normal([issue.title,issue.group].join(' ')).includes(normal(state.query)))&&(state.filter==='all'||state.filter==='General'));
  const expanded=state.expanded.has('issues');
  panel.innerHTML=`<p class="private-note">${icon('lock')} Visible to you and your group members only.</p>${posts.length?section('All posts from my groups',posts,'private'):empty('No matching group posts','Try another search or clear the filters.','users')}<section class="private-issues"><h2>Issues in my groups</h2>${matchingIssues.length?matchingIssues.slice(0,expanded?100:4).map(issue=>`<article class="issue-row"><span>${escapeHTML(issue.group)} · ${escapeHTML(issue.date)}</span><a href="${issue.url}" ${external}>${escapeHTML(issue.title)}</a></article>`).join(''):'<p class="section-description">No matching issues.</p>'}${matchingIssues.length>4?`<button class="show-more" data-expand="issues" aria-expanded="${expanded}">${expanded?'Show fewer':'Show more issues'} ${icon('down')}</button>`:''}</section><section class="private-issues"><h2>My issues</h2><p class="section-description">You haven’t posted any issues.</p><a class="text-button" href="/issues" ${external}>Browse all issues</a></section>`;
 } else {
  const newsletters=window.AuroNewsletterSearch?.feedRows(newsletterIssues)||[];
  const announcements=[...data.announcements,...newsletters].filter(matches).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)),discussions=data.discussions.filter(matches);
  const news=(data.news||[]).filter(matches);
  const showEmptySections=state.filter==='all'&&!state.query;
  panel.innerHTML=(window.AuroCommunityNews?.markup(news)||'')+section('Community conversations',discussions,'discussions',showEmptySections)+section('Reports & Newsletters',announcements,'announcements',showEmptySections);
  const newsletter=state.query&&['all','Newsletter'].includes(state.filter)?window.AuroNewsletterSearch?.markup(state.query)||'':'';
  if(!news.length&&!announcements.length&&!discussions.length&&!showEmptySections&&!newsletter)panel.innerHTML=empty('No posts found','Try a different phrase or clear your post filters.','search');
  panel.innerHTML+=newsletter;
  if(state.filter==='all')panel.innerHTML+=window.AuroExternalNews?.feedMarkup()||'';
  window.AuroCommunityNews?.bind(panel,news);
 }
 const externalNewsRoot=panel.querySelector('[data-external-news]');if(externalNewsRoot)window.AuroExternalNews?.bindFeed(externalNewsRoot,state.query);
 panel.setAttribute('aria-busy','false');
 window.AuroNetNavigation?.refresh();
}
function renderLatestComments(){
 panel.innerHTML='<h2 class="view-heading">Latest comments</h2><div data-latest-comments></div><p data-latest-comments-status role="status"></p><button class="show-more" type="button" data-older-comments hidden>Show older comments</button><div class="guidelines-note">A reminder for our conversations: reflect before speaking, keep a calm tone, and contribute with care.</div>';
 const list=$('[data-latest-comments]',panel),status=$('[data-latest-comments-status]',panel),more=$('[data-older-comments]',panel);
 let cursor=null,loaded=false;
 const scope=state.scope==='private'?'private':'all';
 async function load(){
  more.disabled=true;status.textContent=loaded?'Loading older comments…':'Loading comments…';list.setAttribute('aria-busy','true');
  try{
   const params=new URLSearchParams({scope});if(cursor)params.set('before',cursor);
   const result=await window.AuroSecurity.request('/api/latest-comments?'+params);
   if(!list.isConnected)return;
   list.insertAdjacentHTML('beforeend',result.comments.map(comment=>{
    const when=new Date(comment.createdAt),date=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(when),id=encodeURIComponent(comment.post.id),href=(comment.kind==='news'?'/news/':'/posts/')+id+'/#comments';
    return `<article class="news-comment"><header><strong>${escapeHTML(comment.author||'Community member')}</strong> · <time datetime="${when.toISOString()}">${escapeHTML(date)}</time></header><p>${escapeHTML(comment.text||'Shared an attachment.')}</p><a href="${href}">On: ${escapeHTML(comment.post.title||'Community post')}</a></article>`;
   }).join(''));
   loaded=true;cursor=result.next;
   status.textContent=list.childElementCount?(cursor?'':'You’re all caught up.'):'No comments yet.';
   more.hidden=!cursor;more.textContent='Show older comments';
  }catch{
   if(!list.isConnected)return;
   status.textContent='Couldn’t load comments. Please try again.';more.hidden=false;more.textContent='Try again';
  }finally{
   if(list.isConnected){more.disabled=false;list.setAttribute('aria-busy','false');}
  }
 }
 if(!['Admin','Moderator','User'].includes(window.AuroSecurity.session?.role)){status.textContent='Sign in with an approved account to see comments.';return;}
 more.onclick=load;load();
}
function renderSidebar(){
 const good=data.goodNews || [];
 $('#good-news-links').innerHTML=good.length ? good.slice(0,3).map(link=>`<a href="${escapeHTML(link.href)}" ${external}>${escapeHTML(link.text)}</a>`).join('') : '<p>No posts yet.</p>';
 $('.good-news .side-more').hidden=!good.length;
 $('.good-news .side-more').style.display=good.length?'':'none';
 const groups=data.workingGroups || [];
 const addGroup=$('[data-admin-add-group]');if(addGroup){addGroup.hidden=window.AuroSecurity.session?.role!=='Admin';addGroup.onclick=()=>window.AuroGroups.openCreate();}
 $('#working-group-links').innerHTML=groups.length ? groups.map(link=>`<a href="${escapeHTML(link.href)}" ${external}>${escapeHTML(link.text)}</a>`).join('') : '<p>No working groups to display.</p>';
 $('.groups-more').hidden=!groups.length;
 $('.groups-more').style.display=groups.length?'':'none';
}
$$('.scope-tab').forEach(button=>button.addEventListener('click',()=>setState({scope:button.dataset.scope,tab:'latest',filter:'all',query:''})));
$$('.feed-tabs button').forEach(button=>button.addEventListener('click',()=>setState({tab:button.dataset.tab})));
$('.feed-tabs').addEventListener('keydown',event=>{
 const buttons=$$('.feed-tabs button');const index=buttons.indexOf(document.activeElement);if(index<0)return;
 let next;if(event.key==='ArrowRight')next=(index+1)%buttons.length;else if(event.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;
 event.preventDefault();buttons[next].click();buttons[next].focus();
});
$('[data-clear-feed-query]').addEventListener('click',()=>{setState({query:'',filter:'all'});$('.header-search').focus();});
$('#type-filter').addEventListener('change',event=>setState({filter:event.target.value,tab:'latest'}));
$$('[data-filter]').forEach(button=>button.addEventListener('click',event=>{event.preventDefault();setState({filter:button.dataset.filter,tab:'latest',scope:'public',query:''});$('#main-nav').classList.remove('expanded');$('.nav-toggle').setAttribute('aria-expanded','false');$('.nav-toggle').setAttribute('aria-label','Show navigation');$('#main').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}));
panel.addEventListener('click',event=>{
 const expand=event.target.closest('[data-expand]');if(expand){const key=expand.dataset.expand;state.expanded.has(key)?state.expanded.delete(key):state.expanded.add(key);render();$(`[data-expand="${key}"]`,panel)?.focus({preventScroll:true});}
 const reset=event.target.closest('[data-reset]');if(reset)setState({query:'',filter:'all'});
 const sort=event.target.closest('[data-sort]');if(sort)setState({sort:sort.dataset.sort});
});
$('.groups-more').addEventListener('click',event=>{const expanded=$('.groups-card').classList.toggle('expanded');event.target.textContent=expanded?'Show fewer groups':'Show all groups';event.target.setAttribute('aria-expanded',String(expanded));});
const publishDialog=$('.publish-dialog'),searchDialog=$('.search-dialog');
$('.account-actions>.publish-button').addEventListener('click',()=>{if(window.AuroSecurity.session?.role==='Visitor'){if(window.AuroSecurity.session.authenticated)window.AuroNetNavigation.go('/account/');else $('.sign-in-dialog').showModal();return;}publishDialog.showModal();});
const setSearchMode=window.AuroUnifiedSearch.bind(searchDialog,{
 posts:()=>postsReady?managedPosts:window.AuroSecurity.request('/api/content').then(result=>result.posts),
 references:async()=>{const response=await fetch('/assets/references.json',{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Reference library unavailable');return response.json();}
});
window.AuroUnifiedSearch.bindLaunchers(searchDialog,setSearchMode);
$$('dialog').forEach(dialog=>{
 $$('[data-close]',dialog).forEach(button=>button.addEventListener('click',()=>dialog.close()));
 dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();});
});
$$('[name="publish-as"]').forEach(radio=>radio.addEventListener('change',()=>{
 if(radio.value==='group'){
  $('#publish-options').innerHTML='<div class="group-selector"><label for="publish-group">Select your group</label><div class="select-wrap"><select id="publish-group"><option value="">Select a group</option>'+publishingGroups.map(group=>`<option value="${escapeHTML(group.value)}">${escapeHTML(group.name)}</option>`).join('')+'</select>'+icon('down')+'</div></div><div id="group-types"></div>';
  $('#publish-group').addEventListener('change',event=>{
   const group=publishingGroups.find(item=>item.value===event.target.value);
   $('#group-types').innerHTML=group?'<div class="publish-types">'+group.links.map(link=>`<a href="${escapeHTML(link.url)}" ${external}><span><strong>${escapeHTML(link.label)}</strong><small>${link.label==='Article'?'Announcements, discussions, reports, newsletters & general posts.':'Personal views, ideas, literature, and experiences.'}</small><small class="publish-placement">${escapeHTML(publicationPlacement(link.label,true))}</small></span>${icon('chevron')}</a>`).join('')+'</div>':'';
  });
 }else{
  const types=[['Good news & thank you notes','Celebrate good things happening in the community.','/node/add/thank-you?format=lightbox2'],['Article','Announcements, discussions, reports, newsletters & general posts.','/node/add/article?gids%5B%5D=134&format=lightbox2'],['AuroSocial','Share a moment, photo, thought, or story.','/aurosocial/']];
  if(window.AuroSecurity.session?.role==='Admin')types.push(['Paste & publish','Create one item from an image, or split and review multiple stories.','/admin/paste-publish/']);
  $('#publish-options').innerHTML='<div class="publish-types">'+types.map(type=>`<a href="${escapeHTML(type[2])}" ${external}><span><strong>${escapeHTML(type[0])}</strong><small>${escapeHTML(type[1])}</small><small class="publish-placement">${escapeHTML(publicationPlacement(type[0]))}</small></span>${icon('chevron')}</a>`).join('')+'</div>';
 }
}));
$('.nav-toggle').addEventListener('click',event=>{const button=event.currentTarget;const expanded=$('#main-nav').classList.toggle('expanded');button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',expanded?'Hide navigation':'Show navigation');});
window.auronetScrollToTop=(behavior='instant')=>{const port=document.querySelector('.home-scrollport');port?.scrollTo({top:0,behavior});window.scrollTo({top:0,behavior});};
$('.back-top').addEventListener('click',()=>window.auronetScrollToTop(matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'));
window.addEventListener('popstate',()=>{readURL();render();});
document.addEventListener('click',event=>{const account=$('.account-menu');if(!account.contains(event.target))account.open=false;});
readURL();
window.AuroSecurity.ready.then(session=>{
 data={announcements:[],discussions:[],goodNews:[],workingGroups:[],allContent:[]};
 // Posts are the first independent request. Slow secondary sections cannot hold the feed open.
 window.refreshManagedContent().catch(error=>{window.AuroSocial?.fail(error);panel.setAttribute('aria-busy','false');panel.innerHTML=empty('The feed could not load','Please refresh the page and try again.','chat','/front');});
 if(session.role!=='Visitor'){
  window.refreshPublishingGroups().catch(()=>{});
  window.AuroSecurity.request('/api/private-feed').then(value=>{snapshotGroupPosts=value.posts;issues=value.issues;paintManagedPosts();}).catch(()=>{});
 }
 fetch('/assets/radio-episodes.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Radio unavailable');return r.json();}).then(value=>{episodes=value;renderRadio();}).catch(()=>{});
 window.AuroSecurity.request('/api/news-notes/issues').then(value=>{newsletterIssues=value.issues;window.AuroNewsletterSearch?.updateCard(newsletterIssues);render();}).catch(()=>{});
 window.AuroSecurity.request('/api/site-copy').then(window.applySiteCopy).catch(()=>{});
}).catch(()=>{panel.setAttribute('aria-busy','false');panel.innerHTML=empty('The feed could not load','Please refresh the page and try again.','chat','/front');});

function renderRadio() {
 const count=matchMedia('(max-width:760px)').matches?2:matchMedia('(max-width:1100px)').matches?4:6;
 radioStart=Math.min(radioStart,Math.max(0,episodes.length-count));
 const shown=episodes.slice(radioStart,radioStart+count);
 $('#radio-episodes').innerHTML=shown.map(episode=>`<a class="radio-card" href="${escapeHTML(episode.url)}" ${external}><img src="${escapeHTML(episode.image)}" alt="" loading="lazy"><div><div class="radio-meta"><span class="eyebrow">AUROVILLE RADIO TV</span>${episode.publishedDate?`<time class="radio-date" datetime="${escapeHTML(episode.publishedDate)}">${escapeHTML(new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(episode.publishedDate+'T00:00:00Z')))}</time>`:''}</div><h3>${escapeHTML(episode.title)}</h3><span class="radio-listen">Listen to episode</span></div></a>`).join('');
 $('#radio-position').textContent=episodes.length?`${radioStart+1}–${Math.min(radioStart+count,episodes.length)} of ${episodes.length} episodes`:'';
 $('#radio-previous').disabled=radioStart===0;
 $('#radio-next').disabled=radioStart+count>=episodes.length;
}
$('#radio-previous').addEventListener('click',()=>{radioStart=Math.max(0,radioStart-1);renderRadio();});
$('#radio-next').addEventListener('click',()=>{radioStart++;renderRadio();});
window.addEventListener('resize',()=>{if(episodes.length)renderRadio();});

// A single, frame-scheduled highlight follows the pointer on interactive surfaces.
const glowPreference = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
let glowFrame = 0;
let glowTarget = null;
let glowPoint = null;
document.addEventListener('pointermove', event => {
 if (!glowPreference.matches || event.pointerType !== 'mouse') return;
 const target = event.target.closest('.side-card, .post-row, .radio-card, .publish-button');
 if (!target) return;
 glowTarget = target;
 glowPoint = {x:event.clientX,y:event.clientY};
 if (glowFrame) return;
 glowFrame = requestAnimationFrame(() => {
  glowFrame = 0;
  if (!glowTarget?.isConnected || !glowPoint) return;
  const bounds = glowTarget.getBoundingClientRect();
  glowTarget.style.setProperty('--glow-x', (glowPoint.x - bounds.left) + 'px');
  glowTarget.style.setProperty('--glow-y', (glowPoint.y - bounds.top) + 'px');
 });
}, {passive:true});

window.applySiteCopy=copy=>{const title=$('.banner-intro h1');if(title){title.replaceChildren(document.createTextNode(copy.headline),document.createElement('br'));const accent=document.createElement('span');accent.textContent=copy.accent;title.append(accent);}$('.banner-intro>p').textContent=copy.tagline;$('.banner-inner blockquote p').textContent=copy.quote;const cite=$('.banner-inner cite');cite.textContent=copy.quoteAuthor;if(copy.quoteSourceUrl){try{const source=new URL(copy.quoteSourceUrl);if(source.protocol==='https:'&&['library.sriaurobindoashram.org','www.sriaurobindoashram.org'].includes(source.hostname)){const link=document.createElement('a');link.href=source.href;link.target='_blank';link.rel='noopener noreferrer';link.dataset.external='';link.textContent=copy.quoteAuthor;link.title=copy.quoteSourceTitle||'Read the original quote';cite.replaceChildren(link);}}catch{}}window.dispatchEvent(new CustomEvent('auronet:quote',{detail:copy}));};
function paintManagedPosts(){if(!data||!postsReady)return;const posts=managedPosts.map(p=>({...p,author:p.author||'Community team',authorUrl:'',url:'/posts/'+p.id+'/',date:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'}).format(new Date(p.storyDate?p.storyDate+'T12:00:00Z':p.updatedAt))}));data.allContent=posts;const publicPosts=posts.filter(p=>p.visibility==='Public');data.announcements=publicPosts.filter(p=>['Report','Newsletter'].includes(p.type));data.news=publicPosts.filter(p=>['News','Announcement'].includes(p.type));data.discussions=publicPosts.filter(p=>['Discussion','Question','General'].includes(p.type));data.goodNews=publicPosts.filter(p=>p.type==='Good news').map(p=>({href:p.url,text:p.title}));groupPosts=[...snapshotGroupPosts,...posts.filter(p=>p.visibility==='Private')];renderSidebar();render();window.dispatchEvent(new CustomEvent('auronet:content',{detail:{posts:managedPosts}}));}
window.refreshManagedContent=async()=>{if(!data)return;const result=await window.AuroSecurity.request('/api/content');managedPosts=result.posts;postsReady=true;paintManagedPosts();};
// The server's committed post is authoritative: show it without another full-feed round trip.
window.applyManagedPost=post=>{if(!data||!post)return;const previous=managedPosts.find(p=>p.id===post.id);post={commentCount:previous?.commentCount||0,reactionCount:previous?.reactionCount||0,...post};managedPosts=managedPosts.filter(p=>p.id!==post.id);if(post.status==='Published')managedPosts.unshift(post);managedPosts.sort((a,b)=>b.updatedAt-a.updatedAt);postsReady=true;paintManagedPosts();};

window.refreshPublishingGroups=async()=>{publishingGroups=await window.AuroSecurity.request('/api/groups');if(data){data.workingGroups=publishingGroups.map(g=>({href:'/groups/'+encodeURIComponent(g.value)+'/',text:g.name}));renderSidebar();}};

window.updatePostActivity=(id,activity)=>{let selected;for(const posts of [managedPosts,data?.allContent||[],groupPosts])for(const post of posts)if(post.id===id){Object.assign(post,activity);selected=post;}if(selected)document.querySelectorAll('[data-post-activity]').forEach(node=>{if(node.dataset.postActivity===id)node.innerHTML=postActivityMarkup(selected);});window.dispatchEvent(new CustomEvent('auronet:activity',{detail:{id,activity}}));};

async function showCommentPreview(link){
 const preview=link.querySelector('.comment-hover-preview');if(!preview||preview.dataset.loaded==='true'||preview.dataset.loading==='true')return;
 preview.dataset.loading='true';preview.textContent='Loading comments…';preview.hidden=false;
 try{
  const result=await window.AuroSecurity.request('/api/posts/'+encodeURIComponent(link.dataset.commentPreview)+'/comments?preview=1');
  if(!link.isConnected)return;
  preview.replaceChildren();
  if(!result.comments?.length){preview.textContent='No comments yet.';}else for(const comment of result.comments){
   const item=document.createElement('span'),author=document.createElement('strong'),body=document.createElement('span');item.className='comment-hover-item';author.textContent=comment.author||'Community member';body.textContent=comment.text||'Photo comment';item.append(author,body);preview.append(item);
  }
  preview.dataset.loaded='true';
 }catch{if(link.isConnected)preview.textContent='Comments unavailable.';}
 finally{delete preview.dataset.loading;}
}
document.addEventListener('pointerover',event=>{if(event.pointerType!=='mouse')return;const link=event.target.closest?.('[data-comment-preview]');if(link&&!link.contains(event.relatedTarget))showCommentPreview(link);});
document.addEventListener('focusin',event=>{const link=event.target.closest?.('[data-comment-preview]');if(link)showCommentPreview(link);});

document.addEventListener('error',event=>{const image=event.target;if(image.matches?.('img[data-author-avatar]'))image.parentElement.textContent=image.dataset.initials;},true);
window.addEventListener('auronet:profile-updated',event=>{managedPosts=managedPosts.map(post=>post.isAuthor&&!post.sourceId?{...post,authorAvatar:event.detail.avatar}:post);paintManagedPosts();});
