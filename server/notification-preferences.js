/* Email and push preferences remain encrypted and account-owned. */
export function createNotificationPreferences({push,mail,HttpError,json,readBody,exactFields,encrypt,decrypt,telegramReplies}){
 const site='https://auronet2-private.vercel.app',events=['approval','reactions','comments','news','events','bulletins','applications','activity'];
 const key=id=>'notification-preferences:'+id,clean=value=>String(value||'').replace(/[\r\n]/g,' ').trim();
 const defaults=(owner,env={})=>({events:Object.fromEntries(events.map(event=>[event,{email:event==='approval'||event==='applications'&&owner||event==='activity'&&owner&&env.OWNER_ACTIVITY_ALERTS==='enabled',push:event==='activity'&&owner&&env.OWNER_ACTIVITY_ALERTS==='enabled'}]))});
 function validate(input,owner=false){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Check your notification preferences.');exactFields(input,['events']);
  if(!input.events||typeof input.events!=='object'||Array.isArray(input.events))throw new HttpError(400,'Choose your email notifications.');
  exactFields(input.events,events);const result={events:{}};
  for(const event of events){const value=input.events[event]||(['comments','activity'].includes(event)?{email:false,push:false}:null);if(!value||typeof value!=='object'||Array.isArray(value))throw new HttpError(400,'Choose email for each notification.');exactFields(value,['email','push']);if(typeof value.email!=='boolean')throw new HttpError(400,'Choose email for each notification.');if(value.push!==undefined&&typeof value.push!=='boolean')throw new HttpError(400,'Choose phone notifications for each event.');if(event==='approval'&&value.push)throw new HttpError(400,'Account approval is sent by email before phone notifications can be enabled.');if(['applications','activity'].includes(event)&&!owner&&(value.email||value.push))throw new HttpError(403,'Site-wide alerts are for the site owner.');result.events[event]={email:value.email,push:value.push===true};}return result;
 }
 async function read(env,member){
  const owner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),row=await env.DB.prepare('SELECT value FROM auronet_settings WHERE key=?').bind(key(member.id)).first(),fallback=defaults(owner,env);
  if(!row)return fallback;const saved=await decrypt(env,row.value,key(member.id));
  return {events:Object.fromEntries(events.map(event=>[event,{email:['applications','activity'].includes(event)&&!owner?false:typeof saved.events?.[event]?.email==='boolean'?saved.events[event].email:fallback.events[event].email,push:event==='approval'||['applications','activity'].includes(event)&&!owner?false:typeof saved.events?.[event]?.push==='boolean'?saved.events[event].push:fallback.events[event].push}]))};
 }
 async function save(env,member,prefs){const owner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),value=validate(prefs,owner);await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(member.id),await encrypt(env,{...value,updatedAt:Date.now()},key(member.id))).run();return value;}
 async function notify(env,kind,member,ctx){
  try{if(kind==='approved'||kind==='welcome')await notify(env,'joined',member,ctx);const ownerEvent=kind==='received'||kind==='joined',event=ownerEvent?'applications':'approval',recipient=ownerEvent?await env.DB.prepare('SELECT * FROM auronet_members WHERE email=?').bind(env.OWNER_EMAIL.trim().toLowerCase()).first():member,prefs=recipient?await read(env,recipient):defaults(ownerEvent,env);
   const result=prefs.events[event].email||kind==='joined'?await mail.notify(env,kind,member,ctx):{state:'Disabled'};if(recipient&&(prefs.events[event].push||ownerEvent&&prefs.events.activity.push)&&push){const work=push.enqueue(env,{id:'account:'+kind+':'+member.id+':'+member.version,memberId:recipient.id,event:ownerEvent&&prefs.events.activity.push?'activity':event,path:ownerEvent?'/moderation/':'/'}).then(jobs=>Promise.allSettled(jobs.map(key=>push.deliver(env,key))));if(ctx?.waitUntil)ctx.waitUntil(work.catch(()=>{}));else await work;}return result;
  }catch{return {state:'Needs attention'};}
 }
 async function emit(env,{id,event,title,path,ownerId='',sourceId=''}){
  if(!['reactions','comments','news','events','bulletins'].includes(event)||!id||!/^\/(?:posts|events)\/[A-Za-z0-9_-]+\/$|^\/news-notes\/\?issue=\d+$/.test(path))return;
  const telegram=telegramReplies?.emit(env,{id,event,path,ownerId}).catch(()=>console.warn('Telegram reply alert could not be prepared.'));
  const members=(await env.DB.prepare("SELECT * FROM auronet_members WHERE status='Approved' ORDER BY id LIMIT 500").all()).results;
  const pushJobs=[];const version=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(n=>n.toString(16).padStart(2,'0')).join('');
  for(const member of members){if(ownerId&&member.provider_user_id!==ownerId)continue;
   const prefs=await read(env,member),siteOwner=member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase(),emailEvent=siteOwner&&prefs.events.activity.email&&!env.__activityActions?.length?'activity':event==='bulletins'&&!prefs.events.bulletins.email?'news':event;
   const text=['reactions','comments'].includes(event)?`${event==='comments'?'Someone commented on':'Someone reacted to'} your post on Auronet2.\n\nView your post: ${site}${path}`:`${clean(title)}\n\nRead on Auronet2: ${site}${path}`,subject=event==='comments'?'Someone commented on your Auronet2 post':event==='reactions'?'Someone reacted to your Auronet2 post':event==='events'?'A new community event on Auronet2':event==='bulletins'?'Auronet2 community bulletin':'New on Auronet2';
   const pushEvent=siteOwner&&prefs.events.activity.push&&!env.__activityActions?.length?'activity':event==='bulletins'&&!prefs.events.bulletins.push?'news':event;if(push&&prefs.events[pushEvent].push&&!(env.__activityActions?.length&&member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase()&&prefs.events.activity.push))pushJobs.push(...await push.enqueue(env,{id,memberId:member.id,event:pushEvent,path,sourceId:pushEvent==='activity'?'':sourceId}));
   if(prefs.events[emailEvent].email&&!(env.__activityActions?.length&&member.email.toLowerCase()===env.OWNER_EMAIL.trim().toLowerCase()&&prefs.events.activity.email))await mail.enqueue(env,'activity',{...member,version,notification:{event:emailEvent,title:subject,text,path,sourceId:emailEvent==='activity'?'':sourceId}});
  }
  for(let i=0;i<pushJobs.length;i+=4)await Promise.allSettled(pushJobs.slice(i,i+4).map(key=>push.deliver(env,key)));await mail.retry(env,false);await telegram;
 }
 async function activity(env,{id,user,actions,path}){
  const member=await env.DB.prepare("SELECT * FROM auronet_members WHERE email=? AND status='Approved'").bind(env.OWNER_EMAIL.trim().toLowerCase()).first();if(!member||member.role!=='Admin')return;
  const prefs=await read(env,member);if(!prefs.events.activity.email&&!prefs.events.activity.push)return;
  const labels={'content.publish':'published a post','content.create':'created a post','content.update':'edited a post','content.remove':'removed a post','source-news.publish':'published news','post.comment.add':'added a comment','post.comment.edit':'edited a comment','post.comment.remove':'removed a comment','post.react':'updated a reaction','event.create':'created an event','event.update':'updated an event','event.remove':'removed an event','market.create':'created a listing','market.update':'updated a listing','market.remove':'removed a listing','group.create':'created a group','group.update':'updated a group or its documents','carousel.publish':'submitted a community photo','carousel.remove':'removed a community photo','news-source.create':'created a news source','news-source.update':'updated a news source','stories.posts.import':'imported community posts','stories.documents.import':'added group documents','suggestion.submit':'sent a suggestion'};
  const match=path.match(/^\/api\/(?:posts|content)\/([a-f0-9-]{36})/),market=path.match(/^\/api\/marketplace\/([a-f0-9-]{36})/),external=path.match(/^\/api\/external-news\/([a-f0-9-]{36})/),group=path.match(/^\/api\/community-groups\/([a-f0-9-]{36})/),target=actions.includes('suggestion.submit')?'/admin/suggestions/':group?'/groups/'+group[1]+'/':external?'/news/'+external[1]+'/':match?'/posts/'+match[1]+'/':market?'/buy-sell-donate/?listing='+market[1]:path.startsWith('/api/marketplace')?'/buy-sell-donate/':path.startsWith('/api/events')?'/events/':path.startsWith('/api/community-groups')?'/groups/':'/';
  const title='New activity on Auronet2',text=clean(user.name)+' '+actions.map(action=>labels[action]||'updated the community').join(' and ')+'.\n\nOpen Auronet2: '+site+target,version=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('activity:'+id)))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(prefs.events.activity.email&&!actions.includes('suggestion.submit')){await mail.enqueue(env,'activity',{...member,version,notification:{event:'activity',title,text,path:target}});await mail.retry(env,false);}
  if(push&&prefs.events.activity.push){const jobs=await push.enqueue(env,{id:'activity:'+id,memberId:member.id,event:'activity',path:target});await Promise.allSettled(jobs.map(key=>push.deliver(env,key)));}
 }
 async function api(request,env,user,path){
  if(user.isPublic)throw new HttpError(403,'An approved account is required.');
  const member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(user.memberId).first();if(!member)throw new HttpError(403,'Your account could not be found.');
  if(path==='/api/notification-preferences'&&request.method==='GET')return json({preferences:await read(env,member),owner:user.isOwner,emailConfigured:mail.configured(env),...(telegramReplies?{telegram:await telegramReplies.status(request,env,user)}:{})});
  if(path==='/api/notification-preferences'&&request.method==='PUT'){const input=await readBody(request,4096);return json({preferences:await save(env,member,input)});}
  throw new HttpError(404,'Not found.');
 }
 return {api,notify,emit,save,read,activity};
}
