import test from 'node:test'; import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const panel=readFileSync(new URL('../src/components/pwa/DinerUpdatePanel.tsx',import.meta.url),'utf8');
test('fast visible descriptor detection independent of idle adoption, trailing and hidden timer cleanup',()=>{
 const quiet=readFileSync(new URL('../src/utils/autoUpdateQuiet.ts',import.meta.url),'utf8');
 assert.match(quiet,/AUTO_IDLE_MS=2200/);
 assert.match(panel,/createReleaseDetector\('\/version.json',5\)/);
 assert.match(panel,/quiet\.current\.activity\(\);armIdleWake\(\)/);
 assert.match(panel,/document\.visibilityState==='visible'&&navigator\.onLine/);
 assert.match(panel,/detector\.suspend\(\);clearTimeout\(idleWake\);clearNetwork\(\)/);
 assert.match(panel,/serviceWorker\.addEventListener\('controllerchange',wake\)/);
 assert.match(panel,/serviceWorker\.removeEventListener\('controllerchange',wake\)/);
 assert.match(panel,/autoAttempt\.current\|\|busyRef\.current/);
 assert(panel.indexOf('if(detector.due())')<panel.indexOf('if(disposed||automaticBlocker())return;'));
 assert.match(panel,/lastWorkerTarget!==descriptor.build\|\|Date.now\(\)-lastWorkerAt>=15000/);
});
test('existing waiting worker is reused only for an exact online descriptor and stable registration',()=>{
 const fast=panel.indexOf('await workerBuild(alreadyWaiting)===target&&r.waiting===alreadyWaiting&&!r.installing');
 const fetch=panel.indexOf('if(!response.ok)throw Error();const data:unknown');
 const normal=panel.indexOf('await Promise.race([r.update()');
 assert.ok(fetch>=0&&fast>fetch&&normal>fast);
});
test('automatic natural handoff never falls through to forced reservation; explicit manual keeps all prior guards',()=>{
 const block=panel.indexOf('if(automatic){\n    if(!next.preferNatural)');
 const bridge=panel.indexOf('beginNaturalHandoff(BUILD,next.build,next.worker',block);
 const end=panel.indexOf('if(!next.forceAllowed)',bridge);
 const proof=panel.indexOf('const reply=await askWorker(next.worker',end);
 const published=panel.indexOf('if(published?.build!==next.build||r?.waiting!==next.worker||r.installing)',proof);
 const guard=panel.indexOf('const finalBlock=automatic?automaticBlocker():reloadBlocker()',published);
 const reserve=panel.indexOf('await reserveKitchenGeneration(next.build)',guard);
 assert.ok(block>=0&&bridge>block&&end>bridge&&proof>end&&published>proof&&guard>published&&reserve>guard);
 assert.match(panel.slice(block,end),/automaticHandoffChoice\(next.build,false\)/);
 assert.match(panel.slice(block,end),/if\(natural!=='started'\).*\n    return;/);
 assert.match(panel,/dinerforged-install-explicit-v2/);
 assert.match(panel,/data-diner-timer-busy="true"/);
 assert.match(panel,/dialog\[open\]:not\(\[data-diner-force-dialog\]\)/);
});

test('a clean single window can retry a previously multi-window preflight; no automatic stale tab reload',()=>{assert.match(panel,/!candidate\.current\.preferNatural&&!automaticBlocker\(\)/);const b=panel.slice(panel.indexOf('if(disposed||automaticBlocker())return;'),panel.indexOf('}catch{/* manual check'));assert.match(b,/if\(t\)\{await prove\(t\);return;\}/);assert.doesNotMatch(b,/replaceCurrent/);});
