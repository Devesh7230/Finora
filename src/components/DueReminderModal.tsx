import { CalendarClock, Check, Clock, X } from 'lucide-react';
import {
  formatINR,
  formatShortDate,
  LoanRecord,
  RecurringCommitment,
} from '../types/finance';

export type DueItem =
  | { kind: 'commitment'; item: RecurringCommitment }
  | { kind: 'loan'; item: LoanRecord };

interface DueReminderModalProps {
  dueItems: DueItem[];
  onPaid: (due: DueItem) => void;
  onUnpaid: (due: DueItem) => void;
  onAskLater: (due: DueItem) => void;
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

export function DueReminderModal({
  dueItems,
  onPaid,
  onUnpaid,
  onAskLater,
}: DueReminderModalProps) {
  if (dueItems.length === 0) return null;

  const current = dueItems[0];
  const isCommitment = current.kind === 'commitment';

  const title = isCommitment ? current.item.title : current.item.person;
  const amount = isCommitment
    ? current.item.amount
    : Math.max(0, current.item.totalAmount - current.item.settledAmount);

  const subtitle = isCommitment
    ? `${
        current.item.kind === 'emi'
          ? 'EMI Due'
          : current.item.kind === 'salary'
          ? 'Expected Salary'
          : 'Recurring Bill Due'
      } · ${formatDayOrdinal(current.item.dayOfMonth)} of this month · ${current.item.account}`
    : `${
        current.item.direction === 'taken' ? 'Loan Repayment Due' : 'Loan Receipt Expected'
      } · Expected ${formatShortDate(current.item.expectedDate)}`;

  const isReceivable =
    (isCommitment && current.item.kind === 'salary') ||
    (!isCommitment && current.item.direction === 'given');

  const questionText = isReceivable
    ? 'Was this amount received?'
    : isCommitment && current.item.kind === 'emi'
    ? 'Was this EMI paid?'
    : 'Was this payment completed?';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[var(--color-madder)]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="due-reminder-title"
    >
      <div className="w-full sm:max-w-md bg-[var(--color-surface)] border-t sm:border border-[var(--color-hairline)] rounded-t-2xl sm:rounded-lg shadow-xl overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <span className="w-10 h-1 bg-[var(--color-hairline)] rounded-full" />
        </div>

        <div className="px-5 sm:px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock
              className="w-4 h-4 text-[var(--color-carmine)] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="due-reminder-title"
              className="font-display text-lg font-semibold text-[var(--color-madder)]"
            >
              Due Reminder
            </h2>
          </div>
          {dueItems.length > 1 && (
            <span className="text-xs font-mono tabular-nums text-[var(--color-madder-muted)]">
              1 of {dueItems.length}
            </span>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-[var(--color-paper)] border border-[var(--color-hairline)] rounded-lg p-4 space-y-1.5">
            <p className="text-base font-semibold text-[var(--color-madder)]">{title}</p>
            <p className="text-xs text-[var(--color-madder-muted)]">{subtitle}</p>
            <p
              className={`pt-1 font-mono tabular-nums text-2xl font-semibold ${
                isReceivable ? 'text-[var(--color-salvia-ink)]' : 'text-[var(--color-carmine)]'
              }`}
            >
              {formatINR(amount)}
            </p>
          </div>

          <p className="text-sm font-medium text-[var(--color-madder)]">{questionText}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onPaid(current)}
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-madder)] hover:bg-[var(--color-madder-deep)] rounded-lg sm:rounded-md transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{isReceivable ? 'Received' : 'Paid'}</span>
            </button>

            <button
              type="button"
              onClick={() => onUnpaid(current)}
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[var(--color-carmine)] bg-[var(--color-carmine-tint)] border border-[var(--color-carmine)]/30 hover:border-[var(--color-carmine)] rounded-lg sm:rounded-md transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Unpaid</span>
            </button>

            <button
              type="button"
              onClick={() => onAskLater(current)}
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[var(--color-madder-muted)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-madder)] rounded-lg sm:rounded-md transition-colors"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Ask Later</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
