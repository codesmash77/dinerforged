import { test } from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(path){const src=await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm'});return import('data:text/javascript,'+encodeURIComponent(src.outputFiles[0].text));}
const {isPantryInventory,pantryNames,pantryExpired}=await load('src/utils/pantryInventory.ts');
const {prepKey,readCookingPrep,saveCookingPrep}=await load('src/utils/cookingPrep.ts');
const {makeCloudSnapshot,readCloudSnapshot}=await load('src/utils/cloudBackup.ts');
const item={id:'pantry-fixture',name:'Tomato',amount:'2',unit:'pcs',expiresOn:'2026-12-23'};
test('pantry excludes past dates, rejects invalid calendar date and duplicates',()=>{
 assert.equal(isPantryInventory([item]),true);
 assert.equal(isPantryInventory([item,item]),false);
 assert.equal(isPantryInventory([{...item,expiresOn:'2026-02-30'}]),false);
 assert.equal(pantryExpired(item,'2026-12-23'),false);
 assert.equal(pantryExpired(item,'2026-12-24'),true);
 assert.deepEqual(pantryNames([item,{...item,id:'pantry-other',name:'Garlic',expiresOn:''}],'2026-12-24'),['Garlic']);
});
test('checklist persists exact recipe/servings and bounded session data',()=>{
 const map=new Map(); const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const ing={id:'a',name:'Tomato',amount:1,unit:'pcs'};
 const key=prepKey('recipe',1,[ing]);
 assert.equal(saveCookingPrep(storage,key,['a']),true);
 assert.deepEqual(readCookingPrep(storage,key,['a','b']),['a']);
 assert.deepEqual(readCookingPrep(storage,prepKey('recipe',2,[ing]),['a']),[]);
 assert.deepEqual(readCookingPrep(storage,prepKey('recipe',1,[{...ing,amount:2}]),['a']),[]);
 saveCookingPrep(storage,key,[]);
 assert.deepEqual(readCookingPrep(storage,key,['a']),[]);
});
test('pantry backups preserve field explicitly; legacy missing field remains omitted',()=>{
 const workspace={customRecipes:[],deletedRecipeIds:[],savedRecipeIds:[],weeklyPlan:{mon:{},tue:{},wed:{},thu:{},fri:{},sat:{},sun:{}},checkedShoppingItems:{},customTechniques:[],customUtensils:[]};
 assert.deepEqual(readCloudSnapshot(makeCloudSnapshot({...workspace,pantryItems:[item]})).pantryItems,[item]);
 assert.equal(Object.hasOwn(readCloudSnapshot(makeCloudSnapshot(workspace)),'pantryItems'),false);
 assert.throws(()=>readCloudSnapshot(makeCloudSnapshot({...workspace,pantryItems:[{...item,expiresOn:'invalid'}]})));
});
const {readTimerSession,saveTimerSession}=await load('src/utils/kitchenTimer.ts');
test('named kitchen timer resumes from deadline, expired does not replay',()=>{
 const map=new Map();const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveTimerSession(storage,{label:'Roast',initial:300,left:300,deadline:300000,engaged:true});
 assert.deepEqual(readTimerSession(storage,120000),{label:'Roast',initial:300,left:180,deadline:300000,engaged:true});
 assert.deepEqual(readTimerSession(storage,301000),{label:'Roast',initial:300,left:0,deadline:null,engaged:false});
 saveTimerSession(storage,{label:'Roast',initial:300,left:40,deadline:null,engaged:true});
 assert.equal(readTimerSession(storage,900000).left,40);
});
