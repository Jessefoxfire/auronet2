import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function harness(clipboard){const context={window:{},navigator:{clipboard},File,Blob};vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);return context.window.AuroPostEditor;}
test('Clipboard image reads happen only on request and select image bytes rather than HTML or text',async()=>{
 let reads=0;const types=[];const editor=harness({read:async()=>{reads++;return [{types:['text/html','text/plain','image/png'],getType:async type=>{types.push(type);return new Blob(['image-bytes'],{type});}}];}});assert.equal(reads,0);const file=await editor.readClipboardImage();assert.equal(reads,1);assert.deepEqual(types,['image/png']);assert.equal(file.type,'image/png');assert.equal(await file.text(),'image-bytes');
});
test('Paste button and keyboard image pasting use the same attachment flow, preserving text paste',async()=>{
 let reads=0;const editor=harness({read:async()=>{reads++;return [{types:['image/png'],getType:async()=>new Blob(['photo'],{type:'image/png'})}];}}),button={},status={},listeners={},attached=[];
 editor.bindClipboard({querySelector:()=>button,addEventListener:(name,fn)=>listeners[name]=fn},async file=>attached.push(file),status);assert.equal(reads,0);await button.onclick();assert.equal(attached.length,1);assert.equal(button.disabled,false);
 let prevented=false;listeners.paste({clipboardData:{files:[],getData:()=>'<not an image>'},preventDefault(){prevented=true;}});assert.equal(attached.length,1);assert.equal(prevented,false);
 listeners.paste({clipboardData:{files:[new File(['photo'],'copy.png',{type:'image/png'})],getData:()=>''},preventDefault(){prevented=true;}});assert.equal(attached.length,2);assert.equal(prevented,true);
});
test('Clipboard errors explain the upload or keyboard-paste fallback',async()=>{
 await assert.rejects(harness().readClipboardImage(),/Ctrl\+V/);await assert.rejects(harness({read:async()=>{throw Error('NotAllowedError');}}).readClipboardImage(),/blocked/);await assert.rejects(harness({read:async()=>[{types:['text/plain']}]}).readClipboardImage(),/Copy an image/);
});
test('Keyboard paste accepts clipboard file items and preserves accompanying text',async()=>{
 const editor=harness(),listeners={},attached=[],status={},file=new File(['photo'],'pasted.png',{type:'image/png'});
 editor.bindClipboard({querySelector:()=>null,addEventListener:(name,fn)=>listeners[name]=fn},async image=>attached.push(image),status);
 let prevented=false;const data={files:[],items:[{kind:'file',type:'image/png',getAsFile:()=>null},{kind:'file',type:'image/png',getAsFile:()=>file}],getData:()=>''};
 listeners.paste({clipboardData:data,preventDefault(){prevented=true;}});assert.deepEqual(attached,[file]);assert.equal(prevented,true);
 prevented=false;listeners.paste({clipboardData:{...data,getData:()=> 'Photo caption'},preventDefault(){prevented=true;}});assert.equal(attached.length,2);assert.equal(prevented,false);
 listeners.paste({clipboardData:{files:[],items:[{kind:'file',type:'application/pdf',getAsFile(){throw Error('Do not read non-image files');}}],getData:()=>''},preventDefault(){throw Error('Do not intercept other pastes');}});assert.equal(attached.length,2);
});
test('The first event-image paste click selects a publishable image and previews it without opening autofill',async()=>{
 let reads=0;const status={},input={value:'',files:[]},image={src:'',removeAttribute(){}},preview={hidden:true,querySelector:()=>image},button={},listeners={},nodes={'[data-event-image]':input,'[data-event-image-status]':status,'[data-event-image-preview]':preview,'[data-paste-image]':button};
 const box={querySelector:key=>nodes[key],addEventListener:(name,fn)=>listeners[name]=fn};
 const editor=harness({read:async()=>{reads++;return [{types:['image/png'],getType:async()=>new Blob(['photo'],{type:'image/png'})}];}});
 const context={window:{AuroPostEditor:editor},FileReader:class{readAsDataURL(){this.result='data:image/png;base64,cGhvdG8=';this.onload();}},Image:class{naturalWidth=100;naturalHeight=100;async decode(){}},document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,cHJldmlldw=='})}};
 vm.runInNewContext(fs.readFileSync('web/event-assistant.js','utf8'),context);
 const media=context.window.AuroEventAssistant.bindImage({querySelector:key=>key==='.event-image-editor'?box:null});
 await button.onclick();assert.equal(reads,1);assert.equal((await media.selected()).name,'clipboard.png');assert.equal(preview.hidden,false);assert.match(status.textContent,/ready/);assert.equal(button.disabled,false);
 input.files=[new File(['invalid'],'document.pdf',{type:'application/pdf'})];await input.onchange();await assert.rejects(media.selected(),/JPG, PNG or WebP/);
 media.clear();assert.equal(await media.selected(),null);assert.equal(preview.hidden,true);
});
