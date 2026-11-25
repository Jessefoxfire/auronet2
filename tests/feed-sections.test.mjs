import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('The announcements section keeps a compact heading when empty and offers Add post in its top-right controls',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.sectionForTest=section;',context);const empty=context.sectionForTest('Announcements, reports & newsletters',[],'announcements',true);assert.match(empty,/section-add-post/);assert.match(empty,/\/compose\/\?type=Announcement/);assert.ok(!empty.includes('empty-state'));assert.ok(!empty.includes('No posts yet'));
 const row=context.sectionForTest('Announcements, reports & newsletters',[{id:'issue-1158',title:'News & Notes · Issue 1158',author:'News & Notes',type:'Newsletter',date:'19 Nov 2026',url:'/news-notes/?issue=1158'}],'announcements',true);assert.match(row,/News &amp; Notes · Issue 1158/);assert.match(row,/href="\/news-notes\/\?issue=1158"/);assert.match(row,/1 posts/);
});
test('General posts show a contextual Publish button and attached-image thumbnails',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.drawRow=row;globalThis.placement=publicationPlacement;',context);const post={id:'a',title:'A welcome',author:'Member',type:'General',date:'24 Nov 2026',url:'/posts/a/',image:'/post-media/abc.jpg',visibility:'Private',group:'garden'};const html=context.drawRow(post);assert.match(html,/class="post-thumbnail"/);assert.match(html,/class="post-row has-post-thumbnail"/);assert.ok(html.indexOf('class="post-thumbnail"')>html.indexOf('class="post-info-copy"'));assert.match(html,/loading="eager" decoding="async"/);assert.match(html,/src="\/post-media\/abc.jpg"/);assert.match(html,/General<\/span><a class="post-publish-here"/);assert.match(html,/>Publish<\/a>/);assert.ok(!html.includes('Publish here'));assert.match(html,/type=Article&amp;visibility=Private&amp;group=garden/);assert.ok(!context.drawRow({...post,type:'Blog',image:''}).includes('post-publish-here'));assert.match(context.placement('Blog'),/AuroSocial/);assert.match(context.placement('Good news'),/Good news page/);assert.match(context.placement('Article',true),/private feed/);
});

test('Main-board conversations exclude social and source news while retaining both in their own sections',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function paintManagedPosts(){')[1].split('window.refreshManagedContent=')[0];
 const posts=[{id:'social',type:'Blog',visibility:'Public'},{id:'news',type:'News',visibility:'Public'},{id:'conversation',type:'General',visibility:'Public'},{id:'private',type:'General',visibility:'Private'}].map(post=>({...post,updatedAt:Date.now()}));
 const context={data:{},postsReady:true,managedPosts:posts,snapshotGroupPosts:[],renderSidebar(){},render(){},window:{dispatchEvent(){}},CustomEvent:class{},Intl,Date};vm.runInNewContext('(function(){'+source+')();',context);
 assert.deepEqual(Array.from(context.data.discussions,post=>post.id),['conversation']);assert.deepEqual(Array.from(context.data.news,post=>post.id),['news']);assert.equal(context.data.allContent.length,4);
});

test('News uses compact source-attributed rows with thumbnails and no full-story preview',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'Admin'}}}};vm.runInNewContext(source,context);vm.runInNewContext(fs.readFileSync('web/community-news.js','utf8'),context);
 const html=context.window.AuroCommunityNews.markup([{id:'news-id',title:'A headline',body:'Keep this long body inside the article.',type:'News',image:'/post-media/photo.jpg',date:'25 Nov 2026',url:'/posts/news-id/',author:'Community Updates',source:{website:'https://example.test/'},authorAvatar:{src:'/post-media/logo.jpg'}}]);assert.match(html,/class="post-row has-post-thumbnail"/);assert.match(html,/class="post-thumbnail"/);assert.match(html,/Community Updates/);assert.match(html,/href="https:\/\/example.test\/"/);assert.ok(!html.includes('Keep this long body'));assert.ok(!html.includes('community-news-photo'));assert.match(html,/data-post-news/);
});
