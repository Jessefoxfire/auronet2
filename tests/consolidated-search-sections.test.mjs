import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

function setup(name,search,request){
 const window={AuroSecurity:{request,session:{role:'User'},ready:Promise.resolve({role:'User'})},AuroPostEditor:{imageFieldsMarkup:()=>'',documentFields:()=>'',emojiMarkup:()=>''},addEventListener(){}};
 const nodes=new Map();
 const node=selector=>{
  if(!nodes.has(selector))nodes.set(selector,{hidden:true,addEventListener(type,listener){this['on'+type]=listener;},setAttribute(){},focus(){},classList:{toggle(){}},querySelector:()=>null});
  return nodes.get(selector);
 };
 const root={dataset:{},isConnected:true,querySelector:node,querySelectorAll:()=>[],closest:()=>null,addEventListener(){},classList:{toggle(){}}};
 vm.runInNewContext(fs.readFileSync('web/'+name+'.js','utf8'),{window,document:{querySelector:()=>null,createElement:tag=>({tag})},location:{search},URLSearchParams,clearTimeout,postAuthorAvatar:()=>''});
 return {window,root,node};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('Groups use the shared search via q links without an inline field',async()=>{
 const {window,root,node}=setup('groups','?q=council',async url=>{
  assert.equal(url,'/api/community-groups');
  return {groups:[{id:'a',name:'Auroville Council'},{id:'b',name:'Farm Circle'}]};
 });
 assert.doesNotMatch(window.AuroGroups.markup(),/type="search"/);
 window.AuroGroups.bind(root);
 await settle();
 assert.match(node('.community-group-list').innerHTML,/Auroville Council/);
 assert.doesNotMatch(node('.community-group-list').innerHTML,/Farm Circle/);
 assert.equal(node('.group-status').textContent,'1 group matching “council”');
});

test('Marketplace uses q links while retaining its listing type controls',async()=>{
 const {window,root,node}=setup('marketplace','?q=bicycle',async url=>{
  assert.equal(url,'/api/marketplace');
  return {listings:[{id:'a',title:'Blue bicycle',kind:'Sell',status:'Active'},{id:'b',title:'Kitchen table',kind:'Donate',status:'Active'}]};
 });
 const markup=window.AuroMarketplace.markup();
 assert.doesNotMatch(markup,/type="search"/);
 assert.match(markup,/data-kind="Donate"/);
 window.AuroMarketplace.bind(root);
 await settle();
 assert.match(node('.market-grid').innerHTML,/Blue bicycle/);
 assert.doesNotMatch(node('.market-grid').innerHTML,/Kitchen table/);
 assert.equal(node('.market-status').textContent,'1 listing matching “bicycle”');
});

test('Products and services guide opens directly from guideq and keeps its own browsing controls',async()=>{
 const {window,root,node}=setup('local-guide','?q=person&guideq=repair',async url=>{
  assert.equal(url,'/api/local-guide?scope=published');
  return {entries:[{id:'a',title:'Bicycle repairs'},{id:'b',title:'Fresh vegetables'}],canReview:false};
 });
 window.AuroLocalGuide.mount(root);
 await settle();
 assert.doesNotMatch(root.innerHTML,/type="search"/);
 assert.equal(node('#local-guide-details').hidden,false);
 assert.match(node('.guide-results').innerHTML,/Bicycle repairs/);
 assert.doesNotMatch(node('.guide-results').innerHTML,/Fresh vegetables/);
 node('[data-guide-browse]').onclick();
 assert.equal(node('#local-guide-details').hidden,true);
});

test('Only the Dry Fall service opens its gallery by default and releases it on close',async()=>{
 const {window,root,node}=setup('local-guide','?guideq=carpentry',async()=>({entries:[
  {id:'a',title:'Carpentry and tree-cutting services',provider:'Mani',kind:'Service',location:'Dryfall forestcarpentry, Rajeshwari College Rd'},
  {id:'b',title:'Other carpentry',provider:'Mani',kind:'Service',location:'Auroville'},
  {id:'c',title:'Carpentry tools',provider:'Mani',kind:'Product',location:'Dry Fall Forest Carpentry'},
  {id:'d',title:'Another provider',provider:'Other',kind:'Service',location:'Dry Fall Forest Carpentry'}
 ]}));
 window.AuroLocalGuide.mount(root);
 await settle();
 const results=node('.guide-results');
 assert.equal(results.innerHTML.match(/View gallery/g)?.length,1);
 assert.match(results.innerHTML,/Carpentry and tree-cutting services.*<details class="guide-portfolio" open>/);
 assert.match(results.innerHTML,/forestcarpentry\.dryfall\.org\/keeth-house/);
 assert.match(results.innerHTML,/<iframe[^>]*loading="lazy"[^>]*src="https:\/\/www\.instagram\.com\/forestcarpentry_av_since_1981\/embed\/"/);
 let frame;
 const target={open:true,matches:selector=>selector==='details.guide-portfolio',querySelector:()=>({replaceChildren(child){frame=child;}})};
 results.ontoggle({target});
 assert.equal(frame.tag,'iframe');
 assert.equal(frame.loading,'lazy');
 assert.equal(frame.src,'https://www.instagram.com/forestcarpentry_av_since_1981/embed/');
 target.open=false;
 results.ontoggle({target});
 assert.equal(frame,undefined);
});

test('Uploaded listing images appear immediately, while billable Maps photos remain opt-in',async()=>{
 const {window,root,node}=setup('local-guide','?guideq=repair',async url=>{
  assert.equal(url,'/api/local-guide?scope=published');
  return {entries:[{id:'a',title:'Bicycle repair',kind:'Service',images:['/example.jpg'],mapsGallery:true,mapUrl:'https://maps.google.com/example'}],canReview:false};
 });
 window.AuroLocalGuide.mount(root);
 await settle();
 const html=node('.guide-results').innerHTML;
 assert.match(html,/<img src="\/example\.jpg"/);
 assert.match(html,/<details class="guide-portfolio" data-maps-gallery="a">/);
 assert.doesNotMatch(html,/<details[^>]*\bopen\b/);
});

test('AuroSocial no longer displays its own search field and sends both responsive controls to the shared dialog',()=>{
 const {window}=setup('social','',()=>{});
 const markup=window.AuroSocial.markup();
 assert.doesNotMatch(markup,/type="search"|data-social-nav="search"/);
 assert.equal((markup.match(/data-open-unified-search/g)||[]).length,2);
 assert.match(markup,/data-social-nav="media"/);
 assert.match(markup,/data-social-nav="mine"/);
});
