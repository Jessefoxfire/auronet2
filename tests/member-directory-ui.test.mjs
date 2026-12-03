import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Directory search uses the search field when an admin upload input is also present, and tab changes preserve route state',async()=>{
 const search={value:''},file={value:''},category={value:''},address={value:''},status={},results={replaceChildren(){}},source={},prev={},next={},position={},route={dataset:{routeKey:'/directory/'}},buttons=['people','units'].map(kind=>({dataset:{kind},setAttribute(){}})),requests=[],location={href:'https://test.example/directory/',pathname:'/directory/',search:''};
 const nodes={'input':file,'input[type="search"]':search,'[data-category]':category,'[data-address]':address,'.directory-status':status,'.directory-results':results,'.directory-source':source,'[data-prev]':prev,'[data-next]':next,'[data-page]':position};
 const root={isConnected:true,querySelector:s=>nodes[s],querySelectorAll:()=>buttons,closest:()=>route},data={kind:'people',copiedAt:'2026-12-03',sourceUrl:'https://aiis.auroville.org.in/directory',counts:{people:1,units:1},total:0,page:1,pages:1,entries:[],categories:[],addresses:[]};
 const context={URL,URLSearchParams,location,history:{replaceState(_a,_b,url){const u=new URL(url,location.href);location.href=u.href;location.pathname=u.pathname;location.search=u.search;}},setTimeout:fn=>{fn();return 1;},clearTimeout(){},window:{AuroSecurity:{ready:Promise.resolve({role:'User'}),async request(url){requests.push(url);return data;}}}};vm.runInNewContext(fs.readFileSync('web/member-directory.js','utf8'),context);context.window.AuroMemberDirectory.bind(root);await new Promise(resolve=>setImmediate(resolve));
 search.value='repair workshop';assert.equal(typeof search.oninput,'function');search.oninput();await new Promise(resolve=>setImmediate(resolve));assert.equal(new URL('https://test.example'+requests.at(-1)).searchParams.get('q'),'repair workshop');
 buttons[1].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(route.dataset.routeKey,'/directory/?kind=units');assert.equal(new URL('https://test.example'+requests.at(-1)).searchParams.get('kind'),'units');assert.equal(search.value,'repair workshop');
});
