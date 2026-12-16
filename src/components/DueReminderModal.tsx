import {visibleTimer} from '../utils/visibleTimer';
import {Snooze} from './NotificationCentre';
import {useState,useRef,useEffect,type FormEvent} from 'react';
import {formatINR,formatShortDate,formatMonthLabel} from '../types/finance';
import {installmentDate,type PaymentInput,type PaymentRequest} from '../utils/payments';
import {localStamp,resolveStamp} from '../utils/transactionTime';
import {paise} from '../utils/ledger';

interface Props {
  accounts:string[];
  request:PaymentRequest;
  automatic:boolean;
  onPaid:(input:PaymentInput)=>void;
  onSnooze:(until:number)=>void;
  onUnpaid:()=>void;
  onClose:()=>void;
}

export function DueReminderModal({accounts,request,automatic,onPaid,onUnpaid,onClose,onSnooze}:Props) {
  const {due,edit}=request;
  const loan=due.kind==='loan'?due.item:null;
  const recurring=due.kind==='commitment'?due.item:null;
  const incoming=loan?loan.direction==='given':recurring?.kind==='salary';
  const maximum=loan?loan.totalAmount-loan.settledAmount+(edit?.amount??0):recurring!.amount;
  const [account,setAccount]=useState(edit?.account??recurring?.account??accounts[0]);
  const [amount,setAmount]=useState(String((edit?.amount??maximum)/100));
  const [progressOnly,setProgressOnly]=useState(false);
  const [stamp,setStamp]=useState(()=>edit?{date:edit.date,time:edit.time??''}:localStamp());
  const [changed,setChanged]=useState(false);
  const [error,setError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const submitted=useRef(false);
  useEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{
    if(edit||changed) return;
    return visibleTimer(()=>setStamp(localStamp()),15000);
  },[edit,changed]);
  const date=due.kind==='commitment'?installmentDate(due.item,due.month):due.item.expectedDate;
  const field='block w-full min-w-0 rounded-lg bg-paper border border-hairline p-2 text-base';
  function submit(event:FormEvent) {
    event.preventDefault();
    if(submitted.current) return;
    try {
      const now=new Date();
      const value=paise(Number(amount));
      if(value<=0 || value>maximum) return setError('Enter a positive amount within the outstanding balance.');
      const when=changed||edit?resolveStamp(stamp.date,stamp.time,edit,now):localStamp(now);
      if(when.date>localStamp(now).date && when.date!==edit?.date) return setError('Record a completed payment using today or an earlier date.');
      submitted.current=true;
      onPaid({...when,amount:value,account,progressOnly});
    } catch(err) {setError(err instanceof Error?err.message:'Check payment details.');}
  }
  return <dialog ref={dialog} onCancel={onClose} aria-label="Record payment"
    className="m-auto mb-0 sm:mb-auto w-full max-w-md max-h-[94dvh] rounded-t-2xl sm:rounded-xl bg-surface text-ink backdrop:bg-black/50">
    <form className="p-5 space-y-4 text-sm" onSubmit={submit}>
      <h2 className="text-xl font-display font-semibold">{edit?'Correct payment':automatic?(incoming?'Have you received this?':'Have you paid this?'):'Record payment'}</h2>
      <section className="p-3 bg-paper rounded-lg space-y-1">
        <strong>{loan?.person??recurring?.title}</strong>
        <p className="text-xs text-ink-muted">{due.kind==='commitment' && due.item.kind==='emi'?'EMI · '+formatMonthLabel(due.month)+' · ':''}Due {formatShortDate(date)}</p>
        <p className="font-mono text-lg">{formatINR(maximum)} {loan && (edit?'available to allocate':'outstanding')}</p>
      </section>
      {loan && <>
        <label className="block">{incoming?'Amount received':'Amount paid'} (₹)
          <input required type="number" step="0.01" min="0.01" max={maximum/100} inputMode="decimal" className={field} value={amount} onChange={e=>setAmount(e.target.value)}/>
        </label>
        <div className="flex justify-between gap-3 text-xs">
          <button type="button" className="underline" onClick={()=>setAmount(String(maximum/100))}>Use full balance</button>
          <span>Remaining {formatINR(Math.max(0,maximum-Math.round(Number(amount)*100)))}</span>
        </div>
        {!edit && !automatic && <label className="block"><input type="checkbox" checked={progressOnly} onChange={e=>setProgressOnly(e.target.checked)}/> Update progress only, without a ledger entry</label>}
      </>}
      {!progressOnly && <>
        <label className="block">Settlement account
          <select className={field} value={account} required onChange={e=>setAccount(e.target.value)}>
            {[...new Set([...accounts,account])].map(name=><option key={name}>{name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0">Payment date<input className={field} type="date" required max={localStamp().date} value={stamp.date}
            onChange={e=>{setChanged(true);setStamp({...stamp,date:e.target.value});}}/></label>
          <label className="min-w-0">Payment time<input className={field} type="time" required={!edit||!!edit.time} value={stamp.time}
            onChange={e=>{setChanged(true);setStamp({...stamp,time:e.target.value});}}/></label>
        </div>
      </>}
      <p className="text-xs text-ink-muted">Confirm a payment already made. Finora does not move money.</p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="w-full rounded-lg bg-accent text-white py-3">{edit?'Save correction':progressOnly?'Update progress':incoming?'Received':'Paid'}</button>
      {automatic && <Snooze onSnooze={onSnooze}/>}
      <div className="flex justify-around">
        {automatic && <button type="button" className="p-2" onClick={onUnpaid}>{incoming?'Not received':'Unpaid'}</button>}
        <button type="button" className="p-2" onClick={onClose}>{automatic?'Later (1 hour)':'Cancel'}</button>
      </div>
    </form>
  </dialog>;
}
