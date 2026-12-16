import {visibleTimer} from '../utils/visibleTimer';
import {merchants} from '../utils/quickEntry';
import {CalculatorPanel,VoiceEntry} from './EntryTools';
import {localStamp,offsetLabel,resolveStamp} from '../utils/transactionTime';
import {useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {Calculator, Delete, Star, X} from 'lucide-react';
import {type LedgerSettings, type Transaction, type TransactionType} from '../types/finance';
import {keypad, parseTags, popularCategories, type Draft, type Entry} from '../utils/entries';
import {paise} from '../utils/ledger';

interface Props {
  editingTransaction: Transaction | null;
  draft: Draft;
  transactions: Transaction[];
  settings: LedgerSettings;
  onClose: () => void;
  onSave: (entry: Entry) => void;
}

const field = 'mt-1 block w-full min-w-0 rounded-lg border border-hairline bg-surface px-3 h-11 text-base text-ink focus:border-accent';
const label = 'block min-w-0 text-xs font-medium text-ink-muted';
const methods = ['Cash','UPI','Debit card','Credit card','Bank transfer','Cheque','Wallet','Other'];
function choices(items:string[], selected:string) {
  return [...new Set([...items, selected].filter(Boolean))].map(item=><option key={item}>{item}</option>);
}

export function TransactionModal({editingTransaction: edit, draft, transactions, settings, onClose, onSave}:Props) {
  const seed = edit ?? draft.copy;
  const pastPayment=!!(edit?.loanId || edit?.commitmentId);
  const [type,setType] = useState<TransactionType>(seed?.type ?? draft.type ?? 'expense');
  const options = type === 'income' ? settings.incomeCategories : settings.expenseCategories;
  const popular = useMemo(()=>popularCategories(transactions,options,type),[transactions,options,type]);
  const [amount,setAmount] = useState(seed ? String(seed.amount/100) : '');
  const [title,setTitle] = useState(seed?.title ?? '');
  const [category,setCategory] = useState(seed?.category ?? popular[0]);
  const [account,setAccount] = useState(seed?.account ?? settings.accounts[0]);
  const [toAccount,setToAccount] = useState(seed?.toAccount ?? settings.accounts.find(a=>a!==account) ?? '');
  const [clock,setClock] = useState(()=>localStamp());
  const [chosenDate,setDate] = useState(edit?.date ?? draft.date);
  const [chosenTime,setTime] = useState(edit ? edit.time ?? '' : undefined);
  const date = chosenDate ?? clock.date;
  const time = chosenTime ?? clock.time;
  const unchanged = edit && edit.date===date && edit.time===time;
  const offset = unchanged ? edit.utcOffsetMinutes : -new Date(date+'T'+time+':00').getTimezoneOffset();

  useEffect(()=>{
    if (chosenDate!==undefined && chosenTime!==undefined) return;
    const refresh=()=>{
      const next=localStamp();
      setClock(prev=>prev.date===next.date && prev.time===next.time && prev.utcOffsetMinutes===next.utcOffsetMinutes ? prev : next);
    };
    return visibleTimer(refresh,1000);
  },[chosenDate,chosenTime]);
  const [notes,setNotes] = useState(seed?.notes ?? '');
  const [tags,setTags] = useState(seed?.tags?.join(', ') ?? '');
  const [method,setMethod] = useState(seed?.paymentMethod ?? '');
  const [favourite,setFavourite] = useState(edit?.favourite ?? false);
  const [tool,setTool]=useState('');
  const recent=useMemo(()=>merchants(transactions,type,options),[transactions,type,options]);
  const matches=recent.filter(m=>m.title.toLowerCase().includes(title.trim().toLowerCase())).slice(0,4);
  const [pad,setPad] = useState(false);
  const [error,setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(()=>{
    const node = dialog.current!;
    node.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!window.matchMedia('(pointer: coarse)').matches) input.current?.focus();
    return ()=>{ node.close(); document.body.style.overflow = previous; };
  },[]);

  function switchType(next:TransactionType) {
    if (next === type) return;
    setType(next);
    setTool("");
    setError('');
    const list = next === 'income' ? settings.incomeCategories : settings.expenseCategories;
    setCategory(popularCategories(transactions,list,next)[0]);
    if (next === 'transfer' && account === toAccount)
      setToAccount(settings.accounts.find(a=>a!==account) ?? '');
  }

  function submit(event:FormEvent) {
    event.preventDefault();
    if(tool) return;
    if (!/^\d{1,12}(\.\d{0,2})?$/.test(amount) || Number(amount)<=0)
      return setError('Enter a positive amount with up to two decimal places.');
    if (type==='transfer' && (!toAccount || account===toAccount))
      return setError('Choose two different accounts. Add another account in Settings if needed.');
    if (!date || !account) return setError('Choose a date and account.');
    const now=new Date();
    const current=localStamp(now);
    let stamp;
    try {
      stamp=resolveStamp(chosenDate??current.date,chosenTime??current.time,edit,now);
    } catch (err) {
      return setError(err instanceof Error ? err.message : 'Check the transaction time.');
    }
    const transfer = type==='transfer';
    const list = parseTags(tags);
    onSave({
      id:edit?.id, type, amount:paise(Number(amount)), ...stamp, account,
      title:title.trim() || (transfer ? 'Transfer to '+toAccount : category),
      category:transfer ? 'Transfer' : category, toAccount:transfer ? toAccount : undefined,
      notes:notes.trim() || undefined, tags:list.length ? list : undefined,
      paymentMethod:method || undefined, favourite:favourite || undefined
    });
    onClose();
  }

  return <dialog ref={dialog} aria-labelledby="tx-modal-title" onCancel={onClose}
    className="m-auto mb-0 sm:mb-auto w-full max-w-lg max-h-[95dvh] rounded-t-2xl sm:rounded-2xl bg-surface text-ink shadow-xl backdrop:bg-black/50">
    <form onSubmit={submit} className="flex flex-col max-h-[95dvh]">
      <header className="flex items-center gap-2 px-4 py-2 border-b border-hairline">
        <h2 id="tx-modal-title" className="flex-1 font-display text-xl font-semibold">{edit ? 'Edit transaction' : draft.copy ? 'Repeat entry' : 'New entry'}</h2>
        <button type="button" aria-label="Favourite" aria-pressed={favourite} onClick={()=>setFavourite(!favourite)} className="p-3">
          <Star size={20} fill={favourite ? 'currentColor' : 'none'}/>
        </button>
        <button type="button" onClick={onClose} aria-label="Close dialog" className="p-3"><X size={20}/></button>
      </header>
      <div className="overflow-y-auto overscroll-contain p-4 space-y-4">
        {pastPayment && <p className="text-xs text-ink-muted">{edit?.loanId
          ? 'This payment belongs to a removed loan. It stays classified as loan principal.'
          : 'This payment belongs to a removed schedule. Its original payment period is preserved.'}</p>}
        <div className="grid grid-cols-3 rounded-xl bg-paper p-1">
          {(['expense','income','transfer'] as const).map(t=><button key={t} type="button" aria-pressed={type===t}
            disabled={pastPayment && t!==type} onClick={()=>switchType(t)} className="disabled:opacity-40 capitalize h-10 text-sm rounded-lg aria-pressed:bg-accent aria-pressed:text-white">{t}</button>)}
        </div>
        <div className="flex items-center gap-2 border-b border-hairline pb-2">
          <span className="text-2xl text-ink-muted">₹</span>
          <input id="tx-amount" ref={input} aria-label="Amount in rupees" inputMode="decimal" placeholder="0.00"
            className="w-full min-w-0 text-3xl font-mono font-semibold outline-none" value={amount}
            onFocus={()=>setPad(false)} onChange={e=>{setAmount(e.target.value);setError('');}}/>
          <button type="button" aria-label="Numeric keypad" aria-expanded={pad} onClick={()=>{setTool("");setPad(!pad);}} className="rounded-lg bg-paper p-3"><Calculator size={20}/></button>
        </div>
        <div className="flex gap-2 text-sm">
          {['Calculator & split','Voice entry'].map(name=><button key={name} type="button"
            className="rounded-lg bg-paper px-3 min-h-11 aria-expanded:text-accent aria-expanded:font-semibold"
            aria-expanded={tool===name} onClick={()=>{setPad(false);setTool(tool===name?'':name);}}>
            {tool===name?'Close ':''}{name}
          </button>)}
        </div>
        {tool==='Calculator & split' && <CalculatorPanel amount={amount} apply={value=>{
          setAmount(value);setError('');setTool('');
        }}/>}
        {tool==='Voice entry' && <VoiceEntry apply={(value,description)=>{
          setAmount(value);setError('');setTool('');
          if(description){
            setTitle(description);
            const match=recent.find(m=>m.title.toLowerCase()===description.toLowerCase());
            if(match) setCategory(match.category);
          }
        }}/>}
        {pad && <div className="grid grid-cols-4 gap-1.5">
          {['1','2','3','Backspace','4','5','6','Clear','7','8','9','.','0','00','Done'].map(k=>
            <button type="button" key={k} aria-label={k} className={'h-11 rounded-lg bg-paper font-mono flex justify-center items-center '+(k==='Done'?'col-span-2':'')}
              onClick={()=>{setError(''); if(k==='Done') setPad(false); else setAmount(v=>keypad(v,k));}}>
              {k==='Backspace'?<Delete size={18}/>:k}
            </button>)}
        </div>}
        {type!=='transfer' && <div className="flex flex-wrap gap-1.5" aria-label="Frequent categories">
          {popular.map(name=><button type="button" key={name} aria-pressed={category===name} onClick={()=>setCategory(name)}
            className="rounded-full border border-hairline px-3 py-2 text-xs aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white">{name}</button>)}
        </div>}
        <div className="grid grid-cols-2 gap-3">
          {type!=='transfer' && <label className={label}>Category
            <select id="tx-category" className={field} value={category} onChange={e=>setCategory(e.target.value)}>{choices(options,category)}</select>
          </label>}
          <label className={label}>{type==='transfer'?'From account':'Account'}
            <select id={type==='transfer'?'tx-from-account':'tx-account'} className={field} value={account}
              onChange={e=>{const next=e.target.value;if(next===toAccount)setToAccount(account);setAccount(next);}}>
              {choices(settings.accounts,account)}
            </select>
          </label>
          {type==='transfer' && <label className={label}>To account
            <select id="tx-to-account" className={field} value={toAccount} onChange={e=>setToAccount(e.target.value)}>
              {choices(settings.accounts.filter(a=>a!==account),toAccount)}
            </select>
          </label>}
          <label className={label}>Payment method
            <select id="tx-method" className={field} value={method} onChange={e=>setMethod(e.target.value)}>
              <option value="">Unspecified</option>{choices(methods,method)}
            </select>
          </label>
          <label className={label}>Time
            <input id="tx-time" type="time" className={field} required={!edit || !!edit.time} value={time}
              onChange={e=>{setTime(e.target.value); setDate(date); setError('');}}/>
          </label>
          <label className={label}>Date
            <input id="tx-date" type="date" className={field} required value={date} onChange={e=>{setDate(e.target.value); setError('');}}/>
          </label>
          <div className="self-end text-xs text-ink-muted">
            <button type="button" className="underline font-medium text-ink py-1" onClick={()=>{
              setClock(localStamp()); setDate(undefined); setTime(undefined); setError('');
            }}>Use current date and time</button>
            <p>{!time ? 'Time unknown' : Number.isFinite(offset) ? offsetLabel(offset) : ''}</p>
          </div>
        </div>
        <label className={label}>Description (optional)
          <input id="tx-title" className={field} maxLength={80} placeholder={type==='transfer'?'Transfer to '+toAccount:category} value={title} onChange={e=>setTitle(e.target.value)}/>
        </label>
        {!!matches.length && <div className="space-y-1">
          <p className={label}>{title?'Suggested descriptions and categories':'Recent merchants'}</p>
          <div className="flex gap-2 flex-wrap">
            {matches.map(m=><button type="button" key={m.title} className="rounded-lg bg-paper text-sm px-3 py-2 min-h-11 max-w-full break-words text-left"
              onClick={()=>{setTitle(m.title);setCategory(m.category);}}>
              {m.title} · <span className="text-ink-muted">{m.category}</span>
            </button>)}
          </div>
        </div>}
        <label className={label}>Tags<input id="tx-tags" className={field} placeholder="work, travel" value={tags} maxLength={160} onChange={e=>setTags(e.target.value)}/></label>
        <label className={label}>Notes<textarea id="tx-notes" className={field+' py-2'} rows={1} maxLength={240} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
      </div>
      <footer className="p-3 border-t border-hairline">
        {error && <p role="alert" className="mb-2 text-sm text-carmine">{error}</p>}
        <button type="submit" disabled={!!tool} className="disabled:opacity-50 w-full rounded-xl bg-accent py-3 text-white font-medium">{edit?'Save changes':'Save '+type}</button>
      </footer>
    </form>
  </dialog>;
}
