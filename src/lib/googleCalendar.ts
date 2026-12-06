import { 
  universalGoogleSignIn, 
  getCachedGoogleToken, 
  setCachedGoogleToken, 
  universalGoogleSignOut, 
  subscribeToGoogleAuth,
  loadGoogleGsiScript,
  WORKSPACE_SCOPES 
} from './googleAuthHelper';
import { ReminderItem } from '../types';
import {
  getNextBirthdayDate,
  getReminderGoogleCalendarRRule,
  getReminderOccurrenceInfo,
  REMINDER_RECURRENCE_LABELS
} from '../utils/reminderUtils';

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export interface CalendarEvent {
  id?: string;
  summary: string;
  description?: string;
  start: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  recurrence?: string[];
  attendees?: Array<{
    email: string;
    displayName?: string;
    optional?: boolean;
    responseStatus?: string;
  }>;
  reminders?: {
    useDefault: boolean;
    overrides?: Array<{
      method: 'popup' | 'email';
      minutes: number;
    }>;
  };
  htmlLink?: string;
}

// Initialize auth state listener & preload Google Identity Services script
export const initCalendarAuth = (
  onAuthSuccess?: (user: { email: string | null; displayName?: string | null }, token: string) => void,
  onAuthFailure?: () => void
) => {
  void loadGoogleGsiScript();
  return subscribeToGoogleAuth((user, token) => {
    if (token && user) {
      if (onAuthSuccess) {
        onAuthSuccess({
          email: user.email,
          displayName: user.name || user.email
        }, token);
      }
    } else {
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign in with Google to authorize Calendar access
export const googleSignInForCalendar = async (): Promise<{ user: { email: string | null; displayName?: string | null }; accessToken: string } | null> => {
  const result = await universalGoogleSignIn();
  return {
    user: {
      email: result.user.email,
      displayName: result.user.name || result.user.email
    },
    accessToken: result.accessToken
  };
};

export const getCachedAccessToken = (): string | null => {
  return getCachedGoogleToken();
};

export const logoutCalendar = async () => {
  await universalGoogleSignOut();
};

// Google Calendar API V3 Helpers
export const fetchGoogleCalendarEvents = async (token: string): Promise<CalendarEvent[]> => {
  const now = new Date();
  const timeMin = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&orderBy=startTime&singleEvents=true&maxResults=50`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Calendar API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.items || [];
};

// Create a Daily Recurring Reminder on Google Calendar
export const createDailyReminderOnGoogleCalendar = async (
  token: string,
  options: {
    title: string;
    description?: string;
    reminderTime: string; // HH:mm format e.g. "09:00"
    popupMinutesBefore?: number;
    emailMinutesBefore?: number;
  }
): Promise<CalendarEvent> => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  
  // Calculate start date-time for today at reminderTime
  const today = new Date();
  const [hours, minutes] = options.reminderTime.split(':').map(Number);
  
  const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hours || 9, minutes || 0, 0);
  const endDate = new Date(startDate.getTime() + 30 * 60 * 1000); // 30 minutes duration

  const overrides: Array<{ method: 'popup' | 'email'; minutes: number }> = [];
  if (options.popupMinutesBefore !== undefined) {
    overrides.push({ method: 'popup', minutes: options.popupMinutesBefore });
  }
  if (options.emailMinutesBefore !== undefined) {
    overrides.push({ method: 'email', minutes: options.emailMinutesBefore });
  }
  if (overrides.length === 0) {
    overrides.push({ method: 'popup', minutes: 15 });
  }

  const eventPayload: CalendarEvent = {
    summary: options.title || 'Daily Task & Work Review Reminder',
    description: options.description || 'Daily recurring task reminder created from Todo Work Dashboard.',
    start: {
      dateTime: startDate.toISOString(),
      timeZone
    },
    end: {
      dateTime: endDate.toISOString(),
      timeZone
    },
    recurrence: [
      'RRULE:FREQ=DAILY'
    ],
    reminders: {
      useDefault: false,
      overrides
    }
  };

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventPayload)
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to create Daily Reminder on Google Calendar: ${errText}`);
  }

  return await response.json();
};

// Timezone-safe YYYY-MM-DD date arithmetic for Google Calendar all-day/multi-day events
export const addDaysToDateStr = (dateStr: string, days: number): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getInclusiveDaysCount = (startDateStr: string, endDateStr: string): number => {
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((startDateStr || '').trim());
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((endDateStr || '').trim());
  if (!sMatch || !eMatch) return 1;
  const startMs = Date.UTC(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const endMs = Date.UTC(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));
  const diffDays = Math.round((endMs - startMs) / 86400000);
  return diffDays >= 0 ? diffDays + 1 : 1;
};

export const formatCalendarEventDateRange = (evt: CalendarEvent): string => {
  if (evt.start?.date) {
    const startStr = evt.start.date;
    if (evt.end?.date) {
      // Google Calendar all-day end.date is exclusive; subtract 1 day for display
      const inclusiveEnd = addDaysToDateStr(evt.end.date, -1);
      if (inclusiveEnd > startStr) {
        const days = getInclusiveDaysCount(startStr, inclusiveEnd);
        return `${startStr} → ${inclusiveEnd} (${days} days)`;
      }
    }
    return `${startStr} (All day)`;
  }
  if (evt.start?.dateTime) {
    return new Date(evt.start.dateTime).toLocaleString([], {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }
  return '';
};

const buildLocalDateTime = (dateStr: string, timeHHMM: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeHHMM || '09:00').split(':').map(Number);
  return new Date(
    year || new Date().getFullYear(),
    (month || 1) - 1,
    day || 1,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0
  );
};

// Sync a single-day OR multi-day continuous Task as a Google Calendar Event
export const syncTaskToGoogleCalendar = async (
  token: string,
  task: {
    title: string;
    description?: string;
    dueDate?: string;
    startDate?: string;
    endDate?: string;
    reminderDate?: string;
    startTime?: string; // HH:mm
    durationMinutes?: number;
    multiDayMode?: 'ALL_DAY_SPAN' | 'DAILY_TIMED';
    allDay?: boolean;
    popupMinutesBefore?: number;
    emailMinutesBefore?: number;
  }
): Promise<CalendarEvent> => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const todayStr = new Date().toISOString().split('T')[0];

  const rawStart = (task.startDate || task.dueDate || task.endDate || task.reminderDate || todayStr).trim();
  const rawEnd = (task.endDate || task.dueDate || rawStart).trim();
  const effectiveStart = rawStart;
  const effectiveEnd = rawEnd >= rawStart ? rawEnd : rawStart;
  const daysCount = getInclusiveDaysCount(effectiveStart, effectiveEnd);
  const isMultiDay = daysCount > 1;

  const overrides: Array<{ method: 'popup' | 'email'; minutes: number }> = [];
  if (task.popupMinutesBefore !== undefined) {
    overrides.push({ method: 'popup', minutes: task.popupMinutesBefore });
  }
  if (task.emailMinutesBefore !== undefined) {
    overrides.push({ method: 'email', minutes: task.emailMinutesBefore });
  }
  if (overrides.length === 0) {
    overrides.push(
      { method: 'popup', minutes: 30 },
      { method: 'popup', minutes: 10 }
    );
  }

  let eventPayload: CalendarEvent;

  if ((isMultiDay && task.multiDayMode !== 'DAILY_TIMED') || (!isMultiDay && task.allDay)) {
    // Continuous multi-day (or single all-day) Google Calendar banner event
    // Google Calendar API requires exclusive end.date (+1 day after inclusive end date)
    const exclusiveEndDate = addDaysToDateStr(effectiveEnd, 1);
    eventPayload = {
      summary: `Task: ${task.title}`,
      description: task.description || 'Scheduled from Todo Work Dashboard',
      start: {
        date: effectiveStart
      },
      end: {
        date: exclusiveEndDate
      },
      reminders: {
        useDefault: false,
        overrides
      }
    };
  } else {
    // Timed single-day event OR daily timed event across continuous days
    const startDt = buildLocalDateTime(effectiveStart, task.startTime || '09:00');
    const durationMins = Math.max(15, task.durationMinutes || 30);
    const endDt = new Date(startDt.getTime() + durationMins * 60 * 1000);

    eventPayload = {
      summary: `Task: ${task.title}`,
      description: task.description || 'Scheduled from Todo Work Dashboard',
      start: {
        dateTime: startDt.toISOString(),
        timeZone
      },
      end: {
        dateTime: endDt.toISOString(),
        timeZone
      },
      ...(isMultiDay ? { recurrence: [`RRULE:FREQ=DAILY;COUNT=${daysCount}`] } : {}),
      reminders: {
        useDefault: false,
        overrides
      }
    };
  }

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventPayload)
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to sync task to Google Calendar: ${errText}`);
  }

  return await response.json();
};

// Assign a Meeting Note Task directly to another person's Google Calendar (supports 1-day and continuous multi-day events)
export const assignTaskToPersonGoogleCalendar = async (
  token: string,
  options: {
    assigneeEmail: string;
    assigneeName?: string;
    title: string;
    description?: string;
    dueDate: string; // YYYY-MM-DD (used as start date if startDate omitted)
    startDate?: string; // YYYY-MM-DD
    endDate?: string; // YYYY-MM-DD (inclusive end date for multi-day)
    multiDayMode?: 'ALL_DAY_SPAN' | 'DAILY_TIMED';
    startTime?: string; // HH:mm
    durationMinutes?: number;
    sendUpdates?: 'all' | 'externalOnly' | 'none';
  }
): Promise<CalendarEvent> => {
  const email = options.assigneeEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please select a valid email address.');
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const todayStr = new Date().toISOString().split('T')[0];
  const effectiveStart = (options.startDate || options.dueDate || todayStr).trim();
  const rawEnd = (options.endDate || options.dueDate || effectiveStart).trim();
  const effectiveEnd = rawEnd >= effectiveStart ? rawEnd : effectiveStart;
  const daysCount = getInclusiveDaysCount(effectiveStart, effectiveEnd);
  const isMultiDay = daysCount > 1;

  const durationMins = Math.max(15, options.durationMinutes || 30);

  let eventPayload: CalendarEvent;

  if (isMultiDay && options.multiDayMode !== 'DAILY_TIMED') {
    const exclusiveEndDate = addDaysToDateStr(effectiveEnd, 1);
    eventPayload = {
      summary: `[Assigned Task] ${options.title.trim()}`,
      description: options.description || 'Assigned from Meeting Notes (MoM).',
      start: {
        date: effectiveStart
      },
      end: {
        date: exclusiveEndDate
      },
      attendees: [
        {
          email,
          displayName: options.assigneeName?.trim() || undefined
        }
      ],
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 60 },
          { method: 'popup', minutes: 15 }
        ]
      }
    };
  } else {
    const startDate = buildLocalDateTime(effectiveStart, options.startTime || '10:00');
    const endDate = new Date(startDate.getTime() + durationMins * 60 * 1000);

    eventPayload = {
      summary: `[Assigned Task] ${options.title.trim()}`,
      description: options.description || 'Assigned from Meeting Notes (MoM).',
      start: {
        dateTime: startDate.toISOString(),
        timeZone
      },
      end: {
        dateTime: endDate.toISOString(),
        timeZone
      },
      ...(isMultiDay ? { recurrence: [`RRULE:FREQ=DAILY;COUNT=${daysCount}`] } : {}),
      attendees: [
        {
          email,
          displayName: options.assigneeName?.trim() || undefined
        }
      ],
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 60 },
          { method: 'popup', minutes: 15 }
        ]
      }
    };
  }

  const sendUpdates = options.sendUpdates || 'all';
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=${encodeURIComponent(sendUpdates)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventPayload)
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Calendar invite failed (${response.status}): ${errText}`);
  }

  return await response.json();
};

// Sync a Bill Reminder (Monthly / Bi-Monthly / Quarterly / Half-Yearly / Yearly), Birthday, Special Day, or General Reminder to Google Calendar
export const syncReminderToGoogleCalendar = async (
  token: string,
  reminder: ReminderItem
): Promise<CalendarEvent> => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const isBirthday = reminder.type === 'BIRTHDAY';
  const isSpecialDay = reminder.type === 'SPECIAL_DAY';
  const isBill = reminder.type === 'BILL';

  const popupMinutes =
    typeof reminder.popupMinutesBefore === 'number' && Number.isFinite(reminder.popupMinutesBefore)
      ? Math.max(0, reminder.popupMinutesBefore)
      : isBirthday || isSpecialDay || isBill
      ? 1440
      : 30;

  const overrides: Array<{ method: 'popup' | 'email'; minutes: number }> = [
    { method: 'popup', minutes: popupMinutes }
  ];
  if ((isBirthday || isSpecialDay || isBill) && popupMinutes >= 1440) {
    overrides.push({ method: 'popup', minutes: 60 });
  }
  if (reminder.sendEmailReminder) {
    overrides.push({ method: 'email', minutes: popupMinutes });
  }

  let eventPayload: CalendarEvent;

  if (isBirthday) {
    const person = (reminder.personName || reminder.title || 'Birthday').trim();
    const nextBday = getNextBirthdayDate(reminder.date);
    const descLines: string[] = [];
    if (reminder.relation?.trim()) descLines.push(`Relation / Role: ${reminder.relation.trim()}`);
    if (reminder.date) descLines.push(`Date of Birth: ${reminder.date}`);
    if (reminder.phone?.trim()) descLines.push(`Phone: ${reminder.phone.trim()}`);
    if (reminder.email?.trim()) descLines.push(`Email: ${reminder.email.trim()}`);
    if (reminder.notes?.trim()) descLines.push(`Notes / Wishes: ${reminder.notes.trim()}`);
    descLines.push('Synced from WorkManager Birthday Reminders.');

    const useAllDay = reminder.allDay !== false;
    if (useAllDay) {
      eventPayload = {
        summary: `🎂 Birthday: ${person}`,
        description: descLines.join('\n'),
        start: { date: nextBday.nextDate },
        end: { date: addDaysToDateStr(nextBday.nextDate, 1) },
        recurrence: ['RRULE:FREQ=YEARLY'],
        reminders: {
          useDefault: false,
          overrides
        }
      };
    } else {
      const startDt = buildLocalDateTime(nextBday.nextDate, reminder.time || '09:00');
      const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
      eventPayload = {
        summary: `🎂 Birthday: ${person}`,
        description: descLines.join('\n'),
        start: { dateTime: startDt.toISOString(), timeZone },
        end: { dateTime: endDt.toISOString(), timeZone },
        recurrence: ['RRULE:FREQ=YEARLY'],
        reminders: {
          useDefault: false,
          overrides
        }
      };
    }
  } else {
    const rawStartStr = reminder.date.trim();
    const rawEnd = (reminder.endDate || rawStartStr).trim();
    const effectiveEnd = rawEnd >= rawStartStr ? rawEnd : rawStartStr;
    const daysCount = getInclusiveDaysCount(rawStartStr, effectiveEnd);
    const isMultiDay = !isBill && daysCount > 1;
    const isRecurringSingleDay = !isMultiDay && reminder.recurrence && reminder.recurrence !== 'NONE';

    // For recurring single-day bills/special days/reminders, start the Google Calendar series on the upcoming occurrence
    const startStr = isRecurringSingleDay
      ? getReminderOccurrenceInfo(reminder).nextDate
      : rawStartStr;
    const endDateForPayload = isMultiDay ? effectiveEnd : startStr;
    const useAllDay =
      isSpecialDay || isBill
        ? reminder.allDay !== false || isMultiDay
        : Boolean(reminder.allDay) || isMultiDay;

    const rrule = !isMultiDay ? getReminderGoogleCalendarRRule(reminder.recurrence) : null;
    const recurrenceRule = rrule ? [rrule] : undefined;

    const descLines: string[] = [];
    if (isBill) {
      if (reminder.billCategory?.trim()) descLines.push(`Bill Type: ${reminder.billCategory.trim()}`);
      if (reminder.amount?.trim()) descLines.push(`Amount: ${reminder.amount.trim()}`);
      if (reminder.consumerNumber?.trim()) descLines.push(`Consumer / Policy / A/C No.: ${reminder.consumerNumber.trim()}`);
      descLines.push(`Schedule: ${REMINDER_RECURRENCE_LABELS[reminder.recurrence] || reminder.recurrence}`);
    } else if (isSpecialDay && reminder.relation?.trim()) {
      descLines.push(`Occasion / Category: ${reminder.relation.trim()}`);
    }
    if (isSpecialDay && isRecurringSingleDay && rawStartStr !== startStr) {
      descLines.push(`Original Date: ${rawStartStr}`);
    }
    if (reminder.notes?.trim()) descLines.push(reminder.notes.trim());
    descLines.push(
      isBill
        ? 'Synced from WorkManager Bill Reminders.'
        : isSpecialDay
        ? 'Synced from WorkManager Special Days.'
        : 'Synced from WorkManager Reminders.'
    );

    const summaryPrefix = isBill ? '💳 Bill Due:' : isSpecialDay ? '⭐ Special Day:' : '🔔 Reminder:';
    const amountSuffix = isBill && reminder.amount?.trim() ? ` (${reminder.amount.trim()})` : '';
    const summaryText = `${summaryPrefix} ${reminder.title.trim()}${amountSuffix}`;

    if (useAllDay) {
      eventPayload = {
        summary: summaryText,
        description: descLines.join('\n'),
        start: { date: startStr },
        end: { date: addDaysToDateStr(endDateForPayload, 1) },
        ...(recurrenceRule ? { recurrence: recurrenceRule } : {}),
        reminders: {
          useDefault: false,
          overrides
        }
      };
    } else {
      const startDt = buildLocalDateTime(startStr, reminder.time || '09:00');
      const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
      eventPayload = {
        summary: summaryText,
        description: descLines.join('\n'),
        start: { dateTime: startDt.toISOString(), timeZone },
        end: { dateTime: endDt.toISOString(), timeZone },
        ...(recurrenceRule ? { recurrence: recurrenceRule } : {}),
        reminders: {
          useDefault: false,
          overrides
        }
      };
    }
  }

  // If already synced before, try updating the existing Google Calendar event first; fallback to creating a new one if removed
  if (reminder.googleCalendarEventId) {
    const patchRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(reminder.googleCalendarEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(eventPayload)
      }
    );
    if (patchRes.ok) {
      return await patchRes.json();
    }
    if (patchRes.status !== 404 && patchRes.status !== 410) {
      const errText = await patchRes.text();
      throw new Error(`Failed to update reminder on Google Calendar (${patchRes.status}): ${errText}`);
    }
  }

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventPayload)
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to add reminder to Google Calendar (${response.status}): ${errText}`);
  }

  return await response.json();
};

