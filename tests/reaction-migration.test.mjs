import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

test('Adding angry reactions preserves existing post and news votes and their indexes',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  for(const file of fs.readdirSync('drizzle').filter(file=>file.endsWith('.sql')&&file<'0013').sort())db.exec(fs.readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));
  db.prepare("INSERT INTO auronet_records VALUES ('post','content','{}',1,123,'owner')").run();
  db.prepare("INSERT INTO auronet_news_stories VALUES ('story','{}',123,123)").run();
  db.prepare("INSERT INTO auronet_post_reactions VALUES ('post','existing','👍🏽',123)").run();
  db.prepare("INSERT INTO auronet_news_reactions VALUES ('story','existing','❤️',456)").run();
  db.exec('BEGIN');db.exec(fs.readFileSync('drizzle/0013_angry_reaction.sql','utf8').replaceAll('--> statement-breakpoint',''));db.exec('COMMIT');
  assert.equal(db.prepare('SELECT emoji FROM auronet_post_reactions').get().emoji,'👍🏽');
  assert.equal(db.prepare('SELECT updated_at FROM auronet_news_reactions').get().updated_at,456);
  for(const [table,id,indexName] of [['auronet_post_reactions','post','auronet_post_reactions_counts'],['auronet_news_reactions','story','auronet_news_reaction_counts']]){
   db.prepare(`INSERT INTO ${table} VALUES (?, 'new', '😠', 789)`).run(id);
   assert.equal(db.prepare(`SELECT emoji FROM ${table} WHERE actor='new'`).get().emoji,'😠');
   assert.throws(()=>db.prepare(`INSERT INTO ${table} VALUES (?, 'invalid', 'invalid', 789)`).run(id),/CHECK/);
   assert.ok(db.prepare(`PRAGMA index_list(${table})`).all().some(index=>index.name===indexName));
  }
 }finally{db.close();}
});
