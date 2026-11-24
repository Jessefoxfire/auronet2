import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('The announcements section keeps a compact heading when empty and offers Add post in its top-right controls',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.sectionForTest=section;',context);const empty=context.sectionForTest('Announcements, reports & newsletters',[],'announcements',true);assert.match(empty,/section-add-post/);assert.match(empty,/\/compose\/\?type=Announcement/);assert.ok(!empty.includes('empty-state'));assert.ok(!empty.includes('No posts yet'));
 const row=context.sectionForTest('Announcements, reports & newsletters',[{id:'issue-1158',title:'News & Notes · Issue 1158',author:'News & Notes',type:'Newsletter',date:'19 Nov 2026',url:'/news-notes/?issue=1158'}],'announcements',true);assert.match(row,/News &amp; Notes · Issue 1158/);assert.match(row,/href="\/news-notes\/\?issue=1158"/);assert.match(row,/1 posts/);
});
