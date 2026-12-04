import { useMemo, useState } from 'react';
import { Archive, RotateCcw, Trash2 } from 'lucide-react';
import type { Category, DaySchedule, Priority, TaskItem } from '../types/ops';
import { filterTasksForVault, formatDuration } from '../utils/metrics';

interface VaultViewProps {
  tasks: TaskItem[];
  categories: Category[];
  priorities: Priority[];
  days: DaySchedule[];
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onDeleteTask: (taskId: string) => void;
  onArchiveAllDone: () => void;
  onClearArchived: () => void;
}

export function VaultView({
  tasks,
  categories,
  priorities,
  days,
  onUpdateTask,
  onDeleteTask,
  onArchiveAllDone,
  onClearArchived,
}: VaultViewProps) {
  const [filter, setFilter] = useState<'all' | 'Done' | 'Archived'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const priMap = useMemo(() => new Map(priorities.map((p) => [p.id, p])), [priorities]);
  const dayMap = useMemo(() => new Map(days.map((d) => [d.id, d])), [days]);

  const vaultTasks = useMemo(() => filterTasksForVault(tasks), [tasks]);
  const doneCount = vaultTasks.filter((t) => t.status === 'Done').length;
  const archivedCount = vaultTasks.filter((t) => t.status === 'Archived').length;

  const visible = useMemo(() => {
    if (filter === 'all') return vaultTasks;
    return vaultTasks.filter((t) => t.status === filter);
  }, [vaultTasks, filter]);

  const totalCompletedMinutes = visible.reduce((acc, t) => acc + t.durationMinutes, 0);

  const formatDate = (iso: string | null) => {
    if (!iso) return 'Completed';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Completed';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <section
      aria-label="Completed task vault"
      className="rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6]">
            Completed Vault
          </h1>
          <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
            <span>{doneCount} done</span>
            <span aria-hidden="true" className="mx-1.5 text-[#7B8499]">·</span>
            <span>{archivedCount} archived</span>
            <span aria-hidden="true" className="mx-1.5 text-[#7B8499]">·</span>
            <span>{formatDuration(totalCompletedMinutes)} logged</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doneCount > 0 && (
            <button
              type="button"
              onClick={onArchiveAllDone}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A4259] hover:text-[#F3F4F6] whitespace-nowrap cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Archive all done</span>
            </button>
          )}
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  return;
                }
                onClearArchived();
                setConfirmClear(false);
              }}
              onBlur={() => setConfirmClear(false)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                confirmClear
                  ? 'border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]'
                  : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:border-[#EF4444]/40 hover:text-[#EF4444]'
              }`}
            >
              {confirmClear ? 'Confirm purge archived?' : 'Clear archived'}
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="border-t border-[#2B3142] px-5 py-3">
        <div
          role="group"
          aria-label="Filter completed vault"
          className="inline-flex items-center gap-1 rounded-lg bg-[#161922] p-1"
        >
          {(
            [
              { id: 'all', label: `All (${vaultTasks.length})` },
              { id: 'Done', label: `Done (${doneCount})` },
              { id: 'Archived', label: `Archived (${archivedCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                filter === item.id
                  ? 'bg-[#252A38] text-[#F3F4F6]'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Vault List */}
      {visible.length === 0 ? (
        <div className="border-t border-[#2B3142] px-5 py-12 text-center">
          <p className="text-sm font-medium text-[#F3F4F6]">Your Completed Vault is empty</p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Tasks marked Done or Archived appear here as a permanent execution record.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
          {visible.map((task) => {
            const cat = catMap.get(task.categoryId);
            const pri = priMap.get(task.priorityId);
            const day = task.targetDay === 'unscheduled' ? null : dayMap.get(task.targetDay);

            return (
              <div
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#252A38]/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: cat ? cat.color : '#10B981' }}
                    />
                    <p className="truncate text-sm font-medium text-[#F3F4F6]">{task.title}</p>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9CA3AF] tabular-nums">
                    <span className={task.status === 'Done' ? 'text-[#10B981]' : 'text-[#7B8499]'}>
                      {task.status}
                    </span>
                    <span aria-hidden="true" className="text-[#7B8499]">·</span>
                    <span>{cat ? cat.name : 'Uncategorized'}</span>
                    {pri && (
                      <>
                        <span aria-hidden="true" className="text-[#7B8499]">·</span>
                        <span>{pri.shortCode}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#7B8499]">·</span>
                    <span className="font-mono text-[11px]">{formatDuration(task.durationMinutes)}</span>
                    <span aria-hidden="true" className="text-[#7B8499]">·</span>
                    <span>{day ? day.label : 'Parking Lot'}</span>
                    <span aria-hidden="true" className="text-[#7B8499]">·</span>
                    <span className="text-[#7B8499]">{formatDate(task.completedAt)}</span>
                  </div>
                  {task.notes && (
                    <p className="mt-1 line-clamp-2 text-xs text-[#7B8499]">{task.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateTask(task.id, { status: 'To Do', completedAt: null })}
                    aria-label={`Restore '${task.title}' to To Do`}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Restore</span>
                  </button>
                  {task.status === 'Done' && (
                    <button
                      type="button"
                      onClick={() => onUpdateTask(task.id, { status: 'Archived' })}
                      aria-label={`Archive '${task.title}'`}
                      className="rounded-md border border-[#2B3142] bg-[#161922] p-1.5 text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Permanently delete '${task.title}'`}
                    className="rounded-md border border-[#2B3142] bg-[#161922] p-1.5 text-[#7B8499] transition-colors hover:border-[#EF4444]/40 hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
