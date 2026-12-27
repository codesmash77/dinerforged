import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useTimerStore } from '../../store/useTimerStore';
import { askWorker, activeKitchenBuild, workerBuild } from '../../utils/pwaRegister';
import { canForceKitchen, reserveKitchenGeneration, cancelKitchenGeneration, flushKitchen, kitchenDirtyConflict, kitchenBackupRequested } from '../../utils/kitchenWriteGuard';
import { beginNaturalHandoff, automaticHandoffChoice } from '../../utils/naturalHandoff';
import { createReleaseDetector } from '../../utils/fastRelease';
import { AUTO_IDLE_MS, createKitchenQuietWindow } from '../../utils/autoUpdateQuiet';
import './diner-update.css';

const BUILD=__DINER_BUILD__, buildPattern=/^[a-f0-9]{16}$/;
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
type Candidate={worker:ServiceWorker,build:string,preferNatural:boolean,forceAllowed:boolean};
const autoRoutes=new Set(['/','/favorites','/help','/legal']);
const AUTO_TICK_MS=2500, AUTO_SCROLL='diner-auto-scroll-v1';
function reloadBlocker(automatic=false):string|null{
  if(document.querySelector('[data-diner-timer-busy="true"]')||useTimerStore.getState().timers.some(t=>t.remainingSeconds>0))
    return 'Finish or reset your kitchen timers and close the timer panel before reloading.';
  if(document.querySelector('dialog[open]:not([data-diner-force-dialog]), [data-diner-update-blocker], [data-diner-context-modal], [data-diner-install-prompt]'))
    return 'Save your recipe draft or close the open dialog before reloading.';
  if(automatic?!autoRoutes.has(location.pathname):location.pathname!=='/')return 'Save your work and return to the Recipes library before reloading.';
  if(automatic){
    if(kitchenDirtyConflict())return 'Automatic update waits for your unsaved kitchen changes.';
    const active=document.activeElement;
    if(active?.matches('input,textarea,select,[contenteditable=true]')||Array.from(document.querySelectorAll<HTMLInputElement>('main input:not([type=checkbox]):not([type=radio]),main textarea')).some(i=>i.value.trim())||Array.from(document.querySelectorAll('.df-archive-filters [aria-pressed=true]')).some(i=>i.textContent?.trim()!=='All')||document.querySelector('main details[open]'))return 'Automatic update waits while your search, filter or other view is in use.';
  }
  if(!useAppStore.persist.hasHydrated())return 'Wait until the local kitchen data finishes loading before reloading.';
  if(kitchenDirtyConflict()&&!kitchenBackupRequested())return 'Download this tab’s kitchen backup before reloading; an unsaved conflict was detected.';
  return null;
}
const reason=(code:string)=>code==='capacity'?'The safe limit of retained kitchen versions has been reached. Save work and finish timers, then close all DinerForged windows once to reset the retained shells.':code==='cohort-retained'?'A previous force update retains an older kitchen. Close every DinerForged window once after saving and finishing timers, then reopen.':code==='legacy'?'This is an older offline cache. Finish your work and close every DinerForged window once to install the compatible updater.':code==='windows'?'The current window could not be identified safely. Open the Recipes library and check again.':'Safe force update could not be verified. Finish your work and close all DinerForged windows once to activate naturally.';

export function DinerUpdatePanel(){
 const [status,setStatus]=useState('New versions are checked automatically when this kitchen is idle. Timers, drafts and active work are protected.');
 const [latest,setLatest]=useState<string|null>(null),[waiting,setWaiting]=useState(false),[busy,setBusy]=useState(false),[active,setActive]=useState(false);
 const [forceReady,setForceReady]=useState(false),[locked,setLocked]=useState(false),[lockText,setLockText]=useState(''),[lockReady,setLockReady]=useState(false);
 const busyRef=useRef(false),quiet=useRef(createKitchenQuietWindow()),autoAttempt=useRef(false),candidate=useRef<Candidate|null>(null),forceTarget=useRef<string|null>(null),dialog=useRef<HTMLDialogElement>(null),prepared=useRef(false);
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
   if(!reply.canInstall){if(reply.reason==='capacity'){candidate.current={worker,build:target,preferNatural:true,forceAllowed:false};setStatus('Retained versions reached the safe limit. The idle kitchen will try a browser-managed update. Active work in other windows is protected.');return;}setStatus(reason(reply.reason));return;}
   if(!canForceKitchen()){
    if(reply.otherWindows===0){candidate.current={worker,build:target,preferNatural:true,forceAllowed:false};setStatus('Verified update ready. The idle kitchen will try a browser-managed update.');return;}
    setStatus('This browser cannot coordinate shared kitchen writes for Force update. Use normal close-and-reopen activation.');return;
   }
   candidate.current={worker,build:target,preferNatural:reply.otherWindows===0,forceAllowed:true};setForceReady(true);setStatus('Verified update ready. Force update only this window, or use normal installation. Other windows keep their timers and current views.');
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
 useEffect(()=>{
  if(!supported)return;
  let disposed=false,idleWake:number|undefined,networkWake:number|undefined,networkDue=Infinity;
  const detector=createReleaseDetector('/version.json',5);
  let lastWorkerTarget:string|null=null,lastWorkerAt=-Infinity;
  const visible=()=>!disposed&&document.visibilityState==='visible'&&navigator.onLine;
  const clearNetwork=()=>{clearTimeout(networkWake);networkWake=undefined;networkDue=Infinity;};
  const schedule=(ms=0)=>{if(!visible()){clearNetwork();return;}const due=Date.now()+ms;if(networkWake&&networkDue<=due)return;clearNetwork();networkDue=due;networkWake=window.setTimeout(()=>{networkWake=undefined;networkDue=Infinity;void tick();},ms);};
  const armIdleWake=()=>{clearTimeout(idleWake);if(visible())idleWake=window.setTimeout(wake,AUTO_IDLE_MS+100);};
  const activity=()=>{quiet.current.activity();armIdleWake();};
  const pointerDown=(e:PointerEvent)=>{quiet.current.pointerDown(e.pointerId);armIdleWake();};
  const pointerEnd=(e:PointerEvent)=>{quiet.current.pointerEnd(e.pointerId);armIdleWake();};
  const compositionStart=()=>{quiet.current.compositionStart();armIdleWake();};
  const compositionEnd=()=>{quiet.current.compositionEnd();armIdleWake();};
  const blur=()=>{quiet.current.blur();armIdleWake();};
  for(const type of ['keydown','input','touchstart','wheel','scroll'])window.addEventListener(type,activity,{passive:true,capture:true});
  window.addEventListener('pointerdown',pointerDown,true);
  for(const type of ['pointerup','pointercancel'] as const)window.addEventListener(type,pointerEnd,true);
  window.addEventListener('compositionstart',compositionStart,true);window.addEventListener('compositionend',compositionEnd,true);window.addEventListener('blur',blur);
  try{const raw=sessionStorage.getItem(AUTO_SCROLL);if(raw){sessionStorage.removeItem(AUTO_SCROLL);const x=JSON.parse(raw);if(x?.build===BUILD&&x.path===location.pathname&&x.hash===location.hash&&Number.isFinite(x.y)&&x.y>=0&&x.y<=1000000&&Date.now()-x.at<120000){requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo({top:x.y,behavior:'instant'})));}}}catch{/* no storage dependency */}
  async function tick(){
    if(!visible())return;if(autoAttempt.current||busyRef.current){schedule(AUTO_TICK_MS);return;}
    autoAttempt.current=true;
    try{
      // Network detection continues while timers/drafts are in use. Only a
      // changed descriptor triggers the existing exact worker preflight.
      if(detector.due()){
        const descriptor=await detector.check(document.hasFocus());
        if(!visible())return;
        if(descriptor&&descriptor.build!==BUILD&&(!candidate.current||candidate.current.build!==descriptor.build||(!candidate.current.preferNatural&&!automaticBlocker()))&&!forceTarget.current&&(lastWorkerTarget!==descriptor.build||Date.now()-lastWorkerAt>=15000)){
          lastWorkerTarget=descriptor.build;lastWorkerAt=Date.now();await check(descriptor.build);
        }
      }
      if(disposed||automaticBlocker())return;
      const t=forceTarget.current;
      // Manual Force completion is explicit; do not navigate a stale tab after another window activates.
      if(t){await prove(t);return;}
      const next=candidate.current;
      if(next){if(next.preferNatural)await force(true);else setStatus('Update ready · finish work and close other DinerForged windows to install safely.');return;}
    }catch{/* manual check remains available; never guess */}finally{autoAttempt.current=false;if(visible())schedule(detector.delay(AUTO_TICK_MS));}
  }
  const wake=()=>{if(visible())schedule();else{clearNetwork();clearTimeout(idleWake);detector.suspend();}};
  const resume=()=>{if(visible())detector.wake();wake();};
  schedule(0);armIdleWake();
  window.addEventListener('focus',resume);window.addEventListener('pageshow',resume);window.addEventListener('online',resume);window.addEventListener('offline',resume);document.addEventListener('visibilitychange',resume);navigator.serviceWorker.addEventListener('controllerchange',wake);
  return()=>{disposed=true;detector.suspend();clearTimeout(idleWake);clearNetwork();window.removeEventListener('focus',resume);window.removeEventListener('pageshow',resume);window.removeEventListener('online',resume);window.removeEventListener('offline',resume);document.removeEventListener('visibilitychange',resume);navigator.serviceWorker.removeEventListener('controllerchange',wake);for(const type of ['keydown','input','touchstart','wheel','scroll'])window.removeEventListener(type,activity,true);window.removeEventListener('pointerdown',pointerDown,true);for(const type of ['pointerup','pointercancel'] as const)window.removeEventListener(type,pointerEnd,true);window.removeEventListener('compositionstart',compositionStart,true);window.removeEventListener('compositionend',compositionEnd,true);window.removeEventListener('blur',blur);};

 },[supported]);
 async function check(hintedTarget?:string){
  const automatic=typeof hintedTarget==='string';
  const canCheck=()=>!automatic||(document.visibilityState==='visible'&&navigator.onLine);
  if(!canCheck()||!start())return;setLatest(null);setForceReady(false);candidate.current=null;setStatus('Checking…');
  try{
   let target=hintedTarget;
   if(!automatic){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),16000);
    let response:Response;try{response=await fetch('/version.json',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:abort.signal});}finally{clearTimeout(timer);}
    if(!response.ok)throw Error();const data:unknown=await response.json();
    if(!data||typeof data!=='object'||!('build' in data)||typeof data.build!=='string'||!buildPattern.test(data.build))throw Error();
    target=data.build;
   }
   if(typeof target!=='string'||!buildPattern.test(target)||!canCheck())return;
   setLatest(target===BUILD?null:target);
   if(!supported){setActive(target!==BUILD);setStatus(target===BUILD?'You have the latest published version.':'New version available. Save drafts, then reload.');return;}
   const r=await navigator.serviceWorker.getRegistration('/');if(!r)throw Error();if(!canCheck())return;
   if(target===BUILD&&!r.waiting&&!r.installing){setStatus('You have the latest published version.');return;}
   if(target!==BUILD&&await prove(target))return;
   // Reuse the waiting worker only if its exact build matches the network
   // descriptor. Avoid another potentially 20-second update() before preflight.
   const alreadyWaiting=r.waiting;
   if(target!==BUILD&&alreadyWaiting&&!r.installing&&await workerBuild(alreadyWaiting)===target&&r.waiting===alreadyWaiting&&!r.installing){await assess(r,target);return;}
   // A stale waiting release must not suppress a newer published build.
   if(!canCheck())return;await Promise.race([r.update().catch(()=>{}),delay(20000)]);
   for(let i=0;i<50&&(r.installing||!r.waiting);i++){if(!canCheck())return;if(!r.waiting&&!r.installing&&target!==BUILD&&await activeKitchenBuild(r)===target){await prove(target);return;}if(i>2&&!r.installing&&!r.waiting)break;await delay(500);}
   if(!canCheck())return;if(r.waiting){await assess(r,target);return;}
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
 function replaceCurrent(automatic=false,target?:string){
  const url=new URL(location.href);
  if(automatic&&target){try{sessionStorage.setItem(AUTO_SCROLL,JSON.stringify({build:target,path:url.pathname,hash:url.hash,y:Math.max(0,Math.min(scrollY,1000000)),at:Date.now()}));}catch{/* position is best effort */}}
  url.searchParams.set('__diner_refresh',Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join(''));location.replace(url.href);
 }
 function automaticBlocker(){return document.visibilityState!=='visible'||!document.hasFocus()||!navigator.onLine||!quiet.current.isQuiet()?'Waiting for an idle online kitchen.':reloadBlocker(true);}
 async function force(automatic=false){
  if(!start())return;
  try{
   const block=automatic?automaticBlocker():reloadBlocker();if(block){setStatus(block);return;}
   if(!await flushKitchen()){setStatus('This tab has an unsaved or conflicting kitchen. Download a backup before reloading.');return;}
   const r=await navigator.serviceWorker.getRegistration('/'),next=candidate.current;
   if(!next||r?.waiting!==next.worker){setStatus('The waiting release changed. Check for updates again.');return;}
   if(automatic){
    if(!next.preferNatural){setStatus('Update ready · finish work and close other DinerForged windows.');return;}
    const choice=automaticHandoffChoice(next.build,false);
    if(choice!=='natural'){setStatus('Browser-managed update will retry after a short pause.');return;}
    setStatus('Verifying a browser-managed update. Saved kitchen data will remain on this device.');
    let natural:'started'|'deferred'|'unsupported';try{natural=await beginNaturalHandoff(BUILD,next.build,next.worker,()=>!automaticBlocker(),flushKitchen);}catch{natural='deferred';}
    if(natural!=='started')setStatus('Browser-managed update deferred; your current kitchen remains open.');
    return;
   }
   if(!next.forceAllowed){setStatus('This update requires a browser-managed safe handoff.');return;}
   const reply=await askWorker(next.worker,{type:'dinerforged-update-preflight',activeBuild:BUILD},18000);
   if(reply?.build!==next.build||!reply.canInstall){setStatus(reason(reply?.reason));return;}
   // The bridge or another check can take long enough for a second release
   // to appear. Never reserve writes for a superseded waiting generation.
   const published=await fetch('/version.json',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).catch(()=>null);
   if(published?.build!==next.build||r?.waiting!==next.worker||r.installing){setStatus('The published update changed. Check for updates again.');return;}
   const finalBlock=automatic?automaticBlocker():reloadBlocker();if(finalBlock){setStatus(finalBlock);return;}
   if(!automatic&&!confirm('Force update only this kitchen window? Other open DinerForged windows keep their exact older app and timers, but their kitchen edits are blocked to protect newer saved data. Finish timers and save any open drafts first. Proceed?'))return;
   if(!await reserveKitchenGeneration(next.build)){setStatus('Could not safely reserve shared kitchen writes. Use the normal update path.');return;}
   if(automatic&&automaticBlocker()){await cancelKitchenGeneration(next.build,await activeKitchenBuild());setStatus('Automatic update deferred while this kitchen is in use.');return;}
   forceTarget.current=next.build;prepared.current=true;setLocked(true);setLockReady(false);setLockText('Verifying and activating the new offline kitchen. Do not reload until confirmed.');
   const result=await askWorker(next.worker,{type:'dinerforged-install-explicit-v2',revision:next.build,activeBuild:BUILD,confirmed:true},22000);
   if(result?.accepted===false){await cancelKitchenGeneration(next.build,await activeKitchenBuild());forceTarget.current=null;prepared.current=false;setLocked(false);setStatus(reason(result.reason));return;}
   setLockText(result?.accepted?'Force update accepted. Waiting for the browser to activate the verified version…':'Force reply pending. Waiting for verified activation…');
   for(let i=0;i<55;i++){if(await prove(next.build)){if(automatic&&!automaticBlocker()&&!kitchenDirtyConflict())replaceCurrent(true,next.build);return;}await delay(1000);}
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
   replaceCurrent();
  }finally{stop();}
 }
 // The lifecycle and all guarded actions above stay identical. Only the
 // presentation is compact: close-by-default disclosure, quiet status and an
 // eligible shortcut which invokes the same existing guarded action.
 const ready=forceReady||active;
 const chip=busy?(ready?'Updating…':'Checking…'):active?'Reload ready':forceReady?'Update ready':waiting||latest?'Update pending':status.startsWith('You have the latest')?'Up to date':status.startsWith('Could not')?'Check failed':'Automatic';
 return <div className="df-update-strip" data-ready={ready?'true':'false'}>
  <details className="df-update" aria-label="App updates">
   <summary aria-label={"App updates, "+chip}><span className="df-update-chip"><i aria-hidden="true" data-ready={ready?'true':'false'}/><span>App updates</span><span className="df-update-chip-state" aria-live="polite">{chip}</span></span></summary>
   <div className="df-update-menu">
    <p className="df-update-build">Build <code>{BUILD.slice(0,8)}</code><span>Automatic when safe</span></p>
    <div className="df-update-actions">
     <button type="button" aria-label="Check for updates" onClick={()=>void check()} disabled={busy}>Check</button>
     {(latest||waiting)&&!active&&<button type="button" aria-label="Install update" disabled={busy} onClick={()=>void install()}>Install</button>}
     {forceReady&&<button type="button" aria-label="Force update" disabled={busy} onClick={()=>void force()}>Force</button>}
     <button type="button" onClick={()=>void reload()} disabled={busy||waiting||Boolean(latest&&!active&&supported)}>Reload</button>
    </div><p role="status" className="df-update-status" aria-live="polite">{status}</p>
   </div>
  </details>
  {ready&&<button className="df-update-now" type="button" disabled={busy||waiting&&active} onClick={()=>void(active?reload():force())}>{active?'Reload now':'Update now'}</button>}
  <dialog ref={dialog} data-diner-force-dialog onCancel={e=>e.preventDefault()} className="df-update-dialog rounded-lg p-5 max-w-sm bg-white text-slate-950 dark:bg-slate-900 dark:text-white">
   <h2 className="text-lg font-bold">Updating this kitchen</h2><p role="status" className="py-3">{lockText}</p>
   {lockReady?<button type="button" disabled={busy} onClick={()=>void reload()}>Reload DinerForged</button>:<button type="button" disabled={busy} onClick={()=>void recheck()}>Check activation again</button>}
  </dialog>
 </div>;
}
