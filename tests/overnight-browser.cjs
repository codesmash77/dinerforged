const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const req=require('node:module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core'),chrome=req('@sparticuz/chromium').default;
const base=process.env.DF_URL||'http://127.0.0.1:4277';
(async()=>{const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args.filter(x=>x!=='--single-process').concat(base.startsWith('https:')?['--ignore-certificate-errors']:[]),proxy:base.startsWith('https:')&&process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}:undefined});try{
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true,ignoreHTTPSErrors:true,reducedMotion:'reduce',hasTouch:width<500});
  const p=await ctx.newPage();p.setDefaultTimeout(16000);const errors=[],identity=[],calls=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{ if(r.url().includes('accounts.google.com'))identity.push(r.url());});
  await p.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(base+'/'))return route.abort();
   if(url.includes('/.netlify/functions/')){calls.push(url);return route.fulfill({status:503,body:'<html>Fixture only, never a live provider</html>'});}
   return route.continue();
  });
  await p.addInitScript(()=>{
   if(!localStorage.getItem('dinerforged-audit-fixture')){
    localStorage.setItem('dinerforged_custom_shopping',JSON.stringify([{id:'custom-grocery-fixture',name:'Fixture Pears',category:'Produce',amount:'2',unit:'each'}]));
    localStorage.setItem('dinerforged-audit-fixture','seeded');
   }
  });
  const nav=route=>p.goto(base+route,{waitUntil:'domcontentloaded'});
  const checkWidth=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const ready=()=>p.waitForFunction(()=>navigator.serviceWorker.controller,{},{timeout:40000});
  await nav('/');await ready();await p.getByRole('heading',{name:/World Recipes/}).waitFor();await checkWidth();
  await p.getByRole('button',{name:'Workspace backup',exact:true}).click();
  await p.getByRole('dialog',{name:'Workspace backup'}).waitFor();
  assert.deepEqual(identity,[]);
  await p.keyboard.press('Escape');
  await p.getByRole('dialog',{name:'Workspace backup'}).waitFor({state:'hidden'});
  await ctx.setOffline(true);
  await nav('/');await checkWidth();
  await p.getByRole('button',{name:'Create Custom Recipe'}).click();
  await p.getByRole('button',{name:'Import from text or photo'}).click();
  await p.getByLabel('Recipe text to extract').fill('Fixture Peach Toast\nIngredients\n2 slices bread\n1 tbsp honey\nInstructions\n1. Toast the bread.\n2. Drizzle with honey.');
  await p.getByRole('button',{name:'Extract a draft'}).click();
  await p.getByRole('button',{name:'Use this draft'}).click();
  await p.getByRole('button',{name:'Save Recipe'}).click();
  await p.getByRole('button',{name:/Fixture Peach Toast/}).first().waitFor();
  const recipeButton=p.getByRole('button',{name:/Fixture Peach Toast/}).first();
  await recipeButton.click();
  await p.getByRole('dialog').getByRole('heading',{name:'Fixture Peach Toast'}).waitFor();
  await p.getByRole('button',{name:'Close recipe',exact:true}).click();
  await nav('/planner');await p.getByRole('button',{name:'Add breakfast on mon'}).click();
  await p.getByPlaceholder('Search recipes or cuisines...').fill('Fixture Peach Toast');
  await p.getByRole('button',{name:/Fixture Peach Toast/}).click();await p.getByText('Fixture Peach Toast',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Pantry Roulette'}).click();
  await p.getByRole('textbox',{name:'Available pantry ingredients'}).fill('bread, honey');
  await p.getByRole('button',{name:/find|match|recommend/i}).last().click();await p.getByText('Fixture Peach Toast',{exact:true}).last().waitFor();
  await p.getByRole('button',{name:'Close Pantry Roulette'}).click();
  await nav('/shopping');await p.getByText('Fixture Pears',{exact:true}).waitFor();
  await p.getByText('honey',{exact:true}).waitFor();
  await p.getByRole('textbox',{name:'Item name'}).fill('Fixture Tea');
  await p.getByRole('button',{name:'Add Item',exact:true}).click();await p.getByText('Fixture Tea',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Workspace backup',exact:true}).click();
  const dialog=p.getByRole('dialog',{name:'Workspace backup'});
  const download=p.waitForEvent('download');await dialog.getByRole('button',{name:'Download backup'}).click();
  const output=await(await download).path(), bytes=await fs.readFile(output);
  const backup=JSON.parse(bytes);
  assert(backup.workspace.customRecipes.some(r=>r.title==='Fixture Peach Toast'));
  assert(backup.workspace.customShoppingItems.some(i=>i.name==='Fixture Tea'));assert(backup.workspace.weeklyPlan.mon.breakfast);
  assert(!Object.hasOwn(backup.workspace,'darkMode'));assert(!bytes.includes(Buffer.from('data:image')));
  const restore=async(content,confirm)=>{
   if(confirm!==undefined)p.once('dialog',d=>confirm?d.accept():d.dismiss());
   const getFile=p.waitForEvent('filechooser');await dialog.getByRole('button',{name:'Restore backup file'}).click();
   await(await getFile).setFiles({name:'fixture-backup.json',mimeType:'application/json',buffer:Buffer.from(content)});
  };
  await restore('{"no":"workspace"}');await dialog.getByRole('alert').filter({hasText:/not a supported/}).waitFor();
  const edited=structuredClone(backup);edited.workspace.customShoppingItems[0].name='Restored Fixture Grocery';
  await restore(JSON.stringify(edited),false);await dialog.getByText(/Restore canceled/).waitFor();await p.getByText('Fixture Tea',{exact:true}).waitFor();
  await restore(JSON.stringify(edited),true);await dialog.getByText(/Workspace restored/).waitFor();
  await dialog.getByRole('button',{name:'Close workspace backup'}).click();await p.getByText('Restored Fixture Grocery',{exact:true}).waitFor();
  await p.reload();await p.getByText('Restored Fixture Grocery',{exact:true}).waitFor();
  await nav('/ai-chef');await p.getByRole('heading',{name:'AI Chef Companion'}).waitFor();await checkWidth();
  assert(await p.getByRole('radio',{name:'Cloud AI'}).isDisabled());
  await p.getByRole('button',{name:'Heavy cream substitute'}).click();await p.getByRole('log').getByText(/unsweetened coconut cream/).waitFor();
  await nav('/techniques');await p.getByPlaceholder('Search techniques...').waitFor();
  await nav('/explore');await p.getByRole('heading',{level:1}).waitFor();await checkWidth();
  await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();
  await p.getByRole('region',{name:'Kitchen timer'}).waitFor();
  await p.getByRole('button',{name:'Close kitchen timer'}).click();
  await nav('/favorites');await p.getByRole('heading',{level:1}).waitFor();
  await nav('/help');await p.getByRole('heading',{name:'How to use DinerForged'}).waitFor();
  await nav('/legal');await p.getByRole('heading',{name:'Privacy Policy'}).waitFor();
  assert.deepEqual(calls,[]);assert.deepEqual(identity,[]);assert.deepEqual(errors,[]);
  if(width===390){
   await ctx.setOffline(false);
   await nav('/ai-chef');await p.getByRole('radio',{name:'Cloud AI'}).check();
   await p.getByRole('textbox',{name:'Your cooking question'}).fill('Why did my vegetables steam?');
   await p.getByRole('button',{name:'Send to Cloud AI'}).click();
   await p.getByRole('log').getByText(/Cloud AI is unavailable/).waitFor();
   await p.getByRole('log').getByText(/crowded pan/).waitFor();
   assert.equal(calls.length,1);
  }
  console.log(width+'px PASS: real installed shell and offline core routes, recipe import/save, plan and pantry/list, manual grocery migration & backup, restore cancel/confirm/invalid, local Chef, timer, Guides, Legal. No provider traffic (cloud failure mocked only).');
  await ctx.close();
 }
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
