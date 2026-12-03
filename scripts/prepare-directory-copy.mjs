// Raw files, the encryption key and the sealed copy stay in .local/. Import through the authenticated admin form.
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {encrypt} from '../server/worker.js';
const root=path.resolve('.local/aiis-directory'),report={copiedAt:'2026-12-03',sources:{people:'https://aiis.auroville.org.in/directory',units:'https://aiis.auroville.org.in/units'}};
const snapshot={copiedAt:report.copiedAt,people:[],units:[]};
for(const [kind,expected]of [['people',377],['units',71]]){
 const pages=fs.readdirSync(path.join(root,kind)).filter(n=>/^page-\d+\.json$/.test(n)).sort().map(n=>JSON.parse(fs.readFileSync(path.join(root,kind,n),'utf8'))),numbers=new Set(pages.map(p=>p.page));
 const missing=Array.from({length:expected},(_,i)=>i+1).filter(n=>!numbers.has(n));if(missing.length||pages.length!==expected)throw Error('Incomplete '+kind+' directory: '+missing.join(','));
 const seen=new Set();let skippedEmpty=0,duplicates=0,rows=0;
 for(const p of pages)for(const record of p.records){rows++;if(!record.name||record.name.trim()==='None'){if(record.email||record.phone||record.executives?.length)throw Error('An unnamed record has contact details; review it manually.');skippedEmpty++;continue;}
  const signature=createHash('sha256').update(JSON.stringify(record)).digest('hex');if(seen.has(signature)){duplicates++;continue;}seen.add(signature);snapshot[kind].push({...record,id:signature.slice(0,24),sourceUrl:p.sourceUrl,sourcePage:p.page});
 }
 report[kind]={sourcePages:expected,sourceRows:rows,imported:snapshot[kind].length,skippedEmpty,exactDuplicatesRemoved:duplicates};
}
report.executiveRecords=snapshot.units.reduce((n,r)=>n+(r.executives?.length||0),0);snapshot.sourcePages={people:377,units:71};
const keyPath=path.join(root,'import-key');if(!fs.existsSync(keyPath))fs.writeFileSync(keyPath,randomBytes(32).toString('base64'),{mode:0o600});const key=fs.readFileSync(keyPath,'utf8').trim();
const sealed={v:1,copiedAt:report.copiedAt,counts:{people:snapshot.people.length,units:snapshot.units.length},payload:await encrypt({DATA_ENCRYPTION_KEY:key},snapshot,'aiis-directory-v1')};
fs.writeFileSync(path.join(root,'sealed-snapshot.json'),JSON.stringify(sealed)+'\n',{mode:0o600});fs.writeFileSync(path.join(root,'validated-copy.json'),JSON.stringify(snapshot,null,2)+'\n',{mode:0o600});fs.writeFileSync(path.join(root,'validation-report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report,null,2));
