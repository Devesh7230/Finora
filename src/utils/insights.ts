import {dueDate,forecast,monthlyReport,type Books} from './planning.ts';
import {shiftPeriod} from './payments.ts';

export function financialHealth(books:Books,today:string) {
  const month=today.slice(0,7);
  const end=dueDate(month,31);
  const days=Number(end.slice(-2))-Number(today.slice(-2))+1;
  const outlook=forecast(books,today,end);
  const actual=monthlyReport(books.transactions.filter(t=>t.date<=today),month);
  const budget=books.settings.plan?.budgets.find(b=>b.month===month && !b.category)?.limit;
  let incoming=0,outgoing=0,expenses=0,overdue=0;
  for(const event of outlook.events) {
    if(event.amount>=0) incoming+=event.amount;
    else {
      outgoing-=event.amount;
      if(event.date<today) overdue-=event.amount;
      if(event.kind!=='Loan' && !event.principal) expenses-=event.amount;
    }
  }
  const available=outlook.balance-outgoing;
  const remaining=budget===undefined?null:budget-actual.expense-expenses;
  const allowance=Math.floor(Math.max(0,Math.min(available,remaining??available))/days);
  return {end,days,balance:outlook.balance,actual,incoming,outgoing,overdue,available,remaining,
    allowance,projected:outlook.projected};
}

export function spendingPatterns(books:Books,month:string,today:string) {
  const months=[-3,-2,-1,0].map(n=>shiftPeriod(month,n));
  const current=month===today.slice(0,7);
  const cutoff=current?today:dueDate(month,31);
  const subscriptions=new Set(books.commitments.filter(c=>c.kind==='subscription').map(c=>c.id));
  const trend=months.map(period=>({period,paid:0}));
  const samples=new Map<string,number[]>();
  const daily=new Map<string,number>();
  const selected=[];
  for(const t of books.transactions) {
    if(t.date<months[0]+'-01' || t.date>cutoff || t.type!=='expense' || t.loanId) continue;
    const period=t.date.slice(0,7);
    if(t.subscriptionPayment || (t.commitmentId && subscriptions.has(t.commitmentId))) {
      const point=trend.find(p=>p.period===period);
      if(point) point.paid+=t.amount;
    }
    if(period===month) {
      daily.set(t.date,(daily.get(t.date)??0)+t.amount);
      if(!t.commitmentId) selected.push(t);
    } else if(!t.commitmentId) {
      const values=samples.get(t.category)??[];
      values.push(t.amount);
      samples.set(t.category,values);
    }
  }
  const medians=new Map<string,number>();
  for(const [name,values] of samples) {
    if(values.length<5) continue;
    values.sort((a,b)=>a-b);
    const mid=Math.floor(values.length/2);
    medians.set(name,values.length%2?values[mid]:Math.round((values[mid-1]+values[mid])/2));
  }
  const unusual=selected.flatMap(t=>{
    const median=medians.get(t.category);
    return median && t.amount>=3*median?[{entry:t,median}]:[];
  }).sort((a,b)=>b.entry.amount-a.entry.amount);
  const peak=[...daily].sort((a,b)=>b[1]-a[1])[0];
  const categories=[...monthlyReport(books.transactions.filter(t=>t.date<=cutoff),month).categories]
    .sort((a,b)=>b[1]-a[1]);
  return {trend,unusual,peak,categories,activeDays:daily.size,cutoff,
    comparable:selected.some(t=>medians.has(t.category))};
}
