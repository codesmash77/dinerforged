export type PantryItem={id:string;name:string;amount:string;unit:string;expiresOn:string};
const isText=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length<=n;
export function isPantryItem(value:unknown):value is PantryItem{
 if(!value||typeof value!=='object')return false;
 const i=value as PantryItem;
 return isText(i.id,60)&&i.id.startsWith('pantry-')&&isText(i.name,120)&&Boolean(i.name.trim())&&isText(i.amount,30)&&isText(i.unit,30)&&isText(i.expiresOn,10)&&(!i.expiresOn||/^\d{4}-\d{2}-\d{2}$/.test(i.expiresOn)&&!Number.isNaN(Date.parse(i.expiresOn))&&new Date(i.expiresOn).toISOString().slice(0,10)===i.expiresOn);
}
export function isPantryInventory(value:unknown):value is PantryItem[]{
 return Array.isArray(value)&&value.length<=300&&value.every(isPantryItem)&&new Set(value.map(item=>item.id)).size===value.length;
}
export const pantryName=(n:string)=>n.trim().toLocaleLowerCase().replace(/\s+/g,' ');
export function pantryToday(now=new Date()){
 return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
}
export function pantryExpired(item:PantryItem,today=pantryToday()){
 return Boolean(item.expiresOn&&item.expiresOn<today);
}
export function pantryNames(items:PantryItem[],today=pantryToday()){
 return [...new Set(items.filter(i=>!pantryExpired(i,today)).map(i=>i.name.trim()).filter(Boolean))];
}
