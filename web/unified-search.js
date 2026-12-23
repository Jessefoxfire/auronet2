(() => {
 const normal=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 const list=value=>Array.isArray(value)?value:[];
 const uid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value||'');
 const marketPrice=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
 const marketCategories={Sell:'For sale',Buy:'Wanted',Donate:'Free'};
 const civicPath=(path,params)=>path+'?'+new URLSearchParams(params);
 // Do not fetch third-party or arbitrary same-origin URLs from search data.
 const thumbPath=value=>typeof value==='string'&&/^\/(?:directory-(?:source-|unit-)?media|profile-media|post-media|market-media|guide-media|event-media|group-media|news-media|assets)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)(?:\?size=card)?$/i.test(value)&&!value.includes('..')?value:'';
 const row=(title,href,detail='',images=[],person=false)=>{
  const thumbnail=images.map(thumbPath).find(Boolean);
  return {title,href,detail,...(thumbnail?{thumbnail,person}:{})};
 };
 const acceptedPath=href=>typeof href==='string'&&href.startsWith('/')&&!href.startsWith('//')&&!/[\u0000-\u001f\\]/.test(href);
 const tabs={all:'All',people:'People',units:'Units',services:'Services',posts:'Posts',marketplace:'Marketplace'};
 const dirEntry=(item,kind,detail)=>row(item.name,civicPath('/directory/',{kind,entry:item.id}),detail,[item.photo],kind==='people');
 async function queryAll(query,{request,posts,references,member,filter='all',onGroup}){
  const text=query.trim().slice(0,80),needle=normal(text),enc=encodeURIComponent(text);
  const matches=(...values)=>normal(values.filter(Boolean).join(' ')).includes(needle);
  const queryPath=(path,params)=>civicPath(path,{q:text,...params});
  const shown=key=>filter==='all'||filter===key;
  const directoryPath=params=>queryPath('/api/directory',{...params,view:'search'});
  function read(path,options){return Promise.resolve().then(()=>request(path,options));}
  const jobs=[];
  const add=(label,promise,more)=>jobs.push({label,promise,more});
  // Only verified member results can open the consent-aware messaging route.
  if(member&&shown('people')){
   if((text.match(/\p{L}/gu)||[]).length>=2)add('AuroNet2 members',read('/api/member-search',{method:'POST',data:{query:text}}).then(data=>list(data.members).filter(item=>uid(item.id)||item.id==='owner').map(item=>({...row(item.name,civicPath('/directory/',{member:item.id}),'AuroNet2 member',[item.photo],true),memberId:item.id}))));
   add('People in the directory',read(directoryPath({kind:'people'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'people',[item.aliasOrType,'Directory listing'].filter(Boolean).join(' · ')))),queryPath('/directory/',{kind:'people'}));
  }
  if(member&&shown('units')){
   add('Units',read(directoryPath({kind:'units',listing:'unit'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'units',item.category&&item.category!=='None'?item.category:'Directory unit'))),queryPath('/directory/',{kind:'units',listing:'unit'}));
  }
  if(member&&shown('services')){
   add('Services',read(directoryPath({kind:'units',listing:'service'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'units',item.category&&item.category!=='None'?item.category:'Directory service'))),queryPath('/directory/',{kind:'units',listing:'service'}));
   const guide=read(queryPath('/api/local-guide',{scope:'published'}));
   const guideRows=(data,kind)=>list(data.entries).filter(item=>item.kind===kind&&uid(item.id)).map(item=>row(item.title,civicPath('/directory/',{guideEntry:item.id}),item.provider||item.kind,list(item.images)));
   add('Services in the local guide',guide.then(data=>guideRows(data,'Service')),civicPath('/directory/',{guideq:text,guideKind:'Service'}));
   if(filter==='all')add('Products in the local guide',guide.then(data=>guideRows(data,'Product')),civicPath('/directory/',{guideq:text,guideKind:'Product'}));
  }
  if(shown('posts')){
   add('Community posts',Promise.resolve().then(posts).then(data=>list(data).filter(item=>uid(item.id)&&matches(item.title,item.author,item.body,item.type)).map(item=>({...row(item.title,'/posts/'+item.id+'/',item.author||item.type,[item.image,...list(item.images)]),postId:item.id}))),queryPath('/',{}));
  }
  if(member&&shown('marketplace')){
   add('Marketplace',read(queryPath('/api/marketplace/search',{})).then(data=>list(data.listings).filter(item=>uid(item.id)&&Object.hasOwn(marketCategories,item.kind)).map(item=>({
    ...row(item.title,civicPath('/buy-sell-donate/',{listing:item.id}),[marketCategories[item.kind],item.kind!=='Donate'&&Number.isFinite(item.pricePaise)?marketPrice.format(item.pricePaise/100):''].filter(Boolean).join(' · '),[item.image]),
    listingId:item.id
   }))),queryPath('/buy-sell-donate/',{}));
  }
  if(filter==='all'){
   if(member){
    add('News & Notes',read('/api/news-notes/search?q='+enc).then(data=>list(data.results).map(item=>row(item.title,item.url,'Issue '+item.issueNumber+' · Page '+item.pageNumber))),queryPath('/',{filter:'Newsletter'}));
    add('Groups',read('/api/community-groups').then(data=>list(data.groups).filter(item=>uid(item.id)&&matches(item.name,item.description)).map(item=>row(item.name,'/groups/'+item.id+'/','Community group',[item.image]))),queryPath('/groups/',{}));
    add('References',Promise.resolve().then(references).then(data=>Object.entries(data?.pages||{}).filter(([key,item])=>/^[a-z0-9-]+$/.test(key)&&!['about','help','guidelines'].includes(key)&&matches(item.title,String(item.html||'').replace(/<[^>]*>/g,' '))).map(([key,item])=>row(item.title,'/references/'+key+'/','Reference library'))),queryPath('/references/',{}));
   }
   add('Events',read('/api/events').then(data=>list(data.events).filter(item=>uid(item.id)&&matches(item.title,item.description,item.venue,item.location)).map(item=>row(item.title,'/events/'+item.id+'/',item.location||item.venue,[item.image]))));
  }
  const settled=await Promise.allSettled(jobs.map(async (job,index)=>{
   const entries=await job.promise;
   const items=entries.filter(item=>typeof item.title==='string'&&item.title.trim()&&acceptedPath(item.href));
   if(!items.length)return null;
   const group={label:job.label,items:items.slice(0,6),more:items.length>6?job.more:undefined};
   onGroup?.(group,index);
   return group;
  }));
  return {
   groups:settled.flatMap(result=>result.status==='fulfilled'&&result.value?[result.value]:[]),
   unavailable:settled.filter(result=>result.status==='rejected').length
  };
 }
 async function queryWithAlternatives(query,options){
  const current=await queryAll(query,options);
  const {filter='all',member}=options;
  if(options.isCurrent?.()===false||!member||!Object.hasOwn(tabs,filter)||filter==='all'||current.groups.length||current.unavailable)return {...current,alternatives:[]};
  options.onFallback?.();
  const others=Object.keys(tabs).filter(key=>key!=='all'&&key!==filter);
  const alternatives=await Promise.all(others.map(async key=>{
   const result=await queryAll(query,{...options,filter:key,onGroup:undefined});
   if(!result.groups.length)return null;
   options.onAlternative?.(key,result);
   return key;
  }));
  return {...current,alternatives:alternatives.filter(Boolean)};
 }
 async function shareResult(href,origin,device,listingName){
  if(!acceptedPath(href))return null;
  const url=new URL(href,origin);
  if(url.origin!==origin)return null;
  // Public-facing domains should not depend on the host that opened the app.
  if(['www.auronet2.com','auronet2.com','auronet2-private.vercel.app','auronet-community-recreation.indispirit.chatgpt.site'].includes(url.hostname)){
   url.hostname='www.auronet2.com';url.protocol='https:';url.port='';
  }
  // Only explicitly shared unit/service names are included in the user's
  // message. Never expose a private person or listing to an unauthenticated crawler.
  const name=url.pathname==='/directory/'&&url.searchParams.get('kind')==='units'&&url.searchParams.has('entry')&&typeof listingName==='string'
   ?listingName.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,160):'';
  const title=name||(url.pathname==='/directory/'?'Auronet2 Directory Listing':'AuroNet2 result');
  const text=name?name+'\n'+url.href:url.href;
  if(typeof device.share==='function'){
   try{await device.share({title,...(name?{text:name}:{}),url:url.href});return {message:'Link shared.'};}
   catch(error){if(error.name==='AbortError')return null;}
  }
  try{await device.clipboard.writeText(text);return {message:'Link copied.'};}
  catch{return {message:'Copy this link:',url:text};}
 }
 function bind(dialog,providers){
  const form=dialog.querySelector('#global-search'),input=dialog.querySelector('#global-query'),status=dialog.querySelector('[data-search-status]'),results=dialog.querySelector('[data-search-results]'),filters=[...dialog.querySelectorAll('[data-search-filter]')],group=dialog.querySelector('[data-search-filters]');
  let run=0,filter='all',typingTimer=null,composing=false,inFlight=null,launcherScope='',directoryDirty=false;
  const add=(element,text,tag)=>{
   const node=document.createElement(tag);
   if(text!==null)node.textContent=text;element.append(node);return node;
  };
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const approved=session=>['Admin','Moderator','User'].includes(session?.role);
  window.AuroSecurity.ready.then(session=>{
   group.hidden=!approved(session);
   if(group.hidden)return;
   const actions=add(group,null,'div');actions.className='directory-search-actions';
   const browse=add(actions,'People directory','a');browse.href='/directory/?kind=people';
   const create=add(actions,'Add to directory','button');create.type='button';
   create.setAttribute('aria-haspopup','dialog');
   create.onclick=()=>window.AuroMemberDirectory.addPerson();
  }).catch(()=>{group.hidden=true;});
  const setFilter=value=>{filter=value;filters.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.searchFilter===value)));};
  const clear=()=>{results.replaceChildren();results.setAttribute('aria-busy','false');status.textContent='';};
  function renderGroup(section,found,rev){
   add(section,found.label,'h3');const ul=add(section,null,'ul');
   for(const item of found.items){
    const li=add(ul,null,'li'),content=add(li,null,'div');
    let copy=content;
    if(item.thumbnail){
     content.className='unified-result-with-thumbnail';
     const image=add(content,null,'img');
     image.className=item.person?'unified-result-thumbnail unified-result-thumbnail-person':'unified-result-thumbnail';
     image.width=44;image.height=44;image.alt='';image.loading='lazy';image.decoding='async';
     image.onerror=()=>image.remove();
     image.src=item.thumbnail;
     copy=add(content,null,'div');copy.className='unified-result-copy';
    }
    const a=add(copy,item.title,'a');a.href=item.href;
    if(item.detail)add(copy,item.detail,'small');
    let actions=li;
    if(item.memberId){
     li.className='unified-member-result';
     actions=add(li,null,'div');actions.className='unified-result-actions';
     const message=add(actions,'Message','button');message.type='button';message.className='unified-result-message';
     message.setAttribute('aria-label','Message '+item.title);message.setAttribute('aria-haspopup','dialog');
     message.onclick=()=>{if(rev===run)return window.AuroMemberContact.openByMember(item.memberId,item.title,message);};
    }
    const share=add(actions,'Share','button');share.type='button';share.className='unified-result-share';share.setAttribute('aria-label','Share '+item.title);
    if(item.listingId||item.postId)share.setAttribute('aria-haspopup','dialog');
    share.onclick=async event=>{
     if(rev!==run)return;
     event?.preventDefault();event?.stopPropagation();
     if(item.listingId&&window.AuroPostActions?.openShare)return window.AuroPostActions.openShare({kind:'marketplace',id:item.listingId,linkOnly:true},share);
     if(item.postId&&window.AuroPostActions?.openShare)return window.AuroPostActions.openShare({id:item.postId,linkOnly:true},share);
     const feedbackAPI=window.AuroButtonFeedback;
     if(share.getAttribute?.('aria-busy')==='true')return;
     feedbackAPI?.show(share,'pending',typeof navigator.share==='function'?'Sharing…':'Copying…');
     const out=await shareResult(item.href,location.origin,navigator,item.title);
     if(!out||rev!==run){feedbackAPI?.clear(share);return;}
     if(out.url)feedbackAPI?.show(share,'error','Copy manually');
     else feedbackAPI?.show(share,'success',out.message==='Link shared.'?'Shared!':'Copied!');
     let feedback=li.querySelector('.unified-share-feedback');
     if(!feedback){feedback=add(li,null,'div');feedback.className='unified-share-feedback';}
     feedback.replaceChildren();
     add(feedback,out.message,'span').setAttribute('role','status');
     if(out.url){const field=add(feedback,null,'input');field.type='url';field.readOnly=true;field.value=out.url;field.setAttribute('aria-label','Result link');field.focus();field.select();}
    };
   }
   if(found.more){const a=add(section,'See more '+found.label.toLocaleLowerCase(),'a');a.className='unified-search-more';a.href=found.more;}
  }
  const cancelTyping=()=>{if(typingTimer!==null){clearTimeout(typingTimer);typingTimer=null;}};
  async function search(focusIfEmpty=false,preloaded){
   if(composing)return;
   cancelTyping();
   const q=input.value.trim();
   if(!preloaded&&inFlight?.rev===run&&inFlight.q===q&&inFlight.filter===filter)return;
   const rev=++run;
   clear();if(q.length<2){if(focusIfEmpty){status.textContent='Enter at least two characters to search.';input.focus();}return;}
   inFlight={q,rev,filter};
   status.textContent='Searching AuroNet2…';results.setAttribute('aria-busy','true');
   try{
    const session=await window.AuroSecurity.ready;
    if(rev!==run)return;
    const member=approved(session);
    if(!member&&filter!=='all'&&filter!=='posts')setFilter('all');
    const active=filter,heading=active==='all'?'Results':tabs[active];
    const sections=new Map(),alternatives=new Set();
    let choices;
    const onGroup=(found,index)=>{
     if(rev!==run)return;
     if(!sections.size){
      status.textContent=heading+' for “'+q+'” · Looking for more…';
      results.setAttribute('aria-busy','false');
     }
     const section=document.createElement('section');section.className='unified-search-section';
     renderGroup(section,found,rev);
     const before=[...sections].filter(([key])=>key>index).sort(([a],[b])=>a-b)[0]?.[1];
     if(before)results.insertBefore(section,before);else results.append(section);
     sections.set(index,section);
    };
    const onFallback=()=>{
     if(rev===run)status.textContent='No matches in '+tabs[active]+'. Checking the other filters…';
    };
    const onAlternative=(key,result)=>{
     if(rev!==run)return;
     if(!choices){
      choices=add(results,null,'div');choices.className='unified-search-filters unified-search-alternatives';
      choices.setAttribute('role','group');choices.setAttribute('aria-label','Search in another category');
      results.setAttribute('aria-busy','false');
     }
     alternatives.add(key);
     const labels=[...alternatives].map(filter=>tabs[filter]).join(' and ');
     status.textContent='No matches for “'+q+'” in '+tabs[active]+'. Try '+labels+' instead.';
     const button=add(choices,'Show '+tabs[key],'button');button.type='button';
     button.onclick=()=>{
      if(rev!==run)return;
      const tab=filters.find(candidate=>candidate.dataset.searchFilter===key);
      setFilter(key);tab?.focus();void search(false,{q,filter:key,result});
     };
    };
    let value;
    if(member&&preloaded?.q===q&&preloaded.filter===active){
     value=preloaded.result;
     value.groups.forEach(onGroup);
    }else value=await queryWithAlternatives(q,{...providers,request,member,filter:active,onGroup,onFallback,onAlternative,isCurrent:()=>rev===run});
    if(rev!==run||alternatives.size)return;
    status.textContent=value.groups.length?(heading+' for “'+q+'”'+(value.unavailable?' · Some sections couldn’t load.':'')):value.unavailable?'Some sections couldn’t load. Try again.':active==='all'?'No matches. Try a shorter name or another word.':'No matches for “'+q+'” in '+tabs[active]+'. Try another word.';
   }catch(error){if(rev===run)status.textContent=error.message||'Search couldn’t load.';}
   finally{
    if(inFlight?.rev===rev)inFlight=null;
    if(rev===run)results.setAttribute('aria-busy','false');
   }
  }
  const queueSearch=()=>{
   cancelTyping();run++;clear();
   // Wait briefly for a typing pause instead of hitting every source for each character.
   if(input.value.trim().length>=2)typingTimer=setTimeout(()=>{typingTimer=null;void search();},300);
  };
  form.onsubmit=event=>{event.preventDefault();void search(true);};
  filters.forEach(button=>button.onclick=()=>{const value=button.dataset.searchFilter;if(value!==filter){setFilter(value);void search();}});
  input.addEventListener('compositionstart',()=>{composing=true;cancelTyping();run++;clear();});
  input.addEventListener('compositionend',()=>{composing=false;queueSearch();});
  input.addEventListener('input',event=>{if(!composing&&!event.isComposing)queueSearch();});
  document.addEventListener('auronet:directory-saved',()=>{
   directoryDirty=true;
   if(filter!=='all'&&filter!=='people'&&filter!=='units'&&filter!=='services')return;
   cancelTyping();run++;clear();
   if(dialog.open&&input.value.trim().length>=2&&!composing){directoryDirty=false;void search();}
  });
  return mode=>{
   const scope=mode==='people'||mode==='posts'?mode:'';
   const next=scope||(launcherScope?'all':filter);launcherScope=scope;
   if(next===filter&&!directoryDirty)return;
   directoryDirty=false;
   setFilter(next);
   if(input.value.trim().length>=2)void search();
  };
 }
 function bindLaunchers(dialog,setMode){
  const input=dialog.querySelector('#global-query');
  const open=mode=>{
   setMode?.(mode);
   if(!dialog.open)dialog.showModal();
   input.focus();
  };
  document.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const trigger=event.target.closest('.header-search,[data-open-unified-search],[data-message-someone],a[href="/?search=1"]');
   if(!trigger)return;
   event.preventDefault();
   const nav=document.querySelector('#main-nav.expanded'),toggle=document.querySelector('.nav-toggle');
   if(nav&&toggle){
    nav.classList.remove('expanded');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Show navigation');
    if(nav.contains(trigger))toggle.focus({preventScroll:true});
   }
   if(trigger.hasAttribute('data-message-someone')){void window.AuroMemberContact.openMessaging(trigger,()=>open('people'));return;}
   open(trigger.dataset?.searchStartFilter);
  });
  const url=new URL(location.href);
  if(url.pathname==='/'&&url.searchParams.get('search')==='1'){
   url.searchParams.delete('search');
   history.replaceState(history.state,'',url.pathname+url.search+url.hash);
   open();
  }
 }
 window.AuroUnifiedSearch={bind,bindLaunchers,queryAll,queryWithAlternatives,shareResult};
})();
