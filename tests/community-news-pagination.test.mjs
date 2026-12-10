import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const news=Array.from({length:24},(_,i)=>({title:'News '+(i+1),source:{website:'https://example.test/'}}));
const ids=html=>[...html.matchAll(/<article>(News \d+)<\/article>/g)].map(m=>m[1]);
function tools(){
 const window={AuroSecurity:{session:{role:'User'}}};
 runInNewContext(readFileSync('web/community-news.js','utf8'),{window,row:item=>`<article>${item.title}</article>`});
 return window.AuroCommunityNews;
}

test('News and Announcements starts with ten posts and reuses unified search in Posts mode',()=>{
 const ui=tools(),html=ui.markup(news);
 assert.deepEqual(ids(html),news.slice(0,10).map(post=>post.title));
 assert.match(html,/Showing 10 of 24 posts/);
 assert.match(html,/Show Previous Posts/);
 assert.match(html,/data-open-unified-search data-search-start-filter="posts"[^>]*>Search Posts<\/button>/);
 assert.doesNotMatch(ui.markup(news.slice(0,10)),/Show Previous Posts/);
 assert.match(ui.markup([]),/No news or announcements published yet/);
});

test('Show Previous Posts appends the next ten, preserves order and stops at the final post',()=>{
 const ui=tools(),more={},status={},visible=ids(ui.markup(news)),focused=[];
 const node=name=>({querySelector:()=>({focus:()=>focused.push(name)})});
 const list={children:visible.map(node),insertAdjacentHTML(position,html){
  assert.equal(position,'beforeend');const added=ids(html);
  visible.push(...added);this.children.push(...added.map(node));
 }};
 ui.bind({querySelector:s=>({'[data-previous-news]':more,'#community-news-list':list,'[data-news-pagination-status]':status})[s]},news);
 more.onclick();assert.deepEqual(visible,news.slice(0,20).map(post=>post.title));assert.equal(status.textContent,'Showing 20 of 24 posts');assert.equal(more.hidden,false);
 more.onclick();assert.deepEqual(visible,news.map(post=>post.title));assert.equal(status.textContent,'Showing 24 of 24 posts');assert.equal(more.hidden,true);
 assert.deepEqual(focused,['News 11','News 21']);
 more.onclick();assert.equal(visible.length,24);
});
