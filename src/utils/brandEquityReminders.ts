import { ReminderItem, ReminderRecurrence } from '../types';
import { getLocalTodayDateStr } from './reminderUtils';

export type BrandEquityAudience = 'BOTH' | 'HODS' | 'FACULTY';
export type BrandEquityMessageFormat = 'WHATSAPP' | 'CIRCULAR';

export interface BrandEquityTaskDef {
  id: string;
  title: string;
  deadlineText: string;
  owner: string;
  audiences: BrandEquityAudience[];
  recurrence: ReminderRecurrence;
  anchorDayOfMonth?: number;
}

export const INSTITUTION_NAME = 'Sasurie College of Engineering (Autonomous)';
export const COORDINATOR_ROLE = 'Brand Equity Coordinator';

/**
 * Strict, exact list of Brand Equity tasks & deadlines for Sasurie College of Engineering (Autonomous).
 */
export const BRAND_EQUITY_TASKS: BrandEquityTaskDef[] = [
  {
    id: 'REM_BRAND_IDEA_BANK',
    title: 'Idea Bank submission',
    deadlineText: 'Every 2 weeks',
    owner: 'HoD/Dept',
    audiences: ['HODS', 'BOTH'],
    recurrence: 'BI_WEEKLY'
  },
  {
    id: 'REM_BRAND_PITCH_DAY',
    title: 'Pitch Day',
    deadlineText: '4th week of every month',
    owner: 'SAS Startup Studio',
    audiences: ['HODS', 'FACULTY', 'BOTH'],
    recurrence: 'MONTHLY',
    anchorDayOfMonth: 24
  },
  {
    id: 'REM_BRAND_HACKATHON',
    title: 'Hackathon/Ideathon',
    deadlineText: '1 per month',
    owner: 'HoD/Dept',
    audiences: ['HODS', 'BOTH'],
    recurrence: 'MONTHLY'
  },
  {
    id: 'REM_BRAND_CORP_TALK',
    title: 'Corporate Talk and Expert Seminar',
    deadlineText: 'Every 15 days / 2 weeks',
    owner: 'HoD/Dept',
    audiences: ['HODS', 'BOTH'],
    recurrence: 'BI_WEEKLY'
  },
  {
    id: 'REM_BRAND_MOU',
    title: 'MoU activity',
    deadlineText: '1 per month',
    owner: 'HoD/Dept',
    audiences: ['HODS', 'BOTH'],
    recurrence: 'MONTHLY'
  },
  {
    id: 'REM_BRAND_CONTENT_VIDEOS',
    title: 'Content videos to Branding office',
    deadlineText: 'Every 2 weeks',
    owner: 'Faculty',
    audiences: ['FACULTY', 'BOTH'],
    recurrence: 'BI_WEEKLY'
  },
  {
    id: 'REM_BRAND_SUCCESS_STORY',
    title: 'Success Story episode',
    deadlineText: '1 per month',
    owner: 'Dept + Branding Team',
    audiences: ['HODS', 'FACULTY', 'BOTH'],
    recurrence: 'MONTHLY'
  },
  {
    id: 'REM_BRAND_LINKEDIN',
    title: 'LinkedIn post and repost',
    deadlineText: 'Daily',
    owner: 'All Faculty',
    audiences: ['FACULTY', 'BOTH'],
    recurrence: 'DAILY'
  }
];

export const getDefaultBrandEquityPeriod = (mode: 'WEEK' | 'MONTH' = 'MONTH'): string => {
  const now = new Date();
  const monthYear = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  if (mode === 'MONTH') return monthYear;
  const weekOfMonth = Math.min(4, Math.ceil(now.getDate() / 7));
  return `Week ${weekOfMonth} – ${monthYear}`;
};

export const getBrandEquityTasksForAudience = (
  audience: BrandEquityAudience
): BrandEquityTaskDef[] => {
  if (audience === 'BOTH') return BRAND_EQUITY_TASKS;
  return BRAND_EQUITY_TASKS.filter((task) => task.audiences.includes(audience));
};

export const buildBrandEquityReminderMessage = (params: {
  audience: BrandEquityAudience;
  period: string;
  format: BrandEquityMessageFormat;
  selectedTaskIds?: string[];
}): string => {
  const cleanPeriod = params.period.trim() || getDefaultBrandEquityPeriod('MONTH');
  const pool = getBrandEquityTasksForAudience(params.audience);
  const items =
    params.selectedTaskIds && params.selectedTaskIds.length > 0
      ? BRAND_EQUITY_TASKS.filter((t) => params.selectedTaskIds!.includes(t.id))
      : pool;

  const salutation =
    params.audience === 'HODS'
      ? 'Dear HoDs,'
      : params.audience === 'FACULTY'
      ? 'Dear Faculty Members,'
      : 'Dear HoDs & Faculty Members,';

  const audienceLabel =
    params.audience === 'HODS'
      ? 'HoDs'
      : params.audience === 'FACULTY'
      ? 'Faculty'
      : 'HoDs & Faculty';

  if (params.format === 'WHATSAPP') {
    const bullets = items
      .map((t, i) => `${i + 1}. *${t.title}* — ${t.deadlineText} (${t.owner})`)
      .join('\n');

    return [
      `*${INSTITUTION_NAME}*`,
      `*Brand Equity Reminder – ${cleanPeriod}*`,
      `Audience: ${audienceLabel}`,
      '',
      `${salutation}`,
      `This is a kind reminder regarding our Brand Equity deliverables for *${cleanPeriod}*. Please ensure timely completion and updates for the following tasks:`,
      '',
      bullets,
      '',
      `Thank you for your continuous support in strengthening our institution's brand equity.`,
      '',
      `Regards,`,
      `*${COORDINATOR_ROLE}*`,
      `${INSTITUTION_NAME}`
    ].join('\n');
  }

  const numberedLines = items
    .map((t, i) => `${i + 1}. ${t.title}: ${t.deadlineText} (${t.owner})`)
    .join('\n');

  return [
    `Subject: Brand Equity Deliverables Reminder – ${cleanPeriod} | ${INSTITUTION_NAME}`,
    '',
    `${salutation}`,
    '',
    `Greetings from the Brand Equity Office, ${INSTITUTION_NAME}.`,
    '',
    `Please find below the Brand Equity tasks and deadlines scheduled for ${cleanPeriod}:`,
    '',
    numberedLines,
    '',
    `Kindly coordinate with your respective departments and ensure all submissions and activities are completed as per the schedule above.`,
    '',
    `Warm regards,`,
    `${COORDINATOR_ROLE}`,
    `${INSTITUTION_NAME}`
  ].join('\n');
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
