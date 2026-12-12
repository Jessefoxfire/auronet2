import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const id='11111111-1111-4111-8111-111111111111';
const host='https://www.auronet2.com';
const privateUrl=host+'/posts/'+id+'/';
const publicUrl=host+'/share/preview/p-11111111-1111-4111-8111-111111111111-22222222-2222-4222-8222-222222222222/';
const candidate={title:'An author’s draft card',imageUrl:'/post-media/public-candidate.jpg',version:'confirmed-version'};
const published={url:publicUrl,title:candidate.title,imageUrl:publicUrl+'image.jpg'};
const turns=()=>new Promise(r=>setImmediate(r));
const respond=(canPublish,entry,preview)=>({canPublish,candidate:entry,preview});
class El {
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.classes=new Set();this.classList={toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};this.textContent='';}
 append(...items){for(const item of items){item.parent=this;this.children.push(item);}}
 replaceChildren(...items){this.children=[];this.append(...items);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this[k];}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
 querySelector(tag){return this.children.find(n=>n.tag===tag);}
 focus(){this.focused=true;}
}
function ui(request){
 const calls=[],links=[],container=new El('div'),window={location:{origin:host},AuroSecurity:{request(path,options){calls.push({path,options});return request(path,options,calls.length);}}};
 vm.runInNewContext(readFileSync('web/share-preview.js','utf8'),{window,document:{createElement:tag=>new El(tag)},URL,URLSearchParams});
 const bind=(opts={})=>window.AuroSharePreview.bind(container,{kind:'post',id,privateUrl,onLink:next=>links.push(next),...opts});
 const options=()=>container.children[0].children[2].children.filter(n=>n.tag==='button');
 const card=()=>container.children[0].children[1];
 return {bind,options,card,calls,links,container};
}

test('Authors see the private logo first, review the real card, and explicitly opt in to exactly that version',async()=>{
 const h=ui(async(_,options)=>options?.data.enabled?respond(true,candidate,published):respond(true,candidate,null));
 h.bind();await turns();
 assert.equal(h.links.at(-1).url,privateUrl);
 assert.match(h.card().children[0].src,/auronet2-favicon/);
 assert.deepEqual(h.options().map(n=>n.textContent),['Review headline preview']);
 h.options()[0].onclick();
 const [image,copy]=h.card().children;
 assert.equal(copy.children[0].textContent,candidate.title);assert.equal(image.src,host+candidate.imageUrl);
 assert.equal(h.options()[0].disabled,true);await h.options()[0].onclick();assert.equal(h.calls.length,1);
 image.onload();
 assert.equal(h.options()[0].disabled,false);
 await h.options()[0].onclick();
 assert.equal(h.calls[1].options.data.enabled,true);assert.equal(h.calls[1].options.data.confirm,true);
 assert.equal(h.calls[1].options.data.version,candidate.version);assert.equal(h.links.at(-1).url,publicUrl);
 assert.equal(h.links.at(-1).publicPreview,true);assert.equal(image.src,published.imageUrl);
 h.options()[0].onclick();assert.equal(h.links.at(-1).url,privateUrl);assert.equal(h.calls.length,2);
 await h.options()[1].onclick();assert.equal(h.calls[2].options.data.enabled,false);assert.equal(h.options()[0].textContent,'Review headline preview');
});

test('No keeps the generic link without ever submitting a public write',async()=>{
 const h=ui(async()=>respond(true,candidate,null));h.bind();await turns();
 h.options()[0].onclick();h.options()[1].onclick();
 assert.equal(h.calls.length,1);assert.equal(h.links.at(-1).url,privateUrl);
 assert.match(h.card().children[0].src,/auronet2-favicon/);
});

test('Other members can use an approved card or revert to generic, but see no unpublished candidate or publish controls',async()=>{
 const h=ui(async()=>respond(false,candidate,published));h.bind();await turns();
 assert.equal(h.links.at(-1).url,publicUrl);assert.deepEqual(h.options().map(n=>n.textContent),['Use generic card']);
 h.options()[0].onclick();assert.equal(h.links.at(-1).url,privateUrl);
 assert.deepEqual(h.options().map(n=>n.textContent),['Use headline preview']);
});

test('An already approved PTDC share uses the exact working URL without any network mutation',async()=>{
 const h=ui(()=>{throw Error('Unexpected network lookup');});
 const url=host+'/chatroom/?topic=ptdc-maze&card=1';
 h.bind({kind:'topic',approved:{url,title:'The PTDC Maze',imageUrl:'/share/ptdc-maze/banner-v1.jpg'}});
 assert.equal(h.links.at(-1).url,url);
 assert.deepEqual(h.options().map(n=>n.textContent),['Use generic card']);
 h.options()[0].onclick();assert.equal(h.links.at(-1).url,privateUrl);
});

test('A community post automatically uses the current headline and image without a mutation or opt-in prompt',async()=>{
 const url=host+'/share/post/'+id+'/?v=8';
 const imageUrl=host+'/share/post-image/'+id+'.jpg?v=8';
 const h=ui(async()=>({automaticPreview:{url,title:'Community headline',imageUrl,hasPostImage:true}}));
 h.bind();await turns();
 assert.match(h.calls[0].path,/mode=landing/);
 assert.equal(h.calls.length,1);assert.equal(h.calls[0].options,undefined);
 assert.equal(h.links.at(-1).url,url);
 assert.equal(h.card().children[0].src,imageUrl);
 assert.equal(h.card().children[1].children[0].textContent,'Community headline');
 assert.deepEqual(h.options(),[]);
});

test('Shared posts without a photo present the Auronet2 logo as their fallback',async()=>{
 const url=host+'/share/post/'+id+'/?v=9',imageUrl=host+'/assets/pwa/icon-512.png';
 const h=ui(async()=>({automaticPreview:{url,title:'Community headline',imageUrl,hasPostImage:false}}));
 h.bind();await turns();
 assert.equal(h.links.at(-1).url,url);
 assert.equal(h.card().children[0].src,imageUrl);
 assert.match(h.container.children[0].children[2].children[0].textContent,/uses the Auronet2 logo/);
});
test('News cards show the bulletin graphic and share its new versioned link',async()=>{
 const url=host+'/share/post/'+id+'/?v=10&bulletin=1',imageUrl=host+'/share/news-bulletin/'+id+'.png?v=10&layout=1';
 const h=ui(async()=>({automaticPreview:{url,title:'A community news headline',imageUrl,hasPostImage:false,newsBulletin:true}}));h.bind();await turns();assert.equal(h.links.at(-1).url,url);assert.equal(h.card().children[0].src,imageUrl);assert.match(h.container.children[0].children[2].children[0].textContent,/Auronet2 News Bulletin/);
});
