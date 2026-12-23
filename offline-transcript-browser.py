import pathlib,threading,json
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parent/'dist'
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=root,**kw)
 def log_message(self,*a):pass
 def do_GET(self):
  if not (root/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
  super().do_GET()
s=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();url='http://127.0.0.1:'+str(s.server_port)
speech='recipe title is tomato soup ingredients two cups broth and three tomatoes then simmer gently for ten minutes finally serve warm'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']); 
 for width in (390,1440):
  c=b.new_context(viewport={'width':width,'height':900},service_workers='block',reduced_motion='reduce',is_mobile=width<700,has_touch=width<700);requests=[]
  def route(r):
   if not r.request.url.startswith(url) or '/.netlify/functions/' in r.request.url:requests.append(r.request.url);r.abort()
   else:r.continue_()
  c.route('**/*',route);p=c.new_page();p.set_default_timeout(15000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url+'/')
  assert p.locator('meta[name=diner-build]').get_attribute('content')==json.loads((root/'version.json').read_text())['build']
  p.get_by_role('button',name='Create Custom Recipe').click();d=p.get_by_role('dialog',name='Create Custom Recipe');d.get_by_role('button',name='Snap, Speak, Save · Import a recipe').click();d.get_by_label('Recipe text / editable spoken transcript').fill(speech)
  print('Blocked pre-existing page requests',width,requests,flush=True);requests.clear();c.set_offline(True);d.get_by_role('button',name='Generate recipe draft').click();d.get_by_text('Local rule-based draft (not AI)',exact=False).wait_for();assert not requests,requests
  d.get_by_role('button',name='Use this draft').click()
  assert d.get_by_label('Recipe Title').input_value()=='tomato soup';assert d.get_by_label('Ingredient 1 quantity').input_value()=='2';assert d.get_by_label('Ingredient 2 quantity').input_value()=='3';assert d.get_by_label('Prep (mins)').input_value()=='';assert d.get_by_label('Cook (mins)').input_value()=='';assert d.get_by_label('Base Servings').input_value()=='';assert d.get_by_label('Preparation step 1').input_value()=='simmer gently for ten minutes';assert d.get_by_label('Preparation step 2').input_value()=='serve warm';assert not errors,errors;assert not requests,requests
  print('PASS',width,'punctuationless synthetic transcript offline → exact parsed fields, missing metadata blank, no provider or foreign request; no save',flush=True);c.close()
 b.close()
s.shutdown()
