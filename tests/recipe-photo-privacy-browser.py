"""Actual-browser synthetic release gate. Run only in an exclusive Chromium
slot after build. No provider, no real photos/recipes, no user account state."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
from io import BytesIO
from threading import Thread
import base64,json,os,time
base=Path(__file__).resolve().parents[1];dist=Path(os.environ.get('DINER_DIST',base/'dist')).resolve()
heads={};key=None
for line in (dist/'_headers').read_text().splitlines():
 if line.startswith('/'):key=line.strip();heads[key]={}
 elif key and ':' in line:
  a,b=line.strip().split(':',1);heads[key][a]=b.strip()
class Host(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=dist,**kw)
 def log_message(self,*a):pass
 def end_headers(self):
  for k,v in {**heads.get('/*',{}),**heads.get(self.path,{})}.items():self.send_header(k,v)
  self.send_header('Cache-Control','no-store');super().end_headers()
 def do_GET(self):
  if not (dist/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
  super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),Host);Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
marker=b'SYNTHETIC-ONLY-METADATA-NO-PERSONAL-DATA';fixture=base/'tests/recipe-photo-synthetic-metadata.png';assert marker in fixture.read_bytes()
synthetic={'recipe':{'title':'Synthetic soup','cuisine':'Test','prepTimeMinutes':2,'cookTimeMinutes':5,'baseServings':2,'difficulty':'Easy','ingredients':[{'name':'Water','amount':300,'unit':'ml','category':'Beverages'}],'instructions':['Heat water.']},'source':'online'}
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=2'])
  for width,tone in [(390,'dark'),(1440,'light')]:
   c=b.new_context(viewport={'width':width,'height':900},service_workers='block',reduced_motion='reduce')
   p=c.new_page();p.set_default_timeout(25000);requests=[];errors=[];console=[];mode={'response':200};pending=[];external=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda e:console.append(e.text) if 'Content Security Policy' in e.text and 'Refused' in e.text else None)
   def intercept(r):
    if r.request.url==origin+'/.netlify/functions/parse-recipe':
     payload=r.request.post_data_json;requests.append(payload)
     if mode['response']=='pending':pending.append(r);return
     val=synthetic if mode['response']==200 else {'error':'Synthetic throttled'} if mode['response']==429 else {}
     r.fulfill(status=mode['response'] if isinstance(mode['response'],int) else 200,json=val);return
    if r.request.url.startswith(origin):r.continue_()
    else:external.append(r.request.url);r.abort()
   p.route('**/*',intercept)
   p.goto(origin+'/');p.get_by_role('heading',name='World Recipes',exact=False).wait_for()
   if p.evaluate("document.documentElement.classList.contains('dark')")!=(tone=='dark'):p.get_by_role('button',name='Switch to '+tone+' mode').click()
   art=p.locator('.df-atmosphere .df-domain-embers');art.wait_for()
   # Nonspatial motion is actually running despite reduced-motion browser mode.
   a=art.evaluate("(e)=>({o:Number(getComputedStyle(e).opacity),t:getComputedStyle(e).transform,a:getComputedStyle(e).animationName})");p.wait_for_timeout(1600)
   q=art.evaluate("(e)=>({o:Number(getComputedStyle(e).opacity),t:getComputedStyle(e).transform,a:getComputedStyle(e).animationName})")
   assert a['a']!='none' and a['t']==q['t']=='none' and abs(q['o']-a['o'])>.009,(a,q)
   p.get_by_role('button',name='Create Custom Recipe').click();d=p.get_by_role('dialog',name='Create Custom Recipe')
   d.get_by_role('button',name='Snap, Speak, Save',exact=False).click();d.get_by_label('Written recipe photo').check()
   d.get_by_label('Recipe photo to extract',exact=False).set_input_files(str(fixture))
   assert len(requests)==0;d.get_by_text('original file and embedded metadata are not uploaded',exact=False).wait_for()
   d.get_by_role('button',name='Extract written recipe online').click();d.get_by_text('Synthetic soup',exact=True).wait_for()
   assert len(requests)==1
   body=requests[0];assert set(body)=={'imageBase64'};pixels=base64.b64decode(body['imageBase64'].split(',')[1]);assert marker not in pixels and pixels!=fixture.read_bytes()
   with Image.open(BytesIO(pixels)) as prepared,Image.open(fixture) as original:
    assert prepared.size==original.size
    assert prepared.convert('RGB').tobytes()==original.convert('RGB').tobytes()
   # Same-file retries must not erase previously generated draft.
   for failure in [429,500,'bad']:
    mode['response']=failure;d.get_by_role('button',name='Extract written recipe online').click();d.get_by_role('alert').wait_for();assert d.get_by_text('Synthetic soup',exact=True).is_visible();assert d.get_by_role('button',name='Use this draft').is_enabled()
   mode['response']='pending';before=len(requests)
   with p.expect_request(lambda req:req.url==origin+'/.netlify/functions/parse-recipe',timeout=30000): d.get_by_role('button',name='Extract written recipe online').click()
   d.get_by_role('button',name='Cancel draft preparation').click();assert len(requests)==before+1;assert d.get_by_text('Synthetic soup',exact=True).is_visible()
   for r in pending:
    try:r.abort()
    except Exception:pass
   # Independent EXIF fixtures for the other supported source formats.
   for source in ['recipe-photo-synthetic-exif.jpg','recipe-photo-synthetic-exif.webp']:
    original_path=base/'tests'/source;assert marker in original_path.read_bytes()
    mode['response']=200;before=len(requests)
    d.get_by_label('Recipe photo to extract',exact=False).set_input_files(str(original_path))
    assert len(requests)==before
    d.get_by_role('button',name='Extract written recipe online').click();d.get_by_text('Synthetic soup',exact=True).wait_for()
    prepared=base64.b64decode(requests[-1]['imageBase64'].split(',')[1]);assert marker not in prepared
    with Image.open(BytesIO(prepared)) as decoded,Image.open(original_path) as original:
     assert decoded.size==original.size
     stat=ImageStat.Stat(ImageChops.difference(decoded.convert('RGB'),original.convert('RGB')))
     assert max(stat.mean)<=2.0,stat.mean
   # No original image/metadata persists in draft storage.
   raw=p.evaluate('JSON.stringify({...sessionStorage})');assert marker.decode() not in raw and 'imageBase64' not in raw
   d.get_by_role('button',name='Use this draft').click();assert d.get_by_label('Recipe Title').input_value()=='Synthetic soup'
   # Confirm row controls are actual minimum hit size across window resizes.
   for ww,hh in [(320,560),(390,844),(662,1120),(768,620),(1117,720),(1440,900)]:
    p.set_viewport_size({'width':ww,'height':hh})
    for sel in ['button[aria-label^="Remove ingredient"]','button[aria-label^="Move step"]','button[aria-label^="Remove step"]']:
     for el in d.locator(sel).all():
      box=el.bounding_box();assert box and box['width']>=44 and box['height']>=44,(ww,sel,box)
    assert d.get_by_label('Recipe Title').input_value()=='Synthetic soup'
   d.get_by_role('button',name='Save Recipe').click();d.wait_for(state='hidden')
   # Saved synthetic custom card and default card have non-overlapping 44px targets.
   card=p.locator('.df-recipe-card').filter(has=p.get_by_role('heading',name='Synthetic soup',exact=True));card.wait_for()
   for ww in [320,390,662,768,1117,1440]:
    p.set_viewport_size({'width':ww,'height':900});card.scroll_into_view_if_needed()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    data=card.locator('.df-recipe-actions button').evaluate_all("(items)=>items.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,points:[[r.x+r.width/2,r.y+r.height/2],[r.x+4,r.y+4],[r.right-4,r.bottom-4]].map(([x,y])=>e.contains(document.elementFromPoint(x,y)))}})")
    assert len(data)==3 and all(o['w']>=44 and o['h']>=44 and all(o['points']) for o in data),(ww,data)
   assert not errors,errors;assert not console,console
   # Allowed cover providers are deliberately blocked in this synthetic check.
   assert all(x.startswith(('https://images.unsplash.com/','https://www.themealdb.com/','https://themealdb.com/')) for x in external),external
   print(width,tone,'PASS local written photo metadata removed and RGB exact; prior draft preserved across failures/cancel; 44px controls; gentle nonspatial motion; no provider requests',flush=True)
   c.close()
  b.close()
finally:server.shutdown()
