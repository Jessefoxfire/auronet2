import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';

const site='https://www.auronet2.com',id='11111111-1111-4111-8111-111111111111';
const route='/posts/'+id+'/',landing='/share/post/'+id+'/',imageRoute='/share/post-image/'+id+'.jpg';
const file='/post-media/'+'e'.repeat(64)+'.jpg';
function fixture(t){
 const {env,sqlite}=setup();t.after(()=>sqlite.close());
 const app=createWorker({assets:{'/session-resume.html':{type:'text/html',body:readFileSync('web/session-resume.html').toString('base64')},'/assets/pwa/icon-512.png':{type:'image/png',body:readFileSync('web/assets/pwa/icon-512.png').toString('base64')}},routes:{},privateData:{groups:[]}});
 const read=(path,method='GET',headers={})=>app.fetch(new Request(site+path,{method,headers}),env,{});
 const record={title:'Craft & community <today>',body:'Keep this post body behind sign-in',ownerId:'another-member',status:'Published',visibility:'Public',group:'',image:file,document:{name:'private.pdf'}};
 async function save(fields={},version=1){const payload=await encrypt(env,{...record,...fields},'record:content:'+id);
  sqlite.prepare("INSERT INTO auronet_records VALUES (?,'content',?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,version=excluded.version").run(id,payload,version,Date.now(),'another-member');}
 return {env,sqlite,save,read};
}
test('An old and a fresh community-wide post link both return the current escaped headline and photo without exposing the body',async t=>{
 const f=fixture(t);await f.save();await f.env.BUCKET.put(file.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));
 for(const suffix of ['', '?card=1', '?card=1&v=1']){
  const res=await f.read(route+suffix);assert.equal(res.status,200);assert.match(res.headers.get('x-robots-tag'),/noindex/);
  const html=await res.text();assert.match(html,/og:title" content="Craft &amp; community &lt;today&gt;"/);assert.match(html,/og:image" content="https:\/\/www\.auronet2\.com\/share\/post-image\//);assert.doesNotMatch(html,/Keep this post body|another-member|private\.pdf|\/post-media\/|Sign in \| AuroNet2/);assert.match(html,/session-resume\.js/);
 }
 const img=await f.read(imageRoute+'?v=1');assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/jpeg');assert.equal(img.headers.get('cross-origin-resource-policy'),'cross-origin');
 assert.ok((await img.arrayBuffer()).byteLength>20);
 assert.equal((await f.read(file)).status,401);
 assert.equal((await f.read('/api/content')).status,401);
 await f.save({title:'Revised craft headline'},2);
 assert.match(await (await f.read(route+'?card=1&v=2')).text(),/Revised craft headline/);
 assert.equal((await f.read(route,'HEAD')).status,200);
 const page=await f.read(landing+'?v=2');assert.equal(page.status,200);assert.equal(page.headers.get('location'),null);
 const preview=await page.text();assert.match(preview,/og:title" content="Revised craft headline"/);
 assert.match(preview,new RegExp('href="'+route+'"'));
 const whatsapp=preview.match(/href="(https:\/\/wa\.me\/\?text=[^"]+)"/);
 assert.ok(whatsapp);const composer=new URL(whatsapp[1]);
 assert.equal(composer.pathname,'/');
 assert.equal(composer.searchParams.get('text'),site+landing+'?v=2');
 assert.equal(composer.searchParams.has('phone'),false);
 const [nativeTag]=preview.match(/<a [^>]*href="whatsapp:\/\/send\?text=[^"]+"[^>]*>Open WhatsApp app<\/a>/)||[];
 assert.ok(nativeTag);
 assert.doesNotMatch(nativeTag,/target="_blank"/);
 const appLink=new URL(nativeTag.match(/href="([^"]+)"/)[1]);
 assert.equal(appLink.protocol,'whatsapp:');assert.equal(appLink.hostname,'send');
 assert.equal(appLink.searchParams.get('text'),site+landing+'?v=2');
 assert.equal(appLink.searchParams.has('phone'),false);
 assert.match(preview,/Use WhatsApp Web/);
 const [tgTag]=preview.match(/<a [^>]*href="tg:\/\/msg_url\?url=[^"]+"[^>]*>Open Telegram app<\/a>/)||[];
 assert.ok(tgTag);assert.doesNotMatch(tgTag,/target=/);
 const tgApp=new URL(tgTag.match(/href="([^"]+)"/)[1]);
 assert.equal(tgApp.searchParams.get('url'),site+landing+'?v=2');
 assert.equal(tgApp.searchParams.has('text'),false);
 const tgPage=new URL(preview.match(/href="(https:\/\/t\.me\/share\/url\?url=[^"]+)"/)[1]);
 assert.equal(tgPage.searchParams.get('url'),site+landing+'?v=2');
 assert.match(preview,/readonly value="https:\/\/www\.auronet2\.com\/share\/post\//);
 assert.doesNotMatch(preview.replace('<script src="/button-feedback.js" defer></script>',''),/<script|Isolated member-only|Keep this post body|another-member|private\.pdf/);
 assert.equal((await f.read(landing,'HEAD')).status,200);
});
test('Missing photos use the Auronet2 logo with the real title; private, grouped, archived and unknown posts stay generic',async t=>{
 const f=fixture(t);await f.save();
 const logo=await f.read('/assets/pwa/icon-512.png');assert.equal(logo.status,200);assert.equal(logo.headers.get('cross-origin-resource-policy'),'cross-origin');
 const html=await (await f.read(route)).text();assert.match(html,/og:image" content="https:\/\/www\.auronet2\.com\/assets\/pwa\/icon-512\.png"/);assert.match(html,/Craft &amp; community/);
 assert.equal((await f.read(imageRoute)).status,404);
 for(const theme of ['general','arts','power','music']){const illustration=await f.read('/share/illustrations/'+theme+'.jpg');assert.equal(illustration.status,200);assert.equal(illustration.headers.get('cross-origin-resource-policy'),'cross-origin');assert.equal(illustration.headers.get('content-type'),'image/png');assert.deepEqual(new Uint8Array(await illustration.arrayBuffer()),new Uint8Array(readFileSync('web/assets/pwa/icon-512.png')));}
 assert.equal((await f.read('/assets/post-preview-general.jpg')).status,401);
 await f.env.BUCKET.put(file.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));
 for(const fields of [{visibility:'Private'},{group:'group-only'},{status:'Archived'},{status:'Draft'}]){
  await f.save(fields);const res=await f.read(route+'?card=1');assert.equal(res.status,200);const html=await res.text();
  assert.match(html,/Sign in \| AuroNet2/);assert.doesNotMatch(html,/Craft &amp;|post-image/);assert.equal((await f.read(imageRoute)).status,404);assert.equal((await f.read(landing)).status,404);
 }
 const unknown=await f.read('/posts/22222222-2222-4222-8222-222222222222/');assert.match(await unknown.text(),/Sign in \| AuroNet2/);
});
test('Council news share cards use the Auronet2 logo even when the article has a supplied photo',async t=>{
 const f=fixture(t),sourceId='22222222-2222-4222-8222-222222222222',key='news-source:'+sourceId;
 const source=await encrypt(f.env,{name:'Auroville Council',version:1},key);f.sqlite.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').run(key,source);
 await f.env.BUCKET.put(file.slice(1),new Uint8Array(readFileSync('web/assets/ptdc-maze-preview-v1.jpg')));await f.save({sourceId},3);
 const html=await(await f.read(landing+'?v=3')).text();assert.match(html,/og:image" content="https:\/\/www\.auronet2\.com\/assets\/pwa\/icon-512\.png"/);assert.match(html,/og:image:type" content="image\/png"/);assert.match(html,/class="post-preview-site-logo"/);assert.doesNotMatch(html,/share\/post-image|share\/illustrations/);assert.equal((await f.read(imageRoute)).status,404);
 const response=await f.read('/api/share-previews?kind=post&id='+id+'&mode=landing','GET',{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'}),{automaticPreview}=await response.json();assert.equal(automaticPreview.imageUrl,site+'/assets/pwa/icon-512.png');assert.equal(automaticPreview.hasPostImage,false);
});
test('The in-app preview uses the same versioned link as the signed-out landing page',async t=>{
 const f=fixture(t);await f.save({title:'A clear headline'},5);
 const path='/api/share-previews?kind=post&id='+id+'&mode=landing';
 const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
 assert.equal((await f.read(path)).status,401);
 const res=await f.read(path,'GET',owner);assert.equal(res.status,200);const {automaticPreview}=await res.json();
 assert.deepEqual(automaticPreview,{title:'A clear headline',url:site+landing+'?v=5',imageUrl:site+'/assets/pwa/icon-512.png',hasPostImage:false});
 const old=await f.read(path.replace('mode=landing','mode=automatic'),'GET',owner);
 assert.equal((await old.json()).automaticPreview.url,site+route+'?card=1&v=5');
 await f.save({visibility:'Private'},6);assert.equal((await (await f.read(path,'GET',owner)).json()).automaticPreview,null);
});
test('News shares include the bulletin masthead and a versioned headline graphic; cached graphics stay private after archiving',async t=>{
 const f=fixture(t),graphic='/share/news-bulletin/'+id+'.png';await f.save({type:'News'},2);
 const html=await(await f.read(landing+'?v=2')).text();assert.match(html,/Auronet2 News Bulletin/);assert.match(html,/og:site_name" content="Auronet2 News Bulletin"/);assert.ok(html.includes(graphic+'?v=2&amp;layout=1'));assert.match(html,/og:image:width" content="1200"/);assert.match(html,/og:image:height" content="630"/);assert.match(html,/v=2&amp;bulletin=1/);assert.doesNotMatch(html,/Keep this post body|another-member|private\.pdf/);
 const image=await f.read(graphic+'?v=2&layout=1');assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');assert.equal(image.headers.get('cross-origin-resource-policy'),'cross-origin');const bytes=Buffer.from(await image.arrayBuffer());assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),630);assert.ok(bytes.includes(Buffer.from('Craft & community <today>')));assert.equal((await f.read(graphic,'HEAD')).status,200);
 await f.save({type:'News',title:'Revised bulletin headline'},3);const updated=Buffer.from(await(await f.read(graphic+'?v=2&layout=1')).arrayBuffer());assert.ok(updated.includes(Buffer.from('Revised bulletin headline')));assert.ok(!updated.equals(bytes));
 await f.save({type:'News',status:'Archived'},4);assert.equal((await f.read(graphic)).status,404);assert.equal((await f.read(landing)).status,404);
});
