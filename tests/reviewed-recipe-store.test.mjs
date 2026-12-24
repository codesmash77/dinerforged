import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {fileURLToPath} from 'node:url';
test('actual persisted Zustand add-if-absent is synchronous, respects guard, and never upserts a reviewed recipe',async()=>{
 const key='dinerforged-v2-storage',values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const prior={window:globalThis.window,localStorage:globalThis.localStorage,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator')};
 globalThis.localStorage=storage;globalThis.window={localStorage:storage,addEventListener(){}};
 let queue=Promise.resolve();Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request(_name,fn){const p=queue.then(fn);queue=p.catch(()=>{});return p;}}}});
 try{
  const built=await build({stdin:{contents:"export {useAppStore} from './src/store/useAppStore';export {flushKitchen} from './src/utils/kitchenWriteGuard';",resolveDir:fileURLToPath(new URL('..',import.meta.url))},bundle:true,write:false,format:'esm',platform:'node',define:{__DINER_BUILD__:'"aaaaaaaaaaaaaaaa"','process.env.NODE_ENV':'"production"'}});
  const {useAppStore,flushKitchen}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));const store=useAppStore;
  const recipe={id:'mealdb-1',title:'Reviewed',ingredients:[]};const other={...recipe,title:'Replacement'};
  assert.equal(store.getState().importCustomRecipeIfAbsent(recipe),'added');
  assert.equal(store.getState().importCustomRecipeIfAbsent(other),'exists');
  assert.equal(await flushKitchen(),true);assert.deepEqual(JSON.parse(values.get(key)).state.customRecipes,[recipe]);
  const previousRaw=values.get(key);Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}});assert.equal(store.getState().importCustomRecipeIfAbsent({...recipe,id:'mealdb-unlocked'}),'blocked');assert.equal(values.get(key),previousRaw);
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request(_name,fn){return fn()}}}});const newer={state:{customRecipes:[{id:'external',title:'Newer local state'}]},version:5};values.set(key,JSON.stringify(newer));
  assert.equal(store.getState().importCustomRecipeIfAbsent({...recipe,id:'mealdb-2'}),'blocked');assert.deepEqual(JSON.parse(values.get(key)),newer);
 }finally{if(prior.window===undefined)delete globalThis.window;else globalThis.window=prior.window;if(prior.localStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=prior.localStorage;if(prior.navigator)Object.defineProperty(globalThis,'navigator',prior.navigator);else delete globalThis.navigator;}
});
