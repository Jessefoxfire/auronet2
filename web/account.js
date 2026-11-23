(() => {
 const names={'sign-in':'Welcome back.','create-account':'Welcome home.','forgot-password':'A fresh start.','account-action':'Your account, protected.','account':'Your AuroNet account.'};
 const titles={'sign-in':'Sign in','create-account':'Request to join','forgot-password':'Reset your password','account-action':'Email confirmation',account:'Your account'};
 const safeReturn=()=>{const next=new URLSearchParams(location.search).get('return_to')||'/';try{const u=new URL(next,location.origin);return u.origin===location.origin&&!/^\/\//.test(next)?u.pathname+u.search:'/';}catch{return '/';}};
 function passwordField(label,name,autocomplete){return `<label>${label}<span class="password-field"><input type="password" name="${name}" aria-label="${label}" autocomplete="${autocomplete}" minlength="6" maxlength="128" required><button class="password-toggle" type="button" aria-label="Show ${label.toLowerCase()}" data-password="${name}">Show</button></span></label>`;}
 function markup(name){
  const signup=name==='create-account',reset=name==='forgot-password',action=name==='account-action',account=name==='account';
  const mode=new URLSearchParams(location.search).get('mode'),newPassword=signup||action&&mode==='resetPassword';
  let fields=account?'<div id="account-state" role="status">Checking your account…</div>':`<form id="account-form" class="account-form" autocomplete="on">${signup?'<label>Your name<input name="name" autocomplete="name" maxlength="100" required></label>':''}${!action?'<label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label>':''}${!reset&&(!action||mode==='resetPassword')?passwordField(newPassword?'Create a password':'Password','password',newPassword?'new-password':'current-password'):''}${newPassword?'<p class="password-help">Use at least 6 characters. No special characters required.</p>'+passwordField('Confirm password','confirmPassword','new-password'):''}${signup?'<label class="account-privacy"><input type="checkbox" name="privacy" required><span>I understand that Firebase securely handles account sign-in and password recovery, and Auronet2 securely stores my account details to manage access.</span></label>':''}<button type="submit" class="local-action account-submit" disabled>${signup?'Submit request to join':reset?'Send reset email':action?(mode==='resetPassword'?'Set new password':'Verify my email'):'Sign in'}</button><p id="account-status" class="account-status" role="status" aria-live="polite">Preparing secure sign-in…</p></form>`;
  return `<div class="account-layout"><aside class="account-story"><span class="eyebrow">OUR COMMUNITY, RECONNECTED.</span><h2>${names[name]}</h2><p>A place to share, discover, and return to the conversation.</p><span class="account-story-note">Your own account.<br>Your place in the community.</span></aside><section class="account-card"><a class="account-home" href="/">Auronet2</a><h1 tabindex="-1">${titles[name]}</h1><p class="account-intro">${signup?'Please submit your request to join. We’ll get back to you within 48 hours to let you know whether you’ve been approved.':reset?'We’ll email you a link to choose a new password.':action?'Complete the step requested in your email.':account?'Manage your access to the community.':'Sign in with your email and password. New here? Please submit your request to join. We’ll get back to you within 48 hours to let you know whether you’ve been approved.'}</p>${fields}${!account?`<nav class="account-links" aria-label="Account options">${name==='sign-in'?'<a href="/forgot-password/">Forgot your password?</a><span>New here? <a class="join-request-link" href="/create-account/">Request to join</a></span>':'<a href="/sign-in/">Return to sign in</a>'}</nav>`:''}<p class="account-footnote">Sign-in is required to view community content. Passwords are managed securely by Firebase.</p></section></div>`;
 }
 async function config(){const r=await fetch('/api/auth/config',{credentials:'same-origin',cache:'no-store',mode:'same-origin',referrerPolicy:'same-origin',redirect:'error'});const v=await r.json();if(!r.ok)throw Error(v.error||'Account sign-in is temporarily unavailable.');return v;}
 async function send(path,data,configuration){configuration=await config();const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-CSRF-Token':configuration.csrfToken},body:JSON.stringify(data)});const value=await r.json();if(!r.ok)throw Error(value.error||'Please try again.');return value;}
 async function bind(name){
  const root=document.querySelector('.account-card');if(!root)return;
  let configuration;try{configuration=await config();}catch(error){const status=root.querySelector('#account-status,#account-state');if(status)status.textContent=error.message;return;}
  if(!root.isConnected)return;
  root.querySelectorAll('[data-password]').forEach(button=>button.onclick=()=>{const input=root.querySelector(`[name="${button.dataset.password}"]`);input.type=input.type==='password'?'text':'password';button.textContent=input.type==='password'?'Show':'Hide';button.setAttribute('aria-label',(input.type==='password'?'Show ':'Hide ')+button.dataset.password);});
  if(name==='account'){
   const status=root.querySelector('#account-state'),s=await window.AuroSecurity.ready;if(!root.isConnected)return;
   if(!s.authenticated)status.innerHTML='<p>You’re browsing as a visitor.</p><a class="local-action" href="/sign-in/">Sign in</a>';
   else if(s.mode==='verify-email')status.innerHTML='<h2>Check your inbox.</h2><p>'+((new URLSearchParams(location.search).get('email')==='retry')?'Your account was created, but the verification email could not be sent. Please resend it below.':'Your request to join has been received. Please verify your email address. We’ll get back to you within 48 hours to let you know whether you’ve been approved. Community pages open after verification and approval.')+'</p><button class="local-action" id="resend-email">Resend verification email</button><a class="account-check" href="/account/" data-external> I’ve verified my email</a><p id="account-email-status" role="status"></p>';
   else if(s.mode==='pending')status.innerHTML='<h2>You’re on the list.</h2><p>Your email is verified and your request to join is awaiting review. We’ll get back to you within 48 hours to let you know whether you’ve been approved. Community pages open after approval.</p>';
   else if(s.mode==='suspended')status.innerHTML='<h2>Account access is paused.</h2><p>Your request was not approved or your account access has been paused. Please contact the review committee for more information.</p>';
   else status.innerHTML='<h2>Welcome, '+escapeHTML(s.displayName)+'.</h2><p>Your account is ready.</p><a class="local-action" href="'+escapeHTML(safeReturn())+'">Continue</a>';
   const resend=root.querySelector('#resend-email');if(resend)resend.onclick=async()=>{resend.disabled=true;try{await send('resend-verification',{},configuration);root.querySelector('#account-email-status').textContent='Verification email sent. Please check your inbox.';}catch(e){root.querySelector('#account-email-status').textContent=e.message;}finally{resend.disabled=false;}};
   if(s.authenticated&&['verify-email','pending'].includes(s.mode)){const home=document.createElement('a');home.className='local-action';home.href='/';home.textContent='Continue to home';status.append(home);}
   if(s.authenticated){const logout=document.createElement('button');logout.className='text-button account-signout';logout.textContent='Sign out';logout.onclick=async()=>{logout.disabled=true;try{await send('logout',{},configuration);location.assign('/');}catch(e){status.textContent=e.message;logout.disabled=false;}};status.append(logout);}
   return;
  }
  const form=root.querySelector('#account-form'),button=form.querySelector('[type="submit"]'),status=root.querySelector('#account-status');
  if(!configuration.configured){status.textContent='Account sign-in is being prepared. Please check back shortly.';return;}
  button.disabled=false;status.textContent='';
  form.onsubmit=async event=>{
   event.preventDefault();const data=new FormData(form);button.disabled=true;status.textContent='Please wait…';
   try{
    if(data.has('confirmPassword')&&data.get('password')!==data.get('confirmPassword'))throw Error('The passwords do not match.');
    if(name==='create-account'){
     const value=await send('sign-up',{name:String(data.get('name')).trim(),email:String(data.get('email')).trim(),password:String(data.get('password'))},configuration);
     form.reset();location.assign(value.verificationSent?'/account/?request=submitted':'/account/?request=submitted&email=retry');
    }else if(name==='sign-in'){
     await send('sign-in',{email:String(data.get('email')).trim(),password:String(data.get('password'))},configuration);form.reset();location.assign('/account/?return_to='+encodeURIComponent(safeReturn()));
    }else if(name==='forgot-password'){
     const value=await send('reset-password',{email:String(data.get('email')).trim()},configuration);status.textContent=value.message;form.reset();
    }else{
     const params=new URLSearchParams(location.search);await send('email-action',{mode:params.get('mode'),code:params.get('oobCode'),...(data.get('password')?{password:String(data.get('password'))}:{})},configuration);form.reset();history.replaceState(null,'','/account-action/');status.textContent='Done. You can now sign in to your account.';button.hidden=true;
    }
   }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  };
 }
 window.AuroAccount={markup,bind,async signOut(){try{await send('logout',{},await config());location.assign('/');}catch{location.assign('/account/');}}};
})();
