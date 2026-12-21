import React, { useMemo, useState } from 'react';
import {
  Lightbulb,
  Trophy,
  Award,
  Plus,
  Clock,
  Globe,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  BarChart3,
  Repeat,
  CalendarDays,
  AlertCircle
} from 'lucide-react';
import {
  Task,
  TaskStatus,
  ReminderItem,
  BrandEquityCompletionLog,
  BrainCampusEvent,
  AssigneeContact,
  WhatsAppBirthdayConfig
} from '../types';
import { TaskCard } from './TaskCard';
import { BrandEquityReminderHub } from './BrandEquityReminderHub';
import { BrandEquityMonthlyReport } from './BrandEquityMonthlyReport';
import { BrainCampusEventsTab } from './brainCampus/BrainCampusEventsTab';
import { EventFormInput } from '../utils/brainCampusEventUtils';
import {
  getBrandEquityMonthAudit,
  getMonthKeyFromDateStr,
  isBrainCampusTask,
  shiftMonthKey
} from '../utils/brandEquityReminders';
import { formatReminderFullDate, getLocalTodayDateStr } from '../utils/reminderUtils';

interface InnovationHubViewProps {
  tasks?: Task[];
  reminders?: ReminderItem[];
  brandEquityLogs?: BrandEquityCompletionLog[];
  brainCampusEvents?: BrainCampusEvent[];
  staffMaster?: AssigneeContact[];
  whatsappConfig?: WhatsAppBirthdayConfig;
  onSaveBrainCampusEvent?: (
    input: EventFormInput,
    existing?: BrainCampusEvent | null
  ) => Promise<void>;
  onUpdateBrainCampusEvent?: (
    nextEvent: BrainCampusEvent,
    toastMessage?: string
  ) => Promise<void>;
  onDeleteBrainCampusEvent?: (eventId: string) => Promise<void>;
  onToggleBrandEquityCompletion?: (params: {
    taskDefId: string;
    monthKey: string;
    slotKey: string;
    note?: string;
    forceCompleted?: boolean;
  }) => Promise<void>;
  onResetBrandEquityMonth?: (monthKey: string) => Promise<void>;
  onOpenBrandEquityReport?: (monthKey: string) => void;
  onSelectTask: (task: Task) => void;
  onUpdateStatus: (taskId: string, newStatus: TaskStatus) => void;
  onQuickAdd: (categoryPreset?: string) => void;
  onCreateTask?: (task: Task) => Promise<void>;
  onSaveReminder?: (
    reminder: ReminderItem,
    options?: { syncToGoogleCalendar?: boolean; googleToken?: string }
  ) => Promise<void>;
  onDeleteReminder?: (reminderId: string) => Promise<void>;
  onSyncReminderToGoogleCalendar?: (
    reminder: ReminderItem,
    googleToken?: string
  ) => Promise<boolean>;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

type BrainCampusSubTab = 'EVENTS_WORKFLOW' | 'MONTHLY_TASKS' | 'REPORTS' | 'ACHIEVEMENTS';

export const InnovationHubView: React.FC<InnovationHubViewProps> = ({
  tasks = [],
  reminders = [],
  brandEquityLogs = [],
  brainCampusEvents = [],
  staffMaster = [],
  whatsappConfig,
  onSaveBrainCampusEvent,
  onUpdateBrainCampusEvent,
  onDeleteBrainCampusEvent,
  onToggleBrandEquityCompletion,
  onResetBrandEquityMonth,
  onSelectTask,
  onUpdateStatus,
  onQuickAdd,
  onCreateTask,
  onSaveReminder,
  onDeleteReminder,
  onSyncReminderToGoogleCalendar,
  onShowToast
}) => {
  const safeTasks = tasks || [];
  const todayStr = getLocalTodayDateStr();
  const currentMonthKey = getMonthKeyFromDateStr(todayStr);

  const [activeTab, setActiveTab] = useState<BrainCampusSubTab>('EVENTS_WORKFLOW');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [confirmResetMonth, setConfirmResetMonth] = useState<boolean>(false);
  const [editingNoteTaskId, setEditingNoteTaskId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');

  const brainCampusTasks = useMemo(
    () => safeTasks.filter((t) => t && !t.isArchived && isBrainCampusTask(t)),
    [safeTasks]
  );

  const activeEventsCount = useMemo(
    () => (brainCampusEvents || []).filter((e) => e && !e.isArchived).length,
    [brainCampusEvents]
  );

  const monthAudit = useMemo(
    () => getBrandEquityMonthAudit(selectedMonth, brandEquityLogs, safeTasks, todayStr),
    [selectedMonth, brandEquityLogs, safeTasks, todayStr]
  );

  const customMonthlySlots = useMemo(
    () => monthAudit.slots.filter((s) => s.isCustomTask && s.task),
    [monthAudit.slots]
  );

  const monthLogsCount = useMemo(
    () => (brandEquityLogs || []).filter((l) => l && l.monthKey === selectedMonth).length,
    [brandEquityLogs, selectedMonth]
  );

  // Achievement metrics
  const upcomingHackathons = brainCampusTasks.filter((t) => t.subcategory === 'Hackathons').length;
  const awardsCount = brainCampusTasks.filter(
    (t) => t.innovation?.result?.includes('Won') || t.innovation?.prize
  ).length;
  const certsPending = brainCampusTasks.filter(
    (t) => t.innovation?.certificateStatus === 'Pending'
  ).length;
  const certsIssued = brainCampusTasks.filter(
    (t) =>
      t.innovation?.certificateStatus === 'Issued' ||
      t.innovation?.certificateStatus === 'Received'
  ).length;
  const nationalCount = brainCampusTasks.filter(
    (t) => t.innovation?.level === 'National' || t.innovation?.level === 'International'
  ).length;

  const filteredAchievementTasks = brainCampusTasks.filter((t) => {
    if (levelFilter !== 'ALL' && t.innovation?.level !== levelFilter) return false;
    return true;
  });

  const handleSaveCustomNote = async (taskId: string) => {
    if (!onToggleBrandEquityCompletion) return;
    await onToggleBrandEquityCompletion({
      taskDefId: taskId,
      monthKey: selectedMonth,
      slotKey: 'MONTHLY',
      note: noteDraft.trim(),
      forceCompleted: true
    });
    setEditingNoteTaskId(null);
    setNoteDraft('');
  };

  const handleConfirmReset = async () => {
    if (!onResetBrandEquityMonth) return;
    await onResetBrandEquityMonth(selectedMonth);
    setConfirmResetMonth(false);
  };

  return (
    <div className="space-y-6 pb-14">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Lightbulb className="w-6 h-6 text-[#6C47FF] dark:text-indigo-400 shrink-0" />
            <span>Brain Campus</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Dedicated space for all Brain Campus tasks. Tasks repeat and reset fresh every month with separate month-wise reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onQuickAdd('INNOVATION_HUB')}
          className="py-2.5 px-4 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Brain Campus Task</span>
        </button>
      </div>

      {/* Unified Month Selector + Monthly Repeat Status Strip */}
      <div className="rounded-2xl border border-[#ECEEF5] dark:border-slate-800 bg-[#F8F9FC] dark:bg-slate-900/70 px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Month Switcher */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonthKey(m, -1));
                setConfirmResetMonth(false);
              }}
              title="Previous month"
              className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              aria-label="Select Brain Campus month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value);
                  setConfirmResetMonth(false);
                }
              }}
              className="px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white bg-transparent focus:outline-none tabular-nums cursor-pointer"
            />
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonthKey(m, 1));
                setConfirmResetMonth(false);
              }}
              title="Next month"
              className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {selectedMonth !== currentMonthKey && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth(currentMonthKey);
                setConfirmResetMonth(false);
              }}
              className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Jump to This Month
            </button>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
              <Repeat className="w-3.5 h-3.5 text-[#6C47FF] dark:text-indigo-400" />
              Auto-resets every month
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {monthAudit.completedTargets}/{monthAudit.totalTargets} Done ({monthAudit.completionPercent}%)
            </span>
            {monthAudit.pendingTargets > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                <AlertCircle className="w-3.5 h-3.5" />
                {monthAudit.pendingTargets} Pending
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                All complete
              </span>
            )}
          </div>
        </div>

        {/* Reset / Re-fix Month Control */}
        {onResetBrandEquityMonth && monthLogsCount > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmResetMonth ? (
              <>
                <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  Reset {monthAudit.monthShortLabel}?
                </span>
                <button
                  type="button"
                  onClick={() => void handleConfirmReset()}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetMonth(false)}
                  className="px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetMonth(true)}
                title={`Clear saved checkmarks for ${monthAudit.monthLabel} to re-do this month`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset {monthAudit.monthShortLabel}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sub-Tabs Underline Navigation */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF5] dark:border-slate-800 text-[13.5px] overflow-x-auto custom-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('EVENTS_WORKFLOW')}
          className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
            activeTab === 'EVENTS_WORKFLOW'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          <span>Events &amp; Approvals</span>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {activeEventsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('MONTHLY_TASKS')}
          className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
            activeTab === 'MONTHLY_TASKS'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Monthly Tasks</span>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {monthAudit.pendingTargets}/{monthAudit.totalTargets}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REPORTS')}
          className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
            activeTab === 'REPORTS'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Month-wise Reports</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ACHIEVEMENTS')}
          className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
            activeTab === 'ACHIEVEMENTS'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Achievements &amp; Events</span>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {brainCampusTasks.length}
          </span>
        </button>
      </div>

      {/* ================================================================== */}
      {/* TAB 0: AUTOMATED EVENT APPROVAL & REMINDER WORKFLOW                */}
      {/* ================================================================== */}
      {activeTab === 'EVENTS_WORKFLOW' &&
        onSaveBrainCampusEvent &&
        onUpdateBrainCampusEvent &&
        onDeleteBrainCampusEvent && (
          <BrainCampusEventsTab
            events={brainCampusEvents}
            staffMaster={staffMaster}
            whatsappConfig={whatsappConfig}
            onSaveEvent={onSaveBrainCampusEvent}
            onUpdateEvent={onUpdateBrainCampusEvent}
            onDeleteEvent={onDeleteBrainCampusEvent}
            onShowToast={onShowToast}
          />
        )}

      {/* ================================================================== */}
      {/* TAB 1: MONTHLY REPEATED BRAIN CAMPUS TASKS & SCHEDULE              */}
      {/* ================================================================== */}
      {activeTab === 'MONTHLY_TASKS' && (
        <div className="space-y-6">
          {/* Custom Brain Campus Monthly Repeated Tasks */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400" />
                  <span>
                    Brain Campus Monthly Repeated Tasks ({customMonthlySlots.length})
                  </span>
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Separated from All Tasks. Each task resets for {monthAudit.monthLabel} automatically — mark done each month without losing past month records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onQuickAdd('INNOVATION_HUB')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#6C47FF]/40 text-[#6C47FF] dark:text-indigo-300 hover:bg-[#EEEBFF] dark:hover:bg-indigo-950/60 text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Task
              </button>
            </div>

            {customMonthlySlots.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No custom Brain Campus tasks added yet. Click{' '}
                <strong className="text-slate-700 dark:text-slate-200">Add Task</strong> to create a recurring monthly task solely inside Brain Campus.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {customMonthlySlots.map((slot) => {
                  const task = slot.task!;
                  const isEditingNote = editingNoteTaskId === task.id;
                  return (
                    <div
                      key={slot.key}
                      className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors space-y-2"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className={`text-left text-sm font-semibold cursor-pointer transition-colors ${
                                slot.isCompleted
                                  ? 'text-emerald-800 dark:text-emerald-300'
                                  : 'text-slate-900 dark:text-white hover:text-[#6C47FF]'
                              }`}
                            >
                              {slot.def.title}
                            </button>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              · {task.subcategory || 'Brain Campus'}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                slot.isCompleted
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              · {slot.isCompleted ? `Done (${monthAudit.monthShortLabel})` : `Pending (${monthAudit.monthShortLabel})`}
                            </span>
                          </div>

                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              Responsible:{' '}
                              <strong className="font-medium text-slate-700 dark:text-slate-300">
                                {task.assignedTo || 'Brain Campus'}
                              </strong>
                            </span>
                            <span>· Repeats Monthly</span>
                            {slot.completedDate && (
                              <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                · Logged {formatReminderFullDate(slot.completedDate)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {onToggleBrandEquityCompletion && (
                            <button
                              type="button"
                              onClick={() =>
                                void onToggleBrandEquityCompletion({
                                  taskDefId: task.id,
                                  monthKey: selectedMonth,
                                  slotKey: 'MONTHLY',
                                  note: slot.note
                                })
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                          )}

                          {onToggleBrandEquityCompletion && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingNote) {
                                  setEditingNoteTaskId(null);
                                } else {
                                  setEditingNoteTaskId(task.id);
                                  setNoteDraft(slot.note || '');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] cursor-pointer"
                            >
                              {slot.note ? 'Edit Note' : '+ Note'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] hover:text-[#6C47FF] cursor-pointer"
                          >
                            Details
                          </button>
                        </div>
                      </div>

                      {isEditingNote && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder={`Add ${monthAudit.monthShortLabel} completion details...`}
                            className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveCustomNote(task.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save &amp; Mark Done
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteTaskId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {slot.note && !isEditingNote && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {monthAudit.monthShortLabel} Details: {slot.note}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Brand Equity Coordinator Internal Daily / Bi-Weekly / Monthly Schedule */}
          {onCreateTask &&
            onToggleBrandEquityCompletion &&
            onSaveReminder &&
            onDeleteReminder &&
            onSyncReminderToGoogleCalendar &&
            onShowToast && (
              <BrandEquityReminderHub
                tasks={safeTasks}
                reminders={reminders}
                brandEquityLogs={brandEquityLogs}
                selectedMonth={selectedMonth}
                onSelectedMonthChange={(mk) => {
                  setSelectedMonth(mk);
                  setConfirmResetMonth(false);
                }}
                onToggleBrandEquityCompletion={onToggleBrandEquityCompletion}
                onOpenBrandEquityReport={(mk) => {
                  setSelectedMonth(mk);
                  setActiveTab('REPORTS');
                }}
                onSelectTask={onSelectTask}
                onUpdateTaskStatus={onUpdateStatus}
                onCreateTask={onCreateTask}
                onSaveReminder={onSaveReminder}
                onDeleteReminder={onDeleteReminder}
                onSyncReminderToGoogleCalendar={onSyncReminderToGoogleCalendar}
                onShowToast={onShowToast}
              />
            )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: MONTH-WISE REPORTS INSIDE BRAIN CAMPUS                      */}
      {/* ================================================================== */}
      {activeTab === 'REPORTS' && (
        <BrandEquityMonthlyReport
          tasks={safeTasks}
          brandEquityLogs={brandEquityLogs}
          selectedMonth={selectedMonth}
          onSelectedMonthChange={(mk) => {
            setSelectedMonth(mk);
            setConfirmResetMonth(false);
          }}
          onToggleBrandEquityCompletion={onToggleBrandEquityCompletion}
          onSelectTask={onSelectTask}
        />
      )}

      {/* ================================================================== */}
      {/* TAB 3: ACHIEVEMENTS, HACKATHONS & EVENTS                           */}
      {/* ================================================================== */}
      {activeTab === 'ACHIEVEMENTS' && (
        <div className="space-y-6">
          {/* Innovation Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl">
              <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300 font-bold text-xs mb-1">
                <span>Hackathons</span>
                <Lightbulb className="w-4 h-4 text-emerald-600" />
              </div>
              <span className="text-2xl font-black text-emerald-900 dark:text-emerald-100">
                {upcomingHackathons}
              </span>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                Active competitions
              </p>
            </div>

            <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl">
              <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-bold text-xs mb-1">
                <span>Awards &amp; Prizes</span>
                <Trophy className="w-4 h-4 text-amber-600" />
              </div>
              <span className="text-2xl font-black text-amber-900 dark:text-amber-100">
                {awardsCount}
              </span>
              <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                Won / Recognized
              </p>
            </div>

            <div className="p-4 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl">
              <div className="flex items-center justify-between text-indigo-700 dark:text-indigo-300 font-bold text-xs mb-1">
                <span>National / Global</span>
                <Globe className="w-4 h-4 text-indigo-600" />
              </div>
              <span className="text-2xl font-black text-indigo-900 dark:text-indigo-100">
                {nationalCount}
              </span>
              <p className="text-[10px] text-indigo-700 dark:text-indigo-400 font-medium">
                High level participation
              </p>
            </div>

            <div className="p-4 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-2xl">
              <div className="flex items-center justify-between text-purple-700 dark:text-purple-300 font-bold text-xs mb-1">
                <span>Certificates Pending</span>
                <Clock className="w-4 h-4 text-purple-600" />
              </div>
              <span className="text-2xl font-black text-purple-900 dark:text-purple-100">
                {certsPending}
              </span>
              <p className="text-[10px] text-purple-700 dark:text-purple-400 font-medium">
                Awaiting issuance
              </p>
            </div>

            <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-2xl">
              <div className="flex items-center justify-between text-teal-700 dark:text-teal-300 font-bold text-xs mb-1">
                <span>Certificates Issued</span>
                <Award className="w-4 h-4 text-teal-600" />
              </div>
              <span className="text-2xl font-black text-teal-900 dark:text-teal-100">
                {certsIssued}
              </span>
              <p className="text-[10px] text-teal-700 dark:text-teal-400 font-medium">
                Dispatched to students
              </p>
            </div>
          </div>

          {/* Achievement Tracker Table */}
          <section className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Innovation Achievement &amp; Event Tracker
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Master table recording competitions, participating teams, organizer details, prizes, and certificates.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-semibold">Level:</span>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 rounded-xl border border-slate-300 dark:border-slate-600 font-bold"
                >
                  <option value="ALL">All Levels</option>
                  <option value="College">College</option>
                  <option value="District">District</option>
                  <option value="State">State</option>
                  <option value="National">National</option>
                  <option value="International">International</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-3">Event Name</th>
                    <th className="py-3 px-3">Student / Team</th>
                    <th className="py-3 px-3">Organizer</th>
                    <th className="py-3 px-3">Date &amp; Venue</th>
                    <th className="py-3 px-3">Level</th>
                    <th className="py-3 px-3">Result</th>
                    <th className="py-3 px-3">Prize</th>
                    <th className="py-3 px-3">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAchievementTasks.map((t) => {
                    const inv = t.innovation;
                    return (
                      <tr
                        key={t.id}
                        onClick={() => onSelectTask(t)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                          {inv?.eventName || t.title}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                          {inv?.studentOrTeam || t.assignedTo || 'N/A'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {inv?.organizer || t.relatedOrganization || 'N/A'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          <div>{inv?.eventDate || t.dueDate}</div>
                          <div className="text-[10px] text-slate-400">{inv?.venue}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              inv?.level === 'National' || inv?.level === 'International'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}
                          >
                            {inv?.level || 'College'}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">
                          {inv?.result || 'Awaiting'}
                        </td>
                        <td className="py-3 px-3 font-bold text-amber-600 dark:text-amber-400">
                          {inv?.prize || 'N/A'}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              inv?.certificateStatus === 'Issued' ||
                              inv?.certificateStatus === 'Received'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {inv?.certificateStatus || 'Pending'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Task Cards Grid */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-3">
              Brain Campus Task Cards
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredAchievementTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onSelectTask={onSelectTask}
                  onUpdateStatus={onUpdateStatus}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
