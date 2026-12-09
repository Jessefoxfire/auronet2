(() => {
 const normal=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 const list=value=>Array.isArray(value)?value:[];
 const uid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
 const civicPath=(path,params)=>path+'?'+new URLSearchParams(params);
 const row=(title,href,detail='')=>({title,href,detail});
 const acceptedPath=href=>typeof href==='string'&&href.startsWith('/')&&!href.startsWith('//')&&!/[\u0000-\u001f\\]/.test(href);
 const dirEntry=(item,kind)=>row(item.name,civicPath('/directory/',{kind,entry:item.id}),kind==='people'?[item.aliasOrType,'Directory listing'].filter(Boolean).join(' · '):'Unit or service');
 async function queryAll(query,{request,posts,references,member}){
  const text=query.trim().slice(0,80),needle=normal(text),enc=encodeURIComponent(text);
  const matches=(...values)=>normal(values.filter(Boolean).join(' ')).includes(needle);
  const queryPath=(path,params)=>civicPath(path,{q:text,...params});
  function read(path,options){return Promise.resolve().then(()=>request(path,options));}
  const directory=member?read(queryPath('/api/directory',{kind:'all',page:'1'})):Promise.resolve({});
  const jobs=[];
  const add=(label,promise,more)=>jobs.push({label,promise,more});
  // Directory contacts may be visible to approved people without an AuroNet2
  // contact preference. Only the verified member route can offer Message.
  if(member){
   if((text.match(/\p{L}/gu)||[]).length>=2)add('AuroNet2 members',read('/api/member-search',{method:'POST',data:{query:text}}).then(data=>list(data.members).filter(item=>uid(item.id)||item.id==='owner').map(item=>row(item.name,civicPath('/directory/',{member:item.id}),'AuroNet2 member'))));
   add('People in the directory',directory.then(data=>list(data.entries).filter(item=>item.id&&item.entryKind==='people').map(item=>dirEntry(item,'people'))),queryPath('/directory/',{kind:'people'}));
  }
  add('Community posts',Promise.resolve().then(posts).then(data=>list(data).filter(item=>uid(item.id)&&matches(item.title,item.author,item.body,item.type)).map(item=>row(item.title,'/posts/'+item.id+'/',item.author||item.type))),queryPath('/',{}));
  if(member){
   add('News & Notes',read('/api/news-notes/search?q='+enc).then(data=>list(data.results).map(item=>row(item.title,item.url,'Issue '+item.issueNumber+' · Page '+item.pageNumber))),queryPath('/',{filter:'Newsletter'}));
   add('Units & services',directory.then(data=>list(data.entries).filter(item=>item.id&&item.entryKind==='units').map(item=>dirEntry(item,'units'))),queryPath('/directory/',{kind:'units'}));
   add('Products & services',read(queryPath('/api/local-guide',{scope:'published'})).then(data=>list(data.entries).map(item=>row(item.title,civicPath('/directory/',{guideq:text}),item.provider||item.kind))),civicPath('/directory/',{guideq:text}));
   add('Groups',read('/api/community-groups').then(data=>list(data.groups).filter(item=>uid(item.id)&&matches(item.name,item.description)).map(item=>row(item.name,'/groups/'+item.id+'/','Community group'))),queryPath('/groups/',{}));
   add('Marketplace',read('/api/marketplace').then(data=>list(data.listings).filter(item=>uid(item.id)&&matches(item.title,item.description,item.location,item.kind)).map(item=>row(item.title,civicPath('/buy-sell-donate/',{listing:item.id}),item.kind))),queryPath('/buy-sell-donate/',{}));
   add('References',Promise.resolve().then(references).then(data=>Object.entries(data?.pages||{}).filter(([key,item])=>/^[a-z0-9-]+$/.test(key)&&!['about','help','guidelines'].includes(key)&&matches(item.title,String(item.html||'').replace(/<[^>]*>/g,' '))).map(([key,item])=>row(item.title,'/references/'+key+'/','Reference library'))),queryPath('/references/',{}));
  }
  add('Events',read('/api/events').then(data=>list(data.events).filter(item=>uid(item.id)&&matches(item.title,item.description,item.venue,item.location)).map(item=>row(item.title,'/events/'+item.id+'/',item.location||item.venue))));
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
 function bind(dialog,providers){
  const form=dialog.querySelector('#global-search'),input=dialog.querySelector('#global-query'),status=dialog.querySelector('[data-search-status]'),results=dialog.querySelector('[data-search-results]');
  let run=0;
  const add=(element,text,tag)=>{
   const node=document.createElement(tag);
   if(text!==null)node.textContent=text;element.append(node);return node;
  };
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  form.onsubmit=async event=>{
   event.preventDefault();const q=input.value.trim(),rev=++run;
   results.replaceChildren();if(q.length<2){status.textContent='Enter at least two characters to search.';input.focus();return;}
   status.textContent='Searching AuroNet2…';results.setAttribute('aria-busy','true');
   try{
    const session=await window.AuroSecurity.ready;
    const value=await queryAll(q,{...providers,request,member:['Admin','Moderator','User'].includes(session.role)});
    if(rev!==run)return;
    status.textContent=value.groups.length?(value.unavailable?'Here are the results available now. Some sections couldn’t load.':'Results for “'+q+'”'):value.unavailable?'Some sections couldn’t load. Try the search again.':'No matches. Try a shorter name or another word.';
    for(const group of value.groups){
     const section=add(results,null,'section');section.className='unified-search-section';
     add(section,group.label,'h3');const ul=add(section,null,'ul');
     for(const item of group.items){
      const li=add(ul,null,'li'),a=add(li,item.title,'a');a.href=item.href;
      if(item.detail)add(li,item.detail,'small');
     }
     if(group.more){const a=add(section,'See more '+group.label.toLocaleLowerCase(),'a');a.className='unified-search-more';a.href=group.more;}
    }
   }catch(error){if(rev===run)status.textContent=error.message||'Search couldn’t load.';}
   finally{if(rev===run)results.setAttribute('aria-busy','false');}
  };
  input.addEventListener('input',()=>{run++;results.replaceChildren();results.setAttribute('aria-busy','false');status.textContent='';});
 }
 window.AuroUnifiedSearch={bind,queryAll};
})();
