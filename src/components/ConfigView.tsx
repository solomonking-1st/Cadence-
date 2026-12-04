import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Category,
  ConfigTab,
  DaySchedule,
  FocusMode,
  OpsState,
  Priority,
  TaskStatus,
} from '../types/ops';
import { COLOR_SWATCHES, generateId, TASK_STATUSES } from '../utils/defaults';
import { formatHours, isPopulatedTask, reorderList } from '../utils/metrics';

interface ConfigViewProps {
  activeTab: ConfigTab;
  onSelectTab: (tab: ConfigTab) => void;
  state: OpsState;
  onUpdateCategories: (next: Category[]) => void;
  onDeleteCategory: (catId: string) => void;
  onUpdatePriorities: (next: Priority[]) => void;
  onDeletePriority: (priId: string) => void;
  onUpdateFocusModes: (next: FocusMode[]) => void;
  onUpdateDays: (next: DaySchedule[]) => void;
  onUpdateStatusLabels: (next: Record<TaskStatus, string>) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJsonText: (raw: string) => { ok: boolean; message: string };
  onTriggerImportFile: () => void;
  onResetWorkspace: () => void;
}

export function ConfigView({
  activeTab,
  onSelectTab,
  state,
  onUpdateCategories,
  onDeleteCategory,
  onUpdatePriorities,
  onDeletePriority,
  onUpdateFocusModes,
  onUpdateDays,
  onUpdateStatusLabels,
  onExportJson,
  onExportCsv,
  onImportJsonText,
  onTriggerImportFile,
  onResetWorkspace,
}: ConfigViewProps) {
  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[3]);
  const [catError, setCatError] = useState('');

  // New Priority form
  const [newPriLabel, setNewPriLabel] = useState('');
  const [newPriCode, setNewPriCode] = useState('');
  const [newPriColor, setNewPriColor] = useState(COLOR_SWATCHES[6]);
  const [priError, setPriError] = useState('');

  // New Focus Mode form
  const [newModeName, setNewModeName] = useState('');
  const [newModeDesc, setNewModeDesc] = useState('');
  const [newModeColor, setNewModeColor] = useState(COLOR_SWATCHES[2]);
  const [newModeCats, setNewModeCats] = useState<string[]>([]);
  const [newModePris, setNewModePris] = useState<string[]>([]);
  const [newModeMaxMins, setNewModeMaxMins] = useState('');
  const [newModeActiveDay, setNewModeActiveDay] = useState(false);

  // Paste JSON import
  const [pasteJson, setPasteJson] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const populatedTasks = state.tasks.filter(isPopulatedTask);
  const weeklyHours =
    Math.round(state.days.reduce((acc, d) => acc + Math.max(0, d.targetHours || 0), 0) * 100) / 100;
  const sortedPriorities = [...state.priorities].sort((a, b) => a.order - b.order);

  const handleAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setCatError('Enter a category name.');
      return;
    }
    if (state.categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setCatError('A category with that name already exists.');
      return;
    }
    onUpdateCategories([
      ...state.categories,
      { id: generateId('cat'), name: trimmed, color: newCatColor },
    ]);
    setNewCatName('');
    setCatError('');
  };

  const handleAddPriority = () => {
    const trimmed = newPriLabel.trim();
    if (!trimmed) {
      setPriError('Enter a priority label.');
      return;
    }
    const nextIdx = state.priorities.length;
    const code = newPriCode.trim() || `P${nextIdx + 1}`;
    onUpdatePriorities([
      ...state.priorities,
      {
        id: generateId('pri'),
        label: trimmed,
        shortCode: code.slice(0, 8),
        color: newPriColor,
        order: nextIdx,
      },
    ]);
    setNewPriLabel('');
    setNewPriCode('');
    setPriError('');
  };

  const handleMovePriority = (index: number, toIndex: number) => {
    const reordered = reorderList(sortedPriorities, index, toIndex).map((p, idx) => ({
      ...p,
      order: idx,
    }));
    onUpdatePriorities(reordered);
  };

  const handleAddFocusMode = () => {
    const trimmed = newModeName.trim();
    if (!trimmed) return;
    const maxMins = newModeMaxMins.trim() ? Number(newModeMaxMins) : null;
    const next: FocusMode = {
      id: generateId('mode'),
      name: trimmed,
      description: newModeDesc.trim() || 'Custom execution filter',
      color: newModeColor,
      categoryIds: newModeCats,
      priorityIds: newModePris,
      maxDurationMinutes:
        maxMins !== null && Number.isFinite(maxMins) && maxMins > 0 ? Math.round(maxMins) : null,
      onlyActiveDay: newModeActiveDay,
    };
    onUpdateFocusModes([...state.focusModes, next]);
    setNewModeName('');
    setNewModeDesc('');
    setNewModeCats([]);
    setNewModePris([]);
    setNewModeMaxMins('');
    setNewModeActiveDay(false);
  };

  const toggleId = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const sections: Array<{ id: ConfigTab; label: string; meta: string }> = [
    { id: 'categories', label: 'Categories', meta: `${state.categories.length} active` },
    { id: 'priorities', label: 'Priorities & Status', meta: `${sortedPriorities.length} tiers` },
    { id: 'focusModes', label: 'Focus Modes', meta: `${state.focusModes.length} presets` },
    { id: 'schedule', label: 'Schedule Rules', meta: `${formatHours(weeklyHours)} / week` },
    { id: 'data', label: 'Data & Backup', meta: 'JSON & CSV' },
  ];

  return (
    <section
      aria-label="Workspace configuration"
      className="overflow-hidden rounded-xl border border-[#2B3142] bg-[#1E222D]"
    >
      {/* Header */}
      <div className="border-b border-[#2B3142] px-6 py-5">
        <h1 className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6]">
          Workspace Configuration
        </h1>
        <p className="mt-0.5 text-xs text-[#9CA3AF]">
          Every category, priority tier, focus mode, daily target, and status label is customizable and saved automatically.
        </p>
      </div>

      {/* 2-Column Settings Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Sub-navigation Rail */}
        <div
          role="tablist"
          aria-label="Configuration sections"
          className="flex gap-1 overflow-x-auto border-b border-[#2B3142] bg-[#161922]/70 p-3 lg:flex-col lg:border-r lg:border-b-0"
        >
          {sections.map((sec) => {
            const active = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelectTab(sec.id);
                  setImportFeedback(null);
                  setConfirmReset(false);
                  setCatError('');
                  setPriError('');
                }}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#252A38] text-[#F3F4F6] ring-1 ring-[#3A4259]'
                    : 'text-[#9CA3AF] hover:bg-[#1E222D] hover:text-[#F3F4F6]'
                }`}
              >
                <span className="text-xs font-medium">{sec.label}</span>
                <span className="hidden font-mono text-[11px] tabular-nums text-[#7B8499] lg:inline">
                  {sec.meta}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Configuration Pane */}
        <div className="p-6">
          {/* CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="max-w-3xl space-y-6">
              <div className="space-y-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                    Active Categories ({state.categories.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9CA3AF]">
                    Click any name or color swatch to update it across your queue, schedule, and analytics.
                  </p>
                </div>
                <div className="divide-y divide-[#2B3142] rounded-lg border border-[#2B3142] bg-[#161922]">
                  {state.categories.map((cat) => {
                    const usage = populatedTasks.filter((t) => t.categoryId === cat.id).length;
                    return (
                      <div key={cat.id} className="flex items-center gap-3 px-4 py-3">
                        <input
                          type="color"
                          value={cat.color}
                          aria-label={`Color for ${cat.name}`}
                          onChange={(e) =>
                            onUpdateCategories(
                              state.categories.map((c) =>
                                c.id === cat.id ? { ...c, color: e.target.value } : c
                              )
                            )
                          }
                          className="h-6 w-6 shrink-0 cursor-pointer rounded border border-[#2B3142] bg-transparent p-0.5"
                        />
                        <input
                          type="text"
                          value={cat.name}
                          aria-label={`Rename category ${cat.name}`}
                          onChange={(e) =>
                            onUpdateCategories(
                              state.categories.map((c) =>
                                c.id === cat.id ? { ...c, name: e.target.value } : c
                              )
                            )
                          }
                          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-1 text-sm text-[#F3F4F6] hover:border-[#2B3142] focus:border-[#3B82F6] focus:bg-[#1E222D] focus:outline-none"
                        />
                        <span className="font-mono text-[11px] tabular-nums text-[#7B8499] shrink-0">
                          {usage} {usage === 1 ? 'task' : 'tasks'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat.id)}
                          aria-label={`Delete category '${cat.name}'`}
                          className="rounded p-1.5 text-[#7B8499] transition-colors hover:bg-[#EF4444]/15 hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#2B3142] pt-5">
                <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">Add Category</h2>
                {catError && (
                  <p role="alert" className="text-xs text-[#FCA5A5]">
                    {catError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={newCatColor}
                    onChange={(e) => setNewCatColor(e.target.value)}
                    aria-label="New category color"
                    className="h-9 w-9 cursor-pointer rounded-lg border border-[#2B3142] bg-[#161922] p-1"
                  />
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => {
                      setNewCatName(e.target.value);
                      if (catError) setCatError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                    placeholder="e.g. Health & Training, Product Research"
                    aria-label="New category name"
                    className="min-w-[200px] flex-1 rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add category</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewCatColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-5 w-5 rounded border transition-transform cursor-pointer ${
                        newCatColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-white'
                          : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PRIORITIES & STATUS */}
          {activeTab === 'priorities' && (
            <div className="max-w-3xl space-y-6">
              <div className="space-y-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                    Priority Tiers ({sortedPriorities.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9CA3AF]">
                    Higher tiers appear first in Today&apos;s Active Focus and Execution Queue.
                  </p>
                </div>
                <div className="divide-y divide-[#2B3142] rounded-lg border border-[#2B3142] bg-[#161922]">
                  {sortedPriorities.map((pri, idx) => (
                    <div key={pri.id} className="flex items-center gap-2.5 px-4 py-3">
                      <input
                        type="color"
                        value={pri.color}
                        aria-label={`Color for ${pri.label}`}
                        onChange={(e) =>
                          onUpdatePriorities(
                            state.priorities.map((p) =>
                              p.id === pri.id ? { ...p, color: e.target.value } : p
                            )
                          )
                        }
                        className="h-6 w-6 shrink-0 cursor-pointer rounded border border-[#2B3142] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        value={pri.shortCode}
                        aria-label={`Short code for ${pri.label}`}
                        onChange={(e) =>
                          onUpdatePriorities(
                            state.priorities.map((p) =>
                              p.id === pri.id ? { ...p, shortCode: e.target.value.slice(0, 8) } : p
                            )
                          )
                        }
                        className="w-16 rounded border border-[#2B3142] bg-[#1E222D] px-2 py-1 font-mono text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={pri.label}
                        aria-label={`Label for ${pri.label}`}
                        onChange={(e) =>
                          onUpdatePriorities(
                            state.priorities.map((p) =>
                              p.id === pri.id ? { ...p, label: e.target.value } : p
                            )
                          )
                        }
                        className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-1 text-sm text-[#F3F4F6] hover:border-[#2B3142] focus:border-[#3B82F6] focus:bg-[#1E222D] focus:outline-none"
                      />
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePriority(idx, idx - 1)}
                          aria-label={`Move priority '${pri.label}' up`}
                          className="rounded p-1 text-[#7B8499] hover:text-[#F3F4F6] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedPriorities.length - 1}
                          onClick={() => handleMovePriority(idx, idx + 1)}
                          aria-label={`Move priority '${pri.label}' down`}
                          className="rounded p-1 text-[#7B8499] hover:text-[#F3F4F6] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePriority(pri.id)}
                          aria-label={`Delete priority '${pri.label}'`}
                          className="rounded p-1.5 text-[#7B8499] hover:bg-[#EF4444]/15 hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#2B3142] pt-5">
                <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                  Add Priority Tier
                </h2>
                {priError && (
                  <p role="alert" className="text-xs text-[#FCA5A5]">
                    {priError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={newPriColor}
                    onChange={(e) => setNewPriColor(e.target.value)}
                    aria-label="New priority color"
                    className="h-9 w-9 cursor-pointer rounded-lg border border-[#2B3142] bg-[#161922] p-1"
                  />
                  <input
                    type="text"
                    value={newPriCode}
                    onChange={(e) => setNewPriCode(e.target.value)}
                    placeholder={`P${state.priorities.length + 1}`}
                    aria-label="New priority short code"
                    className="w-16 rounded-lg border border-[#2B3142] bg-[#161922] px-2.5 py-2 font-mono text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newPriLabel}
                    onChange={(e) => {
                      setNewPriLabel(e.target.value);
                      if (priError) setPriError('');
                    }}
                    placeholder="e.g. P0 - Immediate Blocker"
                    aria-label="New priority label"
                    className="min-w-[180px] flex-1 rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPriority}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Editable Status Display Labels */}
              <div className="space-y-3 border-t border-[#2B3142] pt-5">
                <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                  Status Lifecycle Labels
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {TASK_STATUSES.map((status) => (
                    <label key={status} className="space-y-1">
                      <span className="text-[11px] text-[#7B8499]">{status}</span>
                      <input
                        type="text"
                        value={state.statusLabels[status] ?? status}
                        onChange={(e) =>
                          onUpdateStatusLabels({
                            ...state.statusLabels,
                            [status]: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FOCUS MODES */}
          {activeTab === 'focusModes' && (
            <div className="max-w-3xl space-y-6">
              <div className="space-y-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                    Focus Modes ({state.focusModes.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9CA3AF]">
                    Reusable filter lenses shown directly above your Master Execution Queue.
                  </p>
                </div>
                <div className="divide-y divide-[#2B3142] rounded-lg border border-[#2B3142] bg-[#161922]">
                  {state.focusModes.map((mode) => (
                    <div key={mode.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-[2px]"
                            style={{ backgroundColor: mode.color }}
                          />
                          <span className="text-sm font-medium text-[#F3F4F6]">{mode.name}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#9CA3AF]">{mode.description}</p>
                        <p className="mt-1 text-[11px] text-[#7B8499]">
                          {mode.categoryIds.length > 0
                            ? `${mode.categoryIds.length} categories`
                            : 'All categories'}
                          {' · '}
                          {mode.priorityIds.length > 0
                            ? `${mode.priorityIds.length} priorities`
                            : 'All priorities'}
                          {mode.maxDurationMinutes ? ` · ≤ ${mode.maxDurationMinutes}m` : ''}
                          {mode.onlyActiveDay ? ' · Active day only' : ''}
                        </p>
                      </div>
                      {mode.id !== 'mode_all' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateFocusModes(state.focusModes.filter((m) => m.id !== mode.id))
                          }
                          aria-label={`Delete focus mode '${mode.name}'`}
                          className="rounded p-1.5 text-[#7B8499] hover:bg-[#EF4444]/15 hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#2B3142] pt-5">
                <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                  Create Custom Focus Mode
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newModeColor}
                      onChange={(e) => setNewModeColor(e.target.value)}
                      aria-label="Focus mode color"
                      className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-[#2B3142] bg-[#161922] p-1"
                    />
                    <input
                      type="text"
                      value={newModeName}
                      onChange={(e) => setNewModeName(e.target.value)}
                      placeholder="Mode name (e.g. Maker Sprint)"
                      className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={newModeDesc}
                    onChange={(e) => setNewModeDesc(e.target.value)}
                    placeholder="Short description"
                    className="w-full rounded-lg border border-[#2B3142] bg-[#161922] px-3 py-2 text-xs text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#9CA3AF]">
                    Filter categories (leave empty for all)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {state.categories.map((cat) => {
                      const active = newModeCats.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setNewModeCats((prev) => toggleId(prev, cat.id))}
                          className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                              : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#9CA3AF]">
                    Filter priorities (leave empty for all)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {sortedPriorities.map((pri) => {
                      const active = newModePris.includes(pri.id);
                      return (
                        <button
                          key={pri.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setNewModePris((prev) => toggleId(prev, pri.id))}
                          className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F3F4F6]'
                              : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:text-[#F3F4F6]'
                          }`}
                        >
                          {pri.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                      <span>Max duration (m):</span>
                      <input
                        type="number"
                        min={5}
                        max={720}
                        value={newModeMaxMins}
                        onChange={(e) => setNewModeMaxMins(e.target.value)}
                        placeholder="Any"
                        className="w-20 rounded border border-[#2B3142] bg-[#161922] px-2 py-1 font-mono text-xs text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#9CA3AF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newModeActiveDay}
                        onChange={(e) => setNewModeActiveDay(e.target.checked)}
                        className="rounded border-[#3A4259] bg-[#161922]"
                      />
                      <span>Selected day only</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={!newModeName.trim()}
                    onClick={handleAddFocusMode}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save mode</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SCHEDULE RULES */}
          {activeTab === 'schedule' && (
            <div className="max-w-3xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
                    Weekly Operating Hours Matrix
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
                    Total configured capacity: {formatHours(weeklyHours)} / week (0h = rest day, no hard cap)
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDays(
                        state.days.map((d) => ({
                          ...d,
                          targetHours: d.id === 'sat' || d.id === 'sun' ? 0 : 8,
                        }))
                      )
                    }
                    className="rounded-md border border-[#2B3142] bg-[#161922] px-3 py-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
                  >
                    5×8h
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDays(
                        state.days.map((d) => ({
                          ...d,
                          targetHours: d.id === 'fri' || d.id === 'sat' || d.id === 'sun' ? 0 : 10,
                        }))
                      )
                    }
                    className="rounded-md border border-[#2B3142] bg-[#161922] px-3 py-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
                  >
                    4×10h
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDays(state.days.map((d) => ({ ...d, targetHours: 0 })))
                    }
                    className="rounded-md border border-[#2B3142] bg-[#161922] px-3 py-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
                  >
                    All rest
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#2B3142] rounded-lg border border-[#2B3142] bg-[#161922]">
                {state.days.map((day) => (
                  <div
                    key={day.id}
                    className="grid grid-cols-[1fr_92px_112px_84px] items-center gap-3 px-4 py-3"
                  >
                    <input
                      type="text"
                      value={day.label}
                      aria-label={`Day label for ${day.label}`}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateDays(
                          state.days.map((d) =>
                            d.id === day.id
                              ? { ...d, label: val, shortLabel: val.trim().slice(0, 3) || d.shortLabel }
                              : d
                          )
                        );
                      }}
                      className="min-w-0 rounded border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-[#F3F4F6] hover:border-[#2B3142] focus:border-[#3B82F6] focus:bg-[#1E222D] focus:outline-none"
                    />
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        min={0}
                        max={24}
                        step={0.5}
                        value={day.targetHours}
                        aria-label={`Target hours for ${day.label}`}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val)) return;
                          const clamped = Math.min(24, Math.max(0, Math.round(val * 4) / 4));
                          onUpdateDays(
                            state.days.map((d) =>
                              d.id === day.id ? { ...d, targetHours: clamped } : d
                            )
                          );
                        }}
                        className="w-full rounded border border-[#2B3142] bg-[#1E222D] py-1.5 pr-6 pl-2.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-2 font-mono text-[11px] text-[#7B8499]">
                        h
                      </span>
                    </div>
                    <input
                      type="time"
                      value={day.startTime}
                      aria-label={`Start time for ${day.label}`}
                      onChange={(e) =>
                        onUpdateDays(
                          state.days.map((d) =>
                            d.id === day.id ? { ...d, startTime: e.target.value || '08:30' } : d
                          )
                        )
                      }
                      className="w-full rounded border border-[#2B3142] bg-[#1E222D] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F3F4F6] focus:border-[#3B82F6] focus:outline-none"
                    />
                    <span
                      className={`text-right text-xs tabular-nums ${
                        day.targetHours <= 0 ? 'text-[#10B981]' : 'text-[#7B8499]'
                      }`}
                    >
                      {day.targetHours <= 0 ? 'Rest day' : `${day.blocks.length} blocks`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* DATA & BACKUP */}
          {activeTab === 'data' && (
            <div className="max-w-3xl space-y-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex flex-col items-start gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] p-4 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] cursor-pointer"
                >
                  <Download className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#F3F4F6]">Export JSON</span>
                  <span className="text-[11px] text-[#7B8499]">Full workspace backup</span>
                </button>

                <button
                  type="button"
                  onClick={onTriggerImportFile}
                  className="flex flex-col items-start gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] p-4 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] cursor-pointer"
                >
                  <Upload className="h-4 w-4 text-[#14B8A6]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#F3F4F6]">Import JSON File</span>
                  <span className="text-[11px] text-[#7B8499]">Restore or transfer device</span>
                </button>

                <button
                  type="button"
                  onClick={onExportCsv}
                  className="flex flex-col items-start gap-1.5 rounded-lg border border-[#2B3142] bg-[#161922] p-4 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-[#252A38] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#F3F4F6]">Export CSV</span>
                  <span className="text-[11px] text-[#7B8499]">Spreadsheet task report</span>
                </button>
              </div>

              <div className="space-y-2.5 border-t border-[#2B3142] pt-5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#F3F4F6]">
                    Paste JSON Backup (optional)
                  </span>
                  <textarea
                    rows={5}
                    value={pasteJson}
                    onChange={(e) => {
                      setPasteJson(e.target.value);
                      if (importFeedback) setImportFeedback(null);
                    }}
                    placeholder='Paste exported JSON here (e.g. { "tasks": [...], "days": [...] })'
                    className="w-full rounded-lg border border-[#2B3142] bg-[#161922] p-3 font-mono text-[11px] text-[#F3F4F6] placeholder:text-[#7B8499] focus:border-[#3B82F6] focus:outline-none"
                  />
                </label>
                {importFeedback && (
                  <p
                    role={importFeedback.ok ? 'status' : 'alert'}
                    className={`rounded-md border px-3 py-2 text-xs ${
                      importFeedback.ok
                        ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]'
                        : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]'
                    }`}
                  >
                    {importFeedback.message}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const result = onImportJsonText(pasteJson);
                    setImportFeedback(result);
                    if (result.ok) setPasteJson('');
                  }}
                  className="rounded-lg border border-[#2B3142] bg-[#252A38] px-4 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-[#2F3547] cursor-pointer"
                >
                  Validate & import JSON
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2B3142] pt-5">
                <div>
                  <h2 className="text-xs font-semibold text-[#F3F4F6]">Reset to Clean Start</h2>
                  <p className="mt-0.5 text-[11px] text-[#7B8499]">
                    Clears saved tasks and restores default categories, schedules, and 5 blank templates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                      return;
                    }
                    onResetWorkspace();
                    setConfirmReset(false);
                  }}
                  onBlur={() => setConfirmReset(false)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    confirmReset
                      ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#FCA5A5]'
                      : 'border-[#2B3142] bg-[#161922] text-[#9CA3AF] hover:border-[#EF4444]/50 hover:text-[#EF4444]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{confirmReset ? 'Click again to confirm reset' : 'Reset workspace'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
