import { useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  Category,
  DayId,
  DaySchedule,
  OverallMetrics,
  TaskItem,
  TimeBlock,
  TimeBlockType,
} from '../types/ops';
import { BLOCK_TYPE_META, createStandardDayBlocks, generateId } from '../utils/defaults';
import {
  computeResolvedBlocks,
  formatDuration,
  formatHours,
  isPopulatedTask,
  reorderList,
} from '../utils/metrics';

interface ScheduleColumnProps {
  days: DaySchedule[];
  tasks: TaskItem[];
  activeDayId: DayId;
  todayDayId: DayId;
  categories: Category[];
  metrics: OverallMetrics;
  onSelectDay: (dayId: DayId) => void;
  onUpdateDay: (dayId: DayId, patch: Partial<DaySchedule>) => void;
  onOpenScheduleConfig: () => void;
}

const QUICK_DURATIONS = [15, 30, 45, 60, 90, 120];

export function ScheduleColumn({
  days,
  tasks,
  activeDayId,
  todayDayId,
  categories,
  metrics,
  onSelectDay,
  onUpdateDay,
  onOpenScheduleConfig,
}: ScheduleColumnProps) {
  const activeDay = days.find((d) => d.id === activeDayId) ?? days[0];
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [lastNonZeroHours, setLastNonZeroHours] = useState<Record<string, number>>({});
  const [confirmClear, setConfirmClear] = useState(false);

  if (!activeDay) return null;

  const resolvedBlocks = computeResolvedBlocks(activeDay);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const tasksByBlockId = new Map<string, TaskItem[]>();
  for (const t of tasks) {
    if (!isPopulatedTask(t) || t.status === 'Archived') continue;
    if (t.targetDay !== activeDay.id || !t.timeBlockId) continue;
    const list = tasksByBlockId.get(t.timeBlockId) ?? [];
    list.push(t);
    tasksByBlockId.set(t.timeBlockId, list);
  }

  const handleHoursChange = (raw: string) => {
    if (raw === '') {
      onUpdateDay(activeDay.id, { targetHours: 0 });
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(24, Math.max(0, Math.round(parsed * 4) / 4));
    if (clamped > 0) {
      setLastNonZeroHours((prev) => ({ ...prev, [activeDay.id]: clamped }));
    }
    onUpdateDay(activeDay.id, { targetHours: clamped });
  };

  const handleToggleRestDay = () => {
    if (activeDay.targetHours > 0) {
      setLastNonZeroHours((prev) => ({ ...prev, [activeDay.id]: activeDay.targetHours }));
      onUpdateDay(activeDay.id, { targetHours: 0 });
    } else {
      const restore = lastNonZeroHours[activeDay.id] ?? 8;
      onUpdateDay(activeDay.id, { targetHours: restore });
    }
  };

  const handleAddBlock = (type: TimeBlockType) => {
    const meta = BLOCK_TYPE_META[type];
    const lastBlock = resolvedBlocks[resolvedBlocks.length - 1];
    const nextStart = lastBlock ? lastBlock.resolvedEnd : activeDay.startTime || '08:30';
    const newBlock: TimeBlock = {
      id: generateId('blk'),
      title: meta.defaultTitle,
      type,
      durationMinutes: meta.defaultMinutes,
      startTime: nextStart,
      categoryId: null,
      notes: '',
      completed: false,
    };
    onUpdateDay(activeDay.id, { blocks: [...activeDay.blocks, newBlock] });
    setEditingBlockId(newBlock.id);
    setConfirmClear(false);
  };

  const handleUpdateBlock = (blockId: string, patch: Partial<TimeBlock>) => {
    const nextBlocks = activeDay.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b));
    onUpdateDay(activeDay.id, { blocks: nextBlocks });
  };

  const handleDeleteBlock = (blockId: string) => {
    onUpdateDay(activeDay.id, { blocks: activeDay.blocks.filter((b) => b.id !== blockId) });
    if (editingBlockId === blockId) setEditingBlockId(null);
  };

  const handleMoveBlock = (fromIndex: number, toIndex: number) => {
    const reordered = reorderList(activeDay.blocks, fromIndex, toIndex);
    onUpdateDay(activeDay.id, { blocks: reordered });
  };

  const handleDragStart = (index: number, e: DragEvent<HTMLDivElement>) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (index: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) setDragOverIndex(index);
  };

  const handleDrop = (targetIndex: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      handleMoveBlock(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleResetDayBlueprint = () => {
    onUpdateDay(activeDay.id, {
      blocks: createStandardDayBlocks(activeDay.id, activeDay.targetHours),
    });
    setEditingBlockId(null);
    setConfirmClear(false);
  };

  const handleClearBlocks = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    onUpdateDay(activeDay.id, { blocks: [] });
    setEditingBlockId(null);
    setConfirmClear(false);
  };

  // Visual stacked allocation bar widths (safe from NaN / division by zero)
  const barDenominator = Math.max(
    metrics.activeDayTargetMinutes,
    metrics.activeDayFocusBlockMinutes + metrics.activeDayBufferMinutes,
    1
  );
  const focusBarPct = Math.min(100, (metrics.activeDayFocusBlockMinutes / barDenominator) * 100);
  const bufferBarPct = Math.min(
    100 - focusBarPct,
    (metrics.activeDayBufferMinutes / barDenominator) * 100
  );

  const isRest = activeDay.targetHours <= 0;

  return (
    <aside
      aria-label="Daily schedule and rest architecture"
      className="flex flex-col rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      {/* Column Header */}
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-[#F3F4F6]">
            Daily Schedule
          </h2>
          <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
            {formatHours(metrics.weeklyTargetHours)} weekly target · {days.length} days · No weekly cap
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScheduleConfig}
          className="text-xs font-medium text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Edit week
        </button>
      </div>

      {/* Dynamic Day Strip */}
      <div className="border-t border-[#2B3142] px-4 py-3">
        <div
          role="tablist"
          aria-label="Select schedule day"
          className="grid grid-cols-7 gap-1"
        >
          {days.map((day) => {
            const isSelected = day.id === activeDay.id;
            const isToday = day.id === todayDayId;
            const dayIsRest = day.targetHours <= 0;
            return (
              <button
                key={day.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`${day.label}, ${dayIsRest ? 'Rest day' : `${formatHours(day.targetHours)} target`}${isToday ? ', today' : ''}`}
                onClick={() => {
                  onSelectDay(day.id);
                  setEditingBlockId(null);
                  setConfirmClear(false);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 transition-colors duration-150 cursor-pointer ${
                  isSelected
                    ? 'border-[#3B82F6] bg-[#252A38] text-[#F3F4F6]'
                    : 'border-transparent bg-transparent text-[#9CA3AF] hover:bg-[#161922] hover:text-[#F3F4F6]'
                }`}
              >
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {day.shortLabel}
                </span>
                <span
                  className={`mt-1.5 font-mono text-[11px] tabular-nums leading-none ${
                    dayIsRest
                      ? 'text-[#10B981]'
                      : isSelected
                      ? 'text-[#F3F4F6]'
                      : 'text-[#7B8499]'
                  }`}
                >
                  {dayIsRest ? 'Rest' : formatHours(day.targetHours)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Day Operating Controls */}
      <div className="border-t border-[#2B3142] px-5 py-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-display text-sm font-semibold text-[#F3F4F6] truncate">
              {activeDay.label}
            </h3>
            {activeDay.id === todayDayId && (
              <span className="text-xs text-[#3B82F6] font-medium whitespace-nowrap">Today</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleRestDay}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRest
                ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/20'
                : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:border-[#3A4259] hover:text-[#F3F4F6]'
            }`}
          >
            {isRest ? 'Rest day (0h)' : 'Set rest day'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9CA3AF]">Target hours</span>
            <div className="relative flex items-center">
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={activeDay.targetHours}
                onChange={(e) => handleHoursChange(e.target.value)}
                aria-label={`${activeDay.label} target operating hours`}
                className="w-full rounded-lg border border-[#2B3142] bg-[#161922] py-1.5 pr-6 pl-2.5 font-mono text-xs tabular-nums text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 font-mono text-[11px] text-[#7B8499]">
                h
              </span>
            </div>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9CA3AF]">Day start</span>
            <input
              type="time"
              value={activeDay.startTime}
              onChange={(e) => onUpdateDay(activeDay.id, { startTime: e.target.value || '08:30' })}
              aria-label={`${activeDay.label} start time`}
              className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9CA3AF]">Block timing</span>
            <button
              type="button"
              onClick={() => onUpdateDay(activeDay.id, { autoCascade: !activeDay.autoCascade })}
              aria-pressed={activeDay.autoCascade}
              className={`h-[30px] rounded-lg border px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeDay.autoCascade
                  ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#93C5FD]'
                  : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {activeDay.autoCascade ? 'Auto flow' : 'Manual'}
            </button>
          </div>
        </div>

        {/* Capacity Breakdown Bar */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
            <span className="text-[#9CA3AF]">
              {isRest ? (
                <span className="text-[#10B981]">Protected rest day</span>
              ) : (
                <>
                  <span className="text-[#F3F4F6] font-medium">
                    {formatDuration(metrics.activeDayFocusBlockMinutes)}
                  </span>{' '}
                  work blocks of {formatHours(activeDay.targetHours)}
                </>
              )}
            </span>
            <span
              className={`font-mono text-[11px] ${
                metrics.isOverAllocated ? 'text-[#F59E0B]' : 'text-[#7B8499]'
              }`}
            >
              {isRest
                ? metrics.activeDayTaskMinutes > 0
                  ? `${formatDuration(metrics.activeDayTaskMinutes)} scheduled`
                  : '0h load'
                : metrics.isOverAllocated
                ? `Over by ${formatDuration(
                    Math.max(metrics.activeDayTaskMinutes, metrics.activeDayFocusBlockMinutes) -
                      metrics.activeDayTargetMinutes
                  )}`
                : `${metrics.activeDayLoadPercent}% used`}
            </span>
          </div>
          <div
            aria-label="Daily block capacity meter"
            className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#161922]"
          >
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${isRest ? 0 : focusBarPct}%`,
                backgroundColor: metrics.isOverAllocated ? '#F59E0B' : '#3B82F6',
              }}
            />
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${isRest ? 0 : bufferBarPct}%`,
                backgroundColor: '#64748B',
              }}
            />
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#7B8499] tabular-nums">
            <span>Buffers: {formatDuration(metrics.activeDayBufferMinutes)}</span>
            <span aria-hidden="true">·</span>
            <span>Rest/Meal: {formatDuration(metrics.activeDayRestMinutes)}</span>
            <span aria-hidden="true">·</span>
            <span>Tasks: {formatDuration(metrics.activeDayTaskMinutes)}</span>
          </div>
        </div>
      </div>

      {/* Time Blocks Timeline */}
      <div className="border-t border-[#2B3142]">
        <div className="flex items-center justify-between px-5 py-2.5 text-xs text-[#9CA3AF]">
          <span className="font-medium text-[#F3F4F6]">
            Time Blocks{' '}
            <span className="font-mono text-[#7B8499] tabular-nums">({resolvedBlocks.length})</span>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleResetDayBlueprint}
              title="Load standard blueprint for current target hours"
              className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Blueprint</span>
            </button>
            {resolvedBlocks.length > 0 && (
              <button
                type="button"
                onClick={handleClearBlocks}
                onBlur={() => setConfirmClear(false)}
                className={`text-[11px] transition-colors cursor-pointer ${
                  confirmClear
                    ? 'font-medium text-[#EF4444]'
                    : 'text-[#7B8499] hover:text-[#EF4444]'
                }`}
              >
                {confirmClear ? 'Confirm clear?' : 'Clear'}
              </button>
            )}
          </div>
        </div>

        {resolvedBlocks.length === 0 ? (
          <div className="border-t border-[#2B3142] px-5 py-8 text-center">
            <p className="text-sm text-[#9CA3AF]">No time blocks configured for {activeDay.label}.</p>
            <p className="mt-1 text-xs text-[#7B8499]">
              Add a focus block, 15-minute buffer, or rest break below.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
            {resolvedBlocks.map((block, index) => {
              const meta = BLOCK_TYPE_META[block.type];
              const linkedCat = block.categoryId ? catMap.get(block.categoryId) : undefined;
              const swatchColor = linkedCat ? linkedCat.color : meta.color;
              const isEditing = editingBlockId === block.id;
              const isDragTarget = dragOverIndex === index && dragIndex !== index;

              return (
                <div
                  key={block.id}
                  draggable={!isEditing}
                  onDragStart={(e) => handleDragStart(index, e)}
                  onDragOver={(e) => handleDragOver(index, e)}
                  onDrop={(e) => handleDrop(index, e)}
                  onDragEnd={handleDragEnd}
                  className={`transition-colors duration-150 ${
                    isDragTarget ? 'bg-[#3B82F6]/10' : 'hover:bg-[#252A38]/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5 px-4 py-2.5">
                    {/* Drag Grip */}
                    <span
                      aria-hidden="true"
                      className="mt-1 hidden sm:inline-flex text-[#7B8499]/60 cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </span>

                    {/* Block Done Checkbox */}
                    <button
                      type="button"
                      onClick={() => handleUpdateBlock(block.id, { completed: !block.completed })}
                      aria-label={`${block.completed ? 'Mark incomplete' : 'Mark complete'} time block '${block.title}'`}
                      aria-pressed={block.completed}
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${
                        block.completed
                          ? 'border-[#10B981] bg-[#10B981] text-[#0F1117]'
                          : 'border-[#3A4259] bg-[#161922] hover:border-[#9CA3AF]'
                      }`}
                    >
                      {block.completed && <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />}
                    </button>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: swatchColor }}
                        />
                        <span
                          className={`truncate text-sm font-medium ${
                            block.completed ? 'text-[#7B8499] line-through' : 'text-[#F3F4F6]'
                          }`}
                        >
                          {block.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#9CA3AF] tabular-nums">
                        <span className="font-mono text-[11px] text-[#9CA3AF]">
                          {block.resolvedStart}–{block.resolvedEnd}
                        </span>
                        <span aria-hidden="true" className="text-[#7B8499]">·</span>
                        <span className="font-mono text-[11px] text-[#7B8499]">
                          {formatDuration(block.durationMinutes)}
                        </span>
                        <span aria-hidden="true" className="text-[#7B8499]">·</span>
                        <span className="text-[11px] text-[#7B8499]">
                          {linkedCat ? linkedCat.name : meta.label}
                        </span>
                      </div>
                      {block.notes && !isEditing && (
                        <p className="mt-1 line-clamp-1 text-[11px] text-[#7B8499]">{block.notes}</p>
                      )}
                      {(() => {
                        const linkedTasks = tasksByBlockId.get(block.id);
                        if (!linkedTasks || linkedTasks.length === 0) return null;
                        return (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#93C5FD]">
                            {linkedTasks.map((lt) => (
                              <span
                                key={lt.id}
                                className={`truncate max-w-full ${
                                  lt.status === 'Done' ? 'text-[#7B8499] line-through' : ''
                                }`}
                              >
                                ↳ {lt.title}
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveBlock(index, index - 1)}
                        aria-label={`Move '${block.title}' up`}
                        className="rounded p-1 text-[#7B8499] transition-colors hover:bg-[#161922] hover:text-[#F3F4F6] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === resolvedBlocks.length - 1}
                        onClick={() => handleMoveBlock(index, index + 1)}
                        aria-label={`Move '${block.title}' down`}
                        className="rounded p-1 text-[#7B8499] transition-colors hover:bg-[#161922] hover:text-[#F3F4F6] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBlockId(isEditing ? null : block.id)}
                        aria-label={`${isEditing ? 'Close editor for' : 'Edit'} '${block.title}'`}
                        aria-expanded={isEditing}
                        className={`rounded p-1 transition-colors cursor-pointer ${
                          isEditing
                            ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                            : 'text-[#7B8499] hover:bg-[#161922] hover:text-[#F3F4F6]'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(block.id)}
                        aria-label={`Delete '${block.title}'`}
                        className="rounded p-1 text-[#7B8499] transition-colors hover:bg-[#EF4444]/15 hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Block Editor */}
                  {isEditing && (
                    <div className="border-t border-[#2B3142] bg-[#161922] px-5 py-3.5 space-y-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#9CA3AF]">Block title</span>
                        <input
                          type="text"
                          value={block.title}
                          onChange={(e) => handleUpdateBlock(block.id, { title: e.target.value })}
                          placeholder="e.g. Deep Work Sprint"
                          className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#9CA3AF]">Block type</span>
                          <select
                            value={block.type}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, { type: e.target.value as TimeBlockType })
                            }
                            className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                          >
                            {(Object.keys(BLOCK_TYPE_META) as TimeBlockType[]).map((t) => (
                              <option key={t} value={t}>
                                {BLOCK_TYPE_META[t].label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#9CA3AF]">Category link</span>
                          <select
                            value={block.categoryId ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, {
                                categoryId: e.target.value ? e.target.value : null,
                              })
                            }
                            className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                          >
                            <option value="">None (use block type)</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-[#9CA3AF]">Duration (minutes)</span>
                          <input
                            type="number"
                            min={5}
                            max={720}
                            step={5}
                            value={block.durationMinutes}
                            aria-label="Custom block duration in minutes"
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val) && val >= 5 && val <= 720) {
                                handleUpdateBlock(block.id, { durationMinutes: Math.round(val) });
                              }
                            }}
                            className="w-20 rounded border border-[#2B3142] bg-[#1E222D] px-2 py-0.5 text-right font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {QUICK_DURATIONS.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => handleUpdateBlock(block.id, { durationMinutes: mins })}
                              className={`rounded border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                                block.durationMinutes === mins
                                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                                  : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:text-[#F3F4F6]'
                              }`}
                            >
                              {formatDuration(mins)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {!activeDay.autoCascade && (
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#9CA3AF]">Manual start time</span>
                          <input
                            type="time"
                            value={block.startTime}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, { startTime: e.target.value || '08:30' })
                            }
                            className="w-32 rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                          />
                        </label>
                      )}

                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#9CA3AF]">Notes</span>
                        <input
                          type="text"
                          value={block.notes}
                          onChange={(e) => handleUpdateBlock(block.id, { notes: e.target.value })}
                          placeholder="Optional context, rules, or shutdown checklist"
                          className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                        />
                      </label>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingBlockId(null)}
                          className="rounded-md bg-[#252A38] px-3 py-1 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-[#2F3547] cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick-Add Time Block Controls */}
      <div className="border-t border-[#2B3142] p-4">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleAddBlock('focus')}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B3142] bg-[#161922] px-2 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <span>Focus</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddBlock('buffer')}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B3142] bg-[#161922] px-2 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#3A4259] hover:bg-[#252A38] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span>15m Buffer</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddBlock('rest')}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2B3142] bg-[#161922] px-2 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#10B981]/60 hover:bg-[#252A38] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            <span>Rest / Meal</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
