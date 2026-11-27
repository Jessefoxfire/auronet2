import {test} from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {setup} from './support.mjs';
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},member={'oai-authenticated-user-id':'reader','oai-authenticated-user-email':'reader@example.test'};
function harness(){const h=setup(),origin='https://news.test';return {...h,async request(path,{who=owner,method='GET',body,token}={}){return app.fetch(new Request(origin+path,{method,headers:{...who,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':token})},...(body?{body:JSON.stringify(body)}:{})}),h.env,{});}};}
async function prepare(h){const session=await(await h.request('/api/session')).json(),image='/post-media/'+('b'.repeat(64))+'.jpg';await h.env.BUCKET.put(image.slice(1),'source-logo');h.env.RESIDENT_ACCESS='enabled';h.sqlite.prepare("INSERT INTO auronet_members (id,provider_user_id,email,name,role,status,groups_json,version,created_at,updated_at) VALUES (?,?,?,?,?,?,'[]',1,?,?)").run('reader','reader','reader@example.test','A member','User','Approved',Date.now(),Date.now());const user=await(await h.request('/api/session',{who:member})).json();return {token:session.csrfToken,userToken:user.csrfToken,fields:{name:'Community Updates',website:'https://example.test/updates',description:'Announcements from our community.',image}};}
test('Only admins create sources and news; public news uses source identity without exposing the admin account',async()=>{
 const h=harness();try{const {token,userToken,fields}=await prepare(h);
  let response=await h.request('/api/news-sources',{who:member,method:'POST',token:userToken,body:fields});assert.equal(response.status,403);
  response=await h.request('/api/news-sources',{method:'POST',token,body:fields});assert.equal(response.status,201,await response.clone().text());const {source}=await response.json();assert.equal(source.name,fields.name);
  const body={sourceId:source.id,title:'A community update',body:'The news itself.'};
  assert.equal((await h.request('/api/admin/source-news',{who:member,method:'POST',token:userToken,body})).status,403);
  response=await h.request('/api/admin/source-news',{method:'POST',token,body});assert.equal(response.status,201,await response.clone().text());const post=(await response.json()).post;assert.equal(post.type,'News');assert.equal(post.author,fields.name);assert.equal(post.authorAvatar.src,fields.image);assert.equal(post.ownerId,undefined);assert.equal(post.source.description,fields.description);assert.equal(post.canEdit,true);
  const stored=h.sqlite.prepare("SELECT payload FROM auronet_records WHERE id=?").get(post.id).payload;assert.ok(!stored.includes('The news itself.'));assert.ok(!stored.includes(fields.name));
  response=await h.request('/api/content',{who:member});const visible=(await response.json()).posts.find(item=>item.id===post.id);assert.equal(visible.author,fields.name);assert.equal(visible.canEdit,false);assert.equal(visible.isAuthor,false);assert.equal(visible.ownerId,undefined);
  assert.equal((await h.request(fields.image,{who:member})).status,200);
  response=await h.request('/api/news-sources/'+source.id,{method:'PUT',token,body:{...fields,name:'Renamed Source',version:source.version}});assert.equal(response.status,200);response=await h.request('/api/content',{who:member});assert.equal((await response.json()).posts[0].author,'Renamed Source');
  assert.equal((await h.request('/api/news-sources/'+source.id,{method:'PUT',token,body:{...fields,version:source.version}})).status,409);
 }finally{h.sqlite.close();}
});
test('News sources validate image, links and publisher fields, and anonymous requests stay protected',async()=>{
 const h=harness();try{const {token,userToken,fields}=await prepare(h);
  for(const change of [{website:'javascript:alert(1)'},{website:'https://name:password@example.test/'},{image:'/assets/logo.png'},{description:''},{image:'/post-media/'+('c'.repeat(64))+'.jpg'},{author:'Pretend publisher'}]){const response=await h.request('/api/news-sources',{method:'POST',token,body:{...fields,...change}});assert.equal(response.status,400,JSON.stringify(change));}
  assert.equal((await h.request('/api/news-sources',{who:{}})).status,401);
  const response=await h.request('/api/content',{who:member,method:'POST',token:userToken,body:{title:'Forged news',body:'Text',type:'News',visibility:'Public',group:'',sourceId:'fake'}});assert.equal(response.status,400);
  assert.equal((await h.request('/api/admin/source-news',{method:'POST',token,body:{sourceId:crypto.randomUUID(),title:'No source',body:'Text'}})).status,404);
 }finally{h.sqlite.close();}
});
test('Source website is optional when creating, editing and publishing a source',async()=>{
 const h=harness();try{const {token,fields}=await prepare(h);const {website,...withoutWebsite}=fields;let response=await h.request('/api/news-sources',{method:'POST',token,body:withoutWebsite});assert.equal(response.status,201,await response.clone().text());let source=(await response.json()).source;assert.equal(source.website,'');response=await h.request('/api/news-sources/'+source.id,{method:'PUT',token,body:{...fields,website:'',version:source.version}});assert.equal(response.status,200);source=(await response.json()).source;assert.equal(source.website,'');response=await h.request('/api/admin/source-news',{method:'POST',token,body:{sourceId:source.id,title:'A source without a website',body:'The complete community update.'}});assert.equal(response.status,201,await response.clone().text());const post=(await response.json()).post;assert.equal(post.source.website,'');assert.equal(post.author,fields.name);
 }finally{h.sqlite.close();}
});
