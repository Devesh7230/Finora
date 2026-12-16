import {PasswordForm} from './Device';
import {unseal} from '../utils/protection';
import type {Snapshot} from '../utils/database';
import {paise} from '../utils/ledger';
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

  ImportPreview,
  LedgerSettings,
  LoanRecord,
  RecurringCommitment,
  ThemeMode,
  Transaction,
} from '../types/finance';
import {inspectBackup,logBackup,parseLog,readLog,watchLog,type BackupKind} from '../utils/backup';

type SettingsTab = 'app' | 'categories' | 'accounts' | 'backup';

interface SettingsViewProps {
  history: Snapshot[];
  onRestore: (revision:number) => void;
  onRename: (oldName:string,name:string) => void;
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: LedgerSettings;
  onUpdateSettings: (partial: Partial<LedgerSettings>) => void;
  device: React.ReactNode;
  onEncrypted:(password:string)=>Promise<File>;
  isCurrent:()=>Promise<boolean>;
  onExportJson: () => void;
  onExportCsv: () => void;
  onApplyImport: (preview: ImportPreview, mode: 'replace' | 'merge',kind:BackupKind) => void;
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
  history, onRestore, onRename,
  transactions,
  loans,
  commitments,
  settings,
  onUpdateSettings,
  device, onEncrypted, isCurrent, onExportJson,
  onExportCsv,
  onApplyImport,
  onClearAllData,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('backup');

  // Category manager state
  const [categoryKind, setCategoryKind] = useState<'expense' | 'income'>('expense');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editingCatVal, setEditingCatVal] = useState('');

  // Account manager state
  const [newAccountName, setNewAccountName] = useState('');
  const [editingAcc, setEditingAcc] = useState<string | null>(null);
  const [editingAccVal, setEditingAccVal] = useState('');

  const log=parseLog(React.useSyncExternalStore(watchLog,readLog));
  const [shareFile,setShareFile]=useState<File|null>(null);
  const [shareMessage,setShareMessage]=useState('');
  const [verification,setVerification]=useState('');
  const [kind,setKind]=useState<BackupKind>('JSON');
  const selection=useRef(0);
  const review=useRef<HTMLElement>(null);
  async function share(){
    if(!shareFile) return;
    try{
      await navigator.share({files:[shareFile]});
      logBackup('Share requested','Encrypted');
      setShareMessage('Share requested. Verify the copy at its destination.');
    }catch(error){
      setShareMessage(error instanceof Error && error.name==='AbortError'?'Sharing cancelled.':'Sharing unavailable. Use the downloaded encrypted file.');
    }
  }
  const [protect,setProtect]=useState(false);
  const [encrypted,setEncrypted]=useState<{text:string,name:string}|null>(null);
  // Backup & Import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const storageKb = (new Blob([JSON.stringify({transactions,loans,commitments,settings})]).size / 1024).toFixed(1);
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
    if (categoryKind==='expense' && settings.plan?.budgets.some(b=>b.category===oldName)) {
      window.alert('Remove the linked category limits in Insights before renaming this category.');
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
    if(categoryKind==='expense' && settings.plan?.budgets.some(b=>b.category===name)) {
      window.alert('Remove the linked category limits in Insights first.');
      return;
    }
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
    if (settings.accounts.some(a => a !== oldName && a.toLowerCase() === clean.toLowerCase()) ||
        (clean !== oldName && transactions.some(t => t.account === clean || t.toAccount === clean))) {
      window.alert('This account name is already in use.');
      return;
    }
    onRename(oldName,clean);
    setEditingAcc(null);
  };

  const handleDeleteAccount = (name: string) => {
    if (settings.accounts.length <= 1) return;
    if (settings.plan?.cards.some(c=>c.account===name) || transactions.some(t => t.account === name || t.toAccount === name) ||
        commitments.some(c => c.account === name) || Object.hasOwn(settings.openingBalances,name)) {
      window.alert('This account has a balance or linked records. Rename it instead.');
      return;
    }
    onUpdateSettings({ accounts: settings.accounts.filter((a) => a !== name) });
  };

  const handleReorderAccounts = (next: string[]) => {
    onUpdateSettings({ accounts: next });
  };

  React.useEffect(()=>{
    if(encrypted || importError || importPreview) review.current?.scrollIntoView({block:'start'});
  },[encrypted,importError,importPreview]);
  // Backup handlers
  async function inspect(text:string,name:string,format:BackupKind,id:number) {
    const state={version:4 as const,transactions,settings,loans,commitments};
    const result=await inspectBackup(text,name,state);
    if(id!==selection.current) return;
    setEncrypted(null);
    if(!result.ok){setImportError(result.error);return;}
    const match=result.matches && await isCurrent();
    if(id!==selection.current) return;
    const logged=logBackup(match?'Verified match':'File checked',format);
    const integrity=result.checked?'Checksum passed. ':format==='Encrypted'?'Decryption passed. ':'Older file without a checksum. Structure checked only. ';
    setVerification(integrity+(match?'Verified against this ledger.':'Valid for preview. This file differs from the saved ledger or is incomplete.')+
      (logged?'':' Device history unavailable.'));
    setKind(format);
    setImportPreview(result.preview);
  }
  const handleFile = async (file: File) => {
    const id=++selection.current;
    setVerification('');
    setShareFile(null);
    setProtect(false);
    setEncrypted(null);
    setImportError(null);
    setImportPreview(null);
    try {
      const text = await file.text();
      if(id!==selection.current) return;
      if (JSON.parse(text)?.format==='Finora-encrypted') {
        setEncrypted({text,name:file.name});
        return;
      }
      await inspect(text,file.name,'JSON',id);
    } catch {
      if(id!==selection.current) return;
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
    if (mode === 'replace' && !window.confirm('Replace current records with the backup? This also replaces budgets, goals and card settings. Empty lists clear existing records. Export a JSON backup first if you want to keep them.')) return;
    onApplyImport(importPreview, mode,kind);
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
                className={`min-h-11 px-2 flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors ${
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
      <div className="grid grid-cols-2 min-[400px]:grid-cols-4 gap-1 p-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg">
        {(
          [
            { id: 'categories', label: 'Categories' },
            { id: 'accounts', label: 'Accounts' },
            { id: 'backup', label: 'Backup' },
            { id: 'app', label: 'App' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-11 px-2 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg sm:rounded-md transition-colors text-center truncate ${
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

      {activeTab==='app' && device}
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
                aria-pressed={categoryKind==='expense'}
                onClick={() => {
                  setCategoryKind('expense');
                  setEditingCat(null);
                }}
                className={`min-h-11 px-4 text-xs font-medium rounded-md transition-colors ${
                  categoryKind === 'expense'
                    ? 'bg-[var(--color-carmine-solid)] text-white'
                    : 'text-[var(--color-madder-muted)]'
                }`}
              >
                Expense ({settings.expenseCategories.length})
              </button>
              <button
                type="button"
                aria-pressed={categoryKind==='income'}
                onClick={() => {
                  setCategoryKind('income');
                  setEditingCat(null);
                }}
                className={`min-h-11 px-4 text-xs font-medium rounded-md transition-colors ${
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
              aria-label={`New ${categoryKind} category`}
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
              aria-label="New account name"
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
          <form className="space-y-3 border-t border-[var(--color-hairline)] pt-4" key={JSON.stringify([settings.accounts,settings.openingBalances])}
            onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              try {
                const entries = settings.accounts.map((name,i) => [name,paise(Number(data.get(String(i))))] as const);
                onUpdateSettings({openingBalances:Object.fromEntries(entries.filter(([,value])=>value !== 0))});
              } catch {window.alert('Enter valid balances with up to two decimal places.');}
            }}>
            <h3 className="font-display text-lg font-semibold">Opening balances</h3>
            <p className="text-xs">Enter each balance before your first recorded transaction. Use a negative value for debt. Check totals in Insights.</p>
            {settings.accounts.map((name,i) => <label key={name} className="flex justify-between items-center gap-3 text-sm">
              <span className="break-all">{name} (INR)</span>
              <input className="w-32 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-paper)] p-2 text-right" type="number" step="0.01" name={String(i)}
                defaultValue={Object.hasOwn(settings.openingBalances,name) ? settings.openingBalances[name]/100 : 0}/>
            </label>)}
            <button className="rounded-lg bg-[var(--color-accent)] p-3 text-sm text-white">Save opening balances</button>
          </form>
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
                    IndexedDB / This browser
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
                    Ledger size
                  </span>
                  <span className="font-semibold text-[var(--color-madder)]">
                    {storageKb} KB
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 border-t border-hairline pt-4 space-y-2 text-sm">
              <h3 className="font-semibold">Backup history</h3>
              <p>{log.verifiedAt?'Last matching file verified on '+new Date(log.verifiedAt).toLocaleString():'No matching backup verified since setup or restore.'}</p>
              <p className="text-xs text-ink-muted">Downloads and shares are requests. Reopen the saved file to check it without importing. Only a match resets reminders.</p>
              <button className="underline py-2" onClick={()=>fileInputRef.current?.click()}>Verify saved backup</button>
              {log.events.length>0 && <details>
                <summary className="cursor-pointer py-2">Recent activity on this device ({log.events.length})</summary>
                {log.events.map((event,i)=><p key={i} className="border-t border-hairline py-2 text-xs">
                  {event.action} · {event.kind} · {new Date(event.at).toLocaleString()}
                </p>)}
              </details>}
            </div>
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
                  file containing your entries, loans, schedules, accounts, budgets, savings goals and card settings so you can restore on another phone or browser.
                </p>
              </div>

              {protect ? <PasswordForm decrypt={false} onCancel={()=>setProtect(false)} onSubmit={async password=>{
                const file=await onEncrypted(password);
                setShareMessage('');
                setShareFile(file);
                setProtect(false);
              }}/> : <button className="rounded-lg bg-accent text-white text-sm py-3 px-4" onClick={()=>{setEncrypted(null);setShareFile(null);setProtect(true);}}>Password-protected backup</button>}
              {shareFile && <div className="text-sm space-y-2">
                {navigator.canShare?.({files:[shareFile]})?<button className="underline py-2" onClick={share}>Share encrypted backup</button>:
                  <p>File sharing unavailable here. Share the encrypted download from Files.</p>}
                <p role="status">{shareMessage}</p>
              </div>}
              <p className="text-xs text-ink-muted">Standard JSON and CSV files below are unencrypted.</p>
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

            <section ref={review} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 bg-[var(--color-carmine)]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[var(--color-madder)]">
                  Verify or import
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

              {encrypted && <PasswordForm decrypt onCancel={()=>setEncrypted(null)} onSubmit={async password=>{
                const id=selection.current;
                const text=await unseal(encrypted.text,password);
                await inspect(text,encrypted.name,'Encrypted',id);
              }}/>}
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

                  <p role="status" className="text-sm">{verification} No changes made.</p>
                  {importPreview.exportedAt && <p className="text-xs">Exported {new Date(importPreview.exportedAt).toLocaleString()}</p>}
                  <p className="text-xs">Current ledger has {transactions.length} entries. Replace keeps a local recovery copy. Merge skips existing IDs and matches older entries without IDs by their details, one at a time.</p>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-[var(--color-madder)]">
                    <div>Transactions: {importPreview.transactions.length}</div>
                    <div>Loans: {importPreview.includesLoans ? importPreview.loans.length : 'unchanged'}</div>
                    <div>Recurring: {importPreview.includesCommitments ? importPreview.commitments.length : 'unchanged'}</div>
                    <div>Budgets: {importPreview.settings?.plan?.budgets.length ?? 0}</div>
                    <div>Goals: {importPreview.settings?.plan?.goals.length ?? 0}</div>
                    <div>Cards: {importPreview.settings?.plan?.cards.length ?? 0}</div>
                    <div>New: {importPreview.newCount}</div>
                    <div className="text-[var(--color-salvia-ink)]">
                      In: {formatINR(importPreview.incomeTotal)}
                    </div>
                    <div className="text-[var(--color-carmine)]">
                      Out: {formatINR(importPreview.expenseTotal)}
                    </div>
                  </div>

                  <p className="text-xs text-ink-muted">Replace restores the backup's plan. Merge keeps your current budgets, goals and card settings.</p>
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

          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5">
            <h2 className="font-display text-lg font-semibold">Local recovery</h2>
            <p className="my-2 text-xs">The last five saved versions stay on this device. Clearing browser data also removes these copies. Keep a JSON backup elsewhere.</p>
            {history.length === 0 && <p className="text-sm">No previous versions yet.</p>}
            {history.map(item => <div key={item.revision} className="flex items-center justify-between gap-3 border-t border-[var(--color-hairline)] py-3 text-sm">
              <span>{new Date(item.savedAt).toLocaleString('en-IN')} / {item.count} entries</span>
              <button className="underline" onClick={()=>onRestore(item.revision)}>Restore</button>
            </div>)}
          </section>
          {/* Clear Browser Data */}
          <section className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl sm:rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-madder)]">
                Reset ledger
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-madder-muted)]">
                Erase entries, loans, recurring payments, budgets, goals, card settings, opening balances, recovery versions, backup history and legacy ledgers. Your account names and preferences stay.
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
