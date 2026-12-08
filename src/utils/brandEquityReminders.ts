import { RecurrencePattern, ReminderItem, ReminderRecurrence, SubCategory, Task } from '../types';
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
