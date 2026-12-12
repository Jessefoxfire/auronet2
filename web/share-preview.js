(() => {
 const site='https://www.auronet2.com',logo='/assets/auronet2-favicon.svg?v=round-20261123',api='/api/share-previews';
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const create=(tag,name,value)=>{
  const node=document.createElement(tag);
  if(name)node.className=name;
  if(value)node.textContent=value;
  return node;
 };
 const button=(label,run)=>{const node=create('button','',label);node.type='button';node.onclick=run;return node;};
 const validTitle=value=>typeof value==='string'&&!!value.trim();
 function publicLink(value){
  try{
   const url=new URL(value,site);
   const match=/^\/share\/preview\/[plt]-([a-f0-9-]{36})-([a-f0-9-]{36})\/$/.exec(url.pathname);
   return url.origin===site&&(match&&uuid.test(match[1])&&uuid.test(match[2])&&!url.search||url.pathname==='/chatroom/'&&/^\?topic=ptdc-maze&card=1(?:&v=[a-f0-9]{8})?$/.test(url.search))&&!url.hash&&!url.username&&!url.password?url.href:'';
  }catch{return '';}
 }
 function imageLink(value){
  if(typeof value!=='string'||!value||value.startsWith('//'))return '';
  try{
   const here=window.location?.origin||site,url=new URL(value,here);
   if(url.origin!==here&&url.origin!==site||url.username||url.password)return '';
   return url.href;
  }catch{return '';}
 }
 function automaticCard(entry,id){
  try{
   if(!entry||!validTitle(entry.title)||!uuid.test(id||''))return null;
   const url=new URL(entry.url,site);
   if(url.origin!==site||url.pathname!=='/share/post/'+id+'/'||!/^\?v=\d+(?:&bulletin=1)?$/.test(url.search)||url.hash||url.username||url.password)return null;
   const image=new URL(entry.imageUrl,site);
   if(image.origin!==site||image.hash||image.username||image.password||!(
     entry.newsBulletin===true&&entry.hasPostImage===false&&url.searchParams.get('bulletin')==='1'&&image.pathname==='/share/news-bulletin/'+id+'.png'&&image.search==='?v='+url.searchParams.get('v')+'&layout=1'
     ||entry.hasPostImage===true&&image.pathname==='/share/post-image/'+id+'.jpg'&&image.search==='?v='+url.searchParams.get('v')
     ||entry.hasPostImage===false&&image.pathname==='/assets/pwa/icon-512.png'&&!image.search
   ))return null;
   return {url:url.href,title:entry.title,imageUrl:image.href,hasPostImage:entry.hasPostImage,newsBulletin:entry.newsBulletin===true};
  }catch{return null;}
 }
 function cardData(entry){
  const url=entry&&publicLink(entry.url);
  return url&&validTitle(entry.title)?{url,title:entry.title,imageUrl:imageLink(entry.imageUrl)}:null;
 }
 function bind(container,{kind,id,privateUrl,onLink=()=>{},approved,enabled=()=>true}){
  if(!container||!privateUrl)return null;
  const root=create('section','share-card-options'),caption=create('h3','','Link preview'),card=create('figure','share-card-mock'),controls=create('div','share-card-controls'),status=create('p','share-card-status');
  const image=create('img','share-card-image'),words=create('figcaption','share-card-copy'),title=create('strong'),domain=create('span','','auronet2.com');
  root.setAttribute('aria-label','Link preview and visibility');
  image.alt='';image.decoding='async';image.referrerPolicy='no-referrer';
  words.append(title,domain);card.append(image,words);
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  root.append(caption,card,controls,status);container.append(root);
  const known=cardData(approved);
  const canLookup=!known&&['post','listing','topic'].includes(kind)&&uuid.test(id||'');
  let automatic=null,published=known,candidate=null,author=false,publicChoice=!!known,review=false,busy=false;
  let destroyed=false,lastSignal='',generation=0,currentImage='',loadedImage='',imageError='';
  const urlQuery=api+'?'+new URLSearchParams({kind:kind||'',id:id||'',...(kind==='post'?{mode:'landing'}:{})});
  const describe=(value)=>{status.textContent=value;};
  function paint(){
   const active=automatic||(publicChoice&&published);
   const shown=review&&candidate?candidate:active;
   title.textContent=shown?.title||'Sign in | AuroNet2';
   image.hidden=!!shown&&!shown.imageUrl;
   const src=image.hidden?'':shown?.imageUrl||logo;
   if(currentImage!==src){
    currentImage=src;loadedImage='';imageError='';
    if(src){
     image.onload=()=>{if(!destroyed&&currentImage===src){loadedImage=src;if(review)paint();}};
     image.onerror=()=>{if(!destroyed&&currentImage===src){imageError=src;if(review)paint();}};
     image.src=src;
    }else image.removeAttribute('src');
   }
   card.classList.toggle('has-artwork',!!shown?.imageUrl);
   caption.textContent=review?'Preview before publishing':'Link preview';
   controls.replaceChildren();
   if(automatic){
    controls.append(create('p','share-card-note',automatic.newsBulletin?'Auronet2 News Bulletin and the article headline appear prominently in this share card. Sign-in is still required to read the full post.':automatic.hasPostImage?'Anyone with this link can see the headline and photo. Sign-in is still required to read the full post.':'This link preview uses the Auronet2 logo. Sign-in is still required to read the full post.'));
   }else if(review){
    const question=create('p','share-card-note','Make this title and image visible to anyone with the link? The content still requires sign-in.');
    if(!candidate.imageUrl)question.textContent='No image is available for this card. Make the title visible to anyone with the link? The content still requires sign-in.';
    const yes=button('Yes, show preview',()=>save(true)),no=button('No, keep it private',()=>{review=false;publicChoice=false;describe('Generic preview selected.');paint();controls.querySelector('button')?.focus();});
    if(candidate.imageUrl&&imageError===candidate.imageUrl)question.textContent='The image could not be shown. Keep the link private and try again.';
    yes.disabled=busy||!!candidate.imageUrl&&loadedImage!==candidate.imageUrl;no.disabled=busy;controls.append(question,yes,no);
   }else{
    const note=create('p','share-card-note',active?'Anyone with this link can see this preview. The content still requires sign-in.':'People without access see the generic AuroNet2 card.');
    controls.append(note);
    if(published){
     const switcher=button(active?'Use generic card':'Use headline preview',()=>{publicChoice=!publicChoice;describe('');paint();controls.querySelector('button')?.focus();});
     switcher.disabled=busy;
     controls.append(switcher);
     if(author&&!known){const revoke=button('Turn off public preview',()=>save(false));revoke.disabled=busy;controls.append(revoke);}
    }else if(author&&candidate){
     const show=button('Review headline preview',()=>{review=true;describe('');paint();controls.querySelector('button')?.focus();});
     show.disabled=busy;
     controls.append(show);
    }
   }
   const item=active?{url:active.url,publicPreview:true,title:active.title}:{url:privateUrl,publicPreview:false,title:null};
   if(item.url!==lastSignal){lastSignal=item.url;onLink(item);}
  }
  function apply(data){
   automatic=kind==='post'?automaticCard(data?.automaticPreview,id):null;
   author=data?.canPublish===true;
   candidate=author&&validTitle(data?.candidate?.title)&&typeof data.candidate.version==='string'&&data.candidate.version?{title:data.candidate.title,imageUrl:imageLink(data.candidate.imageUrl),version:data.candidate.version}:null;
   published=cardData(data?.preview);
  }
  async function save(publish){
   if(!author||busy||destroyed||!enabled()||publish&&(!candidate||!review||!!candidate.imageUrl&&loadedImage!==candidate.imageUrl))return;
   const version=++generation;
   busy=true;describe(publish?'Publishing link preview…':'Turning off link preview…');paint();
   try{
    const data=await window.AuroSecurity.request(api,{method:'PUT',data:{kind,id,enabled:publish,...(publish?{confirm:true,version:candidate.version}:{})}});
    if(destroyed||version!==generation)return;
    apply(data);
    if(publish&&!published)throw Error('Preview could not be confirmed.');
    publicChoice=publish;review=false;
    describe(publish?'Public preview is ready to share.':'Public preview turned off. Previously sent cards may still show a saved copy.');
   }catch(error){
    if(!destroyed&&publish&&error.status===409){
     try{
      const fresh=await window.AuroSecurity.request(urlQuery);
      if(!destroyed&&version===generation){apply(fresh);review=false;publicChoice=false;describe('The preview changed. Review it again before publishing.');}
     }catch{if(!destroyed)describe('The preview changed. Close and open Share again to review the latest version.');}
    }else if(!destroyed)describe(publish?'The preview could not be published. Please try again.':'The preview could not be turned off. Please try again.');
   }finally{
    if(!destroyed){busy=false;paint();controls.querySelector('button')?.focus();}
   }
  }
  paint();
  if(canLookup&&window.AuroSecurity?.request){
   const version=++generation;
   window.AuroSecurity.request(urlQuery).then(data=>{
    if(destroyed||generation!==version)return;
    apply(data);publicChoice=!!published;paint();
   }).catch(()=>{ /* The private link never depends on a preview lookup. */ });
  }
  return {destroy(){destroyed=true;generation++;root.remove();}};
 }
 window.AuroSharePreview={bind};
})();
