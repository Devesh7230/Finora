import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CommitmentKind,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getCurrentYearMonth,
  getTodayIso,
  LedgerSettings,
  LoanDirection,
  LoanRecord,
  RecurringCommitment,
  Transaction,
  TransactionType,
} from '../types/finance';

type InsightsTab = 'summary' | 'loans' | 'commitments';

interface InsightsViewProps {
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: LedgerSettings;
  onAddLoan: (loan: Omit<LoanRecord, 'id' | 'createdAt'>) => void;
  onSettleLoanAmount: (
    loanId: string,
    deltaAmount: number,
    alsoLogTransaction: boolean
  ) => void;
  onDeleteLoan: (loanId: string) => void;
  onAddCommitment: (item: Omit<RecurringCommitment, 'id' | 'createdAt'>) => void;
  onLogCommitmentToLedger: (commitment: RecurringCommitment) => void;
  onDeleteCommitment: (id: string) => void;
  onQuickAddTransaction: (payload: {
    type: TransactionType;
    amount: number;
    title: string;
    category: string;
    account: string;
    date: string;
    notes?: string;
  }) => void;
}

function getPreviousYearMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatDayOrdinal(day: number): string {
  if (day >= 11 && day <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function InsightsView({
  transactions,
  loans,
  commitments,
  settings,
  onAddLoan,
  onSettleLoanAmount,
  onDeleteLoan,
  onAddCommitment,
  onLogCommitmentToLedger,
  onDeleteCommitment,
}: InsightsViewProps) {
  const [activeTab, setActiveTab] = useState<InsightsTab>('summary');
  const currentMonth = getCurrentYearMonth();
  const prevMonth = getPreviousYearMonth(currentMonth);
  const todayIso = getTodayIso();

  // Loan add form state
  const [showLoanForm, setShowLoanForm] = useState(false);
  const [loanDirection, setLoanDirection] = useState<LoanDirection>('taken');
  const [loanPerson, setLoanPerson] = useState('');
  const [loanTotal, setLoanTotal] = useState('');
  const [loanSettled, setLoanSettled] = useState('0');
  const [loanDate, setLoanDate] = useState(todayIso);
  const [loanNotes, setLoanNotes] = useState('');

  // Loan settle inline state
  const [settlingLoanId, setSettlingLoanId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleLogTx, setSettleLogTx] = useState(true);

  // Commitment add form state
  const [showCommForm, setShowCommForm] = useState(false);
  const [commKind, setCommKind] = useState<CommitmentKind>('emi');
  const [commTitle, setCommTitle] = useState('');
  const [commAmount, setCommAmount] = useState('');
  const [commDay, setCommDay] = useState('5');
  const [commTotalInst, setCommTotalInst] = useState('12');
  const [commPaidInst, setCommPaidInst] = useState('0');
  const [commAccount, setCommAccount] = useState(settings.accounts[0] ?? 'Bank Account');
  const [commCategory, setCommCategory] = useState('EMI & Loan');
  const [commNotes, setCommNotes] = useState('');

  // Financial summary calculations
  const monthlyMetrics = useMemo(() => {
    let curInc = 0;
    let curExp = 0;
    let prevInc = 0;
    let prevExp = 0;

    for (const tx of transactions) {
      if (tx.date.startsWith(currentMonth)) {
        if (tx.type === 'income') curInc += tx.amount;
        else if (tx.type === 'expense') curExp += tx.amount;
      } else if (tx.date.startsWith(prevMonth)) {
        if (tx.type === 'income') prevInc += tx.amount;
        else if (tx.type === 'expense') prevExp += tx.amount;
      }
    }

    const dayOfMonth = Math.max(1, new Date().getDate());
    const avgDailySpend = curExp / dayOfMonth;
    const curNet = curInc - curExp;
    const savingsRate = curInc > 0 ? (curNet / curInc) * 100 : 0;
    const expDeltaPct = prevExp > 0 ? ((curExp - prevExp) / prevExp) * 100 : null;

    return {
      curInc,
      curExp,
      curNet,
      prevInc,
      prevExp,
      avgDailySpend,
      savingsRate,
      expDeltaPct,
    };
  }, [transactions, currentMonth, prevMonth]);

  // Account balances accounting for Income, Expense, and Transfers
  const accountBalances = useMemo(() => {
    const map = new Map<
      string,
      { income: number; expense: number; transferIn: number; transferOut: number; balance: number }
    >();

    for (const acc of settings.accounts) {
      map.set(acc, { income: 0, expense: 0, transferIn: 0, transferOut: 0, balance: 0 });
    }

    for (const tx of transactions) {
      const src = map.get(tx.account) ?? {
        income: 0,
        expense: 0,
        transferIn: 0,
        transferOut: 0,
        balance: 0,
      };

      if (tx.type === 'income') {
        src.income += tx.amount;
        src.balance += tx.amount;
        map.set(tx.account, src);
      } else if (tx.type === 'expense') {
        src.expense += tx.amount;
        src.balance -= tx.amount;
        map.set(tx.account, src);
      } else if (tx.type === 'transfer') {
        src.transferOut += tx.amount;
        src.balance -= tx.amount;
        map.set(tx.account, src);

        if (tx.toAccount) {
          const dest = map.get(tx.toAccount) ?? {
            income: 0,
            expense: 0,
            transferIn: 0,
            transferOut: 0,
            balance: 0,
          };
          dest.transferIn += tx.amount;
          dest.balance += tx.amount;
          map.set(tx.toAccount, dest);
        }
      }
    }

    return Array.from(map.entries()).map(([name, data]) => ({ name, ...data }));
  }, [transactions, settings.accounts]);

  // Loan summaries
  const loanSummary = useMemo(() => {
    let takenRemaining = 0;
    let givenRemaining = 0;

    for (const l of loans) {
      const left = Math.max(0, l.totalAmount - l.settledAmount);
      if (l.direction === 'taken') takenRemaining += left;
      else givenRemaining += left;
    }
    return {
      takenRemaining,
      givenRemaining,
      netPosition: givenRemaining - takenRemaining,
    };
  }, [loans]);

  const loansTaken = useMemo(
    () =>
      loans
        .filter((l) => l.direction === 'taken')
        .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate)),
    [loans]
  );

  const loansGiven = useMemo(
    () =>
      loans
        .filter((l) => l.direction === 'given')
        .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate)),
    [loans]
  );

  // Commitment summaries
  const emiSummary = useMemo(() => {
    let monthlyEmiTotal = 0;
    let totalEmiLeftAmount = 0;
    let monthlySalaryTotal = 0;

    for (const c of commitments) {
      if (c.kind === 'emi') {
        const total = c.totalInstallments ?? 1;
        const paid = c.paidInstallments ?? 0;
        const leftCount = Math.max(0, total - paid);
        if (leftCount > 0) {
          monthlyEmiTotal += c.amount;
          totalEmiLeftAmount += c.amount * leftCount;
        }
      } else if (c.kind === 'salary') {
        monthlySalaryTotal += c.amount;
      }
    }
    return { monthlyEmiTotal, totalEmiLeftAmount, monthlySalaryTotal };
  }, [commitments]);

  const emiItems = useMemo(
    () => commitments.filter((c) => c.kind === 'emi').sort((a, b) => a.dayOfMonth - b.dayOfMonth),
    [commitments]
  );
  const salaryAndBillItems = useMemo(
    () =>
      commitments
        .filter((c) => c.kind !== 'emi')
        .sort((a, b) => a.dayOfMonth - b.dayOfMonth),
    [commitments]
  );

  const handleCreateLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(loanTotal);
    const settled = Number(loanSettled || 0);
    if (!loanPerson.trim() || !Number.isFinite(total) || total <= 0) return;

    onAddLoan({
      direction: loanDirection,
      person: loanPerson.trim(),
      totalAmount: Math.round(total * 100) / 100,
      settledAmount: Math.min(total, Math.max(0, Math.round(settled * 100) / 100)),
      expectedDate: loanDate,
      notes: loanNotes.trim() || undefined,
    });

    setLoanPerson('');
    setLoanTotal('');
    setLoanSettled('0');
    setLoanNotes('');
    setShowLoanForm(false);
  };

  const handleConfirmSettle = (loan: LoanRecord) => {
    const val = Number(settleAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    onSettleLoanAmount(loan.id, val, settleLogTx);
    setSettlingLoanId(null);
    setSettleAmount('');
  };

  const handleCreateCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(commAmount);
    const day = Math.min(31, Math.max(1, Math.round(Number(commDay) || 1)));
    if (!commTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;

    const totalInst =
      commKind === 'emi' ? Math.max(1, Math.round(Number(commTotalInst) || 1)) : undefined;
    const paidInst =
      commKind === 'emi'
        ? Math.min(totalInst!, Math.max(0, Math.round(Number(commPaidInst) || 0)))
        : undefined;

    onAddCommitment({
      kind: commKind,
      title: commTitle.trim(),
      amount: Math.round(amt * 100) / 100,
      dayOfMonth: day,
      totalInstallments: totalInst,
      paidInstallments: paidInst,
      account: commAccount,
      category: commCategory,
      notes: commNotes.trim() || undefined,
    });

    setCommTitle('');
    setCommAmount('');
    setCommNotes('');
    setShowCommForm(false);
  };

  const renderLoanCard = (loan: LoanRecord) => {
    const remaining = Math.max(0, loan.totalAmount - loan.settledAmount);
    const pct = loan.totalAmount > 0 ? (loan.settledAmount / loan.totalAmount) * 100 : 0;
    const isTaken = loan.direction === 'taken';
    const isSettled = remaining <= 0.01;
    const isOverdue = !isSettled && loan.expectedDate < todayIso;
    const isSettling = settlingLoanId === loan.id;

    return (
      <div
        key={loan.id}
        className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[var(--color-madder)] truncate">
              {loan.person}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-madder-muted)] flex flex-wrap items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isTaken ? 'Expected to give' : 'Expected to receive'}:{' '}
                <strong
                  className={
                    isOverdue ? 'text-[var(--color-carmine)]' : 'text-[var(--color-madder)]'
                  }
                >
                  {formatShortDate(loan.expectedDate)}
                </strong>
              </span>
              {isOverdue && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--color-carmine)]">Overdue</span>
                </>
              )}
              {isSettled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--color-salvia-ink)]">Settled</span>
                </>
              )}
            </p>
          </div>

          <div className="text-right shrink-0">
            <span className="block text-[11px] text-[var(--color-madder-muted)]">
              {isTaken ? 'Left to give' : 'Left to receive'}
            </span>
            <span
              className={`font-mono tabular-nums text-base sm:text-lg font-semibold ${
                isSettled
                  ? 'text-[var(--color-madder-muted)]'
                  : isTaken
                  ? 'text-[var(--color-carmine)]'
                  : 'text-[var(--color-salvia-ink)]'
              }`}
            >
              {formatINR(remaining)}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full bg-[var(--color-paper)] rounded-sm overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                isTaken ? 'bg-[var(--color-carmine)]' : 'bg-[var(--color-salvia)]'
              }`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--color-madder-muted)]">
            <span>
              {isTaken ? 'Paid' : 'Received'} {formatINR(loan.settledAmount)}
            </span>
            <span>Total {formatINR(loan.totalAmount)}</span>
          </div>
        </div>

        {loan.notes && (
          <p className="text-xs text-[var(--color-madder-muted)]">{loan.notes}</p>
        )}

        {/* Settle / Delete Actions */}
        {isSettling ? (
          <div className="pt-2 border-t border-[var(--color-hairline)] space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="number"
                min="1"
                step="1"
                max={remaining}
                placeholder={`Amount (max ₹${remaining})`}
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="flex-1 min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-surface)] text-[var(--color-madder)] border border-[var(--color-madder)] rounded-md"
                autoFocus
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmSettle(loan)}
                  className="min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setSettlingLoanId(null)}
                  className="min-h-[42px] px-3 py-2 text-xs text-[var(--color-madder-muted)]"
                >
                  Cancel
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--color-madder-muted)]">
              <input
                type="checkbox"
                checked={settleLogTx}
                onChange={(e) => setSettleLogTx(e.target.checked)}
                className="w-4 h-4 accent-[var(--color-madder)]"
              />
              <span>
                Also record as {isTaken ? 'Expense' : 'Income'} in Transaction Ledger
              </span>
            </label>
          </div>
        ) : (
          <div className="pt-2 border-t border-[var(--color-hairline)] flex items-center justify-between gap-2">
            {!isSettled ? (
              <button
                type="button"
                onClick={() => {
                  setSettlingLoanId(loan.id);
                  setSettleAmount(String(remaining));
                }}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[var(--color-madder)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-md transition-colors"
              >
                {isTaken ? '+ Record Repayment' : '+ Mark Received'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-salvia-ink)]">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Completed</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => onDeleteLoan(loan.id)}
              aria-label={`Remove loan for ${loan.person}`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] rounded-md"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="pb-3 border-b border-[var(--color-hairline)]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-madder)]">
          Insights, Loans & EMIs
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[var(--color-madder-muted)]">
          Monthly cashflow analysis, loans taken or given with due dates, EMIs, and salary schedules.
        </p>
      </div>

      {/* Top 4 KPIs (2x2 on Phone) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5">
          <span className="text-xs font-medium text-[var(--color-madder-muted)]">
            {formatMonthLabel(currentMonth)} Net
          </span>
          <p className="mt-2 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-madder)] truncate">
            {formatINR(monthlyMetrics.curNet)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            Savings rate {monthlyMetrics.savingsRate.toFixed(0)}%
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5">
          <span className="text-xs font-medium text-[var(--color-madder-muted)]">
            Loan Taken (To Give)
          </span>
          <p className="mt-2 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-carmine)] truncate">
            {formatINR(loanSummary.takenRemaining)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {loansTaken.filter((l) => l.totalAmount > l.settledAmount).length} active payable
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5">
          <span className="text-xs font-medium text-[var(--color-madder-muted)]">
            Loan Given (To Receive)
          </span>
          <p className="mt-2 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-salvia-ink)] truncate">
            {formatINR(loanSummary.givenRemaining)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {loansGiven.filter((l) => l.totalAmount > l.settledAmount).length} active receivable
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5">
          <span className="text-xs font-medium text-[var(--color-madder-muted)]">
            Monthly EMIs
          </span>
          <p className="mt-2 font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[var(--color-madder)] truncate">
            {formatINR(emiSummary.monthlyEmiTotal)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[var(--color-madder-muted)] tabular-nums">
            {formatINR(emiSummary.totalEmiLeftAmount)} total left
          </p>
        </div>
      </section>

      {/* Segmented Section Tabs (Non-scrolling 3-column grid) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg">
        {(
          [
            { id: 'summary', label: 'Summary' },
            { id: 'loans', label: 'Loans' },
            { id: 'commitments', label: 'EMIs & Bills' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-2 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg sm:rounded-md transition-colors text-center truncate ${
                active
                  ? 'bg-[var(--color-accent)] text-white'
                  : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SPENDING & ACCOUNT BALANCES */}
      {activeTab === 'summary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Month-over-Month Insights */}
          <section className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
              Monthly Pace & Comparison
            </h2>

            <div className="space-y-4 text-sm">
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-madder-muted)]">Average daily spend</span>
                <span className="font-mono tabular-nums font-semibold text-[var(--color-madder)]">
                  {formatINR(monthlyMetrics.avgDailySpend)} / day
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-madder-muted)]">This month expenses</span>
                <span className="font-mono tabular-nums font-semibold text-[var(--color-carmine)]">
                  {formatINR(monthlyMetrics.curExp)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-madder-muted)]">Last month expenses</span>
                <span className="font-mono tabular-nums font-medium text-[var(--color-madder)]">
                  {formatINR(monthlyMetrics.prevExp)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[var(--color-madder-muted)]">Expense change vs last month</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    monthlyMetrics.expDeltaPct === null
                      ? 'text-[var(--color-madder-muted)]'
                      : monthlyMetrics.expDeltaPct > 0
                      ? 'text-[var(--color-carmine)]'
                      : 'text-[var(--color-salvia-ink)]'
                  }`}
                >
                  {monthlyMetrics.expDeltaPct === null
                    ? 'No prior data'
                    : `${monthlyMetrics.expDeltaPct > 0 ? '+' : ''}${monthlyMetrics.expDeltaPct.toFixed(
                        1
                      )}%`}
                </span>
              </div>
            </div>
          </section>

          {/* Account Balances (with Transfers) */}
          <section className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[var(--color-hairline)]">
              <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                Account Balances (All-Time)
              </h2>
              <p className="text-xs text-[var(--color-madder-muted)] mt-0.5">
                Includes credits, debits, and internal transfers between your accounts.
              </p>
            </div>

            <div className="divide-y divide-[var(--color-hairline)]">
              {accountBalances.map((acc) => (
                <div key={acc.name} className="px-5 sm:px-6 py-4 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-[var(--color-madder)]">
                      {acc.name}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-base font-semibold ${
                        acc.balance >= 0
                          ? 'text-[var(--color-salvia-ink)]'
                          : 'text-[var(--color-carmine)]'
                      }`}
                    >
                      {formatINR(acc.balance)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[var(--color-madder-muted)]">
                    <span>In {formatINR(acc.income)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Out {formatINR(acc.expense)}</span>
                    {(acc.transferIn > 0 || acc.transferOut > 0) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Transfers +{formatINR(acc.transferIn)} / -{formatINR(acc.transferOut)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: LOANS TAKEN & GIVEN */}
      {activeTab === 'loans' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--color-madder-muted)]">
              Track money borrowed (to pay back) and money lent (to receive) with target dates.
            </p>
            <button
              type="button"
              onClick={() => setShowLoanForm((v) => !v)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showLoanForm ? 'Close Form' : 'Add Loan Record'}</span>
            </button>
          </div>

          {showLoanForm && (
            <form
              onSubmit={handleCreateLoan}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-[var(--color-madder)]">
                New Loan Entry
              </h3>

              <div className="grid grid-cols-2 gap-2 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg">
                <button
                  type="button"
                  onClick={() => setLoanDirection('taken')}
                  className={`min-h-[42px] text-sm font-medium rounded-md transition-colors ${
                    loanDirection === 'taken'
                      ? 'bg-[var(--color-carmine-solid)] text-white'
                      : 'text-[var(--color-madder-muted)]'
                  }`}
                >
                  Loan Taken (To Give)
                </button>
                <button
                  type="button"
                  onClick={() => setLoanDirection('given')}
                  className={`min-h-[42px] text-sm font-medium rounded-md transition-colors ${
                    loanDirection === 'given'
                      ? 'bg-[var(--color-salvia)] text-[var(--color-madder-deep)] font-semibold'
                      : 'text-[var(--color-madder-muted)]'
                  }`}
                >
                  Loan Given (To Receive)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    {loanDirection === 'taken' ? 'Lender Name' : 'Borrower Name'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Arjun Mehta"
                    value={loanPerson}
                    onChange={(e) => setLoanPerson(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Total Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    placeholder="15000"
                    value={loanTotal}
                    onChange={(e) => setLoanTotal(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Already {loanDirection === 'taken' ? 'Paid' : 'Received'} (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={loanSettled}
                    onChange={(e) => setLoanSettled(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Expected {loanDirection === 'taken' ? 'Payback' : 'Receive'} Date
                  </label>
                  <input
                    type="date"
                    required
                    value={loanDate}
                    onChange={(e) => setLoanDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Agreement or reminder note"
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLoanForm(false)}
                  className="min-h-[42px] px-4 py-2 text-sm text-[var(--color-madder-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md"
                >
                  Save Loan
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Loan Taken Column */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Loan Taken (Money to Give)
                </h2>
                <span className="font-mono tabular-nums text-sm font-semibold text-[var(--color-carmine)]">
                  {formatINR(loanSummary.takenRemaining)}
                </span>
              </div>
              {loansTaken.length === 0 ? (
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl p-6 text-sm text-[var(--color-madder-muted)]">
                  No loans taken recorded.
                </div>
              ) : (
                <div className="space-y-3">{loansTaken.map(renderLoanCard)}</div>
              )}
            </section>

            {/* Loan Given Column */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Loan Given (Money to Receive)
                </h2>
                <span className="font-mono tabular-nums text-sm font-semibold text-[var(--color-salvia-ink)]">
                  {formatINR(loanSummary.givenRemaining)}
                </span>
              </div>
              {loansGiven.length === 0 ? (
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl p-6 text-sm text-[var(--color-madder-muted)]">
                  No loans given recorded.
                </div>
              ) : (
                <div className="space-y-3">{loansGiven.map(renderLoanCard)}</div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: EMIs, SALARY & RECURRING BILLS */}
      {activeTab === 'commitments' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--color-madder-muted)]">
              Track EMI amounts, monthly due dates, remaining installments, salary credits, and fixed bills.
            </p>
            <button
              type="button"
              onClick={() => setShowCommForm((v) => !v)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showCommForm ? 'Close Form' : 'Add EMI / Salary / Bill'}</span>
            </button>
          </div>

          {showCommForm && (
            <form
              onSubmit={handleCreateCommitment}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-[var(--color-madder)]">
                New Recurring Entry
              </h3>

              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg">
                {(
                  [
                    { id: 'emi', label: 'EMI' },
                    { id: 'salary', label: 'Salary (Income)' },
                    { id: 'bill', label: 'Fixed Bill' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCommKind(opt.id);
                      if (opt.id === 'salary') {
                        setCommCategory(settings.incomeCategories[0] ?? 'Salary');
                      } else if (opt.id === 'emi') {
                        setCommCategory(
                          settings.expenseCategories.includes('EMI & Loan')
                            ? 'EMI & Loan'
                            : settings.expenseCategories[0] ?? 'Other Expense'
                        );
                      } else {
                        setCommCategory(settings.expenseCategories[0] ?? 'Housing & Rent');
                      }
                    }}
                    className={`min-h-[42px] px-2 text-xs sm:text-sm font-medium rounded-md transition-colors ${
                      commKind === opt.id
                        ? 'bg-[var(--color-accent)] text-white'
                        : 'text-[var(--color-madder-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      commKind === 'emi'
                        ? 'e.g., Home Loan EMI'
                        : commKind === 'salary'
                        ? 'e.g., Monthly Salary'
                        : 'e.g., House Rent'
                    }
                    value={commTitle}
                    onChange={(e) => setCommTitle(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    placeholder="6450"
                    value={commAmount}
                    onChange={(e) => setCommAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Day of Month (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={commDay}
                    onChange={(e) => setCommDay(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                    Account
                  </label>
                  <select
                    value={commAccount}
                    onChange={(e) => setCommAccount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  >
                    {settings.accounts.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {commKind === 'emi' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                      Total EMI Months
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={commTotalInst}
                      onChange={(e) => setCommTotalInst(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                      EMIs Already Paid
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={commPaidInst}
                      onChange={(e) => setCommPaidInst(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Bank name, auto-debit info, or reminder"
                  value={commNotes}
                  onChange={(e) => setCommNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-madder)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCommForm(false)}
                  className="min-h-[42px] px-4 py-2 text-sm text-[var(--color-madder-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md"
                >
                  Save Entry
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Active EMIs */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  EMIs & Installments
                </h2>
                <span className="font-mono tabular-nums text-xs font-semibold text-[var(--color-carmine)]">
                  {formatINR(emiSummary.monthlyEmiTotal)} / mo
                </span>
              </div>

              {emiItems.length === 0 ? (
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl p-6 text-sm text-[var(--color-madder-muted)]">
                  No EMIs tracked yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {emiItems.map((emi) => {
                    const total = emi.totalInstallments ?? 1;
                    const paid = emi.paidInstallments ?? 0;
                    const leftCount = Math.max(0, total - paid);
                    const amountLeft = leftCount * emi.amount;
                    const pct = total > 0 ? (paid / total) * 100 : 0;
                    const loggedThisMonth = emi.lastLoggedMonth === currentMonth;

                    return (
                      <div
                        key={emi.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-[var(--color-madder)] truncate">
                              {emi.title}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--color-madder-muted)]">
                              Due {formatDayOrdinal(emi.dayOfMonth)} of every month · {emi.account}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="font-mono tabular-nums text-base font-semibold text-[var(--color-carmine)]">
                              {formatINR(emi.amount)}
                            </span>
                            <span className="block text-[11px] text-[var(--color-madder-muted)] font-mono tabular-nums">
                              {leftCount} of {total} left
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="h-2 w-full bg-[var(--color-paper)] rounded-sm overflow-hidden">
                            <div
                              className="h-full bg-[var(--color-madder)] transition-all duration-200"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--color-madder-muted)]">
                            <span>{paid} paid</span>
                            <span>Remaining {formatINR(amountLeft)}</span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[var(--color-hairline)] flex items-center justify-between gap-2">
                          {leftCount === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-salvia-ink)]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>EMI Completed</span>
                            </span>
                          ) : loggedThisMonth ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-salvia-ink)]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Paid for {formatMonthLabel(currentMonth)}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onLogCommitmentToLedger(emi)}
                              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[var(--color-madder)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-md transition-colors"
                            >
                              Pay & Log This Month
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteCommitment(emi.id)}
                            aria-label={`Delete ${emi.title}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] rounded-md"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Salary & Recurring Bills */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Salary & Recurring Bills
                </h2>
                {emiSummary.monthlySalaryTotal > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--color-salvia-ink)]">
                    Salary {formatINR(emiSummary.monthlySalaryTotal)}
                  </span>
                )}
              </div>

              {salaryAndBillItems.length === 0 ? (
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl p-6 text-sm text-[var(--color-madder-muted)]">
                  No recurring salary or fixed bills added yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {salaryAndBillItems.map((item) => {
                    const isSalary = item.kind === 'salary';
                    const loggedThisMonth = item.lastLoggedMonth === currentMonth;

                    return (
                      <div
                        key={item.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-[var(--color-madder)] truncate">
                              {item.title}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--color-madder-muted)]">
                              {isSalary ? 'Salary Income' : 'Fixed Bill'} ·{' '}
                              {formatDayOrdinal(item.dayOfMonth)} of month · {item.account}
                            </p>
                          </div>

                          <span
                            className={`font-mono tabular-nums text-base font-semibold shrink-0 ${
                              isSalary
                                ? 'text-[var(--color-salvia-ink)]'
                                : 'text-[var(--color-carmine)]'
                            }`}
                          >
                            {formatINR(item.amount, isSalary ? 'income' : 'expense')}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[var(--color-hairline)] flex items-center justify-between gap-2">
                          {loggedThisMonth ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-salvia-ink)]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Logged for {formatMonthLabel(currentMonth)}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onLogCommitmentToLedger(item)}
                              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[var(--color-madder)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-md transition-colors"
                            >
                              {isSalary ? '+ Log Salary to Ledger' : '+ Log Bill to Ledger'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteCommitment(item.id)}
                            aria-label={`Delete ${item.title}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] rounded-md"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
