"""Actual browser release gate for DinerForged's viewport/footer behavior.
Run after npm run build with Python Playwright Chromium installed. Optional
DINER_PREVIOUS_DIST compares the previous build; DINER_EVIDENCE_DIR saves
synthetic fresh-context screenshots; CHROMIUM_EXECUTABLE selects Chromium.
"""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import threading,json,os
base=Path(__file__).resolve().parents[1]
candidate=Path(os.environ.get('DINER_DIST',base/'dist')).resolve()
previous=os.environ.get('DINER_PREVIOUS_DIST')
roots=[Path(previous).resolve() if previous else candidate,candidate];servers=[]
for root in roots:
 def make(root):
  class H(SimpleHTTPRequestHandler):
   def __init__(self,*a,**k):super().__init__(*a,directory=root,**k)
   def log_message(self,*a):pass
   def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
   def do_GET(self):
    if not (root/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
    super().do_GET()
  return H
 s=ThreadingHTTPServer(('127.0.0.1',0),make(root));threading.Thread(target=s.serve_forever,daemon=True).start();servers.append(s)
out=Path(os.environ.get('DINER_EVIDENCE_DIR',base/'artifacts/footer-resize'));out.mkdir(parents=True,exist_ok=True)
measure='''()=>{const f=document.querySelector('.df-colophon'),inner=f.querySelector('.df-colophon-inner'),id=f.querySelector('.df-colophon-identity'),meta=f.querySelector('.df-colophon-meta'),store=document.querySelector('.df-archive-maintenance'),nav=document.querySelector('.df-context-navigation'),timer=document.querySelector('.df-timer-widget'),dock=document.querySelector('.df-ember-dock');
const visible=e=>e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const fixes=[nav,timer,dock].filter(visible),controls=[...f.querySelectorAll('a,summary,.df-update-actions button')].filter(e=>visible(e)&&(e.tagName==='SUMMARY'||!e.closest('details:not([open])')));const hits=[];for(const e of [id,...controls])for(const b of fixes){let a=rect(e),r=rect(b);if(a.left<r.right+1&&a.right>r.left-1&&a.top<r.bottom+1&&a.bottom>r.top-1)hits.push([e.innerText||e.className,b.className])};const intersects=(a,b)=>a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;return {w:innerWidth,h:innerHeight,scroll:document.documentElement.scrollWidth,remainder:document.documentElement.scrollHeight-innerHeight-scrollY,footer:rect(f),inner:rect(inner),identity:rect(id),meta:rect(meta),storeGap:f.getBoundingClientRect().top-store.getBoundingClientRect().bottom,nav:visible(nav)?rect(nav):null,timer:visible(timer)?rect(timer):null,dock:visible(dock)?rect(dock):null,side:nav?.dataset.side||null,hits,controls:controls.map(e=>[e.getAttribute('aria-label')||e.innerText,rect(e).width,rect(e).height]),fixedOverlap:fixes.some((a,i)=>fixes.slice(i+1).some(b=>intersects(rect(a),rect(b))))}}'''
end='()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})'
sequence=[(662,1120),(540,900),(521,800),(520,800),(390,844),(320,560),(768,620),(767,1120),(981,900),(980,900),(1024,760),(1366,900),(1626,950),(1440,900),(662,1120)]
with sync_playwright() as w:
 executable=os.environ.get('CHROMIUM_EXECUTABLE') or ('/tmp/chromium' if Path('/tmp/chromium').is_file() else None)
 browser=w.chromium.launch(**({'executable_path':executable} if executable else {}),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']);
 for stage in ((0,1) if previous else (1,)):
  expected=json.loads((roots[stage]/'version.json').read_text())['build'];url=f'http://127.0.0.1:{servers[stage].server_port}'
  ctx=browser.new_context(viewport={'width':662,'height':1120},reduced_motion='no-preference',service_workers='allow');p=ctx.new_page();p.set_default_timeout(30000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url+'/',wait_until='domcontentloaded');p.get_by_role('heading',name='World Recipes',exact=False).wait_for();assert p.locator('meta[name=diner-build]').get_attribute('content')==expected;p.evaluate('()=>document.fonts.ready');p.wait_for_function('!!navigator.serviceWorker.controller',timeout=90000)
  if stage==1:
   p.get_by_role('button',name='Bookmark Recipe').first.click();p.wait_for_function('()=>JSON.parse(localStorage.getItem("dinerforged-v2-storage")||"{}").state?.savedRecipeIds?.length===1');durable=p.evaluate('()=>localStorage.getItem("dinerforged-v2-storage")');
  for tone in ('dark','light'):
   p.set_viewport_size({'width':662,'height':1120})
   if p.evaluate("document.documentElement.classList.contains('dark')")!=(tone=='dark'):p.get_by_role('button',name='Switch to '+tone+' mode').click();p.wait_for_function('tone=>document.documentElement.classList.contains(\'dark\')=== (tone===\'dark\')',arg=tone)
   if stage==1:
    assert p.evaluate('()=>JSON.parse(localStorage.getItem("dinerforged-v2-storage")).state.savedRecipeIds.length')==1;durable=p.evaluate('()=>localStorage.getItem("dinerforged-v2-storage")')
   p.evaluate(end);p.wait_for_function('Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY)<5');p.get_by_role('button',name='Back to top',exact=True).wait_for();p.wait_for_timeout(150)
   for width,height in ([(662,1120)] if stage==0 else sequence):
    p.set_viewport_size({'width':width,'height':height});
    # Resize pin is NOT manually reset. It must follow the already-at-bottom anchor.
    p.wait_for_function('Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY)<6',timeout=20000);p.wait_for_timeout(120)
    if stage==1 and width<768:p.wait_for_function("document.querySelector('.df-context-navigation')?.dataset.side==='cluster-right'",timeout=5000)
    data=p.evaluate(measure);print('AFTER' if stage else 'BEFORE',width,height,tone,json.dumps(data),flush=True)
    if width==662 or stage and width in (390,320,1440):p.screenshot(path=str(out/f'{"after" if stage else "before"}-{width}-{height}-{tone}.png'))
    if stage:
     assert data['scroll']<=width and abs(data['remainder'])<6 and not data['hits'] and not data['fixedOverlap'],data
     assert data['storeGap']<=32,data
     assert all(ww>=44 and h>=44 for _,ww,h in data['controls']),data
     if width>=521:assert data['identity']['right']<=data['meta']['left']+1,data
     if width<768:
      assert abs(data['nav']['bottom']-data['timer']['bottom'])<2,data
      gap=data['timer']['left']-data['nav']['right'];assert 8<=gap<=12,data
     assert p.evaluate('()=>localStorage.getItem("dinerforged-v2-storage")')==durable
   if stage:
    f=p.locator('.df-colophon');
    # Expanded update panel remains accessible and protected across viewport sizes.
    f.locator('.df-update summary').click();assert f.locator('.df-update').evaluate('e=>e.open');f.get_by_role('button',name='Check for updates').click();f.get_by_text('You have the latest published version.').wait_for();p.evaluate(end)
    for ww,hh in [(320,560),(662,1120),(1440,900)]:
     p.set_viewport_size({'width':ww,'height':hh});p.wait_for_function('Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY)<6');p.wait_for_timeout(120);expanded=p.evaluate(measure);assert expanded['scroll']<=ww and not expanded['hits'] and not expanded['fixedOverlap'],expanded
    f.locator('.df-update summary').click();
    # Legal popover survives a live resize, then restores its original link focus.
    for name in ('Privacy Policy','Terms & Conditions'):
     target=f.get_by_role('link',name=name,exact=True);target.click();d=p.get_by_role('dialog',name=name);d.wait_for();p.set_viewport_size({'width':390,'height':560});assert d.is_visible();d.get_by_role('button',name='Close '+name).click();assert target.evaluate('e=>document.activeElement===e')
  if stage:
   # A mid-page reader must not be stolen to footer; a draft survives resize.
   p.set_viewport_size({'width':662,'height':1120});p.evaluate('()=>window.scrollTo(0,600)');p.wait_for_timeout(150);p.set_viewport_size({'width':390,'height':844});p.wait_for_timeout(180);assert p.evaluate('()=>document.documentElement.scrollHeight-innerHeight-scrollY>300');
   p.get_by_role('button',name='Create Custom Recipe').click();form=p.get_by_role('dialog',name='Create Custom Recipe');form.get_by_label('Recipe Title').fill('Synthetic unsaved resize draft');
   for ww,hh in [(320,560),(662,1120),(1440,900)]:
    p.set_viewport_size({'width':ww,'height':hh});assert form.get_by_label('Recipe Title').input_value()=='Synthetic unsaved resize draft';assert form.is_visible()
   assert not errors,errors
  ctx.close()
 browser.close()
for s in servers:s.shutdown()
print('PASS actual scrolled-end live resize 30 width/height/tone configurations, compact footer/cluster, 44px hit targets, no overlaps/overflow, durable bookmark, update/legal dialogs, mid-page scroll and unsaved draft preserved',flush=True)
