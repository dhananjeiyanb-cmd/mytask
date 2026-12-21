import React, { useState, useMemo, useEffect } from 'react';
import {
  Check,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  X,
  Clock,
  MessageSquare,
  Paperclip,
  User,
  Calendar,
  Bell,
  ArrowUpRight,
  MessageCircle
} from 'lucide-react';
import { SwipeableRow } from './SwipeableRow';
import {
  Task,
  TaskFilterOptions,
  MainCategory,
  Priority,
  TaskStatus,
  CustomCategoryItem,
  ReminderItem,
  WhatsAppBirthdayConfig,
  AssigneeContact
} from '../types';
import {
  filterTasks,
  getTodayFormatted,
  sortTasksByPriorityAndDate,
  getAllCategories,
  getCategoryLabel
} from '../utils/taskUtils';
import {
  findLinkedTaskForReminder,
  getLocalTodayDateStr,
  getReminderOccurrenceInfo,
  isTaskEligibleReminder,
  REMINDER_RECURRENCE_SHORT_LABELS
} from '../utils/reminderUtils';
import {
  DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  buildWhatsAppShareUrl,
  getEffectiveWhatsAppNumber,
  getTaskWhatsAppContact,
  renderTaskWhatsAppMessage,
  renderWhatsAppMessageForReminder
} from '../utils/whatsappBirthdayUtils';
import { isBrandEquityReminderId } from '../utils/brandEquityReminders';
import { formatMinutesToReadable } from './DailyWorkingView';

interface MyTasksViewProps {
  tasks?: Task[];
  reminders?: ReminderItem[];
  onSelectTask: (task: Task) => void;
  onUpdateStatus: (taskId: string, newStatus: TaskStatus) => void;
  onToggleCompleteReminder?: (reminder: ReminderItem) => Promise<void>;
  onConvertReminderToFollowUp?: (reminder: ReminderItem) => Promise<Task | undefined>;
  onOpenReminders?: () => void;
  whatsappConfig?: WhatsAppBirthdayConfig;
  staffMaster?: AssigneeContact[];
  onUpdateCategory?: (taskId: string, newCategory: MainCategory) => void;
  customCategories?: CustomCategoryItem[];
  onAddCustomCategory?: (label: string) => Promise<CustomCategoryItem> | CustomCategoryItem;
  onQuickAdd: () => void;
  initialFilter?: string;
  onSnoozeTaskTomorrow?: (task: Task) => void;
  onSnoozeReminderTomorrow?: (reminder: ReminderItem) => void;
}

type SortKey = 'PRIORITY_DATE' | 'DUE_DATE' | 'NEWEST' | 'TITLE';

type AddCategoryTarget =
  | null
  | { mode: 'FILTER' }
  | { mode: 'TASK'; taskId: string; taskTitle: string };

function getPriorityStyle(priority: Priority): { label: string; className: string } {
  switch (priority) {
    case 'CRITICAL':
      return { label: 'Critical', className: 'text-rose-600 dark:text-rose-400 font-semibold' };
    case 'HIGH':
      return { label: 'High', className: 'text-amber-600 dark:text-amber-400 font-semibold' };
    case 'MEDIUM':
      return { label: 'Medium', className: 'text-slate-700 dark:text-slate-300 font-medium' };
    case 'LOW':
    default:
      return { label: 'Low', className: 'text-emerald-700 dark:text-emerald-400 font-medium' };
  }
}

function getStatusSelectClass(status: TaskStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/70';
    case 'IN_PROGRESS':
      return 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900/70';
    case 'OVERDUE':
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/70';
    case 'ON_HOLD':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    case 'CANCELLED':
      return 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/70 dark:text-slate-500 dark:border-slate-700';
    case 'NEW':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/70';
    case 'PENDING':
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/70';
  }
}

export const MyTasksView: React.FC<MyTasksViewProps> = ({
  tasks = [],
  reminders = [],
  onSelectTask,
  onUpdateStatus,
  onToggleCompleteReminder,
  onConvertReminderToFollowUp,
  onOpenReminders,
  whatsappConfig = DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  staffMaster = [],
  onUpdateCategory,
  customCategories = [],
  onAddCustomCategory,
  onQuickAdd,
  initialFilter,
  onSnoozeTaskTomorrow,
  onSnoozeReminderTomorrow
}) => {
  const safeTasks = tasks || [];
  const today = getTodayFormatted();
  const localToday = getLocalTodayDateStr();

  const [activeTab, setActiveTab] = useState<string>(initialFilter || 'ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('PRIORITY_DATE');
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [addCategoryTarget, setAddCategoryTarget] = useState<AddCategoryTarget>(null);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [isSavingCategory, setIsSavingCategory] = useState<boolean>(false);

  const allCategories = useMemo(
    () => getAllCategories(customCategories),
    [customCategories]
  );

  const handleConfirmAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed || !onAddCustomCategory || isSavingCategory) return;

    setIsSavingCategory(true);
    try {
      const created = await onAddCustomCategory(trimmed);
      if (addCategoryTarget?.mode === 'TASK' && onUpdateCategory) {
        onUpdateCategory(addCategoryTarget.taskId, created.id as MainCategory);
      } else if (addCategoryTarget?.mode === 'FILTER') {
        setCategoryFilter(created.id);
      }
      setNewCategoryName('');
      setAddCategoryTarget(null);
    } finally {
      setIsSavingCategory(false);
    }
  };

  useEffect(() => {
    setActiveTab(initialFilter || 'ALL');
  }, [initialFilter]);

  const toggleExpandRow = (taskId: string) => {
    setExpandedTaskIds(prev => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const hasActiveFilters =
    categoryFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setCategoryFilter('ALL');
    setPriorityFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  const sortedTasks = useMemo(() => {
    const filterOptions: TaskFilterOptions = {
      searchQuery,
      category: categoryFilter as MainCategory | 'ALL',
      priority: priorityFilter as Priority | 'ALL',
      status: activeTab === 'COMPLETED' ? 'COMPLETED' : (statusFilter as TaskStatus | 'ALL'),
      dueFilter: ['TODAY', 'TOMORROW', 'THIS_WEEK', 'UPCOMING', 'OVERDUE'].includes(activeTab)
        ? (activeTab as TaskFilterOptions['dueFilter'])
        : 'ALL',
      followUpOnly: activeTab === 'FOLLOW_UP'
    };

    let processed = filterTasks(safeTasks, filterOptions);

    if (activeTab === 'COMPLETED') {
      processed = processed.filter(t => t && t.status === 'COMPLETED');
    } else {
      if (statusFilter !== 'COMPLETED') {
        processed = processed.filter(t => t && t.status !== 'COMPLETED');
      }
      if (activeTab === 'ON_HOLD') {
        processed = processed.filter(t => t && t.status === 'ON_HOLD');
      } else if (activeTab === 'CRITICAL') {
        processed = processed.filter(t => t && t.priority === 'CRITICAL');
      }
    }

    if (sortBy === 'DUE_DATE') {
      return [...processed].sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
    }
    if (sortBy === 'NEWEST') {
      return [...processed].sort((a, b) => (b.createdDate || '').localeCompare(a.createdDate || ''));
    }
    if (sortBy === 'TITLE') {
      return [...processed].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return sortTasksByPriorityAndDate(processed);
  }, [safeTasks, searchQuery, categoryFilter, priorityFilter, statusFilter, activeTab, sortBy]);

  // Only GENERAL Reminders come into Tasks (never Special Days, Birthdays, Bills, or already-linked reminders)
  const eligibleReminders = useMemo(() => {
    return (reminders || [])
      .filter((r) => isTaskEligibleReminder(r) && !findLinkedTaskForReminder(safeTasks, r.id))
      .map((item) => ({
        item,
        info: getReminderOccurrenceInfo(item, localToday)
      }));
  }, [reminders, safeTasks, localToday]);

  const filteredReminders = useMemo(() => {
    if (['CRITICAL', 'ON_HOLD', 'FOLLOW_UP'].includes(activeTab)) return [];
    if (categoryFilter !== 'ALL' || priorityFilter !== 'ALL') return [];

    const q = searchQuery.trim().toLowerCase();

    const filtered = eligibleReminders.filter(({ item, info }) => {
      const isCompleted = Boolean(item.isCompleted);

      if (activeTab === 'COMPLETED') {
        if (!isCompleted) return false;
      } else {
        if (statusFilter === 'COMPLETED') {
          if (!isCompleted) return false;
        } else if (statusFilter === 'OVERDUE') {
          if (isCompleted || !info.isPast) return false;
        } else if (statusFilter === 'PENDING') {
          if (isCompleted) return false;
        } else if (statusFilter !== 'ALL') {
          return false;
        } else {
          if (isCompleted) return false;
        }

        if (activeTab === 'TODAY' && !info.isToday) return false;
        if (activeTab === 'TOMORROW' && !info.isTomorrow) return false;
        if (activeTab === 'THIS_WEEK' && (info.daysUntil < 0 || info.daysUntil > 6)) return false;
        if (activeTab === 'UPCOMING' && info.daysUntil <= 0) return false;
        if (activeTab === 'OVERDUE' && !info.isPast) return false;
      }

      if (q) {
        const haystack = [item.title, item.notes, item.date]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'NEWEST') {
        return (b.item.createdAt || '').localeCompare(a.item.createdAt || '');
      }
      if (sortBy === 'TITLE') {
        return (a.item.title || '').localeCompare(b.item.title || '');
      }
      return a.info.nextDate.localeCompare(b.info.nextDate);
    });
  }, [
    eligibleReminders,
    activeTab,
    categoryFilter,
    priorityFilter,
    statusFilter,
    searchQuery,
    sortBy
  ]);

  const tabCounts = useMemo(() => {
    const nonArchived = safeTasks.filter(t => t && !t.isArchived);
    const taskActive = nonArchived.filter(t => t.status !== 'COMPLETED').length;
    const taskCompleted = nonArchived.filter(t => t.status === 'COMPLETED').length;
    const taskDueToday = filterTasks(safeTasks, { searchQuery: '', dueFilter: 'TODAY' }).length;
    const taskOverdue = filterTasks(safeTasks, { searchQuery: '', dueFilter: 'OVERDUE' }).length;
    const critical = nonArchived.filter(t => t.status !== 'COMPLETED' && t.priority === 'CRITICAL').length;

    const remActive = eligibleReminders.filter(r => !r.item.isCompleted).length;
    const remCompleted = eligibleReminders.filter(r => Boolean(r.item.isCompleted)).length;
    const remDueToday = eligibleReminders.filter(r => !r.item.isCompleted && r.info.isToday).length;
    const remOverdue = eligibleReminders.filter(r => !r.item.isCompleted && r.info.isPast).length;

    return {
      active: taskActive + remActive,
      completed: taskCompleted + remCompleted,
      dueToday: taskDueToday + remDueToday,
      overdue: taskOverdue + remOverdue,
      critical
    };
  }, [safeTasks, eligibleReminders]);

  const totalDisplayedCount = sortedTasks.length + filteredReminders.length;

  const smartTabs: Array<{ id: string; label: string; count?: number }> = [
    { id: 'ALL', label: 'All Tasks', count: tabCounts.active },
    { id: 'TODAY', label: 'Due Today', count: tabCounts.dueToday || undefined },
    { id: 'TOMORROW', label: 'Tomorrow' },
    { id: 'THIS_WEEK', label: 'This Week' },
    { id: 'UPCOMING', label: 'Upcoming' },
    { id: 'OVERDUE', label: 'Overdue', count: tabCounts.overdue || undefined },
    ...(activeTab === 'CRITICAL' || tabCounts.critical > 0
      ? [{ id: 'CRITICAL', label: 'Critical', count: tabCounts.critical || undefined }]
      : []),
    { id: 'FOLLOW_UP', label: 'Follow-ups' },
    { id: 'ON_HOLD', label: 'On Hold' },
    { id: 'COMPLETED', label: 'Completed', count: tabCounts.completed }
  ];

  return (
    <div className="max-w-6xl mx-auto py-2 pb-14 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[#1A1D2B] dark:text-white">
            Task Management &amp; Smart Views
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Scan task details, priorities, assignees, and deadlines at a glance — click any row to inspect or update.
          </p>
        </div>

        <button
          type="button"
          onClick={onQuickAdd}
          className="px-4 py-2.5 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Task</span>
        </button>
      </div>

      {/* Smart View Underline Tabs */}
      <div className="flex items-center gap-5 sm:gap-6 border-b border-[#ECEEF5] dark:border-slate-800 text-[13px] overflow-x-auto custom-scrollbar">
        {smartTabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (statusFilter === 'COMPLETED' && tab.id !== 'COMPLETED') {
                  setStatusFilter('ALL');
                } else if (tab.id === 'COMPLETED' && statusFilter !== 'ALL') {
                  setStatusFilter('ALL');
                }
              }}
              className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
                isActive
                  ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    isActive
                      ? 'text-[#6C47FF] dark:text-indigo-400 font-bold'
                      : tab.id === 'OVERDUE'
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : tab.id === 'COMPLETED'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Flat Single-Line Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search title, description, owner, notes..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category */}
          <select
            value={categoryFilter}
            onChange={e => {
              if (e.target.value === '__ADD_NEW__') {
                setAddCategoryTarget({ mode: 'FILTER' });
                setNewCategoryName('');
                return;
              }
              setCategoryFilter(e.target.value);
            }}
            aria-label="Filter by category"
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            {allCategories.map(cat => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
            {onAddCustomCategory && (
              <option value="__ADD_NEW__">+ Add New Category...</option>
            )}
          </select>

          {/* Priority */}
          <select
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 cursor-pointer"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          {/* Status */}
          {activeTab !== 'COMPLETED' && (
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="NEW">New</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="OVERDUE">Overdue</option>
              <option value="COMPLETED">Completed</option>
            </select>
          )}

          {/* Sort */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortKey)}
            aria-label="Sort tasks"
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 cursor-pointer"
          >
            <option value="PRIORITY_DATE">Sort: Priority &amp; Due Date</option>
            <option value="DUE_DATE">Sort: Due Date (Soonest)</option>
            <option value="NEWEST">Sort: Recently Added</option>
            <option value="TITLE">Sort: Title (A–Z)</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-2 text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums shrink-0">
          Showing <span className="font-semibold text-slate-800 dark:text-slate-200">{totalDisplayedCount}</span>{' '}
          {filteredReminders.length > 0 ? 'item' : 'task'}
          {totalDisplayedCount === 1 ? '' : 's'}
        </div>
      </div>

      {/* Inline Add New Category Bar (triggered from filter or any row Category dropdown) */}
      {addCategoryTarget && onAddCustomCategory && (
        <form
          onSubmit={handleConfirmAddCategory}
          className="flex flex-col sm:flex-row sm:items-center gap-2.5 px-4 py-3 bg-[#F8F7FF] dark:bg-indigo-950/30 border border-[#D9D1FF] dark:border-indigo-900/70 rounded-xl"
        >
          <div className="text-xs font-semibold text-[#1A1D2B] dark:text-indigo-200 shrink-0">
            {addCategoryTarget.mode === 'TASK'
              ? `New category for "${addCategoryTarget.taskTitle.slice(0, 32)}${addCategoryTarget.taskTitle.length > 32 ? '…' : ''}"`
              : 'Add new category to dropdown'}
          </div>
          <input
            type="text"
            autoFocus
            value={newCategoryName}
            onChange={e => setNewCategoryName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                setAddCategoryTarget(null);
                setNewCategoryName('');
              }
            }}
            placeholder="e.g. Research Grants, NAAC Audit, Lab Work..."
            maxLength={60}
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#D9DDF0] dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={!newCategoryName.trim() || isSavingCategory}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-50 text-white transition-colors cursor-pointer"
            >
              {isSavingCategory ? 'Saving...' : 'Save to Database'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddCategoryTarget(null);
                setNewCategoryName('');
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Row-Based Task Table */}
      <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Desktop Column Headers */}
        <div className="hidden md:grid md:grid-cols-12 items-center gap-3 px-4 py-2.5 bg-[#F8F9FC] dark:bg-slate-800/60 border-b border-[#ECEEF5] dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
          <div className="col-span-5 pl-8">Task &amp; Details</div>
          <div className="col-span-2">Category</div>
          <div className="col-span-1">Priority</div>
          <div className="col-span-2">Due Date</div>
          <div className="col-span-2 text-right pr-7">Status</div>
        </div>

        {totalDisplayedCount === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[#1A1D2B] dark:text-white">
              {activeTab === 'COMPLETED'
                ? 'No completed tasks yet'
                : hasActiveFilters
                  ? 'No tasks match your current filters'
                  : 'No tasks in this view'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {activeTab === 'COMPLETED'
                ? 'When you mark any task as Completed, it moves here automatically.'
                : hasActiveFilters
                  ? 'Try clearing your search or filter selections to see all tasks.'
                  : 'Add a new task to start organizing deadlines, owners, and follow-up details.'}
            </p>
            <div className="pt-1 flex items-center justify-center gap-2.5">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Task</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F2F8] dark:divide-slate-800/90">
            {sortedTasks.map(task => {
              const isCompleted = task.status === 'COMPLETED';
              const isOverdue =
                !isCompleted &&
                task.status !== 'CANCELLED' &&
                (task.status === 'OVERDUE' || Boolean(task.dueDate && task.dueDate < today));
              const isDueToday = !isCompleted && task.dueDate === today;
              const isExpanded = Boolean(expandedTaskIds[task.id]);
              const priorityInfo = getPriorityStyle(task.priority);
              const totalMinutes = (task.workSessions || []).reduce(
                (acc, s) => acc + (s.durationMinutes || 0),
                0
              );
              const notesCount = task.notes?.length || 0;
              const attachmentsCount = task.attachments?.length || 0;
              const assigneeLabel = task.assignedTo || task.contact?.personName || '';
              const waContact = getTaskWhatsAppContact(task, staffMaster);
              const showTaskWa =
                !isCompleted &&
                Boolean(waContact.phone) &&
                Boolean(task.assignedTo || task.contact?.personName || task.followUpRequired);
              const taskWaHref = showTaskWa
                ? buildWhatsAppShareUrl(
                    waContact.phone,
                    renderTaskWhatsAppMessage(
                      task,
                      staffMaster,
                      whatsappConfig,
                      task.followUpRequired ? 'FOLLOW_UP' : 'ASSIGN'
                    )
                  )
                : '';

              return (
                <SwipeableRow
                  key={task.id}
                  rightLabel={isCompleted ? 'Undo' : 'Done'}
                  leftLabel="Tomorrow"
                  onSwipeRight={() => onUpdateStatus(task.id, isCompleted ? 'PENDING' : 'COMPLETED')}
                  onSwipeLeft={
                    !isCompleted && onSnoozeTaskTomorrow
                      ? () => onSnoozeTaskTomorrow(task)
                      : undefined
                  }
                >
                <div
                  className="transition-colors hover:bg-[#FAFBFD] dark:hover:bg-slate-800/40"
                >
                  {/* Primary Row */}
                  <div className="grid grid-cols-1 md:grid-cols-12 items-start md:items-center gap-3 px-4 py-3.5">
                    {/* Col 1–5: Checkbox + Expand + Task Title, Description & Quiet Metadata */}
                    <div className="md:col-span-5 flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          onUpdateStatus(task.id, isCompleted ? 'PENDING' : 'COMPLETED');
                        }}
                        aria-label={isCompleted ? `Mark ${task.title} pending` : `Mark ${task.title} completed`}
                        className={`mt-0.5 w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isCompleted
                            ? 'bg-[#6C47FF] border border-[#6C47FF] text-white'
                            : 'bg-white dark:bg-slate-900 border border-[#CFD5E5] dark:border-slate-600 hover:border-[#6C47FF]'
                        }`}
                      >
                        {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className={`text-left text-[13.5px] font-semibold leading-snug truncate cursor-pointer transition-colors ${
                              isCompleted
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-[#1A1D2B] dark:text-slate-100 hover:text-[#6C47FF] dark:hover:text-indigo-400'
                            }`}
                          >
                            {task.title}
                          </button>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                            {task.id}
                          </span>
                        </div>

                        {task.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {task.description}
                          </p>
                        )}

                        {/* Unboxed quiet metadata line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-400 dark:text-slate-500">
                          {assigneeLabel && (
                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                              <User className="w-3 h-3 text-slate-400" />
                              <span className="truncate max-w-[160px]">{assigneeLabel}</span>
                            </span>
                          )}
                          {task.relatedOrganization && (
                            <>
                              {assigneeLabel && <span aria-hidden="true">·</span>}
                              <span className="truncate max-w-[160px]">{task.relatedOrganization}</span>
                            </>
                          )}
                          {totalMinutes > 0 && (
                            <>
                              {(assigneeLabel || task.relatedOrganization) && <span aria-hidden="true">·</span>}
                              <span className="inline-flex items-center gap-1 text-[#6C47FF] dark:text-indigo-400 font-medium tabular-nums">
                                <Clock className="w-3 h-3" />
                                {formatMinutesToReadable(totalMinutes)}
                              </span>
                            </>
                          )}
                          {notesCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <MessageSquare className="w-3 h-3" />
                                {notesCount} note{notesCount === 1 ? '' : 's'}
                              </span>
                            </>
                          )}
                          {attachmentsCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Paperclip className="w-3 h-3" />
                                {attachmentsCount}
                              </span>
                            </>
                          )}
                          {task.followUpRequired && task.contact?.nextFollowUpDate && !isCompleted && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-medium tabular-nums">
                                Follow-up {task.contact.nextFollowUpDate}
                              </span>
                            </>
                          )}
                          {showTaskWa && taskWaHref && (
                            <>
                              <span aria-hidden="true">·</span>
                              <a
                                href={taskWaHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={e => e.stopPropagation()}
                                title={`Send WhatsApp reminder to ${waContact.name || assigneeLabel}`}
                                className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Col 6–7: Inline Category Dropdown & Subcategory */}
                    <div className="md:col-span-2 pl-8 md:pl-0 text-xs min-w-0">
                      {onUpdateCategory ? (
                        <select
                          value={task.category}
                          onClick={e => e.stopPropagation()}
                          onChange={e => {
                            if (e.target.value === '__ADD_NEW__') {
                              setAddCategoryTarget({
                                mode: 'TASK',
                                taskId: task.id,
                                taskTitle: task.title
                              });
                              setNewCategoryName('');
                              return;
                            }
                            onUpdateCategory(task.id, e.target.value as MainCategory);
                          }}
                          aria-label={`Change category for ${task.title}`}
                          className="w-full max-w-[175px] px-2 py-1 text-[11.5px] font-medium bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-700/80 hover:border-[#6C47FF]/60 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 cursor-pointer truncate transition-colors"
                        >
                          {allCategories.map(cat => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                          {!allCategories.some(c => c.id === task.category) && task.category && (
                            <option value={task.category}>
                              {getCategoryLabel(task.category, customCategories)}
                            </option>
                          )}
                          {onAddCustomCategory && (
                            <option value="__ADD_NEW__">+ Add New Category...</option>
                          )}
                        </select>
                      ) : (
                        <div className="font-medium text-slate-700 dark:text-slate-200 truncate">
                          {getCategoryLabel(task.category, customCategories)}
                        </div>
                      )}
                      {task.subcategory && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-1 pl-0.5">
                          {task.subcategory}
                        </div>
                      )}
                    </div>

                    {/* Col 8: Priority */}
                    <div className="md:col-span-1 pl-8 md:pl-0 text-xs">
                      <span className={priorityInfo.className}>{priorityInfo.label}</span>
                    </div>

                    {/* Col 9–10: Due Date */}
                    <div className="md:col-span-2 pl-8 md:pl-0 text-xs">
                      {task.dueDate ? (
                        <div className="space-y-0.5">
                          <div
                            className={`font-mono tabular-nums inline-flex items-center gap-1.5 ${
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : isDueToday
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Calendar className="w-3 h-3 opacity-70 shrink-0" />
                            <span>{task.dueDate}</span>
                          </div>
                          {isOverdue && (
                            <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              Overdue
                            </div>
                          )}
                          {isDueToday && !isOverdue && (
                            <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              Due today
                            </div>
                          )}
                          {isCompleted && task.completionDate && (
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                              Done {task.completionDate}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">No due date</span>
                      )}
                    </div>

                    {/* Col 11–12: Inline Status Dropdown + Expand Row Toggle */}
                    <div className="md:col-span-2 pl-8 md:pl-0 flex items-center md:justify-end gap-1.5">
                      <select
                        value={task.status}
                        onClick={e => e.stopPropagation()}
                        onChange={e => onUpdateStatus(task.id, e.target.value as TaskStatus)}
                        aria-label={`Change status for ${task.title}`}
                        className={`px-2.5 py-1.5 text-[11.5px] font-semibold rounded-lg border cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 transition-colors ${getStatusSelectClass(task.status)}`}
                      >
                        <option value="NEW">New</option>
                        <option value="PENDING">Pending</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="ON_HOLD">On Hold</option>
                        <option value="OVERDUE">Overdue</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => toggleExpandRow(task.id)}
                        aria-label={isExpanded ? 'Collapse task details' : 'Expand task details'}
                        aria-expanded={isExpanded}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
                        title={isExpanded ? 'Hide inline details' : 'Show full details inline'}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Inline Details Panel */}
                  {isExpanded && (
                    <div className="px-4 md:pl-12 pb-4 pt-1 bg-[#FAFBFD] dark:bg-slate-900/60 border-t border-dashed border-[#ECEEF5] dark:border-slate-800 text-xs space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2">
                        {/* Full Description & Notes */}
                        <div className="md:col-span-7 space-y-2.5">
                          <div>
                            <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-0.5">
                              Description
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                              {task.description || 'No description added.'}
                            </p>
                          </div>

                          {task.notes && task.notes.length > 0 && (
                            <div>
                              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1">
                                Notes ({task.notes.length})
                              </div>
                              <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc list-inside">
                                {task.notes.slice(-3).map((note, idx) => (
                                  <li key={idx} className="leading-relaxed">
                                    {note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        {/* Structured Metadata Column */}
                        <div className="md:col-span-5 space-y-2 text-[11.5px] text-slate-600 dark:text-slate-300">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                            <div>
                              <span className="text-slate-400 block">Created</span>
                              <span className="font-mono tabular-nums">{task.createdDate || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">Assigned To</span>
                              <span>{assigneeLabel || 'Unassigned'}</span>
                            </div>
                            {task.contact?.email && (
                              <div className="col-span-2">
                                <span className="text-slate-400 block">Contact Email</span>
                                <span className="font-mono">{task.contact.email}</span>
                              </div>
                            )}
                            {task.contact?.phone && (
                              <div>
                                <span className="text-slate-400 block">Contact Phone</span>
                                <span className="font-mono tabular-nums">{task.contact.phone}</span>
                              </div>
                            )}
                            {task.relatedEvent && (
                              <div className="col-span-2">
                                <span className="text-slate-400 block">Related Event</span>
                                <span>{task.relatedEvent}</span>
                              </div>
                            )}
                            {task.placement?.companyName && (
                              <div className="col-span-2">
                                <span className="text-slate-400 block">Company / Drive</span>
                                <span>
                                  {task.placement.companyName}
                                  {task.placement.placementStatus ? ` · ${task.placement.placementStatus}` : ''}
                                </span>
                              </div>
                            )}
                            {task.innovation?.eventName && (
                              <div className="col-span-2">
                                <span className="text-slate-400 block">Innovation Event</span>
                                <span>
                                  {task.innovation.eventName}
                                  {task.innovation.result ? ` · ${task.innovation.result}` : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 bg-[#EEEBFF] dark:bg-indigo-950/70 hover:opacity-90 rounded-lg transition-opacity cursor-pointer"
                            >
                              <span>Open Full Task Details</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                </SwipeableRow>
              );
            })}

            {filteredReminders.map(({ item, info }) => {
              const isCompleted = Boolean(item.isCompleted);
              const isOverdue = !isCompleted && info.isPast;
              const isDueToday = !isCompleted && info.isToday;
              const hideWhatsapp = isBrandEquityReminderId(item.id);
              const effectiveWa = getEffectiveWhatsAppNumber(item);
              const waHref = buildWhatsAppShareUrl(
                effectiveWa,
                renderWhatsAppMessageForReminder(item, whatsappConfig),
                whatsappConfig.defaultCountryCode
              );

              return (
                <SwipeableRow
                  key={`rem_${item.id}`}
                  rightLabel={isCompleted ? 'Undo' : 'Done'}
                  leftLabel="Tomorrow"
                  onSwipeRight={
                    onToggleCompleteReminder ? () => void onToggleCompleteReminder(item) : undefined
                  }
                  onSwipeLeft={
                    !isCompleted && onSnoozeReminderTomorrow
                      ? () => onSnoozeReminderTomorrow(item)
                      : undefined
                  }
                >
                <div
                  className="transition-colors hover:bg-[#FAFBFD] dark:hover:bg-slate-800/40"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 items-start md:items-center gap-3 px-4 py-3.5">
                    {/* Col 1–5: Checkbox + Title + Reminder Badge + Notes */}
                    <div className="md:col-span-5 flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          if (onToggleCompleteReminder) void onToggleCompleteReminder(item);
                        }}
                        aria-label={isCompleted ? `Mark ${item.title} active` : `Mark ${item.title} completed`}
                        className={`mt-0.5 w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isCompleted
                            ? 'bg-[#6C47FF] border border-[#6C47FF] text-white'
                            : 'bg-white dark:bg-slate-900 border border-[#CFD5E5] dark:border-slate-600 hover:border-[#6C47FF]'
                        }`}
                      >
                        {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenReminders?.()}
                            className={`text-left text-[13.5px] font-semibold leading-snug truncate cursor-pointer transition-colors ${
                              isCompleted
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-[#1A1D2B] dark:text-slate-100 hover:text-[#6C47FF] dark:hover:text-indigo-400'
                            }`}
                          >
                            {item.title}
                          </button>
                          <span className="inline-flex items-center gap-1 shrink-0 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-50 text-[#6C47FF] dark:bg-indigo-950/70 dark:text-indigo-300">
                            <Bell className="w-2.5 h-2.5" />
                            Reminder
                          </span>
                        </div>

                        {item.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {item.notes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-400 dark:text-slate-500">
                          <span>{item.allDay ? 'All day' : item.time || '09:00'}</span>
                          {item.recurrence !== 'NONE' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence]}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Col 6–7: Category */}
                    <div className="md:col-span-2 pl-8 md:pl-0 text-xs min-w-0">
                      <div className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        Reminder
                      </div>
                      {onOpenReminders && (
                        <button
                          type="button"
                          onClick={onOpenReminders}
                          className="text-[11px] text-[#6C47FF] dark:text-indigo-400 hover:underline mt-0.5 cursor-pointer"
                        >
                          Manage in Reminders
                        </button>
                      )}
                    </div>

                    {/* Col 8: Priority */}
                    <div className="md:col-span-1 pl-8 md:pl-0 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Scheduled</span>
                    </div>

                    {/* Col 9–10: Due Date */}
                    <div className="md:col-span-2 pl-8 md:pl-0 text-xs">
                      <div className="space-y-0.5">
                        <div
                          className={`font-mono tabular-nums inline-flex items-center gap-1.5 ${
                            isOverdue
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : isDueToday
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <Calendar className="w-3 h-3 opacity-70 shrink-0" />
                          <span>{info.nextDate}</span>
                        </div>
                        {isOverdue && (
                          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            Overdue
                          </div>
                        )}
                        {isDueToday && !isOverdue && (
                          <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            Due today
                          </div>
                        )}
                        {!isOverdue && !isDueToday && !isCompleted && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            {info.countdownLabel}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Col 11–12: Actions (Done / Follow-up / WhatsApp) */}
                    <div className="md:col-span-2 pl-8 md:pl-0 flex flex-wrap items-center md:justify-end gap-1.5">
                      {!isCompleted && !hideWhatsapp && onConvertReminderToFollowUp && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            void onConvertReminderToFollowUp(item);
                          }}
                          title="Move to Follow-ups"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-500 hover:text-amber-700 transition-colors cursor-pointer"
                        >
                          <ArrowUpRight className="w-3 h-3" />
                          Follow-up
                        </button>
                      )}
                      {!isCompleted && !hideWhatsapp && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          title="Send reminder on WhatsApp"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          if (onToggleCompleteReminder) void onToggleCompleteReminder(item);
                        }}
                        className={`px-2.5 py-1 text-[11.5px] font-semibold rounded-lg border cursor-pointer transition-colors ${
                          isCompleted
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/70'
                            : 'bg-amber-50 text-amber-800 border-amber-200/80 hover:bg-[#6C47FF] hover:text-white hover:border-[#6C47FF] dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/70'
                        }`}
                      >
                        {isCompleted ? 'Completed' : 'Mark Done'}
                      </button>
                    </div>
                  </div>
                </div>
                </SwipeableRow>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
