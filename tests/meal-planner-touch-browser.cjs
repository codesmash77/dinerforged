const assert = require('node:assert/strict');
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
const page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
await page.goto(base+'/planner');const rail=page.getByRole('region',{name:'Weekly meals'});await rail.waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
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
