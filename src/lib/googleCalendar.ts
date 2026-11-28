import { 
  universalGoogleSignIn, 
  getCachedGoogleToken, 
  setCachedGoogleToken, 
  universalGoogleSignOut, 
  subscribeToGoogleAuth,
  loadGoogleGsiScript,
  WORKSPACE_SCOPES 
} from './googleAuthHelper';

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

// Sync a single Task as a Google Calendar Event
export const syncTaskToGoogleCalendar = async (
  token: string,
  task: {
    title: string;
    description?: string;
    dueDate?: string;
    startDate?: string;
    reminderDate?: string;
  }
): Promise<CalendarEvent> => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const targetDateStr = task.dueDate || task.reminderDate || task.startDate || new Date().toISOString().split('T')[0];

  const startDate = new Date(`${targetDateStr}T09:00:00`);
  const endDate = new Date(`${targetDateStr}T09:30:00`);

  const eventPayload: CalendarEvent = {
    summary: `Task: ${task.title}`,
    description: task.description || 'Scheduled from Todo Work Dashboard',
    start: {
      dateTime: startDate.toISOString(),
      timeZone
    },
    end: {
      dateTime: endDate.toISOString(),
      timeZone
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 30 },
        { method: 'popup', minutes: 10 }
      ]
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
    throw new Error(`Failed to sync task to Google Calendar: ${errText}`);
  }

  return await response.json();
};

// Assign a Meeting Note Task directly to another person's Google Calendar (creates event + sends Calendar invite via sendUpdates=all)
export const assignTaskToPersonGoogleCalendar = async (
  token: string,
  options: {
    assigneeEmail: string;
    assigneeName?: string;
    title: string;
    description?: string;
    dueDate: string; // YYYY-MM-DD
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
  const targetDateStr = options.dueDate || new Date().toISOString().split('T')[0];
  const [hh, mm] = (options.startTime || '10:00').split(':').map(Number);
  const hours = Number.isFinite(hh) ? hh : 10;
  const minutes = Number.isFinite(mm) ? mm : 0;
  const durationMins = Math.max(15, options.durationMinutes || 30);

  const [year, month, day] = targetDateStr.split('-').map(Number);
  const startDate = new Date(year, (month || 1) - 1, day || 1, hours, minutes, 0);
  const endDate = new Date(startDate.getTime() + durationMins * 60 * 1000);

  const eventPayload: CalendarEvent = {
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

