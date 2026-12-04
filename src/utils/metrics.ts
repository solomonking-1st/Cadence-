import type {
  CategoryMetric,
  DayId,
  DaySchedule,
  FocusMode,
  OpsState,
  OverallMetrics,
  Priority,
  TaskItem,
  TimeBlock,
} from '../types/ops';

export interface ResolvedTimeBlock extends TimeBlock {
  resolvedStart: string;
  resolvedEnd: string;
}

export function isPopulatedTask(task: TaskItem): boolean {
  return task.title.trim().length > 0;
}

/**
 * Safely computes a percentage between 0 and 100 without NaN or Infinity.
 */
export function safePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  const raw = (numerator / denominator) * 100;
  if (!Number.isFinite(raw) || raw < 0) return 0;
  if (raw > 100) return 100;
  return Math.round(raw);
}

/**
 * Safely computes a capacity ratio (can exceed 100% to signal over-allocation, never NaN/Infinity).
 */
export function safeCapacityPercent(usedMinutes: number, targetMinutes: number): number {
  if (!Number.isFinite(usedMinutes) || usedMinutes <= 0) return 0;
  if (!Number.isFinite(targetMinutes) || targetMinutes <= 0) return 100;
  return Math.round((usedMinutes / targetMinutes) * 100);
}

export function formatDuration(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  if (safe === 0) return '0m';
  if (safe < 60) return `${safe}m`;
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  if (rem === 0) return `${hrs}h`;
  if (rem === 30) return `${hrs}.5h`;
  return `${hrs}h ${rem}m`;
}

export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0h';
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded}h`;
}

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return 8 * 60 + 30;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.round(totalMinutes)) : 0;
  const wrapped = safe % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeResolvedBlocks(day: DaySchedule): ResolvedTimeBlock[] {
  let cursor = parseTimeToMinutes(day.startTime || '08:30');
  return day.blocks.map((block) => {
    const duration = Math.max(5, Math.round(Number(block.durationMinutes) || 15));
    const startMins = day.autoCascade ? cursor : parseTimeToMinutes(block.startTime || minutesToTime(cursor));
    const endMins = startMins + duration;
    cursor = endMins;
    return {
      ...block,
      durationMinutes: duration,
      resolvedStart: minutesToTime(startMins),
      resolvedEnd: minutesToTime(endMins),
    };
  });
}

export function appendTimeBlockToDay(
  day: DaySchedule,
  blockInput: Omit<TimeBlock, 'startTime'> & { startTime?: string },
  useManualStart: boolean
): DaySchedule {
  const resolved = computeResolvedBlocks(day);
  const nextAutoStart =
    resolved.length > 0 ? resolved[resolved.length - 1].resolvedEnd : day.startTime || '08:30';
  const duration = Math.max(5, Math.min(720, Math.round(Number(blockInput.durationMinutes) || 60)));
  const manualTimeValid =
    useManualStart &&
    typeof blockInput.startTime === 'string' &&
    /^\d{2}:\d{2}$/.test(blockInput.startTime.trim());

  const createdBlock: TimeBlock = {
    ...blockInput,
    durationMinutes: duration,
    startTime: manualTimeValid ? blockInput.startTime!.trim() : nextAutoStart,
  };

  if (manualTimeValid) {
    const preservedBlocks: TimeBlock[] = day.blocks.map((block, idx) => ({
      ...block,
      startTime: resolved[idx]?.resolvedStart ?? block.startTime,
    }));
    return {
      ...day,
      autoCascade: false,
      blocks: [...preservedBlocks, createdBlock],
    };
  }

  return {
    ...day,
    blocks: [...day.blocks, createdBlock],
  };
}

export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function calculateMetrics(state: OpsState): OverallMetrics {
  const populated = state.tasks.filter(isPopulatedTask);
  const blankTemplateCount = state.tasks.length - populated.length;

  const archived = populated.filter((t) => t.status === 'Archived');
  const activePool = populated.filter((t) => t.status !== 'Archived');

  const todoCount = activePool.filter((t) => t.status === 'To Do').length;
  const inProgressCount = activePool.filter((t) => t.status === 'In Progress').length;
  const doneCount = activePool.filter((t) => t.status === 'Done').length;
  const unscheduledCount = activePool.filter((t) => t.targetDay === 'unscheduled' && t.status !== 'Done').length;

  const totalActive = activePool.length;
  const overallCompletionPercent = safePercent(doneCount, totalActive);

  const totalAllocatedMinutes = activePool.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0);
  const totalCompletedMinutes = activePool
    .filter((t) => t.status === 'Done')
    .reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0);

  const activeDay = state.days.find((d) => d.id === state.activeDayId) ?? state.days[0];
  const activeDayTasks = activePool.filter((t) => t.targetDay === (activeDay?.id ?? ''));
  const activeDayTotal = activeDayTasks.length;
  const activeDayDone = activeDayTasks.filter((t) => t.status === 'Done').length;
  const activeDayRemaining = activeDayTotal - activeDayDone;
  const activeDayCompletionPercent = safePercent(activeDayDone, activeDayTotal);
  const activeDayTaskMinutes = activeDayTasks.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0);

  const dayBlocks = activeDay?.blocks ?? [];
  const activeDayFocusBlockMinutes = dayBlocks
    .filter((b) => b.type === 'focus' || b.type === 'admin' || b.type === 'custom')
    .reduce((acc, b) => acc + Math.max(0, b.durationMinutes || 0), 0);
  const activeDayBufferMinutes = dayBlocks
    .filter((b) => b.type === 'buffer')
    .reduce((acc, b) => acc + Math.max(0, b.durationMinutes || 0), 0);
  const activeDayRestMinutes = dayBlocks
    .filter((b) => b.type === 'rest')
    .reduce((acc, b) => acc + Math.max(0, b.durationMinutes || 0), 0);
  const activeDayBlockMinutes = activeDayFocusBlockMinutes + activeDayBufferMinutes + activeDayRestMinutes;

  const activeDayTargetHours = Math.max(0, Number(activeDay?.targetHours) || 0);
  const activeDayTargetMinutes = Math.round(activeDayTargetHours * 60);
  const isRestDay = activeDayTargetMinutes === 0;

  // Measure operating load against target operating hours (exclude rest blocks from work load)
  const operatingMinutesUsed = Math.max(activeDayTaskMinutes, activeDayFocusBlockMinutes);
  const activeDayLoadPercent = isRestDay
    ? activeDayTaskMinutes > 0
      ? 100
      : 0
    : safeCapacityPercent(operatingMinutesUsed, activeDayTargetMinutes);
  const isOverAllocated = isRestDay
    ? activeDayTaskMinutes > 0
    : operatingMinutesUsed > activeDayTargetMinutes;

  const weeklyTargetHours =
    Math.round(state.days.reduce((acc, d) => acc + Math.max(0, Number(d.targetHours) || 0), 0) * 100) / 100;

  const weeklyBlockMinutes = state.days.reduce(
    (acc, d) =>
      acc +
      d.blocks
        .filter((b) => b.type !== 'rest')
        .reduce((bAcc, b) => bAcc + Math.max(0, b.durationMinutes || 0), 0),
    0
  );
  const weeklyBlockHours = Math.round((weeklyBlockMinutes / 60) * 10) / 10;

  const categoryMetrics: CategoryMetric[] = state.categories.map((cat) => {
    const catTasks = activePool.filter((t) => t.categoryId === cat.id);
    const catDone = catTasks.filter((t) => t.status === 'Done');
    const catInProgress = catTasks.filter((t) => t.status === 'In Progress');
    const catTodo = catTasks.filter((t) => t.status === 'To Do');
    const allocatedMinutes = catTasks.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0);
    const completedMinutes = catDone.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0);
    return {
      categoryId: cat.id,
      name: cat.name,
      color: cat.color,
      total: catTasks.length,
      done: catDone.length,
      inProgress: catInProgress.length,
      todo: catTodo.length,
      completionPercent: safePercent(catDone.length, catTasks.length),
      allocatedMinutes,
      completedMinutes,
    };
  });

  // Include an uncategorized bucket only if populated active tasks have no category assigned
  const validCatIds = new Set(state.categories.map((c) => c.id));
  const uncategorized = activePool.filter((t) => !t.categoryId || !validCatIds.has(t.categoryId));
  if (uncategorized.length > 0) {
    const uncDone = uncategorized.filter((t) => t.status === 'Done');
    categoryMetrics.push({
      categoryId: '',
      name: 'Uncategorized',
      color: '#64748B',
      total: uncategorized.length,
      done: uncDone.length,
      inProgress: uncategorized.filter((t) => t.status === 'In Progress').length,
      todo: uncategorized.filter((t) => t.status === 'To Do').length,
      completionPercent: safePercent(uncDone.length, uncategorized.length),
      allocatedMinutes: uncategorized.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0),
      completedMinutes: uncDone.reduce((acc, t) => acc + Math.max(0, t.durationMinutes || 0), 0),
    });
  }

  return {
    totalActive,
    todoCount,
    inProgressCount,
    doneCount,
    archivedCount: archived.length,
    unscheduledCount,
    blankTemplateCount,
    overallCompletionPercent,
    totalAllocatedMinutes,
    totalCompletedMinutes,
    activeDayTotal,
    activeDayDone,
    activeDayRemaining,
    activeDayCompletionPercent,
    activeDayTaskMinutes,
    activeDayBlockMinutes,
    activeDayFocusBlockMinutes,
    activeDayBufferMinutes,
    activeDayRestMinutes,
    activeDayTargetMinutes,
    activeDayLoadPercent,
    isOverAllocated,
    isRestDay,
    weeklyTargetHours,
    weeklyBlockHours,
    categoryMetrics,
  };
}

/**
 * Today's Active Focus: populated tasks scheduled for the active day that are NOT Done or Archived.
 */
export function filterTasksForFocus(tasks: TaskItem[], activeDayId: DayId): TaskItem[] {
  return tasks.filter(
    (t) =>
      isPopulatedTask(t) &&
      t.targetDay === activeDayId &&
      t.status !== 'Done' &&
      t.status !== 'Archived'
  );
}

/**
 * Completed Vault: populated tasks marked Done or Archived.
 */
export function filterTasksForVault(tasks: TaskItem[]): TaskItem[] {
  return tasks
    .filter((t) => isPopulatedTask(t) && (t.status === 'Done' || t.status === 'Archived'))
    .sort((a, b) => {
      const aTime = a.completedAt ? Date.parse(a.completedAt) : 0;
      const bTime = b.completedAt ? Date.parse(b.completedAt) : 0;
      return bTime - aTime;
    });
}

/**
 * Applies a user-configurable Focus Mode filter to a list of tasks.
 * Always retains blank template slots when `keepBlankSlots` is true.
 */
export function filterTasksByFocusMode(
  tasks: TaskItem[],
  mode: FocusMode | undefined,
  activeDayId: DayId,
  keepBlankSlots = false
): TaskItem[] {
  if (!mode) return tasks;
  return tasks.filter((t) => {
    if (!isPopulatedTask(t)) return keepBlankSlots;
    if (mode.onlyActiveDay && t.targetDay !== activeDayId) return false;
    if (mode.categoryIds.length > 0 && !mode.categoryIds.includes(t.categoryId)) return false;
    if (mode.priorityIds.length > 0 && !mode.priorityIds.includes(t.priorityId)) return false;
    if (mode.maxDurationMinutes !== null && t.durationMinutes > mode.maxDurationMinutes) return false;
    return true;
  });
}

export function sortTasksByPriority(tasks: TaskItem[], priorities: Priority[]): TaskItem[] {
  const orderMap = new Map(priorities.map((p, i) => [p.id, Number.isFinite(p.order) ? p.order : i]));
  return [...tasks].sort((a, b) => {
    const aOrder = orderMap.get(a.priorityId) ?? 999;
    const bOrder = orderMap.get(b.priorityId) ?? 999;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.durationMinutes - b.durationMinutes;
  });
}
