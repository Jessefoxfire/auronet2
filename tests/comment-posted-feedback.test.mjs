import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

async function fixture(kind){
 const id='11111111-1111-4111-8111-111111111111';
 const path=(kind==='community'?'/api/posts/':'/api/external-news/')+id+'/comments';
 const button={textContent:'Post comment',disabled:false,classList:new Set()},status={textContent:''};
 const textarea={value:'A test comment',readOnly:false};
 const form={elements:{text:textarea},isConnected:true,reset(){textarea.value='';},
  querySelector(key){return key==='[type=submit]'?button:status;}};
 const list={},total={};
 const root={dataset:{},isConnected:true,querySelectorAll:()=>[],querySelector(key){
  if(key==='form')return form;
  if(key==='[data-post-comment-list]'||key==='[data-news-comments]')return list;
  if(key==='[data-comment-total]')return total;
  return null;
 }};
 const calls=[],homes=[],timers=[];
 const location={href:'https://auronet.example/posts/'+id+'/',pathname:'/posts/'+id+'/',search:'',hash:''};
 let resolve,reject;
 const saved=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const request=(url,opts)=>{
  if(opts?.method==='POST'){calls.push({url,opts});return saved;}
  return Promise.resolve({comments:[],total:0,story:{id,title:'News example',publisher:'Example',publishedAt:'2026-12-09',url:'https://example.test/story'},reactions:{}});
 };
 const window={AuroNetNavigation:{go:(...args)=>homes.push(args)},AuroSecurity:{request},
  AuroPostEditor:{documentRequest:(url,_,opts)=>request(url,opts),
   bindFields:()=>({values:async()=>({image:'',images:[]}),reset(){}}),selectedDocument:()=>null,emojiMarkup:()=>'',imageUploadMarkup:()=>'',documentFields:()=>'',bindStoryLinks(){},bindEmoji(){}},
  AuroPostActions:{markup:()=>'',bind(){},bindCopy(){}}};
 const sandbox={window,location,document:{querySelector:()=>root},setTimeout:(cb,delay)=>timers.push({cb,delay})};
 for(const file of ['post-comments','external-news'])runInNewContext(readFileSync('web/'+file+'.js','utf8'),sandbox);
 if(kind==='community')await window.AuroPostComments.bind({id},root);
 else await window.AuroExternalNews.bindDetail(id);
 return {button,status,form,textarea,calls,homes,timers,resolve,reject,path,location,submit:()=>form.onsubmit({preventDefault(){}})};
}

for(const kind of ['community','external news']){
 test(kind+' shows Posted! only after save, prevents duplicate sends, and then returns home',async()=>{
  const ui=await fixture(kind);
  const save=ui.submit();await Promise.resolve();
  assert.equal(ui.button.textContent,'Post comment');
  assert.equal(ui.button.disabled,true);
  assert.equal(ui.button.classList.has('comment-posted'),false);
  assert.equal(ui.timers.length,0);
  await ui.submit();assert.equal(ui.calls.length,1);
  assert.equal(ui.calls[0].url,ui.path);
  assert.equal(ui.calls[0].opts.data.text,'A test comment');
  ui.resolve({comments:[],total:0});await save;
  assert.equal(ui.button.textContent,'Posted!');
  assert.equal(ui.button.classList.has('comment-posted'),true);
  assert.equal(ui.button.disabled,true);
  assert.equal(ui.textarea.readOnly,true);
  assert.match(ui.status.textContent,/Comment posted/);
  assert.equal(ui.homes.length,0);
  assert.equal(ui.timers[0].delay,1400);
  await ui.submit();assert.equal(ui.calls.length,1);
  ui.timers[0].cb();
  assert.deepEqual(ui.homes,[['/',true]]);
 });

 test(kind+' keeps the draft and stays put when saving fails',async()=>{
  const ui=await fixture(kind);
  const save=ui.submit();await Promise.resolve();
  ui.reject(Error('Could not save your comment.'));await save;
  assert.equal(ui.button.textContent,'Post comment');
  assert.equal(ui.button.disabled,false);
  assert.equal(ui.button.classList.has('comment-posted'),false);
  assert.equal(ui.status.textContent,'Could not save your comment.');
  assert.equal(ui.textarea.value,'A test comment');
  assert.equal(ui.timers.length,0);
  assert.equal(ui.homes.length,0);
 });
}

test('A pending return home does not interrupt someone who has already moved on',async()=>{
 const ui=await fixture('community');
 const save=ui.submit();ui.resolve({comments:[],total:0});await save;
 ui.location.href='https://auronet.example/directory/';
 ui.timers[0].cb();
 assert.deepEqual(ui.homes,[]);
});
