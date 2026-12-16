import {useSyncExternalStore} from 'react';

interface InstallEvent extends Event {
  prompt():Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}
const listeners=new Set<()=>void>();
let state={
  online:navigator.onLine,
  installed:matchMedia('(display-mode: standalone)').matches,
  prompt:null as InstallEvent|null,
  worker:null as ServiceWorker|null,
  ready:false,
  error:''
};
function update(change:Partial<typeof state>) {
  state={...state,...change};
  listeners.forEach(fn=>fn());
}
function subscribe(fn:()=>void) {
  listeners.add(fn);
  return ()=>{listeners.delete(fn);};
}
export function usePwa() {
  return useSyncExternalStore(subscribe,()=>state);
}

window.addEventListener('online',()=>update({online:true}));
window.addEventListener('offline',()=>update({online:false}));
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  update({prompt:event as InstallEvent});
});
window.addEventListener('appinstalled',()=>update({installed:true,prompt:null}));
export async function install() {
  const event=state.prompt;
  if(!event) return;
  update({prompt:null});
  try {
    await event.prompt();
    await event.userChoice;
  } catch { update({error:'Use the browser menu to install Finora.'}); }
}

let applying=false;
export function applyUpdate() {
  if(!state.worker) return;
  applying=true;
  state.worker.postMessage('ACTIVATE');
}

if('serviceWorker' in navigator && import.meta.env.PROD) {
  const sw=navigator.serviceWorker;
  sw.addEventListener('controllerchange',()=>{
    if(applying) location.reload();
    else update({worker:null});
  });
  window.addEventListener('load',async()=>{
    try {
      const registration=await sw.register(import.meta.env.BASE_URL+'sw.js',{scope:import.meta.env.BASE_URL});
      function inspect() {
        if(registration.waiting && sw.controller) update({worker:registration.waiting});
      }
      function monitor() {
        registration.installing?.addEventListener('statechange',inspect);
        inspect();
      }
      registration.addEventListener('updatefound',monitor);
      monitor();
      document.addEventListener('visibilitychange',()=>{
        if(!document.hidden && navigator.onLine) registration.update().catch(()=>{});
      });
      await sw.ready;
      update({ready:true});
    } catch {update({error:'Offline setup failed. Reopen while online to retry.'});}
  });
}
