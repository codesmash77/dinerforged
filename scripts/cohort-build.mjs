import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {DINER_NETLIFY_NOTE} from './netlify-attribution.mjs';
const descriptor=JSON.parse(readFileSync('dist/version.json','utf8')),release=descriptor.build;
if(!/^[a-f0-9]{16}$/.test(release))throw Error('Invalid build ID');
const handoffPaths=['/update-handoff/v1/shell.txt','/update-handoff/v1/bridge.js','/update-handoff/v1/style.css'];
const handoffIntegrity=Object.fromEntries(handoffPaths.map(path=>[path,'sha256-'+createHash('sha256').update(readFileSync('dist'+path)).digest('base64')]));
const handoffId=createHash('sha256').update(JSON.stringify(handoffIntegrity)).update(readFileSync('scripts/handoff-worker.js')).digest('hex').slice(0,16);
writeFileSync('dist/update-handoff/v1/sw.js',readFileSync('scripts/handoff-worker.js','utf8').replace('__DINER_HANDOFF_ID__',JSON.stringify(handoffId)).replace('__DINER_HANDOFF_FILES__',JSON.stringify(handoffIntegrity)));
const paths=[];
function walk(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const path=join(dir,entry.name);
  if(entry.isDirectory())walk(path);
  else if(entry.isFile()){
   const rel=path.slice('dist'.length);
   if(/^\/workbox-.*\.js$/.test(rel)){unlinkSync(path);continue;}
   if(['/sw.js','/version.json','/_headers'].includes(rel))continue;
   if(!/^\/[a-zA-Z0-9_./-]+$/.test(rel))throw Error('Unexpected static asset: '+rel);
   paths.push(rel);
  }
 }
}
walk('dist');
if(!paths.includes('/index.html')||!paths.some(path=>/^\/assets\/index-[\w-]+\.js$/.test(path)))throw Error('Missing immutable entry');
const integrity=Object.fromEntries(paths.map(path=>[path,'sha256-'+createHash('sha256').update(readFileSync('dist'+path)).digest('base64')]));
let worker=readFileSync('scripts/cohort-worker.js','utf8');
const versionLine=/^(const CACHE = PREFIX \+ )"1";$/m;
if(!versionLine.test(worker))throw Error('Missing cache marker');
worker=worker.replace(versionLine,`$1"${release}";`).replace('__DINER_SHELL__',JSON.stringify(paths)).replace('__DINER_INTEGRITY__',JSON.stringify(integrity)).replace('__DINER_NETLIFY_NOTE__',JSON.stringify(DINER_NETLIFY_NOTE)).replace('__DINER_BRIDGE_ID__',JSON.stringify(handoffId)).replace('__DINER_PREVIOUS__',JSON.stringify(descriptor.previous));
writeFileSync('dist/sw.js',worker);
console.log('Verified immutable DinerForged shell',release,paths.length,'assets');
