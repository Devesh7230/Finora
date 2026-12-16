import {financialHealth,spendingPatterns} from '../utils/insights';
import {useState, type FormEvent, type ReactNode} from 'react';
import {formatINR as money, formatShortDate, formatMonthLabel, getTodayIso, type Plan} from '../types/finance';
import {paise} from '../utils/ledger';
import {emptyPlan, forecast, monthlyReport, spendingLimits, type Books} from '../utils/planning';
import {triggerFileDownload} from '../utils/storage';

const panel='bg-surface rounded-xl border border-hairline p-4 sm:p-5 space-y-4 min-w-0';
const field='mt-1 w-full min-w-0 h-11 rounded-lg border border-hairline px-3 bg-paper text-ink text-base';
const action='rounded-lg px-4 py-3 text-sm bg-accent text-white font-medium';
const muted='text-xs text-ink-muted leading-relaxed';
const heading='font-display font-semibold text-lg';
const layout='grid gap-4 md:grid-cols-2 items-start';

function Metric({label,value}:{label:string,value:number}) {
  return <div className="flex items-center justify-between gap-3 text-sm">
    <span className="break-words min-w-0">{label}</span>
    <strong className={'font-mono text-right min-w-0 break-all '+(value<0?'text-carmine':'')}>{money(value)}</strong>
  </div>;
}

function Meter({label,value,max,goal=false,children}:{label:string,value:number,max:number,goal?:boolean,children:ReactNode}) {
  const percent=Math.floor(value/max*100);
  return <div className="border-t border-hairline pt-3 space-y-2">
    <div className="flex items-center justify-between gap-2"><strong className="break-all">{label}</strong><span className="text-sm">{percent}%</span></div>
    <div className="h-2 rounded-full bg-paper overflow-hidden">
      <div style={{width:Math.min(100,percent)+'%'}} className={'h-full rounded-full '+(!goal && value>=max?'bg-carmine':'bg-salvia')}/>
    </div>
    <div className="flex flex-wrap justify-between gap-2 text-xs">
      <span>{money(value)} of {money(max)}</span>
      <span>{goal && value>=max?'Goal reached':money(Math.abs(max-value))+(value>max?' over limit':' remaining')}</span>
    </div>
    <div className="flex gap-4 text-xs underline">{children}</div>
  </div>;
}

function Amount({label,name='amount',value,min=0.01}:{label:string,name?:string,value?:number,min?:number}) {
  return <label className={muted}>{label} (₹)
    <input name={name} required className={field} type="number" step="0.01" min={min} max="999999999999.99" inputMode="decimal" defaultValue={value===undefined?'':value/100}/>
  </label>;
}

export function PlanningView({tab,books,onPlan}:{tab:string,books:Books,onPlan:(next:Plan)=>void}) {
  const today=getTodayIso();
  const [month,setMonth]=useState(today.slice(0,7));
  const [goal,setGoal]=useState('');
  const [account,setAccount]=useState('');
  const [cardOpen,setCardOpen]=useState(false);
  const [category,setCategory]=useState('');
  const {settings,transactions,commitments}=books;
  const plan=settings.plan??emptyPlan;
  const {budgets,goals,cards}=plan;
  function save(next:Partial<Plan>) {onPlan({...plan,...next});}
  function submit(fn:(data:FormData)=>void) {
    return (event:FormEvent<HTMLFormElement>)=>{
      event.preventDefault();
      fn(new FormData(event.currentTarget));
    };
  }
  const period=<label className={muted}>Month
    <input type="month" max={tab==="reports"?today.slice(0,7):undefined} required value={month} onChange={e=>{if(e.target.value && e.target.validity.valid)setMonth(e.target.value);}} className={field}/>
  </label>;

  if(tab==='budgets') {
    const limits=spendingLimits(plan,transactions,month,today);
    const current=limits.find(b=>b.category===category);
    const without=(key:string)=>budgets.filter(b=>b.month!==month || b.category!==key);
    return <div className={layout}>
      <form key={JSON.stringify([month,category,current?.limit])} className={panel+' grid gap-3 space-y-0'} onSubmit={submit(data=>{
        const limit=paise(Number(data.get('amount')));
        save({budgets:[...without(category),{month,category,limit}]});
      })}>
        <h2 className={heading}>Monthly budget</h2>
        {period}
        <label className={muted}>Spending limit for
          <select className={field} value={category} onChange={e=>setCategory(e.target.value)}>
            <option value="">All expenses</option>
            {settings.expenseCategories.map(c=><option key={c}>{c}</option>)}
          </select>
        </label>
        <Amount label="Limit" value={current?.limit}/>
        <button className={action}>{current?'Update limit':'Set limit'}</button>
        <p className={muted}>Category limits sit inside the monthly budget. Spending excludes future entries, transfers and loan principal.</p>
      </form>
      <section className={panel}>
        <h2 className={heading}>{formatMonthLabel(month)}</h2>
        <Metric label="Total spending" value={monthlyReport(transactions,month,today).expense}/>
        {!limits.length && <p className={muted}>Set an overall limit or choose a category to track.</p>}
        {limits.map(b=><Meter key={b.category} label={b.category||'All expenses'} value={b.spent} max={b.limit}>
          <button onClick={()=>setCategory(b.category)}>Edit</button>
          <button onClick={()=>{if(confirm('Remove this spending limit?'))save({budgets:without(b.category)});}}>Remove</button>
        </Meter>)}
      </section>
    </div>;
  }

  if(tab==='goals') {
    const selected=goals.find(g=>g.name===goal);
    return <div className={layout}>
      <form key={goal+goals.length} className={panel+' grid gap-3 space-y-0'} onSubmit={submit(data=>{
        const name=String(data.get('goal')).trim();
        if(!name || goals.some(g=>g.name!==goal && g.name.toLowerCase()===name.toLowerCase())) return alert('Choose a unique goal name.');
        const target=paise(Number(data.get('amount')));
        const saved=paise(Number(data.get('saved')));
        save({goals:[...goals.filter(g=>g.name!==goal),{name,target,saved}]});
        setGoal('');
      })}>
        <h2 className={heading}>{selected?'Update savings':'New savings goal'}</h2>
        <label className={muted}>Goal name<input className={field} name="goal" required maxLength={60} placeholder="Emergency fund" defaultValue={goal}/></label>
        <Amount label="Target" value={selected?.target}/>
        <Amount label="Total set aside" name="saved" value={selected?.saved??0} min={0}/>
        <button className={action}>{selected?'Save progress':'Add goal'}</button>
        {selected && <button type="button" onClick={()=>setGoal('')}>Cancel</button>}
        <p className={muted}>Update the total manually. Goals do not move money or change net worth.</p>
      </form>
      <section className={panel}>
        <h2 className={heading}>Your goals</h2>
        {!goals.length && <p className={muted}>Add a goal to see your progress here.</p>}
        {goals.map(g=><Meter key={g.name} label={g.name} value={g.saved} max={g.target} goal>
          <button onClick={()=>setGoal(g.name)}>Update progress</button>
          <button onClick={()=>{if(confirm('Remove this goal?')){save({goals:goals.filter(x=>x!==g)});setGoal('');}}}>Remove</button>
        </Meter>)}
      </section>
    </div>;
  }

  if(tab==='commitments') {
    const subs=commitments.filter(c=>c.kind==='subscription');
    const total=subs.reduce((a,c)=>a+c.amount,0);
    return <section className={panel}>
      <Metric label={'Monthly subscriptions ('+subs.length+')'} value={total}/>
      <p className={muted}>Annual cost at current rates · {money(total*12)}. Choose Subscription when adding a recurring entry.</p>
    </section>;
  }
  if(tab!=='summary' && tab!=='reports') return null;
  const outlook=forecast(books,today);
  if(tab==='summary') {
    const name=account||settings.accounts.find(a=>a==='Credit Card')||settings.accounts[0];
    const card=cards.find(c=>c.account===name);
    return <div className={layout}>
      <Health books={books} today={today}/>
      <section className={panel}>
        <h2 className={heading}>Tracked net worth</h2>
        <Metric label="Accounts through today" value={outlook.balance}/>
        <Metric label="Loans receivable less payable" value={outlook.netWorth-outlook.balance}/>
        <Metric label="Net worth" value={outlook.netWorth}/>
        <p className={muted}>Includes signed account balances and open loans. Record the original cash movement in your account balance. EMI schedules and goals are excluded.</p>
      </section>
      <section className={panel}>
        <h2 className={heading}>Credit cards</h2>
        {cards.map(c=>{
          const debt=Math.max(0,-(outlook.accounts.find(a=>a.name===c.account)?.balance??0));
          return <Meter key={c.account} label={c.account+' · Due day '+c.dueDay} value={debt} max={c.limit}>
            <button onClick={()=>{setAccount(c.account);setCardOpen(true);}}>Edit</button>
            <button onClick={()=>{if(confirm('Remove card tracking? Entries stay in your ledger.'))save({cards:cards.filter(x=>x!==c)});}}>Remove</button>
          </Meter>;
        })}
        <details open={cardOpen} onToggle={e=>setCardOpen(e.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-semibold py-2">Set card limit and payment day</summary>
          <form key={name} className="grid gap-3" onSubmit={submit(data=>{
            setCardOpen(false);
            save({cards:[...cards.filter(c=>c.account!==name),{account:name,limit:paise(Number(data.get('amount'))),dueDay:Number(data.get('day'))}]});
          })}>
            <label className={muted}>Card account<select className={field} value={name} onChange={e=>setAccount(e.target.value)}>
              {settings.accounts.map(a=><option key={a}>{a}</option>)}
            </select></label>
            <Amount label="Credit limit" value={card?.limit}/>
            <label className={muted}>Payment day<input className={field} type="number" required min="1" max="31" name="day" defaultValue={card?.dueDay}/></label>
            <button className={action}>Save card</button>
          </form>
        </details>
        <p className={muted}>Use a separate account per card. Enter existing debt as a negative opening balance. Record purchases as expenses and repayments as transfers to the card. Usage reflects current debt. Check your statement for the amount due.</p>
      </section>
    </div>;
  }

  const recorded=transactions.filter(t=>t.date<=today);
  const report=monthlyReport(recorded,month);
  const [year,m]=month.split('-').map(Number);
  const previous=new Date(Date.UTC(year,m-2,1)).toISOString().slice(0,7);
  const prior=monthlyReport(recorded,previous);
  const categories=[...new Set([...report.categories.keys(),...prior.categories.keys()])].sort((a,b)=>(report.categories.get(b)??0)-(report.categories.get(a)??0));
  const rows:[string,number,number][]=[
    ['Income',report.income,prior.income],['Expenses',report.expense,prior.expense],
    ['Net savings',report.net,prior.net],['Net loan principal',report.principal,prior.principal],
    ...categories.map((c):[string,number,number]=>[c,report.categories.get(c)??0,prior.categories.get(c)??0])
  ];
  function download() {
    const csv=rows.map(([label,a,b])=>{
      const safe=label.replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""');
      return '"'+safe+'",'+(a/100).toFixed(2)+','+(b/100).toFixed(2);
    });
    triggerFileDownload(['INR,'+month+','+previous,...csv].join('\n'),'finora-report-'+month+'.csv','text/csv');
  }
  return <div className={layout}>
    <section className={panel}>
      <h2 className={heading}>Monthly report</h2>
      {period}
      <p className={muted}>Recorded entries only. The current month runs through today. The previous column covers the full preceding month.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-right">
          <thead><tr><th className="text-left">INR</th><th>{month}</th><th>{previous}</th></tr></thead>
          <tbody>{rows.map(([label,a,b],i)=><tr key={i} className="border-b border-hairline">
            <th className="text-left py-3 pr-2">{label}</th><td className="font-mono px-2">{money(a)}</td><td className="font-mono">{money(b)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <button className={action} onClick={download}>Download report CSV</button>
    </section>
    <Patterns books={books} month={month} today={today}/>
    <section className={panel}>
      <h2 className={heading}>Next 30 days</h2>
      <Metric label="Accounts today" value={outlook.balance}/>
      <Metric label={'Projected by '+formatShortDate(outlook.end)} value={outlook.projected}/>
      <p className={muted}>Includes future entries, outstanding loans by expected date and unlogged schedules, including overdue items from earlier months. Card repayments are transfers. Other future spending is excluded.</p>
      <h3 className="font-semibold">Payment calendar</h3>
      {!outlook.events.length && <p className={muted}>No upcoming payments recorded.</p>}
      {outlook.events.map((event,i)=><div key={i} className="border-t border-hairline pt-3">
        <p className={muted}>{event.date<today?'Overdue · ':''}{formatShortDate(event.date)} · {event.kind}</p>
        {event.amount ? <Metric label={event.title} value={event.amount}/> : <strong>{event.title}</strong>}
      </div>)}
    </section>
  </div>;
}

function Health({books,today}:{books:Books;today:string}) {
  const h=financialHealth(books,today);
  return <section className={panel+' md:col-span-2'}>
    <div className="flex flex-wrap justify-between items-center gap-1">
      <h2 className={heading}>Financial health</h2>
      <span className={muted}>Through {formatShortDate(h.end)}</span>
    </div>
    <div className={layout}>
      <div className="rounded-lg bg-paper p-4 space-y-3 min-w-0">
        <p className="text-sm font-medium">Daily spending allowance</p>
        <strong className="block text-2xl font-mono break-all">{money(h.allowance)}</strong>
        <Metric label="Balance after reserving payments" value={h.available}/>
        {h.remaining!==null?<Metric label="Monthly budget after planned expenses" value={h.remaining}/>:
          <p className={muted}>No overall budget set. This uses your available balance.</p>}
        <p className={muted}>After reserving outgoing payments, divide the smaller of available cash and overall budget left by {h.days} {h.days===1?'day':'days'}, including today. Rounded down to a paise. Expected income and category limits are excluded.</p>
      </div>
      <div className="min-w-0 p-2 space-y-3">
        <p className="text-sm font-medium">Projected month-end balance</p>
        <strong className={'block text-2xl font-mono break-all '+(h.projected<0?'text-carmine':'')}>{money(h.projected)}</strong>
        <Metric label="Accounts today" value={h.balance}/>
        <Metric label="Expected inflows" value={h.incoming}/>
        <Metric label="Planned outflows" value={-h.outgoing}/>
        <p className={muted}>Today’s balance plus dated entries, outstanding loans due and unpaid schedules through month-end. Assumes overdue items settle and no additional spending. Transfers stay within your accounts.</p>
      </div>
    </div>
    {(h.overdue>0 || h.available<0 || (h.remaining??0)<0) && <div className="border-t border-hairline pt-3 space-y-2">
      {h.overdue>0 && <Metric label="Overdue payments included above" value={h.overdue}/>}
      {h.available<0 && <Metric label="Cash shortfall before expected inflows" value={-h.available}/>}
      {(h.remaining??0)<0 && <Metric label="Over budget including planned expenses" value={-h.remaining!}/>}
    </div>}
  </section>;
}

function Patterns({books,month,today}:{books:Books;month:string;today:string}) {
  const p=spendingPatterns(books,month,today);
  const max=Math.max(1,...p.trend.map(t=>t.paid));
  return <>
    <section className={panel}>
      <h2 className={heading}>Spending patterns</h2>
      <p className={muted}>{formatMonthLabel(month)} · {p.activeDays} spending {p.activeDays===1?'day':'days'} through {formatShortDate(p.cutoff)}</p>
      {p.peak?<Metric label={'Highest day · '+formatShortDate(p.peak[0])} value={p.peak[1]}/>:<p className={muted}>No expenses recorded for this period.</p>}
      {p.categories.slice(0,3).map(([name,total])=><div key={name} className="space-y-1">
        <Metric label={name} value={total}/>
        <div className="bg-paper rounded-full h-2"><div className="bg-accent rounded-full h-full" style={{width:100*total/p.categories[0][1]+'%'}}/></div>
      </div>)}
      {!!p.peak && <p className={muted}>Top categories relative to the largest. Transfers and loan principal are excluded.</p>}
      <h3 className="font-semibold border-t border-hairline pt-3">Unusual expenses</h3>
      {p.unusual.length?p.unusual.map(({entry,median})=><div key={entry.id}>
        <Metric label={entry.title} value={entry.amount}/>
        <p className={muted+' break-words'}>{formatShortDate(entry.date)} · {entry.category} median {money(median)}</p>
      </div>):<p className={muted}>{p.comparable?'No unusually large expenses found.':'More category history is needed for comparisons.'}</p>}
      <p className={muted}>Flags individual expenses at least three times the category median across the previous three full months. Requires five earlier purchases. Linked payments are excluded.</p>
    </section>
    <section className={panel}>
      <h2 className={heading}>Subscription spending</h2>
      {p.trend.map(t=><div key={t.period} className="space-y-1">
        <Metric label={formatMonthLabel(t.period)+(t.period===today.slice(0,7)?' to date':'')} value={t.paid}/>
        <div className="bg-paper h-2 rounded-full"><div className="bg-salvia h-full rounded-full" style={{width:100*t.paid/max+'%'}}/></div>
      </div>)}
      <p className={muted}>Linked subscription payments by payment date, relative to the highest month. A late payment appears in the month you paid it. Upcoming charges are excluded.</p>
    </section>
  </>;
}
