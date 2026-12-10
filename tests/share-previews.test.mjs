import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './support.mjs';
import {createSharePreviews} from '../server/share-previews.js';

const id='11111111-1111-4111-8111-111111111111',site='https://www.auronet2.com';
const author={id:'author',actor:'actor-author',memberId:'member1',role:'User'};
const reader={id:'reader',actor:'actor-reader',memberId:'member2',role:'User'};
const admin={id:'admin',actor:'actor-admin',memberId:'member3',role:'Admin'};
const apiUrl=site+'/api/share-previews?kind=topic&id='+id;
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
function harness(t){
 const {sqlite,env}=setup();t.after(()=>sqlite.close());
 const fixture={source:{title:'<Draft & "opinion">',ownerActor:author.actor,path:'/chatroom/?topic='+id,imageUrl:'/api/chatroom/topics/'+id+'/banner?v=fixture',image:()=>fixture.jpeg,body:'PRIVATE MESSAGE',contact:'PRIVATE CONTACT'},jpeg:Uint8Array.from([255,216,255,217])};
 const s=createSharePreviews({HttpError,json:(value,status,headers)=>Response.json(value,{status,headers}),readBody:req=>req.json(),exactFields:(data,fields)=>{if(Object.keys(data).some(key=>!fields.includes(key)))throw new HttpError(400,'Unknown field');},rateLimit:async()=>{},encrypt:(_env,data)=>JSON.stringify(data),decrypt:(_env,data)=>JSON.parse(data),loadSource:(_env,kind,sourceId)=>kind==='topic'&&sourceId===id?fixture.source:null});
 const get=async(user=author)=>(await s.api(new Request(apiUrl),env,user)).json();
 const put=(fields,user=author)=>s.api(new Request(site+'/api/share-previews',{method:'PUT',body:JSON.stringify({kind:'topic',id,...fields})}),env,user);
 const page=(url,method='GET')=>s.publicPage(new Request(url,{method}),env,new URL(url).pathname);
 const publish=async()=>{
  const {candidate}=await get();
  const result=await put({enabled:true,confirm:true,version:candidate.version});
  return (await result.json()).preview;
 };
 return {get,put,page,publish,fixture};
}

test('Author-only explicit opt-in shows locally reviewable title/image and rejects stale consent',async t=>{
 const {get,put,fixture}=harness(t);
 const {candidate,preview,canPublish}=await get();
 assert.equal(preview,null);assert.equal(canPublish,true);
 assert.equal(candidate.title,fixture.source.title);assert.equal(candidate.imageUrl,fixture.source.imageUrl);
 assert.notEqual(candidate.version,'');
 assert.deepEqual(await get(reader),{canPublish:false,candidate:null,preview:null});
 await assert.rejects(get({isPublic:true}),{status:403});
 await assert.rejects(put({enabled:true,confirm:true,version:candidate.version},reader),{status:403});
 await assert.rejects(put({enabled:true,confirm:true,version:candidate.version},admin),{status:403});
 await assert.rejects(put({enabled:true,version:candidate.version}),{status:400});
 await assert.rejects(put({enabled:true,confirm:true}),{status:409});
 fixture.jpeg=Uint8Array.from([255,216,2,255,217]);
 await assert.rejects(put({enabled:true,confirm:true,version:candidate.version}),{status:409});
 const latest=(await get()).candidate;
 fixture.source.title='Unreviewed edit';
 await assert.rejects(put({enabled:true,confirm:true,version:latest.version}),{status:409});
});

test('A public card publishes only the approved immutable text/image and revocation invalidates both URLs',async t=>{
 const {get,put,page,publish,fixture}=harness(t);
 const preview=await publish();assert.match(preview.url,/\/share\/preview\/t-/);
 const response=await page(preview.url),html=await response.text();
 assert.equal(response.status,200);
 assert.match(response.headers.get('x-robots-tag'),/noindex/);
 assert.match(html,/<meta property="og:title" content="&lt;Draft &amp; &quot;opinion&quot;&gt;">/);
 assert.match(html,/<h1>&lt;Draft &amp; &quot;opinion&quot;&gt;<\/h1>/);
 assert.doesNotMatch(html,/\/api\/chatroom|PRIVATE|&lt;script/);
 const image=await page(preview.imageUrl);
 assert.equal(image.headers.get('content-type'),'image/jpeg');assert.equal(image.headers.get('cross-origin-resource-policy'),'cross-origin');
 assert.deepEqual(new Uint8Array(await image.arrayBuffer()),fixture.jpeg);
 assert.equal(await (await page(preview.url,'HEAD')).text(),'');
 assert.equal((await page(preview.url,'POST')).status,405);
 assert.deepEqual((await get(reader)).preview,preview);
 fixture.source.title='Unpublished edit';fixture.jpeg=Uint8Array.from([255,216,3,255,217]);
 assert.doesNotMatch(await (await page(preview.url)).text(),/Unpublished edit/);
 assert.deepEqual(new Uint8Array(await (await page(preview.imageUrl)).arrayBuffer()),Uint8Array.from([255,216,255,217]));
 await assert.rejects(put({enabled:false},reader),{status:403});
 await put({enabled:false});assert.equal((await page(preview.url)).status,404);assert.equal((await page(preview.imageUrl)).status,404);
 const republished=await publish();
 assert.notEqual(republished.url,preview.url);assert.equal((await page(preview.url)).status,404);
 fixture.source=null;assert.equal((await page(republished.url)).status,404);assert.equal((await page(republished.imageUrl)).status,404);
});

test('A source that cannot offer a bounded local JPEG yields only the reviewed title',async t=>{
 const {get,page,publish,fixture}=harness(t);
 fixture.jpeg=new Uint8Array(300001);
 assert.equal((await get()).candidate.imageUrl,undefined);
 const preview=await publish();
 assert.equal(preview.imageUrl,undefined);
 assert.doesNotMatch(await (await page(preview.url)).text(),/og:image/);
 assert.equal((await page(preview.url+'image.jpg')).status,404);
 fixture.source.ownerActor=reader.actor;
 assert.equal((await page(preview.url)).status,404);
});
