import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function editor(){const context={window:{},Event};vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);return context.window.AuroPostEditor;}
function textarea(value,start,end=start,maxLength=20000){return {value,selectionStart:start,selectionEnd:end,maxLength,events:[],setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);this.selectionStart=this.selectionEnd=a+text.length;},dispatchEvent(e){this.events.push(e);},focus(){this.focused=true;}};}
test('Message emojis insert at the caret, replace selected text, and preserve the surrounding message',()=>{
 const api=editor(),input=textarea('Hello friends!',6);assert.equal(api.insertEmoji(input,'😊'),true);assert.equal(input.value,'Hello 😊friends!');assert.equal(input.selectionStart,8);assert.equal(input.focused,true);assert.equal(input.events[0].type,'input');assert.equal(input.events[0].bubbles,true);
 input.selectionStart=8;input.selectionEnd=15;api.insertEmoji(input,'🙏🏽');assert.equal(input.value,'Hello 😊🙏🏽!');assert.ok(api.fieldsMarkup().includes('data-message-emojis'));assert.ok(api.emojiMarkup().includes('Smileys'));
});
test('Emoji insertion respects message length limits and does not lose text when insertion is refused',()=>{
 const api=editor(),input=textarea('12345',5,5,6);assert.equal(api.insertEmoji(input,'😊'),false);assert.equal(input.value,'12345');assert.equal(input.events.length,0);input.selectionStart=3;input.selectionEnd=5;assert.equal(api.insertEmoji(input,'😊'),true);assert.equal(input.value,'123😊');
});
test('Edit-post important controls are available only to admins editing public posts',()=>{
 const context={window:{AuroSecurity:{session:{role:'Admin'}}},Event};vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);const api=context.window.AuroPostEditor;assert.match(api.importantMarkup({visibility:'Public',priority:'Top story'}),/name="important" checked/);assert.equal(api.importantMarkup({visibility:'Private'}),'');context.window.AuroSecurity.session.role='User';assert.equal(api.importantMarkup({visibility:'Public'}),'');
});
test('Popular has thirty choices and support messages insert as readable text with an emoji',()=>{
 const api=editor();assert.equal(api.emojiGroups.Popular.length,30);for(const label of ['I’m with you','You’ve got this','You have my support']){const choice=api.emojiGroups.Support.find(entry=>entry[1]===label);assert.ok(choice);const input=textarea('Hello ',6);api.insertEmoji(input,choice[3]);assert.equal(input.value,'Hello '+choice[3]);}assert.ok(api.emojiMarkup(true).includes('<svg'));assert.ok(api.emojiMarkup().includes('Support'));
});
