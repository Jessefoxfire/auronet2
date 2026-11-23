import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context={window:{},Intl,Date};vm.runInNewContext(fs.readFileSync('web/event-status.js','utf8'),context);const status=context.window.AuroEventStatus.status;
test('Recent-event dates use conversational India calendar dates and retain accurate times',()=>{
 const when=context.window.AuroEventStatus.relativeWhen,now='2026-11-23T05:00:00Z';
 assert.equal(when({startsAt:'2026-11-23T17:00:00+05:30'},now),'Today at 5 pm');
 assert.equal(when({startsAt:'2026-11-24T20:00:00+05:30'},now),'Tomorrow at 8 pm');
 assert.equal(when({startsAt:'2026-11-25T15:30:00+05:30'},now),'In 2 days at 3:30 pm');
 assert.equal(when({startsAt:'2026-11-24T00:15:00+05:30'},'2026-11-23T18:00:00Z'),'Tomorrow at 12:15 am');
 assert.equal(when({startsAt:'2026-11-21T17:00:00+05:30'},now),'2 days ago at 5 pm');
 assert.equal(when({startsAt:'2026-11-01T09:00:00+05:30',repeated:true,recurrence:'Weekly'},now),'Weekly · 9 am');
});
test('Event tags use India dates, preserve multi-day ongoing events and avoid treating recurring schedules as completed',()=>{
 const now='2026-11-23T05:00:00Z';assert.equal(status({startsAt:'2026-11-23T08:00:00+05:30',endsAt:'2026-11-23T09:00:00+05:30'},now).label,'Completed');assert.equal(status({startsAt:'2026-11-24T09:00:00+05:30'},now).label,'Upcoming');assert.equal(status({startsAt:'2026-11-22T19:00:00+05:30'},now).label,'Completed');assert.equal(status({startsAt:'2026-11-23T16:00:00+05:30'},now).label,'Today');assert.equal(status({startsAt:'2026-11-21T09:00:00+05:30',endsAt:'2026-11-28T17:00:00+05:30'},now).label,'Ongoing');assert.equal(status({startsAt:'2024-01-01T09:00:00+05:30',repeated:true},now).label,'Recurring');assert.equal(status({startsAt:'2026-11-22T09:00:00+05:30'},'2026-11-22T18:30:00Z').label,'Completed');
});
