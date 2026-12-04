import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import type { Category, DayId, DaySchedule, Priority, TaskItem, TaskStatus } from '../types/ops';
import {
  computeResolvedBlocks,
  filterTasksForFocus,
  formatDuration,
  formatHours,
  isPopulatedTask,
  safePercent,
  sortTasksByPriority,
} from '../utils/metrics';

interface FocusViewProps {
  tasks: TaskItem[];
  days: DaySchedule[];
  activeDay: DaySchedule;
  todayDayId: DayId;
  onSelectDay: (dayId: DayId) => void;
  categories: Category[];
  priorities: Priority[];
  statusLabels: Record<TaskStatus, string>;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleTaskDone: (taskId: string) => void;
  onOpenNewTaskForDay: (dayId: string) => void;
}

export function FocusView({
  tasks,
  days,
  activeDay,
  todayDayId,
  onSelectDay,
  categories,
  priorities,
  statusLabels,
  onUpdateTask,
  onToggleTaskDone,
  onOpenNewTaskForDay,
}: FocusViewProps) {
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const priMap = useMemo(() => new Map(priorities.map((p) => [p.id, p])), [priorities]);
  const blockMap = useMemo(
    () => new Map(computeResolvedBlocks(activeDay).map((b) => [b.id, b])),
    [activeDay]
  );

  const focusTasks = useMemo(
    () => sortTasksByPriority(filterTasksForFocus(tasks, activeDay.id), priorities),
    [tasks, activeDay.id, priorities]
  );

  const dayAllActive = useMemo(
    () =>
      tasks.filter(
        (t) => isPopulatedTask(t) && t.targetDay === activeDay.id && t.status !== 'Archived'
      ),
    [tasks, activeDay.id]
  );
  const dayDoneCount = dayAllActive.filter((t) => t.status === 'Done').length;
  const dayPct = safePercent(dayDoneCount, dayAllActive.length);

  const parkingLotTasks = useMemo(
    () =>
      sortTasksByPriority(
        tasks.filter(
          (t) =>
            isPopulatedTask(t) &&
            t.targetDay === 'unscheduled' &&
            t.status !== 'Done' &&
            t.status !== 'Archived'
        ),
        priorities
      ),
    [tasks, priorities]
  );

  const totalRemainingMinutes = focusTasks.reduce((acc, t) => acc + t.durationMinutes, 0);

  // Interactive Focus Session Timer
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [timerMinutes, setTimerMinutes] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);

  const activeTask = focusTasks.find((t) => t.id === selectedTaskId) ?? focusTasks[0] ?? null;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const setPresetTimer = (mins: number) => {
    setRunning(false);
    setTimerMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const formattedClock = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  return (
    <section
      aria-label={`Today's active focus for ${activeDay.label}`}
      className="rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-4">
        <div>
          <div className="flex items-baseline gap-2">
            <h1 className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6]">
              {activeDay.label} Active Focus
            </h1>
            {activeDay.id === todayDayId && (
              <span className="text-xs font-medium text-[#3B82F6]">Today</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
            {focusTasks.length} incomplete scheduled · {formatDuration(totalRemainingMinutes)} remaining · {dayDoneCount}/{dayAllActive.length} done ({dayPct}%)
            {activeDay.targetHours <= 0 && (
              <span className="text-[#10B981]"> · Rest day (0h target)</span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewTaskForDay(activeDay.id)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
          <span>Schedule for {activeDay.shortLabel}</span>
        </button>
      </div>

      {/* Standalone Day Switcher */}
      <div className="border-t border-[#2B3142] px-6 py-3">
        <div
          role="group"
          aria-label="Switch focus day"
          className="grid grid-cols-7 gap-1.5"
        >
          {days.map((day) => {
            const isSelected = day.id === activeDay.id;
            const isRest = day.targetHours <= 0;
            const pendingCount = filterTasksForFocus(tasks, day.id).length;
            return (
              <button
                key={day.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectDay(day.id)}
                className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#3B82F6] bg-[#252A38] text-[#F3F4F6]'
                    : 'border-transparent bg-[#161922]/60 text-[#9CA3AF] hover:bg-[#161922] hover:text-[#F3F4F6]'
                }`}
              >
                <span className="text-xs font-medium leading-none">{day.shortLabel}</span>
                <span
                  className={`mt-1.5 font-mono text-[11px] tabular-nums leading-none ${
                    isRest ? 'text-[#10B981]' : 'text-[#7B8499]'
                  }`}
                >
                  {isRest ? 'Rest' : `${formatHours(day.targetHours)}${pendingCount > 0 ? ` · ${pendingCount}` : ''}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Focus Timer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#2B3142] bg-[#161922]/60 px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-[#7B8499]">Session timer</p>
          <p className="mt-0.5 truncate text-xs font-medium text-[#F3F4F6]">
            {activeTask ? activeTask.title : 'Select or schedule a task to focus on'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            {[25, 50, 90].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPresetTimer(m)}
                className={`rounded border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                  timerMinutes === m && !running
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                    : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          <span
            aria-label="Timer remaining"
            className="min-w-[64px] text-center font-mono text-lg font-medium tabular-nums text-[#F3F4F6]"
          >
            {formattedClock}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRunning((prev) => !prev)}
              aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
              className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] cursor-pointer"
            >
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPresetTimer(timerMinutes)}
              aria-label="Reset focus timer"
              className="rounded-lg border border-[#2B3142] bg-[#1E222D] p-1.5 text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Active Day Incomplete Task List */}
      {focusTasks.length === 0 ? (
        <div className="border-t border-[#2B3142] px-5 py-12 text-center">
          <p className="text-sm font-medium text-[#F3F4F6]">
            {activeDay.targetHours <= 0
              ? `${activeDay.label} is clear for rest and recovery`
              : `No pending tasks scheduled for ${activeDay.label}`}
          </p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Add a task directly to {activeDay.label} or pull an unscheduled item from your Parking Lot below.
          </p>
          <button
            type="button"
            onClick={() => onOpenNewTaskForDay(activeDay.id)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add task to {activeDay.label}</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
          {focusTasks.map((task) => {
            const category = catMap.get(task.categoryId);
            const priority = priMap.get(task.priorityId);
            const linkedBlock = task.timeBlockId ? blockMap.get(task.timeBlockId) : undefined;
            const isSelected = activeTask?.id === task.id;
            const isInProgress = task.status === 'In Progress';

            return (
              <div
                key={task.id}
                className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 transition-colors ${
                  isSelected ? 'bg-[#252A38]/60' : 'hover:bg-[#252A38]/30'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTaskDone(task.id)}
                    aria-label={`Complete '${task.title}'`}
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#3A4259] bg-[#161922] text-transparent transition-colors hover:border-[#10B981] hover:text-[#10B981] cursor-pointer"
                  >
                    <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskId(task.id);
                        setPresetTimer(Math.min(180, task.durationMinutes));
                      }}
                      className="text-left text-sm font-medium text-[#F3F4F6] hover:text-white cursor-pointer"
                    >
                      {task.title}
                    </button>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9CA3AF]">
                      {category && (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-[2px]"
                            style={{ backgroundColor: category.color }}
                          />
                          <span>{category.name}</span>
                        </span>
                      )}
                      {category && priority && (
                        <span aria-hidden="true" className="text-[#7B8499]">·</span>
                      )}
                      {priority && (
                        <span style={{ color: priority.color }} className="font-medium">
                          {priority.label}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-[#7B8499]">·</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {formatDuration(task.durationMinutes)}
                      </span>
                      <span aria-hidden="true" className="text-[#7B8499]">·</span>
                      <span className={isInProgress ? 'text-[#93C5FD]' : 'text-[#7B8499]'}>
                        {statusLabels[task.status] || task.status}
                      </span>
                      {linkedBlock && (
                        <>
                          <span aria-hidden="true" className="text-[#7B8499]">·</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#93C5FD]">
                            {linkedBlock.resolvedStart}–{linkedBlock.resolvedEnd} · {linkedBlock.title}
                          </span>
                        </>
                      )}
                    </div>

                    {task.notes && (
                      <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF] whitespace-pre-line">
                        {task.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTask(task.id, {
                        status: isInProgress ? 'To Do' : 'In Progress',
                      })
                    }
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isInProgress
                        ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#93C5FD]'
                        : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
                    }`}
                  >
                    {isInProgress ? 'In Progress' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTask(task.id, { targetDay: 'unscheduled', timeBlockId: null })
                    }
                    className="rounded-md border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] whitespace-nowrap cursor-pointer"
                  >
                    Defer
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Unscheduled / Parking Lot Quick-Pull */}
      {parkingLotTasks.length > 0 && (
        <div className="border-t border-[#2B3142]">
          <div className="flex items-center justify-between bg-[#161922]/50 px-5 py-2.5">
            <span className="text-xs font-medium text-[#9CA3AF]">
              Parking Lot{' '}
              <span className="font-mono text-[#7B8499] tabular-nums">
                ({parkingLotTasks.length} unscheduled)
              </span>
            </span>
          </div>
          <div className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
            {parkingLotTasks.slice(0, 6).map((task) => {
              const cat = catMap.get(task.categoryId);
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-[#252A38]/30"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: cat ? cat.color : '#64748B' }}
                    />
                    <span className="truncate text-[#F3F4F6]">{task.title}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[#7B8499] shrink-0">
                      {formatDuration(task.durationMinutes)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateTask(task.id, { targetDay: activeDay.id })}
                    className="inline-flex items-center gap-1 rounded border border-[#2B3142] bg-[#161922] px-2 py-1 text-[11px] font-medium text-[#93C5FD] hover:border-[#3B82F6]/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Move to {activeDay.shortLabel}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
