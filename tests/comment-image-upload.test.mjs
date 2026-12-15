import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../server/worker.js';
import {setup} from './support.mjs';

// Exercise the real comment form, shared image uploader and protected Worker together.
// Canvas decoding is stubbed; the Worker still validates real JPEG bytes.
test('Comment image uploads and pasted edit images save in their conversation; post uploads keep their own endpoint',async()=>{
 const h=setup(),origin='https://community.test',identity={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':h.env.OWNER_EMAIL};
 const app=createWorker({assets:{},routes:{},privateData:{groups:[]}}),calls=[],bindings=[];
 let token,savedComment;
 async function request(path,{method='GET',data,form}={}){
  calls.push({path,method});
  const response=await app.fetch(new Request(origin+path,{method,headers:{...identity,...(method==='GET'?{}:{origin,'sec-fetch-site':'same-origin','x-csrf-token':token,...(form?{}:{'content-type':'application/json'})})},...(method==='GET'?{}:{body:form||JSON.stringify(data)})}),h.env,{});
  const result=await response.json();if(!response.ok)throw Error(result.error||JSON.stringify(result));
  if(result.comments?.length)savedComment=result.comments[0];return result;
 }
 function form(initial={}){
  const preview={classList:{add(){}},hidden:true},status={},paste={},photo={value:'',files:[]},submit={disabled:false,classList:new Set()},cancel={};
  const elements={image:{value:initial.image||''},images:{value:JSON.stringify(initial.images||[])},video:{value:''},link:{value:''},text:{value:initial.text||'',focus(){}}};
  const nodes={'.post-image-preview':preview,'[data-photo-status]':status,'[data-paste-image]':paste,'[type=submit]':submit,'[data-comment-submit-status]':{},'.comment-edit-cancel':cancel,'textarea[name="text"]':elements.text};
  return {elements,isConnected:true,photo,paste,submit,querySelector:s=>nodes[s]||null,querySelectorAll:s=>s==='[data-post-photo]'?[photo]:[],addEventListener(){},reset(){elements.text.value='';},remove(){this.isConnected=false;}};
 }
 const jpeg=fs.readFileSync('web/assets/community-together.jpg'),file=new File([jpeg],'photo.jpg',{type:'image/jpeg'});
 const window={AuroSecurity:{request},AuroPostActions:{markup:()=>'',bind(){}}};
 const context={window,location:{href:origin+'/posts/test/',pathname:'/posts/test/',search:'',hash:''},navigator:{clipboard:{read:async()=>[{types:['image/jpeg'],getType:async()=>file}]}},File,Blob,FormData,Date,setTimeout(){},
  FileReader:class{readAsDataURL(){this.result='data:image/jpeg;base64,preview';this.onload();}},Image:class{naturalWidth=100;naturalHeight=100;async decode(){}},
  document:{createElement:type=>type==='canvas'?{getContext:()=>({fillRect(){},drawImage(){}}),toBlob:callback=>callback(new Blob([jpeg],{type:'image/jpeg'}))}:form(savedComment)}};
 vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);
 const bindFields=window.AuroPostEditor.bindFields;
 window.AuroPostEditor.bindFields=(target,options)=>{const media=bindFields(target,options);bindings.push({form:target,media});return media;};
 vm.runInNewContext(fs.readFileSync('web/post-comments.js','utf8'),context);
 async function comments(post){
  const target=form(),article={querySelector:()=>({hidden:false}),append(editor){this.editor=editor;}},list={querySelector:()=>null},total={};
  const root={dataset:{},isConnected:true,querySelector:s=>s==='form'?target:s==='[data-post-comment-list]'?list:total};
  await window.AuroPostComments.bind(post,root);return {target,list,article};
 }
 try{
  token=(await request('/api/session')).csrfToken;
  const {post}=await request('/api/content',{method:'POST',data:{title:'Photo conversation',body:'Discuss this.',type:'Article',visibility:'Public',group:''}});
  const path='/api/posts/'+post.id+'/comments';
  const ui=await comments(post);ui.target.elements.text.value='Comment with a photo';ui.target.photo.files=[file];await ui.target.photo.onchange();
  assert.equal(calls.at(-1).path,path+'/photo');assert.match(ui.target.elements.image.value,new RegExp('^/comment-media/'+post.id+'/'));
  await ui.target.onsubmit({preventDefault(){}});
  assert.equal(ui.target.submit.textContent,'Posted!');assert.equal(savedComment.text,'Comment with a photo');assert.equal(savedComment.images.length,1);
  assert.equal((await app.fetch(new Request(origin+savedComment.image,{headers:identity}),h.env,{})).status,200);

  const edit=await comments(post),commentId=savedComment.id;
  await edit.list.onclick({target:{closest:s=>s==='[data-edit-comment]'?{dataset:{editComment:commentId},closest:()=>edit.article}:null}});
  const editor=edit.article.editor;editor.elements.text.value='Edited with another pasted photo';await editor.paste.onclick();
  assert.equal(calls.at(-1).path,path+'/photo');
  await editor.onsubmit({preventDefault(){}});
  assert.equal(savedComment.id,commentId);assert.equal(savedComment.text,'Edited with another pasted photo');
  assert.ok(savedComment.images.every(src=>src.startsWith('/comment-media/'+post.id+'/')));
  assert.ok(!calls.some(call=>call.path==='/api/content/photo'));

  const postForm=form(),postMedia=bindFields(postForm);await postMedia.attach(file);
  assert.equal(calls.at(-1).path,'/api/content/photo');assert.match((await postMedia.values()).image,/^\/post-media\//);
 }finally{h.sqlite.close();}
});
