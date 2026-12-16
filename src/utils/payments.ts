import {effectiveDueDay,type LedgerState,type LoanRecord,type RecurringCommitment,type Transaction} from '../types/finance.ts';

export type DueItem =
  | {kind:'loan';item:LoanRecord}
  | {kind:'commitment';item:RecurringCommitment;month:string;installment?:number};
export type PaymentRequest={due:DueItem;edit?:Transaction};
export type PaymentInput=Pick<Transaction,'account'|'date'|'time'|'utcOffsetMinutes'|'amount'> & {progressOnly?:boolean};

export function dueKey(due:DueItem) {
  return due.kind==='loan'?'loan:'+due.item.id:'comm:'+due.item.id+':'+due.month;
}

export const period=(t:Transaction)=>t.dueMonth??t.date.slice(0,7);
export const validMonth=(value:unknown):value is string=>typeof value==='string' && /^[1-9]\d{3}-(0[1-9]|1[012])$/.test(value);

export function shiftPeriod(month:string,delta:number) {
  const [y,m]=month.split('-').map(Number);
  const n=y*12+m-1+delta;
  return Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0');
}

export function installmentDate(c:RecurringCommitment,month:string) {
  return month+'-'+String(effectiveDueDay(c.dayOfMonth,month)).padStart(2,'0');
}

// Opening progress covers the first N installments without inventing transactions.
export function schedule(c:RecurringCommitment,rows:Transaction[]) {
  const start=c.startMonth;
  const count=c.totalInstallments??0;
  const paid=c.paidInstallments??0;
  if(c.kind!=='emi'||!validMonth(start)||!Number.isInteger(count)||count<1||count>1200 ||
    !Number.isInteger(paid)||paid<0||paid>count||!validMonth(shiftPeriod(start,count-1))) return null;
  const linked=rows.filter(t=>t.commitmentId===c.id);
  const opening=paid-linked.length;
  const months=new Set(linked.map(period));
  if(opening<0 || (c.openingPaid!==undefined && opening!==c.openingPaid) || months.size!==linked.length || linked.some(t=>t.amount!==c.amount || t.type!=='expense')) return null;
  const periods=Array.from({length:count},(_,i)=>{
    const month=shiftPeriod(start,i);
    return {number:i+1,month,date:installmentDate(c,month),paid:i<opening||months.has(month)};
  });
  if(periods.filter(p=>p.paid).length!==paid) return null;
  return {periods,opening,unpaid:periods.filter(p=>!p.paid)};
}

export function payable(c:RecurringCommitment,month:string,rows:Transaction[]) {
  if(!validMonth(month) || (c.firstDueMonth && month<c.firstDueMonth)) return false;
  if(c.kind==='emi' && c.startMonth) return !!schedule(c,rows)?.unpaid.some(p=>p.month===month);
  return c.lastLoggedMonth!==month &&
    (c.kind!=='emi'||(c.paidInstallments??0)<(c.totalInstallments??1)) &&
    !rows.some(t=>t.commitmentId===c.id && period(t)===month);
}

export function recordPayment(state:LedgerState,request:PaymentRequest,input:PaymentInput,id:string,now:string):LedgerState {
  const {due,edit}=request;
  const {progressOnly,...payment}=input;
  if(!Number.isSafeInteger(payment.amount)||payment.amount<=0) return state;
  if(edit && !state.transactions.some(t=>t.id===edit.id && t.updatedAt===edit.updatedAt)) return state;
  if(!edit && state.transactions.some(t=>t.id===id)) return state;
  const base={...edit,...payment,id:edit?.id??id,createdAt:edit?.createdAt??now,updatedAt:now};
  function write(tx:Transaction) {
    return edit?state.transactions.map(t=>t.id===edit.id?tx:t):[tx,...state.transactions];
  }
  if(due.kind==='loan') {
    const loan=state.loans.find(l=>l.id===due.item.id);
    if(!loan || loan.settledAmount!==due.item.settledAmount || (edit && (edit.loanId!==loan.id||progressOnly))) return state;
    const settledAmount=loan.settledAmount-(edit?.amount??0)+payment.amount;
    if(settledAmount>loan.totalAmount || settledAmount<0) return state;
    const taken=loan.direction==='taken';
    return {...state,
      loans:state.loans.map(l=>l===loan?{...l,settledAmount}:l),
      transactions:progressOnly?state.transactions:write({...base,loanId:loan.id,
        type:taken?'expense':'income',category:'Loan principal',notes:loan.notes,
        title:(taken?'Loan Repayment to ':'Loan Received from ')+loan.person})
    };
  }
  const c=state.commitments.find(c=>c.id===due.item.id);
  if(!c || payment.amount!==c.amount || !validMonth(due.month)) return state;
  if(edit ? edit.commitmentId!==c.id || period(edit)!==due.month : !payable(c,due.month,state.transactions)) return state;
  return {...state,
    commitments:edit?state.commitments:state.commitments.map(item=>item!==c?item:{
      ...c,lastLoggedMonth:due.month,
      paidInstallments:c.kind==='emi'?(c.paidInstallments??0)+1:c.paidInstallments
    }),
    transactions:write({...base,commitmentId:c.id,subscriptionPayment:c.kind==='subscription'||undefined,dueMonth:due.month,type:c.kind==='salary'?'income':'expense',
      category:c.category,title:c.title,notes:c.notes})
  };
}

// A schedule without a known start retains the legacy current-month behaviour.
export function upcomingPeriods(item:RecurringCommitment,rows:Transaction[],today:string,end:string) {
  const dates:{month:string;date:string;number?:number}[]=[];
  if(item.kind==='emi' && item.startMonth)
    return (schedule(item,rows)?.unpaid??[]).filter(p=>p.date<=end);
  let left=item.kind==='emi'?(item.totalInstallments??1)-(item.paidInstallments??0):Infinity;
  const first=item.kind!=='emi' && validMonth(item.firstDueMonth)?item.firstDueMonth:today.slice(0,7);
  const logged=new Set(rows.filter(t=>t.commitmentId===item.id).map(period));
  if(item.lastLoggedMonth) logged.add(item.lastLoggedMonth);
  const last=end.slice(0,7);
  for(let month=first;month<=last && validMonth(month) && left>0;month=shiftPeriod(month,1)) {
    if(logged.has(month)) continue;
    const date=installmentDate(item,month);
    if(date>end) break;
    dates.push({month,date});
    left--;
  }
  return dates;
}
