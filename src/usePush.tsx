import {useEffect,useRef,useState} from 'react';
import type {Centre} from './useReminders';
import {readMemory} from './useReminders';
import {currentRecord} from './utils/database';
import {pushTimes} from './utils/pushSchedule';
import type {LedgerState} from './types/finance';

const key='finora-push-device';
const url=import.meta.env.VITE_PUSH_URL?.replace(/\/$/,'');
const publicKey=import.meta.env.VITE_VAPID_PUBLIC_KEY;
const configured=publicKey && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:|\/|$))/.test(url);
const supported='Notification' in window && 'PushManager' in window && !!navigator.locks && 'caches' in window;
function device(){return localStorage.getItem(key)??'';}

async function upload(token:string,body?:string) {
  const res=await fetch(url+'/schedule',{method:body?'PUT':'DELETE',body,
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!res.ok) throw Error('Schedule rejected');
}

export function usePush(db:IDBDatabase,ledger:LedgerState,centre:Centre,ready:boolean,online:boolean,saved:boolean) {
  const [token,setToken]=useState(device);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=token.startsWith('-');
  const enabled=!!token && !pending;
  const last=useRef<unknown[]>([]);
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const {today,now,memory}=centre;
  useEffect(()=>{
    function sync(){setToken(device());last.current=[];setMessage('');}
    window.addEventListener('storage',syncDevice);
    function syncDevice(e:StorageEvent){if(!e.key || e.key===key) sync();}
    return ()=>window.removeEventListener('storage',syncDevice);
  },[]);
  useEffect(()=>{
    if(!token || !ready || !supported || !configured || (!pending && !saved)) return;
    if(!pending && Notification.permission!=='granted'){
      localStorage.setItem(key,'-'+token);
      setToken('-'+token);
      return;
    }
    const inputs=[ledger,memory,today,zone,token,online,Math.floor(+now/3600000)];
    if(inputs.every((v,i)=>v===last.current[i])) return;
    let cancelled=false;
    navigator.locks.request(key,async()=>{
      if(cancelled || token!==device()) return;
      const registration=await navigator.serviceWorker.ready;
      const cache=await caches.open('finora-push-v1');
      const plan=registration.scope+'push-plan';
      if(pending) {
        await cache.delete(plan);
        for(const n of await registration.getNotifications({tag:'finora-reminder'})) n.close();
        const sub=await registration.pushManager.getSubscription();
        await Promise.all([sub?.unsubscribe(),upload(token.slice(1))]);
        if(token===device()){
          localStorage.removeItem(key);
          setToken('');
          setMessage('Background reminders turned off.');
        }
        return;
      }
      const current=await currentRecord(db);
      const times=pushTimes(current.state,readMemory(),new Date());
      await cache.put(plan,new Response(JSON.stringify(times)));
      if(!online) throw Error('Offline');
      const manager=registration.pushManager;
      const subscription=await manager.getSubscription() ?? await manager.subscribe({
        userVisibleOnly:true,applicationServerKey:publicKey
      });
      if(token!==device()) return;
      await upload(token,JSON.stringify({subscription,times}));
      last.current=inputs;
      setMessage(times.length?'Schedule synced. Refresh within 30 days.':'No reminders scheduled in the next 30 days.');
    }).catch(()=>setMessage(pending?'Removal pending. Reopen online to finish.':'Schedule not synced. Retrying while open. Check connectivity and Chrome support.'));
    return ()=>{cancelled=true;};
  },[db,ledger,memory,today,now,zone,token,pending,ready,online,saved]);

  async function toggle(){
    setBusy(true);
    try {
      if(!enabled && await Notification.requestPermission()!=='granted'){
        setMessage('Permission unavailable. Allow notifications in browser settings to enable reminders.');
        return;
      }
      const next=enabled?'-'+token:Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      localStorage.setItem(key,next);
      setToken(next);
      setMessage(enabled?'Removing schedule…':'Syncing schedule…');
    } catch {setMessage('Could not change background reminders. Check browser permissions and storage.');}
    finally {setBusy(false);}
  }
  return <section className="rounded-lg border border-hairline bg-surface p-4 space-y-2 text-sm">
    <h2 className="font-semibold">Background reminders</h2>
    {!configured || !supported ? <p>{!configured?'Delivery service not configured.':'This browser does not support background reminders.'} In-app reminders still work.</p> : <>
      <p>Get generic daily and payment alerts in Android Chrome. This shares your browser subscription and reminder times with the scheduler. Ledger details stay here. Delivery needs internet and may be delayed. Reopen every 30 days and after travel to refresh times.</p>
      <button className="underline py-2 disabled:opacity-60" disabled={busy||pending||!ready} onClick={toggle}>{enabled?'Turn off background reminders':pending?'Removing reminders':'Enable background reminders'}</button>
      <p role="status">{ready?message:'Offline setup must finish first.'}</p>
    </>}
  </section>;
}
