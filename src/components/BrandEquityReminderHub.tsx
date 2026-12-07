import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { ReminderItem } from '../types';
import {
  BRAND_EQUITY_TASKS,
  BrandEquityAudience,
  BrandEquityMessageFormat,
  BrandEquityTaskDef,
  COORDINATOR_ROLE,
  INSTITUTION_NAME,
  buildBrandEquityReminderItem,
  buildBrandEquityReminderMessage,
  findExistingBrandEquityReminder,
  getBrandEquityTasksForAudience,
  getDefaultBrandEquityPeriod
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
  reminders: ReminderItem[];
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

export const BrandEquityReminderHub: React.FC<BrandEquityReminderHubProps> = ({
  reminders,
  onSaveReminder,
  onDeleteReminder,
  onSyncReminderToGoogleCalendar,
  onShowToast
}) => {
  const [audience, setAudience] = useState<BrandEquityAudience>('BOTH');
  const [period, setPeriod] = useState<string>(() => getDefaultBrandEquityPeriod('MONTH'));
  const [format, setFormat] = useState<BrandEquityMessageFormat>('WHATSAPP');
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>(() =>
    BRAND_EQUITY_TASKS.map((t) => t.id)
  );
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncWithGoogle, setSyncWithGoogle] = useState(false);
  const [addingTaskId, setAddingTaskId] = useState<string | null>(null);
  const [syncingTaskId, setSyncingTaskId] = useState<string | null>(null);
  const [isAddingAll, setIsAddingAll] = useState(false);

  const todayStr = getLocalTodayDateStr();

  const handleChangeAudience = (next: BrandEquityAudience) => {
    setAudience(next);
    const matching = getBrandEquityTasksForAudience(next).map((t) => t.id);
    setSelectedTaskIds(matching);
    setCustomDraft(null);
  };

  const handleToggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
    setCustomDraft(null);
  };

  const generatedMessage = useMemo(
    () =>
      buildBrandEquityReminderMessage({
        audience,
        period,
        format,
        selectedTaskIds
      }),
    [audience, period, format, selectedTaskIds]
  );

  const displayedMessage = customDraft !== null ? customDraft : generatedMessage;

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const taskRows = useMemo(() => {
    return BRAND_EQUITY_TASKS.map((task) => {
      const existing = findExistingBrandEquityReminder(task, reminders);
      const info = existing ? getReminderOccurrenceInfo(existing, todayStr) : null;
      return { task, existing, info };
    });
  }, [reminders, todayStr]);

  const missingTasks = useMemo(
    () => taskRows.filter((row) => !row.existing).map((row) => row.task),
    [taskRows]
  );

  const addedCount = BRAND_EQUITY_TASKS.length - missingTasks.length;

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

  const handleAddSingleReminder = async (task: BrandEquityTaskDef) => {
    setAddingTaskId(task.id);
    try {
      let token: string | undefined;
      if (syncWithGoogle) {
        const obtained = await ensureGoogleToken();
        if (obtained) token = obtained;
      }
      const item = buildBrandEquityReminderItem(task, todayStr);
      await onSaveReminder(item, {
        syncToGoogleCalendar: Boolean(syncWithGoogle && token),
        googleToken: token
      });
    } finally {
      setAddingTaskId(null);
    }
  };

  const handleAddAllMissingReminders = async () => {
    if (missingTasks.length === 0) return;
    setIsAddingAll(true);
    try {
      let token: string | undefined;
      if (syncWithGoogle) {
        const obtained = await ensureGoogleToken();
        if (obtained) token = obtained;
      }
      for (const task of missingTasks) {
        const item = buildBrandEquityReminderItem(task, todayStr);
        await onSaveReminder(item, {
          syncToGoogleCalendar: Boolean(syncWithGoogle && token),
          googleToken: token
        });
      }
      onShowToast(
        `Added ${missingTasks.length} Brand Equity reminder${missingTasks.length === 1 ? '' : 's'} to your Reminders schedule.`,
        'success'
      );
    } finally {
      setIsAddingAll(false);
    }
  };

  const handleSyncExistingToCalendar = async (reminder: ReminderItem, taskId: string) => {
    setSyncingTaskId(taskId);
    try {
      const token = await ensureGoogleToken();
      if (!token) return;
      await onSyncReminderToGoogleCalendar(reminder, token);
    } finally {
      setSyncingTaskId(null);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(displayedMessage);
      setCopied(true);
      onShowToast('Brand Equity reminder message copied to clipboard.', 'success');
    } catch {
      onShowToast('Unable to copy automatically — please select and copy the text.', 'error');
    }
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(displayedMessage)}`;
  const emailSubject = `Brand Equity Deliverables Reminder – ${period.trim() || getDefaultBrandEquityPeriod('MONTH')} | ${INSTITUTION_NAME}`;
  const emailShareUrl = `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(displayedMessage)}`;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 overflow-hidden">
      {/* Header Strip */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/80">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <BellRing className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {COORDINATOR_ROLE} — Reminder &amp; Schedule
            </h2>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {addedCount}/{BRAND_EQUITY_TASKS.length} in Reminders
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {INSTITUTION_NAME} · Compose Faculty/HoD reminder messages and track all 8 recurring schedules in Reminders.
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
            Also add to Google Calendar
          </label>

          {missingTasks.length > 0 ? (
            <button
              type="button"
              disabled={isAddingAll}
              onClick={() => void handleAddAllMissingReminders()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isAddingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              {addedCount === 0
                ? 'Add All 8 to Reminders'
                : `Add Remaining ${missingTasks.length} to Reminders`}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              All 8 Reminders Active
            </span>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left: 8 Fixed Tasks & Live Reminder Status */}
        <div className="lg:col-span-6 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Brand Equity Tasks &amp; Deadlines ({selectedTaskIds.length}/{BRAND_EQUITY_TASKS.length} in message)
            </h3>
            <button
              type="button"
              onClick={() => {
                setSelectedTaskIds(
                  selectedTaskIds.length === BRAND_EQUITY_TASKS.length
                    ? []
                    : BRAND_EQUITY_TASKS.map((t) => t.id)
                );
                setCustomDraft(null);
              }}
              className="text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {selectedTaskIds.length === BRAND_EQUITY_TASKS.length ? 'Uncheck all' : 'Select all 8'}
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
            {taskRows.map(({ task, existing, info }) => {
              const isChecked = selectedTaskIds.includes(task.id);
              const isAdding = addingTaskId === task.id;
              const isSyncing = syncingTaskId === task.id;

              return (
                <div
                  key={task.id}
                  className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleTaskSelection(task.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {task.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{task.deadlineText}</span>
                        <span> · </span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {task.owner}
                        </span>
                      </div>
                      {existing && info && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                          Next reminder: {info.countdownLabel} ({formatReminderFullDate(info.nextDate)})
                        </div>
                      )}
                    </div>
                  </label>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    {existing ? (
                      <>
                        {existing.googleCalendarLink ? (
                          <a
                            href={existing.googleCalendarLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in Google Calendar"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium whitespace-nowrap"
                          >
                            <CalendarCheck className="w-3 h-3" />
                            Calendar
                            <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={isSyncing}
                            onClick={() => void handleSyncExistingToCalendar(existing, task.id)}
                            title="Add this reminder to Google Calendar"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-600 dark:text-slate-300 text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {isSyncing ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <CalendarPlus className="w-3 h-3" />
                            )}
                            Calendar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteReminder(existing.id)}
                          title="Remove from Reminders"
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isAdding || isAddingAll}
                        onClick={() => void handleAddSingleReminder(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isAdding ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Plus className="w-3 h-3" />
                        )}
                        Add Reminder
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Reminder Message Composer */}
        <div className="lg:col-span-6 p-4 sm:p-5 space-y-3.5 flex flex-col">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Audience Selector */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Audience
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                {(
                  [
                    { id: 'BOTH', label: 'Both' },
                    { id: 'HODS', label: 'HoDs' },
                    { id: 'FACULTY', label: 'Faculty' }
                  ] as Array<{ id: BrandEquityAudience; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeAudience(opt.id)}
                    className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      audience === opt.id
                        ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Format Selector */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Message Format
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    setFormat('WHATSAPP');
                    setCustomDraft(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    format === 'WHATSAPP'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormat('CIRCULAR');
                    setCustomDraft(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    format === 'CIRCULAR'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Official Circular
                </button>
              </div>
            </div>
          </div>

          {/* Week / Month Input */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Week / Month
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setPeriod(getDefaultBrandEquityPeriod('WEEK'));
                    setCustomDraft(null);
                  }}
                  className="font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  This Week
                </button>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setPeriod(getDefaultBrandEquityPeriod('MONTH'));
                    setCustomDraft(null);
                  }}
                  className="font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  This Month
                </button>
              </div>
            </div>
            <input
              type="text"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setCustomDraft(null);
              }}
              placeholder="e.g., Week 2 – December 2026 or December 2026"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
            />
          </div>

          {/* Live Editable Message Box */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Ready-to-Send Reminder Message
              </label>
              {customDraft !== null && (
                <button
                  type="button"
                  onClick={() => setCustomDraft(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset template
                </button>
              )}
            </div>
            <textarea
              rows={12}
              value={displayedMessage}
              onChange={(e) => setCustomDraft(e.target.value)}
              className="w-full flex-1 px-3.5 py-2.5 text-xs leading-relaxed rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#6C47FF] font-sans resize-y"
            />
          </div>

          {/* Share / Copy Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Message'}
            </button>

            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Send on WhatsApp
            </a>

            <a
              href={emailShareUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              Open Email
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
