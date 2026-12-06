import { NotificationItem, ReminderItem } from '../types';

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

const formatYMD = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const diffDaysUTC = (fromYMD: string, toYMD: string): number => {
  const a = parseYMD(fromYMD);
  const b = parseYMD(toYMD);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86400000);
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
  type: 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL';
  recurrence: 'YEARLY' | 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  relation?: string;
  notes?: string;
  rawLine: string;
  error?: string;
}

const inferReminderType = (
  rawType: string | undefined,
  fallback: 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL'
): 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL' => {
  const v = (rawType || '').trim().toLowerCase();
  if (!v) return fallback;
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
  type: 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL'
): 'YEARLY' | 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' => {
  const v = (rawRepeat || '').trim().toLowerCase();
  if (!v) return type === 'BIRTHDAY' || type === 'SPECIAL_DAY' ? 'YEARLY' : 'NONE';
  if (v.includes('year') || v.includes('annual')) return 'YEARLY';
  if (v.includes('month')) return 'MONTHLY';
  if (v.includes('week')) return 'WEEKLY';
  if (v.includes('day') || v.includes('daily')) return 'DAILY';
  if (v.includes('once') || v.includes('one') || v.includes('none') || v.includes('no')) return 'NONE';
  return type === 'BIRTHDAY' || type === 'SPECIAL_DAY' ? 'YEARLY' : 'NONE';
};

export const parseBulkRemindersText = (
  rawText: string,
  options: {
    defaultType: 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL';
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

  lines.forEach((line, idx) => {
    const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cols = splitDelimitedRow(line, delimiter);

    // Skip header row automatically
    if (
      idx === 0 &&
      cols.length >= 2 &&
      /^(title|name|occasion|event|person|date|dob|day)/i.test(cols[0]) &&
      /^(date|dob|day|title|name|occasion|event|start)/i.test(cols[1])
    ) {
      return;
    }

    let titleCol = cols[0] || '';
    let dateCol = cols[1] || '';

    // Smart auto-swap if user pasted Date first, Title second (e.g., "15/08/2026, Independence Day")
    const col0Date = parseFlexibleDateInput(titleCol, options.dateOrder);
    const col1Date = parseFlexibleDateInput(dateCol, options.dateOrder);
    if (col0Date && !col1Date && dateCol) {
      const tmp = titleCol;
      titleCol = dateCol;
      dateCol = tmp;
    }

    const parsedDate = parseFlexibleDateInput(dateCol, options.dateOrder);
    const rawType = cols[2];
    const rawRepeat = cols[3];
    const rawRelation = cols[4];
    const rawNotes = cols[5];
    const rawEndDate = cols[6];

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
    'Title or Name,Date,Type,Repeat,Occasion or Relation,Notes',
    'Wedding Anniversary,14/06/2018,Special Day,Yearly,Anniversary,Plan dinner celebration',
    'Shanmathi,22/08/1993,Birthday,Yearly,Wife,Order cake & flowers',
    'College Annual Day,15/03/2027,Special Day,Yearly,College Event,Main auditorium',
    'Independence Day,15/08/2026,Special Day,Yearly,National Holiday,Flag hoisting at 8:30 AM',
    'NBA Accreditation Renewal,10/11/2026,General,One-time,Department,Submit final dossier'
  ].join('\n');
};

