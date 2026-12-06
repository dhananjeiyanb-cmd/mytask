import React, { useMemo, useState } from 'react';
import {
  Award,
  Flame,
  TrendingUp,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  BarChart3
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import {
  HabitItem,
  HabitLog,
  Task,
  UnifiedNotificationLog,
  WaterLog
} from '../../types';
import {
  AchievementBadge,
  HabitStats,
  addDaysToDateStr,
  exportHabitAnalyticsCsv,
  isHabitScheduledForDate,
  printHabitAnalyticsReport
} from '../../utils/habitUtils';

interface HabitAnalyticsTabProps {
  mode: 'ACHIEVEMENTS' | 'ANALYTICS';
  habits: HabitItem[];
  habitLogs: HabitLog[];
  waterLogs: WaterLog[];
  tasks: Task[];
  notificationLogs: UnifiedNotificationLog[];
  statsByHabitId: Record<string, HabitStats>;
  badges: AchievementBadge[];
  bestCurrentStreak: number;
  bestLongestStreak: number;
  todayStr: string;
  waterTargetMl: number;
}

export const HabitAnalyticsTab: React.FC<HabitAnalyticsTabProps> = ({
  mode,
  habits,
  habitLogs,
  waterLogs,
  tasks,
  notificationLogs,
  statsByHabitId,
  badges,
  bestCurrentStreak,
  bestLongestStreak,
  todayStr,
  waterTargetMl
}) => {
  const [reportPeriod, setReportPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');

  const activeHabits = useMemo(
    () => habits.filter((h) => h.status !== 'ARCHIVED'),
    [habits]
  );

  const avgWeeklyConsistency = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const sum = activeHabits.reduce(
      (acc, h) => acc + (statsByHabitId[h.id]?.weeklyConsistency ?? 0),
      0
    );
    return Math.round(sum / activeHabits.length);
  }, [activeHabits, statsByHabitId]);

  const avgMonthlyConsistency = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const sum = activeHabits.reduce(
      (acc, h) => acc + (statsByHabitId[h.id]?.monthlyConsistency ?? 0),
      0
    );
    return Math.round(sum / activeHabits.length);
  }, [activeHabits, statsByHabitId]);

  const totalCompletedDaysAll = useMemo(
    () => habitLogs.filter((l) => l.status === 'COMPLETED').length,
    [habitLogs]
  );

  // 30-day Habit Completion Heatmap
  const heatmapDays = useMemo(() => {
    const completedByDate = new Map<string, number>();
    for (const l of habitLogs) {
      if (l.status === 'COMPLETED') {
        completedByDate.set(l.date, (completedByDate.get(l.date) || 0) + 1);
      }
    }

    const days: Array<{ date: string; completed: number; scheduled: number; pct: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = addDaysToDateStr(todayStr, -i);
      const scheduled = activeHabits.filter((h) => isHabitScheduledForDate(h, d)).length;
      const completed = completedByDate.get(d) || 0;
      const pct = scheduled > 0 ? Math.min(100, Math.round((completed / scheduled) * 100)) : 0;
      days.push({ date: d, completed, scheduled, pct });
    }
    return days;
  }, [habitLogs, activeHabits, todayStr]);

  // Period-filtered report metrics
  const periodDays = reportPeriod === 'DAILY' ? 1 : reportPeriod === 'WEEKLY' ? 7 : 30;
  const periodStartDate = addDaysToDateStr(todayStr, -(periodDays - 1));

  const periodSummary = useMemo(() => {
    const periodHabitDone = habitLogs.filter(
      (l) => l.status === 'COMPLETED' && l.date >= periodStartDate && l.date <= todayStr
    ).length;

    const periodWaterTotal = waterLogs
      .filter((w) => w.date >= periodStartDate && w.date <= todayStr)
      .reduce((sum, w) => sum + w.amountMl, 0);

    const periodTasksCompleted = tasks.filter(
      (t) =>
        t.status === 'COMPLETED' &&
        (t.completionDate || t.dueDate || '') >= periodStartDate
    ).length;

    const missedReminders = notificationLogs.filter(
      (n) => n.status === 'MISSED' || n.status === 'SKIPPED'
    ).length;

    const avgDailyWater = Math.round(periodWaterTotal / periodDays);
    const waterGoalPct = Math.min(100, Math.round((avgDailyWater / Math.max(1, waterTargetMl)) * 100));

    return {
      periodHabitDone,
      periodWaterTotal,
      avgDailyWater,
      waterGoalPct,
      periodTasksCompleted,
      missedReminders
    };
  }, [habitLogs, waterLogs, tasks, notificationLogs, periodStartDate, todayStr, periodDays, waterTargetMl]);

  const trendChartData = useMemo(() => {
    const waterMap = new Map<string, number>();
    for (const w of waterLogs) {
      waterMap.set(w.date, (waterMap.get(w.date) || 0) + w.amountMl);
    }
    const habitDoneMap = new Map<string, number>();
    for (const l of habitLogs) {
      if (l.status === 'COMPLETED') {
        habitDoneMap.set(l.date, (habitDoneMap.get(l.date) || 0) + 1);
      }
    }

    const daysToShow = reportPeriod === 'MONTHLY' ? 30 : 7;
    const rows: Array<{ date: string; habitPct: number; waterPct: number }> = [];
    for (let i = daysToShow - 1; i >= 0; i--) {
      const d = addDaysToDateStr(todayStr, -i);
      const sched = activeHabits.filter((h) => isHabitScheduledForDate(h, d)).length;
      const done = habitDoneMap.get(d) || 0;
      const habitPct = sched > 0 ? Math.min(100, Math.round((done / sched) * 100)) : 0;
      const waterMl = waterMap.get(d) || 0;
      const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterTargetMl)) * 100));
      rows.push({ date: d.slice(5), habitPct, waterPct });
    }
    return rows;
  }, [waterLogs, habitLogs, activeHabits, reportPeriod, todayStr, waterTargetMl]);

  const rankedHabits = useMemo(() => {
    return [...activeHabits].sort(
      (a, b) =>
        (statsByHabitId[b.id]?.monthlyConsistency ?? 0) -
        (statsByHabitId[a.id]?.monthlyConsistency ?? 0)
    );
  }, [activeHabits, statsByHabitId]);

  if (mode === 'ACHIEVEMENTS') {
    const unlockedCount = badges.filter((b) => b.unlocked).length;
    return (
      <div className="space-y-6">
        {/* Streak KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Current Best Streak</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-amber-500" />
              {bestCurrentStreak} days
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Longest Streak</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {bestLongestStreak} days
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Weekly Consistency</div>
            <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
              {avgWeeklyConsistency}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Completions</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {totalCompletedDaysAll}
            </div>
          </div>
        </div>

        {/* 6 Milestone Achievement Badges */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                Streak Achievements ({unlockedCount} / {badges.length} Unlocked)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Unscheduled rest days never break your streak calculation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 transition-colors ${
                  badge.unlocked
                    ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {badge.title}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {badge.description}
                    </p>
                  </div>
                  <Award
                    className={`w-5 h-5 shrink-0 ${
                      badge.unlocked ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums mb-1">
                    <span>{badge.unlocked ? 'Unlocked' : 'In progress'}</span>
                    <span>
                      {badge.progressDays} / {badge.daysRequired} days ({badge.progressPercent}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        badge.unlocked ? 'bg-amber-500' : 'bg-sky-600'
                      }`}
                      style={{ width: `${badge.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Per-Habit Streak Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Habit Streak Breakdown
            </h3>
          </div>
          {activeHabits.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              Add habits in the Habits tab to start building streaks.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Habit</th>
                    <th className="px-4 py-2.5 font-semibold">Category</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Current</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Longest</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Total Days</th>
                    <th className="px-4 py-2.5 font-semibold text-right">7d</th>
                    <th className="px-4 py-2.5 font-semibold text-right">30d</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeHabits.map((h) => {
                    const st = statsByHabitId[h.id];
                    return (
                      <tr key={h.id}>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {h.name}
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                          {h.category}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          {st?.currentStreak ?? 0}d
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {st?.longestStreak ?? 0}d
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {st?.totalCompletedDays ?? 0}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {st?.weeklyConsistency ?? 0}%
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {st?.monthlyConsistency ?? 0}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ANALYTICS & REPORTS MODE
  return (
    <div className="space-y-6">
      {/* Period Selector & Exports */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
          {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setReportPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                reportPeriod === p
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {p === 'DAILY' ? 'Daily Report' : p === 'WEEKLY' ? 'Weekly Report' : 'Monthly Report'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportHabitAnalyticsCsv(habits, habitLogs, waterLogs, tasks, todayStr)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              printHabitAnalyticsReport(
                habits,
                habitLogs,
                waterLogs,
                tasks,
                todayStr,
                waterTargetMl
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-sky-500"
          >
            <Printer className="w-3.5 h-3.5" />
            Export PDF / Print
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Habits Completed</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {periodSummary.periodHabitDone}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            30d consistency: {avgMonthlyConsistency}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Avg Daily Water</div>
          <div className="text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-1">
            {periodSummary.avgDailyWater.toLocaleString()} ml
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {periodSummary.waterGoalPct}% of {waterTargetMl.toLocaleString()} ml target
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tasks Completed</div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
            {periodSummary.periodTasksCompleted}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Total tracked: {tasks.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Missed / Skipped</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {periodSummary.missedReminders}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Logged reminder events</div>
        </div>
      </div>

      {/* Habit & Hydration Trend Chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-600" />
              Habit Completion vs Hydration Goal Trend (%)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily completion percentage across habits and water intake.
            </p>
          </div>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val: number, name: string) => [
                  `${val}%`,
                  name === 'habitPct' ? 'Habits' : 'Water Goal'
                ]}
                contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
              />
              <Area
                type="monotone"
                dataKey="habitPct"
                stroke="#059669"
                fill="#10b981"
                fillOpacity={0.14}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="waterPct"
                stroke="#0284c7"
                fill="#38bdf8"
                fillOpacity={0.14}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 30-Day Habit Heatmap + Best vs Needs-Attention Habits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            30-Day Habit Consistency Heatmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Darker cells indicate a higher share of scheduled habits completed on that day.
          </p>
          <div className="grid grid-cols-10 gap-2">
            {heatmapDays.map((day) => {
              const colorClass =
                day.pct >= 80
                  ? 'bg-emerald-600 text-white'
                  : day.pct >= 50
                  ? 'bg-emerald-400 text-slate-900'
                  : day.pct > 0
                  ? 'bg-emerald-200 dark:bg-emerald-900/70 text-emerald-950 dark:text-emerald-200'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400';
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.completed}/${day.scheduled} habits (${day.pct}%)`}
                  className={`aspect-square rounded-md flex flex-col items-center justify-center text-[10px] font-medium tabular-nums ${colorClass}`}
                >
                  <span>{day.date.slice(8)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Top Performing Habits
            </h3>
            {rankedHabits.length === 0 ? (
              <p className="text-xs text-slate-400">No active habits yet.</p>
            ) : (
              <div className="space-y-2">
                {rankedHabits.slice(0, 3).map((h) => (
                  <div key={h.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-800 dark:text-slate-200 truncate">{h.name}</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {statsByHabitId[h.id]?.monthlyConsistency ?? 0}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Needs Attention (Missed Analysis)
            </h3>
            {rankedHabits.length === 0 ? (
              <p className="text-xs text-slate-400">No habit history available yet.</p>
            ) : (
              <div className="space-y-2">
                {[...rankedHabits]
                  .reverse()
                  .slice(0, 3)
                  .map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{h.name}</span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        {statsByHabitId[h.id]?.monthlyConsistency ?? 0}%
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
