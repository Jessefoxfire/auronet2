(() => {
 const tones=['','🏻','🏼','🏽','🏾','🏿'],toneNames=['Default','Light','Medium-light','Medium','Medium-dark','Dark'];
 const choices=[['👍','Like',true],['❤️','Love'],['🙏','Thanks',true],['😊','Smile'],['🎉','Celebrate'],['🤔','Thoughtful']];
 const preferences=new Map(),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const shareLink=post=>'https://auronet2-private.vercel.app/posts/'+encodeURIComponent(post.id)+'/';
 const shareText=post=>[post.title,[post.author,post.date].filter(Boolean).join(' · '),post.body,'Shared from Auronet2'].filter(Boolean).join('\n\n');
 function markup(post){return `<section class="post-actions" aria-label="Post reactions and sharing"><div><span class="post-actions-label">React</span><div class="post-reactions" role="group" aria-label="Choose your reaction"></div></div><button type="button" class="post-share-button">Share</button><p class="post-reaction-status" role="status" aria-live="polite">Loading reactions…</p></section>`;}
 function openShare(post){
  const dialog=document.createElement('dialog');dialog.className='post-share-dialog';dialog.setAttribute('aria-labelledby','post-share-title');dialog.innerHTML='<header><h2 id="post-share-title">Share this post</h2><button type="button" data-close>Close</button></header><div class="post-share-modes" role="group" aria-label="Share format"><button type="button" data-mode="link">Link</button><button type="button" data-mode="text">Text</button></div><p data-share-hint></p><label>Ready to share<textarea readonly rows="6" spellcheck="false"></textarea></label><div class="post-share-actions"><button type="button" data-share>Share</button><button type="button" data-copy>Copy link</button></div><p role="status" aria-live="polite"></p>';
  document.body.append(dialog);let mode='link';const field=dialog.querySelector('textarea'),message=dialog.querySelector('[role=status]'),copy=dialog.querySelector('[data-copy]');
  const update=()=>{field.value=mode==='link'?shareLink(post):shareText(post);dialog.querySelector('[data-share-hint]').textContent=mode==='link'?'An approved Auronet2 account and access to this post are required to open the link.':'Shares the title and full message as text. Recipients can read it without an Auronet2 account.';copy.textContent=mode==='link'?'Copy link':'Copy text';dialog.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));message.textContent='';};
  dialog.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;update();});
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);message.textContent=mode==='link'?'Link copied.':'Post text copied.';}catch{field.focus();field.select();message.textContent='Select and copy the text above.';}};
  dialog.querySelector('[data-share]').onclick=async()=>{if(!navigator.share){await copy.onclick();return;}try{await navigator.share(mode==='link'?{title:'Auronet2 community post',url:shareLink(post)}:{title:post.title||'Auronet2 community post',text:shareText(post)});message.textContent='Shared.';}catch(error){if(error.name!=='AbortError')message.textContent='Sharing is unavailable here. Use '+(mode==='link'?'Copy link.':'Copy text.');}};
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});update();dialog.showModal();
 }
 async function bind(post,root){
  if(!root)return;root.querySelector('.post-share-button').onclick=()=>openShare(post);
  const group=root.querySelector('.post-reactions'),status=root.querySelector('.post-reaction-status');let state={counts:{},mine:null},loaded=false,busy=false;
  const variants=(base,hasTones)=>hasTones?tones.map(t=>base+t):[base];
  function draw(){
   group.replaceChildren();for(const [base,label,hasTones] of choices){
    const values=variants(base,hasTones),selected=values.includes(state.mine),count=values.reduce((n,e)=>n+(Number(state.counts[e])||0),0),wrap=document.createElement('div');wrap.className='post-reaction-group';
    const button=document.createElement('button');button.type='button';button.className='post-reaction';button.disabled=!loaded||busy;button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',`${label}: ${count}${selected?', your reaction':''}`);button.title=label;button.textContent=(selected?state.mine:preferences.get(base)||base)+' '+count;button.onclick=()=>send(selected?null:preferences.get(base)||base);
    wrap.append(button);
    if(hasTones){const choose=document.createElement('button');choose.type='button';choose.className='post-reaction-tone';choose.textContent='Tone';choose.disabled=!loaded||busy;choose.setAttribute('aria-label','Choose skin tone for '+label);choose.setAttribute('aria-expanded','false');choose.onclick=()=>{const current=wrap.querySelector('.post-tone-picker');if(current){current.remove();choose.setAttribute('aria-expanded','false');return;}group.querySelectorAll('.post-tone-picker').forEach(p=>p.remove());group.querySelectorAll('.post-reaction-tone').forEach(b=>b.setAttribute('aria-expanded','false'));const picker=document.createElement('div');picker.className='post-tone-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label',label+' skin tone');values.forEach((emoji,i)=>{const option=document.createElement('button');option.type='button';option.textContent=emoji;option.setAttribute('aria-label',label+': '+toneNames[i]+' skin tone');option.onclick=()=>{preferences.set(base,emoji);send(emoji);};picker.append(option);});wrap.append(picker);choose.setAttribute('aria-expanded','true');};wrap.append(choose);}
    group.append(wrap);
   }
  }
  async function send(emoji){if(busy||!loaded)return;busy=true;draw();try{const result=await window.AuroSecurity.request('/api/posts/'+encodeURIComponent(post.id)+'/reactions',{method:'POST',data:{emoji}});if(!root.isConnected)return;state=result;status.textContent=emoji?'Reaction added.':'Reaction removed.';}catch(error){if(root.isConnected)status.textContent=error.message;}finally{busy=false;if(root.isConnected)draw();}}
  draw();try{const result=await window.AuroSecurity.request('/api/posts/'+encodeURIComponent(post.id)+'/reactions');if(!root.isConnected)return;state=result;loaded=true;for(const [base,,hasTones] of choices)if(hasTones&&variants(base,true).includes(state.mine))preferences.set(base,state.mine);status.textContent='';draw();}catch(error){if(root.isConnected)status.textContent=error.message;}
 }
 window.AuroPostActions={markup,bind,shareLink,shareText};
})();
