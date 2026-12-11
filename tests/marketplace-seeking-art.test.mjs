import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context={window:{}};
vm.runInNewContext(fs.readFileSync('web/marketplace.js','utf8'),context);
const {listingPhoto}=context.window.AuroMarketplace;

test('a two-burner Wanted listing has a decorative two-burner stove cartoon',()=>{
 const artwork=listingPhoto({kind:'Buy',title:'2 burner gas stove'});
 assert.match(artwork,/<svg[^>]*data-seeking-art="stove"[^>]*aria-hidden="true"/);
 assert.equal((artwork.match(/<ellipse[^>]*rx="20"/g)||[]).length,2);
 assert.doesNotMatch(artwork,/🔎/);
});

test('Wanted illustrations match the title first, then the description, with a safe generic fallback',()=>{
 assert.match(listingPhoto({kind:'Buy',title:'Bicycle',description:'Can trade for a stove'}),/data-seeking-art="cycle"/);
 assert.match(listingPhoto({kind:'Buy',title:'Seeking one',description:'Looking for a refrigerator'}),/data-seeking-art="fridge"/);
 const unknown=listingPhoto({kind:'Buy',title:'<img src=x onerror=alert(1)>'});
 assert.match(unknown,/data-seeking-art="parcel"/);
 assert.doesNotMatch(unknown,/onerror/);
});

test('uploaded photos and the Sell/Donate placeholders retain priority',()=>{
 const photo=listingPhoto({kind:'Buy',title:'"Stove"',image:'/marketplace/photos/stove.jpg'});
 assert.match(photo,/^<img src="\/marketplace\/photos\/stove.jpg\?size=card" alt="&quot;Stove&quot;"/);
 assert.doesNotMatch(photo,/<svg/);
 assert.match(listingPhoto({kind:'Sell',title:'Stove'}),/🛍️/);
 assert.match(listingPhoto({kind:'Donate',title:'Stove'}),/🌿/);
});
