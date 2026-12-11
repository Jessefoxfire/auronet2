/* This public shell grants no account access. A public card may contain a community-wide headline and preview image. */
(() => {
 const message=document.querySelector('[data-resume-message]'),retry=document.querySelector('[data-resume-retry]'),open=document.querySelector('[data-resume-open]'),returnTo=location.pathname+location.search;
 async function resume(){retry.hidden=true;open.hidden=true;message.textContent='Reconnecting with your existing Auronet2 session.';
  try{const response=await fetch('/api/session',{credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Connection unavailable');const session=await response.json();
   if(session.authenticated&&['Admin','Moderator','User'].includes(session.role)){
    if(history.state?.auronetSessionResumeAttempted){message.textContent='Your session is active. Open the post to continue.';open.href=location.pathname+location.search+location.hash;open.hidden=false;return;}
    history.replaceState({...history.state,auronetSessionResumeAttempted:true},'',location.href);location.reload();return;
   }
   location.replace((session.authenticated?'/account/?return_to=':'/sign-in/?return_to=')+encodeURIComponent(returnTo)+(session.idleTimedOut?'&reason=idle':''));
  }catch{message.textContent='Your session could not reconnect. Try again to continue.';retry.hidden=false;}
 }
 retry.onclick=resume;resume();
})();
