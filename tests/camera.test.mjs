import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Camera access starts only on request, asks for no microphone, and stops after closing even if permission resolves late',async()=>{
 for(const closeEarly of [false,true]){let resolveStream,requests=0,stops=0,plays=0;const handlers={},controls={'video':{play:async()=>plays++},'[role=status]':{},'[data-capture]':{},'[data-close]':{}},dialog={setAttribute(){},querySelector:s=>controls[s],addEventListener:(name,handler)=>handlers[name]=handler,showModal(){this.open=true;},close(){this.open=false;handlers.close?.();},remove(){this.removed=true;}},context={window:{addEventListener(){},removeEventListener(){}},document:{createElement:()=>dialog,body:{append(){}}},navigator:{mediaDevices:{getUserMedia(options){requests++;assert.equal(options.audio,false);return new Promise(resolve=>resolveStream=resolve);}}}};
  vm.runInNewContext(fs.readFileSync('web/post-editor.js','utf8'),context);assert.equal(requests,0);const opening=context.window.AuroPostEditor.openCamera(()=>{});assert.equal(requests,1);if(closeEarly)dialog.close();resolveStream({getTracks:()=>[{stop(){stops++;}}]});await opening;if(!closeEarly){assert.equal(plays,1);assert.equal(controls['[data-capture]'].disabled,false);dialog.close();}else assert.equal(plays,0);assert.equal(stops,1);assert.equal(dialog.removed,true);
 }
});
