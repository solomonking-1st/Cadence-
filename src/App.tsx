import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import type {
  Category,
  ConfigTab,
  CustomTimeBlockDraft,
  DayId,
  DaySchedule,
  FocusMode,
  OpsState,
  Priority,
  TaskItem,
  TaskStatus,
  TargetDay,
  TimeBlockSelection,
  ViewMode,
} from './types/ops';
import {
  TIME_BLOCK_PRESETS,
  createBlankTaskTemplate,
  createInitialState,
  generateId,
  getTodayDayId,
} from './utils/defaults';
import {
  appendTimeBlockToDay,
  calculateMetrics,
  computeResolvedBlocks,
  filterTasksForFocus,
  filterTasksForVault,
  formatDuration,
  isPopulatedTask,
} from './utils/metrics';
import {
  getTimestampSlug,
  loadStateFromStorage,
  parseAndValidateImportJson,
  saveStateToStorage,
  serializeStateToJson,
  serializeTasksToCsv,
  triggerFileDownload,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { ScheduleColumn } from './components/ScheduleColumn';
import { AnalyticsBar } from './components/AnalyticsBar';
import { TaskQueueView } from './components/TaskQueueView';
import { FocusView } from './components/FocusView';
import { VaultView } from './components/VaultView';
import { ConfigView } from './components/ConfigView';
import { NewTaskModal } from './components/NewTaskModal';
import { Toast, type ToastMessage } from './components/Toast';

export default function App() {
  const [state, setState] = useState<OpsState>(() => loadStateFromStorage());
  const [activeView, setActiveView] = useState<ViewMode>('queue');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [configTab, setConfigTab] = useState<ConfigTab>('categories');

  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newTaskPreset, setNewTaskPreset] = useState<Partial<TaskItem> | undefined>(undefined);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayDayId = useMemo(() => getTodayDayId(), []);

  // Automatically persist every state update to localStorage
  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

  const showToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: generateId('toast'), tone, text });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const metrics = useMemo(() => calculateMetrics(state), [state]);
  const activeDay = useMemo(
    () => state.days.find((d) => d.id === state.activeDayId) ?? state.days[0],
    [state.days, state.activeDayId]
  );

  const focusTodayCount = useMemo(
    () => filterTasksForFocus(state.tasks, state.activeDayId).length,
    [state.tasks, state.activeDayId]
  );
  const vaultCount = useMemo(() => filterTasksForVault(state.tasks).length, [state.tasks]);

  const activeDayScheduledTasks = useMemo(() => {
    if (!activeDay) return [];
    return state.tasks.filter(
      (t) => isPopulatedTask(t) && t.targetDay === activeDay.id && t.status !== 'Archived'
    );
  }, [state.tasks, activeDay]);

  const activeDayBlockMap = useMemo(
    () => new Map(activeDay ? computeResolvedBlocks(activeDay).map((b) => [b.id, b]) : []),
    [activeDay]
  );

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  // Day Schedule handlers
  const handleSelectDay = (dayId: DayId) => {
    setState((prev) => ({ ...prev, activeDayId: dayId }));
  };

  const handleUpdateDay = (dayId: DayId, patch: Partial<DaySchedule>) => {
    setState((prev) => {
      const nextDays = prev.days.map((d) => (d.id === dayId ? { ...d, ...patch } : d));
      if (!patch.blocks) {
        return { ...prev, days: nextDays };
      }
      const validBlockIds = new Set(patch.blocks.map((b) => b.id));
      const nextTasks = prev.tasks.map((t) =>
        t.targetDay === dayId && t.timeBlockId && !validBlockIds.has(t.timeBlockId)
          ? { ...t, timeBlockId: null }
          : t
      );
      return { ...prev, days: nextDays, tasks: nextTasks };
    });
  };

  const handleUpdateDays = (nextDays: DaySchedule[]) => {
    setState((prev) => {
      const blocksByDay = new Map(
        nextDays.map((d) => [d.id, new Set(d.blocks.map((b) => b.id))])
      );
      const nextTasks = prev.tasks.map((t) => {
        if (t.targetDay === 'unscheduled') return t;
        const validSet = blocksByDay.get(t.targetDay);
        if (!validSet) {
          return { ...t, targetDay: 'unscheduled' as TargetDay, timeBlockId: null };
        }
        if (t.timeBlockId && !validSet.has(t.timeBlockId)) {
          return { ...t, timeBlockId: null };
        }
        return t;
      });
      return {
        ...prev,
        days: nextDays,
        tasks: nextTasks,
        activeDayId: nextDays.some((d) => d.id === prev.activeDayId)
          ? prev.activeDayId
          : nextDays[0]?.id ?? prev.activeDayId,
      };
    });
  };

  // Task handlers
  const handleUpdateTask = (taskId: string, patch: Partial<TaskItem>) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const updated: TaskItem = { ...t, ...patch };
        if (
          patch.targetDay !== undefined &&
          patch.targetDay !== t.targetDay &&
          patch.timeBlockId === undefined
        ) {
          updated.timeBlockId = null;
        }
        if (updated.title.trim().length > 0 && updated.isTemplateSlot) {
          updated.isTemplateSlot = false;
        }
        return updated;
      }),
    }));
  };

  const handleToggleTaskDone = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId || !isPopulatedTask(t)) return t;
        const becomingDone = t.status !== 'Done';
        return {
          ...t,
          status: becomingDone ? 'Done' : 'To Do',
          completedAt: becomingDone ? new Date().toISOString() : null,
        };
      }),
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleAddBlankSlot = () => {
    setState((prev) => {
      const slotNum = prev.tasks.filter((t) => !isPopulatedTask(t)).length + 1;
      return {
        ...prev,
        tasks: [...prev.tasks, createBlankTaskTemplate(slotNum, 'unscheduled')],
      };
    });
  };

  const handleCreatePresetBlockForTask = (taskId: string, dayId: DayId, presetId: string) => {
    const preset = TIME_BLOCK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const newBlockId = generateId('blk');
    let dayLabel = '';

    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === taskId);
      const nextDays = prev.days.map((d) => {
        if (d.id !== dayId) return d;
        dayLabel = d.label;
        return appendTimeBlockToDay(
          d,
          {
            id: newBlockId,
            title: preset.title,
            type: preset.type,
            durationMinutes: preset.durationMinutes,
            categoryId: task?.categoryId ? task.categoryId : null,
            notes: '',
            completed: false,
          },
          false
        );
      });
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              targetDay: dayId,
              timeBlockId: newBlockId,
            }
          : t
      );
      return { ...prev, days: nextDays, tasks: nextTasks };
    });

    showToast(
      'success',
      `Added "${preset.title}" (${formatDuration(preset.durationMinutes)}) to ${dayLabel || 'schedule'}.`
    );
  };

  const handleCreateCustomBlockForTask = (
    taskId: string,
    dayId: DayId,
    draft: CustomTimeBlockDraft
  ) => {
    const newBlockId = generateId('blk');
    let dayLabel = '';

    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === taskId);
      const nextDays = prev.days.map((d) => {
        if (d.id !== dayId) return d;
        dayLabel = d.label;
        return appendTimeBlockToDay(
          d,
          {
            id: newBlockId,
            title: draft.title,
            type: draft.type,
            durationMinutes: draft.durationMinutes,
            startTime: draft.startTime,
            categoryId: task?.categoryId ? task.categoryId : null,
            notes: '',
            completed: false,
          },
          draft.useManualStart
        );
      });
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              targetDay: dayId,
              timeBlockId: newBlockId,
            }
          : t
      );
      return { ...prev, days: nextDays, tasks: nextTasks };
    });

    showToast(
      'success',
      `Created "${draft.title}" (${formatDuration(draft.durationMinutes)}) on ${dayLabel || 'schedule'}.`
    );
  };

  const handleCreateTask = (draft: {
    title: string;
    categoryId: string;
    priorityId: string;
    status: TaskStatus;
    durationMinutes: number;
    targetDay: TargetDay;
    notes: string;
    timeBlockSelection: TimeBlockSelection;
  }) => {
    const now = new Date().toISOString();
    const isCompleted = draft.status === 'Done' || draft.status === 'Archived';
    const sel = draft.timeBlockSelection;

    let createdBlockNote = '';

    setState((prev) => {
      let nextDays = prev.days;
      let resolvedTargetDay: TargetDay = draft.targetDay;
      let timeBlockId: string | null = null;

      const fallbackDayId = prev.activeDayId || prev.days[0]?.id || 'mon';

      if (sel.mode === 'existing') {
        resolvedTargetDay = draft.targetDay === 'unscheduled' ? fallbackDayId : draft.targetDay;
        const targetObj = prev.days.find((d) => d.id === resolvedTargetDay);
        if (targetObj?.blocks.some((b) => b.id === sel.blockId)) {
          timeBlockId = sel.blockId;
        }
      } else if (sel.mode === 'preset') {
        const preset = TIME_BLOCK_PRESETS.find((p) => p.id === sel.presetId);
        if (preset) {
          resolvedTargetDay = draft.targetDay === 'unscheduled' ? fallbackDayId : draft.targetDay;
          const newBlockId = generateId('blk');
          nextDays = prev.days.map((d) => {
            if (d.id !== resolvedTargetDay) return d;
            createdBlockNote = ` with ${preset.title} on ${d.shortLabel}`;
            return appendTimeBlockToDay(
              d,
              {
                id: newBlockId,
                title: preset.title,
                type: preset.type,
                durationMinutes: preset.durationMinutes,
                categoryId: draft.categoryId || null,
                notes: '',
                completed: false,
              },
              false
            );
          });
          timeBlockId = newBlockId;
        }
      } else if (sel.mode === 'custom') {
        resolvedTargetDay = draft.targetDay === 'unscheduled' ? fallbackDayId : draft.targetDay;
        const newBlockId = generateId('blk');
        nextDays = prev.days.map((d) => {
          if (d.id !== resolvedTargetDay) return d;
          createdBlockNote = ` with "${sel.title}" on ${d.shortLabel}`;
          return appendTimeBlockToDay(
            d,
            {
              id: newBlockId,
              title: sel.title,
              type: sel.type,
              durationMinutes: sel.durationMinutes,
              startTime: sel.startTime,
              categoryId: draft.categoryId || null,
              notes: '',
              completed: false,
            },
            sel.useManualStart
          );
        });
        timeBlockId = newBlockId;
      }

      const created: TaskItem = {
        id: generateId('tsk'),
        title: draft.title,
        categoryId: draft.categoryId,
        priorityId: draft.priorityId,
        status: draft.status,
        durationMinutes: draft.durationMinutes,
        targetDay: resolvedTargetDay,
        timeBlockId,
        notes: draft.notes,
        isTemplateSlot: false,
        createdAt: now,
        completedAt: isCompleted ? now : null,
      };

      const firstBlankIdx = prev.tasks.findIndex((t) => !isPopulatedTask(t));
      if (firstBlankIdx === -1) {
        return { ...prev, days: nextDays, tasks: [created, ...prev.tasks] };
      }
      const nextTasks = prev.tasks.slice();
      nextTasks.splice(firstBlankIdx, 0, created);
      return { ...prev, days: nextDays, tasks: nextTasks };
    });

    showToast('success', `Added "${draft.title}"${createdBlockNote}.`);
  };

  const handleArchiveAllDone = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        isPopulatedTask(t) && t.status === 'Done'
          ? { ...t, status: 'Archived', completedAt: t.completedAt || new Date().toISOString() }
          : t
      ),
    }));
    showToast('success', 'Moved completed tasks to archive.');
  };

  const handleClearArchived = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !(isPopulatedTask(t) && t.status === 'Archived')),
    }));
    showToast('info', 'Cleared archived tasks.');
  };

  // Dynamic Categories, Priorities, Focus Modes
  const handleCreateCategoryInline = (name: string, color: string): Category => {
    const created: Category = { id: generateId('cat'), name, color };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, created],
    }));
    showToast('success', `Created category "${name}".`);
    return created;
  };

  const handleUpdateCategories = (next: Category[]) => {
    setState((prev) => ({ ...prev, categories: next }));
  };

  const handleDeleteCategory = (catId: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
      tasks: prev.tasks.map((t) => (t.categoryId === catId ? { ...t, categoryId: '' } : t)),
      days: prev.days.map((d) => ({
        ...d,
        blocks: d.blocks.map((b) => (b.categoryId === catId ? { ...b, categoryId: null } : b)),
      })),
      focusModes: prev.focusModes.map((m) => ({
        ...m,
        categoryIds: m.categoryIds.filter((id) => id !== catId),
      })),
    }));
    if (categoryFilter === catId) setCategoryFilter('all');
  };

  const handleUpdatePriorities = (next: Priority[]) => {
    setState((prev) => ({ ...prev, priorities: next }));
  };

  const handleDeletePriority = (priId: string) => {
    setState((prev) => ({
      ...prev,
      priorities: prev.priorities.filter((p) => p.id !== priId),
      tasks: prev.tasks.map((t) => (t.priorityId === priId ? { ...t, priorityId: '' } : t)),
      focusModes: prev.focusModes.map((m) => ({
        ...m,
        priorityIds: m.priorityIds.filter((id) => id !== priId),
      })),
    }));
  };

  const handleUpdateFocusModes = (next: FocusMode[]) => {
    setState((prev) => ({
      ...prev,
      focusModes: next,
      activeFocusModeId: next.some((m) => m.id === prev.activeFocusModeId)
        ? prev.activeFocusModeId
        : next[0]?.id ?? 'mode_all',
    }));
  };

  const handleUpdateStatusLabels = (next: Record<TaskStatus, string>) => {
    setState((prev) => ({ ...prev, statusLabels: next }));
  };

  // Export & Import JSON / CSV
  const handleExportJson = () => {
    const json = serializeStateToJson(state);
    triggerFileDownload(json, `cadence-backup-${getTimestampSlug()}.json`, 'application/json');
    showToast('success', 'Exported full JSON workspace backup.');
  };

  const handleExportCsv = () => {
    const csv = serializeTasksToCsv(state);
    triggerFileDownload(csv, `cadence-tasks-${getTimestampSlug()}.csv`, 'text/csv;charset=utf-8;');
    const count = state.tasks.filter(isPopulatedTask).length;
    showToast(
      'success',
      count > 0
        ? `Exported ${count} ${count === 1 ? 'task' : 'tasks'} to CSV.`
        : 'Exported CSV schema header (no populated tasks yet).'
    );
  };

  const handleImportJsonText = (raw: string): { ok: boolean; message: string } => {
    const result = parseAndValidateImportJson(raw);
    if (!result.ok) {
      showToast('error', result.error);
      return { ok: false, message: result.error };
    }
    setState(result.state);
    setCategoryFilter('all');
    const msg = `Imported ${result.summary.tasks} tasks, ${result.summary.categories} categories, and ${result.summary.days} days.`;
    showToast('success', msg);
    return { ok: true, message: msg };
  };

  const handleTriggerImportFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleImportJsonText(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      showToast('error', 'Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleResetWorkspace = () => {
    setState(createInitialState());
    setCategoryFilter('all');
    setActiveView('queue');
    showToast('info', 'Workspace reset to clean start with 5 blank templates.');
  };

  const openConfigTab = (tab: ConfigTab = 'categories') => {
    setConfigTab(tab);
    setActiveView('configure');
  };

  const openNewTask = (preset?: Partial<TaskItem>) => {
    setNewTaskPreset(preset);
    setNewTaskOpen(true);
  };

  const handleAnalyticsCategoryClick = (catId: string) => {
    setCategoryFilter(catId);
    setActiveView('queue');
  };

  const mobileTabs: Array<{ id: ViewMode; label: string }> = [
    { id: 'queue', label: 'Queue' },
    { id: 'schedule', label: 'Schedule' },
    { id: 'focus', label: 'Focus' },
    { id: 'vault', label: 'Vault' },
    { id: 'configure', label: 'Configure' },
  ];

  return (
    <div className="min-h-screen bg-[#0F1117] text-[#F3F4F6] flex flex-col">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenNewTask={() => openNewTask()}
        counts={{
          active: metrics.totalActive,
          focusToday: focusTodayCount,
          vault: vaultCount,
        }}
      />

      {/* Mobile non-sticky tab bar (all 5 tabs fit cleanly on 390px without clipping) */}
      <div
        role="tablist"
        aria-label="Mobile workspace views"
        className="grid grid-cols-5 gap-1 border-b border-[#2B3142] bg-[#161922] px-2 py-2 md:hidden"
      >
        {mobileTabs.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveView(item.id)}
              className={`rounded-md px-1 py-2 text-center text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#252A38] text-[#F3F4F6] ring-1 ring-[#3A4259]'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Main Dedicated Tab Panel Viewport */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* TAB 1: Dedicated Standalone Full-Width Master Execution Queue */}
        {activeView === 'queue' && (
          <div id="panel-queue" role="tabpanel" aria-labelledby="tab-queue">
            <TaskQueueView
              tasks={state.tasks}
              categories={state.categories}
              priorities={state.priorities}
              days={state.days}
              activeDayId={state.activeDayId}
              metrics={metrics}
              statusLabels={state.statusLabels}
              focusModes={state.focusModes}
              activeFocusModeId={state.activeFocusModeId}
              categoryFilter={categoryFilter}
              onSelectFocusMode={(modeId) =>
                setState((prev) => ({ ...prev, activeFocusModeId: modeId }))
              }
              onCategoryFilterChange={setCategoryFilter}
              onUpdateTask={handleUpdateTask}
              onToggleTaskDone={handleToggleTaskDone}
              onDeleteTask={handleDeleteTask}
              onAddBlankSlot={handleAddBlankSlot}
              onCreatePresetBlockForTask={handleCreatePresetBlockForTask}
              onCreateCustomBlockForTask={handleCreateCustomBlockForTask}
              onOpenConfigTab={(tab) => openConfigTab(tab)}
              onExportJson={handleExportJson}
              onExportCsv={handleExportCsv}
              onTriggerImportJson={handleTriggerImportFile}
            />
          </div>
        )}

        {/* TAB 2: Dedicated Daily Schedule, Rest Architecture & Analytics */}
        {activeView === 'schedule' && activeDay && (
          <div
            id="panel-schedule"
            role="tabpanel"
            aria-labelledby="tab-schedule"
            className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
          >
            <div className="lg:col-span-6 xl:col-span-5">
              <ScheduleColumn
                days={state.days}
                tasks={state.tasks}
                activeDayId={state.activeDayId}
                todayDayId={todayDayId}
                categories={state.categories}
                metrics={metrics}
                onSelectDay={handleSelectDay}
                onUpdateDay={handleUpdateDay}
                onOpenScheduleConfig={() => openConfigTab('schedule')}
              />
            </div>

            <div className="space-y-6 lg:col-span-6 xl:col-span-7 min-w-0">
              <AnalyticsBar
                metrics={metrics}
                activeDay={activeDay}
                activeCategoryFilter={categoryFilter}
                onSelectCategoryFilter={handleAnalyticsCategoryClick}
              />

              <section
                aria-label={`Tasks scheduled for ${activeDay.label}`}
                className="rounded-xl border border-[#2B3142] bg-[#1E222D]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                      {activeDay.label} Scheduled Tasks
                    </h2>
                    <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
                      {activeDayScheduledTasks.length === 0
                        ? `No tasks assigned to ${activeDay.label} yet`
                        : `${activeDayScheduledTasks.length} ${
                            activeDayScheduledTasks.length === 1 ? 'task' : 'tasks'
                          } · ${formatDuration(metrics.activeDayTaskMinutes)} allocated`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openNewTask({ targetDay: activeDay.id })}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                      <span>Add to {activeDay.shortLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('queue')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#93C5FD] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Open Queue</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {activeDayScheduledTasks.length === 0 ? (
                  <div className="border-t border-[#2B3142] px-5 py-8 text-center">
                    <p className="text-xs text-[#9CA3AF]">
                      Add a task from the Queue or button above and assign a preset or custom time block in one step.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#2B3142] border-t border-[#2B3142]">
                    {activeDayScheduledTasks.map((task) => {
                      const cat = catMap.get(task.categoryId);
                      const linkedBlock = task.timeBlockId
                        ? activeDayBlockMap.get(task.timeBlockId)
                        : undefined;
                      const isDone = task.status === 'Done';
                      return (
                        <div
                          key={task.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs hover:bg-[#252A38]/40"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: cat ? cat.color : '#64748B' }}
                            />
                            <span
                              className={`truncate text-sm font-medium ${
                                isDone ? 'text-[#7B8499] line-through' : 'text-[#F3F4F6]'
                              }`}
                            >
                              {task.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                            {linkedBlock ? (
                              <span className="text-[#93C5FD]">
                                {linkedBlock.resolvedStart}–{linkedBlock.resolvedEnd} · {linkedBlock.title}
                              </span>
                            ) : (
                              <span className="text-[#7B8499]">No block</span>
                            )}
                            <span aria-hidden="true" className="text-[#7B8499]">·</span>
                            <span>{formatDuration(task.durationMinutes)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: Today's Focus (Dedicated Distraction-Free Focus Tab) */}
        {activeView === 'focus' && activeDay && (
          <div
            id="panel-focus"
            role="tabpanel"
            aria-labelledby="tab-focus"
            className="mx-auto max-w-5xl"
          >
            <FocusView
              tasks={state.tasks}
              days={state.days}
              activeDay={activeDay}
              todayDayId={todayDayId}
              onSelectDay={handleSelectDay}
              categories={state.categories}
              priorities={state.priorities}
              statusLabels={state.statusLabels}
              onUpdateTask={handleUpdateTask}
              onToggleTaskDone={handleToggleTaskDone}
              onOpenNewTaskForDay={(dayId) => openNewTask({ targetDay: dayId })}
            />
          </div>
        )}

        {/* TAB 4: Vault (Dedicated Completed Archive Tab) */}
        {activeView === 'vault' && (
          <div
            id="panel-vault"
            role="tabpanel"
            aria-labelledby="tab-vault"
            className="mx-auto max-w-5xl"
          >
            <VaultView
              tasks={state.tasks}
              categories={state.categories}
              priorities={state.priorities}
              days={state.days}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onArchiveAllDone={handleArchiveAllDone}
              onClearArchived={handleClearArchived}
            />
          </div>
        )}

        {/* TAB 5: Configure (Dedicated Full-Page Settings & Backup Tab) */}
        {activeView === 'configure' && (
          <div id="panel-configure" role="tabpanel" aria-labelledby="tab-configure">
            <ConfigView
              activeTab={configTab}
              onSelectTab={setConfigTab}
              state={state}
              onUpdateCategories={handleUpdateCategories}
              onDeleteCategory={handleDeleteCategory}
              onUpdatePriorities={handleUpdatePriorities}
              onDeletePriority={handleDeletePriority}
              onUpdateFocusModes={handleUpdateFocusModes}
              onUpdateDays={handleUpdateDays}
              onUpdateStatusLabels={handleUpdateStatusLabels}
              onExportJson={handleExportJson}
              onExportCsv={handleExportCsv}
              onImportJsonText={handleImportJsonText}
              onTriggerImportFile={handleTriggerImportFile}
              onResetWorkspace={handleResetWorkspace}
            />
          </div>
        )}
      </main>

      {/* Quiet minimal footer with real tab links */}
      <footer className="border-t border-[#2B3142] py-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#7B8499] sm:px-6 lg:px-8">
          <span>Cadence · Local-first personal operations</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => openConfigTab('categories')}
              className="hover:text-[#F3F4F6] transition-colors cursor-pointer"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => openConfigTab('priorities')}
              className="hover:text-[#F3F4F6] transition-colors cursor-pointer"
            >
              Priorities
            </button>
            <button
              type="button"
              onClick={() => openConfigTab('data')}
              className="hover:text-[#F3F4F6] transition-colors cursor-pointer"
            >
              Backup & Restore
            </button>
          </div>
        </div>
      </footer>

      {/* Hidden file input for 1-click JSON import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Import JSON backup file"
        onChange={handleFileChange}
        className="sr-only"
      />

      {/* Quick Task Creation Dialog */}
      <NewTaskModal
        open={newTaskOpen}
        categories={state.categories}
        priorities={state.priorities}
        days={state.days}
        activeDayId={state.activeDayId}
        statusLabels={state.statusLabels}
        initialPreset={newTaskPreset}
        onClose={() => setNewTaskOpen(false)}
        onCreateTask={handleCreateTask}
        onCreateCategoryInline={handleCreateCategoryInline}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
