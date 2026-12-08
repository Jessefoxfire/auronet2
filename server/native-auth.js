export function createNativeAuth({joinSurvey,memberContact,notifications,HttpError,encrypt,decrypt,b64,unb64,digest,sign,keyBytes,json,rateLimit,exactFields,readBody,textField,encoder}) {
// Firebase owns password storage and email actions. Only encrypted provider
// tokens enter an HttpOnly cookie; passwords and provider tokens never enter D1.
const nativeCookieName='__Host-auronet-account';
const nativeCsrfName='__Host-auronet-auth-csrf';
const nativeCookieMs=8*60*60*1000,nativeIdleMs=60*60*1000;
function nativeConfigured(env){return typeof env.FIREBASE_API_KEY==='string'&&env.FIREBASE_API_KEY.length>20&&/^[a-z][a-z0-9-]{4,62}$/.test(env.FIREBASE_PROJECT_ID||'');}
function nativeCookie(request,name){return (request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
function nativeSetCookie(name,value,maxAge){return `${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict`;}
function nativeUrl64(value){return value.replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
function nativeFrom64(value){return value.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-value.length%4)%4);}
async function nativeSeal(env,value){const e=JSON.parse(await encrypt(env,value,'firebase-session:'+env.FIREBASE_PROJECT_ID));return nativeUrl64(e.iv)+'.'+nativeUrl64(e.data);}
async function nativeOpen(env,value){const parts=value.split('.');if(parts.length!==2||value.length>3800)throw new HttpError(401,'Please sign in again.');return decrypt(env,JSON.stringify({v:1,iv:nativeFrom64(parts[0]),data:nativeFrom64(parts[1])}),'firebase-session:'+env.FIREBASE_PROJECT_ID);}
async function nativeFirebase(env,action,data,refresh=false){
 if(!nativeConfigured(env))throw new HttpError(503,'Account sign-in is temporarily unavailable.');
 const endpoint=refresh?'https://securetoken.googleapis.com/v1/token':'https://identitytoolkit.googleapis.com/v1/'+action;
 let result;
 try{result=await (env.FIREBASE_FETCH||fetch)(endpoint+'?key='+encodeURIComponent(env.FIREBASE_API_KEY),{method:'POST',headers:{'content-type':refresh?'application/x-www-form-urlencoded':'application/json'},body:refresh?new URLSearchParams(data).toString():JSON.stringify(data),signal:AbortSignal.timeout(12000)});}catch{throw new HttpError(503,'Account sign-in is temporarily unavailable.');}
 let value;try{value=await result.json();}catch{throw new HttpError(503,'Account sign-in is temporarily unavailable.');}
 if(!result.ok){const code=String(value.error?.message||'').split(' : ')[0];const error=new HttpError(result.status>=500||result.status===429||['TOO_MANY_ATTEMPTS_TRY_LATER','QUOTA_EXCEEDED'].includes(code)?503:400,'The account request could not be completed.');error.firebaseCode=code;throw error;}
 return value;
}
function nativeRefreshProjectMatches(env,next,uid){
 if(next.project_id===env.FIREBASE_PROJECT_ID)return true;
 // Firebase's refresh API also returns the numeric project identifier. Its
 // HTTPS response is trusted, then accounts:lookup verifies the issued token.
 // Bind that token's audience, issuer and subject to this exact account/project.
 if(typeof next.project_id!=='string'||!/^\d{1,30}$/.test(next.project_id)||typeof next.id_token!=='string'||next.id_token.length>8192)return false;
 try{const parts=next.id_token.split('.');if(parts.length!==3)return false;const header=JSON.parse(new TextDecoder().decode(unb64(nativeFrom64(parts[0])))),claims=JSON.parse(new TextDecoder().decode(unb64(nativeFrom64(parts[1]))));return header.alg==='RS256'&&claims.aud===env.FIREBASE_PROJECT_ID&&claims.iss==='https://securetoken.google.com/'+env.FIREBASE_PROJECT_ID&&claims.sub===uid&&Number.isFinite(claims.exp)&&claims.exp*1000>Date.now()&&Number.isFinite(claims.iat)&&claims.iat*1000<=Date.now()+60000;}catch{return false;}
}
function nativeIdleError(){const error=new HttpError(401,'For your security, you were signed out after 1 hour of inactivity.');error.code='SESSION_IDLE_TIMEOUT';return error;}
async function nativeLegacyIdleId(env,saved){const value=Array.from(unb64(nativeFrom64(await digest(env,'idle-legacy:'+saved.uid+':'+saved.createdAt))),byte=>byte.toString(16).padStart(2,'0')).join('').slice(0,32);return value.slice(0,8)+'-'+value.slice(8,12)+'-'+value.slice(12,16)+'-'+value.slice(16,20)+'-'+value.slice(20);}
async function nativeCreateIdle(env,saved){saved.idleSid ||= crypto.randomUUID();const state={actor:await digest(env,'idle:'+saved.uid),lastActiveAt:Date.now()};await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('idle-session:'+saved.idleSid,JSON.stringify(state)).run();return nativeIdle(env,saved);}
async function nativeIdle(env,saved){if(!/^[a-f0-9-]{36}$/.test(saved.idleSid||''))throw nativeIdleError();const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('idle-session:'+saved.idleSid).first();if(!row)throw nativeIdleError();const state=JSON.parse(row.value);if(state.revoked||state.actor!==await digest(env,'idle:'+saved.uid)||!Number.isFinite(state.lastActiveAt)||state.lastActiveAt>Date.now()||Date.now()-state.lastActiveAt>=nativeIdleMs)throw nativeIdleError();return state;}
async function nativeIdleInfo(env,saved,state){return {serverNow:Date.now(),idleTimeoutMs:nativeIdleMs,idleExpiresAt:state.lastActiveAt+nativeIdleMs,idleScope:await digest(env,'idle-scope:'+saved.idleSid)};}
async function nativeRevoke(request,env){try{const cookie=nativeCookie(request,nativeCookieName);if(!cookie||['signed-out','idle-signed-out'].includes(cookie))return;const saved=await nativeOpen(env,cookie);saved.idleSid ||= await nativeLegacyIdleId(env,saved);const value={actor:await digest(env,'idle:'+saved.uid),lastActiveAt:Date.now(),revoked:true};await env.DB.prepare("INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE json_extract(auronet_settings.value,'$.actor')=json_extract(excluded.value,'$.actor')").bind('idle-session:'+saved.idleSid,JSON.stringify(value)).run();}catch{}}

async function nativeReadSession(request,env){
 const cookie=nativeCookie(request,nativeCookieName);if(!cookie||['signed-out','idle-signed-out'].includes(cookie)||!nativeConfigured(env))return null;
 let saved;try{saved=await nativeOpen(env,cookie);}catch{console.warn(JSON.stringify({event:'auronet.auth.rejected',reason:'cookie_invalid'}));throw new HttpError(401,'Please sign in again.');}
 if(!saved.uid||!saved.email||!Number.isFinite(saved.createdAt)||saved.createdAt>Date.now()||!saved.idleSid&&Date.now()-saved.createdAt>nativeCookieMs){console.warn(JSON.stringify({event:'auronet.auth.rejected',reason:'session_expired'}));throw new HttpError(401,'Please sign in again.');}
 const legacy=!saved.idleSid;if(legacy)saved.idleSid=await nativeLegacyIdleId(env,saved);
 const legacyRow=legacy?await env.DB.prepare('SELECT key FROM auronet_settings WHERE key=?').bind('idle-session:'+saved.idleSid).first():null;
 let idleState=!legacy||legacyRow?await nativeIdle(env,saved):null;
 let refreshed=false,stage='refresh';
 const renew=async()=>{const next=await nativeFirebase(env,'',{grant_type:'refresh_token',refresh_token:saved.refreshToken},true);if(next.user_id!==saved.uid||!nativeRefreshProjectMatches(env,next,saved.uid))throw new HttpError(401,'Please sign in again.');if(typeof next.id_token!=='string'||!next.id_token||typeof next.refresh_token!=='string'||!next.refresh_token||!Number.isFinite(Number(next.expires_in))||Number(next.expires_in)<=0)throw new HttpError(503,'Account renewal is temporarily unavailable.');saved.idToken=next.id_token;saved.refreshToken=next.refresh_token;saved.tokenExpiresAt=Date.now()+Math.min(Number(next.expires_in),3600)*1000;refreshed=true;};
 try{
  if(!Number.isFinite(saved.tokenExpiresAt)||saved.tokenExpiresAt<=Date.now()+60000)await renew();
  stage='lookup';let result;try{result=await nativeFirebase(env,'accounts:lookup',{idToken:saved.idToken});}catch(error){if(!refreshed&&['TOKEN_EXPIRED','INVALID_ID_TOKEN'].includes(error.firebaseCode)){await renew();result=await nativeFirebase(env,'accounts:lookup',{idToken:saved.idToken});}else throw error;}
  stage='account';const account=result.users?.[0];
  if(!account||account.disabled||account.localId!==saved.uid||account.email?.toLowerCase()!==saved.email||Number(account.validSince||0)*1000>saved.createdAt)throw new HttpError(401,'Please sign in again.');
  const migrated=legacy;if(!idleState)idleState=await nativeCreateIdle(env,saved);
  let cookie=null;if(refreshed||migrated){const value=await nativeSeal(env,saved);if(value.length>3800)throw new HttpError(503,'Account renewal is temporarily unavailable.');cookie=nativeSetCookie(nativeCookieName,value,nativeCookieMs/1000);}
  return {saved,account,cookie,...await nativeIdleInfo(env,saved,idleState)};
 }catch(error){if(error.status===503)throw error;console.warn(JSON.stringify({event:'auronet.auth.rejected',stage,reason:/^[A-Z0-9_]{1,60}$/.test(error.firebaseCode||'')?error.firebaseCode:'validation',ageSeconds:Math.max(0,Math.floor((Date.now()-saved.createdAt)/1000))}));throw new HttpError(401,'Please sign in again.');}
}

async function nativeMember(env,account){
 const email=account.email.toLowerCase(),uid=account.localId,now=Date.now(),isOwner=email===env.OWNER_EMAIL.trim().toLowerCase();
 let member=await env.DB.prepare('SELECT * FROM auronet_members WHERE email=?').bind(email).first();
 if(!member&&!isOwner){
  await env.DB.prepare('INSERT OR IGNORE INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at) SELECT ?,?,?,?,?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_members)<500').bind(crypto.randomUUID(),'firebase:'+uid,email,String(account.displayName||'Community member').slice(0,100),'User','Pending','[]',now,now).run();
  member=await env.DB.prepare('SELECT * FROM auronet_members WHERE email=?').bind(email).first();
 }
 if(!member)throw new HttpError(403,'Your account needs administrator review.');
 if(isOwner&&account.emailVerified!==true)throw new HttpError(403,'The site owner identity needs administrator verification.');
 if(account.emailVerified===true&&!member.email_verified)await env.DB.prepare('UPDATE auronet_members SET email_verified=1 WHERE id=?').bind(member.id).run();
 if(isOwner&&member.id!=='owner')throw new HttpError(403,'Owner identity needs administrator review.');
 const [existingBinding,existingReverse]=await Promise.all([env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('firebase-member:'+member.id).first(),env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('firebase-uid:'+uid).first()]);
 if(existingBinding?.value===uid&&existingReverse?.value===member.id&&member.provider_user_id)return {...member,isOwner};
 if(!isOwner&&!existingBinding&&account.emailVerified!==true&&member.status==='Approved'){await env.DB.prepare("UPDATE auronet_members SET status='Pending',version=version+1 WHERE id=? AND status='Approved'").bind(member.id).run();member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(member.id).first();}
 // Pin both directions without replacing a previous identity or its draft keys.
 await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('firebase-member:'+member.id,uid),env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('firebase-uid:'+uid,member.id)]);
 const bound=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('firebase-member:'+member.id).first();const reverse=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('firebase-uid:'+uid).first();
 if(bound?.value!==uid||reverse?.value!==member.id)throw new HttpError(403,'Your sign-in identity needs administrator review.');
 if(!member.provider_user_id){await env.DB.prepare("UPDATE auronet_members SET provider_user_id=?,status='Pending',version=version+1 WHERE id=? AND provider_user_id IS NULL").bind('firebase:'+uid,member.id).run();member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(member.id).first();}
 return {...member,isOwner};
}
async function nativeAuthorize(request,env){
 if(['signed-out','idle-signed-out'].includes(nativeCookie(request,nativeCookieName)))return {name:'Visitor',role:'Visitor',isOwner:false,isPublic:true,groupIds:[],idleTimedOut:nativeCookie(request,nativeCookieName)==='idle-signed-out'};
 const native=await nativeReadSession(request,env);if(!native)return null;
 const {account}=native,idle={idleTimeoutMs:native.idleTimeoutMs,idleExpiresAt:native.idleExpiresAt,idleScope:native.idleScope};
 const member=await nativeMember(env,account);
 if(member.status!=='Approved'||!member.isOwner&&env.RESIDENT_ACCESS!=='enabled')return {name:member.name,role:'Visitor',isOwner:false,isPublic:true,authenticated:true,mode:member.status==='Suspended'?'suspended':'pending',groupIds:[],nativeCookie:native.cookie,authProvider:'firebase',...idle};
 return {id:member.provider_user_id,memberId:member.id,actor:await digest(env,member.provider_user_id),name:member.name,role:member.isOwner?'Admin':member.is_moderator?'Moderator':member.role,isOwner:member.isOwner,groupIds:JSON.parse(member.groups_json),nativeCookie:native.cookie,authProvider:'firebase',...idle};
}
async function nativeCsrf(env){const expires=Date.now()+20*60000,nonce=nativeUrl64(b64(crypto.getRandomValues(new Uint8Array(24))));return `${expires}.${nonce}.${nativeUrl64(await sign(env,`native-auth:${expires}:${nonce}`))}`;}
async function nativeVerifyCsrf(request,env){
 if(request.headers.get('origin')!==new URL(request.url).origin||!['same-origin','none',null].includes(request.headers.get('sec-fetch-site')))throw new HttpError(403,'Please use the account form on this site.');
 const token=request.headers.get('x-csrf-token')||'',parts=token.split('.');
 if(token!==nativeCookie(request,nativeCsrfName)||parts.length!==3||!/^\d{13}$/.test(parts[0])||+parts[0]<Date.now()||+parts[0]>Date.now()+21*60000)throw new HttpError(403,'Please refresh this page and try again.');
 const key=await crypto.subtle.importKey('raw',keyBytes(env),{name:'HMAC',hash:'SHA-256'},false,['verify']);let ok=false;
 try{ok=await crypto.subtle.verify('HMAC',key,unb64(nativeFrom64(parts[2])),encoder.encode(`native-auth:${parts[0]}:${parts[1]}`));}catch{}
 if(!ok)throw new HttpError(403,'Please refresh this page and try again.');
}
function nativeEmail(value){if(typeof value!=='string'||value.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new HttpError(400,'Enter a valid email address.');return value.trim().toLowerCase();}
function nativePassword(value){if(typeof value!=='string'||value.length<6||value.length>128)throw new HttpError(400,'Use a password with 6 to 128 characters.');return value;}
async function nativePasswordResetEmail(env,email){
 try{await nativeFirebase(env,'accounts:sendOobCode',{requestType:'PASSWORD_RESET',email:nativeEmail(email)});}catch(error){if(error.status===503)throw new HttpError(503,'Password recovery is temporarily unavailable. Please try again.');if(!['EMAIL_NOT_FOUND','INVALID_EMAIL'].includes(error.firebaseCode))throw new HttpError(503,'Password recovery is temporarily unavailable. Please try again.');}
}
async function nativeProvisionLogin(env,{email,password,name}){
 const data={email:nativeEmail(email),password:nativePassword(password),returnSecureToken:true};let account;
 try{account=await nativeFirebase(env,'accounts:signUp',data);}catch(error){if(error.firebaseCode==='EMAIL_EXISTS')throw new HttpError(409,'This email already has a sign-in account. Use password recovery for that account.');throw error;}
 if(typeof account.localId!=='string'||!account.localId||typeof account.idToken!=='string')throw new HttpError(503,'The sign-in account could not be created.');
 const rollback=()=>nativeFirebase(env,'accounts:delete',{idToken:account.idToken});
 try{await nativeFirebase(env,'accounts:update',{idToken:account.idToken,displayName:name});}catch(error){try{await rollback();}catch{}throw error;}
 return {uid:account.localId,rollback};
}
async function nativeStartSession(env,credentials){
 const result=await nativeFirebase(env,'accounts:lookup',{idToken:credentials.idToken}),account=result.users?.[0];
 if(!account||account.disabled||account.localId!==credentials.localId)throw new HttpError(401,'Email or password is incorrect.');
 const saved={uid:account.localId,email:account.email.toLowerCase(),idToken:credentials.idToken,refreshToken:credentials.refreshToken,tokenExpiresAt:Date.now()+Math.min(Number(credentials.expiresIn)||0,3600)*1000,createdAt:Date.now()};
 await nativeCreateIdle(env,saved);
 const value=await nativeSeal(env,saved);if(value.length>3800)throw new HttpError(503,'Account sign-in is temporarily unavailable.');
 return {account,cookie:nativeSetCookie(nativeCookieName,value,nativeCookieMs/1000)};
}
async function nativeInstantJoin(token,invitation){
 if(!invitation?.enabled||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(token)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');return hash===invitation.tokenHash||Array.isArray(invitation.tokenHashes)&&invitation.tokenHashes.includes(hash);
}
async function nativeAuthApi(request,env,path,ctx,invitation){
 if(!env.DB||!env.BUCKET||!env.OWNER_EMAIL)throw new HttpError(503,'Security services are unavailable.');keyBytes(env);
 const rateUser={id:'auth-ip:'+await digest(env,(request.headers.get('cf-connecting-ip')||'unattributed').slice(0,64))};
 await rateLimit(env,rateUser,'auth-api',60);
 if(path==='/api/auth/config'&&request.method==='GET'){const token=await nativeCsrf(env);return json({configured:nativeConfigured(env),csrfToken:token,minimumPasswordLength:6,automaticSignInAllowed:nativeCookie(request,nativeCookieName)!=='signed-out'},200,{'set-cookie':nativeSetCookie(nativeCsrfName,token,1200)});}
 if(path==='/api/auth/join-survey'&&request.method==='GET')return json(joinSurvey.definition);
 if(request.method!=='POST')throw new HttpError(405,'Method not allowed.');
 await nativeVerifyCsrf(request,env);
 if(path==='/api/auth/logout'){const input=request.body?await readBody(request,100):{};exactFields(input,['reason']);if(input.reason!==undefined&&input.reason!=='idle')throw new HttpError(400,'Invalid sign-out reason.');await nativeRevoke(request,env);return json({ok:true},200,{'set-cookie':nativeSetCookie(nativeCookieName,input.reason==='idle'?'idle-signed-out':'signed-out',nativeCookieMs/1000)});}
 if(!nativeConfigured(env))throw new HttpError(503,'Account sign-in is temporarily unavailable.');
 const input=await readBody(request,path==='/api/auth/sign-up'?196608:8192);
 if(path==='/api/auth/activity'){
  exactFields(input,['active']);if(input.active!==true)throw new HttpError(400,'Activity confirmation is required.');
  const began=Date.now(),native=await nativeReadSession(request,env);if(!native)throw new HttpError(401,'Please sign in again.');
  await nativeMember(env,native.account);await rateLimit(env,{id:'idle:'+native.saved.uid},'activity',12,60);
  const now=Date.now(),updated=await env.DB.prepare("UPDATE auronet_settings SET value=json_set(value,'$.lastActiveAt',max(?,json_extract(value,'$.lastActiveAt'))) WHERE key=? AND json_extract(value,'$.actor')=? AND json_extract(value,'$.lastActiveAt')>? AND coalesce(json_extract(value,'$.revoked'),0)=0 RETURNING value").bind(began,'idle-session:'+native.saved.idleSid,await digest(env,'idle:'+native.saved.uid),began-nativeIdleMs).first();
  if(!updated)throw nativeIdleError();const value=await nativeSeal(env,native.saved);if(value.length>3800)throw new HttpError(503,'Account renewal is temporarily unavailable.');
  return json({ok:true,...await nativeIdleInfo(env,native.saved,JSON.parse(updated.value))},200,{'set-cookie':nativeSetCookie(nativeCookieName,value,nativeCookieMs/1000)});
 }

 if(path==='/api/auth/invite-info'){exactFields(input,['token']);if(!await nativeInstantJoin(input.token,invitation))throw new HttpError(400,'This instant-join link is invalid or no longer active.');return json({instantApproval:true});}
 if(path==='/api/auth/sign-up'||path==='/api/auth/sign-in'){
  exactFields(input,path.endsWith('sign-up')?['name','email','password','community','country','communityStatus','notifications','inviteToken','survey','contact']:['email','password']);
  const email=nativeEmail(input.email),password=nativePassword(input.password),creating=path.endsWith('sign-up'),instant=creating&&input.inviteToken!==undefined;
  if(instant){if(!await nativeInstantJoin(input.inviteToken,invitation))throw new HttpError(400,'This instant-join link is invalid or no longer active.');const existing=await env.DB.prepare('SELECT id FROM auronet_members WHERE email=?').bind(email).first();if(existing||email===env.OWNER_EMAIL.trim().toLowerCase())throw new HttpError(409,'An account record already exists for this email. Please sign in or contact an administrator.');}
  const survey=creating&&!instant?joinSurvey.validate(input.survey):null,contact=creating?memberContact.validate(input.contact):null;
  await rateLimit(env,rateUser,creating?'signup':'login',creating?4:12,creating?3600:900);
  await rateLimit(env,{id:'auth-email:'+email},'login',12,900);
  const name=creating?textField(input.name,100,true):'';let application=null;if(creating){application={community:textField(input.community,100,true),country:textField(input.country,100,true),communityStatus:textField(input.communityStatus,50,true)};if(!['Aurovilian','Non-Aurovilian','Citizen of the universe'].includes(application.communityStatus))throw new HttpError(400,'Choose your community status.');}let credentials;
  try{credentials=await nativeFirebase(env,creating?'accounts:signUp':'accounts:signInWithPassword',{email,password,returnSecureToken:true});}
  catch(error){if(error.status===503)throw error;throw new HttpError(creating?400:401,creating?'This account could not be created. Try signing in or resetting your password.':'Email or password is incorrect.');}
  if(creating)await nativeFirebase(env,'accounts:update',{idToken:credentials.idToken,displayName:name});
  const started=await nativeStartSession(env,credentials),member=await nativeMember(env,started.account);
  if(instant){const result=await env.DB.prepare("UPDATE auronet_members SET status='Approved',version=version+1,updated_at=? WHERE id=? AND status='Pending' AND role='User' AND provider_user_id=? AND coalesce(is_moderator,0)=0").bind(Date.now(),member.id,'firebase:'+started.account.localId).run();if(!result.meta.changes)throw new HttpError(409,'This account needs administrator review.');Object.assign(member,await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(member.id).first());}
  if(survey)await joinSurvey.save(env,member.id,survey);
  let contactSaved=true;
  if(contact?.share)try{await memberContact.save(env,await digest(env,member.provider_user_id),member.id,contact);}catch{contactSaved=false;}
  if(creating){await env.DB.prepare('UPDATE auronet_members SET community=?,country=?,community_status=? WHERE id=?').bind(application.community,application.country,application.communityStatus,member.id).run();if(instant)await notifications.notify(env,'approved',{...member,community:application.community,country:application.country,community_status:application.communityStatus,joinMethod:'Instant-join link'},ctx);else if(member.status==='Pending')await notifications.notify(env,'received',{...member,community:application.community,country:application.country,community_status:application.communityStatus},ctx);}
  return json({ok:true,applicationSubmitted:creating&&!instant,instantApproved:instant,...(!contactSaved?{contactSaved:false}:{})},200,{'set-cookie':started.cookie});
 }
 if(path==='/api/auth/reset-password'){
  exactFields(input,['email']);const email=nativeEmail(input.email);await rateLimit(env,rateUser,'password-reset',5,3600);
  await nativePasswordResetEmail(env,email);
  return json({ok:true,message:'If an account matches that address, a password-reset email has been sent.'});
 }
 if(path==='/api/auth/resend-verification'){
  exactFields(input,[]);await rateLimit(env,rateUser,'verify-email',4,3600);const session=await nativeReadSession(request,env);if(!session)throw new HttpError(401,'Sign in to resend your verification email.');
  if(session.account.emailVerified!==true)await nativeFirebase(env,'accounts:sendOobCode',{requestType:'VERIFY_EMAIL',idToken:session.saved.idToken});return json({ok:true});
 }
 if(path==='/api/auth/email-action'){
  exactFields(input,['mode','code','password']);if(typeof input.code!=='string'||input.code.length<10||input.code.length>2048)throw new HttpError(400,'This email link is invalid or expired.');
  await rateLimit(env,rateUser,'email-action',10,900);
  try{if(['verifyEmail','recoverEmail','verifyAndChangeEmail'].includes(input.mode))await nativeFirebase(env,'accounts:update',{oobCode:input.code});else if(input.mode==='resetPassword')await nativeFirebase(env,'accounts:resetPassword',{oobCode:input.code,newPassword:nativePassword(input.password)});else throw new HttpError(400,'This email action is not supported.');}catch(error){if(error.status===503)throw error;throw new HttpError(400,'This email link is invalid or expired. Request a new one.');}
  return json({ok:true});
 }
 throw new HttpError(404,'Not found.');
}

return {nativeAuthorize,nativeAuthApi,nativeProvisionLogin,nativePasswordResetEmail};
}
