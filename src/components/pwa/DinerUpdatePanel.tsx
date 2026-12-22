import { useEffect, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useTimerStore } from '../../store/useTimerStore';
import './diner-update.css';

const BUILD=__DINER_BUILD__, STAGED='dinerforged-staged-build';
const buildPattern=/^[a-f0-9]{16}$/;
function remembered():string|null{try{return localStorage.getItem(STAGED);}catch{return null;}}
function remember(value:string){try{localStorage.setItem(STAGED,value);}catch{/* optional preference only */}}
function clearRemembered(){try{localStorage.removeItem(STAGED);}catch{/* optional preference only */}}
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));

function reloadBlocker():string|null{
  if(document.querySelector('[data-diner-timer-busy="true"]')||useTimerStore.getState().timers.some(t=>t.remainingSeconds>0))
    return 'Finish or reset your kitchen timers and close the timer panel before reloading.';
  if(document.querySelector('dialog[open], [data-diner-update-blocker]'))
    return 'Save your recipe draft or close the open dialog before reloading.';
  // Other workspaces can contain in-memory shopping, chef, planning and
  // import drafts. Only reload from the idle recipe library.
  if(location.pathname!=='/')
    return 'Save your work and return to the Recipes library before reloading.';
  if(!useAppStore.persist.hasHydrated())
    return 'Wait until the local kitchen data finishes loading before reloading.';
  return null;
}

export function DinerUpdatePanel(){
  const [status,setStatus]=useState('Check for a new published version.');
  const [latest,setLatest]=useState<string|null>(null);
  const [waiting,setWaiting]=useState(false);
  const [busy,setBusy]=useState(false);
  const [active,setActive]=useState(false);
  const supported=typeof navigator!=='undefined'&&'serviceWorker' in navigator&&import.meta.env.PROD;
  useEffect(()=>{
    if(!supported)return;
    let disposed=false;
    const refresh=async()=>{
      try{
        const r=await navigator.serviceWorker.getRegistration();
        if(disposed)return;
        if(r?.waiting){setWaiting(true);setStatus('A downloaded update is waiting. Save drafts and finish cooking, then close every DinerForged window and reopen.');}
        else if(remembered()===BUILD){clearRemembered();setStatus('The downloaded version is now active. Your kitchen is ready.');}
      }catch{/* update check will surface failures */}
    };
    const changed=()=>{if(!disposed){setActive(true);setWaiting(false);setStatus('A newer offline shell is active. Reload only after saving your work and finishing timers.');}};
    const initialController=navigator.serviceWorker.controller;
    const onChange=()=>{if(initialController&&navigator.serviceWorker.controller!==initialController)changed();};
    void refresh();navigator.serviceWorker.addEventListener('controllerchange',onChange);
    return()=>{disposed=true;navigator.serviceWorker.removeEventListener('controllerchange',onChange);};
  },[supported]);

  async function check(){
    if(busy)return;
    setBusy(true);setLatest(null);setStatus('Checking…');
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch('/version.json',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error();
      const data:unknown=await response.json();
      if(!data||typeof data!=='object'||!('build' in data)||typeof data.build!=='string'||!buildPattern.test(data.build))throw Error();
      const reg=supported?await navigator.serviceWorker.getRegistration():undefined;
      const queued=Boolean(reg?.waiting);setWaiting(queued);
      if(data.build===BUILD&&!queued){setStatus('You have the latest published version.');return;}
      if(data.build!==BUILD)setLatest(data.build);
      setStatus(queued?'A newer offline shell is already downloaded. Choose Install update for safe activation steps.':'New version available. Install update to download it.');
    }catch{setStatus('Could not check updates. Your current kitchen is unchanged; try again online.');}
    finally{clearTimeout(timeout);setBusy(false);}
  }

  async function install(){
    if(busy||(!latest&&!waiting))return;
    if(!supported){setActive(true);setStatus('This browser has no installed offline shell. Save drafts, then reload to get the new version.');return;}
    if(!window.confirm('Download the new offline version? It will wait safely until every DinerForged tab and installed window is closed. Keep cooking and save drafts before you close any window.'))return;
    setBusy(true);setStatus('Downloading the update…');
    try{
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg)throw Error();
      const previous=reg.active;
      // Never send SKIP_WAITING, never force activation, and never force reload.
      if(!reg.waiting)await reg.update();
      for(let i=0;i<40&&!reg.waiting&&(reg.installing||i<4)&&reg.active===previous;i++)await delay(500);
      if(reg.waiting){
        if(latest)remember(latest);
        setWaiting(true);setActive(false);
        setStatus('Update downloaded. To finish installing safely, save drafts and finish cooking, close ALL DinerForged tabs and installed windows, then reopen. No reload is forced.');
      }else if(reg.active&&reg.active!==previous){if(latest)remember(latest);setActive(true);setWaiting(false);setStatus('New offline shell active. Reload when your kitchen is idle.');}
      else {setStatus('Update download not confirmed; check again later. Your current kitchen is unchanged.');}
    }catch{setStatus('Unable to download the update. Your current kitchen is unchanged; try again online.');}
    finally{setBusy(false);}
  }

  async function reload(){
    if(busy)return;
    const block=reloadBlocker();if(block){setStatus(block);return;}
    if(supported){
      try{const reg=await navigator.serviceWorker.getRegistration();if(reg?.waiting||reg?.installing){setWaiting(Boolean(reg.waiting));setStatus('The downloaded update must activate naturally. Close every DinerForged window and reopen after saving your work.');return;}}
      catch{setStatus('Could not check the offline shell. Try again before reloading.');return;}
    }
    if(!window.confirm('Reload this kitchen page? Your saved recipes are kept. Unsaved page input will be discarded.'))return;
    const finalBlock=reloadBlocker();if(finalBlock){setStatus(finalBlock);return;}
    if(latest&&!supported){const url=new URL(location.href);url.searchParams.set('__diner_build',latest);location.replace(url.href);}
    else location.reload();
  }

  return <details className="df-update" aria-label="App updates">
    <summary>App updates</summary>
    <p className="df-update-build">Build <code>{BUILD.slice(0,8)}</code></p>
    <div className="df-update-actions">
      <button type="button" onClick={()=>void check()} disabled={busy}>Check for updates</button>
      {(latest||waiting)&&!active&&<button type="button" disabled={busy} onClick={()=>void install()}>Install update</button>}
      <button type="button" onClick={()=>void reload()} disabled={busy||waiting||Boolean(latest&&!active&&supported)}>Reload</button>
    </div>
    <p role="status" className="df-update-status" aria-live="polite">{status}</p>
  </details>;
}
