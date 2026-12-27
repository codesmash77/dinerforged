// Visible clean-kitchen quiet window only; the caller retains all existing
// route, persisted data, timer, form, conflict, focus and handoff checks.
export const AUTO_IDLE_MS=2200;
export function createKitchenQuietWindow(now:()=>number=Date.now) {
  let lastActivity=now(),composing=false;
  const pointers=new Set<number>();
  const activity=()=>{lastActivity=now();};
  return {
    activity,
    pointerDown(id:number){pointers.add(id);activity();},
    pointerEnd(id:number){pointers.delete(id);activity();},
    compositionStart(){composing=true;activity();},
    compositionEnd(){composing=false;activity();},
    blur(){pointers.clear();composing=false;activity();},
    isQuiet(){return !composing&&pointers.size===0&&now()-lastActivity>=AUTO_IDLE_MS;}
  };
}
