/* Live counts only. A visible-page heartbeat never extends the authentication idle clock. */
(() => {
 const root=document.querySelector('.site-header');if(!root)return;
 const dial=(kind,label,description)=>'<div class="community-metric community-metric-'+kind+'" title="'+description+'"><div class="community-metric-dial"><svg viewBox="0 0 52 52" aria-hidden="true"><circle class="community-ring-track" cx="26" cy="26" r="22"/><circle class="community-ring-accent" cx="26" cy="26" r="22" pathLength="100" stroke-dasharray="82 18"/></svg><strong data-user-'+kind+'>—</strong></div><div class="community-metric-copy"><span>'+label+'</span><small>'+description+'</small></div></div>';
 const bar=document.createElement('div');bar.className='community-live-strip';bar.hidden=true;
 bar.innerHTML='<div class="container community-live-inner"><div class="community-live-label"><i aria-hidden="true"></i><span data-live-label>LIVE</span></div><div class="community-metrics" aria-label="Community activity">'+dial('total','Total users','Registered members')+dial('online','Now online','Seen in the past 2 minutes')+'</div><div class="community-counter-track" aria-hidden="true"><span>OUR COMMUNITY, GROWING TOGETHER</span></div><a href="/notifications/" class="community-notifications" aria-label="Notification preferences" title="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6"/></svg><span>Notifications</span></a></div>';
 root.after(bar);let busy=false,timer,approved=false;
 function count(kind,value){const node=bar.querySelector('[data-user-'+kind+']'),text=value<1000?value.toLocaleString():new Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1}).format(value);if(node.textContent!==text){node.textContent=text;node.classList.remove('counter-updated');void node.offsetWidth;node.classList.add('counter-updated');}node.parentElement.setAttribute('aria-label',value.toLocaleString()+' '+(kind==='total'?'total users':'members online'));node.dataset.wide=String(value>=1000);}
 function stale(){bar.setAttribute('data-stale','');bar.querySelector('[data-live-label]').textContent='RECONNECTING';bar.querySelector('[data-user-online]').textContent='—';bar.querySelector('[data-user-online]').parentElement.setAttribute('aria-label','Online count temporarily unavailable');bar.title='The live count could not refresh. Reconnect to update.';}
 async function refresh(){
  if(busy||document.hidden||!approved)return;busy=true;
  try{const result=await window.AuroSecurity.request('/api/community-presence',{method:'POST',data:{}});if(!Number.isSafeInteger(result.totalUsers)||result.totalUsers<0||!Number.isSafeInteger(result.onlineUsers)||result.onlineUsers<0||result.onlineUsers>result.totalUsers)throw Error('Invalid count');if(document.hidden||!approved)return;
   count('total',result.totalUsers);count('online',result.onlineUsers);bar.hidden=false;bar.removeAttribute('data-stale');bar.querySelector('[data-live-label]').textContent='LIVE';bar.title='Updates every 30 seconds. Online means seen within the past 2 minutes.';
  }catch{stale();if(window.AuroSecurity.session?.role==='Visitor'){approved=false;stop();bar.hidden=true;}}finally{busy=false;}
 }
 function stop(){clearInterval(timer);timer=null;}
 function start(){if(!approved||document.hidden)return;stop();refresh();timer=setInterval(refresh,30000);}
 window.AuroSecurity.ready.then(session=>{approved=!!session.authenticated&&['Admin','Moderator','User'].includes(session.role);if(approved)start();}).catch(()=>{});
 document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
 window.addEventListener('pagehide',stop);window.addEventListener('pageshow',event=>{if(event.persisted)start();});window.addEventListener('online',()=>{if(approved)start();});window.addEventListener('offline',stale);
 window.addEventListener('auronet:session',event=>{const session=event.detail;if(session?.role==='Visitor'||session?.authenticated===false){approved=false;stop();bar.hidden=true;}});
})();
