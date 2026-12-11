/* Internal pages share the Auronet2 header and never open the legacy HTML site. */
(() => {
 const securityBadge=document.querySelector('.header-security');
 if(securityBadge){
  securityBadge.setAttribute('aria-label','Privacy and Security: protected accounts. Click to learn more.');
  securityBadge.title='Protected accounts · Click to learn more';
  const minimizeBadge=()=>setTimeout(()=>securityBadge.classList.add('is-compact'),8000);
  if(document.readyState==='complete')minimizeBadge();
  else window.addEventListener('load',minimizeBadge,{once:true});
 }
 const page=$('#local-page');let library={roots:[],pages:{}},libraryReady=false,libraryTask,draftsTask;
 const trimmed=path=>path.replace(/\/+$/,'')||'/';
 const draftKey='auronet2-local-drafts-v1';
 let accountDrafts=[],draftsReady=false,draftError='';
 const drafts=()=>accountDrafts;
 const oldDrafts=()=>{try{const saved=JSON.parse(localStorage.getItem(draftKey)||'[]');return Array.isArray(saved)?saved.filter(d=>d&&typeof d.title==='string'&&typeof d.body==='string').slice(0,100):[];}catch{return [];}};
 function loadDrafts(){if(draftsTask)return draftsTask;draftsTask=(async()=>{try{accountDrafts=(await window.AuroSecurity.request('/api/drafts')).drafts;draftsReady=true;draftError='';}catch(error){draftError=error.message;}if(['drafts','compose'].includes(currentRoute().name))renderSecondary();})().finally(()=>draftsTask=null);return draftsTask;}
 function localHref(value){
  let url;try{url=new URL(value,location.origin);}catch{return '/';}
  if(url.hostname==='aiis.auroville.org.in'&&trimmed(url.pathname)==='/bazaar')return '/buy-sell-donate/';
  if(url.hostname!==location.hostname&&url.hostname!=='auronet.auroville.biz')return value;
  const p=trimmed(url.pathname);
  if(p.startsWith('/sites/')||p.startsWith('/printpdf/')||/\.(pdf|docx?|xlsx?|zip|png|jpe?g)$/i.test(p))return value;
  if(p==='/directory/userlist'||p==='/directory'&&!url.search)return '/?search=1';
  const fixed={'/bazaar':'/buy-sell-donate/','/front':'/','/front/member':'/?scope=private','/page/references':'/references/','/page/about-auroville':'/about/','/auronet-guidelines':'/guidelines/','/page/help':'/help/','/good-news-thank-you-notes':'/good-news/','/hot-topics':'/?tab=hot','/most-viewed':'/?tab=hot&sort=viewed','/issues':'/issues/','/blog':'/aurosocial/','/blogs':'/aurosocial/','/social':'/aurosocial/'};
  if(fixed[p])return fixed[p]+(p==='/social'||p==='/blogs'||p==='/blog'?url.search+url.hash:'');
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
   if(u.hostname==='auronet.auroville.biz'||u.origin===location.origin||u.hostname==='aiis.auroville.org.in'&&trimmed(u.pathname)==='/bazaar'){
    const next=localHref(a.getAttribute('href'));
    if(!/^https?:/.test(next)){a.setAttribute('href',next);a.removeAttribute('target');a.removeAttribute('rel');}
   }
  });
 }
 const titleMap={chatroom:'Chatroom',news:'Auroville in the news',notifications:'Notification preferences',moderation:'Join applications','news-notes':'News & Notes',library:'Library','privacy-security':'Privacy & Security',references:'References',about:'About Auroville',groups:'Groups',blogs:'AuroSocial',social:'AuroSocial',aurosocial:'AuroSocial',bazaar:'MarketPlace','buy-sell-donate':'MarketPlace',directory:'Directory',events:'Events',admin:'Administration',guidelines:'Community guidelines',help:'Help',profile:'My profile',security:'Security & backups',drafts:'My drafts',compose:'Create a post','good-news':'Good news & thank you',issues:'Group issues',posts:'Community post',resources:'Resources'};
 function currentRoute(){const bits=location.pathname.split('/').filter(Boolean);return {name:bits[0]||'home',slug:bits[1]||''};}
 function header(title,description,parent='',aside=''){
  return `<nav class="page-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>${parent?'<a href="/references/">References</a><span>/</span>':''}<span>${escapeHTML(title)}</span></nav><div class="local-page-heading"><div><span class="eyebrow">AUROVILLE COLLECTIVE</span><h1 tabindex="-1">${escapeHTML(title)}</h1><p>${escapeHTML(description)}</p></div>${aside||icon('file')}</div>`;
 }
 function emptyPage(title,text,iconName='file'){return `<div class="local-empty">${icon(iconName)}<h2>${escapeHTML(title)}</h2><p>${escapeHTML(text)}</p><a class="local-action" href="/">Back to the community board</a></div>`;}
 function referenceCards(items){return items.map((item,i)=>`<a class="reference-card tone-${i%4}" href="${escapeHTML(item.href||'/references/'+item.slug+'/')}"><span class="reference-icon">${icon('file')}</span><span><strong>${escapeHTML(item.title)}</strong><small>Browse documents and information</small></span>${icon('chevron')}</a>`).join('');}
 function renderReferences(slug){
  if(!libraryReady)return header('References','Documents and knowledge for our community.')+'<p class="loading-state">Loading reference library…</p>';
  if(slug){
   const doc=library.pages[slug];
   if(!doc)return header('Reference document','',true)+emptyPage('Document not available','This document has not been added to Auronet2 yet.');
   return header(doc.title,'Reference library',true)+`<div class="reference-layout"><article class="reference-document">${doc.html||'<p>No document text is available.</p>'}${doc.children.length?'<h2 class="related-title">In this section</h2><div class="related-links">'+referenceCards(doc.children)+'</div>':''}</article><aside class="reference-sidebar"><h2>Reference categories</h2>${library.roots.map(r=>`<a class="${slug===r.slug?'selected':''}" href="/references/${r.slug}/">${escapeHTML(r.title)}</a>`).join('')}</aside></div>`;
  }
  const query=new URLSearchParams(location.search).get('q')||'',q=normal(query.trim());
  const found=q?Object.entries(library.pages).filter(([key,item])=>!['about','help','guidelines'].includes(key)&&normal(item.title+' '+item.html.replace(/<[^>]*>/g,' ')).includes(q)).map(([slug,item])=>({slug,title:item.title})):library.roots;
  const summary=q?'<p class="reference-query-summary">Reference results for “'+escapeHTML(query)+'” · <a href="/references/">Clear results</a></p>':'';
  return header('References','Documents, resources, and knowledge for our shared community.')+summary+'<div id="reference-results" class="reference-grid">'+(found.length?referenceCards(found):'<p class="local-no-results">No reference documents match your search.</p>')+'</div>';
 }
 function draftCards(){return drafts().map(d=>`<a class="draft-card" href="/compose/?draft=${encodeURIComponent(d.id)}"><span class="post-badge">${escapeHTML(d.type)}</span><strong>${escapeHTML(d.title)}</strong><small>Private account draft · ${escapeHTML(d.visibility)}</small></a>`).join('');}
 function composer(){
  const params=new URLSearchParams(location.search),draft=drafts().find(d=>d.id===params.get('draft'));
  if(!draftsReady)return header('Create a post','Share with your community.')+'<p class="loading-state">'+escapeHTML(draftError||'Loading your account…')+'</p>';
  if(params.has('draft')&&!draft)return header('Draft unavailable','')+emptyPage('Draft not found','This draft does not exist in your account.');
  const type=draft?.type||params.get('type')||'Article';
  const groups=publishingGroups.map(g=>`<option value="${escapeHTML(g.value)}">${escapeHTML(g.name)}</option>`).join('');
  return header('Create a post','Make a little space for your thoughts, ideas, and community news.')+`<form id="local-composer" class="local-form" data-draft-id="${escapeHTML(draft?.id||'')}">${window.AuroPostGraphic.markup()}<div class="form-row"><label>Post type<select name="type">${['Article','Announcement','Report','Newsletter','Blog','Good news'].map(t=>`<option value="${t}" ${t.toLowerCase()===type.toLowerCase()?'selected':''}>${t==='Blog'?'Social post':t}</option>`).join('')}</select></label><label>Visibility<select name="visibility"><option ${(draft?.visibility||params.get('visibility')||'Public')==='Public'?'selected':''}>Public</option><option ${(draft?.visibility||params.get('visibility'))==='Private'?'selected':''}>Private</option></select></label></div><label>Group<select name="group"><option value="">As an individual</option>${groups}</select></label><label>Title<input name="title" value="${escapeHTML(draft?.title||'')}" maxlength="180" required></label><label>Your post<textarea name="body" rows="10" maxlength="20000" required>${escapeHTML(draft?.body||'')}</textarea></label>${window.AuroPostEditor.fieldsMarkup(draft)}${window.AuroSecurity.session?.role==='Admin'?'<div class="composer-bulletin-tools"><label class="inline-check"><input type="checkbox" name="important"> Mark as important</label><small>Add this public message to the Community bulletin ticker when published.</small><aside class="ticker-suggestion" hidden><p>This could be useful in the Community bulletin.</p><button type="button" data-use-ticker>Add to ticker</button></aside></div>':''}<div class="form-actions"><button class="local-action" type="submit">Publish</button><span id="publish-status" role="status"></span></div></form>`;
 }
 function renderSecondary(){
  const {name,slug}=currentRoute();if(name==='home'||name==='front')return;
  let html='',selectedPost=null;
  if(['sign-in','create-account','forgot-password','account-action','account'].includes(name))html=window.AuroAccount.markup(name);
  else if(name==='events')html=window.AuroManagement.eventsMarkup();
  else if(name==='moderation')html=window.AuroModeration.markup();
  else if(name==='admin'&&slug==='suggestions')html=header('Suggestion box','Changes, improvements and additions from the community.')+window.AuroSuggestions.inboxMarkup();
  else if(name==='admin')html=window.AuroManagement.adminMarkup(slug);
  else if(name==='news-notes')html=header('News & Notes','Read our weekly community newsletter online.')+window.AuroNewsletterSearch.readerMarkup();
  else if(name==='library')html=header('Library','A community resource.')+'<article class="reference-document"><p>Visit the Auroville Library website.</p><a class="local-action" href="https://library.auroville.org.in/" target="_blank" rel="noopener noreferrer" data-external>Open library website</a></article>';
  else if(name==='references')html=renderReferences(slug);
  else if(name==='compose')html=composer();
  else if(name==='drafts')html=header('My drafts','Ideas you can return to, encrypted in your private account.')+`<div class="page-actions"><a class="local-action" href="/compose/">Create a draft</a> <a class="local-action" href="/security/">Security & backups</a></div>${oldDrafts().length?'<div class="draft-notice">This browser still has earlier local drafts. <button type="button" id="import-browser-drafts" class="restore-button">Import browser drafts to my private account</button><p id="import-status" role="status"></p><small>Import keeps the browser copies. Avoid confidential content on a shared computer.</small></div>':''}<div class="draft-grid">${draftsReady?(draftCards()||emptyPage('No drafts yet','Start a post and save it here to return to later.')):'<p>'+escapeHTML(draftError||'Loading your account…')+'</p>'}</div>`;
  else if(['about','guidelines'].includes(name)){
   const doc=library.pages[name];html=header(titleMap[name],name==='about'?'A shared place. A collective possibility.':'A space for thoughtful participation.')+`<article class="reference-document info-document">${doc?.html||(libraryReady?'<p>This information has not been added yet.</p>':'<p>Loading…</p>')}</article>`;
  }else if(name==='help')html=header('Help','Find your way around Auronet2.')+`<div class="help-grid"><article class="reference-document"><h2>Browse the community</h2><p>Use Public and Private to switch between the community board and your groups. Search and post-type filters narrow the list. Cleared sections show an empty state.</p><h2>Find a reference</h2><p>The reference library brings categories and documents into this design. Search by title or open a category to browse its documents.</p><h2>Save an idea</h2><p>Choose Publish, then a post type, to create a draft. Drafts are encrypted in your private account and can be reopened from My drafts. Saving does not publish them. Visit Security & backups to check backups or restore copies.</p></article><div class="help-links"><a class="reference-card" href="/references/">${icon('file')}<strong>Browse References</strong></a><a class="reference-card" href="/drafts/">${icon('chat')}<strong>My drafts</strong></a><a class="reference-card" href="/guidelines/">${icon('users')}<strong>Community guidelines</strong></a></div></div>`;
  else if(name==='privacy-security')html=header('Privacy & Security','Sign-in required. Protected account information.')+`<div class="security-grid"><article class="reference-document"><span class="security-badge">Protected accounts · Private drafts</span><h2>Who can access this site</h2><p>Sign-in is required to view the community front page, events and all other site content. Only sign-in, account creation and account recovery are accessible before signing in. New applicants receive an account session for checking their request. All community pages require committee approval. No confirmation email is required to apply. Requests are reviewed within 48 hours. Administration, member details, drafts, private group content, reference documents and backups remain protected by sign-in and server permissions. Account access is restricted to approved accounts; creating an account does not grant editing rights. Saving a draft does not publish it.</p><h2>Information stored</h2><p>Firebase Authentication handles email/password registration, sign-in and password recovery. Passwords are sent securely to Firebase and are not saved in the AuroNet database. AuroNet uses an encrypted, HttpOnly account cookie and checks Firebase account status on account requests. New applicants provide their name, email, community, country and community status, and require committee approval before access is enabled. The site uses your sign-in identity to check access. It stores the drafts you choose to save, including their title, text, type and intended visibility. Administrators can manage membership approvals, group permissions, events, published content and home page text. Reference documents and community listings are copied snapshots unless explicitly identified as live.</p><h2>How drafts are protected</h2><p>Hosted traffic uses HTTPS. Draft content is encrypted before it is saved to the database. Encryption keys are held separately in the server’s secret configuration. Encryption is server-managed: the server decrypts a draft only after authorizing the request. New drafts are not written to browser local storage.</p><p>Earlier browser-only drafts may still exist on a device used with an older version. Importing them is optional and keeps the local copies. Avoid leaving confidential drafts on a shared device.</p></article><article class="reference-document"><h2>Backups and recovery</h2><p>Saving a draft creates an encrypted daily account snapshot. Earlier versions of an edited draft are also kept. Backup maintenance retains daily snapshots for 30 days and up to 20 earlier versions per draft; cleanup runs when a new backup or draft version is saved.</p><p>Restore creates additional draft copies without overwriting current drafts. Downloaded backups remain encrypted and depend on the server encryption key for recovery. An independent recovery-key copy still needs to be placed in an approved secrets vault before resident launch.</p><a class="local-action" href="/security/">Manage security and backups</a></article><article class="reference-document"><h2>Protection against unwanted access</h2><p>Account and ownership checks run on the server. The site rejects cross-site write requests, checks post fields, limits request sizes and rates, and restricts scripts and embedded content with browser security policies. Approved members can submit community carousel photos. Photos are resized, image metadata is removed, and only the latest five are shown. Anonymous credit hides your name from other members; your account is still recorded privately for moderation. Replaced photos cannot be viewed through the site and are removed after 30 days during subsequent upload maintenance.</p><p>Security activity records actions, outcomes, times, request identifiers and a pseudonymous account identifier. Draft text and sign-in secrets are excluded from these logs. Activity records older than 90 days are removed during session maintenance. Admin accounts can manage members, events and published content. Moderators can review join applications, approve User access or decline requests; they cannot grant elevated roles. User accounts can access their own drafts and content allowed by their group memberships. The site owner account is protected from role changes.</p><h2>Taking photos</h2><p>The Social camera opens only when you choose Camera. Mobile devices can use their camera capture screen; supported desktop browsers can show a live camera preview. Microphone access is disabled. Closing the preview stops the camera stream. Choosing Take photo uploads a resized JPEG with image metadata removed; it is published only when you post.</p><h2>Profile pictures</h2><p>Members can upload a profile photo or choose an emoji or internet image. Uploaded photos are cropped and resized in the browser, and image metadata is removed before storage. Your selected picture is saved to your account. Internet image searches are sent to Wikimedia Commons; selected internet pictures load from Wikimedia, with a credit link on your profile.</p><h2>Notification preferences</h2><p>You can choose email and device notifications for reactions, comments, community news, events and important bulletins. Suggestion originals and sender details are private to the site owner. Short paraphrases without names may be shown to approved members in the suggestion box. The owner can write these paraphrases within Auronet2. If automatic paraphrasing is enabled, suggestion text is processed through the private AI connection after sender names and contact details are removed. The site owner can also receive new-application alerts and site-wide alerts for posts, comments, reactions, events, listings, groups, news sources and community photos. Total users shows approved accounts. Now online counts members seen on a visible site page within the past two minutes, once per member across tabs and devices. Only a short-lived activity timestamp is stored for this count; names and browsing paths are not shown. Visits today counts member visits since midnight India time. A return after a 30-minute absence starts a new visit; refreshes and multiple tabs do not. Per-member visit counts and the last-seen time are kept for the current day and cleared on a subsequent visit after midnight. Only the combined total is shown. These updates do not extend the sign-in inactivity timeout. Account approval is sent by email before device notifications can be enabled. Phone and desktop notifications require your permission on each browser or installed app. Subscription endpoints and encryption keys are encrypted in account storage. Standard browser push services receive encrypted messages; lock-screen previews contain a generic update rather than post text. Links still require sign-in and permission to view the content. You can turn off a single device without changing email or your other devices.</p><h2>Auroville in the news</h2><p>External headlines are retrieved from Google News on our server without sending your account details to Google. Original reporting stays on its publisher’s website. Reactions and community comments require an approved account. Comments are encrypted in storage and visible to other approved members.</p><h2>Language preferences</h2><p>The language selector translates visible page text for you without changing original posts or anything entered in forms. Names and contact details stay unchanged. Translation uses the site’s private AI connection to OpenAI. Only text needed for translation is sent; passwords and form entries are excluded. Translation results are stored encrypted for up to seven days and the language choice is saved on this device. Automatic translations may contain mistakes; choose English to return to the original text.</p><h2>External services</h2><p>When an Admin chooses AI event assistance, the supplied event text and fields are sent through a private server connection to OpenAI to prepare editable suggestions. The AI key stays in Vercel’s sensitive server environment. It is never included in browser code. AI assistance does not save or publish an event. Server-enforced request limits and output-size limits restrict usage.</p><p>Auronet2 adds no advertising or analytics scripts. Fonts, the live weather embed, event posters, some reference images and links to radio, newsletters and other Auroville services involve external providers. Those providers may receive connection information such as your IP address and apply their own privacy policies. Auronet2 does not include your account identity or draft content in those requests.</p><p><small>Updated 25 November 2026.</small></p></article></div>`;
  else if(name==='security')html=header('Security & backups','Your account, drafts and backups are protected.')+`<div class="security-grid"><article class="reference-document"><span class="security-badge">Approved members · Protected accounts</span><h2>Protected account</h2><p>Sign-in and owner permissions are checked on the server. Drafts use encrypted account storage. Community photo uploads require an approved account. Resident invitations remain disabled.</p><p>Use a passkey or MFA on your sign-in account. This site cannot change your identity provider’s settings. <a href="/privacy-security/">Privacy &amp; Security</a></p><p class="security-note">Account approval and role permissions are checked for every request.</p></article><article class="reference-document"><h2>Encrypted backups</h2><p>A backup is saved after each draft change, with one daily snapshot plus earlier versions of edited drafts. Restore adds copies and keeps your current drafts.</p><button id="create-backup" class="local-action" type="button">Back up my drafts now</button><p id="backup-status" role="status"></p><div id="backup-list" class="backup-list">Loading backups…</div><p class="security-note">Downloaded backups remain encrypted. Recovery depends on the separately stored server encryption key; retain it in an approved secrets vault before resident launch.</p></article><article class="reference-document"><h2>Recent security activity</h2><div id="security-activity">Loading activity…</div></article></div>`;
  else if(name==='news')html=header('Auroville in the news','Reporting from around the world, with our community’s conversation.')+window.AuroExternalNews.detailMarkup();
  else if(name==='chatroom')html=header('Chatroom','A shared space to discuss thoughts, feelings, ideas, anything!','',window.AuroChatroom.bannerMarkup()).replace('class="local-page-heading"','class="local-page-heading chatroom-page-heading"')+window.AuroChatroom.markup();
  else if(name==='notifications')html=header('Notification preferences','Choose your email and device updates.')+window.AuroNotifications.markup();
  else if(name==='profile')html=header('My profile','Your space in the community.')+window.AuroProfile.markup();
  else if(['aurosocial','social','blogs'].includes(name))html=window.AuroSocial.markup();
  else if(name==='good-news'){
   const posts=(data?.allContent||[]).filter(p=>p.visibility==='Public'&&p.type==='Good news');
   html=header(titleMap[name],'Small moments that make our community brighter.')+(posts.length?'<div class="posts-list">'+posts.map(row).join('')+'</div>':emptyPage('No posts yet','There are no posts to display.','chat'));
  }
  else if(name==='groups')html=header('Groups','Connect around what matters to you.','',window.AuroGroups.bannerMarkup())+window.AuroGroups.markup();
  else if(name==='directory'){
   html=header('Directory','Find people, units and services in our community.','',window.AuroLocalGuide.bannerMarkup()).replace('class="local-page-heading"','class="local-page-heading directory-page-heading"')+window.AuroMemberDirectory.markup();
  }else if(['bazaar','buy-sell-donate'].includes(name)){
   html=header('MarketPlace','Pass things on, find what you need, and share within our community.','',window.AuroMarketplace.bannerMarkup())+window.AuroMarketplace.markup();
  }else if(name==='issues'){
   const selected=issues.find(i=>i.url.split('/').filter(Boolean).pop()===slug);
   html=header(selected?.title||'Group issues','Updates and discussions in your groups.')+(selected?`<article class="reference-document"><p>${escapeHTML(selected.group)} · ${escapeHTML(selected.date)}</p><p>The full text of this issue has not been added to Auronet2.</p></article>`:`<div class="reference-document">${issues.map(i=>`<div class="issue-row"><span>${escapeHTML(i.group)} · ${escapeHTML(i.date)}</span><a href="${escapeHTML(localHref(i.url))}">${escapeHTML(i.title)}</a></div>`).join('')}</div>`);
  }else if(name==='posts'){
   const selected=[...groupPosts,...(data?.allContent||[])].find(p=>p.id===slug||p.url?.split('/').filter(Boolean).pop()===slug);
   selectedPost=selected;
   const visual=window.AuroCommunityNews.articleVisual(selected);
   const byline=selected?'<div class="post-detail-byline">'+(selected.source?window.AuroCommunityNews.sourceMarkup(selected.source,{compact:true}):'<span>'+(window.AuroMemberContact?.author(selected.author,selected.id,null,selected.canContactAuthor)??escapeHTML(selected.author))+'</span>')+(selected.date?'<span class="post-detail-date">'+escapeHTML(selected.date)+'</span>':'')+'</div>':'';
   const share=selected?.body?'<div class="post-quick-share"><button type="button" class="daily-news-share" data-article-share aria-haspopup="dialog">Share</button></div>':'';
   const controls=selected?window.AuroPostEditor.controlsMarkup(selected):'';
   html=header(selected?.title||'Community post','')+`<article class="reference-document post-detail">${visual.markup}${selected?`<div class="post-detail-meta">${byline}${share||controls?'<div class="post-detail-controls">'+share+controls+'</div>':''}</div>`:''}${selected?.emailStory?window.AuroEmailStories.articleMarkup(visual.rest,{includeTitle:false})+window.AuroPostEditor.documentLink(selected,selected.id):(selected?.body?'<p class="plain-content">'+window.AuroPostEditor.textMarkup(selected.body)+'</p>':'<p>The full text of this post has not been added to Auronet2.</p>')+(selected?window.AuroPostEditor.mediaMarkup(visual.rest):'')}${selected?.body?window.AuroPostActions?.markup(selected)||'':''}</article>${selected?window.AuroPostComments.markup():''}`;
  }else html=header('Resources','Community information.')+emptyPage('This resource is not available yet','Return to the reference library to browse the available documents.');
  page.innerHTML=html;page.dataset.routeKey=location.pathname+location.search;page.dataset.postVersion=String(selectedPost?.version||'');document.title=(titleMap[name]||'Reference document')+' | Auronet2';localizeLinks();
  if(['aurosocial','social','blogs'].includes(name))window.AuroSocial.bind(page.querySelector('.social-page'),data?.allContent||[],postsReady);
  if(name==='posts'&&selectedPost){window.AuroPostEditor.bindPost(selectedPost,page.querySelector('.post-detail'));window.AuroPostComments.bind(selectedPost,page.querySelector('.post-comments'));}
  if(name==='posts'&&selectedPost?.body){window.AuroPostActions?.bindShare(selectedPost,page.querySelector('[data-article-share]'));window.AuroPostActions?.bind(selectedPost,page.querySelector('.post-actions'));}
  if(['bazaar','buy-sell-donate'].includes(name))window.AuroMarketplace.bind(page.querySelector('.marketplace'));
  if(name==='news-notes')window.AuroNewsletterSearch.bindReader();
  if(name==='profile')window.AuroProfile.bind();
  if(name==='notifications')window.AuroNotifications.bind();
  if(name==='chatroom')window.AuroChatroom.bind(page.querySelector('[data-chatroom]'));
  if(name==='news')window.AuroExternalNews.bindDetail(slug);
  if(name==='directory'){window.AuroMemberDirectory.bind(page.querySelector('.member-directory'));window.AuroLocalGuide.mount(page.querySelector('#local-guide'));}
  if(name==='groups')window.AuroGroups.bind(page.querySelector('.community-groups'),slug,data?.allContent||[]);
  if(name==='security')bindSecurity();
  if(['sign-in','create-account','forgot-password','account-action','account'].includes(name))window.AuroAccount.bind(name);
  if(name==='events')window.AuroManagement.bindEvents(slug);
  if(name==='admin'&&slug==='suggestions')window.AuroSuggestions.bindInbox(page.querySelector('[data-suggestion-inbox]'));
  else if(name==='admin')window.AuroManagement.bindAdmin(slug);
  if(name==='moderation')window.AuroModeration.bind();
  if(name==='drafts')$('#import-browser-drafts')?.addEventListener('click',async event=>{const importButton=event.currentTarget;importButton.disabled=true;const status=$('#import-status');let count=0;try{for(const item of oldDrafts()){if(accountDrafts.some(d=>d.title===item.title&&d.body===item.body))continue;const imported=await window.AuroSecurity.request('/api/drafts',{method:'POST',data:{title:item.title,body:item.body,type:['Article','Blog','Good news'].includes(item.type)?item.type:'Article',visibility:item.visibility==='Private'?'Private':'Public',group:publishingGroups.some(g=>g.value===item.group)?item.group:''}});accountDrafts.push(imported.draft);count++;}status.textContent=count+' drafts imported. Browser copies remain.';await loadDrafts();}catch(error){status.textContent=count+' imported. '+error.message;importButton.disabled=false;}});
  if(name==='compose'&&$('#local-composer')){
   const group=drafts().find(d=>d.id===new URLSearchParams(location.search).get('draft'))?.group||new URLSearchParams(location.search).get('group');if(group&&publishingGroups.some(g=>g.value===group))$('#local-composer [name="group"]').value=group;
   const composerForm=$('#local-composer'),postMedia=window.AuroPostEditor.bindFields(composerForm),postGraphic=window.AuroPostGraphic.bind(composerForm,postMedia),important=composerForm.elements.important,suggestion=composerForm.querySelector('.ticker-suggestion');
   if(important){const assess=()=>{const isPublic=composerForm.elements.visibility.value==='Public';important.disabled=!isPublic;if(!isPublic)important.checked=false;suggestion.hidden=!isPublic||important.checked||!window.AuroBulletinSuggestion?.assess(composerForm.elements.title.value+' '+composerForm.elements.body.value);};for(const name of ['title','body','visibility'])composerForm.elements[name].addEventListener('input',assess);important.addEventListener('change',assess);composerForm.querySelector('[data-use-ticker]').onclick=()=>{important.checked=true;assess();};assess();}
   $('#local-composer').addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget,button=$('button[type="submit"]',form),status=$('#publish-status');if(button.disabled)return;if(postGraphic.isBusy()){status.textContent='Wait for screenshot autofill to finish before publishing.';return;}const fields=new FormData(form);
    const payload={title:String(fields.get('title')).trim(),body:String(fields.get('body')).trim(),type:fields.get('type'),visibility:fields.get('visibility'),group:fields.get('group'),...(form.elements.important?{important:form.elements.important.checked}:{}),...(form.dataset.draftId?{draftId:form.dataset.draftId}:{})};
    button.disabled=true;button.textContent='Publishing…';status.textContent='';
    try{Object.assign(payload,await postMedia.values());const result=await window.AuroPostEditor.documentRequest('/api/content',form,{method:'POST',data:payload});window.applyManagedPost?.(result.post);go('/');}catch(error){status.textContent=error.message;button.disabled=false;button.textContent='Publish';}
   });
  }
 }
 async function bindSecurity(){
  const list=$('#backup-list'),activity=$('#security-activity'),status=$('#backup-status'),create=$('#create-backup');
  async function refresh(){
   try{const result=await window.AuroSecurity.request('/api/security');if(!list.isConnected)return;list.innerHTML=result.backups.length?result.backups.map(b=>`<div><a href="/api/backups/${escapeHTML(b.date)}" download>Download encrypted backup · ${escapeHTML(b.date)}</a> <button class="restore-button" data-restore="${escapeHTML(b.date)}">Restore copies</button></div>`).join(''):'<p>No backups yet. Save a draft or create a backup.</p>';activity.innerHTML=result.recentActivity.length?result.recentActivity.map(a=>`<p>${escapeHTML(a.action)} · ${escapeHTML(a.result)} · ${escapeHTML(new Date(a.created_at).toLocaleString())}</p>`).join(''):'<p>No activity yet.</p>';}catch(error){list.textContent=error.message;activity.textContent='Activity unavailable.';}
  }
  create.onclick=async()=>{create.disabled=true;try{await window.AuroSecurity.request('/api/backups',{method:'POST',data:{}});status.textContent='Encrypted backup saved.';await refresh();}catch(error){status.textContent=error.message;}finally{create.disabled=false;}};
  list.onclick=async event=>{const button=event.target.closest('[data-restore]');if(!button)return;button.disabled=true;try{const result=await window.AuroSecurity.request('/api/backups/'+button.dataset.restore+'/restore',{method:'POST',data:{confirm:true}});status.textContent=result.restored+' draft copies restored. Current drafts were kept.';await loadDrafts();await refresh();}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};
  await refresh();
 }
 function sync(){
  ensureRouteResources();
  const {name,slug}=currentRoute(),home=name==='home'||name==='front',postVersion=name==='posts'?String([...groupPosts,...(data?.allContent||[])].find(p=>p.id===slug)?.version||''):'';
  document.documentElement.classList.toggle('social-context',['aurosocial','social','blogs'].includes(name));
  $('#main').hidden=!home;$('.community-banner').hidden=!home;$('.scope-bar').hidden=!home;page.hidden=home;
  $$('#main-nav a').forEach(a=>{const u=new URL(a.href);const active=!a.hasAttribute('data-open-unified-search')&&u.origin===location.origin&&(home?u.pathname==='/':u.pathname.split('/').filter(Boolean)[0]===(['aurosocial','blogs','social'].includes(name)?'aurosocial':name));a.classList.toggle('active',active);active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');});
  $('.skip-link')?.setAttribute('href',home?'#main':'#local-page');if(!home&&(!['events','admin','moderation','bazaar','buy-sell-donate','sign-in','create-account','forgot-password','account-action','account','posts','directory','chatroom','aurosocial','social','blogs','profile'].includes(name)||page.dataset.routeKey!==location.pathname+location.search||name==='posts'&&page.dataset.postVersion!==postVersion))renderSecondary();if(['aurosocial','social','blogs'].includes(name))window.AuroSocial.update(data?.allContent||[],postsReady);if(!home&&$('h1',page))document.title=$('h1',page).textContent+' | Auronet2';localizeLinks();
 }
 function go(href,push=true){
  const u=new URL(localHref(href),location.origin);if(u.origin!==location.origin)return;const socialTarget=/^\/(?:aurosocial|social|blogs)(?:\/|$)/.test(u.pathname),socialApp=!!document.querySelector('meta[name="auronet-app"][content="social"]');if(socialTarget!==socialApp){location.assign(u.href);return;}
  $$('dialog[open]').forEach(d=>d.close());delete page.dataset.routeKey;if(push)history.pushState(null,'',u.pathname+u.search+u.hash);
  $('#main-nav').classList.remove('expanded');$('.nav-toggle').setAttribute('aria-expanded','false');$('.nav-toggle').setAttribute('aria-label','Show navigation');
  const {name}=currentRoute();if(name==='home'||name==='front'){readURL();render();}sync();window.scrollTo({top:0,behavior:'instant'});if(!page.hidden)$('h1',page)?.focus({preventScroll:true});
 }
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const a=event.target.closest('a[href]');if(!a||a.hasAttribute('data-external')||a.hasAttribute('download'))return;
  if(a.hasAttribute('data-sign-out')){event.preventDefault();window.AuroAccount.signOut();return;}
  const href=localHref(a.getAttribute('href')),u=new URL(href,location.origin);
  if(u.origin!==location.origin||u.pathname==='/welcome.html'||/\.(pdf|png|jpe?g|zip|docx?)$/i.test(u.pathname))return;
  if(a.hasAttribute('data-filter')||u.pathname.startsWith('/signin-with-chatgpt')||u.pathname.startsWith('/signout-with-chatgpt'))return;
  if(u.hash&&u.pathname===location.pathname&&u.search===location.search)return;
  event.preventDefault();go(href);
 });
 document.addEventListener('click',event=>{if(event.target.closest('[data-filter]')&&currentRoute().name!=='home'){history.replaceState(null,'','/');sync();}},true);
 window.addEventListener('popstate',()=>sync());
 new MutationObserver(()=>localizeLinks()).observe(document.body,{childList:true,subtree:true});
 window.AuroNetNavigation={localHref,refresh:sync,go};
 sync();
 function ensureRouteResources(){
  const session=window.AuroSecurity.session;if(!session)return;const {name}=currentRoute();
  if(session.role==='Visitor'){libraryReady=true;return;}
  if(['drafts','compose'].includes(name)&&!draftsReady)loadDrafts();
  if(['references','about','guidelines'].includes(name)&&!libraryReady&&!libraryTask){libraryTask=fetch('/assets/references.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Reference library unavailable');return r.json();}).then(result=>{library=result;libraryReady=true;sync();}).catch(()=>{libraryReady=true;if(currentRoute().name==='references')page.innerHTML=header('References','')+emptyPage('Reference library could not load','Please refresh this page and try again.');});}
 }
 window.AuroSecurity.ready.then(()=>{ensureRouteResources();sync();}).catch(()=>{});
})();
