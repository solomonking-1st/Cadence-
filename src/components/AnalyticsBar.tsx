import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { DaySchedule, OverallMetrics } from '../types/ops';
import { formatDuration, formatHours } from '../utils/metrics';

interface AnalyticsBarProps {
  metrics: OverallMetrics;
  activeDay: DaySchedule;
  onSelectCategoryFilter?: (categoryId: string) => void;
  activeCategoryFilter?: string;
}

export function AnalyticsBar({
  metrics,
  activeDay,
  onSelectCategoryFilter,
  activeCategoryFilter,
}: AnalyticsBarProps) {
  const [showBreakdown, setShowBreakdown] = useState(true);

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (metrics.overallCompletionPercent / 100) * ringCircumference;

  return (
    <section
      aria-label="Execution progress and analytics"
      className="rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      {/* 4-column KPI strip separated by crisp hairline dividers */}
      <div className="grid grid-cols-2 xl:grid-cols-4">
        {/* Metric 1: Overall Completion with SVG Ring */}
        <div className="flex items-center gap-3.5 border-r border-b border-[#2B3142] p-4 sm:px-5 xl:border-b-0">
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            className="shrink-0 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke="#161922"
              strokeWidth="4"
            />
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="min-w-0">
            <p className="text-xs text-[#9CA3AF] truncate">Overall completion</p>
            <p
              data-testid="overall-completion-pct"
              className="mt-0.5 font-mono text-xl font-medium tabular-nums text-[#F3F4F6] leading-tight"
            >
              {metrics.overallCompletionPercent}%
            </p>
            <p className="mt-0.5 text-[11px] text-[#7B8499] tabular-nums truncate">
              {metrics.doneCount} of {metrics.totalActive} tasks done
            </p>
          </div>
        </div>

        {/* Metric 2: Active Day Completion */}
        <div className="flex flex-col justify-center border-b border-[#2B3142] p-4 sm:px-5 xl:border-r xl:border-b-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#9CA3AF] truncate">{activeDay.label} progress</p>
            <span className="font-mono text-xs tabular-nums text-[#10B981]">
              {metrics.activeDayCompletionPercent}%
            </span>
          </div>
          <p className="mt-0.5 font-mono text-xl font-medium tabular-nums text-[#F3F4F6] leading-tight">
            {metrics.activeDayDone}/{metrics.activeDayTotal}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#161922]">
            <div
              className="h-full rounded-full bg-[#10B981] transition-all duration-300"
              style={{ width: `${metrics.activeDayCompletionPercent}%` }}
            />
          </div>
        </div>

        {/* Metric 3: Active Day Load vs Target */}
        <div className="flex flex-col justify-center border-r border-[#2B3142] p-4 sm:px-5">
          <p className="text-xs text-[#9CA3AF] truncate">{activeDay.shortLabel} task load</p>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-medium tabular-nums text-[#F3F4F6] leading-tight">
              {formatDuration(metrics.activeDayTaskMinutes)}
            </span>
            <span className="font-mono text-xs tabular-nums text-[#7B8499]">
              / {metrics.isRestDay ? 'Rest' : formatHours(activeDay.targetHours)}
            </span>
          </div>
          <p
            className={`mt-0.5 text-[11px] tabular-nums truncate ${
              metrics.activeDayTaskMinutes > metrics.activeDayTargetMinutes
                ? 'text-[#F59E0B]'
                : 'text-[#7B8499]'
            }`}
          >
            {metrics.isRestDay
              ? metrics.activeDayTaskMinutes > 0
                ? 'Scheduled on rest day'
                : '0h recovery target'
              : metrics.activeDayTaskMinutes > metrics.activeDayTargetMinutes
              ? `Over by ${formatDuration(metrics.activeDayTaskMinutes - metrics.activeDayTargetMinutes)}`
              : `${metrics.activeDayRemaining} remaining today`}
          </p>
        </div>

        {/* Metric 4: Queue Snapshot */}
        <div className="flex flex-col justify-center p-4 sm:px-5">
          <p className="text-xs text-[#9CA3AF] truncate">Queue breakdown</p>
          <p className="mt-0.5 font-mono text-xl font-medium tabular-nums text-[#F3F4F6] leading-tight">
            {formatDuration(metrics.totalAllocatedMinutes)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#7B8499] tabular-nums truncate">
            {metrics.inProgressCount} active · {metrics.unscheduledCount} parking lot
          </p>
        </div>
      </div>

      {/* Category Progress Breakdown Bars */}
      <div className="border-t border-[#2B3142]">
        <button
          type="button"
          onClick={() => setShowBreakdown((prev) => !prev)}
          aria-expanded={showBreakdown}
          className="flex w-full items-center justify-between px-5 py-2.5 text-xs text-[#9CA3AF] transition-colors hover:bg-[#252A38]/40 hover:text-[#F3F4F6] cursor-pointer"
        >
          <span className="font-medium text-[#F3F4F6]">
            Category Progress{' '}
            <span className="font-normal text-[#7B8499]">
              · {metrics.categoryMetrics.length} categories
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#7B8499]">
            <span>{showBreakdown ? 'Collapse' : 'Expand'}</span>
            {showBreakdown ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </button>

        {showBreakdown && (
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[#2B3142] px-5 py-4 sm:grid-cols-2 xl:grid-cols-3">
            {metrics.categoryMetrics.map((cat) => {
              const isSelected = activeCategoryFilter === cat.categoryId && cat.categoryId !== '';
              const barWidth = cat.total === 0 ? 0 : cat.completionPercent;
              return (
                <button
                  key={cat.categoryId || 'uncategorized'}
                  type="button"
                  onClick={() => {
                    if (!onSelectCategoryFilter) return;
                    onSelectCategoryFilter(isSelected ? 'all' : cat.categoryId || 'uncategorized');
                  }}
                  className={`group flex flex-col gap-1.5 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#252A38]' : 'hover:bg-[#161922]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate font-medium text-[#F3F4F6]">{cat.name}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF] shrink-0">
                      {cat.done}/{cat.total} · {cat.completionPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161922]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
