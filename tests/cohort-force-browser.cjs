const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const req=require('node:module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core'),pkg=req('@sparticuz/chromium').default;
const legacy=process.env.LEGACY_DIST,baseDist=path.resolve(__dirname,'../dist'),next=process.env.NEXT_DIST,third=process.env.THIRD_DIST||next;
if(!legacy||!next)throw Error('Set LEGACY_DIST and NEXT_DIST');
const ver=d=>JSON.parse(fs.readFileSync(path.join(d,'version.json'),'utf8')).build;
const digest=(d,p)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(d,p))).digest('hex');
const entry=d=>fs.readFileSync(path.join(d,'index.html'),'utf8').match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
const lazy=(d,name)=>'/assets/'+fs.readdirSync(path.join(d,'assets')).find(f=>f.startsWith(name+'-')&&f.endsWith('.js'));
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain'};
let generation='legacy',raceResponse,raceSeen;
const server=http.createServer((q,r)=>{try{
 const u=new URL(q.url,'http://x');let p=u.pathname;if(p==='/sw.js'||p==='/version.json')console.log('HTTP',generation,p);
 if(p==='/__race-ready'&&generation==='race'){raceResponse=r;raceSeen?.();return}
 const dir=generation==='legacy'?legacy:generation==='base'?baseDist:generation==='third'?third:next;
 if(!path.extname(p))p='/index.html';
 const f=path.resolve(dir,'.'+p);if(!f.startsWith(dir+path.sep))throw Error('path');let bytes=fs.readFileSync(f);
 if(generation==='bad'&&p===entry(next))bytes=Buffer.concat([bytes,Buffer.from('\n// corrupted fixture')]);
 if(generation==='race'&&p==='/sw.js'){const s=bytes.toString(),needle='await self.skipWaiting();';a.equal(s.split(needle).length,2);bytes=Buffer.from(s.replace(needle,"await fetch('/__race-ready',{cache:'no-store',credentials:'omit'}); "+needle));}
 r.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(bytes);
 }catch{r.writeHead(404).end()}});
const hashPage=(p,url)=>p.evaluate(async u=>{const r=await fetch(u);if(!r.ok)throw Error(r.status);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('')},url);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const panel=async p=>{const box=p.locator('.df-update');if(!await box.evaluate(n=>n.open))await box.locator('summary').evaluate(n=>n.click());return box;};
const ready=async(p,expected)=>{try{await p.getByRole('heading',{name:/World Recipes/}).waitFor();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);a.equal(await p.locator('.df-update-build code').textContent(),expected.slice(0,8));}catch(error){console.log('Ready diagnostic',p.url(),await p.evaluate(()=>({body:document.body.innerText.slice(0,400),controller:navigator.serviceWorker.controller?.state,ready:document.readyState,assets:[...document.scripts].map(x=>x.src)})).catch(()=>null));throw error;}};
const check=async p=>{const box=await panel(p);await box.getByRole('button',{name:'Check for updates'}).evaluate(n=>n.click());return box;};
const forceButton=box=>box.getByRole('button',{name:'Force update',exact:true});
async function addRecipe(p,title){
 await p.getByRole('button',{name:'Create Custom Recipe'}).click();await p.getByRole('button',{name:'Import from text or photo'}).click();await p.getByLabel('Recipe text to extract').fill(title+'\nIngredients\n2 slices bread\n1 tbsp honey\nInstructions\n1. Toast bread.\n2. Add honey.');await p.getByRole('button',{name:'Extract a draft'}).click();await p.getByRole('button',{name:'Use this draft'}).click();await p.getByRole('button',{name:'Save Recipe'}).click();await p.getByRole('button',{name:new RegExp(title)}).first().waitFor();
}
const store=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')||'{}'));
async function prep(c,base){const p=await c.newPage();p.setDefaultTimeout(90000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>console.log('PAGE ERROR',e.message));await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());return p}
async function restartWorker(c,p){const cdp=await c.newCDPSession(p),versions=new Map();cdp.on('ServiceWorker.workerVersionUpdated',ev=>ev.versions.forEach(v=>versions.set(v.versionId,v)));await cdp.send('ServiceWorker.enable');let active;for(let i=0;i<40;i++){active=[...versions.values()].find(v=>v.status==='activated'&&v.scriptURL.endsWith('/sw.js')&&v.runningStatus==='running');if(active)break;await wait(250);}a.ok(active);await cdp.send('ServiceWorker.stopWorker',{versionId:active.versionId});for(let i=0;i<40;i++){if(versions.get(active.versionId)?.runningStatus==='stopped')break;await wait(250);}a.equal(versions.get(active.versionId)?.runningStatus,'stopped');await cdp.detach();}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/',b=await chromium.launch({executablePath:await pkg.executablePath(),args:pkg.args.filter(x=>x!=='--single-process')});try{
 // One safe natural migration from the shared legacy Workbox cache.
 const c=await b.newContext({viewport:{width:390,height:860},isMobile:true,hasTouch:true,acceptDownloads:true,reducedMotion:'reduce'});
 let p=await prep(c,url);await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,ver(legacy));
 await addRecipe(p,'Legacy Fixture Toast');console.log('Legacy recipe persisted');let q;generation='base';
 const oldBox=await check(p);await oldBox.getByRole('button',{name:'Install update'}).evaluate(n=>n.click());await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('/'))?.waiting);
 const preflight=await p.evaluate(async target=>{
  const ask=(w,data)=>new Promise(done=>{if(!w){done(null);return}const ch=new MessageChannel();const t=setTimeout(()=>{ch.port1.close();done(null)},6000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();done(e.data)};w.postMessage(data,[ch.port2]);});
  for(let i=0;i<20;i++){const r=await navigator.serviceWorker.getRegistration('/');const w=r?.waiting;const identity=await ask(w,{type:'dinerforged-build-info'});if(identity?.build===target){const reply=await ask(w,{type:'dinerforged-update-preflight'});if(reply?.build===target)return reply;}await new Promise(resolve=>setTimeout(resolve,500));}
  const r=await navigator.serviceWorker.getRegistration('/');return {active:r?.active?.state,controller:navigator.serviceWorker.controller?.state,waiting:r?.waiting?.state,installing:r?.installing?.state,cacheKeys:await caches.keys()};
 },ver(baseDist));console.log('Legacy candidate direct capability',preflight);
 a.equal(preflight.canInstall,false);a.equal(preflight.reason,'legacy');a.equal(await oldBox.locator('code').textContent(),ver(legacy).slice(0,8));
 await p.close();await wait(1500);
 p=await prep(c,url);await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,ver(baseDist));await p.getByRole('button',{name:/Legacy Fixture Toast/}).first().waitFor();
 await p.waitForFunction(build=>{try{return JSON.parse(localStorage.getItem('dinerforged-write-generation-v1')).build===build}catch{return false}},ver(baseDist));
 console.log('390px legacy Workbox Force explicitly refused; normal close/reopen migrated exact immutable build and saved recipe.');
 // Old compatible kitchen timer and unsaved recipe remain live.
 q=await prep(c,url);await q.goto(url,{waitUntil:'domcontentloaded'});await ready(q,ver(baseDist));
 await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Start',exact:true}).click();await p.getByRole('button',{name:'Pause',exact:true}).click();await p.getByRole('button',{name:'Close kitchen timer'}).click();
 await p.getByRole('button',{name:'Create Custom Recipe'}).click();const draft=p.getByPlaceholder("e.g. Grandma's Garlic Bread");await draft.fill('Unsaved older recipe');
 // Tampered new shell must not install or replace current cache.
 generation='bad';await q.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration('/');try{await r.update()}catch{}});
 await q.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration('/');return !r?.waiting&&!r?.installing;});
 a.equal(await hashPage(q,entry(baseDist)),digest(baseDist,entry(baseDist)));
 // Force eligibility after verified successor downloads, then exercise an actual racing tab.
 generation='race';
 const guarded=p.locator('.df-update');await guarded.locator('summary').evaluate(n=>n.click());
 await guarded.getByRole('button',{name:'Check for updates'}).evaluate(n=>n.click());await forceButton(guarded).waitFor({timeout:90000});
 await p.waitForFunction(()=>!Array.from(document.querySelectorAll('.df-update button')).find(b=>b.textContent==='Force update')?.disabled);
 await forceButton(guarded).evaluate(n=>n.click());await guarded.getByText(/Finish or reset your kitchen timers/).waitFor();a.equal(await draft.inputValue(),'Unsaved older recipe');
 const box=await check(q);await forceButton(box).waitFor({timeout:90000});await q.waitForFunction(()=>!Array.from(document.querySelectorAll('.df-update button')).find(b=>b.textContent==='Force update')?.disabled);
 const race=new Promise((resolve,reject)=>{raceSeen=resolve;setTimeout(()=>reject(Error('Race boundary not reached')),120000).unref();});
 await forceButton(box).click();await race;
 const r=await prep(c,url);await r.goto(url,{waitUntil:'domcontentloaded'});await ready(r,ver(baseDist));
 a.equal(await hashPage(r,entry(baseDist)),digest(baseDist,entry(baseDist)));
 await wait(1200);const reservation=await r.evaluate(()=>JSON.parse(localStorage.getItem('dinerforged-write-generation-v1')));
 a.equal(reservation.phase,'pending');a.equal(reservation.build,ver(next));a.equal(reservation.previous,ver(baseDist));
 raceResponse.writeHead(200,{'Content-Type':'text/plain'});raceResponse.end('release');
 const reload=q.getByRole('button',{name:'Reload DinerForged'});await reload.waitFor({timeout:150000});await Promise.all([q.waitForURL(u=>u.searchParams.has('__diner_refresh'),{waitUntil:'domcontentloaded',timeout:220000}),reload.click()]);await ready(q,ver(next));
 a.equal(await draft.inputValue(),'Unsaved older recipe');
 await p.getByRole('button',{name:'Save Recipe'}).click();a.equal(await draft.inputValue(),'Unsaved older recipe');await p.getByRole('alert').filter({hasText:'Kitchen storage protected'}).first().waitFor();
 a.equal(await hashPage(p,entry(baseDist)),digest(baseDist,entry(baseDist)));
 // A cold older route must resolve its own hashed Vite chunk even after activation.
 await r.getByRole('link',{name:/Planner/}).first().click();await r.getByRole('heading',{name:/7-Day Meal Planner/}).waitFor();
 const oldLazy=lazy(baseDist,'MealPlannerPage');a.equal(await hashPage(r,oldLazy),digest(baseDist,oldLazy));
 await addRecipe(q,'New Generation Toast');await q.waitForFunction(()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.some(x=>x.title==='New Generation Toast'));
 const saved=await store(q);a.ok(saved.state.customRecipes.some(x=>x.title==='Legacy Fixture Toast'));a.ok(!saved.state.customRecipes.some(x=>x.title==='Unsaved older recipe'));
 await p.getByRole('button',{name:'Close custom recipe'}).click();await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Start',exact:true}).waitFor();
 if(third!==next){generation='third';const rb=await check(q);await rb.getByText(/previous force update retains an older kitchen/).waitFor({timeout:90000});a.equal(await forceButton(rb).count(),0);console.log('Conservative repeat force refused with retained older cohort.');}
 await restartWorker(c,q);a.equal(await hashPage(r,oldLazy),digest(baseDist,oldLazy));a.equal(await hashPage(q,entry(next)),digest(next,entry(next)));
 await c.setOffline(true);await q.reload({waitUntil:'domcontentloaded'});await ready(q,ver(next));await q.getByRole('button',{name:/New Generation Toast/}).first().waitFor();
 console.log('390px force: tampered shell refused, raced old tab preserved old immutable lazy route, pending write lease held, old timer and unsaved recipe preserved, stale save rejected, new recipe persists, worker restart and offline verified.');
 await c.close();
 // Desktop independent compatible build and no-overflow smoke.
 generation='base';const d=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});const desktop=await prep(d,url);await desktop.goto(url,{waitUntil:'domcontentloaded'});await ready(desktop,ver(baseDist));a.ok(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));generation='next';const db=await check(desktop);await forceButton(db).waitFor({timeout:90000});await forceButton(db).click();await Promise.all([desktop.waitForURL(u=>u.searchParams.has('__diner_refresh'),{waitUntil:'domcontentloaded',timeout:220000}),desktop.getByRole('button',{name:'Reload DinerForged'}).click({timeout:220000})]);await ready(desktop,ver(next));a.ok(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await d.close();console.log('1440px compatible Force and exact new build, no overflow.');
 }finally{raceResponse?.end();await b.close();server.close();}})().catch(e=>{console.error(e);process.exit(1)});
