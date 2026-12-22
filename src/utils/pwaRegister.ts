/// <reference types="vite/client" />
import { adoptVerifiedKitchenBuild } from './kitchenWriteGuard';
const buildPattern=/^[a-f0-9]{16}$/;
export function askWorker(worker:ServiceWorker|null|undefined,message:Record<string,unknown>,timeout=8000):Promise<any>{
 if(!worker)return Promise.resolve(null);
 return new Promise(resolve=>{const channel=new MessageChannel();let timer:number,finished=false;
  const done=(value:unknown)=>{if(finished)return;finished=true;clearTimeout(timer);channel.port1.close();resolve(value);};
  channel.port1.onmessage=e=>done(e.data);timer=window.setTimeout(()=>done(null),timeout);
  try{worker.postMessage(message,[channel.port2]);}catch{channel.port2.close();done(null);}
 });
}
export async function workerBuild(worker:ServiceWorker|null|undefined):Promise<string|null>{
 const answer=await askWorker(worker,{type:'dinerforged-build-info'},4000);
 return buildPattern.test(answer?.build??'')?answer.build:null;
}
export async function activeKitchenBuild(reg?:ServiceWorkerRegistration):Promise<string|null>{
 const r=reg??await navigator.serviceWorker.getRegistration('/');
 const [a,c]=await Promise.all([workerBuild(r?.active),workerBuild(navigator.serviceWorker.controller)]);
 return a&&a===c&&r?.active?.state==='activated'?a:null;
}
export function registerServiceWorker(){
 if('serviceWorker' in navigator&&import.meta.env.PROD){
  const adopt=async()=>{try{const r=await navigator.serviceWorker.getRegistration('/');if(r?.waiting||r?.installing)return;const build=await activeKitchenBuild(r);if(build===__DINER_BUILD__)await adoptVerifiedKitchenBuild(build);}catch{/* no guessing */}};
  navigator.serviceWorker.addEventListener('controllerchange',()=>void adopt());
  void navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(()=>adopt()).catch(()=>console.warn('DinerForged could not enable offline cache.'));
 }
}
