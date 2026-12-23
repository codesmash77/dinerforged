export function remainingAt(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function timerProgress(initialSeconds: number, remainingSeconds: number): number {
  if (initialSeconds <= 0) return 0;
  return Math.min(100, Math.max(0, (1 - remainingSeconds / initialSeconds) * 100));
}

type TimerSession={label:string;initial:number;left:number;deadline:number|null;engaged:boolean};
const SESSION='dinerforged-kitchen-timer-session-v1';
export function readTimerSession(storage:Pick<Storage,'getItem'>,now=Date.now()):TimerSession{
 const fallback={label:'General Cooking',initial:300,left:300,deadline:null,engaged:false};
 try{
  const raw=storage.getItem(SESSION);if(!raw||raw.length>2000)return fallback;
  const value=JSON.parse(raw) as TimerSession;
  if(!value||typeof value.label!=='string'||value.label.length>64||typeof value.engaged!=='boolean'||!Number.isFinite(value.initial)||value.initial<1||value.initial>86400||!Number.isFinite(value.left)||value.left<0||value.left>86400||!(value.deadline===null||Number.isFinite(value.deadline)&&value.deadline<=now+86400000))return fallback;
  if(value.deadline!==null){value.left=remainingAt(value.deadline,now);if(value.left===0){value.deadline=null;value.engaged=false;}}
  return {...value,label:value.label.trim()||fallback.label};
 }catch{return fallback;}
}
export function saveTimerSession(storage:Pick<Storage,'getItem'|'setItem'>,value:TimerSession){
 try{
  // Running seconds are derived from the deadline, not periodic storage writes.
  const json=JSON.stringify({...value,left:value.deadline===null?value.left:0});
  if(storage.getItem(SESSION)!==json)storage.setItem(SESSION,json);
 }catch{/* This browser may deny session storage; timers still work in memory. */}
}
