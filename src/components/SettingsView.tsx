import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GripVertical,
  HardDrive,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatINR,
  formatShortDate,
  ImportPreview,
  LedgerSettings,
  LoanRecord,
  RecurringCommitment,
  ThemeMode,
  Transaction,
} from '../types/finance';
import { getStorageByteSize, parseBackupFile } from '../utils/storage';

type SettingsTab = 'categories' | 'accounts' | 'backup';

interface SettingsViewProps {
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: LedgerSettings;
  onUpdateSettings: (partial: Partial<LedgerSettings>) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onApplyImport: (preview: ImportPreview, mode: 'replace' | 'merge') => void;
  onClearAllData: () => void;
}

interface DraggableListProps {
  items: string[];
  editingItem: string | null;
  editingValue: string;
  onEditingValueChange: (val: string) => void;
  onStartEdit: (item: string) => void;
  onConfirmEdit: (oldItem: string) => void;
  onCancelEdit: () => void;
  onDelete: (item: string) => void;
  onReorder: (nextItems: string[]) => void;
  itemLabel: string;
}

function arrayMove(list: string[], from: number, to: number): string[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function DraggableManageList({
  items,
  editingItem,
  editingValue,
  onEditingValueChange,
  onStartEdit,
  onConfirmEdit,
  onCancelEdit,
  onDelete,
  onReorder,
  itemLabel,
}: DraggableListProps) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dragIndexRef = useRef<number | null>(null);
  const [activeDragIndex, setActiveDragIndex] = useState<number | null>(null);

  const handlePointerDown = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragIndexRef.current = index;
    setActiveDragIndex(index);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const currentIdx = dragIndexRef.current;
    if (currentIdx === null) return;

    for (let i = 0; i < items.length; i++) {
      if (i === currentIdx) continue;
      const el = rowRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (
        (i < currentIdx && e.clientY < midY) ||
        (i > currentIdx && e.clientY > midY)
      ) {
        const next = arrayMove(items, currentIdx, i);
        dragIndexRef.current = i;
        setActiveDragIndex(i);
        onReorder(next);
        break;
      }
    }
  };

  const handlePointerEnd = () => {
    dragIndexRef.current = null;
    setActiveDragIndex(null);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      onReorder(arrayMove(items, index, index - 1));
    } else if (e.key === 'ArrowDown' && index < items.length - 1) {
      e.preventDefault();
      onReorder(arrayMove(items, index, index + 1));
    }
  };

  return (
    <div className="divide-y divide-[var(--color-hairline)] border-t border-[var(--color-hairline)]">
      {items.map((item, idx) => {
        const isEditing = editingItem === item;
        const isDragging = activeDragIndex === idx;

        return (
          <div
            key={item}
            ref={(el) => {
              rowRefs.current[idx] = el;
            }}
            className={`py-2.5 flex items-center justify-between gap-2 min-h-[52px] transition-colors ${
              isDragging
                ? 'bg-[var(--color-salvia-tint)] px-2 -mx-2 rounded-md'
                : ''
            }`}
          >
            {isEditing ? (
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={editingValue}
                  onChange={(e) => onEditingValueChange(e.target.value)}
                  maxLength={40}
                  className="flex-1 min-h-[40px] px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-madder)] border border-[var(--color-madder)] rounded-md focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => onConfirmEdit(item)}
                  aria-label={`Save ${itemLabel} name`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white bg-[var(--color-accent)] rounded-md"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCancelEdit}
                  aria-label="Cancel rename"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onPointerDown={(e) => handlePointerDown(idx, e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerEnd}
                    onPointerCancel={handlePointerEnd}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    aria-label={`Drag to reorder ${item}`}
                    title="Drag to reorder"
                    style={{ touchAction: 'none' }}
                    className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] cursor-grab active:cursor-grabbing rounded-md shrink-0 select-none"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-medium text-[var(--color-madder)] truncate">
                    {item}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartEdit(item)}
                    aria-label={`Rename ${item}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-madder)] rounded-md"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() => onDelete(item)}
                    aria-label={`Delete ${item}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-madder-muted)] hover:text-[var(--color-carmine)] disabled:opacity-30 rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SettingsView({
  transactions,
  loans,
  commitments,
  settings,
  onUpdateSettings,
  onExportJson,
  onExportCsv,
  onApplyImport,
  onClearAllData,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('categories');

  // Category manager state
  const [categoryKind, setCategoryKind] = useState<'expense' | 'income'>('expense');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editingCatVal, setEditingCatVal] = useState('');

  // Account manager state
  const [newAccountName, setNewAccountName] = useState('');
  const [editingAcc, setEditingAcc] = useState<string | null>(null);
  const [editingAccVal, setEditingAccVal] = useState('');

  // Backup & Import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const storageKb = (getStorageByteSize() / 1024).toFixed(1);
  const activeCategories =
    categoryKind === 'expense' ? settings.expenseCategories : settings.incomeCategories;

  // Category handlers
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim();
    if (!clean) return;
    if (activeCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setNewCategoryName('');
      return;
    }
    if (categoryKind === 'expense') {
      onUpdateSettings({ expenseCategories: [...settings.expenseCategories, clean] });
    } else {
      onUpdateSettings({ incomeCategories: [...settings.incomeCategories, clean] });
    }
    setNewCategoryName('');
  };

  const handleRenameCategory = (oldName: string) => {
    const clean = editingCatVal.trim();
    if (!clean) {
      setEditingCat(null);
      return;
    }
    const next = Array.from(new Set(activeCategories.map((c) => (c === oldName ? clean : c))));
    if (categoryKind === 'expense') {
      onUpdateSettings({ expenseCategories: next });
    } else {
      onUpdateSettings({ incomeCategories: next });
    }
    setEditingCat(null);
  };

  const handleDeleteCategory = (name: string) => {
    if (activeCategories.length <= 1) return;
    const next = activeCategories.filter((c) => c !== name);
    if (categoryKind === 'expense') {
      onUpdateSettings({ expenseCategories: next });
    } else {
      onUpdateSettings({ incomeCategories: next });
    }
  };

  const handleReorderCategories = (next: string[]) => {
    if (categoryKind === 'expense') {
      onUpdateSettings({ expenseCategories: next });
    } else {
      onUpdateSettings({ incomeCategories: next });
    }
  };

  // Account handlers
  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAccountName.trim();
    if (!clean) return;
    if (settings.accounts.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setNewAccountName('');
      return;
    }
    onUpdateSettings({ accounts: [...settings.accounts, clean] });
    setNewAccountName('');
  };

  const handleRenameAccount = (oldName: string) => {
    const clean = editingAccVal.trim();
    if (!clean) {
      setEditingAcc(null);
      return;
    }
    const next = Array.from(new Set(settings.accounts.map((a) => (a === oldName ? clean : a))));
    onUpdateSettings({ accounts: next });
    setEditingAcc(null);
  };

  const handleDeleteAccount = (name: string) => {
    if (settings.accounts.length <= 1) return;
    onUpdateSettings({ accounts: settings.accounts.filter((a) => a !== name) });
  };

  const handleReorderAccounts = (next: string[]) => {
    onUpdateSettings({ accounts: next });
  };

  // Backup handlers
  const handleFile = async (file: File) => {
    setImportError(null);
    setImportPreview(null);
    try {
      const text = await file.text();
      const result = parseBackupFile(text, file.name, transactions);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      setImportPreview(result.preview);
    } catch {
      setImportError('Could not read the selected file. Please try again.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const confirmImport = (mode: 'replace' | 'merge') => {
    if (!importPreview) return;
    onApplyImport(importPreview, mode);
    setImportPreview(null);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Page Header */}
      <div className="pb-3 border-b border-[var(--color-hairline)]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-madder)]">
          Settings
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[var(--color-madder-muted)]">
          Customize theme, ₹ INR categories, payment accounts, and local browser backups.
        </p>
      </div>

      {/* Theme Appearance Selector */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-madder)]">Theme</h2>
          <p className="text-xs text-[var(--color-madder-muted)] mt-0.5">
            Switch between Light, Dark, or follow your device setting.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg sm:w-72">
          {(
            [
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ] as const
          ).map((opt) => {
            const active = settings.theme === opt.id;
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.id as ThemeMode })}
                className={`min-h-[38px] px-2 flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors ${
                  active
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Segmented Tabs (Non-scrolling 3-column grid) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg">
        {(
          [
            { id: 'categories', label: 'Categories' },
            { id: 'accounts', label: 'Accounts' },
            { id: 'backup', label: 'Backup' },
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

      {/* TAB 1: CATEGORY MANAGER */}
      {activeTab === 'categories' && (
        <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                Category Manager
              </h2>
              <p className="text-xs text-[var(--color-madder-muted)] mt-0.5">
                Drag the grip handle before any name to reorder how categories appear.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setCategoryKind('expense');
                  setEditingCat(null);
                }}
                className={`min-h-[38px] px-4 text-xs font-medium rounded-md transition-colors ${
                  categoryKind === 'expense'
                    ? 'bg-[var(--color-carmine-solid)] text-white'
                    : 'text-[var(--color-madder-muted)]'
                }`}
              >
                Expense ({settings.expenseCategories.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryKind('income');
                  setEditingCat(null);
                }}
                className={`min-h-[38px] px-4 text-xs font-medium rounded-md transition-colors ${
                  categoryKind === 'income'
                    ? 'bg-[var(--color-salvia)] text-[var(--color-madder-deep)] font-semibold'
                    : 'text-[var(--color-madder-muted)]'
                }`}
              >
                Income ({settings.incomeCategories.length})
              </button>
            </div>
          </div>

          <form onSubmit={handleAddCategory} className="flex gap-2.5">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={`Add new ${categoryKind} category...`}
              maxLength={40}
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm text-[var(--color-madder)] bg-[var(--color-paper)]/60 border border-[var(--color-hairline)] rounded-lg sm:rounded-md focus:outline-none focus:bg-[var(--color-surface)] focus:border-[var(--color-madder)]"
            />
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>

          <DraggableManageList
            items={activeCategories}
            editingItem={editingCat}
            editingValue={editingCatVal}
            onEditingValueChange={setEditingCatVal}
            onStartEdit={(cat) => {
              setEditingCat(cat);
              setEditingCatVal(cat);
            }}
            onConfirmEdit={handleRenameCategory}
            onCancelEdit={() => setEditingCat(null)}
            onDelete={handleDeleteCategory}
            onReorder={handleReorderCategories}
            itemLabel="category"
          />
        </section>
      )}

      {/* TAB 2: ACCOUNT / METHOD MANAGER */}
      {activeTab === 'accounts' && (
        <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
              Account & Payment Method Manager
            </h2>
            <p className="text-xs text-[var(--color-madder-muted)] mt-0.5">
              Drag the grip handle before any account to reorder your preferred payment methods.
            </p>
          </div>

          <form onSubmit={handleAddAccount} className="flex gap-2.5">
            <input
              type="text"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="e.g., HDFC Bank, PhonePe UPI, Wallet Cash..."
              maxLength={40}
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm text-[var(--color-madder)] bg-[var(--color-paper)]/60 border border-[var(--color-hairline)] rounded-lg sm:rounded-md focus:outline-none focus:bg-[var(--color-surface)] focus:border-[var(--color-madder)]"
            />
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>

          <DraggableManageList
            items={settings.accounts}
            editingItem={editingAcc}
            editingValue={editingAccVal}
            onEditingValueChange={setEditingAccVal}
            onStartEdit={(acc) => {
              setEditingAcc(acc);
              setEditingAccVal(acc);
            }}
            onConfirmEdit={handleRenameAccount}
            onCancelEdit={() => setEditingAcc(null)}
            onDelete={handleDeleteAccount}
            onReorder={handleReorderAccounts}
            itemLabel="account"
          />
        </section>
      )}

      {/* TAB 3: BACKUP & DATA */}
      {activeTab === 'backup' && (
        <div className="space-y-6">
          {/* Storage Status */}
          <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-start gap-3">
                <HardDrive className="w-5 h-5 text-[var(--color-madder)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--color-madder)]">
                    Local Browser Storage (₹ INR)
                  </h2>
                  <p className="mt-1 text-xs text-[var(--color-madder-muted)]">
                    All records live strictly on this browser. Export before switching phones or clearing site data.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:flex items-center gap-4 sm:gap-6 font-mono tabular-nums text-sm">
                <div>
                  <span className="block text-[11px] font-sans text-[var(--color-madder-muted)]">
                    Entries
                  </span>
                  <span className="font-semibold text-[var(--color-madder)]">
                    {transactions.length}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-sans text-[var(--color-madder-muted)]">
                    Loans / EMIs
                  </span>
                  <span className="font-semibold text-[var(--color-madder)]">
                    {loans.length + commitments.length}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-sans text-[var(--color-madder-muted)]">
                    Size
                  </span>
                  <span className="font-semibold text-[var(--color-madder)]">
                    {storageKb} KB
                  </span>
                </div>
              </div>
            </div>
            {settings.lastBackupAt && (
              <p className="mt-3 text-xs text-[var(--color-madder-muted)]">
                Last exported on {formatShortDate(settings.lastBackupAt.slice(0, 10))}
              </p>
            )}
          </section>

          {/* Export & Import Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 bg-[var(--color-salvia)]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                    Export Data
                  </h2>
                </div>
                <p className="text-sm text-[var(--color-madder-muted)] leading-relaxed">
                  Download a complete <span className="font-mono text-xs text-[var(--color-madder)]">.json</span>{' '}
                  file containing your transactions, loans, EMIs, categories, and accounts so you can restore on another phone or browser.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-lg sm:rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Export Backup (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={onExportCsv}
                  disabled={transactions.length === 0}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] disabled:opacity-45 rounded-lg sm:rounded-md transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              </div>
            </section>

            <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 bg-[var(--color-carmine)]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Import Data
                </h2>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`border border-dashed rounded-xl sm:rounded-lg p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[var(--color-madder)] bg-[var(--color-salvia-tint)]'
                    : 'border-[var(--color-hairline)] bg-[var(--color-paper)]/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <Upload className="w-6 h-6 text-[var(--color-madder)] mx-auto mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-[var(--color-madder)]">
                  Select a Finora .json backup file
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-lg sm:rounded-md transition-colors"
                >
                  Choose Backup File
                </button>
              </div>

              {importError && (
                <div
                  role="alert"
                  className="p-3.5 bg-[var(--color-carmine-tint)] border border-[var(--color-carmine)]/30 rounded-md text-xs font-medium text-[var(--color-carmine)]"
                >
                  {importError}
                </div>
              )}

              {importPreview && (
                <div className="p-4 bg-[var(--color-salvia-tint)] border border-[var(--color-salvia)]/50 rounded-lg space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2
                        className="w-4 h-4 text-[var(--color-salvia-ink)] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-[var(--color-madder)] truncate">
                        {importPreview.fileName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="text-xs text-[var(--color-madder-muted)]"
                    >
                      Dismiss
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-[var(--color-madder)]">
                    <div>Transactions: {importPreview.transactions.length}</div>
                    <div>New: {importPreview.newCount}</div>
                    <div className="text-[var(--color-salvia-ink)]">
                      In: {formatINR(importPreview.incomeTotal)}
                    </div>
                    <div className="text-[var(--color-carmine)]">
                      Out: {formatINR(importPreview.expenseTotal)}
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => confirmImport('replace')}
                      className="min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-[var(--color-accent)] rounded-md"
                    >
                      Replace Existing Data
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmImport('merge')}
                      className="min-h-[40px] px-4 py-2 text-xs font-medium text-[var(--color-madder)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md"
                    >
                      Merge (Skip {importPreview.duplicateCount} Duplicates)
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Clear Browser Data */}
          <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-madder)]">
                Reset Local Storage
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-madder-muted)]">
                Clear all browser transactions, loans, and EMIs to start fresh.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {confirmClear ? (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmClear(false);
                    }}
                    className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-white bg-[var(--color-carmine-solid)] rounded-lg sm:rounded-md"
                  >
                    Confirm Erase All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[42px] px-3 py-2 text-xs text-[var(--color-madder-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  disabled={transactions.length === 0 && loans.length === 0 && commitments.length === 0}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[var(--color-carmine)] border border-[var(--color-carmine)]/35 hover:bg-[var(--color-carmine-tint)] disabled:opacity-45 rounded-lg sm:rounded-md transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Browser Data</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
