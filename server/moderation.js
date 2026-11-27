export function createModeration({joinSurvey,notifications,HttpError,json,readBody,exactFields,textField,audit,managementBackup,encrypt,decrypt}){
 function allowed(user){if(!['Admin','Moderator'].includes(user.role)||user.isPublic)throw new HttpError(403,'Moderator access is required.');}
 async function api(request,env,user,path,requestId,ctx){
  allowed(user);
  if(path==='/api/moderation/email-notifications'&&request.method==='GET'){const state=await notifications.status(env);return json({configured:state.configured,pending:state.pending,failed:state.entries.filter(e=>e.state==='Failed').length,waiting:state.entries.filter(e=>e.state!=='Failed').length,reason:state.entries.some(e=>e.errorCode==='provider_400')?'Some emails were rejected by the sending relay. Retry after the connection is repaired.':''});}
  if(path==='/api/moderation/email-notifications/retry'&&request.method==='POST'){const input=await readBody(request,32);exactFields(input,[]);return json(await notifications.retry(env));}
  if(path==='/api/moderation/applications'&&request.method==='GET'){
   const {results}=await env.DB.prepare("SELECT m.id,m.name,m.email,m.status,m.version,m.created_at,m.email_verified,m.community,m.country,m.community_status,r.decision,r.note,r.reviewed_at FROM auronet_members m LEFT JOIN auronet_join_reviews r ON r.member_id=m.id WHERE m.role='User' AND m.is_moderator=0 ORDER BY CASE WHEN m.status='Pending' THEN 0 ELSE 1 END,m.created_at LIMIT 500").all();
   const surveys=await joinSurvey.readMany(env,results.map(r=>r.id));
   return json({applications:await Promise.all(results.map(async r=>({id:r.id,survey:surveys.get(r.id)||null,name:r.name,email:r.email,status:r.status==='Pending'?'Pending':r.decision||r.status,version:r.version,submittedAt:r.created_at,reviewDueAt:r.created_at+48*3600000,community:r.community,country:r.country,communityStatus:r.community_status,reviewedAt:r.reviewed_at||null,note:r.note?await decrypt(env,r.note,'join-review:'+r.id):''})))});
  }
  if(/^\/api\/moderation\/applications\/[a-f0-9-]{36}$/.test(path)&&request.method==='PUT'){
   const input=await readBody(request,4096);exactFields(input,['decision','note','version']);if(!['Approved','Declined'].includes(input.decision)||!Number.isSafeInteger(input.version)||input.version<1)throw new HttpError(400,'Choose a review decision.');
   const id=path.split('/').pop(),note=textField(input.note||'',1000),sealed=note?await encrypt(env,note,'join-review:'+id):'';
   const result=await env.DB.prepare("UPDATE auronet_members SET status=?,version=version+1,updated_at=? WHERE id=? AND version=? AND status='Pending' AND role='User' AND is_moderator=0").bind(input.decision==='Approved'?'Approved':'Suspended',Date.now(),id,input.version).run();
   if(!result.meta.changes)throw new HttpError(409,'This application has already been reviewed or changed. Refresh the list.');
   await env.DB.prepare('INSERT INTO auronet_join_reviews (member_id,decision,reviewer_actor,note,reviewed_at) VALUES (?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET decision=excluded.decision,reviewer_actor=excluded.reviewer_actor,note=excluded.note,reviewed_at=excluded.reviewed_at').bind(id,input.decision,user.actor,sealed,Date.now()).run();
   await audit(env,user,'application.'+input.decision.toLowerCase(),'success',requestId);let backupSaved=true;try{await managementBackup(env,user);}catch{backupSaved=false;}
   const member=await env.DB.prepare('SELECT * FROM auronet_members WHERE id=?').bind(id).first(),emailNotification=input.decision==='Approved'?await notifications.notify(env,'approved',member,ctx):null;
   return json({ok:true,decision:input.decision,backupSaved,...(emailNotification?{emailNotification}:{})});
  }throw new HttpError(404,'Not found.');
 }
 return {api,allowed};
}
