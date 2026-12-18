import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  FolderPlus,
  Pencil,
  Trash2,
  Check,
  X,
  Search,
  Cake,
  Bell,
  CalendarPlus,
  CalendarCheck,
  ExternalLink,
  Loader2,
  RefreshCw,
  CheckSquare,
  Clock,
  Repeat,
  User,
  Star,
  Receipt,
  MessageCircle,
  ArrowUpRight
} from 'lucide-react';
import {
  Task,
  TaskStatus,
  ReminderItem,
  ReminderRecurrence,
  ReminderType,
  PersonalSubTab,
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
  REMINDER_RECURRENCE_SHORT_LABELS
} from '../utils/reminderUtils';
import {
  DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  buildWhatsAppShareUrl,
  formatWhatsAppDisplay,
  getEffectiveWhatsAppNumber,
  renderWhatsAppMessageForReminder
} from '../utils/whatsappBirthdayUtils';
import {
  initCalendarAuth,
  googleSignInForCalendar,
  getCachedAccessToken,
  getInclusiveDaysCount
} from '../lib/googleCalendar';

interface PersonalWorkViewProps {
  tasks: Task[];
  reminders: ReminderItem[];
  personalSubTabs: PersonalSubTab[];
  onAddSubTab: (name: string, description?: string) => Promise<PersonalSubTab>;
  onRenameSubTab: (subTabId: string, name: string, description?: string) => Promise<void>;
  onDeleteSubTab: (subTabId: string) => Promise<void>;
  onQuickAddTask: (subTabId?: string) => void;
  onSelectTask: (task: Task) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onAssignTaskSubTab: (taskId: string, subTabId: string) => Promise<void>;
  onSaveReminder: (
    reminder: ReminderItem,
    options?: { syncToGoogleCalendar?: boolean; googleToken?: string }
  ) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onToggleCompleteReminder: (reminder: ReminderItem) => Promise<void>;
  onConvertReminderToTask?: (reminder: ReminderItem) => Promise<Task | undefined>;
  onConvertReminderToFollowUp?: (reminder: ReminderItem) => Promise<Task | undefined>;
  onAssignReminderSubTab: (reminder: ReminderItem, subTabId: string) => Promise<void>;
  onSyncReminderToGoogleCalendar: (
    reminder: ReminderItem,
    googleToken?: string
  ) => Promise<boolean>;
  whatsappConfig?: WhatsAppBirthdayConfig;
  onRecordWhatsAppWish?: (
    reminder: ReminderItem,
    channel: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK',
    messagePreview: string,
    status: 'SENT' | 'OPENED_WEB' | 'FAILED',
    errorMessage?: string
  ) => Promise<void>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

type SectionFilter = 'ALL' | 'TASKS' | 'REMINDERS' | 'COMPLETED';

const LEAD_TIME_OPTIONS = [
  { value: 0, label: 'At event time' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: 2880, label: '2 days before' }
];

const RECURRENCE_LABELS: Record<ReminderRecurrence, string> = REMINDER_RECURRENCE_SHORT_LABELS;

export const PersonalWorkView: React.FC<PersonalWorkViewProps> = ({
  tasks,
  reminders,
  personalSubTabs,
  onAddSubTab,
  onRenameSubTab,
  onDeleteSubTab,
  onQuickAddTask,
  onSelectTask,
  onUpdateTaskStatus,
  onAssignTaskSubTab,
  onSaveReminder,
  onDeleteReminder,
  onToggleCompleteReminder,
  onConvertReminderToTask,
  onConvertReminderToFollowUp,
  onAssignReminderSubTab,
  onSyncReminderToGoogleCalendar,
  whatsappConfig = DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  onRecordWhatsAppWish,
  onShowToast
}) => {
  const [activeSubTabId, setActiveSubTabId] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Rename / Delete Sub-Tab UI state
  const [isCreatingSubTab, setIsCreatingSubTab] = useState(false);
  const [newSubTabName, setNewSubTabName] = useState('');
  const [newSubTabDesc, setNewSubTabDesc] = useState('');
  const [isSavingSubTab, setIsSavingSubTab] = useState(false);

  const [editingSubTabId, setEditingSubTabId] = useState<string | null>(null);
  const [editSubTabName, setEditSubTabName] = useState('');
  const [editSubTabDesc, setEditSubTabDesc] = useState('');
  const [confirmDeleteSubTabId, setConfirmDeleteSubTabId] = useState<string | null>(null);
  const [confirmDeleteReminderId, setConfirmDeleteReminderId] = useState<string | null>(null);

  // Google Calendar auth state for direct reminder syncing
  const [googleToken, setGoogleToken] = useState<string | null>(() => getCachedAccessToken());
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});

  // Reminder Composer Modal state
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ReminderItem | null>(null);
  const [remType, setRemType] = useState<ReminderType>('GENERAL');
  const [remTitle, setRemTitle] = useState('');
  const [remPersonName, setRemPersonName] = useState('');
  const [remRelation, setRemRelation] = useState('');
  const [remDate, setRemDate] = useState(getLocalTodayDateStr());
  const [remEndDate, setRemEndDate] = useState('');
  const [remAllDay, setRemAllDay] = useState(false);
  const [remTime, setRemTime] = useState('09:00');
  const [remRecurrence, setRemRecurrence] = useState<ReminderRecurrence>('NONE');
  const [remPopupMinutes, setRemPopupMinutes] = useState<number>(30);
  const [remEmailAlert, setRemEmailAlert] = useState<boolean>(false);
  const [remWhatsappNumber, setRemWhatsappNumber] = useState('');
  const [remWhatsappAutoSend, setRemWhatsappAutoSend] = useState<boolean>(true);
  const [remNotes, setRemNotes] = useState('');
  const [remBillCategory, setRemBillCategory] = useState('');
  const [remAmount, setRemAmount] = useState('');
  const [remConsumerNumber, setRemConsumerNumber] = useState('');
  const [remSubTabId, setRemSubTabId] = useState<string>('');
  const [remSyncGoogle, setRemSyncGoogle] = useState<boolean>(true);
  const [isSavingReminder, setIsSavingReminder] = useState(false);

  useEffect(() => {
    const unsub = initCalendarAuth(
      (_user, token) => setGoogleToken(token),
      () => setGoogleToken(null)
    );
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  // If the active sub-tab was deleted, gracefully return to ALL
  useEffect(() => {
    if (
      activeSubTabId !== 'ALL' &&
      !personalSubTabs.some((t) => t.id === activeSubTabId)
    ) {
      setActiveSubTabId('ALL');
    }
  }, [activeSubTabId, personalSubTabs]);

  const activeSubTab = useMemo(
    () => personalSubTabs.find((t) => t.id === activeSubTabId) || null,
    [personalSubTabs, activeSubTabId]
  );

  const subTabNameMap = useMemo(() => {
    const map = new Map<string, string>();
    personalSubTabs.forEach((st) => map.set(st.id, st.name));
    return map;
  }, [personalSubTabs]);

  const personalTasks = useMemo(
    () => tasks.filter((t) => !t.isArchived && t.category === 'PERSONAL_WORK'),
    [tasks]
  );

  // Reminders classified under any Personal sub-tab (for All Personal) or specifically this sub-tab
  const personalSubTabIds = useMemo(
    () => new Set(personalSubTabs.map((t) => t.id)),
    [personalSubTabs]
  );

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let allPersonalRemCount = 0;

    personalSubTabs.forEach((st) => {
      counts[st.id] = 0;
    });

    personalTasks.forEach((t) => {
      if (t.status !== 'COMPLETED' && t.personalSubTabId && counts[t.personalSubTabId] !== undefined) {
        counts[t.personalSubTabId] += 1;
      }
    });

    reminders.forEach((r) => {
      if (!r.isCompleted && r.personalSubTabId && personalSubTabIds.has(r.personalSubTabId)) {
        counts[r.personalSubTabId] = (counts[r.personalSubTabId] || 0) + 1;
        allPersonalRemCount += 1;
      }
    });

    const allActiveTasks = personalTasks.filter((t) => t.status !== 'COMPLETED').length;
    return {
      bySubTab: counts,
      allTotal: allActiveTasks + allPersonalRemCount
    };
  }, [personalSubTabs, personalTasks, reminders, personalSubTabIds]);

  // Scoped tasks & reminders for the selected tab
  const scopedTasks = useMemo(() => {
    const base =
      activeSubTabId === 'ALL'
        ? personalTasks
        : personalTasks.filter((t) => t.personalSubTabId === activeSubTabId);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) =>
      [t.title, t.description, t.subcategory, t.assignedTo, t.dueDate]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [personalTasks, activeSubTabId, searchQuery]);

  const activeTasks = useMemo(
    () => scopedTasks.filter((t) => t.status !== 'COMPLETED'),
    [scopedTasks]
  );
  const completedTasks = useMemo(
    () => scopedTasks.filter((t) => t.status === 'COMPLETED'),
    [scopedTasks]
  );

  const scopedReminders = useMemo(() => {
    const todayStr = getLocalTodayDateStr();
    const base =
      activeSubTabId === 'ALL'
        ? reminders.filter((r) => r.personalSubTabId && personalSubTabIds.has(r.personalSubTabId))
        : reminders.filter((r) => r.personalSubTabId === activeSubTabId);

    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? base.filter((r) =>
          [r.title, r.personName, r.relation, r.billCategory, r.amount, r.consumerNumber, r.notes, r.date]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : base;

    return filtered
      .map((item) => ({
        item,
        info: getReminderOccurrenceInfo(item, todayStr)
      }))
      .sort((a, b) => {
        if (Boolean(a.item.isCompleted) !== Boolean(b.item.isCompleted)) {
          return a.item.isCompleted ? 1 : -1;
        }
        return a.info.daysUntil - b.info.daysUntil;
      });
  }, [reminders, activeSubTabId, personalSubTabIds, searchQuery]);

  const activeReminders = useMemo(
    () => scopedReminders.filter((r) => !r.item.isCompleted),
    [scopedReminders]
  );
  const completedReminders = useMemo(
    () => scopedReminders.filter((r) => Boolean(r.item.isCompleted)),
    [scopedReminders]
  );

  const syncedCalendarCount = useMemo(() => {
    const taskSynced = scopedTasks.filter((t) => Boolean(t.googleCalendarEventId)).length;
    const remSynced = scopedReminders.filter((r) => Boolean(r.item.googleCalendarEventId)).length;
    return taskSynced + remSynced;
  }, [scopedTasks, scopedReminders]);

  // Sub-Tab CRUD Handlers
  const handleCreateSubTabSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSubTabName.trim();
    if (!cleanName) {
      onShowToast('Please enter a name for the sub-tab.', 'error');
      return;
    }
    setIsSavingSubTab(true);
    try {
      const created = await onAddSubTab(cleanName, newSubTabDesc.trim() || undefined);
      setActiveSubTabId(created.id);
      setNewSubTabName('');
      setNewSubTabDesc('');
      setIsCreatingSubTab(false);
    } finally {
      setIsSavingSubTab(false);
    }
  };

  const startRenameSubTab = (subTab: PersonalSubTab) => {
    setEditingSubTabId(subTab.id);
    setEditSubTabName(subTab.name);
    setEditSubTabDesc(subTab.description || '');
    setConfirmDeleteSubTabId(null);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubTabId) return;
    const cleanName = editSubTabName.trim();
    if (!cleanName) {
      onShowToast('Sub-tab name cannot be empty.', 'error');
      return;
    }
    await onRenameSubTab(editingSubTabId, cleanName, editSubTabDesc.trim() || undefined);
    setEditingSubTabId(null);
  };

  // Google Calendar helper
  const ensureGoogleToken = async (): Promise<string | null> => {
    const cached = getCachedAccessToken() || googleToken;
    if (cached) return cached;
    try {
      const res = await googleSignInForCalendar();
      if (res?.accessToken) {
        setGoogleToken(res.accessToken);
        return res.accessToken;
      }
      return null;
    } catch (err: any) {
      onShowToast(err?.message || 'Google Calendar sign-in was cancelled.', 'error');
      return null;
    }
  };

  const handleSyncRow = async (item: ReminderItem) => {
    setSyncingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const token = await ensureGoogleToken();
      if (!token) return;
      await onSyncReminderToGoogleCalendar(item, token);
    } finally {
      setSyncingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  // Reminder Modal open/submit
  const openCreateReminderModal = (presetType: ReminderType = 'GENERAL') => {
    const isCelebration = presetType === 'BIRTHDAY' || presetType === 'SPECIAL_DAY';
    const isBill = presetType === 'BILL';
    setEditingReminder(null);
    setRemType(presetType);
    setRemTitle('');
    setRemPersonName(presetType === 'BIRTHDAY' && activeSubTab ? activeSubTab.name : '');
    setRemRelation(presetType === 'BIRTHDAY' && activeSubTab?.description ? activeSubTab.description : '');
    setRemBillCategory('');
    setRemAmount('');
    setRemConsumerNumber('');
    setRemDate(getLocalTodayDateStr());
    setRemEndDate('');
    setRemAllDay(isCelebration || isBill);
    setRemTime('09:00');
    setRemRecurrence(isCelebration ? 'YEARLY' : isBill ? 'MONTHLY' : 'NONE');
    setRemPopupMinutes(isCelebration || isBill ? 1440 : 30);
    setRemEmailAlert(false);
    setRemWhatsappNumber('');
    setRemWhatsappAutoSend(true);
    setRemNotes('');
    setRemSubTabId(activeSubTab ? activeSubTab.id : personalSubTabs[0]?.id || '');
    setRemSyncGoogle(true);
    setIsReminderModalOpen(true);
  };

  const openEditReminderModal = (item: ReminderItem) => {
    const isCelebration = item.type === 'BIRTHDAY' || item.type === 'SPECIAL_DAY';
    const isBill = item.type === 'BILL';
    setEditingReminder(item);
    setRemType(item.type);
    setRemTitle(item.title || '');
    setRemPersonName(item.personName || '');
    setRemRelation(item.relation || '');
    setRemBillCategory(item.billCategory || '');
    setRemAmount(item.amount || '');
    setRemConsumerNumber(item.consumerNumber || '');
    setRemDate(item.date || getLocalTodayDateStr());
    setRemEndDate(item.endDate || '');
    setRemAllDay(item.allDay !== undefined ? item.allDay : isCelebration || isBill);
    setRemTime(item.time || '09:00');
    setRemRecurrence(item.recurrence || (isCelebration ? 'YEARLY' : isBill ? 'MONTHLY' : 'NONE'));
    setRemPopupMinutes(
      typeof item.popupMinutesBefore === 'number'
        ? item.popupMinutesBefore
        : isCelebration || isBill
        ? 1440
        : 30
    );
    setRemEmailAlert(Boolean(item.sendEmailReminder));
    setRemWhatsappNumber(item.whatsappNumber || item.phone || '');
    setRemWhatsappAutoSend(item.whatsappAutoSend !== false);
    setRemNotes(item.notes || '');
    setRemSubTabId(item.personalSubTabId || '');
    setRemSyncGoogle(Boolean(item.googleCalendarEventId));
    setIsReminderModalOpen(true);
  };

  const handleSwitchReminderType = (nextType: ReminderType) => {
    setRemType(nextType);
    if (nextType === 'BIRTHDAY') {
      setRemRecurrence('YEARLY');
      setRemAllDay(true);
      setRemEndDate('');
      if (!remPersonName && activeSubTab) setRemPersonName(activeSubTab.name);
      if (!remRelation && activeSubTab?.description) setRemRelation(activeSubTab.description);
      if (remPopupMinutes < 60) setRemPopupMinutes(1440);
    } else if (nextType === 'SPECIAL_DAY') {
      setRemRecurrence('YEARLY');
      setRemAllDay(true);
      if (remPopupMinutes < 60) setRemPopupMinutes(1440);
    } else if (nextType === 'BILL') {
      if (remRecurrence === 'NONE' || remRecurrence === 'DAILY') {
        setRemRecurrence('MONTHLY');
      }
      setRemAllDay(true);
      setRemEndDate('');
      if (remPopupMinutes < 60) setRemPopupMinutes(1440);
    } else {
      setRemRecurrence('NONE');
      setRemAllDay(false);
      if (remPopupMinutes === 1440) setRemPopupMinutes(30);
    }
  };

  const handleSubmitReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPerson = remPersonName.trim();
    const cleanTitle =
      remType === 'BIRTHDAY'
        ? cleanPerson
          ? `${cleanPerson}'s Birthday`
          : remTitle.trim()
        : remTitle.trim();

    if (remType === 'BIRTHDAY' && !cleanPerson) {
      onShowToast('Please enter the person’s name for this birthday reminder.', 'error');
      return;
    }
    if (!cleanTitle) {
      onShowToast(
        remType === 'BILL' ? 'Please enter a bill name (e.g., Phone Bill, EB Bill, LIC).' : 'Please enter a reminder title.',
        'error'
      );
      return;
    }
    if (!remDate) {
      onShowToast('Please pick a date.', 'error');
      return;
    }

    setIsSavingReminder(true);
    try {
      let tokenForSync: string | undefined;
      if (remSyncGoogle) {
        const obtained = await ensureGoogleToken();
        if (obtained) tokenForSync = obtained;
      }

      const nowIso = new Date().toISOString();
      const hasMultiDayEnd =
        remType !== 'BIRTHDAY' && remType !== 'BILL' && Boolean(remEndDate && remEndDate > remDate);
      const payload: ReminderItem = {
        id: editingReminder?.id || `REM_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: remType,
        title: cleanTitle,
        personName: remType === 'BIRTHDAY' ? cleanPerson : undefined,
        relation:
          remType === 'BIRTHDAY' || remType === 'SPECIAL_DAY'
            ? remRelation.trim() || undefined
            : undefined,
        billCategory: remType === 'BILL' ? remBillCategory.trim() || undefined : undefined,
        amount: remType === 'BILL' ? remAmount.trim() || undefined : undefined,
        consumerNumber: remType === 'BILL' ? remConsumerNumber.trim() || undefined : undefined,
        date: remDate,
        endDate: hasMultiDayEnd ? remEndDate : undefined,
        time: remAllDay ? undefined : remTime || '09:00',
        allDay: remAllDay,
        recurrence:
          remType === 'BIRTHDAY' ? 'YEARLY' : hasMultiDayEnd ? 'NONE' : remRecurrence,
        popupMinutesBefore: remPopupMinutes,
        sendEmailReminder: remEmailAlert,
        phone: remWhatsappNumber.trim() || undefined,
        whatsappNumber: remWhatsappNumber.trim() || undefined,
        whatsappAutoSend:
          remType === 'BIRTHDAY' && remWhatsappNumber.trim() ? remWhatsappAutoSend : undefined,
        lastWhatsappSentYear: editingReminder?.lastWhatsappSentYear,
        lastWhatsappSentAt: editingReminder?.lastWhatsappSentAt,
        notes: remNotes.trim() || undefined,
        isCompleted: editingReminder?.isCompleted || false,
        googleCalendarEventId: editingReminder?.googleCalendarEventId,
        googleCalendarLink: editingReminder?.googleCalendarLink,
        googleSyncedAt: editingReminder?.googleSyncedAt,
        personalSubTabId: remSubTabId || undefined,
        createdAt: editingReminder?.createdAt || nowIso,
        updatedAt: nowIso
      };

      await onSaveReminder(payload, {
        syncToGoogleCalendar: Boolean(remSyncGoogle && tokenForSync),
        googleToken: tokenForSync
      });
      setIsReminderModalOpen(false);
      setEditingReminder(null);
    } finally {
      setIsSavingReminder(false);
    }
  };

  const birthdayPreview = useMemo(() => {
    if (remType !== 'BIRTHDAY' || !remDate) return null;
    return getNextBirthdayDate(remDate);
  }, [remType, remDate]);

  const multiDaySpanCount = useMemo(() => {
    if (remType === 'BIRTHDAY' || !remDate || !remEndDate || remEndDate <= remDate) return 1;
    return getInclusiveDaysCount(remDate, remEndDate);
  }, [remType, remDate, remEndDate]);

  const priorityColor = (p: Task['priority']) => {
    if (p === 'CRITICAL') return 'text-rose-600 dark:text-rose-400';
    if (p === 'HIGH') return 'text-amber-600 dark:text-amber-400';
    if (p === 'MEDIUM') return 'text-indigo-600 dark:text-indigo-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1A1D2B] dark:text-white">
            Personal Work
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Organize personal tasks and reminders into your own named sub-tabs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onQuickAddTask(activeSubTab ? activeSubTab.id : undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {activeSubTab ? `Add Task to ${activeSubTab.name}` : 'Add Personal Task'}
          </button>

          <button
            onClick={() => openCreateReminderModal('GENERAL')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Bell className="w-3.5 h-3.5" />
            {activeSubTab ? `Add Reminder to ${activeSubTab.name}` : 'Add Reminder'}
          </button>
        </div>
      </div>

      {/* Customizable Named Sub-Tabs Strip */}
      <div className="space-y-3">
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-px">
          <button
            onClick={() => {
              setActiveSubTabId('ALL');
              setEditingSubTabId(null);
              setConfirmDeleteSubTabId(null);
            }}
            className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTabId === 'ALL'
                ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All Personal
            <span className="ml-1.5 text-[11px] font-normal text-slate-400 tabular-nums">
              {tabCounts.allTotal}
            </span>
          </button>

          {personalSubTabs.map((subTab) => {
            const isActive = activeSubTabId === subTab.id;
            const count = tabCounts.bySubTab[subTab.id] || 0;
            return (
              <button
                key={subTab.id}
                onClick={() => {
                  setActiveSubTabId(subTab.id);
                  setEditingSubTabId(null);
                  setConfirmDeleteSubTabId(null);
                }}
                className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="truncate max-w-[160px]">{subTab.name}</span>
                <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => {
              setIsCreatingSubTab((prev) => !prev);
              setEditingSubTabId(null);
            }}
            className="ml-1 px-2.5 py-2 text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Sub-Tab
          </button>
        </div>

        {/* Inline Create New Sub-Tab Bar */}
        {isCreatingSubTab && (
          <form
            onSubmit={handleCreateSubTabSubmit}
            className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Sub-Tab Name *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={newSubTabName}
                onChange={(e) => setNewSubTabName(e.target.value)}
                placeholder="e.g., Shanmathi, Parents, Health, Finance"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              />
            </div>

            <div className="sm:w-52">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Relation / Note (Optional)
              </label>
              <input
                type="text"
                value={newSubTabDesc}
                onChange={(e) => setNewSubTabDesc(e.target.value)}
                placeholder="e.g., Wife, Family, Medical"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={isSavingSubTab}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isSavingSubTab && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Create Tab
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingSubTab(false);
                  setNewSubTabName('');
                  setNewSubTabDesc('');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Active Custom Sub-Tab Context & Rename/Delete Bar */}
        {activeSubTab && (
          <div className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {editingSubTabId === activeSubTab.id ? (
              <form
                onSubmit={handleRenameSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full"
              >
                <input
                  type="text"
                  autoFocus
                  required
                  value={editSubTabName}
                  onChange={(e) => setEditSubTabName(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white flex-1"
                  placeholder="Sub-tab name"
                />
                <input
                  type="text"
                  value={editSubTabDesc}
                  onChange={(e) => setEditSubTabDesc(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white sm:w-48"
                  placeholder="Relation / note (optional)"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#6C47FF] text-white text-xs font-semibold hover:bg-[#5B38EE] cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSubTabId(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {activeSubTab.name}
                      </span>
                      {activeSubTab.description && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {activeSubTab.description}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openCreateReminderModal('BIRTHDAY')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                  >
                    <Cake className="w-3.5 h-3.5" />
                    Add Birthday
                  </button>
                  <button
                    onClick={() => startRenameSubTab(activeSubTab)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Rename
                  </button>
                  {confirmDeleteSubTabId === activeSubTab.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setConfirmDeleteSubTabId(null);
                          void onDeleteSubTab(activeSubTab.id);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        onClick={() => setConfirmDeleteSubTabId(null)}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteSubTabId(activeSubTab.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Helpful onboarding callout only when no custom sub-tabs exist yet */}
        {personalSubTabs.length === 0 && !isCreatingSubTab && (
          <div className="px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                Create your first Personal sub-tab
              </span>{' '}
              — name it after a family member or topic (for example, <span className="font-medium">Shanmathi</span>) to group tasks and reminders cleanly under one tab.
            </div>
            <button
              onClick={() => setIsCreatingSubTab(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Create Sub-Tab
            </button>
          </div>
        )}
      </div>

      {/* Single-Elevation Hairline Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Active Tasks
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {activeTasks.length}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Reminders
          </div>
          <div className="text-xl font-bold text-[#6C47FF] dark:text-indigo-400 tabular-nums mt-0.5">
            {activeReminders.length}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Completed
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {completedTasks.length + completedReminders.length}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            In Google Calendar
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {syncedCalendarCount}
          </div>
        </div>
      </div>

      {/* Section Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start">
          {(
            [
              { id: 'ALL', label: 'All Active' },
              { id: 'TASKS', label: `Tasks (${activeTasks.length})` },
              { id: 'REMINDERS', label: `Reminders (${activeReminders.length})` },
              { id: 'COMPLETED', label: `Completed (${completedTasks.length + completedReminders.length})` }
            ] as Array<{ id: SectionFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setSectionFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                sectionFilter === f.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks & reminders..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#6C47FF]"
          />
        </div>
      </div>

      {/* 1. TASKS SECTION */}
      {(sectionFilter === 'ALL' || sectionFilter === 'TASKS') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-slate-400" />
              <span>
                {activeSubTab ? `${activeSubTab.name} — Tasks` : 'Personal Tasks'}
              </span>
              <span className="text-xs font-normal text-slate-400 tabular-nums">
                {activeTasks.length}
              </span>
            </h2>
            <button
              onClick={() => onQuickAddTask(activeSubTab ? activeSubTab.id : undefined)}
              className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
            >
              + Add Task
            </button>
          </div>

          {activeTasks.length > 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 divide-y divide-slate-200/80 dark:divide-slate-800">
              {activeTasks.map((task) => {
                const subTabLabel = task.personalSubTabId
                  ? subTabNameMap.get(task.personalSubTabId)
                  : undefined;

                const metaParts: string[] = [];
                if (task.dueDate) metaParts.push(`Due ${formatReminderFullDate(task.dueDate)}`);
                if (task.subcategory) metaParts.push(task.subcategory);
                if (activeSubTabId === 'ALL' && subTabLabel) metaParts.push(subTabLabel);

                return (
                  <div
                    key={task.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        onClick={() => onUpdateTaskStatus(task.id, 'COMPLETED')}
                        title="Mark task completed"
                        className="mt-0.5 w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 hover:border-[#6C47FF] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      />
                      <div
                        onClick={() => onSelectTask(task)}
                        className="min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#6C47FF] transition-colors">
                            {task.title}
                          </span>
                          <span className={`text-[11px] font-semibold ${priorityColor(task.priority)}`}>
                            {task.priority}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {metaParts.join(' · ') || 'Personal Task'}
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {task.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                      {personalSubTabs.length > 0 && (
                        <select
                          aria-label="Classify task under sub-tab"
                          value={task.personalSubTabId || ''}
                          onChange={(e) => void onAssignTaskSubTab(task.id, e.target.value)}
                          className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 focus:outline-none focus:border-[#6C47FF] cursor-pointer"
                        >
                          <option value="">General Personal</option>
                          {personalSubTabs.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {task.googleCalendarLink && (
                        <a
                          href={task.googleCalendarLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open in Google Calendar"
                          className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-7 px-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSubTab
                  ? `No active tasks under ${activeSubTab.name} yet.`
                  : 'No active personal tasks yet.'}
              </p>
              <button
                onClick={() => onQuickAddTask(activeSubTab ? activeSubTab.id : undefined)}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {activeSubTab ? `Add Task for ${activeSubTab.name}` : 'Add Personal Task'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* 2. REMINDERS & BIRTHDAYS SECTION */}
      {(sectionFilter === 'ALL' || sectionFilter === 'REMINDERS') && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-400" />
              <span>
                {activeSubTab
                  ? `${activeSubTab.name} — Reminders & Birthdays`
                  : 'Personal Sub-Tab Reminders'}
              </span>
              <span className="text-xs font-normal text-slate-400 tabular-nums">
                {activeReminders.length}
              </span>
            </h2>
            <div className="flex items-center gap-3">
              <button
                onClick={() => openCreateReminderModal('BILL')}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                + Bill
              </button>
              <button
                onClick={() => openCreateReminderModal('BIRTHDAY')}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                + Birthday
              </button>
              <button
                onClick={() => openCreateReminderModal('GENERAL')}
                className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + Reminder
              </button>
            </div>
          </div>

          {activeReminders.length > 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 divide-y divide-slate-200/80 dark:divide-slate-800">
              {activeReminders.map(({ item, info }) => {
                const isBirthday = item.type === 'BIRTHDAY';
                const isSpecialDay = item.type === 'SPECIAL_DAY';
                const isBill = item.type === 'BILL';
                const isSyncingRow = Boolean(syncingIds[item.id]);
                const subTabLabel = item.personalSubTabId
                  ? subTabNameMap.get(item.personalSubTabId)
                  : undefined;

                const metaParts: string[] = [];
                if (isBirthday) {
                  metaParts.push(formatReminderMonthDay(item.date));
                  if (info.turningAge) metaParts.push(`Turning ${info.turningAge}`);
                  if (item.relation) metaParts.push(item.relation);
                  metaParts.push('Yearly');
                } else if (isBill) {
                  if (item.billCategory) metaParts.push(item.billCategory);
                  if (item.amount) metaParts.push(item.amount);
                  if (item.consumerNumber) metaParts.push(`ID: ${item.consumerNumber}`);
                  metaParts.push(RECURRENCE_LABELS[item.recurrence] || 'Monthly');
                } else if (isSpecialDay) {
                  metaParts.push(
                    item.recurrence === 'YEARLY'
                      ? formatReminderMonthDay(item.date)
                      : formatReminderFullDate(item.date)
                  );
                  if (item.relation) metaParts.push(item.relation);
                  if (item.recurrence !== 'NONE') {
                    metaParts.push(RECURRENCE_LABELS[item.recurrence]);
                  }
                } else {
                  metaParts.push(formatReminderFullDate(item.date));
                  metaParts.push(item.allDay ? 'All day' : item.time || '09:00');
                  if (item.recurrence !== 'NONE') {
                    metaParts.push(RECURRENCE_LABELS[item.recurrence]);
                  }
                }
                if (activeSubTabId === 'ALL' && subTabLabel) {
                  metaParts.push(subTabLabel);
                }

                return (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {isBirthday ? (
                        <div className="mt-0.5 w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <Cake className="w-3.5 h-3.5" />
                        </div>
                      ) : isBill ? (
                        <div className="mt-0.5 w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                          <Receipt className="w-3.5 h-3.5" />
                        </div>
                      ) : isSpecialDay ? (
                        <div className="mt-0.5 w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Star className="w-3.5 h-3.5" />
                        </div>
                      ) : (
                        <button
                          onClick={() => void onToggleCompleteReminder(item)}
                          title="Mark reminder completed"
                          className="mt-0.5 w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 hover:border-[#6C47FF] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {isBirthday ? item.personName || item.title : item.title}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400">
                            {isBirthday
                              ? 'Birthday'
                              : isBill
                              ? 'Bill'
                              : isSpecialDay
                              ? 'Special Day'
                              : 'Reminder'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {metaParts.join(' · ')}
                        </div>
                        {item.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 pl-8 md:pl-0 shrink-0">
                      <div className="text-left md:text-right min-w-[80px]">
                        <div
                          className={`text-xs font-semibold tabular-nums ${
                            info.isToday
                              ? 'text-amber-600 dark:text-amber-400'
                              : info.daysUntil > 0 && info.daysUntil <= 7
                              ? 'text-[#6C47FF] dark:text-indigo-400'
                              : info.isPast
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {info.countdownLabel}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatReminderFullDate(info.nextDate)}
                        </div>
                      </div>

                      {personalSubTabs.length > 0 && (
                        <select
                          aria-label="Classify reminder under sub-tab"
                          value={item.personalSubTabId || ''}
                          onChange={(e) => void onAssignReminderSubTab(item, e.target.value)}
                          className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 focus:outline-none focus:border-[#6C47FF] cursor-pointer"
                        >
                          <option value="">No Personal Tab</option>
                          {personalSubTabs.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isTaskEligibleReminder(item) && (() => {
                          const linkedTask = findLinkedTaskForReminder(tasks, item.id);
                          const isFollowUp =
                            Boolean(linkedTask && (linkedTask.category === 'FOLLOW_UPS' || linkedTask.followUpRequired));
                          return (
                            <>
                              {linkedTask ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectTask(linkedTask)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                    isFollowUp
                                      ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                                      : 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-[#6C47FF] dark:text-indigo-300'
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
                                    className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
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
                                  className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                  Follow-up
                                </button>
                              )}
                            </>
                          );
                        })()}

                        {(() => {
                          const effectiveWa = getEffectiveWhatsAppNumber(item);
                          const waMsg = renderWhatsAppMessageForReminder(item, whatsappConfig);
                          const waHref = buildWhatsAppShareUrl(
                            effectiveWa,
                            waMsg,
                            whatsappConfig.defaultCountryCode
                          );
                          return (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (isBirthday && onRecordWhatsAppWish) {
                                  void onRecordWhatsAppWish(
                                    item,
                                    'WA_ME_LINK',
                                    waMsg,
                                    'OPENED_WEB'
                                  );
                                }
                              }}
                              title={
                                effectiveWa
                                  ? `Open WhatsApp chat (${formatWhatsAppDisplay(effectiveWa, whatsappConfig.defaultCountryCode)})`
                                  : 'Open WhatsApp with message pre-filled — pick contact on your phone'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                                effectiveWa || isBirthday || isSpecialDay
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                              }`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              {isBirthday || isSpecialDay ? 'Wish on WhatsApp' : 'WhatsApp'}
                            </a>
                          );
                        })()}
                        {item.googleCalendarEventId ? (
                          <>
                            {item.googleCalendarLink && (
                              <a
                                href={item.googleCalendarLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                In Calendar
                                <ExternalLink className="w-3 h-3 opacity-70" />
                              </a>
                            )}
                            <button
                              onClick={() => void handleSyncRow(item)}
                              disabled={isSyncingRow}
                              title="Update Google Calendar event"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                            onClick={() => void handleSyncRow(item)}
                            disabled={isSyncingRow}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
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
                          onClick={() => openEditReminderModal(item)}
                          title="Edit reminder"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteReminderId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setConfirmDeleteReminderId(null);
                                void onDeleteReminder(item.id);
                              }}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              onClick={() => setConfirmDeleteReminderId(null)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteReminderId(item.id)}
                            title="Delete reminder"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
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
            <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-7 px-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSubTab
                  ? `No reminders under ${activeSubTab.name} yet.`
                  : 'No reminders assigned to a Personal sub-tab yet.'}
              </p>
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <button
                  onClick={() => openCreateReminderModal('GENERAL')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#6C47FF] hover:text-[#6C47FF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {activeSubTab ? `Add Reminder for ${activeSubTab.name}` : 'Add Reminder'}
                </button>
                <button
                  onClick={() => openCreateReminderModal('BIRTHDAY')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-500 hover:text-rose-600 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Cake className="w-3.5 h-3.5" />
                  Add Birthday
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. COMPLETED SECTION */}
      {sectionFilter === 'COMPLETED' && (
        <section className="space-y-3">
          {completedTasks.length === 0 && completedReminders.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No completed tasks or reminders in this tab yet.
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 divide-y divide-slate-200/80 dark:divide-slate-800">
              {completedTasks.map((task) => (
                <div
                  key={task.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 opacity-75 hover:opacity-100 transition-opacity"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      onClick={() => onUpdateTaskStatus(task.id, 'PENDING')}
                      title="Reopen task"
                      className="mt-0.5 w-5 h-5 rounded-md bg-emerald-600 border border-emerald-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div onClick={() => onSelectTask(task)} className="min-w-0 flex-1 cursor-pointer">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 line-through">
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        Task · Completed {task.completionDate || task.dueDate}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              {completedReminders.map(({ item }) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 opacity-75 hover:opacity-100 transition-opacity"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      onClick={() => void onToggleCompleteReminder(item)}
                      title="Mark reminder active"
                      className="mt-0.5 w-5 h-5 rounded-md bg-emerald-600 border border-emerald-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 line-through">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        Reminder · {formatReminderFullDate(item.date)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => void onDeleteReminder(item.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Reminder Modal (Pre-linked to Active Personal Sub-Tab + Google Calendar Sync) */}
      {isReminderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => !isSavingReminder && setIsReminderModalOpen(false)}
          />

          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {remType === 'BIRTHDAY' ? (
                  <Cake className="w-4 h-4 text-[#6C47FF]" />
                ) : remType === 'BILL' ? (
                  <Receipt className="w-4 h-4 text-teal-600" />
                ) : remType === 'SPECIAL_DAY' ? (
                  <Star className="w-4 h-4 text-amber-500" />
                ) : (
                  <Bell className="w-4 h-4 text-[#6C47FF]" />
                )}
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingReminder ? 'Edit Reminder' : 'New Personal Reminder'}
                </h2>
              </div>
              <button
                onClick={() => !isSavingReminder && setIsReminderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitReminder}
              className="overflow-y-auto p-5 space-y-4 custom-scrollbar"
            >
              {/* 4-Way Type Switcher */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => handleSwitchReminderType('GENERAL')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    remType === 'GENERAL'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  General
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchReminderType('BILL')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    remType === 'BILL'
                      ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Bill
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchReminderType('SPECIAL_DAY')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    remType === 'SPECIAL_DAY'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  Special
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchReminderType('BIRTHDAY')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    remType === 'BIRTHDAY'
                      ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Cake className="w-3.5 h-3.5" />
                  Birthday
                </button>
              </div>

              {/* Personal Sub-Tab Classification */}
              {personalSubTabs.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Sub-Tab
                  </label>
                  <select
                    value={remSubTabId}
                    onChange={(e) => setRemSubTabId(e.target.value)}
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

              {remType === 'BIRTHDAY' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Person Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={remPersonName}
                        onChange={(e) => setRemPersonName(e.target.value)}
                        placeholder="e.g., Shanmathi"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Relation
                      </label>
                      <input
                        type="text"
                        value={remRelation}
                        onChange={(e) => setRemRelation(e.target.value)}
                        placeholder="e.g., Wife, Family"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Birthday Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={remDate}
                        onChange={(e) => setRemDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                      {birthdayPreview && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          Next celebration: {formatReminderFullDate(birthdayPreview.nextDate)}
                          {birthdayPreview.turningAge ? ` · Turning ${birthdayPreview.turningAge}` : ''}
                          {' · Repeats yearly'}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3 h-3 text-emerald-600" />
                          WhatsApp Number (Auto-Wish)
                        </span>
                      </label>
                      <input
                        type="tel"
                        value={remWhatsappNumber}
                        onChange={(e) => setRemWhatsappNumber(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                      />
                      {remWhatsappNumber.trim() && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={remWhatsappAutoSend}
                            onChange={(e) => setRemWhatsappAutoSend(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                          />
                          Auto-send WhatsApp birthday wish
                        </label>
                      )}
                    </div>
                  </div>
                </>
              ) : remType === 'BILL' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bill Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={remTitle}
                        onChange={(e) => setRemTitle(e.target.value)}
                        placeholder="e.g., Phone Bill, EB Bill, LIC Premium"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bill Category
                      </label>
                      <input
                        type="text"
                        value={remBillCategory}
                        onChange={(e) => setRemBillCategory(e.target.value)}
                        placeholder="e.g., Telecom, Electricity, Insurance"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Due Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={remDate}
                        onChange={(e) => setRemDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Amount (Optional)
                      </label>
                      <input
                        type="text"
                        value={remAmount}
                        onChange={(e) => setRemAmount(e.target.value)}
                        placeholder="e.g., ₹1,200"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Consumer / Policy No.
                      </label>
                      <input
                        type="text"
                        value={remConsumerNumber}
                        onChange={(e) => setRemConsumerNumber(e.target.value)}
                        placeholder="Optional ID"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                      />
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
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                      placeholder="e.g., Book doctor appointment or Anniversary dinner"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={remDate}
                        onChange={(e) => setRemDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        End Date (Optional multi-day)
                      </label>
                      <input
                        type="date"
                        min={remDate}
                        value={remEndDate}
                        onChange={(e) => setRemEndDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Schedule
                    </span>
                  </label>
                  <select
                    value={remAllDay ? 'ALL_DAY' : 'TIMED'}
                    onChange={(e) => setRemAllDay(e.target.value === 'ALL_DAY')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL_DAY">All-day banner</option>
                    <option value="TIMED">Specific time</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Repeat className="w-3 h-3" />
                      Repeat
                    </span>
                  </label>
                  <select
                    value={remType === 'BIRTHDAY' ? 'YEARLY' : remRecurrence}
                    disabled={remType === 'BIRTHDAY' || multiDaySpanCount > 1}
                    onChange={(e) => setRemRecurrence(e.target.value as ReminderRecurrence)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="NONE">One-time</option>
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="BI_WEEKLY">Every 2 Weeks (Fortnightly)</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="BI_MONTHLY">Bi-Monthly (Every 2 Months)</option>
                    <option value="QUARTERLY">Quarterly (Every 3 Months)</option>
                    <option value="HALF_YEARLY">Half-Yearly (Every 6 Months)</option>
                    <option value="YEARLY">Yearly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Alert Lead Time
                  </label>
                  <select
                    value={remPopupMinutes}
                    onChange={(e) => setRemPopupMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {LEAD_TIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!remAllDay && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="w-full sm:w-44 px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              )}

              {remType !== 'BIRTHDAY' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3 text-emerald-600" />
                      WhatsApp Number (Optional — for 1-tap send on phone)
                    </span>
                  </label>
                  <input
                    type="tel"
                    value={remWhatsappNumber}
                    onChange={(e) => setRemWhatsappNumber(e.target.value)}
                    placeholder="+91 98765 43210 (leave blank to pick contact in WhatsApp)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={remNotes}
                  onChange={(e) => setRemNotes(e.target.value)}
                  placeholder="Optional details or wishes..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] resize-none"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remSyncGoogle}
                    onChange={(e) => setRemSyncGoogle(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Also add to Google Calendar
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {remType === 'BIRTHDAY'
                        ? 'Adds a yearly recurring birthday event to your Google Calendar.'
                        : 'Creates this reminder event on your primary Google Calendar.'}
                    </span>
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remEmailAlert}
                    onChange={(e) => setRemEmailAlert(e.target.checked)}
                    className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Include Google Calendar email notification
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSavingReminder}
                  onClick={() => setIsReminderModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingReminder}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSavingReminder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {remSyncGoogle ? 'Save & Add to Google Calendar' : 'Save Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
