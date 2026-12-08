import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Loader2,
  Plus,
  Trash2
} from 'lucide-react';
import { ReminderItem, Task, TaskStatus } from '../types';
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
  findExistingBrandEquityTask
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
}

type FrequencyTab = 'ALL' | BrandEquityFrequency;

export const BrandEquityReminderHub: React.FC<BrandEquityReminderHubProps> = ({
  tasks,
  reminders,
  onSelectTask,
  onUpdateTaskStatus,
  onCreateTask,
  onSaveReminder,
  onDeleteReminder,
  onSyncReminderToGoogleCalendar,
  onShowToast
}) => {
  const [activeFreq, setActiveFreq] = useState<FrequencyTab>('ALL');
  const [syncWithGoogle, setSyncWithGoogle] = useState(false);
  const [addingTaskId, setAddingTaskId] = useState<string | null>(null);
  const [addingReminderId, setAddingReminderId] = useState<string | null>(null);
  const [syncingReminderId, setSyncingReminderId] = useState<string | null>(null);
  const [isAddingAll, setIsAddingAll] = useState(false);

  const todayStr = getLocalTodayDateStr();

  const taskRows = useMemo(() => {
    return BRAND_EQUITY_TASKS.map((def) => {
      const existingTask = findExistingBrandEquityTask(def, tasks);
      const existingReminder = findExistingBrandEquityReminder(def, reminders);
      const reminderInfo = existingReminder
        ? getReminderOccurrenceInfo(existingReminder, todayStr)
        : null;
      return { def, existingTask, existingReminder, reminderInfo };
    });
  }, [tasks, reminders, todayStr]);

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

  const hasAnyMissing = missingTaskDefs.length > 0 || missingReminderDefs.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 overflow-hidden">
      {/* Header Strip */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/80">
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
            {INSTITUTION_NAME} · Internal Daily, Bi-Weekly &amp; Monthly task and reminder schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncWithGoogle}
              onChange={(e) => setSyncWithGoogle(e.target.checked)}
              className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
            />
            Also add reminders to Google Calendar
          </label>

          {hasAnyMissing ? (
            <button
              type="button"
              disabled={isAddingAll}
              onClick={() => void handleAddAllMissing()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              All 8 Tasks &amp; Reminders Active
            </span>
          )}
        </div>
      </div>

      {/* Frequency Filter Bar: All | Daily | Bi-Weekly | Monthly */}
      <div className="px-5 pt-3.5 pb-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2 flex-wrap">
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
                {rows.map(({ def, existingTask, existingReminder, reminderInfo }) => {
                  const isAddingTask = addingTaskId === def.id;
                  const isAddingReminder = addingReminderId === def.id;
                  const isSyncingCal = syncingReminderId === def.id;
                  const isTaskDone = existingTask?.status === 'COMPLETED';

                  return (
                    <div
                      key={def.id}
                      className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Left: Title, Cadence & Owner */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-semibold ${
                              isTaskDone
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {def.title}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · {def.deadlineText}
                          </span>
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

                      {/* Right: Task Action + Reminder & Calendar Action */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {/* Task control */}
                        {existingTask ? (
                          <div className="inline-flex items-center rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTaskStatus(
                                  existingTask.id,
                                  isTaskDone ? 'PENDING' : 'COMPLETED'
                                )
                              }
                              title={isTaskDone ? 'Mark task pending' : 'Mark task completed'}
                              className="px-2 py-1.5 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
                            >
                              <CheckCircle2
                                className={`w-3.5 h-3.5 ${
                                  isTaskDone ? 'text-emerald-600 dark:text-emerald-400' : ''
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectTask(existingTask)}
                              className="pr-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              {isTaskDone ? 'Task Done' : 'Open Task'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isAddingTask || isAddingAll}
                            onClick={() => void handleAddSingleTask(def)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                In Calendar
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
