import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useTimerStore } from '../../store/useTimerStore';
import { askWorker, activeKitchenBuild } from '../../utils/pwaRegister';
import { canForceKitchen, reserveKitchenGeneration, cancelKitchenGeneration, flushKitchen, kitchenDirtyConflict, kitchenBackupRequested } from '../../utils/kitchenWriteGuard';
import './diner-update.css';

const BUILD=__DINER_BUILD__, buildPattern=/^[a-f0-9]{16}$/;
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
type Candidate={worker:ServiceWorker,build:string};
function reloadBlocker():string|null{
  if(document.querySelector('[data-diner-timer-busy="true"]')||useTimerStore.getState().timers.some(t=>t.remainingSeconds>0))
    return 'Finish or reset your kitchen timers and close the timer panel before reloading.';
  if(document.querySelector('dialog[open]:not([data-diner-force-dialog]), [data-diner-update-blocker]'))
    return 'Save your recipe draft or close the open dialog before reloading.';
  if(location.pathname!=='/')return 'Save your work and return to the Recipes library before reloading.';
  if(!useAppStore.persist.hasHydrated())return 'Wait until the local kitchen data finishes loading before reloading.';
  if(kitchenDirtyConflict()&&!kitchenBackupRequested())return 'Download this tab’s kitchen backup before reloading; an unsaved conflict was detected.';
  return null;
}
const reason=(code:string)=>code==='capacity'?'The safe limit of retained kitchen versions has been reached. Save work and finish timers, then close all DinerForged windows once to reset the retained shells.':code==='cohort-retained'?'A previous force update retains an older kitchen. Close every DinerForged window once after saving and finishing timers, then reopen.':code==='legacy'?'This is an older offline cache. Finish your work and close every DinerForged window once to install the compatible updater.':code==='windows'?'The current window could not be identified safely. Open the Recipes library and check again.':'Safe force update could not be verified. Finish your work and close all DinerForged windows once to activate naturally.';

export function DinerUpdatePanel(){
 const [status,setStatus]=useState('Check for a new published version.');
 const [latest,setLatest]=useState<string|null>(null),[waiting,setWaiting]=useState(false),[busy,setBusy]=useState(false),[active,setActive]=useState(false);
 const [forceReady,setForceReady]=useState(false),[locked,setLocked]=useState(false),[lockText,setLockText]=useState(''),[lockReady,setLockReady]=useState(false);
 const busyRef=useRef(false),candidate=useRef<Candidate|null>(null),forceTarget=useRef<string|null>(null),dialog=useRef<HTMLDialogElement>(null),prepared=useRef(false);
 const supported=typeof navigator!=='undefined'&&'serviceWorker' in navigator&&import.meta.env.PROD;
 const start=()=>{if(busyRef.current)return false;busyRef.current=true;setBusy(true);return true;};
 const stop=()=>{busyRef.current=false;setBusy(false);};
 async function assess(reg:ServiceWorkerRegistration,target:string){
   setForceReady(false);candidate.current=null;setWaiting(!!reg.waiting);
   if(!reg.waiting)return;
   const worker=reg.waiting;
   const reply=await askWorker(worker,{type:'dinerforged-update-preflight',activeBuild:BUILD},18000);
   if(worker!==reg.waiting)return;
   if(reply?.build!==target){setStatus('A verified update is waiting. Save drafts, finish timers and close all DinerForged windows once to activate.');return;}
   if(!reply.canInstall){setStatus(reason(reply.reason));return;}
   if(!canForceKitchen()){setStatus('This browser cannot coordinate shared kitchen writes for Force update. Use normal close-and-reopen activation.');return;}
   candidate.current={worker,build:target};setForceReady(true);setStatus('Verified update ready. Force update only this window, or use normal installation. Other windows keep their timers and current views.');
 }
 async function prove(target:string){
  const registration=await navigator.serviceWorker.getRegistration('/');
  // Do not keep messaging the old active worker while skipWaiting is pending.
  if(!registration||registration.waiting||registration.installing||registration.active?.state!=='activated')return false;
  const value=await activeKitchenBuild(registration);
  if(value!==target)return false;
  setActive(true);setWaiting(false);setForceReady(false);candidate.current=null;
  setStatus('Verified newer kitchen is active. Reload this window after finishing timers and saving drafts.');
  if(forceTarget.current===target){setLockReady(true);setLockText('Verified update is active. Reload only this window. Other kitchens keep their current tabs and timers.');}
  return true;
 }
 useEffect(()=>{
  if(!supported)return;
  const inspect=async()=>{try{const r=await navigator.serviceWorker.getRegistration('/');if(r?.waiting){setWaiting(true);if(!busyRef.current)setStatus('An update is downloaded. Check for updates to verify whether Force update is available.');}else{const value=await activeKitchenBuild(r);if(value&&value!==BUILD){setActive(true);setWaiting(false);setStatus('A newer verified kitchen is active. Finish timers and save drafts before reloading this tab.');if(forceTarget.current===value){setLockReady(true);setLockText('Verified update active. Reload only this window.');}}}}catch{/* explicit check will surface */}};
  const changed=()=>{void inspect();const worker=navigator.serviceWorker.controller;worker?.addEventListener('statechange',()=>void inspect(),{once:true});};
  void inspect();navigator.serviceWorker.addEventListener('controllerchange',changed);
  return()=>navigator.serviceWorker.removeEventListener('controllerchange',changed);
 },[supported]);
 useEffect(()=>{if(locked&&!dialog.current?.open)dialog.current?.showModal();if(!locked&&dialog.current?.open)dialog.current.close();},[locked]);
 async function check(){
  if(!start())return;setLatest(null);setForceReady(false);candidate.current=null;setStatus('Checking…');
  try{
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),16000);
   let response:Response;try{response=await fetch('/version.json',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:abort.signal});}finally{clearTimeout(timer);}
   if(!response.ok)throw Error();const data:unknown=await response.json();
   if(!data||typeof data!=='object'||!('build' in data)||typeof data.build!=='string'||!buildPattern.test(data.build))throw Error();
   const target=data.build;setLatest(target===BUILD?null:target);
   if(!supported){setActive(target!==BUILD);setStatus(target===BUILD?'You have the latest published version.':'New version available. Save drafts, then reload.');return;}
   const r=await navigator.serviceWorker.getRegistration('/');if(!r)throw Error();
   if(target===BUILD&&!r.waiting&&!r.installing){setStatus('You have the latest published version.');return;}
   if(target!==BUILD&&await prove(target))return;
   // A stale waiting release must not suppress a newer published build.
   await Promise.race([r.update().catch(()=>{}),delay(20000)]);
   for(let i=0;i<50&&(r.installing||!r.waiting);i++){if(!r.waiting&&!r.installing&&target!==BUILD&&await activeKitchenBuild(r)===target){await prove(target);return;}if(i>2&&!r.installing&&!r.waiting)break;await delay(500);}
   if(r.waiting){await assess(r,target);return;}
   if(target!==BUILD&&await prove(target))return;
   setStatus('Update not yet downloaded. Keep working and check again online.');
  }catch{setStatus('Could not check updates. Your current kitchen is unchanged; try again online.');}
  finally{stop();}
 }
 async function install(){
  if(!start())return;
  try{const r=supported?await navigator.serviceWorker.getRegistration('/'):undefined;if(r?.waiting){setStatus('Verified update downloaded. For normal activation, save drafts, finish timers, close every DinerForged window, then reopen.');return;}setStatus('Check for updates first to download the verified release.');}
  finally{stop();}
 }
 async function force(){
  if(!start())return;
  try{
   const block=reloadBlocker();if(block){setStatus(block);return;}
   if(!await flushKitchen()){setStatus('This tab has an unsaved or conflicting kitchen. Download a backup before reloading.');return;}
   const r=await navigator.serviceWorker.getRegistration('/'),next=candidate.current;
   if(!next||r?.waiting!==next.worker){setStatus('The waiting release changed. Check for updates again.');return;}
   const reply=await askWorker(next.worker,{type:'dinerforged-update-preflight',activeBuild:BUILD},18000);
   if(reply?.build!==next.build||!reply.canInstall){setStatus(reason(reply?.reason));return;}
   const finalBlock=reloadBlocker();if(finalBlock){setStatus(finalBlock);return;}
   if(!confirm('Force update only this kitchen window? Other open DinerForged windows keep their exact older app and timers, but their kitchen edits are blocked to protect newer saved data. Finish timers and save any open drafts first. Proceed?'))return;
   if(!await reserveKitchenGeneration(next.build)){setStatus('Could not safely reserve shared kitchen writes. Use the normal update path.');return;}
   forceTarget.current=next.build;prepared.current=true;setLocked(true);setLockReady(false);setLockText('Verifying and activating the new offline kitchen. Do not reload until confirmed.');
   const result=await askWorker(next.worker,{type:'dinerforged-install-update',revision:next.build,activeBuild:BUILD,confirmed:true},22000);
   if(result?.accepted===false){await cancelKitchenGeneration(next.build,await activeKitchenBuild());forceTarget.current=null;prepared.current=false;setLocked(false);setStatus(reason(result.reason));return;}
   setLockText(result?.accepted?'Force update accepted. Waiting for the browser to activate the verified version…':'Force reply pending. Waiting for verified activation…');
   for(let i=0;i<55;i++){if(await prove(next.build))return;await delay(1000);}
   setLockText('Activation is not yet confirmed. Check activation again, or close all DinerForged windows after finishing timers and saving drafts. Your saved kitchen is protected.');
  }catch{setLockText('Activation could not be verified. Check activation again before reloading.');}
  finally{stop();}
 }
 async function recheck(){const target=forceTarget.current;if(!target||!start())return;try{if(!await prove(target))setLockText('The new active version is not confirmed yet. Keep this window open and try again.');}finally{stop();}}
 async function reload(){
  if(!start())return;
  try{
   const block=reloadBlocker();if(block){setStatus(block);setLockText(block);return;}
   if(!prepared.current&&!kitchenDirtyConflict()&&!await flushKitchen()&&!active){setStatus('Kitchen save could not be verified. Download a backup before leaving this tab.');return;}
   if(supported){const r=await navigator.serviceWorker.getRegistration('/');if(r?.waiting||r?.installing){setStatus('The downloaded update must activate first. Use Force if available or close every window after saving.');return;}
     const actual=await activeKitchenBuild(r);if(forceTarget.current&&actual!==forceTarget.current){setLockText('The new active version is not confirmed. Check activation before reloading.');return;}}
   if(!confirm('Reload this kitchen page? Saved recipes and shopping data are kept. Any unsaved page input will be discarded.'))return;
   const finalBlock=reloadBlocker();if(finalBlock){setStatus(finalBlock);setLockText(finalBlock);return;}
   const url=new URL(location.href);url.searchParams.set('__diner_refresh',Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join(''));location.replace(url.href);
  }finally{stop();}
 }
 return <details className="df-update" aria-label="App updates">
  <summary>App updates</summary><p className="df-update-build">Build <code>{BUILD.slice(0,8)}</code></p>
  <div className="df-update-actions">
   <button type="button" onClick={()=>void check()} disabled={busy}>Check for updates</button>
   {(latest||waiting)&&!active&&<button type="button" disabled={busy} onClick={()=>void install()}>Install update</button>}
   {forceReady&&<button type="button" disabled={busy} onClick={()=>void force()}>Force update</button>}
   <button type="button" onClick={()=>void reload()} disabled={busy||waiting||Boolean(latest&&!active&&supported)}>Reload</button>
  </div><p role="status" className="df-update-status" aria-live="polite">{status}</p>
  <dialog ref={dialog} data-diner-force-dialog onCancel={e=>e.preventDefault()} className="df-update-dialog rounded-lg p-5 max-w-sm bg-white text-slate-950 dark:bg-slate-900 dark:text-white">
   <h2 className="text-lg font-bold">Updating this kitchen</h2><p role="status" className="py-3">{lockText}</p>
   {lockReady?<button type="button" disabled={busy} onClick={()=>void reload()}>Reload DinerForged</button>:<button type="button" disabled={busy} onClick={()=>void recheck()}>Check activation again</button>}
  </dialog>
 </details>;
}
