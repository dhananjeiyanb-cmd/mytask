import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  SkipForward,
  Clock,
  Pause,
  Play,
  Archive,
  Trash2,
  Edit3,
  Flame,
  ChevronDown,
  ChevronUp,
  Bell,
  X,
  MessageSquare
} from 'lucide-react';
import {
  HabitCategory,
  HabitItem,
  HabitLog,
  HabitScheduleType,
  HabitStatus
} from '../../types';
import {
  DAY_LABELS_SHORT,
  HABIT_CATEGORIES,
  HABIT_COLOR_PRESETS,
  HABIT_ICON_KEYS,
  HabitStats,
  formatHHMM,
  isHabitScheduledForDate
} from '../../utils/habitUtils';

interface HabitsManagerTabProps {
  habits: HabitItem[];
  habitLogs: HabitLog[];
  statsByHabitId: Record<string, HabitStats>;
  todayStr: string;
  clockFormat: '12H' | '24H';
  onSaveHabit: (habit: HabitItem) => void;
  onDeleteHabit: (habitId: string) => void;
  onCompleteHabit: (habit: HabitItem, notes?: string) => void;
  onSkipHabitToday: (habit: HabitItem, notes?: string) => void;
  onSnoozeHabit: (habit: HabitItem, minutes: number) => void;
  openCreateModalSignal?: number;
}

const EMPTY_FORM = (todayStr: string): Omit<HabitItem, 'id'> => ({
  name: '',
  description: '',
  category: 'Health & Fitness',
  icon: 'Sparkles',
  color: '#0284c7',
  startDate: todayStr,
  targetFrequency: 1,
  scheduleType: 'DAILY',
  specificDays: [0, 1, 2, 3, 4, 5, 6],
  reminderEnabled: true,
  reminderTime: '08:00',
  reminderIntervalMinutes: undefined,
  startTime: '07:00',
  endTime: '21:00',
  goalDurationDays: 30,
  status: 'ACTIVE',
  soundEnabled: true
});

export const HabitsManagerTab: React.FC<HabitsManagerTabProps> = ({
  habits,
  habitLogs,
  statsByHabitId,
  todayStr,
  clockFormat,
  onSaveHabit,
  onDeleteHabit,
  onCompleteHabit,
  onSkipHabitToday,
  onSnoozeHabit,
  openCreateModalSignal
}) => {
  const [categoryFilter, setCategoryFilter] = useState<HabitCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<HabitStatus | 'ALL'>('ACTIVE');
  const [showModal, setShowModal] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitItem | null>(null);
  const [form, setForm] = useState<Omit<HabitItem, 'id'>>(() => EMPTY_FORM(todayStr));
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [snoozeMenuId, setSnoozeMenuId] = useState<string | null>(null);

  React.useEffect(() => {
    if (openCreateModalSignal && openCreateModalSignal > 0) {
      setEditingHabit(null);
      setForm(EMPTY_FORM(todayStr));
      setShowModal(true);
    }
  }, [openCreateModalSignal, todayStr]);

  const todayLogsByHabit = useMemo(() => {
    const map = new Map<string, HabitLog>();
    for (const log of habitLogs) {
      if (log.date === todayStr) map.set(log.habitId, log);
    }
    return map;
  }, [habitLogs, todayStr]);

  const filteredHabits = useMemo(() => {
    return habits
      .filter((h) => (statusFilter === 'ALL' ? true : h.status === statusFilter))
      .filter((h) => (categoryFilter === 'ALL' ? true : h.category === categoryFilter))
      .sort((a, b) => (a.reminderTime || '23:59').localeCompare(b.reminderTime || '23:59'));
  }, [habits, statusFilter, categoryFilter]);

  const openCreate = () => {
    setEditingHabit(null);
    setForm(EMPTY_FORM(todayStr));
    setShowModal(true);
  };

  const openEdit = (habit: HabitItem) => {
    setEditingHabit(habit);
    setForm({
      name: habit.name,
      description: habit.description || '',
      category: habit.category,
      icon: habit.icon || 'Sparkles',
      color: habit.color || '#0284c7',
      startDate: habit.startDate || todayStr,
      targetFrequency: habit.targetFrequency || 1,
      scheduleType: habit.scheduleType || 'DAILY',
      specificDays: habit.specificDays?.length ? habit.specificDays : [0, 1, 2, 3, 4, 5, 6],
      reminderEnabled: habit.reminderEnabled,
      reminderTime: habit.reminderTime || '08:00',
      reminderIntervalMinutes: habit.reminderIntervalMinutes,
      startTime: habit.startTime || '07:00',
      endTime: habit.endTime || '21:00',
      goalDurationDays: habit.goalDurationDays || 30,
      status: habit.status,
      soundEnabled: habit.soundEnabled !== false
    });
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const nowIso = new Date().toISOString();
    const habitObj: HabitItem = {
      id: editingHabit ? editingHabit.id : `HAB_${Date.now()}`,
      ...form,
      name: form.name.trim(),
      description: form.description.trim(),
      createdAt: editingHabit?.createdAt || nowIso,
      updatedAt: nowIso
    };
    onSaveHabit(habitObj);
    setShowModal(false);
    setEditingHabit(null);
  };

  const toggleDay = (d: number) => {
    const has = form.specificDays.includes(d);
    const next = has
      ? form.specificDays.filter((x) => x !== d)
      : [...form.specificDays, d].sort((a, b) => a - b);
    setForm({ ...form, specificDays: next.length > 0 ? next : [d] });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as HabitCategory | 'ALL')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            aria-label="Filter habits by category"
          >
            <option value="ALL">All 12 Categories</option>
            {HABIT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
            {(['ACTIVE', 'PAUSED', 'ARCHIVED', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Habit
        </button>
      </div>

      {/* Habits Rows List */}
      {filteredHabits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No habits in this view yet.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Create habits for walking, reading, sleep schedule, meditation, exercise, or any custom goal.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Your First Habit
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredHabits.map((habit) => {
            const todayLog = todayLogsByHabit.get(habit.id);
            const stats = statsByHabitId[habit.id];
            const isCompletedToday = todayLog?.status === 'COMPLETED';
            const isSkippedToday = todayLog?.status === 'SKIPPED';
            const scheduledToday = isHabitScheduledForDate(habit, todayStr);
            const isExpanded = expandedHabitId === habit.id;
            const historyLogs = habitLogs
              .filter((l) => l.habitId === habit.id)
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 14);

            return (
              <div key={habit.id} className="p-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Left: Color dot, Name, Metadata */}
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: habit.color || '#0284c7' }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {habit.name}
                        </span>
                        {isCompletedToday && (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Completed today
                            {todayLog?.completedAtIso
                              ? ` · ${new Date(todayLog.completedAtIso).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}`
                              : ''}
                          </span>
                        )}
                        {isSkippedToday && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Skipped today
                          </span>
                        )}
                        {!scheduledToday && habit.status === 'ACTIVE' && (
                          <span className="text-[11px] text-slate-400">Rest day</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{habit.category}</span>
                        <span>·</span>
                        <span>
                          {habit.scheduleType === 'DAILY'
                            ? 'Daily'
                            : habit.specificDays.map((d) => DAY_LABELS_SHORT[d]).join(', ')}
                        </span>
                        {habit.reminderEnabled && habit.reminderTime && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Bell className="w-3 h-3" />
                              {formatHHMM(habit.reminderTime, clockFormat)}
                              {habit.reminderIntervalMinutes
                                ? ` (every ${habit.reminderIntervalMinutes}m)`
                                : ''}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                          <Flame className="w-3 h-3 text-amber-500" />
                          {stats?.currentStreak ?? 0}d streak
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">{stats?.weeklyConsistency ?? 0}% 7d</span>
                      </div>
                      {habit.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                          {habit.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {habit.status === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onCompleteHabit(habit, noteInputs[habit.id])}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            isCompletedToday
                              ? 'bg-emerald-600 text-white'
                              : 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isCompletedToday ? 'Done' : 'Complete'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onSkipHabitToday(habit, noteInputs[habit.id])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          title="Skip today"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          Skip
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setSnoozeMenuId(snoozeMenuId === habit.id ? null : habit.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Snooze
                          </button>
                          {snoozeMenuId === habit.id && (
                            <div className="absolute right-0 mt-1 w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-20 py-1">
                              {[5, 10, 15].map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => {
                                    onSnoozeHabit(habit, mins);
                                    setSnoozeMenuId(null);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 tabular-nums"
                                >
                                  Snooze {mins} min
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(habit)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Edit habit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveHabit({
                          ...habit,
                          status: habit.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED'
                        })
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={habit.status === 'PAUSED' ? 'Resume habit' : 'Pause habit'}
                    >
                      {habit.status === 'PAUSED' ? (
                        <Play className="w-3.5 h-3.5" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveHabit({
                          ...habit,
                          status: habit.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED'
                        })
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={habit.status === 'ARCHIVED' ? 'Unarchive habit' : 'Archive habit'}
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Delete habit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedHabitId(isExpanded ? null : habit.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Notes & Completion History"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Notes & Completion History */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex items-center gap-2 flex-1">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          value={noteInputs[habit.id] ?? todayLog?.notes ?? ''}
                          onChange={(e) =>
                            setNoteInputs({ ...noteInputs, [habit.id]: e.target.value })
                          }
                          placeholder="Add today's completion note (e.g., 30 min brisk walk, felt energized)..."
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onCompleteHabit(habit, noteInputs[habit.id] ?? todayLog?.notes)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                      >
                        Save Note & Mark Complete
                      </button>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                        Recent Completion History ({stats?.totalCompletedDays ?? 0} total days · Longest streak {stats?.longestStreak ?? 0}d)
                      </div>
                      {historyLogs.length === 0 ? (
                        <p className="text-xs text-slate-400">No completion entries recorded yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {historyLogs.map((entry) => (
                            <div
                              key={entry.id}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                  {entry.date}
                                </span>
                                {entry.notes && (
                                  <span className="text-slate-500 dark:text-slate-400 block truncate">
                                    {entry.notes}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  entry.status === 'COMPLETED'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : entry.status === 'SKIPPED'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-600'
                                }`}
                              >
                                {entry.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Habit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingHabit ? 'Edit Habit' : 'Create New Habit'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Habit Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Morning Brisk Walk 30 mins"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Why this habit matters and how you measure completion"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as HabitCategory })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {HABIT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Icon Style
                  </label>
                  <select
                    value={form.icon}
                    onChange={(e) => setForm({ ...form, icon: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {HABIT_ICON_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {key}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Accent Color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {HABIT_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setForm({ ...form, color: c.id })}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          form.color === c.id
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.id }}
                        title={c.label}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Goal Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={form.goalDurationDays ?? 30}
                    onChange={(e) =>
                      setForm({ ...form, goalDurationDays: Number(e.target.value) || 30 })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Schedule Type
                  </label>
                  <select
                    value={form.scheduleType}
                    onChange={(e) =>
                      setForm({ ...form, scheduleType: e.target.value as HabitScheduleType })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="CUSTOM">Custom Days</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Completions / Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={form.targetFrequency}
                    onChange={(e) =>
                      setForm({ ...form, targetFrequency: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Scheduled Days (unscheduled days never break your streak)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_LABELS_SHORT.map((lbl, idx) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                          form.specificDays.includes(idx)
                            ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.reminderEnabled}
                      onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Enable Smart Reminder Notification for this Habit
                  </label>
                </div>

                {form.reminderEnabled && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Primary Reminder Time
                      </label>
                      <input
                        type="time"
                        value={form.reminderTime || '08:00'}
                        onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Repeat Interval (Optional, mins)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={720}
                        placeholder="Leave blank for once/day"
                        value={form.reminderIntervalMinutes ?? ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            reminderIntervalMinutes: e.target.value
                              ? Number(e.target.value)
                              : undefined
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Window Start Time
                      </label>
                      <input
                        type="time"
                        value={form.startTime || '07:00'}
                        onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Window End Time
                      </label>
                      <input
                        type="time"
                        value={form.endTime || '21:00'}
                        onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-sky-500"
                >
                  {editingHabit ? 'Save Changes' : 'Create Habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
