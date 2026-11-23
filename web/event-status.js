/* Calendar status follows the India calendar day; recurrence is not an end date. */
(() => {
 const key=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
 function status(event,now=new Date()) {
  const today=key(now),start=key(event.startsAt),end=event.endsAt?key(event.endsAt):start,nowMs=new Date(now).getTime();
  if(event.endsAt&&Date.parse(event.endsAt)<nowMs)return {label:'Completed',tone:'completed'};
  if(event.endsAt&&end<today)return {label:'Completed',tone:'completed'};
  if(start>today)return {label:'Upcoming',tone:'upcoming'};
  if(event.repeated)return {label:'Recurring',tone:'recurring'};
  if(event.endsAt&&Date.parse(event.startsAt)<=nowMs&&Date.parse(event.endsAt)>=nowMs)return {label:'Ongoing',tone:'ongoing'};
  if(end<today)return {label:'Completed',tone:'completed'};
  return end>today?{label:'Ongoing',tone:'ongoing'}:{label:'Today',tone:'today'};
 }
 const source=event=>{try{const u=new URL(event.sourceUrl);return u.hostname==='aiis.auroville.org.in'?'Auroville events':u.hostname.endsWith('auroville.org')&&/1158|news|notes|\.pdf/i.test(u.href)?'News & Notes':'Community listing';}catch{return 'Community listing';}};
 window.AuroEventStatus={status,source};
})();
