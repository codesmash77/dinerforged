import { pantryExpired, pantryName, type PantryItem } from './pantryInventory.ts';
type Requirement={name:string;amount:string|number;unit:string};
// Only convert dimensions with unambiguous units. No volume-to-mass,
// package-to-grams, pinch/dash conversion, or implicit serving assumption.
const aliases:Record<string,{kind:string;factor:number}>={
 g:{kind:'mass',factor:1},gram:{kind:'mass',factor:1},grams:{kind:'mass',factor:1},kg:{kind:'mass',factor:1000},kilogram:{kind:'mass',factor:1000},kilograms:{kind:'mass',factor:1000},
 oz:{kind:'mass',factor:28.349523125},lb:{kind:'mass',factor:453.59237},lbs:{kind:'mass',factor:453.59237},
 ml:{kind:'volume',factor:1},milliliter:{kind:'volume',factor:1},milliliters:{kind:'volume',factor:1},l:{kind:'volume',factor:1000},liter:{kind:'volume',factor:1000},liters:{kind:'volume',factor:1000},
 pcs:{kind:'count',factor:1},pc:{kind:'count',factor:1},piece:{kind:'count',factor:1},pieces:{kind:'count',factor:1},unit:{kind:'count',factor:1},units:{kind:'count',factor:1},each:{kind:'count',factor:1},
};
export function measure(amount:string|number,unit:string){
 const text=String(amount).trim();if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null;
 const n=Number(text),key=pantryName(unit);
 if(!Number.isFinite(n)||n<=0||n>1e9||!key)return null;
 const typed=Object.hasOwn(aliases,key)?aliases[key]:null;
 return typed?{kind:typed.kind,base:n*typed.factor}:{kind:'exact:'+key,base:n};
}
type Totals={unknown:boolean;byKind:Map<string,number>};
export function createPantryCoverage(all:Requirement[],inventory:PantryItem[],today?:string){
 const requirements=new Map<string,Totals>(),stock=new Map<string,Totals>();
 const add=(map:Map<string,Totals>,item:Requirement)=>{
   const key=pantryName(item.name);if(!key)return;
   const group=map.get(key)??{unknown:false,byKind:new Map<string,number>()};map.set(key,group);
   const value=measure(item.amount,item.unit);if(!value){group.unknown=true;return;}
   group.byKind.set(value.kind,(group.byKind.get(value.kind)??0)+value.base);
 };
 all.forEach(item=>add(requirements,item));
 inventory.filter(item=>!pantryExpired(item,today)).forEach(item=>add(stock,item));
 return (item:Requirement)=>{
   const key=pantryName(item.name),stored=stock.get(key);
   if(!stored)return {known:false,covered:false};
   const wanted=measure(item.amount,item.unit),needed=requirements.get(key);
   // Unknown quantities in a competing item prevent a claim of full coverage.
   if(!wanted||!needed||needed.unknown)return {known:true,covered:false};
   const total=needed.byKind.get(wanted.kind)??0,available=stored.byKind.get(wanted.kind)??0;
   return {known:true,covered:total>0&&available>=total};
 };
}
export function pantryCoverage(item:Requirement,all:Requirement[],inventory:PantryItem[],today?:string){
 return createPantryCoverage(all,inventory,today)(item);
}
