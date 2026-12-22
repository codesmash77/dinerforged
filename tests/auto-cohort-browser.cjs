const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const req=require('node:module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core'),pkg=req('@sparticuz/chromium').default;
const legacy=path.resolve(__dirname,'../dist'),baseDist=legacy,next=process.env.NEXT_DIST,third=process.env.THIRD_DIST;
if(!next||!third)throw Error('Set NEXT_DIST THIRD_DIST');
const ver=d=>JSON.parse(fs.readFileSync(path.join(d,'version.json'),'utf8')).build;
const digest=(d,p)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(d,p))).digest('hex');
const entry=d=>fs.readFileSync(path.join(d,'index.html'),'utf8').match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
const lazy=(d,name)=>'/assets/'+fs.readdirSync(path.join(d,'assets')).find(f=>f.startsWith(name+'-')&&f.endsWith('.js'));
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain'};
let generation='legacy',raceResponse,raceSeen;
const server=http.createServer((q,r)=>{try{
 const u=new URL(q.url,'http://x');let p=u.pathname;if(p==='/sw.js'||p==='/version.json')console.log('HTTP',generation,p);
 if(p==='/__race-ready'&&generation==='race'){raceResponse=r;raceSeen?.();return}
 const dir=generation==='legacy'?legacy:generation==='base'?baseDist:['third','race'].includes(generation)?third:next;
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
async function active(p,d){await p.waitForFunction(build=>JSON.parse(localStorage.getItem('dinerforged-write-generation-v1')||'{}').build===build&&JSON.parse(localStorage.getItem('dinerforged-write-generation-v1')||'{}').phase==='active',ver(d));}
async function page(c,url,d){const p=await prep(c,url);await p.goto(url,{waitUntil:'domcontentloaded'});await ready(p,ver(d));return p;}
async function still(p,d){a.equal(await p.locator('.df-update-build code').textContent(),ver(d).slice(0,8));a.equal(await hashPage(p,entry(d)),digest(d,entry(d)));}
async function automatic(p,d){
 const target=ver(d);for(let i=0;i<32;i++){
  let state;try{state=await Promise.race([p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration('/');return {url:location.href,build:document.querySelector('.df-update-build code')?.textContent,status:document.querySelector('.df-update-status')?.textContent,lock:document.querySelector('.df-update-dialog[open] p')?.textContent,epoch:localStorage.getItem('dinerforged-write-generation-v1'),active:reg?.active?.state,waiting:reg?.waiting?.state,installing:reg?.installing?.state,controller:navigator.serviceWorker.controller?.state,hidden:document.hidden,focused:document.activeElement?.tagName,caches:await caches.keys()}}),wait(6000).then(()=>({timeout:true}))]);}catch(e){state={navigation:String(e).slice(0,120)};}
  if(state?.build===target.slice(0,8)){await active(p,d);a.equal(await hashPage(p,entry(d)),digest(d,entry(d)));return;}if(i%3===0)console.log('Auto waiting',target,state);await wait(3000);
 }throw Error('Automatic target not reached '+target);
}
const hard=setTimeout(()=>{console.error('AUTO browser gate hard timeout');process.exit(2)},330000);hard.unref();
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/',b=await chromium.launch({executablePath:await pkg.executablePath(),args:pkg.args.filter(x=>x!=='--single-process')});try{
 const width=Number(process.env.TEST_WIDTH||390),c=await b.newContext({viewport:{width,height:860},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});const p=await page(c,url,legacy);await active(p,legacy);await addRecipe(p,'Synthetic Auto Toast');
 let dialogs=0;p.on('dialog',()=>dialogs++);const dirty=await page(c,url,legacy);await dirty.getByRole('button',{name:'Kitchen timer',exact:true}).click();await dirty.getByRole('button',{name:'Start',exact:true}).click();await dirty.getByRole('button',{name:'Pause',exact:true}).click();await dirty.getByRole('button',{name:'Close kitchen timer'}).click();await dirty.getByRole('button',{name:'Create Custom Recipe'}).click();const draft=dirty.getByPlaceholder("e.g. Grandma's Garlic Bread");await draft.fill('Protected open draft');
 // Dirty filtered view and focused input also stay unchanged.
 const filtered=await page(c,url,legacy);await filtered.getByPlaceholder('Search recipes or ingredients').fill('toast');await filtered.getByPlaceholder('Search recipes or ingredients').blur();
 await p.bringToFront();await p.evaluate(()=>window.scrollTo(0,400));const y=await p.evaluate(()=>scrollY);a.ok(y>0);
 generation='bad';await wait(39000);await still(p,legacy);a.equal(dialogs,0);console.log('Tampered successor rejected by idle check.');
 generation='next';await c.setOffline(true);await wait(32000);await still(p,legacy);await c.setOffline(false);await automatic(p,next);a.equal(dialogs,0);a.ok(p.url().includes('__diner_refresh'));await p.waitForFunction(y=>Math.abs(scrollY-y)<12,y,{timeout:20000});await still(dirty,legacy);await still(filtered,legacy);a.equal(await draft.inputValue(),'Protected open draft');a.equal(await filtered.getByPlaceholder('Search recipes or ingredients').inputValue(),'toast');a.ok((await store(p)).state.customRecipes.some(x=>x.title==='Synthetic Auto Toast'));console.log('Idle online automatic exact force/reload, no prompts; offline, scroll and dirty older timer/draft/search retained.');
 await p.goto(url+'help#guide',{waitUntil:'domcontentloaded',timeout:30000});console.log('Opened help',p.url());await p.waitForFunction(()=>location.pathname==='/help'&&document.querySelector('.df-update-build code'));await p.bringToFront();generation='third';await automatic(p,third);a.equal(new URL(p.url()).pathname,'/help');a.equal(new URL(p.url()).hash,'#guide');a.equal(dialogs,0);await still(dirty,legacy);a.equal(await draft.inputValue(),'Protected open draft');await restartWorker(c,p);await c.setOffline(true);await still(dirty,legacy);await still(p,third);await c.close();console.log('Repeat automatic exact force on read-only help, route/hash and older draft preserved through worker restart/offline.');
 }finally{console.log('Closing auto browser');await Promise.race([b.close(),wait(10000)]);server.closeAllConnections();server.close();}})().catch(e=>{console.error(e);process.exit(1)});
