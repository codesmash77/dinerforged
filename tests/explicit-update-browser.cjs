const a=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const req=require('module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json'),{chromium}=req('playwright-core'),pkg=req('@sparticuz/chromium').default;
const roots=[path.resolve(__dirname,'../dist'),process.env.NEW_DIST],versions=roots.map(d=>JSON.parse(fs.readFileSync(path.join(d,'version.json'))).build);a.notEqual(versions[0],versions[1]);let gen=0;
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff':'font/woff','.png':'image/png','.webmanifest':'application/manifest+json','.ico':'image/x-icon'};
const server=http.createServer((q,r)=>{try{let p=new URL(q.url,'http://local').pathname;if(!path.extname(p))p='/index.html';const root=roots[gen],f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep))throw Error();r.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(fs.readFileSync(f))}catch{r.writeHead(404).end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/',b=await chromium.launch({executablePath:'/tmp/chromium',args:pkg.args.filter(x=>x!=='--single-process')});try{
 const c=await b.newContext({viewport:{width:390,height:860},isMobile:true,hasTouch:true,acceptDownloads:true,reducedMotion:'reduce'});
 const prepare=async p=>{p.setDefaultTimeout(90000);p.on('dialog',d=>d.accept());await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());return p;};
 const p=await prepare(await c.newPage());const ready=async p=>{await p.getByRole('heading',{name:/World Recipes/}).waitFor();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);};
 const panel=async p=>{const w=p.locator('.df-update');if(!await w.evaluate(n=>n.open))await w.locator('summary').click();return w;};
 await p.goto(base,{waitUntil:'domcontentloaded'});await ready(p);const box=await panel(p);await box.getByRole('button',{name:'Check for updates'}).click();await box.getByText('You have the latest published version.').waitFor();
 await c.setOffline(true);await box.getByRole('button',{name:'Check for updates'}).click();await box.getByText(/Could not check updates/).waitFor();await c.setOffline(false);
 // Create and persist a real synthetic recipe, no provider calls.
 await p.getByRole('button',{name:'Create Custom Recipe'}).click();await p.getByRole('button',{name:'Import from text or photo'}).click();await p.getByLabel('Recipe text to extract').fill('Update Fixture Toast\nIngredients\n2 slices bread\n1 tbsp honey\nInstructions\n1. Toast the bread.\n2. Add honey.');await p.getByRole('button',{name:'Extract a draft'}).click();await p.getByRole('button',{name:'Use this draft'}).click();await p.getByRole('button',{name:'Save Recipe'}).click();await p.getByRole('button',{name:/Update Fixture Toast/}).first().waitFor();
 // Reload cannot discard timer or draft. Use real timer controls; programmatic
 // button click only for testing the guard while a portal overlays the footer.
 await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Start',exact:true}).click();await p.getByRole('button',{name:'Pause',exact:true}).click();await p.getByRole('button',{name:'Close kitchen timer'}).click();
 await box.getByRole('button',{name:'Reload',exact:true}).evaluate(n=>n.click());await box.getByText(/Finish or reset your kitchen timers/).waitFor();
 await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Reset timer'}).click();await p.getByRole('button',{name:'Close kitchen timer'}).click();
 await p.getByRole('button',{name:'Create Custom Recipe'}).click();const draft=p.getByPlaceholder("e.g. Grandma's Garlic Bread");await draft.fill('Unsaved update fixture');
 await box.getByRole('button',{name:'Reload',exact:true}).evaluate(n=>n.click());await box.getByText(/Save your recipe draft/).waitFor();a.equal(await draft.inputValue(),'Unsaved update fixture');
 const q=await prepare(await c.newPage());await q.goto(base,{waitUntil:'domcontentloaded'});await ready(q);const other=await panel(q);gen=1;
 await other.getByRole('button',{name:'Check for updates'}).click();await other.getByText(/New version available|already downloaded/).waitFor();
 await other.getByRole('button',{name:'Install update'}).click();await other.getByText(/Update downloaded. To finish installing safely/).waitFor({timeout:90000});
 await q.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting);
 a.equal(await draft.inputValue(),'Unsaved update fixture');a.ok(await other.getByRole('button',{name:'Reload',exact:true}).isDisabled());a.equal(await other.locator('code').textContent(),versions[0].slice(0,8));
 await p.getByRole('button',{name:'Close custom recipe'}).click();await p.close();
 a.equal(await other.locator('code').textContent(),versions[0].slice(0,8));a.equal(await q.getByRole('heading',{name:/World Recipes/}).count(),1);
 await q.close();await delay(3500);
 const next=await prepare(await c.newPage());await next.goto(base,{waitUntil:'domcontentloaded'});await ready(next);const nextBox=await panel(next);
 a.equal(await nextBox.locator('code').textContent(),versions[1].slice(0,8));await next.getByRole('button',{name:/Update Fixture Toast/}).first().waitFor();await c.setOffline(true);await next.reload({waitUntil:'domcontentloaded'});await next.getByRole('button',{name:/Update Fixture Toast/}).first().waitFor();
 a.ok(await next.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await c.close();console.log('390px: real offline recipe persisted; active/paused timer and unsaved recipe reload blocked; newer shell downloaded, both old clients preserved; natural close/reopen activated the actual second build offline.');
 gen=0;const d=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),desktop=await prepare(await d.newPage());await desktop.goto(base,{waitUntil:'domcontentloaded'});await ready(desktop);const desktopBox=await panel(desktop);await desktopBox.getByRole('button',{name:'Check for updates'}).click();await desktopBox.getByText('You have the latest published version.').waitFor();a.ok(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await d.close();console.log('1440px: current release check, footer controls, no overflow.');
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
function delay(ms){return new Promise(r=>setTimeout(r,ms))}
