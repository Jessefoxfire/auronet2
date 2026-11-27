/* A registered-user total, not an online-presence count. */
(() => {
 const root=document.querySelector('.site-header');if(!root)return;
 const bar=document.createElement('div');bar.className='community-live-strip';bar.hidden=true;
 bar.innerHTML='<div class="container community-live-inner"><div class="community-total" aria-label="Total registered users"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18v-5m5 5V8m5 10V5m5 13V2"/></svg><span>Total users</span><strong data-user-total>—</strong></div><div class="community-counter-track" aria-hidden="true"><span>OUR COMMUNITY, GROWING TOGETHER</span></div><a href="/notifications/" class="community-notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6"/></svg><span>Notifications</span></a></div>';
 root.after(bar);let busy=false,timer;
 async function refresh(){if(busy||document.hidden)return;busy=true;try{const result=await window.AuroSecurity.request('/api/community-stats');if(!Number.isSafeInteger(result.totalUsers)||result.totalUsers<0)throw Error();const count=bar.querySelector('[data-user-total]'),value=result.totalUsers.toLocaleString();if(count.textContent!==value){count.textContent=value;count.classList.remove('counter-updated');void count.offsetWidth;count.classList.add('counter-updated');}bar.hidden=false;bar.removeAttribute('data-stale');}catch{bar.setAttribute('data-stale','');bar.title='Total could not be refreshed. Reconnect to update.';}finally{busy=false;}}
 window.AuroSecurity.ready.then(session=>{if(!session.authenticated||session.role==='Visitor')return;refresh();timer=setInterval(refresh,60000);});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&timer)refresh();});
 window.addEventListener('pagehide',()=>{clearInterval(timer);timer=null;});
 window.addEventListener('pageshow',event=>{if(event.persisted&&window.AuroSecurity.session?.authenticated&&!timer){refresh();timer=setInterval(refresh,60000);}});
})();
