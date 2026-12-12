import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
import {createNewsCard} from '../server/news-card.js';
const card=createNewsCard(JSON.parse(fs.readFileSync('server/news-card-font.json','utf8')));
test('Bulletin images are valid full-size PNGs with readable title metadata and substantial headline lettering',async()=>{
 const title='Padmanabhan Resigns from Land Board: Personal Reasons',image=Buffer.from(await card.render(title));assert.deepEqual([...image.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(image.readUInt32BE(16),1200);assert.equal(image.readUInt32BE(20),630);assert.ok(image.includes(Buffer.from(title)));
 const data=[];for(let at=8;at<image.length;){const size=image.readUInt32BE(at),type=image.toString('ascii',at+4,at+8);if(type==='IDAT')data.push(image.subarray(at+8,at+8+size));at+=size+12;}
 const pixels=inflateSync(Buffer.concat(data));assert.equal(pixels.length,630*(1200*3+1));let lettering=0;for(let y=182;y<510;y++)for(let x=64;x<1136;x++){const at=y*3601+1+x*3;if(pixels[at]<80&&pixels[at+1]<110&&pixels[at+2]<130)lettering++;}assert.ok(lettering>25000);assert.ok(image.length<200000);
});
test('Long headlines and unbroken words fit within the bulletin card',()=>{
 for(const title of [('A detailed community update about services and planning ').repeat(5).slice(0,180),'W'.repeat(180),'François and Rosanna: community memories — a tribute']){const {size,lines}=card.layout(title);assert.ok(lines.length*size*1.22<=350);assert.ok(size>=36);assert.equal(lines.join('').replace(/\s/g,''),title.replace(/\s/g,''));}
});
