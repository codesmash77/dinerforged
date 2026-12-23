export type NamedTimer={id:string;name:string;duration:number;deadline:number|null;left:number};
const MAX=8,KEY='dinerforged-named-timers-v1';
const valid=(v:unknown,now:number):v is NamedTimer=>{
 if(!v||typeof v!=='object')return false;const t=v as NamedTimer;
 return typeof t.id==='string'&&t.id.length<80&&typeof t.name==='string'&&Boolean(t.name.trim())&&t.name.length<=64&&Number.isInteger(t.duration)&&t.duration>=1&&t.duration<=86400&&Number.isInteger(t.left)&&t.left>=0&&t.left<=86400&&(t.deadline===null||Number.isFinite(t.deadline)&&t.deadline<=now+86400000);
};
export function timerRemaining(t:NamedTimer,now:number){return t.deadline===null?t.left:Math.max(0,Math.ceil((t.deadline-now)/1000));}
export function normalizeNamedTimers(timers:NamedTimer[],now:number){return timers.map(t=>t.deadline!==null&&timerRemaining(t,now)===0?{...t,deadline:null,left:0}:t);}
export function readNamedTimers(storage?:Pick<Storage,'getItem'>,now=Date.now()){
 try{const raw=(storage??sessionStorage).getItem(KEY);if(!raw||raw.length>10000)return [];const data=JSON.parse(raw);if(!Array.isArray(data))return [];const seen=new Set();return normalizeNamedTimers(data.filter(t=>valid(t,now)&&!seen.has(t.id)&&(seen.add(t.id),true)).slice(0,MAX),now);}catch{return [];}
}
export function saveNamedTimers(timers:NamedTimer[],storage?:Pick<Storage,'setItem'>){try{(storage??sessionStorage).setItem(KEY,JSON.stringify(timers.slice(0,MAX)));return true;}catch{return false;}}
export function makeNamedTimer(id:string,name:string,minutes:number,now:number):NamedTimer|null{
 const duration=Math.round(minutes*60);if(!id||!name.trim()||name.trim().length>64||!Number.isFinite(minutes)||duration<1||duration>86400)return null;
 return {id,name:name.trim(),duration,deadline:now+duration*1000,left:duration};
}
export function pauseResumeNamed(t:NamedTimer,now:number):NamedTimer{
 if(t.deadline!==null)return {...t,deadline:null,left:timerRemaining(t,now)};
 const left=t.left||t.duration;return {...t,deadline:now+left*1000,left};
}
