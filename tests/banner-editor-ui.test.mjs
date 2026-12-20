import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Banner editor loads checked stories, keeps selection when searching, and saves unchecked/checked changes',async()=>{
 const requests=[],events=[],feedback=[],head='Current important post',next='Café craft event <today>';
 const current={id:'current',title:head,type:'Announcement',updatedAt:1796947200000},newStory={id:'new-story',title:next,type:'General',updatedAt:1797033600000};
 const save={},form={querySelector:()=>save},rows=[{hidden:false},{hidden:false}],inputs=[{type:'checkbox',value:current.id,checked:true},{type:'checkbox',value:newStory.id,checked:false}];
 const dates=[{type:'date',dataset:{bannerExpiry:current.id},value:''},{type:'date',dataset:{bannerExpiry:newStory.id},value:''}];const list={querySelectorAll:s=>s==='[data-banner-row]'?rows:[...inputs,...dates]},search={value:''},count={},status={},empty={};
 const mapping={'form':form,'[data-banner-stories]':list,'[data-banner-search]':search,'[data-banner-count]':count,'[data-banner-status]':status,'[data-banner-no-results]':empty};
 const root={isConnected:true,querySelector:s=>mapping[s]};
 const context={$:()=>root,escapeHTML:s=>String(s).replace(/[<>&"]/g,v=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[v])),icon:()=>'',document:{},
  CustomEvent:class{constructor(name,input){this.name=name;this.detail=input.detail;}},
  window:{dispatchEvent:e=>events.push(e),AuroButtonFeedback:{clear(){},show(_button,state,label){feedback.push([state,label]);}},AuroSecurity:{ready:Promise.resolve({role:'Admin'}),request:async(path,options)=>{
   requests.push({path,options});
   return options?.method==='PUT'?{storyIds:[newStory.id],version:3}:{selectedIds:[current.id],version:2,limit:20,stories:[newStory,current]};
  }}}};
 vm.runInNewContext(fs.readFileSync('web/management.js','utf8'),context);
 assert.match(context.window.AuroManagement.adminMarkup('banner'),/href="\/admin\/banner\/" class="selected">Banner editor/);
 await context.window.AuroManagement.bindAdmin('banner');
 assert.match(list.innerHTML,/value="current" checked/);
 assert.match(list.innerHTML,/Café craft event &lt;today&gt;/);
 assert.equal(count.textContent,'1 on banner');assert.equal(save.disabled,true);assert.equal(dates[1].disabled,true);dates[0].value='2027-01-09';list.onchange({target:dates[0]});assert.equal(save.disabled,false,'changing only a date enables Save');dates[0].value='';list.onchange({target:dates[0]});assert.equal(save.disabled,true);
 search.value='cafe';search.oninput();assert.equal(rows[0].hidden,true);assert.equal(rows[1].hidden,false);
 search.value='';search.oninput();inputs[0].checked=false;list.onchange({target:inputs[0]});
 inputs[1].checked=true;list.onchange({target:inputs[1]});assert.equal(dates[1].disabled,false);dates[1].value='2027-01-09';list.onchange({target:dates[1]});
 assert.equal(save.disabled,false);await form.onsubmit({preventDefault(){}});
 assert.deepEqual(JSON.parse(JSON.stringify(requests)),[{path:'/api/admin/banner'},{path:'/api/admin/banner',options:{method:'PUT',data:{storyIds:[newStory.id],expiresOn:{[newStory.id]:'2027-01-09'},version:2}}}]);
 assert.equal(events[0].name,'auronet:banner-selection');assert.equal(save.disabled,true);
 assert.deepEqual(feedback.at(-1),['success','Saved!']);
});
