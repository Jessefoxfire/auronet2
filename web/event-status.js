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
 function relativeWhen(event,now=new Date()){
  const start=new Date(event.startsAt);if(!Number.isFinite(start.getTime()))return 'Date to be confirmed';
  const days=Math.round((Date.parse(key(start))-Date.parse(key(now)))/86400000);
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',hour12:true}).format(start).replace(':00','').replace(/^0/,'').replace(/\s+/g,' ');
  if(event.repeated&&days<0&&status(event,now).tone!=='completed')return (event.recurrence&&event.recurrence!=='None'&&event.recurrence!=='See schedule'?event.recurrence:'Recurring')+' · '+time;
  const day=days===0?'Today':days===1?'Tomorrow':days>1&&days<7?'In '+days+' days':days===-1?'Yesterday':days< -1&&days> -7?Math.abs(days)+' days ago':new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',...(key(start).slice(0,4)!==key(now).slice(0,4)?{year:'numeric'}:{})}).format(start);
  return day+' at '+time;
 }
 window.AuroEventStatus={status,source,relativeWhen};
})();
