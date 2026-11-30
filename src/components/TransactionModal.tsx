import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import {
  getTodayIso,
  LedgerSettings,
  Transaction,
  TransactionType,
} from '../types/finance';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: Transaction | null;
  settings: LedgerSettings;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    type: TransactionType;
    amount: number;
    title: string;
    category: string;
    account: string;
    toAccount?: string;
    date: string;
    notes?: string;
  }) => void;
}

export function TransactionModal({
  isOpen,
  editingTransaction,
  settings,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(settings.expenseCategories[0] ?? 'Other Expense');
  const [account, setAccount] = useState(settings.accounts[0] ?? 'Bank Account');
  const [toAccount, setToAccount] = useState(settings.accounts[1] ?? settings.accounts[0] ?? 'Savings');
  const [date, setDate] = useState(getTodayIso());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const defaultFrom = settings.accounts[0] ?? 'Bank Account';
    const defaultTo =
      settings.accounts.find((a) => a !== defaultFrom) ?? defaultFrom;

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(String(editingTransaction.amount));
      setTitle(editingTransaction.title);
      setCategory(editingTransaction.category);
      setAccount(editingTransaction.account || defaultFrom);
      setToAccount(editingTransaction.toAccount || defaultTo);
      setDate(editingTransaction.date);
      setNotes(editingTransaction.notes || '');
    } else {
      setType('expense');
      setAmount('');
      setTitle('');
      setCategory(settings.expenseCategories[0] ?? 'Other Expense');
      setAccount(defaultFrom);
      setToAccount(defaultTo);
      setDate(getTodayIso());
      setNotes('');
    }
  }, [isOpen, editingTransaction, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const availableCategories =
    type === 'income' ? settings.incomeCategories : settings.expenseCategories;

  const categoryOptions =
    availableCategories.includes(category) || type === 'transfer'
      ? availableCategories
      : [category, ...availableCategories];

  const accountOptions = settings.accounts.includes(account)
    ? settings.accounts
    : [account, ...settings.accounts];

  const toAccountOptions = settings.accounts.includes(toAccount)
    ? settings.accounts
    : [toAccount, ...settings.accounts];

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setError(null);
    if (nextType === 'income') {
      if (!settings.incomeCategories.includes(category)) {
        setCategory(settings.incomeCategories[0] ?? 'Salary');
      }
    } else if (nextType === 'expense') {
      if (!settings.expenseCategories.includes(category)) {
        setCategory(settings.expenseCategories[0] ?? 'Other Expense');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid amount in ₹ greater than zero.');
      return;
    }

    if (type === 'transfer' && settings.accounts.length > 1 && account === toAccount) {
      setError('From Account and To Account must be different for a transfer.');
      return;
    }

    const cleanTitle =
      title.trim() || (type === 'transfer' ? `Transfer to ${toAccount}` : '');
    if (!cleanTitle) {
      setError('Please enter a short description.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please choose a valid date.');
      return;
    }

    onSave({
      id: editingTransaction?.id,
      type,
      amount: Math.round(numericAmount * 100) / 100,
      title: cleanTitle,
      category: type === 'transfer' ? 'Transfer' : category,
      account,
      toAccount: type === 'transfer' ? toAccount : undefined,
      date,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[var(--color-madder)]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[var(--color-surface)] border-t sm:border border-[var(--color-hairline)] rounded-t-2xl sm:rounded-lg shadow-xl">
        {/* Mobile drag handle affordance */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <span className="w-10 h-1 bg-[var(--color-hairline)] rounded-full" />
        </div>

        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
          <h2 id="tx-modal-title" className="font-display text-xl font-semibold text-[var(--color-madder)]">
            {editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* 3-way Type Switch: Expense | Income | Transfer */}
          <div>
            <span className="block text-xs font-medium text-[var(--color-madder-muted)] mb-2">
              Transaction Type
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg">
              <button
                type="button"
                onClick={() => handleTypeChange('expense')}
                className={`min-h-[42px] px-2 text-sm font-medium rounded-md transition-colors duration-150 ${
                  type === 'expense'
                    ? 'bg-[var(--color-carmine)] text-white'
                    : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('income')}
                className={`min-h-[42px] px-2 text-sm font-medium rounded-md transition-colors duration-150 ${
                  type === 'income'
                    ? 'bg-[var(--color-salvia)] text-[var(--color-madder-deep)] font-semibold'
                    : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                }`}
              >
                Income
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('transfer')}
                className={`min-h-[42px] px-2 text-sm font-medium rounded-md transition-colors duration-150 ${
                  type === 'transfer'
                    ? 'bg-[var(--color-madder)] text-white'
                    : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                }`}
              >
                Transfer
              </button>
            </div>
          </div>

          {/* Amount (INR) & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
              >
                Amount (₹ INR)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base text-[var(--color-madder-muted)]">
                  ₹
                </span>
                <input
                  id="tx-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-h-[44px] pl-8 pr-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                required
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="tx-title"
              className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
            >
              Description {type === 'transfer' ? '(Optional)' : ''}
            </label>
            <input
              id="tx-title"
              type="text"
              placeholder={
                type === 'income'
                  ? 'e.g., Monthly Salary, Freelance Payment'
                  : type === 'transfer'
                  ? 'e.g., Savings Transfer, ATM Withdrawal'
                  : 'e.g., Kirana Groceries, Electricity Bill'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
              required={type !== 'transfer'}
            />
          </div>

          {/* Category & Account OR From -> To Account for Transfers */}
          {type === 'transfer' ? (
            <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
              <div className="sm:col-span-5">
                <label
                  htmlFor="tx-from-account"
                  className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
                >
                  From Account
                </label>
                <select
                  id="tx-from-account"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                >
                  {accountOptions.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="hidden sm:flex sm:col-span-1 justify-center pb-3 text-[var(--color-madder-muted)]">
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="tx-to-account"
                  className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
                >
                  To Account
                </label>
                <select
                  id="tx-to-account"
                  value={toAccount}
                  onChange={(e) => setToAccount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                >
                  {toAccountOptions.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tx-category"
                  className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
                >
                  Category
                </label>
                <select
                  id="tx-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tx-account"
                  className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
                >
                  Account / Method
                </label>
                <select
                  id="tx-account"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)]"
                >
                  {accountOptions.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label
              htmlFor="tx-notes"
              className="block text-xs font-medium text-[var(--color-madder-muted)] mb-1.5"
            >
              Notes (Optional)
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              placeholder="UPI ref, merchant note, or reminder"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={240}
              className="w-full px-3.5 py-2 text-base sm:text-sm text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md focus:outline-none focus:border-[var(--color-madder)] resize-none"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-[var(--color-carmine)]" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-[var(--color-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-5 py-2 text-sm font-medium text-white bg-[var(--color-madder)] hover:bg-[var(--color-madder-deep)] rounded-md transition-colors"
            >
              {editingTransaction ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
