import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Applying saved site copy retains the explicit line break before reconnected',()=>{
 const title={children:[],replaceChildren(...nodes){this.children=nodes;},append(node){this.children.push(node);}},node={},context={window:{dispatchEvent(){}},document:{createTextNode:text=>({text}),createElement:tag=>({tag})},$:selector=>selector==='.banner-intro h1'?title:node,CustomEvent:class{}};
 const source=fs.readFileSync('web/app.js','utf8').split('window.applySiteCopy=')[1].split('window.refreshManagedContent=')[0];vm.runInNewContext('window.applySiteCopy='+source,context);context.window.applySiteCopy({headline:'Our community,',accent:'reconnected.',tagline:'Together',quote:'Joy',quoteAuthor:'The Mother'});assert.equal(title.children[0].text,'Our community,');assert.equal(title.children[1].tag,'br');assert.equal(title.children[2].textContent,'reconnected.');
});
