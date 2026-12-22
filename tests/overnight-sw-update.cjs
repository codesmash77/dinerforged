const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const req=require('node:module').createRequire(process.env.BROWSER_PACKAGE||'/tmp/pf-guide-browser/package.json');
const {chromium}=req('playwright-core'), bin=req('@sparticuz/chromium').default;
const root=path.resolve(__dirname,'../dist');
let gen=1;
const fileTypes={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.html':'text/html','.webmanifest':'application/manifest+json'};
const server=http.createServer((r,s)=>{
 try{
  const parsed=new URL(r.url,'http://localhost'),uri=parsed.pathname;
  const name=uri==='/'||uri==='/planner'?'/index.html':uri, file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep))throw Error('Invalid test request');
  let bytes=fs.readFileSync(file);
  if(name==='/index.html')bytes=Buffer.from(bytes.toString().replace('</head>','<meta name="pwa-proof" content="'+gen+'"></head>'));
  if(name==='/sw.js')bytes=Buffer.from(bytes.toString().replace(/(url:"index.html",revision:")[^"]+/,(_,p)=>p+'simulated-fixture-'+gen));
  s.writeHead(200,{'Content-Type':fileTypes[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{s.writeHead(404).end()}
});
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({args:bin.args.filter(a=>a!=='--single-process'),executablePath:await bin.executablePath()});
 try{
  const c=await b.newContext({viewport:{width:390,height:860}});
  const first=await c.newPage(),other=await c.newPage();
  await c.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await first.goto(base+'/');await first.waitForFunction(()=>navigator.serviceWorker.controller);
  await other.goto(base+'/planner');await other.waitForFunction(()=>navigator.serviceWorker.controller);
  const original=await first.locator('meta[name=pwa-proof]').getAttribute('content');assert.equal(original,'1');
  await first.getByRole('button',{name:'Create Custom Recipe'}).click();
  const title=first.getByPlaceholder("e.g. Grandma's Garlic Bread");await title.fill('Unsaved fixture in old tab');
  gen=2;
  await other.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
  await other.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting));
  assert.equal(await title.inputValue(),'Unsaved fixture in old tab');
  await other.reload();assert.equal(await other.locator('meta[name=pwa-proof]').getAttribute('content'),'1');
  await first.close();await other.close();
  const next=await c.newPage();await next.goto(base+'/');await next.waitForFunction(()=>navigator.serviceWorker.controller);
  await next.evaluate(async()=>navigator.serviceWorker.ready);
  await c.setOffline(true);await next.reload();assert.equal(await next.locator('meta[name=pwa-proof]').getAttribute('content'),'2');
  await next.getByRole('heading',{name:/World Recipes/}).waitFor();
  console.log('PASS: real Workbox update waited for both existing kitchen tabs (including an unsaved recipe), then new shell reopened offline.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
