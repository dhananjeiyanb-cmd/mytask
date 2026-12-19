import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  Droplets,
  CalendarClock,
  Award,
  BarChart3,
  Bell,
  Plus,
  Flame,
  Clock,
  CheckCircle2,
  PlayCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import {
  DailyRoutineItem,
  HabitItem,
  HabitLog,
  HabitSettingsDoc,
  HabitSubTab,
  ReminderItem,
  Task,
  WaterLog
} from '../types';
import {
  DAY_LABELS_SHORT,
  addDaysToDateStr,
  evaluateAchievements,
  formatHHMM,
  getNextWaterReminderTime,
  getZonedNowParts,
  isHabitScheduledForDate
} from '../utils/habitUtils';
import { AnimatedWaterBottle } from './habit/AnimatedWaterBottle';
import { WaterReminderTab } from './habit/WaterReminderTab';
import { HabitsManagerTab } from './habit/HabitsManagerTab';
import { DailyRoutineTab } from './habit/DailyRoutineTab';
import { HabitAnalyticsTab } from './habit/HabitAnalyticsTab';
import { HabitNotificationsSettingsTab } from './habit/HabitNotificationsSettingsTab';

interface HabitTrackerViewProps {
  activeSubTab: HabitSubTab;
  onChangeSubTab: (tab: HabitSubTab) => void;
  tasks: Task[];
  reminders: ReminderItem[];
  habits: HabitItem[];
  habitLogs: HabitLog[];
  waterLogs: WaterLog[];
  routines: DailyRoutineItem[];
  settings: HabitSettingsDoc;
  userName: string;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveHabit: (habit: HabitItem) => void;
  onDeleteHabit: (habitId: string) => void;
  onCompleteHabit: (habit: HabitItem, notes?: string) => void;
  onSkipHabitToday: (habit: HabitItem, notes?: string) => void;
  onSnoozeHabit: (habit: HabitItem, minutes: number) => void;
  onLogWater: (amountMl: number, note?: string) => void;
  onUpdateWaterLog: (log: WaterLog) => void;
  onDeleteWaterLog: (logId: string) => void;
  onSaveRoutine: (routine: DailyRoutineItem) => void;
  onDeleteRoutine: (routineId: string) => void;
  onToggleRoutineCompleteToday: (routine: DailyRoutineItem) => void;
  onBulkAddRoutines: (items: DailyRoutineItem[]) => void;
  onUpdateSettings: (next: HabitSettingsDoc) => void;
  onTriggerTestWaterPopup: () => void;
  onEnableMobileWater45Min?: () => Promise<{
    permission: 'granted' | 'denied' | 'default' | 'unsupported';
    pushSubscribed: boolean;
    message: string;
  }>;
  onSyncScheduleNow: () => void;
  onQuickAddTask: () => void;
  onQuickAddReminder: () => void;
}

const CircularRing: React.FC<{ value: number; color: string; label: string; sub: string }> = ({
  value,
  color,
  label,
  sub
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 30;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="flex items-center gap-3.5">
      <div className="relative w-[72px] h-[72px] shrink-0">
        <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90">
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            strokeWidth="6"
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            strokeWidth="6"
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 500ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-sm font-bold text-slate-900 dark:text-white tabular-nums">
          {clamped}%
        </div>
      </div>
      <div>
        <div className="text-xs font-semibold text-slate-900 dark:text-white">{label}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{sub}</div>
      </div>
    </div>
  );
};

export const HabitTrackerView: React.FC<HabitTrackerViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  tasks,
  reminders,
  habits,
  habitLogs,
  waterLogs,
  routines,
  settings,
  userName,
  isDarkMode,
  onToggleDarkMode,
  onSaveHabit,
  onDeleteHabit,
  onCompleteHabit,
  onSkipHabitToday,
  onSnoozeHabit,
  onLogWater,
  onUpdateWaterLog,
  onDeleteWaterLog,
  onSaveRoutine,
  onDeleteRoutine,
  onToggleRoutineCompleteToday,
  onBulkAddRoutines,
  onUpdateSettings,
  onTriggerTestWaterPopup,
  onEnableMobileWater45Min,
  onSyncScheduleNow,
  onQuickAddTask,
  onQuickAddReminder
}) => {
  const [tick, setTick] = useState(() => Date.now());
  const [createHabitSignal, setCreateHabitSignal] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const nowParts = useMemo(
    () =>
      getZonedNowParts(
        settings.notifications.timezone,
        settings.notifications.clockFormat,
        new Date(tick)
      ),
    [tick, settings.notifications.timezone, settings.notifications.clockFormat]
  );

  const todayStr = nowParts.dateStr;

  const { bestCurrentStreak, bestLongestStreak, badges, statsByHabitId } = useMemo(
    () => evaluateAchievements(habits, habitLogs, todayStr),
    [habits, habitLogs, todayStr]
  );

  const todayHabits = useMemo(
    () => habits.filter((h) => h.status === 'ACTIVE' && isHabitScheduledForDate(h, todayStr)),
    [habits, todayStr]
  );

  const todayHabitLogMap = useMemo(() => {
    const m = new Map<string, HabitLog>();
    for (const l of habitLogs) {
      if (l.date === todayStr) m.set(l.habitId, l);
    }
    return m;
  }, [habitLogs, todayStr]);

  const habitsCompletedToday = useMemo(
    () => todayHabits.filter((h) => todayHabitLogMap.get(h.id)?.status === 'COMPLETED').length,
    [todayHabits, todayHabitLogMap]
  );

  const habitCompletionPct =
    todayHabits.length > 0 ? Math.round((habitsCompletedToday / todayHabits.length) * 100) : 0;

  const todayWaterMl = useMemo(
    () => waterLogs.filter((w) => w.date === todayStr).reduce((s, w) => s + w.amountMl, 0),
    [waterLogs, todayStr]
  );

  const waterPct = Math.min(
    100,
    Math.round((todayWaterMl / Math.max(1, settings.water.dailyTargetMl)) * 100)
  );

  const nextWater = useMemo(
    () => getNextWaterReminderTime(settings.water, todayWaterMl, nowParts),
    [settings.water, todayWaterMl, nowParts]
  );

  const taskCounts = useMemo(() => {
    const active = tasks.filter((t) => !t.isArchived);
    const completed = active.filter((t) => t.status === 'COMPLETED').length;
    const pending = active.length - completed;
    return { total: active.length, completed, pending };
  }, [tasks]);

  const upcomingRemindersCount = useMemo(
    () => reminders.filter((r) => !r.isCompleted).length,
    [reminders]
  );

  const upcomingActivities = useMemo(() => {
    const list: Array<{ id: string; time: string; title: string; kind: string }> = [];
    routines
      .filter(
        (r) =>
          r.isActive &&
          r.repeatDays.includes(nowParts.dayOfWeek) &&
          !r.completedDates.includes(todayStr) &&
          r.time >= nowParts.hhmm
      )
      .forEach((r) => list.push({ id: r.id, time: r.time, title: r.title, kind: 'Routine' }));

    todayHabits
      .filter((h) => h.reminderEnabled && h.reminderTime && h.reminderTime >= nowParts.hhmm)
      .forEach((h) =>
        list.push({ id: h.id, time: h.reminderTime!, title: h.name, kind: 'Habit' })
      );

    if (nextWater.nextTimeHHMM) {
      list.push({
        id: 'next-water',
        time: nextWater.nextTimeHHMM,
        title: `Drink Water (${settings.water.glassSizeMl} ml)`,
        kind: 'Water'
      });
    }

    return list.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 6);
  }, [routines, todayHabits, nowParts, todayStr, nextWater, settings.water.glassSizeMl]);

  const weeklyChartData = useMemo(() => {
    const rows: Array<{ day: string; habits: number; water: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysToDateStr(todayStr, -i);
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      const sched = habits.filter((h) => h.status === 'ACTIVE' && isHabitScheduledForDate(h, d)).length;
      const done = habitLogs.filter((l) => l.date === d && l.status === 'COMPLETED').length;
      const hPct = sched > 0 ? Math.min(100, Math.round((done / sched) * 100)) : 0;
      const wTotal = waterLogs.filter((w) => w.date === d).reduce((s, w) => s + w.amountMl, 0);
      const wPct = Math.min(100, Math.round((wTotal / Math.max(1, settings.water.dailyTargetMl)) * 100));
      rows.push({ day: DAY_LABELS_SHORT[dow], habits: hPct, water: wPct });
    }
    return rows;
  }, [todayStr, habits, habitLogs, waterLogs, settings.water.dailyTargetMl]);

  const unreadNotifCount = useMemo(
    () => settings.notificationLogs.filter((l) => !l.isRead).length,
    [settings.notificationLogs]
  );

  const tabs: Array<{ id: HabitSubTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'OVERVIEW', label: 'Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'HABITS', label: 'Habits', icon: <CheckSquare className="w-3.5 h-3.5" /> },
    { id: 'WATER', label: 'Water Reminder', icon: <Droplets className="w-3.5 h-3.5" /> },
    { id: 'ROUTINE', label: 'Daily Routine', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'ACHIEVEMENTS', label: 'Streaks & Badges', icon: <Award className="w-3.5 h-3.5" /> },
    { id: 'ANALYTICS', label: 'Analytics & Reports', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    {
      id: 'NOTIFICATIONS',
      label: 'Notifications & Settings',
      icon: <Bell className="w-3.5 h-3.5" />,
      badge: unreadNotifCount
    }
  ];

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {nowParts.greeting}, {userName || 'User'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {nowParts.formattedDate} · {nowParts.formattedTime} ({settings.notifications.timezone})
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onLogWater(settings.water.glassSizeMl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold tabular-nums transition-colors"
            >
              <Droplets className="w-3.5 h-3.5" />
              +{settings.water.glassSizeMl} ml
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeSubTab('HABITS');
                setCreateHabitSignal((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Habit
            </button>
            <button
              type="button"
              onClick={onQuickAddTask}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Add Task
            </button>
            <button
              type="button"
              onClick={onQuickAddReminder}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Add Reminder
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({
                  ...settings,
                  water: { ...settings.water, enabled: true }
                });
                onChangeSubTab('WATER');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Smart Timer
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pt-3 -mx-1 px-1">
          {tabs.map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && tab.badge > 0 ? (
                  <span
                    className={`ml-0.5 text-[11px] font-semibold tabular-nums ${
                      active ? 'text-sky-200' : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeSubTab === 'OVERVIEW' && (
        <div className="space-y-5">
          {/* Primary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Tasks Overview</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {taskCounts.completed} / {taskCounts.total}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {taskCounts.pending} pending
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Upcoming Reminders</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {upcomingRemindersCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Active schedule</div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Habits</div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                {habitsCompletedToday} / {todayHabits.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {habitCompletionPct}% completed
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Water Intake</div>
              <div className="text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-1">
                {todayWaterMl.toLocaleString()} ml
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {waterPct}% of {settings.water.dailyTargetMl.toLocaleString()} ml
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Current Streak</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-500" />
                {bestCurrentStreak} days
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Best: {bestLongestStreak}d
              </div>
            </div>
          </div>

          {/* Circular Progress + Animated Water Mini Card + Today's Habits Quick Check */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Daily Progress Rings
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('WATER')}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Open Water Tracker
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="space-y-4">
                  <CircularRing
                    value={habitCompletionPct}
                    color="#059669"
                    label="Habit Completion"
                    sub={`${habitsCompletedToday} of ${todayHabits.length} scheduled`}
                  />
                  <CircularRing
                    value={waterPct}
                    color="#0284c7"
                    label="Hydration Goal"
                    sub={`${todayWaterMl.toLocaleString()} / ${settings.water.dailyTargetMl.toLocaleString()} ml`}
                  />
                </div>
                <AnimatedWaterBottle
                  consumedMl={todayWaterMl}
                  targetMl={settings.water.dailyTargetMl}
                  size="sm"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Next water reminder</span>
                <span className="font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                  {nextWater.nextTimeHHMM
                    ? formatHHMM(nextWater.nextTimeHHMM, settings.notifications.clockFormat)
                    : nextWater.statusLabel}
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Today&apos;s Habits Checklist
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('HABITS')}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Manage All Habits
                </button>
              </div>

              {todayHabits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No habits scheduled today. Click <strong>Add Habit</strong> above to start tracking.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {todayHabits.map((habit) => {
                    const done = todayHabitLogMap.get(habit.id)?.status === 'COMPLETED';
                    const streak = statsByHabitId[habit.id]?.currentStreak ?? 0;
                    return (
                      <div
                        key={habit.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: habit.color || '#0284c7' }}
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-semibold truncate ${
                                done
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {habit.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {habit.category} · {streak}d streak
                              {habit.reminderTime
                                ? ` · ${formatHHMM(habit.reminderTime, settings.notifications.clockFormat)}`
                                : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onCompleteHabit(habit)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {done ? 'Done' : 'Check'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Weekly Productivity Chart + Upcoming Scheduled Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    7-Day Habit & Hydration Completion (%)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Green bars: Habit completion · Blue bars: Water goal progress
                  </p>
                </div>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: number, name: string) => [
                        `${val}%`,
                        name === 'habits' ? 'Habits' : 'Water'
                      ]}
                      contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                    />
                    <Bar dataKey="habits" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={20} />
                    <Bar dataKey="water" fill="#0284c7" radius={[3, 3, 0, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-600" />
                  Upcoming Today
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('ROUTINE')}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Full Routine
                </button>
              </div>
              {upcomingActivities.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No remaining scheduled activities for today.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingActivities.map((act) => (
                    <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {act.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{act.kind}</div>
                      </div>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                        {formatHHMM(act.time, settings.notifications.clockFormat)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'HABITS' && (
        <HabitsManagerTab
          habits={habits}
          habitLogs={habitLogs}
          statsByHabitId={statsByHabitId}
          todayStr={todayStr}
          clockFormat={settings.notifications.clockFormat}
          onSaveHabit={onSaveHabit}
          onDeleteHabit={onDeleteHabit}
          onCompleteHabit={onCompleteHabit}
          onSkipHabitToday={onSkipHabitToday}
          onSnoozeHabit={onSnoozeHabit}
          openCreateModalSignal={createHabitSignal}
        />
      )}

      {activeSubTab === 'WATER' && (
        <WaterReminderTab
          waterLogs={waterLogs}
          waterSettings={settings.water}
          notificationSettings={settings.notifications}
          clockFormat={settings.notifications.clockFormat}
          nowParts={nowParts}
          onLogWater={onLogWater}
          onUpdateWaterLog={onUpdateWaterLog}
          onDeleteWaterLog={onDeleteWaterLog}
          onUpdateWaterSettings={(nextWater) =>
            onUpdateSettings({ ...settings, water: nextWater })
          }
          onTriggerTestWaterPopup={onTriggerTestWaterPopup}
          onEnableMobileWater45Min={onEnableMobileWater45Min}
        />
      )}

      {activeSubTab === 'ROUTINE' && (
        <DailyRoutineTab
          routines={routines}
          habits={habits}
          nowParts={nowParts}
          clockFormat={settings.notifications.clockFormat}
          onSaveRoutine={onSaveRoutine}
          onDeleteRoutine={onDeleteRoutine}
          onToggleRoutineCompleteToday={onToggleRoutineCompleteToday}
          onBulkAddRoutines={onBulkAddRoutines}
        />
      )}

      {(activeSubTab === 'ACHIEVEMENTS' || activeSubTab === 'ANALYTICS') && (
        <HabitAnalyticsTab
          mode={activeSubTab}
          habits={habits}
          habitLogs={habitLogs}
          waterLogs={waterLogs}
          tasks={tasks}
          notificationLogs={settings.notificationLogs}
          statsByHabitId={statsByHabitId}
          badges={badges}
          bestCurrentStreak={bestCurrentStreak}
          bestLongestStreak={bestLongestStreak}
          todayStr={todayStr}
          waterTargetMl={settings.water.dailyTargetMl}
        />
      )}

      {activeSubTab === 'NOTIFICATIONS' && (
        <HabitNotificationsSettingsTab
          settings={settings}
          nowParts={nowParts}
          isDarkMode={isDarkMode}
          onToggleDarkMode={onToggleDarkMode}
          onUpdateSettings={onUpdateSettings}
          onTriggerTestInAppPopup={onTriggerTestWaterPopup}
          onNavigateToWater={() => onChangeSubTab('WATER')}
          onSyncScheduleNow={onSyncScheduleNow}
        />
      )}
    </div>
  );
};
