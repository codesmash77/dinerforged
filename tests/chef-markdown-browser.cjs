const assert=require('node:assert/strict');
const req=require('node:module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core');
const chrome=req('@sparticuz/chromium').default;
const base=process.env.DF_URL||'http://127.0.0.1:4288';
const response='## Substitute guide\n\n**For cooked sauces:** ¾ cup whole milk + ¼ cup melted butter.\n\n| Use | Alternative | Important limitation |\n| --- | --- | --- |\n| Sauce | Milk and butter | Not for whipping |\n| Soup | Coconut cream | May change flavour |\n\n- Whisk gently.\n- Add gradually.\n\n<script>window.__chefInjected=1</script>\n\n<img src="https://invalid.example/leak" onerror="window.__chefInjected=1">\n\n[Unsafe](javascript:alert(1)) [Remote](https://invalid.example/track) ![Tracking](https://invalid.example/secret)';
const malformed='\x60\x60\x60markdown\n### Comparison\n| Method | Use |\n| Slow | Sauce |\n| Fast | Soup |\n\x60\x60\x60';
(async()=>{
 const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args.filter(x=>x!=='--single-process')});
 try { for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,reducedMotion:'reduce',serviceWorkers:'allow'});
  const page=await ctx.newPage();page.setDefaultTimeout(60000);
  const errors=[],outside=[];let calls=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('invalid.example'))outside.push(r.url())});
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.route('**/.netlify/functions/ai-chef',r=>{calls++;return r.fulfill({json:{reply:calls===1?response:malformed}})});
  await page.goto(base+'/ai-chef',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'AI Chef Companion'}).waitFor();
  const question=page.getByRole('textbox',{name:'Your cooking question'}),cloud=page.getByRole('radio',{name:'Cloud AI'});
  await cloud.check();await question.fill('Heavy cream substitute');await page.getByRole('button',{name:'Send to Cloud AI'}).click();
  const table=page.getByRole('table').last(); await table.waitFor();
  assert.equal(await table.getByRole('columnheader').count(),3);
  assert.equal(await table.getByRole('row').count(),3);
  const markdown=page.locator('.df-chef-markdown').last();
  assert.equal(await markdown.locator('strong').count(),1);
  assert.equal(await markdown.locator('li').count(),2);
  assert.equal(await markdown.locator('a[href],img,script,iframe,[onerror]').count(),0);
  assert(!await page.evaluate(()=>window.__chefInjected));
  const shell=markdown.getByRole('region',{name:/Chef comparison table/});
  assert.equal(await shell.getAttribute('tabindex'),'0');
  assert(await shell.evaluate(e=>e.getBoundingClientRect().right<=innerWidth&&e.getBoundingClientRect().left>=0));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(width===390){assert(await shell.evaluate(e=>e.scrollWidth>e.clientWidth));await shell.evaluate(e=>e.scrollLeft=e.scrollWidth);assert(await shell.evaluate(e=>e.scrollLeft>0));}
  await page.screenshot({path:'chef-'+width+'-proof.png',animations:'disabled'});
  await question.fill('How to fix broken mayonnaise?');await page.getByRole('button',{name:'Send to Cloud AI'}).click();
  await page.getByRole('heading',{name:'Comparison'}).waitFor();
  assert.equal(await page.getByRole('table').count(),2);
  await question.fill('Is mayo left on the counter overnight safe?');await page.getByRole('button',{name:'Send to Cloud AI'}).click();
  await page.getByText('Local safety reference',{exact:true}).waitFor();assert.equal(calls,2);
  assert.match(await page.locator('.df-chef-markdown').last().innerText(),/more than 2 hours/);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await ctx.close();console.log('PASS semantic table, injection, overflow, local safety '+width);
 } } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
