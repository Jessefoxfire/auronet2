import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js=fs.readFileSync('web/community-carousel.js','utf8');
const frame=vm.runInNewContext(js.slice(js.indexOf(' const clamp='),js.indexOf(' const frames='))+';frameGeometry');
const layout=(...args)=>Object.fromEntries(Object.entries(frame(...args)).map(([k,v])=>[k,Math.round(v*1e6)/1e6]));
test('The zoom minimum fits the entire portrait and landscape; fill remains unchanged',()=>{
 assert.deepEqual(layout(600,400,300,600,{x:0,y:100,zoom:0}),{width:200,height:400,left:200,top:0});
 assert.deepEqual(layout(600,400,1200,400,{x:100,y:0,zoom:0}),{width:600,height:200,left:0,top:100});
 assert.deepEqual(layout(600,400,300,600,{x:25,y:75,zoom:1}),{width:600,height:1200,left:0,top:-600});
 assert.deepEqual(layout(600,400,300,600,{x:0,y:50,zoom:.5}),{width:400,height:800,left:100,top:-200});
});
