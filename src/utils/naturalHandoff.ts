import { askWorker, activeKitchenBuild } from './pwaRegister';
const KEY='diner-natural-handoff-v1',ATTEMPT='diner-natural-attempt-v1',SCOPE='/update-handoff/v1/',build=/^[a-f0-9]{16}$/;
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
type Result='started'|'deferred'|'unsupported';
export function handoffRetryAllowed(target:string,now=Date.now()){
 try{const prior=JSON.parse(sessionStorage.getItem(ATTEMPT)||'null');return !prior||prior.target!==target||!Number.isFinite(prior.at)||prior.at>now||now-prior.at>=120000;}catch{return false;}
}
export async function beginNaturalHandoff(from:string,target:string,waiting:ServiceWorker,safe:()=>boolean,flush:()=>Promise<boolean>):Promise<Result>{
 if(!build.test(from)||!build.test(target)||from===target||!safe()||!handoffRetryAllowed(target))return 'deferred';
 const root=await navigator.serviceWorker.getRegistration('/');
 if(!root||root.scope!==location.origin+'/'||root.waiting!==waiting||await activeKitchenBuild(root)!==from)return 'deferred';
 const proof=await askWorker(waiting,{type:'dinerforged-handoff-preflight',target},15000);
 if(!proof)return 'unsupported';
 if(!proof.ok||proof.build!==target||!build.test(proof.bridge??'')||proof.scope!==SCOPE)return 'deferred';
 if(!safe())return 'deferred';
 const scope=await Promise.race([navigator.serviceWorker.register(SCOPE+'sw.js',{scope:SCOPE,updateViaCache:'none'}),delay(12000).then(()=>null)]);
 if(!scope||scope.scope!==location.origin+SCOPE)return 'deferred';
 const end=Date.now()+12000;
 while(!scope.active&&Date.now()<end){if(!safe())return 'deferred';await delay(200);}
 if(!scope.active)return 'deferred';
 const bridge=await askWorker(scope.active,{type:'diner-handoff-version'},5000);
 if(!bridge?.ok||bridge.id!==proof.bridge||bridge.scope!==SCOPE||!safe())return 'deferred';
 const r=await navigator.serviceWorker.getRegistration('/');
 if(!r||r.waiting!==waiting||await activeKitchenBuild(r)!==from||!safe())return 'deferred';
 const response=await fetch('/version.json',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!response.ok||(await response.json()).build!==target||!safe()||!await flush()||!safe())return 'deferred';
 // Final synchronous guard: no input can slip between the durable check and
 // navigation. No reserve or cross-tab write lock is changed for natural activation.
 const route=location.pathname+location.search+location.hash,y=Math.max(0,Math.min(scrollY,1000000)),at=Date.now();
 if(route.length>2048||!safe()||r.waiting!==waiting)return 'deferred';
 try{sessionStorage.setItem(KEY,JSON.stringify({from,target,route,y,at}));sessionStorage.setItem(ATTEMPT,JSON.stringify({target,at,result:'entered'}));}catch{return 'deferred';}
 if(!safe()||r.waiting!==waiting){try{sessionStorage.removeItem(KEY);}catch{}return 'deferred';}
 location.replace(SCOPE);return 'started';
}
