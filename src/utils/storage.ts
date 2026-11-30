import {
  DEFAULT_ACCOUNTS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  ImportPreview,
  LedgerBackup,
  LedgerSettings,
  LedgerState,
  LoanRecord,
  RecurringCommitment,
  ThemeMode,
  Transaction,
  TransactionType,
} from '../types/finance';

export const STORAGE_KEY = 'ledger237_state_v3';
const LEGACY_KEYS = ['ledger237_state_v2', 'ledger237_state_v1'];
export const CURRENT_SCHEMA_VERSION = 3;

export const DEFAULT_SETTINGS: LedgerSettings = {
  incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
  expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
  accounts: [...DEFAULT_ACCOUNTS],
  theme: 'light',
  lastBackupAt: null,
};

export function createInitialState(): LedgerState {
  return {
    version: CURRENT_SCHEMA_VERSION,
    transactions: [],
    loans: [],
    commitments: [],
    settings: {
      incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
      expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
      accounts: [...DEFAULT_ACCOUNTS],
      theme: 'light',
      lastBackupAt: null,
    },
  };
}

function sanitizeTheme(val: unknown): ThemeMode {
  return val === 'light' || val === 'dark' || val === 'system' ? val : 'light';
}

function sanitizeStringArray(arr: unknown, fallback: string[]): string[] {
  if (!Array.isArray(arr)) return [...fallback];
  const clean = Array.from(
    new Set(
      arr
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
    )
  );
  return clean.length > 0 ? clean : [...fallback];
}

function isLegacySeedId(id: string): boolean {
  return (
    id.startsWith('seed-') ||
    id.startsWith('loan-seed-') ||
    id.startsWith('comm-seed-')
  );
}

export function loadLedgerState(): LedgerState {
  try {
    const currentRaw = window.localStorage.getItem(STORAGE_KEY);
    if (currentRaw) {
      const parsed = JSON.parse(currentRaw) as Partial<LedgerState>;
      return {
        version: CURRENT_SCHEMA_VERSION,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions.filter(isValidTransaction)
          : [],
        loans: Array.isArray(parsed.loans)
          ? parsed.loans.filter(isValidLoan)
          : [],
        commitments: Array.isArray(parsed.commitments)
          ? parsed.commitments.filter(isValidCommitment)
          : [],
        settings: {
          incomeCategories: sanitizeStringArray(
            parsed.settings?.incomeCategories,
            DEFAULT_INCOME_CATEGORIES
          ),
          expenseCategories: sanitizeStringArray(
            parsed.settings?.expenseCategories,
            DEFAULT_EXPENSE_CATEGORIES
          ),
          accounts: sanitizeStringArray(parsed.settings?.accounts, DEFAULT_ACCOUNTS),
          theme: sanitizeTheme(parsed.settings?.theme),
          lastBackupAt:
            typeof parsed.settings?.lastBackupAt === 'string'
              ? parsed.settings.lastBackupAt
              : null,
        },
      };
    }

    // Migrate only user-created data from legacy keys (strip old sample seed data)
    for (const legacyKey of LEGACY_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const parsed = JSON.parse(legacyRaw) as Partial<LedgerState>;
      const migrated: LedgerState = {
        version: CURRENT_SCHEMA_VERSION,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions.filter(isValidTransaction).filter((t) => !isLegacySeedId(t.id))
          : [],
        loans: Array.isArray(parsed.loans)
          ? parsed.loans.filter(isValidLoan).filter((l) => !isLegacySeedId(l.id))
          : [],
        commitments: Array.isArray(parsed.commitments)
          ? parsed.commitments.filter(isValidCommitment).filter((c) => !isLegacySeedId(c.id))
          : [],
        settings: {
          incomeCategories: sanitizeStringArray(
            parsed.settings?.incomeCategories,
            DEFAULT_INCOME_CATEGORIES
          ),
          expenseCategories: sanitizeStringArray(
            parsed.settings?.expenseCategories,
            DEFAULT_EXPENSE_CATEGORIES
          ),
          accounts: sanitizeStringArray(parsed.settings?.accounts, DEFAULT_ACCOUNTS),
          theme: sanitizeTheme(parsed.settings?.theme),
          lastBackupAt:
            typeof parsed.settings?.lastBackupAt === 'string'
              ? parsed.settings.lastBackupAt
              : null,
        },
      };
      saveLedgerState(migrated);
      return migrated;
    }

    const emptyState = createInitialState();
    saveLedgerState(emptyState);
    return emptyState;
  } catch {
    return createInitialState();
  }
}

export function saveLedgerState(state: LedgerState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getStorageByteSize(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || '';
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isValidTransaction(item: unknown): item is Transaction {
  if (!item || typeof item !== 'object') return false;
  const tx = item as Record<string, unknown>;
  const validType =
    tx.type === 'income' || tx.type === 'expense' || tx.type === 'transfer';
  const validAmount = typeof tx.amount === 'number' && Number.isFinite(tx.amount) && tx.amount > 0;
  const validTitle = typeof tx.title === 'string' && tx.title.trim().length > 0;
  const validDate = typeof tx.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tx.date);
  return (
    typeof tx.id === 'string' &&
    tx.id.length > 0 &&
    validType &&
    validAmount &&
    validTitle &&
    validDate &&
    typeof tx.category === 'string' &&
    typeof tx.account === 'string'
  );
}

function isValidLoan(item: unknown): item is LoanRecord {
  if (!item || typeof item !== 'object') return false;
  const l = item as Record<string, unknown>;
  return (
    typeof l.id === 'string' &&
    (l.direction === 'taken' || l.direction === 'given') &&
    typeof l.person === 'string' &&
    l.person.trim().length > 0 &&
    typeof l.totalAmount === 'number' &&
    Number.isFinite(l.totalAmount) &&
    l.totalAmount > 0 &&
    typeof l.settledAmount === 'number' &&
    Number.isFinite(l.settledAmount) &&
    l.settledAmount >= 0 &&
    typeof l.expectedDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(l.expectedDate)
  );
}

function isValidCommitment(item: unknown): item is RecurringCommitment {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    (c.kind === 'emi' || c.kind === 'salary' || c.kind === 'bill') &&
    typeof c.title === 'string' &&
    c.title.trim().length > 0 &&
    typeof c.amount === 'number' &&
    Number.isFinite(c.amount) &&
    c.amount > 0 &&
    typeof c.dayOfMonth === 'number' &&
    c.dayOfMonth >= 1 &&
    c.dayOfMonth <= 31
  );
}

export function buildJsonBackup(state: LedgerState): LedgerBackup {
  return {
    app: 'Finora',
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    transactions: state.transactions,
    loans: state.loans,
    commitments: state.commitments,
    settings: state.settings,
  };
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function buildCsvExport(transactions: Transaction[]): string {
  const headers = [
    'Date',
    'Type',
    'Title',
    'Category',
    'Account',
    'To Account',
    'Amount (INR)',
    'Notes',
    'ID',
  ];
  const escapeCell = (val: string | number | undefined): string => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((tx) =>
    [
      tx.date,
      tx.type,
      tx.title,
      tx.category,
      tx.account,
      tx.toAccount || '',
      tx.type === 'expense' ? -tx.amount : tx.amount,
      tx.notes || '',
      tx.id,
    ]
      .map(escapeCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function parseBackupFile(
  rawText: string,
  fileName: string,
  existingTransactions: Transaction[]
): { ok: true; preview: ImportPreview } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON. Please choose a Finora .json backup file.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid backup structure.' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawTxList = Array.isArray(obj.transactions) ? obj.transactions : null;

  if (!rawTxList) {
    return {
      ok: false,
      error: 'No transactions array found in this file. Make sure it is a valid Finora backup.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalizedTx: Transaction[] = [];

  for (const entry of rawTxList) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const type: TransactionType | null =
      e.type === 'income' || e.type === 'expense' || e.type === 'transfer' ? e.type : null;
    const amount = typeof e.amount === 'number' ? e.amount : Number(e.amount);
    const title = typeof e.title === 'string' ? e.title.trim() : '';
    const date = typeof e.date === 'string' ? e.date.slice(0, 10) : '';

    if (!type || !Number.isFinite(amount) || amount <= 0 || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }

    normalizedTx.push({
      id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : generateId('tx'),
      type,
      amount: Math.round(amount * 100) / 100,
      title,
      category:
        typeof e.category === 'string' && e.category.trim()
          ? e.category.trim()
          : type === 'transfer'
          ? 'Transfer'
          : 'Other',
      account: typeof e.account === 'string' && e.account.trim() ? e.account.trim() : 'Bank Account',
      toAccount:
        type === 'transfer' && typeof e.toAccount === 'string' && e.toAccount.trim()
          ? e.toAccount.trim()
          : undefined,
      date,
      notes: typeof e.notes === 'string' ? e.notes.trim() : undefined,
      createdAt: typeof e.createdAt === 'string' ? e.createdAt : nowIso,
      updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : nowIso,
    });
  }

  if (normalizedTx.length === 0 && rawTxList.length > 0) {
    return {
      ok: false,
      error: 'No valid transaction records could be read from this file.',
    };
  }

  const normalizedLoans: LoanRecord[] = Array.isArray(obj.loans)
    ? obj.loans.filter(isValidLoan)
    : [];
  const normalizedCommitments: RecurringCommitment[] = Array.isArray(obj.commitments)
    ? obj.commitments.filter(isValidCommitment)
    : [];

  const existingIds = new Set(existingTransactions.map((t) => t.id));
  let duplicateCount = 0;
  let incomeTotal = 0;
  let expenseTotal = 0;
  let transferTotal = 0;
  let minDate = '';
  let maxDate = '';

  for (const tx of normalizedTx) {
    if (existingIds.has(tx.id)) duplicateCount++;
    if (tx.type === 'income') incomeTotal += tx.amount;
    else if (tx.type === 'expense') expenseTotal += tx.amount;
    else transferTotal += tx.amount;
    if (!minDate || tx.date < minDate) minDate = tx.date;
    if (!maxDate || tx.date > maxDate) maxDate = tx.date;
  }

  let parsedSettings: Partial<LedgerSettings> | null = null;
  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    parsedSettings = {
      incomeCategories: Array.isArray(s.incomeCategories)
        ? sanitizeStringArray(s.incomeCategories, DEFAULT_INCOME_CATEGORIES)
        : undefined,
      expenseCategories: Array.isArray(s.expenseCategories)
        ? sanitizeStringArray(s.expenseCategories, DEFAULT_EXPENSE_CATEGORIES)
        : undefined,
      accounts: Array.isArray(s.accounts)
        ? sanitizeStringArray(s.accounts, DEFAULT_ACCOUNTS)
        : undefined,
      theme: s.theme ? sanitizeTheme(s.theme) : undefined,
    };
  }

  return {
    ok: true,
    preview: {
      fileName,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
      transactions: normalizedTx,
      loans: normalizedLoans,
      commitments: normalizedCommitments,
      settings: parsedSettings,
      incomeTotal,
      expenseTotal,
      transferTotal,
      duplicateCount,
      newCount: normalizedTx.length - duplicateCount,
      dateRange: minDate && maxDate ? { min: minDate, max: maxDate } : null,
    },
  };
}
