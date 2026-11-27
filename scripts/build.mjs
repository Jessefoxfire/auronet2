import {gzipSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {buildSync} from 'esbuild';
const root=process.cwd(),web=path.join(root,'web');
const assets={},routes={};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.webp':'image/webp'};
const excluded=new Set(['golden-dawn-at-matrimandir.png','publish-groups.json','auronet2-golden-flower-wordmark.png','auronet2-golden-flower-wordmark-white.png','gold-five-petal-emblem.png']);
function scan(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
 const file=path.join(dir,entry.name);if(entry.isSymbolicLink())throw Error('Symlinks are not permitted');
 if(entry.isDirectory()){scan(file);continue;}
 const relative='/'+path.relative(web,file).split(path.sep).join('/');
 if(entry.name==='index.html'&&relative!=='/index.html'){const route=relative.slice(0,-10);routes[route]='/index.html';routes[route.replace(/\/$/,'')]='/index.html';continue;}
 if(excluded.has(entry.name))continue;
 const type=types[path.extname(file)];if(!type)throw Error('Unexpected public asset: '+relative);
 if(path.extname(file)==='.css'&&/^\s*(?:const|let|var|function|import|export)\s/m.test(fs.readFileSync(file,'utf8')))throw Error('Unexpected JavaScript in stylesheet: '+relative);
 assets[relative]={type,body:fs.readFileSync(file).toString('base64')};
}}
scan(web);routes['/']='/index.html';routes['/security']=routes['/security/']='/index.html';routes['/privacy-security']=routes['/privacy-security/']='/index.html';
// Keep private application code protected, but avoid repeating membership checks
// for dozens of tiny scripts and styles on every page load. Preserve execution order.
let appHtml=fs.readFileSync(path.join(web,'index.html'),'utf8');
for(const kind of ['css','js']){
 const pattern=kind==='css'?/<link\b[^>]*rel="stylesheet"[^>]*>/g:/<script\b[^>]*src="[^"]+"[^>]*><\/script>/g;
 const tags=[...appHtml.matchAll(pattern)].map(m=>m[0]);
 const contents=tags.map(tag=>{const source=tag.match(kind==='css'?/href="([^"?]+)/:/src="([^"?]+)/)?.[1];if(!source?.startsWith('/')||!assets[source])throw Error('Unsupported application asset');return Buffer.from(assets[source].body,'base64').toString('utf8');}).join(kind==='js'?'\n;\n':'\n');
 if(kind==='js')new Script(contents,{filename:'application-bundle.js'});
 const hash=createHash('sha256').update(contents).digest('hex').slice(0,12),file='/assets/app-'+hash+'.'+kind;
 assets[file]={type:kind==='css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8',body:Buffer.from(contents).toString('base64')};
 let first=true;appHtml=appHtml.replace(pattern,()=>{if(!first)return '';first=false;return kind==='css'?'<link rel="stylesheet" href="'+file+'">':'<script src="'+file+'" defer></script>';});
}
assets['/index.html']={...assets['/index.html'],body:Buffer.from(appHtml).toString('base64')};
for(const route of ['aurosocial','social','buy-sell-donate','bazaar','moderation','news-notes','library','admin','admin/users','admin/events','admin/content','admin/site-copy','admin/survey-results','admin/suggestions','admin/paste-publish','notifications','sign-in','create-account','forgot-password','account-action','account']){routes['/'+route]=routes['/'+route+'/']='/index.html';}
const config=JSON.parse(fs.readFileSync('.openai/hosting.json','utf8'));if(config.static||config.d1!=='DB'||config.r2!=='BUCKET')throw Error('Protected Worker configuration is required');
const newsletterIndex=JSON.parse(fs.readFileSync('server/news-notes-index.json','utf8'));
const privateData={instantJoin:JSON.parse(fs.readFileSync('server/instant-join.json','utf8')),externalNewsSeed:JSON.parse(fs.readFileSync('server/external-news-seed.json','utf8')),newsNotesMetadata:newsletterIndex.issues.map(({pages,...issue})=>({...issue,pageNumbers:pages.map(p=>p.pageNumber)})),newsNotesIndexGzip:gzipSync(JSON.stringify(newsletterIndex)).toString('base64'),...JSON.parse(fs.readFileSync('server/private-data.json','utf8')),newsSyncInstructions:fs.readFileSync('server/news-sync-instructions.md','utf8'),eventsSeed:JSON.parse(fs.readFileSync('server/events-seed.json','utf8'))};
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
const pushNotices=['node_modules/@block65/webcrypto-web-push/LICENSE.md','node_modules/uint8array-extras/license'].map(file=>'/* '+fs.readFileSync(file,'utf8').replaceAll('*/','* /')+' */').join('\n');
const pushCrypto=pushNotices+'\n'+buildSync({stdin:{contents:"export {buildPushPayload} from '@block65/webcrypto-web-push';",resolveDir:root},bundle:true,platform:'browser',target:'es2022',format:'iife',globalName:'AuroPushCrypto',write:false,legalComments:'inline'}).outputFiles[0].text;
const pushSource=fs.readFileSync('server/push-notifications.js','utf8').replace("import {buildPushPayload} from '@block65/webcrypto-web-push';",pushCrypto+'\nconst {buildPushPayload}=AuroPushCrypto;').replace('export function createPushNotifications','function createPushNotifications');
const source=fs.readFileSync('server/worker.js','utf8').replace("import {createSuggestionSummaries} from './suggestion-summaries.js';",()=>fs.readFileSync('server/suggestion-summaries.js','utf8').replace('export function createSuggestionSummaries','function createSuggestionSummaries')).replace("import {createStoryImport} from './story-import.js';",fs.readFileSync('server/story-import.js','utf8').replace('export function createStoryImport','function createStoryImport')).replace("import {reactionEmojis} from './reactions.js';",fs.readFileSync('server/reactions.js','utf8').replace("import reactionOptions from '../web/assets/reaction-options.json' with {type:'json'};",'const reactionOptions='+fs.readFileSync('web/assets/reaction-options.json','utf8')+';').replace('export const reactionEmojis','const reactionEmojis')).replace("import {createJoinSurvey} from './join-survey.js';",fs.readFileSync('server/join-survey.js','utf8').replace('export function createJoinSurvey','function createJoinSurvey')).replace("import {createSourceNews} from './source-news.js';",fs.readFileSync('server/source-news.js','utf8').replace('export function createSourceNews','function createSourceNews')).replace("import {createPushNotifications} from './push-notifications.js';",pushSource).replace("import {createNativeAuth} from './native-auth.js';",fs.readFileSync('server/native-auth.js','utf8').replace('export function createNativeAuth','function createNativeAuth'));
const bundledSource=source.replace("import {createExternalNews} from './external-news.js';",fs.readFileSync('server/external-news.js','utf8').replace('export async function','async function').replace('export function','function')).replace("import {createNotificationPreferences} from './notification-preferences.js';",fs.readFileSync('server/notification-preferences.js','utf8').replace('export function createNotificationPreferences','function createNotificationPreferences')).replace("import {createNotifications} from './notifications.js';",fs.readFileSync('server/notifications.js','utf8').replaceAll('export function ','function ')).replace("import {createNewsletterSearch} from './newsletter-search.js';",fs.readFileSync('server/newsletter-search.js','utf8').replace('export function createNewsletterSearch','function createNewsletterSearch')).replace("import {createProfile} from './profile.js';",fs.readFileSync('server/profile.js','utf8').replace('export function createProfile','function createProfile')).replace("import {createEventAssistant} from './event-assistant.js';",fs.readFileSync('server/event-assistant.js','utf8').replace('export function createEventAssistant','function createEventAssistant')).replace("import {createModeration} from './moderation.js';",fs.readFileSync('server/moderation.js','utf8').replace('export function createModeration','function createModeration')).replace("import {createCarousel} from './carousel.js';",fs.readFileSync('server/carousel.js','utf8').replace('export function createCarousel','function createCarousel')).replace("import {quoteOfDay} from './daily-quotes.js';",fs.readFileSync('server/daily-quotes.js','utf8').replaceAll('export const ','const ').replaceAll('export function ','function ')).replace("import {createNewsSync} from './news-sync.js';",fs.readFileSync('server/news-sync.js','utf8').replace('export function createNewsSync','function createNewsSync'));
const finalSource=bundledSource.replace("import {createNewsletterReader} from './newsletter-reader.js';",fs.readFileSync('server/newsletter-reader.js','utf8').replace('export function createNewsletterReader','function createNewsletterReader')).replace("import {createMarketplace} from './marketplace.js';",fs.readFileSync('server/marketplace.js','utf8').replace('export function createMarketplace','function createMarketplace'));
const publicAccess=JSON.parse(fs.readFileSync('server/public-access.json','utf8')).enabled===true;
fs.writeFileSync('dist/server/index.js',finalSource+'\nexport default createWorker('+JSON.stringify({assets,routes,privateData,publicAccess})+');\n');
fs.writeFileSync('dist/.openai/hosting.json',JSON.stringify(config,null,2)+'\n');
console.log(`Built protected Worker: ${Object.keys(assets).length} assets, ${Object.keys(routes).length} routes`);
