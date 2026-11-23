// Local-only preview adapter. This file is never bundled into the hosted Worker.
import http from 'node:http';
import {setup} from '../tests/support.mjs';
import worker from '../dist/server/index.js';
const {env,sqlite}=setup();
if(process.env.AUTH_PREVIEW==='1'){env.FIREBASE_PROJECT_ID='auronet2-preview';env.FIREBASE_API_KEY='preview-only-key-not-a-real-credential';env.FIREBASE_FETCH=async()=>new Response(JSON.stringify({error:{message:'PREVIEW_ONLY'}}),{status:503});}
const server=http.createServer(async(req,res)=>{
 try{
  const origin='http://127.0.0.1:4173';if(!['127.0.0.1:4173','localhost:4173'].includes(req.headers.host)){res.writeHead(400).end();return;}
  const headers=new Headers(req.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');if(process.env.PUBLIC_PREVIEW!=='1'){headers.set('oai-authenticated-user-id','local-preview-owner');headers.set('oai-authenticated-user-email',env.OWNER_EMAIL);}
  const body=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>70000){res.writeHead(413).end();return;}body.push(chunk);}
  const request=new Request(new URL(req.url,origin),{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(body)}:{})});
  const pending=[];const response=await worker.fetch(request,env,{waitUntil:p=>pending.push(p)});
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));await Promise.all(pending);
 }catch{res.writeHead(500).end('Preview request failed');}
});
server.listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173 (isolated test identity; memory database)'));
process.on('SIGINT',()=>server.close(()=>{sqlite.close();process.exit(0);}));
