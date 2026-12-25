"""Synthetic local browser gate. No provider requests or real user data."""
import json, os
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
dist=Path(__file__).resolve().parents[1]/'dist'
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=dist,**kwargs)
 def log_message(self,*args):pass
 def do_GET(self):
  if not (dist/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
  super().do_GET()
host=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=host.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{host.server_port}'
def meal(id,title,cuisine,ingredient):
 return {'idMeal':str(id),'strMeal':title,'strArea':cuisine,'strCategory':'Dinner','strInstructions':'Stir water.','strIngredient1':ingredient,'strMeasure1':'1 tsp'}
meals=[meal(1,'Synthetic A','Indian','Garlic'),meal(2,'Synthetic B','Italian','Basil'),meal(3,'Synthetic C','Indian','Onion')]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=2'])
 try:
  c=b.new_context(viewport={'width':390,'height':844},service_workers='block')
  calls=[];unknown=[];responses={'fail_wiki':True,'many':False}
  def route(r):
   u=urlparse(r.request.url)
   if r.request.url.startswith(origin):return r.continue_()
   calls.append((u.hostname,u.path,parse_qs(u.query)))
   if u.hostname=='www.themealdb.com' and u.path.endswith('/search.php'):return r.fulfill(json={'meals':[meal(n,'Synthetic page '+str(n),'Indian','Garlic') for n in range(1,37)] if responses['many'] else meals})
   if u.hostname=='forkue.com' and u.path in ('/api/recipe.php','/api/find.php'):
    return r.fulfill(json={'recipes':[{'name':'Synthetic source link','url':'https://forkue.com/recipe/synthetic-source/','minutes':25,'cuisine':'Indian','course':'Dinner','you_have':['Garlic','Rice']}]})
   if u.hostname=='en.wikibooks.org' and u.path=='/w/api.php':
    if r.request.method=='OPTIONS':return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'Api-User-Agent'})
    if responses['fail_wiki']:return r.fulfill(status=503,body='')
    return r.fulfill(json={'query':{'search':[{'ns':102,'pageid':99,'title':'Cookbook:Synthetic reference'}]}})
   if u.hostname=='recipes.airon.app' and u.path=='/v1/recipes':return r.fulfill(json={'results':[{'id':'plwb:1234','url':'https://recipes.airon.app/v1/recipes/plwb:1234?lang=en','lang':'en','name':'Synthetic Corpus link','machine_translated':True,'cuisine':'indian','category':'dinner','time_min':{'total':35},'ingredient_names':['Garlic'],'attribution':{'title':'Fixture Original','source':'pl-wikibooks','url':'https://pl.wikibooks.org/wiki/Fixture_original','revision':44,'revision_url':'https://pl.wikibooks.org/w/index.php?oldid=44','history_url':'https://pl.wikibooks.org/w/index.php?curid=1234&action=history','credit':'Fixture contributors','source_license':'CC-BY-SA-4.0','source_license_url':'https://creativecommons.org/licenses/by-sa/4.0/','license':'CC-BY-SA-4.0','license_url':'https://creativecommons.org/licenses/by-sa/4.0/','changes':'Machine-translated from pl','machine_translated':True}}],'next_cursor':None})
   unknown.append(r.request.url);return r.abort()
  c.route('**/*',route);page=c.new_page();page.goto(origin+'/explore')
  page.get_by_role('heading',name='Global Recipe Search').wait_for()
  search=page.get_by_role('textbox',name='Search recipes or ingredients worldwide')
  search.fill('Garlic')
  assert not calls, calls
  page.get_by_role('button',name='Search',exact=True).click()
  page.get_by_text('Showing 5 of 5 results',exact=False).wait_for()
  assert page.get_by_text('Wikibooks Cookbook · Unavailable',exact=True).is_visible()
  assert page.get_by_text('Machine-translated result',exact=True).is_visible()
  assert page.get_by_role('link',name='Source revision').get_attribute('href')=='https://pl.wikibooks.org/w/index.php?oldid=44'
  assert page.get_by_role('link',name='Open on Forkue (new tab)').get_attribute('href')=='https://forkue.com/recipe/synthetic-source/'
  assert len([x for x in calls if x[0]=='www.themealdb.com'])==1
  count=len(calls)
  # Local filters affect fetched results, not API requests.
  page.get_by_label('Cuisine',exact=True).select_option('Indian')
  page.get_by_text('Showing 4 of 5 results',exact=False).wait_for()
  page.get_by_label('Known total time').select_option('30')
  page.get_by_text('Showing 1 of 5 results',exact=False).wait_for()
  assert page.get_by_role('heading',name='Synthetic source link').is_visible()
  page.get_by_role('button',name='Clear filters').click()
  page.get_by_label('Access / import status').select_option('review')
  page.get_by_text('Showing 3 of 5 results',exact=False).wait_for()
  assert len(calls)==count
  page.get_by_role('heading',name='Synthetic A').locator('xpath=../..').get_by_role('button',name='Review and import').click()
  assert page.get_by_label('Cuisine',exact=True).is_disabled()
  form=page.get_by_role('form',name='Review recipe before import')
  form.get_by_label('Prep minutes').fill('0')
  form.get_by_role('button',name='Close review').click()
  assert page.get_by_label('Cuisine',exact=True).is_enabled()
  page.get_by_role('heading',name='Synthetic A').locator('xpath=../..').get_by_role('button',name='Review and import').click()
  assert form.get_by_label('Prep minutes').input_value()=='0'
  form.get_by_role('button',name='Close review').click()
  for width in (320,390,662,1440,320):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
   assert page.get_by_role('button',name='Clear filters').bounding_box()['height']>=44
  # A new context resets memory caches/cooldown. Source deselection prevents query egress.
  c.close();c=b.new_context(viewport={'width':390,'height':844},service_workers='block')
  c.route('**/*',route);page=c.new_page();responses['fail_wiki']=False;calls.clear()
  page.goto(origin+'/explore');page.get_by_role('checkbox',name='TheMealDB',exact=False).uncheck()
  page.get_by_role('checkbox',name='Wikibooks Cookbook',exact=False).uncheck()
  page.get_by_role('checkbox',name='Open Recipe Corpus',exact=False).uncheck()
  page.get_by_label('Search type').select_option('ingredients')
  page.get_by_role('textbox',name='Search recipes or ingredients worldwide').fill('garlic, rice')
  page.get_by_role('button',name='Search',exact=True).click()
  page.get_by_text('Showing 1 of 1 results',exact=False).wait_for()
  assert len(calls)==1 and calls[0][0]=='forkue.com' and calls[0][2]['have']==['garlic, rice'],calls
  assert page.get_by_text('Provider-reported ingredient matches: Garlic, Rice').is_visible()
  assert not page.get_by_role('button',name='Review and import').is_visible()
  assert not page.evaluate("JSON.parse(localStorage.getItem('dinerforged-v2-storage')||'{}').state?.customRecipes?.length>0")
  assert not unknown,unknown
  c.close();c=b.new_context(viewport={'width':390,'height':844},service_workers='block')
  c.route('**/*',route);page=c.new_page();responses['many']=True;calls.clear()
  page.goto(origin+'/explore')
  for name in ('Forkue','Wikibooks Cookbook','Open Recipe Corpus'):
   page.get_by_role('checkbox',name=name,exact=False).uncheck()
  page.get_by_role('textbox',name='Search recipes or ingredients worldwide').fill('large result')
  page.get_by_role('button',name='Search',exact=True).click()
  page.get_by_text('Showing 36 of 36 results',exact=False).wait_for()
  assert page.get_by_role('heading',name='Synthetic page ',exact=False).count()==24
  page.get_by_role('button',name='Next results').click()
  assert page.get_by_role('heading',name='Synthetic page ',exact=False).count()==12
  assert page.get_by_role('heading',name='Synthetic page 36',exact=True).is_visible()
  assert len(calls)==1,calls
  print('PASS multi-source partial outcomes, local filters, review retention, responsive widths, explicit source egress and link-only import guard',flush=True)
 finally:b.close();host.shutdown()
