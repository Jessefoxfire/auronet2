import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('The announcements section keeps a compact heading when empty and offers Add post in its top-right controls',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.sectionForTest=section;',context);const empty=context.sectionForTest('Reports & Newsletters',[],'announcements',true);assert.match(empty,/section-add-post/);assert.match(empty,/\/compose\/\?type=Report/);assert.ok(!empty.includes('empty-state'));assert.ok(!empty.includes('No posts yet'));
 const row=context.sectionForTest('Reports & Newsletters',[{id:'issue-1158',title:'News & Notes · Issue 1158',author:'News & Notes',type:'Newsletter',date:'19 Nov 2026',url:'/news-notes/?issue=1158'}],'announcements',true);assert.match(row,/News &amp; Notes · Issue 1158/);assert.match(row,/href="\/news-notes\/\?issue=1158"/);assert.match(row,/1 posts/);
});
test('General posts show a contextual Publish button and attached-image thumbnails',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'User'}}}};vm.runInNewContext(source+';globalThis.drawRow=row;globalThis.placement=publicationPlacement;',context);const post={id:'a',title:'A welcome',author:'Member',type:'General',date:'24 Nov 2026',url:'/posts/a/',image:'/post-media/abc.jpg',visibility:'Private',group:'garden'};const html=context.drawRow(post);assert.match(html,/class="post-thumbnail"/);assert.match(html,/class="post-row has-post-thumbnail"/);assert.ok(html.indexOf('class="post-thumbnail"')>html.indexOf('class="post-info-copy"'));assert.match(html,/loading="eager" decoding="async"/);assert.match(html,/src="\/post-media\/abc.jpg"/);assert.match(html,/General<\/span><a class="post-publish-here"/);assert.match(html,/>Publish<\/a>/);assert.ok(!html.includes('Publish here'));assert.match(html,/type=Article&amp;visibility=Private&amp;group=garden/);assert.ok(!context.drawRow({...post,type:'Blog',image:''}).includes('post-publish-here'));assert.match(context.placement('Blog'),/AuroSocial/);assert.match(context.placement('Good news'),/Good news page/);assert.match(context.placement('Article',true),/private feed/);
});

test('Main-board conversations exclude social and source news while retaining both in their own sections',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function paintManagedPosts(){')[1].split('window.refreshManagedContent=')[0];
 const posts=[{id:'social',type:'Blog',visibility:'Public'},{id:'news',type:'News',visibility:'Public'},{id:'announcement',type:'Announcement',visibility:'Public'},{id:'report',type:'Report',visibility:'Public'},{id:'newsletter',type:'Newsletter',visibility:'Public'},{id:'conversation',type:'General',visibility:'Public'},{id:'private',type:'General',visibility:'Private'}].map(post=>({...post,updatedAt:Date.now()}));
 const context={data:{},postsReady:true,managedPosts:posts,snapshotGroupPosts:[],renderSidebar(){},render(){},window:{dispatchEvent(){}},CustomEvent:class{},Intl,Date};vm.runInNewContext('(function(){'+source+')();',context);
 assert.deepEqual(Array.from(context.data.discussions,post=>post.id),['conversation']);assert.deepEqual(Array.from(context.data.news,post=>post.id),['news','announcement']);assert.deepEqual(Array.from(context.data.announcements,post=>post.id),['report','newsletter']);assert.equal(context.data.allContent.length,7);
});

test('News uses compact source-attributed rows with thumbnails and no full-story preview',()=>{
 const source=fs.readFileSync('web/app.js','utf8').split('function empty(')[0],context={document:{querySelector(){return {};},querySelectorAll(){return [];}},window:{AuroSecurity:{session:{role:'Admin'}}}};vm.runInNewContext(source,context);vm.runInNewContext(fs.readFileSync('web/community-news.js','utf8'),context);
 const html=context.window.AuroCommunityNews.markup([{id:'news-id',title:'A headline',body:'Keep this long body inside the article.',type:'News',image:'/post-media/photo.jpg',date:'25 Nov 2026',url:'/posts/news-id/',author:'Community Updates',source:{website:'https://example.test/'},authorAvatar:{src:'/post-media/logo.jpg'}}]);assert.match(html,/class="post-row has-post-thumbnail"/);assert.match(html,/class="post-thumbnail"/);assert.match(html,/Community Updates/);assert.match(html,/href="https:\/\/example.test\/"/);assert.ok(!html.includes('Keep this long body'));assert.ok(!html.includes('community-news-photo'));assert.match(html,/data-post-news/);
 assert.doesNotMatch(html,/class="post-badge news"/);
 const announcement=context.window.AuroCommunityNews.markup([{id:'announcement-id',title:'A community update',type:'Announcement',date:'25 Nov 2026',url:'/posts/announcement-id/',author:'Community Updates'}]);
 assert.match(announcement,/A community update/);
 assert.doesNotMatch(announcement,/class="post-badge announcement"/);
});


function todayFeed(){
 const context={window:{},Intl,Date};
 vm.runInNewContext(fs.readFileSync('web/community-news.js','utf8'),context);
 const time=Date.parse('2026-12-10T01:30:00Z'),today=Date.parse('2026-12-09T18:30:00Z');
 const story=(n,fields={})=>({id:n.toString(16).padStart(8,'0')+'-1234-4321-9234-111111111111',title:'Headline '+n,type:'News',status:'Published',visibility:'Public',updatedAt:today+n*1000,body:'Community members can follow the new collection schedule. This second sentence must stay out.',...fields});
 return {story,time,today,render:context.window.AuroCommunityNews.rundownMarkup};
}

test('Today’s headline rundown ranks published news by editorial priority in Auroville time',()=>{
 const {story,time,today,render}=todayFeed();
 const input=[
  story(2,{type:'Announcement',summary:'The café reopens on Sunday. No later sentence.'}),
  story(4,{priority:'Urgent',updatedAt:today-1,title:'Yesterday’s urgent story'}),
  story(5,{visibility:'Private',title:'Private content must stay private'}),
  story(9,{priority:'Top story',publishedAt:today+800,summary:'The workshop moves to the new venue. Read on for more.'}),
  story(22,{status:'Draft',title:'unpublished material'}),
  story(3,{priority:'Urgent',body:'Dear friends, The gate opens at 9 am. More context follows.'}),
  story(10,{type:'Discussion',title:'Unrelated discussion'}),
  story(13,{priority:'Urgent',updatedAt:time+1000,title:'Scheduled in the future'}),
 ];
 const output=render(input,time);
 assert.match(output,/Today’s top stories/);
 assert.ok(output.indexOf('Headline 3')<output.indexOf('Headline 9'));
 assert.ok(output.indexOf('Headline 9')<output.indexOf('Headline 2'));
 assert.match(output,new RegExp('/posts/'+input[3].id+'/'));
 assert.doesNotMatch(output,/Yesterday|No later|More context|Read on for|unpublished|Private content|Unrelated|Scheduled in the future/);
 assert.equal((output.match(/<li>/g)||[]).length,3);
});
test('Recent stories are labelled honestly on days without news; duplicates and untrusted markup stay out',()=>{
 const {story,time,today,render}=todayFeed();
 const output=render([story(1,{title:'Recent <em>news</em>',updatedAt:today-1}),story(2,{title:'Recent <em>news</em>',updatedAt:today-100}),story(3,{title:'Wrong link',id:'https://attacker.example/',updatedAt:today-200})],time);
 assert.match(output,/Latest top stories/);
 assert.doesNotMatch(output,/<em>|attacker\.example/);
 assert.match(output,/Recent &lt;em&gt;news&lt;\/em&gt;/);
 assert.equal((output.match(/<li>/g)||[]).length,1);
 assert.equal(render([],time),'');
 const home=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8');
 assert.match(home,/data-private-post-filters hidden/);
 assert.match(home,/data-daily-rundown hidden/);
 assert.match(app,/publicBoard&&latest&&!filtered\?window\.AuroCommunityNews\?\.rundownMarkup/);
});


test('The top-story rundown contains only linked headlines with no thumbnails, summaries or Share buttons',()=>{
 const {story,time,render}=todayFeed();
 const output=render([
  story(1,{title:'New gallery exhibitions',image:'/post-media/sample.jpg',summary:'A private-to-the-article summary.'}),
  story(2,{title:'An unexpected power cut',image:'https://other.example/phone-photo.jpg'}),
  story(3,{title:'Saturday’s Carnatic music concert'})
 ],time);
 assert.match(output,/New gallery exhibitions/);
 assert.match(output,/An unexpected power cut/);
 assert.match(output,/Saturday’s Carnatic music concert/);
 assert.doesNotMatch(output,/<img|<button|daily-news-thumb|daily-news-summary|data-rundown-share|sample\.jpg|other\.example|private-to-the-article/);
});

test('The full top-story headline remains linked to its article',()=>{
 const {story,time,render}=todayFeed(),post=story(1,{title:'A longer community headline remains available in full without a share control'}),html=render([post],time);
 assert.ok(html.includes('<a href="/posts/'+post.id+'/"><strong class="daily-news-headline">'+post.title+'</strong></a>'));
});

test('Published news shows only supplied photos and never inserts a decorative fallback',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);vm.runInNewContext(fs.readFileSync('web/community-news.js','utf8'),context);
 const render=context.window.AuroCommunityNews.articleVisual;
 const base={title:'Endangered Craft Mela',summary:'Learn crafts directly from Tamil Nadu artisans.',type:'News',status:'Published',visibility:'Public',group:''};
 const text=render(base);
 assert.equal(text.markup,'');assert.equal(text.rest,base);
 for(const title of ['New art exhibition','Power shutdown','Community concert'])assert.equal(render({...base,title}).markup,'');
 const first='/post-media/'+'a'.repeat(64)+'.jpg',second='/post-media/'+'b'.repeat(64)+'.jpg';
 const shot={...base,image:first,images:[first,second],imageAlt:'Textured fabric',imageCredit:'Craft collective'};
 const selected=render(shot);assert.ok(selected.markup.includes(first));assert.match(selected.markup,/Textured fabric|Craft collective/);
 assert.deepEqual(Array.from(selected.rest.images),[second]);assert.equal(selected.rest.image,'');assert.equal(shot.images.length,2);
 const email=render({...shot,emailStory:true});assert.ok(email.markup.includes(first));assert.equal(email.rest.image,'');assert.deepEqual(Array.from(email.rest.images),[second]);
 assert.equal(render({...base,visibility:'Private'}).markup,'');
 assert.equal(render({...base,group:'garden'}).markup,'');
 const nav=fs.readFileSync('web/navigation.js','utf8');
 const detail=nav.split('<article class="reference-document post-detail">')[1].split('</article>')[0];
 assert.ok(detail.startsWith('${visual.markup}'));
 assert.ok(detail.indexOf('${byline}')<detail.indexOf('articleMarkup(visual.rest'));
 assert.match(nav,/post-detail-byline.*sourceMarkup\(selected\.source,\{compact:true\}\).*post-detail-date/);
});

test('Mobile conversations keep controls beside the author and thumbnails beside the title',()=>{
 const css=fs.readFileSync('web/mobile.css','utf8').split('/* Mobile conversations:')[1].split('@media(min-width:761px)')[0];
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/\.discussions>\.posts-list>\.post-row\.has-post-thumbnail>\.post-info\{grid-area:2\/1\/3\/3/);
 assert.match(css,/\.post-row-publish\{flex-direction:row/);
 assert.match(css,/\.post-thumbnail\{grid-area:2\/3\/3\/4/);
 assert.doesNotMatch(css,/\.community-news-list/);
});
