import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Category,
  CustomTimeBlockDraft,
  DayId,
  DaySchedule,
  FocusMode,
  OverallMetrics,
  Priority,
  TaskItem,
  TaskStatus,
  TargetDay,
  TimeBlockType,
} from '../types/ops';
import {
  BLOCK_TYPE_META,
  DURATION_PRESETS,
  STATUS_COLORS,
  TASK_STATUSES,
  TIME_BLOCK_PRESETS,
} from '../utils/defaults';
import {
  computeResolvedBlocks,
  filterTasksByFocusMode,
  formatDuration,
  isPopulatedTask,
} from '../utils/metrics';

interface TaskQueueViewProps {
  tasks: TaskItem[];
  categories: Category[];
  priorities: Priority[];
  days: DaySchedule[];
  activeDayId: DayId;
  metrics: OverallMetrics;
  statusLabels: Record<TaskStatus, string>;
  focusModes: FocusMode[];
  activeFocusModeId: string;
  categoryFilter: string;
  onSelectFocusMode: (modeId: string) => void;
  onCategoryFilterChange: (catId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleTaskDone: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddBlankSlot: () => void;
  onCreatePresetBlockForTask: (taskId: string, dayId: DayId, presetId: string) => void;
  onCreateCustomBlockForTask: (
    taskId: string,
    dayId: DayId,
    draft: CustomTimeBlockDraft
  ) => void;
  onOpenConfigTab: (tab: 'categories' | 'priorities' | 'focusModes' | 'data') => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onTriggerImportJson: () => void;
}

const PRESET_MINUTE_SET = new Set<number>(DURATION_PRESETS.map((p) => p.minutes));
const DESKTOP_GRID =
  'xl:grid-cols-[24px_minmax(220px,1.8fr)_150px_132px_108px_82px_128px_172px_60px]';

interface InlineBlockFormState {
  taskId: string;
  dayId: DayId;
  title: string;
  type: TimeBlockType;
  durationMinutes: string;
  useManualStart: boolean;
  startTime: string;
  error: string;
}

export function TaskQueueView({
  tasks,
  categories,
  priorities,
  days,
  activeDayId,
  metrics,
  statusLabels,
  focusModes,
  activeFocusModeId,
  categoryFilter,
  onSelectFocusMode,
  onCategoryFilterChange,
  onUpdateTask,
  onToggleTaskDone,
  onDeleteTask,
  onAddBlankSlot,
  onCreatePresetBlockForTask,
  onCreateCustomBlockForTask,
  onOpenConfigTab,
  onExportJson,
  onExportCsv,
  onTriggerImportJson,
}: TaskQueueViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [expandedNotesId, setExpandedNotesId] = useState<string | null>(null);
  const [customDurationRowId, setCustomDurationRowId] = useState<string | null>(null);
  const [inlineBlockForm, setInlineBlockForm] = useState<InlineBlockFormState | null>(null);

  const activeDay = days.find((d) => d.id === activeDayId) ?? days[0];
  const activeMode = focusModes.find((m) => m.id === activeFocusModeId) ?? focusModes[0];
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const priMap = useMemo(() => new Map(priorities.map((p) => [p.id, p])), [priorities]);
  const dayMap = useMemo(() => new Map(days.map((d) => [d.id, d])), [days]);
  const sortedPriorities = useMemo(
    () => [...priorities].sort((a, b) => a.order - b.order),
    [priorities]
  );

  const resolvedBlocksByDay = useMemo(
    () => new Map(days.map((d) => [d.id, computeResolvedBlocks(d)])),
    [days]
  );

  const hasNarrowingFilter =
    searchQuery.trim().length > 0 ||
    dayFilter !== 'all' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'active' ||
    (activeMode && activeMode.id !== 'mode_all');

  const visibleTasks = useMemo(() => {
    const modeFiltered = filterTasksByFocusMode(tasks, activeMode, activeDayId, !hasNarrowingFilter);
    const q = searchQuery.trim().toLowerCase();

    return modeFiltered.filter((task) => {
      const populated = isPopulatedTask(task);
      if (!populated) {
        return !hasNarrowingFilter;
      }

      if (statusFilter === 'active' && task.status === 'Archived') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && task.status !== statusFilter) {
        return false;
      }

      if (dayFilter === 'today' && task.targetDay !== activeDayId) return false;
      if (dayFilter === 'unscheduled' && task.targetDay !== 'unscheduled') return false;
      if (dayFilter !== 'all' && dayFilter !== 'today' && dayFilter !== 'unscheduled') {
        if (task.targetDay !== dayFilter) return false;
      }

      if (categoryFilter === 'uncategorized') {
        if (task.categoryId && catMap.has(task.categoryId)) return false;
      } else if (categoryFilter !== 'all' && task.categoryId !== categoryFilter) {
        return false;
      }

      if (q) {
        const catName = catMap.get(task.categoryId)?.name.toLowerCase() ?? '';
        const priLabel = priMap.get(task.priorityId)?.label.toLowerCase() ?? '';
        const hay = `${task.title} ${task.notes} ${catName} ${priLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    tasks,
    activeMode,
    activeDayId,
    hasNarrowingFilter,
    statusFilter,
    dayFilter,
    categoryFilter,
    searchQuery,
    catMap,
    priMap,
  ]);

  const populatedCount = tasks.filter((t) => isPopulatedTask(t) && t.status !== 'Archived').length;
  const blankCount = tasks.filter((t) => !isPopulatedTask(t)).length;

  const clearFilters = () => {
    setSearchQuery('');
    setDayFilter('all');
    onCategoryFilterChange('all');
    setStatusFilter('active');
    onSelectFocusMode('mode_all');
  };

  const getNextAutoStart = (dayId: DayId): string => {
    const dayObj = dayMap.get(dayId) ?? activeDay;
    const blocks = resolvedBlocksByDay.get(dayId) ?? [];
    const last = blocks[blocks.length - 1];
    return last ? last.resolvedEnd : dayObj?.startTime || '08:30';
  };

  const openInlineCustomBlock = (task: TaskItem, dayId: DayId) => {
    setInlineBlockForm({
      taskId: task.id,
      dayId,
      title: task.title.trim(),
      type: 'focus',
      durationMinutes: String(Math.min(720, Math.max(5, task.durationMinutes || 60))),
      useManualStart: false,
      startTime: getNextAutoStart(dayId),
      error: '',
    });
  };

  const handleSaveInlineCustomBlock = (task: TaskItem) => {
    if (!inlineBlockForm || inlineBlockForm.taskId !== task.id) return;
    const mins = Number(inlineBlockForm.durationMinutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 720) {
      setInlineBlockForm((prev) =>
        prev ? { ...prev, error: 'Duration must be between 5 and 720 minutes.' } : prev
      );
      return;
    }
    if (
      inlineBlockForm.useManualStart &&
      !/^\d{2}:\d{2}$/.test(inlineBlockForm.startTime.trim())
    ) {
      setInlineBlockForm((prev) =>
        prev ? { ...prev, error: 'Enter a valid start time (HH:MM).' } : prev
      );
      return;
    }
    const finalTitle =
      inlineBlockForm.title.trim() ||
      task.title.trim() ||
      BLOCK_TYPE_META[inlineBlockForm.type].defaultTitle;

    onCreateCustomBlockForTask(task.id, inlineBlockForm.dayId, {
      title: finalTitle,
      type: inlineBlockForm.type,
      durationMinutes: Math.round(mins),
      useManualStart: inlineBlockForm.useManualStart,
      startTime: inlineBlockForm.useManualStart
        ? inlineBlockForm.startTime.trim()
        : getNextAutoStart(inlineBlockForm.dayId),
    });
    setInlineBlockForm(null);
  };

  let blankSlotIndex = 0;

  return (
    <section
      aria-label="Master task execution queue"
      className="rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      {/* Header & Portability Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6]">
            Master Execution Queue
          </h1>
          <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
            {populatedCount === 0
              ? `Clean start · ${blankCount} blank schema templates ready for input`
              : `${populatedCount} active ${populatedCount === 1 ? 'task' : 'tasks'} · ${
                  metrics.doneCount
                }/${metrics.totalActive} done (${metrics.overallCompletionPercent}%)${
                  blankCount > 0 ? ` · ${blankCount} blank ${blankCount === 1 ? 'slot' : 'slots'}` : ''
                }`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A4259] hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={onTriggerImportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A4259] hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A4259] hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Focus Modes + Filter Toolbar */}
      <div className="space-y-3 border-t border-[#2B3142] px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Focus mode filter"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[#161922] p-1"
          >
            {focusModes.map((mode) => {
              const isActive = mode.id === activeMode?.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectFocusMode(mode.id)}
                  aria-pressed={isActive}
                  title={mode.description}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#252A38] text-[#F3F4F6]'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-[1px]"
                    style={{ backgroundColor: mode.color }}
                  />
                  <span>{mode.name}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenConfigTab('focusModes')}
            className="inline-flex items-center gap-1 text-xs text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>Custom modes</span>
          </button>
        </div>

        {/* Search & Facet Filters */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-12">
          <div className="relative xl:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7B8499]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks, notes, categories..."
              aria-label="Search tasks"
              className="w-full rounded-lg border border-[#2B3142] bg-[#161922] py-1.5 pr-3 pl-8 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <select
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            aria-label="Filter by target day"
            className="rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none xl:col-span-3"
          >
            <option value="all">All days & parking lot</option>
            <option value="today">Selected day ({activeDay?.label})</option>
            <option value="unscheduled">Unscheduled / Parking Lot</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none xl:col-span-2"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="uncategorized">Uncategorized</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none xl:col-span-2"
          >
            <option value="active">Active lifecycle</option>
            <option value="all">All statuses</option>
            {TASK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {statusLabels[st] || st}
              </option>
            ))}
          </select>
        </div>

        {hasNarrowingFilter && (
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>
              Showing <span className="font-mono tabular-nums text-[#F3F4F6]">{visibleTasks.length}</span>{' '}
              matching {visibleTasks.length === 1 ? 'task' : 'tasks'}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-[#93C5FD] hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Reset filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Desktop Column Headers */}
      <div
        aria-hidden="true"
        className={`hidden xl:grid ${DESKTOP_GRID} items-center gap-2 border-t border-[#2B3142] bg-[#161922]/70 px-4 py-2 text-[11px] font-medium text-[#7B8499]`}
      >
        <span />
        <span className="truncate">Task title</span>
        <span className="truncate">Category</span>
        <span className="truncate">Priority</span>
        <span className="truncate">Status</span>
        <span className="truncate">Duration</span>
        <span className="truncate">Target day</span>
        <span className="truncate">Time block</span>
        <span className="text-right">Actions</span>
      </div>

      {/* Rows */}
      {visibleTasks.length === 0 ? (
        <div className="border-t border-[#2B3142] px-5 py-12 text-center">
          <p className="text-sm font-medium text-[#F3F4F6]">No tasks match the current filter</p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Reset your filters to view the blank schema templates or add a new task.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {hasNarrowingFilter ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-[#2B3142] bg-[#161922] px-3.5 py-2 text-xs font-medium text-[#F3F4F6] hover:bg-[#252A38] cursor-pointer"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onAddBlankSlot}
                className="rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563EB] cursor-pointer"
              >
                Add blank template row
              </button>
            )}
          </div>
        </div>
      ) : (
        <div data-testid="task-queue-rows" className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
          {visibleTasks.map((task) => {
            const populated = isPopulatedTask(task);
            if (!populated) blankSlotIndex += 1;
            const slotNumber = blankSlotIndex;

            const category = catMap.get(task.categoryId);
            const priority = priMap.get(task.priorityId);
            const isDone = task.status === 'Done';
            const notesOpen = expandedNotesId === task.id;
            const customBlockOpen = inlineBlockForm?.taskId === task.id;
            const isCustomDur =
              customDurationRowId === task.id || !PRESET_MINUTE_SET.has(task.durationMinutes);
            const rowLabel = populated ? task.title : `Template row ${slotNumber}`;

            const effectiveDayId: DayId =
              task.targetDay === 'unscheduled' ? activeDayId : task.targetDay;
            const effectiveDay = dayMap.get(effectiveDayId) ?? activeDay;
            const effectiveDayBlocks = resolvedBlocksByDay.get(effectiveDayId) ?? [];
            const linkedBlock =
              task.targetDay !== 'unscheduled' && task.timeBlockId
                ? effectiveDayBlocks.find((b) => b.id === task.timeBlockId)
                : undefined;
            const blockSwatchColor = linkedBlock
              ? (linkedBlock.categoryId ? catMap.get(linkedBlock.categoryId)?.color : undefined) ??
                BLOCK_TYPE_META[linkedBlock.type].color
              : '#3A4259';

            return (
              <div
                key={task.id}
                data-testid={populated ? 'populated-task-row' : 'blank-template-row'}
                className={`transition-colors duration-150 ${
                  populated ? 'hover:bg-[#252A38]/40' : 'bg-[#1E222D] hover:bg-[#252A38]/25'
                }`}
              >
                <div
                  className={`grid grid-cols-[24px_minmax(0,1fr)_auto] gap-x-2 gap-y-2.5 px-4 py-3 ${DESKTOP_GRID} xl:items-center xl:py-2.5`}
                >
                  {/* Checkbox */}
                  <button
                    type="button"
                    disabled={!populated}
                    onClick={() => onToggleTaskDone(task.id)}
                    aria-label={
                      populated
                        ? `${isDone ? 'Mark to do' : 'Mark done'}: ${task.title}`
                        : `Template row ${slotNumber} status checkbox`
                    }
                    aria-pressed={isDone}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center self-center rounded border transition-colors ${
                      !populated
                        ? 'border-dashed border-[#3A4259] bg-transparent text-[#7B8499] cursor-default'
                        : isDone
                        ? 'border-[#10B981] bg-[#10B981] text-[#0F1117] cursor-pointer'
                        : 'border-[#3A4259] bg-[#161922] hover:border-[#9CA3AF] cursor-pointer'
                    }`}
                  >
                    {isDone && <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />}
                    {!populated && (
                      <span className="font-mono text-[10px] tabular-nums">{slotNumber}</span>
                    )}
                  </button>

                  {/* Title Input */}
                  <div className="min-w-0">
                    <input
                      type="text"
                      value={task.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateTask(task.id, {
                          title: val,
                          isTemplateSlot: val.trim().length === 0,
                        });
                      }}
                      placeholder={`Template #${slotNumber} — task title...`}
                      aria-label={
                        populated ? `Task title: ${task.title}` : `Template row ${slotNumber} task title`
                      }
                      className={`w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm transition-colors placeholder:text-[#7B8499]/80 hover:border-[#2B3142] hover:bg-[#161922] focus:border-[#3B82F6] focus:bg-[#161922] focus:outline-none ${
                        isDone ? 'text-[#7B8499] line-through' : 'text-[#F3F4F6]'
                      }`}
                    />
                  </div>

                  {/* Single Actions Pair (top-right on mobile, last column on xl) */}
                  <div className="flex items-center justify-end gap-0.5 self-center xl:order-last">
                    <button
                      type="button"
                      onClick={() => setExpandedNotesId(notesOpen ? null : task.id)}
                      aria-label={`Notes for ${rowLabel}`}
                      aria-expanded={notesOpen}
                      title={task.notes ? 'Edit notes' : 'Add notes / context'}
                      className={`rounded p-1.5 transition-colors cursor-pointer ${
                        notesOpen || task.notes.trim()
                          ? 'bg-[#3B82F6]/15 text-[#93C5FD]'
                          : 'text-[#7B8499] hover:bg-[#161922] hover:text-[#F3F4F6]'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (customBlockOpen) setInlineBlockForm(null);
                        onDeleteTask(task.id);
                      }}
                      aria-label={`Delete ${rowLabel}`}
                      title="Remove row"
                      className="rounded p-1.5 text-[#7B8499] transition-colors hover:bg-[#EF4444]/15 hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Metadata controls: clean 2-col/3-col grid on mobile, inline columns on xl */}
                  <div className="col-span-3 grid grid-cols-2 gap-2 pl-7 sm:grid-cols-3 xl:contents xl:pl-0">
                    {/* Category */}
                    <div className="relative flex min-w-0 items-center">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2 h-2 w-2 rounded-[2px]"
                        style={{ backgroundColor: category ? category.color : '#3A4259' }}
                      />
                      <select
                        value={task.categoryId}
                        onChange={(e) => {
                          if (e.target.value === '__manage__') {
                            onOpenConfigTab('categories');
                            return;
                          }
                          onUpdateTask(task.id, { categoryId: e.target.value });
                        }}
                        aria-label={`Category for ${rowLabel}`}
                        className="w-full min-w-0 truncate rounded-md border border-[#2B3142] bg-[#161922] py-1.5 pr-1.5 pl-5.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                        style={
                          category
                            ? {
                                backgroundColor: `${category.color}16`,
                                borderColor: `${category.color}48`,
                              }
                            : undefined
                        }
                      >
                        <option value="">Category...</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                        <option value="__manage__">+ Custom...</option>
                      </select>
                    </div>

                    {/* Priority */}
                    <div className="relative flex min-w-0 items-center">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2 h-2 w-2 rounded-[2px]"
                        style={{ backgroundColor: priority ? priority.color : '#3A4259' }}
                      />
                      <select
                        value={task.priorityId}
                        onChange={(e) => {
                          if (e.target.value === '__manage__') {
                            onOpenConfigTab('priorities');
                            return;
                          }
                          onUpdateTask(task.id, { priorityId: e.target.value });
                        }}
                        aria-label={`Priority for ${rowLabel}`}
                        className="w-full min-w-0 truncate rounded-md border border-[#2B3142] bg-[#161922] py-1.5 pr-1.5 pl-5.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                        style={
                          priority
                            ? {
                                backgroundColor: `${priority.color}16`,
                                borderColor: `${priority.color}48`,
                              }
                            : undefined
                        }
                      >
                        <option value="">Priority...</option>
                        {sortedPriorities.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="__manage__">+ Edit...</option>
                      </select>
                    </div>

                    {/* Status */}
                    <select
                      value={task.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as TaskStatus;
                        onUpdateTask(task.id, {
                          status: nextStatus,
                          completedAt:
                            nextStatus === 'Done' || nextStatus === 'Archived'
                              ? task.completedAt || new Date().toISOString()
                              : null,
                        });
                      }}
                      aria-label={`Status for ${rowLabel}`}
                      className="w-full min-w-0 truncate rounded-md border border-[#2B3142] bg-[#161922] px-1.5 py-1.5 text-xs transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                      style={{ color: populated ? STATUS_COLORS[task.status] : '#9CA3AF' }}
                    >
                      {TASK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {statusLabels[st] || st}
                        </option>
                      ))}
                    </select>

                    {/* Allocated Duration (preset or custom minutes) */}
                    {isCustomDur ? (
                      <div className="flex min-w-0 items-center gap-0.5">
                        <input
                          type="number"
                          min={5}
                          max={720}
                          step={5}
                          value={task.durationMinutes}
                          aria-label={`Custom duration in minutes for ${rowLabel}`}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 5 && val <= 720) {
                              onUpdateTask(task.id, { durationMinutes: Math.round(val) });
                            }
                          }}
                          className="w-full min-w-0 rounded-md border border-[#3B82F6]/60 bg-[#161922] px-1.5 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCustomDurationRowId(null);
                            if (!PRESET_MINUTE_SET.has(task.durationMinutes)) {
                              onUpdateTask(task.id, { durationMinutes: 60 });
                            }
                          }}
                          aria-label={`Use preset duration for ${rowLabel}`}
                          title="Switch back to duration presets"
                          className="rounded p-0.5 text-[#7B8499] hover:text-[#F3F4F6] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <select
                        value={String(task.durationMinutes)}
                        onChange={(e) => {
                          if (e.target.value === 'custom') {
                            setCustomDurationRowId(task.id);
                            return;
                          }
                          onUpdateTask(task.id, { durationMinutes: Number(e.target.value) });
                        }}
                        aria-label={`Duration for ${rowLabel}`}
                        className="w-full min-w-0 rounded-md border border-[#2B3142] bg-[#161922] px-1.5 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                      >
                        {DURATION_PRESETS.map((p) => (
                          <option key={p.minutes} value={String(p.minutes)}>
                            {p.label}
                          </option>
                        ))}
                        <option value="custom">Custom</option>
                      </select>
                    )}

                    {/* Target Day */}
                    <select
                      value={task.targetDay}
                      onChange={(e) => {
                        const nextDay = e.target.value as TargetDay;
                        onUpdateTask(task.id, { targetDay: nextDay, timeBlockId: null });
                        if (customBlockOpen && nextDay !== 'unscheduled') {
                          setInlineBlockForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  dayId: nextDay,
                                  startTime: prev.useManualStart
                                    ? prev.startTime
                                    : getNextAutoStart(nextDay),
                                }
                              : prev
                          );
                        }
                      }}
                      aria-label={`Target day for ${rowLabel}`}
                      className="w-full min-w-0 truncate rounded-md border border-[#2B3142] bg-[#161922] px-1.5 py-1.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                    >
                      <option value="unscheduled">Parking Lot</option>
                      {days.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                          {d.targetHours <= 0 ? ' (Rest)' : ''}
                        </option>
                      ))}
                    </select>

                    {/* Time Block (existing, quick preset, or inline custom creator) */}
                    <div className="relative flex min-w-0 items-center col-span-2 sm:col-span-1">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2 h-2 w-2 rounded-[2px]"
                        style={{ backgroundColor: blockSwatchColor }}
                      />
                      <select
                        value={linkedBlock ? linkedBlock.id : ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            onUpdateTask(task.id, { timeBlockId: null });
                            return;
                          }
                          if (val === '__custom__') {
                            openInlineCustomBlock(task, effectiveDayId);
                            return;
                          }
                          if (val.startsWith('__preset__')) {
                            const presetId = val.slice('__preset__'.length);
                            onCreatePresetBlockForTask(task.id, effectiveDayId, presetId);
                            return;
                          }
                          onUpdateTask(task.id, {
                            targetDay: effectiveDayId,
                            timeBlockId: val,
                          });
                        }}
                        aria-label={`Time block for ${rowLabel}`}
                        className="w-full min-w-0 truncate rounded-md border border-[#2B3142] bg-[#161922] py-1.5 pr-1.5 pl-5.5 text-xs text-[#F3F4F6] transition-colors hover:border-[#3A4259] focus:border-[#3B82F6] focus:outline-none"
                        style={
                          linkedBlock
                            ? {
                                backgroundColor: `${blockSwatchColor}14`,
                                borderColor: `${blockSwatchColor}48`,
                              }
                            : undefined
                        }
                      >
                        <option value="">No block</option>
                        {effectiveDayBlocks.length > 0 && (
                          <optgroup
                            label={
                              task.targetDay === 'unscheduled'
                                ? `${effectiveDay?.shortLabel} blocks (moves day)`
                                : `${effectiveDay?.shortLabel} blocks`
                            }
                          >
                            {effectiveDayBlocks.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.resolvedStart} · {b.title} ({formatDuration(b.durationMinutes)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label={`Add preset to ${effectiveDay?.shortLabel}`}>
                          {TIME_BLOCK_PRESETS.map((preset) => (
                            <option key={preset.id} value={`__preset__${preset.id}`}>
                              + {preset.label}
                            </option>
                          ))}
                        </optgroup>
                        <option value="__custom__">+ Custom time block...</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Inline Custom Time Block Creator Drawer */}
                {customBlockOpen && inlineBlockForm && (
                  <div
                    role="region"
                    aria-label={`Create custom time block for ${rowLabel}`}
                    className="border-t border-[#2B3142] bg-[#161922] px-4 py-3.5 xl:pl-12"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#F3F4F6]">
                        <Clock className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                        <span>New custom time block</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInlineBlockForm(null)}
                        aria-label="Cancel custom time block"
                        className="rounded p-1 text-[#7B8499] hover:text-[#F3F4F6] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {inlineBlockForm.error && (
                      <p role="alert" className="mb-2.5 text-xs text-[#FCA5A5]">
                        {inlineBlockForm.error}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                      <label className="block space-y-1 lg:col-span-3">
                        <span className="text-[11px] text-[#9CA3AF]">Block title</span>
                        <input
                          type="text"
                          value={inlineBlockForm.title}
                          onChange={(e) =>
                            setInlineBlockForm((prev) =>
                              prev ? { ...prev, title: e.target.value, error: '' } : prev
                            )
                          }
                          placeholder={task.title.trim() || 'e.g. Deep Work Sprint'}
                          className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                        />
                      </label>

                      <label className="block space-y-1 lg:col-span-2">
                        <span className="text-[11px] text-[#9CA3AF]">Day</span>
                        <select
                          value={inlineBlockForm.dayId}
                          onChange={(e) => {
                            const nextDayId = e.target.value;
                            setInlineBlockForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    dayId: nextDayId,
                                    startTime: prev.useManualStart
                                      ? prev.startTime
                                      : getNextAutoStart(nextDayId),
                                  }
                                : prev
                            );
                          }}
                          className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                        >
                          {days.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1 lg:col-span-2">
                        <span className="text-[11px] text-[#9CA3AF]">Type</span>
                        <select
                          value={inlineBlockForm.type}
                          onChange={(e) =>
                            setInlineBlockForm((prev) =>
                              prev ? { ...prev, type: e.target.value as TimeBlockType } : prev
                            )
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

                      <label className="block space-y-1 lg:col-span-1">
                        <span className="text-[11px] text-[#9CA3AF]">Min</span>
                        <input
                          type="number"
                          min={5}
                          max={720}
                          step={5}
                          value={inlineBlockForm.durationMinutes}
                          onChange={(e) =>
                            setInlineBlockForm((prev) =>
                              prev ? { ...prev, durationMinutes: e.target.value, error: '' } : prev
                            )
                          }
                          aria-label="Custom block minutes"
                          className="w-full rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                        />
                      </label>

                      <div className="flex items-end gap-1.5 lg:col-span-2">
                        <button
                          type="button"
                          aria-pressed={inlineBlockForm.useManualStart}
                          onClick={() =>
                            setInlineBlockForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    useManualStart: !prev.useManualStart,
                                    startTime: !prev.useManualStart
                                      ? prev.startTime
                                      : getNextAutoStart(prev.dayId),
                                  }
                                : prev
                            )
                          }
                          className={`h-[30px] shrink-0 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                            inlineBlockForm.useManualStart
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#93C5FD]'
                              : 'border-[#2B3142] bg-[#1E222D] text-[#9CA3AF] hover:text-[#F3F4F6]'
                          }`}
                        >
                          {inlineBlockForm.useManualStart ? 'Manual' : 'Auto'}
                        </button>
                        <input
                          type="time"
                          disabled={!inlineBlockForm.useManualStart}
                          value={
                            inlineBlockForm.useManualStart
                              ? inlineBlockForm.startTime
                              : getNextAutoStart(inlineBlockForm.dayId)
                          }
                          onChange={(e) =>
                            setInlineBlockForm((prev) =>
                              prev ? { ...prev, startTime: e.target.value, error: '' } : prev
                            )
                          }
                          aria-label="Custom block start time"
                          className="min-w-0 flex-1 rounded-lg border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] disabled:opacity-60 focus:border-[#3B82F6] focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-1.5 lg:col-span-2">
                        <button
                          type="button"
                          onClick={() => setInlineBlockForm(null)}
                          className="rounded-lg border border-[#2B3142] bg-[#1E222D] px-2.5 py-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveInlineCustomBlock(task)}
                          className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB] whitespace-nowrap cursor-pointer"
                        >
                          Save block
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inline Notes / Context Drawer */}
                {notesOpen && (
                  <div className="border-t border-[#2B3142] bg-[#161922] px-4 py-3 xl:pl-12">
                    <label className="block space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                        <span>Notes & execution context</span>
                        <span className="font-mono text-[#7B8499] tabular-nums">
                          {formatDuration(task.durationMinutes)} allocated
                          {linkedBlock
                            ? ` · ${linkedBlock.resolvedStart}–${linkedBlock.resolvedEnd} ${linkedBlock.title}`
                            : ''}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        value={task.notes}
                        onChange={(e) => onUpdateTask(task.id, { notes: e.target.value })}
                        placeholder="Add deliverables, links, dependencies, or definition of done..."
                        className="w-full resize-y rounded-lg border border-[#2B3142] bg-[#1E222D] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Add Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B3142] px-5 py-3">
        <button
          type="button"
          onClick={onAddBlankSlot}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#93C5FD] transition-colors hover:text-white cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add blank template row</span>
        </button>
        <p className="text-[11px] text-[#7B8499]">
          Changes save automatically to this browser
        </p>
      </div>
    </section>
  );
}
