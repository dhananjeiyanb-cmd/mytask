import React, { useEffect, useMemo, useState } from 'react';
import {
  Cake,
  Bell,
  CalendarPlus,
  CalendarCheck,
  ExternalLink,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Loader2,
  RefreshCw,
  Mail,
  Phone,
  Repeat,
  Clock,
  Star,
  Upload
} from 'lucide-react';
import { ReminderItem, ReminderRecurrence, ReminderType, PersonalSubTab } from '../types';
import {
  getLocalTodayDateStr,
  getNextBirthdayDate,
  getReminderOccurrenceInfo,
  formatReminderMonthDay,
  formatReminderFullDate
} from '../utils/reminderUtils';
import {
  initCalendarAuth,
  googleSignInForCalendar,
  getCachedAccessToken,
  getInclusiveDaysCount
} from '../lib/googleCalendar';
import {
  BulkRemindersUploadModal,
  BulkImportOptions,
  BulkImportResult
} from './BulkRemindersUploadModal';

interface RemindersViewProps {
  reminders: ReminderItem[];
  personalSubTabs?: PersonalSubTab[];
  onSaveReminder: (
    reminder: ReminderItem,
    options?: { syncToGoogleCalendar?: boolean; googleToken?: string }
  ) => Promise<void>;
  onBulkImportReminders: (
    items: ReminderItem[],
    options: BulkImportOptions
  ) => Promise<BulkImportResult>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onToggleCompleteReminder: (reminder: ReminderItem) => Promise<void>;
  onSyncReminderToGoogleCalendar: (
    reminder: ReminderItem,
    googleToken?: string
  ) => Promise<boolean>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

type FilterTab = 'ALL' | 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL' | 'SYNCED';

const LEAD_TIME_OPTIONS = [
  { value: 0, label: 'At event time' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: 2880, label: '2 days before' }
];

const RECURRENCE_LABELS: Record<ReminderRecurrence, string> = {
  NONE: 'One-time',
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly'
};

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  personalSubTabs = [],
  onSaveReminder,
  onBulkImportReminders,
  onDeleteReminder,
  onToggleCompleteReminder,
  onSyncReminderToGoogleCalendar,
  onShowToast
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getCachedAccessToken());
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

  // Composer Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ReminderItem | null>(null);
  const [formType, setFormType] = useState<ReminderType>('BIRTHDAY');
  const [formPersonName, setFormPersonName] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formRelation, setFormRelation] = useState('');
  const [formDate, setFormDate] = useState(getLocalTodayDateStr());
  const [formEndDate, setFormEndDate] = useState('');
  const [formAllDay, setFormAllDay] = useState(true);
  const [formTime, setFormTime] = useState('09:00');
  const [formRecurrence, setFormRecurrence] = useState<ReminderRecurrence>('YEARLY');
  const [formPopupMinutes, setFormPopupMinutes] = useState<number>(1440);
  const [formEmailReminder, setFormEmailReminder] = useState<boolean>(false);
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPersonalSubTabId, setFormPersonalSubTabId] = useState('');
  const [formSyncGoogle, setFormSyncGoogle] = useState<boolean>(true);
  const [isSavingForm, setIsSavingForm] = useState(false);

  useEffect(() => {
    const unsub = initCalendarAuth(
      (user, token) => {
        setGoogleEmail(user.email || user.displayName || 'Connected');
        setGoogleToken(token);
      },
      () => {
        setGoogleEmail(null);
        setGoogleToken(null);
      }
    );
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const ensureGoogleToken = async (): Promise<string | null> => {
    const cached = getCachedAccessToken() || googleToken;
    if (cached) return cached;
    setIsConnectingGoogle(true);
    try {
      const res = await googleSignInForCalendar();
      if (res?.accessToken) {
        setGoogleToken(res.accessToken);
        setGoogleEmail(res.user.email || res.user.displayName || 'Connected');
        return res.accessToken;
      }
      return null;
    } catch (err: any) {
      onShowToast(err?.message || 'Google Calendar sign-in was cancelled.', 'error');
      return null;
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleConnectGoogle = async () => {
    const token = await ensureGoogleToken();
    if (token) {
      onShowToast('Connected to Google Calendar. Reminders can now be synced directly.', 'success');
    }
  };

  const openCreateModal = (presetType: ReminderType) => {
    const isCelebration = presetType === 'BIRTHDAY' || presetType === 'SPECIAL_DAY';
    setEditingReminder(null);
    setFormType(presetType);
    setFormPersonName('');
    setFormTitle('');
    setFormRelation('');
    setFormDate(getLocalTodayDateStr());
    setFormEndDate('');
    setFormAllDay(isCelebration);
    setFormTime('09:00');
    setFormRecurrence(isCelebration ? 'YEARLY' : 'NONE');
    setFormPopupMinutes(isCelebration ? 1440 : 30);
    setFormEmailReminder(false);
    setFormPhone('');
    setFormEmail('');
    setFormNotes('');
    setFormPersonalSubTabId('');
    setFormSyncGoogle(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: ReminderItem) => {
    const isCelebration = item.type === 'BIRTHDAY' || item.type === 'SPECIAL_DAY';
    setEditingReminder(item);
    setFormType(item.type);
    setFormPersonName(item.personName || '');
    setFormTitle(item.title || '');
    setFormRelation(item.relation || '');
    setFormDate(item.date || getLocalTodayDateStr());
    setFormEndDate(item.endDate || '');
    setFormAllDay(item.allDay !== undefined ? item.allDay : isCelebration);
    setFormTime(item.time || '09:00');
    setFormRecurrence(item.recurrence || (isCelebration ? 'YEARLY' : 'NONE'));
    setFormPopupMinutes(
      typeof item.popupMinutesBefore === 'number'
        ? item.popupMinutesBefore
        : isCelebration
        ? 1440
        : 30
    );
    setFormEmailReminder(Boolean(item.sendEmailReminder));
    setFormPhone(item.phone || '');
    setFormEmail(item.email || '');
    setFormNotes(item.notes || '');
    setFormPersonalSubTabId(item.personalSubTabId || '');
    setFormSyncGoogle(Boolean(item.googleCalendarEventId));
    setIsModalOpen(true);
  };

  const handleSwitchFormType = (nextType: ReminderType) => {
    setFormType(nextType);
    if (nextType === 'BIRTHDAY') {
      setFormRecurrence('YEARLY');
      setFormAllDay(true);
      setFormEndDate('');
      if (formPopupMinutes < 60) setFormPopupMinutes(1440);
    } else if (nextType === 'SPECIAL_DAY') {
      setFormRecurrence('YEARLY');
      setFormAllDay(true);
      if (formPopupMinutes < 60) setFormPopupMinutes(1440);
    } else {
      setFormRecurrence('NONE');
      setFormAllDay(false);
      if (formPopupMinutes === 1440) setFormPopupMinutes(30);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanPerson = formPersonName.trim();
    const cleanTitle =
      formType === 'BIRTHDAY'
        ? cleanPerson
          ? `${cleanPerson}'s Birthday`
          : formTitle.trim()
        : formTitle.trim();

    if (formType === 'BIRTHDAY' && !cleanPerson) {
      onShowToast('Please enter the person’s name for this birthday reminder.', 'error');
      return;
    }
    if (!cleanTitle) {
      onShowToast(
        formType === 'SPECIAL_DAY'
          ? 'Please enter a title for this special day.'
          : 'Please enter a reminder title.',
        'error'
      );
      return;
    }
    if (!formDate) {
      onShowToast('Please pick a date.', 'error');
      return;
    }

    setIsSavingForm(true);
    try {
      let tokenForSync: string | undefined;
      if (formSyncGoogle) {
        const obtained = await ensureGoogleToken();
        if (obtained) {
          tokenForSync = obtained;
        }
      }

      const nowIso = new Date().toISOString();
      const hasMultiDayEnd =
        formType !== 'BIRTHDAY' && Boolean(formEndDate && formEndDate > formDate);
      const reminderPayload: ReminderItem = {
        id: editingReminder?.id || `REM_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: formType,
        title: cleanTitle,
        personName: formType === 'BIRTHDAY' ? cleanPerson : undefined,
        relation:
          formType === 'BIRTHDAY' || formType === 'SPECIAL_DAY'
            ? formRelation.trim() || undefined
            : undefined,
        date: formDate,
        endDate: hasMultiDayEnd ? formEndDate : undefined,
        time: formAllDay ? undefined : formTime || '09:00',
        allDay: formAllDay,
        recurrence:
          formType === 'BIRTHDAY'
            ? 'YEARLY'
            : hasMultiDayEnd
            ? 'NONE'
            : formRecurrence,
        popupMinutesBefore: formPopupMinutes,
        sendEmailReminder: formEmailReminder,
        phone: formType === 'BIRTHDAY' ? formPhone.trim() || undefined : undefined,
        email: formType === 'BIRTHDAY' ? formEmail.trim() || undefined : undefined,
        notes: formNotes.trim() || undefined,
        isCompleted: editingReminder?.isCompleted || false,
        googleCalendarEventId: editingReminder?.googleCalendarEventId,
        googleCalendarLink: editingReminder?.googleCalendarLink,
        googleSyncedAt: editingReminder?.googleSyncedAt,
        personalSubTabId: formPersonalSubTabId || undefined,
        createdAt: editingReminder?.createdAt || nowIso,
        updatedAt: nowIso
      };

      await onSaveReminder(reminderPayload, {
        syncToGoogleCalendar: Boolean(formSyncGoogle && tokenForSync),
        googleToken: tokenForSync
      });

      setIsModalOpen(false);
      setEditingReminder(null);
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleRowSyncToGoogleCalendar = async (item: ReminderItem) => {
    setSyncingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const token = await ensureGoogleToken();
      if (!token) return;
      await onSyncReminderToGoogleCalendar(item, token);
    } finally {
      setSyncingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const enrichedReminders = useMemo(() => {
    const todayStr = getLocalTodayDateStr();
    return reminders.map((item) => ({
      item,
      info: getReminderOccurrenceInfo(item, todayStr)
    }));
  }, [reminders]);

  const stats = useMemo(() => {
    const totalBirthdays = enrichedReminders.filter((r) => r.item.type === 'BIRTHDAY').length;
    const totalSpecialDays = enrichedReminders.filter((r) => r.item.type === 'SPECIAL_DAY').length;
    const totalGeneral = enrichedReminders.filter(
      (r) => r.item.type === 'GENERAL' && !r.item.isCompleted
    ).length;
    const upcoming7Days = enrichedReminders.filter(
      (r) => !r.item.isCompleted && r.info.daysUntil >= 0 && r.info.daysUntil <= 7
    ).length;
    const syncedCount = enrichedReminders.filter((r) => Boolean(r.item.googleCalendarEventId)).length;
    const unsyncedList = enrichedReminders
      .filter((r) => !r.item.isCompleted && !r.item.googleCalendarEventId)
      .map((r) => r.item);
    const todayCelebrations = enrichedReminders.filter(
      (r) =>
        !r.item.isCompleted &&
        (r.item.type === 'BIRTHDAY' || r.item.type === 'SPECIAL_DAY') &&
        r.info.isToday
    );

    return {
      totalBirthdays,
      totalSpecialDays,
      totalGeneral,
      upcoming7Days,
      syncedCount,
      unsyncedList,
      todayCelebrations
    };
  }, [enrichedReminders]);

  const handleSyncAllUnsynced = async () => {
    if (stats.unsyncedList.length === 0) return;
    setIsSyncingAll(true);
    try {
      const token = await ensureGoogleToken();
      if (!token) return;
      let synced = 0;
      for (const rem of stats.unsyncedList) {
        const ok = await onSyncReminderToGoogleCalendar(rem, token);
        if (ok) synced++;
      }
      if (synced > 0) {
        onShowToast(
          `Added ${synced} reminder${synced === 1 ? '' : 's'} to Google Calendar.`,
          'success'
        );
      }
    } finally {
      setIsSyncingAll(false);
    }
  };

  const filteredReminders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedReminders
      .filter(({ item }) => {
        if (activeTab === 'BIRTHDAY' && item.type !== 'BIRTHDAY') return false;
        if (activeTab === 'SPECIAL_DAY' && item.type !== 'SPECIAL_DAY') return false;
        if (activeTab === 'GENERAL' && item.type !== 'GENERAL') return false;
        if (activeTab === 'SYNCED' && !item.googleCalendarEventId) return false;
        if (!q) return true;
        const haystack = [
          item.title,
          item.personName,
          item.relation,
          item.notes,
          item.email,
          item.phone,
          item.date
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const aDone = Boolean(a.item.isCompleted);
        const bDone = Boolean(b.item.isCompleted);
        if (aDone !== bDone) return aDone ? 1 : -1;

        const aPast = a.info.isPast;
        const bPast = b.info.isPast;
        if (aPast !== bPast) return aPast ? 1 : -1;

        if (a.info.daysUntil !== b.info.daysUntil) {
          return a.info.daysUntil - b.info.daysUntil;
        }
        return a.item.title.localeCompare(b.item.title);
      });
  }, [enrichedReminders, activeTab, searchQuery]);

  const birthdayPreview = useMemo(() => {
    if (formType !== 'BIRTHDAY' || !formDate) return null;
    return getNextBirthdayDate(formDate);
  }, [formType, formDate]);

  const specialDayPreview = useMemo(() => {
    if (formType !== 'SPECIAL_DAY' || !formDate || formRecurrence !== 'YEARLY') return null;
    return getNextBirthdayDate(formDate);
  }, [formType, formDate, formRecurrence]);

  const multiDaySpanCount = useMemo(() => {
    if (formType === 'BIRTHDAY' || !formDate || !formEndDate || formEndDate <= formDate) return 1;
    return getInclusiveDaysCount(formDate, formEndDate);
  }, [formType, formDate, formEndDate]);

  return (
    <div className="space-y-6 pb-8">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1A1D2B] dark:text-white">
            Reminders, Birthdays &amp; Special Days
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track birthdays, anniversaries, festivals, and special dates individually or via bulk upload to Google Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setIsBulkModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Bulk Upload Dates
          </button>

          <button
            onClick={() => openCreateModal('SPECIAL_DAY')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Star className="w-3.5 h-3.5" />
            Add Special Day
          </button>

          <button
            onClick={() => openCreateModal('BIRTHDAY')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Cake className="w-3.5 h-3.5 text-rose-500" />
            Add Birthday
          </button>

          <button
            onClick={() => openCreateModal('GENERAL')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Reminder
          </button>
        </div>
      </div>

      {/* Google Calendar Sync Bar (Quiet single hairline bar) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarCheck
            className={`w-4 h-4 shrink-0 ${
              googleToken ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
            }`}
          />
          <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
            {googleToken ? (
              <>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Google Calendar connected
                </span>
                {googleEmail && <span className="text-slate-500 dark:text-slate-400"> · {googleEmail}</span>}
              </>
            ) : (
              <span>
                Connect Google Calendar to add yearly birthday events and reminders directly to your calendar.
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stats.unsyncedList.length > 0 && (
            <button
              onClick={handleSyncAllUnsynced}
              disabled={isSyncingAll || isConnectingGoogle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isSyncingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarPlus className="w-3.5 h-3.5" />
              )}
              Sync {stats.unsyncedList.length} to Calendar
            </button>
          )}
          {!googleToken && (
            <button
              onClick={handleConnectGoogle}
              disabled={isConnectingGoogle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isConnectingGoogle ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarPlus className="w-3.5 h-3.5" />
              )}
              Connect Google Calendar
            </button>
          )}
        </div>
      </div>

      {/* Today's Celebrations & Special Days Spotlight */}
      {stats.todayCelebrations.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
            <Star className="w-4 h-4 shrink-0" />
            <span>
              Today&apos;s Celebrations &amp; Special Days ({stats.todayCelebrations.length})
            </span>
          </div>
          <div className="divide-y divide-amber-200/70 dark:divide-amber-800/40">
            {stats.todayCelebrations.map(({ item, info }) => {
              const isBday = item.type === 'BIRTHDAY';
              return (
                <div
                  key={item.id}
                  className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {isBday ? (
                      <Cake className="w-4 h-4 text-rose-500 shrink-0" />
                    ) : (
                      <Star className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {isBday ? item.personName || item.title : item.title}
                        {isBday && info.turningAge ? (
                          <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                            Turning {info.turningAge}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {[item.relation, item.notes].filter(Boolean).join(' · ') ||
                          (isBday ? 'Send birthday wishes today' : 'Marked as a Special Day today')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {item.phone && (
                      <a
                        href={`tel:${item.phone}`}
                        className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#6C47FF] font-medium"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {item.phone}
                      </a>
                    )}
                    {item.email && (
                      <a
                        href={`mailto:${item.email}?subject=${encodeURIComponent(`Happy Birthday ${item.personName || ''}!`)}`}
                        className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#6C47FF] font-medium"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Wish via Email
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Single-Elevation Hairline Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Special Days
          </div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {stats.totalSpecialDays}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Birthdays
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {stats.totalBirthdays}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Next 7 Days
          </div>
          <div className="text-xl font-bold text-[#6C47FF] dark:text-indigo-400 tabular-nums mt-0.5">
            {stats.upcoming7Days}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            In Google Calendar
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {stats.syncedCount}
            <span className="text-xs font-medium text-slate-400 ml-1">/ {reminders.length}</span>
          </div>
        </div>
      </div>

      {/* Underline Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-5 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'All', count: reminders.length },
              { id: 'SPECIAL_DAY', label: 'Special Days', count: stats.totalSpecialDays },
              { id: 'BIRTHDAY', label: 'Birthdays', count: stats.totalBirthdays },
              {
                id: 'GENERAL',
                label: 'General',
                count: reminders.filter((r) => r.type === 'GENERAL').length
              },
              { id: 'SYNCED', label: 'Google Calendar', count: stats.syncedCount }
            ] as Array<{ id: FilterTab; label: string; count: number }>
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
                <span className="ml-1.5 text-[11px] font-normal text-slate-400 tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative pb-2 sm:pb-2.5 w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, note, relation..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#6C47FF]"
          />
        </div>
      </div>

      {/* High-Density Row List */}
      {filteredReminders.length > 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 divide-y divide-slate-200/80 dark:divide-slate-800">
          {filteredReminders.map(({ item, info }) => {
            const isBirthday = item.type === 'BIRTHDAY';
            const isSpecialDay = item.type === 'SPECIAL_DAY';
            const isSyncingRow = Boolean(syncingIds[item.id]);
            const isConfirmingDelete = confirmDeleteId === item.id;
            const daysSpan =
              !isBirthday && item.endDate && item.endDate > item.date
                ? getInclusiveDaysCount(item.date, item.endDate)
                : 1;

            const metaParts: string[] = [];
            if (isBirthday) {
              metaParts.push(formatReminderMonthDay(item.date));
              if (info.turningAge) metaParts.push(`Turning ${info.turningAge}`);
              if (item.relation) metaParts.push(item.relation);
              metaParts.push('Yearly');
            } else if (isSpecialDay) {
              if (daysSpan > 1 && item.endDate) {
                metaParts.push(
                  `${formatReminderFullDate(item.date)} → ${formatReminderFullDate(item.endDate)} (${daysSpan}d)`
                );
              } else if (item.recurrence === 'YEARLY') {
                metaParts.push(formatReminderMonthDay(item.date));
              } else {
                metaParts.push(formatReminderFullDate(item.date));
              }
              if (item.relation) metaParts.push(item.relation);
              if (item.recurrence !== 'NONE') {
                metaParts.push(RECURRENCE_LABELS[item.recurrence]);
              } else if (!item.allDay && item.time) {
                metaParts.push(item.time);
              }
            } else {
              if (daysSpan > 1 && item.endDate) {
                metaParts.push(
                  `${formatReminderFullDate(item.date)} → ${formatReminderFullDate(item.endDate)} (${daysSpan}d)`
                );
              } else {
                metaParts.push(formatReminderFullDate(item.date));
              }
              metaParts.push(item.allDay ? 'All day' : item.time || '09:00');
              if (item.recurrence !== 'NONE') {
                metaParts.push(RECURRENCE_LABELS[item.recurrence]);
              }
            }
            const linkedSubTab = item.personalSubTabId
              ? personalSubTabs.find((st) => st.id === item.personalSubTabId)
              : undefined;
            if (linkedSubTab) {
              metaParts.push(`Personal: ${linkedSubTab.name}`);
            }

            return (
              <div
                key={item.id}
                className={`px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                  item.isCompleted ? 'opacity-60' : ''
                }`}
              >
                {/* Left: Icon / Toggle + Title & Quiet Metadata */}
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {isBirthday ? (
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        info.isToday
                          ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      <Cake className="w-4 h-4" />
                    </div>
                  ) : isSpecialDay ? (
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        info.isToday
                          ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Star className="w-4 h-4" />
                    </div>
                  ) : (
                    <button
                      onClick={() => onToggleCompleteReminder(item)}
                      title={item.isCompleted ? 'Mark active' : 'Mark completed'}
                      className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        item.isCompleted
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 hover:border-[#6C47FF]'
                      }`}
                    >
                      {item.isCompleted && <Check className="w-3.5 h-3.5" />}
                    </button>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span
                        className={`text-sm font-semibold text-slate-900 dark:text-white truncate ${
                          item.isCompleted ? 'line-through' : ''
                        }`}
                      >
                        {isBirthday ? item.personName || item.title : item.title}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        {isBirthday ? 'Birthday' : isSpecialDay ? 'Special Day' : 'Reminder'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{metaParts.join(' · ')}</span>
                      {item.phone && (
                        <>
                          <span>·</span>
                          <a
                            href={`tel:${item.phone}`}
                            className="hover:text-[#6C47FF] transition-colors"
                          >
                            {item.phone}
                          </a>
                        </>
                      )}
                      {item.email && (
                        <>
                          <span>·</span>
                          <a
                            href={`mailto:${item.email}`}
                            className="hover:text-[#6C47FF] transition-colors"
                          >
                            {item.email}
                          </a>
                        </>
                      )}
                    </div>

                    {item.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: Countdown + Google Calendar Action + Edit/Delete */}
                <div className="flex items-center justify-between md:justify-end gap-4 pl-11 md:pl-0 shrink-0">
                  <div className="text-left md:text-right min-w-[92px]">
                    <div
                      className={`text-xs font-semibold tabular-nums ${
                        item.isCompleted
                          ? 'text-slate-400'
                          : info.isToday
                          ? 'text-amber-600 dark:text-amber-400'
                          : info.daysUntil > 0 && info.daysUntil <= 7
                          ? 'text-[#6C47FF] dark:text-indigo-400'
                          : info.isPast
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.isCompleted ? 'Completed' : info.countdownLabel}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatReminderFullDate(info.nextDate)}
                    </div>
                  </div>

                  {/* Google Calendar Sync / Open Link */}
                  <div className="flex items-center gap-1.5">
                    {item.googleCalendarEventId ? (
                      <>
                        {item.googleCalendarLink ? (
                          <a
                            href={item.googleCalendarLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-xs font-medium transition-colors whitespace-nowrap"
                          >
                            <CalendarCheck className="w-3.5 h-3.5" />
                            In Calendar
                            <ExternalLink className="w-3 h-3 opacity-70" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            <CalendarCheck className="w-3.5 h-3.5" />
                            Synced
                          </span>
                        )}
                        <button
                          onClick={() => handleRowSyncToGoogleCalendar(item)}
                          disabled={isSyncingRow}
                          title="Update event in Google Calendar"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isSyncingRow ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleRowSyncToGoogleCalendar(item)}
                        disabled={isSyncingRow}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isSyncingRow ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CalendarPlus className="w-3.5 h-3.5" />
                        )}
                        Add to Calendar
                      </button>
                    )}

                    <button
                      onClick={() => openEditModal(item)}
                      title="Edit reminder"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteReminder(item.id);
                          }}
                          className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(item.id)}
                        title="Delete reminder"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl py-12 px-6 text-center">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
            {activeTab === 'BIRTHDAY' ? (
              <Cake className="w-5 h-5" />
            ) : activeTab === 'SPECIAL_DAY' ? (
              <Star className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {searchQuery
              ? 'No matching dates found'
              : activeTab === 'SPECIAL_DAY'
              ? 'No special days added yet'
              : activeTab === 'BIRTHDAY'
              ? 'No birthday reminders added yet'
              : activeTab === 'SYNCED'
              ? 'No dates synced to Google Calendar yet'
              : 'No reminders or special dates yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Add birthdays, anniversaries, festivals, or upload an entire list of special dates at once and save them directly to Google Calendar.
          </p>
          {!searchQuery && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => setIsBulkModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Upload Dates
              </button>
              <button
                onClick={() => openCreateModal('SPECIAL_DAY')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 text-amber-500" />
                Add Special Day
              </button>
              <button
                onClick={() => openCreateModal('BIRTHDAY')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Cake className="w-3.5 h-3.5 text-rose-500" />
                Add Birthday
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Reminder Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => !isSavingForm && setIsModalOpen(false)}
          />

          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {formType === 'BIRTHDAY' ? (
                  <Cake className="w-4 h-4 text-[#6C47FF]" />
                ) : formType === 'SPECIAL_DAY' ? (
                  <Star className="w-4 h-4 text-amber-500" />
                ) : (
                  <Bell className="w-4 h-4 text-[#6C47FF]" />
                )}
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingReminder
                    ? `Edit ${
                        formType === 'BIRTHDAY'
                          ? 'Birthday'
                          : formType === 'SPECIAL_DAY'
                          ? 'Special Day'
                          : 'Reminder'
                      }`
                    : `New ${
                        formType === 'BIRTHDAY'
                          ? 'Birthday Reminder'
                          : formType === 'SPECIAL_DAY'
                          ? 'Special Day'
                          : 'Reminder'
                      }`}
                </h2>
              </div>
              <button
                onClick={() => !isSavingForm && setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="overflow-y-auto p-5 space-y-4 custom-scrollbar">
              {/* 3-Way Type Switcher */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('SPECIAL_DAY')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'SPECIAL_DAY'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  Special Day
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('BIRTHDAY')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'BIRTHDAY'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Cake className="w-3.5 h-3.5" />
                  Birthday
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('GENERAL')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'GENERAL'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  General
                </button>
              </div>

              {personalSubTabs.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Work Sub-Tab (Optional)
                  </label>
                  <select
                    value={formPersonalSubTabId}
                    onChange={(e) => setFormPersonalSubTabId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  >
                    <option value="">None (General Reminders only)</option>
                    {personalSubTabs.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                        {st.description ? ` (${st.description})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formType === 'BIRTHDAY' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Person Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formPersonName}
                        onChange={(e) => setFormPersonName(e.target.value)}
                        placeholder="e.g., Dr. Ramesh Kumar"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Relation / Department
                      </label>
                      <input
                        type="text"
                        list="birthday-relation-suggestions"
                        value={formRelation}
                        onChange={(e) => setFormRelation(e.target.value)}
                        placeholder="e.g., Faculty, Colleague, Family"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                      <datalist id="birthday-relation-suggestions">
                        <option value="Faculty" />
                        <option value="Department Colleague" />
                        <option value="Principal / Management" />
                        <option value="Student" />
                        <option value="Family" />
                        <option value="Friend" />
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Birthday Date (Date of Birth) *
                    </label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                    />
                    {birthdayPreview && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        Next celebration: {formatReminderFullDate(birthdayPreview.nextDate)}
                        {birthdayPreview.turningAge ? ` · Turning ${birthdayPreview.turningAge}` : ''}
                        {' · Repeats every year'}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="tel"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        placeholder="name@college.edu"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                  </div>
                </>
              ) : formType === 'SPECIAL_DAY' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Special Day Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        placeholder="e.g., Wedding Anniversary, College Annual Day"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Occasion / Category
                      </label>
                      <input
                        type="text"
                        list="special-day-occasion-suggestions"
                        value={formRelation}
                        onChange={(e) => setFormRelation(e.target.value)}
                        placeholder="e.g., Anniversary, Festival, Holiday"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                      <datalist id="special-day-occasion-suggestions">
                        <option value="Anniversary" />
                        <option value="Festival" />
                        <option value="National Holiday" />
                        <option value="College Event" />
                        <option value="Family Milestone" />
                        <option value="Memorial Day" />
                        <option value="Founder's Day" />
                      </datalist>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Special Day Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                      {specialDayPreview && multiDaySpanCount === 1 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          Next occurrence: {formatReminderFullDate(specialDayPreview.nextDate)} · Repeats yearly
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        End Date (Optional multi-day)
                      </label>
                      <input
                        type="date"
                        min={formDate}
                        value={formEndDate}
                        onChange={(e) => setFormEndDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                      {multiDaySpanCount > 1 && (
                        <p className="text-[11px] text-[#6C47FF] dark:text-indigo-400 mt-1 tabular-nums">
                          Continuous {multiDaySpanCount}-day event in Google Calendar
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Reminder Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="e.g., Renew NBA Portal Subscription"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Start Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        End Date (Optional multi-day)
                      </label>
                      <input
                        type="date"
                        min={formDate}
                        value={formEndDate}
                        onChange={(e) => setFormEndDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                      {multiDaySpanCount > 1 && (
                        <p className="text-[11px] text-[#6C47FF] dark:text-indigo-400 mt-1 tabular-nums">
                          Continuous {multiDaySpanCount}-day event in Google Calendar
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Timing, Recurrence & Alert Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Schedule
                    </span>
                  </label>
                  <select
                    value={formAllDay ? 'ALL_DAY' : 'TIMED'}
                    onChange={(e) => setFormAllDay(e.target.value === 'ALL_DAY')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  >
                    <option value="ALL_DAY">All-day banner</option>
                    <option value="TIMED">Specific time</option>
                  </select>
                </div>

                {!formAllDay ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Reminder Time
                    </label>
                    <input
                      type="time"
                      value={formTime}
                      onChange={(e) => setFormTime(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="w-3 h-3" />
                        Repeat
                      </span>
                    </label>
                    <select
                      value={formType === 'BIRTHDAY' ? 'YEARLY' : formRecurrence}
                      disabled={formType === 'BIRTHDAY' || multiDaySpanCount > 1}
                      onChange={(e) => setFormRecurrence(e.target.value as ReminderRecurrence)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:border-[#6C47FF]"
                    >
                      <option value="NONE">One-time</option>
                      <option value="DAILY">Daily</option>
                      <option value="WEEKLY">Weekly</option>
                      <option value="MONTHLY">Monthly</option>
                      <option value="YEARLY">Yearly</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Alert Lead Time
                  </label>
                  <select
                    value={formPopupMinutes}
                    onChange={(e) => setFormPopupMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  >
                    {LEAD_TIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!formAllDay && formType !== 'BIRTHDAY' && multiDaySpanCount === 1 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Repeat Frequency
                  </label>
                  <select
                    value={formRecurrence}
                    onChange={(e) => setFormRecurrence(e.target.value as ReminderRecurrence)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  >
                    <option value="NONE">One-time</option>
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="YEARLY">Yearly</option>
                  </select>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {formType === 'BIRTHDAY'
                    ? 'Notes / Wish Idea (Optional)'
                    : formType === 'SPECIAL_DAY'
                    ? 'Celebration Notes / Plans (Optional)'
                    : 'Notes (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={
                    formType === 'BIRTHDAY'
                      ? 'e.g., Send department card or call in the morning'
                      : formType === 'SPECIAL_DAY'
                      ? 'e.g., Book dinner table, send greetings, or coordinate event'
                      : 'Additional details for this reminder'
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] resize-none"
                />
              </div>

              {/* Google Calendar + Email Checkboxes */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formSyncGoogle}
                    onChange={(e) => setFormSyncGoogle(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {editingReminder?.googleCalendarEventId
                        ? 'Update event in Google Calendar'
                        : 'Also add to Google Calendar'}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {formType === 'BIRTHDAY'
                        ? 'Creates a yearly recurring birthday event on your primary Google Calendar.'
                        : formType === 'SPECIAL_DAY'
                        ? multiDaySpanCount > 1
                          ? `Creates a continuous ${multiDaySpanCount}-day special event on your primary Google Calendar.`
                          : 'Creates a special day event (with yearly recurrence if selected) on your primary Google Calendar.'
                        : multiDaySpanCount > 1
                        ? `Creates a continuous ${multiDaySpanCount}-day event on your primary Google Calendar.`
                        : 'Creates this reminder event with popup alerts on your primary Google Calendar.'}
                    </span>
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formEmailReminder}
                    onChange={(e) => setFormEmailReminder(e.target.checked)}
                    className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Include Google Calendar email alert in addition to popup notification
                  </span>
                </label>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSavingForm}
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSavingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {formSyncGoogle
                    ? editingReminder?.googleCalendarEventId
                      ? 'Save & Update Calendar'
                      : 'Save & Add to Google Calendar'
                    : editingReminder
                    ? 'Save Changes'
                    : formType === 'SPECIAL_DAY'
                    ? 'Save Special Day'
                    : 'Save Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Upload Dates Modal */}
      <BulkRemindersUploadModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        personalSubTabs={personalSubTabs}
        googleToken={googleToken}
        onEnsureGoogleToken={ensureGoogleToken}
        onImportReminders={onBulkImportReminders}
        onShowToast={onShowToast}
      />
    </div>
  );
};
