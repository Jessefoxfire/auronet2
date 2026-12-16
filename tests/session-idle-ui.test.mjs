import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Cached pages clear old idle locks without scheduling sign-out, polling activity or hiding drafts',()=>{
 const classes=new Set(['session-idle-locked']);let removed=0;
 vm.runInNewContext(fs.readFileSync('web/session-idle.js','utf8'),{
  document:{documentElement:{classList:{remove:value=>classes.delete(value)}},querySelectorAll:()=>[{remove(){removed++;}}]},
  window:{AuroSecurity:{ready:Promise.resolve({authenticated:true,idleTimedOut:true})}},
  setTimeout(){throw Error('No inactivity timer should be scheduled.');},
  fetch(){throw Error('Inactivity must not send activity or logout requests.');},
  location:{search:'?reason=idle&idle_lock=1',replace(){throw Error('An idle page must not redirect.');}}
 });
 assert.equal(classes.size,0);assert.equal(removed,1);
});
