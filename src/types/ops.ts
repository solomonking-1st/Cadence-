export type TaskStatus = 'To Do' | 'In Progress' | 'Done' | 'Archived';

export type DayId = string; // 'mon' | 'tue' | ... or custom day IDs

export type TargetDay = DayId | 'unscheduled';

export type TimeBlockType = 'focus' | 'buffer' | 'rest' | 'admin' | 'custom';

export type ViewMode = 'queue' | 'schedule' | 'focus' | 'vault' | 'configure';

export type ConfigTab = 'categories' | 'priorities' | 'focusModes' | 'schedule' | 'data';

export interface CustomTimeBlockDraft {
  title: string;
  type: TimeBlockType;
  durationMinutes: number;
  useManualStart: boolean;
  startTime: string; // "HH:MM"
}

export type TimeBlockSelection =
  | { mode: 'none' }
  | { mode: 'existing'; blockId: string }
  | { mode: 'preset'; presetId: string }
  | ({ mode: 'custom' } & CustomTimeBlockDraft);

export interface Category {
  id: string;
  name: string;
  color: string; // hex string e.g. #3B82F6
}

export interface Priority {
  id: string;
  label: string;
  shortCode: string; // e.g. P1, P2, P3
  color: string; // hex string
  order: number;
}

export interface TimeBlock {
  id: string;
  title: string;
  type: TimeBlockType;
  durationMinutes: number; // positive integer, e.g. 15, 30, 60, 90, 120
  startTime: string; // "HH:MM" 24-hour format
  categoryId: string | null;
  notes: string;
  completed: boolean;
}

export interface DaySchedule {
  id: DayId;
  label: string; // e.g. "Monday"
  shortLabel: string; // e.g. "Mon"
  targetHours: number; // 0 = rest day, up to 24 (no weekly caps)
  startTime: string; // default "08:00"
  autoCascade: boolean; // auto-compute sequential block start times
  blocks: TimeBlock[];
}

export interface TaskItem {
  id: string;
  title: string;
  categoryId: string; // '' when unset on a blank template
  priorityId: string; // '' when unset on a blank template
  status: TaskStatus;
  durationMinutes: number; // e.g. 30, 60, 90, 120, or custom
  targetDay: TargetDay;
  timeBlockId: string | null; // optional link to a TimeBlock on targetDay
  notes: string;
  isTemplateSlot?: boolean; // true for the 5 clean-start schema templates until filled
  createdAt: string;
  completedAt: string | null;
}

export interface FocusMode {
  id: string;
  name: string;
  description: string;
  color: string;
  categoryIds: string[]; // empty = allow all
  priorityIds: string[]; // empty = allow all
  maxDurationMinutes: number | null; // null = no limit
  onlyActiveDay: boolean;
}

export interface StatusStyle {
  status: TaskStatus;
  label: string;
  color: string;
}

export interface OpsState {
  version: number;
  activeDayId: DayId;
  activeFocusModeId: string;
  categories: Category[];
  priorities: Priority[];
  statusLabels: Record<TaskStatus, string>;
  days: DaySchedule[];
  tasks: TaskItem[];
  focusModes: FocusMode[];
  updatedAt: string;
}

export interface CategoryMetric {
  categoryId: string;
  name: string;
  color: string;
  total: number;
  done: number;
  inProgress: number;
  todo: number;
  completionPercent: number;
  allocatedMinutes: number;
  completedMinutes: number;
}

export interface OverallMetrics {
  totalActive: number; // non-blank, non-archived
  todoCount: number;
  inProgressCount: number;
  doneCount: number;
  archivedCount: number;
  unscheduledCount: number;
  blankTemplateCount: number;
  overallCompletionPercent: number; // 0..100, never NaN
  totalAllocatedMinutes: number;
  totalCompletedMinutes: number;
  activeDayTotal: number;
  activeDayDone: number;
  activeDayRemaining: number;
  activeDayCompletionPercent: number; // 0..100, never NaN
  activeDayTaskMinutes: number;
  activeDayBlockMinutes: number;
  activeDayFocusBlockMinutes: number;
  activeDayBufferMinutes: number;
  activeDayRestMinutes: number;
  activeDayTargetMinutes: number;
  activeDayLoadPercent: number; // 0..999, 0 when targetMinutes is 0 and load is 0, capped indicator handled cleanly
  isOverAllocated: boolean;
  isRestDay: boolean;
  weeklyTargetHours: number;
  weeklyBlockHours: number;
  categoryMetrics: CategoryMetric[];
}
