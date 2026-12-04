import type { KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import type { ViewMode } from '../types/ops';

interface TopBarProps {
  activeView: ViewMode;
  onSelectView: (view: ViewMode) => void;
  onOpenNewTask: () => void;
  counts: {
    active: number;
    focusToday: number;
    vault: number;
  };
}

export function TopBar({
  activeView,
  onSelectView,
  onOpenNewTask,
  counts,
}: TopBarProps) {
  const tabs: Array<{ id: ViewMode; label: string; count?: number }> = [
    { id: 'queue', label: 'Queue', count: counts.active > 0 ? counts.active : undefined },
    { id: 'schedule', label: 'Schedule' },
    { id: 'focus', label: "Today's Focus", count: counts.focusToday > 0 ? counts.focusToday : undefined },
    { id: 'vault', label: 'Vault', count: counts.vault > 0 ? counts.vault : undefined },
    { id: 'configure', label: 'Configure' },
  ];

  const handleTabKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIndex =
      e.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : (index - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    onSelectView(nextTab.id);
    const el = document.getElementById(`tab-${nextTab.id}`);
    el?.focus();
  };

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[#2B3142] bg-[#0F1117]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('queue')}
          className="font-display text-[17px] font-semibold tracking-tight text-[#F3F4F6] transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Cadence
        </button>

        {/* Zone 2: Dedicated interactive tab bar */}
        <div
          role="tablist"
          aria-label="Workspace views"
          className="hidden md:flex items-center gap-1 rounded-lg border border-[#2B3142] bg-[#161922] p-1"
        >
          {tabs.map((tab, idx) => {
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelectView(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(idx, e)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#252A38] text-[#F3F4F6] ring-1 ring-[#3A4259]'
                    : 'text-[#9CA3AF] hover:bg-[#1E222D]/70 hover:text-[#F3F4F6]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isActive ? 'text-[#93C5FD]' : 'text-[#7B8499]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Zone 3: Single primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#2563EB] active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Task</span>
          </button>
        </div>
      </div>
    </header>
  );
}
