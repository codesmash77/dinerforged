const assert = require('node:assert/strict');
const fs=require('node:fs');
const req = require('node:module').createRequire(process.env.BROWSER_PACKAGE || '/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core'), chrome=req('@sparticuz/chromium').default;
const base=process.env.DF_URL||'http://127.0.0.1:4287';
async function swipe(cdp,x,y,dx,dy){
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y:y+dy*i/12}]});await new Promise(r=>setTimeout(r,30));}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
(async()=>{const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args.filter(x=>x!=='--single-process')});
try{
for(const width of [390,768,1440]){
const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<1000,reducedMotion:'reduce'});
const page=await ctx.newPage();page.setDefaultTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.locator('.df-archive-hero h1').waitFor();
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([document.fonts.load('400 18px Diner Text'),document.fonts.load('700 18px Diner Text'),document.fonts.load('700 48px Diner Editorial')]);});
 const face=await page.evaluate(()=>[...document.fonts].filter(f=>f.family.includes('Diner')).map(f=>[f.family,f.status]));
 assert.equal(face.filter(x=>x[0].includes('Diner Text')&&x[1]==='loaded').length,2);assert(face.some(x=>x[0].includes('Diner Editorial')&&x[1]==='loaded'));
 const check=async(theme)=>{const d=await page.evaluate(()=>{const h=document.querySelector('.df-archive-hero h1'),b=document.querySelector('.df-brand'),a=document.querySelector('.df-header-actions');return {overflow:document.documentElement.scrollWidth>innerWidth,hero:getComputedStyle(h).color,font:getComputedStyle(h).fontFamily,body:getComputedStyle(document.body).fontFamily,brandEnd:b.getBoundingClientRect().right,actionsStart:a.getBoundingClientRect().left,theme:document.documentElement.classList.contains('dark')}});assert(!d.overflow);assert.equal(d.hero,'rgb(255, 243, 222)');assert(d.font.includes('Diner Editorial')&&d.body.includes('Diner Text'));assert(d.brandEnd<=d.actionsStart+1);assert.equal(d.theme,theme==='dark');await page.screenshot({path:'/tmp/diner-editorial-'+width+'-'+theme+'.png',animations:'disabled'});};
 await check('light');await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));await check('dark');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);const cached=await page.evaluate(async()=>{const paths=['/fonts/bricolage-regular.woff','/fonts/bricolage-bold.woff','/fonts/fraunces-bold.woff','/diner-ink-field.svg'];return Promise.all(paths.map(async x=>!!(await caches.match(x,{ignoreSearch:true}))));});assert(cached.every(Boolean),JSON.stringify(cached));
 await ctx.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await page.locator('.df-archive-hero h1').waitFor();await page.evaluate(async()=>{await Promise.all([document.fonts.load('400 18px Diner Text'),document.fonts.load('700 18px Diner Text'),document.fonts.load('700 48px Diner Editorial')]);});assert(await page.evaluate(()=>document.fonts.check('700 48px Diner Editorial')&&document.fonts.check('400 18px Diner Text')));assert(await page.evaluate(()=>document.documentElement.classList.contains('dark')));
 const card=page.locator('.df-recipe-card').first(),title=await card.locator('h3').innerText();await card.getByRole('button',{name:title,exact:true}).click();const recipe=page.getByRole('dialog').last();await recipe.getByRole('button',{name:'Start Cooking Mode'}).click();const cook=page.getByRole('dialog').last();await cook.getByText(/Step 1 of /).waitFor();await cook.getByRole('button',{name:/Next/}).click();await cook.getByText(/Step 2 of /).waitFor();await cook.getByRole('button',{name:'+3m',exact:true}).click();assert(await cook.evaluate(d=>d.scrollWidth<=d.clientWidth),'timer layout overflow at '+width);await cook.getByRole('button',{name:'Pause cooking timer'}).click();await cook.getByRole('button',{name:'Close cooking mode'}).click();await page.getByRole('button',{name:'Close recipe'}).click();await page.getByRole('button',{name:'Kitchen timer',exact:true}).click();await page.getByRole('button',{name:'Eggs · 3m',exact:true}).click();await page.getByRole('button',{name:'Close kitchen timer',exact:true}).click();await page.getByRole('button',{name:'Timer running',exact:true}).waitFor();
 await ctx.setOffline(false);
 await page.goto(base+'/planner',{waitUntil:'domcontentloaded'});const rail=page.getByRole('region',{name:'Weekly meals'});await rail.waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
if(width<1000){
await rail.scrollIntoViewIfNeeded();const rect=await rail.boundingBox();const cdp=await ctx.newCDPSession(page);
const x=rect.x+rect.width*.82,y=Math.min(800,rect.y+35);
await swipe(cdp,x,y,-rect.width*.58,0);await page.waitForFunction(()=>document.querySelector('[aria-label="Weekly meals"]').scrollLeft>80);
await page.getByRole('button',{name:'Show sun'}).tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Show sun"]').getAttribute('aria-current')==='true');
await page.getByRole('button',{name:'Previous day'}).tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Show sat"]').getAttribute('aria-current')==='true');
await page.getByRole('button',{name:'Show mon'}).tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Show mon"]').getAttribute('aria-current')==='true');
const button=page.getByRole('button',{name:'Add breakfast on mon'});assert((await button.boundingBox()).height>=44);await button.tap();await page.getByPlaceholder('Search recipes or cuisines...').waitFor();await page.keyboard.press('Escape');
await page.evaluate(()=>window.scrollTo(0,0));await rail.scrollIntoViewIfNeeded();const r=await rail.boundingBox();const before=await page.evaluate(()=>scrollY);await swipe(cdp,r.x+r.width*.4,Math.min(800,r.y+110),0,160);
await page.waitForFunction(prev=>scrollY<prev,before);
} else {assert(!(await page.getByRole('button',{name:'Show mon'}).isVisible()));assert(await rail.evaluate(e=>e.scrollWidth<=e.clientWidth+1));}
assert.deepEqual(errors,[]);console.log('PASS',width);await ctx.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})
