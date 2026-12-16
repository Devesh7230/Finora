import type {LedgerState} from '../types/finance.ts';
import {dayShift,entryMark,quietAt,type Memory} from './reminders.ts';
import {dueKey,upcomingPeriods} from './payments.ts';
import {localStamp} from './transactionTime.ts';

export function pushTimes(ledger:LedgerState,{prefs,marks}:Memory,now:Date) {
  const today=localStamp(now).date;
  const end=dayShift(today,30);
  const times=new Set<number>();
  function add(at:number) {
    if(!(at>now.getTime())) return;
    const {date,time}=localStamp(new Date(at));
    if(date<end && !quietAt(time,prefs)) times.add(at);
  }
  function slot(id:string,date:string,time:string,mark=marks[id]) {
    if(date<today || date>=end) return;
    const stage=date+'T'+time;
    const at=Date.parse(stage);
    if(!mark || (stage>mark.through && at>(mark.until??0))) add(at);
  }
  for(let i=0;i<30;i++) {
    const date=dayShift(today,i);
    const id='entry:'+date;
    const mark=entryMark(marks,date);
    for(const s of prefs.slots) if(s.enabled) slot(id,date,s.time,mark);
    if(prefs.slots.some(s=>s.enabled) && mark?.until && localStamp(new Date(mark.until)).date===date)
      add(mark.until);
  }
  function payment(id:string,date:string) {
    add(marks[id]?.until??0);
    slot(id,dayShift(date,-3),'09:00');
    slot(id,dayShift(date,-1),'09:00');
    slot(id,date,'18:00');
    for(let d=date<today?today:date;d<end;d=dayShift(d,1)) slot(id,d,'09:00');
  }
  if(prefs.payments) {
    for(const item of ledger.loans) if(item.totalAmount>item.settledAmount)
      payment(dueKey({kind:'loan',item}),item.expectedDate);
    for(const item of ledger.commitments)
      for(const p of upcomingPeriods(item,ledger.transactions,today,dayShift(end,2)))
        payment(dueKey({kind:'commitment',item,month:p.month,installment:p.number}),p.date);
  }
  return [...times].sort((a,b)=>a-b);
}
