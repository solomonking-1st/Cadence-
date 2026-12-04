import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Clock, Plus, X } from 'lucide-react';
import type {
  Category,
  DayId,
  DaySchedule,
  Priority,
  TaskItem,
  TaskStatus,
  TargetDay,
  TimeBlockSelection,
  TimeBlockType,
} from '../types/ops';
import {
  BLOCK_TYPE_META,
  COLOR_SWATCHES,
  DURATION_PRESETS,
  TASK_STATUSES,
  TIME_BLOCK_PRESETS,
} from '../utils/defaults';
import { computeResolvedBlocks, formatDuration } from '../utils/metrics';

interface NewTaskModalProps {
  open: boolean;
  categories: Category[];
  priorities: Priority[];
  days: DaySchedule[];
  activeDayId: DayId;
  statusLabels: Record<TaskStatus, string>;
  initialPreset?: Partial<TaskItem>;
  onClose: () => void;
  onCreateTask: (draft: {
    title: string;
    categoryId: string;
    priorityId: string;
    status: TaskStatus;
    durationMinutes: number;
    targetDay: TargetDay;
    notes: string;
    timeBlockSelection: TimeBlockSelection;
  }) => void;
  onCreateCategoryInline: (name: string, color: string) => Category;
}

type BlockMode = TimeBlockSelection['mode'];

export function NewTaskModal({
  open,
  categories,
  priorities,
  days,
  activeDayId,
  statusLabels,
  initialPreset,
  onClose,
  onCreateTask,
  onCreateCategoryInline,
}: NewTaskModalProps) {
  const sortedPriorities = useMemo(
    () => [...priorities].sort((a, b) => a.order - b.order),
    [priorities]
  );

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priorityId, setPriorityId] = useState('');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [isCustomDuration, setIsCustomDuration] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('45');
  const [targetDay, setTargetDay] = useState<TargetDay>('unscheduled');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  // Inline custom category creation
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[2]);

  // Inline time block assignment (None | Existing | Preset | Custom)
  const [blockMode, setBlockMode] = useState<BlockMode>('none');
  const [selectedBlockId, setSelectedBlockId] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(
    TIME_BLOCK_PRESETS[1]?.id ?? TIME_BLOCK_PRESETS[0].id
  );
  const [customBlockTitle, setCustomBlockTitle] = useState('');
  const [customBlockType, setCustomBlockType] = useState<TimeBlockType>('focus');
  const [customBlockDuration, setCustomBlockDuration] = useState('60');
  const [customUseManualStart, setCustomUseManualStart] = useState(false);
  const [customStartTime, setCustomStartTime] = useState('08:30');

  const effectiveDayId: DayId = targetDay === 'unscheduled' ? activeDayId : targetDay;
  const effectiveDay = useMemo(
    () => days.find((d) => d.id === effectiveDayId) ?? days[0],
    [days, effectiveDayId]
  );
  const resolvedDayBlocks = useMemo(
    () => (effectiveDay ? computeResolvedBlocks(effectiveDay) : []),
    [effectiveDay]
  );
  const nextAutoStart = useMemo(() => {
    if (!effectiveDay) return '08:30';
    const last = resolvedDayBlocks[resolvedDayBlocks.length - 1];
    return last ? last.resolvedEnd : effectiveDay.startTime || '08:30';
  }, [effectiveDay, resolvedDayBlocks]);

  useEffect(() => {
    if (!open) return;
    setTitle(initialPreset?.title ?? '');
    setCategoryId(initialPreset?.categoryId ?? categories[0]?.id ?? '');
    setPriorityId(initialPreset?.priorityId ?? sortedPriorities[0]?.id ?? '');
    setStatus(initialPreset?.status ?? 'To Do');
    const dur = initialPreset?.durationMinutes ?? 60;
    const isPreset = DURATION_PRESETS.some((p) => p.minutes === dur);
    setDurationMinutes(dur);
    setIsCustomDuration(!isPreset);
    setCustomMinutes(String(dur));
    const initialDay: TargetDay = initialPreset?.targetDay ?? 'unscheduled';
    setTargetDay(initialDay);
    setNotes(initialPreset?.notes ?? '');
    setError('');
    setShowNewCat(false);
    setNewCatName('');

    const dayForBlock =
      days.find((d) => d.id === (initialDay === 'unscheduled' ? activeDayId : initialDay)) ??
      days[0];
    const blocks = dayForBlock ? computeResolvedBlocks(dayForBlock) : [];
    const autoEnd =
      blocks.length > 0 ? blocks[blocks.length - 1].resolvedEnd : dayForBlock?.startTime || '08:30';

    if (initialPreset?.timeBlockId && blocks.some((b) => b.id === initialPreset.timeBlockId)) {
      setBlockMode('existing');
      setSelectedBlockId(initialPreset.timeBlockId);
    } else {
      setBlockMode('none');
      setSelectedBlockId(blocks[0]?.id ?? '');
    }
    setSelectedPresetId(TIME_BLOCK_PRESETS[1]?.id ?? TIME_BLOCK_PRESETS[0].id);
    setCustomBlockTitle('');
    setCustomBlockType('focus');
    setCustomBlockDuration(String(dur));
    setCustomUseManualStart(false);
    setCustomStartTime(autoEnd);
  }, [open, initialPreset]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectBlockMode = (mode: BlockMode) => {
    setError('');
    setBlockMode(mode);
    if (mode !== 'none' && targetDay === 'unscheduled') {
      setTargetDay(activeDayId);
      const activeDayObj = days.find((d) => d.id === activeDayId) ?? days[0];
      if (activeDayObj) {
        const blocks = computeResolvedBlocks(activeDayObj);
        if (mode === 'existing' && !blocks.some((b) => b.id === selectedBlockId)) {
          setSelectedBlockId(blocks[0]?.id ?? '');
        }
        if (!customUseManualStart) {
          const last = blocks[blocks.length - 1];
          setCustomStartTime(last ? last.resolvedEnd : activeDayObj.startTime || '08:30');
        }
      }
    } else if (mode === 'existing' && !resolvedDayBlocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(resolvedDayBlocks[0]?.id ?? '');
    } else if (mode === 'custom') {
      const currentTaskDur = isCustomDuration ? Number(customMinutes) : durationMinutes;
      if (Number.isFinite(currentTaskDur) && currentTaskDur >= 5 && currentTaskDur <= 720) {
        setCustomBlockDuration(String(Math.round(currentTaskDur)));
      }
      if (!customUseManualStart) {
        setCustomStartTime(nextAutoStart);
      }
    }
  };

  const handleTargetDayChange = (nextDay: TargetDay) => {
    setTargetDay(nextDay);
    if (nextDay === 'unscheduled') {
      setBlockMode('none');
      return;
    }
    const dayObj = days.find((d) => d.id === nextDay);
    if (!dayObj) return;
    const blocks = computeResolvedBlocks(dayObj);
    if (!blocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(blocks[0]?.id ?? '');
    }
    if (!customUseManualStart) {
      const last = blocks[blocks.length - 1];
      setCustomStartTime(last ? last.resolvedEnd : dayObj.startTime || '08:30');
    }
  };

  const handleAddInlineCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const created = onCreateCategoryInline(trimmed, newCatColor);
    setCategoryId(created.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a task title before saving.');
      return;
    }
    const finalMinutes = isCustomDuration ? Number(customMinutes) : durationMinutes;
    if (!Number.isFinite(finalMinutes) || finalMinutes < 5 || finalMinutes > 1440) {
      setError('Duration must be between 5 and 1440 minutes.');
      return;
    }

    let finalTargetDay: TargetDay = targetDay;
    let timeBlockSelection: TimeBlockSelection = { mode: 'none' };

    if (blockMode === 'existing') {
      if (!selectedBlockId || !resolvedDayBlocks.some((b) => b.id === selectedBlockId)) {
        setError('Select an existing time block, or choose Preset or Custom.');
        return;
      }
      finalTargetDay = effectiveDayId;
      timeBlockSelection = { mode: 'existing', blockId: selectedBlockId };
    } else if (blockMode === 'preset') {
      finalTargetDay = effectiveDayId;
      timeBlockSelection = { mode: 'preset', presetId: selectedPresetId };
    } else if (blockMode === 'custom') {
      const blkMins = Number(customBlockDuration);
      if (!Number.isFinite(blkMins) || blkMins < 5 || blkMins > 720) {
        setError('Custom time block duration must be between 5 and 720 minutes.');
        return;
      }
      if (customUseManualStart && !/^\d{2}:\d{2}$/.test(customStartTime.trim())) {
        setError('Enter a valid start time (HH:MM) for the custom time block.');
        return;
      }
      finalTargetDay = effectiveDayId;
      timeBlockSelection = {
        mode: 'custom',
        title: customBlockTitle.trim() || trimmedTitle,
        type: customBlockType,
        durationMinutes: Math.round(blkMins),
        useManualStart: customUseManualStart,
        startTime: customUseManualStart ? customStartTime.trim() : nextAutoStart,
      };
    }

    onCreateTask({
      title: trimmedTitle,
      categoryId,
      priorityId,
      status,
      durationMinutes: Math.round(finalMinutes),
      targetDay: finalTargetDay,
      notes: notes.trim(),
      timeBlockSelection,
    });
    onClose();
  };

  const blockModes: Array<{ id: BlockMode; label: string }> = [
    { id: 'none', label: 'None' },
    { id: 'existing', label: 'Existing' },
    { id: 'preset', label: 'Preset' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-task-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-xl border border-[#2B3142] bg-[#1E222D] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[#2B3142] px-5 py-4">
          <h2 id="new-task-title" className="font-display text-base font-semibold text-[#F3F4F6]">
            New Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new task modal"
            className="rounded-md p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#252A38] hover:text-[#F3F4F6] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto p-5">
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
              >
                {error}
              </p>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#F3F4F6]">Task title</span>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder="What needs to be executed?"
                className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-sm text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="nt-category" className="text-xs font-medium text-[#9CA3AF]">
                    Category
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCat((prev) => !prev)}
                    className="text-[11px] font-medium text-[#93C5FD] hover:text-white cursor-pointer"
                  >
                    {showNewCat ? 'Cancel' : '+ Custom'}
                  </button>
                </div>
                {showNewCat ? (
                  <div className="space-y-2 rounded-lg border border-[#2B3142] bg-[#161922] p-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={newCatColor}
                        onChange={(e) => setNewCatColor(e.target.value)}
                        aria-label="Custom category color"
                        className="h-7 w-7 shrink-0 cursor-pointer rounded border border-[#2B3142] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Category name"
                        className="min-w-0 flex-1 rounded border border-[#2B3142] bg-[#1E222D] px-2 py-1 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddInlineCategory}
                        aria-label="Save custom category"
                        className="rounded bg-[#3B82F6] p-1.5 text-white hover:bg-[#2563EB] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <select
                    id="nt-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-2 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#9CA3AF]">Priority level</span>
                <select
                  value={priorityId}
                  onChange={(e) => setPriorityId(e.target.value)}
                  className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-2 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="">No priority</option>
                  {sortedPriorities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#9CA3AF]">Target day</span>
                <select
                  value={targetDay}
                  onChange={(e) => handleTargetDayChange(e.target.value as TargetDay)}
                  className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-2 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="unscheduled">Unscheduled / Parking Lot</option>
                  {days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                      {d.targetHours <= 0 ? ' (Rest day)' : ` (${d.targetHours}h)`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#9CA3AF]">Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-2 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                >
                  {TASK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {statusLabels[st] || st}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Duration selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#9CA3AF]">Allocated duration</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {DURATION_PRESETS.map((preset) => {
                  const selected = !isCustomDuration && durationMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => {
                        setIsCustomDuration(false);
                        setDurationMinutes(preset.minutes);
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                          : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setIsCustomDuration(true)}
                  className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    isCustomDuration
                      ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                      : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  Custom
                </button>
                {isCustomDuration && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      step={5}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(e.target.value)}
                      aria-label="Custom duration in minutes"
                      className="w-20 rounded-lg border border-[#3B82F6] bg-[#161922] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:outline-none"
                    />
                    <span className="text-xs text-[#7B8499]">min</span>
                  </div>
                )}
              </div>
            </div>

            {/* Inline Time Block Assignment (None | Existing | Preset | Custom) */}
            <div className="space-y-2.5 rounded-lg border border-[#2B3142] bg-[#161922] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F3F4F6]">
                  <Clock className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
                  <span>Time block</span>
                </div>
                <div
                  role="group"
                  aria-label="Time block mode"
                  className="inline-flex items-center gap-0.5 rounded-md border border-[#2B3142] bg-[#0F1117] p-0.5"
                >
                  {blockModes.map((m) => {
                    const active = blockMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectBlockMode(m.id)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#252A38] text-[#F3F4F6]'
                            : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {blockMode === 'none' && (
                <p className="text-[11px] text-[#7B8499]">
                  Optional. Assign to an existing block or create a preset or custom time block directly on your schedule.
                </p>
              )}

              {blockMode === 'existing' && (
                <div className="space-y-1.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">
                      Link to {effectiveDay?.label} time block
                    </span>
                    {resolvedDayBlocks.length === 0 ? (
                      <p className="rounded-md border border-[#2B3142] bg-[#1E222D] px-2.5 py-2 text-xs text-[#9CA3AF]">
                        No time blocks on {effectiveDay?.label} yet. Switch to Preset or Custom to add one now.
                      </p>
                    ) : (
                      <select
                        value={selectedBlockId}
                        onChange={(e) => setSelectedBlockId(e.target.value)}
                        aria-label="Existing time block"
                        className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-2 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      >
                        {resolvedDayBlocks.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.resolvedStart}–{b.resolvedEnd} · {b.title} ({formatDuration(b.durationMinutes)})
                          </option>
                        ))}
                      </select>
                    )}
                  </label>
                </div>
              )}

              {blockMode === 'preset' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {TIME_BLOCK_PRESETS.map((preset) => {
                      const active = selectedPresetId === preset.id;
                      const meta = BLOCK_TYPE_META[preset.type];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSelectedPresetId(preset.id);
                            if (DURATION_PRESETS.some((p) => p.minutes === preset.durationMinutes)) {
                              setIsCustomDuration(false);
                              setDurationMinutes(preset.durationMinutes);
                            }
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                              : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:border-[#3A4259] hover:text-[#F3F4F6]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: meta.color }}
                            />
                            <span className="truncate font-medium">{preset.title}</span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF] shrink-0">
                            {formatDuration(preset.durationMinutes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#7B8499] tabular-nums">
                    Adds to {effectiveDay?.label} at {nextAutoStart} (auto flow).
                  </p>
                </div>
              )}

              {blockMode === 'custom' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">Block title</span>
                      <input
                        type="text"
                        value={customBlockTitle}
                        onChange={(e) => setCustomBlockTitle(e.target.value)}
                        placeholder={title.trim() || 'Defaults to task title'}
                        className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">Block type</span>
                      <select
                        value={customBlockType}
                        onChange={(e) => setCustomBlockType(e.target.value as TimeBlockType)}
                        className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      >
                        {(Object.keys(BLOCK_TYPE_META) as TimeBlockType[]).map((t) => (
                          <option key={t} value={t}>
                            {BLOCK_TYPE_META[t].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">Block length (min)</span>
                      <input
                        type="number"
                        min={5}
                        max={720}
                        step={5}
                        value={customBlockDuration}
                        onChange={(e) => setCustomBlockDuration(e.target.value)}
                        className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">Start timing</span>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          aria-pressed={!customUseManualStart}
                          onClick={() => {
                            setCustomUseManualStart(false);
                            setCustomStartTime(nextAutoStart);
                          }}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            !customUseManualStart
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                              : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:text-[#F3F4F6]'
                          }`}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          aria-pressed={customUseManualStart}
                          onClick={() => setCustomUseManualStart(true)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            customUseManualStart
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                              : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:text-[#F3F4F6]'
                          }`}
                        >
                          Manual
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">
                        {customUseManualStart ? 'Start time' : 'Next auto slot'}
                      </span>
                      <input
                        type="time"
                        disabled={!customUseManualStart}
                        value={customUseManualStart ? customStartTime : nextAutoStart}
                        onChange={(e) => setCustomStartTime(e.target.value)}
                        aria-label="Custom time block start time"
                        className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] disabled:opacity-60 focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-[#7B8499] tabular-nums">
                    {customUseManualStart
                      ? `Adds to ${effectiveDay?.label} at ${customStartTime} and keeps existing block times fixed.`
                      : `Appends to ${effectiveDay?.label} at ${nextAutoStart}.`}
                  </p>
                </div>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#9CA3AF]">Notes & context</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional deliverables, links, or definition of done..."
                className="w-full resize-y rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2B3142] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2B3142] bg-[#161922] px-4 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] cursor-pointer"
            >
              Create task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
