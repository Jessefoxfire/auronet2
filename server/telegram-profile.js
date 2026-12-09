export function createTelegramProfile({HttpError,json,encrypt,decrypt,readBody,exactFields,rateLimit,memberContact}){
 const origin='https://www.auronet2.com',issuer='https://oauth.telegram.org';
 const root='/api/profile/telegram/',callback=origin+root+'callback',profile='/profile/?edit=contact';
 const flow='__Host-auronet-telegram-flow',contactDraft='__Host-auronet-telegram-contact',ttl=300;
 const enc=new TextEncoder(),dec=new TextDecoder();
 const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 function unb64url(value){if(!/^[a-zA-Z0-9_-]+$/.test(value))throw Error('Invalid encoding');return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));}
 const random=()=>b64url(crypto.getRandomValues(new Uint8Array(32)));
 const cookies=(name,val='',age=0)=>name+'='+val+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
 const validOrigin=request=>new URL(request.url).origin===origin;
 const enabled=(request,env)=>validOrigin(request)&&/^\d{5,20}$/.test(env.TELEGRAM_OIDC_CLIENT_ID||'')&&/^[\x21-\x7e]{8,300}$/.test(env.TELEGRAM_OIDC_CLIENT_SECRET||'');
 function unpackCookie(request,name){
  const match=(request.headers.get('cookie')||'').split(/;\s*/).find(c=>c.startsWith(name+'='));
  return match?.slice(name.length+1)||'';
 }
 async function readCookie(request,env,name,actor){
  const raw=unpackCookie(request,name);if(!raw||raw.length>1800)return null;
  try{const value=await decrypt(env,dec.decode(unb64url(raw)),name+':'+actor);return value?.expires>Date.now()?value:null;}catch{return null;}
 }
 const seal=async(env,name,actor,data)=>cookies(name,b64url(enc.encode(await encrypt(env,{...data,expires:Date.now()+ttl*1000},name+':'+actor))),ttl);
 function respond(value,...setCookies){const response=json(value);for(const value of setCookies)response.headers.append('Set-Cookie',value);return response;}
 async function providerJson(env,path,options,max){
  // Sites' Worker may not support fetch_redirect_error yet. Manual mode still
  // fails closed on redirects: never forward the Client Secret to a second URL.
  let response;
  try{response=await (env.TELEGRAM_OIDC_FETCH||fetch)(issuer+path,{...options,redirect:'manual',signal:AbortSignal.timeout(8000)});}
  catch{throw Object.assign(Error('Telegram request failed'),{reason:'transport'});}
  if(response.status>=300&&response.status<400)throw Object.assign(Error('Telegram redirect rejected'),{reason:'redirect_rejected',status:response.status});
  if(!response.ok){
   let reason='unavailable';
   if(path==='/token'){
    try{const value=await response.json();if(['invalid_client','invalid_grant','invalid_request','unauthorized_client'].includes(value?.error))reason=value.error;}catch{}
   }
   throw Object.assign(Error('Telegram request failed'),{reason,status:response.status});
  }
  if(+(response.headers.get('content-length')||0)>max)throw Error('Telegram response too large');
  const body=await response.text();if(body.length>max)throw Error('Telegram response too large');
  return JSON.parse(body);
 }
 async function claims(env,token,nonce){
  if(typeof token!=='string'||token.length>12000)throw Error('Missing Telegram ID token');
  const parts=token.split('.');if(parts.length!==3||parts.some(piece=>!piece))throw Error('Malformed Telegram ID token');
  const header=JSON.parse(dec.decode(unb64url(parts[0]))),payload=JSON.parse(dec.decode(unb64url(parts[1])));
  if(header?.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>120||header.crit!==undefined)throw Error('Unexpected signing method');
  const jwks=await providerJson(env,'/.well-known/jwks.json',{},48000);
  const matching=Array.isArray(jwks.keys)?jwks.keys.filter(k=>k?.kty==='RSA'&&k.kid===header.kid&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig')):[];
  if(matching.length!==1)throw Error('Telegram signing key not found');
  const key=await crypto.subtle.importKey('jwk',matching[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(key.algorithm.modulusLength<2048||!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,unb64url(parts[2]),enc.encode(parts[0]+'.'+parts[1])))throw Error('Invalid Telegram signature');
  const now=Math.floor(Date.now()/1000),aud=payload?.aud,client=env.TELEGRAM_OIDC_CLIENT_ID;
  if(payload?.nonce!==nonce)throw Object.assign(Error('Invalid Telegram nonce'),{reason:payload?.nonce===undefined?'nonce_not_returned':'nonce_mismatch'});
  if(payload?.iss!==issuer||(aud!==client&&!(Array.isArray(aud)&&aud.length===1&&aud[0]===client))||
    (payload.azp!==undefined&&payload.azp!==client)||typeof payload.sub!=='string'||!payload.sub||
    !Number.isInteger(payload.iat)||payload.iat>now+60||payload.iat<now-ttl-60||!Number.isInteger(payload.exp)||payload.exp<=now||
    (payload.nbf!==undefined&&(!Number.isInteger(payload.nbf)||payload.nbf>now+60)))throw Error('Invalid Telegram claims');
  return payload;
 }
 async function api(request,env,user,path){
  if(!enabled(request,env))throw new HttpError(404,'Telegram import is not available.');
  if(user.isPublic||!user.actor||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'Sign in with an approved account.');
  if(request.method!=='POST')throw new HttpError(405,'Use POST.');
  const input=await readBody(request,1500);
  if(path===root+'start'){
   exactFields(input,['whatsapp','telegram']);await rateLimit(env,user,'telegram-import-start',5,600);
   const draft={};
   for(const [channel,max] of [['whatsapp',40],['telegram',100]]){
    if(input[channel]===undefined)continue;
    if(typeof input[channel]!=='string'||input[channel].length>max)throw new HttpError(400,'Check your message options.');
    draft[channel]=input[channel];
   }
   const state=random(),nonce=random(),verifier=random();
   const challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(verifier))));
   const auth=new URL(issuer+'/auth');
   auth.search=new URLSearchParams({client_id:env.TELEGRAM_OIDC_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid profile',state,nonce,code_challenge:challenge,code_challenge_method:'S256'});
   return respond({url:auth.href},await seal(env,flow,user.actor,{kind:'flow',state,nonce,verifier}),Object.keys(draft).length?await seal(env,contactDraft,user.actor,{draft}):cookies(contactDraft));
  }
  if(path===root+'finish'){
   exactFields(input,['state','code','cancelled']);await rateLimit(env,user,'telegram-import-finish',10,600);
   const stored=await readCookie(request,env,flow,user.actor),clear=cookies(flow);
   if(stored?.kind!=='flow'||typeof input.state!=='string'||input.state!==stored.state)return respond({status:'expired'});
   if(input.cancelled===true)return respond({status:'cancelled'},clear);
   if(typeof input.code!=='string'||!/^[\x21-\x7e]{1,600}$/.test(input.code))return respond({status:'failed'},clear);
   let handle='',stage='exchange';
   try{
    const {id_token}=await providerJson(env,'/token',{method:'POST',headers:{'authorization':'Basic '+btoa(env.TELEGRAM_OIDC_CLIENT_ID+':'+env.TELEGRAM_OIDC_CLIENT_SECRET),'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code:input.code,redirect_uri:callback,client_id:env.TELEGRAM_OIDC_CLIENT_ID,code_verifier:stored.verifier}).toString()},32000);
    stage='verify';
    handle=(await claims(env,id_token,stored.nonce)).preferred_username;
   }catch(error){
    // Stage and bounded machine labels only: never log an authorization code, URL, token, or member data.
    const allowed=['transport','redirect_rejected','unavailable','invalid_client','invalid_grant','invalid_request','unauthorized_client','nonce_not_returned','nonce_mismatch'];
    console.warn(JSON.stringify({event:'auronet.telegram.import',stage,reason:allowed.includes(error?.reason)?error.reason:'unverified',...(Number.isInteger(error?.status)?{status:error.status}:{})}));
    return respond({status:'failed'},clear);
   }
   if(typeof handle!=='string'||!/^([A-Za-z0-9_]{5,32})$/.test(handle))return respond({status:'missing'},clear);
   try{handle=memberContact.validate({share:true,whatsapp:'',telegram:handle}).telegram;}catch{return respond({status:'missing'},clear);}
   return respond({status:'ready'},await seal(env,flow,user.actor,{kind:'draft',username:handle}));
  }
  if(path===root+'take'){
   exactFields(input,[]);const value=await readCookie(request,env,flow,user.actor);
   const contact=await readCookie(request,env,contactDraft,user.actor);
   return respond({username:value?.kind==='draft'?value.username:'',...(contact?.draft?{draft:contact.draft}:{})},cookies(flow),cookies(contactDraft));
  }
  throw new HttpError(404,'Not found.');
 }
 function returnPage(request,env,nonce){
  if(!enabled(request,env))throw new HttpError(404,'Telegram import is not available.');
  // Telegram returns from another site. The normal, Strict session cookie is used only
  // on same-origin calls from the returned document; this GET reads no member data.
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Returning to AuroNet2</title><main><h1>Returning to your profile…</h1><p><a href="${profile}">Back to AuroNet2</a></p></main><script nonce="${nonce}">
 (async()=>{const path='${profile}',params=new URLSearchParams(location.search),states=params.getAll('state'),codes=params.getAll('code');let status='expired';
 history.replaceState(null,'','/api/profile/telegram/callback');
 try{if(states.length===1){const response=await fetch('/api/session',{cache:'no-store',credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',redirect:'error'}),session=await response.json();
 if(response.ok&&session.csrfToken){const result=await fetch('/api/profile/telegram/finish',{method:'POST',cache:'no-store',credentials:'same-origin',mode:'same-origin',referrerPolicy:'same-origin',redirect:'error',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({state:states[0],code:codes.length===1?codes[0]:'',cancelled:params.has('error')})});
 if(result.ok)status=(await result.json()).status;}}}catch{status='failed';}
 if(!['expired','cancelled','failed','missing','ready'].includes(status))status='failed';location.replace(path+'&telegram='+status);})();</script></html>`;
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}});
 }
 return {enabled,api,returnPage};
}
