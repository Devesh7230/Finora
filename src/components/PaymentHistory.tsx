import {useState} from 'react';
import {formatINR,formatMonthLabel,formatShortDate,getTodayIso,type LoanRecord,type RecurringCommitment,type Transaction} from '../types/finance';
import {clockLabel,newestFirst} from '../utils/transactionTime';
import {period,schedule,type PaymentRequest} from '../utils/payments';

export interface PaymentActions {
  onPayment:(request:PaymentRequest)=>void;
  onReverse:(id:string)=>void;
  onStart:(id:string,month:string)=>void;
}

type Props=PaymentActions & {transactions:Transaction[]} & ({loan:LoanRecord;item?:never}|{item:RecurringCommitment;loan?:never});

export function PaymentHistory({loan,item,transactions,onPayment,onReverse,onStart}:Props) {
  const [month,setMonth]=useState('');
  const [first,setFirst]=useState('');
  const rows=transactions.filter(t=>loan?t.loanId===loan.id:t.commitmentId===item!.id).sort(newestFirst);
  const emi=item?.kind==='emi'?item:null;
  const plan=emi?.startMonth?schedule(emi,rows):null;
  const selected=plan?.unpaid.find(p=>p.month===month)??plan?.unpaid[0];
  const today=getTodayIso();
  const overdue=plan?.unpaid.filter(p=>p.date<today).length??0;
  const opening=loan?loan.settledAmount-rows.reduce((s,t)=>s+t.amount,0):0;
  return <div className="space-y-3 text-sm">
    {emi && !emi.startMonth && <form className="space-y-2 rounded-lg bg-paper p-3" onSubmit={e=>{
      e.preventDefault();
      const preview=schedule({...emi,startMonth:first},rows);
      if(!preview) return alert('The month conflicts with recorded installments. Check the first due month and linked payments.');
      if(confirm('Keep '+preview.opening+' initial installments as paid and use recorded months for '+rows.length+' linked payments?')) onStart(emi.id,first);
    }}>
      <label>First EMI due month
        <input className="block rounded border border-hairline p-2 bg-surface w-full" type="month" required value={first} onChange={e=>setFirst(e.target.value)}/>
      </label>
      <p className="text-xs text-ink-muted">Older schedule. Confirm its first month to track arrears and pay ahead. Existing progress stays intact.</p>
      <button className="underline">Confirm schedule</button>
    </form>}
    {emi && plan && selected && <>
      <p className="font-medium">Next unpaid · {formatShortDate(plan.unpaid[0].date)} {overdue>0 && <span className="text-carmine"> · {overdue} overdue</span>}</p>
      <label>Installment to record
        <select className="w-full rounded-lg border border-hairline bg-paper p-2" value={selected.month} onChange={e=>setMonth(e.target.value)}>
          {plan.unpaid.map(p=><option key={p.month} value={p.month}>#{p.number} · {formatShortDate(p.date)} · {p.date<today?'Overdue':p.date===today?'Today':'Upcoming'}</option>)}
        </select>
      </label>
      <button className="rounded-lg bg-accent text-white px-4 py-3" onClick={()=>onPayment({due:{kind:'commitment',item:emi,month:selected.month,installment:selected.number}})}>
        {selected.date>today?'Record early payment':'Record installment'}
      </button>
    </>}
    <details>
      <summary className="cursor-pointer py-2 font-medium">Payment history ({rows.length})</summary>
      {opening>0 && <p>Progress without ledger entries · {formatINR(opening)}</p>}
      {emi && (emi.paidInstallments??0)>rows.length && <p>{(emi.paidInstallments??0)-rows.length} installments paid before tracking</p>}
      {!rows.length && <p className="text-xs text-ink-muted">No linked payments yet.</p>}
      {rows.map(t=><div key={t.id} className="py-3 border-t border-hairline space-y-1">
        <div className="flex justify-between gap-2">
          <strong>{formatINR(t.amount)}</strong>
          {item && <span>For {formatMonthLabel(period(t))}</span>}
        </div>
        <p className="text-xs text-ink-muted">{formatShortDate(t.date)} · {clockLabel(t.time)} · {t.account}</p>
        <div className="flex gap-5">
          <button className="py-2 underline" onClick={()=>onPayment({edit:t,due:loan?{kind:'loan',item:loan}:{kind:'commitment',item:item!,month:period(t)}})}>Correct</button>
          <button className="py-2 underline text-carmine" onClick={()=>{if(confirm('Reverse this payment? Its ledger entry will be removed and progress adjusted.')) onReverse(t.id);}}>Reverse</button>
        </div>
      </div>)}
    </details>
  </div>;
}
