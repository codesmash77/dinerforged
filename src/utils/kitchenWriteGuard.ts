/** One shared write generation and serialized compare-and-save kitchen snapshot.
 * Old live tabs keep their timer and view, but cannot overwrite newer data.
 * No storage or user records are removed by an update.
 */
const BUILD=__DINER_BUILD__, EPOCH='dinerforged-write-generation-v1', KEY='dinerforged-v2-storage';
const valid=/^[a-f0-9]{16}$/;
let lastRaw:string|null|undefined, pending=Promise.resolve(), queued=0, conflict='', backupRequested=false, dirtyConflict=false, restoring=false;
const events=new Set<()=>void>();
function report(message:string,dirty=false){dirtyConflict ||= dirty;if(conflict===message)return;conflict=message;backupRequested=false;events.forEach(fn=>fn());}
type Epoch={phase:'active'|'pending',build:string,previous?:string};
function decode(raw:string|null):Epoch|null{
 if(!raw)return null;
 try{const x=JSON.parse(raw);if(valid.test(x?.build??'')&&['active','pending'].includes(x?.phase)&&(x.phase==='active'||valid.test(x.previous??'')))return x;}catch{/* malformed is not trusted */}
 // Accept a prior one-value preference only if well-formed.
 return valid.test(raw)?{phase:'active',build:raw}:null;
}
function epoch(){return decode(localStorage.getItem(EPOCH));}
function setEpoch(value:Epoch){localStorage.setItem(EPOCH,JSON.stringify(value));}
const GENERATION_NOTICE='A verified update is preparing in another tab. Your kitchen timer and current page stay open, but saved kitchen edits are blocked until you reload safely.';
async function lock<T>(fn:()=>T|Promise<T>):Promise<T>{
  if(navigator.locks)return await navigator.locks.request('dinerforged-kitchen-write-v1',async()=>await fn()) as T;
  return await fn();
}
function checkGeneration(){try{const current=epoch(),raw=localStorage.getItem(EPOCH);return !raw||Boolean(current?.phase==='active'&&current.build===BUILD);}catch{return false;}}
export const canForceKitchen=()=>Boolean(navigator.locks&&(()=>{try{return localStorage.getItem(KEY)!==undefined}catch{return false}})());
export function canEditKitchen(){
  if(conflict||restoring)return false;
  if(!checkGeneration()){report(GENERATION_NOTICE);return false;}
  try{if(!queued&&lastRaw!==undefined&&localStorage.getItem(KEY)!==lastRaw){report('Another DinerForged tab saved a newer kitchen. Your saved data is protected; reload this tab after saving any open draft.');return false;}}catch{report('Kitchen storage is not available. Your saved data cannot be updated safely.');return false}
  return true;
}
function enqueue(name:string,value:string|null){
  queued++;
  const perform=()=>lock(()=>{
    if(conflict||!checkGeneration()){report('This older tab cannot overwrite newer kitchen data. Your current view and timer remain open. Download a backup if you made unsaved changes.',true);return;}
    try{
      const actual=localStorage.getItem(name);
      if(lastRaw!==undefined&&actual!==lastRaw){report('A different tab saved newer kitchen data. This tab’s newest changes were not saved. Download a backup before reloading.',true);return;}
      if(value===null)localStorage.removeItem(name);else localStorage.setItem(name,value);
      lastRaw=value;
    }catch{report('The kitchen could not be saved on this device. Download a backup before leaving this tab.',true);}
  });
  pending=pending.then(perform,perform).then(()=>{queued--;},()=>{queued--;report('Kitchen storage could not be locked. Your changes may be unsaved; download a backup.',true);});
  return pending;
}
export const kitchenStorage={
 getItem(name:string){try{const value=localStorage.getItem(name);lastRaw=value;return value;}catch{return null;}},
 setItem(name:string,value:string){return enqueue(name,value);},
 removeItem(name:string){return enqueue(name,null);},
};
export const flushKitchen=async()=>{await pending;return !conflict&&checkGeneration();};
/** A restore must report actual persisted success. Normal UI writes use the
 * background queue and banner; confirmed replacement must fail explicitly.
 * Do not read through kitchenStorage.getItem before comparing its baseline. */
export async function restoreKitchenSnapshot(value:string, hydrate:()=>Promise<void>):Promise<void>{
  const cannotRestore=()=>new Error('Local storage has a newer or unavailable kitchen. No backup was restored. Reload after preserving open work.');
  if(!canEditKitchen()||!await flushKitchen())throw cannotRestore();
  await lock(async()=>{
    if(restoring||conflict||queued||!checkGeneration())throw cannotRestore();
    let previous:string|null;
    try{previous=localStorage.getItem(KEY);}catch{throw new Error('Local storage is unavailable. No workspace data was changed.');}
    if(lastRaw===undefined||previous!==lastRaw){report('Another DinerForged tab saved a newer kitchen. Your saved data is protected; reload this tab after saving any open draft.');throw cannotRestore();}
    restoring=true;
    let committed=false;
    try{
      try{localStorage.setItem(KEY,value);}catch{throw new Error('Local storage could not save this backup. No workspace data was changed.');}
      committed=true;
      if(localStorage.getItem(KEY)!==value)throw new Error('Local storage did not confirm the restored backup.');
      lastRaw=value;
      await hydrate();
      if(localStorage.getItem(KEY)!==value||!checkGeneration())throw new Error('The restored kitchen changed before verification. Reload to inspect the current saved kitchen.');
    }catch(error){
      // A failed hydrate may only roll back our own exact write, never a
      // different tab's later snapshot or an updated generation.
      if(committed){
        try{
          if(!conflict&&checkGeneration()&&localStorage.getItem(KEY)===value){
            if(previous===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,previous);
            lastRaw=previous;
            // The old snapshot remains persisted; if hydration had changed the
            // open view, a reload restores it without a second blind write.
            throw new Error('Could not reload the backup. The original saved kitchen was restored; reload this tab.');
          }
        }catch(rollbackError){
          if(rollbackError instanceof Error&&rollbackError.message.startsWith('Could not reload the backup.'))throw rollbackError;
        }
        throw new Error('Could not verify or roll back the restored kitchen safely. Reload to inspect the current saved kitchen.');
      }
      throw error;
    }finally{restoring=false;}
  });
}

export const kitchenConflict=()=>conflict;
export const subscribeKitchenConflict=(fn:()=>void)=>{events.add(fn);return ()=>{events.delete(fn);}};
export const kitchenBackupRequested=()=>backupRequested;
export const kitchenDirtyConflict=()=>dirtyConflict;
export function markKitchenBackup(){backupRequested=true;events.forEach(fn=>fn());}
export async function adoptVerifiedKitchenBuild(build:string){
 if(build!==BUILD||!valid.test(build))return false;
 try{return await lock(()=>{
   const current=epoch();
   // A racing old app startup must never lift a pending force reservation.
   if(current?.phase==='pending'&&current.previous===BUILD&&current.build!==BUILD)return false;
   setEpoch({phase:'active',build:BUILD});return true;
 });}catch{return false}
}
export async function reserveKitchenGeneration(target:string){
 if(!valid.test(target)||target===BUILD||!canForceKitchen()||!await flushKitchen())return false;
 try{return await lock(()=>{if(!checkGeneration())return false;setEpoch({phase:'pending',build:target,previous:BUILD});const e=epoch();return e?.phase==='pending'&&e.build===target;});}catch{return false}
}
export async function cancelKitchenGeneration(target:string,active:string|null){
 if(active!==BUILD)return false;
 try{return await lock(()=>{const e=epoch();if(e?.phase==='pending'&&e.build===target&&e.previous===BUILD){setEpoch({phase:'active',build:BUILD});return true;}return false;});}catch{return false}
}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{
 if(event.key===EPOCH&&event.newValue){
  const e=decode(event.newValue);
  if(e?.phase==='active'&&e.build===BUILD){
   // A verified failed reservation may be rolled back only to this build.
   if(conflict===GENERATION_NOTICE&&!dirtyConflict&&!queued&&localStorage.getItem(KEY)===lastRaw){conflict='';events.forEach(fn=>fn());}
  }else report(GENERATION_NOTICE);
 }
 if(event.key===KEY&&lastRaw!==undefined&&event.newValue!==lastRaw)report('Another DinerForged tab saved newer kitchen data. Reload this tab after saving any open draft; your older view cannot overwrite the newer kitchen.');
});
