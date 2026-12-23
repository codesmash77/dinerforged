const PREFIX='dinerforged-view-session:';
export function readView<T>(key:string,fallback:T,validate:(v:unknown)=>v is T):T{
 try{const raw=sessionStorage.getItem(PREFIX+key);if(!raw||raw.length>2000)return fallback;const data=JSON.parse(raw);return validate(data)?data:fallback;}catch{return fallback;}
}
export function writeView(key:string,value:unknown){try{const raw=JSON.stringify(value);if(raw.length<=2000)sessionStorage.setItem(PREFIX+key,raw);}catch{/* optional UI preference */}}
export const validString=(v:unknown):v is string=>typeof v==='string'&&v.length<=200;
export const validDay=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=6;
export const validServings=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=200;
