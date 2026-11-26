(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let query='',result,error='',timer,revision=0;const cache=new Map();
 const date=value=>new Date(value+'T12:00:00+05:30').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
 function refresh(){if(['/', '/front','/front/'].includes(location.pathname))window.render?.();}
 function markup(value){
  if(value!==query){query=value;revision++;clearTimeout(timer);error='';result=cache.get(value);if(!result){const version=revision;timer=setTimeout(async()=>{try{const data=await window.AuroSecurity.request('/api/news-notes/search?q='+encodeURIComponent(value));cache.set(value,data);if(cache.size>12)cache.delete(cache.keys().next().value);if(version!==revision)return;result=data;error='';refresh();}catch(e){if(version!==revision)return;error=e.message;refresh();}},220);}}
  let content='<p class="newsletter-search-status" role="status">Searching News &amp; Notes…</p>';
  if(error)content=`<p class="newsletter-search-status" role="status">${esc(error)}</p><button type="button" class="local-action" data-retry-newsletter>Try again</button>`;
  else if(result){
   const issues=result.issues.filter(i=>i.indexedPages),coverage=issues.length?`${issues.length} issues · ${issues.reduce((n,i)=>n+i.indexedPages,0)} pages · ${date(issues.at(-1).issueDate)}–${date(issues[0].issueDate)}`:'No newsletter pages indexed yet.';
   content=`<p class="newsletter-search-status">${result.total} matching ${result.total===1?'page':'pages'} · ${esc(coverage)}</p>`;
   if(result.results.length)content+='<div class="newsletter-search-results">'+result.results.map(r=>`<article class="newsletter-search-result"><span>News &amp; Notes · Issue ${r.issueNumber} · ${esc(date(r.issueDate))} · Page ${r.pageNumber}</span><h3><a href="${esc(r.url)}">${esc(r.title)}</a></h3><p>${esc(r.excerpt)}</p><a class="newsletter-search-open" href="${esc(r.url)}">Read this page online</a></article>`).join('')+'</div>';
   else content+='<p class="newsletter-search-empty">No matching text in the indexed newsletter issues. Try another word or check the issue date.</p>';
  }
  return '<section class="newsletter-search-section" aria-label="News and Notes search results"><div class="post-section-heading"><h2>News &amp; Notes</h2></div>'+content+'</section>';
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-retry-reader]')){bindReader();return;}if(!e.target.closest('[data-retry-newsletter]'))return;query='';refresh();});
 function readerMarkup(){return '<section class="newsletter-reader" data-newsletter-reader><p role="status">Loading newsletter…</p></section>';}
 async function bindReader(){
  const root=document.querySelector('[data-newsletter-reader]');if(!root)return;
  try{const {issues}=await window.AuroSecurity.request('/api/news-notes/issues');if(!root.isConnected)return;const params=new URLSearchParams(location.search),requested=params.get('issue'),issue=requested?issues.find(i=>String(i.issueNumber)===requested):issues[0];if(!issue)throw Error('This newsletter issue is not indexed yet.');
   const page=Math.min(100,Math.max(1,Number(params.get('page'))||1)),edition=params.get('edition')==='mobile'&&issue.mobileUrl?'mobile':'desktop',base='/api/news-notes/pdf?issue='+issue.issueNumber+'&edition='+edition,pdf=base+'#page='+page+'&view=FitH&toolbar=1';
   const original=edition==='mobile'?issue.mobileUrl:issue.pdfUrl;
   const tools=`<nav class="newsletter-reader-tools" aria-label="Newsletter reader"><a class="local-action" href="/news-notes/?issue=${issue.issueNumber}&page=${page}&edition=desktop" ${edition==='desktop'?'aria-current="page"':''}>Desktop edition</a>${issue.mobileUrl?`<a class="local-action" href="/news-notes/?issue=${issue.issueNumber}&page=${page}&edition=mobile" ${edition==='mobile'?'aria-current="page"':''}>Mobile edition</a>`:''}</nav><p>Issue ${issue.issueNumber} · ${esc(date(issue.issueDate))} · Page ${page}. Use the reader’s page controls to browse.</p>`;
   const fallback=`<p>Prefer a separate reader? <a href="${esc(original)}" target="_blank" rel="noopener noreferrer" data-external>Open the original PDF</a>.</p>`;
   root.innerHTML=tools+'<p class="newsletter-reader-message" role="status">Preparing your newsletter…</p>'+fallback;
   try{
    // Check before inserting the iframe so a server error never appears as raw JSON.
    const response=await fetch(base,{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});
    if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf'))throw Error(response.status===401?'Please sign in to read this newsletter.':'The reader is temporarily unavailable. You can open the original PDF below.');
    if(!root.isConnected)return;
    root.innerHTML=tools+`<p><a href="${esc(pdf)}" target="_blank" rel="noopener noreferrer" data-external>Open full-screen reader</a></p><iframe class="newsletter-pdf" title="News and Notes issue ${issue.issueNumber}, page ${page}" src="${esc(pdf)}"></iframe>`+fallback;
   }catch(e){if(root.isConnected)root.innerHTML=tools+`<div class="newsletter-reader-message" role="status"><p>${esc(e.message==='Please sign in to read this newsletter.'?e.message:'The reader is temporarily unavailable. You can open the original PDF below.')}</p><button class="local-action" type="button" data-retry-reader>Try again</button></div>`+fallback;}

  }catch(e){if(root.isConnected){root.replaceChildren();const p=document.createElement('p');p.setAttribute('role','status');p.textContent=e.message;root.append(p);}}
 }
 function feedRows(issues){return issues.map(issue=>({id:'newsletter-'+issue.issueNumber,title:'News & Notes · Issue '+issue.issueNumber,author:'News & Notes',authorUrl:'',body:'Weekly community newsletter',type:'Newsletter',date:date(issue.issueDate),updatedAt:Date.parse(issue.issueDate+'T12:00:00+05:30'),url:'/news-notes/?issue='+issue.issueNumber}));}
 function updateCard(issues,root=document.querySelector('.news-card')){
  if(!root)return;const issue=[...issues].sort((a,b)=>b.issueNumber-a.issueNumber)[0];if(!issue)return;
  const label=root.querySelector('.issue-label'),read=root.querySelector('.newsletter-read-online'),downloads=root.querySelectorAll('.download-link');
  if(label)label.innerHTML='ISSUE '+esc(issue.issueNumber)+' <span>'+esc(new Date(issue.issueDate+'T12:00:00+05:30').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'}))+'</span>';
  if(read)read.href='/news-notes/?issue='+encodeURIComponent(issue.issueNumber);
  for(const [index,key] of ['pdfUrl','mobileUrl'].entries()){const link=downloads[index];if(!link)continue;link.hidden=!issue[key];if(issue[key])link.href=issue[key];else link.removeAttribute('href');}
 }
 window.AuroNewsletterSearch={markup,readerMarkup,bindReader,feedRows,updateCard};
})();
