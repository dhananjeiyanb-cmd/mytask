import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Plus,
  RotateCcw,
  Trash2,
  Edit3,
  Clock,
  Bell,
  BellOff,
  Check,
  X,
  Info,
  Volume2,
  VolumeX,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import { NotificationPreferences, WaterLog, WaterReminderSettings } from '../../types';
import {
  BrowserNotifPermission,
  fetchUserPushStatus,
  getBrowserNotificationPermission,
  isBackgroundPushSupported
} from '../../lib/pushClient';
import {
  DAY_LABELS_SHORT,
  QUICK_WATER_AMOUNTS,
  WATER_INTERVAL_PRESETS,
  ZonedNowParts,
  addDaysToDateStr,
  calculateWaterScheduleTimes,
  formatHHMM,
  getNextWaterReminderTime
} from '../../utils/habitUtils';
import { AnimatedWaterBottle } from './AnimatedWaterBottle';

interface WaterReminderTabProps {
  waterLogs: WaterLog[];
  waterSettings: WaterReminderSettings;
  notificationSettings?: NotificationPreferences;
  clockFormat: '12H' | '24H';
  nowParts: ZonedNowParts;
  onLogWater: (amountMl: number, note?: string) => void;
  onUpdateWaterLog: (log: WaterLog) => void;
  onDeleteWaterLog: (logId: string) => void;
  onUpdateWaterSettings: (updated: WaterReminderSettings) => void;
  onTriggerTestWaterPopup: () => void;
  onEnableMobileWater45Min?: () => Promise<{
    permission: BrowserNotifPermission;
    pushSubscribed: boolean;
    message: string;
  }>;
}

export const WaterReminderTab: React.FC<WaterReminderTabProps> = ({
  waterLogs,
  waterSettings,
  notificationSettings,
  clockFormat,
  nowParts,
  onLogWater,
  onUpdateWaterLog,
  onDeleteWaterLog,
  onUpdateWaterSettings,
  onTriggerTestWaterPopup,
  onEnableMobileWater45Min
}) => {
  const [customMl, setCustomMl] = useState('250');
  const [customNote, setCustomNote] = useState('');
  const [chartRange, setChartRange] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editTime, setEditTime] = useState('');
  const [customIntervalInput, setCustomIntervalInput] = useState(
    String(waterSettings.intervalMinutes)
  );
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [notifPerm, setNotifPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [pushSubCount, setPushSubCount] = useState<number>(0);
  const [isEnablingMobile, setIsEnablingMobile] = useState(false);
  const [mobileFeedback, setMobileFeedback] = useState<string | null>(null);

  React.useEffect(() => {
    setCustomIntervalInput(String(waterSettings.intervalMinutes));
  }, [waterSettings.intervalMinutes]);

  React.useEffect(() => {
    let active = true;
    setNotifPerm(getBrowserNotificationPermission());
    fetchUserPushStatus()
      .then((status) => {
        if (active) setPushSubCount(status.subscriptionCount || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [notificationSettings?.backgroundPushEnabled, waterSettings.enabled, waterSettings.intervalMinutes]);

  const handleEnable45MinClick = async () => {
    if (!onEnableMobileWater45Min) {
      handleIntervalSelect(45);
      onUpdateWaterSettings({ ...waterSettings, enabled: true, intervalMinutes: 45 });
      onTriggerTestWaterPopup();
      return;
    }
    setIsEnablingMobile(true);
    setMobileFeedback(null);
    try {
      const res = await onEnableMobileWater45Min();
      setNotifPerm(res.permission);
      setMobileFeedback(res.message);
      const status = await fetchUserPushStatus().catch(() => null);
      if (status) setPushSubCount(status.subscriptionCount || 0);
    } finally {
      setIsEnablingMobile(false);
    }
  };

  const todayStr = nowParts.dateStr;

  const todayLogs = useMemo(
    () =>
      waterLogs
        .filter((l) => l.date === todayStr)
        .sort((a, b) => b.time.localeCompare(a.time)),
    [waterLogs, todayStr]
  );

  const totalConsumedMl = useMemo(
    () => todayLogs.reduce((sum, l) => sum + l.amountMl, 0),
    [todayLogs]
  );

  const remainingMl = Math.max(0, waterSettings.dailyTargetMl - totalConsumedMl);
  const completionPct = Math.min(
    999,
    Math.round((totalConsumedMl / Math.max(1, waterSettings.dailyTargetMl)) * 100)
  );
  const glassCount = Number(
    (totalConsumedMl / Math.max(50, waterSettings.glassSizeMl)).toFixed(1)
  );
  const lastLog = todayLogs[0];

  const scheduleTimes = useMemo(
    () =>
      calculateWaterScheduleTimes(
        waterSettings.startTime,
        waterSettings.endTime,
        waterSettings.intervalMinutes
      ),
    [waterSettings.startTime, waterSettings.endTime, waterSettings.intervalMinutes]
  );

  const nextReminderInfo = useMemo(
    () => getNextWaterReminderTime(waterSettings, totalConsumedMl, nowParts),
    [waterSettings, totalConsumedMl, nowParts]
  );

  // Historical chart data for Daily (hourly slots today), Weekly (7 days), Monthly (30 days)
  const chartData = useMemo(() => {
    if (chartRange === 'DAILY') {
      const buckets: Record<string, number> = {};
      for (let h = 6; h <= 22; h += 2) {
        const label = `${String(h).padStart(2, '0')}:00`;
        buckets[label] = 0;
      }
      for (const l of todayLogs) {
        const hour = Number((l.time || '09:00').split(':')[0]);
        const bucketHour = Math.max(6, Math.min(22, Math.floor(hour / 2) * 2));
        const key = `${String(bucketHour).padStart(2, '0')}:00`;
        buckets[key] = (buckets[key] || 0) + l.amountMl;
      }
      return Object.entries(buckets).map(([time, amount]) => ({
        label: formatHHMM(time, clockFormat).replace(':00 ', ' '),
        amount
      }));
    }

    const daysCount = chartRange === 'WEEKLY' ? 7 : 30;
    const totalsByDate = new Map<string, number>();
    for (const l of waterLogs) {
      totalsByDate.set(l.date, (totalsByDate.get(l.date) || 0) + l.amountMl);
    }

    const points: Array<{ label: string; amount: number }> = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = addDaysToDateStr(todayStr, -i);
      const shortLabel =
        chartRange === 'WEEKLY'
          ? DAY_LABELS_SHORT[new Date(`${d}T00:00:00Z`).getUTCDay()]
          : d.slice(5);
      points.push({
        label: shortLabel,
        amount: totalsByDate.get(d) || 0
      });
    }
    return points;
  }, [chartRange, todayLogs, waterLogs, todayStr, clockFormat]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(customMl));
    if (!Number.isFinite(val) || val < 10 || val > 5000) return;
    onLogWater(val, customNote.trim() || undefined);
    setCustomNote('');
  };

  const handleStartEdit = (log: WaterLog) => {
    setEditingLogId(log.id);
    setEditAmount(String(log.amountMl));
    setEditTime(log.time);
  };

  const handleSaveEdit = (log: WaterLog) => {
    const amt = Math.round(Number(editAmount));
    if (!Number.isFinite(amt) || amt < 10 || amt > 5000) return;
    onUpdateWaterLog({
      ...log,
      amountMl: amt,
      time: editTime || log.time
    });
    setEditingLogId(null);
  };

  const handleUndoLast = () => {
    if (lastLog) {
      onDeleteWaterLog(lastLog.id);
    }
  };

  const toggleActiveDay = (dayIndex: number) => {
    const exists = waterSettings.activeDays.includes(dayIndex);
    const next = exists
      ? waterSettings.activeDays.filter((d) => d !== dayIndex)
      : [...waterSettings.activeDays, dayIndex].sort((a, b) => a - b);
    onUpdateWaterSettings({
      ...waterSettings,
      activeDays: next.length > 0 ? next : [dayIndex]
    });
  };

  const handleIntervalSelect = (mins: number) => {
    setCustomIntervalInput(String(mins));
    onUpdateWaterSettings({ ...waterSettings, intervalMinutes: mins });
  };

  const handleCustomIntervalApply = () => {
    const parsed = Math.max(5, Math.min(480, Math.round(Number(customIntervalInput) || 45)));
    setCustomIntervalInput(String(parsed));
    onUpdateWaterSettings({ ...waterSettings, intervalMinutes: parsed });
  };

  const goalAchieved = totalConsumedMl >= waterSettings.dailyTargetMl;
  const is45MinActive =
    waterSettings.enabled &&
    waterSettings.intervalMinutes === 45 &&
    notifPerm === 'granted' &&
    Boolean(notificationSettings?.desktopNotificationEnabled);
  const pushSupported = isBackgroundPushSupported();

  return (
    <div className="space-y-6">
      {/* 1-Tap Mobile 45-Min Popup Alerts Banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 transition-colors ${
          is45MinActive
            ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25'
            : notifPerm === 'denied'
            ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/25'
            : 'border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/25'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                is45MinActive
                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  : notifPerm === 'denied'
                  ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300'
                  : 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
              }`}
            >
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Mobile 45-Min Water Popups
                </h3>
                {is45MinActive ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Active · Every 45 min{pushSubCount > 0 ? ` · ${pushSubCount} device(s) synced` : ''}
                  </span>
                ) : notifPerm === 'denied' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Notifications Blocked on Device
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    {waterSettings.enabled
                      ? `Interval: every ${waterSettings.intervalMinutes} min · Permission: ${notifPerm}`
                      : 'Paused · Tap to turn on 45-min alerts'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {notifPerm === 'denied'
                  ? 'Notifications are blocked in your browser or phone app settings. Allow notifications for this site, then tap Enable again.'
                  : `Get vibrating popups with quick "Drank ${waterSettings.glassSizeMl}ml" and "Snooze 10m" buttons every 45 minutes (${formatHHMM(waterSettings.startTime, clockFormat)} – ${formatHHMM(waterSettings.endTime, clockFormat)}).`}
              </p>
              {mobileFeedback && (
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100 pt-0.5">
                  {mobileFeedback}
                </p>
              )}
              {!pushSupported && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Background push requires installing this app to your Home Screen (iOS 16.4+ or Android Chrome).
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {waterSettings.intervalMinutes !== 45 && (
              <button
                type="button"
                onClick={() => handleIntervalSelect(45)}
                className="px-3 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors"
              >
                Set to 45 min
              </button>
            )}
            <button
              type="button"
              onClick={handleEnable45MinClick}
              disabled={isEnablingMobile}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                is45MinActive
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
            >
              {isEnablingMobile ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              {is45MinActive ? 'Sync & Test 45-Min Popup' : 'Enable 45-Min Phone Popups'}
            </button>
            <button
              type="button"
              onClick={onTriggerTestWaterPopup}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Test Popup
            </button>
          </div>
        </div>
        <p className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400">
          Mobile tip: On Android, set battery usage to Unrestricted for reliable closed-app popups. On iPhone, open from the Home Screen icon (iOS 16.4+) to receive push popups.
        </p>
      </div>

      {/* Top Water Hero & Quick Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Animated Bottle & Live Hydration Metrics */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Daily Hydration Tracker
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {goalAchieved
                  ? 'Daily water goal achieved.'
                  : `${remainingMl.toLocaleString()} ml remaining to reach your daily target.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateWaterSettings({ ...waterSettings, enabled: !waterSettings.enabled })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                waterSettings.enabled
                  ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {waterSettings.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              {waterSettings.enabled ? 'Active' : 'Paused'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 my-2">
            <AnimatedWaterBottle
              consumedMl={totalConsumedMl}
              targetMl={waterSettings.dailyTargetMl}
              size="lg"
            />
            <div className="flex-1 w-full space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Consumed
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {totalConsumedMl.toLocaleString()} ml
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Daily Target
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {waterSettings.dailyTargetMl.toLocaleString()} ml
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Remaining
                  </div>
                  <div className="text-base font-semibold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
                    {remainingMl.toLocaleString()} ml
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Glasses ({waterSettings.glassSizeMl}ml)
                  </div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {glassCount}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Last intake</span>
                  <span className="font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                    {lastLog ? `${formatHHMM(lastLog.time, clockFormat)} (${lastLog.amountMl} ml)` : 'Not logged yet'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Next reminder</span>
                  <span className="font-medium text-sky-700 dark:text-sky-400 tabular-nums">
                    {nextReminderInfo.nextTimeHHMM
                      ? formatHHMM(nextReminderInfo.nextTimeHHMM, clockFormat)
                      : nextReminderInfo.statusLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
            <span>
              2500 ml is a customizable default target, not a medical recommendation. Adjust your target and glass size anytime below.
            </span>
          </p>
        </div>

        {/* Right: Quick Intake Buttons + Custom Input + Today's Log */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Quick Water Intake
              </h3>
              <div className="flex items-center gap-2">
                {lastLog && (
                  <button
                    type="button"
                    onClick={handleUndoLast}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Undo last ({lastLog.amountMl} ml)
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTriggerTestWaterPopup}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Preview Popup
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {QUICK_WATER_AMOUNTS.map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => onLogWater(ml)}
                  className="group flex flex-col items-center justify-center py-3 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-sky-400 dark:hover:border-sky-500 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors"
                >
                  <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 mb-1" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                    +{ml} ml
                  </span>
                </button>
              ))}
            </div>

            {/* Custom Amount Form */}
            <form onSubmit={handleCustomSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="number"
                  min={10}
                  max={5000}
                  step={10}
                  value={customMl}
                  onChange={(e) => setCustomMl(e.target.value)}
                  className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  placeholder="ml"
                  aria-label="Custom water amount in ml"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  placeholder="Optional note (e.g., After morning walk)"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                Log Custom
              </button>
            </form>
          </div>

          {/* Today's Intake History Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Today&apos;s Water Entries ({todayLogs.length})
              </h4>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Progress: {completionPct}%
              </span>
            </div>
            {todayLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                No water logged today yet. Tap a quick button above to record your first glass.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {todayLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs bg-white dark:bg-slate-900"
                  >
                    {editingLogId === log.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={10}
                          max={5000}
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-20 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(log)}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLogId(null)}
                          className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatHHMM(log.time, clockFormat)}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            +{log.amountMl} ml
                          </span>
                          {log.note && (
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              · {log.note}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(log)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                            title="Edit entry"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteWaterLog(log.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smart Water Timer & Automatic Schedule Section */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Smart Water Timer & Automatic Schedule
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {formatHHMM(waterSettings.startTime, clockFormat)} – {formatHHMM(waterSettings.endTime, clockFormat)} · Every {waterSettings.intervalMinutes} min · {scheduleTimes.length} reminders/day
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSettingsPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {showSettingsPanel ? 'Hide Schedule Settings' : 'Customize Target & Timer'}
          </button>
        </div>

        {/* Editable Water Settings Panel */}
        {showSettingsPanel && (
          <div className="py-4 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Daily Target (ml)
              </label>
              <input
                type="number"
                min={500}
                max={10000}
                step={100}
                value={waterSettings.dailyTargetMl}
                onChange={(e) =>
                  onUpdateWaterSettings({
                    ...waterSettings,
                    dailyTargetMl: Math.max(500, Math.min(10000, Number(e.target.value) || 2500))
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Glass Size (ml)
              </label>
              <input
                type="number"
                min={50}
                max={1500}
                step={25}
                value={waterSettings.glassSizeMl}
                onChange={(e) =>
                  onUpdateWaterSettings({
                    ...waterSettings,
                    glassSizeMl: Math.max(50, Math.min(1500, Number(e.target.value) || 250))
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                type="time"
                value={waterSettings.startTime}
                onChange={(e) =>
                  onUpdateWaterSettings({ ...waterSettings, startTime: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                type="time"
                value={waterSettings.endTime}
                onChange={(e) =>
                  onUpdateWaterSettings({ ...waterSettings, endTime: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Reminder Interval (Minutes)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {WATER_INTERVAL_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleIntervalSelect(mins)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors tabular-nums ${
                      waterSettings.intervalMinutes === mins
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <div className="flex items-center gap-1 ml-1">
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={customIntervalInput}
                    onChange={(e) => setCustomIntervalInput(e.target.value)}
                    className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white tabular-nums"
                    aria-label="Custom interval minutes"
                  />
                  <button
                    type="button"
                    onClick={handleCustomIntervalApply}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Active Days
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS_SHORT.map((label, idx) => {
                  const active = waterSettings.activeDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleActiveDay(idx)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-4 flex flex-wrap items-center gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={waterSettings.autoPauseWhenGoalReached}
                  onChange={(e) =>
                    onUpdateWaterSettings({
                      ...waterSettings,
                      autoPauseWhenGoalReached: e.target.checked
                    })
                  }
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                Automatically pause remaining water reminders once daily target is achieved
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateWaterSettings({
                    ...waterSettings,
                    soundEnabled: !waterSettings.soundEnabled
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {waterSettings.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-sky-600" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                Reminder chime: {waterSettings.soundEnabled ? 'On' : 'Muted'}
              </button>
            </div>
          </div>
        )}

        {/* Calculated Reminder Schedule Grid */}
        <div className="pt-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2.5">
            Automatically Calculated Reminder Slots
          </div>
          {scheduleTimes.length === 0 ? (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              End time must be after start time to calculate reminder slots.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 gap-2">
              {scheduleTimes.map((t) => {
                const isNext = nextReminderInfo.nextTimeHHMM === t;
                const isPast = t <= nowParts.hhmm;
                return (
                  <div
                    key={t}
                    className={`px-2.5 py-2 rounded-lg border text-center text-xs font-medium tabular-nums ${
                      isNext
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 ring-1 ring-sky-500/30'
                        : isPast
                        ? 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 text-slate-400 dark:text-slate-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {formatHHMM(t, clockFormat)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Historical Water Intake Chart (Daily / Weekly / Monthly) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Historical Water Intake
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track hydration consistency against your {waterSettings.dailyTargetMl.toLocaleString()} ml goal.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
            {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setChartRange(range)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  chartRange === range
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {range === 'DAILY' ? 'Today' : range === 'WEEKLY' ? '7 Days' : '30 Days'}
              </button>
            ))}
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(val: number) => [`${val.toLocaleString()} ml`, 'Water Intake']}
                contentStyle={{
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  fontSize: 12
                }}
              />
              {chartRange !== 'DAILY' && (
                <ReferenceLine
                  y={waterSettings.dailyTargetMl}
                  stroke="#0284c7"
                  strokeDasharray="4 4"
                />
              )}
              <Bar dataKey="amount" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
