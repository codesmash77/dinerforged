import assert from 'node:assert/strict';
import test from 'node:test';
import {makeCloudSnapshot,readCloudSnapshot,replaceCloudWorkspace} from '../src/utils/cloudBackup.ts';

const recipe = {
  id:'custom-1',title:'Test Soup',cuisine:'Test',originStory:'',culturalContext:'',funFact:'',
  prepTimeMinutes:5,cookTimeMinutes:10,baseServings:2,difficulty:'Easy',
  ingredients:[{id:'i-1',name:'Water',unit:'ml',amount:300,category:'Beverages'}],
  instructions:[{id:'s-1',stepNumber:1,text:'Heat the water.'}],tags:['Test'],isCustom:true
};
const initial = () => ({
  customRecipes:[recipe],deletedRecipeIds:['removed'],savedRecipeIds:['custom-1'],
  weeklyPlan:{mon:{dinner:recipe},tue:{},wed:{},thu:{},fri:{},sat:{},sun:{}},
  checkedShoppingItems:{water:true},customTechniques:[],customUtensils:[],
});
test('exports a detached, complete workspace without preferences, tokens or methods',()=>{
  const src={...initial(),darkMode:true,accessToken:'fake',toggleDarkMode(){}};
  const snapshot=makeCloudSnapshot(src);
  assert.deepEqual(readCloudSnapshot(snapshot),initial());
  assert.equal(snapshot.workspace.darkMode,undefined);
  assert.equal(snapshot.workspace.accessToken,undefined);
  snapshot.workspace.savedRecipeIds.push('changed');
  assert.deepEqual(src.savedRecipeIds,['custom-1']);
});
test('refuses all-null legacy and malformed versioned data before confirmation',async()=>{
  const legacy={recipes:null,mealPlanner:null,favorites:null,techniques:null};
  const invalid=makeCloudSnapshot(initial());invalid.workspace.weeklyPlan.mon.dinner.ingredients[0].amount='invalid';
  for(const doc of [legacy,invalid,{...makeCloudSnapshot(initial()),version:2}]){
    await assert.rejects(()=>replaceCloudWorkspace(doc,
      ()=>assert.fail('invalid data must not prompt'),
      ()=>assert.fail('invalid data must not persist')));
  }
});
test('allows cancel without mutation and delegates one complete confirmed restore',async()=>{
  const snapshot=makeCloudSnapshot(initial());
  let calls=0;
  assert.equal(await replaceCloudWorkspace(snapshot,()=>false,()=>{calls++;}),false);
  assert.equal(calls,0);
  let updated={darkMode:true};
  assert.equal(await replaceCloudWorkspace(snapshot,()=>true,workspace=>{calls++;updated={...updated,...workspace};}),true);
  assert.equal(calls,1);
  assert.deepEqual(updated,{darkMode:true,...initial()});
});
test('does not report successful restore when persistence fails',async()=>{
  const snapshot=makeCloudSnapshot(initial());
  await assert.rejects(()=>replaceCloudWorkspace(snapshot,()=>true,()=>{throw new Error('Quota exceeded');}),/Quota exceeded/);
});

test('manual grocery backups validate unique IDs and leave missing legacy data absent', () => {
  const basic = makeCloudSnapshot({
    customRecipes:[], deletedRecipeIds:[], savedRecipeIds:[], weeklyPlan:{mon:{},tue:{},wed:{},thu:{},fri:{},sat:{},sun:{}}, checkedShoppingItems:{}, customTechniques:[], customUtensils:[],
  });
  assert.equal(Object.hasOwn(readCloudSnapshot(basic),'customShoppingItems'),false);
  const item={id:'custom-fixture',name:'Fresh pears',category:'Produce',amount:'2',unit:'pieces'};
  assert.deepEqual(makeCloudSnapshot({...basic.workspace,customShoppingItems:[item]}).workspace.customShoppingItems,[item]);
  assert.throws(()=>readCloudSnapshot({...basic,workspace:{...basic.workspace,customShoppingItems:[item,item]}}),/invalid workspace/);
  assert.throws(()=>readCloudSnapshot({...basic,workspace:{...basic.workspace,customShoppingItems:[{...item,amount:7}]}}),/invalid workspace/);
});
