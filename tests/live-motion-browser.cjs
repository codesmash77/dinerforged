const assert=require('node:assert/strict');
const {chromium}=require(process.env.DF_PLAYWRIGHT||'playwright');
const base=process.env.DF_URL||'http://127.0.0.1:4287';
async function swipe(cdp,x,y,dx,dy){
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y:y+dy*i/12}]});await new Promise(r=>setTimeout(r,30));}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.DF_CHROMIUM?{executablePath:process.env.DF_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
 try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,reducedMotion:'no-preference'});
  const p=await context.newPage(),err=[],external=[];p.on('pageerror',e=>err.push(e.message));context.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url());});
  // No external image service needed for validating local decorative motion.
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await p.goto(base+'/',{waitUntil:'domcontentloaded'});await p.locator('.df-archive-hero h1').waitFor();
  const dismiss=p.getByRole('button',{name:'Dismiss hint',exact:true});if(await dismiss.count())await dismiss.click();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const state=()=>p.evaluate(()=>{
   const css=(sel,pseudo)=>getComputedStyle(document.querySelector(sel),pseudo).transform;
   return{domain:css('.df-domain-turn'),embers:css('.df-domain-embers'),paper:css('.df-domain-paper'),archive:css('.df-archive-sigil'),ink:css('.df-archive-hero','::before'),brand:css('.df-mark-flare'),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  // Former animations ended after 6.4/14.4s; validate sustained motion beyond that.
  await p.waitForTimeout(15500);
  for(const theme of ['light','dark']){
   const dark=await p.locator('html').evaluate(e=>e.classList.contains('dark'));if(dark!==(theme==='dark'))await p.getByRole('button',{name:'Switch to '+theme+' mode'}).click();
   await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   await p.waitForFunction(()=>document.querySelector('.df-atmosphere').dataset.motionVisible==='true'&&document.querySelector('.df-archive-hero').dataset.motionVisible==='true');
   const a=await state();await p.waitForTimeout(1100);const b=await state();
   for(const key of ['domain','embers','paper','archive','ink','brand'])assert.notEqual(a[key],b[key],width+' '+theme+' '+key);
   assert(!b.overflow);console.log('PASS',width,theme,'six live layers after 15s idle');
  }
  await p.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await p.waitForFunction(()=>document.querySelector('.df-atmosphere').dataset.motionVisible==='false'&&document.querySelector('.df-archive-hero').dataset.motionVisible==='false'&&document.querySelector('.df-colophon').dataset.motionVisible==='true');
  const c=await state();await p.waitForTimeout(600);const d=await state();
  for(const key of ['domain','embers','paper','archive','ink'])assert.equal(c[key],d[key],'offscreen '+key);
  const footer=await p.locator('.df-seal-orbit').evaluate(e=>getComputedStyle(e).transform);await p.waitForTimeout(500);assert.notEqual(footer,await p.locator('.df-seal-orbit').evaluate(e=>getComputedStyle(e).transform));
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForFunction(()=>document.querySelector('.df-archive-hero').dataset.motionVisible==='true');
  await p.emulateMedia({reducedMotion:'reduce'});const e=await state();await p.waitForTimeout(650);const f=await state();for(const key of ['domain','embers','paper','archive','ink','brand'])assert.equal(e[key],f[key],'reduced '+key);
  await p.emulateMedia({reducedMotion:'no-preference'});
  // Synthetic recipe session: no actual user kitchen data.
  const card=p.locator('.df-recipe-card').first(),title=await card.locator('h3').innerText();await card.getByRole('button',{name:title,exact:true}).click();
  await p.getByRole('button',{name:'Start Cooking Mode'}).click();const cook=p.getByRole('dialog').last();await cook.getByText(/Step 1 of /).waitFor();await cook.getByRole('button',{name:/Next/}).click();await cook.getByText(/Step 2 of /).waitFor();
  await cook.getByRole('button',{name:'+3m',exact:true}).click();await cook.getByRole('button',{name:'Pause cooking timer'}).click();assert(await cook.evaluate(d=>d.scrollWidth<=d.clientWidth));
  await cook.getByRole('button',{name:'Close cooking mode'}).click();await p.getByRole('button',{name:'Close recipe'}).click();
  await p.getByRole('button',{name:'Kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Eggs · 3m',exact:true}).click();await p.getByRole('button',{name:'Close kitchen timer',exact:true}).click();await p.getByRole('button',{name:'Timer running',exact:true}).waitFor();
  await p.goto(base+'/planner',{waitUntil:'domcontentloaded'});const rail=p.getByRole('region',{name:'Weekly meals'});await rail.waitFor();
  if(width===390){await rail.scrollIntoViewIfNeeded();const r=await rail.boundingBox();const cdp=await context.newCDPSession(p);await swipe(cdp,r.x+r.width*.82,Math.min(800,r.y+35),-r.width*.58,0);await p.waitForFunction(()=>document.querySelector('[aria-label="Weekly meals"]').scrollLeft>80);await p.getByRole('button',{name:'Show sun'}).tap();await p.waitForFunction(()=>document.querySelector('[aria-label="Show sun"]').getAttribute('aria-current')==='true');}
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(err,[]);assert(external.every(url=>url.startsWith('https://images.unsplash.com/')));console.log('PASS',width,'offscreen pause and resume, OS reduced, footer, cooking and floating timer, planner controls');
  await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
