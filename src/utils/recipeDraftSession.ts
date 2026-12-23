// Deliberately tab-local and bounded. No media/audio bytes, permission tokens or
// uploaded photos are stored here. Save final recipe via the guarded workspace.
const PREFIX='dinerforged-draft-session-v1:';
const MAX=240_000;
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function readSessionDraft<T>(key:string,validate:(v:unknown)=>v is T,storage?:StorageLike):T|null{
 try{const raw=(storage??sessionStorage).getItem(PREFIX+key);if(!raw||raw.length>MAX)return null;const value=JSON.parse(raw);return validate(value)?value:null;}catch{return null;}
}
export function writeSessionDraft<T>(key:string,value:T,storage?:StorageLike){
 try{const raw=JSON.stringify(value);if(raw.length>MAX||/(?:data:image\/|data:audio\/|blob:)/i.test(raw))return false;(storage??sessionStorage).setItem(PREFIX+key,raw);return true;}catch{return false;}
}
export function clearSessionDraft(key:string,storage?:StorageLike){try{(storage??sessionStorage).removeItem(PREFIX+key);}catch{/* optional */}}
export type DraftNumber=number|'';
export type ManualSession={sourceVersion:string;title:string;cuisine:string;prepTime:DraftNumber;cookTime:DraftNumber;baseServings:DraftNumber;difficulty:'Easy'|'Medium'|'Hard';ingredients:{id:string;name:string;amount:DraftNumber;unit:string;category:string}[];instructions:{id:string;text:string}[];coverChanged:boolean};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const txt=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max;
const num=(v:unknown):v is DraftNumber=>v===''||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e8;
export function isManualSession(v:unknown):v is ManualSession{
 return obj(v)&&txt(v.sourceVersion,32)&&txt(v.title,300)&&txt(v.cuisine,160)&&num(v.prepTime)&&num(v.cookTime)&&num(v.baseServings)&&['Easy','Medium','Hard'].includes(String(v.difficulty))&&typeof v.coverChanged==='boolean'&&Array.isArray(v.ingredients)&&v.ingredients.length<=400&&v.ingredients.every(i=>obj(i)&&txt(i.id,512)&&txt(i.name,300)&&num(i.amount)&&txt(i.unit,30)&&txt(i.category,80))&&Array.isArray(v.instructions)&&v.instructions.length<=400&&v.instructions.every(i=>obj(i)&&txt(i.id,512)&&txt(i.text,12000));
}
export type ImportSession={kind:'text'|'photo'|'dish';rawText:string;dishHint:string;draft:unknown;reviewNote:string;expanded:boolean};
export function isImportSession(v:unknown):v is ImportSession{
 return obj(v)&&['text','photo','dish'].includes(String(v.kind))&&txt(v.rawText,12000)&&txt(v.dishHint,1000)&&txt(v.reviewNote,16000)&&typeof v.expanded==='boolean'&&(v.draft===null||obj(v.draft));
}

export function draftSourceVersion(value:unknown):string{
 const raw=JSON.stringify(value??null);let hash=2166136261;
 for(let i=0;i<raw.length;i++){hash^=raw.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return (hash>>>0).toString(16).padStart(8,'0');
}
