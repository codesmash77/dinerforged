"""Synthetic exact responsive status + logo regression. Exclusive Chromium only.
DINER_TEST_SUCCESSOR optionally enables genuine signed waiting/update-ready state.
No real user data, external provider traffic or production writes."""
import os,json,threading
from PIL import Image,ImageChops
import math
from io import BytesIO
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1];roots=[base/'dist',Path(os.environ.get('DINER_TEST_SUCCESSOR',base/'dist'))];stage=0
build=json.loads((roots[0]/'version.json').read_text())['build']
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=roots[stage],**kw)
 def log_message(self,*a):pass
 def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
 def do_GET(self):
  if not (roots[stage]/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
  super().do_GET()
s=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{s.server_port}'
widths=[(1365,646),(320,560),(390,844),(662,1120),(1440,900),(1365,646)]
out=Path(os.environ.get('DINER_UI_EVIDENCE','/tmp/diner-discreet-evidence'));out.mkdir(exist_ok=True)
def verify_hit(p):
 return p.locator('.df-update-strip :is(summary,button)').evaluate_all("""els=>els.filter(e=>e.getClientRects().length&&!e.closest('dialog:not([open])')&&(!e.closest('details:not([open])')||e.matches('summary'))).map(e=>{const r=e.getBoundingClientRect();return {label:e.getAttribute('aria-label')||e.textContent,w:r.width,h:r.height,hit:[[r.x+r.width/2,r.y+r.height/2],[r.x+5,r.y+5],[r.right-5,r.bottom-5]].every(([x,y])=>e.contains(document.elementFromPoint(x,y)))}})""")
def luminance(rgb):
 vals=[x/255 for x in rgb];return sum((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4)*w for v,w in zip(vals,[.2126,.7152,.0722]))
def ratio(a,b):
 x,y=sorted([luminance(a),luminance(b)]);return (y+.05)/(x+.05)
def computed_contrast(el,property='color'):
 # Compute actual resolved CSS alpha over ancestor colors, requiring an
 # opaque base. These are scoped solid controls, not arbitrary gradient text.
 pair=el.evaluate(r'''(e,prop)=>{const rgba=v=>{const n=v.match(/[\d.]+/g)?.map(Number)||[];return n.length>=3?[n[0],n[1],n[2],n.length>3?n[3]:1]:[0,0,0,0]};const blend=(a,b)=>{const alpha=a[3]+b[3]*(1-a[3]);return alpha?[(a[0]*a[3]+b[0]*b[3]*(1-a[3]))/alpha,(a[1]*a[3]+b[1]*b[3]*(1-a[3]))/alpha,(a[2]*a[3]+b[2]*b[3]*(1-a[3]))/alpha,alpha]:[0,0,0,0]};let bg=[0,0,0,0];for(let n=e;n;n=n.parentElement){bg=blend(bg,rgba(getComputedStyle(n).backgroundColor));if(bg[3]>.999)break}const fg=blend(rgba(getComputedStyle(e)[prop]),bg);return {fg:fg.slice(0,3),bg:bg.slice(0,3),alpha:bg[3]}}''',property)
 assert pair['alpha']>.999,pair
 return ratio(pair['fg'],pair['bg'])
def assert_control(el,label):
 r=computed_contrast(el,'borderTopColor');assert r>=3,(label,r);print('CONTRAST border',label,round(r,2),flush=True)
def assert_text(el,label,min_ratio=4.5):
 r=computed_contrast(el);assert r>=min_ratio,(label,r);print('CONTRAST text',label,round(r,2),flush=True)
def footer_end(p):p.evaluate('()=>scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})');p.wait_for_function('Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY)<6');p.wait_for_timeout(100)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=2'])
 try:
  for motion in ('no-preference','reduce'):
   c=b.new_context(viewport={'width':1365,'height':646},reduced_motion=motion)
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
   seed={'id':'synthetic-contrast-recipe','title':'Synthetic contrast recipe','cuisine':'Test','originStory':'Synthetic fixture only','culturalContext':'Synthetic fixture','funFact':'None','prepTimeMinutes':0,'cookTimeMinutes':0,'baseServings':1,'difficulty':'Easy','ingredients':[{'id':'synthetic-ing','name':'Water','amount':1,'unit':'cup','category':'Beverages'}],'instructions':[{'id':'synthetic-step','stepNumber':1,'text':'Pour water.'}],'tags':[],'isCustom':True}
   c.add_init_script('( ()=>{if(!localStorage.getItem("dinerforged-v2-storage"))localStorage.setItem("dinerforged-v2-storage",'+json.dumps(json.dumps({'state':{'customRecipes':[seed],'savedRecipeIds':[seed['id']],'deletedRecipeIds':[]},'version':5}))+');})()')
   p=c.new_page();p.set_default_timeout(30000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(url);p.get_by_role('heading',name='World Recipes',exact=False).wait_for();p.wait_for_function('!!navigator.serviceWorker.controller',timeout=90000)
   assert p.locator('meta[name=diner-build]').get_attribute('content')==build
   d=p.locator('.df-update')
   for tone in ('dark','light'):
    if p.evaluate("document.documentElement.classList.contains('dark')")!=(tone=='dark'):p.get_by_role('button',name='Switch to '+tone+' mode').click()
    mark=p.locator('.df-brand .df-mark-orbit');mark.wait_for()
    # Wait beyond the old two-cycle flare to prove continuous animation.
    p.wait_for_timeout(5400);a=mark.evaluate("e=>({t:getComputedStyle(e).transform,o:Number(getComputedStyle(e).opacity),count:getComputedStyle(e).animationIterationCount,duration:getComputedStyle(e).animationDuration})");p.wait_for_timeout(1000);z=mark.evaluate("e=>({t:getComputedStyle(e).transform,o:Number(getComputedStyle(e).opacity)})")
    assert a['count']=='infinite' and a['duration']!='1e-05s',(a,z)
    if motion=='reduce':
     samples=[a,z]
     for _ in range(3):
      p.wait_for_timeout(350);samples.append(mark.evaluate("e=>({t:getComputedStyle(e).transform,o:Number(getComputedStyle(e).opacity)})"))
     assert all(x['t']=='none' for x in samples) and max(x['o'] for x in samples)-min(x['o'] for x in samples)>.03,samples
    else:assert a['t']!=z['t'],(a,z)
    # Real painted pixels, not only animation metadata, must change in the
    # mounted original 39px mark in both full and gentle modes.
    logo=p.locator('.df-brand svg');a_img=Image.open(BytesIO(logo.screenshot())).convert('RGB');changes=[]
    for _ in range(3):
     p.wait_for_timeout(450);b_img=Image.open(BytesIO(logo.screenshot())).convert('RGB');difference=ImageChops.difference(a_img,b_img)
     changes.append(sum(max(rgb)>8 for rgb in difference.getdata()))
    assert max(changes)>=10,(tone,motion,changes)
    if tone=='dark':
     p.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))}")
     p.wait_for_function("document.querySelector('.df-header').dataset.motionVisible==='false'")
     assert mark.evaluate("e=>getComputedStyle(e).animationPlayState")=='paused'
     p.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))}")
     p.wait_for_function("document.querySelector('.df-header').dataset.motionVisible==='true'")
     assert mark.evaluate("e=>getComputedStyle(e).animationPlayState")=='running'
    assert_control(p.locator('.df-archive-search'),'archive search '+tone)
    first_filter=p.locator('.df-archive-filters button[aria-pressed=false]').first;assert_control(first_filter,'filter '+tone);assert_text(first_filter,'filter text '+tone)
    assert first_filter.bounding_box()['height']>=44
    custom=p.locator('.df-recipe-card').filter(has=p.get_by_role('heading',name='Synthetic contrast recipe',exact=True));custom.wait_for()
    saved=custom.locator('.df-recipe-actions button[aria-pressed=true]');saved.wait_for()
    assert_control(saved,'custom saved bookmark '+tone);assert_text(saved,'bookmark button '+tone)
    # The filled original icon's CSS currentColor is the graphical state;
    # its underlying opaque card action rail is checked independently.
    icon=saved.locator('svg');assert_text(icon,'saved bookmark icon '+tone,3)
    assert not d.evaluate('e=>e.open')
    for width,height in widths:
     p.set_viewport_size({'width':width,'height':height});footer_end(p)
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     collapsed=p.locator('.df-update-strip').bounding_box()['height'];assert collapsed<=95,collapsed
     assert all(x['w']>=44 and x['h']>=44 and x['hit'] for x in verify_hit(p)),verify_hit(p)
     if width in (1365,390):p.screenshot(path=str(out/f'collapsed-{width}-{tone}-{motion}.png'))
     d.locator('summary').click();footer_end(p);assert d.evaluate('e=>e.open')
     hits=verify_hit(p);assert all(x['w']>=44 and x['h']>=44 and x['hit'] for x in hits),hits
     assert p.locator('.df-update-menu').bounding_box()['height']<=220
     if width==1365:
      assert_control(d.get_by_role('button',name='Check for updates'),'update check '+tone)
      assert_text(d.get_by_role('button',name='Check for updates'),'update check text '+tone)
      assert_text(d.locator('.df-update-status'),'update status '+tone)
      assert_text(d.locator('.df-update-chip-state'),'status chip '+tone)
      # Header is translucent CSS color-mix; measured paint below is authoritative.
      # Sample actual opaque update panel pixels from guaranteed empty padding,
      # then require the same readable status text against what is painted.
      menu=d.locator('.df-update-menu');paint=Image.open(BytesIO(menu.screenshot())).convert('RGB')
      sample=paint.getpixel((4,paint.height//2));fg= d.locator('.df-update-status').evaluate("e=>getComputedStyle(e).color")
      import re
      actual_fg=tuple(map(float,re.findall(r'[\d.]+',fg)[:3]));assert ratio(actual_fg,sample)>=4.5,(tone,actual_fg,sample)
      # Header mixes a translucent surface over the moving background; sample
      # the actual painted header padding instead of assuming a solid color.
      header=Image.open(BytesIO(p.locator('.df-header').screenshot())).convert('RGB')
      header_fg=p.locator('.df-brand-wordmark span').evaluate('e=>getComputedStyle(e).color')
      rgb=tuple(map(float,re.findall(r'[\d.]+',header_fg)[:3]))
      samples=[header.getpixel((int(header.width*f),4)) for f in (.08,.25,.5,.75,.92)]
      header_ratio=min(ratio(rgb,bg) for bg in samples);assert header_ratio>=4.5,(tone,rgb,samples);print('CONTRAST actual painted navbar accent',tone,round(header_ratio,2),flush=True)

     if width in (1365,390):p.screenshot(path=str(out/f'expanded-{width}-{tone}-{motion}.png'))
     d.locator('summary').click();assert not d.evaluate('e=>e.open')
    print('PASS compact update footer all widths and '+tone+' '+motion+' default continuous logo',flush=True)
    # Short-pane editor: title/close/save must physically remain reachable and
    # keep user input through live height changes. A failing gate is not shipped.
    p.set_viewport_size({'width':662,'height':360});p.evaluate('()=>scrollTo(0,0)')
    p.get_by_role('button',name='Create Custom Recipe').click();editor=p.get_by_role('dialog',name='Create Custom Recipe')
    title=editor.get_by_label('Recipe Title');title.fill('Synthetic compact pane draft')
    for width,height in [(662,360),(320,560),(390,844),(1365,646),(662,360)]:
     p.set_viewport_size({'width':width,'height':height})
     assert editor.evaluate("e=>{const panel=e.querySelector('.df-recipe-editor-panel'),form=e.querySelector('form'),r=panel.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&e.scrollHeight<=e.clientHeight+1&&panel.scrollHeight<=panel.clientHeight+1&&form.scrollHeight>form.clientHeight}")
     for name in ['Close custom recipe','Save Recipe','Close (keep draft)']:
      control=editor.get_by_role('button',name=name,exact=True);control.scroll_into_view_if_needed()
      r=control.bounding_box();assert r and r['width']>=44 and r['height']>=44,(width,height,name,r)
      assert control.evaluate("e=>{const r=e.getBoundingClientRect();return [[r.x+r.width/2,r.y+r.height/2],[r.x+5,r.y+5],[r.right-5,r.bottom-5]].every(([x,y])=>e.contains(document.elementFromPoint(x,y)))}"),(width,height,name,r)
     assert title.input_value()=='Synthetic compact pane draft'
     header=editor.get_by_role('button',name='Close custom recipe');header.focus();p.keyboard.press('Shift+Tab');assert editor.get_by_role('button',name='Save Recipe').evaluate('e=>document.activeElement===e');p.keyboard.press('Tab');assert header.evaluate('e=>document.activeElement===e')
     if width in (662,320):p.screenshot(path=str(out/f'editor-{width}-{height}-{tone}-{motion}.png'))

     title.focus();p.keyboard.press('Tab');assert editor.evaluate('e=>e.contains(document.activeElement)')
    editor.get_by_role('button',name='Close (keep draft)').click();editor.wait_for(state='hidden')
    p.get_by_role('button',name='Create Custom Recipe').click();editor=p.get_by_role('dialog',name='Create Custom Recipe');assert editor.get_by_label('Recipe Title').input_value()=='Synthetic compact pane draft';p.keyboard.press('Escape');editor.wait_for(state='hidden');assert p.get_by_role('button',name='Create Custom Recipe').evaluate('e=>document.activeElement===e')
    print('PASS short pane recipe editor focus, 44px save/close, live-resize draft retention',tone,motion,flush=True)
   assert not errors,errors;c.close()
  if roots[1]!=roots[0]:
   c=b.new_context(viewport={'width':1365,'height':646});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort());p=c.new_page();p.goto(url);p.wait_for_function('!!navigator.serviceWorker.controller',timeout=90000)
   d=p.locator('.df-update');assert not d.evaluate('e=>e.open');d.locator('summary').click();stage=1
   d.get_by_role('button',name='Check for updates').click();d.get_by_role('button',name='Force update').wait_for(timeout=75000);d.locator('summary').click();assert not d.evaluate('e=>e.open')
   p.get_by_role('button',name='Update now',exact=True).wait_for()
   for width,height in widths:
    p.set_viewport_size({'width':width,'height':height});footer_end(p)
    assert not d.evaluate('e=>e.open');assert p.locator('.df-update-strip').bounding_box()['height']<=95
    assert all(x['w']>=44 and x['h']>=44 and x['hit'] for x in verify_hit(p)),verify_hit(p)
    if width in (1365,390):p.screenshot(path=str(out/f'ready-closed-{width}.png'))
   # Manual shortcut still calls existing confirmation; cancel leaves old exact generation.
   p.on('dialog',lambda x:x.dismiss());p.get_by_role('button',name='Update now').click();assert p.locator('meta[name=diner-build]').get_attribute('content')==build
   print('PASS genuinely waiting signed successor, closed status/shortcut, existing Force guard retained',flush=True);c.close()
 finally:b.close();s.shutdown()
