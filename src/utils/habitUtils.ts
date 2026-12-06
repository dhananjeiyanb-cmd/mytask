import {
  DailyRoutineItem,
  HabitCategory,
  HabitItem,
  HabitLog,
  HabitSettingsDoc,
  Task,
  WaterLog,
  WaterReminderSettings
} from '../types';

export const HABIT_CATEGORIES: HabitCategory[] = [
  'Health & Fitness',
  'Drinking Water',
  'Walking',
  'Exercise',
  'Sleep Schedule',
  'Reading',
  'Learning',
  'Meditation',
  'Nutrition',
  'Productivity',
  'Personal Development',
  'Custom Habits'
];

export const HABIT_COLOR_PRESETS = [
  { id: '#0284c7', label: 'Ocean' },
  { id: '#059669', label: 'Emerald' },
  { id: '#4f46e5', label: 'Indigo' },
  { id: '#d97706', label: 'Amber' },
  { id: '#e11d48', label: 'Rose' },
  { id: '#7c3aed', label: 'Violet' },
  { id: '#0f766e', label: 'Teal' },
  { id: '#475569', label: 'Slate' }
];

export const HABIT_ICON_KEYS = [
  'Droplets',
  'Footprints',
  'Dumbbell',
  'Moon',
  'BookOpen',
  'GraduationCap',
  'Brain',
  'Apple',
  'Flame',
  'Target',
  'Heart',
  'Sparkles'
] as const;

export const DAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const WATER_INTERVAL_PRESETS = [15, 20, 30, 45, 60, 90];

export const QUICK_WATER_AMOUNTS = [150, 200, 250, 300, 500];

export const TIMEZONE_OPTIONS = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney'
];

export const DEFAULT_HABIT_SETTINGS: HabitSettingsDoc = {
  water: {
    enabled: true,
    dailyTargetMl: 2500,
    glassSizeMl: 250,
    intervalMinutes: 45,
    startTime: '09:00',
    endTime: '18:00',
    activeDays: [0, 1, 2, 3, 4, 5, 6],
    soundEnabled: true,
    autoPauseWhenGoalReached: true
  },
  notifications: {
    inAppPopupEnabled: true,
    desktopNotificationEnabled: false,
    backgroundPushEnabled: false,
    soundEnabled: true,
    soundVolume: 0.6,
    defaultSnoozeMinutes: 10,
    quietHoursEnabled: true,
    quietHoursStart: '22:30',
    quietHoursEnd: '06:30',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    clockFormat: '12H'
  },
  snoozedReminders: [],
  notificationLogs: []
};

export function mergeWithDefaultHabitSettings(raw: HabitSettingsDoc | null): HabitSettingsDoc {
  if (!raw) return DEFAULT_HABIT_SETTINGS;
  return {
    water: { ...DEFAULT_HABIT_SETTINGS.water, ...(raw.water || {}) },
    notifications: { ...DEFAULT_HABIT_SETTINGS.notifications, ...(raw.notifications || {}) },
    snoozedReminders: Array.isArray(raw.snoozedReminders) ? raw.snoozedReminders : [],
    notificationLogs: Array.isArray(raw.notificationLogs) ? raw.notificationLogs : [],
    updatedAt: raw.updatedAt
  };
}

// ============================================================================
// Timezone-Aware Date & Clock Helpers
// ============================================================================
export interface ZonedNowParts {
  dateStr: string;      // YYYY-MM-DD
  hhmm: string;         // HH:mm (24h)
  seconds: string;      // ss
  dayOfWeek: number;    // 0-6
  hour24: number;
  minute: number;
  totalMinutes: number;
  greeting: string;
  formattedDate: string;
  formattedTime: string;
}

export function getZonedNowParts(
  timezone = 'Asia/Kolkata',
  clockFormat: '12H' | '24H' = '12H',
  now: Date = new Date()
): ZonedNowParts {
  let safeTz = timezone || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: safeTz }).format(now);
  } catch {
    safeTz = 'Asia/Kolkata';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const h24 = map.hour === '24' ? 0 : Number(map.hour || 0);
  const min = Number(map.minute || 0);
  const sec = (map.second || '00').padStart(2, '0');
  const hhmm = `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  const weekdayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6
  };

  const greeting =
    h24 < 12 ? 'Good morning' : h24 < 17 ? 'Good afternoon' : 'Good evening';

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  }).format(now);

  const formattedTime = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: clockFormat === '12H'
  }).format(now);

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hhmm,
    seconds: sec,
    dayOfWeek: weekdayMap[map.weekday || 'Mon'] ?? 1,
    hour24: h24,
    minute: min,
    totalMinutes: h24 * 60 + min,
    greeting,
    formattedDate,
    formattedTime
  };
}

export function parseHHMMToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatHHMM(hhmm: string, clockFormat: '12H' | '24H' = '12H'): string {
  const mins = parseHHMMToMinutes(hhmm);
  if (mins === null) return hhmm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  if (clockFormat === '24H') {
    return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function isWithinQuietHours(
  nowMinutes: number,
  enabled: boolean,
  startHHMM: string,
  endHHMM: string
): boolean {
  if (!enabled) return false;
  const s = parseHHMMToMinutes(startHHMM);
  const e = parseHHMMToMinutes(endHHMM);
  if (s === null || e === null) return false;
  if (s <= e) return nowMinutes >= s && nowMinutes <= e;
  return nowMinutes >= s || nowMinutes <= e;
}

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().split('T')[0];
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.getUTCDay();
}

// ============================================================================
// Smart Water Timer Schedule Engine
// ============================================================================
export function calculateWaterScheduleTimes(
  startTime: string,
  endTime: string,
  intervalMinutes: number
): string[] {
  const start = parseHHMMToMinutes(startTime);
  const end = parseHHMMToMinutes(endTime);
  const step = Math.max(5, Math.min(480, Math.round(Number(intervalMinutes) || 45)));
  if (start === null || end === null || end < start) return [];

  const result: string[] = [];
  for (let t = start; t <= end; t += step) {
    const h = String(Math.floor(t / 60)).padStart(2, '0');
    const m = String(t % 60).padStart(2, '0');
    result.push(`${h}:${m}`);
    if (result.length >= 120) break;
  }
  return result;
}

export function getNextWaterReminderTime(
  settings: WaterReminderSettings,
  todayConsumedMl: number,
  nowParts: ZonedNowParts
): { nextTimeHHMM: string | null; statusLabel: string } {
  if (!settings.enabled) {
    return { nextTimeHHMM: null, statusLabel: 'Reminders paused' };
  }
  if (settings.autoPauseWhenGoalReached && todayConsumedMl >= settings.dailyTargetMl) {
    return { nextTimeHHMM: null, statusLabel: 'Daily target reached — paused' };
  }
  if (!settings.activeDays.includes(nowParts.dayOfWeek)) {
    return { nextTimeHHMM: null, statusLabel: 'Inactive day' };
  }
  const times = calculateWaterScheduleTimes(
    settings.startTime,
    settings.endTime,
    settings.intervalMinutes
  );
  for (const t of times) {
    const mins = parseHHMMToMinutes(t);
    if (mins !== null && mins > nowParts.totalMinutes) {
      return { nextTimeHHMM: t, statusLabel: 'Scheduled' };
    }
  }
  return { nextTimeHHMM: null, statusLabel: 'Window ended for today' };
}

// ============================================================================
// Habit Scheduling, Streak & Achievement Engine
// ============================================================================
export function isHabitScheduledForDate(habit: HabitItem, dateStr: string): boolean {
  if (habit.status === 'ARCHIVED') return false;
  if (habit.startDate && dateStr < habit.startDate) return false;
  if (habit.scheduleType === 'DAILY') {
    return habit.specificDays.length === 0 || habit.specificDays.includes(getDayOfWeekFromDateStr(dateStr));
  }
  const dow = getDayOfWeekFromDateStr(dateStr);
  return habit.specificDays.includes(dow);
}

export interface HabitStats {
  habitId: string;
  currentStreak: number;
  longestStreak: number;
  totalCompletedDays: number;
  weeklyConsistency: number;   // 0-100
  monthlyConsistency: number;  // 0-100
  completionRate: number;      // 0-100
}

/**
 * Computes consistent habit streaks where UNSCHEDULED days do NOT break a streak.
 * Skipped/missed scheduled days break the streak; if today is scheduled and not yet
 * completed, streak counts cleanly up through the most recent prior scheduled day.
 */
export function calculateHabitStats(
  habit: HabitItem,
  logs: HabitLog[],
  todayStr: string
): HabitStats {
  const byDate = new Map<string, HabitLog>();
  for (const log of logs) {
    if (log.habitId === habit.id) {
      byDate.set(log.date, log);
    }
  }

  let totalCompletedDays = 0;
  for (const log of byDate.values()) {
    if (log.status === 'COMPLETED') totalCompletedDays++;
  }

  // Walk backward up to 365 days for current streak
  let currentStreak = 0;
  for (let offset = 0; offset < 365; offset++) {
    const d = addDaysToDateStr(todayStr, -offset);
    if (habit.startDate && d < habit.startDate) break;
    if (!isHabitScheduledForDate(habit, d)) continue; // unscheduled days do NOT break streak

    const log = byDate.get(d);
    if (log && log.status === 'COMPLETED') {
      currentStreak++;
    } else if (offset === 0) {
      // Today is still in progress; do not break yesterday's active streak
      continue;
    } else {
      break;
    }
  }

  // Walk forward from startDate (capped at 365 days) for longest streak & overall completion
  const earliestAllowed = addDaysToDateStr(todayStr, -365);
  const startScan = habit.startDate && habit.startDate > earliestAllowed ? habit.startDate : earliestAllowed;
  let longestStreak = 0;
  let running = 0;
  let scheduledTotal = 0;
  let completedScheduledTotal = 0;

  let cursor = startScan;
  let guard = 0;
  while (cursor <= todayStr && guard < 370) {
    if (isHabitScheduledForDate(habit, cursor)) {
      scheduledTotal++;
      const log = byDate.get(cursor);
      if (log && log.status === 'COMPLETED') {
        completedScheduledTotal++;
        running++;
        if (running > longestStreak) longestStreak = running;
      } else if (cursor !== todayStr) {
        running = 0;
      }
    }
    cursor = addDaysToDateStr(cursor, 1);
    guard++;
  }
  if (currentStreak > longestStreak) longestStreak = currentStreak;

  const calcWindow = (days: number): number => {
    let sched = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
      const d = addDaysToDateStr(todayStr, -i);
      if (habit.startDate && d < habit.startDate) break;
      if (isHabitScheduledForDate(habit, d)) {
        sched++;
        if (byDate.get(d)?.status === 'COMPLETED') done++;
      }
    }
    return sched > 0 ? Math.round((done / sched) * 100) : 0;
  };

  return {
    habitId: habit.id,
    currentStreak,
    longestStreak,
    totalCompletedDays,
    weeklyConsistency: calcWindow(7),
    monthlyConsistency: calcWindow(30),
    completionRate: scheduledTotal > 0 ? Math.round((completedScheduledTotal / scheduledTotal) * 100) : 0
  };
}

export interface AchievementBadge {
  id: string;
  daysRequired: number;
  title: string;
  description: string;
  unlocked: boolean;
  progressDays: number;
  progressPercent: number;
}

export const STREAK_MILESTONES = [
  { days: 3, title: '3-Day Streak', description: 'Build initial momentum across 3 scheduled days.' },
  { days: 7, title: '7-Day Streak', description: 'Complete a full week of consistent habit execution.' },
  { days: 15, title: '15-Day Streak', description: 'Maintain half a month of unbroken consistency.' },
  { days: 30, title: '30-Day Streak', description: 'Lock in a monthly habit loop with zero misses.' },
  { days: 60, title: '60-Day Streak', description: 'Sustain discipline across two consecutive months.' },
  { days: 100, title: '100-Day Streak', description: 'Reach century mastery on a personal habit.' }
];

export function evaluateAchievements(
  habits: HabitItem[],
  logs: HabitLog[],
  todayStr: string
): {
  bestCurrentStreak: number;
  bestLongestStreak: number;
  badges: AchievementBadge[];
  statsByHabitId: Record<string, HabitStats>;
} {
  let bestCurrentStreak = 0;
  let bestLongestStreak = 0;
  const statsByHabitId: Record<string, HabitStats> = {};

  for (const h of habits) {
    const st = calculateHabitStats(h, logs, todayStr);
    statsByHabitId[h.id] = st;
    if (st.currentStreak > bestCurrentStreak) bestCurrentStreak = st.currentStreak;
    if (st.longestStreak > bestLongestStreak) bestLongestStreak = st.longestStreak;
  }

  const badges: AchievementBadge[] = STREAK_MILESTONES.map((m) => {
    const progressDays = Math.min(bestLongestStreak, m.days);
    return {
      id: `streak-${m.days}`,
      daysRequired: m.days,
      title: m.title,
      description: m.description,
      unlocked: bestLongestStreak >= m.days,
      progressDays,
      progressPercent: Math.round((progressDays / m.days) * 100)
    };
  });

  return { bestCurrentStreak, bestLongestStreak, badges, statsByHabitId };
}

// ============================================================================
// Sample Daily Routine Starter Template (Loaded ONLY on Explicit User Click)
// ============================================================================
export function createSampleDailyRoutines(): DailyRoutineItem[] {
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const weekdays = [1, 2, 3, 4, 5];
  const nowIso = new Date().toISOString();
  const templates: Array<{ title: string; time: string; category: HabitCategory; days: number[] }> = [
    { title: 'Morning Walking', time: '06:00', category: 'Walking', days: allDays },
    { title: 'Drink Water (Morning)', time: '07:00', category: 'Drinking Water', days: allDays },
    { title: 'Healthy Breakfast', time: '08:00', category: 'Nutrition', days: allDays },
    { title: 'Start Focused Work', time: '09:00', category: 'Productivity', days: weekdays },
    { title: 'Mid-Morning Water Break', time: '10:00', category: 'Drinking Water', days: allDays },
    { title: 'Lunch Break', time: '13:00', category: 'Nutrition', days: allDays },
    { title: 'Afternoon Hydration Check', time: '15:00', category: 'Drinking Water', days: allDays },
    { title: 'Evening Exercise', time: '18:00', category: 'Exercise', days: allDays },
    { title: 'Reading & Reflection', time: '21:00', category: 'Reading', days: allDays },
    { title: 'Sleep Schedule Wind-Down', time: '22:30', category: 'Sleep Schedule', days: allDays }
  ];

  return templates.map((t, idx) => ({
    id: `RTN_${Date.now()}_${idx}`,
    title: t.title,
    time: t.time,
    category: t.category,
    repeatDays: t.days,
    reminderEnabled: true,
    notes: '',
    completedDates: [],
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
}

// ============================================================================
// Gentle Web Audio API Notification Chime (No External Audio Assets Required)
// ============================================================================
export function playNotificationSound(volume = 0.6, kind: 'WATER' | 'HABIT' | 'GENERAL' = 'WATER'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const safeVol = Math.max(0.05, Math.min(1, volume)) * 0.25;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(safeVol, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    gain.connect(ctx.destination);

    const freqs = kind === 'WATER' ? [523.25, 659.25, 783.99] : [440, 554.37];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      osc.connect(gain);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.22);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore Web Audio errors when browser blocks autoplay prior to user interaction
  }
}

// ============================================================================
// Analytics Export Helpers (CSV & Printable PDF View)
// ============================================================================
function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportHabitAnalyticsCsv(
  habits: HabitItem[],
  habitLogs: HabitLog[],
  waterLogs: WaterLog[],
  tasks: Task[],
  todayStr: string
): void {
  const { statsByHabitId } = evaluateAchievements(habits, habitLogs, todayStr);
  const rows: string[][] = [
    ['Section', 'Name / Date', 'Category / Detail', 'Metric 1', 'Metric 2', 'Metric 3']
  ];

  for (const h of habits) {
    const st = statsByHabitId[h.id];
    rows.push([
      'Habit',
      h.name,
      h.category,
      `Current Streak: ${st?.currentStreak ?? 0}d`,
      `Longest Streak: ${st?.longestStreak ?? 0}d`,
      `30d Consistency: ${st?.monthlyConsistency ?? 0}%`
    ]);
  }

  const waterByDay = new Map<string, number>();
  for (const w of waterLogs) {
    waterByDay.set(w.date, (waterByDay.get(w.date) || 0) + w.amountMl);
  }
  Array.from(waterByDay.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 30)
    .forEach(([date, total]) => {
      rows.push(['Water Intake', date, 'Hydration', `${total} ml`, '', '']);
    });

  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  rows.push(['Tasks Summary', todayStr, 'All Tasks', `Total: ${tasks.length}`, `Completed: ${completedTasks}`, `Pending: ${tasks.length - completedTasks}`]);

  const csvContent = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `habit-productivity-report-${todayStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printHabitAnalyticsReport(
  habits: HabitItem[],
  habitLogs: HabitLog[],
  waterLogs: WaterLog[],
  tasks: Task[],
  todayStr: string,
  waterTargetMl: number
): void {
  const { statsByHabitId, bestCurrentStreak, bestLongestStreak } = evaluateAchievements(
    habits,
    habitLogs,
    todayStr
  );
  const todayWater = waterLogs
    .filter((w) => w.date === todayStr)
    .reduce((sum, w) => sum + w.amountMl, 0);
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;

  const habitRowsHtml = habits
    .map((h) => {
      const st = statsByHabitId[h.id];
      return `<tr>
        <td>${escapeHtml(h.name)}</td>
        <td>${escapeHtml(h.category)}</td>
        <td>${st?.currentStreak ?? 0} days</td>
        <td>${st?.longestStreak ?? 0} days</td>
        <td>${st?.weeklyConsistency ?? 0}%</td>
        <td>${st?.monthlyConsistency ?? 0}%</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Habit & Productivity Report - ${escapeHtml(todayStr)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 32px; max-width: 900px; margin: 0 auto; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    p.meta { color: #64748b; font-size: 13px; margin: 0 0 24px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .kpi-label { font-size: 11px; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
  </style>
</head>
<body>
  <h1>Personal Productivity, Habit & Hydration Report</h1>
  <p class="meta">Generated on ${escapeHtml(todayStr)}</p>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Tasks Completed</div><div class="kpi-val">${completedTasks} / ${tasks.length}</div></div>
    <div class="kpi"><div class="kpi-label">Active Habits</div><div class="kpi-val">${habits.filter((h) => h.status === 'ACTIVE').length}</div></div>
    <div class="kpi"><div class="kpi-label">Best Streak</div><div class="kpi-val">${bestCurrentStreak}d (Max ${bestLongestStreak}d)</div></div>
    <div class="kpi"><div class="kpi-label">Today Water</div><div class="kpi-val">${todayWater} / ${waterTargetMl} ml</div></div>
  </div>
  <h2>Habit Performance Summary</h2>
  <table>
    <thead><tr><th>Habit</th><th>Category</th><th>Current Streak</th><th>Longest</th><th>Weekly</th><th>Monthly</th></tr></thead>
    <tbody>${habitRowsHtml || '<tr><td colspan="6">No habits recorded yet.</td></tr>'}</tbody>
  </table>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 250);
  }
}
