import { NotificationItem, ReminderItem, ReminderRecurrence, ReminderType, Task } from '../types';

export const REMINDER_RECURRENCE_LABELS: Record<ReminderRecurrence, string> = {
  NONE: 'One-time',
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BI_WEEKLY: 'Every 2 Weeks (Fortnightly)',
  MONTHLY: 'Monthly',
  BI_MONTHLY: 'Bi-Monthly (Every 2 Months)',
  QUARTERLY: 'Quarterly (Every 3 Months)',
  HALF_YEARLY: 'Half-Yearly (Every 6 Months)',
  YEARLY: 'Yearly'
};

export const REMINDER_RECURRENCE_SHORT_LABELS: Record<ReminderRecurrence, string> = {
  NONE: 'One-time',
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BI_WEEKLY: 'Every 2 Weeks',
  MONTHLY: 'Monthly',
  BI_MONTHLY: 'Bi-Monthly',
  QUARTERLY: 'Quarterly',
  HALF_YEARLY: 'Half-Yearly',
  YEARLY: 'Yearly'
};

export const getReminderLinkedTag = (reminderId: string): string => `REMINDER:${reminderId}`;

export const extractLinkedReminderId = (relatedEvent?: string): string | null => {
  if (!relatedEvent || !relatedEvent.startsWith('REMINDER:')) return null;
  const id = relatedEvent.slice('REMINDER:'.length).trim();
  return id || null;
};

/**
 * Only GENERAL Reminders come into Tasks / Follow-ups.
 * Special Days & Birthdays are WhatsApp message/wish only; Bills stay in Bills & Calendar.
 */
export const isTaskEligibleReminder = (reminder: Pick<ReminderItem, 'type'>): boolean =>
  reminder.type === 'GENERAL';

export const findLinkedTaskForReminder = (
  tasks: Task[],
  reminderId: string
): Task | undefined => {
  const tag = getReminderLinkedTag(reminderId);
  return tasks.find((t) => !t.isArchived && t.relatedEvent === tag);
};

export const getReminderGoogleCalendarRRule = (recurrence: ReminderRecurrence): string | null => {
  switch (recurrence) {
    case 'DAILY':
      return 'RRULE:FREQ=DAILY';
    case 'WEEKLY':
      return 'RRULE:FREQ=WEEKLY';
    case 'BI_WEEKLY':
      return 'RRULE:FREQ=WEEKLY;INTERVAL=2';
    case 'MONTHLY':
      return 'RRULE:FREQ=MONTHLY';
    case 'BI_MONTHLY':
      return 'RRULE:FREQ=MONTHLY;INTERVAL=2';
    case 'QUARTERLY':
      return 'RRULE:FREQ=MONTHLY;INTERVAL=3';
    case 'HALF_YEARLY':
      return 'RRULE:FREQ=MONTHLY;INTERVAL=6';
    case 'YEARLY':
      return 'RRULE:FREQ=YEARLY';
    case 'NONE':
    default:
      return null;
  }
};

export const getLocalTodayDateStr = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseYMD = (dateStr: string): { year: number; month: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
};

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const getDaysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const formatYMD = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const addMonthsClamped = (
  anchor: { year: number; month: number; day: number },
  monthsToAdd: number
): string => {
  const zeroBasedMonth = anchor.month - 1 + monthsToAdd;
  const targetYear = anchor.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  const clampedDay = Math.min(anchor.day, getDaysInMonth(targetYear, targetMonth));
  return formatYMD(targetYear, targetMonth, clampedDay);
};

const addDaysYMD = (dateStr: string, days: number): string => {
  const p = parseYMD(dateStr);
  if (!p) return dateStr;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
};

const diffDaysUTC = (fromYMD: string, toYMD: string): number => {
  const a = parseYMD(fromYMD);
  const b = parseYMD(toYMD);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86400000);
};

const getRecurrenceMonthStep = (recurrence: ReminderRecurrence): number | null => {
  switch (recurrence) {
    case 'MONTHLY':
      return 1;
    case 'BI_MONTHLY':
      return 2;
    case 'QUARTERLY':
      return 3;
    case 'HALF_YEARLY':
      return 6;
    case 'YEARLY':
      return 12;
    default:
      return null;
  }
};

export interface BirthdayScheduleInfo {
  nextDate: string;
  daysUntil: number;
  turningAge: number | null;
  isToday: boolean;
  isTomorrow: boolean;
}

export const getNextBirthdayDate = (
  birthDateStr: string,
  referenceDateStr?: string
): BirthdayScheduleInfo => {
  const todayStr = referenceDateStr || getLocalTodayDateStr();
  const today = parseYMD(todayStr) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate()
  };
  const birth = parseYMD(birthDateStr);

  if (!birth) {
    return {
      nextDate: todayStr,
      daysUntil: 0,
      turningAge: null,
      isToday: true,
      isTomorrow: false
    };
  }

  const resolveDayForYear = (yr: number): number => {
    if (birth.month === 2 && birth.day === 29 && !isLeapYear(yr)) {
      return 28;
    }
    return birth.day;
  };

  let targetYear = today.year;
  let candidate = formatYMD(targetYear, birth.month, resolveDayForYear(targetYear));
  if (candidate < todayStr) {
    targetYear += 1;
    candidate = formatYMD(targetYear, birth.month, resolveDayForYear(targetYear));
  }

  const daysUntil = diffDaysUTC(todayStr, candidate);
  const rawAge = targetYear - birth.year;
  const turningAge = birth.year >= 1900 && rawAge > 0 && rawAge <= 130 ? rawAge : null;

  return {
    nextDate: candidate,
    daysUntil,
    turningAge,
    isToday: daysUntil === 0,
    isTomorrow: daysUntil === 1
  };
};

export const getNextMonthlyIntervalDate = (
  anchorDateStr: string,
  monthStep: number,
  referenceDateStr?: string
): { nextDate: string; daysUntil: number } => {
  const todayStr = referenceDateStr || getLocalTodayDateStr();
  const anchor = parseYMD(anchorDateStr);
  const today = parseYMD(todayStr);

  if (!anchor || !today) {
    return { nextDate: anchorDateStr || todayStr, daysUntil: 0 };
  }

  if (anchorDateStr >= todayStr) {
    return { nextDate: anchorDateStr, daysUntil: diffDaysUTC(todayStr, anchorDateStr) };
  }

  const totalMonthsDiff = (today.year - anchor.year) * 12 + (today.month - anchor.month);
  let steps = Math.max(0, Math.floor(totalMonthsDiff / monthStep));
  let candidate = addMonthsClamped(anchor, steps * monthStep);

  while (candidate < todayStr) {
    steps += 1;
    candidate = addMonthsClamped(anchor, steps * monthStep);
  }

  return {
    nextDate: candidate,
    daysUntil: diffDaysUTC(todayStr, candidate)
  };
};

export const doesReminderOccurOnDate = (
  reminder: ReminderItem,
  targetDateStr: string
): boolean => {
  const anchor = parseYMD(reminder.date);
  const target = parseYMD(targetDateStr);
  if (!anchor || !target) return false;

  // Multi-day non-recurring span check
  const hasSpan = reminder.type !== 'BIRTHDAY' && Boolean(reminder.endDate && reminder.endDate > reminder.date);
  if (hasSpan && reminder.endDate) {
    return targetDateStr >= reminder.date && targetDateStr <= reminder.endDate;
  }

  const recurrence: ReminderRecurrence =
    reminder.type === 'BIRTHDAY' ? 'YEARLY' : reminder.recurrence || 'NONE';

  if (recurrence === 'NONE') {
    return reminder.date === targetDateStr;
  }

  // Birthdays occur every year on the same month/day (even if viewing a year after DOB)
  if (reminder.type === 'BIRTHDAY') {
    const expectedDay =
      anchor.month === 2 && anchor.day === 29 && !isLeapYear(target.year) ? 28 : anchor.day;
    return target.month === anchor.month && target.day === expectedDay;
  }

  if (recurrence === 'YEARLY') {
    const expectedDay =
      anchor.month === 2 && anchor.day === 29 && !isLeapYear(target.year) ? 28 : anchor.day;
    return target.month === anchor.month && target.day === expectedDay;
  }

  // For other recurrences, only match dates on or after the anchor start date (or aligned cycles)
  const monthStep = getRecurrenceMonthStep(recurrence);
  if (monthStep !== null) {
    const monthDiff = (target.year - anchor.year) * 12 + (target.month - anchor.month);
    // Allow viewing both future and past cycles for bills, or strictly >= 0 for anchor-started schedules
    if (monthDiff < 0) return false;
    if (monthDiff % monthStep !== 0) return false;
    const expectedDay = Math.min(anchor.day, getDaysInMonth(target.year, target.month));
    return target.day === expectedDay;
  }

  const dayDiff = diffDaysUTC(reminder.date, targetDateStr);
  if (dayDiff < 0) return false;

  if (recurrence === 'DAILY') {
    return true;
  }
  if (recurrence === 'WEEKLY') {
    return dayDiff % 7 === 0;
  }
  if (recurrence === 'BI_WEEKLY') {
    return dayDiff % 14 === 0;
  }

  return reminder.date === targetDateStr;
};

export interface ReminderOccurrenceInfo {
  nextDate: string;
  daysUntil: number;
  turningAge: number | null;
  isToday: boolean;
  isTomorrow: boolean;
  isPast: boolean;
  isOngoing: boolean;
  countdownLabel: string;
}

export const getReminderOccurrenceInfo = (
  reminder: ReminderItem,
  referenceDateStr?: string
): ReminderOccurrenceInfo => {
  const todayStr = referenceDateStr || getLocalTodayDateStr();

  if (reminder.type === 'BIRTHDAY' || reminder.recurrence === 'YEARLY') {
    const info = getNextBirthdayDate(reminder.date, todayStr);
    const countdownLabel =
      info.daysUntil === 0
        ? 'Today'
        : info.daysUntil === 1
        ? 'Tomorrow'
        : `In ${info.daysUntil} days`;
    return {
      nextDate: info.nextDate,
      daysUntil: info.daysUntil,
      turningAge: reminder.type === 'BIRTHDAY' ? info.turningAge : null,
      isToday: info.isToday,
      isTomorrow: info.isTomorrow,
      isPast: false,
      isOngoing: info.isToday,
      countdownLabel
    };
  }

  const startDate = reminder.date || todayStr;
  const endDate = reminder.endDate && reminder.endDate >= startDate ? reminder.endDate : startDate;
  const isMultiDay = endDate > startDate;

  if (!isMultiDay && reminder.recurrence && reminder.recurrence !== 'NONE') {
    const monthStep = getRecurrenceMonthStep(reminder.recurrence);
    if (monthStep !== null) {
      const next = getNextMonthlyIntervalDate(startDate, monthStep, todayStr);
      const countdownLabel =
        next.daysUntil === 0
          ? 'Due today'
          : next.daysUntil === 1
          ? 'Tomorrow'
          : `In ${next.daysUntil} days`;
      return {
        nextDate: next.nextDate,
        daysUntil: next.daysUntil,
        turningAge: null,
        isToday: next.daysUntil === 0,
        isTomorrow: next.daysUntil === 1,
        isPast: false,
        isOngoing: next.daysUntil === 0,
        countdownLabel
      };
    }

    if (reminder.recurrence === 'DAILY') {
      const nextDate = startDate >= todayStr ? startDate : todayStr;
      const daysUntil = diffDaysUTC(todayStr, nextDate);
      return {
        nextDate,
        daysUntil,
        turningAge: null,
        isToday: daysUntil === 0,
        isTomorrow: daysUntil === 1,
        isPast: false,
        isOngoing: daysUntil === 0,
        countdownLabel: daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`
      };
    }

    if (reminder.recurrence === 'WEEKLY' || reminder.recurrence === 'BI_WEEKLY') {
      const cycleDays = reminder.recurrence === 'BI_WEEKLY' ? 14 : 7;
      let nextDate = startDate;
      if (startDate < todayStr) {
        const elapsed = diffDaysUTC(startDate, todayStr);
        const rem = elapsed % cycleDays;
        nextDate = rem === 0 ? todayStr : addDaysYMD(todayStr, cycleDays - rem);
      }
      const daysUntil = diffDaysUTC(todayStr, nextDate);
      return {
        nextDate,
        daysUntil,
        turningAge: null,
        isToday: daysUntil === 0,
        isTomorrow: daysUntil === 1,
        isPast: false,
        isOngoing: daysUntil === 0,
        countdownLabel: daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`
      };
    }
  }

  if (startDate <= todayStr && endDate >= todayStr) {
    return {
      nextDate: todayStr,
      daysUntil: 0,
      turningAge: null,
      isToday: true,
      isTomorrow: false,
      isPast: false,
      isOngoing: endDate > startDate,
      countdownLabel: endDate > startDate ? 'Active today' : 'Today'
    };
  }

  const daysUntil = diffDaysUTC(todayStr, startDate);
  const isPast = daysUntil < 0;
  const countdownLabel =
    daysUntil === 1
      ? 'Tomorrow'
      : daysUntil > 1
      ? `In ${daysUntil} days`
      : daysUntil === -1
      ? 'Yesterday'
      : `${Math.abs(daysUntil)}d ago`;

  return {
    nextDate: startDate,
    daysUntil,
    turningAge: null,
    isToday: false,
    isTomorrow: daysUntil === 1,
    isPast,
    isOngoing: false,
    countdownLabel
  };
};

export const formatReminderMonthDay = (dateStr: string): string => {
  const parts = parseYMD(dateStr);
  if (!parts) return dateStr;
  const dt = new Date(parts.year, parts.month - 1, parts.day);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const formatReminderFullDate = (dateStr: string): string => {
  const parts = parseYMD(dateStr);
  if (!parts) return dateStr;
  const dt = new Date(parts.year, parts.month - 1, parts.day);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const generateReminderNotifications = (reminders: ReminderItem[]): NotificationItem[] => {
  const todayStr = getLocalTodayDateStr();
  const alerts: NotificationItem[] = [];

  for (const r of reminders) {
    if (r.isCompleted) continue;
    const info = getReminderOccurrenceInfo(r, todayStr);

    if (r.type === 'BIRTHDAY') {
      if (info.isToday) {
        const ageText = info.turningAge ? ` (turning ${info.turningAge})` : '';
        alerts.push({
          id: `rem-bday-today-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Birthday Today: ${r.personName || r.title}`,
          type: 'BIRTHDAY',
          message: `${r.personName || r.title}${ageText}${r.relation ? ` · ${r.relation}` : ''} — Send wishes today!`,
          timestamp: 'Today',
          isRead: false,
          severity: 'warning'
        });
      } else if (info.daysUntil > 0 && info.daysUntil <= 3) {
        const ageText = info.turningAge ? ` (turning ${info.turningAge})` : '';
        alerts.push({
          id: `rem-bday-soon-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Upcoming Birthday: ${r.personName || r.title}`,
          type: 'BIRTHDAY',
          message: `${info.countdownLabel} (${formatReminderMonthDay(info.nextDate)})${ageText}${r.relation ? ` · ${r.relation}` : ''}`,
          timestamp: info.countdownLabel,
          isRead: false,
          severity: 'info'
        });
      }
    } else if (r.type === 'SPECIAL_DAY') {
      if (info.isToday) {
        alerts.push({
          id: `rem-spl-today-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Special Day Today: ${r.title}`,
          type: 'SPECIAL_DAY',
          message: `${r.relation ? `${r.relation} · ` : ''}${r.notes ? r.notes.slice(0, 90) : 'Marked as a Special Day today!'}`,
          timestamp: 'Today',
          isRead: false,
          severity: 'warning'
        });
      } else if (info.daysUntil > 0 && info.daysUntil <= 3) {
        alerts.push({
          id: `rem-spl-soon-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Upcoming Special Day: ${r.title}`,
          type: 'SPECIAL_DAY',
          message: `${info.countdownLabel} (${formatReminderMonthDay(info.nextDate)})${r.relation ? ` · ${r.relation}` : ''}`,
          timestamp: info.countdownLabel,
          isRead: false,
          severity: 'info'
        });
      }
    } else if (r.type === 'BILL') {
      if (info.isToday) {
        alerts.push({
          id: `rem-bill-today-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Bill Due Today: ${r.title}`,
          type: 'REMINDER',
          message: `${r.amount ? `${r.amount} · ` : ''}${REMINDER_RECURRENCE_SHORT_LABELS[r.recurrence] || 'Recurring'}${r.consumerNumber ? ` · A/C ${r.consumerNumber}` : ''}`,
          timestamp: 'Due Today',
          isRead: false,
          severity: 'critical'
        });
      } else if (info.daysUntil > 0 && info.daysUntil <= 3) {
        alerts.push({
          id: `rem-bill-soon-${r.id}`,
          taskId: `REMINDER:${r.id}`,
          title: `Upcoming Bill: ${r.title}`,
          type: 'REMINDER',
          message: `Due ${info.countdownLabel} (${formatReminderMonthDay(info.nextDate)})${r.amount ? ` · ${r.amount}` : ''} · ${REMINDER_RECURRENCE_SHORT_LABELS[r.recurrence] || 'Bill'}`,
          timestamp: info.countdownLabel,
          isRead: false,
          severity: 'warning'
        });
      }
    } else if (info.isToday || info.isTomorrow) {
      alerts.push({
        id: `rem-gen-${r.id}`,
        taskId: `REMINDER:${r.id}`,
        title: r.title,
        type: 'REMINDER',
        message: `${info.countdownLabel}${r.time && !r.allDay ? ` at ${r.time}` : ' · All day'}${r.notes ? ` — ${r.notes.slice(0, 80)}` : ''}`,
        timestamp: info.countdownLabel,
        isRead: false,
        severity: info.isToday ? 'warning' : 'info'
      });
    }
  }

  return alerts;
};

// ============================================================================
// Bulk Date Upload & Smart CSV / Excel Paste Parsing
// ============================================================================
const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const isValidCalendarYMD = (year: number, month: number, day: number): boolean => {
  if (!Number.isInteger(year) || year < 1900 || year > 2150) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
};

export const parseFlexibleDateInput = (
  raw: string,
  dateOrder: 'DMY' | 'MDY' = 'DMY'
): string | null => {
  const s = (raw || '').trim().replace(/['"]/g, '').replace(/\s+/g, ' ');
  if (!s) return null;

  const currentYear = new Date().getFullYear();

  // 1. ISO YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarYMD(y, m, d)) return formatYMD(y, m, d);
    return null;
  }

  // 2. DD/MM/YYYY or MM/DD/YYYY (supports 2-digit or 4-digit year)
  const numericMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
  if (numericMatch) {
    const a = Number(numericMatch[1]);
    const b = Number(numericMatch[2]);
    let y = Number(numericMatch[3]);
    if (y < 100) y = y >= 30 ? 1900 + y : 2000 + y;

    let d: number;
    let m: number;
    if (a > 12 && b <= 12) {
      d = a;
      m = b;
    } else if (b > 12 && a <= 12) {
      m = a;
      d = b;
    } else if (dateOrder === 'DMY') {
      d = a;
      m = b;
    } else {
      m = a;
      d = b;
    }
    if (isValidCalendarYMD(y, m, d)) return formatYMD(y, m, d);
    return null;
  }

  // 3. DD/MM or DD-MM without year (defaults to current year)
  const shortNumeric = /^(\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (shortNumeric) {
    const a = Number(shortNumeric[1]);
    const b = Number(shortNumeric[2]);
    let d: number;
    let m: number;
    if (a > 12 && b <= 12) {
      d = a;
      m = b;
    } else if (b > 12 && a <= 12) {
      m = a;
      d = b;
    } else if (dateOrder === 'DMY') {
      d = a;
      m = b;
    } else {
      m = a;
      d = b;
    }
    if (isValidCalendarYMD(currentYear, m, d)) return formatYMD(currentYear, m, d);
    return null;
  }

  // 4. "15 Aug 2026", "15-Aug-2026", "15 Aug"
  const dmyText = /^(\d{1,2})(?:st|nd|rd|th)?[\s,/-]+([a-zA-Z]+)(?:[\s,/-]+(\d{2,4}))?$/.exec(s);
  if (dmyText) {
    const d = Number(dmyText[1]);
    const m = MONTH_NAME_MAP[dmyText[2].toLowerCase()];
    let y = dmyText[3] ? Number(dmyText[3]) : currentYear;
    if (y < 100) y = y >= 30 ? 1900 + y : 2000 + y;
    if (m && isValidCalendarYMD(y, m, d)) return formatYMD(y, m, d);
  }

  // 5. "Aug 15, 2026", "August 15", "Aug 15 2026"
  const mdyText = /^([a-zA-Z]+)[\s,/-]+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,/-]+(\d{2,4}))?$/.exec(s);
  if (mdyText) {
    const m = MONTH_NAME_MAP[mdyText[1].toLowerCase()];
    const d = Number(mdyText[2]);
    let y = mdyText[3] ? Number(mdyText[3]) : currentYear;
    if (y < 100) y = y >= 30 ? 1900 + y : 2000 + y;
    if (m && isValidCalendarYMD(y, m, d)) return formatYMD(y, m, d);
  }

  return null;
};

const splitDelimitedRow = (line: string, delimiter: string): string[] => {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim().replace(/^"|"$/g, ''));
  }
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

export interface ParsedBulkReminderRow {
  rowKey: string;
  title: string;
  date: string;
  endDate?: string;
  whatsappNumber?: string;
  type: ReminderType;
  recurrence: ReminderRecurrence;
  relation?: string;
  notes?: string;
  rawLine: string;
  error?: string;
}

const looksLikePhoneNumber = (raw?: string): boolean => {
  const s = (raw || '').trim();
  if (!s) return false;
  // Must not look like a date (e.g. 22/08/1993 or 2026-08-22)
  if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(s)) return false;
  if (!/^[+\d()\s.-]+$/.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

const inferReminderType = (
  rawType: string | undefined,
  fallback: ReminderType
): ReminderType => {
  const v = (rawType || '').trim().toLowerCase();
  if (!v) return fallback;
  if (
    v.includes('bill') ||
    v.includes('lic') ||
    v.includes('eb') ||
    v.includes('elec') ||
    v.includes('phone') ||
    v.includes('emi') ||
    v.includes('rent') ||
    v.includes('insur') ||
    v.includes('payment')
  ) {
    return 'BILL';
  }
  if (v.includes('birth') || v.includes('bday') || v.includes('dob')) return 'BIRTHDAY';
  if (
    v.includes('special') ||
    v.includes('spl') ||
    v.includes('anniv') ||
    v.includes('fest') ||
    v.includes('holid') ||
    v.includes('event') ||
    v.includes('day')
  ) {
    return 'SPECIAL_DAY';
  }
  if (v.includes('gen') || v.includes('rem') || v.includes('task')) return 'GENERAL';
  return fallback;
};

const inferRecurrence = (
  rawRepeat: string | undefined,
  type: ReminderType
): ReminderRecurrence => {
  const v = (rawRepeat || '').trim().toLowerCase();
  if (!v) {
    if (type === 'BIRTHDAY' || type === 'SPECIAL_DAY') return 'YEARLY';
    if (type === 'BILL') return 'MONTHLY';
    return 'NONE';
  }
  if (v.includes('bi-month') || v.includes('bimonth') || v.includes('bi month') || v.includes('2 month') || v.includes('two month')) {
    return 'BI_MONTHLY';
  }
  if (v.includes('quarter') || v.includes('3 month')) return 'QUARTERLY';
  if (v.includes('half') || v.includes('semi') || v.includes('6 month')) return 'HALF_YEARLY';
  if (v.includes('year') || v.includes('annual')) return 'YEARLY';
  if (v.includes('bi-week') || v.includes('biweek') || v.includes('bi week') || v.includes('2 week') || v.includes('two week') || v.includes('15 day') || v.includes('fortnight')) {
    return 'BI_WEEKLY';
  }
  if (v.includes('month')) return 'MONTHLY';
  if (v.includes('week')) return 'WEEKLY';
  if (v.includes('day') || v.includes('daily')) return 'DAILY';
  if (v.includes('once') || v.includes('one') || v.includes('none') || v.includes('no')) return 'NONE';
  if (type === 'BIRTHDAY' || type === 'SPECIAL_DAY') return 'YEARLY';
  if (type === 'BILL') return 'MONTHLY';
  return 'NONE';
};

export const parseBulkRemindersText = (
  rawText: string,
  options: {
    defaultType: ReminderType;
    dateOrder: 'DMY' | 'MDY';
  }
): ParsedBulkReminderRow[] => {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  const rows: ParsedBulkReminderRow[] = [];

  // Optional header-driven column mapping so users can paste columns in any order
  let headerMap: {
    title?: number;
    date?: number;
    whatsapp?: number;
    type?: number;
    repeat?: number;
    relation?: number;
    notes?: number;
    endDate?: number;
  } | null = null;

  lines.forEach((line, idx) => {
    const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cols = splitDelimitedRow(line, delimiter);

    // Detect & map header row automatically
    if (
      idx === 0 &&
      cols.length >= 2 &&
      cols.some((c) => /^(title|name|occasion|event|person)/i.test(c)) &&
      cols.some((c) => /^(date|dob|day|birthday|start)/i.test(c))
    ) {
      headerMap = {};
      cols.forEach((col, cIdx) => {
        const h = col.trim().toLowerCase();
        if (headerMap!.title === undefined && /^(title|name|person|occasion|event)/.test(h)) {
          headerMap!.title = cIdx;
        } else if (headerMap!.endDate === undefined && /end\s*date|to\s*date/.test(h)) {
          headerMap!.endDate = cIdx;
        } else if (headerMap!.date === undefined && /^(date|dob|day|birthday|start)/.test(h)) {
          headerMap!.date = cIdx;
        } else if (headerMap!.whatsapp === undefined && /(whatsapp|wa\b|phone|mobile|contact|number|no\.?)/.test(h)) {
          headerMap!.whatsapp = cIdx;
        } else if (headerMap!.type === undefined && /^(type|kind)/.test(h)) {
          headerMap!.type = cIdx;
        } else if (headerMap!.repeat === undefined && /(repeat|recur|freq)/.test(h)) {
          headerMap!.repeat = cIdx;
        } else if (headerMap!.relation === undefined && /(relat|cat|group|dept|department|occasion)/.test(h)) {
          headerMap!.relation = cIdx;
        } else if (headerMap!.notes === undefined && /(note|remark|wish|desc|comment)/.test(h)) {
          headerMap!.notes = cIdx;
        }
      });
      return;
    }

    let titleCol = headerMap?.title !== undefined ? cols[headerMap.title] || '' : cols[0] || '';
    let dateCol = headerMap?.date !== undefined ? cols[headerMap.date] || '' : cols[1] || '';

    // Smart auto-swap if user pasted Date first, Title second (e.g., "15/08/2026, Independence Day")
    if (!headerMap) {
      const col0Date = parseFlexibleDateInput(titleCol, options.dateOrder);
      const col1Date = parseFlexibleDateInput(dateCol, options.dateOrder);
      if (col0Date && !col1Date && dateCol) {
        const tmp = titleCol;
        titleCol = dateCol;
        dateCol = tmp;
      }
    }

    const parsedDate = parseFlexibleDateInput(dateCol, options.dateOrder);

    let rawWhatsapp: string | undefined;
    let rawType: string | undefined;
    let rawRepeat: string | undefined;
    let rawRelation: string | undefined;
    let rawNotes: string | undefined;
    let rawEndDate: string | undefined;

    if (headerMap) {
      rawWhatsapp = headerMap.whatsapp !== undefined ? cols[headerMap.whatsapp] : undefined;
      rawType = headerMap.type !== undefined ? cols[headerMap.type] : undefined;
      rawRepeat = headerMap.repeat !== undefined ? cols[headerMap.repeat] : undefined;
      rawRelation = headerMap.relation !== undefined ? cols[headerMap.relation] : undefined;
      rawNotes = headerMap.notes !== undefined ? cols[headerMap.notes] : undefined;
      rawEndDate = headerMap.endDate !== undefined ? cols[headerMap.endDate] : undefined;
    } else if (looksLikePhoneNumber(cols[2])) {
      // New default column order: Title, Date, WhatsApp Number, Type, Repeat, Relation, Notes, EndDate
      rawWhatsapp = cols[2];
      rawType = cols[3];
      rawRepeat = cols[4];
      rawRelation = cols[5];
      rawNotes = cols[6];
      rawEndDate = cols[7];
    } else {
      // Backward-compatible order: Title, Date, Type, Repeat, Relation, Notes, EndDate (or trailing WhatsApp)
      rawType = cols[2];
      rawRepeat = cols[3];
      rawRelation = cols[4];
      rawNotes = cols[5];
      rawEndDate = cols[6];

      // Auto-detect phone/WhatsApp number if placed in cols[3..6]
      for (let i = 3; i < cols.length; i++) {
        if (looksLikePhoneNumber(cols[i])) {
          rawWhatsapp = cols[i];
          if (i === 5) rawNotes = cols[6];
          if (i === 4) rawRelation = undefined;
          break;
        }
      }
    }

    const type = inferReminderType(rawType, options.defaultType);
    const recurrence = inferRecurrence(rawRepeat, type);
    const parsedEnd = rawEndDate ? parseFlexibleDateInput(rawEndDate, options.dateOrder) || undefined : undefined;

    let error: string | undefined;
    if (!titleCol.trim()) {
      error = 'Missing title or name';
    } else if (!parsedDate) {
      error = dateCol ? `Unrecognized date "${dateCol}"` : 'Missing date';
    }

    rows.push({
      rowKey: `bulk_${idx}_${Date.now()}`,
      title: titleCol.trim(),
      date: parsedDate || '',
      endDate: parsedEnd && parsedDate && parsedEnd > parsedDate ? parsedEnd : undefined,
      whatsappNumber: rawWhatsapp?.trim() || undefined,
      type,
      recurrence,
      relation: rawRelation?.trim() || undefined,
      notes: rawNotes?.trim() || undefined,
      rawLine: line,
      error
    });
  });

  return rows;
};

export const generateSampleRemindersCsv = (): string => {
  return [
    'Title or Name,Date,WhatsApp Number,Type,Repeat,Category or Relation,Notes',
    'Shanmathi,22/08/1993,+91 9876543210,Birthday,Yearly,Wife,Order cake & flowers',
    'Dr. Ramesh Kumar,15/09/1982,+91 9840012345,Birthday,Yearly,Colleague,Auto-send WhatsApp wish',
    'Wedding Anniversary,14/06/2018,,Special Day,Yearly,Anniversary,Plan dinner celebration',
    'Phone Bill,05/01/2027,,Bill,Monthly,Phone Bill,Mobile & broadband postpaid bill',
    'EB Bill (TANGEDCO),12/01/2027,,Bill,Bi-Monthly,EB Bill,Electricity bill every 2 months',
    'LIC Policy Premium,20/03/2027,,Bill,Yearly,LIC / Insurance,Annual LIC premium due'
  ].join('\n');
};


