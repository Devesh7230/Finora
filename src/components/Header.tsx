import { BarChart3, LayoutDashboard, ListOrdered, Plus, Settings } from 'lucide-react';
import { ActiveView } from '../types/finance';

interface HeaderProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onOpenAddModal: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string; mobileLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', mobileLabel: 'Ledger', icon: ListOrdered },
  { id: 'insights', label: 'Insights', mobileLabel: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export function Header({ activeView, onNavigate, onOpenAddModal }: HeaderProps) {
  return (
    <>
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-hairline)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--color-madder)] whitespace-nowrap shrink-0 min-h-[44px] flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-madder)]"
          >
            Ledger 237
          </button>

          {/* Zone 2: Desktop single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-madder)] ${
                    isActive
                      ? 'text-[var(--color-madder)]'
                      : 'text-[var(--color-madder-muted)] hover:text-[var(--color-madder)]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[var(--color-madder)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-2 text-sm font-medium text-white bg-[var(--color-madder)] hover:bg-[var(--color-madder-deep)] rounded-lg sm:rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-madder)]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Transaction</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--color-surface)]/95 backdrop-blur-md border-t border-[var(--color-hairline)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive
                    ? 'text-[var(--color-madder)] font-semibold'
                    : 'text-[var(--color-madder-muted)]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-5 h-[2px] bg-[var(--color-madder)]"
                  />
                )}
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                <span className="text-[11px] leading-none tracking-tight">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
