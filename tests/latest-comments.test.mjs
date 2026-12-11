import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createWorker,encrypt} from '../server/worker.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.test'};
const member={'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.test'};
const key=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('Latest comments merge both sources, paginate across ties, and check parent access before decrypting comments',async()=>{
 const {env,sqlite}=setup();try{
  env.RESIDENT_ACCESS='enabled';
  const worker=createWorker({assets:{},routes:{},publicAccess:true,privateData:{externalNewsSeed:{excludedStories:[{id:key(9)}]}}});
  const get=(path,identity=member)=>worker.fetch(new Request('https://auronet.test'+path,{headers:identity}),env,{});
  await get('/api/session',owner);
  sqlite.prepare("INSERT INTO auronet_members(id,provider_user_id,email,name,role,status,created_at,updated_at) VALUES(?,?,?,'Member','User','Approved',1,1)").run('member-record','member-id','member@example.test');
  async function post(n,details){
   const id=key(n),payload=await encrypt(env,{title:'Post '+n,status:'Published',visibility:'Public',...details},'record:content:'+id);
   sqlite.prepare("INSERT INTO auronet_records(id,kind,payload,updated_at,updated_by) VALUES(?,'content',?,1,'test')").run(id,payload);
  }
  async function comment(n,parent,{kind='post',visible=true,unreadable=false,stamp=1}={}){
   const id=key(n),payload=unreadable?'NOT VALID CIPHERTEXT':await encrypt(env,{author:'Author',text:'Comment '+n,internal:'must not be returned'},kind+'-comment:'+id);
   sqlite.prepare(`INSERT INTO auronet_${kind}_comments(id,${kind==='post'?'post':'story'}_id,owner_actor,payload,status,created_at) VALUES(?,?,'test',?,?,?)`).run(id,key(parent),payload,visible?'Visible':'Removed',stamp);
  }
  await post(1,{});await post(2,{visibility:'Private',group:'closed'});await post(3,{status:'Draft'});await post(4,{visibility:'Private',ownerId:'member-id'});
  for(const n of [7,8,9])sqlite.prepare('INSERT INTO auronet_news_stories(id,payload,published_at,added_at) VALUES(?,?,1,1)').run(key(n),JSON.stringify({title:'News '+n,id:key(n)}));
  sqlite.prepare('INSERT INTO auronet_settings(key,value) VALUES(?,?)').run('news-removed:'+key(8),'1');
  for(let i=30;i<76;i++)await comment(i,2,{unreadable:true,stamp:8}); // Hidden-only batch must not create an empty feed.
  await comment(80,1,{visible:false,stamp:10});await comment(81,3,{unreadable:true,stamp:10});
  await comment(82,8,{kind:'news',unreadable:true,stamp:10});await comment(83,9,{kind:'news',unreadable:true,stamp:10});
  for(let i=100;i<114;i++)await comment(i,1,{stamp:2});
  await comment(98,1,{stamp:2});await comment(98,7,{kind:'news',stamp:2}); // Deliberate same time and UUID across both tables.
  await comment(97,4,{stamp:1});
  const unauth=await get('/api/latest-comments',{});assert.equal(unauth.status,401);
  const response=await get('/api/latest-comments');assert.equal(response.status,200,await response.clone().text());assert.match(response.headers.get('cache-control'),/no-store/);
  const first=await response.json();assert.equal(first.comments.length,15);assert.equal(first.comments[0].id,key(113));assert.equal(first.comments.at(-1).id,key(98));assert.equal(first.comments.at(-1).kind,'post');assert.ok(first.next);assert.ok(!JSON.stringify(first).includes('internal'));
  const older=await(await get('/api/latest-comments?before='+encodeURIComponent(first.next))).json();assert.deepEqual(older.comments.map(item=>[item.id,item.kind]),[[key(98),'news'],[key(97),'post']]);assert.equal(older.comments[0].post.title,'News 7');assert.equal(older.next,null);
  const privatePage=await(await get('/api/latest-comments?scope=private')).json();assert.deepEqual(privatePage.comments.map(item=>item.id),[key(97)]);
  assert.equal((await get('/api/latest-comments?before=wrong')).status,400);
 }finally{sqlite.close();}
});
test('Latest comments displays escaped post/news links, real empty state, and a retry on failure',async()=>{
 const contents=readFileSync('web/app.js','utf8');
 const fn=contents.slice(contents.indexOf('function renderLatestComments(){'),contents.indexOf('function renderSidebar(){'));
 const helpers=contents.slice(0,contents.indexOf('const icon'));
 const fixtures=[{comments:[],next:null},new Error('offline'),{comments:[{author:'<b>Someone</b>',text:'A reply <script>',createdAt:1000,kind:'news',post:{id:'x',title:'An article'}}],next:'older'}];
 for(const fixture of fixtures){
  const nodes={},status={textContent:''},more={},list={isConnected:true,items:'',setAttribute(){},insertAdjacentHTML(_,html){this.items+=html;this.childElementCount=this.items?1:0;}},panel={};
  const document={querySelector(selector){return selector==='[data-latest-comments]'?list:selector==='[data-latest-comments-status]'?status:more;}};
  panel.querySelector=document.querySelector;
  const window={AuroSecurity:{session:{role:'User'},async request(){if(fixture instanceof Error)throw fixture;return fixture;}}};
  runInNewContext(helpers+fn+'renderLatestComments();',{document,state:{scope:'public'},window,panel,URLSearchParams});
  await new Promise(resolve=>setImmediate(resolve));
  if(fixture instanceof Error){assert.match(status.textContent,/Couldn’t load/);assert.equal(more.textContent,'Try again');}
  else if(!fixture.comments.length){assert.equal(status.textContent,'No comments yet.');assert.equal(more.hidden,true);}
  else{assert.match(list.items,/\/news\/x\/#comments/);assert.match(list.items,/&lt;b&gt;Someone/);assert.doesNotMatch(list.items,/<script>/);assert.equal(more.textContent,'Show older comments');assert.equal(more.hidden,false);}
 }
});
