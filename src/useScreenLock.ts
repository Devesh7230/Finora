import {visibleTimer} from './utils/visibleTimer';
import {useEffect,useRef,useState} from 'react';
import {matchesPin,pinKey} from './utils/protection';
import {deviceAvailable,verifyDevice,type DeviceKey} from './utils/deviceAuth';

const attemptsKey='finora-pin-attempts-v1';
const privateKey='finora-private-previews';
function attempts() {
  try {
    const value=JSON.parse(localStorage.getItem(attemptsKey)??'{}');
    return {count:Number(value.count)||0,until:Number(value.until)||0};
  } catch {return {count:0,until:0};}
}

export function useScreenLock() {
  const [record,setRecord]=useState(()=>localStorage.getItem(pinKey));
  const [locked,setLocked]=useState(!!record);
  const [privatePreviews,setPrivate]=useState(()=>localStorage.getItem(privateKey)==='1');
  const [available,setAvailable]=useState(false);
  const [until,setUntil]=useState(()=>attempts().until);
  const [now,setNow]=useState(Date.now);
  const background=useRef<number|null>(null);
  const generation=useRef(0);
  const options:{device?:DeviceKey;delay?:number}=JSON.parse(record??'{}');
  const delay=options.delay??60;
  const remaining=Math.max(0,Math.ceil((until-now)/1000));
  useEffect(()=>{deviceAvailable().then(setAvailable);},[]);
  useEffect(()=>{
    if(!remaining) return;
    return visibleTimer(()=>setNow(Date.now()),500);
  },[until,remaining>0]);
  function lockNow(){
    generation.current++;
    setLocked(true);
  }
  useEffect(()=>{
    function sync(e:StorageEvent) {
      if(e.key===privateKey || !e.key) setPrivate(localStorage.getItem(privateKey)==='1');
      if(e.key===attemptsKey || !e.key) {setNow(Date.now());setUntil(attempts().until);}
      if(e.key!==pinKey && e.key!==null) return;
      const current=localStorage.getItem(pinKey);
      generation.current++;
      setRecord(current);
      setLocked(!!current);
    }
    function hide(){
      if(!record) return;
      background.current??=Date.now();
      if(delay===0) lockNow();
    }
    function show(){
      if(document.hidden) return;
      if(record && background.current!==null && Date.now()-background.current>=delay*1000) lockNow();
      background.current=null;
    }
    function visibility(){if(document.hidden) hide();else show();}
    visibility();
    window.addEventListener('storage',sync);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',show);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      window.removeEventListener('storage',sync);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',show);
      document.removeEventListener('visibilitychange',visibility);
    };
  },[record,delay]);

  function clearAttempts(){
    localStorage.removeItem(attemptsKey);
    setUntil(0);
  }
  async function checkPin(pin:string) {
    if(!record || attempts().until>Date.now()) return false;
    const valid=await matchesPin(pin,record);
    if(localStorage.getItem(pinKey)!==record || attempts().until>Date.now()) return false;
    if(valid) {clearAttempts();return true;}
    const count=attempts().count+1;
    const next=count>=5?{count:0,until:Date.now()+30000}:{count,until:0};
    localStorage.setItem(attemptsKey,JSON.stringify(next));
    setNow(Date.now());
    setUntil(next.until);
    if(next.until) lockNow();
    return false;
  }
  async function unlock(pin:string|null,signal:AbortSignal){
    const start=generation.current;
    const verified=pin===null ? options.device && await verifyDevice(options.device,signal) : await checkPin(pin);
    if(!verified || signal.aborted || document.hidden || localStorage.getItem(pinKey)!==record ||
      (pin!==null && generation.current!==start)) return false;
    clearAttempts();
    setLocked(false);
    return true;
  }
  function change(value:string|null) {
    if(localStorage.getItem(pinKey)!==record || document.hidden) throw new Error('Settings changed in another tab.');
    if(value) localStorage.setItem(pinKey,value);
    else localStorage.removeItem(pinKey);
    clearAttempts();
    setRecord(value);
    background.current=null;
  }
  function preview(value:boolean) {
    localStorage.setItem(privateKey,value?'1':'0');
    setPrivate(value);
  }
  return {record,locked,lockNow,change,unlock,checkPin,available,device:options.device,delay,remaining,privatePreviews,preview};
}
