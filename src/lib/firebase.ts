import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfigData from '../../firebase-applet-config.json';
import {
  Task,
  MeetingNote,
  MomTemplateConfig,
  AssigneeContact,
  CustomCategoryItem,
  MainCategory,
  Priority,
  TaskStatus,
  RecurrencePattern,
  MomLayoutPreset,
  ReminderItem,
  ReminderType,
  ReminderRecurrence,
  PersonalSubTab,
  HabitItem,
  HabitLog,
  WaterLog,
  DailyRoutineItem,
  HabitSettingsDoc,
  HabitScheduleType,
  HabitStatus,
  HabitLogStatus,
  WhatsAppBirthdayConfig,
  BrandEquityCompletionLog
} from '../types';

// ============================================================================
// 1. Firebase Initialization (Explicitly targeting provisioned Firestore DB ID)
// ============================================================================
const firebaseConfig = {
  apiKey: firebaseConfigData.apiKey,
  authDomain: firebaseConfigData.authDomain,
  projectId: firebaseConfigData.projectId,
  storageBucket: firebaseConfigData.storageBucket,
  messagingSenderId: firebaseConfigData.messagingSenderId,
  appId: firebaseConfigData.appId
};

export const app = initializeApp(firebaseConfig);
const configuredDbId = (firebaseConfigData as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = configuredDbId ? getFirestore(app, configuredDbId) : getFirestore(app);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/calendar.events');
googleProvider.addScope('https://www.googleapis.com/auth/tasks');
googleProvider.setCustomParameters({ prompt: 'select_account' });

// ============================================================================
// 2. Startup Connection Validation (MANDATORY per Firebase Skill)
// ============================================================================
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// ============================================================================
// 3. Structured Firestore Error Handling (MANDATORY per Firebase Skill)
// ============================================================================
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ============================================================================
// 4. Collections & Constants (Synchronized with firebase-blueprint.json)
// ============================================================================
const USERS_COLLECTION = 'users';
const TASKS_COLLECTION = 'tasks';
const MEETINGS_COLLECTION = 'meetings';
const MOM_TEMPLATES_COLLECTION = 'momTemplates';
const APP_PREFS_COLLECTION = 'appPrefs';
const REMINDERS_COLLECTION = 'reminders';
const HABITS_COLLECTION = 'habits';
const HABIT_LOGS_COLLECTION = 'habitLogs';
const WATER_LOGS_COLLECTION = 'waterLogs';
const DAILY_ROUTINES_COLLECTION = 'dailyRoutines';
const HABIT_SETTINGS_COLLECTION = 'habitSettings';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

const VALID_CATEGORIES = new Set<MainCategory>([
  'TOP_PRIORITY',
  'DEPARTMENT_WORK',
  'FOLLOW_UPS',
  'INSTITUTIONAL_WORK',
  'INNOVATION_HUB',
  'PERSONAL_WORK',
  'HOME_WORKS'
]);

const VALID_PRIORITIES = new Set<Priority>(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

const VALID_STATUSES = new Set<TaskStatus>([
  'NEW',
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'ON_HOLD',
  'OVERDUE',
  'CANCELLED'
]);

const VALID_RECURRENCE = new Set<RecurrencePattern>([
  'NONE',
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'YEARLY',
  'CUSTOM'
]);

const VALID_LAYOUTS = new Set<MomLayoutPreset>([
  'FORMAL_TABLE',
  'EXECUTIVE_BRIEF',
  'CUSTOM_TEMPLATE'
]);

export interface AppPrefsRecord {
  isDarkMode?: boolean;
  activeTimer?: {
    taskId: string;
    startedAtIso: string;
    startTimeHHMM: string;
  } | null;
  assigneeDirectory?: AssigneeContact[];
  customCategories?: CustomCategoryItem[];
  personalSubTabs?: PersonalSubTab[];
  whatsappBirthdayConfig?: WhatsAppBirthdayConfig;
  brandEquityLogs?: BrandEquityCompletionLog[];
  updatedAt?: string;
}

const VALID_REMINDER_TYPES = new Set<ReminderType>(['BILL', 'BIRTHDAY', 'SPECIAL_DAY', 'GENERAL']);
const VALID_REMINDER_RECURRENCES = new Set<ReminderRecurrence>([
  'YEARLY',
  'NONE',
  'DAILY',
  'WEEKLY',
  'BI_WEEKLY',
  'MONTHLY',
  'BI_MONTHLY',
  'QUARTERLY',
  'HALF_YEARLY'
]);

// Track known server-persisted doc IDs to cleanly dispatch create vs update
const knownTaskIds = new Set<string>();
const knownMeetingIds = new Set<string>();
const knownReminderIds = new Set<string>();
const knownHabitIds = new Set<string>();
const knownHabitLogIds = new Set<string>();
const knownWaterLogIds = new Set<string>();
const knownDailyRoutineIds = new Set<string>();
let knownMomTemplateExists = false;
let knownAppPrefsExists = false;
let knownHabitSettingsExists = false;

export const resetKnownDocumentCache = () => {
  knownTaskIds.clear();
  knownMeetingIds.clear();
  knownReminderIds.clear();
  knownHabitIds.clear();
  knownHabitLogIds.clear();
  knownWaterLogIds.clear();
  knownDailyRoutineIds.clear();
  knownMomTemplateExists = false;
  knownAppPrefsExists = false;
  knownHabitSettingsExists = false;
};

// ============================================================================
// 5. Defensive Payload Sanitizers (Synchronized with Blueprint & Rules)
// ============================================================================
const sanitizeId = (rawId: string, fallbackPrefix: string): string => {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length >= 1 && ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
};

const clampStr = (val: unknown, maxLen: number, fallback = ''): string => {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  return val.slice(0, maxLen);
};

const stripUndefinedDeep = <T>(value: T): T => {
  return JSON.parse(JSON.stringify(value));
};

const sanitizeObjectMap = (obj: unknown): Record<string, unknown> | undefined => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined;
  const cleaned = stripUndefinedDeep(obj) as Record<string, unknown>;
  const entries = Object.entries(cleaned).filter(([, v]) => v !== undefined && v !== null);
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries.slice(0, 30));
};

const sanitizeCategoryId = (rawCategory: unknown): MainCategory => {
  if (typeof rawCategory !== 'string') return 'DEPARTMENT_WORK';
  const cleaned = rawCategory
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  if (cleaned.length >= 1 && /^[A-Z0-9_-]+$/.test(cleaned)) {
    return cleaned as MainCategory;
  }
  return 'DEPARTMENT_WORK';
};

const buildTaskPayload = (task: Task, ownerId: string, forUpdate: boolean): Record<string, unknown> => {
  const safeId = sanitizeId(task.id, 'TASK');
  const title = clampStr(task.title, 500).trim() || 'Untitled Task';
  const category: MainCategory = sanitizeCategoryId(task.category);
  const priority: Priority = VALID_PRIORITIES.has(task.priority) ? task.priority : 'MEDIUM';
  const status: TaskStatus = VALID_STATUSES.has(task.status) ? task.status : 'NEW';

  const payload: Record<string, unknown> = {
    title,
    description: clampStr(task.description, 20000, ''),
    category,
    subcategory: clampStr(task.subcategory, 100, 'General'),
    priority,
    status,
    createdDate: clampStr(task.createdDate, 32, new Date().toISOString().split('T')[0]),
    dueDate: clampStr(task.dueDate, 32, '')
  };

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();

  if (typeof task.assignedTo === 'string') payload.assignedTo = clampStr(task.assignedTo, 300);
  if (typeof task.startDate === 'string') payload.startDate = clampStr(task.startDate, 32);
  if (typeof task.reminderDate === 'string') payload.reminderDate = clampStr(task.reminderDate, 32);
  if (typeof task.completionDate === 'string') {
    payload.completionDate = clampStr(task.completionDate, 32);
  } else if (forUpdate && task.completionDate === undefined) {
    payload.completionDate = '';
  }
  if (typeof task.estimatedTimeHours === 'number' && Number.isFinite(task.estimatedTimeHours)) {
    payload.estimatedTimeHours = task.estimatedTimeHours;
  }
  if (typeof task.actualTimeHours === 'number' && Number.isFinite(task.actualTimeHours)) {
    payload.actualTimeHours = task.actualTimeHours;
  }
  if (typeof task.followUpRequired === 'boolean') payload.followUpRequired = task.followUpRequired;
  if (typeof task.followUpDate === 'string') payload.followUpDate = clampStr(task.followUpDate, 32);

  const contact = sanitizeObjectMap(task.contact);
  if (contact) payload.contact = contact;
  const placement = sanitizeObjectMap(task.placement);
  if (placement) payload.placement = placement;
  const innovation = sanitizeObjectMap(task.innovation);
  if (innovation) payload.innovation = innovation;

  if (typeof task.relatedOrganization === 'string') {
    payload.relatedOrganization = clampStr(task.relatedOrganization, 300);
  }
  if (typeof task.relatedEvent === 'string') {
    payload.relatedEvent = clampStr(task.relatedEvent, 300);
  }
  if (Array.isArray(task.notes)) {
    payload.notes = task.notes
      .filter((n): n is string => typeof n === 'string')
      .slice(0, 200)
      .map((n) => n.slice(0, 5000));
  }
  if (Array.isArray(task.attachments)) {
    payload.attachments = task.attachments
      .filter((a) => a && typeof a === 'object')
      .slice(0, 50)
      .map((a) => stripUndefinedDeep(a));
  }
  if (Array.isArray(task.workSessions)) {
    payload.workSessions = task.workSessions
      .filter((s) => s && typeof s === 'object')
      .slice(0, 500)
      .map((s) => stripUndefinedDeep(s));
  }
  if (Array.isArray(task.activityLogs)) {
    payload.activityLogs = task.activityLogs
      .filter((l) => l && typeof l === 'object')
      .slice(0, 500)
      .map((l) => stripUndefinedDeep(l));
  }
  if (task.recurrence && VALID_RECURRENCE.has(task.recurrence)) {
    payload.recurrence = task.recurrence;
  }
  if (typeof task.isArchived === 'boolean') payload.isArchived = task.isArchived;
  if (typeof task.googleCalendarEventId === 'string') {
    payload.googleCalendarEventId = clampStr(task.googleCalendarEventId, 256);
  }
  if (typeof task.googleCalendarLink === 'string') {
    payload.googleCalendarLink = clampStr(task.googleCalendarLink, 1000);
  }
  if (typeof task.googleTaskId === 'string') {
    payload.googleTaskId = clampStr(task.googleTaskId, 256);
  }
  if (typeof task.googleSyncEmail === 'string') {
    payload.googleSyncEmail = clampStr(task.googleSyncEmail, 320);
  }
  if (typeof task.personalSubTabId === 'string') {
    payload.personalSubTabId = clampStr(task.personalSubTabId, 128);
  } else if (forUpdate && task.personalSubTabId === undefined) {
    payload.personalSubTabId = '';
  }

  return payload;
};

const buildMeetingPayload = (
  meeting: MeetingNote,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(meeting.id, 'MOM');
  const title = clampStr(meeting.title, 500).trim() || 'Untitled Meeting';

  const payload: Record<string, unknown> = {
    refNumber: clampStr(meeting.refNumber, 100, safeId),
    title,
    date: clampStr(meeting.date, 32, new Date().toISOString().split('T')[0]),
    startTime: clampStr(meeting.startTime, 16, '10:00'),
    endTime: clampStr(meeting.endTime, 16, '11:00'),
    venue: clampStr(meeting.venue, 300, ''),
    chairperson: clampStr(meeting.chairperson, 200, ''),
    department: clampStr(meeting.department, 200, ''),
    attendees: Array.isArray(meeting.attendees)
      ? meeting.attendees
          .filter((a): a is string => typeof a === 'string')
          .slice(0, 200)
          .map((a) => a.slice(0, 200))
      : [],
    agenda: clampStr(meeting.agenda, 10000, ''),
    summary: clampStr(meeting.summary, 20000, ''),
    points: Array.isArray(meeting.points)
      ? meeting.points
          .filter((p) => p && typeof p === 'object')
          .slice(0, 300)
          .map((p) => stripUndefinedDeep(p))
      : []
  };

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();

  if (typeof meeting.notes === 'string') {
    payload.notes = clampStr(meeting.notes, 50000);
  }
  if (typeof meeting.nextMeetingDate === 'string') {
    payload.nextMeetingDate = clampStr(meeting.nextMeetingDate, 32);
  }
  if (typeof meeting.preparedBy === 'string') {
    payload.preparedBy = clampStr(meeting.preparedBy, 200);
  }
  if (typeof meeting.approvedBy === 'string') {
    payload.approvedBy = clampStr(meeting.approvedBy, 200);
  }
  if (typeof meeting.createdAt === 'string') {
    payload.createdAtIso = clampStr(meeting.createdAt, 64);
  }
  if (typeof meeting.updatedAt === 'string') {
    payload.updatedAtIso = clampStr(meeting.updatedAt, 64);
  } else {
    payload.updatedAtIso = new Date().toISOString();
  }

  return payload;
};

const buildMomTemplatePayload = (
  config: MomTemplateConfig,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {
    organizationName: clampStr(config.organizationName, 300, ''),
    departmentLine: clampStr(config.departmentLine, 300, ''),
    documentTitle: clampStr(config.documentTitle, 300, 'MINUTES OF MEETING (MoM)'),
    headerAlignment: config.headerAlignment === 'left' ? 'left' : 'center',
    layoutPreset: VALID_LAYOUTS.has(config.layoutPreset) ? config.layoutPreset : 'FORMAL_TABLE',
    footerNote: clampStr(config.footerNote, 1000, ''),
    preparedByLabel: clampStr(config.preparedByLabel, 200, 'Prepared By'),
    approvedByLabel: clampStr(config.approvedByLabel, 200, 'Approved By'),
    showAttendeeList: Boolean(config.showAttendeeList),
    showSummarySection: Boolean(config.showSummarySection),
    showSignatories: Boolean(config.showSignatories),
    updatedAtIso: new Date().toISOString()
  };

  if (!forUpdate) {
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();

  if (typeof config.headerImageDataUrl === 'string') {
    payload.headerImageDataUrl = clampStr(config.headerImageDataUrl, 500000);
  } else if (forUpdate) {
    payload.headerImageDataUrl = '';
  }
  if (typeof config.headerImageName === 'string') {
    payload.headerImageName = clampStr(config.headerImageName, 300);
  } else if (forUpdate) {
    payload.headerImageName = '';
  }
  if (typeof config.headerHtmlContent === 'string') {
    payload.headerHtmlContent = clampStr(config.headerHtmlContent, 200000);
  } else if (forUpdate) {
    payload.headerHtmlContent = '';
  }
  if (typeof config.headerHtmlFileName === 'string') {
    payload.headerHtmlFileName = clampStr(config.headerHtmlFileName, 300);
  } else if (forUpdate) {
    payload.headerHtmlFileName = '';
  }
  if (typeof config.customFormatContent === 'string') {
    payload.customFormatContent = clampStr(config.customFormatContent, 200000);
  } else if (forUpdate) {
    payload.customFormatContent = '';
  }
  if (typeof config.customFormatFileName === 'string') {
    payload.customFormatFileName = clampStr(config.customFormatFileName, 300);
  } else if (forUpdate) {
    payload.customFormatFileName = '';
  }

  return payload;
};

const buildAppPrefsPayload = (
  prefs: AppPrefsRecord,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeTimer =
    prefs.activeTimer &&
    typeof prefs.activeTimer === 'object' &&
    typeof prefs.activeTimer.taskId === 'string' &&
    prefs.activeTimer.taskId.trim().length > 0
      ? {
          taskId: sanitizeId(prefs.activeTimer.taskId, 'TASK'),
          startedAtIso: clampStr(prefs.activeTimer.startedAtIso, 64, new Date().toISOString()),
          startTimeHHMM: clampStr(prefs.activeTimer.startTimeHHMM, 16, '09:00')
        }
      : null;

  const safeAssignees = Array.isArray(prefs.assigneeDirectory)
    ? prefs.assigneeDirectory
        .filter(
          (c) =>
            c &&
            typeof c === 'object' &&
            ((typeof c.email === 'string' && c.email.trim().length > 0) ||
              (typeof c.phone === 'string' && c.phone.trim().length > 0) ||
              (typeof c.name === 'string' && c.name.trim().length > 0))
        )
        .slice(0, 500)
        .map((c) =>
          stripUndefinedDeep({
            id: sanitizeId(c.id || `asgn_${Date.now()}`, 'ASGN'),
            name: clampStr(c.name, 120).trim() || clampStr(c.email, 120).split('@')[0] || 'Staff',
            email: typeof c.email === 'string' ? clampStr(c.email, 160).trim() : '',
            ...(typeof c.phone === 'string' && c.phone.trim() ? { phone: clampStr(c.phone, 40).trim() } : {}),
            ...(typeof c.department === 'string' && c.department.trim()
              ? { department: clampStr(c.department, 100).trim() }
              : {}),
            ...(typeof c.designation === 'string' && c.designation.trim()
              ? { designation: clampStr(c.designation, 100).trim() }
              : {}),
            ...(typeof c.whatsappEnabled === 'boolean' ? { whatsappEnabled: c.whatsappEnabled } : {}),
            ...(typeof c.notes === 'string' && c.notes.trim() ? { notes: clampStr(c.notes, 300).trim() } : {})
          })
        )
    : [];

  const safeCustomCategories = Array.isArray(prefs.customCategories)
    ? prefs.customCategories
        .filter((c) => c && typeof c === 'object' && typeof c.id === 'string' && typeof c.label === 'string')
        .slice(0, 100)
        .map((c) => ({
          id: sanitizeCategoryId(c.id),
          label: clampStr(c.label, 80).trim() || c.id
        }))
    : undefined;

  const safePersonalSubTabs = Array.isArray(prefs.personalSubTabs)
    ? prefs.personalSubTabs
        .filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
        .slice(0, 100)
        .map((t) => ({
          id: sanitizeId(t.id, 'SUBTAB'),
          name: clampStr(t.name, 80).trim() || 'Untitled Tab',
          ...(typeof t.description === 'string' && t.description.trim()
            ? { description: clampStr(t.description, 160).trim() }
            : {}),
          ...(typeof t.createdAt === 'string' ? { createdAt: clampStr(t.createdAt, 64) } : {})
        }))
    : undefined;

  const payload: Record<string, unknown> = {
    isDarkMode: Boolean(prefs.isDarkMode),
    activeTimer: safeTimer,
    assigneeDirectory: safeAssignees
  };
  if (safeCustomCategories) {
    payload.customCategories = safeCustomCategories;
  }
  if (safePersonalSubTabs) {
    payload.personalSubTabs = safePersonalSubTabs;
  }

  if (prefs.whatsappBirthdayConfig && typeof prefs.whatsappBirthdayConfig === 'object') {
    const wc = prefs.whatsappBirthdayConfig;
    const safeTemplates = Array.isArray(wc.templates)
      ? wc.templates
          .filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.body === 'string')
          .slice(0, 20)
          .map((t) => ({
            id: sanitizeId(t.id, 'WHTPL'),
            name: clampStr(t.name, 80).trim() || 'Birthday Template',
            body: clampStr(t.body, 1500),
            ...(typeof t.isDefault === 'boolean' ? { isDefault: t.isDefault } : {})
          }))
      : [];
    const safeLogs = Array.isArray(wc.deliveryLogs)
      ? wc.deliveryLogs
          .filter((l) => l && typeof l === 'object' && typeof l.id === 'string')
          .slice(0, 100)
          .map((l) => ({
            id: sanitizeId(l.id, 'WHLOG'),
            reminderId: clampStr(l.reminderId, 128),
            personName: clampStr(l.personName, 200),
            recipientNumber: clampStr(l.recipientNumber, 64),
            year: typeof l.year === 'number' && Number.isFinite(l.year) ? l.year : new Date().getFullYear(),
            message: clampStr(l.message, 1500),
            status: l.status === 'SENT' || l.status === 'OPENED_WEB' || l.status === 'FAILED' ? l.status : 'SENT',
            provider: l.provider === 'WHATSAPP_CLOUD_API' ? 'WHATSAPP_CLOUD_API' : 'WA_ME_LINK',
            sentAtIso: clampStr(l.sentAtIso, 64, new Date().toISOString()),
            ...(typeof l.error === 'string' && l.error ? { error: clampStr(l.error, 300) } : {})
          }))
      : [];

    payload.whatsappBirthdayConfig = {
      enabled: Boolean(wc.enabled),
      senderWhatsAppNumber: clampStr(wc.senderWhatsAppNumber, 64).trim(),
      senderName: clampStr(wc.senderName, 120).trim(),
      defaultCountryCode: clampStr(wc.defaultCountryCode, 8, '91').replace(/\D/g, '') || '91',
      sendTime: clampStr(wc.sendTime, 16, '09:00'),
      timezone: clampStr(wc.timezone, 64, 'Asia/Kolkata'),
      activeTemplateId: clampStr(wc.activeTemplateId, 128),
      templates: safeTemplates,
      ...(typeof wc.taskReminderTemplate === 'string' && wc.taskReminderTemplate.trim()
        ? { taskReminderTemplate: clampStr(wc.taskReminderTemplate, 1500) }
        : {}),
      ...(typeof wc.followUpReminderTemplate === 'string' && wc.followUpReminderTemplate.trim()
        ? { followUpReminderTemplate: clampStr(wc.followUpReminderTemplate, 1500) }
        : {}),
      deliveryLogs: safeLogs,
      updatedAt: new Date().toISOString()
    };
  }

  if (Array.isArray(prefs.brandEquityLogs)) {
    payload.brandEquityLogs = prefs.brandEquityLogs
      .filter(
        (l) =>
          l &&
          typeof l === 'object' &&
          typeof l.id === 'string' &&
          typeof l.taskDefId === 'string' &&
          typeof l.monthKey === 'string'
      )
      .slice(0, 1000)
      .map((l) => ({
        id: sanitizeId(l.id, 'BELOG'),
        taskDefId: clampStr(l.taskDefId, 128),
        monthKey: clampStr(l.monthKey, 16),
        slotKey: clampStr(l.slotKey, 32, 'MONTHLY'),
        completedDate: clampStr(l.completedDate, 32),
        completedAtIso: clampStr(l.completedAtIso, 64, new Date().toISOString()),
        ...(typeof l.note === 'string' && l.note.trim()
          ? { note: clampStr(l.note.trim(), 500) }
          : {})
      }));
  }

  if (!forUpdate) {
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();

  return payload;
};

const buildReminderPayload = (
  reminder: ReminderItem,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(reminder.id, 'REM');
  const type: ReminderType = VALID_REMINDER_TYPES.has(reminder.type) ? reminder.type : 'BIRTHDAY';
  const recurrence: ReminderRecurrence = VALID_REMINDER_RECURRENCES.has(reminder.recurrence)
    ? reminder.recurrence
    : type === 'BIRTHDAY' || type === 'SPECIAL_DAY'
    ? 'YEARLY'
    : type === 'BILL'
    ? 'MONTHLY'
    : 'NONE';
  const personName = typeof reminder.personName === 'string' ? clampStr(reminder.personName, 200).trim() : '';
  const fallbackTitle = type === 'BIRTHDAY' && personName ? `${personName}'s Birthday` : type === 'BILL' ? 'Bill Reminder' : 'Reminder';
  const title = clampStr(reminder.title, 300).trim() || fallbackTitle;
  const date = clampStr(reminder.date, 32).trim() || new Date().toISOString().split('T')[0];

  const payload: Record<string, unknown> = {
    type,
    title,
    date,
    recurrence
  };

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();

  if (typeof reminder.personName === 'string') payload.personName = clampStr(reminder.personName, 200);
  if (typeof reminder.relation === 'string') payload.relation = clampStr(reminder.relation, 120);
  if (typeof reminder.billCategory === 'string') payload.billCategory = clampStr(reminder.billCategory, 100);
  if (typeof reminder.amount === 'string') payload.amount = clampStr(reminder.amount, 64);
  if (typeof reminder.consumerNumber === 'string') payload.consumerNumber = clampStr(reminder.consumerNumber, 120);
  if (typeof reminder.endDate === 'string') payload.endDate = clampStr(reminder.endDate, 32);
  if (typeof reminder.time === 'string') payload.time = clampStr(reminder.time, 16);
  if (typeof reminder.allDay === 'boolean') payload.allDay = reminder.allDay;
  if (typeof reminder.popupMinutesBefore === 'number' && Number.isFinite(reminder.popupMinutesBefore)) {
    payload.popupMinutesBefore = reminder.popupMinutesBefore;
  }
  if (typeof reminder.sendEmailReminder === 'boolean') {
    payload.sendEmailReminder = reminder.sendEmailReminder;
  }
  if (typeof reminder.phone === 'string') payload.phone = clampStr(reminder.phone, 64);
  if (typeof reminder.whatsappNumber === 'string') {
    payload.whatsappNumber = clampStr(reminder.whatsappNumber, 64);
  } else if (forUpdate && reminder.whatsappNumber === undefined) {
    payload.whatsappNumber = '';
  }
  if (typeof reminder.whatsappAutoSend === 'boolean') {
    payload.whatsappAutoSend = reminder.whatsappAutoSend;
  }
  if (typeof reminder.lastWhatsappSentYear === 'number' && Number.isFinite(reminder.lastWhatsappSentYear)) {
    payload.lastWhatsappSentYear = reminder.lastWhatsappSentYear;
  }
  if (typeof reminder.lastWhatsappSentAt === 'string') {
    payload.lastWhatsappSentAt = clampStr(reminder.lastWhatsappSentAt, 64);
  }
  if (typeof reminder.email === 'string') payload.email = clampStr(reminder.email, 320);
  if (typeof reminder.notes === 'string') payload.notes = clampStr(reminder.notes, 5000);
  if (typeof reminder.isCompleted === 'boolean') payload.isCompleted = reminder.isCompleted;
  if (typeof reminder.googleCalendarEventId === 'string') {
    payload.googleCalendarEventId = clampStr(reminder.googleCalendarEventId, 256);
  }
  if (typeof reminder.googleCalendarLink === 'string') {
    payload.googleCalendarLink = clampStr(reminder.googleCalendarLink, 1000);
  }
  if (typeof reminder.googleSyncedAt === 'string') {
    payload.googleSyncedAt = clampStr(reminder.googleSyncedAt, 64);
  }
  if (typeof reminder.personalSubTabId === 'string') {
    payload.personalSubTabId = clampStr(reminder.personalSubTabId, 128);
  } else if (forUpdate && reminder.personalSubTabId === undefined) {
    payload.personalSubTabId = '';
  }
  if (typeof reminder.createdAt === 'string') {
    payload.createdAtIso = clampStr(reminder.createdAt, 64);
  }
  payload.updatedAtIso =
    typeof reminder.updatedAt === 'string' && reminder.updatedAt
      ? clampStr(reminder.updatedAt, 64)
      : new Date().toISOString();

  return payload;
};

const getRequiredUid = (): string => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in to save data to Firebase.');
  }
  return user.uid;
};

// ============================================================================
// 6. Firebase Authentication Helpers (Email/Password + Google Sign-In)
// ============================================================================
export const registerWithEmailPassword = async (
  displayName: string,
  email: string,
  password: string
): Promise<User> => {
  const cleanEmail = email.trim();
  const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'User';
  const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(result.user, { displayName: cleanName }).catch(() => {});
  await sendEmailVerification(result.user).catch(() => {});
  await upsertUserProfile({
    ...result.user,
    displayName: cleanName
  } as User).catch(() => {});
  return result.user;
};

export const loginWithEmailPassword = async (
  email: string,
  password: string
): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  await upsertUserProfile(result.user).catch(() => {});
  return result.user;
};

export const resetPasswordByEmail = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email.trim());
};

export const signInWithGoogleAccessToken = async (accessToken: string): Promise<User> => {
  const credential = GoogleAuthProvider.credential(null, accessToken);
  const result = await signInWithCredential(auth, credential);
  await upsertUserProfile(result.user).catch(() => {});
  return result.user;
};

export const signInWithGoogle = async (): Promise<{ user: User; accessToken: string | null }> => {
  const result = await signInWithPopup(auth, googleProvider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(result);
  await upsertUserProfile(result.user).catch(() => {});
  return {
    user: result.user,
    accessToken: oauthCred?.accessToken || null
  };
};

export const signOutFromFirebase = async (): Promise<void> => {
  resetKnownDocumentCache();
  await signOut(auth);
};

export const subscribeToAuthState = (callback: (user: User | null) => void) => {
  return onAuthStateChanged(auth, callback);
};

export const upsertUserProfile = async (user: User): Promise<void> => {
  const path = `${USERS_COLLECTION}/${user.uid}`;
  const docRef = doc(db, USERS_COLLECTION, user.uid);
  try {
    const snap = await getDoc(docRef);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'User', 200);
    const email = clampStr(user.email || '', 320);
    const photoURL = user.photoURL ? clampStr(user.photoURL, 1000) : undefined;

    if (!snap.exists()) {
      const createPayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (photoURL) createPayload.photoURL = photoURL;
      await setDoc(docRef, createPayload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp()
      };
      if (photoURL) updatePayload.photoURL = photoURL;
      await updateDoc(docRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

// ============================================================================
// 7. Tasks Collection CRUD & Real-Time Listener
// ============================================================================
const mapDocToTask = (id: string, data: Record<string, any>): Task => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = data;
  return {
    id,
    ...rest
  } as Task;
};

export const subscribeToTasks = (
  uid: string,
  onUpdate: (tasks: Task[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, TASKS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const tasks: Task[] = [];
      knownTaskIds.clear();
      snapshot.forEach((docSnap) => {
        knownTaskIds.add(docSnap.id);
        tasks.push(mapDocToTask(docSnap.id, docSnap.data()));
      });
      onUpdate(tasks);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, TASKS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const fetchAllTasksOnce = async (uid?: string): Promise<Task[]> => {
  const ownerId = uid || getRequiredUid();
  try {
    const q = query(collection(db, TASKS_COLLECTION), where('ownerId', '==', ownerId));
    const snapshot = await getDocs(q);
    const tasks: Task[] = [];
    snapshot.forEach((docSnap) => {
      knownTaskIds.add(docSnap.id);
      tasks.push(mapDocToTask(docSnap.id, docSnap.data()));
    });
    return tasks;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TASKS_COLLECTION);
  }
};

export const saveTaskToDb = async (task: Task): Promise<void> => {
  if (!task.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(task.id, 'TASK');
  const path = `${TASKS_COLLECTION}/${safeId}`;
  const taskRef = doc(db, TASKS_COLLECTION, safeId);

  try {
    let exists = knownTaskIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(taskRef);
      exists = snap.exists();
    }

    if (exists) {
      const payload = buildTaskPayload({ ...task, id: safeId }, ownerId, true);
      await updateDoc(taskRef, payload);
      knownTaskIds.add(safeId);
    } else {
      const payload = buildTaskPayload({ ...task, id: safeId }, ownerId, false);
      await setDoc(taskRef, payload);
      knownTaskIds.add(safeId);
    }
  } catch (error) {
    handleFirestoreError(error, knownTaskIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const batchSaveTasksToDb = async (tasks: Task[]): Promise<number> => {
  if (!tasks || tasks.length === 0) return 0;
  const ownerId = getRequiredUid();

  try {
    // Refresh existing task IDs once to accurately dispatch set vs update
    const existingTasks = await fetchAllTasksOnce(ownerId);
    const existingSet = new Set(existingTasks.map((t) => t.id));

    const BATCH_SIZE = 400;
    let count = 0;

    for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
      const chunk = tasks.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);

      for (const task of chunk) {
        if (task && task.id) {
          const safeId = sanitizeId(task.id, 'TASK');
          const taskRef = doc(db, TASKS_COLLECTION, safeId);
          if (existingSet.has(safeId)) {
            batch.update(taskRef, buildTaskPayload({ ...task, id: safeId }, ownerId, true));
          } else {
            batch.set(taskRef, buildTaskPayload({ ...task, id: safeId }, ownerId, false));
            existingSet.add(safeId);
          }
          knownTaskIds.add(safeId);
          count++;
        }
      }

      await batch.commit();
    }

    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, TASKS_COLLECTION);
  }
};

export const deleteTaskFromDb = async (taskId: string): Promise<void> => {
  if (!taskId) return;
  getRequiredUid();
  const safeId = sanitizeId(taskId, 'TASK');
  const path = `${TASKS_COLLECTION}/${safeId}`;
  try {
    const taskRef = doc(db, TASKS_COLLECTION, safeId);
    await deleteDoc(taskRef);
    knownTaskIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const clearAllTasksFromDb = async (tasks?: Task[]): Promise<void> => {
  const ownerId = getRequiredUid();
  try {
    const tasksToDelete = tasks && tasks.length > 0 ? tasks : await fetchAllTasksOnce(ownerId);
    const BATCH_SIZE = 400;

    for (let i = 0; i < tasksToDelete.length; i += BATCH_SIZE) {
      const chunk = tasksToDelete.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const t of chunk) {
        if (t.id) {
          const safeId = sanitizeId(t.id, 'TASK');
          batch.delete(doc(db, TASKS_COLLECTION, safeId));
          knownTaskIds.delete(safeId);
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, TASKS_COLLECTION);
  }
};

// ============================================================================
// 8. Meeting Notes (MoM) Collection CRUD & Real-Time Listener
// ============================================================================
const mapDocToMeeting = (id: string, data: Record<string, any>): MeetingNote => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, createdAtIso, updatedAtIso, ...rest } = data;
  return {
    id,
    ...rest,
    createdAt: typeof createdAtIso === 'string' ? createdAtIso : new Date().toISOString(),
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : new Date().toISOString()
  } as MeetingNote;
};

export const subscribeToMeetings = (
  uid: string,
  onUpdate: (meetings: MeetingNote[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, MEETINGS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const meetings: MeetingNote[] = [];
      knownMeetingIds.clear();
      snapshot.forEach((docSnap) => {
        knownMeetingIds.add(docSnap.id);
        meetings.push(mapDocToMeeting(docSnap.id, docSnap.data()));
      });
      meetings.sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
      onUpdate(meetings);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, MEETINGS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const fetchAllMeetingsOnce = async (uid?: string): Promise<MeetingNote[]> => {
  const ownerId = uid || getRequiredUid();
  try {
    const q = query(collection(db, MEETINGS_COLLECTION), where('ownerId', '==', ownerId));
    const snapshot = await getDocs(q);
    const meetings: MeetingNote[] = [];
    snapshot.forEach((docSnap) => {
      knownMeetingIds.add(docSnap.id);
      meetings.push(mapDocToMeeting(docSnap.id, docSnap.data()));
    });
    return meetings;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MEETINGS_COLLECTION);
  }
};

export const saveMeetingToDb = async (meeting: MeetingNote): Promise<void> => {
  if (!meeting.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(meeting.id, 'MOM');
  const path = `${MEETINGS_COLLECTION}/${safeId}`;
  const docRef = doc(db, MEETINGS_COLLECTION, safeId);

  try {
    let exists = knownMeetingIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }

    if (exists) {
      await updateDoc(docRef, buildMeetingPayload({ ...meeting, id: safeId }, ownerId, true));
      knownMeetingIds.add(safeId);
    } else {
      await setDoc(docRef, buildMeetingPayload({ ...meeting, id: safeId }, ownerId, false));
      knownMeetingIds.add(safeId);
    }
  } catch (error) {
    handleFirestoreError(error, knownMeetingIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const batchSaveMeetingsToDb = async (meetings: MeetingNote[]): Promise<number> => {
  if (!meetings || meetings.length === 0) return 0;
  const ownerId = getRequiredUid();

  try {
    const existingMeetings = await fetchAllMeetingsOnce(ownerId);
    const existingSet = new Set(existingMeetings.map((m) => m.id));

    const BATCH_SIZE = 400;
    let count = 0;

    for (let i = 0; i < meetings.length; i += BATCH_SIZE) {
      const chunk = meetings.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const m of chunk) {
        if (m && m.id) {
          const safeId = sanitizeId(m.id, 'MOM');
          const docRef = doc(db, MEETINGS_COLLECTION, safeId);
          if (existingSet.has(safeId)) {
            batch.update(docRef, buildMeetingPayload({ ...m, id: safeId }, ownerId, true));
          } else {
            batch.set(docRef, buildMeetingPayload({ ...m, id: safeId }, ownerId, false));
            existingSet.add(safeId);
          }
          knownMeetingIds.add(safeId);
          count++;
        }
      }
      await batch.commit();
    }

    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MEETINGS_COLLECTION);
  }
};

export const deleteMeetingFromDb = async (meetingId: string): Promise<void> => {
  if (!meetingId) return;
  getRequiredUid();
  const safeId = sanitizeId(meetingId, 'MOM');
  const path = `${MEETINGS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, MEETINGS_COLLECTION, safeId));
    knownMeetingIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// 9. MoM Template & Header Configuration (Per-User Document)
// ============================================================================
export const subscribeToMomTemplate = (
  uid: string,
  onUpdate: (config: MomTemplateConfig | null) => void,
  onError?: (err: Error) => void
) => {
  const path = `${MOM_TEMPLATES_COLLECTION}/${uid}`;
  const docRef = doc(db, MOM_TEMPLATES_COLLECTION, uid);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        knownMomTemplateExists = true;
        const { ownerId: _o, createdAt: _c, updatedAt: _u, updatedAtIso, ...rest } = docSnap.data();
        onUpdate({
          ...rest,
          updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : undefined
        } as MomTemplateConfig);
      } else {
        knownMomTemplateExists = false;
        onUpdate(null);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveMomTemplateToDb = async (config: MomTemplateConfig): Promise<void> => {
  const ownerId = getRequiredUid();
  const path = `${MOM_TEMPLATES_COLLECTION}/${ownerId}`;
  const docRef = doc(db, MOM_TEMPLATES_COLLECTION, ownerId);

  try {
    let exists = knownMomTemplateExists;
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }

    if (exists) {
      await updateDoc(docRef, buildMomTemplatePayload(config, ownerId, true));
      knownMomTemplateExists = true;
    } else {
      await setDoc(docRef, buildMomTemplatePayload(config, ownerId, false));
      knownMomTemplateExists = true;
    }
  } catch (error) {
    handleFirestoreError(error, knownMomTemplateExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

// ============================================================================
// 10. Workspace Preferences (Theme, Active Timer & Assignee Email Directory)
// ============================================================================
export const subscribeToAppPrefs = (
  uid: string,
  onUpdate: (prefs: AppPrefsRecord | null) => void,
  onError?: (err: Error) => void
) => {
  const path = `${APP_PREFS_COLLECTION}/${uid}`;
  const docRef = doc(db, APP_PREFS_COLLECTION, uid);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        knownAppPrefsExists = true;
        const { ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = docSnap.data();
        onUpdate(rest as AppPrefsRecord);
      } else {
        knownAppPrefsExists = false;
        onUpdate(null);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveAppPrefsToDb = async (prefs: AppPrefsRecord): Promise<void> => {
  const ownerId = getRequiredUid();
  const path = `${APP_PREFS_COLLECTION}/${ownerId}`;
  const docRef = doc(db, APP_PREFS_COLLECTION, ownerId);

  try {
    let exists = knownAppPrefsExists;
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }

    if (exists) {
      await updateDoc(docRef, buildAppPrefsPayload(prefs, ownerId, true));
      knownAppPrefsExists = true;
    } else {
      await setDoc(docRef, buildAppPrefsPayload(prefs, ownerId, false));
      knownAppPrefsExists = true;
    }
  } catch (error) {
    handleFirestoreError(error, knownAppPrefsExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

// ============================================================================
// 11. Birthday & General Reminders Collection CRUD & Real-Time Listener
// ============================================================================
const mapDocToReminder = (id: string, data: Record<string, any>): ReminderItem => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, createdAtIso, updatedAtIso, ...rest } = data;
  return {
    id,
    ...rest,
    createdAt: typeof createdAtIso === 'string' ? createdAtIso : new Date().toISOString(),
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : new Date().toISOString()
  } as ReminderItem;
};

export const subscribeToReminders = (
  uid: string,
  onUpdate: (reminders: ReminderItem[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, REMINDERS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const reminders: ReminderItem[] = [];
      knownReminderIds.clear();
      snapshot.forEach((docSnap) => {
        knownReminderIds.add(docSnap.id);
        reminders.push(mapDocToReminder(docSnap.id, docSnap.data()));
      });
      onUpdate(reminders);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, REMINDERS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const fetchAllRemindersOnce = async (uid?: string): Promise<ReminderItem[]> => {
  const ownerId = uid || getRequiredUid();
  try {
    const q = query(collection(db, REMINDERS_COLLECTION), where('ownerId', '==', ownerId));
    const snapshot = await getDocs(q);
    const reminders: ReminderItem[] = [];
    snapshot.forEach((docSnap) => {
      knownReminderIds.add(docSnap.id);
      reminders.push(mapDocToReminder(docSnap.id, docSnap.data()));
    });
    return reminders;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, REMINDERS_COLLECTION);
  }
};

export const saveReminderToDb = async (reminder: ReminderItem): Promise<void> => {
  if (!reminder.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(reminder.id, 'REM');
  const path = `${REMINDERS_COLLECTION}/${safeId}`;
  const docRef = doc(db, REMINDERS_COLLECTION, safeId);

  try {
    let exists = knownReminderIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }

    if (exists) {
      await updateDoc(docRef, buildReminderPayload({ ...reminder, id: safeId }, ownerId, true));
      knownReminderIds.add(safeId);
    } else {
      await setDoc(docRef, buildReminderPayload({ ...reminder, id: safeId }, ownerId, false));
      knownReminderIds.add(safeId);
    }
  } catch (error) {
    handleFirestoreError(error, knownReminderIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const batchSaveRemindersToDb = async (reminders: ReminderItem[]): Promise<number> => {
  if (!reminders || reminders.length === 0) return 0;
  const ownerId = getRequiredUid();

  try {
    const existingReminders = await fetchAllRemindersOnce(ownerId);
    const existingSet = new Set(existingReminders.map((r) => r.id));

    const BATCH_SIZE = 400;
    let count = 0;

    for (let i = 0; i < reminders.length; i += BATCH_SIZE) {
      const chunk = reminders.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const r of chunk) {
        if (r && r.id) {
          const safeId = sanitizeId(r.id, 'REM');
          const docRef = doc(db, REMINDERS_COLLECTION, safeId);
          if (existingSet.has(safeId)) {
            batch.update(docRef, buildReminderPayload({ ...r, id: safeId }, ownerId, true));
          } else {
            batch.set(docRef, buildReminderPayload({ ...r, id: safeId }, ownerId, false));
            existingSet.add(safeId);
          }
          knownReminderIds.add(safeId);
          count++;
        }
      }
      await batch.commit();
    }

    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, REMINDERS_COLLECTION);
  }
};

export const deleteReminderFromDb = async (reminderId: string): Promise<void> => {
  if (!reminderId) return;
  getRequiredUid();
  const safeId = sanitizeId(reminderId, 'REM');
  const path = `${REMINDERS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, REMINDERS_COLLECTION, safeId));
    knownReminderIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const getCurrentUserIdToken = async (): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
};

// ============================================================================
// 12. Habits Collection CRUD & Real-Time Listener
// ============================================================================
const VALID_HABIT_SCHEDULES = new Set<HabitScheduleType>(['DAILY', 'WEEKLY', 'CUSTOM']);
const VALID_HABIT_STATUSES = new Set<HabitStatus>(['ACTIVE', 'PAUSED', 'ARCHIVED']);
const VALID_HABIT_LOG_STATUSES = new Set<HabitLogStatus>(['COMPLETED', 'SKIPPED', 'MISSED']);

const sanitizeDays = (days: unknown): number[] => {
  if (!Array.isArray(days)) return [0, 1, 2, 3, 4, 5, 6];
  const unique = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
  return unique.slice(0, 7);
};

const buildHabitPayload = (
  habit: HabitItem,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(habit.id, 'HAB');
  const scheduleType: HabitScheduleType = VALID_HABIT_SCHEDULES.has(habit.scheduleType)
    ? habit.scheduleType
    : 'DAILY';
  const status: HabitStatus = VALID_HABIT_STATUSES.has(habit.status) ? habit.status : 'ACTIVE';
  const targetFreq = Number.isFinite(habit.targetFrequency)
    ? Math.max(1, Math.min(100, Math.round(habit.targetFrequency)))
    : 1;

  const payload: Record<string, unknown> = {
    name: clampStr(habit.name, 200).trim() || 'Untitled Habit',
    description: clampStr(habit.description || '', 2000),
    category: clampStr(habit.category || 'Health & Fitness', 80),
    icon: clampStr(habit.icon || 'Sparkles', 64),
    color: clampStr(habit.color || '#0284c7', 32),
    startDate: clampStr(habit.startDate, 32, new Date().toISOString().split('T')[0]),
    targetFrequency: targetFreq,
    scheduleType,
    specificDays: sanitizeDays(habit.specificDays),
    reminderEnabled: Boolean(habit.reminderEnabled),
    status,
    soundEnabled: habit.soundEnabled !== false,
    updatedAtIso: new Date().toISOString()
  };

  if (typeof habit.reminderTime === 'string') payload.reminderTime = clampStr(habit.reminderTime, 16);
  if (typeof habit.reminderIntervalMinutes === 'number' && Number.isFinite(habit.reminderIntervalMinutes)) {
    payload.reminderIntervalMinutes = Math.max(5, Math.min(1440, Math.round(habit.reminderIntervalMinutes)));
  }
  if (typeof habit.startTime === 'string') payload.startTime = clampStr(habit.startTime, 16);
  if (typeof habit.endTime === 'string') payload.endTime = clampStr(habit.endTime, 16);
  if (typeof habit.goalDurationDays === 'number' && Number.isFinite(habit.goalDurationDays)) {
    payload.goalDurationDays = Math.max(1, Math.min(3650, Math.round(habit.goalDurationDays)));
  }

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAtIso = typeof habit.createdAt === 'string' ? clampStr(habit.createdAt, 64) : new Date().toISOString();
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();
  return payload;
};

const mapDocToHabit = (id: string, data: Record<string, any>): HabitItem => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, createdAtIso, updatedAtIso, ...rest } = data;
  return {
    id,
    ...rest,
    createdAt: typeof createdAtIso === 'string' ? createdAtIso : new Date().toISOString(),
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : new Date().toISOString()
  } as HabitItem;
};

export const subscribeToHabits = (
  uid: string,
  onUpdate: (habits: HabitItem[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, HABITS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: HabitItem[] = [];
      knownHabitIds.clear();
      snapshot.forEach((docSnap) => {
        knownHabitIds.add(docSnap.id);
        items.push(mapDocToHabit(docSnap.id, docSnap.data()));
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, HABITS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveHabitToDb = async (habit: HabitItem): Promise<void> => {
  if (!habit.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(habit.id, 'HAB');
  const path = `${HABITS_COLLECTION}/${safeId}`;
  const docRef = doc(db, HABITS_COLLECTION, safeId);
  try {
    let exists = knownHabitIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (exists) {
      await updateDoc(docRef, buildHabitPayload({ ...habit, id: safeId }, ownerId, true));
    } else {
      await setDoc(docRef, buildHabitPayload({ ...habit, id: safeId }, ownerId, false));
    }
    knownHabitIds.add(safeId);
  } catch (error) {
    handleFirestoreError(error, knownHabitIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const deleteHabitFromDb = async (habitId: string): Promise<void> => {
  if (!habitId) return;
  getRequiredUid();
  const safeId = sanitizeId(habitId, 'HAB');
  const path = `${HABITS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, HABITS_COLLECTION, safeId));
    knownHabitIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// 13. Habit Logs Collection CRUD & Real-Time Listener
// ============================================================================
const buildHabitLogPayload = (
  log: HabitLog,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(log.id, 'HLOG');
  const safeHabitId = sanitizeId(log.habitId, 'HAB');
  const status: HabitLogStatus = VALID_HABIT_LOG_STATUSES.has(log.status) ? log.status : 'COMPLETED';
  const count = Number.isFinite(log.completedCount)
    ? Math.max(0, Math.min(100, Math.round(log.completedCount)))
    : status === 'COMPLETED'
    ? 1
    : 0;

  const payload: Record<string, unknown> = {
    date: clampStr(log.date, 32, new Date().toISOString().split('T')[0]),
    status,
    completedCount: count,
    completedAtIso: clampStr(log.completedAtIso || new Date().toISOString(), 64),
    notes: clampStr(log.notes || '', 2000),
    updatedAtIso: new Date().toISOString()
  };

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.habitId = safeHabitId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();
  return payload;
};

const mapDocToHabitLog = (id: string, data: Record<string, any>): HabitLog => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, updatedAtIso, ...rest } = data;
  return {
    id,
    ...rest,
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : new Date().toISOString()
  } as HabitLog;
};

export const subscribeToHabitLogs = (
  uid: string,
  onUpdate: (logs: HabitLog[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, HABIT_LOGS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: HabitLog[] = [];
      knownHabitLogIds.clear();
      snapshot.forEach((docSnap) => {
        knownHabitLogIds.add(docSnap.id);
        items.push(mapDocToHabitLog(docSnap.id, docSnap.data()));
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, HABIT_LOGS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveHabitLogToDb = async (log: HabitLog): Promise<void> => {
  if (!log.id || !log.habitId) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(log.id, 'HLOG');
  const path = `${HABIT_LOGS_COLLECTION}/${safeId}`;
  const docRef = doc(db, HABIT_LOGS_COLLECTION, safeId);
  try {
    let exists = knownHabitLogIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (exists) {
      await updateDoc(docRef, buildHabitLogPayload({ ...log, id: safeId }, ownerId, true));
    } else {
      await setDoc(docRef, buildHabitLogPayload({ ...log, id: safeId }, ownerId, false));
    }
    knownHabitLogIds.add(safeId);
  } catch (error) {
    handleFirestoreError(error, knownHabitLogIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const deleteHabitLogFromDb = async (logId: string): Promise<void> => {
  if (!logId) return;
  getRequiredUid();
  const safeId = sanitizeId(logId, 'HLOG');
  const path = `${HABIT_LOGS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, HABIT_LOGS_COLLECTION, safeId));
    knownHabitLogIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// 14. Water Logs Collection CRUD & Real-Time Listener
// ============================================================================
const buildWaterLogPayload = (
  log: WaterLog,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(log.id, 'WLOG');
  const amountMl = Number.isFinite(log.amountMl)
    ? Math.max(10, Math.min(5000, Math.round(log.amountMl)))
    : 250;

  const payload: Record<string, unknown> = {
    date: clampStr(log.date, 32, new Date().toISOString().split('T')[0]),
    time: clampStr(log.time, 16, '09:00'),
    amountMl,
    note: clampStr(log.note || '', 300),
    createdAtIso: clampStr(log.createdAtIso || new Date().toISOString(), 64)
  };

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();
  return payload;
};

const mapDocToWaterLog = (id: string, data: Record<string, any>): WaterLog => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = data;
  return { id, ...rest } as WaterLog;
};

export const subscribeToWaterLogs = (
  uid: string,
  onUpdate: (logs: WaterLog[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, WATER_LOGS_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WaterLog[] = [];
      knownWaterLogIds.clear();
      snapshot.forEach((docSnap) => {
        knownWaterLogIds.add(docSnap.id);
        items.push(mapDocToWaterLog(docSnap.id, docSnap.data()));
      });
      items.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, WATER_LOGS_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveWaterLogToDb = async (log: WaterLog): Promise<void> => {
  if (!log.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(log.id, 'WLOG');
  const path = `${WATER_LOGS_COLLECTION}/${safeId}`;
  const docRef = doc(db, WATER_LOGS_COLLECTION, safeId);
  try {
    let exists = knownWaterLogIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (exists) {
      await updateDoc(docRef, buildWaterLogPayload({ ...log, id: safeId }, ownerId, true));
    } else {
      await setDoc(docRef, buildWaterLogPayload({ ...log, id: safeId }, ownerId, false));
    }
    knownWaterLogIds.add(safeId);
  } catch (error) {
    handleFirestoreError(error, knownWaterLogIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const deleteWaterLogFromDb = async (logId: string): Promise<void> => {
  if (!logId) return;
  getRequiredUid();
  const safeId = sanitizeId(logId, 'WLOG');
  const path = `${WATER_LOGS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, WATER_LOGS_COLLECTION, safeId));
    knownWaterLogIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// 15. Daily Routines Collection CRUD & Real-Time Listener
// ============================================================================
const buildDailyRoutinePayload = (
  routine: DailyRoutineItem,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const safeId = sanitizeId(routine.id, 'RTN');
  const completedDates = Array.isArray(routine.completedDates)
    ? Array.from(
        new Set(
          routine.completedDates
            .filter((d): d is string => typeof d === 'string' && d.length >= 4)
            .map((d) => d.slice(0, 32))
        )
      ).slice(-400)
    : [];

  const payload: Record<string, unknown> = {
    title: clampStr(routine.title, 200).trim() || 'Routine Activity',
    time: clampStr(routine.time, 16, '08:00'),
    category: clampStr(routine.category || 'Productivity', 80),
    repeatDays: sanitizeDays(routine.repeatDays),
    reminderEnabled: Boolean(routine.reminderEnabled),
    notes: clampStr(routine.notes || '', 2000),
    completedDates,
    isActive: routine.isActive !== false,
    updatedAtIso: new Date().toISOString()
  };

  if (typeof routine.endTime === 'string') payload.endTime = clampStr(routine.endTime, 16);
  if (typeof routine.linkedHabitId === 'string') payload.linkedHabitId = clampStr(routine.linkedHabitId, 128);

  if (!forUpdate) {
    payload.id = safeId;
    payload.ownerId = ownerId;
    payload.createdAtIso = typeof routine.createdAt === 'string' ? clampStr(routine.createdAt, 64) : new Date().toISOString();
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();
  return payload;
};

const mapDocToDailyRoutine = (id: string, data: Record<string, any>): DailyRoutineItem => {
  const { ownerId: _o, createdAt: _c, updatedAt: _u, createdAtIso, updatedAtIso, ...rest } = data;
  return {
    id,
    ...rest,
    createdAt: typeof createdAtIso === 'string' ? createdAtIso : new Date().toISOString(),
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : new Date().toISOString()
  } as DailyRoutineItem;
};

export const subscribeToDailyRoutines = (
  uid: string,
  onUpdate: (routines: DailyRoutineItem[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, DAILY_ROUTINES_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DailyRoutineItem[] = [];
      knownDailyRoutineIds.clear();
      snapshot.forEach((docSnap) => {
        knownDailyRoutineIds.add(docSnap.id);
        items.push(mapDocToDailyRoutine(docSnap.id, docSnap.data()));
      });
      items.sort((a, b) => a.time.localeCompare(b.time));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, DAILY_ROUTINES_COLLECTION);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveDailyRoutineToDb = async (routine: DailyRoutineItem): Promise<void> => {
  if (!routine.id) return;
  const ownerId = getRequiredUid();
  const safeId = sanitizeId(routine.id, 'RTN');
  const path = `${DAILY_ROUTINES_COLLECTION}/${safeId}`;
  const docRef = doc(db, DAILY_ROUTINES_COLLECTION, safeId);
  try {
    let exists = knownDailyRoutineIds.has(safeId);
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (exists) {
      await updateDoc(docRef, buildDailyRoutinePayload({ ...routine, id: safeId }, ownerId, true));
    } else {
      await setDoc(docRef, buildDailyRoutinePayload({ ...routine, id: safeId }, ownerId, false));
    }
    knownDailyRoutineIds.add(safeId);
  } catch (error) {
    handleFirestoreError(error, knownDailyRoutineIds.has(safeId) ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

export const deleteDailyRoutineFromDb = async (routineId: string): Promise<void> => {
  if (!routineId) return;
  getRequiredUid();
  const safeId = sanitizeId(routineId, 'RTN');
  const path = `${DAILY_ROUTINES_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, DAILY_ROUTINES_COLLECTION, safeId));
    knownDailyRoutineIds.delete(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// ============================================================================
// 16. Habit & Water Reminder Settings (Per-User Document)
// ============================================================================
const buildHabitSettingsPayload = (
  settings: HabitSettingsDoc,
  ownerId: string,
  forUpdate: boolean
): Record<string, unknown> => {
  const water = stripUndefinedDeep({
    enabled: Boolean(settings.water?.enabled ?? true),
    dailyTargetMl: Math.max(500, Math.min(10000, Math.round(Number(settings.water?.dailyTargetMl) || 2500))),
    glassSizeMl: Math.max(50, Math.min(1500, Math.round(Number(settings.water?.glassSizeMl) || 250))),
    intervalMinutes: Math.max(5, Math.min(480, Math.round(Number(settings.water?.intervalMinutes) || 45))),
    startTime: clampStr(settings.water?.startTime, 16, '09:00'),
    endTime: clampStr(settings.water?.endTime, 16, '18:00'),
    activeDays: sanitizeDays(settings.water?.activeDays),
    soundEnabled: settings.water?.soundEnabled !== false,
    autoPauseWhenGoalReached: settings.water?.autoPauseWhenGoalReached !== false
  });

  const notifications = stripUndefinedDeep({
    inAppPopupEnabled: settings.notifications?.inAppPopupEnabled !== false,
    desktopNotificationEnabled: Boolean(settings.notifications?.desktopNotificationEnabled),
    backgroundPushEnabled: Boolean(settings.notifications?.backgroundPushEnabled),
    soundEnabled: settings.notifications?.soundEnabled !== false,
    soundVolume: Math.max(0, Math.min(1, Number(settings.notifications?.soundVolume ?? 0.6))),
    defaultSnoozeMinutes: Math.max(1, Math.min(120, Math.round(Number(settings.notifications?.defaultSnoozeMinutes) || 10))),
    quietHoursEnabled: Boolean(settings.notifications?.quietHoursEnabled),
    quietHoursStart: clampStr(settings.notifications?.quietHoursStart, 16, '22:30'),
    quietHoursEnd: clampStr(settings.notifications?.quietHoursEnd, 16, '06:30'),
    timezone: clampStr(settings.notifications?.timezone, 64, 'Asia/Kolkata'),
    dateFormat: settings.notifications?.dateFormat || 'DD/MM/YYYY',
    clockFormat: settings.notifications?.clockFormat === '24H' ? '24H' : '12H'
  });

  const snoozedReminders = Array.isArray(settings.snoozedReminders)
    ? settings.snoozedReminders.filter((s) => s && typeof s === 'object').slice(0, 100).map((s) => stripUndefinedDeep(s))
    : [];

  const notificationLogs = Array.isArray(settings.notificationLogs)
    ? settings.notificationLogs.filter((l) => l && typeof l === 'object').slice(0, 200).map((l) => stripUndefinedDeep(l))
    : [];

  const payload: Record<string, unknown> = {
    water,
    notifications,
    snoozedReminders,
    notificationLogs,
    updatedAtIso: new Date().toISOString()
  };

  if (!forUpdate) {
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  }
  payload.updatedAt = serverTimestamp();
  return payload;
};

export const subscribeToHabitSettings = (
  uid: string,
  onUpdate: (settings: HabitSettingsDoc | null) => void,
  onError?: (err: Error) => void
) => {
  const path = `${HABIT_SETTINGS_COLLECTION}/${uid}`;
  const docRef = doc(db, HABIT_SETTINGS_COLLECTION, uid);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        knownHabitSettingsExists = true;
        const { ownerId: _o, createdAt: _c, updatedAt: _u, updatedAtIso, ...rest } = docSnap.data();
        onUpdate({
          ...rest,
          updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : undefined
        } as HabitSettingsDoc);
      } else {
        knownHabitSettingsExists = false;
        onUpdate(null);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (structuredErr) {
        if (onError) onError(structuredErr as Error);
      }
    }
  );
};

export const saveHabitSettingsToDb = async (settings: HabitSettingsDoc): Promise<void> => {
  const ownerId = getRequiredUid();
  const path = `${HABIT_SETTINGS_COLLECTION}/${ownerId}`;
  const docRef = doc(db, HABIT_SETTINGS_COLLECTION, ownerId);
  try {
    let exists = knownHabitSettingsExists;
    if (!exists) {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    }
    if (exists) {
      await updateDoc(docRef, buildHabitSettingsPayload(settings, ownerId, true));
    } else {
      await setDoc(docRef, buildHabitSettingsPayload(settings, ownerId, false));
    }
    knownHabitSettingsExists = true;
  } catch (error) {
    handleFirestoreError(error, knownHabitSettingsExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
};

