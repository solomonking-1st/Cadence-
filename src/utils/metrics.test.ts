import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './defaults';
import {
  appendTimeBlockToDay,
  calculateMetrics,
  computeResolvedBlocks,
  filterTasksByFocusMode,
  filterTasksForFocus,
  filterTasksForVault,
  formatDuration,
  reorderList,
  safeCapacityPercent,
  safePercent,
} from './metrics';
import {
  escapeCsvCell,
  parseAndValidateImportJson,
  serializeStateToJson,
  serializeTasksToCsv,
} from './storage';

test('clean initial state has 5 blank template slots and zero fake tasks', () => {
  const state = createInitialState(new Date('2026-12-04T10:00:00Z'));
  assert.equal(state.tasks.length, 5);
  assert.equal(
    state.tasks.every((t) => t.title === '' && t.isTemplateSlot === true),
    true
  );
  assert.equal(state.categories.length, 5);
  assert.equal(state.priorities.length, 3);
  assert.equal(state.days.length, 7);
});

test('safePercent and safeCapacityPercent never produce NaN or Infinity', () => {
  assert.equal(safePercent(0, 0), 0);
  assert.equal(safePercent(5, 0), 0);
  assert.equal(safePercent(-2, 10), 0);
  assert.equal(safePercent(15, 10), 100);
  assert.equal(safePercent(1, 3), 33);
  assert.equal(safePercent(NaN, 10), 0);
  assert.equal(safeCapacityPercent(0, 0), 0);
  assert.equal(safeCapacityPercent(60, 0), 100);
  assert.equal(safeCapacityPercent(120, 60), 200);
});

test('metrics engine computes 0% with no NaN on clean start and excludes blank templates', () => {
  const state = createInitialState(new Date('2026-12-04T10:00:00Z'));
  const m = calculateMetrics(state);
  assert.equal(m.totalActive, 0);
  assert.equal(m.blankTemplateCount, 5);
  assert.equal(m.overallCompletionPercent, 0);
  assert.equal(m.activeDayCompletionPercent, 0);
  assert.equal(Number.isNaN(m.overallCompletionPercent), false);
  assert.equal(Number.isNaN(m.activeDayLoadPercent), false);
  assert.equal(m.categoryMetrics.every((c) => c.completionPercent === 0 && c.total === 0), true);
});

test('metrics engine handles 0h rest days without division by zero', () => {
  const state = createInitialState(new Date('2026-12-06T10:00:00Z')); // Sunday (0h)
  assert.equal(state.activeDayId, 'sun');
  const m = calculateMetrics(state);
  assert.equal(m.isRestDay, true);
  assert.equal(m.activeDayTargetMinutes, 0);
  assert.equal(m.activeDayLoadPercent, 0);
  assert.equal(m.isOverAllocated, false);

  // Adding a task on a 0h rest day flags over-allocation cleanly without NaN
  state.tasks[0] = {
    ...state.tasks[0],
    title: 'Emergency patch',
    targetDay: 'sun',
    durationMinutes: 30,
    isTemplateSlot: false,
  };
  const m2 = calculateMetrics(state);
  assert.equal(m2.isOverAllocated, true);
  assert.equal(m2.activeDayLoadPercent, 100);
});

test('metrics engine supports dynamic uncapped weekly operating hours', () => {
  const state = createInitialState();
  state.days = state.days.map((d) => ({ ...d, targetHours: 14 })); // 98h week, zero hardcoded caps
  const m = calculateMetrics(state);
  assert.equal(m.weeklyTargetHours, 98);
});

test('metrics engine tracks completion percentages and category breakdowns accurately', () => {
  const state = createInitialState();
  state.activeDayId = 'mon';
  state.tasks[0] = {
    ...state.tasks[0],
    title: 'Ship API refactor',
    categoryId: 'cat_work',
    priorityId: 'pri_p1',
    status: 'Done',
    durationMinutes: 90,
    targetDay: 'mon',
    isTemplateSlot: false,
    completedAt: '2026-12-04T12:00:00Z',
  };
  state.tasks[1] = {
    ...state.tasks[1],
    title: 'Draft strategy deck',
    categoryId: 'cat_work',
    priorityId: 'pri_p2',
    status: 'In Progress',
    durationMinutes: 60,
    targetDay: 'mon',
    isTemplateSlot: false,
  };
  state.tasks[2] = {
    ...state.tasks[2],
    title: 'Build webhook workflow',
    categoryId: 'cat_ai',
    priorityId: 'pri_p1',
    status: 'To Do',
    durationMinutes: 120,
    targetDay: 'unscheduled',
    isTemplateSlot: false,
  };
  state.tasks[3] = {
    ...state.tasks[3],
    title: 'Old archived milestone',
    categoryId: 'cat_business',
    priorityId: 'pri_p3',
    status: 'Archived',
    durationMinutes: 30,
    targetDay: 'tue',
    isTemplateSlot: false,
  };

  const m = calculateMetrics(state);
  assert.equal(m.totalActive, 3); // excludes archived & blank slot 5
  assert.equal(m.archivedCount, 1);
  assert.equal(m.blankTemplateCount, 1);
  assert.equal(m.doneCount, 1);
  assert.equal(m.overallCompletionPercent, 33);
  assert.equal(m.activeDayTotal, 2);
  assert.equal(m.activeDayDone, 1);
  assert.equal(m.activeDayRemaining, 1);
  assert.equal(m.activeDayCompletionPercent, 50);
  assert.equal(m.unscheduledCount, 1);

  const workMetric = m.categoryMetrics.find((c) => c.categoryId === 'cat_work');
  assert.ok(workMetric);
  assert.equal(workMetric.total, 2);
  assert.equal(workMetric.done, 1);
  assert.equal(workMetric.completionPercent, 50);
  assert.equal(workMetric.allocatedMinutes, 150);
});

test('computeResolvedBlocks cascades sequential start and end times cleanly', () => {
  const resolved = computeResolvedBlocks({
    id: 'mon',
    label: 'Monday',
    shortLabel: 'Mon',
    targetHours: 8,
    startTime: '08:00',
    autoCascade: true,
    blocks: [
      { id: 'b1', title: 'Focus', type: 'focus', durationMinutes: 90, startTime: '08:00', categoryId: null, notes: '', completed: false },
      { id: 'b2', title: 'Buffer', type: 'buffer', durationMinutes: 15, startTime: '08:00', categoryId: null, notes: '', completed: false },
      { id: 'b3', title: 'Meal', type: 'rest', durationMinutes: 45, startTime: '08:00', categoryId: null, notes: '', completed: false },
    ],
  });
  assert.equal(resolved[0].resolvedStart, '08:00');
  assert.equal(resolved[0].resolvedEnd, '09:30');
  assert.equal(resolved[1].resolvedStart, '09:30');
  assert.equal(resolved[1].resolvedEnd, '09:45');
  assert.equal(resolved[2].resolvedStart, '09:45');
  assert.equal(resolved[2].resolvedEnd, '10:30');
});

test('appendTimeBlockToDay supports auto-flow and preserves sibling times on manual start', () => {
  const baseDay = {
    id: 'mon',
    label: 'Monday',
    shortLabel: 'Mon',
    targetHours: 8,
    startTime: '08:00',
    autoCascade: true,
    blocks: [
      { id: 'b1', title: 'Focus', type: 'focus' as const, durationMinutes: 90, startTime: '08:00', categoryId: null, notes: '', completed: false },
      { id: 'b2', title: 'Buffer', type: 'buffer' as const, durationMinutes: 15, startTime: '08:00', categoryId: null, notes: '', completed: false },
    ],
  };

  const autoDay = appendTimeBlockToDay(
    baseDay,
    { id: 'b3', title: 'Sprint', type: 'focus', durationMinutes: 60, categoryId: null, notes: '', completed: false },
    false
  );
  assert.equal(autoDay.autoCascade, true);
  assert.equal(autoDay.blocks[2].startTime, '09:45');

  const manualDay = appendTimeBlockToDay(
    baseDay,
    { id: 'b4', title: 'Late Review', type: 'custom', durationMinutes: 75, startTime: '16:00', categoryId: null, notes: '', completed: false },
    true
  );
  assert.equal(manualDay.autoCascade, false);
  // Prior cascaded block b2 kept its resolved 09:30 start time instead of jumping back to stale 08:00
  assert.equal(manualDay.blocks[0].startTime, '08:00');
  assert.equal(manualDay.blocks[1].startTime, '09:30');
  assert.equal(manualDay.blocks[2].startTime, '16:00');
  const resolvedManual = computeResolvedBlocks(manualDay);
  assert.equal(resolvedManual[2].resolvedStart, '16:00');
  assert.equal(resolvedManual[2].resolvedEnd, '17:15');
});

test('filters for Today Active Focus, Focus Modes, Vault, and list reorder', () => {
  const state = createInitialState();
  state.activeDayId = 'fri';
  state.tasks[0] = { ...state.tasks[0], title: 'Active P1', priorityId: 'pri_p1', categoryId: 'cat_work', status: 'To Do', durationMinutes: 30, targetDay: 'fri' };
  state.tasks[1] = { ...state.tasks[1], title: 'Completed today', priorityId: 'pri_p1', categoryId: 'cat_work', status: 'Done', durationMinutes: 60, targetDay: 'fri', completedAt: '2026-12-04T11:00:00Z' };
  state.tasks[2] = { ...state.tasks[2], title: 'Tomorrow task', priorityId: 'pri_p2', categoryId: 'cat_ai', status: 'In Progress', durationMinutes: 120, targetDay: 'sat' };

  const focus = filterTasksForFocus(state.tasks, 'fri');
  assert.deepEqual(focus.map((t) => t.title), ['Active P1']);

  const vault = filterTasksForVault(state.tasks);
  assert.deepEqual(vault.map((t) => t.title), ['Completed today']);

  const quickMode = state.focusModes.find((m) => m.id === 'mode_quick');
  const quickTasks = filterTasksByFocusMode(state.tasks, quickMode, 'fri', false);
  assert.deepEqual(quickTasks.map((t) => t.title), ['Active P1', 'Completed today']);

  const reordered = reorderList(['a', 'b', 'c'], 0, 2);
  assert.deepEqual(reordered, ['b', 'c', 'a']);
});

test('formatDuration produces concise human labels', () => {
  assert.equal(formatDuration(0), '0m');
  assert.equal(formatDuration(15), '15m');
  assert.equal(formatDuration(30), '30m');
  assert.equal(formatDuration(60), '1h');
  assert.equal(formatDuration(90), '1.5h');
  assert.equal(formatDuration(120), '2h');
  assert.equal(formatDuration(135), '2h 15m');
});

test('JSON backup round-trip preserves linked timeBlockId and rejects invalid imports', () => {
  const initial = createInitialState();
  const wedBlockId = initial.days.find((d) => d.id === 'wed')?.blocks[0]?.id ?? null;
  initial.tasks[0] = {
    ...initial.tasks[0],
    title: 'Record walkthrough, part "1"',
    categoryId: 'cat_content',
    priorityId: 'pri_p2',
    durationMinutes: 45,
    targetDay: 'wed',
    timeBlockId: wedBlockId,
    notes: 'Line 1\nLine 2',
  };

  const json = serializeStateToJson(initial);
  const parsed = parseAndValidateImportJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.summary.tasks, 1);
    assert.equal(parsed.state.tasks[0].title, 'Record walkthrough, part "1"');
    assert.equal(parsed.state.tasks[0].timeBlockId, wedBlockId);
  }

  const badJson = parseAndValidateImportJson('{not valid json');
  assert.equal(badJson.ok, false);

  const wrongShape = parseAndValidateImportJson('{"hello":"world"}');
  assert.equal(wrongShape.ok, false);

  const empty = parseAndValidateImportJson('');
  assert.equal(empty.ok, false);
});

test('CSV serialization escapes quotes, commas, newlines, and formula prefixes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Hello, "world"'), '"Hello, ""world"""');

  const state = createInitialState();
  state.tasks[0] = {
    ...state.tasks[0],
    title: 'Plan Q1, "alpha"',
    categoryId: 'cat_work',
    priorityId: 'pri_p1',
    durationMinutes: 90,
    targetDay: 'unscheduled',
    notes: 'Check metrics\nAlign team',
  };
  const csv = serializeTasksToCsv(state);
  assert.equal(csv.includes('"Plan Q1, ""alpha"""'), true);
  assert.equal(csv.includes('Unscheduled / Parking Lot'), true);
  assert.equal(csv.includes('1.5h'), true);
});
