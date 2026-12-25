"""Actual local browser fixture (exclusive slot only). Only synthetic recipes
and intercepted MealDB responses, no real external request or user state."""
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
import json
base=Path(__file__).resolve().parents[1];dist=base/'dist';key='dinerforged-v2-storage'
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k):super().__init__(*a,directory=dist,**k)
 def log_message(self,*a):pass
 def do_GET(self):
  if not (dist/self.path.split('?')[0].lstrip('/')).is_file() and '.' not in self.path.split('?')[0]:self.path='/index.html'
  super().do_GET()
host=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=host.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{host.server_port}'
def recipe(i):
 return {'id':f'synthetic-{i}','title':f'Synthetic recipe {i:04d}','cuisine':'Test','originStory':'Synthetic local fixture','culturalContext':'Synthetic local fixture','funFact':'None','prepTimeMinutes':0,'cookTimeMinutes':0,'baseServings':1,'difficulty':'Easy','ingredients':[{'id':f'ing-{i}','name':'Water','amount':1,'unit':'cup','category':'Beverages'}],'instructions':[{'id':f'step-{i}','stepNumber':1,'text':'Pour water.'}],'tags':[],'isCustom':True}
def meal(n):
 return {'idMeal':str(n),'strMeal':f'Synthetic provider {n}','strArea':'Test','strCategory':'Test','strInstructions':'Pour water.','strIngredient1':'Water','strMeasure1':'1 cup'}
def mealdb_only(page):
 page.get_by_role('checkbox',name='Forkue',exact=False).uncheck()
 page.get_by_role('checkbox',name='Wikibooks Cookbook',exact=False).uncheck()
 page.get_by_role('checkbox',name='Open Recipe Corpus',exact=False).uncheck()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=2'])
 try:
  c=b.new_context(viewport={'width':390,'height':844},service_workers='block');p=c.new_page();removed=[];calls=[];pending=[];mode={'name':'partial'}
  def intercept(r):
   u=urlparse(r.request.url)
   if r.request.url.startswith(origin):return r.continue_()
   if u.hostname=='www.themealdb.com' and u.path.startswith('/api/json/v1/1/'):
    calls.append(r.request.url);name=u.path.split('/')[-1]
    if mode['name']=='cancel':pending.append(r);return
    if mode['name']=='outage':return r.fulfill(status=503,body='')
    if mode['name']=='empty':return r.fulfill(status=200,json={'meals':None})
    if name=='search.php':return r.fulfill(status=200,json={'meals':[meal(1)]})
    if name=='filter.php':return r.fulfill(status=200,json={'meals':[{'idMeal':'2'},{'idMeal':'3'}]})
    if parse_qs(u.query).get('i')==['2']:return r.fulfill(status=500,body='')
    return r.fulfill(status=200,json={'meals':[meal(3)]})
   removed.append(r.request.url);return r.abort()
  c.route('**/*',intercept);p.goto(origin+'/explore');p.get_by_role('heading',name='Global Recipe Search').wait_for();mealdb_only(p)
  search=p.get_by_role('textbox',name='Search recipes or ingredients worldwide')
  search.fill('partial');p.get_by_role('button',name='Search',exact=True).click()
  p.get_by_text('Some provider results could not be retrieved.',exact=False).wait_for();assert p.get_by_role('heading',name='Synthetic provider 1').is_visible();assert p.get_by_role('heading',name='Synthetic provider 3').is_visible()
  assert len(calls)==4
  card=p.get_by_role('heading',name='Synthetic provider 1').locator('xpath=../..')
  assert card.get_by_text('Time, servings and difficulty: not provided.',exact=False).is_visible()
  card.get_by_role('button',name='Review and import').click()
  form=card.get_by_role('form',name='Review recipe before import')
  form.get_by_role('button',name='Save reviewed recipe').click();form.get_by_role('alert').wait_for()
  form.get_by_label('Prep minutes').fill('0');form.get_by_label('Cook minutes').fill('5');form.get_by_label('Servings').fill('2');form.get_by_label('Difficulty').select_option('Easy')
  form.get_by_role('button',name='Close review').click();card.get_by_role('button',name='Review and import').click()
  assert form.get_by_label('Cook minutes').input_value()=='5'
  form.get_by_role('button',name='Save reviewed recipe').click();card.get_by_role('button',name='Imported to Cookbook').wait_for()
  stored=p.evaluate("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.find(r=>r.id==='mealdb-1')")
  assert [stored['prepTimeMinutes'],stored['cookTimeMinutes'],stored['baseServings'],stored['difficulty']]==[0,5,2,'Easy']
  mode['name']='outage';search.fill('outage');p.get_by_role('button',name='Search',exact=True).click();p.get_by_text('Could not complete the recipe search.',exact=False).wait_for()
  assert not p.get_by_text('No recipes or references found',exact=False).is_visible()
  mode['name']='empty';search.fill('empty');p.get_by_role('button',name='Search',exact=True).click();p.get_by_text('No recipes or references found for',exact=False).wait_for()
  mode['name']='cancel';search.fill('cancel me');p.get_by_role('button',name='Search',exact=True).click();p.get_by_role('button',name='Cancel search').wait_for();search.fill('new input');p.get_by_role('button',name='Cancel search').wait_for(state='hidden')
  for r in pending:
   try:r.fulfill(status=200,json={'meals':[meal(99)]})
   except Exception:pass
  assert not p.get_by_role('heading',name='Synthetic provider 99').is_visible()
  assert all(urlparse(x).hostname in ('www.themealdb.com','images.unsplash.com') for x in removed),removed
  print('PASS mocked partial/outage/empty/explicit stale request cancel without provider traffic',flush=True);c.close()
  # Actual overlapping same-identity imports from two independently reviewed forms.
  c=b.new_context(viewport={'width':390,'height':844},service_workers='block');mode['name']='partial';c.route('**/*',intercept);p=c.new_page();q=c.new_page()
  for page,minutes in [(p,5),(q,9)]:
   page.goto(origin+'/explore');page.get_by_role('heading',name='Global Recipe Search').wait_for();mealdb_only(page)
   page.get_by_role('textbox',name='Search recipes or ingredients worldwide').fill('concurrent');page.get_by_role('button',name='Search',exact=True).click()
   card=page.get_by_role('heading',name='Synthetic provider 1').locator('xpath=../..');card.get_by_role('button',name='Review and import').click();form=card.get_by_role('form',name='Review recipe before import');form.get_by_label('Prep minutes').fill('0');form.get_by_label('Cook minutes').fill(str(minutes));form.get_by_label('Servings').fill('2');form.get_by_label('Difficulty').select_option('Easy')
  # Hold existing application write lock so both reviewed submissions overlap.
  p.evaluate("()=>{window.fixtureLocked=false;window.fixtureRelease=null;navigator.locks.request('dinerforged-kitchen-write-v1',async()=>{window.fixtureLocked=true;await new Promise(r=>window.fixtureRelease=r)});}");p.wait_for_function('()=>window.fixtureLocked')
  p.get_by_role('button',name='Save reviewed recipe').click();q.get_by_role('button',name='Save reviewed recipe').click();p.evaluate('()=>window.fixtureRelease()')
  p.wait_for_function("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')||'{}').state?.customRecipes?.some(r=>r.id==='mealdb-1')")
  stored=p.evaluate("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.filter(r=>r.id==='mealdb-1')");assert len(stored)==1;assert stored[0]['cookTimeMinutes'] in (5,9)
  winner=p if stored[0]['cookTimeMinutes']==5 else q;loser=q if winner==p else p
  winner.get_by_role('button',name='Imported to Cookbook').wait_for();loser.get_by_role('alert').filter(has_text='').first.wait_for()
  loserform=loser.get_by_role('form',name='Review recipe before import');assert loserform.is_visible();assert loserform.get_by_label('Cook minutes').input_value()==str(9 if winner==p else 5)
  assert loser.evaluate("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.filter(r=>r.id==='mealdb-1')")==stored
  print('PASS overlapping actual two-tab same-ID reviews, one durable exact winner, loser retained form and original values, no overwrite',flush=True);c.close()
  # Browser without lock authority: no provider import, explicit retained review
  # and local text aid. The ordinary existing manual editor is not disabled.
  c=b.new_context(viewport={'width':390,'height':844},service_workers='block',accept_downloads=True)
  c.add_init_script("Object.defineProperty(navigator,'locks',{configurable:true,value:undefined})")
  mode['name']='partial';c.route('**/*',intercept);p=c.new_page();p.goto(origin+'/explore');p.get_by_role('heading',name='Global Recipe Search').wait_for();mealdb_only(p)
  p.get_by_role('textbox',name='Search recipes or ingredients worldwide').fill('no locks');p.get_by_role('button',name='Search',exact=True).click()
  card=p.get_by_role('heading',name='Synthetic provider 1').locator('xpath=../..');card.get_by_role('button',name='Review and import').click()
  form=card.get_by_role('form',name='Review recipe before import');form.get_by_text('Safe cookbook import is unavailable',exact=False).wait_for()
  assert form.get_by_role('button',name='Save reviewed recipe').is_disabled()
  form.get_by_label('Prep minutes').fill('0');form.get_by_label('Cook minutes').fill('5')
  with p.expect_download() as event:form.get_by_role('button',name='Download review text').click()
  text=event.value.path().read_text();assert 'Prep minutes: 0' in text and 'Servings: Not specified' in text and 'Pour water.' in text
  assert not p.evaluate("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')||'{}').state?.customRecipes?.some(r=>r.id==='mealdb-1')")
  form.get_by_role('button',name='Close review').click();card.get_by_role('button',name='Review and import').click();assert form.get_by_label('Cook minutes').input_value()=='5'
  p.goto(origin+'/');p.get_by_role('button',name='Create Custom Recipe').click();assert p.get_by_role('dialog',name='Create Custom Recipe').is_visible()
  assert p.get_by_role('button',name='Save Recipe').is_enabled()
  print('PASS no Web Locks: provider save unavailable, review retained and local text downloaded, manual editor remains enabled',flush=True);c.close()
  # A large purely synthetic local collection. All search/filter/CRUD actions
  # operate on the entire store, but only 36 expensive card components mount.
  c=b.new_context(viewport={'width':662,'height':900},service_workers='block');c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
  state={'state':{'customRecipes':[recipe(i) for i in range(2500)],'savedRecipeIds':[f'synthetic-{i}' for i in range(2500)],'deletedRecipeIds':[]},'version':5}
  c.add_init_script("(()=>{if(!localStorage.getItem("+json.dumps(key)+"))localStorage.setItem("+json.dumps(key)+","+json.dumps(json.dumps(state))+")})()")
  p=c.new_page();p.on('dialog',lambda d:d.accept());p.goto(origin+'/');p.get_by_role('heading',name='Browse the archive').wait_for()
  assert p.locator('.df-recipe-card').count()==36
  assert p.get_by_text('2522 recipes',exact=True).is_visible()
  p.get_by_role('button',name='Next recipe page').click();p.get_by_text('Page 2 of',exact=False).wait_for();assert p.locator('.df-recipe-card').count()==36
  assert p.get_by_role('heading',name='Browse the archive').evaluate('e=>document.activeElement===e')
  p.set_viewport_size({'width':320,'height':560});assert p.get_by_text('Page 2 of',exact=False).is_visible();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  q=p.get_by_role('searchbox',name='Search recipes or ingredients');q.fill('Synthetic recipe 2499');p.get_by_role('heading',name='Synthetic recipe 2499',exact=True).wait_for();assert p.locator('.df-recipe-card').count()==1
  p.get_by_role('button',name='Edit Recipe: Synthetic recipe 2499').click();d=p.get_by_role('dialog',name='Edit / Inspect Recipe');d.get_by_label('Recipe Title').fill('Synthetic renamed final');d.get_by_role('button',name='Save Recipe').click();d.wait_for(state='hidden')
  q.fill('Synthetic renamed final');p.get_by_role('heading',name='Synthetic renamed final',exact=True).wait_for();assert p.locator('.df-recipe-card').count()==1
  p.get_by_role('button',name='Bookmark Recipe: Synthetic renamed final').click();p.wait_for_function("()=>!JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.savedRecipeIds.includes('synthetic-2499')")
  p.get_by_role('button',name='Delete Recipe: Synthetic renamed final').click();p.wait_for_function("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.length===2499")
  raw=p.evaluate("()=>JSON.parse(localStorage.getItem('dinerforged-v2-storage')).state.customRecipes.map(x=>x.id)");assert raw==[f'synthetic-{i}' for i in range(2499)]
  p.goto(origin+'/favorites');p.get_by_role('heading',name='Favorite Recipes').wait_for();assert p.locator('.df-recipe-card').count()==36
  p.get_by_placeholder('Search favorites...').fill('Synthetic recipe 2498');p.get_by_role('heading',name='Synthetic recipe 2498',exact=True).wait_for();assert p.locator('.df-recipe-card').count()==1
  p.get_by_placeholder('Search favorites...').fill('no match synthetic');p.get_by_text('No matching favorite recipes',exact=True).wait_for()
  print('PASS 2500 synthetic collection max36 mounted, full search/paging focus/resize, edit/delete/bookmark and favorite search exact; no unrelated records lost',flush=True);c.close()
 finally:b.close();host.shutdown()
