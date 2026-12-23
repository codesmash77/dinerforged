import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync(new URL('../src/utils/kitchenWriteGuard.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const OLD='aaaaaaaaaaaaaaaa',NEW='bbbbbbbbbbbbbbbb',KEY='dinerforged-v2-storage',EPOCH='dinerforged-write-generation-v1';
function fixture(){
 const values=new Map();let queue=Promise.resolve();
 const locks={request(_name,fn){const p=queue.then(fn);queue=p.catch(()=>{});return p}};
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 function tab(build){
  const exports={},listeners=new Map();
  vm.runInNewContext(source,{exports,__DINER_BUILD__:build,localStorage:storage,navigator:{locks},window:{addEventListener:(name,fn)=>listeners.set(name,fn)},console,Promise});
  return {api:exports,listeners};
 }
 return {values,tab,storage};
}
test('concurrent kitchen snapshots serialize under Web Locks and stale save cannot overwrite newer data',async()=>{
 const f=fixture(),a=f.tab(OLD).api,b=f.tab(OLD).api;
 await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);b.kitchenStorage.getItem(KEY);
 const p=a.kitchenStorage.setItem(KEY,'first recipe'),q=b.kitchenStorage.setItem(KEY,'stale second recipe');await Promise.all([p,q]);
 assert.equal(f.values.get(KEY),'first recipe');assert.equal(b.kitchenDirtyConflict(),true);assert.match(b.kitchenConflict(),/newer kitchen data/);assert.equal(b.canEditKitchen(),false);assert.equal(await b.flushKitchen(),false);
});
test('pending reservation survives racing old startup; only verified new build adopts, old writes blocked',async()=>{
 const f=fixture(),a=f.tab(OLD).api,b=f.tab(OLD).api,n=f.tab(NEW).api;
 await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);await a.kitchenStorage.setItem(KEY,'original');
 b.kitchenStorage.getItem(KEY);assert.equal(await a.reserveKitchenGeneration(NEW),true);assert.equal(await b.adoptVerifiedKitchenBuild(OLD),false);
 assert.equal(JSON.parse(f.values.get(EPOCH)).phase,'pending');assert.equal(JSON.parse(f.values.get(EPOCH)).build,NEW);
 assert.equal(b.canEditKitchen(),false);n.kitchenStorage.getItem(KEY);assert.equal(await n.adoptVerifiedKitchenBuild(NEW),true);await n.kitchenStorage.setItem(KEY,'new recipe');
 await b.kitchenStorage.setItem(KEY,'obsolete snapshot');assert.equal(f.values.get(KEY),'new recipe');
});
test('rejected reservation can roll back only when exact old active controller is proved',async()=>{
 const f=fixture(),a=f.tab(OLD).api;await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);
 assert.equal(await a.reserveKitchenGeneration(NEW),true);assert.equal(await a.cancelKitchenGeneration(NEW,null),false);assert.equal(JSON.parse(f.values.get(EPOCH)).phase,'pending');
 assert.equal(await a.cancelKitchenGeneration(NEW,OLD),true);assert.equal(JSON.parse(f.values.get(EPOCH)).build,OLD);assert.equal(a.canEditKitchen(),true);
});

test('confirmed backup rejects quota errors without hydration or lost prior state',async()=>{
 const f=fixture(),a=f.tab(OLD).api;await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);await a.kitchenStorage.setItem(KEY,'original');
 const raw=f.storage.setItem;f.storage.setItem=(k,v)=>{if(k===KEY)throw Error('QuotaExceededError');raw(k,v)};
 await assert.rejects(()=>a.restoreKitchenSnapshot('restore',()=>assert.fail('must not hydrate')),/could not save this backup/);
 assert.equal(f.values.get(KEY),'original');
});
test('confirmed backup stale baseline rejects race even before storage event fires',async()=>{
 const f=fixture(),a=f.tab(OLD).api,b=f.tab(OLD).api;await a.adoptVerifiedKitchenBuild(OLD);
 a.kitchenStorage.getItem(KEY);b.kitchenStorage.getItem(KEY);await a.kitchenStorage.setItem(KEY,'newer');
 await assert.rejects(()=>b.restoreKitchenSnapshot('older-restored',()=>assert.fail('must not hydrate')),/newer or unavailable/);
 assert.equal(f.values.get(KEY),'newer');
});
test('confirmed backup persists exact bytes before hydration and rolls back only own write on hydrate failure',async()=>{
 const f=fixture(),a=f.tab(OLD).api;await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);await a.kitchenStorage.setItem(KEY,'original');
 await a.restoreKitchenSnapshot('restored',async()=>{assert.equal(f.values.get(KEY),'restored');assert.equal(a.kitchenStorage.getItem(KEY),'restored');assert.equal(a.canEditKitchen(),false)});
 assert.equal(a.canEditKitchen(),true);
 await assert.rejects(()=>a.restoreKitchenSnapshot('bad',async()=>{throw Error('hydrate failure')}),/original saved kitchen was restored/);
 assert.equal(f.values.get(KEY),'restored');
});
test('failed restore never rolls back another writer or newer generation',async()=>{
 const f=fixture(),a=f.tab(OLD).api;await a.adoptVerifiedKitchenBuild(OLD);a.kitchenStorage.getItem(KEY);await a.kitchenStorage.setItem(KEY,'original');
 await assert.rejects(()=>a.restoreKitchenSnapshot('restored',async()=>{f.values.set(KEY,'independent-newer');throw Error('hydrate failure')}),/Could not verify or roll back/);
 assert.equal(f.values.get(KEY),'independent-newer');
});
