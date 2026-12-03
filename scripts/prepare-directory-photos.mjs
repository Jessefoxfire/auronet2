// Only encrypted import batches and photos in ignored .local/; never bundle these in source.
import fs from 'node:fs';
import path from 'node:path';
import {encrypt} from '../server/worker.js';
const root=path.resolve('.local/aiis-directory'),directory=JSON.parse(fs.readFileSync(path.join(root,'validated-copy.json'),'utf8')),index=JSON.parse(fs.readFileSync(path.join(root,'photos/prepared-index.json'),'utf8')),key=fs.readFileSync(path.join(root,'import-key'),'utf8').trim();
const service=process.argv.includes('--service');
const batches=[];let batch=[],size=0;
for(const record of directory.people){const file=index[decodeURIComponent(record.photoSourceUrl||'')];if(!file)continue;const item={id:record.id,sourceUrl:record.photoSourceUrl,jpeg:fs.readFileSync(file).toString('base64')},length=JSON.stringify(item).length;if(batch.length&&(batch.length===50||size+length>1800000)){batches.push(batch);batch=[];size=0;}batch.push(item);size+=length;}
if(batch.length)batches.push(batch);
const target=path.join(root,service?'photos/service-batches':'photos/batches');fs.mkdirSync(target,{recursive:true});
for(let i=0;i<batches.length;i++){const sealed={v:1,kind:'profile-photos',count:batches[i].length,payload:await encrypt({DATA_ENCRYPTION_KEY:key},{photos:batches[i],...(service?{expiresAt:Date.now()+20*60000}:{})},service?'aiis-directory-photos-service-v1':'aiis-directory-photos-v1')};fs.writeFileSync(path.join(target,'photos-'+String(i+1).padStart(4,'0')+'.json'),JSON.stringify(sealed),{mode:0o600});}
console.log(JSON.stringify({batches:batches.length,peopleWithPictures:batches.flat().length}));
