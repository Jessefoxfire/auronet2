(() => {
 const route='/api/chatroom',idPattern=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const clock=new Intl.DateTimeFormat('en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 function markup(){
  return '<section class="chatroom" data-chatroom aria-label="Community chat"><p class="chatroom-intro">A shared room for approved members. Everyone in the room can read what you post here. Keep it respectful and avoid sharing private details. This room shows up to 60 recent messages from the past seven days.</p><ol class="chatroom-messages" aria-label="Recent chat messages" aria-live="polite" aria-relevant="additions" role="log" tabindex="0"></ol><p class="chatroom-status" role="status">Loading chat…</p><form class="chatroom-compose"><label for="chatroom-text">Message the room</label><textarea id="chatroom-text" rows="2" maxlength="1000" required placeholder="Write a message…"></textarea><div class="chatroom-action"><button type="submit" class="local-action">Send</button><span>Keep it to 1,000 characters.</span></div></form><button type="button" class="chatroom-refresh">Refresh chat</button></section>';
 }
 function bind(root){
  if(!root||root.dataset.chatroomBound)return;
  root.dataset.chatroomBound='true';
  const request=(path,options)=>window.AuroSecurity.request(path,options);
  const list=root.querySelector('.chatroom-messages'),status=root.querySelector('.chatroom-status'),form=root.querySelector('form'),field=root.querySelector('textarea'),send=form.querySelector('button'),refreshButton=root.querySelector('.chatroom-refresh');
  let current=[],loading=false,sending=false,version=0,pollFailed=false,stopped=false;
  const rows=new Map();
  const make=(tag,text,css)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(css)el.className=css;return el;};
  const say=text=>{if(status.textContent!==text)status.textContent=text;};
  function paint(items,{forceBottom=false}={}){
   const stick=forceBottom||!current.length||list.scrollHeight-list.scrollTop-list.clientHeight<32;
   const keep=new Set(items.map(item=>item.id));
   for(const [id,row] of rows)if(!keep.has(id)){row.remove();rows.delete(id);}
   let before=list.firstElementChild;
   for(const item of items){
    let row=rows.get(item.id);
    if(!row){
     row=make('li',undefined,item.mine?'chatroom-mine':'');
     const head=make('div',undefined,'chatroom-meta'),time=make('time',clock.format(new Date(item.at)));
     time.dateTime=new Date(item.at).toISOString();
     head.append(make('strong',item.mine?'You':item.author),time);
     row.append(head,make('p',item.text));
     if(item.canRemove){
      const button=make('button','Remove','chatroom-remove');button.type='button';
      button.setAttribute('aria-label','Remove message by '+(item.mine?'you':item.author));
      button.onclick=async()=>{
       if(button.disabled||!window.confirm('Remove this message from the chatroom?'))return;
       button.disabled=true;
       try{
        await request(route+'/'+item.id+'/remove',{method:'POST',data:{confirm:true}});
        if(!root.isConnected)return;
        version++;paint(current.filter(message=>message.id!==item.id));say('Message removed.');
       }catch(error){if(root.isConnected){button.disabled=false;say(error.message);}}
      };
      head.append(button);
     }
     rows.set(item.id,row);
    }
    if(row===before)before=before.nextElementSibling;else list.insertBefore(row,before);
   }
   current=items;
   if(stick)list.scrollTop=list.scrollHeight;
  }
  async function refresh(){
   if(stopped||!root.isConnected||document.hidden||loading)return;
   loading=true;refreshButton.disabled=true;
   const start=version;
   try{
    const {messages}=await request(route);
    if(!root.isConnected||version!==start)return;
    paint(messages.filter(item=>idPattern.test(item.id)));
    if(!sending&&(pollFailed||status.textContent==='Loading chat…'||!status.textContent||status.textContent.startsWith('No messages yet')))say(messages.length?'':'No messages yet. Start the conversation.');
    pollFailed=false;
   }catch(error){
    if(!root.isConnected)return;
    pollFailed=true;say(error.message||'Chat could not refresh. Try again.');
    if(error.status===401||error.status===403){stopped=true;send.disabled=true;paint([]);}
   }finally{loading=false;if(root.isConnected)refreshButton.disabled=stopped;}
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const text=field.value.trim(),draft=field.value;
   if(sending||stopped||!text)return;
   sending=true;send.disabled=true;say('Sending…');
   try{
    const {message}=await request(route,{method:'POST',data:{text}});
    if(!root.isConnected)return;
    if(field.value===draft)field.value='';
    version++;
    paint([...current.filter(item=>item.id!==message.id),message].sort((a,b)=>a.id.localeCompare(b.id)),{forceBottom:true});
    say('Message sent.');
   }catch(error){if(root.isConnected)say(error.message||'Message was not confirmed. Refresh before trying again.');}
   finally{sending=false;if(root.isConnected)send.disabled=stopped;}
  };
  refreshButton.onclick=()=>refresh();
  const tick=async()=>{
   if(stopped||!root.isConnected)return;
   await refresh();
   if(!stopped&&root.isConnected)setTimeout(tick,10000);
  };
  tick();
 }
 window.AuroChatroom={markup,bind};
})();
