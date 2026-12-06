import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Trash2,
  Volume2,
  Moon,
  Clock,
  ShieldCheck,
  Send,
  AlertCircle,
  CheckCircle2,
  Smartphone
} from 'lucide-react';
import {
  HabitSettingsDoc,
  NotificationCategory,
  NotificationPreferences
} from '../../types';
import {
  TIMEZONE_OPTIONS,
  ZonedNowParts,
  calculateWaterScheduleTimes,
  formatHHMM,
  playNotificationSound
} from '../../utils/habitUtils';
import {
  BrowserNotifPermission,
  fetchUserPushStatus,
  getBrowserNotificationPermission,
  isBackgroundPushSupported,
  requestBrowserNotificationPermission,
  sendServerTestPush,
  showBrowserDesktopNotification,
  subscribeBrowserToBackgroundPush,
  unsubscribeBrowserFromBackgroundPush
} from '../../lib/pushClient';
import { PWAInstallButton } from '../PWAControls';

interface HabitNotificationsSettingsTabProps {
  settings: HabitSettingsDoc;
  nowParts: ZonedNowParts;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateSettings: (next: HabitSettingsDoc) => void;
  onTriggerTestInAppPopup: () => void;
  onNavigateToWater: () => void;
  onSyncScheduleNow: () => void;
}

export const HabitNotificationsSettingsTab: React.FC<HabitNotificationsSettingsTabProps> = ({
  settings,
  nowParts,
  isDarkMode,
  onToggleDarkMode,
  onUpdateSettings,
  onTriggerTestInAppPopup,
  onNavigateToWater,
  onSyncScheduleNow
}) => {
  const [subPanel, setSubPanel] = useState<'CENTER' | 'SETTINGS'>('CENTER');
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'UPCOMING' | 'DELIVERED' | 'COMPLETED' | 'SNOOZED' | 'MISSED'
  >('ALL');

  const [browserPerm, setBrowserPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [pushStatus, setPushStatus] = useState<{
    subscriptionCount: number;
    hasSchedule: boolean;
    vapidConfiguredViaEnv: boolean;
  }>({ subscriptionCount: 0, hasSchedule: false, vapidConfiguredViaEnv: false });
  const [pushBusy, setPushBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const pushSupported = isBackgroundPushSupported();

  useEffect(() => {
    void fetchUserPushStatus().then(setPushStatus);
  }, []);

  const updateNotifPrefs = (patch: Partial<NotificationPreferences>) => {
    onUpdateSettings({
      ...settings,
      notifications: { ...settings.notifications, ...patch }
    });
  };

  // Build upcoming preview list (water slots + active snoozes)
  const upcomingItems = useMemo(() => {
    const items: Array<{
      id: string;
      category: NotificationCategory;
      title: string;
      message: string;
      time: string;
      status: 'UPCOMING' | 'SNOOZED';
    }> = [];

    if (settings.water.enabled) {
      const times = calculateWaterScheduleTimes(
        settings.water.startTime,
        settings.water.endTime,
        settings.water.intervalMinutes
      );
      times
        .filter((t) => t > nowParts.hhmm)
        .slice(0, 6)
        .forEach((t) => {
          items.push({
            id: `up-water-${t}`,
            category: 'WATER',
            title: 'Water Drinking Reminder',
            message: `Scheduled hydration check (${settings.water.glassSizeMl} ml glass).`,
            time: formatHHMM(t, settings.notifications.clockFormat),
            status: 'UPCOMING'
          });
        });
    }

    settings.snoozedReminders.forEach((s) => {
      items.push({
        id: s.id,
        category: s.category,
        title: `Snoozed: ${s.title}`,
        message: s.message,
        time: new Date(s.triggerAtIso).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        }),
        status: 'SNOOZED'
      });
    });

    return items;
  }, [settings, nowParts.hhmm]);

  const filteredLogs = useMemo(() => {
    return settings.notificationLogs
      .filter((l) => (categoryFilter === 'ALL' ? true : l.category === categoryFilter))
      .filter((l) => {
        if (statusFilter === 'ALL') return true;
        if (statusFilter === 'MISSED') return l.status === 'MISSED' || l.status === 'SKIPPED';
        return l.status === statusFilter;
      });
  }, [settings.notificationLogs, categoryFilter, statusFilter]);

  const unreadCount = useMemo(
    () => settings.notificationLogs.filter((l) => !l.isRead).length,
    [settings.notificationLogs]
  );

  const handleMarkAllRead = () => {
    onUpdateSettings({
      ...settings,
      notificationLogs: settings.notificationLogs.map((l) => ({ ...l, isRead: true }))
    });
  };

  const handleClearHistory = () => {
    onUpdateSettings({
      ...settings,
      notificationLogs: []
    });
  };

  const handleEnableBrowserNotifications = async () => {
    const res = await requestBrowserNotificationPermission();
    setBrowserPerm(res);
    if (res === 'granted') {
      updateNotifPrefs({ desktopNotificationEnabled: true });
      setStatusMessage({ type: 'ok', text: 'Browser desktop notifications enabled.' });
      showBrowserDesktopNotification({
        title: 'Desktop Notifications Enabled',
        body: 'You will now receive timely water, habit, and routine reminders.',
        onClick: onNavigateToWater
      });
    } else if (res === 'denied') {
      setStatusMessage({
        type: 'err',
        text: 'Notifications are blocked in your browser site settings. Allow notifications in the address bar lock icon to re-enable.'
      });
    }
  };

  const handleToggleBackgroundPush = async () => {
    setPushBusy(true);
    setStatusMessage(null);
    try {
      if (settings.notifications.backgroundPushEnabled && pushStatus.subscriptionCount > 0) {
        await unsubscribeBrowserFromBackgroundPush();
        updateNotifPrefs({ backgroundPushEnabled: false });
        const st = await fetchUserPushStatus();
        setPushStatus(st);
        setStatusMessage({ type: 'ok', text: 'Background Web Push disabled for this browser.' });
      } else {
        if (browserPerm !== 'granted') {
          const perm = await requestBrowserNotificationPermission();
          setBrowserPerm(perm);
          if (perm !== 'granted') {
            setStatusMessage({
              type: 'err',
              text: 'Notification permission is required before enabling Background Web Push.'
            });
            return;
          }
        }
        const res = await subscribeBrowserToBackgroundPush();
        if (res.success) {
          updateNotifPrefs({ backgroundPushEnabled: true, desktopNotificationEnabled: true });
          onSyncScheduleNow();
          const st = await fetchUserPushStatus();
          setPushStatus(st);
          setStatusMessage({ type: 'ok', text: res.message });
        } else {
          setStatusMessage({ type: 'err', text: res.message });
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestDesktop = () => {
    if (browserPerm !== 'granted') {
      setStatusMessage({
        type: 'err',
        text: 'Click "Enable Notifications" first to test browser desktop notifications.'
      });
      return;
    }
    if (settings.notifications.soundEnabled) {
      playNotificationSound(settings.notifications.soundVolume, 'WATER');
    }
    showBrowserDesktopNotification({
      title: 'WATER REMINDER',
      body: 'It is time to drink water. Click to open your Hydration Dashboard.',
      onClick: onNavigateToWater
    });
    setStatusMessage({ type: 'ok', text: 'Sent browser desktop notification.' });
  };

  const handleTestServerPush = async () => {
    setPushBusy(true);
    setStatusMessage(null);
    try {
      const res = await sendServerTestPush();
      setStatusMessage({ type: res.success ? 'ok' : 'err', text: res.message });
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubPanel('CENTER')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
              subPanel === 'CENTER'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            Notification Center
            {unreadCount > 0 && (
              <span className="font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                ({unreadCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubPanel('SETTINGS')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
              subPanel === 'SETTINGS'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            Alert, Push & App Settings
          </button>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
            statusMessage.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {statusMessage.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {subPanel === 'CENTER' ? (
        <div className="space-y-5">
          {/* Category & Status Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as NotificationCategory | 'ALL')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="ALL">All Categories</option>
                <option value="WATER">Water Reminder</option>
                <option value="HABIT">Habit Reminder</option>
                <option value="TASK">Task Reminder</option>
                <option value="PERSONAL">Personal Reminder</option>
                <option value="SYSTEM">System Notification</option>
              </select>

              <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
                {(['ALL', 'UPCOMING', 'DELIVERED', 'COMPLETED', 'SNOOZED', 'MISSED'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                        statusFilter === st
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              {settings.notificationLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear history
                </button>
              )}
            </div>
          </div>

          {/* Upcoming & Snoozed Queue */}
          {(statusFilter === 'ALL' || statusFilter === 'UPCOMING' || statusFilter === 'SNOOZED') && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                Upcoming & Snoozed Queue ({upcomingItems.length})
              </h3>
              {upcomingItems.length === 0 ? (
                <p className="text-xs text-slate-400">No upcoming alerts queued for the rest of today.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingItems
                    .filter((i) => (categoryFilter === 'ALL' ? true : i.category === categoryFilter))
                    .filter((i) =>
                      statusFilter === 'SNOOZED'
                        ? i.status === 'SNOOZED'
                        : statusFilter === 'UPCOMING'
                        ? i.status === 'UPCOMING'
                        : true
                    )
                    .map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {item.category} · {item.message}
                          </div>
                        </div>
                        <span className="font-mono text-xs font-medium text-sky-700 dark:text-sky-400 tabular-nums shrink-0">
                          {item.time}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Delivered / Actioned Notification Log */}
          {statusFilter !== 'UPCOMING' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Notification History ({filteredLogs.length})
                </h3>
                <button
                  type="button"
                  onClick={onTriggerTestInAppPopup}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Trigger Test Popup
                </button>
              </div>
              {filteredLogs.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No delivered notifications match this filter yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                  {filteredLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`px-4 py-3 flex items-start justify-between gap-3 text-xs ${
                        log.isRead ? '' : 'bg-sky-50/40 dark:bg-sky-950/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {log.title}
                        </div>
                        <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                          {log.message}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                          {log.category} · {new Date(log.deliveredAtIso).toLocaleString()}
                          {log.actionTaken ? ` · Action: ${log.actionTaken}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          log.status === 'COMPLETED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : log.status === 'SNOOZED'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {log.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* SETTINGS PANEL */
        <div className="space-y-5">
          {/* Level 2: Explicit Browser Notification Setup Card (NEVER auto-prompts) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-sky-600" />
                  Enable Browser Notifications
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Permission status:{' '}
                  <strong className="text-slate-800 dark:text-slate-200 uppercase">
                    {browserPerm}
                  </strong>
                  . Receive desktop notifications for water, habits, and daily routines — click any alert to open the exact module.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {browserPerm !== 'granted' ? (
                  <button
                    type="button"
                    disabled={browserPerm === 'unsupported'}
                    onClick={() => {
                      void handleEnableBrowserNotifications();
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Enable Notifications
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleTestDesktop}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Test Desktop Alert
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTriggerTestInAppPopup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-200 dark:border-sky-800 text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                >
                  Test In-App Popup
                </button>
              </div>
            </div>
          </div>

          {/* Level 3: Background Web Push (Service Worker + Express Scheduler) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Background Web Push Notifications (PWA Service Worker)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Deliver reminders through the background scheduler when your browser supports PushManager and VAPID.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!pushSupported || pushBusy}
                  onClick={() => {
                    void handleToggleBackgroundPush();
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                    settings.notifications.backgroundPushEnabled && pushStatus.subscriptionCount > 0
                      ? 'border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {pushBusy
                    ? 'Working...'
                    : settings.notifications.backgroundPushEnabled &&
                      pushStatus.subscriptionCount > 0
                    ? 'Disable Background Push'
                    : 'Subscribe Background Push'}
                </button>
                {pushStatus.subscriptionCount > 0 && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => {
                      void handleTestServerPush();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send Test Push
                  </button>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Active browser subscriptions:{' '}
                <strong className="tabular-nums text-slate-900 dark:text-white">
                  {pushStatus.subscriptionCount}
                </strong>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                VAPID secrets:{' '}
                {pushStatus.vapidConfiguredViaEnv
                  ? 'Configured via server env secrets'
                  : 'Runtime ephemeral key (add VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY to server secrets for delivery across server restarts)'}
              </span>
            </div>
          </div>

          {/* Notification Channels, Sound, Quiet Hours & Regional Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-sky-600" />
                Alert Channels, Sound & Quiet Hours
              </h3>

              <div className="space-y-2.5 text-xs">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-300">
                    Level 1: In-App Smart Popup Notifications
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.notifications.inAppPopupEnabled}
                    onChange={(e) => updateNotifPrefs({ inAppPopupEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-sky-600"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-300">
                    Level 2: Browser Desktop Notifications
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.notifications.desktopNotificationEnabled}
                    onChange={(e) =>
                      updateNotifPrefs({ desktopNotificationEnabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-sky-600"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-300">Notification Chime Sound</span>
                  <input
                    type="checkbox"
                    checked={settings.notifications.soundEnabled}
                    onChange={(e) => updateNotifPrefs({ soundEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-sky-600"
                  />
                </label>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-slate-700 dark:text-slate-300">
                    Volume ({Math.round(settings.notifications.soundVolume * 100)}%)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.1}
                      value={settings.notifications.soundVolume}
                      onChange={(e) =>
                        updateNotifPrefs({ soundVolume: Number(e.target.value) })
                      }
                      className="w-28 accent-sky-600"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        playNotificationSound(settings.notifications.soundVolume, 'WATER')
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                    >
                      Play
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-slate-700 dark:text-slate-300">Default Snooze Duration</span>
                  <select
                    value={settings.notifications.defaultSnoozeMinutes}
                    onChange={(e) =>
                      updateNotifPrefs({ defaultSnoozeMinutes: Number(e.target.value) })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700 dark:text-slate-300 font-medium flex items-center gap-1.5">
                      <Moon className="w-3.5 h-3.5 text-slate-400" />
                      Quiet Hours (Suppress popups while resting)
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.notifications.quietHoursEnabled}
                      onChange={(e) => updateNotifPrefs({ quietHoursEnabled: e.target.checked })}
                      className="rounded border-slate-300 text-sky-600"
                    />
                  </label>
                  {settings.notifications.quietHoursEnabled && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Start</label>
                        <input
                          type="time"
                          value={settings.notifications.quietHoursStart}
                          onChange={(e) => updateNotifPrefs({ quietHoursStart: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">End</label>
                        <input
                          type="time"
                          value={settings.notifications.quietHoursEnd}
                          onChange={(e) => updateNotifPrefs({ quietHoursEnd: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600" />
                Timezone, Clock & Display Preferences
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                    Timezone (Default: Asia/Kolkata)
                  </label>
                  <select
                    value={settings.notifications.timezone}
                    onChange={(e) => updateNotifPrefs({ timezone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                      Time Format
                    </label>
                    <select
                      value={settings.notifications.clockFormat}
                      onChange={(e) =>
                        updateNotifPrefs({ clockFormat: e.target.value as '12H' | '24H' })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="12H">12-Hour (9:00 AM)</option>
                      <option value="24H">24-Hour (09:00)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                      Date Format
                    </label>
                    <select
                      value={settings.notifications.dateFormat}
                      onChange={(e) =>
                        updateNotifPrefs({
                          dateFormat: e.target.value as 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    Application Theme
                  </span>
                  <button
                    type="button"
                    onClick={onToggleDarkMode}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
