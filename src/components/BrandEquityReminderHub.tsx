import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BellRing,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Loader2,
  Plus,
  Trash2
} from 'lucide-react';
import { BrandEquityCompletionLog, ReminderItem, Task, TaskStatus } from '../types';
import {
  BRAND_EQUITY_FREQUENCY_META,
  BRAND_EQUITY_FREQUENCY_ORDER,
  BRAND_EQUITY_TASKS,
  BrandEquityFrequency,
  BrandEquityTaskDef,
  COORDINATOR_ROLE,
  INSTITUTION_NAME,
  buildBrandEquityReminderItem,
  buildBrandEquityTaskItem,
  findExistingBrandEquityReminder,
  findExistingBrandEquityTask,
  getBrandEquityMonthAudit,
  getDaysInMonth,
  getMonthKeyFromDateStr,
  shiftMonthKey
} from '../utils/brandEquityReminders';
import {
  formatReminderFullDate,
  getLocalTodayDateStr,
  getReminderOccurrenceInfo
} from '../utils/reminderUtils';
import {
  getCachedAccessToken,
  googleSignInForCalendar
} from '../lib/googleCalendar';

interface BrandEquityReminderHubProps {
  tasks: Task[];
  reminders: ReminderItem[];
  brandEquityLogs: BrandEquityCompletionLog[];
  onToggleBrandEquityCompletion: (params: {
    taskDefId: string;
    monthKey: string;
    slotKey: string;
    note?: string;
    forceCompleted?: boolean;
  }) => Promise<void>;
  onOpenBrandEquityReport?: (monthKey: string) => void;
  onSelectTask: (task: Task) => void;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onCreateTask: (task: Task) => Promise<void>;
  onSaveReminder: (
    reminder: ReminderItem,
    options?: { syncToGoogleCalendar?: boolean; googleToken?: string }
  ) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onSyncReminderToGoogleCalendar: (
    reminder: ReminderItem,
    googleToken?: string
  ) => Promise<boolean>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
  selectedMonth?: string;
  onSelectedMonthChange?: (monthKey: string) => void;
}

type FrequencyTab = 'ALL' | BrandEquityFrequency;

export const BrandEquityReminderHub: React.FC<BrandEquityReminderHubProps> = ({
  tasks,
  reminders,
  brandEquityLogs,
  onToggleBrandEquityCompletion,
  onOpenBrandEquityReport,
  onSelectTask,
  onUpdateTaskStatus,
  onCreateTask,
  onSaveReminder,
  onDeleteReminder,
  onSyncReminderToGoogleCalendar,
  onShowToast,
  selectedMonth: controlledMonth,
  onSelectedMonthChange
}) => {
  const todayStr = getLocalTodayDateStr();
  const [internalMonth, setInternalMonth] = useState<string>(() =>
    getMonthKeyFromDateStr(todayStr)
  );
  const selectedMonth = controlledMonth || internalMonth;
  const setSelectedMonth = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === 'function' ? next(selectedMonth) : next;
    if (onSelectedMonthChange) {
      onSelectedMonthChange(resolved);
    } else {
      setInternalMonth(resolved);
    }
  };
  const [activeFreq, setActiveFreq] = useState<FrequencyTab>('ALL');
  const [syncWithGoogle, setSyncWithGoogle] = useState(false);
  const [addingTaskId, setAddingTaskId] = useState<string | null>(null);
  const [addingReminderId, setAddingReminderId] = useState<string | null>(null);
  const [syncingReminderId, setSyncingReminderId] = useState<string | null>(null);
  const [isAddingAll, setIsAddingAll] = useState(false);
  const [showDailyDays, setShowDailyDays] = useState(false);
  const [showMonthArchive, setShowMonthArchive] = useState(true);
  const [editingNoteSlotKey, setEditingNoteSlotKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const monthAudit = useMemo(
    () => getBrandEquityMonthAudit(selectedMonth, brandEquityLogs, tasks, todayStr),
    [selectedMonth, brandEquityLogs, tasks, todayStr]
  );

  const taskRows = useMemo(() => {
    return BRAND_EQUITY_TASKS.map((def) => {
      const existingTask = findExistingBrandEquityTask(def, tasks);
      const existingReminder = findExistingBrandEquityReminder(def, reminders);
      const reminderInfo = existingReminder
        ? getReminderOccurrenceInfo(existingReminder, todayStr)
        : null;
      const slotsForTask = monthAudit.slots.filter((s) => s.def.id === def.id);
      return { def, existingTask, existingReminder, reminderInfo, slotsForTask };
    });
  }, [tasks, reminders, todayStr, monthAudit]);

  const countsByFreq = useMemo(() => {
    return {
      ALL: taskRows.length,
      DAILY: taskRows.filter((r) => r.def.frequency === 'DAILY').length,
      BI_WEEKLY: taskRows.filter((r) => r.def.frequency === 'BI_WEEKLY').length,
      MONTHLY: taskRows.filter((r) => r.def.frequency === 'MONTHLY').length
    };
  }, [taskRows]);

  const activeTasksCount = useMemo(
    () => taskRows.filter((r) => Boolean(r.existingTask)).length,
    [taskRows]
  );
  const activeRemindersCount = useMemo(
    () => taskRows.filter((r) => Boolean(r.existingReminder)).length,
    [taskRows]
  );

  const missingTaskDefs = useMemo(
    () => taskRows.filter((r) => !r.existingTask).map((r) => r.def),
    [taskRows]
  );
  const missingReminderDefs = useMemo(
    () => taskRows.filter((r) => !r.existingReminder).map((r) => r.def),
    [taskRows]
  );

  const visibleFrequencies: BrandEquityFrequency[] =
    activeFreq === 'ALL' ? BRAND_EQUITY_FREQUENCY_ORDER : [activeFreq];

  const daysInSelectedMonth = useMemo(() => {
    const total = getDaysInMonth(selectedMonth);
    return Array.from({ length: total }, (_, idx) => {
      const dayNum = idx + 1;
      return `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
    });
  }, [selectedMonth]);

  const ensureGoogleToken = async (): Promise<string | null> => {
    const cached = getCachedAccessToken();
    if (cached) return cached;
    try {
      const res = await googleSignInForCalendar();
      return res?.accessToken || null;
    } catch (err: any) {
      onShowToast(err?.message || 'Google Calendar sign-in was cancelled.', 'error');
      return null;
    }
  };

  const handleAddSingleTask = async (def: BrandEquityTaskDef) => {
    setAddingTaskId(def.id);
    try {
      const item = buildBrandEquityTaskItem(def, todayStr);
      await onCreateTask(item);
    } finally {
      setAddingTaskId(null);
    }
  };

  const handleAddSingleReminder = async (def: BrandEquityTaskDef) => {
    setAddingReminderId(def.id);
    try {
      let token: string | undefined;
      if (syncWithGoogle) {
        const obtained = await ensureGoogleToken();
        if (obtained) token = obtained;
      }
      const item = buildBrandEquityReminderItem(def, todayStr);
      await onSaveReminder(item, {
        syncToGoogleCalendar: Boolean(syncWithGoogle && token),
        googleToken: token
      });
    } finally {
      setAddingReminderId(null);
    }
  };

  const handleAddAllMissing = async () => {
    if (missingTaskDefs.length === 0 && missingReminderDefs.length === 0) return;
    setIsAddingAll(true);
    try {
      let token: string | undefined;
      if (syncWithGoogle && missingReminderDefs.length > 0) {
        const obtained = await ensureGoogleToken();
        if (obtained) token = obtained;
      }

      for (const def of missingTaskDefs) {
        await onCreateTask(buildBrandEquityTaskItem(def, todayStr));
      }
      for (const def of missingReminderDefs) {
        await onSaveReminder(buildBrandEquityReminderItem(def, todayStr), {
          syncToGoogleCalendar: Boolean(syncWithGoogle && token),
          googleToken: token
        });
      }

      onShowToast(
        `Added ${missingTaskDefs.length} task(s) and ${missingReminderDefs.length} recurring reminder(s) for Brand Equity.`,
        'success'
      );
    } finally {
      setIsAddingAll(false);
    }
  };

  const handleSyncExistingToCalendar = async (reminder: ReminderItem, defId: string) => {
    setSyncingReminderId(defId);
    try {
      const token = await ensureGoogleToken();
      if (!token) return;
      await onSyncReminderToGoogleCalendar(reminder, token);
    } finally {
      setSyncingReminderId(null);
    }
  };

  const handleSaveSlotNote = async (taskDefId: string, slotKey: string) => {
    await onToggleBrandEquityCompletion({
      taskDefId,
      monthKey: selectedMonth,
      slotKey,
      note: noteDraft.trim(),
      forceCompleted: true
    });
    setEditingNoteSlotKey(null);
    setNoteDraft('');
  };

  const hasAnyMissing = missingTaskDefs.length > 0 || missingReminderDefs.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 overflow-hidden">
      {/* Header Strip */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/80">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <BellRing className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {COORDINATOR_ROLE} — Task &amp; Reminder Schedule
            </h2>
            <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
              {activeTasksCount}/{BRAND_EQUITY_TASKS.length} Tasks
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {activeRemindersCount}/{BRAND_EQUITY_TASKS.length} Reminders
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {INSTITUTION_NAME} · Track Daily, Bi-Weekly &amp; Monthly completions per month and audit pending items in Reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month Picker */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              title="Previous month"
              className="px-2 py-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="month"
              aria-label="Select tracking month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none tabular-nums cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              title="Next month"
              className="px-2 py-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {onOpenBrandEquityReport && (
            <button
              type="button"
              onClick={() => onOpenBrandEquityReport(selectedMonth)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {monthAudit.pendingTargets > 0
                ? `${monthAudit.pendingTargets} Not Completed · Reports`
                : `${monthAudit.monthShortLabel} Report`}
            </button>
          )}
        </div>
      </div>

      {/* Month Progress Bar + Bulk Setup Strip */}
      <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900/30">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="font-bold text-slate-900 dark:text-white">
            {monthAudit.monthLabel}:
          </span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {monthAudit.completedTargets}/{monthAudit.totalTargets} Completed ({monthAudit.completionPercent}%)
          </span>
          {monthAudit.pendingTargets > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
              <AlertCircle className="w-3.5 h-3.5" />
              {monthAudit.pendingTargets} Not Completed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              All targets met
            </span>
          )}
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            · {monthAudit.completedMonthRecords.length} record{monthAudit.completedMonthRecords.length === 1 ? '' : 's'} saved under {monthAudit.monthShortLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncWithGoogle}
              onChange={(e) => setSyncWithGoogle(e.target.checked)}
              className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
            />
            Sync reminders to Google Calendar
          </label>

          {hasAnyMissing ? (
            <button
              type="button"
              disabled={isAddingAll}
              onClick={() => void handleAddAllMissing()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isAddingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              {activeTasksCount === 0 && activeRemindersCount === 0
                ? 'Add All 8 to Tasks & Reminders'
                : 'Add Remaining to Tasks & Reminders'}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-xs font-semibold whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              All 8 Active
            </span>
          )}
        </div>
      </div>

      {/* Frequency Filter Bar: All | Daily | Bi-Weekly | Monthly */}
      <div className="px-5 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2 flex-wrap">
        {(
          [
            { id: 'ALL', label: 'All Schedules', count: countsByFreq.ALL },
            { id: 'DAILY', label: 'Daily', count: countsByFreq.DAILY },
            { id: 'BI_WEEKLY', label: 'Bi-Weekly', count: countsByFreq.BI_WEEKLY },
            { id: 'MONTHLY', label: 'Monthly', count: countsByFreq.MONTHLY }
          ] as Array<{ id: FrequencyTab; label: string; count: number }>
        ).map((tab) => {
          const isActive = activeFreq === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFreq(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? 'bg-[#6C47FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] tabular-nums ${
                  isActive ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Grouped Schedule List by Daily, Bi-Weekly, Monthly */}
      <div className="p-4 sm:p-5 space-y-5">
        {visibleFrequencies.map((freq) => {
          const meta = BRAND_EQUITY_FREQUENCY_META[freq];
          const rows = taskRows.filter((r) => r.def.frequency === freq);

          return (
            <div key={freq} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {meta.label}
                  </h3>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {meta.subtitle}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {rows.length} {rows.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
                {rows.map(({ def, existingTask, existingReminder, reminderInfo, slotsForTask }) => {
                  const isAddingTask = addingTaskId === def.id;
                  const isAddingReminder = addingReminderId === def.id;
                  const isSyncingCal = syncingReminderId === def.id;
                  const dailySlot = def.frequency === 'DAILY' ? slotsForTask[0] : undefined;
                  const dailyLoggedSet = new Set(dailySlot?.dailyLoggedDates || []);
                  const todayInSelectedMonth = todayStr.startsWith(selectedMonth);
                  const todayDailyKey = todayInSelectedMonth ? todayStr : `${selectedMonth}-01`;
                  const isTodayDailyDone = dailyLoggedSet.has(todayDailyKey);
                  const allRowSlotsDone = slotsForTask.every((s) => s.isCompleted);

                  return (
                    <div
                      key={def.id}
                      className="px-4 py-3 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* Left: Title, Cadence, Owner & Monthly Status */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {def.title}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              · {def.deadlineText}
                            </span>
                            {allRowSlotsDone ? (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                · Completed ({monthAudit.monthShortLabel})
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                · Pending ({monthAudit.monthShortLabel})
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              Responsible:{' '}
                              <strong className="font-medium text-slate-700 dark:text-slate-300">
                                {def.owner}
                              </strong>
                            </span>
                            {existingReminder && reminderInfo && (
                              <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                · Next reminder: {reminderInfo.countdownLabel} (
                                {formatReminderFullDate(reminderInfo.nextDate)})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right: Monthly Completion Controls + Task/Reminder Buttons */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {/* Monthly completion toggle */}
                          {def.frequency === 'MONTHLY' && slotsForTask[0] && (() => {
                            const slot = slotsForTask[0];
                            const noteId = `${def.id}__${slot.slotKey}`;
                            return (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onToggleBrandEquityCompletion({
                                      taskDefId: def.id,
                                      monthKey: selectedMonth,
                                      slotKey: 'MONTHLY',
                                      note: slot.note
                                    })
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    slot.isCompleted
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {slot.isCompleted
                                    ? `Done (${monthAudit.monthShortLabel})`
                                    : `Mark ${monthAudit.monthShortLabel} Done`}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingNoteSlotKey === noteId) {
                                      setEditingNoteSlotKey(null);
                                    } else {
                                      setEditingNoteSlotKey(noteId);
                                      setNoteDraft(slot.note || '');
                                    }
                                  }}
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] cursor-pointer"
                                >
                                  {slot.note ? 'Edit Note' : '+ Note'}
                                </button>
                              </div>
                            );
                          })()}

                          {/* Bi-Weekly completion toggles (1st Half & 2nd Half of selected month) */}
                          {def.frequency === 'BI_WEEKLY' && (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              {slotsForTask.map((slot) => {
                                const shortCycle = slot.slotKey === 'CYCLE_1' ? '1st Half' : '2nd Half';
                                return (
                                  <button
                                    key={slot.key}
                                    type="button"
                                    onClick={() =>
                                      void onToggleBrandEquityCompletion({
                                        taskDefId: def.id,
                                        monthKey: selectedMonth,
                                        slotKey: slot.slotKey,
                                        note: slot.note
                                      })
                                    }
                                    title={`${slot.slotLabel} (${monthAudit.monthLabel}) — click to toggle`}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                      slot.isCompleted
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                        : 'border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {shortCycle}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Daily completion toggle */}
                          {def.frequency === 'DAILY' && (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  void onToggleBrandEquityCompletion({
                                    taskDefId: def.id,
                                    monthKey: selectedMonth,
                                    slotKey: todayDailyKey
                                  })
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                  isTodayDailyDone
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {todayInSelectedMonth
                                  ? isTodayDailyDone
                                    ? 'Today Done'
                                    : 'Mark Today Done'
                                  : isTodayDailyDone
                                  ? 'Day 1 Done'
                                  : 'Log Day 1'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowDailyDays((v) => !v)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] cursor-pointer tabular-nums whitespace-nowrap"
                              >
                                {dailySlot?.slotLabel || '0 days'}
                                {showDailyDays ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}

                          {/* Task link / quick-add */}
                          {existingTask ? (
                            <button
                              type="button"
                              onClick={() => onSelectTask(existingTask)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <CheckSquare className="w-3.5 h-3.5" />
                              Task
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isAddingTask || isAddingAll}
                              onClick={() => void handleAddSingleTask(def)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 hover:text-indigo-600 text-slate-600 dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isAddingTask ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckSquare className="w-3.5 h-3.5" />
                              )}
                              + Task
                            </button>
                          )}

                          {/* Reminder & Google Calendar control */}
                          {existingReminder ? (
                            <div className="inline-flex items-center gap-1">
                              {existingReminder.googleCalendarLink ? (
                                <a
                                  href={existingReminder.googleCalendarLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open in Google Calendar"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap"
                                >
                                  <CalendarCheck className="w-3.5 h-3.5" />
                                  <ExternalLink className="w-3 h-3 opacity-70" />
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSyncingCal}
                                  onClick={() =>
                                    void handleSyncExistingToCalendar(existingReminder, def.id)
                                  }
                                  title="Add this recurring reminder to Google Calendar"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {isSyncingCal ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <CalendarPlus className="w-3.5 h-3.5" />
                                  )}
                                  Calendar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void onDeleteReminder(existingReminder.id)}
                                title="Remove from Reminders"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isAddingReminder || isAddingAll}
                              onClick={() => void handleAddSingleReminder(def)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-600 hover:text-emerald-700 text-slate-600 dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isAddingReminder ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <BellRing className="w-3.5 h-3.5" />
                              )}
                              + Reminder
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Optional inline note input for Monthly items */}
                      {def.frequency === 'MONTHLY' &&
                        slotsForTask[0] &&
                        editingNoteSlotKey === `${def.id}__${slotsForTask[0].slotKey}` && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder={`Add ${monthAudit.monthShortLabel} completion details (e.g., Dept, Event topic, MoU partner)...`}
                              className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleSaveSlotNote(def.id, slotsForTask[0].slotKey)
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Save &amp; Mark Done
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteSlotKey(null)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}

                      {/* Display saved note on Monthly item */}
                      {def.frequency === 'MONTHLY' &&
                        slotsForTask[0]?.note &&
                        editingNoteSlotKey !== `${def.id}__${slotsForTask[0].slotKey}` && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {monthAudit.monthShortLabel} Details: {slotsForTask[0].note}
                          </p>
                        )}

                      {/* Expandable Daily date grid for the selected month */}
                      {def.frequency === 'DAILY' && showDailyDays && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                            Tap any date in {monthAudit.monthLabel} to mark LinkedIn post &amp; repost done/undone:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {daysInSelectedMonth.map((dateStr) => {
                              const dayNum = Number(dateStr.slice(8, 10));
                              const done = dailyLoggedSet.has(dateStr);
                              const isFuture = dateStr > todayStr;
                              return (
                                <button
                                  key={dateStr}
                                  type="button"
                                  onClick={() =>
                                    void onToggleBrandEquityCompletion({
                                      taskDefId: def.id,
                                      monthKey: selectedMonth,
                                      slotKey: dateStr
                                    })
                                  }
                                  title={`${formatReminderFullDate(dateStr)} — ${done ? 'Completed' : 'Not completed'}`}
                                  className={`w-7 h-7 rounded-md text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                                    done
                                      ? 'bg-emerald-600 text-white'
                                      : isFuture
                                      ? 'border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 hover:border-slate-400'
                                      : 'border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                                  }`}
                                >
                                  {dayNum}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Monthly Completed Archive — All Data Under Selected Month */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowMonthArchive((v) => !v)}
            className="w-full px-4 py-3 bg-slate-50/80 dark:bg-slate-900/70 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {monthAudit.monthLabel} Completed Records ({monthAudit.completedMonthRecords.length})
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                All completed Brand Equity data grouped under {monthAudit.monthShortLabel}
              </span>
            </div>
            {showMonthArchive ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showMonthArchive && (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 bg-white dark:bg-slate-950/40">
              {monthAudit.completedMonthRecords.length > 0 ? (
                monthAudit.completedMonthRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>{rec.title}</span>
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          · {rec.frequencyLabel} ({rec.slotLabel})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {rec.owner}
                        {rec.note ? ` · ${rec.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Done {formatReminderFullDate(rec.completedDate)}
                      </span>
                      {rec.task && (
                        <button
                          type="button"
                          onClick={() => onSelectTask(rec.task!)}
                          className="text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          View
                        </button>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No Brand Equity items marked completed in {monthAudit.monthLabel} yet. Mark any item above and all its records will be filed under {monthAudit.monthShortLabel}.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
