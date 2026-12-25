import {galleryService} from './gallery.js';
import {createNewsCard} from './news-card.js';
import newsCardFont from './news-card-font.json' with {type:'json'};
import {createTranslation} from './translation.js';
import {createSuggestionSummaries} from './suggestion-summaries.js';
import {createStoryImport} from './story-import.js';
import {createEmailStories} from './email-stories.js';
import {createSourceNews} from './source-news.js';
import {createPushNotifications} from './push-notifications.js';
import {createNotifications} from './notifications.js';
import {createNotificationPreferences} from './notification-preferences.js';
import {createNewsletterSearch} from './newsletter-search.js';
import {createNewsletterReader} from './newsletter-reader.js';
import {createProfile} from './profile.js';
import {reactionEmojis} from './reactions.js';
import {createExternalNews} from './external-news.js';
import {createJoinSurvey} from './join-survey.js';
import {createNativeAuth} from './native-auth.js';
import {createEventAssistant} from './event-assistant.js';
import {createModeration} from './moderation.js';
import {createCarousel} from './carousel.js';
import {createMemberDirectory} from './member-directory.js';
import {createLocalGuide} from './local-guide.js';
import {createMarketplace} from './marketplace.js';
import {quoteOfDay} from './daily-quotes.js';
import {createNewsSync} from './news-sync.js';
import {createPostDocuments} from './post-documents.js';
import {createMemberContact} from './member-contact.js';
import {createTelegramProfile} from './telegram-profile.js';
import {createTelegramReplies} from './telegram-replies.js';
import {createTelegramContactRequests} from './telegram-contact-requests.js';
import {createChatroom} from './chatroom.js';
import {createSharePreviews} from './share-previews.js';
/* Identity headers are supplied by Sites dispatch, never by an application login form.
   A separate preview lock and role authorization remain enforced even if hosting access is widened. */
const encoder = new TextEncoder();
const decoder = new TextDecoder();
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
async function gatewayRequest(request,env){
 const value=request.headers.get('x-auronet-gateway-ip');if(!value)return request;
 const parts=value.split('.'),secret=env.EVENT_AI_BRIDGE_SECRET;
 if(typeof secret!=='string'||secret.length!==64||parts.length!==3||!/^\d{13}$/.test(parts[0])||Math.abs(Date.now()-Number(parts[0]))>60000||!/^[A-Za-z0-9_-]{3,64}$/.test(parts[1])||!/^[A-Za-z0-9_-]{43}$/.test(parts[2]))throw new HttpError(403,'The site connection could not be verified.');
 const url=new URL(request.url),payload=`auronet-gateway-ip:v1:${parts[0]}:${parts[1]}:${request.method}:${url.pathname}${url.search}`,key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const decode=value=>unb64(value.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-value.length%4)%4));
 let valid=false,ip;try{valid=await crypto.subtle.verify('HMAC',key,decode(parts[2]),encoder.encode(payload));ip=decoder.decode(decode(parts[1]));}catch{}
 if(!valid||!(/^[0-9a-fA-F:.]{3,45}$/.test(ip)))throw new HttpError(403,'The site connection could not be verified.');
 const headers=new Headers(request.headers);headers.set('cf-connecting-ip',ip);headers.delete('x-auronet-gateway-ip');return new Request(request,{headers});
}
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {status, headers:{'content-type':'application/json; charset=utf-8', ...headers}});
const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function keyBytes(env) {
 let key; try { key = unb64(env.DATA_ENCRYPTION_KEY || ''); } catch { throw new HttpError(503,'Security configuration is unavailable.'); }
 if(key.length !== 32) throw new HttpError(503,'Security configuration is unavailable.'); return key;
}
async function sign(env, text) {
 const key = await crypto.subtle.importKey('raw',keyBytes(env),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return b64(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(text))));
}
async function digest(env, text) { return (await sign(env,'identifier:'+text)).replaceAll('+','-').replaceAll('/','_').replaceAll('=',''); }
export async function encrypt(env, value, context) {
 const key = await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['encrypt']);
 const iv = crypto.getRandomValues(new Uint8Array(12));
 const ciphertext = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(context)},key,encoder.encode(JSON.stringify(value))));
 // Chunk the base64 encoding for larger account backups.
 let binary=''; for(let i=0;i<ciphertext.length;i+=8192) binary+=String.fromCharCode(...ciphertext.subarray(i,i+8192));
 return JSON.stringify({v:1,iv:b64(iv),data:btoa(binary)});
}
export async function decrypt(env, ciphertext, context) {
 const envelope = JSON.parse(ciphertext); if(envelope.v!==1)throw Error('Unsupported encrypted record');
 const key = await crypto.subtle.importKey('raw',keyBytes(env),'AES-GCM',false,['decrypt']);
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(envelope.iv),additionalData:encoder.encode(context)},key,unb64(envelope.data))));
}
function headers(nonce) {
 return {
  'Content-Security-Policy':[
   "default-src 'none'", `script-src ${nonce?"'nonce-"+nonce+"' 'strict-dynamic'":"'self'"}`, "script-src-attr 'none'",
   "style-src 'self' https://fonts.googleapis.com", "style-src-attr 'none'", "font-src 'self' https://fonts.gstatic.com",
   "img-src 'self' data: https://auronet.auroville.biz https://www.auroville.org.in https://ci6.googleusercontent.com https://lh3.googleusercontent.com https://aiis.auroville.org.in https://upload.wikimedia.org",
   "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "frame-src 'self' https://radiofeed.auroville.org.in https://www.youtube-nocookie.com https://player.vimeo.com https://www.instagram.com/forestcarpentry_av_since_1981/embed/", "frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
   "form-action 'self'", "base-uri 'none'", "object-src 'none'", 'upgrade-insecure-requests'
  ].join('; '),
  'Strict-Transport-Security':'max-age=31536000', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=()',
  'Cross-Origin-Resource-Policy':'same-origin', 'Cross-Origin-Opener-Policy':'same-origin',
  'Cache-Control':'private, no-store, max-age=0', 'Pragma':'no-cache', 'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Vary':'oai-authenticated-user-id, oai-authenticated-user-email'
 };
}
async function authorize(request, env) {
 if(!env.DB || !env.BUCKET || !env.OWNER_EMAIL) throw new HttpError(503,'Security services are unavailable.');keyBytes(env);
 const native=await nativeAuthorize(request,env);if(native)return native;
 const userId=request.headers.get('oai-authenticated-user-id'),rawEmail=request.headers.get('oai-authenticated-user-email');
 if(!userId||!rawEmail)throw new HttpError(401,'Sign in to access this private site.');
 if(userId.length>256||rawEmail.length>254)throw new HttpError(403,'Access is not available.');
 const email=rawEmail.trim().toLowerCase(),isOwner=email===env.OWNER_EMAIL.trim().toLowerCase();let member;
 if(isOwner){
  await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind('owner_user_id',userId).run();
  const owner=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('owner_user_id').first();
  if(owner?.value!==userId)throw new HttpError(403,'This site is restricted to its owner.');
  const now=Date.now();await env.DB.prepare('INSERT OR IGNORE INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?)').bind('owner',userId,email,'Jesse','Admin','Approved','[]',now,now).run();
  member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind('owner').first();
  if(!member||member.provider_user_id!==userId)throw new HttpError(403,'Owner identity could not be verified.');
 }else{
  // This launch lock remains closed unless explicitly enabled server-side after private testing.
  if(env.RESIDENT_ACCESS!=='enabled')throw new HttpError(403,'This site is restricted to its owner.');
  member=await env.DB.prepare('SELECT * FROM auronet_members WHERE email=? AND status=?').bind(email,'Approved').first();
  if(!member)throw new HttpError(403,'Your account has not been approved for this site.');
  if(!member.provider_user_id){await env.DB.prepare('UPDATE auronet_members SET provider_user_id=? WHERE id=? AND provider_user_id IS NULL AND status=?').bind(userId,member.id,'Approved').run();member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(member.id).first();}
  if(member.provider_user_id!==userId)throw new HttpError(403,'Your sign-in identity needs administrator review.');
 }
 return {id:userId,memberId:member.id,actor:await digest(env,userId),role:isOwner?'Admin':member.is_moderator?'Moderator':member.role,name:member.name,isOwner,groupIds:JSON.parse(member.groups_json)};
}
async function audit(env,user,action,result,requestId) {
 await env.DB.prepare('INSERT OR IGNORE INTO auronet_audit (id,actor,action,result,request_id,created_at) VALUES (?,?,?,?,?,?)')
  .bind(action==='request.reject'?`${user.actor}:${Math.floor(Date.now()/60000)}:${result}`:crypto.randomUUID(),user.actor,action,result,requestId,Date.now()).run();
 if(result==='success'&&/^(?:content\.(?:publish|create|update|remove)|source-news\.publish|post\.(?:comment\.(?:add|edit|remove)|react)|event\.(?:create|update|remove)|market\.(?:create|update|remove)|group\.(?:create|update)|carousel\.(?:publish|remove)|news-source\.(?:create|update)|stories\.(?:posts|documents)\.import|suggestion\.submit)$/.test(action))env.__activityActions?.push(action);
}
async function rateLimit(env,user,bucket,limit,seconds=60) {
 const now=Math.floor(Date.now()/1000),window=Math.floor(now/seconds);
 const key=await digest(env,`${user.id}:${bucket}:${window}`);
 const row=await env.DB.prepare('INSERT INTO auronet_rate_limits (bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count')
  .bind(key,(window+1)*seconds).first();
 if(!row||row.count>limit)throw new HttpError(429,'Too many requests. Please try again shortly.');
}
async function csrfToken(env,user,origin) {
 const expires=Date.now()+15*60*1000,nonce=b64(crypto.getRandomValues(new Uint8Array(18)));
 return `${expires}.${nonce}.${await sign(env,`csrf:${user.id}:${origin}:${expires}:${nonce}`)}`;
}
async function verifyWrite(request,env,user) {
 const origin=new URL(request.url).origin;
 if(request.headers.get('origin')!==origin || !['same-origin','none',null].includes(request.headers.get('sec-fetch-site')))
  throw new HttpError(403,'This request must come from this site.');
 const token=request.headers.get('x-csrf-token')||'',parts=token.split('.');
 if(parts.length!==3||!/^\d{13}$/.test(parts[0])||!Number.isFinite(+parts[0])||+parts[0]<Date.now()||+parts[0]>Date.now()+16*60*1000)throw new HttpError(403,'Please refresh your session and try again.');
 const key=await crypto.subtle.importKey('raw',keyBytes(env),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 let valid=false;try{valid=await crypto.subtle.verify('HMAC',key,unb64(parts[2]),encoder.encode(`csrf:${user.id}:${origin}:${parts[0]}:${parts[1]}`));}catch{}
 if(!valid)throw new HttpError(403,'Please refresh your session and try again.');
 await rateLimit(env,user,'write',20);
}
async function readBody(request,max=65536) {
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw new HttpError(415,'JSON content is required.');
 const length=Number(request.headers.get('content-length')||0);if(length>max)throw new HttpError(413,'This request is too large.');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'A request body is required.');
 const chunks=[];let size=0;
 while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new HttpError(413,'This request is too large.');}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 let data;try{data=JSON.parse(decoder.decode(bytes));}catch{throw new HttpError(400,'Invalid JSON.');}
 if(!data||Array.isArray(data)||typeof data!=='object')throw new HttpError(400,'A JSON object is required.');return data;
}
export function validateDraft(data, groups) {
 const allowed=new Set(['title','body','type','visibility','group','version','image','images','video','link']);
 if(Object.keys(data).some(k=>!allowed.has(k)))throw new HttpError(400,'Unexpected draft fields.');
 for(const key of ['title','body','type','visibility','group'])if(typeof data[key]!=='string')throw new HttpError(400,'Invalid draft fields.');
 const title=data.title.trim(),body=data.body.trim();
 if(!title||title.length>180||!body||body.length>20000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(title+body))throw new HttpError(400,'The title or post is missing or too long.');
 if(!['Article','Announcement','Report','Newsletter','Blog','Good news'].includes(data.type)||!['Public','Private'].includes(data.visibility))throw new HttpError(400,'Invalid post type or visibility.');
 if(data.group&&!groups.some(g=>g.value===data.group))throw new HttpError(403,'You do not have access to that group.');
 if(data.version!==undefined&&(!Number.isSafeInteger(data.version)||data.version<1))throw new HttpError(400,'Invalid draft version.');
 return {title,body,type:data.type,visibility:data.visibility,group:data.group,...validatePostMedia(data)};
}
async function listDrafts(env,user) {
 const {results}=await env.DB.prepare('SELECT id,ciphertext,version,created_at,updated_at FROM auronet_drafts WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100').bind(user.id).all();
 return Promise.all(results.map(async row=>({...await decrypt(env,row.ciphertext,`draft:${user.id}:${row.id}`),id:row.id,version:row.version,createdAt:row.created_at,updatedAt:row.updated_at})));
}
async function backup(env,user,requestId) {
 const drafts=await listDrafts(env,user),date=new Date().toISOString().slice(0,10);
 const data=await encrypt(env,{format:'auronet2-backup-v1',createdAt:new Date().toISOString(),drafts},`backup:${user.id}:${date}`);
 await env.BUCKET.put(`backups/${user.actor}/${date}.json.enc`,data,{httpMetadata:{contentType:'application/octet-stream'}});
 const older=await env.BUCKET.list({prefix:`backups/${user.actor}/`,limit:1000});
 const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 for(const item of older.objects)if(item.key.split('/').pop().slice(0,10)<cutoff)await env.BUCKET.delete(item.key);
 await audit(env,user,'backup.create','success',requestId);
 return date;
}
async function listBackups(env,user) {
 const response=await env.BUCKET.list({prefix:`backups/${user.actor}/`,limit:366});
 return response.objects.map(o=>({date:o.key.split('/').pop().slice(0,10),size:o.size})).sort((a,b)=>b.date.localeCompare(a.date));
}
const memberContact=createMemberContact({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit});
const telegramProfile=createTelegramProfile({HttpError,json,encrypt,decrypt,readBody,exactFields,rateLimit,memberContact});
const postDocuments=createPostDocuments({HttpError,readBody,rateLimit,keyBytes});
const pushService=createPushNotifications({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit,audit});
const suggestionSummaries=createSuggestionSummaries({HttpError,json,encrypt,decrypt,rateLimit,readBody,exactFields});
const notificationService=createNotifications({encrypt,decrypt});
const telegramReplies=createTelegramReplies({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit});
const telegramContactLink=createTelegramReplies({HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit,contacts:true});
const telegramRequests=createTelegramContactRequests({link:telegramContactLink,HttpError,json,readBody,exactFields,encrypt,decrypt,digest,rateLimit,textField});
const memberNotifications=createNotificationPreferences({push:pushService,mail:notificationService,HttpError,json,readBody,exactFields,encrypt,decrypt,telegramReplies});
const joinSurvey=createJoinSurvey({HttpError,encrypt,decrypt,exactFields,textField});
const {nativeAuthorize,nativeAuthApi,nativeProvisionLogin,nativePasswordResetEmail}=createNativeAuth({joinSurvey,memberContact,notifications:memberNotifications,HttpError,encrypt,decrypt,b64,unb64,digest,sign,keyBytes,json,rateLimit,exactFields,readBody,textField,encoder});
const newsletterSearch=createNewsletterSearch({HttpError,json});
const newsletterPdf=createNewsletterReader({HttpError,newsletterSearch});
const moderationService=createModeration({joinSurvey,notifications:{...notificationService,notify:memberNotifications.notify},HttpError,json,readBody,exactFields,textField,audit,managementBackup,encrypt,decrypt});
const carouselService=createCarousel({HttpError,json,rateLimit,audit,textField,managementBackup});
const chatroom=createChatroom({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit,photos:carouselService,reactionEmojis});
const eventAssistantService=createEventAssistant({HttpError,json,readBody,exactFields,textField,requireAdmin,rateLimit,audit,photos:carouselService});
const externalNews=createExternalNews({postDocuments,commentPhotoUpload,validateCommentImages,reactionEmojis,HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit});
const profileService=createProfile({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,audit,photos:carouselService});
// Only scores with an explicit written review are shared individually.
const reviewContext=(source,id,voter)=>'service-review:'+source+':'+id+':'+voter;
const serviceRatings={
 async load(env,user,source,entries){
  if(!entries.length)return;
  const voter=await digest(env,'rating:'+source+':'+user.memberId);
  const {results}=await env.DB.prepare(
   'SELECT service_id,COUNT(*) AS votes,COUNT(review) AS reviews,MAX(CASE WHEN voter=? AND review IS NOT NULL THEN 1 ELSE 0 END) AS reviewed,ROUND(AVG(score),1) AS average,MAX(CASE WHEN voter=? THEN score END) AS mine '+
   'FROM auronet_service_ratings WHERE source=? AND service_id IN (SELECT value FROM json_each(?)) GROUP BY service_id'
  ).bind(voter,voter,source,JSON.stringify(entries.map(e=>e.id))).all();
  const byId=new Map(results.map(r=>[r.service_id,r]));
  for(const entry of entries){
   const row=byId.get(entry.id);
   entry.reviewCount=row?.reviews||0;
   entry.hasReview=!!row?.reviewed;
   entry.rating={count:row?.votes||0,average:row?.average??null,mine:row?.mine??null};
  }
 },
 async reviews(request,env,user,source,id){
  const voter=await digest(env,'rating:'+source+':'+user.memberId);
  if(request.method==='PUT'){
   const input=await readBody(request,8192);exactFields(input,['review']);
   if(input.review!==null&&(typeof input.review!=='string'||!input.review.trim()||input.review.length>1000))
    throw new HttpError(400,'Write a review of up to 1,000 characters.');
   const text=input.review===null?null:textField(input.review,1000,true);
   await rateLimit(env,user,'service-review',20,3600);
   const encrypted=text===null?null:await encrypt(env,text,reviewContext(source,id,voter));
   const result=await env.DB.prepare(
    'UPDATE auronet_service_ratings SET review=?,reviewed_at=? WHERE source=? AND service_id=? AND voter=?'
   ).bind(encrypted,text===null?null:Date.now(),source,id,voter).run();
   if(!result.meta.changes)throw new HttpError(409,'Choose a star rating before posting a review.');
  }else if(request.method!=='GET')throw new HttpError(405,'Use GET or PUT.');
  const raw=request.method==='GET'?new URL(request.url).searchParams.get('page')||'1':'1';
  if(!/^[1-9]\d{0,5}$/.test(raw))throw new HttpError(400,'Choose a valid review page.');
  const page=Number(raw),limit=5,entry={id};
  const [{results}]=await Promise.all([
   env.DB.prepare('SELECT voter,score,review,reviewed_at FROM auronet_service_ratings '+
    'WHERE source=? AND service_id=? AND review IS NOT NULL '+
    'ORDER BY (voter=?) DESC,reviewed_at DESC,voter LIMIT ? OFFSET ?')
    .bind(source,id,voter,limit,(page-1)*limit).all(),
   this.load(env,user,source,[entry])
  ]);
  const reviews=await Promise.all(results.map(async row=>({
   score:row.score,mine:row.voter===voter,updatedAt:row.reviewed_at,
   text:await decrypt(env,row.review,reviewContext(source,id,row.voter))
  })));
  return json({...entry,reviews,page,more:page*limit<entry.reviewCount});
 },
 async save(request,env,user,source,id){
  if(request.method!=='PUT')throw new HttpError(405,'Use PUT.');
  const input=await readBody(request,128);exactFields(input,['score']);
  const {score}=input;
  if(score!==null&&(!Number.isInteger(score)||score<1||score>10))throw new HttpError(400,'Choose 1 to 10 stars.');
  await rateLimit(env,user,'service-rating',60,3600);
  const voter=await digest(env,'rating:'+source+':'+user.memberId);
  if(score===null)await env.DB.prepare('DELETE FROM auronet_service_ratings WHERE source=? AND service_id=? AND voter=?').bind(source,id,voter).run();
  else await env.DB.prepare('INSERT INTO auronet_service_ratings (source,service_id,voter,score) VALUES (?,?,?,?) ON CONFLICT(source,service_id,voter) DO UPDATE SET score=excluded.score').bind(source,id,voter,score).run();
  const entry={id};await this.load(env,user,source,[entry]);
  return json({rating:entry.rating,reviewCount:entry.reviewCount,hasReview:entry.hasReview});
 }
};
const memberDirectory=createMemberDirectory({digest,guidePhotos:(env,entries)=>localGuide.attachPhotos(env,entries),serviceRatings,HttpError,json,encrypt,decrypt,readBody,exactFields,rateLimit,audit,photos:carouselService});
const localGuide=createLocalGuide({directory:memberDirectory,serviceRatings,HttpError,json,readBody,exactFields,textField,encrypt,decrypt,rateLimit,audit,photos:carouselService,listContent:async env=>(await records(env,'content')).filter(p=>p.visibility==='Public'&&p.status==='Published').slice(0,200)});
const marketplaceService=createMarketplace({HttpError,json,readBody,exactFields,textField,encrypt,decrypt,rateLimit,audit,photos:carouselService});
const newsBulletinCards=createNewsCard(newsCardFont);
const newsBulletinTasks=new Map();
const sharePreviews=createSharePreviews({HttpError,json,readBody,exactFields,encrypt,decrypt,rateLimit,loadSource:sharePreviewSource,automaticPost:automaticPostCard});
const translationService=createTranslation({HttpError,json,readBody,exactFields,rateLimit,digest,encrypt,decrypt});
const sourceNewsService=createSourceNews({postDocuments,groupRecords,HttpError,json,readBody,exactFields,textField,safeLink,requireAdmin,encrypt,decrypt,saveRecord,publicPostWithAvatar,validateDraft,rateLimit,audit,managementBackup,memberNotifications});
const storyImportService=createStoryImport({HttpError,json,readBody,exactFields,textField,requireAdmin,rateLimit,recordId,validateDraft,safeLink,encrypt,decrypt,digest,getSource:sourceNewsService.get,audit,managementBackup,notifications:memberNotifications,photos:carouselService});
const emailStories=createEmailStories({postDocuments,HttpError,json,readBody,exactFields,textField,safeLink,requireAdmin,encrypt,decrypt,validateDraft,keyBytes,cleanJpeg:carouselService.cleanJpeg,listSources:sourceNewsService.list,getSource:sourceNewsService.get,audit,rateLimit,notifications:memberNotifications,managementBackup,listPublished:async env=>(await records(env,'content')).filter(p=>p.visibility==='Public'&&p.status==='Published').slice(0,100).map(p=>({id:p.id,title:p.title,sourceName:p.source?.name||p.author||''}))});
const newsSyncMcp=createNewsSync({emailStories,newsletterReader:newsletterPdf,notifications:memberNotifications,newsletterSearch,authorize,readBody,json,HttpError,eventRecords,validateEvent,saveRecord,audit,managementBackup,rateLimit});
const publicApiPaths = new Set(['/api/session','/api/events','/api/content','/api/site-copy','/api/carousel']);
// Installation assets contain no membership or community data.
const emailBrandAssets=new Set(['/assets/email/auronet2-wordmark-white.png']);
const buttonFeedbackAssets=new Set(['/button-feedback.css','/button-feedback.js']);
// Only the expressly approved PTDC headline and fixed artwork are public.
// Never add an uploaded cover or discussion content to this allowlist.
const approvedTopicPreviewAssets=new Map([
 ['/share/ptdc-maze/','/ptdc-share.html'],
 ['/share/ptdc-maze/banner-v1.jpg','/assets/ptdc-maze-preview-v1.jpg'],
 ['/share/ptdc-maze/preview.css','/ptdc-share.css']
]);
const eventSharePage=/^\/share\/event\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{43})\/(poster\.jpg)?$/;
const eventShareApi=/^\/api\/event-share\/([A-Za-z0-9_-]{1,64})$/;
const postSharePage=/^\/share\/post\/([a-f0-9-]{36})\/$/;
const postShareIllustration=/^\/share\/illustrations\/(arts|power|music|general)\.jpg$/;
const postShareImage=/^\/share\/post-image\/([a-f0-9-]{36})\.jpg$/;
const postBulletinImage=/^\/share\/news-bulletin\/([a-f0-9-]{36})\.png$/;
const publicSharePreview=/^\/share\/preview\/[plt]-(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}-)[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(?:image\.jpg)?$/;
const ptdcShareKeys=new Set(['topic','message','card','v']),shareMessageId=/^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const htmlText=text=>text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function ptdcCardHtml(asset,title){
 const html=decoder.decode(unb64(asset.body));
 if(!title)return html;
 const head=title.match(/^(The PTDC Maze)\s*[-–—:]\s*(.+)$/iu);
 const heading=htmlText(head?.[1]??title),subtitle=head?'<p class="subtitle">'+htmlText(head[2])+'</p>':'';
 return html.replace('<title>The PTDC Maze | AuroNet2</title>',()=>'<title>'+htmlText(title)+' | AuroNet2</title>')
  .replace(/(<meta property="og:title" content=")[^"]*"/,(_match,prefix)=>prefix+htmlText(title)+'"')
  .replace(/<h1>The PTDC Maze<\/h1>\s*<p class="subtitle">[^<]*<\/p>/,()=>'<h1>'+heading+'</h1>'+subtitle);
}
async function approvedChatCard(env,url,assets){
 if(!/^\/chatroom\/?$/.test(url.pathname)||!assets['/ptdc-share.html']||url.search.length>180)return null;
 const params=url.searchParams,topic=params.get('topic'),message=params.get('message'),card=params.get('card'),version=params.get('v');
 for(const k of params.keys())if(!ptdcShareKeys.has(k)||params.getAll(k).length!==1)return null;
 if((card!==null&&card!=='1')||(message!==null&&!shareMessageId.test(message??'')))return null;
 if(version!==null&&(card!=='1'||!(/^[a-f0-9]{8}$/.test(version))))return null;
 const alias=topic==='ptdc-maze';
 if(alias&&message)return null;
 const title=await chatroom.approvedPtdcHeadline(env,alias?undefined:topic);
 if(!alias&&!title)return null;
 const destination=new URLSearchParams({topic});
 if(message)destination.set('message',message);
 const returnTo='/chatroom/?'+destination;
 if(card)destination.set('card',card);
 if(version)destination.set('v',version);
 const shared='https://www.auronet2.com/chatroom/?'+destination.toString().replaceAll('&','&amp;');
 const html=ptdcCardHtml(assets['/ptdc-share.html'],title)
  .replaceAll('https://www.auronet2.com/share/ptdc-maze/"',shared+'"')
  .replace('href="/chatroom/?topic=ptdc-maze"','href="/sign-in/?return_to='+encodeURIComponent(returnTo)+'"');
 return html;
}
const directoryIcon='/assets/directory-listing.png';
function directoryListing(url){
 if(url.pathname!=='/directory/')return false;
 const params=url.searchParams;
 if(params.has('member'))return /^(?:owner|[a-f0-9-]{36})$/.test(params.get('member'));
 if(params.has('guideEntry'))return /^[a-f0-9-]{36}$/.test(params.get('guideEntry'));
 return ['people','units'].includes(params.get('kind'))&&/^[a-zA-Z0-9_-]{1,128}$/.test(params.get('entry')||'');
}
// Link crawlers always get the same static card. Do not look up, confirm or expose a record.
function directoryCardHtml(html){
 const title='Auronet2 Directory Listing',image='https://www.auronet2.com'+directoryIcon;
 const tags='<title>'+title+'</title><meta property="og:type" content="website"><meta property="og:site_name" content="Auronet2">'+
  '<meta property="og:title" content="'+title+'"><meta property="og:description" content="Sign in to Auronet2 to view this community directory listing.">'+
  '<meta property="og:image" content="'+image+'"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="640"><meta property="og:image:height" content="640">'+
  '<meta property="og:image:alt" content="Auronet2 address book"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+title+'"><meta name="twitter:image" content="'+image+'">';
 return html.replace(/<meta property="og:[^"]+" content="[^"]*">/g,'').replace(/<title>[^<]*<\/title>/,tags)
  .replace('Opening your post…','Opening directory listing…').replace('>Open post</a>','>Open listing</a>');
}
const pwaAssets=new Set([directoryIcon,'/install.html','/push-worker.js','/aurosocial/install.html','/aurosocial/install.css','/aurosocial/manifest.webmanifest','/aurosocial/sw.js','/aurosocial/offline.html','/aurosocial/offline.css','/aurosocial/offline.js','/social/manifest.webmanifest','/social/sw.js','/social/offline.html','/social/offline.css','/social/offline.js','/assets/pwa/social-192.png','/assets/pwa/social-512.png','/assets/pwa/social-maskable-512.png','/assets/pwa/social-apple-touch.png','/assets/pwa/social-icon.svg','/manifest.webmanifest','/sw.js','/pwa.js','/pwa.css','/offline.html','/offline.css','/offline.js','/assets/pwa/icon-192.png','/assets/pwa/icon-512.png','/assets/pwa/maskable-512.png','/assets/pwa/apple-touch-icon.png']);
function socialAppContext(url){if(/^\/(?:aurosocial|social|blogs)(?:\/|$)/.test(url.pathname))return true;try{const target=new URL(url.searchParams.get('return_to')||'/',url.origin);return target.origin===url.origin&&/^\/(?:aurosocial|social|blogs)(?:\/|$)/.test(target.pathname);}catch{return false;}}
function appShellHtml(html,url){if(!socialAppContext(url))return html;return html.replace('href="/manifest.webmanifest"','href="/aurosocial/manifest.webmanifest"').replace('href="/assets/pwa/apple-touch-icon.png"','href="/assets/pwa/social-apple-touch.png"').replace('name="apple-mobile-web-app-title" content="Auronet2"','name="apple-mobile-web-app-title" content="AuroSocial"').replace('name="theme-color" content="#425dd3"','name="theme-color" content="#ffffff"').replace('<title>Home | Auronet2</title>','<title>AuroSocial</title>').replace('</head>','<meta name="auronet-app" content="social"></head>');}
function publicResource(request,assets,routes){
 const url=new URL(request.url),path=url.pathname;
 if(!['GET','HEAD'].includes(request.method)||url.searchParams.get('scope')==='private')return false;
 if(path.startsWith('/api/'))return publicApiPaths.has(path);
 if(/^\/events\/(?:new|[A-Za-z0-9_-]+\/edit)\/?$/.test(path))return false;
 // The copied reference library and all account/group documents remain restricted.
 if(/^\/(?:admin|moderation|security|profile|chatroom|drafts|compose|issues|groups|references|resources|directory|bazaar|buy-sell-donate|market-media|post-media|group-media|news-media)(?:\/|$)/.test(path)||/^\/front\/member(?:\/|$)/.test(path)||path==='/assets/references.json')return false;
 if(/^\/carousel-media\/[a-f0-9-]{36}\.jpg$/.test(path))return true;
 if(/^\/carousel-admin-media\/[a-f0-9-]{36}\.jpg$/.test(path))return true;
 if(/^\/event-media\/[a-f0-9]{64}\.jpg$/.test(path))return true;
 const target=routes[path]||(/^\/(events|posts|groups|news)\/[A-Za-z0-9_-]+(?:\/edit)?\/?$/.test(path)?'/index.html':path);
 return !!assets[target];
}
async function sessionInfo(env,user,origin){return user.isPublic?{displayName:user.name||'Visitor',role:'Visitor',isOwner:false,mode:user.mode||'public',authenticated:!!user.authenticated,idleTimedOut:!!user.idleTimedOut,...(user.authProvider?{authProvider:user.authProvider}:{}),...(user.idleExpiresAt?{serverNow:Date.now(),idleExpiresAt:user.idleExpiresAt,idleTimeoutMs:user.idleTimeoutMs,idleScope:user.idleScope}:{})}:{displayName:user.name,role:user.role,isOwner:user.isOwner,authenticated:true,avatar:(await profileService.read(env,user.actor)).avatar,authProvider:user.authProvider||'hosting',mode:env.RESIDENT_ACCESS==='enabled'?'members':'owner-only',csrfToken:await csrfToken(env,user,origin),...(user.idleExpiresAt?{serverNow:Date.now(),idleExpiresAt:user.idleExpiresAt,idleTimeoutMs:user.idleTimeoutMs,idleScope:user.idleScope}:{})};}
const gallery=galleryService({HttpError,readBody,json,rateLimit,digest,exactFields});
export function createWorker({assets,routes,privateData,publicAccess=false}) {
 return {async fetch(request,env,ctx) {
  env={...env,__activityActions:[]};
  const requestId=crypto.randomUUID();let user,nonce;const url=new URL(request.url);
  let response,bootstrapped=false;
  try{
   request=await gatewayRequest(request,env);
   if(url.pathname==='/api/gallery/backend')response=await gallery.backend(request,env);
   else if(['/gallery-connect/','/gallery-connect.js','/gallery-connect.css'].includes(url.pathname)&&['GET','HEAD'].includes(request.method)){
    const asset=assets[url.pathname==='/gallery-connect/'?'/gallery-connect.html':url.pathname];
    if(!asset)throw new HttpError(404,'Not found.');
    response=new Response(unb64(asset.body),{headers:{'content-type':asset.type}});
   }
   else if(url.pathname==='/mcp')response=await newsSyncMcp(request,env,privateData,requestId);
   else if(url.pathname==='/api/directory-photo-copy')response=await memberDirectory.photoCopy(request,env,requestId);
   else if(url.pathname==='/api/email-story-sync')response=await emailStories.service(request,env,requestId);
   else if(url.pathname==='/api/profile/telegram/callback'&&request.method==='GET'){nonce=b64(crypto.getRandomValues(new Uint8Array(18)));response=telegramProfile.returnPage(request,env,nonce);}
   else if(url.pathname===telegramReplies.webhook){
    const update=await telegramReplies.readHook(request,env);
    if(update.callback_query){await telegramRequests.handleCallback(env,update.callback_query);response=json({ok:true});}
    else{await telegramReplies.receive(request,env,update);response=await telegramContactLink.receive(request,env,update);}
   }
   else if(url.pathname.startsWith('/api/auth/'))response=await nativeAuthApi(request,env,url.pathname,ctx,privateData.instantJoin);
   else if(eventSharePage.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    const [,id,token,poster]=eventSharePage.exec(url.pathname);
    const expected=await digest(env,'event-share:v1:'+id);
    let difference=0;for(let i=0;i<expected.length;i++)difference|=expected.charCodeAt(i)^token.charCodeAt(i);
    if(difference!==0)throw new HttpError(404,'This event announcement is not available.');
    const card=await eventAnnouncement(env,privateData,assets,id,expected);
    if(!card)throw new HttpError(404,'This event announcement is not available.');
    if(poster&&card.assetPoster)response=new Response(request.method==='HEAD'?null:unb64(card.assetPoster.body),{headers:{'content-type':card.assetPoster.type}});
    else if(poster){
     if(!card.posterKey)throw new HttpError(404,'Poster not found.');
     const image=await env.BUCKET.get(card.posterKey);if(!image||image.size>1572864)throw new HttpError(404,'Poster not found.');
     let bytes;try{bytes=carouselService.cleanJpeg(new Uint8Array(await new Response(image.body).arrayBuffer()));}catch{throw new HttpError(404,'Poster not found.');}
     response=new Response(request.method==='HEAD'?null:bytes,{headers:{'content-type':'image/jpeg','content-length':String(bytes.byteLength)}});
    }else response=new Response(request.method==='HEAD'?null:eventAnnouncementHtml(card),{headers:{'content-type':'text/html; charset=utf-8'}});
   }
   else if(postSharePage.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    const id=postSharePage.exec(url.pathname)[1],card=await automaticPostCard(env,id);
    if(!card)throw new HttpError(404,'This preview is not available.');
    response=new Response(request.method==='HEAD'?null:postCardPage(id,card),{headers:{'content-type':'text/html; charset=utf-8'}});
   }
   else if(postShareIllustration.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    const asset=assets['/assets/pwa/icon-512.png'];
    if(!asset)throw new HttpError(404,'Image not found.');
    response=new Response(request.method==='HEAD'?null:unb64(asset.body),{headers:{'content-type':'image/png'}});
   }
   else if(postBulletinImage.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    response=await automaticNewsBulletinImage(env,postBulletinImage.exec(url.pathname)[1],request.method);
   }
   else if(postShareImage.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    response=await automaticPostImage(env,postShareImage.exec(url.pathname)[1],request.method);
   }
   else if(publicSharePreview.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    response=await sharePreviews.publicPage(request,env,url.pathname);
   }
   else if(approvedTopicPreviewAssets.has(url.pathname)||url.pathname==='/share/ptdc-maze'){
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Use GET.');
    if(url.pathname==='/share/ptdc-maze')response=new Response(null,{status:308,headers:{Location:'/share/ptdc-maze/'}});
    else{
     const asset=assets[approvedTopicPreviewAssets.get(url.pathname)];
     if(!asset)throw new HttpError(404,'Not found.');
     const content=url.pathname==='/share/ptdc-maze/'?ptdcCardHtml(asset,await chatroom.approvedPtdcHeadline(env)):unb64(asset.body);
     response=new Response(content,{headers:{'content-type':asset.type}});
    }
   }
   else if(['GET','HEAD'].includes(request.method)&&(pwaAssets.has(url.pathname)||emailBrandAssets.has(url.pathname)||buttonFeedbackAssets.has(url.pathname)||!publicAccess&&(/^\/(?:sign-in|create-account|forgot-password|account-action|account)\/?$/.test(url.pathname)||['/session-resume.js','/session-idle.js','/session-idle.css','/styles.css','/navigation.css','/account.css','/mobile.css','/security-client.js','/account.js','/member-contact.js','/join-survey.js','/join-survey.css','/auth-page.js','/assets/auronet2-white-wordmark-v2.png','/assets/auronet2-favicon.svg'].includes(url.pathname)))){
    const target=/^\/(?:sign-in|create-account|forgot-password|account-action|account)\/?$/.test(url.pathname)?'/auth-shell.html':url.pathname;
    const asset=assets[target];if(!asset)throw new HttpError(404,'Not found.');let bytes=unb64(asset.body);
    if(asset.type.startsWith('text/html')){nonce=b64(crypto.getRandomValues(new Uint8Array(18)));bytes=encoder.encode(appShellHtml(decoder.decode(bytes),url).replace(/<script\b/g,`<script nonce="${nonce}"`));}
    response=new Response(bytes,{headers:{'content-type':asset.type}});
   }else{
   // Only an explicit read-only resource allowlist can be served without membership.
   try{user=await authorize(request,env);}catch(error){
    if(![401,403].includes(error.status))throw error;
    if((!publicAccess&&error.status!==401)||(url.pathname!=='/api/session'&&(!publicAccess||!publicResource(request,assets,routes))))throw error;
    user={name:'Visitor',role:'Visitor',isOwner:false,isPublic:true,groupIds:[],idleTimedOut:error.code==='SESSION_IDLE_TIMEOUT'};
   }
   if(user.isPublic&&url.pathname!=='/api/session'&&(!(publicAccess)||!publicResource(request,assets,routes)))throw new HttpError(403,'Approved account access is required.');
   if(request.headers.get('sec-fetch-site')==='cross-site'&&!(request.method==='GET'&&request.headers.get('sec-fetch-mode')==='navigate'&&request.headers.get('sec-fetch-dest')==='document'))throw new HttpError(403,'Cross-site resource requests are not allowed.');
   const path=url.pathname;
   if(path.startsWith('/admin'))requireAdmin(user);
   if(path.startsWith('/moderation'))moderationService.allowed(user);
   if(path.startsWith('/api/')){
    const rateUser=user.isPublic?{id:'public:'+await digest(env,'visitor-ip:'+(request.headers.get('cf-connecting-ip')||'unattributed').slice(0,64))}:user;
    await rateLimit(env,rateUser,'api',120);
    if(!['GET','HEAD','POST','PUT'].includes(request.method))throw new HttpError(405,'Method not allowed.');
    if(['POST','PUT'].includes(request.method))await verifyWrite(request,env,user);
    if(path==='/api/session'&&request.method==='GET')response=json(await sessionInfo(env,user,url.origin));
    else if(path==='/api/gallery/approve'&&request.method==='POST')response=await gallery.approve(request,env,user);
    else if(eventShareApi.test(path)&&request.method==='GET'){
     if(user.isPublic)throw new HttpError(403,'Sign in to share an event announcement.');
     const id=eventShareApi.exec(path)[1],token=await digest(env,'event-share:v1:'+id);
     const card=await eventAnnouncement(env,privateData,assets,id,token);
     if(!card)throw new HttpError(404,'This event announcement is not available.');
     response=json({url:card.url,title:card.title,imageUrl:card.imageUrl});
    }
    else if(path==='/api/share-previews')response=await sharePreviews.api(request,env,user);
    else if(path==='/api/translate')response=await translationService.api(request,env,user);
    else if(path==='/api/external-news'||path.startsWith('/api/external-news/')){response=await externalNews.api(request,env,user,path,privateData,ctx,requestId);if(request.method==='POST'&&response.status<400&&path!=='/api/external-news/preview')env.__activityActions.push(path==='/api/external-news'?'news.add':path.includes('/comments')?'post.comment.'+(path.endsWith('/delete')?'remove':'add'):path.endsWith('/delete')?'news.remove':path.endsWith('/restore')?'news.restore':'post.react');}
    else if(path==='/api/suggestions/community')response=await suggestionSummaries.community(request,env,user,ctx);
    else if(path==='/api/suggestions/mine')response=await suggestionSummaries.mine(request,env,user);
    else if(/^\/api\/suggestions\/[a-f0-9-]{36}\/summary$/.test(path))response=await suggestionSummaries.edit(request,env,user,path);
    else if(path==='/api/suggestions')response=await suggestionApi(request,env,user,ctx,requestId);
    else if(path==='/api/push'||path.startsWith('/api/push/'))response=await pushService.api(request,env,user,path,requestId);
    else if(path==='/api/community-stats'&&request.method==='GET'||path==='/api/community-presence'&&request.method==='POST')response=await communityStats(request,env,user);
    else if(path==='/api/notification-preferences')response=await memberNotifications.api(request,env,user,path);
    else if(path===telegramReplies.base||path.startsWith(telegramReplies.base+'/'))response=await telegramReplies.api(request,env,user,path);
    else if(path===telegramContactLink.base||path.startsWith(telegramContactLink.base+'/'))response=await telegramContactLink.api(request,env,user,path);
    else if(path.startsWith(telegramRequests.root))response=await telegramRequests.open(request,env,user,path.slice(telegramRequests.root.length));
    else if(path==='/api/chatroom'||path.startsWith('/api/chatroom/'))response=await chatroom.api(request,env,user,path,requestId);
    else if(path==='/api/member-search'||path.startsWith('/api/member-search/'))response=await memberSearchApi(request,env,user,path);
    else if(path==='/api/profile/member-search')response=await saveMemberSearch(request,env,user);
    else if(path==='/api/profile/contact'){
     response=await memberContact.myOptions(request,env,user,telegramProfile.enabled(request,env));
     if(request.method==='GET'){
      const [contactRequests,optIn]=await Promise.all([telegramContactLink.status(request,env,user),env.DB.prepare("SELECT value FROM auronet_settings WHERE key=?").bind('find-member:'+user.memberId).first()]);
      if(contactRequests.configured||contactRequests.enabled||optIn?.value==='enabled')response=json({...await response.json(),...(contactRequests.configured||contactRequests.enabled?{contactRequests}:{}),...(optIn?.value==='enabled'?{findByName:true}:{})});
     }
    }
    else if(path.startsWith('/api/profile/telegram/'))response=await telegramProfile.api(request,env,user,path);
    else if(path==='/api/profile'||path.startsWith('/api/profile/'))response=await profileService.api(request,env,user,path,requestId);
    else if(path==='/api/admin/directory-contacts')response=await memberDirectory.importContacts(request,env,user,requestId);
    else if(path==='/api/admin/directory-import')response=await memberDirectory.importApi(request,env,user,requestId);
    else if(path==='/api/admin/directory-photos')response=await memberDirectory.importPhotos(request,env,user,requestId);
    else if(path==='/api/directory'||path.startsWith('/api/directory/')){
     response=await memberDirectory.api(request,env,user,path,requestId);
     if(request.method==='GET'&&path==='/api/directory'&&(url.searchParams.get('kind')||'people')==='people'&&url.searchParams.has('entry')&&response.ok){
      const memberId=await memberDirectory.linkedAccountId(env,user,url.searchParams.get('entry'));
      const matched=memberId?await discoverableMember(env,memberId):null;
      if(memberId){
       const account=matched||await env.DB.prepare("SELECT provider_user_id FROM auronet_members WHERE id=? AND status='Approved'").bind(memberId).first();
       if(account?.provider_user_id){
        const marketplaceListings=await marketplaceService.forOwner(env,user,await digest(env,account.provider_user_id));
        if(marketplaceListings.length)response=json({...await response.json(),marketplaceListings});
       }
      }
      if(memberId&&memberId===user.memberId){
       const [settings,saved]=await Promise.all([telegramContactLink.status(request,env,user),memberContact.read(env,user.actor)]);
       const mode=settings.enabled&&settings.configured?'request':saved?.share&&saved.telegram?'direct':null;
       if(mode)response=json({...await response.json(),myTelegram:{mode,visible:!!matched}});
      }else if(matched){
       const options=await enabledContactMethods(request,env,user,await digest(env,matched.provider_user_id));
       if(options.links.length||options.telegramRequest)response=json({...await response.json(),messageMember:{id:memberId,name:matched.name,...directoryTelegram(options)}});
      }
     }
    }
    else if(path==='/api/local-guide/assist')response=await marketplaceService.interpret(request,env,user,requestId,{guide:localGuide});
    else if(path==='/api/local-guide'||path.startsWith('/api/local-guide/'))response=await localGuide.api(request,env,user,path,requestId,privateData.localGuideSuggestions||[]);
    else if(path==='/api/marketplace'||path.startsWith('/api/marketplace/'))response=await marketplaceService.api(request,env,user,path,requestId);
    else if(path==='/api/admin/survey-results'&&request.method==='GET'){requireAdmin(user);response=json(await joinSurvey.results(env));}
    else if(path==='/api/admin/story-import')response=await storyImportService.api(request,env,user,requestId,ctx);
    else if(path==='/api/admin/story-import/detect')response=await storyImportService.detect(request,env,user,requestId);
    else if(path==='/api/admin/email-stories'||path.startsWith('/api/admin/email-stories/'))response=await emailStories.api(request,env,user,path,requestId,ctx);
    else if(path==='/api/my-posts'&&request.method==='GET'){
     const posts=await publicPosts(env,(await ownedRecords(env,user,'content')).filter(p=>p.status==='Published'),user),events=(await ownedRecords(env,user,'event')).filter(e=>e.status==='Published').map(e=>publicEvent(e,user));response=json({posts,events});
    }
    else if(path.startsWith('/api/moderation/'))response=await moderationService.api(request,env,user,path,requestId,ctx);
    else if(path==='/api/admin/event-image'&&request.method==='POST'){requireAdmin(user);response=await carouselService.eventUpload(request,env,user,requestId);}
    else if(path==='/api/event-image'&&request.method==='POST')response=await carouselService.eventUpload(request,env,user,requestId);
    else if(path.startsWith('/api/admin/event-assistant'))response=await eventAssistantService.api(request,env,user,path,requestId);
    else if(path==='/api/news-sources'||path.startsWith('/api/news-sources/')||path==='/api/admin/source-news')response=await sourceNewsService.api(request,env,user,path,requestId,ctx);
    else if(path==='/api/admin/marketplace-assistant'){requireAdmin(user);response=await marketplaceService.interpret(request,env,user,requestId);}
    else if(path==='/api/admin/carousel'&&request.method==='GET'){requireAdmin(user);response=json({slides:(await carouselService.adminSlides(env)).map(({src,caption,frame})=>({src,caption,...(frame?{frame}:{})}))});}
    else if(path==='/api/admin/carousel'&&request.method==='PUT'){requireAdmin(user);response=await carouselService.saveAdminSlides(env,user,await readBody(request),requestId);}
    else if(path==='/api/admin/carousel/photo'&&request.method==='POST'){requireAdmin(user);response=await carouselService.adminUpload(request,env,user,requestId);}
    else if(path.startsWith('/api/admin/'))response=await managementApi(request,env,user,privateData,path,requestId,ctx);
    else if(path==='/api/events'&&request.method==='GET')response=json({updatedAt:await eventUpdatedAt(env,privateData),events:(await eventRecords(env,privateData)).filter(e=>e.status==='Published').map(e=>publicEvent(e,user))});
    else if(path.startsWith('/api/events'))response=await memberEventsApi(request,env,user,privateData,path,requestId);
    else if(path==='/api/news-notes/search'&&request.method==='GET')response=await newsletterSearch.search(request,env,privateData);
    else if(path==='/api/news-notes/issues'&&request.method==='GET')response=json({issues:await newsletterSearch.metadata(env,privateData)});
    else if(path==='/api/news-notes/pdf'&&['GET','HEAD'].includes(request.method))response=await newsletterPdf(request,env,privateData);
    else if(path==='/api/latest-comments'&&request.method==='GET')response=await latestCommentsApi(request,env,user,privateData);
    else if(path==='/api/content'&&request.method==='GET')response=json({posts:await withPostActivity(env,await publicPosts(env,(await records(env,'content')).filter(p=>canReadContent(user,p)),user))});
    else if(/^\/api\/posts\/[a-f0-9-]{36}(?:\/comments\/[a-f0-9-]{36})?\/contact$/.test(path))response=await postAuthorContact(request,env,user,path);
    else if(/^\/api\/posts\/[a-f0-9-]{36}(?:\/comments\/[a-f0-9-]{36})?\/document\/[a-f0-9-]{36}$/.test(path))response=await downloadPostDocument(request,env,user,path);
    else if(/^\/api\/posts\/[a-f0-9-]{36}\/comments\/photo$/.test(path))response=await commentPhotoUpload(request,env,user,path.split('/')[3],requestId);
    else if(/^\/api\/posts\/[a-f0-9-]{36}\/comments\/[a-f0-9-]{36}\/reactions$/.test(path))response=await commentReactionsApi(request,env,user,path,requestId);
    else if(/^\/api\/posts\/[a-f0-9-]{36}\/comments(?:\/[a-f0-9-]{36}(?:\/delete)?)?$/.test(path))response=await postCommentsApi(request,env,user,path,requestId,ctx);
    else if(/^\/api\/posts\/[a-f0-9-]{36}\/reactions$/.test(path))response=await postReactionsApi(request,env,user,path.split('/')[3],requestId,ctx);
    else if(path==='/api/content/assist')response=await storyImportService.detect(request,env,user,requestId,true);
    else if(path==='/api/content/photo'&&request.method==='POST')response=await postPhotoUpload(request,env,user,requestId);
    else if(/^\/api\/content\/[a-f0-9-]{36}(?:\/delete)?$/.test(path))response=await memberPostApi(request,env,user,path,requestId,ctx);
    else if(path==='/api/content'&&request.method==='POST'){
     await rateLimit(env,user,'publish',10,3600);
     const {input,file}=await postDocuments.submission(request);exactFields(input,['title','body','type','visibility','group','draftId','important','image','images','video','link']);
     if(input.important!==undefined&&typeof input.important!=='boolean')throw new HttpError(400,'Check the important-message option.');if(input.important){requireAdmin(user);if(input.visibility!=='Public')throw new HttpError(400,'Only public messages can be placed in the bulletin.');}
     const data=validateDraft(Object.fromEntries(['title','body','type','visibility','group','image','images','video','link'].map(key=>[key,input[key]])),(await availableGroups(env,privateData)).filter(g=>user.role==='Admin'||user.groupIds.includes(g.value)));
     let id=crypto.randomUUID();
     if(input.draftId){recordId(input.draftId);const draft=await env.DB.prepare('SELECT id FROM auronet_drafts WHERE id=? AND owner_id=?').bind(input.draftId,user.id).first();if(!draft)throw new HttpError(404,'Draft not found.');id=input.draftId;}
     const saved=await postDocuments.save(env,user,id,null,file,undefined,null,document=>saveRecord(env,user,'content',id,{...data,...(document?{document}:{}),type:data.type==='Article'?'General':data.type,status:'Published',priority:input.important?'Top story':'Normal',author:user.name,ownerId:user.id},0));
     await audit(env,user,'content.publish','success',requestId);
     const followUp=async()=>{if(saved.visibility==='Public')try{await memberNotifications.emit(env,{id:'post:'+id,event:input.important?'bulletins':'news',title:saved.title,path:'/posts/'+id+'/',sourceId:id});}catch{console.error('Notification queue needs attention.');}try{await managementBackup(env,user);}catch{await audit(env,user,'management.backup','failed',requestId);}};
     if(ctx?.waitUntil)ctx.waitUntil(followUp().catch(()=>console.error('Post follow-up needs attention.')));else await followUp();
     response=json({post:await publicPostWithAvatar(env,saved,user)},201);
    }
    else if(path==='/api/news-banner'&&request.method==='GET'){if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');response=json(await bannerSelection(env));}
    else if(path==='/api/site-copy'&&request.method==='GET')response=json({...await siteCopy(env),...quoteOfDay()});
    else if(path==='/api/carousel'&&request.method==='GET')response=json({photos:await carouselService.photos(env)});
    else if(path==='/api/carousel'&&request.method==='POST')response=await carouselService.upload(request,env,user,requestId);
    else if(path==='/api/carousel/mine'&&request.method==='GET')response=json({photos:await carouselService.mine(env,user)});
    else if(/^\/api\/carousel\/[a-f0-9-]{36}\/frame$/.test(path)&&request.method==='PUT')response=await carouselService.reframe(env,user,path.split('/')[3],await readBody(request,1000),requestId);
    else if(/^\/api\/carousel\/[a-f0-9-]{36}\/remove$/.test(path)&&request.method==='POST')response=await carouselService.remove(env,user,path.split('/')[3],requestId);
    else if(path==='/api/community-groups'||path.startsWith('/api/community-groups/'))response=await communityGroupsApi(request,env,user,path,requestId);
    else if(path==='/api/groups'&&request.method==='GET')response=json((await availableGroups(env,privateData)).filter(g=>user.role==='Admin'||user.groupIds.includes(g.value)));
    else if(path==='/api/private-feed'&&request.method==='GET')response=json(user.isOwner?{posts:privateData.groupPosts,issues:privateData.issues}:{posts:[],issues:[]});
    else if(path==='/api/drafts'&&request.method==='GET')response=json({drafts:await listDrafts(env,user)});
    else if(path==='/api/drafts'&&request.method==='POST'){
     const data=validateDraft(await readBody(request),(await availableGroups(env,privateData)).filter(g=>user.role==='Admin'||user.groupIds.includes(g.value))),id=crypto.randomUUID(),now=Date.now();
     const encrypted=await encrypt(env,data,`draft:${user.id}:${id}`);
     const result=await env.DB.prepare('INSERT INTO auronet_drafts (id,owner_id,ciphertext,version,created_at,updated_at) SELECT ?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_drafts WHERE owner_id=?)<100')
      .bind(id,user.id,encrypted,now,now,user.id).run();
     if(!result.meta.changes)throw new HttpError(409,'The account draft limit has been reached.');
     await audit(env,user,'draft.create','success',requestId);
     let backupSaved=true;try{await backup(env,user,requestId);}catch{backupSaved=false;await audit(env,user,'backup.create','failed',requestId);}
     response=json({draft:{...data,id,version:1,createdAt:now,updatedAt:now},backupSaved},201);
    }else if(/^\/api\/drafts\/[^/]+$/.test(path)&&request.method==='PUT'){
     const id=path.split('/').pop();if(!idPattern.test(id))throw new HttpError(404,'Draft not found.');
     const input=await readBody(request),data=validateDraft(input,(await availableGroups(env,privateData)).filter(g=>user.role==='Admin'||user.groupIds.includes(g.value)));
     if(!Number.isSafeInteger(input.version))throw new HttpError(400,'The draft version is required.');
     const old=await env.DB.prepare('SELECT ciphertext,version,created_at FROM auronet_drafts WHERE id=? AND owner_id=?').bind(id,user.id).first();
     if(!old)throw new HttpError(404,'Draft not found.');
     if(old.version!==input.version)throw new HttpError(409,'This draft changed elsewhere. Reload it before saving.');
     // Keep the previous ciphertext before overwriting a draft. No plaintext reaches object storage.
     await env.BUCKET.put(`history/${user.actor}/${id}/${old.version}.enc`,old.ciphertext);
     const encrypted=await encrypt(env,data,`draft:${user.id}:${id}`),now=Date.now();
     const result=await env.DB.prepare('UPDATE auronet_drafts SET ciphertext=?,version=version+1,updated_at=? WHERE id=? AND owner_id=? AND version=?')
      .bind(encrypted,now,id,user.id,input.version).run();
     if(!result.meta.changes)throw new HttpError(409,'This draft changed elsewhere. Reload it before saving.');
     if(old.version>20){try{await env.BUCKET.delete(`history/${user.actor}/${id}/${old.version-20}.enc`);}catch{await audit(env,user,'backup.retention','failed',requestId);}}
     await audit(env,user,'draft.update','success',requestId);
     let backupSaved=true;try{await backup(env,user,requestId);}catch{backupSaved=false;await audit(env,user,'backup.create','failed',requestId);}
     response=json({draft:{...data,id,version:old.version+1,createdAt:old.created_at,updatedAt:now},backupSaved});
    }else if(path==='/api/backups'&&request.method==='GET')response=json({backups:await listBackups(env,user)});
    else if(path==='/api/backups'&&request.method==='POST'){
     await rateLimit(env,user,'backup',6,3600);await readBody(request,32);response=json({date:await backup(env,user,requestId)},201);
    }else if(/^\/api\/backups\/\d{4}-\d{2}-\d{2}$/.test(path)&&request.method==='GET'){
     const date=path.split('/').pop(),object=await env.BUCKET.get(`backups/${user.actor}/${date}.json.enc`);
     if(!object)throw new HttpError(404,'Backup not found.');
     await audit(env,user,'backup.download','success',requestId);
     response=new Response(object.body,{headers:{'content-type':'application/octet-stream','content-disposition':`attachment; filename="auronet2-${date}.json.enc"`}});
    }else if(/^\/api\/backups\/\d{4}-\d{2}-\d{2}\/restore$/.test(path)&&request.method==='POST'){
     await rateLimit(env,user,'restore',3,3600);const {confirm}=await readBody(request,64);if(confirm!==true)throw new HttpError(400,'Restore confirmation is required.');
     const date=path.split('/')[3],object=await env.BUCKET.get(`backups/${user.actor}/${date}.json.enc`);if(!object)throw new HttpError(404,'Backup not found.');
     const saved=await decrypt(env,await object.text(),`backup:${user.id}:${date}`);
     if(saved.format!=='auronet2-backup-v1'||!Array.isArray(saved.drafts)||saved.drafts.length>100)throw new HttpError(400,'Invalid backup.');
     const current=await listDrafts(env,user);if(current.length+saved.drafts.length>100)throw new HttpError(409,'Restoring would exceed the account draft limit.');
     const operations=[];const now=Date.now();
     for(const old of saved.drafts){const data=validateDraft(Object.fromEntries(['title','body','type','visibility','group'].map(k=>[k,old[k]])),(await availableGroups(env,privateData)).filter(g=>user.role==='Admin'||user.groupIds.includes(g.value))),id=crypto.randomUUID();
      operations.push(env.DB.prepare('INSERT INTO auronet_drafts (id,owner_id,ciphertext,version,created_at,updated_at) VALUES (?,?,?,1,?,?)').bind(id,user.id,await encrypt(env,data,`draft:${user.id}:${id}`),now,now));}
     if(operations.length)await env.DB.batch(operations);
     await audit(env,user,'backup.restore','success',requestId);response=json({restored:operations.length});
    }else if(path==='/api/security'&&request.method==='GET'){
     const {results}=await env.DB.prepare('SELECT action,result,created_at FROM auronet_audit WHERE actor=? ORDER BY created_at DESC LIMIT 10').bind(user.actor).all();
     response=json({mode:env.RESIDENT_ACCESS==='enabled'?'members':'owner-only',draftStorage:'AES-256-GCM',uploads:'approved-member-photos',backups:await listBackups(env,user),recentActivity:results});
    }else throw new HttpError(404,'Not found.');
   }else{
    if(!['GET','HEAD'].includes(request.method))throw new HttpError(405,'Method not allowed.');
    // The old Directory landing opens the shared search. Specific listings and filtered views keep their URLs.
    if(/^\/directory\/userlist\/?$/.test(path)||/^\/directory\/?$/.test(path)&&!url.search)
     response=new Response(null,{status:302,headers:{Location:'/?search=1'}});
    else if(path.startsWith('/news-media/'))response=await externalNews.media(env,path);
    else if(path.startsWith('/profile-media/'))response=await profileService.media(env,path);
    else if(path.startsWith('/directory-media/')||path.startsWith('/directory-unit-media/')||path.startsWith('/directory-source-media/'))response=await memberDirectory.media(env,user,path);
    else if(/^\/carousel-media\/[a-f0-9-]{36}\.jpg$/.test(path))response=await carouselService.media(env,path.split('/').pop().slice(0,-4),user);
    else if(/^\/carousel-admin-media\/[a-f0-9-]{36}\.jpg$/.test(path))response=await carouselService.adminMedia(env,path.split('/').pop().slice(0,-4));
    else if(path.startsWith('/group-media/'))response=await groupPhotoMedia(env,path);
    else if(path.startsWith('/post-media/'))response=await postPhotoMedia(env,user,path);
    else if(path.startsWith('/comment-media/'))response=await commentPhotoMedia(env,user,path);
    else if(path.startsWith('/news-comment-media/'))response=await externalNews.commentMedia(env,user,path,privateData);
    else if(path.startsWith('/guide-media/'))response=await localGuide.media(env,user,path);
    else if(path.startsWith('/market-media/'))response=await marketplaceService.media(env,user,path,{card:url.searchParams.get('size')==='card'});
    else if(/^\/event-media\/[a-f0-9]{64}\.jpg$/.test(path)){if(user.role!=='Admin'&&!(await eventRecords(env,privateData)).some(e=>e.status==='Published'&&e.image===path))throw new HttpError(404,'Not found.');const object=await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Not found.');response=new Response(object.body,{headers:{'content-type':'image/jpeg'}});}
    else{const target=routes[path]||(/^\/(events|posts|groups|news)\/[A-Za-z0-9_-]+(?:\/edit)?\/?$/.test(path)?'/index.html':path),asset=assets[target];if(!asset)throw new HttpError(404,'Not found.');
    let bytes=unb64(asset.body);
    if(asset.type.startsWith('text/html')){
     nonce=b64(crypto.getRandomValues(new Uint8Array(18)));
     let html=appShellHtml(decoder.decode(bytes),url);
     if(target==='/index.html')html=dailyQuoteHtml(html);
     if(target==='/index.html'&&directoryListing(url))html=directoryCardHtml(html);
     if(target==='/index.html'&&!user.isPublic){bootstrapped=true;const [session,posts]=await Promise.all([sessionInfo(env,user,url.origin),(/^\/(?:$|front(?:\/|$)|posts\/|aurosocial(?:\/|$)|social(?:\/|$)|blogs(?:\/|$)|good-news(?:\/|$))/.test(path)?records(env,'content').then(async items=>withPostActivity(env,await publicPosts(env,items.filter(p=>canReadContent(user,p)),user))):Promise.resolve(null))]);if(['Admin','Moderator','User'].includes(session.role)&&/^\/(?:front\/?)?$/.test(path)){html=html.replace(/(<(?:div|button)\b[^>]*(?:data-messaging-shortcuts|class="publish-button")[^>]*?) hidden(?=>)/g,'$1');}const state=JSON.stringify({session,...(posts?{posts}:{})}).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));html=html.replace('</head>','<script type="application/json" id="auronet-bootstrap">'+state+'</script></head>');}
     bytes=encoder.encode(html.replace(/<script\b/g,`<script nonce="${nonce}"`));
    }
    response=new Response(bytes,{headers:{'content-type':asset.type}});}
   }
   }
  }catch(error){
   const quota=!(error instanceof HttpError)&&String(error?.message).includes('draft_quota_exceeded');
   const status=quota?409:error instanceof HttpError?error.status:503;
   if(user&&!user.isPublic&&status>=400){try{await audit(env,user,'request.reject',String(status),requestId);}catch{}}
   if(status>=500)console.error(JSON.stringify({event:'auronet.security.failure',requestId,status}));
   // Signed-out links get the reconnect shell. Directory listing previews never contain personal data.
   const sharedNavigation=!publicAccess&&status===401&&error.code!=='SESSION_IDLE_TIMEOUT'&&['GET','HEAD'].includes(request.method)&&(directoryListing(url)||/^\/(?:posts|news)\/[a-f0-9-]{36}\/$/.test(url.pathname))&&assets['/session-resume.html'];
   const sharedChat=!publicAccess&&status===401&&error.code!=='SESSION_IDLE_TIMEOUT'&&['GET','HEAD'].includes(request.method)?await approvedChatCard(env,url,assets):null;
   if(sharedChat)response=new Response(sharedChat,{headers:{'content-type':'text/html; charset=utf-8'}});
   else if(sharedNavigation){
    const shell=unb64(assets['/session-resume.html'].body);
    const postMatch=/^\/posts\/([a-f0-9-]{36})\/$/.exec(url.pathname);
    const card=postMatch?await automaticPostCard(env,postMatch[1]).catch(()=>null):null;
    response=new Response(directoryListing(url)?directoryCardHtml(decoder.decode(shell)):card?postCardHtml(decoder.decode(shell),card):shell,{headers:{'content-type':'text/html; charset=utf-8'}});
   }
   else if(!publicAccess&&(status===401||status===403&&user?.isPublic)&&['GET','HEAD'].includes(request.method)&&!url.pathname.startsWith('/api/')&&!/\.[a-z0-9]+$/i.test(url.pathname))response=new Response(null,{status:302,headers:{Location:(user?.authenticated?'/account/?return_to=':'/sign-in/?return_to=')+encodeURIComponent(url.pathname+url.search)+(error.code==='SESSION_IDLE_TIMEOUT'?'&reason=idle':'')}});
   else response=json({error:quota?'The account draft limit has been reached.':error instanceof HttpError?error.message:'The request could not be completed safely.',requestId,...(error.code==='SESSION_IDLE_TIMEOUT'?{code:error.code}:{})},status,status===429?{'retry-after':'60'}:{});

  }
  for(const [key,value] of Object.entries(headers(nonce)))response.headers.set(key,value);
  if((url.pathname===directoryIcon||emailBrandAssets.has(url.pathname)||url.pathname==='/assets/pwa/icon-512.png'||url.pathname==='/share/ptdc-maze/banner-v1.jpg'||eventSharePage.test(url.pathname)&&url.pathname.endsWith('/poster.jpg')||postShareImage.test(url.pathname)||postBulletinImage.test(url.pathname)||postShareIllustration.test(url.pathname)||publicSharePreview.test(url.pathname)&&url.pathname.endsWith('/image.jpg'))&&response.status===200)response.headers.set('Cross-Origin-Resource-Policy','cross-origin');
  if(response.status===200&&['/sw.js','/social/sw.js','/aurosocial/sw.js'].includes(url.pathname))response.headers.set('Service-Worker-Allowed',url.pathname==='/social/sw.js'?'/social/':url.pathname==='/aurosocial/sw.js'?'/aurosocial/':'/');
  if(user?.nativeCookie)response.headers[url.pathname.startsWith('/api/profile/telegram/')?'append':'set']('Set-Cookie',user.nativeCookie);
  response.headers.set('X-Request-Id',requestId);
  if(request.method==='HEAD')return new Response(null,{status:response.status,headers:response.headers});
  // Bounded housekeeping is not on the request's critical path. No content is included in logs.
  // A session check can wake the outbox, but cannot choose recipients or create mail.
  if(request.method==='GET'&&(url.pathname==='/api/session'||bootstrapped)&&ctx?.waitUntil)ctx.waitUntil(Promise.all([notificationService.pump(env),pushService.pump(env)]).catch(()=>console.error(JSON.stringify({event:'auronet.mail.maintenance.failure',requestId}))));
  if(user&&!user.isPublic&&url.pathname==='/api/session'&&ctx?.waitUntil)ctx.waitUntil(env.DB.batch([
   env.DB.prepare('DELETE FROM auronet_rate_limits WHERE expires_at<?').bind(Math.floor(Date.now()/1000)-3600),
   env.DB.prepare('DELETE FROM auronet_audit WHERE created_at<?').bind(Date.now()-90*86400000),
   telegramReplies.cleanup(env),
   telegramRequests.cleanup(env),
   chatroom.cleanup(env),
   chatroom.cleanupPhotos(env)
  ]).catch(()=>console.error(JSON.stringify({event:'auronet.maintenance.failure',requestId}))));
  if(response.status<400&&env.__activityActions.length&&user&&!user.isPublic){const work=(async()=>{let path=url.pathname;try{const data=await response.clone().json();if(data.post?.id&&idPattern.test(data.post.id))path='/api/posts/'+data.post.id;else if(data.groupId&&idPattern.test(data.groupId))path='/api/community-groups/'+data.groupId;}catch{}return memberNotifications.activity(env,{id:requestId,user,actions:[...new Set(env.__activityActions)],path});})().catch(()=>console.error('Owner activity notification needs attention.'));if(ctx?.waitUntil)ctx.waitUntil(work);else await work;}
  return response;
 }};
}

const EVENT_CATEGORIES=['Events','Classes','Courses','Workshops','Cultural','Yoga Classes','Cinema'];
const CONTENT_TYPES=['Announcement','Report','Newsletter','Discussion','Question','Blog','General','Good news'];
const COPY_DEFAULTS={headline:'Our community,',accent:'reconnected.',tagline:'A place to share, discover, and return to the conversation.',quote:'In progress lies true joy.',quoteAuthor:'The Mother'};
function dailyQuoteHtml(html){
 const quote=quoteOfDay();
 const author=htmlText(quote.quoteAuthor),cite=quote.quoteSourceUrl?'<a href="'+htmlText(quote.quoteSourceUrl)+'" target="_blank" rel="noopener noreferrer" data-external title="'+htmlText(quote.quoteSourceTitle)+'">'+author+'</a>':author;
 return html.replace(/<blockquote\b[^>]*\bdata-daily-quote\b[^>]*>[\s\S]*?<\/blockquote>/,()=>'<blockquote data-daily-quote data-quote-date="'+htmlText(quote.quoteDate)+'"><span class="quote-mark" aria-hidden="true">“</span><p>'+htmlText(quote.quote)+'</p><cite>'+cite+'</cite></blockquote>');
}
function requireAdmin(user){if(user.role!=='Admin')throw new HttpError(403,'Administrator access is required.');}
function textField(value,max,required=false){if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)||required&&!value.trim())throw new HttpError(400,'Please check the required text fields.');return value.trim();}
function exactFields(data,keys){if(Object.keys(data).some(k=>!keys.includes(k)))throw new HttpError(400,'Unexpected fields.');}
function safeLink(value,schemes=['https:']){if(!value)return '';let u;try{u=new URL(value);}catch{throw new HttpError(400,'A valid link is required.');}if(!schemes.includes(u.protocol)||u.username||u.password)throw new HttpError(400,'This link is not allowed.');return u.href;}
function recordId(value){if(!/^[A-Za-z0-9_-]{1,64}$/.test(value))throw new HttpError(404,'Not found.');return value;}
function publicMember(row){return {id:row.id,email:row.email,name:row.name,role:row.is_moderator?'Moderator':row.role,status:row.status,groups:JSON.parse(row.groups_json),version:row.version,owner:row.id==='owner',loginReady:!!row.provider_user_id,community:row.community||'',country:row.country||'',communityStatus:row.community_status||''};}
async function allMembers(env){const {results}=await env.DB.prepare('SELECT * FROM auronet_members ORDER BY created_at,id').all();return results.map(publicMember);}
async function records(env,kind){const {results}=await env.DB.prepare('SELECT id,payload,version,updated_at FROM auronet_records WHERE kind=? ORDER BY updated_at DESC LIMIT 1000').bind(kind).all();return Promise.all(results.map(async r=>({...await decrypt(env,r.payload,`record:${kind}:${r.id}`),id:r.id,version:r.version,updatedAt:r.updated_at})));}
async function ownedRecords(env,user,kind){
 const {results}=await env.DB.prepare('SELECT id,payload,version,updated_at,updated_by FROM auronet_records WHERE kind=? ORDER BY updated_at DESC LIMIT 1000').bind(kind).all();
 const decoded=await Promise.all(results.map(async r=>({...await decrypt(env,r.payload,`record:${kind}:${r.id}`),id:r.id,version:r.version,updatedAt:r.updated_at,initialAuthor:r.version===1&&r.updated_by===user.id})));
 return decoded.filter(r=>r.ownerId===user.id||kind==='content'&&!r.ownerId&&r.initialAuthor).map(({initialAuthor,...record})=>record);
}
async function groupRecords(env){const {results}=await env.DB.prepare('SELECT * FROM auronet_groups ORDER BY created_at DESC LIMIT 100').all();return Promise.all(results.map(async row=>({...row,...await decrypt(env,row.payload,'group:'+row.id)})));}
async function availableGroups(env,privateData){return [...(privateData.groups||[]),...(await groupRecords(env)).map(g=>({value:g.id,name:g.name,links:[{label:'Article',url:'/compose/?type=Article&group='+g.id+'&visibility=Private'},{label:'Blog',url:'/compose/?type=Blog&group='+g.id+'&visibility=Private'}]}))];}
function publicGroup(group,user,detail=false){const canManage=user.role==='Admin'||group.owner_actor===user.actor,joined=user.groupIds.includes(group.id),documents=group.documents||[];return {id:group.id,name:group.name,description:group.description,image:group.image||'',author:group.author,version:group.version,createdAt:group.created_at,canManage,joined,...(canManage||joined?{documentCount:documents.length,...(detail?{documents}:{})}:{})};}
function validateGroupDocuments(value){
 if(!Array.isArray(value)||value.length>50)throw new HttpError(400,'Add up to 50 documents to this group.');
 let size=0;const documents=value.map(item=>{if(!item||typeof item!=='object'||Array.isArray(item))throw new HttpError(400,'Check the document details.');exactFields(item,['title','url','text']);const title=textField(item.title,180,true),url=safeLink(textField(item.url||'',2000)),text=textField(item.text||'',12000);size+=title.length+url.length+text.length;return {title,url,text};});
 if(size>120000)throw new HttpError(400,'The document list is too long. Please use links for longer documents.');return documents;
}
async function groupPhotoMedia(env,path){if(!/^\/group-media\/[a-f0-9]{64}\.jpg$/.test(path)||!(await groupRecords(env)).some(group=>group.image===path))throw new HttpError(404,'Group photo not found.');const object=await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Group photo not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg'}});}
async function communityGroupsApi(request,env,user,path,requestId){
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 if(path==='/api/community-groups/photo'&&request.method==='POST'){
  requireAdmin(user);await rateLimit(env,user,'group-photo',20,3600);const form=await carouselService.readForm(request),file=form.get('photo');if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1||!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function')throw new HttpError(400,'Choose one group profile photo.');
  const bytes=carouselService.cleanJpeg(new Uint8Array(await file.arrayBuffer())),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key='group-media/'+hash+'.jpg';await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});return json({image:'/'+key},201);
 }
 if(path==='/api/community-groups'&&request.method==='GET')return json({groups:(await groupRecords(env)).map(g=>publicGroup(g,user))});
 const creating=path==='/api/community-groups'&&request.method==='POST',match=path.match(/^\/api\/community-groups\/([a-f0-9-]{36})$/);
 if(match&&request.method==='GET'){const group=(await groupRecords(env)).find(g=>g.id===match[1]);if(!group)throw new HttpError(404,'Group not found.');return json({group:publicGroup(group,user,true)});}
 if(!creating&&(!match||request.method!=='PUT'))throw new HttpError(404,'Group action not found.');
 if(creating)requireAdmin(user);
 const id=creating?crypto.randomUUID():recordId(match[1]),old=creating?null:await env.DB.prepare('SELECT * FROM auronet_groups WHERE id=?').bind(id).first();
 if(!creating&&(!old||old.owner_actor!==user.actor&&user.role!=='Admin'))throw new HttpError(404,'Group not found.');
 const input=await readBody(request,500000);exactFields(input,['name','description','version','image','documents']);const name=textField(input.name,100,true),description=textField(input.description||'',3000),now=Date.now();
 if(!creating&&(!Number.isSafeInteger(input.version)||input.version!==old.version))throw new HttpError(409,'This group changed. Reload before saving.');
 const prior=old?await decrypt(env,old.payload,'group:'+id):{},image=input.image===undefined?(prior.image||''):textField(input.image,120),documents=input.documents===undefined?(prior.documents||[]):validateGroupDocuments(input.documents);
 if(image&&(!/^\/group-media\/[a-f0-9]{64}\.jpg$/.test(image)||!await env.BUCKET.head(image.slice(1))))throw new HttpError(400,'Upload a valid group profile photo.');
 const data={name,description,image,documents,author:creating?user.name:prior.author,...(prior.documentImports?{documentImports:prior.documentImports}:{})},nameKey=await digest(env,'group-name:'+name.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')),payload=await encrypt(env,data,'group:'+id);let result;
 try{if(creating){await rateLimit(env,user,'group-create-day',5,86400);result=await env.DB.prepare('INSERT INTO auronet_groups (id,owner_member_id,owner_actor,name_key,payload,version,created_at,updated_at) SELECT ?,?,?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_groups)<100').bind(id,user.memberId,user.actor,nameKey,payload,now,now).run();}
 else result=await env.DB.prepare('UPDATE auronet_groups SET name_key=?,payload=?,version=version+1,updated_at=? WHERE id=? AND version=?').bind(nameKey,payload,now,id,input.version).run();}
 catch(error){if(String(error.message).includes('UNIQUE constraint'))throw new HttpError(409,'A group with this name already exists.');if(String(error.message).includes('group_membership_limit'))throw new HttpError(409,'Your account has reached its group limit. Ask an admin to review your groups.');throw error;}
 if(!result.meta.changes)throw new HttpError(409,'This group changed or the group limit was reached.');if(creating)user.groupIds.push(id);
 await audit(env,user,creating?'group.create':'group.update','success',requestId);let backupSaved=true;try{await managementBackup(env,user);}catch{backupSaved=false;}
 const row=await env.DB.prepare('SELECT * FROM auronet_groups WHERE id=?').bind(id).first();return json({group:publicGroup({...row,...data},user,true),backupSaved},creating?201:200);
}
async function eventUpdatedAt(env,privateData){const row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind('news-notes-sync').first();const checked=row?JSON.parse(row.value).checkedAt:privateData.eventsSeed?.newsNotesIssue?.checkedAt;if(checked&&Number.isFinite(Date.parse(checked)))return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(checked));return privateData.eventsSeed?.updatedAt||new Date().toISOString().slice(0,10);}
function seedEventAddedAt(event,privateData){const seed=privateData.eventsSeed||{},stamp=event.id.startsWith('NN-')?seed.newsNotesIssue?.checkedAt:seed.updatedAt+'T00:00:00Z';return Date.parse(stamp)||0;}
// A post moved to Events remains one versioned record. Expose only calendar
// fields here, never the post's documents, editorial metadata or discussion.
function calendarEntry(post){
 if(post?.visibility!=='Public'||post.type!=='Event'||!post.event)return null;
 const {id,version,updatedAt,title,body,status,ownerId,event}=post;
 return {...event,id,version,updatedAt,title,description:body,status,ownerId,postId:id};
}
async function eventPost(env,id){
 const row=await env.DB.prepare("SELECT payload,version,updated_at FROM auronet_records WHERE id=? AND kind='content'").bind(id).first();
 if(!row)return null;
 const post=await decrypt(env,row.payload,'record:content:'+id);
 return calendarEntry(post)?{...post,id,version:row.version,updatedAt:row.updated_at}:null;
}
async function eventRecords(env,privateData){
 const [events,posts]=await Promise.all([records(env,'event'),records(env,'content')]);
 const saved=events.concat(posts.map(calendarEntry).filter(Boolean)),ids=new Set(saved.map(r=>r.id));return [...(privateData.eventsSeed?.events||[]).filter(r=>!ids.has(r.id)).map(e=>({...e,addedAt:seedEventAddedAt(e,privateData),publishedAt:seedEventAddedAt(e,privateData)})),...saved.map(e=>({...e,addedAt:e.addedAt||e.updatedAt,publishedAt:e.publishedAt||e.addedAt||e.updatedAt}))];}
function canManageEvent(event,user){return user.role==='Admin'||!!user.id&&event.ownerId===user.id;}
function publicEvent(event,user){const {ownerId,...result}=event;return {...result,canEdit:canManageEvent(event,user)};}
async function memberEventsApi(request,env,user,privateData,path,requestId){
 if(user.isPublic)throw new HttpError(403,'Sign in with an approved account to manage events.');
 const all=await eventRecords(env,privateData);
 if(path==='/api/events/mine'&&request.method==='GET')return json({events:all.filter(e=>canManageEvent(e,user)).map(e=>publicEvent(e,user))});
 const match=path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,64})(\/delete)?$/),creating=path==='/api/events'&&request.method==='POST';
 if(!creating&&(!match||!['POST','PUT'].includes(request.method)||!!match[2]!== (request.method==='POST')))throw new HttpError(404,'Not found.');
 const prior=creating?null:all.find(e=>e.id===match[1]);if(!creating&&(!prior||!canManageEvent(prior,user)))throw new HttpError(403,'You can only change your own events.');
 const input=await readBody(request),id=creating?crypto.randomUUID():prior.id;let data;
 if(creating)await rateLimit(env,user,'event-create',10,3600);
 if(match?.[2]){exactFields(input,['version','confirm']);if(input.confirm!==true)throw new HttpError(400,'Please confirm removing this event.');data={...prior,status:'Archived'};delete data.id;delete data.version;delete data.updatedAt;}
 else{data={...validateEvent(input),...(creating?{ownerId:user.id}:prior.ownerId?{ownerId:prior.ownerId}:{})};if(user.role!=='Admin'&&data.sourceUrl!==(prior?.sourceUrl||''))throw new HttpError(400,'Source attribution is managed by administrators.');if(prior&&!prior.version){data.addedAt=prior.addedAt;data.publishedAt=prior.publishedAt;}}
 const version=creating?0:input.version;if(!creating&&version!==(prior.version||0))throw new HttpError(409,'This event changed. Reload it before saving.');
 const saved=await saveRecord(env,user,'event',id,data,version);await audit(env,user,match?.[2]?'event.remove':creating?'event.create':'event.update','success',requestId);
 if(saved.status==='Published'&&prior?.status!=='Published')try{await memberNotifications.emit(env,{id:'event:'+saved.id,event:'events',title:saved.title,path:'/events/'+saved.id+'/',sourceId:saved.id});}catch{console.error('Event notification queue needs attention.');}
 try{await managementBackup(env,user);}catch{await audit(env,user,'management.backup','failed',requestId);}
 return json({record:publicEvent(saved,user)},creating?201:200);
}
async function siteCopy(env){const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind('site-copy','copy').first();return row?{...await decrypt(env,row.payload,'record:copy:site-copy'),version:row.version}:{...COPY_DEFAULTS,version:0};}
const bannerRecord='news-banner',bannerLimit=20;
const bannerEligible=p=>p.visibility==='Public'&&p.status==='Published';
async function bannerSelection(env,includeExpired=false){
 const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind(bannerRecord,'copy').first();
 if(!row)return {storyIds:null,expiresOn:{},version:0};
 const data=await decrypt(env,row.payload,'record:copy:'+bannerRecord);
 const expiresOn=data.expiresOn||{},storyIds=includeExpired?data.storyIds:data.storyIds.filter(id=>!expiresOn[id]||Date.parse(expiresOn[id]+'T00:00:00+05:30')>Date.now());return {storyIds,expiresOn,version:row.version};
}
function defaultBannerIds(posts){
 const priority={Urgent:0,'Top story':1};
 return posts.filter(p=>Object.hasOwn(priority,p.priority)).sort((a,b)=>priority[a.priority]-priority[b.priority]||b.updatedAt-a.updatedAt).slice(0,10).map(p=>p.id);
}
async function adminBanner(request,env,user,requestId){
 if(!['GET','PUT'].includes(request.method))throw new HttpError(405,'Method not allowed.');
 const [selection,posts]=await Promise.all([bannerSelection(env,true),records(env,'content').then(items=>items.filter(bannerEligible))]);
 const available=new Set(posts.map(p=>p.id));
 if(request.method==='GET'){
  const selectedIds=(selection.storyIds??defaultBannerIds(posts)).filter(id=>available.has(id));
  return json({selectedIds,expiresOn:selection.expiresOn,version:selection.version,limit:bannerLimit,stories:posts.map(({id,title,type,updatedAt})=>({id,title,type,updatedAt}))});
 }
 const input=await readBody(request,8000);exactFields(input,['storyIds','expiresOn','version']);
 if(!Array.isArray(input.storyIds)||input.storyIds.length>bannerLimit)throw new HttpError(400,'Choose up to '+bannerLimit+' stories.');
 if(input.storyIds.some(id=>typeof id!=='string'||!available.has(id))||new Set(input.storyIds).size!==input.storyIds.length)throw new HttpError(400,'Choose distinct published community stories. Reload if a story changed.');
 if(input.version!==selection.version)throw new HttpError(409,'The banner changed elsewhere. Reload before saving.');
 const supplied=input.expiresOn;if(supplied!==undefined&&(!supplied||typeof supplied!=='object'||Array.isArray(supplied)||Object.keys(supplied).some(id=>!input.storyIds.includes(id))))throw new HttpError(400,'Set removal dates only for selected banner stories.');
 const dates=supplied??selection.expiresOn,expiresOn={};for(const id of input.storyIds){const date=dates[id];if(date===undefined||date==='')continue;if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new HttpError(400,'Choose a valid banner removal date.');expiresOn[id]=date;}
 const saved=await saveRecord(env,user,'copy',bannerRecord,{storyIds:input.storyIds,expiresOn},input.version);
 await audit(env,user,'banner.update','success',requestId);
 return json({storyIds:saved.storyIds,expiresOn:saved.expiresOn,version:saved.version});
}
function canReadContent(user,record){return record.status==='Published'&&(record.visibility==='Public'||user.role==='Admin'||user.id&&record.ownerId===user.id||user.groupIds.includes(record.group));}
function canManagePost(record,user){return !user.isPublic&&(user.role==='Admin'||!!user.id&&record.ownerId===user.id);}
function publicPost(record,user){const {ownerId,bulkImportHash,document,...post}=record;return {...post,...(!user.isPublic&&document?{document}:{}),canContactAuthor:!user.isPublic&&!!ownerId&&ownerId!==user.id&&!record.source&&!record.sourceId&&!record.emailStory,isAuthor:!!user.id&&ownerId===user.id,canEdit:canManagePost(record,user)};}
async function publicPosts(env,records,user){
 const owners=[...new Set(records.map(post=>post.ownerId).filter(Boolean))],actors=new Map(await Promise.all(owners.map(async id=>[id,await digest(env,id)]))),avatars=await profileService.readMany(env,[...actors.values()]);
 const sources=records.some(record=>record.sourceId)?await sourceNewsService.resolve(env):new Map();
 return records.map(record=>{const source=sources.get(record.sourceId)||record.source;return {...publicPost(record,user),...(source?{author:source.name,source,authorAvatar:source.image?{kind:'upload',src:source.image}:{kind:'initial'}}:{authorAvatar:avatars.get(actors.get(record.ownerId))||{kind:'initial'}})};});
}
async function publicPostWithAvatar(env,record,user){return (await publicPosts(env,[record],user))[0];}
function postImages(post){return Array.isArray(post.images)?post.images:post.image?[post.image]:[];}
async function readSharePreviewImage(env,key){
 const file=await env.BUCKET.get(key);
 if(!file||file.size>300000)return null;
 const bytes=new Uint8Array(await new Response(file.body).arrayBuffer());
 try{return carouselService.cleanJpeg(bytes);}catch{return null;}
}
async function sharePreviewSource(env,kind,id){
 if(kind==='topic')return chatroom.shareSource(env,id);
 if(kind==='listing')return marketplaceService.shareSource(env,id,readSharePreviewImage);
 if(kind!=='post'||!idPattern.test(id??''))return null;
 const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first();
 if(!row)return null;
 const post=await decrypt(env,row.payload,'record:content:'+id);
 if(!post.ownerId||post.status!=='Published'||post.visibility!=='Public'||!post.title?.trim())return null;
 const path='/posts/'+id+'/',imageUrl=postImages(post).find(image=>typeof image==='string'&&/^\/post-media\/[a-f0-9]{64}\.jpg$/.test(image));
 return {title:post.title,ownerId:post.ownerId,version:String(row.version),path,...(imageUrl?{imageUrl,image:()=>readSharePreviewImage(env,imageUrl.slice(1))}:{})};
}
// Only published community-wide records contribute to signed-out post previews.
const postcardOrigin='https://www.auronet2.com',postcardDefault=postcardOrigin+'/assets/pwa/icon-512.png';
async function eventAnnouncement(env,privateData,assets,id,token){
 const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind(id,'event').first();
 const event=row?await decrypt(env,row.payload,'record:event:'+id):privateData.eventsSeed?.events?.find(item=>item.id===id)||calendarEntry(await eventPost(env,id));
 const title=typeof event?.title==='string'?event.title.replace(/\s+/gu,' ').trim().slice(0,180):'';
 if(event?.status!=='Published'||!title)return null;
 const base=postcardOrigin+'/share/event/'+id+'/'+token+'/',version=row?.version||event.version||1;
 const source=typeof event.image==='string'?event.image:'';
 let imageUrl=postcardDefault,posterKey=null,imageType='image/png';
 if(/^\/event-media\/[a-f0-9]{64}\.jpg$/.test(source)&&env.BUCKET){
  const image=await env.BUCKET.head(source.slice(1));
  if(image?.size>=20&&image.size<=1572864){posterKey=source.slice(1);imageUrl=base+'poster.jpg?v='+version;imageType='image/jpeg';}
 }else if(/^\/assets\/[A-Za-z0-9._-]+$/.test(source)&&/^image\/(?:jpeg|png|webp)$/.test(assets[source]?.type||'')){
  const poster=assets[source];imageUrl=base+'poster.jpg?v='+version;imageType=poster.type;
  return {title,url:base+'?v='+version,imageUrl,imageType,assetPoster:poster,detail:'/events/'+id+'/'};
 }else if(source.startsWith('https://')){
  const remote=new URL(source);
  if(remote.origin==='https://aiis.auroville.org.in'&&!remote.username&&!remote.password){imageUrl=remote.href;imageType='';}
 }
 return {title,url:base+'?v='+version,imageUrl,imageType,posterKey,detail:'/events/'+id+'/'};
}
function eventAnnouncementHtml(card){
 const title=htmlText(card.title),headline='Event announcement: '+title,url=htmlText(card.url),image=htmlText(card.imageUrl),detail=htmlText(card.detail);
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+headline+'</title><meta property="og:type" content="website"><meta property="og:site_name" content="AuroNet2"><meta property="og:title" content="'+headline+'"><meta property="og:description" content="Event announcement on AuroNet2"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+image+'"><meta property="og:image:alt" content="'+title+'">'+(card.imageType?'<meta property="og:image:type" content="'+card.imageType+'">':'')+'<meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/share/ptdc-maze/preview.css"></head><body><main><img'+(card.imageUrl===postcardDefault?' class="post-preview-site-logo"':'')+' src="'+image+'" alt="'+title+'"><p>Event announcement</p><h1>'+title+'</h1><p><a href="'+detail+'">Open event on AuroNet2</a></p></main></body></html>';
}
async function automaticPostSource(env,id){
 if(!idPattern.test(id||''))return null;
 const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first();
 if(!row)return null;
 const post=await decrypt(env,row.payload,'record:content:'+id);
 const title=typeof post.title==='string'?post.title.replace(/\s+/gu,' ').trim().slice(0,180):'';
 if(post.status!=='Published'||post.visibility!=='Public'||post.group||!title)return null;
 const candidates=postImages(post).filter(src=>typeof src==='string'&&/^\/post-media\/[a-f0-9]{64}\.jpg$/.test(src)).slice(0,10).map(src=>src.slice(1));
 const source=post.sourceId?(await sourceNewsService.resolve(env)).get(post.sourceId):post.source;
 const council=/^(?:auroville council|avc)$/i.test(String(source?.name||'').normalize('NFKC').trim());
 return {title,version:Number(row.version)||1,candidates:council?[]:candidates,newsBulletin:['News','Announcement'].includes(post.type)};
}
async function firstPostcardImage(env,candidates){
 for(const key of candidates){
  const image=await env.BUCKET.head(key);
  if(image?.size>=20&&image.size<=1572864)return key;
 }
 return null;
}
async function automaticPostCard(env,id,{legacy=false}={}){
 const post=await automaticPostSource(env,id);
 if(!post)return null;
 const key=post.newsBulletin?null:await firstPostcardImage(env,post.candidates).catch(()=>null),version=post.version;
 const url=postcardOrigin+(legacy?'/posts/'+id+'/?card=1&v=':'/share/post/'+id+'/?v=')+version+(post.newsBulletin?'&bulletin=1':'');
 const imageUrl=post.newsBulletin?postcardOrigin+'/share/news-bulletin/'+id+'.png?v='+version+'&layout=1':key?postcardOrigin+'/share/post-image/'+id+'.jpg?v='+version:postcardDefault;
 return {title:post.title,url,imageUrl,hasPostImage:!!key,...(post.newsBulletin?{newsBulletin:true}:{})};
}
function postCardMetadata(card){
 const title=htmlText(card.title),url=htmlText(card.url),image=htmlText(card.imageUrl),siteName=card.newsBulletin?'Auronet2 News Bulletin':'AuroNet2';
 return '<meta property="og:type" content="article"><meta property="og:site_name" content="'+siteName+'"><meta property="og:title" content="'+title+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+image+'"><meta property="og:image:secure_url" content="'+image+'"><meta property="og:image:type" content="'+(card.newsBulletin||card.imageUrl===postcardDefault?'image/png':'image/jpeg')+'">'+(card.newsBulletin?'<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">':card.hasPostImage?'':'<meta property="og:image:width" content="512"><meta property="og:image:height" content="512">')+'<meta name="twitter:card" content="summary_large_image">';
}
function postCardHtml(shell,card){
 return shell.replace(/<meta property="og:(?:title|image(?::type|:width|:height)?)" content="[^"]*">/g,'').replace('</head>',()=>postCardMetadata(card)+'</head>');
}
function postCardPage(id,card){
 const title=htmlText(card.title),image=htmlText(card.newsBulletin?card.imageUrl.slice(postcardOrigin.length):card.imageUrl),url=htmlText(card.url);
 const shareText=encodeURIComponent(card.url),whatsappApp='whatsapp://send?text='+shareText,whatsappWeb='https://wa.me/?text='+shareText;
 const telegramApp='tg://msg_url?url='+shareText,telegramPage='https://t.me/share/url?url='+shareText;
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+title+' | AuroNet2</title>'+postCardMetadata(card)+'<link rel="stylesheet" href="/share/ptdc-maze/preview.css"><link rel="stylesheet" href="/button-feedback.css"><script src="/button-feedback.js" defer></script></head><body><main><img'+(card.imageUrl===postcardDefault?' class="post-preview-site-logo"':'')+' src="'+image+'" alt="'+(card.imageUrl===postcardDefault?'Auronet2':'')+'"><div class="invite"><p class="'+(card.newsBulletin?'news-bulletin-label':'label')+'">'+(card.newsBulletin?'Auronet2 News Bulletin':'AuroNet2')+'</p><h1>'+title+'</h1><p class="subtitle">Sign in to read the full post.</p><div class="post-preview-links"><a href="/posts/'+id+'/">Open post on AuroNet2</a><a class="post-preview-whatsapp" data-button-handoff="Opening WhatsApp…" href="'+htmlText(whatsappApp)+'">Open WhatsApp app</a><a class="post-preview-whatsapp-web" data-button-handoff="Opening WhatsApp in browser…" href="'+htmlText(whatsappWeb)+'" target="_blank" rel="noopener noreferrer">Use WhatsApp Web</a><a class="post-preview-telegram" data-button-handoff="Opening Telegram…" href="'+htmlText(telegramApp)+'">Open Telegram app</a><a class="post-preview-telegram" data-button-handoff="Opening Telegram share page…" href="'+htmlText(telegramPage)+'" target="_blank" rel="noopener noreferrer">Telegram share page</a></div><label class="post-preview-copy">Or copy the link<input type="url" readonly value="'+url+'"></label></div></main></body></html>';
}
async function automaticNewsBulletinImage(env,id,method){
 const post=await automaticPostSource(env,id);if(!post?.newsBulletin)throw new HttpError(404,'Bulletin image not found.');
 const headers={'content-type':'image/png'},key='news-bulletin/v1/'+id+'/'+post.version+'.png',cached=await env.BUCKET.get(key);
 if(cached)return new Response(method==='HEAD'?null:cached.body,{headers});
 if(method==='HEAD')return new Response(null,{headers});
 let task=newsBulletinTasks.get(key);if(!task){task=newsBulletinCards.render(post.title).then(async bytes=>{await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/png'}});return bytes;}).finally(()=>newsBulletinTasks.delete(key));newsBulletinTasks.set(key,task);}
 return new Response(await task,{headers});
}
async function automaticPostImage(env,id,method){
 const notFound=()=>new HttpError(404,'Image not found.');
 const post=await automaticPostSource(env,id);
 if(!post)throw notFound();
 const key=await firstPostcardImage(env,post.candidates),image=key&&await env.BUCKET.get(key);
 if(!image||image.size<20||image.size>1572864)throw notFound();
 let jpeg;
 try{jpeg=carouselService.cleanJpeg(new Uint8Array(await new Response(image.body).arrayBuffer()));}catch{throw notFound();}
 return new Response(method==='HEAD'?null:jpeg,{headers:{'content-type':'image/jpeg','content-length':String(jpeg.byteLength)}});
}
function validatePostMedia(input){
 const supplied=input.images===undefined?(input.image?[input.image]:[]):input.images;
 if(!Array.isArray(supplied)||supplied.length>10||supplied.some(image=>typeof image!=='string'||!/^\/post-media\/[a-f0-9]{64}\.jpg$/.test(image)))throw new HttpError(400,'Choose up to 10 uploaded post images.');
 const images=[...new Set(supplied)],video=safeLink(textField(input.video||'',2000)),link=safeLink(textField(input.link||'',2000));
 return {...(images.length?{image:images[0],images}:{}),...(video?{video}:{}),...(link?{link}:{})};
}
async function postPhotoUpload(request,env,user,requestId){
 if(user.isPublic)throw new HttpError(403,'An approved account is required.');
 await rateLimit(env,user,'post-photo-hour',60,3600);await rateLimit(env,{id:'post-photos'},'post-photo-day',300,86400);
 const form=await carouselService.readForm(request),file=form.get('photo');if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1||!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function')throw new HttpError(400,'Choose one JPEG photo.');
 const bytes=carouselService.cleanJpeg(new Uint8Array(await file.arrayBuffer())),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key='post-media/'+hash+'.jpg';
 await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});await audit(env,user,'post.photo.upload','success',requestId);return json({image:'/'+key},201);
}
async function postPhotoMedia(env,user,path){
 if(!/^\/post-media\/[a-f0-9]{64}\.jpg$/.test(path))throw new HttpError(404,'Image not found.');
 const visible=(await records(env,'content')).some(p=>postImages(p).includes(path)&&canReadContent(user,p))||!user.isPublic&&(await sourceNewsService.list(env)).some(source=>source.image===path);
 if(!visible&&!await emailStories.canReadImage(env,user,path)&&(user.isPublic||!(await listDrafts(env,user)).some(d=>postImages(d).includes(path))))throw new HttpError(404,'Image not found.');
 const object=await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Image not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg'}});
}
async function memberPostApi(request,env,user,path,requestId,ctx){
 const match=path.match(/^\/api\/content\/([a-f0-9-]{36})(\/delete)?$/);recordId(match[1]);
 if(request.method!==(match[2]?'POST':'PUT'))throw new HttpError(405,'Method not allowed.');
 const row=await env.DB.prepare('SELECT payload,version FROM auronet_records WHERE id=? AND kind=?').bind(match[1],'content').first(),old=row?await decrypt(env,row.payload,'record:content:'+match[1]):null;
 if(!old||!canManagePost(old,user)||old.status!=='Published')throw new HttpError(404,'Post not found.');
 const {input,file}=match[2]?{input:await readBody(request),file:null}:await postDocuments.submission(request);exactFields(input,match[2]?['version','confirm']:['version','title','body','image','images','video','link','important','type','event','sourceId','removeDocument',...(old.emailStory?['summary','attribution','storyDate','imageAlt','imageCredit','linkLabel']:[])]);
 if(!Number.isSafeInteger(input.version)||input.version!==row.version)throw new HttpError(409,'This post changed. Reload before saving.');
 let data;if(match[2]){if(input.confirm!==true)throw new HttpError(400,'Confirm deleting this post.');data={...old,status:'Archived'};}
 else{const media=Object.fromEntries(['image','images','video','link'].map(k=>[k,input[k]===undefined?old[k]:input[k]]));if(input.images===undefined&&input.image!==undefined&&input.image!==(old.image||''))media.images=undefined;data={...old,title:textField(input.title,180,true),body:textField(input.body,20000,true)};for(const k of ['image','images','video','link'])delete data[k];Object.assign(data,validatePostMedia(media));if(input.important!==undefined){requireAdmin(user);if(typeof input.important!=='boolean')throw new HttpError(400,'Check the important-message option.');if(input.important&&old.visibility!=='Public')throw new HttpError(400,'Only public messages can be placed in the bulletin.');data.priority=input.important?'Top story':'Normal';}}
 if(!match[2]){
  if(old.emailStory){
   const {editorNote,...presentation}=emailStories.presentation({...old,...input});Object.assign(data,presentation);data.summary=textField(input.summary??old.summary??'',4000,true);data.imageAlt=textField(input.imageAlt??old.imageAlt??'',300);data.imageCredit=textField(input.imageCredit??old.imageCredit??'',300);if(data.image&&(!data.imageAlt||!data.imageCredit))throw new HttpError(400,'Add an image description and credit.');
   let body=data.body;for(const label of new Set([old.attribution,data.attribution].filter(Boolean))){const suffix='\n\nSource: '+label;if(body.endsWith(suffix))body=body.slice(0,-suffix.length);}data.body=textField(body+'\n\nSource: '+data.attribution,20000,true);
  }
  if(input.type!==undefined){
   if(!['General','Discussion','Question','Announcement','Report','Newsletter','Good news','Blog','News','Event'].includes(input.type))throw new HttpError(400,'Choose a valid section for this post.');
   if(input.type==='News'){requireAdmin(user);if(old.visibility!=='Public')throw new HttpError(400,'Only public posts can appear in News.');}
   data.type=input.type;
  }
  if(data.type==='Event'){
   if(old.visibility!=='Public')throw new HttpError(400,'Private posts cannot appear on the public calendar.');
   if(data.body.length>10000)throw new HttpError(400,'Shorten the event description to 10,000 characters.');
   const schedule=input.event;
   if(!schedule||typeof schedule!=='object'||Array.isArray(schedule))throw new HttpError(400,'Add the event start date and time.');
   exactFields(schedule,['startsAt','endsAt','category','location','phone','email']);
   if(!schedule.startsAt)throw new HttpError(400,'Add the event start date and time.');
   const prior=old.event;
   const details=validateEvent({title:data.title,description:data.body,status:'Published',repeated:prior?.repeated||false,recurrence:prior?.recurrence||'None',schedule:prior?.schedule||'',links:prior?.links||[],image:prior?.image||'',sourceUrl:prior?.sourceUrl||'',...schedule});
   if(old.type!=='Event')await rateLimit(env,user,'event-create',10,3600);
   data.event=calendarDetails(details,prior);
  }else delete data.event;
  if(input.sourceId!==undefined)requireAdmin(user);
  if(input.sourceId!==undefined||data.type==='News'&&input.type!==undefined){
   const source=await sourceNewsService.get(env,input.sourceId??old.sourceId);
   Object.assign(data,{sourceId:source.id,source,author:source.name});
  }
 }
 const post=await postDocuments.save(env,user,match[1],null,file,input.removeDocument,old.document,document=>{delete data.document;if(document)data.document=document;return saveRecord(env,user,'content',match[1],data,input.version);});await audit(env,user,match[2]?'content.remove':'content.update','success',requestId);
 const followUp=async()=>{
  if(post.type==='Event'&&old.type!=='Event')try{await memberNotifications.emit(env,{id:'event:'+post.id,event:'events',title:post.title,path:'/events/'+post.id+'/',sourceId:post.id});}catch{console.error('Event notification queue needs attention.');}
  if(input.important===true&&old.priority!=='Top story')try{await memberNotifications.emit(env,{id:'bulletin:'+post.id,event:'bulletins',title:post.title,path:'/posts/'+post.id+'/',sourceId:post.id});}catch{console.error('Bulletin notification queue needs attention.');}try{await managementBackup(env,user);return true;}catch{await audit(env,user,'management.backup','failed',requestId);return false;}};
 if(ctx?.waitUntil){ctx.waitUntil(followUp().catch(()=>console.error('Post follow-up needs attention.')));return json({post:await publicPostWithAvatar(env,post,user),backupPending:true});}
 return json({post:await publicPostWithAvatar(env,post,user),backupSaved:await followUp()});
}
// Presence is a short-lived member timestamp, independent of the authentication idle clock.
async function communityStats(request,env,user){
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 const now=Date.now(),day=new Date(now+19800000).toISOString().slice(0,10),visitPrefix='visits:'+day+':';
 if(request.method==='POST'){
  const input=await readBody(request,64);exactFields(input,[]);await rateLimit(env,user,'community-presence',6,60);
  // One visit per member until a 30-minute absence; atomic upsert deduplicates tabs/devices.
  await env.DB.prepare("INSERT INTO auronet_settings(key,value) VALUES (?,json_object('count',1,'seen',?)) ON CONFLICT(key) DO UPDATE SET value=json_object('count',json_extract(value,'$.count')+CASE WHEN json_extract(value,'$.seen')<=? THEN 1 ELSE 0 END,'seen',MAX(json_extract(value,'$.seen'),?))").bind(visitPrefix+user.memberId,now,now-1800000,now).run();
  await env.DB.prepare("DELETE FROM auronet_settings WHERE key LIKE 'visits:%' AND key<?").bind(visitPrefix).run();
  await env.DB.prepare('INSERT INTO auronet_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind('presence:'+user.memberId,String(now)).run();
  await env.DB.prepare("DELETE FROM auronet_settings WHERE key LIKE 'presence:%' AND CAST(value AS INTEGER)<?").bind(now-600000).run();
 }
 const row=await env.DB.prepare("SELECT COUNT(*) AS total,coalesce(SUM(CASE WHEN CAST(p.value AS INTEGER)>? AND CAST(p.value AS INTEGER)<=? THEN 1 ELSE 0 END),0) AS online FROM auronet_members m LEFT JOIN auronet_settings p ON p.key='presence:'||m.id WHERE m.status='Approved'").bind(now-120000,now).first();
 const visits=await env.DB.prepare("SELECT coalesce(SUM(json_extract(value,'$.count')),0) AS total FROM auronet_settings WHERE key LIKE ?").bind(visitPrefix+'%').first();
 return json({totalUsers:Number(row.total),onlineUsers:Number(row.online),visitsToday:Number(visits.total)});
}
async function suggestionApi(request,env,user,ctx,requestId){
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 if(request.method==='GET'){
  if(!user.isOwner)throw new HttpError(403,'Only the site owner can read suggestions.');
  const {results}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'suggestion:%' ORDER BY json_extract(value,'$.createdAt') DESC LIMIT 200").all();
  const suggestions=await Promise.all(results.map(async row=>{const {actor,memberId,...item}=await decrypt(env,JSON.parse(row.value).payload,row.key);return {...item,summary:await suggestionSummaries.read(env,item.id)};}));return json({suggestions,emailConfigured:notificationService.configured(env)});
 }
 if(request.method!=='POST')throw new HttpError(405,'Use GET or POST.');
 const input=await readBody(request,12000);exactFields(input,['id','category','text']);recordId(input.id);
 if(!['Change','Improvement','Addition','Other'].includes(input.category)||typeof input.text!=='string'||!input.text.trim()||input.text.length>2000)throw new HttpError(400,'Choose a category and write a suggestion of up to 2,000 characters.');
 const key='suggestion:'+input.id,member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(user.memberId).first();if(!member)throw new HttpError(403,'Your account could not be found.');
 let row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first();
 if(!row){await rateLimit(env,user,'suggestion',5,3600);const createdAt=Date.now(),item={id:input.id,category:input.category,text:input.text.trim(),createdAt,author:user.name,email:member.email,actor:user.actor,memberId:member.id};await env.DB.prepare('INSERT OR IGNORE INTO auronet_settings (key,value) VALUES (?,?)').bind(key,JSON.stringify({createdAt,payload:await encrypt(env,item,key)})).run();row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key).first();}
 const saved=await decrypt(env,JSON.parse(row.value).payload,key);if(saved.actor!==user.actor||saved.category!==input.category||saved.text!==input.text.trim())throw new HttpError(409,'This suggestion was already received. Reopen the suggestion box to send another.');
 // Commit both the private suggestion and a retryable email before confirming receipt.
 const mailId=await notificationService.enqueue(env,'suggestion',{...member,name:saved.author,version:saved.id,suggestion:{id:saved.id,category:saved.category,text:saved.text}});if(!mailId)throw new HttpError(503,'Your suggestion was saved, but notification needs attention. Please try sending again.');
 await audit(env,user,'suggestion.submit','success',requestId);const delivery=notificationService.deliver(env,mailId).catch(()=>({state:'Queued'}));if(ctx?.waitUntil)ctx.waitUntil(delivery);else await delivery;
 return json({id:saved.id,received:true},201);
}
async function withPostActivity(env,posts){
 if(!posts.length)return posts;
 const [reactions,comments]=await Promise.all([env.DB.prepare('SELECT post_id,COUNT(*) AS count FROM auronet_post_reactions GROUP BY post_id').all(),env.DB.prepare("SELECT post_id,COUNT(*) AS count FROM auronet_post_comments WHERE status='Visible' GROUP BY post_id").all()]);
 const reactionsById=new Map(reactions.results.map(r=>[r.post_id,Number(r.count)])),commentsById=new Map(comments.results.map(r=>[r.post_id,Number(r.count)]));
 return posts.map(post=>({...post,commentCount:commentsById.get(post.id)||0,reactionCount:reactionsById.get(post.id)||0}));
}
async function commentPost(env,user,id){
 recordId(id);if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 const row=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first(),post=row?await decrypt(env,row.payload,'record:content:'+id):null;if(!post||!canReadContent(user,post))throw new HttpError(404,'Post not found.');return post;
}
async function postAuthorContact(request,env,user,path){
 if(!['GET','POST'].includes(request.method))throw new HttpError(405,'Use GET or POST.');
 const [,id,commentId]=path.match(/^\/api\/posts\/([a-f0-9-]{36})(?:\/comments\/([a-f0-9-]{36}))?\/contact$/);
 const post=await commentPost(env,user,id);
 await rateLimit(env,user,'author-contact',24,60);
 let actor;
 if(commentId){
  const row=await env.DB.prepare("SELECT owner_actor FROM auronet_post_comments WHERE id=? AND post_id=? AND status='Visible'").bind(commentId,id).first();
  if(!row)throw new HttpError(404,'Comment not found.');
  actor=row.owner_actor;
 }else actor=post.ownerId&&!post.source&&!post.sourceId&&!post.emailStory?await digest(env,post.ownerId):null;
 if(request.method==='POST')return telegramRequests.send(request,env,user,actor);
 return json(await enabledContactMethods(request,env,user,actor));
}
async function enabledContactMethods(request,env,user,actor){
 const {links}=await (await memberContact.authorOptions(env,user,actor)).json();
 const telegramRequest=!links.some(item=>item.kind==='telegram')&&await telegramRequests.available(request,env,user,actor);
 return {links,...(telegramRequest?{telegramRequest:true}:{})};
}
const directoryTelegram=options=>options.telegramRequest||options.links.some(link=>link.kind==='telegram')?{telegram:true}:{};
function requireMessagingMember(user){
 if(user.isPublic||!user.memberId||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
}
async function saveMemberSearch(request,env,user){
 requireMessagingMember(user);
 if(request.method!=='PUT')throw new HttpError(405,'Use PUT.');
 await rateLimit(env,user,'member-find-pref',10,600);
 const data=await readBody(request,256);exactFields(data,['enabled']);
 if(typeof data.enabled!=='boolean')throw new HttpError(400,'Choose whether members can find you by name.');
 const key='find-member:'+user.memberId;
 if(data.enabled)await env.DB.prepare("INSERT INTO auronet_settings (key,value) VALUES (?,'enabled') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key).run();
 else await env.DB.prepare("DELETE FROM auronet_settings WHERE key=?").bind(key).run();
 return json({enabled:data.enabled});
}
async function discoverableMember(env,id){
 const record=await env.DB.prepare("SELECT m.name,m.email,m.provider_user_id FROM auronet_members m JOIN auronet_settings s ON s.key='find-member:'||m.id AND s.value='enabled' WHERE m.id=? AND m.status='Approved'").bind(id).first();
 return record?.provider_user_id?record:null;
}
async function memberSearchApi(request,env,user,path){
 requireMessagingMember(user);
 if(path==='/api/member-search'&&request.method==='POST'){
  await rateLimit(env,user,'member-find-query',24,60);
  const input=await readBody(request,512);exactFields(input,['query']);
  const q=textField(input.query,80,true).normalize('NFC');
  if(q.length>80||(q.match(/\p{L}/gu)||[]).length<2)throw new HttpError(400,'Enter at least two letters of the member’s name.');
  const like=q.replace(/[!%_]/g,c=>'!'+c);
  const {results}=await env.DB.prepare("SELECT m.id,m.name,m.provider_user_id FROM auronet_members m JOIN auronet_settings s ON s.key='find-member:'||m.id AND s.value='enabled' WHERE m.status='Approved' AND m.provider_user_id IS NOT NULL AND m.id<>? AND m.name LIKE ? ESCAPE '!' ORDER BY m.name COLLATE NOCASE,m.id LIMIT 10").bind(user.memberId,'%'+like+'%').all();
  const list=await Promise.all(results.map(async m=>{
   const actor=await digest(env,m.provider_user_id),available=await enabledContactMethods(request,env,user,actor);
   if(!available.links.length&&!available.telegramRequest)return null;
   return {id:m.id,name:m.name,actor};
  }));
  const found=list.filter(Boolean).slice(0,10);
  const avatars=await profileService.readMany(env,found.map(m=>m.actor)).catch(()=>new Map());
  return json({members:found.map(({id,name,actor})=>{
   const avatar=avatars.get(actor);
   const photo=avatar?.kind==='upload'&&typeof avatar.src==='string'&&avatar.src.startsWith('/profile-media/'+actor+'/')?avatar.src:'';
   return {id,name,...(photo?{photo}:{})};
  })});
 }
 const match=/^\/api\/member-search\/(owner|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/(entry|contact)$/.exec(path);
 const id=match?.[1],entry=match?.[2]==='entry';
 if(!id||id===user.memberId||!(entry?['GET']:['GET','POST']).includes(request.method))throw new HttpError(404,'Member not found.');
 await rateLimit(env,user,'author-contact',24,60);
 const m=await discoverableMember(env,id);
 if(!m?.provider_user_id)throw new HttpError(404,'Member not found.');
 const actor=await digest(env,m.provider_user_id);
 if(entry){
  const available=await enabledContactMethods(request,env,user,actor);
  if(!available.links.length&&!available.telegramRequest)throw new HttpError(404,'This member’s messaging options are not available.');
  // Keep search and directory contact options tied to the same verified account.
  let linked=null;
  try{linked=await memberDirectory.linkedPerson(env,user,{memberId:id,email:m.email});}catch(error){if(error.status!==503)throw error;}
  const marketplaceListings=await marketplaceService.forOwner(env,user,actor);
  return json({name:m.name,entry:linked,...directoryTelegram(available),...(marketplaceListings.length?{marketplaceListings}:{})});
 }
 if(request.method==='POST')return telegramRequests.send(request,env,user,actor,async()=>(await env.DB.prepare("SELECT 1 AS enabled FROM auronet_settings WHERE key=? AND value='enabled'").bind('find-member:'+id).first())?.enabled===1);
 return json(await enabledContactMethods(request,env,user,actor));
}
async function downloadPostDocument(request,env,user,path){
 const [,postId,commentId,id]=path.match(/^\/api\/posts\/([a-f0-9-]{36})(?:\/comments\/([a-f0-9-]{36}))?\/document\/([a-f0-9-]{36})$/);
 const post=await commentPost(env,user,postId);
 let doc=post.document;
 if(commentId){
  const row=await env.DB.prepare("SELECT payload FROM auronet_post_comments WHERE id=? AND post_id=? AND status='Visible'").bind(commentId,postId).first();
  doc=row?(await decrypt(env,row.payload,'post-comment:'+commentId)).document:null;
 }
 return postDocuments.download(request,env,postId,commentId,id,doc);
}
async function validateCommentImages(env,id,value,legacy='',prefix='comment-media'){
 const images=value===undefined?(legacy?[legacy]:[]):value;if(!Array.isArray(images)||images.length>10)throw new HttpError(400,'Choose up to 10 images for this comment.');
 const unique=[...new Set(images.map(item=>textField(item,180,true)))],pattern=new RegExp('^/'+prefix+'/'+id+'/[a-f0-9]{64}\\.jpg$');
 for(const image of unique)if(!pattern.test(image)||!await env.BUCKET.head(image.slice(1)))throw new HttpError(400,'Choose uploaded images for this conversation.');return unique;
}
async function commentPhotoUpload(request,env,user,id,requestId,isExternal=false){
 if(request.method!=='POST')throw new HttpError(405,'Use POST.');if(!isExternal)await commentPost(env,user,id);await rateLimit(env,user,'comment-photo',15,3600);await rateLimit(env,{id:'comment-photos'},'comment-photo-day',100,86400);
 const form=await carouselService.readForm(request),file=form.get('photo');if([...form.keys()].some(k=>k!=='photo')||form.getAll('photo').length!==1||!file||file.type!=='image/jpeg'||typeof file.arrayBuffer!=='function')throw new HttpError(400,'Choose one JPEG photo.');
 const bytes=carouselService.cleanJpeg(new Uint8Array(await file.arrayBuffer())),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),key=(isExternal?'news-comment-media':'comment-media')+'/'+id+'/'+hash+'.jpg';await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});await audit(env,user,'comment.photo.upload','success',requestId);return json({image:'/'+key},201);
}
async function commentPhotoMedia(env,user,path){
 const match=path.match(/^\/comment-media\/([a-f0-9-]{36})\/[a-f0-9]{64}\.jpg$/);if(!match)throw new HttpError(404,'Image not found.');await commentPost(env,user,match[1]);
 const {results}=await env.DB.prepare("SELECT id,payload FROM auronet_post_comments WHERE post_id=? AND status='Visible'").bind(match[1]).all();const comments=await Promise.all(results.map(row=>decrypt(env,row.payload,'post-comment:'+row.id)));if(!comments.some(comment=>(Array.isArray(comment.images)?comment.images:comment.image?[comment.image]:[]).includes(path)))throw new HttpError(404,'Image not found.');const object=await env.BUCKET.get(path.slice(1));if(!object)throw new HttpError(404,'Image not found.');return new Response(object.body,{headers:{'content-type':'image/jpeg'}});
}
async function commentReactionsApi(request,env,user,path,requestId){
 const [,id,commentId]=path.match(/^\/api\/posts\/([a-f0-9-]{36})\/comments\/([a-f0-9-]{36})\/reactions$/);await commentPost(env,user,id);
 const comment=await env.DB.prepare("SELECT id FROM auronet_post_comments WHERE id=? AND post_id=? AND status='Visible'").bind(commentId,id).first();if(!comment)throw new HttpError(404,'Comment not found.');
 if(request.method==='POST'){await rateLimit(env,user,'comment-react',30,60);const input=await readBody(request,1024);exactFields(input,['emoji']);if(input.emoji!==null&&!reactionEmojis.has(input.emoji))throw new HttpError(400,'Choose an available reaction.');if(input.emoji===null)await env.DB.prepare('DELETE FROM auronet_comment_reactions WHERE comment_id=? AND actor=?').bind(commentId,user.actor).run();else await env.DB.prepare('INSERT INTO auronet_comment_reactions(comment_id,actor,emoji,updated_at) VALUES (?,?,?,?) ON CONFLICT(comment_id,actor) DO UPDATE SET emoji=excluded.emoji,updated_at=excluded.updated_at').bind(commentId,user.actor,input.emoji,Date.now()).run();await audit(env,user,'post.react','success',requestId);}else if(request.method!=='GET')throw new HttpError(405,'Use GET or POST.');
 const {results}=await env.DB.prepare('SELECT emoji,COUNT(*) AS count,MAX(CASE WHEN actor=? THEN 1 ELSE 0 END) AS mine FROM auronet_comment_reactions WHERE comment_id=? GROUP BY emoji').bind(user.actor,commentId).all();return json({counts:Object.fromEntries(results.map(row=>[row.emoji,row.count])),mine:results.find(row=>row.mine)?.emoji||null});
}
async function latestCommentsApi(request,env,user,privateData){
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 const params=new URL(request.url).searchParams,scope=params.get('scope')||'all',cursor=params.get('before'),limit=15,batchSize=40;
 if(!['all','private'].includes(scope))throw new HttpError(400,'Choose a valid comment feed.');
 let before=Date.now()+1,id='z',kind='z';
 if(cursor!==null){
  const match=/^(\d{1,16}):([a-f0-9-]{36}):(post|news)$/.exec(cursor);
  if(!match||!Number.isSafeInteger(Number(match[1])))throw new HttpError(400,'Choose a valid comment page.');
  [,before,id,kind]=match;before=Number(before);
 }
 const comments=[],posts=new Map(),news=new Map();
 // The post rules are encrypted, so authorise each parent before reading any comment text.
 const postSql=`SELECT * FROM (SELECT c.id,c.post_id AS parent_id,c.payload,c.created_at,p.payload AS parent_payload,'post' AS kind
  FROM auronet_post_comments c JOIN auronet_records p ON p.id=c.post_id AND p.kind='content'
  WHERE c.status='Visible' AND (c.created_at,c.id)<(?,?)
  ORDER BY c.created_at DESC,c.id DESC LIMIT ${batchSize})`;
 const newsSql=`SELECT * FROM (SELECT c.id,c.story_id AS parent_id,c.payload,c.created_at,p.payload AS parent_payload,'news' AS kind
  FROM auronet_news_comments c JOIN auronet_news_stories p ON p.id=c.story_id
  WHERE c.status='Visible' AND (c.created_at,c.id)<(?,?)
  ORDER BY c.created_at DESC,c.id DESC LIMIT ${batchSize})`;
 const query=env.DB.prepare(postSql+(scope==='all'?' UNION ALL '+newsSql:'')+` ORDER BY created_at DESC,id DESC,kind DESC LIMIT ${batchSize}`);
 while(comments.length<=limit){
  // At the same timestamp+ID, news follows post. The comments use UUIDs, but keep the tie-break deterministic.
  const {results}=await query.bind(before,id,...(scope==='all'?[before,kind==='post'?id+'~':id]:[])).all();
  const newsRows=results.filter(row=>row.kind==='news'&&!news.has(row.parent_id));
  if(newsRows.length){
   for(const [storyId,story] of await externalNews.commentParents(env,newsRows,privateData))news.set(storyId,story);
  }
  for(const row of results){
   before=row.created_at;id=row.id;kind=row.kind;
   let parent;
   if(kind==='post'){
    if(!posts.has(row.parent_id))posts.set(row.parent_id,await decrypt(env,row.parent_payload,'record:content:'+row.parent_id));
    parent=posts.get(row.parent_id);
    if(!canReadContent(user,parent)||scope==='private'&&parent.visibility!=='Private')continue;
   }else{parent=news.get(row.parent_id);if(!parent)continue;}
   const comment=await decrypt(env,row.payload,(kind==='post'?'post-comment:':'news-comment:')+id);
   comments.push({id,kind,author:comment.author,text:comment.text,createdAt:before,post:{id:row.parent_id,title:parent.title}});
   if(comments.length>limit)break;
  }
  if(results.length<batchSize)break;
 }
 const hasMore=comments.length>limit;if(hasMore)comments.pop();
 const last=comments.at(-1);return json({comments,next:hasMore?last.createdAt+':'+last.id+':'+last.kind:null});
}
async function postCommentsApi(request,env,user,path,requestId,ctx){
 const match=path.match(/^\/api\/posts\/([a-f0-9-]{36})\/comments(?:\/([a-f0-9-]{36})(\/delete)?)?$/),[,id,commentId,remove]=match;recordId(id);
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 const row=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first(),post=row?await decrypt(env,row.payload,'record:content:'+id):null;
 if(!post||!canReadContent(user,post))throw new HttpError(404,'Post not found.');
 if(request.method==='PUT'&&commentId&&!remove){
  await rateLimit(env,user,'post-comment-edit',30,600);const {input,file}=await postDocuments.submission(request,10000);exactFields(input,['text','image','images','removeDocument']);if(typeof input.text!=='string'||input.text.length>2000)throw new HttpError(400,'Write a comment of up to 2,000 characters.');
  const old=await env.DB.prepare("SELECT payload FROM auronet_post_comments WHERE id=? AND post_id=? AND owner_actor=? AND status='Visible'").bind(commentId,id,user.actor).first();if(!old)throw new HttpError(404,'Comment not found.');
  const comment=await decrypt(env,old.payload,'post-comment:'+commentId),images=input.images===undefined&&input.image===undefined?(Array.isArray(comment.images)?comment.images:comment.image?[comment.image]:[]):await validateCommentImages(env,id,input.images,input.image),image=images[0]||'';await postDocuments.save(env,user,id,commentId,file,input.removeDocument,comment.document,async document=>{if(!input.text.trim()&&!images.length&&!document)throw new HttpError(400,'Write a comment or add an attachment.');const payload=await encrypt(env,{...comment,text:input.text.trim(),image,images,document,editedAt:Date.now()},'post-comment:'+commentId),result=await env.DB.prepare("UPDATE auronet_post_comments SET payload=? WHERE id=? AND post_id=? AND owner_actor=? AND status='Visible'").bind(payload,commentId,id,user.actor).run();if(!result.meta.changes)throw new HttpError(404,'Comment not found.');});await audit(env,user,'post.comment.edit','success',requestId);
 }else if(request.method==='POST'&&(!commentId||remove)){
  if(commentId){const input=await readBody(request,64);exactFields(input,['confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm deleting this comment.');const old=await env.DB.prepare("SELECT owner_actor FROM auronet_post_comments WHERE id=? AND post_id=? AND status='Visible'").bind(commentId,id).first();if(!old||user.role!=='Admin'&&old.owner_actor!==user.actor)throw new HttpError(404,'Comment not found.');await env.DB.prepare("UPDATE auronet_post_comments SET status='Removed' WHERE id=? AND post_id=?").bind(commentId,id).run();await audit(env,user,'post.comment.remove','success',requestId);}
  else{await rateLimit(env,user,'post-comment',10,600);const {input,file}=await postDocuments.submission(request,10000);exactFields(input,['text','image','images']);if(typeof input.text!=='string'||input.text.length>2000)throw new HttpError(400,'Write a comment of up to 2,000 characters.');const images=await validateCommentImages(env,id,input.images,input.image),image=images[0]||'';if(!input.text.trim()&&!images.length&&!file)throw new HttpError(400,'Write a comment or add an attachment.');const cid=crypto.randomUUID(),createdAt=Date.now();await postDocuments.save(env,user,id,cid,file,undefined,null,async document=>{const payload=await encrypt(env,{text:input.text.trim(),author:user.name,createdAt,...(images.length?{images,image}:{}),...(document?{document}:{})},'post-comment:'+cid);await env.DB.prepare("INSERT INTO auronet_post_comments (id,post_id,owner_actor,payload,status,created_at) VALUES (?,?,?,?,'Visible',?)").bind(cid,id,user.actor,payload,createdAt).run();});await audit(env,user,'post.comment.add','success',requestId);if(post.ownerId&&post.ownerId!==user.id){const work=memberNotifications.emit(env,{id:'comment:'+cid,event:'comments',title:'Someone commented on your post',path:'/posts/'+id+'/',ownerId:post.ownerId,sourceId:id}).catch(()=>console.error('Comment notification queue needs attention.'));if(ctx?.waitUntil)ctx.waitUntil(work);else await work;}}
 }else if(request.method!=='GET'||commentId)throw new HttpError(405,'Use GET, POST or PUT.');
 const preview=new URL(request.url).searchParams.get('preview')==='1',limit=preview?3:200;
 const [comments,total]=await Promise.all([env.DB.prepare(`SELECT * FROM auronet_post_comments WHERE post_id=? AND status='Visible' ORDER BY created_at DESC,id DESC LIMIT ${limit}`).bind(id).all(),env.DB.prepare("SELECT COUNT(*) AS count FROM auronet_post_comments WHERE post_id=? AND status='Visible'").bind(id).first()]);
 const byComment=new Map();if(!preview){const {results:reactionRows}=await env.DB.prepare("SELECT r.comment_id,r.emoji,COUNT(*) AS count,MAX(CASE WHEN r.actor=? THEN 1 ELSE 0 END) AS mine FROM auronet_comment_reactions r JOIN auronet_post_comments c ON c.id=r.comment_id WHERE c.post_id=? AND c.status='Visible' GROUP BY r.comment_id,r.emoji").bind(user.actor,id).all();for(const row of reactionRows){const state=byComment.get(row.comment_id)||{counts:{},mine:null};state.counts[row.emoji]=row.count;if(row.mine)state.mine=row.emoji;byComment.set(row.comment_id,state);}}
 const values=await Promise.all(comments.results.reverse().map(async row=>{const comment=await decrypt(env,row.payload,'post-comment:'+row.id);if(preview)return {author:comment.author,text:comment.text,createdAt:comment.createdAt};const images=Array.isArray(comment.images)?comment.images:comment.image?[comment.image]:[];return {...comment,image:images[0]||'',images,id:row.id,canContactAuthor:!!row.owner_actor&&row.owner_actor!==user.actor,canEdit:row.owner_actor===user.actor,canDelete:user.role==='Admin'||row.owner_actor===user.actor,reactions:byComment.get(row.id)||{counts:{},mine:null}};}));
 return json({comments:values,total:Number(total.count)});
}
async function postReactionsApi(request,env,user,id,requestId,ctx){
 recordId(id);
 if(user.isPublic||!['Admin','Moderator','User'].includes(user.role))throw new HttpError(403,'An approved account is required.');
 const row=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first();
 const post=row?await decrypt(env,row.payload,'record:content:'+id):null;
 if(!post||!canReadContent(user,post))throw new HttpError(404,'Post not found.');
 const choices=[...reactionEmojis];
 if(request.method==='POST'){
  const input=await readBody(request,1024);exactFields(input,['emoji']);
  if(input.emoji!==null&&!choices.includes(input.emoji))throw new HttpError(400,'Choose an available reaction.');
  const previous=await env.DB.prepare('SELECT emoji FROM auronet_post_reactions WHERE post_id=? AND actor=?').bind(id,user.actor).first();
  if(input.emoji===null)await env.DB.prepare('DELETE FROM auronet_post_reactions WHERE post_id=? AND actor=?').bind(id,user.actor).run();
  else await env.DB.prepare('INSERT INTO auronet_post_reactions (post_id,actor,emoji,updated_at) VALUES (?,?,?,?) ON CONFLICT(post_id,actor) DO UPDATE SET emoji=excluded.emoji,updated_at=excluded.updated_at').bind(id,user.actor,input.emoji,Date.now()).run();
  await audit(env,user,'post.react','success',requestId);
  if(input.emoji&&!previous&&post.ownerId&&post.ownerId!==user.id){const work=memberNotifications.emit(env,{id:'reaction:'+id+':'+user.actor,event:'reactions',title:'Someone reacted to your post',path:'/posts/'+id+'/',ownerId:post.ownerId,sourceId:id}).catch(()=>console.error('Reaction notification queue needs attention.'));if(ctx?.waitUntil)ctx.waitUntil(work);else await work;}
 }else if(request.method!=='GET')throw new HttpError(405,'Use GET or POST.');
 const {results}=await env.DB.prepare('SELECT emoji,COUNT(*) AS count,MAX(CASE WHEN actor=? THEN 1 ELSE 0 END) AS mine FROM auronet_post_reactions WHERE post_id=? GROUP BY emoji').bind(user.actor,id).all();
 return json({counts:Object.fromEntries(results.map(r=>[r.emoji,r.count])),mine:results.find(r=>r.mine)?.emoji||null});
}
function validateEvent(input){
 exactFields(input,['title','category','startsAt','endsAt','repeated','recurrence','schedule','location','email','phone','description','image','links','sourceUrl','status','version']);
 if(!EVENT_CATEGORIES.includes(input.category)||!['Draft','Published','Archived'].includes(input.status)||typeof input.repeated!=='boolean')throw new HttpError(400,'Check the category and publishing status.');
 if(typeof input.startsAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\+05:30|Z)$/.test(input.startsAt)||!Number.isFinite(Date.parse(input.startsAt)))throw new HttpError(400,'A valid event date and time is required.');
 const datePart=input.startsAt.slice(0,10),clock=input.startsAt.slice(11,16);if(new Date(datePart+'T00:00:00Z').toISOString().slice(0,10)!==datePart||Number(clock.slice(0,2))>23||Number(clock.slice(3,5))>59)throw new HttpError(400,'The event date and time are invalid.');
 if(!['None','Daily','Weekly','Monthly','Yearly','See schedule'].includes(input.recurrence))throw new HttpError(400,'Check the repeat schedule.');
 const endsAt=input.endsAt||'';if(endsAt&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\+05:30|Z)$/.test(endsAt)||!Number.isFinite(Date.parse(endsAt))||Date.parse(endsAt)<Date.parse(input.startsAt)))throw new HttpError(400,'A valid end date after the start is required.');
 let image=textField(input.image||'',1000);if(image&&!/^\/event-media\/[a-f0-9]{64}\.jpg$/.test(image)&&!image.startsWith('/assets/')){image=safeLink(image);if(new URL(image).origin!=='https://aiis.auroville.org.in')throw new HttpError(400,'Use a site image or an image from the Auroville events service.');}if(image.startsWith('/assets/')&&!/^\/assets\/[A-Za-z0-9._-]+$/.test(image))throw new HttpError(400,'Invalid image path.');
 const links=input.links||[];if(!Array.isArray(links)||links.length>8)throw new HttpError(400,'Too many event links.');
 return {title:textField(input.title,180,true),category:input.category,startsAt:input.startsAt,endsAt,repeated:input.repeated,recurrence:input.repeated?input.recurrence:'None',schedule:textField(input.schedule||'',240),location:textField(input.location||'',240),email:textField(input.email||'',254),phone:textField(input.phone||'',60),description:textField(input.description||'',10000),image,links:links.map(l=>({label:textField(l.label,100,true),href:safeLink(l.href)})),sourceUrl:input.sourceUrl?safeLink(input.sourceUrl):'',status:input.status};
}
function validateContent(input,groups){
 exactFields(input,['title','body','type','visibility','group','status','priority','version','image','images','video','link','removeDocument']);const data=validateDraft(Object.fromEntries(['title','body','type','visibility','group','image','images','video','link'].map(k=>[k,k==='type'?'Article':input[k]])),groups);
 if(!CONTENT_TYPES.includes(input.type)||!['Draft','Published','Archived'].includes(input.status))throw new HttpError(400,'Check the post type and publishing status.');
 if(data.visibility==='Private'&&!data.group)throw new HttpError(400,'Choose a group for private content.');if(input.priority!==undefined&&!['Normal','Top story','Urgent'].includes(input.priority))throw new HttpError(400,'Choose a valid story priority.');return {...data,type:input.type,status:input.status,priority:input.priority||'Normal'};
}
function calendarDetails(details,prior){
 const {title,description,status,...schedule}=details,now=Date.now();
 return {...schedule,addedAt:prior?.addedAt||now,publishedAt:prior?.publishedAt||now};
}
async function saveCalendarPost(env,user,id,data,version){
 const post=await eventPost(env,id);
 if(!post)throw new HttpError(404,'Event not found.');
 if(!canManagePost(post,user))throw new HttpError(403,'You can only change your own events.');
 if(post.version!==version)throw new HttpError(409,'This event changed. Reload it before saving.');
 const {id:postId,version:previousVersion,updatedAt,...content}=post;
 const {ownerId,postId:origin,id:eventId,version:eventVersion,updatedAt:modified,addedAt,publishedAt,...fields}=data;
 const details=validateEvent(fields);
 const saved=await saveRecord(env,user,'content',id,{...content,title:details.title,body:details.description,status:details.status,event:calendarDetails(details,post.event)},version);
 return calendarEntry(saved);
}
async function saveRecord(env,user,kind,id,data,version){
 recordId(id);if(!Number.isSafeInteger(version)||version<0)throw new HttpError(400,'A valid version is required.');
 const now=Date.now();let result,previous;
 if(version>0){previous=await env.DB.prepare('SELECT payload,version,updated_at FROM auronet_records WHERE id=? AND kind=?').bind(id,kind).first();if(!previous&&kind==='event')return saveCalendarPost(env,user,id,data,version);if(!previous)throw new HttpError(404,'Not found.');if(previous.version!==version)throw new HttpError(409,'This item changed elsewhere. Reload it before saving.');}
 if(kind==='event'){const old=previous?await decrypt(env,previous.payload,`record:event:${id}`):null;data={...data,addedAt:old?.addedAt||previous?.updated_at||data.addedAt||now,publishedAt:data.status==='Published'?(old?.status==='Published'?(old.publishedAt||old.addedAt||previous.updated_at):(data.publishedAt||now)):(old?.publishedAt||data.publishedAt||0)};}
 const encrypted=await encrypt(env,data,`record:${kind}:${id}`);
 if(version===0){result=await env.DB.prepare('INSERT OR IGNORE INTO auronet_records (id,kind,payload,version,updated_at,updated_by) SELECT ?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM auronet_records)<1000').bind(id,kind,encrypted,now,user.id).run();}
 else{await env.BUCKET.put(`management-history/${kind}/${id}/${version}.enc`,previous.payload);result=await env.DB.prepare('UPDATE auronet_records SET payload=?,version=version+1,updated_at=?,updated_by=? WHERE id=? AND kind=? AND version=?').bind(encrypted,now,user.id,id,kind,version).run();}
 if(!result.meta.changes)throw new HttpError(409,'This item changed elsewhere or the record limit was reached. Reload before saving.');if(version>20){try{await env.BUCKET.delete(`management-history/${kind}/${id}/${version-20}.enc`);}catch{await audit(env,user,'management.retention','failed',crypto.randomUUID());}}return {...data,id,version:version+1,updatedAt:now};
}
async function managementBackup(env,user){
 const members=await allMembers(env),{results:records}=await env.DB.prepare('SELECT * FROM auronet_records ORDER BY id').all();
 const {results:carousel}=await env.DB.prepare('SELECT * FROM auronet_carousel_photos ORDER BY seq DESC LIMIT 1000').all(),{results:carouselSettings}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'carousel-default:%'").all(),{results:reviews}=await env.DB.prepare('SELECT * FROM auronet_join_reviews').all();
 const {results:carouselFrames}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'carousel-frame:%'").all();
 const carouselDefaults=carouselSettings.map(row=>JSON.parse(row.value)).sort((a,b)=>a.slot-b.slot);
 const {results:groups}=await env.DB.prepare('SELECT * FROM auronet_groups ORDER BY created_at LIMIT 100').all();
 const date=new Date().toISOString().slice(0,10),context=`management:${user.id}:${date}`;
 const newsSources=await sourceNewsService.list(env);
 const {results:groupArchives}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'groups-reset:%'").all();
 const {results:joinSurveys}=await env.DB.prepare("SELECT key,value FROM auronet_settings WHERE key LIKE 'join-survey:%'").all();
 const body=JSON.stringify({format:'auronet2-management-backup-v1',date,context,encrypted:await encrypt(env,{members,records,carousel,carouselDefaults,carouselFrames,reviews,groups,newsSources,joinSurveys,groupArchives},context)});
 await env.BUCKET.put(`management-backups/${user.actor}/${date}.json.enc`,body,{httpMetadata:{contentType:'application/octet-stream'}});const previous=await env.BUCKET.list({prefix:`management-backups/${user.actor}/`,limit:1000}),cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);for(const entry of previous.objects)if(entry.key.split('/').pop().slice(0,10)<cutoff)await env.BUCKET.delete(entry.key);return body;
}
async function managementApi(request,env,user,privateData,path,requestId,ctx){
 requireAdmin(user);const method=request.method;
 if(path==='/api/admin/banner')return adminBanner(request,env,user,requestId);
 const groups=await availableGroups(env,privateData);
 if(path==='/api/admin/users'&&method==='GET')return json({members:await allMembers(env),accessMode:env.RESIDENT_ACCESS==='enabled'?'members':'owner-only'});
 const passwordReset=path.match(/^\/api\/admin\/users\/([^/]+)\/reset-password$/);
 if(passwordReset){
  if(method!=='POST')throw new HttpError(405,'Use POST.');
  const input=await readBody(request,500);exactFields(input,['version','confirm']);if(input.confirm!==true)throw new HttpError(400,'Confirm sending the password-reset email.');
  const target=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(passwordReset[1]).first();if(!target)throw new HttpError(404,'Member not found.');
  if(!user.isOwner&&(target.id==='owner'||target.role==='Admin'||target.is_moderator)&&target.id!==user.memberId)throw new HttpError(403,'Only the site owner can reset another administrator’s password.');
  if(!Number.isSafeInteger(input.version)||input.version!==target.version)throw new HttpError(409,'This user changed. Refresh the user list before sending a reset email.');
  await rateLimit(env,user,'admin-password-reset',20,3600);await rateLimit(env,{id:'reset-member:'+target.id},'password-reset',3,3600);
  await nativePasswordResetEmail(env,target.email);await audit(env,user,'member.password-reset','success',requestId);
  return json({ok:true,message:'Password reset requested for '+target.email+'. If this email has a sign-in account, the user will receive a link to choose a new password.'});
 }
 if((path==='/api/admin/users'&&method==='POST')||(/^\/api\/admin\/users\/[^/]+$/.test(path)&&method==='PUT')){
  const input=await readBody(request);exactFields(input,['name','email','role','status','groups','version','confirmAdmin','password','sendWelcome']);
  const name=textField(input.name,100,true),email=textField(input.email,254,true).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['Admin','Moderator','User'].includes(input.role)||!['Pending','Approved','Suspended'].includes(input.status)||!Array.isArray(input.groups)||input.groups.length>20||input.groups.some(id=>!groups.some(g=>g.value===id)))throw new HttpError(400,'Check the member details and permissions.');
  const id=method==='POST'?crypto.randomUUID():recordId(path.split('/').pop());
  const old=method==='PUT'?await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(id).first():null;
  if(method==='PUT'&&!old)throw new HttpError(404,'Member not found.');
  if(id==='owner'||email===env.OWNER_EMAIL.trim().toLowerCase())throw new HttpError(403,'The site owner account is protected.');
  if((['Admin','Moderator'].includes(input.role)||old?.role==='Admin'||old?.is_moderator)&&!user.isOwner)throw new HttpError(403,'Only the site owner can change administrator permissions.');
  if((input.role==='Admin'&&old?.role!=='Admin'||input.role==='Moderator'&&!old?.is_moderator)&&input.confirmAdmin!==true)throw new HttpError(403,'Confirm the Admin or Moderator permission grant.');
  if(input.sendWelcome!==undefined&&typeof input.sendWelcome!=='boolean')throw new HttpError(400,'Choose whether to send a welcome email.');
  if(input.sendWelcome&&(input.status!=='Approved'||input.password===undefined&&!old?.provider_user_id))throw new HttpError(400,'An approved sign-in account is required to send a welcome email.');
  const now=Date.now();let result,loginCreated=false;
  try{if(input.password!==undefined){
   if(input.status!=='Approved')throw new HttpError(400,'Choose Approved access when creating a login.');
   if(old&&(old.provider_user_id||await env.DB.prepare('SELECT key FROM auronet_settings WHERE key=?').bind('firebase-member:'+id).first()))throw new HttpError(409,'This member already has a sign-in account. Use password recovery for that account.');
   if(old&&(!Number.isSafeInteger(input.version)||input.version!==old.version))throw new HttpError(409,'This member changed elsewhere. Reload before creating a login.');
   const duplicate=await env.DB.prepare('SELECT id FROM auronet_members WHERE email=? AND id<>?').bind(email,id).first();if(duplicate)throw new HttpError(409,'A member with that email already exists.');
   const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM auronet_members').first();if(!old&&count.n>=500)throw new HttpError(409,'The account limit was reached.');
   await rateLimit(env,user,'admin-login-create',20,3600);
   const login=await nativeProvisionLogin(env,{email,password:input.password,name}),provider='firebase:'+login.uid;
   try{
    const write=old?env.DB.prepare('UPDATE auronet_members SET provider_user_id=?,email=?,name=?,role=?,status=?,groups_json=?,version=version+1,updated_at=?,is_moderator=? WHERE id=? AND version=? AND provider_user_id IS NULL').bind(provider,email,name,input.role==='Moderator'?'User':input.role,input.status,JSON.stringify([...new Set(input.groups)]),now,input.role==='Moderator'?1:0,id,input.version):env.DB.prepare('INSERT INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at,is_moderator) SELECT ?,?,?,?,?,?,?,1,?,?,? WHERE (SELECT COUNT(*) FROM auronet_members)<500').bind(id,provider,email,name,input.role==='Moderator'?'User':input.role,input.status,JSON.stringify([...new Set(input.groups)]),now,now,input.role==='Moderator'?1:0);
    const saved=await env.DB.batch([write,env.DB.prepare('INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE EXISTS (SELECT 1 FROM auronet_members WHERE id=? AND provider_user_id=?)').bind('firebase-member:'+id,login.uid,id,provider),env.DB.prepare('INSERT INTO auronet_settings (key,value) SELECT ?,? WHERE EXISTS (SELECT 1 FROM auronet_members WHERE id=? AND provider_user_id=?)').bind('firebase-uid:'+login.uid,id,id,provider)]);
    result=saved[0];if(!result.meta.changes)throw new HttpError(409,'The member changed elsewhere or the account limit was reached.');loginCreated=true;
   }catch(error){try{await login.rollback();}catch{await audit(env,user,'member.login.rollback','failed',requestId);}throw error;}
  }else if(method==='POST')result=await env.DB.prepare('INSERT INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at,is_moderator) SELECT ?,NULL,?,?,?,?,?,1,?,?,? WHERE (SELECT COUNT(*) FROM auronet_members)<500').bind(id,email,name,input.role==='Moderator'?'User':input.role,input.status,JSON.stringify([...new Set(input.groups)]),now,now,input.role==='Moderator'?1:0).run();
  else{if(!Number.isSafeInteger(input.version)||input.version<1)throw new HttpError(400,'A member version is required.');if(email!==old.email&&old.provider_user_id)throw new HttpError(400,'A linked sign-in email cannot be changed here.');result=await env.DB.prepare('UPDATE auronet_members SET email=?,name=?,role=?,status=?,groups_json=?,version=version+1,updated_at=?,is_moderator=? WHERE id=? AND version=?').bind(email,name,input.role==='Moderator'?'User':input.role,input.status,JSON.stringify([...new Set(input.groups)]),now,input.role==='Moderator'?1:0,id,input.version).run();}}
  catch(error){if(String(error.message).includes('UNIQUE constraint'))throw new HttpError(409,'A member with that email already exists.');throw error;}
  if(!result.meta.changes)throw new HttpError(409,'The member changed elsewhere or the account limit was reached.');
  await audit(env,user,method==='POST'?'member.create':'member.update','success',requestId);let backupSaved=true;try{await managementBackup(env,user);}catch{backupSaved=false;await audit(env,user,'management.backup','failed',requestId);}
  if(loginCreated)await audit(env,user,'member.login.create','success',requestId);
  const member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(id).first(),emailNotification=input.sendWelcome?await memberNotifications.notify(env,'welcome',member):!loginCreated&&old?.status==='Pending'&&member.status==='Approved'?await memberNotifications.notify(env,'approved',member):null;
  if(member.status==='Approved'&&old?.status!=='Approved')await memberNotifications.notify(env,'joined',member,ctx);
  return json({member:publicMember(member),backupSaved,loginCreated,welcomeEmailRequested:input.sendWelcome===true,...(emailNotification?{emailNotification}:{})},method==='POST'?201:200);
 }
 if(path==='/api/admin/events'&&method==='GET')return json({events:await eventRecords(env,privateData)});
 if(path==='/api/admin/content'&&method==='GET')return json({posts:(await records(env,'content')).filter(p=>p.type!=='Event')});
 if(path==='/api/admin/site-copy'&&method==='GET')return json(await siteCopy(env));
 if(path==='/api/admin/export'&&method==='GET'){const body=await managementBackup(env,user);await audit(env,user,'management.export','success',requestId);return new Response(body,{headers:{'content-type':'application/octet-stream','content-disposition':'attachment; filename="auronet2-management.json.enc"'}});}
 let kind,id,input,data,file;
 if((path==='/api/admin/events'&&method==='POST')||(/^\/api\/admin\/events\/[^/]+$/.test(path)&&method==='PUT')){kind='event';id=method==='POST'?crypto.randomUUID():path.split('/').pop();input=await readBody(request);data=validateEvent(input);}
 else if((path==='/api/admin/content'&&method==='POST')||(/^\/api\/admin\/content\/[^/]+$/.test(path)&&method==='PUT')){kind='content';id=method==='POST'?crypto.randomUUID():path.split('/').pop();({input,file}=await postDocuments.submission(request));data=validateContent(input,groups);}
 else if(path==='/api/admin/site-copy'&&method==='PUT'){kind='copy';id='site-copy';input=await readBody(request,8000);exactFields(input,[...Object.keys(COPY_DEFAULTS),'version']);data=Object.fromEntries(Object.keys(COPY_DEFAULTS).map(key=>[key,textField(input[key],key==='quote'?1200:300,true)]));}
 else throw new HttpError(404,'Not found.');
 const version=method==='POST'?0:input.version;
 if(kind==='event'&&version===0&&method==='PUT'){const seed=privateData.eventsSeed?.events.find(e=>e.id===id);if(!seed)throw new HttpError(404,'Event not found.');data.addedAt=seedEventAddedAt(seed,privateData);data.publishedAt=seedEventAddedAt(seed,privateData);}
 if(kind==='event'){const prior=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,'event').first();const old=prior?await decrypt(env,prior.payload,`record:event:${id}`):null;if(old?.ownerId)data.ownerId=old.ownerId;else if(method==='POST')data.ownerId=user.id;}
 if(kind==='content'){const prior=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,'content').first();const old=prior?await decrypt(env,prior.payload,`record:content:${id}`):null;data.author=old?.author||user.name;for(const key of ['image','images','video','link'])if(input[key]===undefined&&old?.[key]&&!(['image','images'].includes(key)&&(input.image!==undefined||input.images!==undefined)))data[key]=old[key];if(old?.ownerId)data.ownerId=old.ownerId;else if(method==='POST')data.ownerId=user.id;}
 const previousRecord=await env.DB.prepare('SELECT payload FROM auronet_records WHERE id=? AND kind=?').bind(id,kind).first(),previous=previousRecord?await decrypt(env,previousRecord.payload,'record:'+kind+':'+id):null;
 const saved=kind==='content'?await postDocuments.save(env,user,id,null,file,input.removeDocument,previous?.document,document=>saveRecord(env,user,kind,id,{...data,...(document?{document}:{})},version)):await saveRecord(env,user,kind,id,data,version);
 await audit(env,user,`${kind}.${method==='POST'?'create':'update'}`,'success',requestId);
 const followUp=async()=>{if(saved.status==='Published'&&previous?.status!=='Published'&&(kind==='event'||kind==='content'&&saved.visibility==='Public'))try{await memberNotifications.emit(env,{id:(kind==='event'?'event:':'post:')+id,event:kind==='event'?'events':saved.priority==='Top story'?'bulletins':'news',title:saved.title,path:(kind==='event'?'/events/':'/posts/')+id+'/',sourceId:id});}catch{console.error('Notification queue needs attention.');}try{await managementBackup(env,user);return true;}catch{await audit(env,user,'management.backup','failed',requestId);return false;}};
 if(kind==='content'&&ctx?.waitUntil){ctx.waitUntil(followUp().catch(()=>console.error('Post follow-up needs attention.')));return json({record:saved,post:await publicPostWithAvatar(env,saved,user),backupPending:true},method==='POST'?201:200);}
 const backupSaved=await followUp();
 return json({record:saved,backupSaved},method==='POST'?201:200);
}
