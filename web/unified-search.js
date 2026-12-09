(() => {
 const normal=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 const list=value=>Array.isArray(value)?value:[];
 const uid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value||'');
 const civicPath=(path,params)=>path+'?'+new URLSearchParams(params);
 const row=(title,href,detail='')=>({title,href,detail});
 const acceptedPath=href=>typeof href==='string'&&href.startsWith('/')&&!href.startsWith('//')&&!/[\u0000-\u001f\\]/.test(href);
 const tabs={all:'All',people:'People',units:'Units',services:'Services'};
 const dirEntry=(item,kind,detail)=>row(item.name,civicPath('/directory/',{kind,entry:item.id}),detail);
 async function queryAll(query,{request,posts,references,member,filter='all'}){
  const text=query.trim().slice(0,80),needle=normal(text),enc=encodeURIComponent(text);
  const matches=(...values)=>normal(values.filter(Boolean).join(' ')).includes(needle);
  const queryPath=(path,params)=>civicPath(path,{q:text,...params});
  const shown=key=>filter==='all'||filter===key;
  function read(path,options){return Promise.resolve().then(()=>request(path,options));}
  const jobs=[];
  const add=(label,promise,more)=>jobs.push({label,promise,more});
  // Only verified member results can open the consent-aware messaging route.
  if(member&&shown('people')){
   if((text.match(/\p{L}/gu)||[]).length>=2)add('AuroNet2 members',read('/api/member-search',{method:'POST',data:{query:text}}).then(data=>list(data.members).filter(item=>uid(item.id)||item.id==='owner').map(item=>row(item.name,civicPath('/directory/',{member:item.id}),'AuroNet2 member'))));
   add('People in the directory',read(queryPath('/api/directory',{kind:'people'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'people',[item.aliasOrType,'Directory listing'].filter(Boolean).join(' · ')))),queryPath('/directory/',{kind:'people'}));
  }
  if(member&&shown('units')){
   add('Units',read(queryPath('/api/directory',{kind:'units',listing:'unit'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'units',item.category&&item.category!=='None'?item.category:'Directory unit'))),queryPath('/directory/',{kind:'units',listing:'unit'}));
  }
  if(member&&shown('services')){
   add('Services',read(queryPath('/api/directory',{kind:'units',listing:'service'})).then(data=>list(data.entries).filter(item=>item.id).map(item=>dirEntry(item,'units',item.category&&item.category!=='None'?item.category:'Directory service'))),queryPath('/directory/',{kind:'units',listing:'service'}));
   const guide=read(queryPath('/api/local-guide',{scope:'published'}));
   const guideRows=(data,kind)=>list(data.entries).filter(item=>item.kind===kind&&uid(item.id)).map(item=>row(item.title,civicPath('/directory/',{guideEntry:item.id}),item.provider||item.kind));
   add('Services in the local guide',guide.then(data=>guideRows(data,'Service')),civicPath('/directory/',{guideq:text,guideKind:'Service'}));
   if(filter==='all')add('Products in the local guide',guide.then(data=>guideRows(data,'Product')),civicPath('/directory/',{guideq:text,guideKind:'Product'}));
  }
  if(filter==='all'){
   add('Community posts',Promise.resolve().then(posts).then(data=>list(data).filter(item=>uid(item.id)&&matches(item.title,item.author,item.body,item.type)).map(item=>row(item.title,'/posts/'+item.id+'/',item.author||item.type))),queryPath('/',{}));
   if(member){
    add('News & Notes',read('/api/news-notes/search?q='+enc).then(data=>list(data.results).map(item=>row(item.title,item.url,'Issue '+item.issueNumber+' · Page '+item.pageNumber))),queryPath('/',{filter:'Newsletter'}));
    add('Groups',read('/api/community-groups').then(data=>list(data.groups).filter(item=>uid(item.id)&&matches(item.name,item.description)).map(item=>row(item.name,'/groups/'+item.id+'/','Community group'))),queryPath('/groups/',{}));
    add('Marketplace',read('/api/marketplace').then(data=>list(data.listings).filter(item=>uid(item.id)&&matches(item.title,item.description,item.location,item.kind)).map(item=>row(item.title,civicPath('/buy-sell-donate/',{listing:item.id}),item.kind))),queryPath('/buy-sell-donate/',{}));
    add('References',Promise.resolve().then(references).then(data=>Object.entries(data?.pages||{}).filter(([key,item])=>/^[a-z0-9-]+$/.test(key)&&!['about','help','guidelines'].includes(key)&&matches(item.title,String(item.html||'').replace(/<[^>]*>/g,' '))).map(([key,item])=>row(item.title,'/references/'+key+'/','Reference library'))),queryPath('/references/',{}));
   }
   add('Events',read('/api/events').then(data=>list(data.events).filter(item=>uid(item.id)&&matches(item.title,item.description,item.venue,item.location)).map(item=>row(item.title,'/events/'+item.id+'/',item.location||item.venue))));
  }
  const settled=await Promise.allSettled(jobs.map(job=>job.promise));
  return {
   groups:jobs.flatMap((job,index)=>{
    const result=settled[index];
    if(result.status==='rejected')return [];
    const items=result.value.filter(item=>typeof item.title==='string'&&item.title.trim()&&acceptedPath(item.href));
    return items.length?[{label:job.label,items:items.slice(0,6),more:items.length>6?job.more:undefined}]:[];
   }),
   unavailable:settled.filter(result=>result.status==='rejected').length
  };
 }
 async function queryWithAlternatives(query,options){
  const current=await queryAll(query,options);
  const {filter='all',member}=options;
  if(!member||!Object.hasOwn(tabs,filter)||filter==='all'||current.groups.length||current.unavailable)return {...current,alternatives:[]};
  const others=Object.keys(tabs).filter(key=>key!=='all'&&key!==filter);
  const alternatives=await Promise.all(others.map(async key=>{
   const result=await queryAll(query,{...options,filter:key});
   return result.groups.length?key:null;
  }));
  return {...current,alternatives:alternatives.filter(Boolean)};
 }
 async function shareResult(href,origin,device){
  if(!acceptedPath(href))return null;
  const url=new URL(href,origin);
  if(url.origin!==origin)return null;
  // Share the link only, not search text, names, phone numbers or account details.
  if(typeof device.share==='function'){
   try{await device.share({title:'AuroNet2 result',url:url.href});return {message:'Link shared.'};}
   catch(error){if(error.name==='AbortError')return null;}
  }
  try{await device.clipboard.writeText(url.href);return {message:'Link copied.'};}
  catch{return {message:'Copy this link:',url:url.href};}
 }
 function bind(dialog,providers){
  const form=dialog.querySelector('#global-search'),input=dialog.querySelector('#global-query'),status=dialog.querySelector('[data-search-status]'),results=dialog.querySelector('[data-search-results]'),filters=[...dialog.querySelectorAll('[data-search-filter]')],group=dialog.querySelector('[data-search-filters]');
  let run=0,filter='all';
  const add=(element,text,tag)=>{
   const node=document.createElement(tag);
   if(text!==null)node.textContent=text;element.append(node);return node;
  };
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const approved=session=>['Admin','Moderator','User'].includes(session?.role);
  window.AuroSecurity.ready.then(session=>{group.hidden=!approved(session);}).catch(()=>{group.hidden=true;});
  const setFilter=value=>{filter=value;filters.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.searchFilter===value)));};
  const clear=()=>{results.replaceChildren();results.setAttribute('aria-busy','false');status.textContent='';};
  async function search(focusIfEmpty=false){
   const q=input.value.trim(),rev=++run;
   clear();if(q.length<2){if(focusIfEmpty){status.textContent='Enter at least two characters to search.';input.focus();}return;}
   status.textContent='Searching AuroNet2…';results.setAttribute('aria-busy','true');
   try{
    const session=await window.AuroSecurity.ready;
    if(rev!==run)return;
    const member=approved(session);
    if(!member&&filter!=='all')setFilter('all');
    const active=filter;
    const value=await queryWithAlternatives(q,{...providers,request,member,filter:active});
    if(rev!==run)return;
    const heading=active==='all'?'Results':tabs[active];
    status.textContent=value.groups.length?(heading+' for “'+q+'”'+(value.unavailable?' · Some sections couldn’t load.':'')):value.unavailable?'Some sections couldn’t load. Try the search again.':active==='all'?'No matches. Try a shorter name or another word.':'No '+tabs[active].toLocaleLowerCase()+' match “'+q+'”. Try All or another word.';
    if(value.alternatives.length){
     const labels=value.alternatives.map(key=>tabs[key]).join(' and ');
     status.textContent='No matches for “'+q+'” in '+tabs[active]+'. There '+(value.alternatives.length===1?'is a match in ':'are matches in ')+labels+'. Is that what you were looking for?';
     const choices=add(results,null,'div');choices.className='unified-search-filters unified-search-alternatives';
     choices.setAttribute('role','group');choices.setAttribute('aria-label','Search in another category');
     for(const key of value.alternatives){
      const button=add(choices,'Show '+tabs[key],'button');button.type='button';
      button.onclick=()=>{
       if(rev!==run)return;
       const tab=filters.find(candidate=>candidate.dataset.searchFilter===key);
       tab?.focus();tab?.click();
      };
     }
    }
    for(const found of value.groups){
     const section=add(results,null,'section');section.className='unified-search-section';
     add(section,found.label,'h3');const ul=add(section,null,'ul');
     for(const item of found.items){
      const li=add(ul,null,'li'),content=add(li,null,'div'),a=add(content,item.title,'a');a.href=item.href;
      if(item.detail)add(content,item.detail,'small');
      const share=add(li,'Share','button');share.type='button';share.className='unified-result-share';share.setAttribute('aria-label','Share '+item.title);
      share.onclick=async()=>{
       const out=await shareResult(item.href,location.origin,navigator);
       if(!out||rev!==run)return;
       let feedback=li.querySelector('.unified-share-feedback');
       if(!feedback){feedback=add(li,null,'div');feedback.className='unified-share-feedback';}
       feedback.replaceChildren();
       add(feedback,out.message,'span').setAttribute('role','status');
       if(out.url){const field=add(feedback,null,'input');field.type='url';field.readOnly=true;field.value=out.url;field.setAttribute('aria-label','Result link');field.focus();field.select();}
      };
     }
     if(found.more){const a=add(section,'See more '+found.label.toLocaleLowerCase(),'a');a.className='unified-search-more';a.href=found.more;}
    }
   }catch(error){if(rev===run)status.textContent=error.message||'Search couldn’t load.';}
   finally{if(rev===run)results.setAttribute('aria-busy','false');}
  }
  form.onsubmit=event=>{event.preventDefault();void search(true);};
  filters.forEach(button=>button.onclick=()=>{const value=button.dataset.searchFilter;if(value!==filter){setFilter(value);void search();}});
  input.addEventListener('input',()=>{run++;clear();});
 }
 function bindLaunchers(dialog){
  const input=dialog.querySelector('#global-query');
  const open=()=>{
   if(!dialog.open)dialog.showModal();
   input.focus();
  };
  document.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const trigger=event.target.closest('.header-search,[data-open-unified-search],a[href="/?search=1"]');
   if(!trigger)return;
   event.preventDefault();
   const nav=document.querySelector('#main-nav.expanded'),toggle=document.querySelector('.nav-toggle');
   if(nav&&toggle){
    nav.classList.remove('expanded');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Show navigation');
    if(nav.contains(trigger))toggle.focus({preventScroll:true});
   }
   open();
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
