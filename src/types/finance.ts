export type TransactionType = 'income' | 'expense' | 'transfer';

export type ActiveView = 'notifications' | 'overview' | 'transactions' | 'insights' | 'settings';

export type LoanDirection = 'taken' | 'given';

export type CommitmentKind = 'emi' | 'salary' | 'bill' | 'subscription';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  account: string; // Source account (or From Account for transfers)
  tags?: string[];
  paymentMethod?: string;
  favourite?: boolean;
  loanId?: string;
  commitmentId?: string;
  subscriptionPayment?: boolean; // Preserve the payment kind after schedule removal.
  dueMonth?: string; // Scheduled period, independent of the payment date
  toAccount?: string; // Destination account for transfers
  date: string; // YYYY-MM-DD
  time?: string; // Local HH:mm, absent for date-only entries
  utcOffsetMinutes?: number; // Minutes east of UTC at the transaction time
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoanRecord {
  id: string;
  direction: LoanDirection;
  person: string;
  totalAmount: number;
  settledAmount: number;
  expectedDate: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

export interface RecurringCommitment {
  id: string;
  kind: CommitmentKind;
  title: string;
  amount: number;
  dayOfMonth: number; // 1-31
  firstDueMonth?: string; // Monthly schedules with no fixed term
  openingPaid?: number; // Installments already paid before ledger tracking
  startMonth?: string; // First EMI due period, absent on older schedules
  totalInstallments?: number;
  paidInstallments?: number;
  account: string;
  category: string;
  notes?: string;
  lastLoggedMonth?: string; // YYYY-MM
  createdAt: string;
}

export interface Plan {
  budgets: { month:string; category:string; limit:number }[];
  goals: { name:string; target:number; saved:number }[];
  cards: { account:string; limit:number; dueDay:number }[];
}

export interface LedgerSettings {
  plan?: Plan;
  incomeCategories: string[];
  expenseCategories: string[];
  accounts: string[];
  openingBalances: Record<string, number>;
  theme: ThemeMode;
  lastBackupAt: string | null;
}

export interface LedgerState {
  version: number;
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: LedgerSettings;
}

export interface LedgerBackup {
  app: 'Finora';
  version: number;
  exportedAt: string;
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: LedgerSettings;
}

export interface ImportPreview {
  fileName: string;
  includesLoans: boolean;
  includesCommitments: boolean;
  exportedAt: string | null;
  transactions: Transaction[];
  loans: LoanRecord[];
  commitments: RecurringCommitment[];
  settings: Partial<LedgerSettings> | null;
  incomeTotal: number;
  expenseTotal: number;
  transferTotal: number;
  duplicateCount: number;
  newCount: number;
  dateRange: { min: string; max: string } | null;
}

export const DEFAULT_INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Refund',
  'Gift',
  'Other Income',
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Housing & Rent',
  'Groceries',
  'Dining',
  'Transport & Fuel',
  'Utilities & Bills',
  'EMI & Loan',
  'Health',
  'Shopping',
  'Subscriptions',
  'Travel',
  'Education',
  'Other Expense',
];

export const DEFAULT_ACCOUNTS = [
  'Bank Account',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Cash',
  'Savings',
];

export let amountsHidden = false;
export function setAmountsHidden(hidden:boolean) {
  amountsHidden=hidden;
}

export function formatINR(amount: number, showSign?: TransactionType): string {
  if (amountsHidden) return '₹••••';
  const abs = Math.abs(amount) / 100;
  const hasDecimals = Math.round(abs * 100) % 100 !== 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(abs);

  if (showSign === 'income') return `+${formatted}`;
  if (showSign === 'expense') return `-${formatted}`;
  if (showSign === 'transfer') return formatted;
  return amount < 0 ? `-${formatted}` : formatted;
}

export function formatCompactINR(amount: number): string {
  if (amountsHidden) return '₹••••';
  const abs = Math.abs(amount) / 100;
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatShortMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function effectiveDueDay(day: number, month: string): number {
  const [year, number] = month.split('-').map(Number);
  return Math.min(day, new Date(year, number, 0).getDate());
}
