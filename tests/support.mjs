import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
export function setup(){
 const sqlite=new DatabaseSync(':memory:');for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint','')); 
 const DB={prepare(sql){let values=[];return{bind(...args){values=args;return this;},async first(){return sqlite.prepare(sql).get(...values)||null;},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){const r=sqlite.prepare(sql).run(...values);return {meta:{changes:Number(r.changes)}};}};},async batch(statements){sqlite.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const objects=new Map();
 const bytes=value=>typeof value==='string'?new TextEncoder().encode(value):value;
 const BUCKET={async delete(key){objects.delete(key);},async put(key,value){objects.set(key,value instanceof Uint8Array?value:String(value));return {};},async head(key){return objects.has(key)?{size:bytes(objects.get(key)).byteLength}:null;},async get(key,options){if(!objects.has(key))return null;const full=objects.get(key),range=options?.range,v=range?bytes(full).slice(range.offset,range.offset+range.length):full;return{size:bytes(full).byteLength,body:v,text:async()=>typeof v==='string'?v:new TextDecoder().decode(v)};},async list({prefix,limit=1000}){return{objects:[...objects.entries()].filter(([k])=>k.startsWith(prefix)).slice(0,limit).map(([key,value])=>({key,size:Buffer.byteLength(value)}))};}};
 return {env:{DB,BUCKET,OWNER_EMAIL:'owner@example.test',DATA_ENCRYPTION_KEY:randomBytes(32).toString('base64')},sqlite,objects};
}
