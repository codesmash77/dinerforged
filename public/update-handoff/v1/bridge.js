/* A separate service-worker scope releases this idle browser window from the
 * root worker. Only the browser may activate the waiting root worker. */
const KEY='diner-natural-handoff-v1',ATTEMPT='diner-natural-attempt-v1',SCROLL='diner-auto-scroll-v1',ROOT_ROUTES=new Set(['/','/favorites','/help','/legal']),revision=/^[a-f0-9]{16}$/;
const status=document.querySelector('#status'),retry=document.querySelector('#retry'),home=document.querySelector('#home');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function read(){try{const m=JSON.parse(sessionStorage.getItem(KEY)||'null'),u=new URL(m?.route,location.origin);if(!m||!revision.test(m.from)||!revision.test(m.target)||m.from===m.target||u.origin!==location.origin||!ROOT_ROUTES.has(u.pathname)||m.route!==u.pathname+u.search+u.hash||m.route.length>2048||!Number.isFinite(m.y)||m.y<0||m.y>1000000||!Number.isFinite(m.at)||m.at<=0)return null;return {...m,url:u};}catch{return null;}}
function ask(worker,type,ms=3000){return new Promise(resolve=>{if(!worker){resolve(null);return}const ch=new MessageChannel();let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(t);ch.port1.close();resolve(v)};const t=setTimeout(()=>finish(null),ms);ch.port1.onmessage=e=>finish(e.data);try{worker.postMessage({type},[ch.port2])}catch{finish(null)}})}
let working=false,departing=false,retryTimer=0,automaticRetries=0;
function leave(m,build,result){if(departing||document.hidden)return;try{sessionStorage.setItem(SCROLL,JSON.stringify({build,path:m.url.pathname,hash:m.url.hash,y:m.y,at:Date.now()}));sessionStorage.setItem(ATTEMPT,JSON.stringify({target:m.target,at:Date.now(),result}));sessionStorage.removeItem(KEY);}catch{return fail('The browser could not preserve the return position. Open the kitchen yourself.')}departing=true;location.replace(m.route);}
function fail(message,again=false){status.textContent=message;retry.hidden=false;home.hidden=false;const m=read();if(m)home.href=m.route;if(again&&m&&!document.hidden&&automaticRetries<3){automaticRetries++;clearTimeout(retryTimer);retryTimer=setTimeout(()=>void run(),8000);}}
async function run(){
 if(working||departing||document.hidden)return;clearTimeout(retryTimer);const m=read();if(!m){fail('No current verified update handoff. Your kitchen is unchanged. Return to the kitchen.');return;}working=true;retry.hidden=true;home.hidden=true;
 const end=Date.now()+12000;let actual=null;
 try{
  while(Date.now()<end){
   const root=await navigator.serviceWorker.getRegistration('/');
   if(root?.scope!==location.origin+'/'){await delay(350);continue}
   const active=root.active;
   const answer=await ask(active,'dinerforged-build-info');actual=revision.test(answer?.build??'')?answer.build:null;
   if(document.hidden)return;
   if(actual===m.target&&active?.state==='activated'){
    const verified=await ask(active,'dinerforged-handoff-active',5000);
    if(verified?.ok&&verified.build===m.target&&root.active===active){leave(m,m.target,'activated');return}
   }
   await delay(350);
  }
  if(document.hidden)return;
  if(actual===m.from){leave(m,m.from,'timeout');return}
  // A newer worker may have won a deployment race. Never send the user to
  // an unknown or damaged app package merely because the timeout elapsed.
  if(actual&&revision.test(actual)){const root=await navigator.serviceWorker.getRegistration('/'),active=root?.active;const verified=await ask(active,'dinerforged-handoff-active',5000);if(verified?.ok&&verified.build===actual&&root.active===active){leave(m,actual,'superseded');return}}
  fail('The active release could not be verified. Your kitchen data is untouched. Reconnect and check activation again.',true);
 }catch{fail('Could not verify the app update. Your kitchen data is untouched. Retrying when available.',true);}
 finally{working=false;}
}
retry.addEventListener('click',()=>{automaticRetries=0;void run()});window.addEventListener('online',()=>{automaticRetries=0;void run()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){automaticRetries=0;void run()}});void run();
