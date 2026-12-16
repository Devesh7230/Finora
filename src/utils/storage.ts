import {period,schedule,validMonth} from './payments.ts';
import {newestFirst,offsetLabel,validDate,validTime} from './transactionTime.ts';
import {convertPlan,readPlan} from './planning.ts';
import { convertMoney, paise } from './ledger.ts';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type ImportPreview,
  type LedgerBackup,
  type LedgerSettings,
  type LedgerState,
  type LoanRecord,
  type RecurringCommitment,
  type ThemeMode,
  type Transaction,
  type TransactionType,
} from '../types/finance.ts';

export const STORAGE_KEY = 'ledger237_state_v3';
export const LEGACY_KEYS = ['ledger237_state_v2', 'ledger237_state_v1'];
export const CURRENT_SCHEMA_VERSION = 4;

export function createInitialState(): LedgerState {
  return {
    version: CURRENT_SCHEMA_VERSION,
    transactions: [],
    loans: [],
    commitments: [],
    settings: {
      incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
      expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
      openingBalances: {},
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

function readLegacyState(): LedgerState {
  try {
    const currentRaw = window.localStorage.getItem(STORAGE_KEY);
    if (currentRaw !== null) {
      const parsed = JSON.parse(currentRaw) as Partial<LedgerState>;
      if (parsed.version !== 3 ||
          !Array.isArray(parsed.transactions) || !parsed.transactions.every(isValidTransaction) ||
          !Array.isArray(parsed.loans) || !parsed.loans.every(isValidLoan) ||
          !Array.isArray(parsed.commitments) || !parsed.commitments.every(isValidCommitment)) {
        throw new Error('Unreadable ledger');
      }
      return {
        version: CURRENT_SCHEMA_VERSION,
        transactions: parsed.transactions,
        loans: parsed.loans,
        commitments: parsed.commitments,
        settings: {
          incomeCategories: sanitizeStringArray(
            parsed.settings?.incomeCategories,
            DEFAULT_INCOME_CATEGORIES
          ),
          expenseCategories: sanitizeStringArray(
            parsed.settings?.expenseCategories,
            DEFAULT_EXPENSE_CATEGORIES
          ),
          openingBalances: {},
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
      for (const [list, valid] of [
        [parsed.transactions,isValidTransaction], [parsed.loans,isValidLoan], [parsed.commitments,isValidCommitment]
      ] as const) {
        if (list !== undefined && (!Array.isArray(list) || list.some(item=>!valid(item)))) {
          throw new Error('Invalid legacy record');
        }
      }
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
          openingBalances: {},
          accounts: sanitizeStringArray(parsed.settings?.accounts, DEFAULT_ACCOUNTS),
          theme: sanitizeTheme(parsed.settings?.theme),
          lastBackupAt:
            typeof parsed.settings?.lastBackupAt === 'string'
              ? parsed.settings.lastBackupAt
              : null,
        },
      };
      return migrated;
    }

    return createInitialState();
  } catch {
    throw new Error('Cannot read the saved ledger. Finora has stopped to preserve your data. Keep site data intact and check browser storage permissions.');
  }
}

export function loadLedgerState() {
  return convertMoney(readLegacyState(), paise);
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
  const dateOK = typeof tx.date === 'string' && validDate(tx.date);
  return (
    typeof tx.id === 'string' &&
    tx.id.length > 0 &&
    validType &&
    validAmount &&
    validTitle &&
    dateOK &&
    typeof tx.category === 'string' &&
    typeof tx.account === 'string'
  );
}

function isValidLoan(item: unknown): item is LoanRecord {
  if (!item || typeof item !== 'object') return false;
  const l = item as Record<string, unknown>;
  return (
    typeof l.id === 'string' && l.id.trim().length > 0 &&
    (l.direction === 'taken' || l.direction === 'given') &&
    typeof l.person === 'string' &&
    l.person.trim().length > 0 &&
    typeof l.totalAmount === 'number' &&
    Number.isFinite(l.totalAmount) &&
    l.totalAmount > 0 &&
    typeof l.settledAmount === 'number' &&
    Number.isFinite(l.settledAmount) &&
    l.settledAmount >= 0 && l.settledAmount <= l.totalAmount &&
    (l.notes === undefined || typeof l.notes === 'string') &&
    typeof l.expectedDate === 'string' &&
    validDate(l.expectedDate)
  );
}

function isValidCommitment(item: unknown): item is RecurringCommitment {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  if(c.kind==='emi'){
    const total=c.totalInstallments??1;
    const paid=c.paidInstallments??0;
    if(typeof total!=='number' || !Number.isInteger(total) || total<1 || total>1200 ||
       typeof paid!=='number' || !Number.isInteger(paid) || paid<0 || paid>total) return false;
  }
  return (
    typeof c.id === 'string' && c.id.trim().length>0 &&
    typeof c.account==='string' && c.account.trim().length>0 &&
    typeof c.category==='string' && c.category.trim().length>0 &&
    (c.notes===undefined || typeof c.notes==='string') &&
    (c.lastLoggedMonth==null || validMonth(c.lastLoggedMonth)) &&
    (c.firstDueMonth===undefined || validMonth(c.firstDueMonth)) &&
    (c.kind === 'emi' || c.kind === 'salary' || c.kind === 'bill' || c.kind === 'subscription') &&
    typeof c.title === 'string' &&
    c.title.trim().length > 0 &&
    typeof c.amount === 'number' &&
    Number.isFinite(c.amount) &&
    c.amount > 0 &&
    typeof c.dayOfMonth === 'number' && Number.isInteger(c.dayOfMonth) &&
    c.dayOfMonth >= 1 &&
    c.dayOfMonth <= 31
  );
}

export function buildJsonBackup(state: LedgerState): LedgerBackup {
  return {
    app: 'Finora',
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...convertMoney({transactions:state.transactions, loans:state.loans, commitments:state.commitments}, n => n / 100),
    settings: {...state.settings, plan:state.settings.plan && convertPlan(state.settings.plan,n=>n/100), openingBalances: Object.fromEntries(
      Object.entries(state.settings.openingBalances).map(([name,value]) => [name,value/100]))},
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
    'Date', 'Due month', 'Local time', 'UTC offset', 'Created at (UTC)', 'Updated at (UTC)',
    'Type',
    'Title',
    'Category',
    'Account',
    'To Account',
    'Amount (INR)',
    'Payment method', 'Tags', 'Favourite',
    'Notes',
    'ID',
  ];
  const escapeCell = (val: string | number | undefined): string => {
    // Escape spreadsheet formulas in text without changing signed numeric amounts.
    const str = typeof val==='string' && /^\s*[=+@-]/.test(val) ? "'"+val : String(val ?? '');
    if (/[,"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const sorted = [...transactions].sort(newestFirst);
  const rows = sorted.map((tx) =>
    [
      tx.date, tx.dueMonth, tx.time, offsetLabel(tx.utcOffsetMinutes), tx.createdAt, tx.updatedAt,
      tx.loanId ? 'loan principal ' + (tx.type === 'income' ? 'in' : 'out') : tx.type,
      tx.title,
      tx.category,
      tx.account,
      tx.toAccount || '',
      (tx.type === 'expense' ? -tx.amount : tx.amount) / 100,
      tx.paymentMethod, tx.tags?.join(' '), tx.favourite ? 'Yes' : '',
      tx.notes || '',
      tx.id,
    ]
      .map(escapeCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

// Match ID-less exports in paise, ignoring timestamps generated during import.
// Consume one existing row per match so identical purchases retain their count.
function legacyKey(t:Transaction,amount:number) {
  return JSON.stringify([t.type,amount,t.date,t.time,t.utcOffsetMinutes,t.title,t.category,
    t.account,t.toAccount,t.loanId,t.commitmentId,t.dueMonth,t.paymentMethod,
    t.notes||'',t.tags??[],!!t.favourite]);
}

// Compact, deterministic identifier for matching imports only (not an integrity check).
// The ordinal keeps multiple copies of the same purchase distinct.
function legacyPrefix(key:string) {
  let hash=14695981039346656037n;
  for(let i=0;i<key.length;i++){
    hash=BigInt.asUintN(64,(hash^BigInt(key.charCodeAt(i)))*1099511628211n);
  }
  return 'legacy-'+hash.toString(16)+'-';
}

function assignLegacyIds(rows:Transaction[],existing:Transaction[]) {
  if(rows.every(t=>t.id)) return;
  const reserved=new Set(rows.filter(t=>t.id).map(t=>t.id));
  const matches=new Map<string,string[]>();
  const priorIds=new Set(existing.map(t=>t.id));
  const next=new Map<string,number>();
  for(const t of existing) {
    if(reserved.has(t.id) || /^legacy-[0-9a-f]+-\d+$/.test(t.id)) continue;
    const key=legacyKey(t,t.amount);
    const ids=matches.get(key)??[];
    ids.push(t.id);
    matches.set(key,ids);
  }
  for(const t of rows) {
    if(t.id) continue;
    const key=legacyKey(t,paise(t.amount));
    const prefix=legacyPrefix(key);
    let ordinal=next.get(prefix)??0;
    while(reserved.has(prefix+ordinal)) ordinal++;
    const stable=prefix+ordinal;
    next.set(prefix,ordinal+1);
    // Stable IDs survive edits. Fall back to one-to-one content matching
    // for previously imported rows that only have random IDs.
    const candidates=matches.get(key);
    while(candidates?.length && reserved.has(candidates[candidates.length-1])) candidates.pop();
    t.id=priorIds.has(stable)?stable:candidates?.pop()??stable;
    reserved.add(t.id);
  }
}

function parseRupees(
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
  if ((obj.app !== undefined && obj.app !== 'Finora' && obj.app !== 'Ledger 237') ||
      (obj.version!==undefined && (!Number.isInteger(obj.version) || Number(obj.version)<1 || Number(obj.version)>CURRENT_SCHEMA_VERSION))) {
    return { ok: false, error: 'Unsupported backup format or version.' };
  }
  if(obj.settings!==undefined && (!obj.settings || typeof obj.settings!=='object' || Array.isArray(obj.settings)))
    return {ok:false,error:'Invalid backup settings.'};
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
    const amount = typeof e.amount === 'number' ? e.amount :
      typeof e.amount === 'string' && /^\d+(\.\d+)?$/.test(e.amount.trim()) ? Number(e.amount) : NaN;
    const title = typeof e.title === 'string' ? e.title.trim() : '';
    const date = typeof e.date === 'string' ? e.date.slice(0, 10) : '';

    if (!type || !Number.isFinite(amount) || amount <= 0 || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }

    if (!validDate(date) || !validTime(e.time,e.utcOffsetMinutes)) {
      return {ok:false,error:'Invalid transaction date, time or time zone offset. No changes made.'};
    }
    if ([e.loanId,e.commitmentId].some(id=>id!==undefined && (typeof id!=='string' || !id.trim()))) {
      return {ok:false,error:'Invalid payment link.'};
    }
    if (e.dueMonth!==undefined && (!validMonth(e.dueMonth)||!e.commitmentId)) {
      return {ok:false,error:'Invalid payment period.'};
    }
    if(e.subscriptionPayment!==undefined && (typeof e.subscriptionPayment!=='boolean' ||
      (e.subscriptionPayment && (!e.commitmentId || type!=='expense')))){
      return {ok:false,error:'Invalid subscription payment.'};
    }
    normalizedTx.push({
      subscriptionPayment:e.subscriptionPayment===true || undefined,
      dueMonth:e.dueMonth as string|undefined,
      time:e.time as string | undefined,
      utcOffsetMinutes:e.utcOffsetMinutes as number | undefined,
      id: typeof e.id === 'string' ? e.id.trim() : '',
      type,
      amount,
      paymentMethod: typeof e.paymentMethod === 'string' ? e.paymentMethod.trim() || undefined : undefined,
      tags: Array.isArray(e.tags) ? sanitizeStringArray(e.tags, []) : undefined,
      favourite: e.favourite === true || undefined,
      loanId: typeof e.loanId === 'string' && e.loanId ? e.loanId : undefined,
      commitmentId: typeof e.commitmentId === 'string' && e.commitmentId ? e.commitmentId : undefined,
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

  assignLegacyIds(normalizedTx,existingTransactions);
  if (normalizedTx.length !== rawTxList.length || !normalizedTx.every(isValidTransaction)) {
    return {
      ok: false,
      error: 'Invalid transaction in backup. No records were imported.',
    };
  }

  const normalizedLoans: LoanRecord[] = Array.isArray(obj.loans)
    ? obj.loans.filter(isValidLoan)
    : [];
  const normalizedCommitments: RecurringCommitment[] = Array.isArray(obj.commitments)
    ? obj.commitments.filter(isValidCommitment)
    : [];

  const unique = (rows: { id: string }[]) => new Set(rows.map(row => row.id)).size === rows.length;
  if ((obj.loans !== undefined && (!Array.isArray(obj.loans) || normalizedLoans.length !== obj.loans.length)) ||
      (obj.commitments !== undefined && (!Array.isArray(obj.commitments) || normalizedCommitments.length !== obj.commitments.length)) ||
      !unique(normalizedTx) || !unique(normalizedLoans) || !unique(normalizedCommitments) ||
      normalizedTx.some(tx => tx.type === 'transfer' && (!tx.toAccount || tx.account === tx.toAccount))) {
    return { ok: false, error: 'Backup contains invalid records or duplicate IDs. No changes made.' };
  }

  const existingIds = new Set(existingTransactions.map((t) => t.id));
  let duplicateCount = 0;
  let incomeTotal = 0;
  let expenseTotal = 0;
  let transferTotal = 0;
  let minDate = '';
  let maxDate = '';

  for (const tx of normalizedTx) {
    if (existingIds.has(tx.id)) duplicateCount++;
    if (!tx.loanId) {
      if (tx.type === 'income') incomeTotal += paise(tx.amount);
      else if (tx.type === 'expense') expenseTotal += paise(tx.amount);
      else transferTotal += paise(tx.amount);
    }
    if (!minDate || tx.date < minDate) minDate = tx.date;
    if (!maxDate || tx.date > maxDate) maxDate = tx.date;
  }

  let parsedSettings: Partial<LedgerSettings> | null = null;
  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    for(const list of [s.accounts,s.incomeCategories,s.expenseCategories]){
      if(list!==undefined && (!Array.isArray(list) || list.some(name=>typeof name!=='string' || !name.trim())))
        return {ok:false,error:'Invalid account or category list.'};
    }
    const balances = s.openingBalances ?? {};
    if (typeof balances !== 'object' || Array.isArray(balances) ||
        Object.values(balances).some(v => typeof v !== 'number' || !Number.isFinite(v))) {
      return {ok:false, error:'Invalid opening balances.'};
    }
    const names=Array.isArray(s.accounts)?s.accounts.map(name=>name.trim()):undefined;
    if(Object.keys(balances).some(name=>!name.trim() || name!==name.trim() || (names && !names.includes(name)))) {
      return {ok:false,error:'Each opening balance must belong to a listed account. Check the backup account names.'};
    }
    let plan;
    try {
      plan = s.plan === undefined ? undefined : readPlan(s.plan as NonNullable<LedgerSettings['plan']>,sanitizeStringArray(s.accounts,DEFAULT_ACCOUNTS));
    } catch {
      return {ok:false,error:'Invalid budgets, goals or credit card settings in this backup.'};
    }
    parsedSettings = {
      plan,
      openingBalances: Object.fromEntries(Object.entries(balances).map(([k,v]) => [k,paise(v)])),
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
      includesLoans: Array.isArray(obj.loans),
      includesCommitments: Array.isArray(obj.commitments),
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

export function parseBackupFile(...args: Parameters<typeof parseRupees>): ReturnType<typeof parseRupees> {
  try {
    const result = parseRupees(...args);
    if (!result.ok) return result;
    const preview = convertMoney(result.preview, paise);
    const months = new Set<string>();
    for (const tx of preview.transactions) {
      if (tx.commitmentId) {
        const key = JSON.stringify([tx.commitmentId,period(tx)]);
        if (months.has(key)) return {ok:false,error:'Duplicate payment for the same due month.'};
        months.add(key);
      }
      if ((tx.loanId && tx.commitmentId) || ((tx.loanId || tx.commitmentId) && tx.type === 'transfer')) {
        return {ok:false,error:'Invalid linked transaction.'};
      }
    }
    for(const c of preview.commitments) {
      if(preview.transactions.some(t=>t.commitmentId===c.id &&
        ((t.subscriptionPayment && c.kind!=='subscription') || t.type!==(c.kind==='salary'?'income':'expense') || (c.firstDueMonth && period(t)<c.firstDueMonth)))) {
        return {ok:false,error:'Recurring payment conflicts with its schedule.'};
      }
      if((c.openingPaid!==undefined && !c.startMonth) || (c.startMonth!==undefined && !schedule(c,preview.transactions)))
        return {ok:false,error:'EMI dates or paid counts conflict with payment history.'};
    }
    for (const loan of preview.loans) {
      const linked=preview.transactions.filter(t=>t.loanId===loan.id);
      if(linked.some(t=>t.type!==(loan.direction==='taken'?'expense':'income'))) {
        return {ok:false,error:'Loan payment direction does not match the loan.'};
      }
      const paid = linked.reduce((sum,t) => sum+t.amount,0);
      if (paid > loan.settledAmount || loan.settledAmount > loan.totalAmount) {
        return {ok:false,error:'Loan payments do not match the settlement amount.'};
      }
    }
    return {ok:true,preview};
  } catch {
    return {ok:false,error:'Invalid amount. Use at most two decimal places.'};
  }
}
