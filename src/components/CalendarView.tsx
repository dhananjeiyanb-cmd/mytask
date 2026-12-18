import React, { useState } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  Filter,
  Sparkles,
  Plus,
  CheckCircle2,
  Circle,
  AlertCircle,
  User,
  Tag,
  Search,
  CheckSquare,
  ArrowRight,
  Droplets,
  Receipt,
  Cake,
  Star,
  Bell,
  CalendarCheck
} from 'lucide-react';
import { Task, TaskStatus, MainCategory, CustomCategoryItem, HabitItem, HabitLog, WaterLog, ReminderItem } from '../types';
import { getTodayFormatted, getPriorityBadgeStyle, getPriorityCardStyle, getAllCategories } from '../utils/taskUtils';
import { isHabitScheduledForDate } from '../utils/habitUtils';
import { doesReminderOccurOnDate, REMINDER_RECURRENCE_SHORT_LABELS } from '../utils/reminderUtils';
import { AcademicScheduleModal } from './AcademicScheduleModal';
import { BulkImportOptions, BulkImportResult } from './BulkRemindersUploadModal';
import { COMBINED_EVEN_SEM_2026_27_DATES } from '../utils/academicScheduleEven2026_27';
import { googleSignInForCalendar, getCachedAccessToken } from '../lib/googleCalendar';

interface CalendarViewProps {
  tasks?: Task[];
  reminders?: ReminderItem[];
  habits?: HabitItem[];
  habitLogs?: HabitLog[];
  waterLogs?: WaterLog[];
  waterTargetMl?: number;
  onOpenHabitTracker?: () => void;
  onOpenReminders?: () => void;
  onSelectTask: (task: Task) => void;
  onUpdateStatus?: (taskId: string, newStatus: TaskStatus) => void;
  onQuickAddForDate?: (dateStr: string) => void;
  onOpenGoogleCalendarModal?: () => void;
  onBulkImportReminders?: (
    items: ReminderItem[],
    options: BulkImportOptions
  ) => Promise<BulkImportResult>;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
  customCategories?: CustomCategoryItem[];
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  tasks = [],
  reminders = [],
  habits = [],
  habitLogs = [],
  waterLogs = [],
  waterTargetMl = 2500,
  onOpenHabitTracker,
  onOpenReminders,
  onSelectTask,
  onUpdateStatus,
  onQuickAddForDate,
  onOpenGoogleCalendarModal,
  onBulkImportReminders,
  onShowToast,
  customCategories = []
}) => {
  const allCategories = getAllCategories(customCategories);
  const todayStr = getTodayFormatted();
  const safeTasks = tasks || [];
  const safeReminders = reminders || [];

  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [viewType, setViewType] = useState<'MONTH' | 'WEEK' | 'DAY'>('MONTH');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<MainCategory | 'ALL'>('ALL');
  const [filterMode, setFilterMode] = useState<'SELECTED_DATE' | 'ALL_MONTH'>('SELECTED_DATE');
  const [isAcademicModalOpen, setIsAcademicModalOpen] = useState(false);

  const ensureGoogleToken = async (): Promise<string | null> => {
    const cached = getCachedAccessToken();
    if (cached) return cached;
    try {
      const res = await googleSignInForCalendar();
      return res?.accessToken || null;
    } catch (err: any) {
      onShowToast?.(err?.message || 'Google Calendar sign-in was cancelled.', 'error');
      return null;
    }
  };

  // Month navigation
  const handlePrev = () => {
    const d = new Date(currentDate);
    if (viewType === 'MONTH') {
      d.setMonth(d.getMonth() - 1);
    } else {
      d.setDate(d.getDate() - 7);
    }
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (viewType === 'MONTH') {
      d.setMonth(d.getMonth() + 1);
    } else {
      d.setDate(d.getDate() + 7);
    }
    setCurrentDate(d);
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentDate(now);
    setSelectedDateStr(getTodayFormatted());
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const calendarDays: (string | null)[] = [];
  if (viewType === 'MONTH') {
    for (let i = 0; i < firstDayOfMonth; i++) {
      calendarDays.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      calendarDays.push(dateStr);
    }
  } else if (viewType === 'WEEK') {
    // Week View: 7 days starting from Sunday
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(startOfWeek);
      dayDate.setDate(startOfWeek.getDate() + i);
      const dateStr = `${dayDate.getFullYear()}-${String(dayDate.getMonth() + 1).padStart(2, '0')}-${String(dayDate.getDate()).padStart(2, '0')}`;
      calendarDays.push(dateStr);
    }
  } else {
    calendarDays.push(selectedDateStr);
  }

  const getWaterForDate = (dateStr: string) =>
    waterLogs.filter((w) => w.date === dateStr).reduce((sum, w) => sum + w.amountMl, 0);

  const getHabitStatsForDate = (dateStr: string) => {
    const scheduled = habits.filter((h) => h.status === 'ACTIVE' && isHabitScheduledForDate(h, dateStr));
    const completed = scheduled.filter((h) =>
      habitLogs.some((l) => l.habitId === h.id && l.date === dateStr && l.status === 'COMPLETED')
    ).length;
    return { scheduled: scheduled.length, completed };
  };

  // Helper to filter tasks for a given date
  const getTasksForDate = (dateStr: string) => {
    return safeTasks.filter(t => {
      if (!t || t.isArchived) return false;
      const matchesDate = (
        t.dueDate === dateStr || 
        t.startDate === dateStr || 
        t.reminderDate === dateStr || 
        t.contact?.nextFollowUpDate === dateStr
      );
      if (!matchesDate) return false;

      // Category filter
      if (selectedCategory !== 'ALL' && t.category !== selectedCategory) return false;

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = t.title?.toLowerCase().includes(q);
        const matchesSub = t.subcategory?.toLowerCase().includes(q);
        const matchesAssigned = t.assignedTo?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesSub && !matchesAssigned) return false;
      }

      return true;
    });
  };

  // Helper to get Bills, Birthdays, Special Days & Reminders occurring on a given date (supports Monthly, Bi-Monthly, Quarterly, Half-Yearly, Yearly)
  const getRemindersForDate = (dateStr: string) => {
    return safeReminders.filter((r) => {
      if (!r || r.isCompleted) return false;
      if (!doesReminderOccurOnDate(r, dateStr)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [r.title, r.personName, r.billCategory, r.amount, r.relation, r.notes]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  };

  // Get reminders occurring on any day of the currently displayed month (multi-day spans listed once)
  const getRemindersForCurrentMonth = (): Array<{ reminder: ReminderItem; dateStr: string }> => {
    const matches: Array<{ reminder: ReminderItem; dateStr: string }> = [];
    const seenSpanOrOneTimeIds = new Set<string>();
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayItems = getRemindersForDate(dateStr);
      for (const rem of dayItems) {
        const hasSpan = Boolean(rem.endDate && rem.endDate > rem.date);
        if (hasSpan || !rem.recurrence || rem.recurrence === 'NONE') {
          if (seenSpanOrOneTimeIds.has(rem.id)) continue;
          seenSpanOrOneTimeIds.add(rem.id);
        }
        matches.push({ reminder: rem, dateStr });
      }
    }
    return matches;
  };

  const selectedDateReminders = getRemindersForDate(selectedDateStr);
  const sideListReminders =
    filterMode === 'SELECTED_DATE'
      ? selectedDateReminders.map((r) => ({ reminder: r, dateStr: selectedDateStr }))
      : getRemindersForCurrentMonth();

  // Get tasks to display on the side list
  const sideListTasks = filterMode === 'SELECTED_DATE'
    ? getTasksForDate(selectedDateStr)
    : safeTasks.filter(t => {
        if (!t || t.isArchived) return false;
        // Check if task belongs to current month view
        const tDate = t.dueDate || t.startDate || t.reminderDate;
        if (!tDate) return false;
        const matchesMonth = tDate.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`);
        if (!matchesMonth) return false;
        if (selectedCategory !== 'ALL' && t.category !== selectedCategory) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return t.title?.toLowerCase().includes(q) || t.subcategory?.toLowerCase().includes(q);
        }
        return true;
      });

  // Format date readable
  const formatReadableDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            Calendar & Task List View
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Select any calendar date on the left to view, manage, and quickly add tasks for that day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBulkImportReminders && (
            <button
              onClick={() => setIsAcademicModalOpen(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>Even Sem 2026–27 Dates ({COMBINED_EVEN_SEM_2026_27_DATES.length})</span>
            </button>
          )}

          {onOpenGoogleCalendarModal && (
            <button
              onClick={onOpenGoogleCalendarModal}
              className="px-3.5 py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Google Calendar Daily Reminders</span>
            </button>
          )}

          {/* Month / Week / Day Switcher */}
          <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 flex text-xs font-bold">
            <button
              onClick={() => setViewType('MONTH')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                viewType === 'MONTH' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setViewType('WEEK')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                viewType === 'WEEK' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Week
            </button>
            <button
              onClick={() => setViewType('DAY')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                viewType === 'DAY' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Day
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Month Navigation Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        
        {/* Month Navigator */}
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={handlePrev}
              className="p-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer text-slate-700 dark:text-slate-200 shadow-2xs"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-3.5 py-2 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-xs font-bold cursor-pointer"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              className="p-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer text-slate-700 dark:text-slate-200 shadow-2xs"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <span className="font-black text-base sm:text-lg text-slate-900 dark:text-slate-100 pl-2">
            {monthNames[month]} {year}
          </span>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as any)}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            {allCategories.map(cat => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

      </div>

      {/* Split View: Calendar on Left, Task List on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Side: Calendar Grid (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 shadow-xs">
          
          {/* Days Header */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase pb-2.5 border-b border-slate-200 dark:border-slate-700">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5 pt-2">
            {calendarDays.map((dateStr, idx) => {
              if (!dateStr) {
                return (
                  <div key={`empty-cell-${idx}`} className="h-24 sm:h-28 bg-slate-50/40 dark:bg-slate-900/10 rounded-xl" />
                );
              }

              const isToday = dateStr === todayStr;
              const isSelected = dateStr === selectedDateStr;
              const dayNum = dateStr.split('-')[2];
              const dateTasks = getTasksForDate(dateStr);
              const dateReminders = getRemindersForDate(dateStr);
              const totalCellItems = dateTasks.length + dateReminders.length;

              const hasCritical = dateTasks.some(t => t.priority === 'CRITICAL');
              const hasHigh = dateTasks.some(t => t.priority === 'HIGH');
              const hasBill = dateReminders.some(r => r.type === 'BILL');

              return (
                <div
                  key={`day-cell-${dateStr}-${idx}`}
                  onClick={() => setSelectedDateStr(dateStr)}
                  className={`h-24 sm:h-28 p-1.5 border rounded-xl flex flex-col justify-between transition-all cursor-pointer overflow-hidden relative group ${
                    isSelected
                      ? 'bg-indigo-100/90 dark:bg-indigo-950/80 border-indigo-600 ring-2 ring-indigo-500 shadow-md z-10'
                      : isToday 
                        ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600 hover:border-indigo-400' 
                        : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/80 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                  }`}
                >
                  {/* Top Bar: Day Number & Task/Reminder Badge */}
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isToday 
                          ? 'bg-blue-600 text-white' 
                          : 'text-slate-800 dark:text-slate-200'
                    }`}>
                      {parseInt(dayNum, 10)}
                    </span>

                    {totalCellItems > 0 && (
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full ${
                        hasCritical 
                          ? 'bg-red-500 text-white' 
                          : hasBill
                            ? 'bg-teal-600 text-white'
                            : hasHigh 
                              ? 'bg-amber-500 text-white' 
                              : 'bg-indigo-600 text-white'
                      }`}>
                        {totalCellItems}
                      </span>
                    )}
                  </div>

                  {/* Bills, Reminders & Task Previews */}
                  <div className="flex-1 overflow-y-auto space-y-1 my-1 custom-scrollbar">
                    {dateReminders.slice(0, 2).map((r) => (
                      <div
                        key={`rem-${r.id}`}
                        className={`px-1 py-0.5 rounded text-[9px] font-semibold truncate ${
                          r.type === 'BILL'
                            ? 'bg-teal-600/90 text-white'
                            : r.type === 'BIRTHDAY'
                            ? 'bg-rose-500/90 text-white'
                            : r.type === 'SPECIAL_DAY'
                            ? 'bg-amber-500/90 text-white'
                            : 'bg-purple-500/90 text-white'
                        }`}
                        title={`${r.type === 'BILL' ? 'Bill: ' : ''}${r.title}${r.amount ? ` (${r.amount})` : ''}`}
                      >
                        {r.type === 'BILL' ? `₹ ${r.title}` : r.title}
                      </div>
                    ))}
                    {dateTasks.slice(0, Math.max(0, 2 - Math.min(2, dateReminders.length))).map((t) => (
                      <div
                        key={t.id}
                        className={`px-1 py-0.5 rounded text-[9px] font-semibold truncate ${
                          t.priority === 'CRITICAL'
                            ? 'bg-red-500/90 text-white'
                            : t.status === 'COMPLETED'
                              ? 'bg-emerald-600/80 text-white line-through'
                              : 'bg-indigo-200/80 text-indigo-950 dark:bg-indigo-900/80 dark:text-indigo-100'
                        }`}
                        title={t.title}
                      >
                        {t.title}
                      </div>
                    ))}
                    {totalCellItems > 2 && (
                      <div className="text-[9px] font-bold text-slate-500 dark:text-slate-400 pl-0.5">
                        +{totalCellItems - 2} more
                      </div>
                    )}
                  </div>

                  {/* Indicator footer */}
                  <div className="flex items-center justify-end gap-1">
                    {hasBill && <span className="w-1.5 h-1.5 rounded-full bg-teal-500" title="Recurring bill due" />}
                    {hasCritical && <span className="w-1.5 h-1.5 rounded-full bg-red-500" />}
                    {hasHigh && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* Right Side: Selected Date Task Details & Quick Add (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-5 shadow-xs space-y-4">
          
          {/* Header Box for Selected Date */}
          <div className="p-4 bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 text-white rounded-2xl shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-black tracking-wider text-indigo-200 bg-white/10 px-2.5 py-0.5 rounded-full">
                {selectedDateStr === todayStr ? 'Today' : 'Selected Date'}
              </span>
              <span className="text-xs font-bold bg-white/20 text-white px-2.5 py-0.5 rounded-full">
                {getTasksForDate(selectedDateStr).length} Task{getTasksForDate(selectedDateStr).length === 1 ? '' : 's'}
                {selectedDateReminders.length > 0 ? ` · ${selectedDateReminders.length} Bill/Rem` : ''}
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black text-white">
              {formatReadableDate(selectedDateStr)}
            </h2>

            {/* Quick Add Buttons for this date */}
            <div className="flex items-center gap-2 mt-2">
              {onQuickAddForDate && (
                <button
                  onClick={() => onQuickAddForDate(selectedDateStr)}
                  className="flex-1 py-2.5 px-3 bg-white hover:bg-slate-50 text-indigo-900 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.99]"
                >
                  <Plus className="w-4 h-4 text-indigo-600 font-bold" />
                  <span>Add Task ({selectedDateStr.split('-').slice(1).join('/')})</span>
                </button>
              )}
              {onOpenReminders && (
                <button
                  onClick={onOpenReminders}
                  className="py-2.5 px-3 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Bills &amp; Reminders</span>
                </button>
              )}
            </div>
          </div>

          {/* Habit & Hydration Summary for Selected Date */}
          {(habits.length > 0 || waterLogs.length > 0) && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 tabular-nums">
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Habits: {getHabitStatsForDate(selectedDateStr).completed}/{getHabitStatsForDate(selectedDateStr).scheduled}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400">
                  <Droplets className="w-3.5 h-3.5" />
                  Water: {getWaterForDate(selectedDateStr)} / {waterTargetMl} ml
                </span>
              </div>
              {onOpenHabitTracker && (
                <button
                  type="button"
                  onClick={onOpenHabitTracker}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                >
                  Open Habit Tracker
                </button>
              )}
            </div>
          )}

          {/* Mode Switcher Pills: Selected Date vs All Month */}
          <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-900 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setFilterMode('SELECTED_DATE')}
              className={`flex-1 py-1.5 rounded-lg text-center cursor-pointer transition-colors ${
                filterMode === 'SELECTED_DATE' 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Selected Date ({getTasksForDate(selectedDateStr).length + selectedDateReminders.length})
            </button>
            <button
              onClick={() => setFilterMode('ALL_MONTH')}
              className={`flex-1 py-1.5 rounded-lg text-center cursor-pointer transition-colors ${
                filterMode === 'ALL_MONTH' 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              All Month ({sideListTasks.length + (filterMode === 'ALL_MONTH' ? sideListReminders.length : getRemindersForCurrentMonth().length)})
            </button>
          </div>

          {/* Recurring Bills & Reminders for Selected Date / Month */}
          {sideListReminders.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5" />
                  Bills &amp; Reminders ({sideListReminders.length})
                </span>
                {onOpenReminders && (
                  <button
                    type="button"
                    onClick={onOpenReminders}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Manage Reminders
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {sideListReminders.map(({ reminder, dateStr }) => {
                  const isBill = reminder.type === 'BILL';
                  const isBday = reminder.type === 'BIRTHDAY';
                  const isSpl = reminder.type === 'SPECIAL_DAY';
                  return (
                    <div
                      key={`${reminder.id}-${dateStr}`}
                      onClick={onOpenReminders}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        isBill
                          ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/70 hover:border-teal-400'
                          : isBday
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 hover:border-rose-400'
                          : isSpl
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 hover:border-amber-400'
                          : 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/70 hover:border-purple-400'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {isBill ? (
                          <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                        ) : isBday ? (
                          <Cake className="w-4 h-4 text-rose-500" />
                        ) : isSpl ? (
                          <Star className="w-4 h-4 text-amber-500" />
                        ) : (
                          <Bell className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {isBday ? reminder.personName || reminder.title : reminder.title}
                          </h4>
                          {reminder.amount && (
                            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
                              {reminder.amount}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span>
                            {reminder.endDate && reminder.endDate > reminder.date
                              ? `${reminder.date} → ${reminder.endDate}`
                              : dateStr}
                          </span>
                          <span>·</span>
                          <span className="font-medium">
                            {REMINDER_RECURRENCE_SHORT_LABELS[reminder.recurrence] || reminder.recurrence}
                          </span>
                          {reminder.billCategory && (
                            <>
                              <span>·</span>
                              <span>{reminder.billCategory}</span>
                            </>
                          )}
                          {reminder.googleCalendarEventId && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-semibold ml-auto">
                              <CalendarCheck className="w-3 h-3" />
                              Synced
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Side Task Cards List */}
          <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar pr-1">
            {sideListTasks.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
                <div className="w-10 h-10 mx-auto rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    No tasks found for {filterMode === 'SELECTED_DATE' ? formatReadableDate(selectedDateStr) : 'this month'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Click the button below to quickly add task details for this date!
                  </p>
                </div>
                {onQuickAddForDate && (
                  <button
                    onClick={() => onQuickAddForDate(selectedDateStr)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Task Now
                  </button>
                )}
              </div>
            ) : (
              sideListTasks.map((t) => {
                const isCompleted = t.status === 'COMPLETED';

                return (
                  <div
                    key={t.id}
                    className={`p-3.5 rounded-xl border transition-all space-y-2 relative group hover:shadow-md cursor-pointer ${
                      isCompleted
                        ? 'bg-slate-50/80 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
                        : getPriorityCardStyle(t.priority)
                    }`}
                    onClick={() => onSelectTask(t)}
                  >
                    <div className="flex items-start gap-2.5">
                      {/* Checkbox toggle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onUpdateStatus) {
                            onUpdateStatus(t.id, isCompleted ? 'PENDING' : 'COMPLETED');
                          }
                        }}
                        className={`mt-0.5 p-0.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer shrink-0`}
                        title={isCompleted ? 'Mark as Pending' : 'Mark as Completed'}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400 hover:text-indigo-600" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-slate-400">{t.id}</span>
                          <span className={`text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-md ${getPriorityBadgeStyle(t.priority)}`}>
                            {t.priority}
                          </span>
                        </div>

                        <h4 className={`text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 ${
                          isCompleted ? 'line-through text-slate-400 dark:text-slate-500' : ''
                        }`}>
                          {t.title}
                        </h4>

                        {/* Category & Assignee metadata */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 rounded-md text-slate-700 dark:text-slate-300 font-medium">
                            {t.category.replace('_', ' ')}
                          </span>

                          {t.assignedTo && (
                            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              <User className="w-3 h-3 text-slate-400" />
                              {t.assignedTo}
                            </span>
                          )}

                          {t.dueDate && (
                            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 ml-auto">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {t.dueDate}
                            </span>
                          )}
                        </div>

                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

        </div>

      </div>

      {onBulkImportReminders && (
        <AcademicScheduleModal
          isOpen={isAcademicModalOpen}
          onClose={() => setIsAcademicModalOpen(false)}
          existingReminders={safeReminders}
          googleToken={getCachedAccessToken()}
          onEnsureGoogleToken={ensureGoogleToken}
          onImportReminders={onBulkImportReminders}
          onShowToast={onShowToast || (() => {})}
        />
      )}

    </div>
  );
};
