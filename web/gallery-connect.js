(async()=>{
 const button=document.querySelector('button'),status=document.querySelector('#account'),login=document.querySelector('#login');
 try{
  const query=new URLSearchParams(location.search);
  if(location.search){
   const state=query.get('state'),challenge=query.get('challenge');
   if(![state,challenge].every(v=>/^[\w-]{43}$/.test(v)))throw Error();
   sessionStorage.setItem('gallery-connect',JSON.stringify({state,challenge,until:Date.now()+600000}));
   history.replaceState(null,'','/gallery-connect/');
  }
  const {state,challenge,until}=JSON.parse(sessionStorage.getItem('gallery-connect'));
  if(Date.now()>=until)throw Error();
  const response=await fetch('/api/session',{cache:'no-store'});
  if(!response.ok&&response.status!==401)throw Error();
  const me=response.ok?await response.json():{};
  if(!me.authenticated){status.textContent='Sign in with your approved Auronet2 account to continue.';login.hidden=false;return;}
  if(!me.csrfToken||!['Admin','Moderator','User'].includes(me.role)){status.textContent='Only approved Auronet2 members can continue.';return;}
  status.textContent='Signed in as '+me.displayName+'. Allow this connection?';
  button.hidden=false;
  button.onclick=async()=>{
   button.disabled=true;
   try{
    const r=await fetch('/api/gallery/approve',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrfToken},body:JSON.stringify({state,challenge})});
    if(!r.ok)throw Error();
    const data=await r.json();
    sessionStorage.removeItem('gallery-connect');
    location.replace(data.location);
   }catch{status.textContent='Could not connect. Return to The Gallery and try again.';}
  };
 }catch{status.textContent='Start a new sign-in from The Gallery.';}
})();
