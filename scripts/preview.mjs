// Local-only preview adapter. This file is never bundled into the hosted Worker.
import http from 'node:http';
import {setup} from '../tests/support.mjs';
import worker from '../dist/server/index.js';
import {encrypt} from '../server/worker.js';
const {env,sqlite}=setup();
if(process.env.AUTH_PREVIEW==='1'){env.FIREBASE_PROJECT_ID='auronet2-preview';env.FIREBASE_API_KEY='preview-only-key-not-a-real-credential';env.FIREBASE_FETCH=async(url,options)=>String(url).includes('accounts:sendOobCode')&&JSON.parse(options.body||'{}').requestType==='PASSWORD_RESET'?Response.json({}):new Response(JSON.stringify({error:{message:'PREVIEW_ONLY'}}),{status:503});}
// Explicit local fixture: screenshot QA never calls the external AI provider.
if(process.env.POST_GRAPHIC_PREVIEW==='1'){env.OPENAI_API_KEY='preview-only-provider-key-not-a-real-secret';env.OPENAI_FETCH=async()=>Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({title:'Community repair workshop',body:'Bring a small household item to the community repair workshop at Town Hall on Saturday at 10 am. All are welcome.',type:'Announcement',sourceName:'Community workshop',link:'',notes:'Preview fixture: review the supplied graphic before publishing.'})}]}]});}
// Synthetic directory fixture for admin edit QA; no imported directory data is used.
if(process.env.DIRECTORY_ADMIN_PREVIEW==='1'||process.env.DIRECTORY_SHORTCUT_PREVIEW==='1'){
 env.AIIS_DIRECTORY_IMPORT_KEY=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
 const data={copiedAt:'2026-12-04',people:[],units:[{id:'preview-unit',name:'Preview repair service',subtitle:'Community service',aliasOrType:'Unit',category:'Repairs',scope:'Local equipment repair service.',address:'Service Area',email:'preview@example.test',phone:'',website:'',executives:[{name:'Preview manager',details:'Preview manager'}],sourceUrl:'https://aiis.auroville.org.in/units?page=1'}]};if(process.env.DIRECTORY_SHORTCUT_PREVIEW==='1')data.units=[{...data.units[0],id:'preview-gas',name:'Auroville Gas Service',phone:'+1 202 555 0100',contacts:[{kind:'phone',label:'Bookings',value:'+1 202 555 0142'}]}];const payload=await encrypt({DATA_ENCRYPTION_KEY:env.AIIS_DIRECTORY_IMPORT_KEY},data,'aiis-directory-v1');
 await env.BUCKET.put('directory-private/preview.json',JSON.stringify({v:1,copiedAt:data.copiedAt,counts:{people:0,units:1},payload}));
 await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?)').bind('directory:current',JSON.stringify({key:'directory-private/preview.json',revision:'preview',counts:{people:0,units:1},copiedAt:data.copiedAt})).run();
}
// Local-only fixture for reviewing a newly registered member without a real account.
let previewMemberCookie='';
if(process.env.MEMBER_PREVIEW==='1'){
 env.FIREBASE_PROJECT_ID='auronet2-preview';env.FIREBASE_API_KEY='preview-only-key-not-a-real-credential';
 env.FIREBASE_FETCH=async url=>String(url).includes('accounts:lookup')?Response.json({users:[{localId:'preview-member',email:'member@example.test',displayName:'New member',emailVerified:false,validSince:'0'}]}):Response.json({error:{message:'PREVIEW_ONLY'}},{status:503});
 const sealed=JSON.parse(await encrypt(env,{uid:'preview-member',email:'member@example.test',idToken:'preview-id-token',refreshToken:'preview-refresh-token',createdAt:Date.now(),tokenExpiresAt:Date.now()+3600000},'firebase-session:'+env.FIREBASE_PROJECT_ID));
 previewMemberCookie='__Host-auronet-account='+[sealed.iv,sealed.data].map(v=>v.replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.');
}
const portOption=process.argv.indexOf('--port');
const port=portOption===-1?4173:Number(process.argv[portOption+1]);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Set a valid local preview port.');
const server=http.createServer(async(req,res)=>{
 try{
  const origin='http://127.0.0.1:'+port;if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(400).end();return;}
  const headers=new Headers(req.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');if(process.env.PUBLIC_PREVIEW!=='1'){headers.set('oai-authenticated-user-id','local-preview-owner');headers.set('oai-authenticated-user-email',env.OWNER_EMAIL);}
  if(previewMemberCookie)headers.set('cookie',previewMemberCookie);
  const body=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>3*1024*1024+70000){res.writeHead(413).end();return;}body.push(chunk);}
  const request=new Request(new URL(req.url,origin),{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(body)}:{})});
  const pending=[];const response=await worker.fetch(request,env,{waitUntil:p=>pending.push(p)});
  if(process.env.AUTH_DIAGNOSTICS==='1'&&req.method==='POST'&&request.url.includes('/api/auth/'))console.log(JSON.stringify({event:'local-auth-check',path:new URL(request.url).pathname,origin:headers.get('origin'),fetchSite:headers.get('sec-fetch-site'),status:response.status}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));await Promise.all(pending);
 }catch{res.writeHead(500).end('Preview request failed');}
});
server.listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+port+' (isolated test identity; memory database)'));
process.on('SIGINT',()=>server.close(()=>{sqlite.close();process.exit(0);}));
