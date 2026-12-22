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
 generation='base';
 const d=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const p=await prep(d,url);p.on('dialog',x=>console.log('Confirmation',x.message()));
 await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,ver(baseDist));a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.waitForFunction(v=>{try{return JSON.parse(localStorage.getItem('dinerforged-write-generation-v1')).build===v}catch{return false}},ver(baseDist));
 console.log('Desktop baseline active');
 generation='next';const box=await check(p);await forceButton(box).waitFor({timeout:90000});
 await p.waitForFunction(()=>!Array.from(document.querySelectorAll('.df-update button')).find(b=>b.textContent==='Force update')?.disabled);
 console.log('Desktop prepared',await box.getByRole('status').first().textContent());await forceButton(box).evaluate(n=>n.click());
 const reload=p.getByRole('button',{name:'Reload DinerForged'});
 for(let i=0;i<70;i++){
  if(await reload.isVisible()&&await reload.isEnabled())break;
  if(i%5===0)console.log('Desktop activation',await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration('/');return {status:document.querySelector('.df-update-status')?.textContent,dialog:document.querySelector('[data-diner-force-dialog]')?.textContent,open:document.querySelector('[data-diner-force-dialog]')?.open,epoch:localStorage.getItem('dinerforged-write-generation-v1'),active:r?.active?.state,waiting:r?.waiting?.state,controller:navigator.serviceWorker.controller?.state,caches:await caches.keys()}}));
  if(i>30&&i%10===0){const retry=p.getByRole('button',{name:'Check activation again'});if(await retry.isVisible()&&await retry.isEnabled())await retry.evaluate(n=>n.click());}
  await wait(2000);
 }
 a.ok(await reload.isVisible()&&await reload.isEnabled(),'Desktop Reload exact proof');await Promise.all([p.waitForURL(u=>u.searchParams.has('__diner_refresh'),{waitUntil:'domcontentloaded',timeout:220000}),reload.evaluate(n=>n.click())]);await ready(p,ver(next));a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await d.close();
 console.log('PASS isolated 1440 compatible force, exact new build no overflow.');
 }finally{raceResponse?.end();await b.close();server.close();}})().catch(e=>{console.error(e);process.exit(1)});
