(() => {
 function automaticSignInEnabled(){try{return localStorage.getItem('auronet2-auto-sign-in')!=='off';}catch{return true;}}
 function setAutomaticSignIn(enabled){try{localStorage.setItem('auronet2-auto-sign-in',enabled?'on':'off');}catch{}}
 function instantInvite(){const token=new URLSearchParams(location.search).get('invite')||'';return /^[A-Za-z0-9_-]{43}$/.test(token)?token:'';}
 function bindAutomaticSignIn(form,configuration){
  const email=form.elements?.username||form.elements?.email,password=form.elements?.password,remember=form.elements?.rememberDevice;
  if(!email||!password||!form.requestSubmit||configuration.automaticSignInAllowed===false)return;
  const browser=typeof navigator==='undefined'?null:navigator;let attempted=false,reading=false,lookedUp=false,editing=false,locked=new URLSearchParams(location.search).get('idle_lock')==='1';
  const available=()=>form.isConnected&&!document.hidden&&document.hasFocus?.()!==false&&!locked&&!editing&&!attempted&&remember?.checked!==false&&automaticSignInEnabled()&&form.getAttribute('aria-busy')!=='true';
  const autofilled=input=>[':autofill',':-webkit-autofill'].some(selector=>{try{return input.matches(selector);}catch{return false;}});
  async function resume(){if(!available()||reading)return;let saved=false;
   if(!lookedUp&&browser?.credentials?.get){lookedUp=true;reading=true;try{const credential=await browser.credentials.get({password:true,mediation:'silent'});if(!available())return;if(credential?.id&&credential.password){email.value=credential.id;password.value=credential.password;saved=true;}}catch{}finally{reading=false;}}
   if(!available()||!email.value||!password.value||!(saved||autofilled(email)&&autofilled(password))||form.checkValidity?.()===false)return;
   attempted=true;form.requestSubmit();
  }
  form.addEventListener('input',event=>{if(event.isTrusted&&/^(insertText|delete)/.test(event.inputType||''))editing=true;else resume();});form.addEventListener('change',resume);form.addEventListener('animationstart',event=>{if(event.animationName==='auronet-autofill')resume();});
  const wake=event=>{if(!event.isTrusted)return;if(!document.hidden&&document.hasFocus?.()!==false){locked=false;if(event.target===email||event.target===password||event.target===remember)return;resume();}};
  if(locked){document.addEventListener('pointerdown',wake,{once:true});document.addEventListener('keydown',event=>{if(event.target===email||event.target===password)editing=true;wake(event);},{once:true});}
  window.addEventListener('focus',wake);window.addEventListener('pageshow',wake);document.addEventListener('visibilitychange',wake);
  remember?.addEventListener('change',()=>{setAutomaticSignIn(remember.checked);if(remember.checked)resume();});
  resume();for(const delay of [250,750,1500,3000,6000])setTimeout(resume,delay);
 }
 const names={'sign-in':'Welcome back.','create-account':'Welcome home.','forgot-password':'A fresh start.','account-action':'Your account, protected.','account':'Your AuroNet account.'};
 const titles={'sign-in':'Sign in','create-account':'Request to join','forgot-password':'Reset your password','account-action':'Email confirmation',account:'Your account'};
 function passwordField(label,name,autocomplete){return `<label>${label}<span class="password-field"><input type="password" name="${name}" aria-label="${label}" autocomplete="${autocomplete}" minlength="6" maxlength="128" required><button class="password-toggle" type="button" aria-label="Show ${label.toLowerCase()}" data-password="${name}">Show</button></span></label>`;}
 function markup(name){
  const signup=name==='create-account',reset=name==='forgot-password',action=name==='account-action',account=name==='account';
  const mode=new URLSearchParams(location.search).get('mode'),newPassword=signup||action&&mode==='resetPassword';
  let fields=account?'<div id="account-state" role="status">Checking your account…</div>':`<form id="account-form" class="account-form" autocomplete="on">${signup?'<label>Your name<input name="name" autocomplete="name" maxlength="100" required></label><label>Your community<input name="community" maxlength="100" required></label><label>Country you’re in<input name="country" autocomplete="country-name" maxlength="100" required></label><label>Community status<select name="communityStatus" required><option value="">Choose your status</option><option>Aurovilian</option><option>Non-Aurovilian</option><option>Citizen of the universe</option></select></label>':''}${!action?`<label>Email address<input type="email" name="${name==='sign-in'?'username':'email'}" autocomplete="${name==='sign-in'?'username':'email'}" maxlength="254" required></label>`:''}${!reset&&(!action||mode==='resetPassword')?passwordField(newPassword?'Create a password':'Password','password',newPassword?'new-password':'current-password'):''}${name==='sign-in'?'<label class="account-privacy"><input type="checkbox" name="rememberDevice" '+(automaticSignInEnabled()?'checked':'')+'><span>Sign me in automatically on this device</span></label>':''}${newPassword?'<p class="password-help">Use at least 6 characters. No special characters required.</p>'+passwordField('Confirm password','confirmPassword','new-password'):''}${signup?(window.AuroMemberContact?.signupFields()||''):''}${signup&&!instantInvite()?(window.AuroJoinSurvey?.markup()||''):''}${signup?'<label class="account-privacy"><input type="checkbox" name="privacy" required><span>I understand that Firebase securely handles account sign-in and password recovery, and Auronet2 securely stores my account details to manage access.</span></label>':''}<button type="submit" class="local-action account-submit" disabled>${signup?(instantInvite()?'Create account':'Submit application'):reset?'Send reset email':action?(mode==='resetPassword'?'Set new password':'Verify my email'):'Sign in'}</button>${name==='sign-in'?'<div class="account-progress" role="progressbar" aria-label="Signing you in" hidden><span></span></div>':''}<p id="account-status" class="account-status" role="status" aria-live="polite">Preparing secure sign-in…</p></form>`;
  return `<div class="account-layout"><aside class="account-story"><span class="eyebrow">OUR COMMUNITY, RECONNECTED.</span><h2>${names[name]}</h2><p>A place to share, discover, and return to the conversation.</p><span class="account-story-note">Your own account.<br>Your place in the community.</span></aside><section class="account-card"><a class="account-home" href="/">Auronet2</a><h1 tabindex="-1">${signup&&instantInvite()?'Join Auronet2':titles[name]}</h1><p class="account-intro">${signup&&instantInvite()?'Join Auronet2 instantly. Your account will be approved automatically and you’ll receive a welcome email.':signup?'Please submit your request to join. We’ll get back to you within 48 hours to let you know whether you’ve been approved. No confirmation email is required.':reset?'We’ll email you a link to choose a new password.':action?'Complete the step requested in your email.':account?'Manage your access to the community.':'Sign in with your email and password. New here? Please submit your request to join. We’ll get back to you within 48 hours to let you know whether you’ve been approved.'}</p>${fields}${!account?`<nav class="account-links" aria-label="Account options">${name==='sign-in'?'<div class="account-join"><p>New to AuroNet2?</p><a class="join-request-link" href="/create-account/">Request to Join <span aria-hidden="true">→</span></a></div><a href="/forgot-password/">Forgot your password?</a>':'<a href="/sign-in/">Return to sign in</a>'}</nav>`:''}<p class="account-footnote">Sign-in is required to view community content. Passwords are managed securely by Firebase.</p></section></div>`;
 }
 function signInTarget(){if(new URLSearchParams(location.search).get('return_to')==='/gallery-connect/')return '/gallery-connect/';const raw=new URLSearchParams(location.search).get('return_to')||'',requested=raw.startsWith('/chatroom/?')?raw.replace(/&card=0$/,''):raw;return /^\/chatroom\/\?(?:topic=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:&message=\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})?|message=\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(requested)?requested:/^\/chatroom\/\?topic=[a-z][a-z0-9-]{1,79}$/.test(requested)?requested:/^\/profile\/\?contactRequest=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requested)?requested:/^\/buy-sell-donate\/\?listing=[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requested)?requested:/^\/(?:aurosocial|social)\/\?post=[a-f0-9-]{36}(?:&conversation=1)?$/.test(requested)?requested:['/profile/','/profile/?edit=contact','/chatroom/','/chatroom','/buy-sell-donate/','/aurosocial/','/aurosocial/?feed=media','/aurosocial/?feed=mine','/aurosocial/?compose=1','/notifications/','/social/','/blogs/','/social/?feed=media','/social/?feed=mine','/social/?compose=1'].includes(requested)?requested:/^\/(?:posts|news)\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\/$/.test(requested)?requested:'/';}
 async function config(){const r=await fetch('/api/auth/config',{credentials:'same-origin',cache:'no-store',mode:'same-origin',referrerPolicy:'same-origin',redirect:'error'});const v=await r.json();if(!r.ok)throw Error(v.error||'Account sign-in is temporarily unavailable.');return v;}
 async function send(path,data,configuration){
  if(!configuration?.csrfToken||Number(configuration.csrfToken.split('.')[0])<=Date.now()+60000)configuration=await config();
  const submit=async()=>{const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-CSRF-Token':configuration.csrfToken},body:JSON.stringify(data)});return {response:r,value:await r.json()};};
  let result=await submit();if(result.response.status===403&&result.value.error==='Please refresh this page and try again.'){configuration=await config();result=await submit();}
  if(!result.response.ok)throw Error(result.value.error||'Please try again.');return result.value;
 }
 async function bind(name){
  const root=document.querySelector('.account-card');if(!root)return;
  let configuration;try{configuration=await config();}catch(error){const status=root.querySelector('#account-status,#account-state');if(status)status.textContent=error.message;return;}
  if(!root.isConnected)return;
  if(name==='create-account'&&new URLSearchParams(location.search).has('invite')){try{if(!instantInvite())throw Error('This instant-join link is invalid or no longer active.');await send('invite-info',{token:instantInvite()},configuration);}catch(error){root.querySelector('#account-status').textContent=error.message;return;}}
  if(name==='sign-in'&&window.AuroSecurity){try{const session=await window.AuroSecurity.ready;if(session.authenticated&&['Admin','Moderator','User'].includes(session.role)){location.replace(signInTarget());return;}}catch{}}
  root.querySelectorAll('[data-password]').forEach(button=>button.onclick=()=>{const input=root.querySelector(`[name="${button.dataset.password}"]`);input.type=input.type==='password'?'text':'password';button.textContent=input.type==='password'?'Show':'Hide';button.setAttribute('aria-label',(input.type==='password'?'Show ':'Hide ')+button.dataset.password);});
  if(name==='account'){
   const status=root.querySelector('#account-state'),s=await window.AuroSecurity.ready;if(!root.isConnected)return;
   if(!s.authenticated)status.innerHTML='<p>You’re browsing as a visitor.</p><a class="local-action" href="/sign-in/">Sign in</a>';
   else if(s.mode==='pending')status.innerHTML='<h2>You’re on the list.</h2><p>Thanks for registering an account on Auronet2! You&#39;ll be notified as soon as your registration has been approved. Shouldn&#39;t be long!</p>';
   else if(s.mode==='suspended')status.innerHTML='<h2>Account access is paused.</h2><p>Your request was not approved or your account access has been paused. Please contact the review committee for more information.</p>';
   else if(['Admin','Moderator','User'].includes(s.role)){location.replace('/');return;}
   else status.innerHTML='<p>Your account requires review before community access is available.</p>';
   if(s.authenticated&&new URLSearchParams(location.search).get('contact')==='not-saved'){const note=document.createElement('p');note.textContent='Your account was created, but the optional message links weren’t saved. You can add them in your profile once approved.';status.append(note);}
   if(s.authenticated){const logout=document.createElement('button');logout.className='text-button account-signout';logout.textContent='Sign out';logout.onclick=async()=>{logout.disabled=true;try{await send('logout',{},configuration);setAutomaticSignIn(false);try{await navigator.credentials?.preventSilentAccess?.();}catch{}location.assign('/');}catch(e){status.textContent=e.message;logout.disabled=false;}};status.append(logout);}
   return;
  }
  const form=root.querySelector('#account-form'),button=form.querySelector('[type="submit"]'),status=root.querySelector('#account-status');
  if(!configuration.configured){status.textContent='Account sign-in is being prepared. Please check back shortly.';return;}
  let survey=null;if(name==='create-account'&&!instantInvite()){try{if(!window.AuroJoinSurvey)throw Error('Please refresh to load the community survey.');survey=await window.AuroJoinSurvey.bind(form);}catch(error){status.textContent=error.message;return;}}
  button.disabled=false;status.textContent='';
  let submitting=false;const originalLabel=button.textContent,progress=root.querySelector('.account-progress');
  function signInProgress(active){form.setAttribute('aria-busy',String(active));button.textContent=active?'Signing you in…':originalLabel;if(progress)progress.hidden=!active;}
  form.onsubmit=async event=>{
   event.preventDefault();if(submitting)return;submitting=true;const data=new FormData(form);let navigating=false;button.disabled=true;
   if(name==='sign-in'){signInProgress(true);status.textContent='Checking your account securely.';}else status.textContent='Please wait…';
   try{
    if(data.has('confirmPassword')&&data.get('password')!==data.get('confirmPassword'))throw Error('The passwords do not match.');
    if(name==='create-account'){
     if(survey&&!survey.prepare()){status.textContent='Please complete the follow-up questions below.';return;}
     const contact=window.AuroMemberContact?.choice(form);
     const value=await send('sign-up',{...(contact?.share?{contact}:{}),name:String(data.get('name')).trim(),community:String(data.get('community')).trim(),country:String(data.get('country')).trim(),communityStatus:String(data.get('communityStatus')),email:String(data.get('email')).trim(),password:String(data.get('password')),...(instantInvite()?{inviteToken:instantInvite()}:{survey:survey.values()})},configuration);
     form.reset();location.assign(value.instantApproved?(value.contactSaved===false?'/profile/?contact=not-saved':'/?welcome=1'):'/account/?request=submitted'+(value.contactSaved===false?'&contact=not-saved':''));
    }else if(name==='sign-in'){
     await send('sign-in',{email:String(data.get('username')||data.get('email')).trim(),password:String(data.get('password'))},configuration);
     try{sessionStorage.removeItem('auronet:push-invited');}catch{}
     setAutomaticSignIn(data.get('rememberDevice')==='on');
     if(data.get('rememberDevice')==='on'&&window.PasswordCredential&&navigator.credentials?.store){try{await navigator.credentials.store(new PasswordCredential(form));}catch{}}
     status.textContent='Signed in. Opening Auronet2…';navigating=true;location.replace(signInTarget());
    }else if(name==='forgot-password'){
     const value=await send('reset-password',{email:String(data.get('email')).trim()},configuration);status.textContent=value.message;form.reset();
    }else{
     const params=new URLSearchParams(location.search);await send('email-action',{mode:params.get('mode'),code:params.get('oobCode'),...(data.get('password')?{password:String(data.get('password'))}:{})},configuration);form.reset();history.replaceState(null,'','/account-action/');status.textContent='Done. You can now sign in to your account.';button.hidden=true;
    }
   }catch(error){navigating=false;status.textContent=error.message;}finally{if(!navigating){submitting=false;button.disabled=false;if(name==='sign-in')signInProgress(false);}}
  };
  if(name==='sign-in')bindAutomaticSignIn(form,configuration);
 }
 window.AuroAccount={markup,bind,signInTarget,bindAutomaticSignIn,async signOut(){try{await send('logout',{},await config());setAutomaticSignIn(false);try{await navigator.credentials?.preventSilentAccess?.();}catch{}location.assign('/');}catch{location.assign('/account/');}}};
})();
