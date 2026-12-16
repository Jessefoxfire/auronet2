import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAILY_QUOTES,quoteOfDay} from '../server/daily-quotes.js';
import fs from 'node:fs';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';
test('Quote is stable throughout the India day and changes exactly at midnight IST',()=>{
 const first=quoteOfDay('2026-11-22T18:30:00Z'),last=quoteOfDay('2026-11-23T18:29:59Z'),next=quoteOfDay('2026-11-23T18:30:00Z');
 assert.equal(first.quoteId,last.quoteId);assert.equal(first.quoteDate,'2026-11-23');assert.equal(first.quoteNextUpdateAt,'2026-11-23T18:30:00.000Z');assert.notEqual(first.quoteId,next.quoteId);
});
test('Reviewed quote rotation covers the complete collection before repeating, with author and primary source',()=>{
 const ids=new Set();for(let n=0;n<DAILY_QUOTES.length;n++){const q=quoteOfDay(new Date(Date.UTC(2026,10,23+n)));ids.add(q.quoteId);assert.ok(['The Mother','Sri Aurobindo'].includes(q.quoteAuthor));assert.ok(new URL(q.quoteSourceUrl).hostname.endsWith('sriaurobindoashram.org'));assert.ok(q.quoteSourceTitle);assert.ok(!/\b(war|evil|sin|hatred|violence)\b/i.test(q.quote));}assert.equal(ids.size,DAILY_QUOTES.length);
});
test('The supplied nature quote appears only on 17 December in India, then normal rotation resumes',()=>{
 const before=quoteOfDay('2026-12-16T18:29:59Z'),first=quoteOfDay('2026-12-16T18:30:00Z'),last=quoteOfDay('2026-12-17T18:29:59Z'),after=quoteOfDay('2026-12-17T18:30:00Z');
 assert.notEqual(before.quoteId,first.quoteId);assert.equal(first.quoteId,'community-2026-12-17');assert.equal(first.quoteDate,'2026-12-17');assert.equal(first.quote,last.quote);
 assert.match(first.quote,/^Reminder that we live on a planet where trees warn each other/);assert.match(first.quote,/the first thing the earth does is grow flowers\.$/);assert.equal(first.quoteAuthor,'Author unknown');assert.equal(first.quoteSourceUrl,'');
 assert.equal(first.quoteNextUpdateAt,'2026-12-17T18:30:00.000Z');assert.ok(DAILY_QUOTES.some(quote=>quote.id===after.quoteId));
});
test('The scheduled quote renders without attributing it to the Mother or linking an absent source',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-17T06:00:00Z')});
 const h=setup(),shell='<html><head></head><body><blockquote data-daily-quote></blockquote></body></html>',worker=createWorker({assets:{'/index.html':{type:'text/html',body:Buffer.from(shell).toString('base64')}},routes:{'/':'/index.html'},privateData:{groups:[]}});
 try{
  const response=await worker.fetch(new Request('https://community.test/',{headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':h.env.OWNER_EMAIL}}),h.env,{}),html=await response.text();assert.equal(response.status,200);assert.ok(html.includes('Reminder that we live on a planet'));assert.ok(html.includes('<cite>Author unknown</cite>'));assert.ok(!html.includes('<cite><a'));
 }finally{h.sqlite.close();}
});
test('The initial page already contains today’s quote and source before any client request runs',async()=>{
 const h=setup(),shell=fs.readFileSync('web/index.html','utf8'),worker=createWorker({assets:{'/index.html':{type:'text/html',body:Buffer.from(shell).toString('base64')}},routes:{'/':'/index.html'},privateData:{groups:[],eventsSeed:{events:[]}}});
 const headers={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':h.env.OWNER_EMAIL};
 try{
  assert.ok(!shell.includes('<p>In progress lies true joy.</p>'));
  const response=await worker.fetch(new Request('https://community.test/',{headers}),h.env,{});assert.equal(response.status,200);
  const html=await response.text(),quote=quoteOfDay(),block=html.match(/<blockquote\b[^>]*data-daily-quote[^>]*>[\s\S]*?<\/blockquote>/)?.[0];assert.ok(block);
  const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  assert.ok(block.includes('<p>'+escape(quote.quote)+'</p>'));assert.ok(block.includes('data-quote-date="'+quote.quoteDate+'"'));assert.ok(block.includes(quote.quoteSourceUrl));assert.ok(block.includes(quote.quoteAuthor));
  const daily=await(await worker.fetch(new Request('https://community.test/api/site-copy',{headers}),h.env,{})).json();assert.equal(daily.quote,quote.quote);
 }finally{h.sqlite.close();}
});
