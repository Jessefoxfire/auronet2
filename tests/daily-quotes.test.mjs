import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAILY_QUOTES,quoteOfDay} from '../server/daily-quotes.js';
test('Quote is stable throughout the India day and changes exactly at midnight IST',()=>{
 const first=quoteOfDay('2026-11-22T18:30:00Z'),last=quoteOfDay('2026-11-23T18:29:59Z'),next=quoteOfDay('2026-11-23T18:30:00Z');
 assert.equal(first.quoteId,last.quoteId);assert.equal(first.quoteDate,'2026-11-23');assert.equal(first.quoteNextUpdateAt,'2026-11-23T18:30:00.000Z');assert.notEqual(first.quoteId,next.quoteId);
});
test('Reviewed quote rotation covers the complete collection before repeating, with author and primary source',()=>{
 const ids=new Set();for(let n=0;n<DAILY_QUOTES.length;n++){const q=quoteOfDay(new Date(Date.UTC(2026,10,23+n)));ids.add(q.quoteId);assert.ok(['The Mother','Sri Aurobindo'].includes(q.quoteAuthor));assert.ok(new URL(q.quoteSourceUrl).hostname.endsWith('sriaurobindoashram.org'));assert.ok(q.quoteSourceTitle);assert.ok(!/\b(war|evil|sin|hatred|violence)\b/i.test(q.quote));}assert.equal(ids.size,DAILY_QUOTES.length);
});
