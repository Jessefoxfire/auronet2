// Send prepared, short-lived encrypted batches to the selected Auronet2 site.
import fs from 'node:fs';
import path from 'node:path';
const target=new URL(process.argv[2]);if(target.protocol!=='https:'||target.username||target.password||target.pathname!=='/')throw Error('Use the HTTPS site origin.');
const root=path.resolve('.local/aiis-directory/photos/service-batches'),files=fs.readdirSync(root).filter(name=>/^photos-\d{4}\.json$/.test(name)).sort();
for(let i=0;i<files.length;i++){
 const batch=JSON.parse(fs.readFileSync(path.join(root,files[i]),'utf8'));
 const response=await fetch(new URL('/api/directory-photo-copy',target),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(55000)}),result=await response.json();
 if(!response.ok)throw Error('Batch '+(i+1)+' failed ('+response.status+'): '+String(result.error||'Import unavailable'));
 console.log(JSON.stringify({batch:i+1,batches:files.length,added:result.added,importedCount:result.importedCount}));
}
