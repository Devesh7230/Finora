import type {LedgerState} from '../types/finance.ts';
import {formatMonthLabel} from '../types/finance.ts';
import {localStamp} from './transactionTime.ts';
import {dueKey,upcomingPeriods,shiftPeriod,type DueItem} from './payments.ts';
import {emptyPlan,monthlyReport,spendingLimits} from './planning.ts';

export const reminderKey='finora-reminders-v1';
export const defaults={
  slots:['09:00','13:00','18:00','22:00'].map(time=>({time,enabled:false})),
  payments:true, budgets:true, backups:true, summaries:true, threshold:25,
  quiet:false, from:'23:00', until:'07:00'
};
export type Preferences=typeof defaults;
export interface Mark {through:string; until?:number; action:string; at:number}
export interface Memory {prefs:Preferences; marks:Record<string,Mark>}
export interface Notice {
  id:string; date:string; title:string; stage:string; due?:DueItem;
  kind:'payment'|'entry'|'budget'|'backup'|'summary';
  amount?:number; income?:number; expense?:number;
  active?:boolean; snoozed?:number;
}

export function quietAt(time:string,p:Preferences) {
  if(!p.quiet || p.from===p.until) return false;
  return p.from<p.until ? time>=p.from && time<p.until : time>=p.from || time<p.until;
}
export function dayShift(date:string,n:number) {
  const d=new Date(date+'T12:00:00Z');
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}

// A late daily prompt can be snoozed into tomorrow. Today's own action wins.
export function entryMark(marks:Memory['marks'],date:string):Mark|undefined {
  const current=marks['entry:'+date];
  if(current) return current;
  const previous=marks['entry:'+dayShift(date,-1)];
  return previous?.until && localStamp(new Date(previous.until)).date===date?previous:undefined;
}

export function paymentStage(date:string,today:string,time:string) {
  if(date>today) {
    for(const days of [1,3]) {
      const warning=dayShift(date,-days);
      if(warning<today || (warning===today && time>='09:00')) return warning+'T09:00';
    }
    return '';
  }
  if(date===today) return time>='18:00'?today+'T18:00':time>='09:00'?today+'T09:00':'';
  return time>='09:00'?today+'T09:00':'';
}

export function notifications(ledger:LedgerState,memory:Memory,now:Date,verifiedAt=ledger.settings.lastBackupAt) {
  const {date:today,time}=localStamp(now);
  const month=today.slice(0,7);
  const end=dayShift(today,30);
  const {prefs,marks}=memory;
  const quiet=quietAt(time,prefs);
  const {transactions,loans,commitments,settings}=ledger;
  const result:Notice[]=[];
  function add(n:Notice,mark:Mark|undefined=marks[n.id]) {
    const snoozed=mark?.until && mark.until>now.getTime()?mark.until:undefined;
    const ready=mark?.until ? !snoozed : !!n.stage && (!mark || mark.through<n.stage);
    result.push({...n,snoozed,active:!quiet && ready && (n.kind!=='payment'||prefs.payments)});
  }
  function payment(due:DueItem,date:string,title:string,amount:number) {
    if(date>end) return;
    add({id:dueKey(due),kind:'payment',due,date,title,amount,stage:paymentStage(date,today,time)});
  }
  for(const item of loans) {
    const remaining=item.totalAmount-item.settledAmount;
    if(remaining>0) payment({kind:'loan',item},item.expectedDate,
      (item.direction==='taken'?'Repay ':'Receive from ')+item.person,remaining);
  }
  for(const item of commitments) {
    for(const p of upcomingPeriods(item,transactions,today,end)) {
      payment({kind:'commitment',item,month:p.month,installment:p.number},p.date,
        item.title+(p.number?' #'+p.number:''),item.amount);
    }
  }
  const latest=prefs.slots.filter(slot=>slot.enabled && slot.time<=time).map(slot=>slot.time).sort().at(-1);
  const entry=entryMark(marks,today);
  const snoozeTime=entry?.until?localStamp(new Date(entry.until)).time:undefined;
  if((latest || snoozeTime) && prefs.slots.some(s=>s.enabled)) {
    add({id:'entry:'+today,kind:'entry',date:today,title:'Have you recorded your transactions?',
      stage:today+'T'+(latest && latest>(snoozeTime??'')?latest:snoozeTime)},entry);
  }
  const plan=settings.plan??emptyPlan;
  if(prefs.budgets) for(const b of spendingLimits(plan,transactions,month,today)) {
    const level=b.spent>=b.limit?100:b.spent*5>=b.limit*4?80:0;
    if(level) add({id:'budget:'+JSON.stringify([month,b.category,b.limit]),kind:'budget',date:today,
      title:(level===100?'Spending limit reached':'80% of budget used')+' · '+(b.category||'All expenses'),
      amount:b.spent,stage:month+(level===100?'-2':'-1')});
  }
  const last=Date.parse(verifiedAt??'')||0;
  const count=transactions.filter(t=>Date.parse(t.createdAt)>last).length;
  const hasData=transactions.length+loans.length+commitments.length+Object.keys(settings.openingBalances).length+
    plan.goals.length+plan.budgets.length+plan.cards.length>0;
  if(prefs.backups && hasData && (!last || now.getTime()-last>=7*86400000 || count>=prefs.threshold)) {
    add({id:'backup:'+last,kind:'backup',date:today,stage:today,
      title:count>=prefs.threshold?count+' new entries since backup':'Keep a backup outside this browser'});
  }
  const previous=shiftPeriod(month,-1);
  if(prefs.summaries && transactions.some(t=>t.date.startsWith(previous+'-'))) {
    const report=monthlyReport(transactions,previous);
    add({id:'summary:'+previous,kind:'summary',date:month+'-01',stage:month,
      title:formatMonthLabel(previous)+' summary',income:report.income,expense:report.expense,amount:report.net});
  }
  return result.sort((a,b)=>a.date.localeCompare(b.date));
}
