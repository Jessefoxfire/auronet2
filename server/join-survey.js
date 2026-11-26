export function createJoinSurvey({HttpError,encrypt,decrypt,exactFields,textField}){
 const definition={version:1,introduction:'We would very much appreciate your participation in this short survey about the community.',statement:'Why do you want to join AuroNet2? Tell us about your connection to Auroville, what you hope to get from this space, and how you’d like to take part. Reading and listening count, too.',minimumWords:300,questions:[
  {id:'q1',question:'How satisfied are you with the work of the Auroville Foundation under the current administration?',options:['Very dissatisfied','Quite dissatisfied','Moderately dissatisfied','Somewhat dissatisfied','Slightly dissatisfied','Slightly satisfied','Somewhat satisfied','Moderately satisfied','Quite satisfied','Very satisfied']},
  {id:'q2',question:'Compared with before the current administration took office, how has Auroville changed?',options:['Much worse','Considerably worse','Moderately worse','Slightly worse','Pretty much the same','Slightly better','Somewhat better','Moderately better','Considerably better','Much better']},
  {id:'q3',question:'How much say should Auroville residents have in major decisions that affect the community?',options:['No say','Be informed after a decision is made','Be informed before a decision is made','Be invited to give feedback before a decision is made','Be consulted and receive an explanation of the decision','Help develop the options, while the administration makes the final decision','Formally recommend a preferred option, while the administration makes the final decision','Share decision-making on some major issues','Share decision-making on most major issues','Share decision-making on all major issues that affect the community']}
 ],followups:[
  'A proposal could benefit most residents but would make daily life harder for a small group. What should happen before a decision is made?',
  'A decision needs to be made by tomorrow, and there’s no time to consult everyone. Who should make it, and what should they explain afterwards?',
  'You strongly disagree with a proposal and the thread has started getting personal. What would you actually write, if anything?',
  'Someone you usually disagree with points out a factual error in your post. They’re right, but others are already sharing it. What do you do?',
  'A friend shares a claim you can’t verify and asks you to repost it. They say waiting could mean missing the chance to act. How would you respond?',
  'A private post raises an issue the wider community should know about. What, if anything, would you share outside AuroNet2, and how would you decide?',
  'Which decisions should residents help make directly, and which should a smaller group be trusted to make? Give one example of each.',
  'A newcomer who doesn’t know Auroville’s history spots a problem that longtime members dismiss. How would you handle their contribution?',
  'A friend breaks a discussion rule while arguing for something you support. What would you say to them, if anything?',
  'What’s one thing about Auroville that you’d keep even if changing it would be more efficient? What’s one thing you’d change even if it’s familiar and well loved?',
  'Tell us about a time someone’s feedback changed your mind or improved your approach. What did you do differently afterwards?',
  'If a decision went against you after a fair process, what would you do next? What, if anything, would make you ask for it to be reconsidered?'
 ]};
 const wordCount=value=>value.trim().split(/\s+/u).filter(word=>/[\p{L}\p{N}]/u.test(word)).length;
 const requiresFollowup=({q1,q2,q3})=>!(q1===1&&(q2===1||q2===2)&&q3>=8&&q3<=10);
 function validate(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new HttpError(400,'Please complete the community survey.');exactFields(input,['q1','q2','q3','statement','followups']);
  for(const {id} of definition.questions)if(!Number.isInteger(input[id])||input[id]<1||input[id]>10)throw new HttpError(400,'Choose an answer from 1 to 10 for each survey question.');
  const followupRequired=requiresFollowup(input),statement=textField(input.statement||'',20000),words=wordCount(statement),answers=input.followups===undefined?[]:input.followups;
  if(!Array.isArray(answers)||answers.length!==0&&answers.length!==12)throw new HttpError(400,'Please answer all 12 follow-up questions.');
  const followups=answers.map(answer=>textField(answer,2000,followupRequired));
  if(followupRequired&&(words<definition.minimumWords||followups.length!==12))throw new HttpError(400,words<definition.minimumWords?'Please write at least 300 words about why you want to join.':'Please answer all 12 follow-up questions.');
  return {version:definition.version,submittedAt:Date.now(),followupRequired,questions:definition.questions.map(q=>({id:q.id,question:q.question,value:input[q.id],label:q.options[input[q.id]-1]})),statement,wordCount:words,followups:followups.map((answer,index)=>({question:definition.followups[index],answer}))};
 }
 async function save(env,memberId,submission){const key='join-survey:'+memberId,value=await encrypt(env,submission,key);await env.DB.prepare('INSERT INTO auronet_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,value).run();}
 async function readMany(env,ids){const result=new Map();for(let i=0;i<ids.length;i+=80){const keys=ids.slice(i,i+80).map(id=>'join-survey:'+id),{results}=await env.DB.prepare('SELECT key,value FROM auronet_settings WHERE key IN ('+keys.map(()=>'?').join(',')+')').bind(...keys).all();await Promise.all(results.map(async row=>result.set(row.key.slice(12),await decrypt(env,row.value,row.key))));}return result;}
 async function results(env){const {results:members}=await env.DB.prepare('SELECT id,name,email,status,created_at FROM auronet_members ORDER BY created_at DESC LIMIT 500').all(),surveys=await readMany(env,members.map(member=>member.id)),submissions=members.filter(member=>surveys.has(member.id)).map(member=>({...member,survey:surveys.get(member.id)})),questions=definition.questions.map(question=>({...question,counts:question.options.map((_,index)=>submissions.filter(s=>s.survey.questions.some(q=>q.id===question.id&&q.value===index+1)).length)}));return {total:submissions.length,questions,submissions};}
 return {definition,validate,save,readMany,results,requiresFollowup,wordCount};
}
