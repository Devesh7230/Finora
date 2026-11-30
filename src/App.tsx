import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { DueItem, DueReminderModal } from './components/DueReminderModal';
import { Header } from './components/Header';
import { InsightsView } from './components/InsightsView';
import { OverviewView } from './components/OverviewView';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import {
  ActiveView,
  getCurrentYearMonth,
  getTodayIso,
  ImportPreview,
  LedgerSettings,
  LedgerState,
  LoanRecord,
  RecurringCommitment,
  Transaction,
  TransactionType,
} from './types/finance';
import {
  buildCsvExport,
  buildJsonBackup,
  generateId,
  loadLedgerState,
  saveLedgerState,
  triggerFileDownload,
} from './utils/storage';

const REMINDER_ACK_KEY = 'ledger237_reminder_ack_v1';

interface ToastState {
  message: string;
  tone: 'neutral' | 'success';
}

function loadTodayUnpaidIds(todayIso: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(REMINDER_ACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === todayIso) clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

export default function App() {
  const [ledger, setLedger] = useState<LedgerState>(() => loadLedgerState());
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const todayIso = getTodayIso();
  const currentMonth = getCurrentYearMonth();
  const todayDay = new Date().getDate();

  const [unpaidAckMap, setUnpaidAckMap] = useState<Record<string, string>>(() =>
    loadTodayUnpaidIds(todayIso)
  );
  const [sessionSnoozedIds, setSessionSnoozedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    saveLedgerState(ledger);
  }, [ledger]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const theme = ledger.settings.theme;
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [ledger.settings.theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REMINDER_ACK_KEY, JSON.stringify(unpaidAckMap));
    } catch {
      // Ignore storage errors
    }
  }, [unpaidAckMap]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, tone: 'neutral' | 'success' = 'success') => {
    setToast({ message, tone });
  };

  // Compute due EMI / Salary / Bill / Loan items whose date has arrived
  const dueReminders = useMemo<DueItem[]>(() => {
    const list: DueItem[] = [];

    for (const c of ledger.commitments) {
      if (c.lastLoggedMonth === currentMonth) continue;
      if (c.kind === 'emi') {
        const total = c.totalInstallments ?? 1;
        const paid = c.paidInstallments ?? 0;
        if (paid >= total) continue;
      }
      if (c.dayOfMonth <= todayDay) {
        const key = `comm:${c.id}`;
        if (unpaidAckMap[key] !== todayIso && !sessionSnoozedIds.has(key)) {
          list.push({ kind: 'commitment', item: c });
        }
      }
    }

    for (const l of ledger.loans) {
      if (l.settledAmount >= l.totalAmount) continue;
      if (l.expectedDate <= todayIso) {
        const key = `loan:${l.id}`;
        if (unpaidAckMap[key] !== todayIso && !sessionSnoozedIds.has(key)) {
          list.push({ kind: 'loan', item: l });
        }
      }
    }

    return list;
  }, [ledger.commitments, ledger.loans, currentMonth, todayDay, todayIso, unpaidAckMap, sessionSnoozedIds]);

  const handleOpenAddModal = () => {
    setEditingTx(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleSaveTransaction = (payload: {
    id?: string;
    type: TransactionType;
    amount: number;
    title: string;
    category: string;
    account: string;
    toAccount?: string;
    date: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    if (payload.id) {
      setLedger((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === payload.id
            ? {
                ...tx,
                type: payload.type,
                amount: payload.amount,
                title: payload.title,
                category: payload.category,
                account: payload.account,
                toAccount: payload.toAccount,
                date: payload.date,
                notes: payload.notes,
                updatedAt: now,
              }
            : tx
        ),
      }));
      showToast('Transaction updated');
    } else {
      const created: Transaction = {
        id: generateId('tx'),
        type: payload.type,
        amount: payload.amount,
        title: payload.title,
        category: payload.category,
        account: payload.account,
        toAccount: payload.toAccount,
        date: payload.date,
        notes: payload.notes,
        createdAt: now,
        updatedAt: now,
      };
      setLedger((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      showToast('Saved to browser storage');
    }
  };

  const handleDeleteTransaction = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));
    showToast('Transaction removed', 'neutral');
  };

  const handleUpdateSettings = (partial: Partial<LedgerSettings>) => {
    setLedger((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...partial,
      },
    }));
    showToast('Settings updated');
  };

  const handleAddLoan = (loan: Omit<LoanRecord, 'id' | 'createdAt'>) => {
    const created: LoanRecord = {
      ...loan,
      id: generateId('loan'),
      createdAt: new Date().toISOString(),
    };
    setLedger((prev) => ({
      ...prev,
      loans: [created, ...prev.loans],
    }));
    showToast('Loan record saved');
  };

  const handleSettleLoanAmount = (
    loanId: string,
    deltaAmount: number,
    alsoLogTransaction: boolean
  ) => {
    const target = ledger.loans.find((l) => l.id === loanId);
    if (!target) return;

    const remaining = Math.max(0, target.totalAmount - target.settledAmount);
    const applied = Math.min(remaining, deltaAmount);
    if (applied <= 0) return;

    const now = new Date().toISOString();
    const newTx: Transaction | null = alsoLogTransaction
      ? {
          id: generateId('tx'),
          type: target.direction === 'taken' ? 'expense' : 'income',
          amount: applied,
          title:
            target.direction === 'taken'
              ? `Loan Repayment to ${target.person}`
              : `Loan Received from ${target.person}`,
          category:
            target.direction === 'taken'
              ? ledger.settings.expenseCategories.includes('EMI & Loan')
                ? 'EMI & Loan'
                : ledger.settings.expenseCategories[0] ?? 'Other Expense'
              : ledger.settings.incomeCategories[0] ?? 'Other Income',
          account: ledger.settings.accounts[0] ?? 'Bank Account',
          date: getTodayIso(),
          notes: target.notes,
          createdAt: now,
          updatedAt: now,
        }
      : null;

    setLedger((prev) => ({
      ...prev,
      loans: prev.loans.map((l) =>
        l.id === loanId
          ? {
              ...l,
              settledAmount: Math.min(l.totalAmount, l.settledAmount + applied),
            }
          : l
      ),
      transactions: newTx ? [newTx, ...prev.transactions] : prev.transactions,
    }));

    showToast(
      alsoLogTransaction
        ? 'Loan updated and logged to transactions'
        : 'Loan progress updated'
    );
  };

  const handleDeleteLoan = (loanId: string) => {
    setLedger((prev) => ({
      ...prev,
      loans: prev.loans.filter((l) => l.id !== loanId),
    }));
    showToast('Loan record removed', 'neutral');
  };

  const handleAddCommitment = (item: Omit<RecurringCommitment, 'id' | 'createdAt'>) => {
    const created: RecurringCommitment = {
      ...item,
      id: generateId('comm'),
      createdAt: new Date().toISOString(),
    };
    setLedger((prev) => ({
      ...prev,
      commitments: [created, ...prev.commitments],
    }));
    showToast('Recurring entry saved');
  };

  const handleLogCommitmentToLedger = (commitment: RecurringCommitment) => {
    const curMonth = getCurrentYearMonth();
    const now = new Date().toISOString();
    const isSalary = commitment.kind === 'salary';

    const createdTx: Transaction = {
      id: generateId('tx'),
      type: isSalary ? 'income' : 'expense',
      amount: commitment.amount,
      title: commitment.title,
      category: commitment.category,
      account: commitment.account,
      date: getTodayIso(),
      notes: commitment.notes,
      createdAt: now,
      updatedAt: now,
    };

    setLedger((prev) => ({
      ...prev,
      transactions: [createdTx, ...prev.transactions],
      commitments: prev.commitments.map((c) => {
        if (c.id !== commitment.id) return c;
        const nextPaid =
          c.kind === 'emi'
            ? Math.min(c.totalInstallments ?? 999, (c.paidInstallments ?? 0) + 1)
            : c.paidInstallments;
        return {
          ...c,
          paidInstallments: nextPaid,
          lastLoggedMonth: curMonth,
        };
      }),
    }));

    showToast(`${commitment.title} logged to transactions`);
  };

  const handleDeleteCommitment = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      commitments: prev.commitments.filter((c) => c.id !== id),
    }));
    showToast('Recurring entry removed', 'neutral');
  };

  // Due reminder popup actions
  const handleDuePaid = (due: DueItem) => {
    if (due.kind === 'commitment') {
      handleLogCommitmentToLedger(due.item);
    } else {
      const remaining = Math.max(0, due.item.totalAmount - due.item.settledAmount);
      handleSettleLoanAmount(due.item.id, remaining, true);
    }
  };

  const handleDueUnpaid = (due: DueItem) => {
    const key = due.kind === 'commitment' ? `comm:${due.item.id}` : `loan:${due.item.id}`;
    setUnpaidAckMap((prev) => ({ ...prev, [key]: todayIso }));
    showToast('Marked as unpaid for today', 'neutral');
  };

  const handleDueAskLater = (due: DueItem) => {
    const key = due.kind === 'commitment' ? `comm:${due.item.id}` : `loan:${due.item.id}`;
    setSessionSnoozedIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const handleExportJson = () => {
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const updatedLedger: LedgerState = {
      ...ledger,
      settings: {
        ...ledger.settings,
        lastBackupAt: now.toISOString(),
      },
    };
    setLedger(updatedLedger);

    const backup = buildJsonBackup(updatedLedger);
    const filename = `finora-backup-${dateStamp}.json`;
    triggerFileDownload(JSON.stringify(backup, null, 2), filename, 'application/json');
    showToast(`Exported ${filename}`);
  };

  const handleExportCsv = () => {
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const csv = buildCsvExport(ledger.transactions);
    const filename = `finora-transactions-${dateStamp}.csv`;
    triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
    showToast(`Exported ${filename}`);
  };

  const handleApplyImport = (preview: ImportPreview, mode: 'replace' | 'merge') => {
    if (mode === 'replace') {
      setLedger((prev) => ({
        ...prev,
        transactions: preview.transactions,
        loans: preview.loans.length > 0 ? preview.loans : prev.loans,
        commitments:
          preview.commitments.length > 0 ? preview.commitments : prev.commitments,
        settings: {
          ...prev.settings,
          incomeCategories:
            preview.settings?.incomeCategories ?? prev.settings.incomeCategories,
          expenseCategories:
            preview.settings?.expenseCategories ?? prev.settings.expenseCategories,
          accounts: preview.settings?.accounts ?? prev.settings.accounts,
          theme: preview.settings?.theme ?? prev.settings.theme,
        },
      }));
      showToast(`Restored ${preview.transactions.length} transactions from backup`);
    } else {
      setLedger((prev) => {
        const existingTxIds = new Set(prev.transactions.map((t) => t.id));
        const newTxs = preview.transactions.filter((t) => !existingTxIds.has(t.id));

        const existingLoanIds = new Set(prev.loans.map((l) => l.id));
        const newLoans = preview.loans.filter((l) => !existingLoanIds.has(l.id));

        const existingCommIds = new Set(prev.commitments.map((c) => c.id));
        const newComms = preview.commitments.filter((c) => !existingCommIds.has(c.id));

        return {
          ...prev,
          transactions: [...newTxs, ...prev.transactions],
          loans: [...newLoans, ...prev.loans],
          commitments: [...newComms, ...prev.commitments],
        };
      });
      showToast(`Merged ${preview.newCount} new transactions`);
    }
    setActiveView('transactions');
  };

  const handleClearAllData = () => {
    setLedger((prev) => ({
      ...prev,
      transactions: [],
      loans: [],
      commitments: [],
    }));
    showToast('All browser data cleared', 'neutral');
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[var(--color-paper)] text-[var(--color-madder)]">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        onOpenAddModal={handleOpenAddModal}
      />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 pt-6 pb-24 md:py-10">
        {activeView === 'overview' && (
          <OverviewView
            transactions={ledger.transactions}
            onOpenAddModal={handleOpenAddModal}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'transactions' && (
          <TransactionsView
            transactions={ledger.transactions}
            onOpenAddModal={handleOpenAddModal}
            onEditTransaction={handleOpenEditModal}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeView === 'insights' && (
          <InsightsView
            transactions={ledger.transactions}
            loans={ledger.loans}
            commitments={ledger.commitments}
            settings={ledger.settings}
            onAddLoan={handleAddLoan}
            onSettleLoanAmount={handleSettleLoanAmount}
            onDeleteLoan={handleDeleteLoan}
            onAddCommitment={handleAddCommitment}
            onLogCommitmentToLedger={handleLogCommitmentToLedger}
            onDeleteCommitment={handleDeleteCommitment}
            onQuickAddTransaction={handleSaveTransaction}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            transactions={ledger.transactions}
            loans={ledger.loans}
            commitments={ledger.commitments}
            settings={ledger.settings}
            onUpdateSettings={handleUpdateSettings}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
            onApplyImport={handleApplyImport}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-[var(--color-hairline)] bg-[var(--color-surface)]">
        <div className="max-w-[1200px] mx-auto px-8 py-5 flex items-center justify-between gap-3 text-xs text-[var(--color-madder-muted)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="w-2.5 h-2.5 bg-[var(--color-carmine)]" />
              <span className="w-2.5 h-2.5 bg-[var(--color-salvia)]" />
              <span className="w-2.5 h-2.5 bg-[var(--color-madder)]" />
            </span>
            <span>Finora · Indian Rupee (₹) personal ledger stored locally in browser</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleExportJson}
              className="hover:text-[var(--color-madder)] hover:underline transition-colors"
            >
              Export Backup
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="hover:text-[var(--color-madder)] hover:underline transition-colors"
            >
              Settings & Backup
            </button>
          </div>
        </div>
      </footer>

      <TransactionModal
        isOpen={modalOpen}
        editingTransaction={editingTx}
        settings={ledger.settings}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
      />

      {/* Due EMI / Loan Reminder Popup */}
      {!modalOpen && (
        <DueReminderModal
          dueItems={dueReminders}
          onPaid={handleDuePaid}
          onUnpaid={handleDueUnpaid}
          onAskLater={handleDueAskLater}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm bg-[var(--color-accent)] text-white px-4 py-3 rounded-lg sm:rounded-md shadow-lg flex items-center gap-3 text-sm"
        >
          {toast.tone === 'success' && (
            <Check className="w-4 h-4 text-[var(--color-salvia)] shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/75 hover:text-white min-w-[32px] min-h-[32px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
