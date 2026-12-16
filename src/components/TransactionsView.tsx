import {clockLabel,newestFirst,offsetLabel} from '../utils/transactionTime';
import {dailyBalances, type Draft} from '../utils/entries';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil, Copy, CalendarDays,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getCurrentYearMonth,
  Transaction,
  TransactionType,
  type LedgerState,
} from '../types/finance';

interface TransactionsViewProps extends Pick<LedgerState,'loans'|'commitments'> {
  transactions: Transaction[];
  day:string;
  setDay:(date:string)=>void;
  openingBalances: Record<string,number>;
  onDraft: (draft:Draft)=>void;
  onOpenAddModal: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function TransactionsView({
  transactions,loans,commitments,
  onOpenAddModal, openingBalances, onDraft, day, setDay,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionsViewProps) {
  const loanIds=useMemo(()=>new Set(loans.map(item=>item.id)),[loans]);
  const scheduleIds=useMemo(()=>new Set(commitments.map(item=>item.id)),[commitments]);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth());
  const [calendar,setCalendar] = useState(false);
  const touch = useRef<{x:number,y:number,id:string} | null>(null);
  const days = useMemo(()=>dailyBalances(transactions,openingBalances,selectedMonth),[transactions,openingBalances,selectedMonth]);
  function changeMonth(month:string) {
    setSelectedMonth(month);
    setDay('');
    setConfirmDeleteId(null);
  }
  const [showSearch, setShowSearch] = useState(false);
  const [showFilter, setShowFilter] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([getCurrentYearMonth(), selectedMonth]);
    for (const tx of transactions) set.add(tx.date.slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, selectedMonth]);

  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const tx of monthTransactions) set.add(tx.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [monthTransactions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTransactions
      .filter((tx) => {
        if (day && tx.date !== day) return false;
        if (typeFilter !== 'all' && (tx.loanId || tx.type !== typeFilter)) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (q) {
          const match =
            tx.paymentMethod?.toLowerCase().includes(q) ||
            tx.tags?.some(t=>('#'+t).toLowerCase().includes(q)) ||
            tx.title.toLowerCase().includes(q) ||
            tx.category.toLowerCase().includes(q) ||
            tx.account.toLowerCase().includes(q) ||
            (tx.toAccount && tx.toAccount.toLowerCase().includes(q)) ||
            (tx.notes && tx.notes.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .sort(newestFirst);
  }, [monthTransactions, searchQuery, typeFilter, categoryFilter, day]);

  const monthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.loanId) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  // Keep totals for the full filter even when a date spans multiple pages.
  const pageSize=75;
  const query=JSON.stringify([selectedMonth,day,typeFilter,categoryFilter,searchQuery]);
  const [paging,setPaging]=useState({query,index:0});
  const firstPage=useRef<HTMLDivElement>(null);
  const pages=Math.ceil(filtered.length/pageSize);
  const page=paging.query===query?Math.max(0,Math.min(paging.index,pages-1)):0;
  const start=page*pageSize;
  function changePage(index:number) {
    setConfirmDeleteId(null);
    setPaging({query,index});
    firstPage.current?.focus({preventScroll:true});
    firstPage.current?.scrollIntoView({block:'start'});
  }
  const controls=pages>1 && <div className="flex items-center justify-between gap-2 text-xs">
    <button type="button" className="px-2 min-h-11 underline disabled:opacity-40" disabled={!page}
      onClick={()=>changePage(page-1)}>Previous</button>
    <span role="status">{start+1}–{Math.min(start+pageSize,filtered.length)} of {filtered.length}</span>
    <button type="button" className="px-2 min-h-11 underline disabled:opacity-40" disabled={page+1>=pages}
      onClick={()=>changePage(page+1)}>Next</button>
  </div>;
  const groupedByDay = useMemo(() => {
    const map = new Map<
      string,
      { date: string; dayIncome: number; dayExpense: number; items: Transaction[] }
    >();

    for (const [index,tx] of filtered.entries()) {
      const group = map.get(tx.date) ?? {
        date: tx.date,
        dayIncome: 0,
        dayExpense: 0,
        items: [],
      };
      if (!tx.loanId && tx.type === 'income') group.dayIncome += tx.amount;
      else if (!tx.loanId && tx.type === 'expense') group.dayExpense += tx.amount;
      if(index>=start && index<start+pageSize) group.items.push(tx);
      map.set(tx.date, group);
    }

    return Array.from(map.values()).filter(group=>group.items.length);
  }, [filtered,start]);

  const hasActiveFilter = typeFilter !== 'all' || categoryFilter !== 'all';
  const hasActiveSearch = searchQuery.trim() !== '';

  return (
    <div className="space-y-5">
      {/* Header Row with Month Switcher & Search / Filter Icon Triggers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-hairline)]">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-madder)]">
            Ledger
          </h1>

          {/* Mobile Search & Filter icon buttons */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSearch((v) => !v)}
              aria-label="Toggle search"
              aria-expanded={showSearch}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border transition-colors ${
                showSearch || hasActiveSearch
                  ? 'bg-[var(--color-accent)] text-white border-[var(--color-accent)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-madder)] border-[var(--color-hairline)]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowFilter((v) => !v)}
              aria-label="Toggle filters"
              aria-expanded={showFilter}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border transition-colors ${
                showFilter || hasActiveFilter
                  ? 'bg-[var(--color-accent)] text-white border-[var(--color-accent)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-madder)] border-[var(--color-hairline)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop controls */}
        <div className="hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSearch((v) => !v)}
            aria-label="Toggle search"
            aria-expanded={showSearch}
            className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md border transition-colors ${
              showSearch || hasActiveSearch
                ? 'bg-[var(--color-accent)] text-white border-[var(--color-accent)]'
                : 'bg-[var(--color-surface)] text-[var(--color-madder)] border-[var(--color-hairline)] hover:border-[var(--color-madder)]'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowFilter((v) => !v)}
            aria-label="Toggle filters"
            aria-expanded={showFilter}
            className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md border transition-colors ${
              showFilter || hasActiveFilter
                ? 'bg-[var(--color-accent)] text-white border-[var(--color-accent)]'
                : 'bg-[var(--color-surface)] text-[var(--color-madder)] border-[var(--color-hairline)] hover:border-[var(--color-madder)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* Month Switcher & Monthly Totals */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => changeMonth(shiftMonth(selectedMonth, -1))}
            aria-label="Previous month"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-madder)] hover:border-[var(--color-madder)] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <select
            aria-label="Select month"
            value={selectedMonth}
            onChange={(e) => changeMonth(e.target.value)}
            className="min-h-[44px] px-3 text-center font-display text-base sm:text-lg font-semibold text-[var(--color-madder)] bg-transparent rounded-md focus:outline-none"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => changeMonth(shiftMonth(selectedMonth, 1))}
            aria-label="Next month"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-madder)] hover:border-[var(--color-madder)] transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-2.5 border-t border-[var(--color-hairline)] grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
          <div>
            <span className="block font-sans text-[11px] text-[var(--color-madder-muted)]">
              Income
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-salvia-ink)]">
              {formatINR(monthSummary.income)}
            </span>
          </div>
          <div>
            <span className="block font-sans text-[11px] text-[var(--color-madder-muted)]">
              Expense
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-carmine)]">
              {formatINR(monthSummary.expense)}
            </span>
          </div>
          <div>
            <span className="block font-sans text-[11px] text-[var(--color-madder-muted)]">
              Net savings
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-madder)]">
              {formatINR(monthSummary.net)}
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-xl bg-surface border border-hairline px-3">
        <button className="flex items-center w-full gap-2 py-3 text-sm font-medium" aria-expanded={calendar}
          onClick={()=>{setCalendar(!calendar);setDay('');}}>
          <CalendarDays size={18}/> {calendar ? 'Hide calendar' : 'Calendar'}
          <span className="ml-auto text-xs text-ink-muted">{day ? formatShortDate(day) : formatMonthLabel(selectedMonth)}</span>
        </button>
        {calendar && <div className="pb-3">
          <div className="grid grid-cols-7 text-center items-center gap-y-1">
            {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><span key={d} className="text-xs text-ink-muted">{d}</span>)}
            {[...days].map(([iso,stats],i)=><button key={iso} type="button"
              aria-label={formatShortDate(iso)+', '+stats.count+(stats.count===1?' entry':' entries')} aria-pressed={day===iso}
              style={i===0 ? {gridColumnStart:new Date(iso+'T12:00:00').getDay()+1}:undefined}
              onClick={()=>setDay(day===iso?'':iso)}
              className="flex flex-col items-center justify-center rounded-lg min-w-0 h-11 text-sm aria-pressed:bg-accent aria-pressed:text-white">
              {i+1}<span className={'mt-1 size-1.5 rounded-full '+(!stats.count?'invisible':day===iso?'bg-white':stats.delta<0?'bg-carmine':'bg-salvia')}/>
            </button>)}
          </div>
          <div className="flex justify-between items-center mt-2 border-t border-hairline pt-3 text-xs">
            {day ? <><span>Closing balance {formatINR(days.get(day)?.closing ?? 0)}</span>
              <button className="underline p-2" onClick={()=>setDay('')}>Show full month</button></> :
              <span>Dots mark days with entries. Select a date to review or add entries.</span>}
          </div>
        </div>}
      </section>

      {/* Collapsible Search Bar (only shown when Search icon clicked) */}
      {showSearch && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-[var(--color-madder-muted)] shrink-0 ml-1" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search entries, tags or payment methods"
            aria-label="Search transactions"
            className="flex-1 min-h-[40px] px-2 text-sm text-[var(--color-madder)] bg-transparent focus:outline-none"
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Collapsible Filter Box (only shown when Filter icon clicked) */}
      {showFilter && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-madder)]">
              Filter Entries
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCategoryFilter('all');
                }}
                className="text-xs font-medium text-[var(--color-carmine)] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          {/* Non-scrolling 4-column Type grid */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg">
            {(['all', 'income', 'expense', 'transfer'] as const).map((opt) => {
              const active = typeFilter === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setTypeFilter(opt)}
                  className={`min-h-[38px] px-1 text-xs font-medium rounded-md transition-colors capitalize ${
                    active
                      ? 'bg-[var(--color-accent)] text-white'
                      : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="ledger-category-filter"
              className="block text-xs text-[var(--color-madder-muted)] mb-1"
            >
              Category
            </label>
            <select
              id="ledger-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-madder)]"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Day-Grouped Transactions */}
      {groupedByDay.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-10 text-center">
          <p className="font-display text-lg font-medium text-[var(--color-madder)]">
            No transactions {day ? 'on '+formatShortDate(day) : 'in '+formatMonthLabel(selectedMonth)}
          </p>
          <p className="mt-1.5 text-sm text-[var(--color-madder-muted)]">
            {hasActiveSearch || hasActiveFilter
              ? 'No entries match your active search or filter.'
              : 'Tap Add to record an income, expense, or transfer for this month.'}
          </p>
          <div className="mt-5">
            {hasActiveSearch || hasActiveFilter ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                  setCategoryFilter('all');
                }}
                className="min-h-[44px] px-5 py-2 text-sm font-medium text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-lg"
              >
                Clear Search & Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="min-h-[44px] px-5 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg"
              >
                Add Entry
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-ink-muted sm:hidden">Swipe right to edit or left to confirm deletion. Correct active loan and recurring payments in Insights.</p>
          {pages>1 && <div ref={firstPage} tabIndex={-1}>
            <p className="text-xs text-ink-muted">Day totals include matching entries on every page.</p>
            {controls}
          </div>}
          {groupedByDay.map((dayGroup) => (
            <section
              key={dayGroup.date}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg overflow-hidden"
            >
              {/* Day Header: Date + Day Income + Day Expense */}
              <div className="px-4 sm:px-5 py-3 bg-[var(--color-paper)]/70 border-b border-[var(--color-hairline)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-[var(--color-madder)] font-mono tabular-nums">
                  {formatShortDate(dayGroup.date)}
                </span>

                <div className="flex items-center gap-3 sm:gap-4 text-xs font-mono tabular-nums">
                  <span className="text-[var(--color-salvia-ink)] font-medium">
                    In {formatINR(dayGroup.dayIncome)}
                  </span>
                  <span className="text-[var(--color-carmine)] font-medium">
                    Out {formatINR(dayGroup.dayExpense)}
                  </span>
                </div>
              </div>

              <p className="px-4 py-2 text-xs text-ink-muted border-b border-hairline">
                Closing balance · All accounts <strong className="float-right font-mono">{formatINR(days.get(dayGroup.date)?.closing ?? 0)}</strong>
              </p>
              {/* Transactions on that day */}
              <div className="divide-y divide-[var(--color-hairline)]">
                {dayGroup.items.map((tx) => {
                  const isIncome = tx.type === 'income';
                  const isTransfer = tx.type === 'transfer';
                  const managed=!!((tx.loanId && loanIds.has(tx.loanId)) ||
                    (tx.commitmentId && scheduleIds.has(tx.commitmentId)));
                  const isConfirming = confirmDeleteId === tx.id;

                  return (
                    <div
                      key={tx.id}
                      onTouchStart={event=>{
                        const point=event.touches[0];
                        touch.current=event.touches.length===1 && !(event.target as Element).closest('button') ?
                          {x:point.clientX,y:point.clientY,id:tx.id}:null;
                      }}
                      onTouchCancel={()=>{touch.current=null;}}
                      onTouchEnd={event=>{
                        const start=touch.current;
                        touch.current=null;
                        if (!start || start.id!==tx.id) return;
                        const point=event.changedTouches[0];
                        const dx=point.clientX-start.x;
                        if (Math.abs(dx)<70 || Math.abs(dx)<2*Math.abs(point.clientY-start.y)) return;
                        if (dx<0) setConfirmDeleteId(tx.id);
                        else if (!managed) onEditTransaction(tx);
                      }}
                      className="touch-pan-y px-3 sm:px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-[var(--color-paper)]/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {isIncome ? (
                            <ArrowDownLeft
                              className="w-4 h-4 text-[var(--color-salvia-ink)] shrink-0"
                              aria-hidden="true"
                            />
                          ) : isTransfer ? (
                            <ArrowLeftRight
                              className="w-4 h-4 text-[var(--color-madder)] shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="w-4 h-4 text-[var(--color-carmine)] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-sm font-medium text-[var(--color-madder)] truncate">
                            {tx.favourite && <span aria-label="Favourite">★ </span>}{tx.title}
                          </span>
                        </div>
                        <div className="mt-1 pl-6 text-xs text-ink-muted tabular-nums">
                          <time dateTime={tx.time ? tx.date+'T'+tx.time+offsetLabel(tx.utcOffsetMinutes).slice(3) : tx.date}>
                            {clockLabel(tx.time)}
                          </time>
                          {tx.utcOffsetMinutes!==undefined && tx.utcOffsetMinutes!==-new Date().getTimezoneOffset() &&
                            <span> · {offsetLabel(tx.utcOffsetMinutes)}</span>}
                        </div>
                        <p className="mt-0.5 pl-6 text-xs text-[var(--color-madder-muted)] truncate">
                          {isTransfer
                            ? `Transfer · ${tx.account} → ${tx.toAccount || 'Account'}`
                            : `${tx.category} · ${tx.account}`}
                          {tx.dueMonth && tx.dueMonth!==tx.date.slice(0,7) && ' · For '+formatMonthLabel(tx.dueMonth)}
                          {tx.paymentMethod && ' · '+tx.paymentMethod}
                          {tx.tags?.map(tag=>' #'+tag)}
                          {tx.notes ? ` · ${tx.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-col items-end sm:flex-row sm:items-center gap-1 sm:gap-3 shrink-0">
                        <span
                          className={`font-mono tabular-nums text-sm font-semibold ${
                            isIncome
                              ? 'text-[var(--color-salvia-ink)]'
                              : isTransfer
                              ? 'text-[var(--color-madder)]'
                              : 'text-[var(--color-carmine)]'
                          }`}
                        >
                          {formatINR(tx.amount, tx.type)}
                        </span>

                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTransaction(tx.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[36px] px-2.5 text-xs font-medium text-white bg-[var(--color-carmine-solid)] rounded-md"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] px-2 text-xs text-[var(--color-madder-muted)]"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center">
                            {!tx.loanId && !tx.commitmentId && <button type="button"
                              aria-label={'Duplicate '+tx.title} onClick={()=>onDraft({copy:tx,date:day || undefined})}
                              className="min-h-11 min-w-11 grid place-items-center text-ink-muted"><Copy size={16}/></button>}
                            <button
                              type="button"
                              disabled={managed}
                              title={managed ? "Correct linked payments in Insights" : undefined}
                              onClick={() => onEditTransaction(tx)}
                              aria-label={`Edit ${tx.title}`}
                              className="disabled:hidden min-h-11 min-w-11 flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] rounded-md"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tx.id)}
                              aria-label={`Delete ${tx.title}`}
                              className="min-h-11 min-w-11 flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] rounded-md"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {controls}
        </div>
      )}
    </div>
  );
}
