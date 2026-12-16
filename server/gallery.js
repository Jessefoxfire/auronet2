// Only the Gallery server may redeem grants. It sends scrypt digests and
// one-way recovery HMACs. No plaintext credentials or member emails cross.
export function galleryService({HttpError,readBody,json,rateLimit,digest,exactFields}){
 const pin='ae8182e7ca91a37bcbd60b31e236758afa79d2c8fa736deea653815bbe6f2b49';
 const token=/^[A-Za-z0-9_-]{43}$/;
 const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const sha=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
 const requireValue=(v,status=400)=>{if(!v)throw new HttpError(status,'The Gallery request could not be completed.');};
 async function approve(request,env,user){
  requireValue(!user.isPublic&&user.memberId&&['Admin','Moderator','User'].includes(user.role),403);
  await rateLimit(env,user,'gallery-consent',8);
  const data=await readBody(request,512);
  exactFields(data,['challenge','state']);
  requireValue(token.test(data.challenge)&&token.test(data.state));
  const code=encode(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('INSERT INTO gallery_grants VALUES(?,?,?,?)').bind(await digest(env,'grant:'+code),data.challenge,user.memberId,Date.now()+60000).run();
  return json({location:'https://the-gallery-kappa.vercel.app/api/visit?code='+code+'&state='+data.state});
 }
 async function backend(request,env){
  const secret=request.headers.get('x-gallery-key')||'';
  requireValue(request.method==='POST'&&token.test(secret)&&Array.from(await sha(secret),n=>n.toString(16).padStart(2,'0')).join('')===pin,403);
  const d=await readBody(request,4096),now=Date.now();
  const sql=(q,...params)=>env.DB.prepare(q).bind(...params);
  const active=m=>m?.status==='Approved'&&(m.id==='owner'||env.RESIDENT_ACCESS==='enabled');
  let account=d.account;
  if(['lookup','signup','login','reset','exchange'].includes(d.action)){
   await rateLimit(env,{id:'gallery:'+d.ip},'gallery-auth',30,600);
   if(d.action!=='exchange'){
    requireValue(/^g-[\w-]{43}$/.test(account));
    if(d.action==='lookup'){
     await rateLimit(env,{id:account},'gallery-login',12,600);
     const row=await sql('SELECT password_hash AS passwordHash,recovery_hash AS recoveryHash FROM gallery_accounts WHERE id=? AND member IS NULL',account).first();
     return json(row||{});
    }
    requireValue(/^scrypt-v1\$[\w-]{43}\$[\w-]{86}$/.test(d.passwordHash));
    if(d.action!=='login')requireValue(token.test(d.recoveryHash));
   }
   await env.DB.batch([sql('DELETE FROM gallery_grants WHERE expires<=?',now),sql('DELETE FROM gallery_sessions WHERE expires<=?',now),sql('DELETE FROM gallery_events WHERE expires<=?',now),sql('DELETE FROM gallery_visits WHERE seen<?',now-30000)]);
   if(d.action==='exchange'){
    requireValue(token.test(d.code)&&token.test(d.verifier));
    const grant=await sql('DELETE FROM gallery_grants WHERE code=? AND challenge=? AND expires>? RETURNING member',await digest(env,'grant:'+d.code),encode(await sha(d.verifier)),now).first();
    requireValue(grant,403);
    const member=await sql('SELECT id,status FROM auronet_members WHERE id=?',grant.member).first();
    requireValue(active(member),403);
    account='a-'+await digest(env,'gallery-account:'+member.id);
    await sql('INSERT OR IGNORE INTO gallery_accounts(id,member,profile,created) VALUES(?,?,?,?)',account,member.id,JSON.stringify(d.profile),now).run();
   }else if(d.action==='signup'){
    const row=await sql('INSERT OR IGNORE INTO gallery_accounts(id,password_hash,recovery_hash,profile,created) VALUES(?,?,?,?,?) RETURNING id',account,d.passwordHash,d.recoveryHash,JSON.stringify(d.profile),now).first();
    requireValue(row,409);
   }else if(d.action==='reset'){
    requireValue(await sql('UPDATE gallery_accounts SET password_hash=?,recovery_hash=? WHERE id=? AND recovery_hash=? RETURNING id',d.passwordHash,d.recoveryHash,account,d.previousHash).first(),403);
    await env.DB.batch([sql('DELETE FROM gallery_sessions WHERE account=?',account),sql('DELETE FROM gallery_visits WHERE account=?',account)]);
   }
   requireValue(token.test(d.session));
   const login=await sql('INSERT INTO gallery_sessions SELECT ?,id,? FROM gallery_accounts WHERE id=? AND (member IS NOT NULL OR password_hash=?) RETURNING account',d.session,now+14*86400000,account,d.passwordHash||'').first();
   requireValue(login,403);
  }
  requireValue(token.test(d.session),401);
  const row=await sql('SELECT a.id,a.member,a.profile,m.status FROM gallery_sessions s JOIN gallery_accounts a ON a.id=s.account LEFT JOIN auronet_members m ON m.id=a.member WHERE s.token=? AND s.expires>?',d.session,now).first();
  if(!row||row.member&&!active({status:row.status,id:row.member})){
   await sql('DELETE FROM gallery_sessions WHERE token=?',d.session).run();
   throw new HttpError(401,'Sign in again.');
  }
  account=row.id;
  if(d.action==='logout'||d.action==='leave'){
   await sql('DELETE FROM gallery_visits WHERE token=?',d.session).run();
   if(d.action==='logout')await sql('DELETE FROM gallery_sessions WHERE token=?',d.session).run();
   return json({ok:true});
  }
  if(d.action==='save'){
   await sql('UPDATE gallery_accounts SET profile=? WHERE id=?',JSON.stringify(d.profile),account).run();
   row.profile=JSON.stringify(d.profile);
  }
  if(d.action==='host'){
   await rateLimit(env,{id:account},'gallery-event',6,3600);
   await sql('INSERT INTO gallery_events VALUES(?,?,0,?)',d.space,account,now+4*3600000).run();
   return json({space:d.space});
  }
  if(d.action==='sync'||d.action==='slide'){
   let event=null;
   if(d.space!=='gallery'){
    if(d.action==='slide')requireValue(await sql('UPDATE gallery_events SET slide=? WHERE id=? AND host=? AND expires>? RETURNING id',d.slide,d.space,account,now).first(),403);
    const e=await sql('SELECT host,slide FROM gallery_events WHERE id=? AND expires>?',d.space,now).first();
    requireValue(e,404);
    event={host:e.host===account,slide:e.slide};
   }
   await sql('INSERT INTO gallery_visits VALUES(?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET token=excluded.token,space=excluded.space,pose=excluded.pose,seen=excluded.seen WHERE gallery_visits.seen<=?',account,d.session,d.space,JSON.stringify(d.pose),now,now-350).run();
   const {results}=await sql('SELECT v.account,v.pose,a.profile FROM gallery_visits v JOIN gallery_accounts a ON v.account=a.id WHERE space=? AND seen>? AND v.account<>? ORDER BY seen DESC LIMIT 24',d.space,now-12000,account).all();
   const visitor=id=>digest(env,'visitor:'+d.space+':'+Math.floor(now/86400000)+':'+id);
   return json({event,self:await visitor(account),people:await Promise.all(results.map(async r=>{const {name,avatar,tint,look}=JSON.parse(r.profile);
    const visible={id:await visitor(r.account),...JSON.parse(r.pose),name,avatar,tint};
    if(look){
     const {skin,beard,moustache,hair,hat,outfit,trousers,shirt}=look;
     visible.look={skin,beard,moustache,hair,hat,outfit,trousers,shirt};
    }
    return visible;}))});
  }
  return json({provider:row.member?'Auronet2':'Gallery',profile:JSON.parse(row.profile)});
 }
 return {approve,backend};
}
