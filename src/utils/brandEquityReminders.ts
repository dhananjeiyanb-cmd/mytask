import {
  BrandEquityCompletionLog,
  RecurrencePattern,
  ReminderItem,
  ReminderRecurrence,
  SubCategory,
  Task
} from '../types';
import { getLocalTodayDateStr } from './reminderUtils';

export type BrandEquityFrequency = 'DAILY' | 'BI_WEEKLY' | 'MONTHLY';

export interface BrandEquityTaskDef {
  id: string;
  taskId: string;
  title: string;
  deadlineText: string;
  owner: string;
  frequency: BrandEquityFrequency;
  recurrence: ReminderRecurrence;
  taskRecurrence: RecurrencePattern;
  subcategory: SubCategory;
  anchorDayOfMonth?: number;
}

export const INSTITUTION_NAME = 'Sasurie College of Engineering (Autonomous)';
export const COORDINATOR_ROLE = 'Brand Equity Coordinator';

export const BRAND_EQUITY_FREQUENCY_META: Record<
  BrandEquityFrequency,
  { label: string; shortLabel: string; subtitle: string }
> = {
  DAILY: {
    label: 'Daily',
    shortLabel: 'Daily',
    subtitle: 'Recurring every day'
  },
  BI_WEEKLY: {
    label: 'Bi-Weekly (Every 2 Weeks)',
    shortLabel: 'Bi-Weekly',
    subtitle: 'Recurring every 14–15 days'
  },
  MONTHLY: {
    label: 'Monthly',
    shortLabel: 'Monthly',
    subtitle: 'Recurring once every month'
  }
};

export const BRAND_EQUITY_FREQUENCY_ORDER: BrandEquityFrequency[] = [
  'DAILY',
  'BI_WEEKLY',
  'MONTHLY'
];

/**
 * Exact list of Brand Equity tasks & deadlines for Sasurie College of Engineering (Autonomous).
 */
export const BRAND_EQUITY_TASKS: BrandEquityTaskDef[] = [
  {
    id: 'REM_BRAND_LINKEDIN',
    taskId: 'TSK_BRAND_LINKEDIN',
    title: 'LinkedIn post and repost',
    deadlineText: 'Daily',
    owner: 'All Faculty',
    frequency: 'DAILY',
    recurrence: 'DAILY',
    taskRecurrence: 'DAILY',
    subcategory: 'Faculty Activities'
  },
  {
    id: 'REM_BRAND_IDEA_BANK',
    taskId: 'TSK_BRAND_IDEA_BANK',
    title: 'Idea Bank submission',
    deadlineText: 'Every 2 weeks',
    owner: 'HoD/Dept',
    frequency: 'BI_WEEKLY',
    recurrence: 'BI_WEEKLY',
    taskRecurrence: 'CUSTOM',
    subcategory: 'Ideation'
  },
  {
    id: 'REM_BRAND_CORP_TALK',
    taskId: 'TSK_BRAND_CORP_TALK',
    title: 'Corporate Talk and Expert Seminar',
    deadlineText: 'Every 15 days / 2 weeks',
    owner: 'HoD/Dept',
    frequency: 'BI_WEEKLY',
    recurrence: 'BI_WEEKLY',
    taskRecurrence: 'CUSTOM',
    subcategory: 'Industry Collaboration'
  },
  {
    id: 'REM_BRAND_CONTENT_VIDEOS',
    taskId: 'TSK_BRAND_CONTENT_VIDEOS',
    title: 'Content videos to Branding office',
    deadlineText: 'Every 2 weeks',
    owner: 'Faculty',
    frequency: 'BI_WEEKLY',
    recurrence: 'BI_WEEKLY',
    taskRecurrence: 'CUSTOM',
    subcategory: 'Faculty Activities'
  },
  {
    id: 'REM_BRAND_PITCH_DAY',
    taskId: 'TSK_BRAND_PITCH_DAY',
    title: 'Pitch Day',
    deadlineText: '4th week of every month',
    owner: 'SAS Startup Studio',
    frequency: 'MONTHLY',
    recurrence: 'MONTHLY',
    taskRecurrence: 'MONTHLY',
    subcategory: 'Startup Activities',
    anchorDayOfMonth: 24
  },
  {
    id: 'REM_BRAND_HACKATHON',
    taskId: 'TSK_BRAND_HACKATHON',
    title: 'Hackathon/Ideathon',
    deadlineText: '1 per month',
    owner: 'HoD/Dept',
    frequency: 'MONTHLY',
    recurrence: 'MONTHLY',
    taskRecurrence: 'MONTHLY',
    subcategory: 'Hackathons'
  },
  {
    id: 'REM_BRAND_MOU',
    taskId: 'TSK_BRAND_MOU',
    title: 'MoU activity',
    deadlineText: '1 per month',
    owner: 'HoD/Dept',
    frequency: 'MONTHLY',
    recurrence: 'MONTHLY',
    taskRecurrence: 'MONTHLY',
    subcategory: 'Industry Collaboration'
  },
  {
    id: 'REM_BRAND_SUCCESS_STORY',
    taskId: 'TSK_BRAND_SUCCESS_STORY',
    title: 'Success Story episode',
    deadlineText: '1 per month',
    owner: 'Dept + Branding Team',
    frequency: 'MONTHLY',
    recurrence: 'MONTHLY',
    taskRecurrence: 'MONTHLY',
    subcategory: 'Innovation Events'
  }
];

export const isBrandEquityReminderId = (id?: string): boolean => {
  return Boolean(id && id.startsWith('REM_BRAND_'));
};

export const isBrainCampusTask = (task?: Task | null): boolean => {
  if (!task) return false;
  if (task.category === 'INNOVATION_HUB') return true;
  if (task.id && task.id.startsWith('TSK_BRAND_')) return true;
  if (task.innovation) return true;
  const titleLower = (task.title || '').toLowerCase();
  return titleLower.includes('[brand equity]') || titleLower.includes('brain campus');
};

export const isBrainCampusReminder = (reminder?: ReminderItem | null): boolean => {
  if (!reminder) return false;
  if (isBrandEquityReminderId(reminder.id)) return true;
  const titleLower = (reminder.title || '').toLowerCase();
  return titleLower.includes('[brand equity]') || titleLower.includes('brain campus');
};

export const doesTaskMatchBrandEquityDef = (task: Task): BrandEquityTaskDef | undefined => {
  const titleLower = (task.title || '').toLowerCase();
  return BRAND_EQUITY_TASKS.find(
    (d) =>
      d.taskId === task.id ||
      (titleLower.includes('brand equity') && titleLower.includes(d.title.toLowerCase()))
  );
};

export const getCustomBrainCampusTasks = (tasks: Task[]): Task[] => {
  return (tasks || []).filter(
    (t) => t && !t.isArchived && isBrainCampusTask(t) && !doesTaskMatchBrandEquityDef(t)
  );
};

export const computeAnchorDateForBrandTask = (
  task: BrandEquityTaskDef,
  todayStr = getLocalTodayDateStr()
): string => {
  if (!task.anchorDayOfMonth) return todayStr;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayStr);
  if (!match) return todayStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const targetDay = task.anchorDayOfMonth;

  if (day <= targetDay) {
    return `${year}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  }
  const nextMonthDate = new Date(Date.UTC(year, month, targetDay));
  return `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0')}-${String(nextMonthDate.getUTCDate()).padStart(2, '0')}`;
};

export const buildBrandEquityReminderItem = (
  task: BrandEquityTaskDef,
  todayStr = getLocalTodayDateStr()
): ReminderItem => {
  const nowIso = new Date().toISOString();
  return {
    id: task.id,
    type: 'GENERAL',
    title: `[Brand Equity] ${task.title}`,
    date: computeAnchorDateForBrandTask(task, todayStr),
    time: '09:00',
    allDay: false,
    recurrence: task.recurrence,
    popupMinutesBefore: 60,
    sendEmailReminder: false,
    notes: `${INSTITUTION_NAME} · ${COORDINATOR_ROLE}\nTask: ${task.title}\nSchedule: ${task.deadlineText}\nResponsible: ${task.owner}`,
    isCompleted: false,
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

export const buildBrandEquityTaskItem = (
  task: BrandEquityTaskDef,
  todayStr = getLocalTodayDateStr()
): Task => {
  const anchorDate = computeAnchorDateForBrandTask(task, todayStr);
  return {
    id: task.taskId,
    title: `[Brand Equity] ${task.title}`,
    description: `${INSTITUTION_NAME} · ${COORDINATOR_ROLE}\nSchedule: ${task.deadlineText} (${BRAND_EQUITY_FREQUENCY_META[task.frequency].shortLabel})\nResponsible: ${task.owner}`,
    category: 'INNOVATION_HUB',
    subcategory: task.subcategory,
    priority: task.frequency === 'DAILY' ? 'HIGH' : 'MEDIUM',
    status: 'PENDING',
    assignedTo: task.owner,
    relatedOrganization: INSTITUTION_NAME,
    createdDate: todayStr,
    startDate: todayStr,
    dueDate: anchorDate,
    reminderDate: anchorDate,
    estimatedTimeHours: 1,
    recurrence: task.taskRecurrence,
    isArchived: false,
    notes: [],
    activityLogs: [
      {
        id: `act_${Date.now()}`,
        action: 'Created',
        description: `Added from Brand Equity Schedule (${task.deadlineText}).`,
        timestamp: new Date().toLocaleString()
      }
    ]
  };
};

export const findExistingBrandEquityReminder = (
  task: BrandEquityTaskDef,
  reminders: ReminderItem[]
): ReminderItem | undefined => {
  const byId = reminders.find((r) => r.id === task.id);
  if (byId) return byId;
  const needle = task.title.toLowerCase();
  return reminders.find(
    (r) =>
      r.title.toLowerCase().includes('brand equity') &&
      r.title.toLowerCase().includes(needle)
  );
};

export const findExistingBrandEquityTask = (
  task: BrandEquityTaskDef,
  tasks: Task[]
): Task | undefined => {
  const byId = tasks.find((t) => t.id === task.taskId);
  if (byId) return byId;
  const needle = task.title.toLowerCase();
  return tasks.find(
    (t) =>
      t.title.toLowerCase().includes('brand equity') &&
      t.title.toLowerCase().includes(needle)
  );
};

// ============================================================================
// Monthly Brand Equity Completion Tracking & Audit Helpers (e.g. Dec 2026)
// ============================================================================

export const getMonthKeyFromDateStr = (dateStr = getLocalTodayDateStr()): string => {
  const match = /^(\d{4})-(\d{2})/.exec(dateStr || '');
  if (match) return `${match[1]}-${match[2]}`;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export const formatMonthKeyLabel = (monthKey: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

export const formatMonthKeyShort = (monthKey: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

export const shiftMonthKey = (monthKey: string, deltaMonths: number): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getMonthKeyFromDateStr();
  const d = new Date(Number(match[1]), Number(match[2]) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const getDaysInMonth = (monthKey: string): number => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return 30;
  return new Date(Number(match[1]), Number(match[2]), 0).getDate();
};

export const makeBrandEquityLogId = (
  monthKey: string,
  taskDefId: string,
  slotKey: string
): string => {
  const cleanMonth = monthKey.replace(/[^0-9]/g, '');
  const cleanTask = taskDefId.replace(/[^a-zA-Z0-9_]/g, '_');
  const cleanSlot = slotKey.replace(/[^a-zA-Z0-9_]/g, '_');
  return `BELOG_${cleanMonth}_${cleanTask}_${cleanSlot}`.slice(0, 120);
};

export const getSlotLabel = (frequency: BrandEquityFrequency, slotKey: string, monthKey: string): string => {
  const daysInMonth = getDaysInMonth(monthKey);
  if (frequency === 'MONTHLY') return 'Monthly Target';
  if (frequency === 'BI_WEEKLY') {
    if (slotKey === 'CYCLE_1') return '1st Half (1–15)';
    if (slotKey === 'CYCLE_2') return `2nd Half (16–${daysInMonth})`;
    return slotKey;
  }
  return slotKey;
};

export interface BrandEquityAuditSlot {
  key: string;
  def: BrandEquityTaskDef;
  monthKey: string;
  slotKey: string;
  slotLabel: string;
  isCompleted: boolean;
  log?: BrandEquityCompletionLog;
  completedDate?: string;
  note?: string;
  /** For DAILY tasks: counts & date breakdowns across the selected month */
  dailyLoggedDates?: string[];
  dailyMissedDates?: string[];
  dailyExpectedCount?: number;
  /** Present when this slot represents a custom monthly Brain Campus task */
  isCustomTask?: boolean;
  task?: Task;
}

export interface BrandEquityMonthRecord {
  id: string;
  source: 'SCHEDULE_LOG' | 'BRAIN_CAMPUS_TASK';
  def?: BrandEquityTaskDef;
  title: string;
  frequencyLabel: string;
  slotLabel: string;
  owner: string;
  completedDate: string;
  note?: string;
  task?: Task;
  log?: BrandEquityCompletionLog;
}

export interface BrandEquityMonthAudit {
  monthKey: string;
  monthLabel: string;
  monthShortLabel: string;
  slots: BrandEquityAuditSlot[];
  completedSlots: BrandEquityAuditSlot[];
  pendingSlots: BrandEquityAuditSlot[];
  /** Every completed Brand Equity log + completed Brain Campus Brand Equity task in this month */
  completedMonthRecords: BrandEquityMonthRecord[];
  dailyLoggedCount: number;
  dailyExpectedCount: number;
  dailyMissedDates: string[];
  totalTargets: number;
  completedTargets: number;
  pendingTargets: number;
  completionPercent: number;
}

export const getBrandEquityMonthAudit = (
  monthKey: string,
  logs: BrandEquityCompletionLog[],
  tasks: Task[],
  todayStr = getLocalTodayDateStr()
): BrandEquityMonthAudit => {
  const safeLogs = Array.isArray(logs) ? logs : [];
  const monthLogs = safeLogs.filter((l) => l && l.monthKey === monthKey);
  const daysInMonth = getDaysInMonth(monthKey);
  const currentMonthKey = getMonthKeyFromDateStr(todayStr);

  // Determine how many days of the selected month have elapsed so far
  let elapsedDays = daysInMonth;
  if (monthKey > currentMonthKey) {
    elapsedDays = 0;
  } else if (monthKey === currentMonthKey) {
    const dayNum = Number(todayStr.slice(8, 10)) || 1;
    elapsedDays = Math.min(daysInMonth, Math.max(1, dayNum));
  }

  // Helper: check if a Brain Campus Task matching a BrandEquityTaskDef was completed in this month
  const findCompletedTaskInMonth = (def: BrandEquityTaskDef): Task | undefined => {
    const needle = def.title.toLowerCase();
    return tasks.find((t) => {
      if (!t || t.status !== 'COMPLETED') return false;
      const doneDate = t.completionDate || t.dueDate || '';
      if (!doneDate.startsWith(monthKey)) return false;
      return (
        t.id === def.taskId ||
        (t.title.toLowerCase().includes('brand equity') &&
          t.title.toLowerCase().includes(needle))
      );
    });
  };

  const slots: BrandEquityAuditSlot[] = [];
  let dailyLoggedCount = 0;
  let dailyExpectedCount = elapsedDays;
  let dailyMissedDates: string[] = [];

  for (const def of BRAND_EQUITY_TASKS) {
    if (def.frequency === 'MONTHLY') {
      const log = monthLogs.find((l) => l.taskDefId === def.id && l.slotKey === 'MONTHLY');
      const doneTask = findCompletedTaskInMonth(def);
      const isCompleted = Boolean(log || doneTask);
      slots.push({
        key: `${monthKey}_${def.id}_MONTHLY`,
        def,
        monthKey,
        slotKey: 'MONTHLY',
        slotLabel: 'Monthly Target',
        isCompleted,
        log,
        completedDate: log?.completedDate || doneTask?.completionDate || doneTask?.dueDate,
        note: log?.note || (doneTask ? `Completed in Tasks (${doneTask.id})` : undefined)
      });
    } else if (def.frequency === 'BI_WEEKLY') {
      const doneTask = findCompletedTaskInMonth(def);
      const doneDay = doneTask?.completionDate
        ? Number(doneTask.completionDate.slice(8, 10))
        : 0;
      for (const cycleKey of ['CYCLE_1', 'CYCLE_2'] as const) {
        const log = monthLogs.find((l) => l.taskDefId === def.id && l.slotKey === cycleKey);
        const taskCoversCycle =
          Boolean(doneTask) &&
          ((cycleKey === 'CYCLE_1' && doneDay >= 1 && doneDay <= 15) ||
            (cycleKey === 'CYCLE_2' && doneDay >= 16));
        const isCompleted = Boolean(log || taskCoversCycle);
        slots.push({
          key: `${monthKey}_${def.id}_${cycleKey}`,
          def,
          monthKey,
          slotKey: cycleKey,
          slotLabel: getSlotLabel('BI_WEEKLY', cycleKey, monthKey),
          isCompleted,
          log,
          completedDate:
            log?.completedDate ||
            (taskCoversCycle ? doneTask?.completionDate || doneTask?.dueDate : undefined),
          note: log?.note || (taskCoversCycle && doneTask ? `Completed in Tasks (${doneTask.id})` : undefined)
        });
      }
    } else {
      // DAILY (LinkedIn post and repost)
      const taskDayLogs = monthLogs
        .filter((l) => l.taskDefId === def.id)
        .sort((a, b) => b.slotKey.localeCompare(a.slotKey));
      const loggedSet = new Set(taskDayLogs.map((l) => l.slotKey));
      const allElapsedDates: string[] = [];
      for (let d = 1; d <= elapsedDays; d++) {
        allElapsedDates.push(`${monthKey}-${String(d).padStart(2, '0')}`);
      }
      const missed = allElapsedDates.filter((d) => !loggedSet.has(d));
      const loggedDates = Array.from(loggedSet).sort((a, b) => b.localeCompare(a));

      dailyLoggedCount = loggedDates.length;
      dailyExpectedCount = elapsedDays;
      dailyMissedDates = missed;

      // Completed for the selected month if at least 1 day elapsed and all elapsed days are logged
      const isCompleted = elapsedDays > 0 && missed.length === 0;
      const latestLog = taskDayLogs[0];
      slots.push({
        key: `${monthKey}_${def.id}_DAILY`,
        def,
        monthKey,
        slotKey: todayStr.startsWith(monthKey) ? todayStr : `${monthKey}-01`,
        slotLabel:
          elapsedDays > 0
            ? `${loggedDates.length}/${elapsedDays} days logged`
            : `${loggedDates.length} days logged`,
        isCompleted,
        log: latestLog,
        completedDate: latestLog?.completedDate,
        note: latestLog?.note,
        dailyLoggedDates: loggedDates,
        dailyMissedDates: missed,
        dailyExpectedCount: elapsedDays
      });
    }
  }

  // Also include custom Brain Campus tasks as monthly repeated tasks that reset each month
  const customBrainCampusTasks = getCustomBrainCampusTasks(tasks);
  for (const task of customBrainCampusTasks) {
    const log = monthLogs.find((l) => l.taskDefId === task.id && l.slotKey === 'MONTHLY');
    const doneInMonthViaTask =
      task.status === 'COMPLETED' &&
      Boolean((task.completionDate || task.dueDate || '').startsWith(monthKey));
    const isCompleted = Boolean(log || doneInMonthViaTask);
    const customDef: BrandEquityTaskDef = {
      id: task.id,
      taskId: task.id,
      title: task.title.replace(/^\[Brand Equity\]\s*/i, ''),
      deadlineText: 'Repeats every month',
      owner: task.assignedTo || 'Brain Campus',
      frequency: 'MONTHLY',
      recurrence: 'MONTHLY',
      taskRecurrence: 'MONTHLY',
      subcategory: task.subcategory || 'Innovation Events'
    };

    slots.push({
      key: `${monthKey}_${task.id}_MONTHLY`,
      def: customDef,
      monthKey,
      slotKey: 'MONTHLY',
      slotLabel: 'Monthly Repeat',
      isCompleted,
      log,
      completedDate:
        log?.completedDate ||
        (doneInMonthViaTask ? task.completionDate || task.dueDate : undefined),
      note:
        log?.note ||
        (doneInMonthViaTask && task.notes && task.notes.length > 0 ? task.notes[0] : undefined),
      isCustomTask: true,
      task
    });
  }

  const completedSlots = slots.filter((s) => s.isCompleted);
  const pendingSlots = slots.filter((s) => !s.isCompleted);

  // Build unified list of ALL completed data under the selected month (e.g. Dec 2026)
  const completedMonthRecords: BrandEquityMonthRecord[] = [];
  const seenTaskIds = new Set<string>();

  for (const log of monthLogs) {
    const def = BRAND_EQUITY_TASKS.find((t) => t.id === log.taskDefId);
    const customTask = !def ? customBrainCampusTasks.find((t) => t.id === log.taskDefId) : undefined;
    if (customTask) seenTaskIds.add(customTask.id);
    completedMonthRecords.push({
      id: log.id,
      source: def ? 'SCHEDULE_LOG' : 'BRAIN_CAMPUS_TASK',
      def:
        def ||
        (customTask
          ? {
              id: customTask.id,
              taskId: customTask.id,
              title: customTask.title,
              deadlineText: 'Repeats every month',
              owner: customTask.assignedTo || 'Brain Campus',
              frequency: 'MONTHLY',
              recurrence: 'MONTHLY',
              taskRecurrence: 'MONTHLY',
              subcategory: customTask.subcategory || 'Innovation Events'
            }
          : undefined),
      title: def
        ? def.title
        : customTask
        ? customTask.title.replace(/^\[Brand Equity\]\s*/i, '')
        : log.taskDefId,
      frequencyLabel: def
        ? BRAND_EQUITY_FREQUENCY_META[def.frequency].shortLabel
        : 'Monthly Repeat',
      slotLabel: def ? getSlotLabel(def.frequency, log.slotKey, monthKey) : 'Monthly Repeat',
      owner: def?.owner || customTask?.assignedTo || 'Brain Campus',
      completedDate: log.completedDate || log.completedAtIso.slice(0, 10),
      note: log.note,
      task: customTask,
      log
    });
  }

  // Also pull in any completed Brain Campus / Brand Equity tasks whose completionDate falls in this month
  for (const task of tasks) {
    if (!task || task.status !== 'COMPLETED') continue;
    const doneDate = task.completionDate || task.dueDate || '';
    if (!doneDate.startsWith(monthKey)) continue;
    if (!isBrainCampusTask(task) || seenTaskIds.has(task.id)) continue;
    seenTaskIds.add(task.id);
    const matchingDef = doesTaskMatchBrandEquityDef(task);
    completedMonthRecords.push({
      id: `TASK_REC_${task.id}`,
      source: 'BRAIN_CAMPUS_TASK',
      def: matchingDef,
      title: task.title.replace(/^\[Brand Equity\]\s*/i, ''),
      frequencyLabel: matchingDef
        ? BRAND_EQUITY_FREQUENCY_META[matchingDef.frequency].shortLabel
        : 'Monthly Repeat',
      slotLabel: task.subcategory || 'Task',
      owner: task.assignedTo || matchingDef?.owner || 'Brain Campus',
      completedDate: doneDate,
      note: task.notes && task.notes.length > 0 ? task.notes[0] : task.description?.split('\n')[0],
      task
    });
  }

  completedMonthRecords.sort((a, b) => b.completedDate.localeCompare(a.completedDate));

  const totalTargets = slots.length;
  const completedTargets = completedSlots.length;
  const pendingTargets = pendingSlots.length;
  const completionPercent =
    totalTargets > 0 ? Math.round((completedTargets / totalTargets) * 100) : 0;

  return {
    monthKey,
    monthLabel: formatMonthKeyLabel(monthKey),
    monthShortLabel: formatMonthKeyShort(monthKey),
    slots,
    completedSlots,
    pendingSlots,
    completedMonthRecords,
    dailyLoggedCount,
    dailyExpectedCount,
    dailyMissedDates,
    totalTargets,
    completedTargets,
    pendingTargets,
    completionPercent
  };
};

export interface BrandEquityMonthlyOverviewRow {
  monthKey: string;
  monthLabel: string;
  monthShortLabel: string;
  totalTargets: number;
  completedTargets: number;
  pendingTargets: number;
  completedRecordsCount: number;
  completionPercent: number;
  isCurrentMonth: boolean;
}

export const getBrandEquityMonthlyOverview = (
  logs: BrandEquityCompletionLog[],
  tasks: Task[],
  centerMonthKey?: string,
  todayStr = getLocalTodayDateStr()
): BrandEquityMonthlyOverviewRow[] => {
  const currentMonthKey = getMonthKeyFromDateStr(todayStr);
  const anchor = centerMonthKey || currentMonthKey;
  const monthKeys = new Set<string>();

  // Rolling window around anchor: 2 previous months, anchor, and 2 upcoming months
  for (let delta = -2; delta <= 2; delta++) {
    monthKeys.add(shiftMonthKey(anchor, delta));
  }
  monthKeys.add(currentMonthKey);

  // Also include every month that has saved logs or completed Brain Campus tasks
  (logs || []).forEach((l) => {
    if (l && /^\d{4}-\d{2}$/.test(l.monthKey)) {
      monthKeys.add(l.monthKey);
    }
  });
  (tasks || []).forEach((t) => {
    if (!t || !isBrainCampusTask(t) || t.status !== 'COMPLETED') return;
    const d = t.completionDate || t.dueDate || '';
    if (/^\d{4}-\d{2}/.test(d)) {
      monthKeys.add(d.slice(0, 7));
    }
  });

  return Array.from(monthKeys)
    .sort((a, b) => b.localeCompare(a))
    .map((mk) => {
      const audit = getBrandEquityMonthAudit(mk, logs, tasks, todayStr);
      return {
        monthKey: mk,
        monthLabel: audit.monthLabel,
        monthShortLabel: audit.monthShortLabel,
        totalTargets: audit.totalTargets,
        completedTargets: audit.completedTargets,
        pendingTargets: audit.pendingTargets,
        completedRecordsCount: audit.completedMonthRecords.length,
        completionPercent: audit.completionPercent,
        isCurrentMonth: mk === currentMonthKey
      };
    });
};

