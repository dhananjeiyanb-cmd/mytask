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
  Upload,
  Receipt,
  MessageCircle,
  Send,
  CheckSquare,
  ArrowUpRight
} from 'lucide-react';
import {
  ReminderItem,
  ReminderRecurrence,
  ReminderType,
  PersonalSubTab,
  Task,
  WhatsAppBirthdayConfig
} from '../types';
import {
  findLinkedTaskForReminder,
  getLocalTodayDateStr,
  getNextBirthdayDate,
  getReminderOccurrenceInfo,
  formatReminderMonthDay,
  formatReminderFullDate,
  isTaskEligibleReminder,
  REMINDER_RECURRENCE_LABELS,
  REMINDER_RECURRENCE_SHORT_LABELS
} from '../utils/reminderUtils';
import {
  WhatsAppServerStatus,
  buildWhatsAppShareUrl,
  formatWhatsAppDisplay,
  getEffectiveWhatsAppNumber,
  renderBirthdayMessage,
  renderBirthdayMessageForReminder,
  renderWhatsAppMessageForReminder,
  sendWhatsAppBirthdayNowApi
} from '../utils/whatsappBirthdayUtils';
import { isBrandEquityReminderId } from '../utils/brandEquityReminders';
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
import { WhatsAppBirthdayModal } from './WhatsAppBirthdayModal';
import { AcademicScheduleModal } from './AcademicScheduleModal';
import {
  COMBINED_EVEN_SEM_2026_27_DATES,
  isAcademicScheduleReminder
} from '../utils/academicScheduleEven2026_27';

interface RemindersViewProps {
  reminders: ReminderItem[];
  tasks?: Task[];
  personalSubTabs?: PersonalSubTab[];
  whatsappConfig: WhatsAppBirthdayConfig;
  whatsappServerStatus: WhatsAppServerStatus | null;
  onSaveWhatsAppConfig: (next: WhatsAppBirthdayConfig) => Promise<void>;
  onRecordWhatsAppWish: (
    reminder: ReminderItem,
    provider: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK',
    message: string,
    status: 'SENT' | 'OPENED_WEB' | 'FAILED',
    error?: string
  ) => Promise<void>;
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
  onConvertReminderToTask?: (reminder: ReminderItem) => Promise<Task | undefined>;
  onConvertReminderToFollowUp?: (reminder: ReminderItem) => Promise<Task | undefined>;
  onSelectTask?: (task: Task) => void;
  onSyncReminderToGoogleCalendar: (
    reminder: ReminderItem,
    googleToken?: string
  ) => Promise<boolean>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

type FilterTab = 'TODAY_UPCOMING' | 'BILL' | 'SPECIAL_DAY' | 'BIRTHDAY' | 'ACADEMIC' | 'GENERAL' | 'SYNCED';
type UpcomingWindow = 0 | 7 | 15 | 30;

const LEAD_TIME_OPTIONS = [
  { value: 0, label: 'At event time' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: 2880, label: '2 days before' },
  { value: 4320, label: '3 days before' }
];

const QUICK_BILL_PRESETS: Array<{
  title: string;
  billCategory: string;
  recurrence: ReminderRecurrence;
  label: string;
}> = [
  { title: 'Phone Bill', billCategory: 'Phone Bill', recurrence: 'MONTHLY', label: 'Phone Bill · Monthly' },
  { title: 'EB Bill', billCategory: 'EB Bill', recurrence: 'BI_MONTHLY', label: 'EB Bill · Bi-Monthly' },
  { title: 'LIC Premium', billCategory: 'LIC / Insurance', recurrence: 'YEARLY', label: 'LIC · Yearly' },
  { title: 'Broadband / Wi-Fi', billCategory: 'Broadband / Wi-Fi', recurrence: 'MONTHLY', label: 'Wi-Fi · Monthly' },
  { title: 'Gas / Water Bill', billCategory: 'Gas / Water', recurrence: 'MONTHLY', label: 'Gas / Water · Monthly' },
  { title: 'Credit Card Bill', billCategory: 'Credit Card', recurrence: 'MONTHLY', label: 'Credit Card · Monthly' },
  { title: 'EMI / Loan', billCategory: 'EMI / Loan', recurrence: 'MONTHLY', label: 'EMI · Monthly' },
  { title: 'House Rent', billCategory: 'House Rent', recurrence: 'MONTHLY', label: 'Rent · Monthly' }
];

const RECURRENCE_SELECT_OPTIONS: Array<{ value: ReminderRecurrence; label: string }> = [
  { value: 'MONTHLY', label: 'Monthly (Every Month)' },
  { value: 'BI_WEEKLY', label: 'Every 2 Weeks (Fortnightly)' },
  { value: 'BI_MONTHLY', label: 'Bi-Monthly (Every 2 Months)' },
  { value: 'QUARTERLY', label: 'Quarterly (Every 3 Months)' },
  { value: 'HALF_YEARLY', label: 'Half-Yearly (Every 6 Months)' },
  { value: 'YEARLY', label: 'Yearly (Every Year)' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'NONE', label: 'One-time' }
];

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  tasks = [],
  personalSubTabs = [],
  whatsappConfig,
  whatsappServerStatus,
  onSaveWhatsAppConfig,
  onRecordWhatsAppWish,
  onSaveReminder,
  onBulkImportReminders,
  onDeleteReminder,
  onToggleCompleteReminder,
  onConvertReminderToTask,
  onConvertReminderToFollowUp,
  onSelectTask,
  onSyncReminderToGoogleCalendar,
  onShowToast
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('TODAY_UPCOMING');
  const [upcomingWindow, setUpcomingWindow] = useState<UpcomingWindow>(7);
  const [searchQuery, setSearchQuery] = useState('');
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getCachedAccessToken());
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [sendingWhatsappIds, setSendingWhatsappIds] = useState<Record<string, boolean>>({});
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isAcademicModalOpen, setIsAcademicModalOpen] = useState(false);

  // Composer Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ReminderItem | null>(null);
  const [formType, setFormType] = useState<ReminderType>('BIRTHDAY');
  const [formPersonName, setFormPersonName] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formRelation, setFormRelation] = useState('');
  const [formBillCategory, setFormBillCategory] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formConsumerNumber, setFormConsumerNumber] = useState('');
  const [formDate, setFormDate] = useState(getLocalTodayDateStr());
  const [formEndDate, setFormEndDate] = useState('');
  const [formAllDay, setFormAllDay] = useState(true);
  const [formTime, setFormTime] = useState('09:00');
  const [formRecurrence, setFormRecurrence] = useState<ReminderRecurrence>('YEARLY');
  const [formPopupMinutes, setFormPopupMinutes] = useState<number>(1440);
  const [formEmailReminder, setFormEmailReminder] = useState<boolean>(false);
  const [formPhone, setFormPhone] = useState('');
  const [formWhatsappAutoSend, setFormWhatsappAutoSend] = useState<boolean>(true);
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPersonalSubTabId, setFormPersonalSubTabId] = useState('');
  const [formSyncGoogle, setFormSyncGoogle] = useState<boolean>(true);
  const [formGeneralAction, setFormGeneralAction] = useState<'TASK' | 'FOLLOW_UP' | 'WHATSAPP'>('TASK');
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
    const isBill = presetType === 'BILL';
    setEditingReminder(null);
    setFormType(presetType);
    setFormPersonName('');
    setFormTitle('');
    setFormRelation('');
    setFormBillCategory(isBill ? 'Phone Bill' : '');
    setFormAmount('');
    setFormConsumerNumber('');
    setFormDate(getLocalTodayDateStr());
    setFormEndDate('');
    setFormAllDay(isCelebration || isBill);
    setFormTime('09:00');
    setFormRecurrence(isCelebration ? 'YEARLY' : isBill ? 'MONTHLY' : 'NONE');
    setFormPopupMinutes(isCelebration || isBill ? 1440 : 30);
    setFormEmailReminder(false);
    setFormPhone('');
    setFormWhatsappAutoSend(true);
    setFormEmail('');
    setFormNotes('');
    setFormPersonalSubTabId('');
    setFormSyncGoogle(true);
    setFormGeneralAction('TASK');
    setIsModalOpen(true);
  };

  const openEditModal = (item: ReminderItem) => {
    const isCelebration = item.type === 'BIRTHDAY' || item.type === 'SPECIAL_DAY';
    const isBill = item.type === 'BILL';
    const linked = isTaskEligibleReminder(item) ? findLinkedTaskForReminder(tasks, item.id) : undefined;
    setEditingReminder(item);
    setFormType(item.type);
    setFormPersonName(item.personName || '');
    setFormTitle(item.title || '');
    setFormRelation(item.relation || '');
    setFormBillCategory(item.billCategory || '');
    setFormAmount(item.amount || '');
    setFormConsumerNumber(item.consumerNumber || '');
    setFormDate(item.date || getLocalTodayDateStr());
    setFormEndDate(item.endDate || '');
    setFormAllDay(item.allDay !== undefined ? item.allDay : isCelebration || isBill);
    setFormTime(item.time || '09:00');
    setFormRecurrence(item.recurrence || (isCelebration ? 'YEARLY' : isBill ? 'MONTHLY' : 'NONE'));
    setFormPopupMinutes(
      typeof item.popupMinutesBefore === 'number'
        ? item.popupMinutesBefore
        : isCelebration || isBill
        ? 1440
        : 30
    );
    setFormEmailReminder(Boolean(item.sendEmailReminder));
    setFormPhone(item.whatsappNumber || item.phone || '');
    setFormWhatsappAutoSend(item.whatsappAutoSend !== false);
    setFormEmail(item.email || '');
    setFormNotes(item.notes || '');
    setFormPersonalSubTabId(item.personalSubTabId || '');
    setFormSyncGoogle(Boolean(item.googleCalendarEventId));
    setFormGeneralAction(
      linked && (linked.category === 'FOLLOW_UPS' || linked.followUpRequired)
        ? 'FOLLOW_UP'
        : item.whatsappNumber || item.phone
        ? 'WHATSAPP'
        : 'TASK'
    );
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
    } else if (nextType === 'BILL') {
      if (formRecurrence === 'NONE' || formRecurrence === 'DAILY') {
        setFormRecurrence('MONTHLY');
      }
      setFormAllDay(true);
      setFormEndDate('');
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
        formType === 'BILL'
          ? 'Please enter a bill name (e.g., Phone Bill, EB Bill, LIC).'
          : formType === 'SPECIAL_DAY'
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
        formType !== 'BIRTHDAY' && formType !== 'BILL' && Boolean(formEndDate && formEndDate > formDate);
      const reminderPayload: ReminderItem = {
        id: editingReminder?.id || `REM_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: formType,
        title: cleanTitle,
        personName: formType === 'BIRTHDAY' ? cleanPerson : undefined,
        relation:
          formType === 'BIRTHDAY' || formType === 'SPECIAL_DAY'
            ? formRelation.trim() || undefined
            : undefined,
        billCategory: formType === 'BILL' ? formBillCategory.trim() || undefined : undefined,
        amount: formType === 'BILL' ? formAmount.trim() || undefined : undefined,
        consumerNumber: formType === 'BILL' ? formConsumerNumber.trim() || undefined : undefined,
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
        phone: formPhone.trim() || undefined,
        whatsappNumber: formPhone.trim() || undefined,
        whatsappAutoSend:
          formType === 'BIRTHDAY' && formPhone.trim() ? formWhatsappAutoSend : undefined,
        lastWhatsappSentYear: editingReminder?.lastWhatsappSentYear,
        lastWhatsappSentAt: editingReminder?.lastWhatsappSentAt,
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

      if (formType === 'GENERAL' && formGeneralAction === 'FOLLOW_UP' && onConvertReminderToFollowUp) {
        await onConvertReminderToFollowUp(reminderPayload);
      }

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

  const handleSendWhatsAppWishNow = async (item: ReminderItem) => {
    const rawNumber = getEffectiveWhatsAppNumber(item);
    if (!rawNumber) {
      onShowToast('Add a WhatsApp number for this person first.', 'error');
      return;
    }
    const renderedMsg = renderBirthdayMessageForReminder(item, whatsappConfig);
    setSendingWhatsappIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const result = await sendWhatsAppBirthdayNowApi({
        recipientNumber: rawNumber,
        defaultCountryCode: whatsappConfig.defaultCountryCode,
        message: renderedMsg,
        personName: item.personName || item.title,
        reminderId: item.id
      });
      if (result.success) {
        await onRecordWhatsAppWish(item, 'WHATSAPP_CLOUD_API', renderedMsg, 'SENT');
        onShowToast(
          `Birthday wish sent on WhatsApp to ${item.personName || item.title}!`,
          'success'
        );
      } else {
        await onRecordWhatsAppWish(
          item,
          'WHATSAPP_CLOUD_API',
          renderedMsg,
          'FAILED',
          result.error || 'Delivery failed'
        );
        onShowToast(
          result.error ||
            'Cloud API not configured yet — use the Open WhatsApp link to send immediately.',
          'info'
        );
      }
    } finally {
      setSendingWhatsappIds((prev) => ({ ...prev, [item.id]: false }));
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
    const totalBills = enrichedReminders.filter((r) => r.item.type === 'BILL').length;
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
        (r.item.type === 'BIRTHDAY' || r.item.type === 'SPECIAL_DAY' || r.item.type === 'BILL') &&
        r.info.isToday
    );

    const todayCount = enrichedReminders.filter(
      (r) => !r.item.isCompleted && r.info.isToday
    ).length;
    const todayAndUpcomingCount = enrichedReminders.filter(
      (r) => !r.item.isCompleted && r.info.daysUntil >= 0 && r.info.daysUntil <= upcomingWindow
    ).length;
    const upcoming30DaysCount = enrichedReminders.filter(
      (r) => !r.item.isCompleted && r.info.daysUntil >= 0 && r.info.daysUntil <= 30
    ).length;

    const totalAcademic = enrichedReminders.filter((r) =>
      isAcademicScheduleReminder(r.item)
    ).length;

    const birthdaysWithWhatsappCount = enrichedReminders.filter(
      (r) => r.item.type === 'BIRTHDAY' && Boolean(getEffectiveWhatsAppNumber(r.item))
    ).length;

    return {
      totalBills,
      totalBirthdays,
      birthdaysWithWhatsappCount,
      totalSpecialDays,
      totalGeneral,
      totalAcademic,
      todayCount,
      todayAndUpcomingCount,
      upcoming30DaysCount,
      upcoming7Days,
      syncedCount,
      unsyncedList,
      todayCelebrations
    };
  }, [enrichedReminders, upcomingWindow]);

  const currentYear = new Date().getFullYear();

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
      .filter(({ item, info }) => {
        if (activeTab === 'TODAY_UPCOMING') {
          if (item.isCompleted) return false;
          if (info.daysUntil < 0 || info.daysUntil > upcomingWindow) return false;
        }
        if (activeTab === 'BILL' && item.type !== 'BILL') return false;
        if (activeTab === 'BIRTHDAY' && item.type !== 'BIRTHDAY') return false;
        if (activeTab === 'SPECIAL_DAY' && item.type !== 'SPECIAL_DAY') return false;
        if (activeTab === 'ACADEMIC' && !isAcademicScheduleReminder(item)) return false;
        if (activeTab === 'GENERAL' && item.type !== 'GENERAL') return false;
        if (activeTab === 'SYNCED' && !item.googleCalendarEventId) return false;
        if (!q) return true;
        const haystack = [
          item.title,
          item.personName,
          item.relation,
          item.billCategory,
          item.amount,
          item.consumerNumber,
          item.notes,
          item.email,
          item.phone,
          item.whatsappNumber,
          item.date,
          REMINDER_RECURRENCE_LABELS[item.recurrence]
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
  }, [enrichedReminders, activeTab, upcomingWindow, searchQuery]);

  const birthdayPreview = useMemo(() => {
    if (formType !== 'BIRTHDAY' || !formDate) return null;
    return getNextBirthdayDate(formDate);
  }, [formType, formDate]);

  const specialDayPreview = useMemo(() => {
    if (formType !== 'SPECIAL_DAY' || !formDate || formRecurrence !== 'YEARLY') return null;
    return getNextBirthdayDate(formDate);
  }, [formType, formDate, formRecurrence]);

  const billSchedulePreview = useMemo(() => {
    if (formType !== 'BILL' || !formDate) return null;
    return getReminderOccurrenceInfo({
      id: 'preview',
      type: 'BILL',
      title: formTitle || 'Bill',
      date: formDate,
      recurrence: formRecurrence
    });
  }, [formType, formDate, formRecurrence, formTitle]);

  const multiDaySpanCount = useMemo(() => {
    if (formType === 'BIRTHDAY' || formType === 'BILL' || !formDate || !formEndDate || formEndDate <= formDate) return 1;
    return getInclusiveDaysCount(formDate, formEndDate);
  }, [formType, formDate, formEndDate]);

  return (
    <div className="space-y-6 pb-8">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1A1D2B] dark:text-white">
            Reminders, Bills &amp; Special Days
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            General Reminders can be used as Tasks, Follow-ups, or WhatsApp messages and sync automatically into Today Task &amp; All Tasks. Birthdays &amp; Special Days are WhatsApp wish &amp; Calendar only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setIsAcademicModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            Even Sem 2026–27 ({COMBINED_EVEN_SEM_2026_27_DATES.length})
          </button>

          <button
            onClick={() => setIsWhatsAppModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp Auto-Wish
          </button>

          <button
            onClick={() => openCreateModal('BILL')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" />
            Add Bill Reminder
          </button>

          <button
            onClick={() => setIsBulkModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Bulk Upload
          </button>

          <button
            onClick={() => openCreateModal('SPECIAL_DAY')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Star className="w-3.5 h-3.5" />
            Special Day
          </button>

          <button
            onClick={() => openCreateModal('BIRTHDAY')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Cake className="w-3.5 h-3.5 text-rose-500" />
            Birthday
          </button>

          <button
            onClick={() => openCreateModal('GENERAL')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Reminder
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

      {/* WhatsApp Birthday Auto-Wish Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 px-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageCircle
            className={`w-4 h-4 shrink-0 ${
              whatsappConfig.enabled
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-400'
            }`}
          />
          <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
            <span className="font-semibold text-slate-900 dark:text-white">
              WhatsApp Birthday Wishes:
            </span>{' '}
            <span className="tabular-nums">
              {stats.birthdaysWithWhatsappCount}/{stats.totalBirthdays} birthdays with WhatsApp number
            </span>
            {whatsappConfig.senderWhatsAppNumber ? (
              <span className="text-slate-500 dark:text-slate-400">
                {' '}· From {formatWhatsAppDisplay(whatsappConfig.senderWhatsAppNumber, whatsappConfig.defaultCountryCode)}
              </span>
            ) : null}
            <span className="text-slate-500 dark:text-slate-400">
              {' '}·{' '}
              {whatsappServerStatus?.cloudApiConfigured && whatsappConfig.enabled
                ? `Auto-sends daily at ${whatsappConfig.sendTime}`
                : whatsappConfig.enabled
                ? `Scheduled ${whatsappConfig.sendTime} (1-click ready)`
                : 'Manual 1-click mode'}
            </span>
          </div>
        </div>
        <button
          onClick={() => setIsWhatsAppModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Templates &amp; Sender Setup
        </button>
      </div>

      {/* Even Sem 2026–27 Combined Academic Schedule Quick-Add Bar */}
      {stats.totalAcademic === 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 px-4 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarCheck className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
              <span className="font-semibold text-slate-900 dark:text-white">
                Even Sem 2026–27 Combined Schedule Ready:
              </span>{' '}
              <span className="tabular-nums">
                {COMBINED_EVEN_SEM_2026_27_DATES.length} unique dates (II, III, IV B.E/B.Tech &amp; II M.E/M.Tech/MBA merged — 0 repeated dates)
              </span>
            </div>
          </div>
          <button
            onClick={() => setIsAcademicModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Review &amp; Add to Reminders &amp; Calendar
          </button>
        </div>
      )}

      {/* Today's Due Bills, Celebrations & Special Days Spotlight */}
      {stats.todayCelebrations.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
            <Star className="w-4 h-4 shrink-0" />
            <span>
              Due Today — Bills &amp; Celebrations ({stats.todayCelebrations.length})
            </span>
          </div>
          <div className="divide-y divide-amber-200/70 dark:divide-amber-800/40">
            {stats.todayCelebrations.map(({ item, info }) => {
              const isBday = item.type === 'BIRTHDAY';
              const isBill = item.type === 'BILL';
              const effectiveWa = getEffectiveWhatsAppNumber(item);
              const renderedMsg = renderWhatsAppMessageForReminder(item, whatsappConfig);
              const waUrl = buildWhatsAppShareUrl(
                effectiveWa,
                renderedMsg,
                whatsappConfig.defaultCountryCode
              );
              const wishedThisYear = isBday && item.lastWhatsappSentYear === currentYear;
              const isSendingWa = Boolean(sendingWhatsappIds[item.id]);

              return (
                <div
                  key={item.id}
                  className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {isBill ? (
                      <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    ) : isBday ? (
                      <Cake className="w-4 h-4 text-rose-500 shrink-0" />
                    ) : (
                      <Star className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center flex-wrap gap-2">
                        <span>{isBday ? item.personName || item.title : item.title}</span>
                        {isBill && item.amount ? (
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                            {item.amount}
                          </span>
                        ) : null}
                        {isBday && info.turningAge ? (
                          <span className="text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                            Turning {info.turningAge}
                          </span>
                        ) : null}
                        {wishedThisYear && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            · Wished {currentYear}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {isBill
                          ? [
                              item.billCategory,
                              REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence],
                              item.consumerNumber ? `A/C: ${item.consumerNumber}` : undefined,
                              item.notes
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : [item.relation, item.notes].filter(Boolean).join(' · ') ||
                            (isBday ? 'Send birthday wishes today' : 'Marked as a Special Day today')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {isBday && effectiveWa && whatsappServerStatus?.cloudApiConfigured && (
                      <button
                        type="button"
                        disabled={isSendingWa}
                        onClick={() => void handleSendWhatsAppWishNow(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isSendingWa ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {wishedThisYear ? 'Resend Auto-Wish' : 'Send Auto-Wish'}
                      </button>
                    )}
                    {!isBrandEquityReminderId(item.id) && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (isBday) {
                            void onRecordWhatsAppWish(item, 'WA_ME_LINK', renderedMsg, 'OPENED_WEB');
                          }
                        }}
                        title={
                          effectiveWa
                            ? `Open WhatsApp chat with ${item.personName || item.title} (${formatWhatsAppDisplay(effectiveWa, whatsappConfig.defaultCountryCode)})`
                            : 'Open WhatsApp with message pre-filled — pick contact on your phone to send'
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {isBday || item.type === 'SPECIAL_DAY' ? 'Wish on WhatsApp' : 'WhatsApp'}
                      </a>
                    )}
                    {effectiveWa && (
                      <a
                        href={`tel:${effectiveWa}`}
                        className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#6C47FF] font-medium"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {formatWhatsAppDisplay(effectiveWa, whatsappConfig.defaultCountryCode)}
                      </a>
                    )}
                    {item.email && (
                      <a
                        href={`mailto:${item.email}?subject=${encodeURIComponent(`Happy Birthday ${item.personName || ''}!`)}`}
                        className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#6C47FF] font-medium"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Email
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
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recurring Bills
          </div>
          <div className="text-xl font-bold text-teal-600 dark:text-teal-400 tabular-nums mt-0.5">
            {stats.totalBills}
          </div>
        </div>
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
        <div className="px-4 py-3.5 col-span-2 sm:col-span-1">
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
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-5 overflow-x-auto">
            {(
              [
                {
                  id: 'TODAY_UPCOMING',
                  label: 'Today & Upcoming',
                  count: stats.todayAndUpcomingCount
                },
                { id: 'BILL', label: 'Bills (Phone, EB, LIC)', count: stats.totalBills },
                { id: 'SPECIAL_DAY', label: 'Special Days', count: stats.totalSpecialDays },
                { id: 'BIRTHDAY', label: 'Birthdays', count: stats.totalBirthdays },
                { id: 'ACADEMIC', label: 'Academic 2026–27', count: stats.totalAcademic },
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

        {/* Today / Upcoming Window Selector (Shown on Today & Upcoming tab) */}
        {activeTab === 'TODAY_UPCOMING' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Showing</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {upcomingWindow === 0
                  ? "Today's reminders only"
                  : `Today & next ${upcomingWindow} days`}
              </span>
              <span className="tabular-nums text-slate-400">
                ({stats.todayCount} today · {Math.max(0, stats.todayAndUpcomingCount - stats.todayCount)} upcoming)
              </span>
            </div>
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-0.5">
              {(
                [
                  { days: 0, label: 'Today' },
                  { days: 7, label: 'Next 7 Days' },
                  { days: 15, label: 'Next 15 Days' },
                  { days: 30, label: 'Next 30 Days' }
                ] as Array<{ days: UpcomingWindow; label: string }>
              ).map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setUpcomingWindow(opt.days)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    upcomingWindow === opt.days
                      ? 'bg-white dark:bg-slate-800 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* High-Density Row List */}
      {filteredReminders.length > 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 divide-y divide-slate-200/80 dark:divide-slate-800">
          {filteredReminders.map(({ item, info }) => {
            const isBill = item.type === 'BILL';
            const isBirthday = item.type === 'BIRTHDAY';
            const isSpecialDay = item.type === 'SPECIAL_DAY';
            const isSyncingRow = Boolean(syncingIds[item.id]);
            const isConfirmingDelete = confirmDeleteId === item.id;
            const daysSpan =
              !isBirthday && !isBill && item.endDate && item.endDate > item.date
                ? getInclusiveDaysCount(item.date, item.endDate)
                : 1;

            const metaParts: string[] = [];
            if (isBill) {
              if (item.billCategory) metaParts.push(item.billCategory);
              if (item.amount) metaParts.push(item.amount);
              metaParts.push(REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence] || item.recurrence);
              if (item.consumerNumber) metaParts.push(`A/C: ${item.consumerNumber}`);
            } else if (isBirthday) {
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
                metaParts.push(REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence] || item.recurrence);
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
                metaParts.push(REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence] || item.recurrence);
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
                  {isBill ? (
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        info.isToday
                          ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400'
                          : 'bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400'
                      }`}
                    >
                      <Receipt className="w-4 h-4" />
                    </div>
                  ) : isBirthday ? (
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
                      <span className={`text-[11px] font-medium ${isBill ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`}>
                        {isBill
                          ? `Bill · ${REMINDER_RECURRENCE_SHORT_LABELS[item.recurrence] || item.recurrence}`
                          : isBirthday
                          ? 'Birthday'
                          : isSpecialDay
                          ? 'Special Day'
                          : 'Reminder'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{metaParts.join(' · ')}</span>
                      {getEffectiveWhatsAppNumber(item) && (() => {
                        const rowWaNum = getEffectiveWhatsAppNumber(item);
                        const rowWaMsg = renderWhatsAppMessageForReminder(item, whatsappConfig);
                        const rowWaHref = buildWhatsAppShareUrl(
                          rowWaNum,
                          rowWaMsg,
                          whatsappConfig.defaultCountryCode
                        );
                        return (
                          <>
                            <span>·</span>
                            <a
                              href={rowWaHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (isBirthday) {
                                  void onRecordWhatsAppWish(item, 'WA_ME_LINK', rowWaMsg, 'OPENED_WEB');
                                }
                              }}
                              title="Tap to open WhatsApp chat directly on your phone"
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                            >
                              <MessageCircle className="w-3 h-3" />
                              {formatWhatsAppDisplay(rowWaNum, whatsappConfig.defaultCountryCode)}
                            </a>
                            {isBirthday && item.lastWhatsappSentYear === currentYear ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                · Wished {currentYear}
                              </span>
                            ) : isBirthday && item.whatsappAutoSend !== false && whatsappConfig.enabled ? (
                              <span className="text-slate-400 dark:text-slate-500">
                                · Auto-Wish On
                              </span>
                            ) : null}
                          </>
                        );
                      })()}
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

                {/* Right: Countdown + WhatsApp + Google Calendar Action + Edit/Delete */}
                <div className="flex items-center justify-between md:justify-end gap-3 pl-11 md:pl-0 shrink-0 flex-wrap">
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

                  {/* Task / Follow-up (General Reminders only), WhatsApp & Google Calendar Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isTaskEligibleReminder(item) && !isBrandEquityReminderId(item.id) && (() => {
                      const linkedTask = findLinkedTaskForReminder(tasks, item.id);
                      const isFollowUp =
                        Boolean(linkedTask && (linkedTask.category === 'FOLLOW_UPS' || linkedTask.followUpRequired));
                      return (
                        <>
                          {linkedTask ? (
                            <button
                              type="button"
                              onClick={() => onSelectTask?.(linkedTask)}
                              title={isFollowUp ? 'Open linked Follow-up' : 'Open linked Task'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isFollowUp
                                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                                  : 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-[#6C47FF] dark:text-indigo-300 hover:bg-indigo-100'
                              }`}
                            >
                              <CheckSquare className="w-3.5 h-3.5" />
                              {isFollowUp ? 'In Follow-ups' : 'In Tasks'}
                            </button>
                          ) : (
                            onConvertReminderToTask && (
                              <button
                                type="button"
                                onClick={() => void onConvertReminderToTask(item)}
                                title="Promote to a full Task with priority & timer"
                                className="inline-flex items-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CheckSquare className="w-3.5 h-3.5" />
                                + Task
                              </button>
                            )
                          )}
                          {!isFollowUp && onConvertReminderToFollowUp && (
                            <button
                              type="button"
                              onClick={() => void onConvertReminderToFollowUp(item)}
                              title="Add to Follow-ups"
                              className="inline-flex items-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              Follow-up
                            </button>
                          )}
                        </>
                      );
                    })()}

                    {!isBrandEquityReminderId(item.id) && (() => {
                      const effectiveWa = getEffectiveWhatsAppNumber(item);
                      const renderedMsg = renderWhatsAppMessageForReminder(item, whatsappConfig);
                      const waUrl = buildWhatsAppShareUrl(
                        effectiveWa,
                        renderedMsg,
                        whatsappConfig.defaultCountryCode
                      );
                      const isSendingWa = Boolean(sendingWhatsappIds[item.id]);
                      return (
                        <>
                          {isBirthday && effectiveWa && whatsappServerStatus?.cloudApiConfigured && (
                            <button
                              type="button"
                              disabled={isSendingWa}
                              onClick={() => void handleSendWhatsAppWishNow(item)}
                              title="Send birthday wish automatically via WhatsApp Cloud API"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isSendingWa ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              Send Wish
                            </button>
                          )}
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (isBirthday) {
                                void onRecordWhatsAppWish(
                                  item,
                                  'WA_ME_LINK',
                                  renderedMsg,
                                  'OPENED_WEB'
                                );
                              }
                            }}
                            title={
                              effectiveWa
                                ? `Open WhatsApp chat pre-filled for ${item.personName || item.title}`
                                : 'Open WhatsApp with message pre-filled — pick contact on your phone to send'
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                              effectiveWa || isBirthday || isSpecialDay
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                : 'border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {isBirthday || isSpecialDay ? 'Wish on WhatsApp' : 'WhatsApp'}
                          </a>
                        </>
                      );
                    })()}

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
            {activeTab === 'BILL' ? (
              <Receipt className="w-5 h-5 text-teal-600" />
            ) : activeTab === 'BIRTHDAY' ? (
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
              : activeTab === 'TODAY_UPCOMING'
              ? upcomingWindow === 0
                ? 'No reminders due today'
                : `No reminders due today or in the next ${upcomingWindow} days`
              : activeTab === 'BILL'
              ? 'No recurring bills added yet'
              : activeTab === 'SPECIAL_DAY'
              ? 'No special days added yet'
              : activeTab === 'BIRTHDAY'
              ? 'No birthday reminders added yet'
              : activeTab === 'SYNCED'
              ? 'No dates synced to Google Calendar yet'
              : 'No general reminders added yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {activeTab === 'TODAY_UPCOMING' && reminders.length > 0 && !searchQuery
              ? 'Only today’s and upcoming reminders are shown here. Switch to Next 30 Days or open Bills, Special Days, Birthdays, or General to browse later dates.'
              : 'Add monthly Phone Bills, bi-monthly EB Bills, yearly LIC premiums, birthdays, or upload a list of dates directly to your Calendar & Google Calendar.'}
          </p>
          {!searchQuery && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {activeTab === 'TODAY_UPCOMING' && upcomingWindow < 30 && stats.upcoming30DaysCount > 0 && (
                <button
                  onClick={() => setUpcomingWindow(30)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Show Next 30 Days ({stats.upcoming30DaysCount})
                </button>
              )}
              <button
                onClick={() => openCreateModal('BILL')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Add Bill Reminder
              </button>
              <button
                onClick={() => setIsBulkModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#6C47FF]" />
                Bulk Upload Dates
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
                {formType === 'BILL' ? (
                  <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                ) : formType === 'BIRTHDAY' ? (
                  <Cake className="w-4 h-4 text-[#6C47FF]" />
                ) : formType === 'SPECIAL_DAY' ? (
                  <Star className="w-4 h-4 text-amber-500" />
                ) : (
                  <Bell className="w-4 h-4 text-[#6C47FF]" />
                )}
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingReminder
                    ? `Edit ${
                        formType === 'BILL'
                          ? 'Bill Reminder'
                          : formType === 'BIRTHDAY'
                          ? 'Birthday'
                          : formType === 'SPECIAL_DAY'
                          ? 'Special Day'
                          : 'Reminder'
                      }`
                    : `New ${
                        formType === 'BILL'
                          ? 'Bill Reminder'
                          : formType === 'BIRTHDAY'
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
              {/* 4-Way Type Switcher */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('BILL')}
                  className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'BILL'
                      ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Bill
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('SPECIAL_DAY')}
                  className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'SPECIAL_DAY'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  Special
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('BIRTHDAY')}
                  className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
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
                  className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'GENERAL'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  General
                </button>
              </div>

              {(formType === 'BIRTHDAY' || formType === 'SPECIAL_DAY') && (
                <div className="px-3 py-2 rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 text-[11.5px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    WhatsApp wish &amp; Calendar only — {formType === 'BIRTHDAY' ? 'birthdays' : 'special days'} stay out of your Task lists.
                  </span>
                </div>
              )}

              {formType === 'GENERAL' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Use Reminder As
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                    {(
                      [
                        { id: 'TASK', label: 'Task', icon: CheckSquare },
                        { id: 'FOLLOW_UP', label: 'Follow-up', icon: ArrowUpRight },
                        { id: 'WHATSAPP', label: 'WhatsApp Msg', icon: MessageCircle }
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = formGeneralAction === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFormGeneralAction(opt.id)}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formGeneralAction === 'TASK'
                      ? 'Automatically appears in Today Task & All Tasks so you can mark it done easily.'
                      : formGeneralAction === 'FOLLOW_UP'
                      ? 'Adds directly to Follow-ups and syncs completion status.'
                      : 'Ready for 1-tap WhatsApp message — also visible in Today Task & All Tasks.'}
                  </p>
                </div>
              )}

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

              {formType === 'BILL' ? (
                <>
                  {/* Quick Bill Templates */}
                  {!editingReminder && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        Quick Bill Presets
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_BILL_PRESETS.map((preset) => (
                          <button
                            key={preset.title}
                            type="button"
                            onClick={() => {
                              setFormTitle(preset.title);
                              setFormBillCategory(preset.billCategory);
                              setFormRecurrence(preset.recurrence);
                            }}
                            className="px-2.5 py-1 rounded-md border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-[11px] font-semibold text-teal-800 dark:text-teal-300 transition-colors cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bill Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        placeholder="e.g., Phone Bill, EB Bill, LIC Policy"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bill Category
                      </label>
                      <input
                        type="text"
                        list="bill-category-suggestions"
                        value={formBillCategory}
                        onChange={(e) => setFormBillCategory(e.target.value)}
                        placeholder="e.g., Phone Bill, EB Bill, LIC"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                      />
                      <datalist id="bill-category-suggestions">
                        <option value="Phone Bill" />
                        <option value="EB Bill" />
                        <option value="LIC / Insurance" />
                        <option value="Broadband / Wi-Fi" />
                        <option value="Gas / Water" />
                        <option value="Credit Card" />
                        <option value="EMI / Loan" />
                        <option value="House Rent" />
                        <option value="DTH / OTT" />
                        <option value="Property / Vehicle Tax" />
                      </datalist>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        First / Next Due Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 tabular-nums"
                      />
                      {billSchedulePreview && (
                        <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-1 tabular-nums">
                          Next due: {formatReminderFullDate(billSchedulePreview.nextDate)} · {REMINDER_RECURRENCE_SHORT_LABELS[formRecurrence]}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Amount (Optional)
                      </label>
                      <input
                        type="text"
                        value={formAmount}
                        onChange={(e) => setFormAmount(e.target.value)}
                        placeholder="e.g., ₹1,200"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Consumer / Policy / Account No. (Optional)
                    </label>
                    <input
                      type="text"
                      value={formConsumerNumber}
                      onChange={(e) => setFormConsumerNumber(e.target.value)}
                      placeholder="e.g., EB Service No., LIC Policy No., Mobile No."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </>
              ) : formType === 'BIRTHDAY' ? (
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
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3 h-3 text-emerald-600" />
                          WhatsApp Number (for Auto-Wish)
                        </span>
                      </label>
                      <input
                        type="tel"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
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

                  {formPhone.trim() && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-2">
                      <label className="flex items-start gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formWhatsappAutoSend}
                          onChange={(e) => setFormWhatsappAutoSend(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                        />
                        <span className="text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Automatically send WhatsApp birthday wish
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            Uses your saved birthday template with {formPersonName.trim() || 'their name'} at {whatsappConfig.sendTime}.
                          </span>
                        </span>
                      </label>
                      {formPersonName.trim() && (
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-900/50 px-2.5 py-2 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line">
                          {renderBirthdayMessage(
                            (whatsappConfig.templates.find(
                              (t) => t.id === whatsappConfig.activeTemplateId
                            ) || whatsappConfig.templates[0])?.body || 'Happy Birthday {{name}}!',
                            {
                              name: formPersonName.trim(),
                              relation: formRelation.trim() || undefined,
                              age: birthdayPreview?.turningAge,
                              sender: whatsappConfig.senderName
                            }
                          )}
                        </div>
                      )}
                    </div>
                  )}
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
                      {RECURRENCE_SELECT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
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
                    {RECURRENCE_SELECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formType !== 'BIRTHDAY' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3 text-emerald-600" />
                      WhatsApp Number (Optional — for 1-tap send on phone)
                    </span>
                  </label>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+91 98765 43210 (leave blank to pick contact in WhatsApp)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                  />
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {formType === 'BILL'
                    ? 'Payment Portal / Notes (Optional)'
                    : formType === 'BIRTHDAY'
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
                    formType === 'BILL'
                      ? 'e.g., Pay via GPay / TANGEDCO portal / LIC auto-debit'
                      : formType === 'BIRTHDAY'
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
                      {formType === 'BILL'
                        ? `Creates a ${REMINDER_RECURRENCE_LABELS[formRecurrence].toLowerCase()} recurring bill reminder on your primary Google Calendar.`
                        : formType === 'BIRTHDAY'
                        ? 'Creates a yearly recurring birthday event on your primary Google Calendar.'
                        : formType === 'SPECIAL_DAY'
                        ? multiDaySpanCount > 1
                          ? `Creates a continuous ${multiDaySpanCount}-day special event on your primary Google Calendar.`
                          : `Creates a special day event (${REMINDER_RECURRENCE_LABELS[formRecurrence].toLowerCase()}) on your primary Google Calendar.`
                        : multiDaySpanCount > 1
                        ? `Creates a continuous ${multiDaySpanCount}-day event on your primary Google Calendar.`
                        : `Creates this reminder event (${REMINDER_RECURRENCE_LABELS[formRecurrence].toLowerCase()}) with popup alerts on your primary Google Calendar.`}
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
                    : formType === 'BILL'
                    ? 'Save Bill Reminder'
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

      {/* WhatsApp Birthday Auto-Wish Templates & Sender Modal */}
      <WhatsAppBirthdayModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        config={whatsappConfig}
        reminders={reminders}
        serverStatus={whatsappServerStatus}
        onSaveConfig={onSaveWhatsAppConfig}
        onRecordSentWish={onRecordWhatsAppWish}
        onShowToast={onShowToast}
      />

      {/* Combined Even Sem 2026-27 Academic Schedule Modal (Deduplicated II/III/IV Yr & II PG) */}
      <AcademicScheduleModal
        isOpen={isAcademicModalOpen}
        onClose={() => setIsAcademicModalOpen(false)}
        existingReminders={reminders}
        googleToken={googleToken}
        onEnsureGoogleToken={ensureGoogleToken}
        onImportReminders={onBulkImportReminders}
        onShowToast={onShowToast}
      />
    </div>
  );
};
