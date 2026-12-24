const assert=require('node:assert/strict');
const {chromium}=require(process.env.DF_PLAYWRIGHT||'playwright');
const base=process.env.DF_URL||'http://127.0.0.1:4287';
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.DF_CHROMIUM?{executablePath:process.env.DF_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,reducedMotion:'reduce',acceptDownloads:true});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(90000);
  await p.goto(base+'/',{waitUntil:'domcontentloaded'});await p.locator('.df-archive-hero h1').waitFor();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const hint=p.getByRole('button',{name:'Dismiss hint'});if(await hint.count())await hint.click();
  assert.equal(await p.title(),'DinerForged');assert.equal(await p.locator('link[type="image/svg+xml"][rel="icon"]').getAttribute('href'),'/forge-icon.svg?v=3');
  const manifest=await p.evaluate(()=>fetch('/manifest.webmanifest').then(r=>r.json()));assert(manifest.icons.every(i=>i.src.endsWith('?v=3')));
  const first=p.locator('.df-recipe-card').first(),name=await first.locator('h3').innerText();await p.getByPlaceholder('Search recipes or ingredients').fill(name);assert.equal(await p.locator('.df-recipe-card').count(),1);await p.getByPlaceholder('Search recipes or ingredients').fill('');
  await first.getByRole('button',{name:'Bookmark Recipe'}).click();await p.waitForFunction(()=>document.querySelector('.df-recipe-card [aria-label^="Bookmark Recipe:"]')?.getAttribute('aria-pressed')==='true');
  // Real SPA flow, not hard navigation while a guarded write is pending.
  if(width<768){await p.getByRole('button',{name:'Menu',exact:true}).click();await p.getByRole('link',{name:'Favorites',exact:true}).last().click();}else await p.getByRole('link',{name:'Favorites',exact:true}).first().click();
  await p.getByRole('heading',{name:'Favorite Recipes'}).waitFor();await p.getByRole('button',{name,exact:true}).click();
  const recipe=p.getByRole('dialog').last();const q=recipe.locator('.df-recipe-detail-quantity').first();const before=await q.innerText();
  await recipe.getByRole('button',{name:'Increase Servings'}).click();const scaled=await q.innerText();assert.notEqual(scaled,before);
  await recipe.getByRole('button',{name:'Start Cooking Mode'}).click();const cooking=p.getByRole('dialog').last();await cooking.getByText(/Step 1 of/).waitFor();await cooking.getByText(/Cooking for [0-9]+ servings/).waitFor();await cooking.getByText(/Ingredients for [0-9]+ servings/).click();assert.match(await cooking.getByRole('list',{name:'Scaled cooking ingredients'}).innerText(),new RegExp(scaled.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert(await cooking.getByText(/Written step quantities and cooking times remain/).isVisible());assert(await cooking.evaluate(d=>d.scrollWidth<=d.clientWidth));
  await cooking.getByRole('button',{name:'Close cooking mode'}).click();await recipe.getByRole('button',{name:'Close recipe'}).click();
  await p.goto(base+'/planner',{waitUntil:'domcontentloaded'});await p.getByRole('heading',{name:/7-Day Meal Planner/}).waitFor();
  const clear=p.getByRole('button',{name:'Clear Plan'});assert(await clear.isDisabled());await p.getByText('Add meals to see your planned cuisine variety.').waitFor();
  const roulette=p.getByRole('button',{name:'Pantry Roulette'});await roulette.click();const pantry=p.getByRole('dialog',{name:/Pantry Roulette/});await pantry.waitFor();assert(await pantry.evaluate(e=>e.open));assert(await p.evaluate(()=>document.activeElement?.getAttribute('aria-label')==='Close Pantry Roulette'));
  for(let i=0;i<5;i++){await p.keyboard.press('Tab');assert(await p.evaluate(()=>document.querySelector('.df-planner-dialog')?.contains(document.activeElement)));}
  await p.keyboard.press('Escape');await pantry.waitFor({state:'hidden'});assert(await roulette.evaluate(e=>document.activeElement===e));
  await p.getByRole('button',{name:'Add breakfast on mon'}).click();const picker=p.getByRole('dialog',{name:'Select Recipe'});await picker.waitFor();assert(await picker.evaluate(e=>e.open));await picker.getByLabel('Search recipes or cuisines').fill('zzzz fixture nothing');await picker.getByText('No recipes match your search.').waitFor();await picker.getByLabel('Search recipes or cuisines').fill(name);await picker.getByRole('button',{name:new RegExp(name)}).click();await picker.waitFor({state:'hidden'});await p.getByRole('region',{name:'Planned cuisine variety'}).getByText('1 planned meal').waitFor();assert(!await clear.isDisabled());
  // Cancel then confirm plan clearing in this synthetic browser only.
  p.once('dialog',d=>d.dismiss());await clear.click();await p.getByText('1 planned meal').waitFor();
  p.once('dialog',d=>d.accept());await clear.click();await p.getByText('Add meals to see your planned cuisine variety.').waitFor();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  console.log('PASS',width,'cached refreshed brand assets, search, favorite→scaled cooking, actual planner analytics, accessible native dialogs and focus, plan cancel/confirm, no overflow/errors');
  await context.close();
 }
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
