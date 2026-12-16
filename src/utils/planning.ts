import {upcomingPeriods} from './payments.ts';
import {effectiveDueDay, type Plan, type LedgerState, type Transaction} from '../types/finance.ts';
import {balances, paise} from './ledger.ts';

export const emptyPlan:Plan = {budgets:[],goals:[],cards:[]};
export type Books = Pick<LedgerState,'settings'|'transactions'|'loans'|'commitments'>;

export function convertPlan(plan:Plan, convert:(amount:number)=>number):Plan {
  return {
    budgets:plan.budgets.map(b=>({...b,limit:convert(b.limit)})),
    goals:plan.goals.map(g=>({...g,target:convert(g.target),saved:convert(g.saved)})),
    cards:plan.cards.map(c=>({...c,limit:convert(c.limit)}))
  };
}

export function readPlan(plan:Plan,accounts:string[]):Plan {
  const text=(v:unknown)=>typeof v==='string' && !!v.trim();
  const money=(v:unknown)=>typeof v==='number' && Number.isFinite(v) && v>0;
  if (!Array.isArray(plan.budgets) || !Array.isArray(plan.goals) || !Array.isArray(plan.cards) ||
      plan.budgets.some(b=>!/^\d{4}-(0[1-9]|1[012])$/.test(b.month) || typeof b.category!=='string' || !money(b.limit)) ||
      plan.goals.some(g=>!text(g.name) || !money(g.target) || (g.saved!==0 && !money(g.saved))) ||
      plan.cards.some(c=>!accounts.includes(c.account) || !money(c.limit) || !Number.isInteger(c.dueDay) || c.dueDay<1 || c.dueDay>31) ||
      new Set(plan.budgets.map(b=>b.month+'|'+b.category)).size!==plan.budgets.length ||
      new Set(plan.goals.map(g=>g.name)).size!==plan.goals.length ||
      new Set(plan.cards.map(c=>c.account)).size!==plan.cards.length) throw new Error('Invalid plan');
  return convertPlan(plan,paise);
}

export function monthlyReport(rows:Transaction[],month:string,through?:string) {
  let income=0, expense=0, principal=0;
  const categories=new Map<string,number>();
  for(const t of rows) {
    if(!t.date.startsWith(month+'-') || (through && t.date>through) || t.type==='transfer') continue;
    if(t.loanId) principal+=t.type==='income'?t.amount:-t.amount;
    else if(t.type==='income') income+=t.amount;
    else {
      expense+=t.amount;
      categories.set(t.category,(categories.get(t.category)??0)+t.amount);
    }
  }
  return {income,expense,principal,net:income-expense,categories};
}

export function spendingLimits(plan:Plan,rows:Transaction[],month:string,today:string) {
  const report=monthlyReport(rows,month,today);
  return plan.budgets.filter(b=>b.month===month).map(b=>({
    ...b, spent:b.category ? report.categories.get(b.category)??0 : report.expense
  }));
}

export function dueDate(month:string,day:number) {
  return month+'-'+String(effectiveDueDay(day,month)).padStart(2,'0');
}

export function forecast({settings,transactions,loans,commitments}:Books,today:string,through?:string) {
  const [y,m,d]=today.split('-').map(Number);
  const end=through??new Date(Date.UTC(y,m-1,d+29)).toISOString().slice(0,10);
  const accounts=balances(settings,transactions.filter(t=>t.date<=today));
  const balance=accounts.reduce((sum,a)=>sum+a.balance,0);
  const events:{date:string;title:string;amount:number;kind:string;principal?:boolean}[]=[];
  let netWorth=balance;
  for(const l of loans) {
    const left=Math.max(0,l.totalAmount-l.settledAmount);
    const amount=l.direction==='taken'?-left:left;
    netWorth+=amount;
    if(left && l.expectedDate<=end) events.push({date:l.expectedDate,title:l.person,amount,kind:'Loan'});
  }
  for(const t of transactions) {
    if(t.date>today && t.date<=end && t.type!=='transfer')
      events.push({date:t.date,title:t.title,amount:t.type==='income'?t.amount:-t.amount,kind:'Dated entry',principal:!!t.loanId});
  }
  for(const c of commitments) {
    for(const p of upcomingPeriods(c,transactions,today,end)) {
      events.push({date:p.date,title:c.title+(p.number?' #'+p.number:''),amount:c.kind==='salary'?c.amount:-c.amount,kind:c.kind==='emi'?'EMI':c.kind});
    }
  }
  for(const card of settings.plan?.cards??[]) {
    if(!accounts.some(a=>a.name===card.account && a.balance<0)) continue;
    for(let offset=0;offset<=2;offset++) {
      const ym=new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7);
      const date=dueDate(ym,card.dueDay);
      if(date>=today && date<=end) events.push({date,title:card.account,amount:0,kind:'Card due'});
    }
  }
  events.sort((a,b)=>a.date.localeCompare(b.date));
  const projected=events.reduce((sum,event)=>sum+event.amount,balance);
  return {accounts,balance,netWorth,events,projected,end};
}
