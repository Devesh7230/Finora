import {useState} from 'react';
import {Bell,Settings2} from 'lucide-react';
import {formatINR,formatShortDate,type Transaction} from '../types/finance';
import {localStamp,newestFirst,clockLabel} from '../utils/transactionTime';
import {dayShift,quietAt,type Notice,type Preferences} from '../utils/reminders';
import type {Centre} from '../useReminders';

const panel='rounded-xl border border-hairline bg-surface p-4 space-y-3';
const field='bg-paper border border-hairline p-2 rounded-lg min-w-0';
const btn='rounded-lg border border-hairline text-xs px-3 py-2 min-h-10';
const primary='rounded-lg bg-accent text-white text-xs px-3 py-2 min-h-10';
type Actions={centre:Centre;open:(item:Notice)=>void};

export function Snooze({onSnooze}:{onSnooze:(until:number)=>void}) {
  const [custom,setCustom]=useState('');
  return <details className="text-sm">
    <summary className="cursor-pointer py-2">Snooze payment</summary>
    <div className="flex gap-2 flex-wrap">
      {[1,3].map(hours=><button key={hours} type="button" className={btn}
        onClick={()=>onSnooze(Date.now()+hours*3600000)}>{hours} {hours===1?'hour':'hours'}</button>)}
      <button type="button" className={btn} onClick={()=>onSnooze(new Date(dayShift(localStamp().date,1)+'T09:00').getTime())}>Tomorrow at 9</button>
      <input aria-label="Custom snooze" type="datetime-local" className={field+' w-full'} value={custom} onChange={e=>setCustom(e.target.value)}/>
      <button type="button" className={btn} onClick={()=>{
        const time=new Date(custom).getTime();
        if(!(time>Date.now())) return alert('Choose a future date and time.');
        onSnooze(time);
      }}>Set custom snooze</button>
    </div>
  </details>;
}

function PreferencesForm({centre}:{centre:Centre}) {
  const [p,set]=useState(centre.memory.prefs);
  const [message,setMessage]=useState('');
  function change(part:Partial<Preferences>){set({...p,...part});setMessage('');}
  return <details className={panel}>
    <summary className="cursor-pointer font-semibold"><Settings2 className="inline mr-2" size={17}/>Reminder settings</summary>
    <form className="text-sm space-y-4" onSubmit={event=>{
      event.preventDefault();
      const times=p.slots.filter(s=>s.enabled).map(s=>s.time);
      if(new Set(times).size!==times.length) return setMessage('Choose different times for enabled prompts.');
      if(p.quiet && p.from===p.until) return setMessage('Choose different quiet-hour start and end times.');
      centre.configure(p);
      setMessage('Reminder settings saved');
    }}>
      <h3 className="font-semibold">Daily entry prompts</h3>
      <div className="grid sm:grid-cols-2 gap-2">
        {p.slots.map((s,i)=>{
          const update=(patch:Partial<typeof s>)=>change({slots:p.slots.map((v,j)=>i===j?{...v,...patch}:v)});
          return <div key={i} className="flex justify-between gap-2">
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.enabled} onChange={e=>update({enabled:e.target.checked})}/>Prompt {i+1}</label>
            <input type="time" required className={field} aria-label={'Prompt time '+(i+1)} value={s.time} onChange={e=>update({time:e.target.value})}/>
          </div>;
        })}
      </div>
      <h3 className="font-semibold">Alerts</h3>
      {([['payments','Payment alerts and pop-ups'],['budgets','Budget usage at 80% and 100%'],['backups','Weekly and entry-count backup alerts'],['summaries','Previous month summary'],['quiet','Quiet hours']] as const).map(([key,label])=>
        <label className="flex items-center gap-2" key={key}><input type="checkbox" checked={p[key]} onChange={e=>change({[key]:e.target.checked})}/>{label}</label>)}
      {p.quiet && <div className="flex gap-3">
        <label>From<input className={field+' block'} type="time" required value={p.from} onChange={e=>change({from:e.target.value})}/></label>
        <label>Until<input className={field+' block'} type="time" required value={p.until} onChange={e=>change({until:e.target.value})}/></label>
      </div>}
      {p.backups && <label className="block">New entries before backup alert
        <input type="number" min="1" required className={field+' w-full mt-1'} value={p.threshold||''} onChange={e=>change({threshold:Number(e.target.value)})}/>
      </label>}
      <p className="text-xs text-ink-muted">Payment alerts appear 3 days and 1 day ahead, at 9 AM and 6 PM on the due date, then daily at 9 AM while overdue. Times follow your device.</p>
      <button className={primary}>Save reminders</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>;
}

function Card({n,centre,open}:{n:Notice}&Actions) {
  const mark=centre.memory.marks[n.id];
  const label={entry:'Add entry',payment:'Review payment',backup:'Backup options',budget:'View insights',summary:'View insights'}[n.kind];
  return <article className={panel}>
    <div className="flex justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{n.kind==='entry'?clockLabel(n.stage.slice(11)):formatShortDate(n.date)}</p>
        <h3 className="font-semibold break-words">{n.title}</h3>
      </div>
      {n.amount!==undefined && <strong className="font-mono text-sm">{formatINR(n.amount)}</strong>}
    </div>
    {n.kind==='summary' && <p className="text-sm">Income {formatINR(n.income!)} · Expenses {formatINR(n.expense!)}</p>}
    {n.snoozed && <p className="text-xs">Snoozed until {new Date(n.snoozed).toLocaleString('en-IN')}</p>}
    {!n.active && !n.snoozed && mark && <p className="text-xs text-ink-muted">{mark.action}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={primary} onClick={()=>open(n)}>{label}</button>
      {n.kind==='entry' && <>
        {[15,30].map(m=><button className={btn} key={m} onClick={()=>centre.mark(n,'Snoozed',Date.now()+m*60000)}>{m} min</button>)}
        <button className={btn} onClick={()=>centre.mark(n,'Done for today')}>Done for today</button>
      </>}
      {n.active && <button className={btn} onClick={()=>centre.mark(n)}>Dismiss</button>}
    </div>
    {n.due && <Snooze onSnooze={until=>centre.mark(n,'Snoozed',until)}/>}
  </article>;
}

export function ReminderBanners({centre,open}:Actions) {
  const active=centre.items.filter(n=>n.active);
  const daily=active.find(n=>n.kind==='entry');
  const upcoming=active.find(n=>n.due && n.date>centre.today);
  return <div className="space-y-2 mb-3">
    {daily && <Card n={daily} centre={centre} open={open}/>}
    {active.filter(n=>n.kind!=='entry' && (!n.due || n===upcoming)).map(n=>
      <aside key={n.id} className="rounded-lg border border-hairline bg-surface flex gap-2 items-center px-3 text-sm">
        <button className="flex-1 text-left py-3" onClick={()=>open(n)}>{n.title}{n.due?' · Due '+formatShortDate(n.date):''}</button>
        <button className="text-xs underline py-3" onClick={()=>centre.mark(n)}>Dismiss</button>
      </aside>)}
  </div>;
}

export function NotificationCentre({centre,open,transactions,pushSettings}:Actions&{transactions:Transaction[];pushSettings:React.ReactNode}) {
  const sections=['Due','Overdue','Upcoming','Completed'] as const;
  const {items,today,memory}=centre;
  const [tab,setTab]=useState<typeof sections[number]>(()=>{
    if(items.some(n=>n.active && (!n.due || n.date===today))) return 'Due';
    if(items.some(n=>n.active && n.due && n.date<today)) return 'Overdue';
    return items.some(n=>n.active && n.due && n.date>today)?'Upcoming':'Due';
  });
  const visible=items.filter(n=>n.due || n.active || n.snoozed);
  const rows=visible.filter(n=>tab==='Upcoming'?n.date>today:tab==='Overdue'?n.due && n.date<today:tab==='Due' && (!n.due||n.date===today));
  const paid=transactions.filter(t=>t.loanId||t.commitmentId).sort(newestFirst);
  const history=Object.entries(memory.marks).filter(([,m])=>!m.until).sort(([,a],[,b])=>b.at-a.at);
  return <div className="max-w-2xl mx-auto space-y-4">
    <h1 className="font-display text-2xl font-semibold"><Bell className="inline mr-2" size={22}/>Notifications</h1>
    <p className="text-sm text-ink-muted">In-app reminders work offline. Open Finora to catch up. Upcoming shows the next 30 days.</p>
    {quietAt(localStamp(centre.now).time,memory.prefs) && <p>Quiet hours are on.</p>}
    <PreferencesForm centre={centre}/>
    {pushSettings}
    <div className="grid grid-cols-4 text-xs rounded-lg border border-hairline bg-surface">
      {sections.map(s=><button className="py-3 rounded-lg aria-pressed:bg-accent aria-pressed:text-white" aria-pressed={s===tab} key={s} onClick={()=>setTab(s)}>{s}</button>)}
    </div>
    {tab==='Completed'?<>
      <h2 className="font-semibold">Recorded payments</h2>
      {!paid.length && <p>No linked payments yet.</p>}
      {paid.map(t=><div className={panel} key={t.id}><strong>{t.title} · {formatINR(t.amount)}</strong>
        <p className="text-xs">{formatShortDate(t.date)} · {clockLabel(t.time)}{t.dueMonth?' · For '+t.dueMonth:''}</p></div>)}
      <h2 className="font-semibold">Reminder activity</h2>
      {history.map(([id,m])=><p className="text-sm" key={id}>{items.find(n=>n.id===id)?.title??id.split(':')[0]} · {m.action} · {new Date(m.at).toLocaleString('en-IN')}</p>)}
    </>:rows.length?rows.map(n=><Card key={n.id} n={n} centre={centre} open={open}/>):<p className={panel}>Nothing here right now.</p>}
  </div>;
}
