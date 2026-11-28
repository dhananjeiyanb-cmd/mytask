import React, { useState, useMemo } from 'react';
import {
  Check,
  Play,
  Plus,
  Clock,
  MoreHorizontal,
  ArrowRight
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

type ChecklistTab = 'ALL' | 'IMPORTANT' | 'NOTES' | 'COMPLETED';

function getPastelStatusPill(status: TaskStatus): { label: string; className: string } {
  switch (status) {
    case 'COMPLETED':
      return {
        label: 'Approved',
        className: 'bg-[#EEEBFF] text-[#6C47FF] dark:bg-indigo-950/70 dark:text-indigo-300'
      };
    case 'IN_PROGRESS':
      return {
        label: 'In Progress',
        className: 'bg-[#D9FCEB] text-[#0E9F6E] dark:bg-emerald-950/70 dark:text-emerald-300'
      };
    case 'OVERDUE':
      return {
        label: 'Overdue',
        className: 'bg-[#FFE4E6] text-[#E14B5A] dark:bg-rose-950/70 dark:text-rose-300'
      };
    case 'ON_HOLD':
      return {
        label: 'In Review',
        className: 'bg-[#FDE2E2] text-[#D14343] dark:bg-rose-950/60 dark:text-rose-300'
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
      };
    case 'NEW':
    case 'PENDING':
    default:
      return {
        label: 'Waiting',
        className: 'bg-[#F1F3F9] text-[#6B7280] dark:bg-slate-800 dark:text-slate-300'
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

  // Split tasks into Today/Primary section & Upcoming Tasks section (matching reference screenshot)
  const todayAndActiveTasks = useMemo(() => {
    let base = visibleTasks;
    if (activeTab === 'IMPORTANT') {
      base = visibleTasks.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH');
    } else if (activeTab === 'NOTES') {
      base = visibleTasks.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks)));
    } else if (activeTab === 'COMPLETED') {
      return visibleTasks.filter(t => t.status === 'COMPLETED');
    }
    // In ALL or IMPORTANT, show tasks due today/overdue/no-date/in-progress/completed in the main list
    return base.filter(t => !t.dueDate || t.dueDate <= today || t.status === 'IN_PROGRESS' || t.status === 'COMPLETED');
  }, [visibleTasks, activeTab, today]);

  const upcomingTasks = useMemo(() => {
    if (activeTab === 'COMPLETED') return [];
    let base = visibleTasks.filter(t => t.dueDate && t.dueDate > today && t.status !== 'COMPLETED' && t.status !== 'IN_PROGRESS');
    if (activeTab === 'IMPORTANT') {
      base = base.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH');
    } else if (activeTab === 'NOTES') {
      base = base.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks)));
    }
    return base;
  }, [visibleTasks, activeTab, today]);

  const counts = useMemo(() => ({
    all: visibleTasks.length,
    important: visibleTasks.filter(t => t.priority === 'CRITICAL' || t.priority === 'HIGH').length,
    notes: visibleTasks.filter(t => (t.notes && t.notes.length > 0) || (t.workSessions && t.workSessions.some(s => s.remarks))).length,
    completed: visibleTasks.filter(t => t.status === 'COMPLETED').length
  }), [visibleTasks]);

  const renderChecklistRow = (task: Task) => {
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
            <div
              className={`text-[14px] font-medium truncate transition-colors ${
                isChecked
                  ? 'text-[#3C4257] dark:text-slate-400'
                  : 'text-[#1E2235] dark:text-slate-100 group-hover:text-[#6C47FF]'
              }`}
            >
              {task.title}
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
              <span>{task.subcategory || task.category.replace('_', ' ')}</span>
              {task.dueDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{task.dueDate}</span>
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
            <option value="PENDING">Waiting</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">In Review</option>
            <option value="COMPLETED">Approved</option>
            <option value="OVERDUE">Overdue</option>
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
        <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-[#1A1D2B] dark:text-white">
          Today Task
        </h1>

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
      <div className="flex items-center gap-6 sm:gap-9 border-b border-[#ECEEF5] dark:border-slate-800 text-[13.5px] overflow-x-auto">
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
          <span>All</span>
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
          {/* Today & Active Tasks */}
          <div className="space-y-1">
            {todayAndActiveTasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No tasks in this tab right now.
              </div>
            ) : (
              todayAndActiveTasks.map(renderChecklistRow)
            )}
          </div>

          {/* Upcoming Tasks Section (matching screenshot's bottom section) */}
          {upcomingTasks.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#ECEEF5] dark:border-slate-800">
                <h2 className="text-[17px] font-bold text-[#1A1D2B] dark:text-white tracking-tight">
                  Upcoming Tasks
                </h2>
                <button
                  onClick={() => onNavigateToView('CALENDAR')}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                  title="View all upcoming tasks on Calendar"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                {upcomingTasks.map(renderChecklistRow)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
