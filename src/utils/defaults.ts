import type {
  Category,
  DayId,
  DaySchedule,
  FocusMode,
  OpsState,
  Priority,
  TaskItem,
  TaskStatus,
  TimeBlock,
  TimeBlockType,
} from '../types/ops';

export const STATE_VERSION = 1;
export const STORAGE_KEY = 'cadence_personal_ops_v1';

export const DURATION_PRESETS = [
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '1.5h', minutes: 90 },
  { label: '2h', minutes: 120 },
] as const;

export const TASK_STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Done', 'Archived'];

export const STATUS_COLORS: Record<TaskStatus, string> = {
  'To Do': '#94A3B8',
  'In Progress': '#3B82F6',
  'Done': '#10B981',
  'Archived': '#64748B',
};

export const BLOCK_TYPE_META: Record<
  TimeBlockType,
  { label: string; color: string; defaultMinutes: number; defaultTitle: string }
> = {
  focus: {
    label: 'Focus Block',
    color: '#3B82F6',
    defaultMinutes: 90,
    defaultTitle: 'Deep Focus Block',
  },
  buffer: {
    label: 'Micro-Buffer',
    color: '#64748B',
    defaultMinutes: 15,
    defaultTitle: '15m Transition Buffer',
  },
  rest: {
    label: 'Rest / Meal',
    color: '#10B981',
    defaultMinutes: 45,
    defaultTitle: 'Meal & Recovery Break',
  },
  admin: {
    label: 'Admin / Ops',
    color: '#F59E0B',
    defaultMinutes: 45,
    defaultTitle: 'Admin & Communications',
  },
  custom: {
    label: 'Custom',
    color: '#8B5CF6',
    defaultMinutes: 60,
    defaultTitle: 'Custom Time Block',
  },
};

export interface TimeBlockPreset {
  id: string;
  label: string;
  title: string;
  type: TimeBlockType;
  durationMinutes: number;
}

export const TIME_BLOCK_PRESETS: TimeBlockPreset[] = [
  {
    id: 'preset_focus_60',
    label: 'Focus Sprint · 1h',
    title: 'Focus Sprint',
    type: 'focus',
    durationMinutes: 60,
  },
  {
    id: 'preset_focus_90',
    label: 'Deep Focus · 1.5h',
    title: 'Deep Focus Block',
    type: 'focus',
    durationMinutes: 90,
  },
  {
    id: 'preset_focus_120',
    label: 'Power Block · 2h',
    title: 'Power Focus Block',
    type: 'focus',
    durationMinutes: 120,
  },
  {
    id: 'preset_admin_30',
    label: 'Admin / Ops · 30m',
    title: 'Admin & Ops Block',
    type: 'admin',
    durationMinutes: 30,
  },
  {
    id: 'preset_buffer_15',
    label: 'Micro-Buffer · 15m',
    title: 'Transition Buffer',
    type: 'buffer',
    durationMinutes: 15,
  },
  {
    id: 'preset_rest_45',
    label: 'Rest / Meal · 45m',
    title: 'Meal & Recovery Break',
    type: 'rest',
    durationMinutes: 45,
  },
];

export const COLOR_SWATCHES = [
  '#3B82F6', // Cobalt
  '#0EA5E9', // Sky
  '#14B8A6', // Teal
  '#10B981', // Emerald
  '#84CC16', // Lime
  '#F59E0B', // Amber
  '#F97316', // Orange
  '#EF4444', // Crimson
  '#F43F5E', // Rose
  '#EC4899', // Pink
  '#8B5CF6', // Violet
  '#6366F1', // Indigo
  '#64748B', // Slate
];

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getTodayDayId(date: Date = new Date()): DayId {
  const map: DayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[date.getDay()] ?? 'mon';
}

export function createDefaultCategories(): Category[] {
  return [
    { id: 'cat_work', name: 'Work', color: '#3B82F6' },
    { id: 'cat_creative', name: 'Creative Strategy Course', color: '#8B5CF6' },
    { id: 'cat_ai', name: 'AI & Automation', color: '#14B8A6' },
    { id: 'cat_business', name: 'Business', color: '#F59E0B' },
    { id: 'cat_content', name: 'Content Creation', color: '#F43F5E' },
  ];
}

export function createDefaultPriorities(): Priority[] {
  return [
    { id: 'pri_p1', label: 'P1 - Must Do', shortCode: 'P1', color: '#EF4444', order: 0 },
    { id: 'pri_p2', label: 'P2 - Important', shortCode: 'P2', color: '#F59E0B', order: 1 },
    { id: 'pri_p3', label: 'P3 - Low / Someday', shortCode: 'P3', color: '#64748B', order: 2 },
  ];
}

export function createStandardDayBlocks(dayPrefix: string, targetHours: number): TimeBlock[] {
  if (targetHours <= 0) {
    return [
      {
        id: `blk_${dayPrefix}_rest`,
        title: 'Unstructured Recovery & Rest',
        type: 'rest',
        durationMinutes: 60,
        startTime: '10:00',
        categoryId: null,
        notes: 'Protected recovery day — adjust or add blocks anytime.',
        completed: false,
      },
    ];
  }

  if (targetHours <= 4) {
    return [
      {
        id: `blk_${dayPrefix}_1`,
        title: 'Morning Focus Block',
        type: 'focus',
        durationMinutes: 90,
        startTime: '09:00',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_2`,
        title: 'Transition Buffer',
        type: 'buffer',
        durationMinutes: 15,
        startTime: '10:30',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_3`,
        title: 'Secondary Execution Block',
        type: 'focus',
        durationMinutes: 90,
        startTime: '10:45',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_4`,
        title: 'Wrap-up & Review',
        type: 'admin',
        durationMinutes: 30,
        startTime: '12:15',
        categoryId: null,
        notes: '',
        completed: false,
      },
    ];
  }

  if (targetHours <= 6) {
    return [
      {
        id: `blk_${dayPrefix}_1`,
        title: 'Primary Focus Block',
        type: 'focus',
        durationMinutes: 90,
        startTime: '08:30',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_2`,
        title: 'Morning Buffer',
        type: 'buffer',
        durationMinutes: 15,
        startTime: '10:00',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_3`,
        title: 'Execution Block II',
        type: 'focus',
        durationMinutes: 90,
        startTime: '10:15',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_4`,
        title: 'Meal & Reset Break',
        type: 'rest',
        durationMinutes: 45,
        startTime: '11:45',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_5`,
        title: 'Afternoon Focus Block',
        type: 'focus',
        durationMinutes: 120,
        startTime: '12:30',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_6`,
        title: 'Afternoon Buffer',
        type: 'buffer',
        durationMinutes: 15,
        startTime: '14:30',
        categoryId: null,
        notes: '',
        completed: false,
      },
      {
        id: `blk_${dayPrefix}_7`,
        title: 'Admin & Shutdown',
        type: 'admin',
        durationMinutes: 30,
        startTime: '14:45',
        categoryId: null,
        notes: '',
        completed: false,
      },
    ];
  }

  return [
    {
      id: `blk_${dayPrefix}_1`,
      title: 'Primary Focus Block',
      type: 'focus',
      durationMinutes: 120,
      startTime: '08:30',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_2`,
      title: 'Morning Buffer',
      type: 'buffer',
      durationMinutes: 15,
      startTime: '10:30',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_3`,
      title: 'Execution Block II',
      type: 'focus',
      durationMinutes: 90,
      startTime: '10:45',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_4`,
      title: 'Meal & Reset Break',
      type: 'rest',
      durationMinutes: 60,
      startTime: '12:15',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_5`,
      title: 'Afternoon Focus Block',
      type: 'focus',
      durationMinutes: 120,
      startTime: '13:15',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_6`,
      title: 'Afternoon Buffer',
      type: 'buffer',
      durationMinutes: 15,
      startTime: '15:15',
      categoryId: null,
      notes: '',
      completed: false,
    },
    {
      id: `blk_${dayPrefix}_7`,
      title: 'Admin & Shutdown',
      type: 'admin',
      durationMinutes: 45,
      startTime: '15:30',
      categoryId: null,
      notes: '',
      completed: false,
    },
  ];
}

export function createDefaultDays(): DaySchedule[] {
  const specs: Array<{ id: DayId; label: string; shortLabel: string; targetHours: number; startTime: string }> = [
    { id: 'mon', label: 'Monday', shortLabel: 'Mon', targetHours: 8, startTime: '08:30' },
    { id: 'tue', label: 'Tuesday', shortLabel: 'Tue', targetHours: 8, startTime: '08:30' },
    { id: 'wed', label: 'Wednesday', shortLabel: 'Wed', targetHours: 8, startTime: '08:30' },
    { id: 'thu', label: 'Thursday', shortLabel: 'Thu', targetHours: 8, startTime: '08:30' },
    { id: 'fri', label: 'Friday', shortLabel: 'Fri', targetHours: 6, startTime: '08:30' },
    { id: 'sat', label: 'Saturday', shortLabel: 'Sat', targetHours: 4, startTime: '09:00' },
    { id: 'sun', label: 'Sunday', shortLabel: 'Sun', targetHours: 0, startTime: '10:00' },
  ];

  return specs.map((spec) => ({
    ...spec,
    autoCascade: true,
    blocks: createStandardDayBlocks(spec.id, spec.targetHours),
  }));
}

export function createBlankTaskTemplate(index: number, defaultDay: DayId | 'unscheduled' = 'unscheduled'): TaskItem {
  return {
    id: `tpl_${index}_${generateId('slot')}`,
    title: '',
    categoryId: '',
    priorityId: '',
    status: 'To Do',
    durationMinutes: 60,
    targetDay: defaultDay,
    timeBlockId: null,
    notes: '',
    isTemplateSlot: true,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
}

export function createFiveBlankTemplates(): TaskItem[] {
  return [1, 2, 3, 4, 5].map((idx) => ({
    id: `template_slot_${idx}`,
    title: '',
    categoryId: '',
    priorityId: '',
    status: 'To Do',
    durationMinutes: 60,
    targetDay: 'unscheduled',
    timeBlockId: null,
    notes: '',
    isTemplateSlot: true,
    createdAt: new Date().toISOString(),
    completedAt: null,
  }));
}

export function createDefaultFocusModes(): FocusMode[] {
  return [
    {
      id: 'mode_all',
      name: 'All Operations',
      description: 'Show every category, priority, and task duration.',
      color: '#3B82F6',
      categoryIds: [],
      priorityIds: [],
      maxDurationMinutes: null,
      onlyActiveDay: false,
    },
    {
      id: 'mode_critical',
      name: 'Critical Path',
      description: 'Isolate P1 must-do deliverables requiring immediate execution.',
      color: '#EF4444',
      categoryIds: [],
      priorityIds: ['pri_p1'],
      maxDurationMinutes: null,
      onlyActiveDay: false,
    },
    {
      id: 'mode_quick',
      name: 'Quick Wins',
      description: 'Tasks 60 minutes or shorter for rapid momentum.',
      color: '#10B981',
      categoryIds: [],
      priorityIds: [],
      maxDurationMinutes: 60,
      onlyActiveDay: false,
    },
  ];
}

export function createInitialState(referenceDate: Date = new Date()): OpsState {
  return {
    version: STATE_VERSION,
    activeDayId: getTodayDayId(referenceDate),
    activeFocusModeId: 'mode_all',
    categories: createDefaultCategories(),
    priorities: createDefaultPriorities(),
    statusLabels: {
      'To Do': 'To Do',
      'In Progress': 'In Progress',
      'Done': 'Done',
      'Archived': 'Archived',
    },
    days: createDefaultDays(),
    // Clean start: strictly 5 blank schema templates, zero fake pre-filled tasks
    tasks: createFiveBlankTemplates(),
    focusModes: createDefaultFocusModes(),
    updatedAt: referenceDate.toISOString(),
  };
}
