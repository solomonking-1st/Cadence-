import type {
  Category,
  DaySchedule,
  FocusMode,
  OpsState,
  Priority,
  TaskItem,
  TaskStatus,
  TimeBlock,
  TimeBlockType,
} from '../types/ops';
import {
  createDefaultCategories,
  createDefaultDays,
  createDefaultFocusModes,
  createDefaultPriorities,
  createFiveBlankTemplates,
  createInitialState,
  generateId,
  STATE_VERSION,
  STORAGE_KEY,
  TASK_STATUSES,
} from './defaults';
import { computeResolvedBlocks, formatDuration, isPopulatedTask } from './metrics';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const TIME_RE = /^\d{1,2}:\d{2}$/;
const VALID_BLOCK_TYPES = new Set<TimeBlockType>(['focus', 'buffer', 'rest', 'admin', 'custom']);
const VALID_STATUSES = new Set<TaskStatus>(TASK_STATUSES);

function sanitizeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim()) ? value.trim() : fallback;
}

function sanitizeTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !TIME_RE.test(value.trim())) return fallback;
  const [hStr, mStr] = value.trim().split(':');
  const h = Math.min(23, Math.max(0, Number(hStr)));
  const m = Math.min(59, Math.max(0, Number(mStr)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type ImportValidationResult =
  | { ok: true; state: OpsState; summary: { tasks: number; categories: number; days: number } }
  | { ok: false; error: string };

export function parseAndValidateImportJson(rawText: string): ImportValidationResult {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'The selected file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid Cadence backup file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  // Require at least one recognized structural array to reject unrelated JSON files
  const hasTasks = Array.isArray(obj.tasks);
  const hasDays = Array.isArray(obj.days);
  const hasCategories = Array.isArray(obj.categories);
  if (!hasTasks && !hasDays && !hasCategories) {
    return {
      ok: false,
      error: 'Unrecognized backup format. Expected tasks, categories, or days data.',
    };
  }

  const base = createInitialState();

  const categories: Category[] = hasCategories
    ? (obj.categories as unknown[])
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : generateId('cat'),
          name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 60) : 'Untitled',
          color: sanitizeColor(c.color, '#3B82F6'),
        }))
    : createDefaultCategories();

  const priorities: Priority[] = Array.isArray(obj.priorities)
    ? (obj.priorities as unknown[])
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : generateId('pri'),
          label: typeof p.label === 'string' && p.label.trim() ? p.label.trim().slice(0, 50) : `P${idx + 1}`,
          shortCode:
            typeof p.shortCode === 'string' && p.shortCode.trim()
              ? p.shortCode.trim().slice(0, 8)
              : `P${idx + 1}`,
          color: sanitizeColor(p.color, '#64748B'),
          order: typeof p.order === 'number' && Number.isFinite(p.order) ? p.order : idx,
        }))
    : createDefaultPriorities();

  const days: DaySchedule[] =
    hasDays && (obj.days as unknown[]).length > 0
      ? (obj.days as unknown[])
          .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
          .map((d, idx) => {
            const label =
              typeof d.label === 'string' && d.label.trim() ? d.label.trim().slice(0, 30) : `Day ${idx + 1}`;
            const rawHours = Number(d.targetHours);
            const targetHours = Number.isFinite(rawHours) ? Math.min(24, Math.max(0, rawHours)) : 8;
            const blocks: TimeBlock[] = Array.isArray(d.blocks)
              ? (d.blocks as unknown[])
                  .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
                  .map((b) => {
                    const dur = Number(b.durationMinutes);
                    const bType =
                      typeof b.type === 'string' && VALID_BLOCK_TYPES.has(b.type as TimeBlockType)
                        ? (b.type as TimeBlockType)
                        : 'focus';
                    return {
                      id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : generateId('blk'),
                      title:
                        typeof b.title === 'string' && b.title.trim()
                          ? b.title.trim().slice(0, 100)
                          : 'Time Block',
                      type: bType,
                      durationMinutes: Number.isFinite(dur) ? Math.min(1440, Math.max(5, Math.round(dur))) : 60,
                      startTime: sanitizeTime(b.startTime, '08:30'),
                      categoryId: typeof b.categoryId === 'string' && b.categoryId.trim() ? b.categoryId : null,
                      notes: typeof b.notes === 'string' ? b.notes.slice(0, 1000) : '',
                      completed: Boolean(b.completed),
                    };
                  })
              : [];
            return {
              id: typeof d.id === 'string' && d.id.trim() ? d.id.trim() : generateId('day'),
              label,
              shortLabel:
                typeof d.shortLabel === 'string' && d.shortLabel.trim()
                  ? d.shortLabel.trim().slice(0, 6)
                  : label.slice(0, 3),
              targetHours,
              startTime: sanitizeTime(d.startTime, '08:30'),
              autoCascade: d.autoCascade === undefined ? true : Boolean(d.autoCascade),
              blocks,
            };
          })
      : createDefaultDays();

  const validDayIds = new Set(days.map((d) => d.id));
  const dayBlockIds = new Map(days.map((d) => [d.id, new Set(d.blocks.map((b) => b.id))]));
  const validCatIds = new Set(categories.map((c) => c.id));
  const validPriIds = new Set(priorities.map((p) => p.id));

  const tasks: TaskItem[] = hasTasks
    ? (obj.tasks as unknown[])
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .map((t) => {
          const title = typeof t.title === 'string' ? t.title.slice(0, 200) : '';
          const status =
            typeof t.status === 'string' && VALID_STATUSES.has(t.status as TaskStatus)
              ? (t.status as TaskStatus)
              : 'To Do';
          const dur = Number(t.durationMinutes);
          const targetDay =
            typeof t.targetDay === 'string' && (t.targetDay === 'unscheduled' || validDayIds.has(t.targetDay))
              ? t.targetDay
              : 'unscheduled';
          const rawBlockId = typeof t.timeBlockId === 'string' && t.timeBlockId.trim() ? t.timeBlockId.trim() : null;
          const timeBlockId =
            rawBlockId && targetDay !== 'unscheduled' && dayBlockIds.get(targetDay)?.has(rawBlockId)
              ? rawBlockId
              : null;
          const catId = typeof t.categoryId === 'string' && validCatIds.has(t.categoryId) ? t.categoryId : '';
          const priId = typeof t.priorityId === 'string' && validPriIds.has(t.priorityId) ? t.priorityId : '';
          return {
            id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : generateId('tsk'),
            title,
            categoryId: catId,
            priorityId: priId,
            status,
            durationMinutes: Number.isFinite(dur) ? Math.min(1440, Math.max(5, Math.round(dur))) : 60,
            targetDay,
            timeBlockId,
            notes: typeof t.notes === 'string' ? t.notes.slice(0, 2000) : '',
            isTemplateSlot: title.trim().length === 0 ? Boolean(t.isTemplateSlot) : false,
            createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
            completedAt:
              status === 'Done' || status === 'Archived'
                ? typeof t.completedAt === 'string'
                  ? t.completedAt
                  : new Date().toISOString()
                : null,
          };
        })
    : createFiveBlankTemplates();

  const focusModes: FocusMode[] =
    Array.isArray(obj.focusModes) && obj.focusModes.length > 0
      ? (obj.focusModes as unknown[])
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .map((m) => ({
            id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : generateId('mode'),
            name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 40) : 'Custom Mode',
            description: typeof m.description === 'string' ? m.description.slice(0, 160) : '',
            color: sanitizeColor(m.color, '#3B82F6'),
            categoryIds: Array.isArray(m.categoryIds)
              ? m.categoryIds.filter((id): id is string => typeof id === 'string' && validCatIds.has(id))
              : [],
            priorityIds: Array.isArray(m.priorityIds)
              ? m.priorityIds.filter((id): id is string => typeof id === 'string' && validPriIds.has(id))
              : [],
            maxDurationMinutes:
              typeof m.maxDurationMinutes === 'number' && Number.isFinite(m.maxDurationMinutes) && m.maxDurationMinutes > 0
                ? Math.round(m.maxDurationMinutes)
                : null,
            onlyActiveDay: Boolean(m.onlyActiveDay),
          }))
      : createDefaultFocusModes();

  const rawStatusLabels =
    obj.statusLabels && typeof obj.statusLabels === 'object'
      ? (obj.statusLabels as Record<string, unknown>)
      : {};

  const statusLabels: Record<TaskStatus, string> = {
    'To Do': typeof rawStatusLabels['To Do'] === 'string' && rawStatusLabels['To Do'].trim() ? rawStatusLabels['To Do'].trim().slice(0, 24) : 'To Do',
    'In Progress':
      typeof rawStatusLabels['In Progress'] === 'string' && rawStatusLabels['In Progress'].trim()
        ? rawStatusLabels['In Progress'].trim().slice(0, 24)
        : 'In Progress',
    'Done': typeof rawStatusLabels['Done'] === 'string' && rawStatusLabels['Done'].trim() ? rawStatusLabels['Done'].trim().slice(0, 24) : 'Done',
    'Archived':
      typeof rawStatusLabels['Archived'] === 'string' && rawStatusLabels['Archived'].trim()
        ? rawStatusLabels['Archived'].trim().slice(0, 24)
        : 'Archived',
  };

  const activeDayId =
    typeof obj.activeDayId === 'string' && validDayIds.has(obj.activeDayId)
      ? obj.activeDayId
      : days[0]?.id ?? base.activeDayId;

  const activeFocusModeId =
    typeof obj.activeFocusModeId === 'string' && focusModes.some((m) => m.id === obj.activeFocusModeId)
      ? obj.activeFocusModeId
      : focusModes[0]?.id ?? 'mode_all';

  const validatedState: OpsState = {
    version: STATE_VERSION,
    activeDayId,
    activeFocusModeId,
    categories,
    priorities,
    statusLabels,
    days,
    tasks,
    focusModes,
    updatedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    state: validatedState,
    summary: {
      tasks: tasks.filter(isPopulatedTask).length,
      categories: categories.length,
      days: days.length,
    },
  };
}

export function loadStateFromStorage(): OpsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const res = parseAndValidateImportJson(raw);
    return res.ok ? res.state : createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveStateToStorage(state: OpsState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    const payload = JSON.stringify({ ...state, updatedAt: new Date().toISOString() });
    window.localStorage.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export function serializeStateToJson(state: OpsState): string {
  return JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
      application: 'Cadence Personal Operations',
    },
    null,
    2
  );
}

/**
 * RFC-4180 compliant CSV field escaping with formula-injection protection.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeTasksToCsv(state: OpsState): string {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const priMap = new Map(state.priorities.map((p) => [p.id, p.label]));
  const dayMap = new Map(state.days.map((d) => [d.id, d.label]));
  const blockLabelMap = new Map<string, string>();
  for (const day of state.days) {
    for (const blk of computeResolvedBlocks(day)) {
      blockLabelMap.set(blk.id, `${blk.resolvedStart}-${blk.resolvedEnd} ${blk.title}`);
    }
  }

  const headers = [
    'Task Title',
    'Category',
    'Priority',
    'Status',
    'Duration',
    'Duration (Minutes)',
    'Target Day',
    'Time Block',
    'Notes / Context',
    'Created At',
    'Completed At',
  ];

  const rows = state.tasks.filter(isPopulatedTask).map((t) => [
    escapeCsvCell(t.title.trim()),
    escapeCsvCell(catMap.get(t.categoryId) ?? 'Uncategorized'),
    escapeCsvCell(priMap.get(t.priorityId) ?? 'Unset'),
    escapeCsvCell(state.statusLabels[t.status] || t.status),
    escapeCsvCell(formatDuration(t.durationMinutes)),
    escapeCsvCell(t.durationMinutes),
    escapeCsvCell(t.targetDay === 'unscheduled' ? 'Unscheduled / Parking Lot' : dayMap.get(t.targetDay) ?? t.targetDay),
    escapeCsvCell(t.timeBlockId ? blockLabelMap.get(t.timeBlockId) ?? '' : ''),
    escapeCsvCell(t.notes),
    escapeCsvCell(t.createdAt),
    escapeCsvCell(t.completedAt ?? ''),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getTimestampSlug(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
