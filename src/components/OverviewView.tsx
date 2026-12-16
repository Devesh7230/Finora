import type {Draft} from '../utils/entries';
import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Plus,
  Upload,
} from 'lucide-react';
import {
  ActiveView,
  formatCompactINR,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  formatShortMonthLabel,
  getCurrentYearMonth,
  Transaction,
} from '../types/finance';

type ChartScope = 'this_month' | 'other_month' | 'past_3' | 'all_time';

interface OverviewViewProps {
  transactions: Transaction[];
  today:string;
  onDraft: (draft:Draft)=>void;
  onOpenAddModal: () => void;
  onNavigate: (view: ActiveView) => void;
}

function getDaysInMonth(yearMonth: string): number {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function OverviewView({
  transactions: ledgerRows,
  today,
  onDraft,
  onOpenAddModal,
  onNavigate,
}: OverviewViewProps) {
  const transactions=useMemo(()=>ledgerRows.filter(t=>!t.loanId && t.date<=today),[ledgerRows,today]);
  const favourites = ledgerRows.filter(t=>t.favourite && !t.loanId && !t.commitmentId);
  const shortcuts = <section aria-label="Quick entry" className="space-y-3">
    <div className="grid grid-cols-2 gap-3">
      <button className="rounded-xl bg-carmine-tint text-carmine font-semibold py-3" onClick={()=>onDraft({type:'expense'})}>+ Expense</button>
      <button className="rounded-xl bg-salvia-tint text-salvia-ink font-semibold py-3" onClick={()=>onDraft({type:'income'})}>+ Income</button>
    </div>
    {favourites.length>0 && <div className="flex gap-2 overflow-x-auto pb-1">
      {favourites.map(t=><button key={t.id} aria-label={'Repeat favourite '+t.title} onClick={()=>onDraft({copy:t})}
        className="shrink-0 max-w-52 rounded-xl bg-surface border border-hairline text-left py-2 px-3">
        <span className="block truncate text-sm font-semibold">★ {t.title}</span>
        <span className="block truncate text-xs text-ink-muted">{formatINR(t.amount,t.type)} · {t.account}</span>
      </button>)}
    </div>}
  </section>;
  const currentMonth = getCurrentYearMonth();

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    for (const tx of transactions) {
      set.add(tx.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentMonth]);

  const [scope, setScope] = useState<ChartScope>('this_month');
  const [otherMonth, setOtherMonth] = useState<string>(
    availableMonths.find((m) => m !== currentMonth) ?? currentMonth
  );
  const [activeBarKey, setActiveBarKey] = useState<string | null>(null);

  const activeSingleMonth = scope === 'this_month' ? currentMonth : otherMonth;

  const past3MonthsSet = useMemo(() => {
    const now = new Date();
    const list: string[] = [];
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      list.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return new Set(list);
  }, [currentMonth]);

  const scopedTransactions = useMemo(() => {
    if (scope === 'this_month') {
      return transactions.filter((tx) => tx.date.startsWith(currentMonth));
    }
    if (scope === 'other_month') {
      return transactions.filter((tx) => tx.date.startsWith(otherMonth));
    }
    if (scope === 'past_3') {
      return transactions.filter((tx) => past3MonthsSet.has(tx.date.slice(0, 7)));
    }
    return transactions;
  }, [transactions, scope, currentMonth, otherMonth, past3MonthsSet]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfer = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let transferCount = 0;

    for (const tx of scopedTransactions) {
      if (tx.type === 'income') {
        income += tx.amount;
        incomeCount += 1;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
        expenseCount += 1;
      } else {
        transfer += tx.amount;
        transferCount += 1;
      }
    }

    const net = income - expense;
    const savingsRate = income > 0 ? ((income - expense) / income) * 100 : 0;

    return {
      income,
      expense,
      transfer,
      net,
      incomeCount,
      expenseCount,
      transferCount,
      savingsRate,
    };
  }, [scopedTransactions]);

  const dailySeries = useMemo(() => {
    if (scope !== 'this_month' && scope !== 'other_month') return [];
    const totalDays = getDaysInMonth(activeSingleMonth);
    const byDay = new Map<number, { income: number; expense: number }>();

    for (const tx of scopedTransactions) {
      const day = Number(tx.date.slice(8, 10));
      if (!day) continue;
      const cur = byDay.get(day) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') cur.income += tx.amount;
      else if (tx.type === 'expense') cur.expense += tx.amount;
      byDay.set(day, cur);
    }

    let runningNet = 0;
    const result: {
      key: string;
      day: number;
      income: number;
      expense: number;
      runningNet: number;
    }[] = [];

    for (let d = 1; d <= totalDays; d++) {
      const vals = byDay.get(d) ?? { income: 0, expense: 0 };
      runningNet += vals.income - vals.expense;
      result.push({
        key: `${activeSingleMonth}-${String(d).padStart(2, '0')}`,
        day: d,
        income: vals.income,
        expense: vals.expense,
        runningNet,
      });
    }
    return result;
  }, [scope, activeSingleMonth, scopedTransactions]);

  const monthlySeries = useMemo(() => {
    if (scope !== 'past_3' && scope !== 'all_time') return [];
    const map = new Map<string, { month: string; income: number; expense: number }>();

    if (scope === 'past_3') {
      for (const m of Array.from(past3MonthsSet).sort()) {
        map.set(m, { month: m, income: 0, expense: 0 });
      }
    }

    for (const tx of scopedTransactions) {
      const m = tx.date.slice(0, 7);
      const current = map.get(m) ?? { month: m, income: 0, expense: 0 };
      if (tx.type === 'income') current.income += tx.amount;
      else if (tx.type === 'expense') current.expense += tx.amount;
      map.set(m, current);
    }

    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [scope, scopedTransactions, past3MonthsSet]);

  const singleMonthStats = useMemo(() => {
    const signed=dailySeries.some(d=>d.runningNet<0);
    const peak=Math.max(100,...dailySeries.map(d=>Math.max(d.income,d.expense,Math.abs(d.runningNet))));
    // A negative running balance needs a visible range below the common bar baseline.
    const maxScale=peak*1.15*(signed?2:1);
    const zero=signed?112:198;
    return {maxScale,zero,signed};
  }, [dailySeries]);

  const multiMonthMax = useMemo(() => {
    let maxVal = 100;
    for (const m of monthlySeries) {
      if (m.income > maxVal) maxVal = m.income;
      if (m.expense > maxVal) maxVal = m.expense;
    }
    return maxVal * 1.15;
  }, [monthlySeries]);

  const activeDayItem = useMemo(() => {
    if (dailySeries.length === 0) return null;
    if (activeBarKey) {
      const found = dailySeries.find((d) => d.key === activeBarKey);
      if (found) return found;
    }
    const lastWithActivity = [...dailySeries]
      .reverse()
      .find((d) => d.income > 0 || d.expense > 0);
    return lastWithActivity ?? dailySeries[dailySeries.length - 1];
  }, [dailySeries, activeBarKey]);

  const activeMonthItem = useMemo(() => {
    if (monthlySeries.length === 0) return null;
    if (activeBarKey) {
      const found = monthlySeries.find((m) => m.month === activeBarKey);
      if (found) return found;
    }
    return monthlySeries[monthlySeries.length - 1];
  }, [monthlySeries, activeBarKey]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let totalExpense = 0;
    for (const tx of scopedTransactions) {
      if (tx.type !== 'expense') continue;
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      totalExpense += tx.amount;
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        share: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [scopedTransactions]);

  const scopeTitle =
    scope === 'this_month'
      ? formatMonthLabel(currentMonth)
      : scope === 'other_month'
      ? formatMonthLabel(otherMonth)
      : scope === 'past_3'
      ? 'Past 3 Months'
      : 'All Time';

  if (ledgerRows.length === 0) {
    return (
      <section className="space-y-4 py-4">
        {shortcuts}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-8 sm:p-14 text-center max-w-2xl mx-auto">
          <div className="flex items-center justify-center gap-2 mb-6" aria-hidden="true">
            <span className="w-5 h-5 bg-[var(--color-carmine)]" />
            <span className="w-5 h-5 bg-[var(--color-salvia)]" />
            <span className="w-5 h-5 bg-[var(--color-madder)]" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-madder)] mb-3">
            Your ₹ ledger is ready
          </h1>
          <p className="text-sm sm:text-base text-[var(--color-madder-muted)] max-w-md mx-auto mb-8 leading-relaxed">
            Every entry is saved locally in your browser. Log your first income, expense, or
            transfer, or import a backup file from another phone or browser.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Log First Entry</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-lg sm:rounded-md transition-colors"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Import Backup</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Page Title */}
      <div className="pb-3 border-b border-[var(--color-hairline)]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-madder)]">
          Overview
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[var(--color-madder-muted)]">
          {scopeTitle} · {scopedTransactions.length}{' '}
          {scopedTransactions.length === 1 ? 'entry' : 'entries'} through today
        </p>
      </div>

      {shortcuts}
      {/* 2x2 Mobile / 4-Column Desktop KPI Strip */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-madder-muted)]">Net savings</span>
            <span className="w-2.5 h-2.5 bg-[var(--color-madder)] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2.5 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-madder)] truncate">
            {formatINR(totals.net)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {totals.income > 0 ? `${totals.savingsRate.toFixed(0)}% saved` : scopeTitle}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-madder-muted)]">Income</span>
            <span className="w-2.5 h-2.5 bg-[var(--color-salvia)] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2.5 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-salvia-ink)] truncate">
            {formatINR(totals.income, 'income')}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {totals.incomeCount} {totals.incomeCount === 1 ? 'credit' : 'credits'}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-madder-muted)]">Expenses</span>
            <span className="w-2.5 h-2.5 bg-[var(--color-carmine)] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2.5 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-carmine)] truncate">
            {formatINR(totals.expense, 'expense')}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {totals.expenseCount} {totals.expenseCount === 1 ? 'debit' : 'debits'}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-madder-muted)]">Transfers</span>
            <ArrowLeftRight
              className="w-3.5 h-3.5 text-[var(--color-madder-muted)] shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2.5 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-madder)] truncate">
            {formatINR(totals.transfer)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {totals.transferCount} {totals.transferCount === 1 ? 'internal move' : 'internal moves'}
          </p>
        </div>
      </section>

      {/* Cashflow Graph & Spending Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Cashflow Chart */}
        <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="space-y-3 mb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                    Cashflow Graph
                  </h2>
                  <p className="text-xs text-[var(--color-madder-muted)]">
                    {scope === 'this_month' || scope === 'other_month'
                      ? `Daily income, expenses & running savings · ${scopeTitle}`
                      : `Monthly comparison · ${scopeTitle}`}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-[11px] sm:text-xs text-[var(--color-madder-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-[var(--color-salvia)] inline-block" aria-hidden="true" />
                    <span>Income</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-[var(--color-carmine)] inline-block" aria-hidden="true" />
                    <span>Expense</span>
                  </span>
                  {(scope === 'this_month' || scope === 'other_month') && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-[2px] bg-[var(--color-madder)] inline-block" aria-hidden="true" />
                      <span>Net</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Timeframe Selector (Non-scrolling 2x2 grid on mobile, inline on desktop) */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg">
                  {(
                    [
                      { id: 'this_month', label: 'This Month' },
                      { id: 'other_month', label: 'Other Month' },
                      { id: 'past_3', label: 'Past 3 Months' },
                      { id: 'all_time', label: 'All Time' },
                    ] as const
                  ).map((opt) => {
                    const active = scope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setScope(opt.id);
                          setActiveBarKey(null);
                        }}
                        className={`min-h-11 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {scope === 'other_month' && (
                  <div>
                    <select
                      aria-label="Choose month for graph"
                      value={otherMonth}
                      onChange={(e) => {
                        setOtherMonth(e.target.value);
                        setActiveBarKey(null);
                      }}
                      className="w-full sm:w-auto min-h-[42px] px-3 py-1.5 text-xs font-medium text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-madder)]"
                    >
                      {availableMonths.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthLabel(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Single-Month Daily Cashflow Chart */}
            {(scope === 'this_month' || scope === 'other_month') && dailySeries.length > 0 && (
              <div className="w-full">
                <svg
                  viewBox="0 0 640 240"
                  className="w-full h-52 sm:h-60 select-none"
                  role="img"
                  aria-label={`Daily cashflow chart for ${scopeTitle}`}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = 198 - ratio * 172;
                    const val = singleMonthStats.maxScale * (ratio-(singleMonthStats.signed?0.5:0));
                    return (
                      <g key={ratio}>
                        <line
                          x1="54"
                          y1={y}
                          x2="624"
                          y2={y}
                          stroke={val === 0 ? 'var(--theme-ink)' : 'var(--theme-hairline)'}
                          strokeOpacity={val === 0 ? 0.3 : 1}
                          strokeWidth="1"
                          strokeDasharray={val === 0 ? undefined : '3 3'}
                        />
                        <text
                          x="46"
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="var(--theme-ink-muted)"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatCompactINR(val)}
                        </text>
                      </g>
                    );
                  })}

                  {(() => {
                    const slotW = 564 / dailySeries.length;
                    const points = dailySeries.map((d, idx) => {
                      const cx = 58 + idx * slotW + slotW / 2;
                      const cy = singleMonthStats.zero - (d.runningNet / singleMonthStats.maxScale) * 172;
                      return { cx, cy };
                    });
                    const polyPoints = points.map((p) => `${p.cx},${p.cy}`).join(' ');
                    const areaPoints = `58,${singleMonthStats.zero} ${polyPoints} ${
                      points[points.length - 1].cx
                    },${singleMonthStats.zero}`;

                    return (
                      <>
                        <polygon points={areaPoints} fill="var(--theme-salvia)" fillOpacity="0.16" />
                        <polyline
                          fill="none"
                          stroke="var(--theme-ink)"
                          strokeWidth="2"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          points={polyPoints}
                        />
                      </>
                    );
                  })()}

                  {dailySeries.map((d, idx) => {
                    const slotW = 564 / dailySeries.length;
                    const cx = 58 + idx * slotW + slotW / 2;
                    const barW = Math.max(3, Math.min(7, slotW * 0.34));
                    const incH =
                      d.income > 0 ? Math.max(4, (d.income / singleMonthStats.maxScale) * 172) : 0;
                    const expH =
                      d.expense > 0 ? Math.max(4, (d.expense / singleMonthStats.maxScale) * 172) : 0;
                    const isSelected = activeDayItem?.key === d.key;
                    const showTick =
                      d.day === 1 || d.day % 5 === 0 || d.day === dailySeries.length;

                    return (
                      <g
                        key={d.key}
                        onMouseEnter={() => setActiveBarKey(d.key)}
                        onClick={() => setActiveBarKey(d.key)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={cx - slotW / 2}
                          y="18"
                          width={slotW}
                          height="190"
                          fill={isSelected ? 'var(--theme-ink)' : 'transparent'}
                          fillOpacity={isSelected ? 0.08 : 0}
                        />
                        {incH > 0 && (
                          <rect
                            x={cx - barW - 0.5}
                            y={singleMonthStats.zero - incH}
                            width={barW}
                            height={incH}
                            fill="var(--theme-salvia)"
                            rx="1.5"
                          />
                        )}
                        {expH > 0 && (
                          <rect
                            x={cx + 0.5}
                            y={singleMonthStats.zero - expH}
                            width={barW}
                            height={expH}
                            fill="var(--theme-carmine)"
                            rx="1.5"
                          />
                        )}
                        {showTick && (
                          <text
                            x={cx}
                            y="218"
                            textAnchor="middle"
                            fontSize="10"
                            fill={isSelected ? 'var(--theme-ink)' : 'var(--theme-ink-muted)'}
                            fontWeight={isSelected ? '600' : '400'}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {d.day}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* Multi-Month Comparison Chart */}
            {(scope === 'past_3' || scope === 'all_time') && monthlySeries.length > 0 && (
              <div className="w-full">
                <svg
                  viewBox="0 0 640 240"
                  className="w-full h-52 sm:h-60 select-none"
                  role="img"
                  aria-label={`Monthly cashflow chart for ${scopeTitle}`}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = 198 - ratio * 172;
                    const val = multiMonthMax * ratio;
                    return (
                      <g key={ratio}>
                        <line
                          x1="54"
                          y1={y}
                          x2="624"
                          y2={y}
                          stroke={ratio === 0 ? 'var(--theme-ink)' : 'var(--theme-hairline)'}
                          strokeOpacity={ratio === 0 ? 0.3 : 1}
                          strokeWidth="1"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x="46"
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="var(--theme-ink-muted)"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatCompactINR(val)}
                        </text>
                      </g>
                    );
                  })}

                  {monthlySeries.map((item, idx) => {
                    const slotW = 560 / monthlySeries.length;
                    const cx = 60 + idx * slotW + slotW / 2;
                    const barW = Math.min(28, Math.max(8, slotW * 0.26));
                    const incH =
                      item.income > 0 ? Math.max(4, (item.income / multiMonthMax) * 172) : 2;
                    const expH =
                      item.expense > 0 ? Math.max(4, (item.expense / multiMonthMax) * 172) : 2;
                    const isSelected = activeMonthItem?.month === item.month;

                    return (
                      <g
                        key={item.month}
                        onMouseEnter={() => setActiveBarKey(item.month)}
                        onClick={() => setActiveBarKey(item.month)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={cx - slotW / 2 + 2}
                          y="18"
                          width={Math.max(4, slotW - 4)}
                          height="185"
                          fill={isSelected ? 'var(--theme-paper)' : 'transparent'}
                          rx="4"
                        />
                        <rect
                          x={cx - barW - 2}
                          y={198 - incH}
                          width={barW}
                          height={incH}
                          fill="var(--theme-salvia)"
                          rx="2"
                        />
                        <rect
                          x={cx + 2}
                          y={198 - expH}
                          width={barW}
                          height={expH}
                          fill="var(--theme-carmine)"
                          rx="2"
                        />
                        <text
                          x={cx}
                          y="218"
                          textAnchor="middle"
                          fontSize="10"
                          fill={isSelected ? 'var(--theme-ink)' : 'var(--theme-ink-muted)'}
                          fontWeight={isSelected ? '600' : '400'}
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {formatShortMonthLabel(item.month)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {(scope === 'this_month' || scope === 'other_month') && activeDayItem && (
            <div className="mt-3 pt-3.5 border-t border-[var(--color-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <select aria-label="Inspect chart day" value={activeDayItem.key}
                onChange={e=>setActiveBarKey(e.target.value)} className="min-h-11 bg-surface font-semibold px-2 rounded-lg border border-hairline">
                {dailySeries.map(d=><option key={d.key} value={d.key}>{formatShortDate(d.key)}</option>)}
              </select>
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono tabular-nums">
                <span className="text-[var(--color-salvia-ink)]">
                  In {formatINR(activeDayItem.income)}
                </span>
                <span className="text-[var(--color-carmine)]">
                  Out {formatINR(activeDayItem.expense)}
                </span>
                <span className="text-[var(--color-madder)] font-semibold">
                  Running Net {formatINR(activeDayItem.runningNet)}
                </span>
              </div>
            </div>
          )}

          {(scope === 'past_3' || scope === 'all_time') && activeMonthItem && (
            <div className="mt-3 pt-3.5 border-t border-[var(--color-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <select aria-label="Inspect chart month" value={activeMonthItem.month}
                onChange={e=>setActiveBarKey(e.target.value)} className="min-h-11 bg-surface font-semibold px-2 rounded-lg border border-hairline">
                {monthlySeries.map(m=><option key={m.month} value={m.month}>{formatMonthLabel(m.month)}</option>)}
              </select>
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono tabular-nums">
                <span className="text-[var(--color-salvia-ink)]">
                  In {formatINR(activeMonthItem.income)}
                </span>
                <span className="text-[var(--color-carmine)]">
                  Out {formatINR(activeMonthItem.expense)}
                </span>
                <span className="text-[var(--color-madder)] font-semibold">
                  Net {formatINR(activeMonthItem.income - activeMonthItem.expense)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Spending Breakdown */}
        <div className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Spending Breakdown
                </h2>
                <p className="text-xs text-[var(--color-madder-muted)] mt-0.5">
                  Top expense categories · {scopeTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="min-h-11 text-xs font-medium text-[var(--color-madder)] hover:underline whitespace-nowrap shrink-0"
              >
                Open Insights
              </button>
            </div>

            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--color-madder-muted)] py-8">
                No expenses recorded for {scopeTitle}.
              </p>
            ) : (
              <div className="space-y-4">
                {categoryBreakdown.map((item, idx) => (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-[var(--color-madder)] truncate">
                        {item.category}
                      </span>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                        <span className="text-xs text-[var(--color-madder-muted)]">
                          {item.share.toFixed(0)}%
                        </span>
                        <span className="text-sm font-medium text-[var(--color-madder)]">
                          {formatINR(item.amount)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-[var(--color-paper)] rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          idx === 0 ? 'bg-[var(--color-carmine)]' : 'bg-[var(--color-madder)]'
                        }`}
                        style={{
                          width: `${Math.max(4, item.share)}%`,
                          opacity: idx === 0 ? 1 : Math.max(0.45, 0.9 - idx * 0.12),
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 pt-3.5 border-t border-[var(--color-hairline)] flex items-center justify-between text-xs text-[var(--color-madder-muted)]">
            <span>Total Expenses ({scopeTitle})</span>
            <span className="font-mono tabular-nums font-semibold text-[var(--color-carmine)]">
              {formatINR(totals.expense)}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
