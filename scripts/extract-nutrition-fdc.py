"""Extract a small, explicit USDA FoodData Central SR Legacy reference set.
Usage: python scripts/extract-nutrition-fdc.py /path/to/official.zip
Source: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
Do not infer nutrition for unspecified foods or volume units without a USDA portion.
"""
import csv,io,zipfile,json,sys,hashlib,pathlib
# Conservative aliases: plain fresh produce is interpreted as raw; preparations
# with a different composition (canned, cooked, flavored) require their own record.
ALIAS={
167746:['lemon','lemons','lemon without peel'],168155:['lime','limes'],168409:['cucumber','cucumbers','raw cucumber'],168462:['spinach','raw spinach'],
169230:['garlic','raw garlic','garlic cloves','garlic clove'],169251:['white mushrooms','white mushroom','raw white mushrooms'],
169640:['honey'],169655:['granulated sugar','white sugar'],170000:['onion','onions','raw onion'],
170026:['potato','potatoes','raw potato','raw potatoes'],170379:['broccoli','raw broccoli'],170393:['carrot','carrots','raw carrot'],
170457:['tomato','tomatoes','raw tomato','raw tomatoes'],171287:['egg','eggs','raw egg','raw eggs','whole raw egg'],171413:['olive oil'],
171688:['apple','apples','raw apple','apple with skin'],171705:['avocado','avocados','raw avocado'],173430:['unsalted butter'],173468:['table salt','salt'],173944:['banana','bananas','raw banana'],
168249:['raw lean pork tenderloin','raw pork tenderloin'],168927:['dry unenriched pasta'],168928:['cooked unenriched pasta without salt'],
168936:['all-purpose enriched unbleached flour','unbleached enriched all-purpose flour'],169761:['unenriched white all-purpose flour'],
169736:['dry enriched pasta'],169737:['cooked enriched pasta without salt'],169756:['raw white long-grain rice','dry white long-grain rice'],
169757:['cooked white long-grain rice without salt'],170108:['red bell pepper','red bell peppers','raw red bell pepper'],
170848:['parmesan','parmesan cheese'],170859:['heavy whipping cream','heavy cream'],170872:['1% milk','1% lowfat milk'],
171077:['raw skinless boneless chicken breast','raw boneless skinless chicken breast'],171098:['raw turkey breast meat'],
171265:['whole milk','3.25% milk'],171284:['plain whole milk yogurt','plain whole milk yoghurt'],
172336:['canola oil'],172420:['raw lentils','dry lentils'],172421:['cooked lentils without salt'],
172475:['raw firm tofu with calcium sulfate'],172476:['raw regular tofu with calcium sulfate'],173414:['cheddar','cheddar cheese'],
173647:['drinking water','water'],173734:['dry black beans','raw black beans'],173735:['cooked black beans without salt'],
173904:['dry rolled oats','dry oats'],173905:['cooked oatmeal without salt'],174030:['raw 90% lean ground beef','90% lean raw ground beef'],
174210:['raw shrimp'],175167:['raw farmed atlantic salmon'],
}
NUTRIENTS={'1008':'calories','1003':'protein','1005':'carbs','1004':'fat'}
PORTION={'teaspoon':'tsp','tsp':'tsp','tablespoon':'tbsp','tbsp':'tbsp','cup':'cup','fl oz':'fl oz','clove':'clove','dash':'dash','pinch':'pinch'}
archive=pathlib.Path(sys.argv[1]);z=zipfile.ZipFile(archive)
def rows(name):
 return csv.DictReader(io.TextIOWrapper(z.open(next(n for n in z.namelist() if n.endswith('/'+name))),encoding='utf-8'))
data={int(r['fdc_id']):{'id':int(r['fdc_id']),'description':r['description'],'aliases':ALIAS[int(r['fdc_id'])],'per100':{},'portions':{}} for r in rows('food.csv') if int(r['fdc_id']) in ALIAS}
assert len(data)==len(ALIAS)
for r in rows('food_nutrient.csv'):
 id=int(r['fdc_id']);key=NUTRIENTS.get(r['nutrient_id'])
 if id in data and key and r['amount']!='':
  value=float(r['amount']);assert key not in data[id]['per100'] or data[id]['per100'][key]==value
  data[id]['per100'][key]=value
for r in rows('food_portion.csv'):
 id=int(r['fdc_id']);key=PORTION.get(r['modifier'].strip().lower())
 if id in data and key and r['amount']=='1' and r['gram_weight']:
  value=float(r['gram_weight']);old=data[id]['portions'].get(key)
  if key in data[id]['portions'] and old!=value:data[id]['portions'][key]=None
  else:data[id]['portions'][key]=value
for item in data.values():
 assert set(item['per100'])==set(NUTRIENTS.values()),item
 item['portions']={k:v for k,v in item['portions'].items() if v is not None}
output={'source':'USDA FoodData Central, Standard Reference Legacy (April 2018)','archiveSha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'url':'https://fdc.nal.usda.gov/download-datasets/','foods':list(data.values())}
pathlib.Path('src/data/nutritionFdc.json').write_text(json.dumps(output,separators=(',',':'))+'\n')
print(len(data),'verified reference foods')
