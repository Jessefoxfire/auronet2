import {gzipSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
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
 assets[relative]={type,body:fs.readFileSync(file).toString('base64')};
}}
scan(web);routes['/']='/index.html';routes['/security']=routes['/security/']='/index.html';routes['/privacy-security']=routes['/privacy-security/']='/index.html';
for(const route of ['buy-sell-donate','bazaar','moderation','news-notes','library','admin','admin/users','admin/events','admin/content','admin/site-copy','notifications','sign-in','create-account','forgot-password','account-action','account']){routes['/'+route]=routes['/'+route+'/']='/index.html';}
const config=JSON.parse(fs.readFileSync('.openai/hosting.json','utf8'));if(config.static||config.d1!=='DB'||config.r2!=='BUCKET')throw Error('Protected Worker configuration is required');
const privateData={newsNotesIndexGzip:gzipSync(fs.readFileSync('server/news-notes-index.json')).toString('base64'),...JSON.parse(fs.readFileSync('server/private-data.json','utf8')),newsSyncInstructions:fs.readFileSync('server/news-sync-instructions.md','utf8'),eventsSeed:JSON.parse(fs.readFileSync('server/events-seed.json','utf8'))};
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
const source=fs.readFileSync('server/worker.js','utf8').replace("import {createNativeAuth} from './native-auth.js';",fs.readFileSync('server/native-auth.js','utf8').replace('export function createNativeAuth','function createNativeAuth'));
const bundledSource=source.replace("import {createNotificationPreferences} from './notification-preferences.js';",fs.readFileSync('server/notification-preferences.js','utf8').replace('export function createNotificationPreferences','function createNotificationPreferences')).replace("import {createNotifications} from './notifications.js';",fs.readFileSync('server/notifications.js','utf8').replaceAll('export function ','function ')).replace("import {createNewsletterSearch} from './newsletter-search.js';",fs.readFileSync('server/newsletter-search.js','utf8').replace('export function createNewsletterSearch','function createNewsletterSearch')).replace("import {createProfile} from './profile.js';",fs.readFileSync('server/profile.js','utf8').replace('export function createProfile','function createProfile')).replace("import {createEventAssistant} from './event-assistant.js';",fs.readFileSync('server/event-assistant.js','utf8').replace('export function createEventAssistant','function createEventAssistant')).replace("import {createModeration} from './moderation.js';",fs.readFileSync('server/moderation.js','utf8').replace('export function createModeration','function createModeration')).replace("import {createCarousel} from './carousel.js';",fs.readFileSync('server/carousel.js','utf8').replace('export function createCarousel','function createCarousel')).replace("import {quoteOfDay} from './daily-quotes.js';",fs.readFileSync('server/daily-quotes.js','utf8').replaceAll('export const ','const ').replaceAll('export function ','function ')).replace("import {createNewsSync} from './news-sync.js';",fs.readFileSync('server/news-sync.js','utf8').replace('export function createNewsSync','function createNewsSync'));
const finalSource=bundledSource.replace("import {createNewsletterReader} from './newsletter-reader.js';",fs.readFileSync('server/newsletter-reader.js','utf8').replace('export function createNewsletterReader','function createNewsletterReader')).replace("import {createMarketplace} from './marketplace.js';",fs.readFileSync('server/marketplace.js','utf8').replace('export function createMarketplace','function createMarketplace'));
const publicAccess=JSON.parse(fs.readFileSync('server/public-access.json','utf8')).enabled===true;
fs.writeFileSync('dist/server/index.js',finalSource+'\nexport default createWorker('+JSON.stringify({assets,routes,privateData,publicAccess})+');\n');
fs.writeFileSync('dist/.openai/hosting.json',JSON.stringify(config,null,2)+'\n');
console.log(`Built protected Worker: ${Object.keys(assets).length} assets, ${Object.keys(routes).length} routes`);
