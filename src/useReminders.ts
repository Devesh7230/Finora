import {visibleTimer} from './utils/visibleTimer';
import {parseLog,readLog,watchLog} from './utils/backup';
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import type {LedgerState} from './types/finance';
import {localStamp} from './utils/transactionTime';
import {defaults,notifications,reminderKey,type Memory,type Notice,type Preferences} from './utils/reminders';

export function readMemory():Memory {
  try {
    const value=JSON.parse(localStorage.getItem(reminderKey)??'null');
    if(value?.prefs?.slots?.length===4 && value.marks) return value;
  } catch { /* retain usable defaults when storage is unavailable */ }
  return {prefs:defaults,marks:{}};
}

export function useReminders(ledger:LedgerState) {
  const [memory,setMemory]=useState(readMemory);
  const [now,setNow]=useState(()=>new Date());
  const [failed,setFailed]=useState(false);
  const today=localStamp(now).date;
  useEffect(()=>{
    function tick(){setNow(new Date());}
    function sync(event:StorageEvent) {
      if(event.key===reminderKey || !event.key) setMemory(readMemory());
    }
    const stop=visibleTimer(tick,15000);
    window.addEventListener('storage',sync);
    return ()=>{
      stop();
      window.removeEventListener('storage',sync);
    };
  },[]);
  const log=useSyncExternalStore(watchLog,readLog);
  const items=useMemo(()=>notifications(ledger,memory,now,parseLog(log).verifiedAt),[ledger,memory,now,log]);
  function save(next:Memory) {
    setMemory(next);
    setNow(new Date());
    try {localStorage.setItem(reminderKey,JSON.stringify(next));setFailed(false);}
    catch {setFailed(true);}
  }
  function mark(n:Notice,action='Dismissed',until?:number) {
    const at=Date.now();
    const marks=Object.fromEntries(Object.entries(memory.marks).filter(([,v])=>at-v.at<90*86400000 || (v.until??0)>at));
    const through=action==='Done for today'||action==='Partial payment'?today+'T23:59':n.stage;
    marks[n.id]={at,action,through,until};
    save({...memory,marks});
  }
  function configure(prefs:Preferences){save({...memory,prefs});}
  function reset(){setMemory(readMemory());setNow(new Date());}
  return {items,today,now,memory,failed,mark,configure,reset};
}
export type Centre=ReturnType<typeof useReminders>;
