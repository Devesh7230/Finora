import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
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
} from '../types/finance';

interface TransactionsViewProps {
  transactions: Transaction[];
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
  transactions,
  onOpenAddModal,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionsViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth());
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
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (q) {
          const match =
            tx.title.toLowerCase().includes(q) ||
            tx.category.toLowerCase().includes(q) ||
            tx.account.toLowerCase().includes(q) ||
            (tx.toAccount && tx.toAccount.toLowerCase().includes(q)) ||
            (tx.notes && tx.notes.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [monthTransactions, searchQuery, typeFilter, categoryFilter]);

  const monthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  // Group filtered transactions by date
  const groupedByDay = useMemo(() => {
    const map = new Map<
      string,
      { date: string; dayIncome: number; dayExpense: number; items: Transaction[] }
    >();

    for (const tx of filtered) {
      const group = map.get(tx.date) ?? {
        date: tx.date,
        dayIncome: 0,
        dayExpense: 0,
        items: [],
      };
      if (tx.type === 'income') group.dayIncome += tx.amount;
      else if (tx.type === 'expense') group.dayExpense += tx.amount;
      group.items.push(tx);
      map.set(tx.date, group);
    }

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filtered]);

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
            onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-madder)] hover:border-[var(--color-madder)] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <select
            aria-label="Select month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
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
            onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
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
              Balance
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-madder)]">
              {formatINR(monthSummary.net)}
            </span>
          </div>
        </div>
      </section>

      {/* Collapsible Search Bar (only shown when Search icon clicked) */}
      {showSearch && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-[var(--color-madder-muted)] shrink-0 ml-1" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search description, category, account..."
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
            No transactions in {formatMonthLabel(selectedMonth)}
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

              {/* Transactions on that day */}
              <div className="divide-y divide-[var(--color-hairline)]">
                {dayGroup.items.map((tx) => {
                  const isIncome = tx.type === 'income';
                  const isTransfer = tx.type === 'transfer';
                  const isConfirming = confirmDeleteId === tx.id;

                  return (
                    <div
                      key={tx.id}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--color-paper)]/40 transition-colors"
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
                            {tx.title}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-6 text-xs text-[var(--color-madder-muted)] truncate">
                          {isTransfer
                            ? `Transfer · ${tx.account} → ${tx.toAccount || 'Account'}`
                            : `${tx.category} · ${tx.account}`}
                          {tx.notes ? ` · ${tx.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              aria-label={`Edit ${tx.title}`}
                              className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] rounded-md"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tx.id)}
                              aria-label={`Delete ${tx.title}`}
                              className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] rounded-md"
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
        </div>
      )}
    </div>
  );
}
