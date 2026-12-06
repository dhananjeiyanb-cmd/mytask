import React, { useState, useMemo } from 'react';
import {
  Check,
  Play,
  Plus,
  Clock,
  ArrowRight,
  AlertCircle,
  Calendar
} from 'lucide-react';
import { Task, ViewMode, MainCategory, TaskStatus } from '../types';
import { getTodayFormatted, sortTasksByPriorityAndDate } from '../utils/taskUtils';
import { formatMinutesToReadable, ActiveTimerState } from './DailyWorkingView';

interface DashboardViewProps {
  tasks?: Task[];
  searchQuery?: string;
  activeTimer?: ActiveTimerState | null;
  onStartTimer?: (taskId: string) => void;
  onSelectTask: (task: Task) => void;
  onUpdateStatus: (taskId: string, newStatus: TaskStatus) => void;
  onQuickAdd: (categoryPreset?: MainCategory) => void;
  onNavigateToView: (view: ViewMode) => void;
  onNavigateToCategory: (category: MainCategory) => void;
}

type ChecklistTab = 'ALL' | 'PENDING' | 'IMPORTANT' | 'NOTES' | 'COMPLETED';

function getPastelStatusPill(status: TaskStatus): { label: string; className: string } {
  switch (status) {
    case 'COMPLETED':
      return {
        label: 'Completed',
        className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
      };
    case 'IN_PROGRESS':
      return {
        label: 'In Progress',
        className: 'bg-[#D9FCEB] text-[#0E9F6E] dark:bg-emerald-950/70 dark:text-emerald-300'
      };
    case 'OVERDUE':
      return {
        label: 'Pending',
        className: 'bg-[#FFE4E6] text-[#E14B5A] dark:bg-rose-950/70 dark:text-rose-300'
      };
    case 'ON_HOLD':
      return {
        label: 'On Hold',
        className: 'bg-[#FDE2E2] text-[#D14343] dark:bg-rose-950/60 dark:text-rose-300'
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
      };
    case 'NEW':
      return {
        label: 'New',
        className: 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-indigo-950/70 dark:text-indigo-300'
      };
    case 'PENDING':
    default:
      return {
        label: 'Pending',
        className: 'bg-[#FEF3C7] text-[#B45309] dark:bg-amber-950/70 dark:text-amber-300'
      };
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  tasks = [],
  searchQuery = '',
  activeTimer,
  onStartTimer,
  onSelectTask,
  onUpdateStatus,
  onQuickAdd,
  onNavigateToView,
}) => {
  const [activeTab, setActiveTab] = useState<ChecklistTab>('ALL');
  const today = getTodayFormatted();

  const visibleTasks = useMemo(() => {
    const active = (tasks || []).filter(t => t && !t.isArchived);
    if (!searchQuery.trim()) return sortTasksByPriorityAndDate(active);
    const q = searchQuery.toLowerCase();
    return sortTasksByPriorityAndDate(
      active.filter(
        t =>
          t.title?.toLowerCase().includes(q) ||
          t.description?.toLowerCase().includes(q) ||
          t.subcategory?.toLowerCase().includes(q) ||
          t.assignedTo?.toLowerCase().includes(q) ||
          t.notes?.some(n => n.toLowerCase().includes(q))
      )
    );
  }, [tasks, searchQuery]);

  // Active tasks strictly for Today Task view: due today, no due date, or pending from earlier days.
  // Future-dated tasks (dueDate > today) are excluded from Today Task; Completed tasks live in the Completed tab.
  const todayActiveTasks = useMemo(
    () =>
      visibleTasks.filter(
        t =>
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED' &&
          (!t.dueDate || t.dueDate === today)
      ),
    [visibleTasks, today]
  );

  // Unfinished tasks carried over from earlier days (dueDate < today)
  const carriedOverPendingTasks = useMemo(
    () =>
      visibleTasks.filter(
        t =>
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED' &&
          Boolean(t.dueDate && t.dueDate < today)
      ),
    [visibleTasks, today]
  );

  // Combined active pool for Today Task (today + carried-over pending)
  const todayScopeTasks = useMemo(
    () => [...todayActiveTasks, ...carriedOverPendingTasks],
    [todayActiveTasks, carriedOverPendingTasks]
  );

  // All pending tasks within Today Task scope (carried-over past-due tasks + today's tasks marked PENDING/OVERDUE)
  const allPendingTasks = useMemo(
    () =>
      todayScopeTasks.filter(
        t =>
          Boolean(t.dueDate && t.dueDate < today) ||
          t.status === 'PENDING' ||
          t.status === 'OVERDUE'
      ),
    [todayScopeTasks, today]
  );

  const completedVisibleTasks = useMemo(
    () => visibleTasks.filter(t => t.status === 'COMPLETED'),
    [visibleTasks]
  );

  const upcomingCount = useMemo(
    () =>
      visibleTasks.filter(
        t =>
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED' &&
          Boolean(t.dueDate && t.dueDate > today)
      ).length,
    [visibleTasks, today]
  );

  // Filtered Today section list based on active tab
  const displayedTodayTasks = useMemo(() => {
    if (activeTab === 'COMPLETED') return completedVisibleTasks;
    if (activeTab === 'PENDING') {
      return todayActiveTasks.filter(t => t.status === 'PENDING' || t.status === 'OVERDUE');
    }
    let base = todayActiveTasks;
    if (activeTab === 'IMPORTANT') {
      base = base.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH');
    } else if (activeTab === 'NOTES') {
      base = base.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks)));
    }
    return base;
  }, [todayActiveTasks, completedVisibleTasks, activeTab]);

  // Filtered Pending (carried-over from earlier days) section list based on active tab
  const displayedPendingSectionTasks = useMemo(() => {
    if (activeTab === 'COMPLETED') return [];
    let base = carriedOverPendingTasks;
    if (activeTab === 'IMPORTANT') {
      base = base.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH');
    } else if (activeTab === 'NOTES') {
      base = base.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks)));
    }
    return base;
  }, [carriedOverPendingTasks, activeTab]);

  const counts = useMemo(() => ({
    all: todayScopeTasks.length,
    pending: allPendingTasks.length,
    important: todayScopeTasks.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH').length,
    notes: todayScopeTasks.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks))).length,
    completed: completedVisibleTasks.length
  }), [todayScopeTasks, allPendingTasks, completedVisibleTasks]);

  const renderChecklistRow = (task: Task, isCarriedOverPending = false) => {
    const isChecked = task.status === 'COMPLETED';
    const pill = getPastelStatusPill(task.status);
    const totalLoggedMins = (task.workSessions || []).reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const isTrackingThis = activeTimer?.taskId === task.id;

    return (
      <div
        key={task.id}
        className="group flex items-center justify-between gap-4 py-3.5 px-2 -mx-2 rounded-xl hover:bg-[#F7F8FC] dark:hover:bg-slate-900/60 transition-colors"
      >
        {/* Left: Checkbox + Task Title & Quiet Metadata */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateStatus(task.id, isChecked ? 'PENDING' : 'COMPLETED');
            }}
            aria-label={isChecked ? 'Mark task pending' : 'Mark task completed'}
            className={`w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isChecked
                ? 'bg-[#6C47FF] border border-[#6C47FF] text-white shadow-2xs'
                : 'bg-white dark:bg-slate-900 border border-[#D4D8E6] dark:border-slate-600 hover:border-[#6C47FF]'
            }`}
          >
            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
          </button>

          <div
            onClick={() => onSelectTask(task)}
            className="min-w-0 flex-1 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[14px] font-medium truncate transition-colors ${
                  isChecked
                    ? 'text-[#3C4257] dark:text-slate-400'
                    : 'text-[#1E2235] dark:text-slate-100 group-hover:text-[#6C47FF]'
                }`}
              >
                {task.title}
              </span>
              {isCarriedOverPending && !isChecked && (
                <span className="shrink-0 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  Pending
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
              <span>{task.subcategory || task.category.replace('_', ' ')}</span>
              {task.dueDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`tabular-nums ${isCarriedOverPending && !isChecked ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}`}>
                    {isCarriedOverPending && !isChecked ? `Pending from ${task.dueDate}` : task.dueDate}
                  </span>
                </>
              )}
              {totalLoggedMins > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#6C47FF] dark:text-indigo-400 font-medium tabular-nums">
                    {formatMinutesToReadable(totalLoggedMins)} worked
                  </span>
                </>
              )}
              {isTrackingThis && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-500 font-semibold">Recording now</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Start Timer + Pastel Status Selector */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onStartTimer && !isChecked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartTimer(task.id);
                onNavigateToView('DAILY_WORKING');
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 text-slate-400 hover:text-[#6C47FF] hover:bg-[#EEEBFF] dark:hover:bg-indigo-950/60 rounded-lg transition-all cursor-pointer"
              title="Start Daily Working timer for this task"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
            </button>
          )}

          <select
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onUpdateStatus(task.id, e.target.value as TaskStatus)}
            aria-label={`Change status for ${task.title}`}
            className={`appearance-none text-center min-w-[96px] px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 transition-colors ${pill.className}`}
          >
            <option value="NEW">New</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="COMPLETED">Completed</option>
            <option value="OVERDUE">Pending (Overdue)</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-3xl mx-auto py-2 pb-12 space-y-8">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-[#1A1D2B] dark:text-white">
            Today Task
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
            {today} · Showing only today&apos;s tasks &amp; pending carry-overs
          </p>
        </div>

        <button
          onClick={() => onNavigateToView('DAILY_WORKING')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Daily Working Log</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Reference-style Underline Tabs */}
      <div className="flex items-center gap-5 sm:gap-8 border-b border-[#ECEEF5] dark:border-slate-800 text-[13.5px] overflow-x-auto">
        <button
          onClick={() => setActiveTab('ALL')}
          className={`pb-3.5 px-1 flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'ALL'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 tabular-nums">
            {String(counts.all).padStart(2, '0')}
          </span>
          <span>Today</span>
        </button>

        <button
          onClick={() => setActiveTab('PENDING')}
          className={`pb-3.5 px-1 flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'PENDING'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 tabular-nums">
            {String(counts.pending).padStart(2, '0')}
          </span>
          <span>Pending</span>
        </button>

        <button
          onClick={() => setActiveTab('IMPORTANT')}
          className={`pb-3.5 px-1 flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'IMPORTANT'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <span>Important</span>
        </button>

        <button
          onClick={() => setActiveTab('NOTES')}
          className={`pb-3.5 px-1 flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'NOTES'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 tabular-nums">
            {String(counts.notes).padStart(2, '0')}
          </span>
          <span>Notes</span>
        </button>

        <button
          onClick={() => setActiveTab('COMPLETED')}
          className={`pb-3.5 px-1 flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'COMPLETED'
              ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
          }`}
        >
          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 tabular-nums">
            {String(counts.completed).padStart(2, '0')}
          </span>
          <span>Completed</span>
        </button>
      </div>

      {/* Main Checklist Section */}
      {visibleTasks.length === 0 ? (
        <div className="py-16 px-6 text-center rounded-2xl border border-dashed border-[#DCE0EE] dark:border-slate-800 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#1A1D2B] dark:text-white">
              Your task list is fresh and clean
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Add your first real task below or head to Daily Working to track start &amp; end hours — every entry saves automatically to your database.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              onClick={() => onQuickAdd()}
              className="px-4 py-2.5 bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Task</span>
            </button>
            <button
              onClick={() => onNavigateToView('DAILY_WORKING')}
              className="px-4 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#1A1D2B] dark:text-slate-200 text-xs font-semibold rounded-xl border border-[#ECEEF5] dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-4 h-4 text-[#6C47FF]" />
              <span>Open Daily Working</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-9">
          {/* Today's Tasks Section (or Completed list when Completed tab is active) */}
          <div className="space-y-1">
            {displayedTodayTasks.length === 0 ? (
              displayedPendingSectionTasks.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500">
                    {activeTab === 'COMPLETED'
                      ? 'No completed tasks yet. Check off any task to move it here.'
                      : activeTab === 'PENDING'
                        ? 'No pending tasks right now.'
                        : counts.completed > 0
                          ? `All caught up for today! ${counts.completed} completed task${counts.completed === 1 ? ' is' : 's are'} in the Completed tab.`
                          : 'No tasks scheduled for today.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {activeTab !== 'COMPLETED' && counts.completed > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('COMPLETED')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                      >
                        <span>View Completed ({counts.completed})</span>
                      </button>
                    )}
                    {activeTab !== 'COMPLETED' && upcomingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigateToView('CALENDAR')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F7F8FC] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-[#ECEEF5] dark:border-slate-700 transition-colors cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>View {upcomingCount} Upcoming</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : activeTab === 'PENDING' ? null : (
                <div className="py-4 text-xs text-slate-400 dark:text-slate-500">
                  No new tasks scheduled specifically for today — pending tasks from earlier days are listed below.
                </div>
              )
            ) : (
              displayedTodayTasks.map(task => renderChecklistRow(task, false))
            )}
          </div>

          {/* Pending Tasks Section (Unfinished tasks carried over from earlier days) */}
          {displayedPendingSectionTasks.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between pb-2.5 border-b border-amber-200/80 dark:border-amber-900/50">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h2 className="text-[17px] font-bold text-[#1A1D2B] dark:text-white tracking-tight">
                    Pending
                  </h2>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 tabular-nums">
                    {displayedPendingSectionTasks.length}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Carried over from earlier days
                </span>
              </div>

              <div className="space-y-1">
                {displayedPendingSectionTasks.map(task => renderChecklistRow(task, true))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
