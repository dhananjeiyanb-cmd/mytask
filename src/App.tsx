import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, X, AlertCircle, Loader2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  Task,
  ViewMode,
  MainCategory,
  TaskStatus,
  Attachment,
  WorkSession,
  MeetingNote,
  MeetingPoint,
  MomTemplateConfig,
  AssigneeContact,
  CustomCategoryItem,
  ReminderItem,
  PersonalSubTab,
  HabitItem,
  HabitLog,
  WaterLog,
  DailyRoutineItem,
  HabitSettingsDoc,
  HabitSubTab,
  ActiveSmartPopup,
  SnoozedReminderItem,
  UnifiedNotificationLog,
  WhatsAppBirthdayConfig,
  WhatsAppDeliveryLog,
  BrandEquityCompletionLog,
  BrainCampusEvent
} from './types';
import { isLegacyDummyTask } from './data/initialTasks';
import { 
  syncTaskStatusesWithDates, 
  generateNotifications, 
  getTodayFormatted,
  generateTaskId,
  createCategorySlug,
  getAllCategories,
  getCategoryLabel
} from './utils/taskUtils';
import {
  extractLinkedReminderId,
  findLinkedTaskForReminder,
  generateReminderNotifications,
  getLocalTodayDateStr,
  getReminderLinkedTag,
  isTaskEligibleReminder
} from './utils/reminderUtils';
import {
  BRAND_EQUITY_TASKS,
  formatMonthKeyShort,
  getSlotLabel,
  isBrainCampusReminder,
  isBrainCampusTask,
  makeBrandEquityLogId
} from './utils/brandEquityReminders';
import {
  EventFormInput,
  EVENT_STATUS_META,
  appendEventHistory,
  buildWorkflowReminder,
  buildWorkflowTask,
  canCompleteStage,
  createBrainCampusEventRecord,
  extractEventWorkflowRef,
  generateEventWorkflowNotifications,
  makeHistoryEntry,
  mapTaskStatusToWorkflowStatus,
  updateBrainCampusEventDetails
} from './utils/brainCampusEventUtils';
import {
  deleteBrainCampusEventFromDb,
  loadLocalBrainCampusEvents,
  saveBrainCampusEventToDb,
  saveLocalBrainCampusEvents,
  subscribeToBrainCampusEvents
} from './lib/brainCampusEventFirestore';
import { makeReminderDedupeSignature } from './utils/academicScheduleEven2026_27';
import {
  DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  WhatsAppServerStatus,
  fetchWhatsAppServerStatus,
  getEffectiveWhatsAppNumber,
  normalizeWhatsAppConfig,
  syncWhatsAppBirthdaySchedule
} from './utils/whatsappBirthdayUtils';
import { DEFAULT_MOM_TEMPLATE } from './utils/momUtils';
import {
  subscribeToAuthState,
  signOutFromFirebase,
  upsertUserProfile,
  subscribeToTasks,
  fetchAllTasksOnce,
  saveTaskToDb,
  batchSaveTasksToDb,
  deleteTaskFromDb,
  clearAllTasksFromDb,
  subscribeToMeetings,
  fetchAllMeetingsOnce,
  saveMeetingToDb,
  batchSaveMeetingsToDb,
  deleteMeetingFromDb,
  subscribeToMomTemplate,
  saveMomTemplateToDb,
  subscribeToAppPrefs,
  saveAppPrefsToDb,
  AppPrefsRecord,
  subscribeToReminders,
  fetchAllRemindersOnce,
  saveReminderToDb,
  batchSaveRemindersToDb,
  deleteReminderFromDb,
  subscribeToHabits,
  saveHabitToDb,
  deleteHabitFromDb,
  subscribeToHabitLogs,
  saveHabitLogToDb,
  subscribeToWaterLogs,
  saveWaterLogToDb,
  deleteWaterLogFromDb,
  subscribeToDailyRoutines,
  saveDailyRoutineToDb,
  deleteDailyRoutineFromDb,
  subscribeToHabitSettings,
  saveHabitSettingsToDb
} from './lib/firebase';
import {
  DEFAULT_HABIT_SETTINGS,
  calculateWaterScheduleTimes,
  formatHHMM,
  getNextWaterReminderTime,
  getZonedNowParts,
  isHabitScheduledForDate,
  isWithinQuietHours,
  mergeWithDefaultHabitSettings,
  playNotificationSound
} from './utils/habitUtils';
import {
  ensureBackgroundPushSubscription,
  requestBrowserNotificationPermission,
  showBrowserDesktopNotification,
  subscribeBrowserToBackgroundPush,
  syncScheduleToPushServer
} from './lib/pushClient';
import { syncReminderToGoogleCalendar, getCachedAccessToken } from './lib/googleCalendar';
import {
  checkMysqlStatus,
  saveTaskToMysqlApi,
  batchSaveTasksToMysqlApi,
  deleteTaskFromMysqlApi,
  clearAllTasksFromMysqlApi,
  saveMeetingToMysqlApi,
  deleteMeetingFromMysqlApi,
  saveSettingToMysqlApi,
  syncAllToMysqlApi,
  MysqlFullWorkspaceData
} from './lib/mysqlApi';

import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { DailyWorkingView, ActiveTimerState, formatMinutesToReadable } from './components/DailyWorkingView';
import { MeetingNotesView } from './components/MeetingNotesView';
import { RemindersView } from './components/RemindersView';
import { BulkImportOptions, BulkImportResult } from './components/BulkRemindersUploadModal';
import { PersonalWorkView } from './components/PersonalWorkView';
import { RightSchedulePanel } from './components/RightSchedulePanel';
import { MyTasksView } from './components/MyTasksView';
import { DepartmentDashboardView } from './components/DepartmentDashboardView';
import { InnovationHubView } from './components/InnovationHubView';
import { FollowUpView } from './components/FollowUpView';
import { CalendarView } from './components/CalendarView';
import { ReportsView, ReportSubTab } from './components/ReportsView';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskDetailModal } from './components/TaskDetailModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsModal } from './components/SettingsModal';
import { StaffMasterModal } from './components/StaffMasterModal';
import { GoogleCalendarModal } from './components/GoogleCalendarModal';
import { GoogleTasksModal } from './components/GoogleTasksModal';
import { AwsMysqlModal } from './components/AwsMysqlModal';
import { FirebaseAuthGate } from './components/FirebaseAuthGate';
import { HabitTrackerView } from './components/HabitTrackerView';
import { SmartReminderPopup } from './components/SmartReminderPopup';
import { OfflineIndicator } from './components/PWAControls';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileQuickAddFab } from './components/MobileQuickAddFab';
import { FinanceView } from './components/finance/FinanceView';

const STORAGE_KEY = 'exec_portal_tasks_v2';
const LEGACY_STORAGE_KEY = 'exec_portal_tasks_v1';
const ACTIVE_TIMER_KEY = 'exec_portal_active_timer_v1';
const MEETINGS_STORAGE_KEY = 'exec_portal_meetings_v1';
const MOM_TEMPLATE_STORAGE_KEY = 'exec_portal_mom_template_v1';
const ASSIGNEES_STORAGE_KEY = 'exec_portal_assignees_v1';
const CUSTOM_CATEGORIES_STORAGE_KEY = 'exec_portal_custom_categories_v1';
const PERSONAL_SUBTABS_STORAGE_KEY = 'exec_portal_personal_subtabs_v1';
const REMINDERS_STORAGE_KEY = 'exec_portal_reminders_v1';
const PENDING_SYNC_KEY = 'exec_portal_pending_sync_v1';
const HABITS_STORAGE_KEY = 'exec_portal_habits_v1';
const HABIT_LOGS_STORAGE_KEY = 'exec_portal_habit_logs_v1';
const WATER_LOGS_STORAGE_KEY = 'exec_portal_water_logs_v1';
const DAILY_ROUTINES_STORAGE_KEY = 'exec_portal_daily_routines_v1';
const HABIT_SETTINGS_STORAGE_KEY = 'exec_portal_habit_settings_v1';
const WHATSAPP_BIRTHDAY_CONFIG_STORAGE_KEY = 'exec_portal_whatsapp_birthday_config_v1';
const BRAND_EQUITY_LOGS_STORAGE_KEY = 'exec_portal_brand_equity_logs_v1';

interface PendingSyncQueue {
  tasks: Record<string, Task>;
  meetings: Record<string, MeetingNote>;
  reminders: Record<string, ReminderItem>;
  momTemplate?: MomTemplateConfig;
  appPrefs?: AppPrefsRecord;
}

export default function App() {
  // 1. Live Task State connected to Firestore (+ AWS MySQL when connected) — starts completely clean with zero dummy data
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      // Remove legacy localStorage cache that held old dummy tasks
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const cached = localStorage.getItem(STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const freshOnly = parsed.filter((t: Task) => !isLegacyDummyTask(t));
          return syncTaskStatusesWithDates(freshOnly);
        }
      }
    } catch (e) {
      console.warn('Error reading from localStorage cache:', e);
    }
    return [];
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isLocalMode, setIsLocalMode] = useState<boolean>(false);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(true);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isFlushingSync, setIsFlushingSync] = useState<boolean>(false);
  const isMysqlConnectedRef = useRef<boolean>(false);
  const isPurgingLegacyRef = useRef<boolean>(false);
  const migratedUidRef = useRef<string | null>(null);
  const authUserRef = useRef<User | null>(null);
  const tasksRef = useRef<Task[]>(tasks);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // Listen to Firebase Authentication state
  useEffect(() => {
    const unsubAuth = subscribeToAuthState((user) => {
      authUserRef.current = user;
      setAuthUser(user);
      setIsAuthReady(true);
      if (user) {
        setIsLocalMode(false);
      } else {
        setIsLoadingDb(false);
        migratedUidRef.current = null;
      }
    });
    return () => unsubAuth();
  }, []);

  // 1b. Meeting Notes (MoM) & Custom MoM Template / Header Config State
  const [meetings, setMeetings] = useState<MeetingNote[]>(() => {
    try {
      const cached = localStorage.getItem(MEETINGS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [momTemplate, setMomTemplate] = useState<MomTemplateConfig>(() => {
    try {
      const cached = localStorage.getItem(MOM_TEMPLATE_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_MOM_TEMPLATE, ...parsed };
        }
      }
    } catch {}
    return DEFAULT_MOM_TEMPLATE;
  });

  const [assigneeDirectory, setAssigneeDirectory] = useState<AssigneeContact[]>(() => {
    try {
      const cached = localStorage.getItem(ASSIGNEES_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [customCategories, setCustomCategories] = useState<CustomCategoryItem[]>(() => {
    try {
      const cached = localStorage.getItem(CUSTOM_CATEGORIES_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [reminders, setReminders] = useState<ReminderItem[]>(() => {
    try {
      const cached = localStorage.getItem(REMINDERS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [personalSubTabs, setPersonalSubTabs] = useState<PersonalSubTab[]>(() => {
    try {
      const cached = localStorage.getItem(PERSONAL_SUBTABS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [whatsappBirthdayConfig, setWhatsappBirthdayConfig] = useState<WhatsAppBirthdayConfig>(
    () => {
      try {
        const cached = localStorage.getItem(WHATSAPP_BIRTHDAY_CONFIG_STORAGE_KEY);
        if (cached) {
          return normalizeWhatsAppConfig(JSON.parse(cached));
        }
      } catch {}
      return DEFAULT_WHATSAPP_BIRTHDAY_CONFIG;
    }
  );
  const [whatsappServerStatus, setWhatsappServerStatus] = useState<WhatsAppServerStatus | null>(
    null
  );

  const [brandEquityLogs, setBrandEquityLogs] = useState<BrandEquityCompletionLog[]>(() => {
    try {
      const cached = localStorage.getItem(BRAND_EQUITY_LOGS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [brainCampusEvents, setBrainCampusEvents] = useState<BrainCampusEvent[]>(() =>
    loadLocalBrainCampusEvents()
  );
  const brainCampusEventsRef = useRef<BrainCampusEvent[]>(brainCampusEvents);

  useEffect(() => {
    brainCampusEventsRef.current = brainCampusEvents;
    saveLocalBrainCampusEvents(brainCampusEvents);
  }, [brainCampusEvents]);

  // 1c. Habit Tracker, Water Reminder, Daily Routine & Smart Notification State
  const [habits, setHabits] = useState<HabitItem[]>(() => {
    try {
      const cached = localStorage.getItem(HABITS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [habitLogs, setHabitLogs] = useState<HabitLog[]>(() => {
    try {
      const cached = localStorage.getItem(HABIT_LOGS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [waterLogs, setWaterLogs] = useState<WaterLog[]>(() => {
    try {
      const cached = localStorage.getItem(WATER_LOGS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [dailyRoutines, setDailyRoutines] = useState<DailyRoutineItem[]>(() => {
    try {
      const cached = localStorage.getItem(DAILY_ROUTINES_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [habitSettings, setHabitSettings] = useState<HabitSettingsDoc>(() => {
    try {
      const cached = localStorage.getItem(HABIT_SETTINGS_STORAGE_KEY);
      if (cached) {
        return mergeWithDefaultHabitSettings(JSON.parse(cached));
      }
    } catch {}
    return DEFAULT_HABIT_SETTINGS;
  });

  const [habitSubTab, setHabitSubTab] = useState<HabitSubTab>('OVERVIEW');
  const [activeSmartPopup, setActiveSmartPopup] = useState<ActiveSmartPopup | null>(null);
  const firedOccurrencesRef = useRef<Set<string>>(new Set());

  const habitsRef = useRef<HabitItem[]>(habits);
  const habitLogsRef = useRef<HabitLog[]>(habitLogs);
  const waterLogsRef = useRef<WaterLog[]>(waterLogs);
  const dailyRoutinesRef = useRef<DailyRoutineItem[]>(dailyRoutines);
  const habitSettingsRef = useRef<HabitSettingsDoc>(habitSettings);

  useEffect(() => {
    habitsRef.current = habits;
    try { localStorage.setItem(HABITS_STORAGE_KEY, JSON.stringify(habits)); } catch {}
  }, [habits]);

  useEffect(() => {
    habitLogsRef.current = habitLogs;
    try { localStorage.setItem(HABIT_LOGS_STORAGE_KEY, JSON.stringify(habitLogs)); } catch {}
  }, [habitLogs]);

  useEffect(() => {
    waterLogsRef.current = waterLogs;
    try { localStorage.setItem(WATER_LOGS_STORAGE_KEY, JSON.stringify(waterLogs)); } catch {}
  }, [waterLogs]);

  useEffect(() => {
    dailyRoutinesRef.current = dailyRoutines;
    try { localStorage.setItem(DAILY_ROUTINES_STORAGE_KEY, JSON.stringify(dailyRoutines)); } catch {}
  }, [dailyRoutines]);

  useEffect(() => {
    habitSettingsRef.current = habitSettings;
    try { localStorage.setItem(HABIT_SETTINGS_STORAGE_KEY, JSON.stringify(habitSettings)); } catch {}
  }, [habitSettings]);

  const meetingsRef = useRef<MeetingNote[]>(meetings);
  const remindersRef = useRef<ReminderItem[]>(reminders);
  const personalSubTabsRef = useRef<PersonalSubTab[]>(personalSubTabs);
  const whatsappBirthdayConfigRef = useRef<WhatsAppBirthdayConfig>(whatsappBirthdayConfig);
  const brandEquityLogsRef = useRef<BrandEquityCompletionLog[]>(brandEquityLogs);
  const momTemplateRef = useRef<MomTemplateConfig>(momTemplate);
  const assigneeDirectoryRef = useRef<AssigneeContact[]>(assigneeDirectory);
  const customCategoriesRef = useRef<CustomCategoryItem[]>(customCategories);
  const isFlushingPendingRef = useRef<boolean>(false);

  useEffect(() => {
    meetingsRef.current = meetings;
  }, [meetings]);

  useEffect(() => {
    remindersRef.current = reminders;
    try {
      localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
    } catch {}
  }, [reminders]);

  useEffect(() => {
    personalSubTabsRef.current = personalSubTabs;
    try {
      localStorage.setItem(PERSONAL_SUBTABS_STORAGE_KEY, JSON.stringify(personalSubTabs));
    } catch {}
  }, [personalSubTabs]);

  useEffect(() => {
    whatsappBirthdayConfigRef.current = whatsappBirthdayConfig;
    try {
      localStorage.setItem(
        WHATSAPP_BIRTHDAY_CONFIG_STORAGE_KEY,
        JSON.stringify(whatsappBirthdayConfig)
      );
    } catch {}
  }, [whatsappBirthdayConfig]);

  useEffect(() => {
    brandEquityLogsRef.current = brandEquityLogs;
    try {
      localStorage.setItem(BRAND_EQUITY_LOGS_STORAGE_KEY, JSON.stringify(brandEquityLogs));
    } catch {}
  }, [brandEquityLogs]);

  useEffect(() => {
    momTemplateRef.current = momTemplate;
  }, [momTemplate]);

  useEffect(() => {
    assigneeDirectoryRef.current = assigneeDirectory;
    try {
      localStorage.setItem(ASSIGNEES_STORAGE_KEY, JSON.stringify(assigneeDirectory));
    } catch {}
  }, [assigneeDirectory]);

  useEffect(() => {
    customCategoriesRef.current = customCategories;
    try {
      localStorage.setItem(CUSTOM_CATEGORIES_STORAGE_KEY, JSON.stringify(customCategories));
    } catch {}
  }, [customCategories]);

  // Offline / transient-failure retry queue so NO edit is ever lost
  const readPendingQueue = (): PendingSyncQueue => {
    try {
      const raw = localStorage.getItem(PENDING_SYNC_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            tasks: parsed.tasks || {},
            meetings: parsed.meetings || {},
            reminders: parsed.reminders || {},
            momTemplate: parsed.momTemplate,
            appPrefs: parsed.appPrefs
          };
        }
      }
    } catch {}
    return { tasks: {}, meetings: {}, reminders: {} };
  };

  const countPendingQueueItems = (queue: PendingSyncQueue): number =>
    Object.keys(queue.tasks).length +
    Object.keys(queue.meetings).length +
    Object.keys(queue.reminders || {}).length +
    (queue.momTemplate ? 1 : 0) +
    (queue.appPrefs ? 1 : 0);

  const writePendingQueue = (queue: PendingSyncQueue) => {
    try {
      const count = countPendingQueueItems(queue);
      setPendingSyncCount(count);
      if (count > 0) {
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(queue));
      } else {
        localStorage.removeItem(PENDING_SYNC_KEY);
      }
    } catch {}
  };

  const enqueuePendingSync = (patch: {
    task?: Task;
    meeting?: MeetingNote;
    reminder?: ReminderItem;
    momTemplate?: MomTemplateConfig;
    appPrefs?: AppPrefsRecord;
  }) => {
    const q = readPendingQueue();
    if (patch.task) q.tasks[patch.task.id] = patch.task;
    if (patch.meeting) q.meetings[patch.meeting.id] = patch.meeting;
    if (patch.reminder) q.reminders[patch.reminder.id] = patch.reminder;
    if (patch.momTemplate) q.momTemplate = patch.momTemplate;
    if (patch.appPrefs) q.appPrefs = { ...(q.appPrefs || {}), ...patch.appPrefs };
    writePendingQueue(q);
  };

  // Detect AWS MySQL connection status & automatically mirror workspace data to MySQL when connected
  const refreshMysqlStatus = async (autoMirror = false) => {
    try {
      const status = await checkMysqlStatus();
      const connected = Boolean(status?.connected);
      isMysqlConnectedRef.current = connected;
      if (connected && autoMirror) {
        // Automatically ensure all current workspace data is mirrored to AWS MySQL
        await syncAllToMysqlApi({
          tasks: tasksRef.current,
          meetings: meetingsRef.current,
          momTemplate: momTemplateRef.current,
          appPrefs: {
            isDarkMode,
            activeTimer,
            assigneeDirectory: assigneeDirectoryRef.current,
            customCategories: customCategoriesRef.current
          }
        }).catch(err => console.warn('Background AWS MySQL initial mirror failed:', err));
      }
    } catch {
      isMysqlConnectedRef.current = false;
    }
  };

  useEffect(() => {
    refreshMysqlStatus(true);
  }, []);

  // Dual-database auto-persistence helpers (Firestore when signed in + AWS MySQL when connected)
  const persistTaskAuto = async (task: Task): Promise<void> => {
    if (authUserRef.current) {
      try {
        await saveTaskToDb(task);
      } catch (err) {
        enqueuePendingSync({ task });
        throw err;
      }
    } else {
      enqueuePendingSync({ task });
    }
    if (isMysqlConnectedRef.current) {
      try {
        await saveTaskToMysqlApi(task);
      } catch (err) {
        console.warn('Background AWS MySQL task auto-sync failed:', err);
      }
    }
  };

  const deleteTaskAuto = async (taskId: string): Promise<void> => {
    const q = readPendingQueue();
    if (q.tasks[taskId]) {
      delete q.tasks[taskId];
      writePendingQueue(q);
    }
    if (authUserRef.current) {
      await deleteTaskFromDb(taskId);
    }
    if (isMysqlConnectedRef.current) {
      try {
        await deleteTaskFromMysqlApi(taskId);
      } catch (err) {
        console.warn('Background AWS MySQL delete sync failed:', err);
      }
    }
  };

  const batchPersistTasksAuto = async (taskList: Task[]): Promise<number> => {
    let count = taskList.length;
    if (authUserRef.current) {
      count = await batchSaveTasksToDb(taskList);
    } else {
      taskList.forEach(t => enqueuePendingSync({ task: t }));
    }
    if (isMysqlConnectedRef.current && taskList.length > 0) {
      try {
        await batchSaveTasksToMysqlApi(taskList);
      } catch (err) {
        console.warn('Background AWS MySQL batch sync failed:', err);
      }
    }
    return count;
  };

  const clearAllTasksAuto = async (taskList: Task[]): Promise<void> => {
    const q = readPendingQueue();
    q.tasks = {};
    writePendingQueue(q);
    if (authUserRef.current) {
      await clearAllTasksFromDb(taskList);
    }
    if (isMysqlConnectedRef.current) {
      try {
        await clearAllTasksFromMysqlApi();
      } catch (err) {
        console.warn('Background AWS MySQL clear sync failed:', err);
      }
    }
  };

  const persistMeetingAuto = async (meeting: MeetingNote): Promise<void> => {
    if (authUserRef.current) {
      try {
        await saveMeetingToDb(meeting);
      } catch (err) {
        enqueuePendingSync({ meeting });
        throw err;
      }
    } else {
      enqueuePendingSync({ meeting });
    }
    if (isMysqlConnectedRef.current) {
      try {
        await saveMeetingToMysqlApi(meeting);
      } catch (err) {
        console.warn('Background AWS MySQL meeting auto-sync failed:', err);
      }
    }
  };

  const deleteMeetingAuto = async (meetingId: string): Promise<void> => {
    const q = readPendingQueue();
    if (q.meetings[meetingId]) {
      delete q.meetings[meetingId];
      writePendingQueue(q);
    }
    if (authUserRef.current) {
      await deleteMeetingFromDb(meetingId);
    }
    if (isMysqlConnectedRef.current) {
      try {
        await deleteMeetingFromMysqlApi(meetingId);
      } catch (err) {
        console.warn('Background AWS MySQL meeting delete sync failed:', err);
      }
    }
  };

  const persistMomTemplateAuto = async (config: MomTemplateConfig): Promise<void> => {
    if (authUserRef.current) {
      try {
        await saveMomTemplateToDb(config);
      } catch (err) {
        enqueuePendingSync({ momTemplate: config });
        throw err;
      }
    } else {
      enqueuePendingSync({ momTemplate: config });
    }
    if (isMysqlConnectedRef.current) {
      try {
        await saveSettingToMysqlApi('mom_template', config);
      } catch (err) {
        console.warn('Background AWS MySQL MoM template auto-sync failed:', err);
      }
    }
  };

  const persistAppPrefsAuto = async (prefs: AppPrefsRecord): Promise<void> => {
    const mergedPrefs: AppPrefsRecord = {
      ...prefs,
      customCategories: prefs.customCategories ?? customCategoriesRef.current,
      personalSubTabs: prefs.personalSubTabs ?? personalSubTabsRef.current,
      whatsappBirthdayConfig: prefs.whatsappBirthdayConfig ?? whatsappBirthdayConfigRef.current,
      brandEquityLogs: prefs.brandEquityLogs ?? brandEquityLogsRef.current
    };
    if (authUserRef.current) {
      try {
        await saveAppPrefsToDb(mergedPrefs);
      } catch (err) {
        enqueuePendingSync({ appPrefs: mergedPrefs });
        console.warn('Background Firestore prefs auto-save queued for retry:', err);
      }
    } else {
      enqueuePendingSync({ appPrefs: mergedPrefs });
    }
    if (isMysqlConnectedRef.current) {
      try {
        await saveSettingToMysqlApi('app_prefs', mergedPrefs as Record<string, any>);
      } catch (err) {
        console.warn('Background AWS MySQL prefs auto-sync failed:', err);
      }
    }
  };

  const persistReminderAuto = async (reminder: ReminderItem): Promise<void> => {
    if (authUserRef.current) {
      try {
        await saveReminderToDb(reminder);
      } catch (err) {
        enqueuePendingSync({ reminder });
        throw err;
      }
    } else {
      enqueuePendingSync({ reminder });
    }
  };

  const batchPersistRemindersAuto = async (items: ReminderItem[]): Promise<number> => {
    if (items.length === 0) return 0;
    if (authUserRef.current) {
      try {
        return await batchSaveRemindersToDb(items);
      } catch (err) {
        items.forEach((r) => enqueuePendingSync({ reminder: r }));
        throw err;
      }
    } else {
      items.forEach((r) => enqueuePendingSync({ reminder: r }));
      return items.length;
    }
  };

  const deleteReminderAuto = async (reminderId: string): Promise<void> => {
    const q = readPendingQueue();
    if (q.reminders?.[reminderId]) {
      delete q.reminders[reminderId];
      writePendingQueue(q);
    }
    if (authUserRef.current) {
      await deleteReminderFromDb(reminderId);
    }
  };

  const flushPendingSyncQueue = async () => {
    if (isFlushingPendingRef.current) return;
    const q = readPendingQueue();
    const pendingTasks = Object.values(q.tasks);
    const pendingMeetings = Object.values(q.meetings);
    const pendingReminders = Object.values(q.reminders || {});
    if (
      pendingTasks.length === 0 &&
      pendingMeetings.length === 0 &&
      pendingReminders.length === 0 &&
      !q.momTemplate &&
      !q.appPrefs
    ) {
      setPendingSyncCount(0);
      return;
    }

    isFlushingPendingRef.current = true;
    setIsFlushingSync(true);
    try {
      if (pendingTasks.length > 0) {
        await batchPersistTasksAuto(pendingTasks);
        q.tasks = {};
      }
      if (pendingMeetings.length > 0) {
        await batchSaveMeetingsToDb(pendingMeetings);
        if (isMysqlConnectedRef.current) {
          for (const m of pendingMeetings) {
            await saveMeetingToMysqlApi(m).catch(() => {});
          }
        }
        q.meetings = {};
      }
      if (pendingReminders.length > 0) {
        await batchSaveRemindersToDb(pendingReminders);
        q.reminders = {};
      }
      if (q.momTemplate) {
        await persistMomTemplateAuto(q.momTemplate);
        delete q.momTemplate;
      }
      if (q.appPrefs) {
        await saveAppPrefsToDb(q.appPrefs);
        if (isMysqlConnectedRef.current) {
          await saveSettingToMysqlApi('app_prefs', q.appPrefs as Record<string, any>).catch(() => {});
        }
        delete q.appPrefs;
      }
      writePendingQueue(q);
    } catch (err) {
      console.warn('Deferred retry queue still waiting for database connection:', err);
    } finally {
      isFlushingPendingRef.current = false;
      setIsFlushingSync(false);
    }
  };

  useEffect(() => {
    setPendingSyncCount(countPendingQueueItems(readPendingQueue()));
    if (!isAuthReady || !authUser) return;
    flushPendingSyncQueue();
    const handleOnline = () => {
      refreshMysqlStatus(false);
      flushPendingSyncQueue();
    };
    window.addEventListener('online', handleOnline);
    const intervalId = window.setInterval(flushPendingSyncQueue, 30000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [isAuthReady, authUser]);

  // Sync localStorage cache whenever tasks state updates (including empty state)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (e) {
      console.warn('Failed to cache tasks in localStorage:', e);
    }
  }, [tasks]);

  // Sync localStorage cache for meetings & MoM template
  useEffect(() => {
    try {
      localStorage.setItem(MEETINGS_STORAGE_KEY, JSON.stringify(meetings));
    } catch {}
  }, [meetings]);

  useEffect(() => {
    try {
      localStorage.setItem(MOM_TEMPLATE_STORAGE_KEY, JSON.stringify(momTemplate));
    } catch {}
  }, [momTemplate]);

  // Auth-gated Firestore Subscriptions & Automatic Local-to-Firebase Migration
  useEffect(() => {
    if (!isAuthReady || !authUser) {
      return;
    }

    const uid = authUser.uid;
    setIsLoadingDb(true);

    // Capture local browser data synchronously before Firestore listeners fire
    const localTasksSnapshot = [...tasksRef.current];
    const localMeetingsSnapshot = [...meetingsRef.current];
    const localRemindersSnapshot = [...remindersRef.current];
    const localTemplateSnapshot = { ...momTemplateRef.current };
    const localAssigneesSnapshot = [...assigneeDirectoryRef.current];
    const localCustomCategoriesSnapshot = [...customCategoriesRef.current];
    const localPersonalSubTabsSnapshot = [...personalSubTabsRef.current];
    const localWhatsappConfigSnapshot = { ...whatsappBirthdayConfigRef.current };
    const localBrandEquityLogsSnapshot = [...brandEquityLogsRef.current];

    // 1. Upsert user profile & auto-save any existing local data into Firebase once per sign-in
    const syncLocalDataToFirebaseOnce = async () => {
      if (migratedUidRef.current === uid) return;
      migratedUidRef.current = uid;

      try {
        await upsertUserProfile(authUser);

        const [remoteTasks, remoteMeetings, remoteReminders] = await Promise.all([
          fetchAllTasksOnce(uid).catch(() => [] as Task[]),
          fetchAllMeetingsOnce(uid).catch(() => [] as MeetingNote[]),
          fetchAllRemindersOnce(uid).catch(() => [] as ReminderItem[])
        ]);

        const remoteTaskIds = new Set(remoteTasks.map(t => t.id));
        const localTasksToUpload = localTasksSnapshot.filter(
          t => t && t.id && !isLegacyDummyTask(t) && !remoteTaskIds.has(t.id)
        );
        if (localTasksToUpload.length > 0) {
          await batchSaveTasksToDb(localTasksToUpload);
        }

        const remoteMeetingIds = new Set(remoteMeetings.map(m => m.id));
        const localMeetingsToUpload = localMeetingsSnapshot.filter(
          m => m && m.id && !remoteMeetingIds.has(m.id)
        );
        if (localMeetingsToUpload.length > 0) {
          await batchSaveMeetingsToDb(localMeetingsToUpload);
        }

        const remoteReminderIds = new Set(remoteReminders.map(r => r.id));
        const localRemindersToUpload = localRemindersSnapshot.filter(
          r => r && r.id && !remoteReminderIds.has(r.id)
        );
        if (localRemindersToUpload.length > 0) {
          await batchSaveRemindersToDb(localRemindersToUpload);
        }

        if (
          localTasksToUpload.length > 0 ||
          localMeetingsToUpload.length > 0 ||
          localRemindersToUpload.length > 0
        ) {
          setToastNotification({
            type: 'success',
            message: `Saved ${localTasksToUpload.length} task(s), ${localMeetingsToUpload.length} meeting note(s), and ${localRemindersToUpload.length} reminder(s) into your Firebase database!`
          });
          setTimeout(() => setToastNotification(null), 5000);
        }
      } catch (err) {
        console.error('Initial Firebase sync error:', err);
      }
    };

    let cancelled = false;
    let unsubTasks: (() => void) | undefined;
    let unsubMeetings: (() => void) | undefined;
    let unsubReminders: (() => void) | undefined;
    let unsubTemplate: (() => void) | undefined;
    let unsubPrefs: (() => void) | undefined;
    let unsubHabits: (() => void) | undefined;
    let unsubHabitLogs: (() => void) | undefined;
    let unsubWaterLogs: (() => void) | undefined;
    let unsubDailyRoutines: (() => void) | undefined;
    let unsubHabitSettings: (() => void) | undefined;
    let unsubBrainCampusEvents: (() => void) | undefined;

    void syncLocalDataToFirebaseOnce().finally(() => {
      if (cancelled) return;

      // 2. Attach real-time Firestore listeners ONLY for authenticated user after initial local upload
      unsubTasks = subscribeToTasks(
        uid,
        async (fetchedTasks) => {
          setIsLoadingDb(false);
          const allFetched = fetchedTasks || [];
          const legacyDummies = allFetched.filter(isLegacyDummyTask);
          const freshTasks = allFetched.filter(t => !isLegacyDummyTask(t));

          if (legacyDummies.length > 0 && !isPurgingLegacyRef.current) {
            isPurgingLegacyRef.current = true;
            try {
              await clearAllTasksFromDb(legacyDummies);
              if (isMysqlConnectedRef.current) {
                for (const dummy of legacyDummies) {
                  await deleteTaskFromMysqlApi(dummy.id).catch(() => {});
                }
              }
            } catch (err) {
              console.error('Error purging legacy dummy tasks:', err);
            } finally {
              isPurgingLegacyRef.current = false;
            }
          }

          const synced = syncTaskStatusesWithDates(freshTasks);
          setTasks(synced);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
          } catch {}
        },
        (err) => {
          console.error('Firestore tasks subscription error:', err);
          setIsLoadingDb(false);
        }
      );

      unsubMeetings = subscribeToMeetings(
        uid,
        (fetchedMeetings) => {
          setMeetings(fetchedMeetings || []);
        },
        (err) => console.error('Firestore meetings subscription error:', err)
      );

      unsubReminders = subscribeToReminders(
        uid,
        (fetchedReminders) => {
          setReminders(fetchedReminders || []);
        },
        (err) => console.error('Firestore reminders subscription error:', err)
      );

      let templateInitialized = false;
      unsubTemplate = subscribeToMomTemplate(
        uid,
        (fetchedConfig) => {
          if (fetchedConfig) {
            templateInitialized = true;
            setMomTemplate({ ...DEFAULT_MOM_TEMPLATE, ...fetchedConfig });
          } else if (!templateInitialized) {
            templateInitialized = true;
            void saveMomTemplateToDb(localTemplateSnapshot).catch(() => {});
          }
        },
        (err) => console.error('Firestore MoM template subscription error:', err)
      );

      let prefsInitialized = false;
      unsubPrefs = subscribeToAppPrefs(
        uid,
        (fetchedPrefs) => {
          if (fetchedPrefs) {
            prefsInitialized = true;
            if (typeof fetchedPrefs.isDarkMode === 'boolean') {
              setIsDarkMode(fetchedPrefs.isDarkMode);
            }
            if (fetchedPrefs.activeTimer !== undefined) {
              setActiveTimer(fetchedPrefs.activeTimer);
            }
            if (Array.isArray(fetchedPrefs.assigneeDirectory)) {
              setAssigneeDirectory(fetchedPrefs.assigneeDirectory);
            }
            if (Array.isArray(fetchedPrefs.customCategories)) {
              setCustomCategories(fetchedPrefs.customCategories);
            }
            if (Array.isArray(fetchedPrefs.personalSubTabs)) {
              setPersonalSubTabs(fetchedPrefs.personalSubTabs);
            }
            if (fetchedPrefs.whatsappBirthdayConfig) {
              setWhatsappBirthdayConfig(normalizeWhatsAppConfig(fetchedPrefs.whatsappBirthdayConfig));
            }
            if (Array.isArray(fetchedPrefs.brandEquityLogs)) {
              setBrandEquityLogs(fetchedPrefs.brandEquityLogs);
            }
          } else if (!prefsInitialized) {
            prefsInitialized = true;
            void saveAppPrefsToDb({
              isDarkMode,
              activeTimer,
              assigneeDirectory: localAssigneesSnapshot,
              customCategories: localCustomCategoriesSnapshot,
              personalSubTabs: localPersonalSubTabsSnapshot,
              whatsappBirthdayConfig: localWhatsappConfigSnapshot,
              brandEquityLogs: localBrandEquityLogsSnapshot
            }).catch(() => {});
          }
        },
        (err) => console.error('Firestore app prefs subscription error:', err)
      );

      unsubHabits = subscribeToHabits(
        uid,
        (fetchedHabits) => setHabits(fetchedHabits || []),
        (err) => console.error('Firestore habits subscription error:', err)
      );

      unsubHabitLogs = subscribeToHabitLogs(
        uid,
        (fetchedLogs) => setHabitLogs(fetchedLogs || []),
        (err) => console.error('Firestore habit logs subscription error:', err)
      );

      unsubWaterLogs = subscribeToWaterLogs(
        uid,
        (fetchedWater) => setWaterLogs(fetchedWater || []),
        (err) => console.error('Firestore water logs subscription error:', err)
      );

      unsubDailyRoutines = subscribeToDailyRoutines(
        uid,
        (fetchedRoutines) => setDailyRoutines(fetchedRoutines || []),
        (err) => console.error('Firestore daily routines subscription error:', err)
      );

      unsubHabitSettings = subscribeToHabitSettings(
        uid,
        (fetchedSettings) => {
          if (fetchedSettings) {
            setHabitSettings(mergeWithDefaultHabitSettings(fetchedSettings));
          }
        },
        (err) => console.error('Firestore habit settings subscription error:', err)
      );

      unsubBrainCampusEvents = subscribeToBrainCampusEvents(
        uid,
        (fetchedEvents) => {
          setBrainCampusEvents(fetchedEvents || []);
        },
        (err) => console.error('Firestore Brain Campus events subscription error:', err)
      );
    });

    return () => {
      cancelled = true;
      unsubTasks?.();
      unsubMeetings?.();
      unsubReminders?.();
      unsubTemplate?.();
      unsubPrefs?.();
      unsubHabits?.();
      unsubHabitLogs?.();
      unsubWaterLogs?.();
      unsubDailyRoutines?.();
      unsubHabitSettings?.();
      unsubBrainCampusEvents?.();
    };
  }, [isAuthReady, authUser]);

  // Sync WhatsApp Birthday Auto-Wish schedule & status to backend server whenever user, config, or birthdays change
  useEffect(() => {
    if (!isAuthReady || !authUser) {
      setWhatsappServerStatus(null);
      return;
    }

    let cancelled = false;
    void fetchWhatsAppServerStatus().then((status) => {
      if (!cancelled && status) {
        setWhatsappServerStatus(status);
      }
    });

    const timer = window.setTimeout(() => {
      void syncWhatsAppBirthdaySchedule(
        {
          ...whatsappBirthdayConfigRef.current,
          timezone:
            whatsappBirthdayConfigRef.current.timezone ||
            habitSettingsRef.current.timezone ||
            'Asia/Kolkata'
        },
        remindersRef.current
      ).then((status) => {
        if (!cancelled && status) {
          setWhatsappServerStatus(status);
        }
      });
    }, 600);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAuthReady, authUser, whatsappBirthdayConfig, reminders, habitSettings.timezone]);

  // 2. Navigation & View State
  const [currentView, setCurrentView] = useState<ViewMode>('DASHBOARD');
  const [selectedCategory, setSelectedCategory] = useState<MainCategory | undefined>(undefined);
  const [reportsInitialTab, setReportsInitialTab] = useState<ReportSubTab>('DONE_TASKS');
  const [reportsBrandEquityMonth, setReportsBrandEquityMonth] = useState<string | undefined>(undefined);

  // 2b. Daily Working Live Timer State (persisted across tab switches & reloads)
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_TIMER_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(ACTIVE_TIMER_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(ACTIVE_TIMER_KEY);
      }
    } catch {}
  }, [activeTimer]);

  // 3. UI Control States (Default Light Mode matching clean airy reference UI)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const pref = localStorage.getItem('exec_portal_theme');
      if (pref === 'dark') return true;
      if (pref === 'light') return false;
    } catch {}
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('exec_portal_theme', isDarkMode ? 'dark' : 'light');
    } catch {}
  }, [isDarkMode]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('exec_portal_right_panel_open_v1');
      if (saved === 'false') return false;
    } catch {}
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem('exec_portal_right_panel_open_v1', String(isRightPanelOpen));
    } catch {}
  }, [isRightPanelOpen]);

  // 4. Modal States
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formCategoryPreset, setFormCategoryPreset] = useState<MainCategory | undefined>(undefined);
  const [formDueDatePreset, setFormDueDatePreset] = useState<string | undefined>(undefined);
  const [formPersonalSubTabPreset, setFormPersonalSubTabPreset] = useState<string | undefined>(undefined);

  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isStaffMasterOpen, setIsStaffMasterOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'GENERAL' | 'MOM_TEMPLATE'>('GENERAL');
  const [isMysqlModalOpen, setIsMysqlModalOpen] = useState<boolean>(false);
  const [isGoogleCalendarOpen, setIsGoogleCalendarOpen] = useState<boolean>(false);
  const [isGoogleTasksOpen, setIsGoogleTasksOpen] = useState<boolean>(false);
  const [toastNotification, setToastNotification] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Notifications calculation (Event Approval Workflow + Birthdays & Reminders + Task alerts)
  const notifications = [
    ...generateEventWorkflowNotifications(brainCampusEvents),
    ...generateReminderNotifications(reminders),
    ...generateNotifications(tasks)
  ];

  // Navigation Handlers
  const handleNavigateToView = (view: ViewMode) => {
    if (view === 'REPORTS') {
      setReportsInitialTab('DONE_TASKS');
    }
    setCurrentView(view);
    setSelectedCategory(undefined);
    setIsSidebarOpen(false);
  };

  const handleOpenBrandEquityReport = (monthKey: string) => {
    setReportsBrandEquityMonth(monthKey);
    setReportsInitialTab('BRAND_EQUITY');
    setCurrentView('REPORTS');
    setSelectedCategory(undefined);
    setIsSidebarOpen(false);
  };

  const handleToggleBrandEquityCompletion = async (params: {
    taskDefId: string;
    monthKey: string;
    slotKey: string;
    note?: string;
    forceCompleted?: boolean;
  }) => {
    const { taskDefId, monthKey, slotKey, note, forceCompleted } = params;
    const logId = makeBrandEquityLogId(monthKey, taskDefId, slotKey);
    const existing = brandEquityLogsRef.current.find((l) => l.id === logId);
    const def = BRAND_EQUITY_TASKS.find((d) => d.id === taskDefId);
    const customTask = !def ? tasks.find((t) => t.id === taskDefId) : undefined;
    const taskLabel = def
      ? def.title
      : customTask
      ? customTask.title.replace(/^\[Brand Equity\]\s*/i, '')
      : taskDefId;
    const monthShort = formatMonthKeyShort(monthKey);

    const slotLabel = def ? getSlotLabel(def.frequency, slotKey, monthKey) : 'Monthly Repeat';

    let nextLogs: BrandEquityCompletionLog[];
    let toastMessage: string;

    if (existing && !forceCompleted) {
      nextLogs = brandEquityLogsRef.current.filter((l) => l.id !== logId);
      toastMessage = `Marked "${taskLabel}" (${slotLabel}) as not completed for ${monthShort}.`;
    } else {
      const todayStr = getLocalTodayDateStr();
      const completedDate = /^\d{4}-\d{2}-\d{2}$/.test(slotKey)
        ? slotKey
        : todayStr.startsWith(monthKey)
        ? todayStr
        : `${monthKey}-01`;
      const trimmedNote = note?.trim() ? note.trim().slice(0, 300) : existing?.note;
      const nextEntry: BrandEquityCompletionLog = {
        id: logId,
        taskDefId,
        monthKey,
        slotKey,
        completedDate,
        completedAtIso: new Date().toISOString(),
        ...(trimmedNote ? { note: trimmedNote } : {})
      };
      const withoutExisting = brandEquityLogsRef.current.filter((l) => l.id !== logId);
      nextLogs = [nextEntry, ...withoutExisting].slice(0, 1000);
      toastMessage = existing
        ? `Updated completion note for "${taskLabel}" (${monthShort}).`
        : `Completed "${taskLabel}" (${slotLabel}) under ${monthShort}!`;
    }

    brandEquityLogsRef.current = nextLogs;
    setBrandEquityLogs(nextLogs);
    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      brandEquityLogs: nextLogs
    });
    setToastNotification({ type: 'success', message: toastMessage });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleResetBrandEquityMonth = async (monthKey: string) => {
    const monthShort = formatMonthKeyShort(monthKey);
    const nextLogs = brandEquityLogsRef.current.filter((l) => l.monthKey !== monthKey);
    brandEquityLogsRef.current = nextLogs;
    setBrandEquityLogs(nextLogs);
    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      brandEquityLogs: nextLogs
    });
    setToastNotification({
      type: 'info',
      message: `Reset all Brain Campus completions for ${monthShort}. Tasks are ready fresh again.`
    });
    setTimeout(() => setToastNotification(null), 4000);
  };

  // ========================================================================
  // Brain Campus Automated Event Approval Workflow Handlers
  // ========================================================================
  const syncEventStagesToTasksAndReminders = async (event: BrainCampusEvent) => {
    const existingTasksMap = new Map<string, Task>(tasksRef.current.map((t) => [t.id, t]));
    const existingRemsMap = new Map<string, ReminderItem>(remindersRef.current.map((r) => [r.id, r]));

    const syncedTasks = event.stages.map((stage) =>
      buildWorkflowTask(event, stage, existingTasksMap.get(stage.taskId))
    );
    const syncedReminders = event.stages.map((stage) =>
      buildWorkflowReminder(event, stage, existingRemsMap.get(stage.reminderId))
    );

    const taskIdSet = new Set(syncedTasks.map((t) => t.id));
    const remIdSet = new Set(syncedReminders.map((r) => r.id));

    setTasks((prev) => [...syncedTasks, ...prev.filter((t) => !taskIdSet.has(t.id))]);
    setReminders((prev) => [...syncedReminders, ...prev.filter((r) => !remIdSet.has(r.id))]);
    remindersRef.current = [
      ...syncedReminders,
      ...remindersRef.current.filter((r) => !remIdSet.has(r.id))
    ];

    await Promise.all([
      batchPersistTasksAuto(syncedTasks),
      batchPersistRemindersAuto(syncedReminders)
    ]);
  };

  const handleSaveBrainCampusEvent = async (
    input: EventFormInput,
    existing?: BrainCampusEvent | null
  ) => {
    const uid = authUserRef.current?.uid || 'local_user';
    const nextEvent = existing
      ? updateBrainCampusEventDetails(existing, input, input.coordinatorName)
      : createBrainCampusEventRecord(input, uid, input.coordinatorName);

    brainCampusEventsRef.current = [
      nextEvent,
      ...brainCampusEventsRef.current.filter((e) => e.id !== nextEvent.id)
    ];
    setBrainCampusEvents(brainCampusEventsRef.current);

    if (authUserRef.current) {
      await saveBrainCampusEventToDb(authUserRef.current.uid, nextEvent);
    }

    await syncEventStagesToTasksAndReminders(nextEvent);

    const msg = existing
      ? existing.eventDate !== input.eventDate
        ? `Updated "${nextEvent.eventName}" — recalculated all 7 task due dates to ${nextEvent.taskDueDate} (Event – 4 days). Completed checklist history preserved.`
        : `Updated "${nextEvent.eventName}" and synced workflow tasks & reminders.`
      : `Created "${nextEvent.eventName}" — auto-generated 7 approval tasks, checklists & reminders due ${nextEvent.taskDueDate} (Event – 4 days)!`;

    setToastNotification({ type: 'success', message: msg });
    setTimeout(() => setToastNotification(null), 6000);
  };

  const handleUpdateBrainCampusEvent = async (
    nextEvent: BrainCampusEvent,
    toastMessage?: string
  ) => {
    brainCampusEventsRef.current = brainCampusEventsRef.current.map((e) =>
      e.id === nextEvent.id ? nextEvent : e
    );
    setBrainCampusEvents(brainCampusEventsRef.current);

    if (authUserRef.current) {
      await saveBrainCampusEventToDb(authUserRef.current.uid, nextEvent);
    }

    await syncEventStagesToTasksAndReminders(nextEvent);

    if (toastMessage) {
      setToastNotification({ type: 'success', message: toastMessage });
      setTimeout(() => setToastNotification(null), 4000);
    }
  };

  const handleDeleteBrainCampusEvent = async (eventId: string) => {
    const target = brainCampusEventsRef.current.find((e) => e.id === eventId);
    brainCampusEventsRef.current = brainCampusEventsRef.current.filter((e) => e.id !== eventId);
    setBrainCampusEvents(brainCampusEventsRef.current);

    if (authUserRef.current) {
      await deleteBrainCampusEventFromDb(authUserRef.current.uid, eventId);
    }

    if (target) {
      const taskIds = new Set(target.stages.map((s) => s.taskId));
      const remIds = new Set(target.stages.map((s) => s.reminderId));
      setTasks((prev) => prev.filter((t) => !taskIds.has(t.id)));
      setReminders((prev) => prev.filter((r) => !remIds.has(r.id)));
      await Promise.all([
        ...target.stages.map((s) => deleteTaskAuto(s.taskId).catch(() => {})),
        ...target.stages.map((s) => deleteReminderAuto(s.reminderId).catch(() => {}))
      ]);
    }

    setToastNotification({
      type: 'info',
      message: `Deleted event "${target?.eventName || eventId}" and its linked workflow tasks & reminders.`
    });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleNavigateToCategory = (category: MainCategory) => {
    setSelectedCategory(category);
    if (category === 'DEPARTMENT_WORK') setCurrentView('DEPARTMENT_WORK');
    else if (category === 'FOLLOW_UPS') setCurrentView('FOLLOW_UPS');
    else if (category === 'INNOVATION_HUB') setCurrentView('INNOVATION_HUB');
    else if (category === 'TOP_PRIORITY') setCurrentView('TOP_PRIORITY');
    else setCurrentView('MY_TASKS');
    setIsSidebarOpen(false);
  };

  // Task Operations - Persisting directly to Firestore
  const handleSaveTask = async (taskData: Partial<Task>) => {
    if (editingTask) {
      // Update existing task
      const updated: Task = {
        ...editingTask,
        ...taskData,
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Updated',
            description: 'Task details updated via form editor.',
            timestamp: new Date().toLocaleString()
          },
          ...(editingTask.activityLogs || [])
        ]
      };
      try {
        await persistTaskAuto(updated);
        setTasks(prev => prev.map(t => t.id === updated.id ? updated : t));
        setToastNotification({
          type: 'success',
          message: `Task "${updated.title}" (${updated.id}) updated and automatically saved to database!`
        });
        setTimeout(() => setToastNotification(null), 4000);
      } catch (err: any) {
        console.error('Error saving updated task to database:', err);
        setToastNotification({
          type: 'error',
          message: `Failed to update database: ${err.message || 'Unknown error'}`
        });
      }

      if (taskData.googleSyncEmail || taskData.googleCalendarEventId || taskData.googleTaskId) {
        setToastNotification({
          type: 'success',
          message: `Task updated & auto-fixed to Google Calendar & Google Tasks (${taskData.googleSyncEmail || 'dhananjeiyan.backup@gmail.com'})`
        });
        setTimeout(() => setToastNotification(null), 5000);
      }
    } else {
      // Create new task with guaranteed unique ID to prevent overwriting existing tasks
      let newId = taskData.id;
      if (!newId || tasks.some(t => t.id === newId)) {
        newId = generateTaskId(tasks);
      }
      while (tasks.some(t => t.id === newId)) {
        newId = generateTaskId([...tasks, { id: newId } as Task]);
      }

      const newTask: Task = {
        id: newId,
        title: taskData.title || 'Untitled Task',
        description: taskData.description || '',
        category: taskData.category || 'DEPARTMENT_WORK',
        subcategory: taskData.subcategory || 'General',
        priority: taskData.priority || 'MEDIUM',
        status: taskData.status || 'NEW',
        startDate: taskData.startDate || undefined,
        dueDate: taskData.dueDate || '',
        reminderDate: taskData.reminderDate || undefined,
        assignedTo: taskData.assignedTo || '',
        assignedEmail: taskData.assignedEmail || '',
        assignedPhone: taskData.assignedPhone || '',
        relatedOrganization: taskData.relatedOrganization || '',
        estimatedTimeHours: taskData.estimatedTimeHours || 1,
        createdDate: taskData.createdDate || getTodayFormatted(),
        isArchived: false,
        notes: taskData.notes || [],
        activityLogs: taskData.activityLogs || [
          {
            id: `act_${Date.now()}`,
            action: 'Created',
            description: 'Task created.',
            timestamp: new Date().toLocaleString()
          }
        ],
        followUpRequired: taskData.followUpRequired || false,
        contact: taskData.contact,
        placement: taskData.placement,
        innovation: taskData.innovation,
        recurrence: taskData.recurrence || 'NONE',
        googleCalendarEventId: taskData.googleCalendarEventId,
        googleCalendarLink: taskData.googleCalendarLink,
        googleTaskId: taskData.googleTaskId,
        googleSyncEmail: taskData.googleSyncEmail,
        personalSubTabId: taskData.personalSubTabId,
        relatedEvent: taskData.relatedEvent
      };

      try {
        await persistTaskAuto(newTask);
        setTasks(prev => {
          const filtered = prev.filter(t => t.id !== newTask.id);
          return [newTask, ...filtered];
        });
        setToastNotification({
          type: 'success',
          message: `Task "${newTask.title}" (${newTask.id}) automatically added to database!`
        });
        setTimeout(() => setToastNotification(null), 4000);
      } catch (err: any) {
        console.error('Error saving new task to database:', err);
        setToastNotification({
          type: 'error',
          message: `Failed to save new task to database: ${err.message || 'Unknown error'}`
        });
      }

      if (taskData.googleSyncEmail || taskData.googleCalendarEventId || taskData.googleTaskId) {
        setToastNotification({
          type: 'success',
          message: `Task "${newTask.title}" fixed automatically to Google Calendar & Google Tasks for ${newTask.googleSyncEmail || 'dhananjeiyan.backup@gmail.com'}`
        });
        setTimeout(() => setToastNotification(null), 6000);
      }
    }

    setIsFormModalOpen(false);
    setEditingTask(null);
  };

  const handleDeleteTask = async (taskId: string) => {
    setTasks(prev => prev.filter(t => t.id !== taskId));
    if (selectedTask?.id === taskId) {
      setSelectedTask(null);
      setIsDetailModalOpen(false);
    }
    try {
      await deleteTaskAuto(taskId);
      setToastNotification({
        type: 'info',
        message: `Task ${taskId} removed from database.`
      });
      setTimeout(() => setToastNotification(null), 3000);
    } catch (err: any) {
      console.error('Error deleting task from database:', err);
    }
  };

  const handleDuplicateTask = async (task: Task) => {
    let newId = generateTaskId(tasks);
    while (tasks.some(t => t.id === newId)) {
      newId = generateTaskId([...tasks, { id: newId } as Task]);
    }

    const duplicated: Task = {
      ...task,
      id: newId,
      title: `${task.title} (Copy)`,
      createdDate: getTodayFormatted(),
      status: 'NEW',
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Duplicated',
          description: `Duplicated from ${task.id}.`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    setTasks(prev => [duplicated, ...prev]);
    try {
      await persistTaskAuto(duplicated);
      setToastNotification({
        type: 'success',
        message: `Task duplicated as ${duplicated.id} and automatically saved to database.`
      });
      setTimeout(() => setToastNotification(null), 3000);
    } catch (err: any) {
      console.error('Error saving duplicated task to database:', err);
    }
  };

  const handleUpdateStatus = async (taskId: string, newStatus: TaskStatus) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    // Enforce Brain Campus Event Workflow dependencies before allowing COMPLETED from Task Manager
    const eventRef = extractEventWorkflowRef(existing.relatedEvent);
    if (eventRef && newStatus === 'COMPLETED') {
      const parentEvent = brainCampusEventsRef.current.find((e) => e.id === eventRef.eventId);
      if (parentEvent) {
        const gate = canCompleteStage(parentEvent, eventRef.stageNumber);
        if (!gate.allowed) {
          setToastNotification({
            type: 'error',
            message: gate.reason || 'Complete previous approval stage first.'
          });
          setTimeout(() => setToastNotification(null), 5000);
          return;
        }
      }
    }

    const updated: Task = {
      ...existing,
      status: newStatus,
      completionDate: newStatus === 'COMPLETED' ? getTodayFormatted() : undefined,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Status Change',
          description: `Status updated from ${existing.status} to ${newStatus}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error updating task status in database:', err);
    }

    // Bidirectional sync with parent Brain Campus Event Workflow
    if (eventRef) {
      const parentEvent = brainCampusEventsRef.current.find((e) => e.id === eventRef.eventId);
      if (parentEvent) {
        const nextWorkflowStatus = mapTaskStatusToWorkflowStatus(newStatus, eventRef.stageNumber);
        const nowIso = new Date().toISOString();
        const nextEvent: BrainCampusEvent = {
          ...parentEvent,
          stages: parentEvent.stages.map((s) =>
            s.stageNumber === eventRef.stageNumber
              ? {
                  ...s,
                  status: nextWorkflowStatus,
                  startedAtIso: s.startedAtIso || (nextWorkflowStatus !== 'NOT_STARTED' ? nowIso : undefined),
                  completedAtIso: nextWorkflowStatus === 'COMPLETED' ? nowIso : undefined,
                  updatedAtIso: nowIso
                }
              : s
          ),
          history: appendEventHistory(
            parentEvent.history,
            makeHistoryEntry(
              'TASK_SYNCED',
              `Stage ${eventRef.stageNumber} synced to "${EVENT_STATUS_META[nextWorkflowStatus].label}" from Task Manager.`,
              { stageNumber: eventRef.stageNumber }
            )
          ),
          updatedAtIso: nowIso
        };
        brainCampusEventsRef.current = brainCampusEventsRef.current.map((e) =>
          e.id === nextEvent.id ? nextEvent : e
        );
        setBrainCampusEvents(brainCampusEventsRef.current);
        if (authUserRef.current) {
          void saveBrainCampusEventToDb(authUserRef.current.uid, nextEvent).catch(() => {});
        }
        const linkedRem = remindersRef.current.find((r) => r.id === `REM_BCE_${eventRef.eventId}_S${eventRef.stageNumber}`);
        if (linkedRem) {
          const syncedRem = {
            ...linkedRem,
            isCompleted: nextWorkflowStatus === 'COMPLETED',
            updatedAt: nowIso
          };
          remindersRef.current = remindersRef.current.map((r) => (r.id === syncedRem.id ? syncedRem : r));
          setReminders((prev) => prev.map((r) => (r.id === syncedRem.id ? syncedRem : r)));
          void persistReminderAuto(syncedRem).catch(() => {});
        }
      }
    }

    // Bidirectional completion sync if this task is linked to a Reminder
    const linkedReminderId = extractLinkedReminderId(existing.relatedEvent);
    if (linkedReminderId) {
      const linkedReminder = remindersRef.current.find((r) => r.id === linkedReminderId);
      const shouldBeCompleted = newStatus === 'COMPLETED';
      if (linkedReminder && Boolean(linkedReminder.isCompleted) !== shouldBeCompleted) {
        const syncedReminder: ReminderItem = {
          ...linkedReminder,
          isCompleted: shouldBeCompleted,
          updatedAt: new Date().toISOString()
        };
        remindersRef.current = remindersRef.current.map((r) =>
          r.id === syncedReminder.id ? syncedReminder : r
        );
        setReminders((prev) =>
          prev.map((r) => (r.id === syncedReminder.id ? syncedReminder : r))
        );
        void persistReminderAuto(syncedReminder).catch((err) =>
          console.error('Error syncing linked reminder completion:', err)
        );
      }
    }
  };

  const getTomorrowDateStr = (): string => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handleSnoozeTaskTomorrow = async (task: Task) => {
    const tomorrow = getTomorrowDateStr();
    const updated: Task = {
      ...task,
      dueDate: tomorrow,
      status: task.status === 'OVERDUE' ? 'PENDING' : task.status,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Rescheduled',
          description: `Moved due date to ${tomorrow}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(task.activityLogs || [])
      ]
    };
    setTasks(prev => prev.map(t => t.id === task.id ? updated : t));
    if (selectedTask?.id === task.id) setSelectedTask(updated);
    showToast(`Moved "${task.title}" to tomorrow (${tomorrow}).`, 'info');
    try {
      await persistTaskAuto(updated);
    } catch {}
  };

  const handleSnoozeReminderTomorrow = async (reminder: ReminderItem) => {
    const tomorrow = getTomorrowDateStr();
    const updated: ReminderItem = {
      ...reminder,
      date: tomorrow,
      updatedAt: new Date().toISOString()
    };
    setReminders(prev => prev.map(r => r.id === reminder.id ? updated : r));
    showToast(`Snoozed "${reminder.title}" to tomorrow (${tomorrow}).`, 'info');
    try {
      await persistReminderAuto(updated);
    } catch {}
  };

  const handleUpdateCategory = async (taskId: string, newCategory: MainCategory) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing || existing.category === newCategory) return;

    const oldLabel = getCategoryLabel(existing.category, customCategoriesRef.current);
    const newLabel = getCategoryLabel(newCategory, customCategoriesRef.current);

    const updated: Task = {
      ...existing,
      category: newCategory,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Updated',
          description: `Category updated from ${oldLabel} to ${newLabel}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
      showToast(`Category updated to "${newLabel}" and saved to database.`, 'success');
    } catch (err: any) {
      console.error('Error updating task category in database:', err);
      showToast('Category updated locally — will retry database sync automatically.', 'info');
    }
  };

  const handleAddNote = async (taskId: string, note: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedNotes = [...(existing.notes || []), `${new Date().toLocaleDateString()}: ${note}`];
    const updated: Task = {
      ...existing,
      notes: updatedNotes,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Note Added',
          description: `Added note: "${note.substring(0, 30)}..."`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving note in database:', err);
    }
  };

  const handleAddFollowUpLog = async (taskId: string, logNote: string, nextDate?: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedContact = existing.contact ? {
      ...existing.contact,
      lastContactedDate: getTodayFormatted(),
      nextFollowUpDate: nextDate || existing.contact.nextFollowUpDate,
      notes: `${existing.contact.notes ? existing.contact.notes + ' | ' : ''}${getTodayFormatted()}: ${logNote}`
    } : undefined;

    const updated: Task = {
      ...existing,
      contact: updatedContact,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Follow-up Logged',
          description: `Follow-up contact logged. Next date set to ${nextDate || 'N/A'}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving follow-up in database:', err);
    }
  };

  const handleAddAttachment = async (taskId: string, attachment: Attachment) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const currentAttachments = existing.attachments || [];
    const updated: Task = {
      ...existing,
      attachments: [...currentAttachments, attachment],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Updated',
          description: `Attached project document "${attachment.name}" (${attachment.size}).`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving attachment in database:', err);
    }
  };

  const handleDeleteAttachment = async (taskId: string, attachmentId: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const currentAttachments = existing.attachments || [];
    const removedAtt = currentAttachments.find(a => a.id === attachmentId);
    const updated: Task = {
      ...existing,
      attachments: currentAttachments.filter(a => a.id !== attachmentId),
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Updated',
          description: `Removed document attachment "${removedAtt?.name || attachmentId}".`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error deleting attachment in database:', err);
    }
  };

  const handleAddAllToDatabase = async () => {
    try {
      setIsLoadingDb(true);
      const taskCount = tasks.length > 0 ? await batchSaveTasksToDb(tasks) : 0;
      const meetingCount = meetings.length > 0 ? await batchSaveMeetingsToDb(meetings) : 0;
      const reminderCount = reminders.length > 0 ? await batchSaveRemindersToDb(reminders) : 0;
      await saveMomTemplateToDb(momTemplate);
      await saveAppPrefsToDb({
        isDarkMode,
        activeTimer,
        assigneeDirectory,
        customCategories,
        personalSubTabs,
        whatsappBirthdayConfig
      });

      if (isMysqlConnectedRef.current) {
        await syncAllToMysqlApi({
          tasks,
          meetings,
          momTemplate,
          appPrefs: { isDarkMode, activeTimer, assigneeDirectory, customCategories }
        }).catch(err => console.warn('AWS MySQL full sync failed:', err));
      }

      setToastNotification({
        type: 'success',
        message: `Synchronized all data (${taskCount} task(s), ${meetingCount} meeting(s), ${reminderCount} reminder(s), templates & preferences) to database!`
      });
      setTimeout(() => setToastNotification(null), 5000);
    } catch (err: any) {
      console.error('Error syncing workspace data to database:', err);
      setToastNotification({
        type: 'error',
        message: `Error syncing to database: ${err?.message || 'Check database connection'}`
      });
      setTimeout(() => setToastNotification(null), 5000);
    } finally {
      setIsLoadingDb(false);
    }
  };

  const handleClearAllData = async () => {
    try {
      setIsLoadingDb(true);
      await clearAllTasksAuto(tasks);
      setTasks([]);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      setToastNotification({
        type: 'info',
        message: 'All tasks have been cleared from database. Ready for fresh entries.'
      });
      setTimeout(() => setToastNotification(null), 4000);
    } catch (err: any) {
      console.error('Error clearing tasks from database:', err);
      setTasks([]);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    } finally {
      setIsLoadingDb(false);
    }
  };

  const handleImportTasks = async (importedTasks: Task[]) => {
    const freshImported = importedTasks.filter(t => !isLegacyDummyTask(t));
    setTasks(prev => [...freshImported, ...prev]);
    await batchPersistTasksAuto(freshImported);
    setToastNotification({
      type: 'success',
      message: `Imported ${freshImported.length} tasks and automatically saved to database!`
    });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleImportFullBackup = async (backup: {
    tasks?: Task[];
    meetings?: MeetingNote[];
    momTemplate?: MomTemplateConfig;
  }) => {
    const importedTasks = Array.isArray(backup.tasks)
      ? backup.tasks.filter(t => !isLegacyDummyTask(t))
      : [];
    const importedMeetings = Array.isArray(backup.meetings) ? backup.meetings : [];

    if (importedTasks.length > 0) {
      setTasks(prev => {
        const existingIds = new Set(importedTasks.map(t => t.id));
        return [...importedTasks, ...prev.filter(t => !existingIds.has(t.id))];
      });
      await batchPersistTasksAuto(importedTasks);
    }

    if (importedMeetings.length > 0) {
      setMeetings(prev => {
        const existingIds = new Set(importedMeetings.map(m => m.id));
        return [...importedMeetings, ...prev.filter(m => !existingIds.has(m.id))];
      });
      await batchSaveMeetingsToDb(importedMeetings);
      if (isMysqlConnectedRef.current) {
        for (const m of importedMeetings) {
          await saveMeetingToMysqlApi(m).catch(() => {});
        }
      }
    }

    if (backup.momTemplate) {
      await handleSaveMomTemplate(backup.momTemplate, { silent: true });
    }

    showToast(
      `Restored ${importedTasks.length} task(s), ${importedMeetings.length} meeting(s), and templates directly to database!`,
      'success'
    );
  };

  const handleQuickAdd = (categoryPreset?: string, dueDatePreset?: string, personalSubTabId?: string) => {
    setEditingTask(null);
    setFormCategoryPreset(categoryPreset as MainCategory);
    setFormDueDatePreset(dueDatePreset);
    setFormPersonalSubTabPreset(personalSubTabId);
    setIsFormModalOpen(true);
  };

  const handleSelectTask = (task: Task) => {
    setSelectedTask(task);
    setIsDetailModalOpen(true);
  };

  const handleSelectTaskById = (taskId: string) => {
    if (taskId.startsWith('REMINDER:')) {
      setCurrentView('REMINDERS');
      return;
    }
    const t = tasks.find(x => x.id === taskId);
    if (t) {
      handleSelectTask(t);
    }
  };

  // =========================================================================
  // Daily Working Time Tracking Handlers (Auto-Saved to Firestore & MySQL)
  // =========================================================================
  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastNotification({ message, type });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleToggleDarkMode = () => {
    const nextDark = !isDarkMode;
    setIsDarkMode(nextDark);
    void persistAppPrefsAuto({
      isDarkMode: nextDark,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current
    });
  };

  const handleStartTimer = async (taskId: string) => {
    const targetTask = tasks.find(t => t.id === taskId);
    if (!targetTask) return;

    const now = new Date();
    const startTimeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const nextTimer: ActiveTimerState = {
      taskId,
      startedAtIso: now.toISOString(),
      startTimeHHMM
    };
    setActiveTimer(nextTimer);
    void persistAppPrefsAuto({
      isDarkMode,
      activeTimer: nextTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current
    });

    // Automatically move NEW/PENDING task to IN_PROGRESS when work begins
    if (targetTask.status === 'NEW' || targetTask.status === 'PENDING') {
      await handleUpdateStatus(taskId, 'IN_PROGRESS');
    }
    showToast(`Started Daily Working timer for "${targetTask.title}"`, 'info');
  };

  const handleStopTimer = async (
    outcome: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING',
    remarks: string
  ) => {
    if (!activeTimer) return;
    const now = new Date();
    const endTimeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const elapsedMins = Math.max(
      1,
      Math.round((now.getTime() - new Date(activeTimer.startedAtIso).getTime()) / 60000)
    );
    const timerTaskId = activeTimer.taskId;
    const startHHMM = activeTimer.startTimeHHMM;
    setActiveTimer(null);
    void persistAppPrefsAuto({
      isDarkMode,
      activeTimer: null,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current
    });

    await handleAddWorkSession(
      { taskId: timerTaskId },
      {
        date: getTodayFormatted(),
        startTime: startHHMM,
        endTime: endTimeHHMM,
        durationMinutes: elapsedMins,
        outcome,
        remarks
      }
    );
  };

  const handleCancelTimer = () => {
    setActiveTimer(null);
    void persistAppPrefsAuto({
      isDarkMode,
      activeTimer: null,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current
    });
    showToast('Active timer discarded.', 'info');
  };

  const handleAddWorkSession = async (
    target: { taskId?: string; newTaskTitle?: string; category?: MainCategory },
    sessionInput: Omit<WorkSession, 'id' | 'createdAt'>
  ) => {
    const newSession: WorkSession = {
      ...sessionInput,
      id: `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString()
    };

    const nextStatus: TaskStatus =
      sessionInput.outcome === 'COMPLETED'
        ? 'COMPLETED'
        : sessionInput.outcome === 'PENDING'
        ? 'PENDING'
        : 'IN_PROGRESS';

    if (target.newTaskTitle) {
      let newId = generateTaskId(tasks);
      while (tasks.some(t => t.id === newId)) {
        newId = generateTaskId([...tasks, { id: newId } as Task]);
      }
      const totalHours = Number((newSession.durationMinutes / 60).toFixed(2));
      const createdTask: Task = {
        id: newId,
        title: target.newTaskTitle,
        description: sessionInput.remarks || '',
        category: target.category || 'DEPARTMENT_WORK',
        subcategory: 'General',
        priority: 'MEDIUM',
        status: nextStatus,
        createdDate: getTodayFormatted(),
        dueDate: sessionInput.date || getTodayFormatted(),
        completionDate: nextStatus === 'COMPLETED' ? sessionInput.date : undefined,
        actualTimeHours: totalHours,
        workSessions: [newSession],
        notes: sessionInput.remarks ? [`${sessionInput.date}: ${sessionInput.remarks}`] : [],
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Work Session Logged',
            description: `Logged ${formatMinutesToReadable(newSession.durationMinutes)} (${newSession.startTime}–${newSession.endTime})${newSession.remarks ? ` — ${newSession.remarks}` : ''}`,
            timestamp: new Date().toLocaleString()
          }
        ],
        recurrence: 'NONE',
        isArchived: false
      };

      setTasks(prev => [createdTask, ...prev]);
      try {
        await persistTaskAuto(createdTask);
        showToast(
          `Created "${createdTask.title}" & saved ${formatMinutesToReadable(newSession.durationMinutes)} work session to database!`,
          'success'
        );
      } catch (err: any) {
        console.error('Error saving new task + work session:', err);
        showToast(`Failed to save work session: ${err?.message || 'Database error'}`, 'error');
      }
      return;
    }

    if (!target.taskId) return;
    const existing = tasks.find(t => t.id === target.taskId);
    if (!existing) return;

    const updatedSessions = [newSession, ...(existing.workSessions || [])];
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      status: nextStatus,
      completionDate: nextStatus === 'COMPLETED' ? sessionInput.date : existing.completionDate,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Work Session Logged',
          description: `Logged ${formatMinutesToReadable(newSession.durationMinutes)} (${newSession.startTime}–${newSession.endTime}) · ${newSession.outcome}${newSession.remarks ? ` — ${newSession.remarks}` : ''}`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => (t.id === updatedTask.id ? updatedTask : t)));
    if (selectedTask?.id === updatedTask.id) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast(
        `Saved ${formatMinutesToReadable(newSession.durationMinutes)} work session for "${updatedTask.title}" to database!`,
        'success'
      );
    } catch (err: any) {
      console.error('Error saving work session:', err);
      showToast(`Failed to save work session: ${err?.message || 'Database error'}`, 'error');
    }
  };

  const handleUpdateWorkSession = async (
    taskId: string,
    sessionId: string,
    updates: Partial<WorkSession>
  ) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedSessions = (existing.workSessions || []).map(s =>
      s.id === sessionId ? { ...s, ...updates } : s
    );
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions
    };

    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));
    if (selectedTask?.id === taskId) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast('Work session updated and saved to database.', 'success');
    } catch (err: any) {
      console.error('Error updating work session:', err);
      showToast('Failed to update work session in database.', 'error');
    }
  };

  const handleDeleteWorkSession = async (taskId: string, sessionId: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedSessions = (existing.workSessions || []).filter(s => s.id !== sessionId);
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions
    };

    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));
    if (selectedTask?.id === taskId) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast('Work session removed from database.', 'info');
    } catch (err: any) {
      console.error('Error deleting work session:', err);
    }
  };

  // =========================================================================
  // Meeting Notes (MoM), Template Settings & Point -> Task / Follow-up Handlers
  // =========================================================================
  const handleSaveMeeting = async (meeting: MeetingNote, options?: { silent?: boolean }) => {
    setMeetings(prev => {
      const exists = prev.some(m => m.id === meeting.id);
      const next = exists
        ? prev.map(m => (m.id === meeting.id ? meeting : m))
        : [meeting, ...prev];
      return next.sort((a, b) =>
        `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)
      );
    });
    try {
      await persistMeetingAuto(meeting);
      if (!options?.silent) {
        showToast(`Meeting "${meeting.title}" (${meeting.refNumber}) saved automatically to database!`, 'success');
      }
    } catch (err: any) {
      console.error('Error saving meeting note to database:', err);
      if (!options?.silent) {
        showToast(`Saved locally — will retry database sync automatically.`, 'info');
      }
    }
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    setMeetings(prev => prev.filter(m => m.id !== meetingId));
    try {
      await deleteMeetingAuto(meetingId);
      showToast('Meeting note deleted from database.', 'info');
    } catch (err: any) {
      console.error('Error deleting meeting note:', err);
      showToast('Failed to delete meeting note from database.', 'error');
    }
  };

  const handleSaveMomTemplate = async (
    config: MomTemplateConfig,
    options?: { silent?: boolean }
  ) => {
    const merged: MomTemplateConfig = {
      ...DEFAULT_MOM_TEMPLATE,
      ...config,
      updatedAt: new Date().toISOString()
    };
    setMomTemplate(merged);
    try {
      localStorage.setItem(MOM_TEMPLATE_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
    try {
      await persistMomTemplateAuto(merged);
      if (!options?.silent) {
        showToast('MoM format template & header files saved automatically to database!', 'success');
      }
    } catch (err: any) {
      console.error('Error saving MoM template to database:', err);
      if (!options?.silent) {
        showToast(`Saved locally — will retry database sync automatically.`, 'info');
      }
    }
  };

  const allocateUniqueTaskId = (): string => {
    const currentList = tasksRef.current;
    let newId = generateTaskId(currentList);
    while (currentList.some(t => t.id === newId)) {
      newId = generateTaskId([...currentList, { id: newId } as Task]);
    }
    return newId;
  };

  const handleConvertPointToTask = async (
    meeting: MeetingNote,
    point: MeetingPoint
  ): Promise<string | undefined> => {
    if (point.addedToTaskId) return point.addedToTaskId;

    const newId = allocateUniqueTaskId();
    const newTask: Task = {
      id: newId,
      title: point.text,
      description: `Action item from Meeting: ${meeting.title} (${meeting.refNumber || meeting.id})${meeting.date ? ` on ${meeting.date}` : ''}.${point.remarks ? `\nRemarks: ${point.remarks}` : ''}`,
      category: 'DEPARTMENT_WORK',
      subcategory: 'Department Meetings',
      priority: point.priority || 'MEDIUM',
      status: 'NEW',
      createdDate: getTodayFormatted(),
      dueDate: point.dueDate || meeting.date || getTodayFormatted(),
      assignedTo: point.owner || meeting.chairperson || '',
      relatedOrganization: meeting.department || meeting.venue || '',
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: 'NONE',
      notes: [
        `Origin: MoM ${meeting.refNumber || meeting.id} — ${meeting.title}`,
        ...(point.remarks ? [`Remarks: ${point.remarks}`] : [])
      ],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Created',
          description: `Converted from meeting note "${meeting.title}" (${meeting.refNumber || meeting.id}).`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newTask, ...tasksRef.current];
    setTasks(prev => [newTask, ...prev.filter(t => t.id !== newTask.id)]);

    const updatedMeeting: MeetingNote = {
      ...meeting,
      updatedAt: new Date().toISOString(),
      points: (meeting.points || []).map(p =>
        p.id === point.id ? { ...p, addedToTaskId: newTask.id } : p
      )
    };
    setMeetings(prev => {
      const exists = prev.some(m => m.id === updatedMeeting.id);
      return exists
        ? prev.map(m => (m.id === updatedMeeting.id ? updatedMeeting : m))
        : [updatedMeeting, ...prev];
    });

    try {
      await persistTaskAuto(newTask);
      await persistMeetingAuto(updatedMeeting);
      showToast(`Added "${newTask.title}" to Tasks (${newTask.id}) and saved to database!`, 'success');
      return newTask.id;
    } catch (err: any) {
      console.error('Error converting meeting point to task:', err);
      showToast(`Failed to save task: ${err?.message || 'Database error'}`, 'error');
      return undefined;
    }
  };

  const handleConvertPointToFollowUp = async (
    meeting: MeetingNote,
    point: MeetingPoint
  ): Promise<string | undefined> => {
    if (point.addedToFollowUpId) return point.addedToFollowUpId;

    const newId = allocateUniqueTaskId();
    const followUpDate = point.dueDate || meeting.date || getTodayFormatted();
    const newFollowUp: Task = {
      id: newId,
      title: point.text,
      description: `Follow-up from Meeting: ${meeting.title} (${meeting.refNumber || meeting.id})${meeting.date ? ` on ${meeting.date}` : ''}.${point.remarks ? `\nRemarks: ${point.remarks}` : ''}`,
      category: 'FOLLOW_UPS',
      subcategory: 'Faculty Follow-up',
      priority: point.priority || 'HIGH',
      status: 'PENDING',
      createdDate: getTodayFormatted(),
      dueDate: followUpDate,
      assignedTo: point.owner || meeting.chairperson || '',
      relatedOrganization: meeting.department || meeting.venue || '',
      followUpRequired: true,
      followUpDate,
      contact: {
        personName: point.owner || meeting.chairperson || 'Meeting Participant',
        departmentOrOrg: meeting.department || meeting.venue || meeting.title,
        contactType: 'In-Person',
        lastContactedDate: meeting.date || getTodayFormatted(),
        nextFollowUpDate: followUpDate,
        notes: point.remarks || `Follow-up logged from MoM ${meeting.refNumber || meeting.id}: ${point.text}`,
        status: 'Pending'
      },
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: 'NONE',
      notes: [
        `Origin: MoM ${meeting.refNumber || meeting.id} — ${meeting.title}`,
        ...(point.remarks ? [`Remarks: ${point.remarks}`] : [])
      ],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Follow-up Logged',
          description: `Converted from meeting note "${meeting.title}" (${meeting.refNumber || meeting.id}).`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newFollowUp, ...tasksRef.current];
    setTasks(prev => [newFollowUp, ...prev.filter(t => t.id !== newFollowUp.id)]);

    const updatedMeeting: MeetingNote = {
      ...meeting,
      updatedAt: new Date().toISOString(),
      points: (meeting.points || []).map(p =>
        p.id === point.id ? { ...p, addedToFollowUpId: newFollowUp.id } : p
      )
    };
    setMeetings(prev => {
      const exists = prev.some(m => m.id === updatedMeeting.id);
      return exists
        ? prev.map(m => (m.id === updatedMeeting.id ? updatedMeeting : m))
        : [updatedMeeting, ...prev];
    });

    try {
      await persistTaskAuto(newFollowUp);
      await persistMeetingAuto(updatedMeeting);
      showToast(`Added "${newFollowUp.title}" to Follow-ups (${newFollowUp.id}) and saved to database!`, 'success');
      return newFollowUp.id;
    } catch (err: any) {
      console.error('Error converting meeting point to follow-up:', err);
      showToast(`Failed to save follow-up: ${err?.message || 'Database error'}`, 'error');
      return undefined;
    }
  };

  // Staff Master / Assignee Directory handlers (auto-saved to Firestore + AWS MySQL)
  const handleAddAssigneeContact = async (
    contactInput: Omit<AssigneeContact, 'id'>
  ): Promise<AssigneeContact> => {
    const cleanEmail = (contactInput.email || '').trim().toLowerCase();
    const cleanPhone = (contactInput.phone || '').trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '').slice(-10);
    const cleanName =
      (contactInput.name || '').trim() ||
      (cleanEmail ? cleanEmail.split('@')[0] : '') ||
      cleanPhone ||
      'Staff Member';
    const cleanDepartment = contactInput.department?.trim() || undefined;
    const cleanDesignation = contactInput.designation?.trim() || undefined;
    const cleanNotes = contactInput.notes?.trim() || undefined;

    const existing = assigneeDirectoryRef.current.find(c => {
      if (cleanEmail && c.email && c.email.trim().toLowerCase() === cleanEmail) return true;
      const existingDigits = (c.phone || '').replace(/\D/g, '').slice(-10);
      if (phoneDigits.length >= 10 && existingDigits === phoneDigits) return true;
      return false;
    });

    if (existing) {
      const merged: AssigneeContact = {
        ...existing,
        name: cleanName || existing.name,
        email: cleanEmail || existing.email || '',
        phone: cleanPhone || existing.phone,
        department: cleanDepartment ?? existing.department,
        designation: cleanDesignation ?? existing.designation,
        whatsappEnabled:
          contactInput.whatsappEnabled !== undefined
            ? contactInput.whatsappEnabled
            : existing.whatsappEnabled !== false,
        notes: cleanNotes ?? existing.notes
      };
      const nextList = assigneeDirectoryRef.current
        .map(c => (c.id === existing.id ? merged : c))
        .sort((a, b) => a.name.localeCompare(b.name));
      assigneeDirectoryRef.current = nextList;
      setAssigneeDirectory(nextList);
      await persistAppPrefsAuto({
        isDarkMode,
        activeTimer,
        assigneeDirectory: nextList,
        customCategories: customCategoriesRef.current,
        whatsappBirthdayConfig: whatsappBirthdayConfigRef.current
      });
      showToast(`Updated "${merged.name}" in Staff Master.`, 'success');
      return merged;
    }

    const created: AssigneeContact = {
      id: `asgn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone || undefined,
      department: cleanDepartment,
      designation: cleanDesignation,
      whatsappEnabled: contactInput.whatsappEnabled !== false,
      notes: cleanNotes
    };
    const nextList = [...assigneeDirectoryRef.current, created].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    assigneeDirectoryRef.current = nextList;
    setAssigneeDirectory(nextList);
    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: nextList,
      customCategories: customCategoriesRef.current,
      whatsappBirthdayConfig: whatsappBirthdayConfigRef.current
    });
    const detail = created.phone || created.email;
    showToast(
      `Saved "${created.name}"${detail ? ` (${detail})` : ''} to Staff Master!`,
      'success'
    );
    return created;
  };

  const handleUpdateAssigneeContact = async (
    updated: AssigneeContact
  ): Promise<AssigneeContact> => {
    const cleanEmail = (updated.email || '').trim().toLowerCase();
    const cleanPhone = (updated.phone || '').trim();
    const normalized: AssigneeContact = {
      ...updated,
      name: (updated.name || '').trim() || cleanEmail.split('@')[0] || cleanPhone || 'Staff Member',
      email: cleanEmail,
      phone: cleanPhone || undefined,
      department: updated.department?.trim() || undefined,
      designation: updated.designation?.trim() || undefined,
      whatsappEnabled: updated.whatsappEnabled !== false,
      notes: updated.notes?.trim() || undefined
    };
    const nextList = assigneeDirectoryRef.current
      .map(c => (c.id === normalized.id ? normalized : c))
      .sort((a, b) => a.name.localeCompare(b.name));
    assigneeDirectoryRef.current = nextList;
    setAssigneeDirectory(nextList);
    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: nextList,
      customCategories: customCategoriesRef.current,
      whatsappBirthdayConfig: whatsappBirthdayConfigRef.current
    });
    showToast(`Updated "${normalized.name}" in Staff Master.`, 'success');
    return normalized;
  };

  const handleRemoveAssigneeContact = async (contactId: string) => {
    const nextList = assigneeDirectoryRef.current.filter(c => c.id !== contactId);
    assigneeDirectoryRef.current = nextList;
    setAssigneeDirectory(nextList);
    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: nextList,
      customCategories: customCategoriesRef.current,
      whatsappBirthdayConfig: whatsappBirthdayConfigRef.current
    });
    showToast('Removed staff member from Staff Master.', 'info');
  };

  // Custom Category handlers (auto-saved to Firestore + AWS MySQL + localStorage)
  const handleAddCustomCategory = async (rawLabel: string): Promise<CustomCategoryItem> => {
    const cleanLabel = rawLabel.trim().slice(0, 60);
    const id = createCategorySlug(cleanLabel);

    const allExisting = getAllCategories(customCategoriesRef.current);
    const duplicate = allExisting.find(
      c => c.id === id || c.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) {
      showToast(`Category "${duplicate.label}" already exists.`, 'info');
      return { id: duplicate.id, label: duplicate.label };
    }

    const created: CustomCategoryItem = {
      id,
      label: cleanLabel || id.replace(/_/g, ' ')
    };
    const nextList = [...customCategoriesRef.current, created];
    customCategoriesRef.current = nextList;
    setCustomCategories(nextList);

    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: nextList
    });
    showToast(`Added category "${created.label}" and saved to database!`, 'success');
    return created;
  };

  // Personal Work Named Sub-Tabs handlers (auto-saved to Firestore + localStorage)
  const handleAddPersonalSubTab = async (
    rawName: string,
    rawDescription?: string
  ): Promise<PersonalSubTab> => {
    const cleanName = rawName.trim().slice(0, 80);
    const duplicate = personalSubTabsRef.current.find(
      (t) => t.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      showToast(`Sub-tab "${duplicate.name}" already exists.`, 'info');
      return duplicate;
    }

    const created: PersonalSubTab = {
      id: `subtab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName || 'Personal Tab',
      description: rawDescription?.trim().slice(0, 160) || undefined,
      createdAt: new Date().toISOString()
    };

    const nextList = [...personalSubTabsRef.current, created];
    personalSubTabsRef.current = nextList;
    setPersonalSubTabs(nextList);

    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current,
      personalSubTabs: nextList
    });
    showToast(`Created Personal sub-tab "${created.name}"!`, 'success');
    return created;
  };

  const handleRenamePersonalSubTab = async (
    subTabId: string,
    rawName: string,
    rawDescription?: string
  ) => {
    const cleanName = rawName.trim().slice(0, 80);
    if (!cleanName) return;
    const nextList = personalSubTabsRef.current.map((t) =>
      t.id === subTabId
        ? {
            ...t,
            name: cleanName,
            description: rawDescription?.trim().slice(0, 160) || undefined
          }
        : t
    );
    personalSubTabsRef.current = nextList;
    setPersonalSubTabs(nextList);

    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current,
      personalSubTabs: nextList
    });
    showToast(`Updated Personal sub-tab "${cleanName}".`, 'success');
  };

  const handleDeletePersonalSubTab = async (subTabId: string) => {
    const target = personalSubTabsRef.current.find((t) => t.id === subTabId);
    const nextList = personalSubTabsRef.current.filter((t) => t.id !== subTabId);
    personalSubTabsRef.current = nextList;
    setPersonalSubTabs(nextList);

    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current,
      personalSubTabs: nextList
    });

    // Keep tasks and reminders safe by unassigning the removed sub-tab ID
    const affectedTasks = tasksRef.current.filter((t) => t.personalSubTabId === subTabId);
    if (affectedTasks.length > 0) {
      const updatedTasks = affectedTasks.map((t) => ({ ...t, personalSubTabId: undefined }));
      setTasks((prev) =>
        prev.map((t) => (t.personalSubTabId === subTabId ? { ...t, personalSubTabId: undefined } : t))
      );
      for (const t of updatedTasks) {
        void persistTaskAuto(t).catch(() => {});
      }
    }

    const affectedReminders = remindersRef.current.filter((r) => r.personalSubTabId === subTabId);
    if (affectedReminders.length > 0) {
      const updatedReminders = affectedReminders.map((r) => ({
        ...r,
        personalSubTabId: undefined,
        updatedAt: new Date().toISOString()
      }));
      setReminders((prev) =>
        prev.map((r) =>
          r.personalSubTabId === subTabId ? { ...r, personalSubTabId: undefined } : r
        )
      );
      for (const r of updatedReminders) {
        void persistReminderAuto(r).catch(() => {});
      }
    }

    showToast(
      `Deleted sub-tab "${target?.name || ''}". Any tasks and reminders inside remain safe under All Personal.`,
      'info'
    );
  };

  const handleAssignTaskPersonalSubTab = async (taskId: string, subTabId: string) => {
    const existing = tasksRef.current.find((t) => t.id === taskId);
    if (!existing) return;
    const nextSubTabId = subTabId || undefined;
    if (existing.personalSubTabId === nextSubTabId) return;

    const updated: Task = {
      ...existing,
      personalSubTabId: nextSubTabId
    };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    if (selectedTask?.id === taskId) {
      setSelectedTask(updated);
    }
    try {
      await persistTaskAuto(updated);
      const subTabName = personalSubTabsRef.current.find((s) => s.id === nextSubTabId)?.name;
      showToast(
        subTabName
          ? `Moved task to "${subTabName}".`
          : 'Moved task to General Personal.',
        'success'
      );
    } catch (err) {
      console.error('Error assigning personal sub-tab to task:', err);
    }
  };

  const handleAssignReminderPersonalSubTab = async (reminder: ReminderItem, subTabId: string) => {
    const nextSubTabId = subTabId || undefined;
    if (reminder.personalSubTabId === nextSubTabId) return;

    const updated: ReminderItem = {
      ...reminder,
      personalSubTabId: nextSubTabId,
      updatedAt: new Date().toISOString()
    };
    setReminders((prev) => prev.map((r) => (r.id === reminder.id ? updated : r)));
    try {
      await persistReminderAuto(updated);
      const subTabName = personalSubTabsRef.current.find((s) => s.id === nextSubTabId)?.name;
      showToast(
        subTabName
          ? `Moved reminder to "${subTabName}".`
          : 'Removed reminder from Personal sub-tab.',
        'success'
      );
    } catch (err) {
      console.error('Error assigning personal sub-tab to reminder:', err);
    }
  };

  // Assign a Meeting Note point directly to another person's Google Calendar & persist all links to DB
  const handleCalendarAssignedFromMeeting = async (
    meeting: MeetingNote,
    point: MeetingPoint,
    info: {
      eventId?: string;
      htmlLink?: string;
      email: string;
      assigneeName?: string;
      dueDate: string;
      alsoCreateTask: boolean;
    }
  ): Promise<{ taskId?: string }> => {
    let linkedTaskId = point.addedToTaskId;

    if (linkedTaskId) {
      // Update existing linked task with Google Calendar invite details
      const existingTask = tasksRef.current.find(t => t.id === linkedTaskId);
      if (existingTask) {
        const updatedTask: Task = {
          ...existingTask,
          assignedTo: existingTask.assignedTo || info.assigneeName || info.email,
          dueDate: info.dueDate || existingTask.dueDate,
          googleCalendarEventId: info.eventId || existingTask.googleCalendarEventId,
          googleCalendarLink: info.htmlLink || existingTask.googleCalendarLink,
          googleSyncEmail: info.email,
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              action: 'Updated',
              description: `Assigned via Google Calendar invite to ${info.email}.`,
              timestamp: new Date().toLocaleString()
            },
            ...(existingTask.activityLogs || [])
          ]
        };
        tasksRef.current = tasksRef.current.map(t => (t.id === updatedTask.id ? updatedTask : t));
        setTasks(prev => prev.map(t => (t.id === updatedTask.id ? updatedTask : t)));
        await persistTaskAuto(updatedTask).catch(() => {});
      }
    } else if (info.alsoCreateTask) {
      const newId = allocateUniqueTaskId();
      const newTask: Task = {
        id: newId,
        title: point.text,
        description: `Assigned from Meeting: ${meeting.title} (${meeting.refNumber || meeting.id}) to ${info.assigneeName ? `${info.assigneeName} (${info.email})` : info.email}.${point.remarks ? `\nRemarks: ${point.remarks}` : ''}`,
        category: 'DEPARTMENT_WORK',
        subcategory: 'Department Meetings',
        priority: point.priority || 'MEDIUM',
        status: 'NEW',
        createdDate: getTodayFormatted(),
        dueDate: info.dueDate || point.dueDate || meeting.date || getTodayFormatted(),
        assignedTo: info.assigneeName ? `${info.assigneeName} (${info.email})` : info.email,
        relatedOrganization: meeting.department || meeting.venue || '',
        estimatedTimeHours: 1,
        isArchived: false,
        recurrence: 'NONE',
        googleCalendarEventId: info.eventId,
        googleCalendarLink: info.htmlLink,
        googleSyncEmail: info.email,
        notes: [
          `Origin: MoM ${meeting.refNumber || meeting.id} — ${meeting.title}`,
          `Google Calendar Invite Sent To: ${info.email}`,
          ...(point.remarks ? [`Remarks: ${point.remarks}`] : [])
        ],
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Created',
            description: `Assigned from MoM "${meeting.title}" to ${info.email}'s Google Calendar.`,
            timestamp: new Date().toLocaleString()
          }
        ]
      };
      linkedTaskId = newTask.id;
      tasksRef.current = [newTask, ...tasksRef.current];
      setTasks(prev => [newTask, ...prev.filter(t => t.id !== newTask.id)]);
      await persistTaskAuto(newTask).catch(() => {});
    }

    const updatedMeeting: MeetingNote = {
      ...meeting,
      updatedAt: new Date().toISOString(),
      points: (meeting.points || []).map(p =>
        p.id === point.id
          ? {
              ...p,
              owner: p.owner || info.assigneeName,
              ownerEmail: info.email,
              dueDate: info.dueDate || p.dueDate,
              calendarEventId: info.eventId,
              calendarEventLink: info.htmlLink,
              calendarAssignedEmail: info.email,
              addedToTaskId: linkedTaskId || p.addedToTaskId
            }
          : p
      )
    };

    setMeetings(prev => {
      const exists = prev.some(m => m.id === updatedMeeting.id);
      return exists
        ? prev.map(m => (m.id === updatedMeeting.id ? updatedMeeting : m))
        : [updatedMeeting, ...prev];
    });
    await persistMeetingAuto(updatedMeeting).catch(() => {});

    showToast(
      `Assigned "${point.text}" to ${info.email}'s Google Calendar and saved to database!`,
      'success'
    );
    return { taskId: linkedTaskId };
  };

  // =========================================================================
  // WhatsApp Birthday Auto-Wish Config & Delivery Log Handlers
  // =========================================================================
  const handleSaveWhatsAppConfig = async (nextConfig: WhatsAppBirthdayConfig) => {
    const normalized = normalizeWhatsAppConfig({
      ...nextConfig,
      updatedAt: new Date().toISOString()
    });
    whatsappBirthdayConfigRef.current = normalized;
    setWhatsappBirthdayConfig(normalized);

    await persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current,
      personalSubTabs: personalSubTabsRef.current,
      whatsappBirthdayConfig: normalized
    });

    if (authUserRef.current) {
      const status = await syncWhatsAppBirthdaySchedule(
        {
          ...normalized,
          timezone: normalized.timezone || habitSettingsRef.current.timezone || 'Asia/Kolkata'
        },
        remindersRef.current
      );
      if (status) {
        setWhatsappServerStatus(status);
      }
    }
  };

  const handleRecordWhatsAppWish = async (
    reminder: ReminderItem,
    provider: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK',
    message: string,
    status: 'SENT' | 'OPENED_WEB' | 'FAILED',
    error?: string
  ) => {
    const nowIso = new Date().toISOString();
    const currentYear = new Date().getFullYear();

    if (status === 'SENT' || status === 'OPENED_WEB') {
      const updatedReminder: ReminderItem = {
        ...reminder,
        lastWhatsappSentYear: currentYear,
        lastWhatsappSentAt: nowIso,
        updatedAt: nowIso
      };
      setReminders((prev) => prev.map((r) => (r.id === reminder.id ? updatedReminder : r)));
      void persistReminderAuto(updatedReminder).catch(() => {});
    }

    const logEntry: WhatsAppDeliveryLog = {
      id: `wa_log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reminderId: reminder.id,
      personName: reminder.personName || reminder.title,
      recipientNumber: getEffectiveWhatsAppNumber(reminder),
      year: currentYear,
      message: message.slice(0, 600),
      provider,
      status,
      error: error ? error.slice(0, 240) : undefined,
      sentAtIso: nowIso
    };

    const currentCfg = whatsappBirthdayConfigRef.current;
    const nextConfig: WhatsAppBirthdayConfig = {
      ...currentCfg,
      deliveryLogs: [logEntry, ...(currentCfg.deliveryLogs || [])].slice(0, 100),
      updatedAt: nowIso
    };
    whatsappBirthdayConfigRef.current = nextConfig;
    setWhatsappBirthdayConfig(nextConfig);
    void persistAppPrefsAuto({
      isDarkMode,
      activeTimer,
      assigneeDirectory: assigneeDirectoryRef.current,
      customCategories: customCategoriesRef.current,
      personalSubTabs: personalSubTabsRef.current,
      whatsappBirthdayConfig: nextConfig
    });
  };

  // =========================================================================
  // Birthday & General Reminders Handlers (Firebase + Google Calendar Sync)
  // =========================================================================
  const handleSyncReminderToGoogleCalendar = async (
    reminder: ReminderItem,
    googleToken?: string
  ): Promise<boolean> => {
    const token = googleToken || getCachedAccessToken();
    if (!token) {
      showToast('Please connect Google Calendar first to sync reminders.', 'error');
      return false;
    }

    try {
      const createdEvent = await syncReminderToGoogleCalendar(token, reminder);
      const syncedReminder: ReminderItem = {
        ...reminder,
        googleCalendarEventId: createdEvent.id || reminder.googleCalendarEventId,
        googleCalendarLink: createdEvent.htmlLink || reminder.googleCalendarLink,
        googleSyncedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      setReminders((prev) => {
        const exists = prev.some((r) => r.id === syncedReminder.id);
        return exists
          ? prev.map((r) => (r.id === syncedReminder.id ? syncedReminder : r))
          : [syncedReminder, ...prev];
      });

      await persistReminderAuto(syncedReminder).catch(() => {});
      showToast(
        reminder.type === 'BIRTHDAY'
          ? `Added ${reminder.personName || reminder.title}'s yearly birthday reminder to Google Calendar.`
          : reminder.type === 'SPECIAL_DAY'
          ? `Added Special Day "${reminder.title}" to Google Calendar.`
          : `Added "${reminder.title}" to Google Calendar.`,
        'success'
      );
      return true;
    } catch (err: any) {
      console.error('Error syncing reminder to Google Calendar:', err);
      showToast(
        `Google Calendar sync failed: ${err?.message || 'Please reconnect Google Calendar.'}`,
        'error'
      );
      return false;
    }
  };

  const handleSaveReminder = async (
    reminder: ReminderItem,
    options?: { syncToGoogleCalendar?: boolean; googleToken?: string }
  ) => {
    let finalReminder: ReminderItem = {
      ...reminder,
      updatedAt: new Date().toISOString()
    };

    setReminders((prev) => {
      const exists = prev.some((r) => r.id === finalReminder.id);
      return exists
        ? prev.map((r) => (r.id === finalReminder.id ? finalReminder : r))
        : [finalReminder, ...prev];
    });

    let syncedToCalendar = false;
    if (options?.syncToGoogleCalendar && options.googleToken) {
      try {
        const createdEvent = await syncReminderToGoogleCalendar(options.googleToken, finalReminder);
        finalReminder = {
          ...finalReminder,
          googleCalendarEventId: createdEvent.id || finalReminder.googleCalendarEventId,
          googleCalendarLink: createdEvent.htmlLink || finalReminder.googleCalendarLink,
          googleSyncedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        syncedToCalendar = true;
        setReminders((prev) =>
          prev.map((r) => (r.id === finalReminder.id ? finalReminder : r))
        );
      } catch (err: any) {
        console.error('Failed to sync reminder to Google Calendar on save:', err);
        showToast(
          `Saved reminder, but Google Calendar sync failed: ${err?.message || 'Try Add to Calendar again.'}`,
          'error'
        );
      }
    }

    try {
      await persistReminderAuto(finalReminder);
      if (syncedToCalendar) {
        showToast(
          finalReminder.type === 'BILL'
            ? `Saved bill "${finalReminder.title}" & added recurring event to Google Calendar!`
            : finalReminder.type === 'BIRTHDAY'
            ? `Saved ${finalReminder.personName || finalReminder.title}'s birthday & added yearly event to Google Calendar!`
            : finalReminder.type === 'SPECIAL_DAY'
            ? `Saved Special Day "${finalReminder.title}" & added to Google Calendar!`
            : `Saved "${finalReminder.title}" & added to Google Calendar!`,
          'success'
        );
      } else if (!options?.syncToGoogleCalendar) {
        showToast(
          finalReminder.type === 'BILL'
            ? `Saved recurring bill reminder "${finalReminder.title}".`
            : finalReminder.type === 'BIRTHDAY'
            ? `Saved ${finalReminder.personName || finalReminder.title}'s birthday reminder.`
            : finalReminder.type === 'SPECIAL_DAY'
            ? `Saved Special Day "${finalReminder.title}".`
            : `Saved reminder "${finalReminder.title}".`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Error saving reminder to database:', err);
      showToast('Saved locally — will retry database sync automatically.', 'info');
    }
  };

  const handleBulkImportReminders = async (
    items: ReminderItem[],
    options: BulkImportOptions
  ): Promise<BulkImportResult> => {
    if (items.length === 0) {
      return { savedCount: 0, syncedCount: 0, failedCalendarCount: 0 };
    }

    const nowIso = new Date().toISOString();
    const existingBySig = new Map<string, ReminderItem>();
    for (const r of remindersRef.current) {
      existingBySig.set(makeReminderDedupeSignature(r.date, r.endDate, r.title), r);
    }

    const dedupedBySig = new Map<string, ReminderItem>();
    for (const item of items) {
      const sig = makeReminderDedupeSignature(item.date, item.endDate, item.title);
      const existingMatch = existingBySig.get(sig);
      const mergedItem: ReminderItem = existingMatch
        ? {
            ...item,
            id: existingMatch.id,
            googleCalendarEventId: item.googleCalendarEventId || existingMatch.googleCalendarEventId,
            googleCalendarLink: item.googleCalendarLink || existingMatch.googleCalendarLink,
            googleSyncedAt: item.googleSyncedAt || existingMatch.googleSyncedAt,
            createdAt: existingMatch.createdAt || item.createdAt || nowIso,
            updatedAt: nowIso
          }
        : {
            ...item,
            createdAt: item.createdAt || nowIso,
            updatedAt: nowIso
          };
      dedupedBySig.set(sig, mergedItem);
    }

    const normalizedItems = Array.from(dedupedBySig.values());

    // Immediately show in UI
    setReminders((prev) => {
      const existingIds = new Set(normalizedItems.map((r) => r.id));
      return [...normalizedItems, ...prev.filter((r) => !existingIds.has(r.id))];
    });

    // Save batch to Firestore (or queue if offline)
    let savedToCloud = true;
    try {
      await batchPersistRemindersAuto(normalizedItems);
    } catch (err) {
      savedToCloud = false;
      console.error('Bulk reminder Firestore batch save error:', err);
    }

    let syncedCount = 0;
    let failedCalendarCount = 0;
    const syncedUpdates: ReminderItem[] = [];

    if (options.syncToGoogleCalendar && options.googleToken) {
      for (let i = 0; i < normalizedItems.length; i++) {
        const item = normalizedItems[i];
        try {
          const createdEvent = await syncReminderToGoogleCalendar(options.googleToken, item);
          const updatedItem: ReminderItem = {
            ...item,
            googleCalendarEventId: createdEvent.id || item.googleCalendarEventId,
            googleCalendarLink: createdEvent.htmlLink || item.googleCalendarLink,
            googleSyncedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          syncedUpdates.push(updatedItem);
          syncedCount += 1;
        } catch (err) {
          console.error(`Bulk Google Calendar sync failed for "${item.title}":`, err);
          failedCalendarCount += 1;
        }

        options.onProgress?.(i + 1, normalizedItems.length);

        // Gentle pacing to avoid Google Calendar API burst rate limits
        if (i < normalizedItems.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      }

      if (syncedUpdates.length > 0) {
        const updatedMap = new Map(syncedUpdates.map((u) => [u.id, u]));
        setReminders((prev) => prev.map((r) => updatedMap.get(r.id) || r));
        try {
          await batchPersistRemindersAuto(syncedUpdates);
        } catch (err) {
          console.error('Error persisting bulk Google Calendar links to Firestore:', err);
        }
      }
    }

    const totalCount = normalizedItems.length;
    if (options.syncToGoogleCalendar && options.googleToken) {
      if (failedCalendarCount === 0) {
        showToast(
          `Uploaded ${totalCount} ${totalCount === 1 ? 'date' : 'dates'} & added all ${syncedCount} to Google Calendar!`,
          'success'
        );
      } else if (syncedCount > 0) {
        showToast(
          `Saved ${totalCount} dates (${syncedCount} added to Google Calendar, ${failedCalendarCount} pending — use Sync to Calendar to retry).`,
          'info'
        );
      } else {
        showToast(
          `Saved ${totalCount} dates, but Google Calendar sync failed. Please reconnect Google Calendar and click Sync.`,
          'error'
        );
      }
    } else if (savedToCloud) {
      showToast(
        `Uploaded and saved ${totalCount} ${totalCount === 1 ? 'date' : 'dates'}!`,
        'success'
      );
    } else {
      showToast(
        `Saved ${totalCount} dates locally — will retry cloud sync automatically.`,
        'info'
      );
    }

    return {
      savedCount: totalCount,
      syncedCount,
      failedCalendarCount
    };
  };

  const handleDeleteReminder = async (reminderId: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== reminderId));
    try {
      await deleteReminderAuto(reminderId);
      showToast('Reminder deleted.', 'info');
    } catch (err: any) {
      console.error('Error deleting reminder:', err);
      showToast('Failed to delete reminder from database.', 'error');
    }
  };

  const handleToggleCompleteReminder = async (reminder: ReminderItem) => {
    const nextCompleted = !reminder.isCompleted;
    const updated: ReminderItem = {
      ...reminder,
      isCompleted: nextCompleted,
      updatedAt: new Date().toISOString()
    };
    remindersRef.current = remindersRef.current.map((r) => (r.id === updated.id ? updated : r));
    setReminders((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    try {
      await persistReminderAuto(updated);
    } catch (err) {
      console.error('Error toggling reminder completion:', err);
    }

    // Bidirectional completion sync if a Task or Follow-up is linked to this Reminder
    const linkedTask = findLinkedTaskForReminder(tasksRef.current, reminder.id);
    if (linkedTask && (linkedTask.status === 'COMPLETED') !== nextCompleted) {
      const nextStatus: TaskStatus = nextCompleted ? 'COMPLETED' : 'PENDING';
      const updatedTask: Task = {
        ...linkedTask,
        status: nextStatus,
        completionDate: nextCompleted ? getTodayFormatted() : undefined,
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Status Change',
            description: `Synced ${nextCompleted ? 'completed' : 'reopened'} from linked reminder.`,
            timestamp: new Date().toLocaleString()
          },
          ...(linkedTask.activityLogs || [])
        ]
      };
      tasksRef.current = tasksRef.current.map((t) =>
        t.id === updatedTask.id ? updatedTask : t
      );
      setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
      if (selectedTask?.id === updatedTask.id) {
        setSelectedTask(updatedTask);
      }
      void persistTaskAuto(updatedTask).catch((err) =>
        console.error('Error syncing linked task completion:', err)
      );
    }
  };

  const mapReminderRecurrenceToTask = (
    recurrence: ReminderItem['recurrence']
  ): Task['recurrence'] => {
    switch (recurrence) {
      case 'DAILY':
      case 'WEEKLY':
      case 'MONTHLY':
      case 'YEARLY':
        return recurrence;
      case 'BI_WEEKLY':
      case 'BI_MONTHLY':
      case 'QUARTERLY':
      case 'HALF_YEARLY':
        return 'CUSTOM';
      case 'NONE':
      default:
        return 'NONE';
    }
  };

  const handleConvertReminderToTask = async (
    reminder: ReminderItem
  ): Promise<Task | undefined> => {
    if (!isTaskEligibleReminder(reminder)) {
      showToast(
        'Birthdays, Special Days & Bills stay out of Tasks (WhatsApp & Calendar only).',
        'info'
      );
      return undefined;
    }

    const existing = findLinkedTaskForReminder(tasksRef.current, reminder.id);
    if (existing) {
      handleSelectTask(existing);
      return existing;
    }

    const newId = allocateUniqueTaskId();
    const dueDate = reminder.date || getTodayFormatted();
    const scheduleDesc =
      reminder.time && !reminder.allDay
        ? `Reminder scheduled at ${reminder.time}`
        : 'Created from Reminder';
    const newTask: Task = {
      id: newId,
      title: reminder.title,
      description: reminder.notes?.trim() || scheduleDesc,
      category: reminder.personalSubTabId ? 'PERSONAL_WORK' : 'DEPARTMENT_WORK',
      subcategory: 'General',
      priority: 'MEDIUM',
      status: reminder.isCompleted ? 'COMPLETED' : 'NEW',
      createdDate: getTodayFormatted(),
      dueDate,
      reminderDate: reminder.date || undefined,
      completionDate: reminder.isCompleted ? getTodayFormatted() : undefined,
      relatedEvent: getReminderLinkedTag(reminder.id),
      personalSubTabId: reminder.personalSubTabId,
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: mapReminderRecurrenceToTask(reminder.recurrence),
      notes: reminder.notes?.trim() ? [reminder.notes.trim()] : [],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Created',
          description: `Added to Tasks from reminder "${reminder.title}".`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newTask, ...tasksRef.current];
    setTasks((prev) => [newTask, ...prev.filter((t) => t.id !== newTask.id)]);
    try {
      await persistTaskAuto(newTask);
      showToast(`Added "${newTask.title}" to Tasks (${newTask.id})!`, 'success');
      return newTask;
    } catch (err: any) {
      console.error('Error converting reminder to task:', err);
      showToast('Added locally — will retry database sync automatically.', 'info');
      return newTask;
    }
  };

  const handleConvertReminderToFollowUp = async (
    reminder: ReminderItem
  ): Promise<Task | undefined> => {
    if (!isTaskEligibleReminder(reminder)) {
      showToast(
        'Birthdays & Special Days are WhatsApp message only — only Reminders move to Follow-ups.',
        'info'
      );
      return undefined;
    }

    const followUpDate = reminder.date || getTodayFormatted();
    const waNum = getEffectiveWhatsAppNumber(reminder);
    const contactPayload = {
      personName: reminder.relation || reminder.personName || reminder.title,
      ...(waNum ? { phone: waNum } : {}),
      contactType: (waNum ? 'WhatsApp' : 'Phone') as 'WhatsApp' | 'Phone',
      lastContactedDate: getTodayFormatted(),
      nextFollowUpDate: followUpDate,
      notes: reminder.notes?.trim() || reminder.title,
      status: (reminder.isCompleted ? 'Resolved' : 'Pending') as 'Resolved' | 'Pending'
    };

    const existing = findLinkedTaskForReminder(tasksRef.current, reminder.id);
    if (existing) {
      if (existing.category === 'FOLLOW_UPS' || existing.followUpRequired) {
        handleSelectTask(existing);
        return existing;
      }
      const upgraded: Task = {
        ...existing,
        category: 'FOLLOW_UPS',
        subcategory: 'Faculty Follow-up',
        followUpRequired: true,
        followUpDate,
        contact: existing.contact || contactPayload,
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Follow-up Logged',
            description: `Moved reminder task "${existing.title}" to Follow-ups.`,
            timestamp: new Date().toLocaleString()
          },
          ...(existing.activityLogs || [])
        ]
      };
      tasksRef.current = tasksRef.current.map((t) =>
        t.id === upgraded.id ? upgraded : t
      );
      setTasks((prev) => prev.map((t) => (t.id === upgraded.id ? upgraded : t)));
      if (selectedTask?.id === upgraded.id) {
        setSelectedTask(upgraded);
      }
      try {
        await persistTaskAuto(upgraded);
        showToast(`Moved "${upgraded.title}" to Follow-ups!`, 'success');
      } catch (err) {
        console.error('Error upgrading reminder task to follow-up:', err);
      }
      return upgraded;
    }

    const newId = allocateUniqueTaskId();
    const newFollowUp: Task = {
      id: newId,
      title: reminder.title,
      description: reminder.notes?.trim() || `Follow-up from Reminder (${followUpDate})`,
      category: 'FOLLOW_UPS',
      subcategory: 'Faculty Follow-up',
      priority: 'HIGH',
      status: reminder.isCompleted ? 'COMPLETED' : 'PENDING',
      createdDate: getTodayFormatted(),
      dueDate: followUpDate,
      reminderDate: reminder.date || undefined,
      completionDate: reminder.isCompleted ? getTodayFormatted() : undefined,
      followUpRequired: true,
      followUpDate,
      contact: contactPayload,
      relatedEvent: getReminderLinkedTag(reminder.id),
      personalSubTabId: reminder.personalSubTabId,
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: mapReminderRecurrenceToTask(reminder.recurrence),
      notes: reminder.notes?.trim() ? [reminder.notes.trim()] : [],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Follow-up Logged',
          description: `Added to Follow-ups from reminder "${reminder.title}".`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newFollowUp, ...tasksRef.current];
    setTasks((prev) => [newFollowUp, ...prev.filter((t) => t.id !== newFollowUp.id)]);
    try {
      await persistTaskAuto(newFollowUp);
      showToast(`Added "${newFollowUp.title}" to Follow-ups (${newFollowUp.id})!`, 'success');
      return newFollowUp;
    } catch (err: any) {
      console.error('Error converting reminder to follow-up:', err);
      showToast('Added locally — will retry database sync automatically.', 'info');
      return newFollowUp;
    }
  };

  // =========================================================================
  // Habit Tracker, Water Reminder, Daily Routine & Smart Reminder Engine
  // =========================================================================
  const persistHabitSettingsState = (next: HabitSettingsDoc) => {
    setHabitSettings(next);
    if (authUserRef.current) {
      void saveHabitSettingsToDb(next).catch((err) =>
        console.error('Error saving habit settings:', err)
      );
    }
  };

  const appendNotificationLog = (
    entry: Omit<UnifiedNotificationLog, 'id' | 'deliveredAtIso' | 'isRead'>,
    overrideSettings?: HabitSettingsDoc
  ) => {
    const base = overrideSettings || habitSettingsRef.current;
    const newItem: UnifiedNotificationLog = {
      ...entry,
      id: `NLOG_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      deliveredAtIso: new Date().toISOString(),
      isRead: false
    };
    const next: HabitSettingsDoc = {
      ...base,
      notificationLogs: [newItem, ...base.notificationLogs].slice(0, 200)
    };
    persistHabitSettingsState(next);
  };

  const handleSaveHabit = async (habit: HabitItem) => {
    setHabits((prev) => {
      const exists = prev.some((h) => h.id === habit.id);
      return exists ? prev.map((h) => (h.id === habit.id ? habit : h)) : [habit, ...prev];
    });
    if (authUserRef.current) {
      try {
        await saveHabitToDb(habit);
        showToast(`Habit "${habit.name}" saved.`, 'success');
      } catch (err) {
        console.error('Error saving habit:', err);
      }
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== habitId));
    if (authUserRef.current) {
      try {
        await deleteHabitFromDb(habitId);
        showToast('Habit deleted.', 'info');
      } catch (err) {
        console.error('Error deleting habit:', err);
      }
    }
  };

  const handleCompleteHabit = async (habit: HabitItem, notes?: string) => {
    const nowParts = getZonedNowParts(
      habitSettingsRef.current.notifications.timezone,
      habitSettingsRef.current.notifications.clockFormat
    );
    const logId = `HLOG_${habit.id}_${nowParts.dateStr}`;
    const existing = habitLogsRef.current.find((l) => l.id === logId);
    const nextLog: HabitLog = {
      id: logId,
      habitId: habit.id,
      date: nowParts.dateStr,
      status: 'COMPLETED',
      completedCount: (existing?.completedCount || 0) + 1,
      completedAtIso: new Date().toISOString(),
      notes: notes !== undefined ? notes : existing?.notes || ''
    };
    setHabitLogs((prev) => {
      const exists = prev.some((l) => l.id === logId);
      return exists ? prev.map((l) => (l.id === logId ? nextLog : l)) : [nextLog, ...prev];
    });
    if (authUserRef.current) {
      await saveHabitLogToDb(nextLog).catch((err) => console.error('Error saving habit log:', err));
    }
    showToast(`Completed "${habit.name}" for today!`, 'success');
  };

  const handleSkipHabitToday = async (habit: HabitItem, notes?: string) => {
    const nowParts = getZonedNowParts(
      habitSettingsRef.current.notifications.timezone,
      habitSettingsRef.current.notifications.clockFormat
    );
    const logId = `HLOG_${habit.id}_${nowParts.dateStr}`;
    const nextLog: HabitLog = {
      id: logId,
      habitId: habit.id,
      date: nowParts.dateStr,
      status: 'SKIPPED',
      completedCount: 0,
      completedAtIso: new Date().toISOString(),
      notes: notes || ''
    };
    setHabitLogs((prev) => {
      const exists = prev.some((l) => l.id === logId);
      return exists ? prev.map((l) => (l.id === logId ? nextLog : l)) : [nextLog, ...prev];
    });
    if (authUserRef.current) {
      await saveHabitLogToDb(nextLog).catch((err) => console.error('Error saving skipped habit:', err));
    }
    showToast(`Skipped "${habit.name}" for today.`, 'info');
  };

  const handleSnoozeHabit = (habit: HabitItem, minutes: number) => {
    const triggerAtIso = new Date(Date.now() + minutes * 60_000).toISOString();
    const snoozeItem: SnoozedReminderItem = {
      id: `SNZ_${Date.now()}`,
      occurrenceId: `habit-snz-${habit.id}-${Date.now()}`,
      category: 'HABIT',
      sourceId: habit.id,
      title: habit.name,
      message: `Snoozed habit reminder (${minutes} min).`,
      triggerAtIso,
      snoozeMinutes: minutes,
      createdAtIso: new Date().toISOString()
    };
    const nextSettings: HabitSettingsDoc = {
      ...habitSettingsRef.current,
      snoozedReminders: [snoozeItem, ...habitSettingsRef.current.snoozedReminders].slice(0, 100)
    };
    appendNotificationLog(
      {
        occurrenceId: snoozeItem.occurrenceId,
        category: 'HABIT',
        sourceId: habit.id,
        title: habit.name,
        message: `Snoozed for ${minutes} minutes.`,
        status: 'SNOOZED',
        actionTaken: `Snoozed ${minutes}m`
      },
      nextSettings
    );
    showToast(`Snoozed "${habit.name}" for ${minutes} minutes.`, 'info');
  };

  const handleLogWater = async (amountMl: number, note?: string) => {
    const nowParts = getZonedNowParts(
      habitSettingsRef.current.notifications.timezone,
      habitSettingsRef.current.notifications.clockFormat
    );
    const newLog: WaterLog = {
      id: `WLOG_${Date.now()}`,
      date: nowParts.dateStr,
      time: nowParts.hhmm,
      amountMl: Math.max(10, Math.min(5000, Math.round(amountMl))),
      note: note || '',
      createdAtIso: new Date().toISOString()
    };
    setWaterLogs((prev) => [newLog, ...prev]);
    if (authUserRef.current) {
      await saveWaterLogToDb(newLog).catch((err) => console.error('Error saving water log:', err));
    }
    const todayTotal =
      waterLogsRef.current
        .filter((w) => w.date === nowParts.dateStr)
        .reduce((sum, w) => sum + w.amountMl, 0) + newLog.amountMl;
    showToast(
      `Logged +${newLog.amountMl} ml water (${todayTotal.toLocaleString()} / ${habitSettingsRef.current.water.dailyTargetMl.toLocaleString()} ml).`,
      'success'
    );
  };

  const handleUpdateWaterLog = async (log: WaterLog) => {
    setWaterLogs((prev) => prev.map((w) => (w.id === log.id ? log : w)));
    if (authUserRef.current) {
      await saveWaterLogToDb(log).catch((err) => console.error('Error updating water log:', err));
    }
  };

  const handleDeleteWaterLog = async (logId: string) => {
    setWaterLogs((prev) => prev.filter((w) => w.id !== logId));
    if (authUserRef.current) {
      await deleteWaterLogFromDb(logId).catch((err) => console.error('Error deleting water log:', err));
    }
  };

  const handleSaveRoutine = async (routine: DailyRoutineItem) => {
    setDailyRoutines((prev) => {
      const exists = prev.some((r) => r.id === routine.id);
      const next = exists
        ? prev.map((r) => (r.id === routine.id ? routine : r))
        : [...prev, routine];
      return next.sort((a, b) => a.time.localeCompare(b.time));
    });
    if (authUserRef.current) {
      await saveDailyRoutineToDb(routine).catch((err) => console.error('Error saving routine:', err));
    }
  };

  const handleDeleteRoutine = async (routineId: string) => {
    setDailyRoutines((prev) => prev.filter((r) => r.id !== routineId));
    if (authUserRef.current) {
      await deleteDailyRoutineFromDb(routineId).catch((err) => console.error('Error deleting routine:', err));
    }
  };

  const handleToggleRoutineCompleteToday = async (routine: DailyRoutineItem) => {
    const todayStr = getZonedNowParts(
      habitSettingsRef.current.notifications.timezone,
      habitSettingsRef.current.notifications.clockFormat
    ).dateStr;
    const has = routine.completedDates.includes(todayStr);
    const updated: DailyRoutineItem = {
      ...routine,
      completedDates: has
        ? routine.completedDates.filter((d) => d !== todayStr)
        : [...routine.completedDates, todayStr].slice(-400),
      updatedAt: new Date().toISOString()
    };
    await handleSaveRoutine(updated);
  };

  const handleBulkAddRoutines = async (items: DailyRoutineItem[]) => {
    setDailyRoutines((prev) => [...prev, ...items].sort((a, b) => a.time.localeCompare(b.time)));
    if (authUserRef.current) {
      for (const item of items) {
        await saveDailyRoutineToDb(item).catch(() => {});
      }
    }
    showToast(`Added ${items.length} customizable daily routine slots.`, 'success');
  };

  const triggerTestWaterPopup = () => {
    const s = habitSettingsRef.current;
    const nowParts = getZonedNowParts(s.notifications.timezone, s.notifications.clockFormat);
    const todayWater = waterLogsRef.current
      .filter((w) => w.date === nowParts.dateStr)
      .reduce((sum, w) => sum + w.amountMl, 0);
    const nextInfo = getNextWaterReminderTime(s.water, todayWater, nowParts);

    if (s.notifications.soundEnabled && s.water.soundEnabled) {
      playNotificationSound(s.notifications.soundVolume, 'WATER');
    }
    showBrowserDesktopNotification({
      title: 'TIME TO DRINK WATER!',
      body: `Drink ${s.water.glassSizeMl} ml of water. Today: ${todayWater} / ${s.water.dailyTargetMl} ml.`,
      tag: `water-test-${Date.now()}`,
      category: 'WATER',
      glassSizeMl: s.water.glassSizeMl,
      url: '/?view=HABIT_TRACKER&tab=WATER',
      onClick: () => {
        setCurrentView('HABIT_TRACKER');
        setHabitSubTab('WATER');
      }
    });
    setActiveSmartPopup({
      occurrenceId: `test-water-${Date.now()}`,
      category: 'WATER',
      sourceId: 'water-timer',
      title: 'TIME TO DRINK WATER!',
      message: 'Take a short hydration break and drink a glass of water.',
      scheduledTime: formatHHMM(nowParts.hhmm, s.notifications.clockFormat),
      nextReminderTime: nextInfo.nextTimeHHMM
        ? formatHHMM(nextInfo.nextTimeHHMM, s.notifications.clockFormat)
        : undefined,
      waterConsumedMl: todayWater,
      waterTargetMl: s.water.dailyTargetMl
    });
  };

  const syncPushScheduleToServer = () => {
    const s = habitSettingsRef.current;
    if (!authUserRef.current || !s.notifications.backgroundPushEnabled) return;
    const nowParts = getZonedNowParts(s.notifications.timezone, s.notifications.clockFormat);
    const todayWater = waterLogsRef.current
      .filter((w) => w.date === nowParts.dateStr)
      .reduce((sum, w) => sum + w.amountMl, 0);
    const completedHabitIds = new Set(
      habitLogsRef.current
        .filter((l) => l.date === nowParts.dateStr && l.status === 'COMPLETED')
        .map((l) => l.habitId)
    );

    void syncScheduleToPushServer({
      timezone: s.notifications.timezone,
      quietHoursEnabled: s.notifications.quietHoursEnabled,
      quietHoursStart: s.notifications.quietHoursStart,
      quietHoursEnd: s.notifications.quietHoursEnd,
      water: {
        enabled: s.water.enabled,
        startTime: s.water.startTime,
        endTime: s.water.endTime,
        intervalMinutes: s.water.intervalMinutes,
        activeDays: s.water.activeDays.length > 0 ? s.water.activeDays : [0, 1, 2, 3, 4, 5, 6],
        dailyTargetMl: s.water.dailyTargetMl,
        todayConsumedMl: todayWater,
        glassSizeMl: s.water.glassSizeMl,
        autoPauseWhenGoalReached: s.water.autoPauseWhenGoalReached
      },
      habits: habitsRef.current
        .filter((h) => h.status === 'ACTIVE' && h.reminderEnabled && h.reminderTime)
        .map((h) => ({
          id: h.id,
          name: h.name,
          reminderTime: h.reminderTime,
          specificDays: h.specificDays,
          completedToday: completedHabitIds.has(h.id)
        })),
      routines: dailyRoutinesRef.current
        .filter((r) => r.isActive && r.reminderEnabled)
        .map((r) => ({
          id: r.id,
          title: r.title,
          time: r.time,
          repeatDays: r.repeatDays,
          completedToday: r.completedDates.includes(nowParts.dateStr)
        })),
      snoozed: s.snoozedReminders
    });
  };

  const handleEnableMobileWater45Min = async (): Promise<{
    permission: 'granted' | 'denied' | 'default' | 'unsupported';
    pushSubscribed: boolean;
    message: string;
  }> => {
    const permission = await requestBrowserNotificationPermission();
    const s = habitSettingsRef.current;
    const nextSettings: HabitSettingsDoc = {
      ...s,
      water: {
        ...s.water,
        enabled: true,
        intervalMinutes: 45,
        activeDays: s.water.activeDays.length > 0 ? s.water.activeDays : [0, 1, 2, 3, 4, 5, 6]
      },
      notifications: {
        ...s.notifications,
        inAppPopupEnabled: true,
        desktopNotificationEnabled: permission === 'granted',
        backgroundPushEnabled: permission === 'granted' ? true : s.notifications.backgroundPushEnabled
      }
    };

    habitSettingsRef.current = nextSettings;
    persistHabitSettingsState(nextSettings);

    if (permission !== 'granted') {
      const msg =
        permission === 'denied'
          ? 'Notifications are blocked. Enable them in your phone/browser site settings, then tap again.'
          : permission === 'unsupported'
          ? 'This browser does not support device popups. In-app 45-min reminders are now active.'
          : 'Permission dismissed. In-app 45-min popups are active; tap Enable again to allow phone notifications.';
      showToast(msg, 'info');
      return { permission, pushSubscribed: false, message: msg };
    }

    let pushSubscribed = false;
    let pushMsg = '';
    if (authUserRef.current) {
      const subRes = await subscribeBrowserToBackgroundPush();
      pushSubscribed = subRes.success;
      pushMsg = subRes.success
        ? 'Every 45-minute phone water popups are active and synced for background alerts.'
        : subRes.message;
      if (subRes.success) {
        syncPushScheduleToServer();
      }
    } else {
      pushMsg = '45-min device popups enabled while open. Sign in to keep popups arriving when the app is closed.';
    }

    triggerTestWaterPopup();
    showToast(pushSubscribed ? '45-min phone water popups enabled!' : pushMsg, pushSubscribed ? 'success' : 'info');
    return { permission, pushSubscribed, message: pushMsg };
  };

  // Keep fresh handler ref for Service Worker notification action buttons (Drank Water / Snooze 10m)
  const waterActionHandlerRef = useRef<(action: string) => void>(() => {});
  waterActionHandlerRef.current = (action: string) => {
    if (action === 'LOG_WATER') {
      const ml = habitSettingsRef.current.water.glassSizeMl || 250;
      void handleLogWater(ml, 'From phone popup');
      showToast(`Logged ${ml} ml water from notification.`, 'success');
    } else if (action === 'SNOOZE_WATER') {
      const s = habitSettingsRef.current;
      const snoozeItem: SnoozedReminderItem = {
        id: `SNZ_${Date.now()}`,
        occurrenceId: `water-sw-snooze-${Date.now()}`,
        category: 'WATER',
        sourceId: 'water-timer',
        title: 'WATER REMINDER',
        message: 'Snoozed water reminder is due now.',
        triggerAtIso: new Date(Date.now() + 10 * 60_000).toISOString(),
        snoozeMinutes: 10,
        createdAtIso: new Date().toISOString()
      };
      const nextSettings: HabitSettingsDoc = {
        ...s,
        snoozedReminders: [snoozeItem, ...s.snoozedReminders].slice(0, 100)
      };
      habitSettingsRef.current = nextSettings;
      persistHabitSettingsState(nextSettings);
      syncPushScheduleToServer();
      showToast('Water reminder snoozed for 10 minutes.', 'info');
    }
  };

  // Sync updated schedule to backend Web Push scheduler whenever state changes
  useEffect(() => {
    if (!authUser || !habitSettings.notifications.backgroundPushEnabled) return;
    const t = window.setTimeout(() => syncPushScheduleToServer(), 1200);
    return () => window.clearTimeout(t);
  }, [authUser, habits, habitLogs, waterLogs, dailyRoutines, habitSettings]);

  // Auto-re-verify & re-subscribe device push subscription on sign-in and app resume
  useEffect(() => {
    if (!authUser) return;
    const refreshSubscription = () => {
      const s = habitSettingsRef.current;
      if (!s.notifications.backgroundPushEnabled) return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      void ensureBackgroundPushSubscription().then((res) => {
        if (res.success) {
          syncPushScheduleToServer();
        }
      });
    };

    refreshSubscription();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshSubscription();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [authUser]);

  // Listen for Service Worker notification click messages & URL query deep-links
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'HABIT_TRACKER') {
        setCurrentView('HABIT_TRACKER');
        const tab = params.get('tab') as HabitSubTab | null;
        if (tab) setHabitSubTab(tab);
      }
      const action = params.get('action');
      if (action === 'LOG_WATER' || action === 'SNOOZE_WATER') {
        setCurrentView('HABIT_TRACKER');
        setHabitSubTab('WATER');
        window.setTimeout(() => waterActionHandlerRef.current(action), 400);
        params.delete('action');
        const cleanQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {}

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'HABIT_NOTIFICATION_CLICK') {
        setCurrentView('HABIT_TRACKER');
        const payload = event.data?.payload || {};
        setHabitSubTab(payload.category === 'WATER' ? 'WATER' : 'HABITS');
        if (payload.action === 'LOG_WATER' || payload.action === 'SNOOZE_WATER') {
          waterActionHandlerRef.current(payload.action);
        }
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage);
    };
  }, []);

  // Unified Client-Side Smart Reminder Engine (Level 1 In-App + Level 2 Desktop)
  useEffect(() => {
    const checkDueReminders = () => {
      const s = habitSettingsRef.current;
      const nowParts = getZonedNowParts(s.notifications.timezone, s.notifications.clockFormat);
      if (
        isWithinQuietHours(
          nowParts.totalMinutes,
          s.notifications.quietHoursEnabled,
          s.notifications.quietHoursStart,
          s.notifications.quietHoursEnd
        )
      ) {
        return;
      }

      const fireAlert = (popup: ActiveSmartPopup, desktopBody: string, targetTab: HabitSubTab) => {
        if (firedOccurrencesRef.current.has(popup.occurrenceId)) return;
        firedOccurrencesRef.current.add(popup.occurrenceId);

        if (s.notifications.soundEnabled) {
          playNotificationSound(
            s.notifications.soundVolume,
            popup.category === 'WATER' ? 'WATER' : 'HABIT'
          );
        }
        if (s.notifications.inAppPopupEnabled) {
          setActiveSmartPopup(popup);
        }
        if (s.notifications.desktopNotificationEnabled) {
          showBrowserDesktopNotification({
            title: popup.title,
            body: desktopBody,
            tag: popup.occurrenceId,
            category: popup.category,
            glassSizeMl: s.water.glassSizeMl,
            url: `/?view=HABIT_TRACKER&tab=${targetTab}`,
            onClick: () => {
              setCurrentView('HABIT_TRACKER');
              setHabitSubTab(targetTab);
            }
          });
        }
        appendNotificationLog({
          occurrenceId: popup.occurrenceId,
          category: popup.category,
          sourceId: popup.sourceId,
          title: popup.title,
          message: popup.message,
          scheduledTime: popup.scheduledTime,
          status: 'DELIVERED'
        });
      };

      // 1. Check Due Snoozed Reminders
      const nowMs = Date.now();
      const dueSnoozes = s.snoozedReminders.filter((snz) => {
        const t = Date.parse(snz.triggerAtIso);
        return Number.isFinite(t) && t <= nowMs;
      });
      if (dueSnoozes.length > 0) {
        const remaining = s.snoozedReminders.filter((snz) => !dueSnoozes.some((d) => d.id === snz.id));
        persistHabitSettingsState({ ...s, snoozedReminders: remaining });
        const snz = dueSnoozes[0];
        const todayWater = waterLogsRef.current
          .filter((w) => w.date === nowParts.dateStr)
          .reduce((sum, w) => sum + w.amountMl, 0);
        fireAlert(
          {
            occurrenceId: `snz-${snz.id}`,
            category: snz.category,
            sourceId: snz.sourceId,
            title: snz.title,
            message: snz.message,
            scheduledTime: formatHHMM(nowParts.hhmm, s.notifications.clockFormat),
            waterConsumedMl: snz.category === 'WATER' ? todayWater : undefined,
            waterTargetMl: snz.category === 'WATER' ? s.water.dailyTargetMl : undefined
          },
          snz.message,
          snz.category === 'WATER' ? 'WATER' : 'HABITS'
        );
        return;
      }

      // 2. Check Smart Water Timer Slots
      if (s.water.enabled && s.water.activeDays.includes(nowParts.dayOfWeek)) {
        const todayWater = waterLogsRef.current
          .filter((w) => w.date === nowParts.dateStr)
          .reduce((sum, w) => sum + w.amountMl, 0);
        const goalPaused = s.water.autoPauseWhenGoalReached && todayWater >= s.water.dailyTargetMl;
        if (!goalPaused) {
          const slots = calculateWaterScheduleTimes(
            s.water.startTime,
            s.water.endTime,
            s.water.intervalMinutes
          );
          if (slots.includes(nowParts.hhmm)) {
            const occId = `water-${nowParts.dateStr}-${nowParts.hhmm}`;
            const nextInfo = getNextWaterReminderTime(s.water, todayWater, nowParts);
            fireAlert(
              {
                occurrenceId: occId,
                category: 'WATER',
                sourceId: 'water-timer',
                title: 'TIME TO DRINK WATER!',
                message: 'Take a short break and drink water to stay hydrated.',
                scheduledTime: formatHHMM(nowParts.hhmm, s.notifications.clockFormat),
                nextReminderTime: nextInfo.nextTimeHHMM
                  ? formatHHMM(nextInfo.nextTimeHHMM, s.notifications.clockFormat)
                  : undefined,
                waterConsumedMl: todayWater,
                waterTargetMl: s.water.dailyTargetMl
              },
              `Daily Progress: ${todayWater} / ${s.water.dailyTargetMl} ml`,
              'WATER'
            );
            return;
          }
        }
      }

      // 3. Check Habit Reminders
      for (const habit of habitsRef.current) {
        if (habit.status !== 'ACTIVE' || !habit.reminderEnabled) continue;
        if (!isHabitScheduledForDate(habit, nowParts.dateStr)) continue;
        const alreadyDone = habitLogsRef.current.some(
          (l) => l.habitId === habit.id && l.date === nowParts.dateStr && l.status === 'COMPLETED'
        );
        if (alreadyDone) continue;

        let dueNow = habit.reminderTime === nowParts.hhmm;
        if (!dueNow && habit.reminderIntervalMinutes && habit.startTime && habit.endTime) {
          const intervalSlots = calculateWaterScheduleTimes(
            habit.startTime,
            habit.endTime,
            habit.reminderIntervalMinutes
          );
          dueNow = intervalSlots.includes(nowParts.hhmm);
        }

        if (dueNow) {
          const occId = `habit-${habit.id}-${nowParts.dateStr}-${nowParts.hhmm}`;
          fireAlert(
            {
              occurrenceId: occId,
              category: 'HABIT',
              sourceId: habit.id,
              title: habit.name,
              message: habit.description || `Scheduled ${habit.category} habit reminder.`,
              scheduledTime: formatHHMM(nowParts.hhmm, s.notifications.clockFormat)
            },
            `Time for your ${habit.category} habit: ${habit.name}`,
            'HABITS'
          );
          return;
        }
      }

      // 4. Check Daily Routine Reminders
      for (const routine of dailyRoutinesRef.current) {
        if (!routine.isActive || !routine.reminderEnabled) continue;
        if (!routine.repeatDays.includes(nowParts.dayOfWeek)) continue;
        if (routine.completedDates.includes(nowParts.dateStr)) continue;
        if (routine.time === nowParts.hhmm) {
          const occId = `routine-${routine.id}-${nowParts.dateStr}-${nowParts.hhmm}`;
          fireAlert(
            {
              occurrenceId: occId,
              category: 'HABIT',
              sourceId: routine.id,
              title: `Routine: ${routine.title}`,
              message: routine.notes || `Scheduled in your Daily Routine (${routine.category}).`,
              scheduledTime: formatHHMM(nowParts.hhmm, s.notifications.clockFormat)
            },
            `Daily Routine at ${formatHHMM(routine.time, s.notifications.clockFormat)}: ${routine.title}`,
            'ROUTINE'
          );
          return;
        }
      }
    };

    const intervalId = window.setInterval(checkDueReminders, 15_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const handlePopupComplete = () => {
    if (!activeSmartPopup) return;
    if (activeSmartPopup.category === 'WATER') {
      void handleLogWater(habitSettingsRef.current.water.glassSizeMl, 'From reminder');
    } else {
      const habit = habitsRef.current.find((h) => h.id === activeSmartPopup.sourceId);
      if (habit) {
        void handleCompleteHabit(habit);
      } else {
        const routine = dailyRoutinesRef.current.find((r) => r.id === activeSmartPopup.sourceId);
        if (routine) void handleToggleRoutineCompleteToday(routine);
      }
    }
    appendNotificationLog({
      occurrenceId: `${activeSmartPopup.occurrenceId}-done`,
      category: activeSmartPopup.category,
      sourceId: activeSmartPopup.sourceId,
      title: activeSmartPopup.title,
      message: 'Marked completed from smart popup.',
      status: 'COMPLETED',
      actionTaken: 'Completed'
    });
    setActiveSmartPopup(null);
  };

  const handlePopupSnooze = (minutes: number) => {
    if (!activeSmartPopup) return;
    const snoozeItem: SnoozedReminderItem = {
      id: `SNZ_${Date.now()}`,
      occurrenceId: `${activeSmartPopup.occurrenceId}-snz-${minutes}`,
      category: activeSmartPopup.category,
      sourceId: activeSmartPopup.sourceId,
      title: activeSmartPopup.title,
      message: activeSmartPopup.message,
      triggerAtIso: new Date(Date.now() + minutes * 60_000).toISOString(),
      snoozeMinutes: minutes,
      createdAtIso: new Date().toISOString()
    };
    const nextSettings: HabitSettingsDoc = {
      ...habitSettingsRef.current,
      snoozedReminders: [snoozeItem, ...habitSettingsRef.current.snoozedReminders].slice(0, 100)
    };
    appendNotificationLog(
      {
        occurrenceId: snoozeItem.occurrenceId,
        category: activeSmartPopup.category,
        sourceId: activeSmartPopup.sourceId,
        title: activeSmartPopup.title,
        message: `Snoozed for ${minutes} minutes.`,
        status: 'SNOOZED',
        actionTaken: `Snoozed ${minutes}m`
      },
      nextSettings
    );
    showToast(`Snoozed "${activeSmartPopup.title}" for ${minutes} minutes.`, 'info');
    setActiveSmartPopup(null);
  };

  const handlePopupSkip = () => {
    if (!activeSmartPopup) return;
    const habit = habitsRef.current.find((h) => h.id === activeSmartPopup.sourceId);
    if (habit) void handleSkipHabitToday(habit);
    appendNotificationLog({
      occurrenceId: `${activeSmartPopup.occurrenceId}-skip`,
      category: activeSmartPopup.category,
      sourceId: activeSmartPopup.sourceId,
      title: activeSmartPopup.title,
      message: 'Skipped for today.',
      status: 'SKIPPED',
      actionTaken: 'Skipped Today'
    });
    setActiveSmartPopup(null);
  };

  // Render main content area based on currentView
  const renderMainContent = () => {
    switch (currentView) {
      case 'HABIT_TRACKER':
        return (
          <HabitTrackerView
            activeSubTab={habitSubTab}
            onChangeSubTab={setHabitSubTab}
            tasks={tasks}
            reminders={reminders}
            habits={habits}
            habitLogs={habitLogs}
            waterLogs={waterLogs}
            routines={dailyRoutines}
            settings={habitSettings}
            userName={authUser?.displayName || authUser?.email?.split('@')[0] || 'User'}
            isDarkMode={isDarkMode}
            onToggleDarkMode={handleToggleDarkMode}
            onSaveHabit={handleSaveHabit}
            onDeleteHabit={handleDeleteHabit}
            onCompleteHabit={handleCompleteHabit}
            onSkipHabitToday={handleSkipHabitToday}
            onSnoozeHabit={handleSnoozeHabit}
            onLogWater={handleLogWater}
            onUpdateWaterLog={handleUpdateWaterLog}
            onDeleteWaterLog={handleDeleteWaterLog}
            onSaveRoutine={handleSaveRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onToggleRoutineCompleteToday={handleToggleRoutineCompleteToday}
            onBulkAddRoutines={handleBulkAddRoutines}
            onUpdateSettings={persistHabitSettingsState}
            onTriggerTestWaterPopup={triggerTestWaterPopup}
            onEnableMobileWater45Min={handleEnableMobileWater45Min}
            onSyncScheduleNow={syncPushScheduleToServer}
            onQuickAddTask={() => handleQuickAdd()}
            onQuickAddReminder={() => handleNavigateToView('REMINDERS')}
          />
        );

      case 'DASHBOARD': {
        const nowParts = getZonedNowParts(
          habitSettings.notifications.timezone,
          habitSettings.notifications.clockFormat
        );
        const todayWaterMl = waterLogs
          .filter((w) => w.date === nowParts.dateStr)
          .reduce((sum, w) => sum + w.amountMl, 0);
        const scheduledHabitsToday = habits.filter(
          (h) => h.status === 'ACTIVE' && isHabitScheduledForDate(h, nowParts.dateStr)
        );
        const completedHabitsToday = scheduledHabitsToday.filter((h) =>
          habitLogs.some(
            (l) => l.habitId === h.id && l.date === nowParts.dateStr && l.status === 'COMPLETED'
          )
        ).length;
        return (
          <DashboardView
            tasks={tasks.filter(t => !isBrainCampusTask(t))}
            reminders={reminders.filter(r => !isBrainCampusReminder(r))}
            searchQuery={searchQuery}
            activeTimer={activeTimer}
            onStartTimer={handleStartTimer}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onToggleCompleteReminder={handleToggleCompleteReminder}
            onConvertReminderToFollowUp={handleConvertReminderToFollowUp}
            whatsappConfig={whatsappBirthdayConfig}
            staffMaster={assigneeDirectory}
            onQuickAdd={handleQuickAdd}
            onNavigateToView={handleNavigateToView}
            onNavigateToCategory={handleNavigateToCategory}
            waterConsumedMl={todayWaterMl}
            waterTargetMl={habitSettings.water.dailyTargetMl}
            waterGlassSizeMl={habitSettings.water.glassSizeMl}
            habitsCompletedToday={completedHabitsToday}
            habitsScheduledToday={scheduledHabitsToday.length}
            onQuickLogWater={(ml) => void handleLogWater(ml, 'From Today Task')}
            onOpenWater={() => {
              setHabitSubTab('WATER');
              setCurrentView('HABIT_TRACKER');
            }}
            onOpenHabits={() => {
              setHabitSubTab('HABITS');
              setCurrentView('HABIT_TRACKER');
            }}
            onSnoozeTaskTomorrow={(t) => void handleSnoozeTaskTomorrow(t)}
            onSnoozeReminderTomorrow={(r) => void handleSnoozeReminderTomorrow(r)}
          />
        );
      }

      case 'DAILY_WORKING':
        return (
          <DailyWorkingView
            tasks={tasks}
            activeTimer={activeTimer}
            onStartTimer={handleStartTimer}
            onStopTimer={handleStopTimer}
            onCancelTimer={handleCancelTimer}
            onAddWorkSession={handleAddWorkSession}
            onUpdateWorkSession={handleUpdateWorkSession}
            onDeleteWorkSession={handleDeleteWorkSession}
            onSelectTask={handleSelectTask}
            onShowToast={showToast}
            customCategories={customCategories}
          />
        );

      case 'MEETING_NOTES':
        return (
          <MeetingNotesView
            meetings={meetings}
            tasks={tasks}
            assigneeDirectory={assigneeDirectory}
            momTemplate={momTemplate}
            onSaveMeeting={handleSaveMeeting}
            onDeleteMeeting={handleDeleteMeeting}
            onConvertPointToTask={handleConvertPointToTask}
            onConvertPointToFollowUp={handleConvertPointToFollowUp}
            onAddAssigneeContact={handleAddAssigneeContact}
            onCalendarAssigned={handleCalendarAssignedFromMeeting}
            onSelectTaskById={handleSelectTaskById}
            onOpenMomSettings={() => {
              setSettingsInitialTab('MOM_TEMPLATE');
              setIsSettingsOpen(true);
            }}
            onShowToast={showToast}
          />
        );

      case 'REMINDERS':
        return (
          <RemindersView
            reminders={reminders}
            tasks={tasks}
            personalSubTabs={personalSubTabs}
            whatsappConfig={whatsappBirthdayConfig}
            whatsappServerStatus={whatsappServerStatus}
            onSaveWhatsAppConfig={handleSaveWhatsAppConfig}
            onRecordWhatsAppWish={handleRecordWhatsAppWish}
            onSaveReminder={handleSaveReminder}
            onBulkImportReminders={handleBulkImportReminders}
            onDeleteReminder={handleDeleteReminder}
            onToggleCompleteReminder={handleToggleCompleteReminder}
            onConvertReminderToTask={handleConvertReminderToTask}
            onConvertReminderToFollowUp={handleConvertReminderToFollowUp}
            onSelectTask={handleSelectTask}
            onSyncReminderToGoogleCalendar={handleSyncReminderToGoogleCalendar}
            onShowToast={showToast}
          />
        );

      case 'DEPARTMENT_WORK':
        return (
          <DepartmentDashboardView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
          />
        );

      case 'INNOVATION_HUB':
        return (
          <InnovationHubView
            tasks={tasks}
            reminders={reminders}
            brandEquityLogs={brandEquityLogs}
            brainCampusEvents={brainCampusEvents}
            staffMaster={assigneeDirectory}
            whatsappConfig={whatsappBirthdayConfig}
            onSaveBrainCampusEvent={handleSaveBrainCampusEvent}
            onUpdateBrainCampusEvent={handleUpdateBrainCampusEvent}
            onDeleteBrainCampusEvent={handleDeleteBrainCampusEvent}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
            onCreateTask={async (newTask) => {
              await persistTaskAuto(newTask);
              setTasks((prev) => [newTask, ...prev.filter((t) => t.id !== newTask.id)]);
            }}
            onSaveReminder={handleSaveReminder}
            onDeleteReminder={handleDeleteReminder}
            onSyncReminderToGoogleCalendar={handleSyncReminderToGoogleCalendar}
            onToggleBrandEquityCompletion={handleToggleBrandEquityCompletion}
            onResetBrandEquityMonth={handleResetBrandEquityMonth}
            onOpenBrandEquityReport={handleOpenBrandEquityReport}
            onShowToast={showToast}
          />
        );

      case 'FOLLOW_UPS':
        return (
          <FollowUpView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
            onAddFollowUpLog={handleAddFollowUpLog}
            staffMaster={assigneeDirectory}
            whatsappConfig={whatsappBirthdayConfig}
            onAddStaff={handleAddAssigneeContact}
            onUpdateStaff={handleUpdateAssigneeContact}
            onRemoveStaff={handleRemoveAssigneeContact}
            onSaveWhatsAppConfig={handleSaveWhatsAppConfig}
          />
        );

      case 'CALENDAR':
        return (
          <CalendarView
            tasks={tasks}
            reminders={reminders}
            habits={habits}
            habitLogs={habitLogs}
            waterLogs={waterLogs}
            waterTargetMl={habitSettings.water.dailyTargetMl}
            onOpenHabitTracker={() => handleNavigateToView('HABIT_TRACKER')}
            onOpenReminders={() => handleNavigateToView('REMINDERS')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAddForDate={(dateStr) => handleQuickAdd(undefined, dateStr)}
            onOpenGoogleCalendarModal={() => setIsGoogleCalendarOpen(true)}
            onBulkImportReminders={handleBulkImportReminders}
            onShowToast={showToast}
            customCategories={customCategories}
          />
        );

      case 'BALANCE':
        return (
          <FinanceView
            authUser={authUser}
            isLocalMode={isLocalMode}
            onShowToast={showToast}
          />
        );

      case 'REPORTS':
        return (
          <ReportsView 
            tasks={tasks}
            brandEquityLogs={brandEquityLogs}
            initialTab={reportsInitialTab}
            initialBrandEquityMonth={reportsBrandEquityMonth}
            onToggleBrandEquityCompletion={handleToggleBrandEquityCompletion}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd()}
            customCategories={customCategories}
          />
        );

      case 'TOP_PRIORITY':
        return (
          <MyTasksView
            tasks={tasks.filter(t => !isBrainCampusTask(t))}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onUpdateCategory={handleUpdateCategory}
            customCategories={customCategories}
            onAddCustomCategory={handleAddCustomCategory}
            onQuickAdd={() => handleQuickAdd('TOP_PRIORITY')}
            initialFilter="CRITICAL"
            whatsappConfig={whatsappBirthdayConfig}
            staffMaster={assigneeDirectory}
          />
        );

      case 'INSTITUTIONAL_WORK':
        return (
          <MyTasksView
            tasks={tasks.filter(t => t.category === 'INSTITUTIONAL_WORK')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onUpdateCategory={handleUpdateCategory}
            customCategories={customCategories}
            onAddCustomCategory={handleAddCustomCategory}
            onQuickAdd={() => handleQuickAdd('INSTITUTIONAL_WORK')}
            whatsappConfig={whatsappBirthdayConfig}
            staffMaster={assigneeDirectory}
          />
        );

      case 'PERSONAL_WORK':
        return (
          <PersonalWorkView
            tasks={tasks}
            reminders={reminders}
            personalSubTabs={personalSubTabs}
            onAddSubTab={handleAddPersonalSubTab}
            onRenameSubTab={handleRenamePersonalSubTab}
            onDeleteSubTab={handleDeletePersonalSubTab}
            onQuickAddTask={(subTabId) => handleQuickAdd('PERSONAL_WORK', undefined, subTabId)}
            onSelectTask={handleSelectTask}
            onUpdateTaskStatus={handleUpdateStatus}
            onAssignTaskSubTab={handleAssignTaskPersonalSubTab}
            onSaveReminder={handleSaveReminder}
            onDeleteReminder={handleDeleteReminder}
            onToggleCompleteReminder={handleToggleCompleteReminder}
            onConvertReminderToTask={handleConvertReminderToTask}
            onConvertReminderToFollowUp={handleConvertReminderToFollowUp}
            onAssignReminderSubTab={handleAssignReminderPersonalSubTab}
            onSyncReminderToGoogleCalendar={handleSyncReminderToGoogleCalendar}
            whatsappConfig={whatsappBirthdayConfig}
            onRecordWhatsAppWish={handleRecordWhatsAppWish}
            onShowToast={showToast}
          />
        );

      case 'HOME_WORKS':
        return (
          <MyTasksView
            tasks={tasks.filter(t => t.category === 'HOME_WORKS')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onUpdateCategory={handleUpdateCategory}
            customCategories={customCategories}
            onAddCustomCategory={handleAddCustomCategory}
            onQuickAdd={() => handleQuickAdd('HOME_WORKS')}
            whatsappConfig={whatsappBirthdayConfig}
            staffMaster={assigneeDirectory}
          />
        );

      case 'MY_TASKS':
      default:
        return (
          <MyTasksView
            tasks={tasks.filter(t => !isBrainCampusTask(t))}
            reminders={reminders.filter(r => !isBrainCampusReminder(r))}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onToggleCompleteReminder={handleToggleCompleteReminder}
            onConvertReminderToFollowUp={handleConvertReminderToFollowUp}
            onOpenReminders={() => handleNavigateToView('REMINDERS')}
            whatsappConfig={whatsappBirthdayConfig}
            staffMaster={assigneeDirectory}
            onUpdateCategory={handleUpdateCategory}
            customCategories={customCategories}
            onAddCustomCategory={handleAddCustomCategory}
            onQuickAdd={() => handleQuickAdd()}
            onSnoozeTaskTomorrow={(t) => void handleSnoozeTaskTomorrow(t)}
            onSnoozeReminderTomorrow={(r) => void handleSnoozeReminderTomorrow(r)}
          />
        );
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutFromFirebase();
      setToastNotification(null);
    } catch (err) {
      console.error('Error signing out from Firebase:', err);
    }
  };

  // Show clean loading state while checking Firebase auth session
  if (!isAuthReady) {
    return (
      <div className="h-screen h-dvh w-full bg-[#F7F8FC] dark:bg-[#0B0F1A] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-[#6C47FF]" />
          <p className="text-xs font-medium">Connecting to Firebase...</p>
        </div>
      </div>
    );
  }

  // Show Google Sign-In screen unless already signed in or user chose Local Mode
  if (!authUser && !isLocalMode) {
    return (
      <FirebaseAuthGate
        localTaskCount={tasks.length}
        localMeetingCount={meetings.length}
        onContinueLocal={() => setIsLocalMode(true)}
      />
    );
  }

  return (
    <div className="h-screen h-dvh w-full bg-white dark:bg-[#0B0F1A] text-[#1A1D2B] dark:text-slate-100 flex overflow-hidden antialiased selection:bg-[#6C47FF] selection:text-white">
      {/* Left Navigation Sidebar */}
      <Sidebar
        currentView={currentView}
        onNavigateView={handleNavigateToView}
        onNavigateCategory={handleNavigateToCategory}
        selectedCategory={selectedCategory}
        tasks={tasks}
        meetingsCount={meetings.length}
        remindersCount={reminders.filter(r => !r.isCompleted).length}
        habitsCount={habits.filter(h => h.status === 'ACTIVE').length}
        staffCount={assigneeDirectory.length}
        activeTimer={activeTimer}
        onQuickAdd={handleQuickAdd}
        onOpenStaffMaster={() => setIsStaffMasterOpen(true)}
        onOpenGoogleCalendar={() => setIsGoogleCalendarOpen(true)}
        onOpenGoogleTasks={() => setIsGoogleTasksOpen(true)}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Center Column: Minimal Top Bar + Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-[#0B0F1A]">
        <Header
          tasks={tasks}
          unreadNotificationCount={notifications.length}
          onOpenNotifications={() => setIsNotificationOpen(true)}
          onOpenSettings={() => {
            setSettingsInitialTab('GENERAL');
            setIsSettingsOpen(true);
          }}
          onOpenMysqlModal={() => setIsMysqlModalOpen(true)}
          onOpenGoogleCalendar={() => setIsGoogleCalendarOpen(true)}
          onOpenGoogleTasks={() => setIsGoogleTasksOpen(true)}
          onOpenDailyWorking={() => handleNavigateToView('DAILY_WORKING')}
          onQuickAdd={() => handleQuickAdd()}
          onClearAllData={handleClearAllData}
          onAddAllToDb={handleAddAllToDatabase}
          isDarkMode={isDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectTask={handleSelectTask}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          authUser={authUser}
          onSignOut={handleSignOut}
          onSignInFirebase={() => setIsLocalMode(false)}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={() => setIsRightPanelOpen(prev => !prev)}
        />

        {/* Inline Offline Caching & Sync Status Banner */}
        <OfflineIndicator
          pendingCount={pendingSyncCount}
          isSyncing={isFlushingSync}
          onRetrySync={() => void flushPendingSyncQueue()}
        />

        {/* Floating Auto-Sync Notification Banner */}
        {toastNotification && (
          <div className={`fixed top-16 right-4 z-50 max-w-md ${
            toastNotification.type === 'error'
              ? 'bg-rose-600 border-rose-400'
              : toastNotification.type === 'info'
              ? 'bg-[#6C47FF] border-indigo-400'
              : 'bg-emerald-600 border-emerald-400'
          } text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border`}>
            {toastNotification.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-200" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-200" />
            )}
            <p className="text-xs font-semibold leading-relaxed flex-1">
              {toastNotification.message}
            </p>
            <button
              onClick={() => setToastNotification(null)}
              className="p-1 hover:bg-black/20 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Scrollable Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 py-4 pb-28 sm:px-8 sm:py-7 lg:px-10 lg:pb-7 custom-scrollbar">
          <div className={`${currentView === 'BALANCE' ? 'max-w-[1400px]' : 'max-w-5xl'} mx-auto w-full min-w-0`}>
            {renderMainContent()}
          </div>
        </main>
      </div>

      {/* Right Pastel Schedule & Live Daily Working Column (xl screens) */}
      {isRightPanelOpen && (
        <RightSchedulePanel
          tasks={tasks.filter(t => !isBrainCampusTask(t))}
          unreadNotificationCount={notifications.length}
          activeTimer={activeTimer}
          onOpenNotifications={() => setIsNotificationOpen(true)}
          onSelectTask={handleSelectTask}
          onNavigateView={handleNavigateToView}
          onQuickAdd={() => handleQuickAdd()}
          onHide={() => setIsRightPanelOpen(false)}
        />
      )}

      {/* Task Creation / Editing Modal */}
      <TaskFormModal
        isOpen={isFormModalOpen}
        onClose={() => { 
          setIsFormModalOpen(false); 
          setEditingTask(null);
          setFormCategoryPreset(undefined);
          setFormDueDatePreset(undefined);
          setFormPersonalSubTabPreset(undefined);
        }}
        onSave={handleSaveTask}
        editingTask={editingTask}
        tasks={tasks}
        categoryPreset={formCategoryPreset}
        defaultDueDate={formDueDatePreset}
        customCategories={customCategories}
        onAddCustomCategory={handleAddCustomCategory}
        personalSubTabs={personalSubTabs}
        defaultPersonalSubTabId={formPersonalSubTabPreset}
        staffMaster={assigneeDirectory}
        whatsappConfig={whatsappBirthdayConfig}
        onAddStaff={handleAddAssigneeContact}
        onUpdateStaff={handleUpdateAssigneeContact}
        onRemoveStaff={handleRemoveAssigneeContact}
        onSaveWhatsAppConfig={handleSaveWhatsAppConfig}
      />

      {/* Task Detail View Modal */}
      <TaskDetailModal
        task={selectedTask}
        isOpen={isDetailModalOpen}
        onClose={() => { setIsDetailModalOpen(false); setSelectedTask(null); }}
        onEdit={(task) => {
          setIsDetailModalOpen(false);
          setEditingTask(task);
          setIsFormModalOpen(true);
        }}
        onDelete={handleDeleteTask}
        onDuplicate={handleDuplicateTask}
        onUpdateStatus={handleUpdateStatus}
        onAddNote={handleAddNote}
        onAddFollowUpLog={handleAddFollowUpLog}
        onAddAttachment={handleAddAttachment}
        onDeleteAttachment={handleDeleteAttachment}
        staffMaster={assigneeDirectory}
        whatsappConfig={whatsappBirthdayConfig}
      />

      {/* Notification Drawer */}
      <NotificationDrawer
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
        notifications={notifications}
        onSelectTaskById={handleSelectTaskById}
        onMarkAllRead={() => {}}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setIsSettingsOpen(false)}
        tasks={tasks}
        meetings={meetings}
        assigneeDirectory={assigneeDirectory}
        onAddAssigneeContact={handleAddAssigneeContact}
        onUpdateAssigneeContact={handleUpdateAssigneeContact}
        onRemoveAssigneeContact={handleRemoveAssigneeContact}
        whatsappConfig={whatsappBirthdayConfig}
        onSaveWhatsAppConfig={handleSaveWhatsAppConfig}
        momTemplate={momTemplate}
        onSaveMomTemplate={handleSaveMomTemplate}
        onImportData={handleImportTasks}
        onImportFullBackup={handleImportFullBackup}
        onClearAllData={handleClearAllData}
        onAddAllToDb={handleAddAllToDatabase}
        onOpenMysqlModal={() => setIsMysqlModalOpen(true)}
        onShowToast={(message, type) => {
          setToastNotification({ message, type });
          setTimeout(() => setToastNotification(null), 4000);
        }}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
      />

      {/* AWS MySQL & phpMyAdmin Integration Modal */}
      <AwsMysqlModal
        isOpen={isMysqlModalOpen}
        onClose={() => {
          setIsMysqlModalOpen(false);
          refreshMysqlStatus(true);
        }}
        tasks={tasks}
        meetings={meetings}
        momTemplate={momTemplate}
        onTasksLoadedFromMysql={async (mysqlTasks) => {
          const freshMysqlTasks = mysqlTasks.filter(t => !isLegacyDummyTask(t));
          setTasks(freshMysqlTasks);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(freshMysqlTasks));
          } catch {}
          if (freshMysqlTasks.length > 0) {
            await batchSaveTasksToDb(freshMysqlTasks).catch(() => {});
          }
        }}
        onWorkspaceLoadedFromMysql={async (workspace: MysqlFullWorkspaceData) => {
          const freshMysqlTasks = (workspace.tasks || []).filter(t => !isLegacyDummyTask(t));
          if (freshMysqlTasks.length > 0) {
            setTasks(freshMysqlTasks);
            await batchSaveTasksToDb(freshMysqlTasks).catch(() => {});
          }
          if (workspace.meetings && workspace.meetings.length > 0) {
            setMeetings(workspace.meetings);
            await batchSaveMeetingsToDb(workspace.meetings).catch(() => {});
          }
          if (workspace.momTemplate) {
            const merged = { ...DEFAULT_MOM_TEMPLATE, ...workspace.momTemplate };
            setMomTemplate(merged);
            await saveMomTemplateToDb(merged).catch(() => {});
          }
          if (workspace.appPrefs) {
            if (typeof workspace.appPrefs.isDarkMode === 'boolean') {
              setIsDarkMode(workspace.appPrefs.isDarkMode);
            }
            if (workspace.appPrefs.activeTimer !== undefined) {
              setActiveTimer(workspace.appPrefs.activeTimer);
            }
            if (Array.isArray(workspace.appPrefs.assigneeDirectory)) {
              setAssigneeDirectory(workspace.appPrefs.assigneeDirectory);
            }
            if (Array.isArray(workspace.appPrefs.customCategories)) {
              setCustomCategories(workspace.appPrefs.customCategories);
            }
            await saveAppPrefsToDb(workspace.appPrefs).catch(() => {});
          }
        }}
        onShowToast={(message, type) => {
          setToastNotification({ message, type });
          setTimeout(() => setToastNotification(null), 4000);
        }}
      />

      {/* Google Calendar & Daily Reminders Modal */}
      <GoogleCalendarModal
        isOpen={isGoogleCalendarOpen}
        onClose={() => setIsGoogleCalendarOpen(false)}
        tasks={tasks}
      />

      {/* Google Tasks Integration Modal */}
      <GoogleTasksModal
        isOpen={isGoogleTasksOpen}
        onClose={() => setIsGoogleTasksOpen(false)}
        tasks={tasks}
        onImportTask={handleSaveTask}
      />

      {/* Global Staff Master Directory Modal (opened from Sidebar) */}
      <StaffMasterModal
        isOpen={isStaffMasterOpen}
        onClose={() => setIsStaffMasterOpen(false)}
        staffList={assigneeDirectory}
        whatsappConfig={whatsappBirthdayConfig}
        onAddStaff={handleAddAssigneeContact}
        onUpdateStaff={handleUpdateAssigneeContact}
        onRemoveStaff={handleRemoveAssigneeContact}
        onSaveWhatsAppConfig={handleSaveWhatsAppConfig}
        onShowToast={showToast}
      />

      {/* Level 1 Smart In-App Reminder Popup (Water, Habits, Daily Routine) */}
      <SmartReminderPopup
        popup={activeSmartPopup}
        onLogWaterAndClose={(ml) => {
          void handleLogWater(ml, 'From smart popup');
          if (activeSmartPopup) {
            appendNotificationLog({
              occurrenceId: `${activeSmartPopup.occurrenceId}-logged-${ml}`,
              category: 'WATER',
              sourceId: 'water-timer',
              title: activeSmartPopup.title,
              message: `Logged +${ml} ml water.`,
              status: 'COMPLETED',
              actionTaken: `+${ml} ml`
            });
          }
          setActiveSmartPopup(null);
        }}
        onComplete={handlePopupComplete}
        onSnooze={handlePopupSnooze}
        onSkipToday={handlePopupSkip}
        onDismiss={() => setActiveSmartPopup(null)}
      />

      {/* Mobile Floating Quick-Add Action Button & Bottom Navigation */}
      {(() => {
        const nowParts = getZonedNowParts(
          habitSettings.notifications.timezone,
          habitSettings.notifications.clockFormat
        );
        const todayWaterMl = waterLogs
          .filter((w) => w.date === nowParts.dateStr)
          .reduce((sum, w) => sum + w.amountMl, 0);
        const waterPct = Math.round(
          (todayWaterMl / Math.max(1, habitSettings.water.dailyTargetMl)) * 100
        );
        const pendingTasksCount = tasks.filter(
          (t) => !t.isArchived && t.status !== 'COMPLETED' && !isBrainCampusTask(t)
        ).length;
        const brainCampusCount = tasks.filter(
          (t) => !t.isArchived && t.status !== 'COMPLETED' && isBrainCampusTask(t)
        ).length;
        return (
          <>
            <MobileQuickAddFab
              glassSizeMl={habitSettings.water.glassSizeMl}
              todayWaterMl={todayWaterMl}
              waterTargetMl={habitSettings.water.dailyTargetMl}
              onLogWater={(ml) => void handleLogWater(ml, 'Quick FAB')}
              onAddTask={() => handleQuickAdd()}
              onAddReminder={() => handleNavigateToView('REMINDERS')}
            />
            <MobileBottomNav
              currentView={currentView}
              habitSubTab={habitSubTab}
              pendingTasksCount={pendingTasksCount}
              brainCampusCount={brainCampusCount}
              waterPct={waterPct}
              onNavigateToday={() => handleNavigateToView('DASHBOARD')}
              onNavigateWater={() => {
                setHabitSubTab('WATER');
                setCurrentView('HABIT_TRACKER');
              }}
              onNavigateTasks={() => handleNavigateToView('MY_TASKS')}
              onNavigateBrainCampus={() => handleNavigateToView('INNOVATION_HUB')}
              onOpenMore={() => setIsSidebarOpen(true)}
            />
          </>
        );
      })()}

    </div>
  );
}
