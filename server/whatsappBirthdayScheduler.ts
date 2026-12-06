import { sendPushToUser } from './pushScheduler.js';

// ============================================================================
// Server-Side WhatsApp Business Cloud API Birthday Auto-Sender & Scheduler
// Secrets live strictly in process.env and are never exposed to the client.
// ============================================================================

export interface SyncedWhatsAppBirthday {
  id: string;
  personName: string;
  date: string; // YYYY-MM-DD
  relation: string;
  whatsappNumber: string;
  whatsappAutoSend: boolean;
  lastWhatsappSentYear: number;
}

export interface SyncedWhatsAppConfig {
  enabled: boolean;
  senderWhatsAppNumber: string;
  senderName: string;
  defaultCountryCode: string;
  sendTime: string; // HH:mm
  timezone: string;
  templateBody: string;
}

export interface ServerWhatsAppLog {
  id: string;
  reminderId: string;
  personName: string;
  recipientNumber: string;
  year: number;
  message: string;
  status: 'SENT' | 'OPENED_WEB' | 'FAILED';
  provider: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK';
  sentAtIso: string;
  error?: string;
}

interface UserWhatsAppState {
  config: SyncedWhatsAppConfig;
  birthdays: SyncedWhatsAppBirthday[];
  updatedAtIso: string;
}

const userWhatsAppStates = new Map<string, UserWhatsAppState>();
const userDeliveryLogs = new Map<string, ServerWhatsAppLog[]>();
// Deduplication guard: `${uid}:${reminderId}:${year}`
const sentBirthdayKeys = new Set<string>();

function getWhatsAppEnv() {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const templateName = (process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
  const templateLang = (process.env.WHATSAPP_TEMPLATE_LANG || 'en_US').trim() || 'en_US';
  return {
    accessToken,
    phoneNumberId,
    templateName,
    templateLang,
    configured: Boolean(accessToken && phoneNumberId && /^[0-9]+$/.test(phoneNumberId))
  };
}

export function isWhatsAppCloudApiConfigured(): boolean {
  return getWhatsAppEnv().configured;
}

function normalizePhoneDigits(raw: unknown, defaultCountryCode = '91'): string {
  if (typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  const cleanCC = (defaultCountryCode || '91').replace(/\D/g, '').slice(0, 4) || '91';
  if (digits.length === 10) {
    digits = `${cleanCC}${digits}`;
  }
  if (!/^\d{8,15}$/.test(digits)) return '';
  return digits;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  return val.trim().slice(0, maxLen);
}

function renderTemplateText(
  templateBody: string,
  params: { name: string; relation?: string; age?: number | null; sender?: string }
): string {
  const fallback =
    'Happy Birthday {{name}}! Wishing you a wonderful year ahead filled with good health, happiness, and success. — {{sender}}';
  const body = templateBody || fallback;
  return body
    .replace(/\{\{\s*name\s*\}\}/gi, params.name || 'Friend')
    .replace(/\{\{\s*relation\s*\}\}/gi, params.relation || '')
    .replace(/\{\{\s*age\s*\}\}/gi, params.age && params.age > 0 ? String(params.age) : '')
    .replace(/\{\{\s*sender\s*\}\}/gi, params.sender || 'Best Wishes')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 2000);
}

function appendUserLog(uid: string, entry: ServerWhatsAppLog) {
  const list = userDeliveryLogs.get(uid) || [];
  list.unshift(entry);
  if (list.length > 100) list.length = 100;
  userDeliveryLogs.set(uid, list);
}

export function syncUserWhatsAppSchedule(uid: string, rawPayload: unknown) {
  const payload = (rawPayload && typeof rawPayload === 'object' ? rawPayload : {}) as Record<string, unknown>;
  const rawCfg = (payload.config && typeof payload.config === 'object' ? payload.config : {}) as Record<string, unknown>;
  const rawBirthdays = Array.isArray(payload.birthdays) ? payload.birthdays : [];

  const sendTimeRaw = clampString(rawCfg.sendTime, 16, '09:00');
  const safeSendTime = /^\d{2}:\d{2}$/.test(sendTimeRaw) ? sendTimeRaw : '09:00';
  const defaultCC = clampString(rawCfg.defaultCountryCode, 8, '91').replace(/\D/g, '') || '91';

  const config: SyncedWhatsAppConfig = {
    enabled: Boolean(rawCfg.enabled),
    senderWhatsAppNumber: clampString(rawCfg.senderWhatsAppNumber, 64),
    senderName: clampString(rawCfg.senderName, 120, 'Best Wishes') || 'Best Wishes',
    defaultCountryCode: defaultCC,
    sendTime: safeSendTime,
    timezone: clampString(rawCfg.timezone, 64, 'Asia/Kolkata') || 'Asia/Kolkata',
    templateBody: clampString(rawCfg.templateBody, 1500)
  };

  const birthdays: SyncedWhatsAppBirthday[] = rawBirthdays
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
    .slice(0, 500)
    .map((b) => ({
      id: clampString(b.id, 128),
      personName: clampString(b.personName, 200),
      date: clampString(b.date, 32),
      relation: clampString(b.relation, 120),
      whatsappNumber: clampString(b.whatsappNumber, 64),
      whatsappAutoSend: b.whatsappAutoSend !== false,
      lastWhatsappSentYear:
        typeof b.lastWhatsappSentYear === 'number' && Number.isFinite(b.lastWhatsappSentYear)
          ? Math.floor(b.lastWhatsappSentYear)
          : 0
    }))
    .filter((b) => Boolean(b.id && b.personName && /^\d{4}-\d{2}-\d{2}$/.test(b.date)));

  userWhatsAppStates.set(uid, {
    config,
    birthdays,
    updatedAtIso: new Date().toISOString()
  });

  return getUserWhatsAppStatus(uid);
}

export function getUserWhatsAppStatus(uid: string) {
  const env = getWhatsAppEnv();
  const state = userWhatsAppStates.get(uid);
  const logs = userDeliveryLogs.get(uid) || [];
  const eligibleCount = state
    ? state.birthdays.filter(
        (b) => b.whatsappAutoSend && Boolean(normalizePhoneDigits(b.whatsappNumber, state.config.defaultCountryCode))
      ).length
    : 0;

  return {
    cloudApiConfigured: env.configured,
    templateMode: Boolean(env.templateName),
    syncedBirthdaysCount: eligibleCount,
    autoSendEnabled: state ? state.config.enabled : false,
    sendTime: state ? state.config.sendTime : '09:00',
    timezone: state ? state.config.timezone : 'Asia/Kolkata',
    recentLogs: logs.slice(0, 30)
  };
}

async function dispatchViaMetaCloudApi(
  recipientDigits: string,
  personName: string,
  renderedMessage: string
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const env = getWhatsAppEnv();
  if (!env.configured) {
    return {
      ok: false,
      error:
        'WhatsApp Business Cloud API is not configured yet. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in platform Secrets for automatic background sending.'
    };
  }

  // Strictly fixed official Meta Graph API host (no user-supplied URLs)
  const endpoint = `https://graph.facebook.com/v21.0/${env.phoneNumberId}/messages`;

  const bodyPayload = env.templateName
    ? {
        messaging_product: 'whatsapp',
        to: recipientDigits,
        type: 'template',
        template: {
          name: env.templateName,
          language: { code: env.templateLang },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: personName.slice(0, 120) },
                { type: 'text', text: renderedMessage.slice(0, 900) }
              ]
            }
          ]
        }
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: renderedMessage.slice(0, 2000)
        }
      };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(bodyPayload)
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, any>;
    if (!response.ok) {
      const apiMsg =
        json?.error?.error_user_msg ||
        json?.error?.message ||
        `Meta WhatsApp API error (HTTP ${response.status})`;
      return { ok: false, error: String(apiMsg).slice(0, 300) };
    }

    const messageId = Array.isArray(json?.messages) ? json.messages[0]?.id : undefined;
    return { ok: true, messageId: typeof messageId === 'string' ? messageId : undefined };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || 'Network error calling Meta WhatsApp API').slice(0, 300) };
  }
}

export async function sendWhatsAppBirthdayNow(
  uid: string,
  params: {
    reminderId: unknown;
    personName: unknown;
    recipientNumber: unknown;
    message: unknown;
    defaultCountryCode?: unknown;
  }
): Promise<{
  success: boolean;
  cloudApiConfigured: boolean;
  messageId?: string;
  error?: string;
  log?: ServerWhatsAppLog;
}> {
  const env = getWhatsAppEnv();
  const state = userWhatsAppStates.get(uid);
  const cc = clampString(params.defaultCountryCode, 8, state?.config.defaultCountryCode || '91');
  const recipientDigits = normalizePhoneDigits(params.recipientNumber, cc);
  const personName = clampString(params.personName, 200) || 'Friend';
  const reminderId = clampString(params.reminderId, 128) || `manual_${Date.now()}`;
  const message = clampString(params.message, 2000);

  if (!recipientDigits) {
    return {
      success: false,
      cloudApiConfigured: env.configured,
      error: 'Invalid recipient WhatsApp number. Include country code (e.g., +91 9876543210).'
    };
  }
  if (!message) {
    return {
      success: false,
      cloudApiConfigured: env.configured,
      error: 'Birthday message cannot be empty.'
    };
  }

  const nowIso = new Date().toISOString();
  const currentYear = new Date().getFullYear();

  if (!env.configured) {
    return {
      success: false,
      cloudApiConfigured: false,
      error:
        'WhatsApp Cloud API secrets (WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID) are not configured on the server yet. Use "Open WhatsApp" for instant 1-click sending or add your Meta WhatsApp Business API secrets.'
    };
  }

  const result = await dispatchViaMetaCloudApi(recipientDigits, personName, message);
  const logEntry: ServerWhatsAppLog = {
    id: `WHLOG_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    reminderId,
    personName,
    recipientNumber: `+${recipientDigits}`,
    year: currentYear,
    message,
    status: result.ok ? 'SENT' : 'FAILED',
    provider: 'WHATSAPP_CLOUD_API',
    sentAtIso: nowIso,
    ...(result.error ? { error: result.error } : {})
  };
  appendUserLog(uid, logEntry);

  if (result.ok) {
    sentBirthdayKeys.add(`${uid}:${reminderId}:${currentYear}`);
  }

  return {
    success: result.ok,
    cloudApiConfigured: true,
    messageId: result.messageId,
    error: result.error,
    log: logEntry
  };
}

function getZonedDateParts(tz: string): {
  year: number;
  month: number;
  day: number;
  hhmm: string;
} {
  const now = new Date();
  let safeTz = tz || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: safeTz }).format(now);
  } catch {
    safeTz = 'Asia/Kolkata';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : (map.hour || '00').padStart(2, '0');
  const minute = (map.minute || '00').padStart(2, '0');

  return {
    year: Number(map.year) || now.getFullYear(),
    month: Number(map.month) || now.getMonth() + 1,
    day: Number(map.day) || now.getDate(),
    hhmm: `${hour}:${minute}`
  };
}

function isLeapYear(yr: number): boolean {
  return (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
}

function doesBirthdayMatchToday(dobStr: string, year: number, month: number, day: number): {
  matches: boolean;
  turningAge: number | null;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr);
  if (!m) return { matches: false, turningAge: null };
  const bYear = Number(m[1]);
  const bMonth = Number(m[2]);
  const bDay = Number(m[3]);
  const expectedDay = bMonth === 2 && bDay === 29 && !isLeapYear(year) ? 28 : bDay;
  const matches = bMonth === month && expectedDay === day;
  const rawAge = year - bYear;
  const turningAge = bYear >= 1900 && rawAge > 0 && rawAge <= 130 ? rawAge : null;
  return { matches, turningAge };
}

async function runWhatsAppBirthdayTick() {
  if (userWhatsAppStates.size === 0) return;
  if (sentBirthdayKeys.size > 10000) sentBirthdayKeys.clear();

  const env = getWhatsAppEnv();

  for (const [uid, state] of Array.from(userWhatsAppStates.entries())) {
    if (!state.config.enabled || state.birthdays.length === 0) continue;

    const zoned = getZonedDateParts(state.config.timezone);
    // Fire at or after the configured sendTime on the birthday (deduped strictly once per year)
    if (zoned.hhmm < state.config.sendTime) continue;

    for (const bday of state.birthdays) {
      if (!bday.whatsappAutoSend) continue;
      if (bday.lastWhatsappSentYear === zoned.year) continue;

      const dedupeKey = `${uid}:${bday.id}:${zoned.year}`;
      if (sentBirthdayKeys.has(dedupeKey)) continue;

      const { matches, turningAge } = doesBirthdayMatchToday(
        bday.date,
        zoned.year,
        zoned.month,
        zoned.day
      );
      if (!matches) continue;

      const recipientDigits = normalizePhoneDigits(
        bday.whatsappNumber,
        state.config.defaultCountryCode
      );
      if (!recipientDigits) continue;

      const message = renderTemplateText(state.config.templateBody, {
        name: bday.personName,
        relation: bday.relation,
        age: turningAge,
        sender: state.config.senderName
      });

      sentBirthdayKeys.add(dedupeKey);

      if (env.configured) {
        const res = await dispatchViaMetaCloudApi(recipientDigits, bday.personName, message);
        const logEntry: ServerWhatsAppLog = {
          id: `WHLOG_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          reminderId: bday.id,
          personName: bday.personName,
          recipientNumber: `+${recipientDigits}`,
          year: zoned.year,
          message,
          status: res.ok ? 'SENT' : 'FAILED',
          provider: 'WHATSAPP_CLOUD_API',
          sentAtIso: new Date().toISOString(),
          ...(res.error ? { error: res.error } : {})
        };
        appendUserLog(uid, logEntry);

        if (res.ok) {
          bday.lastWhatsappSentYear = zoned.year;
          await sendPushToUser(uid, {
            title: `Birthday Wish Sent: ${bday.personName}`,
            body: `Automatically sent WhatsApp birthday wish to +${recipientDigits}.`,
            tag: `wa-bday-${bday.id}-${zoned.year}`,
            url: '/?view=REMINDERS',
            category: 'PERSONAL',
            reminderId: bday.id
          }).catch(() => {});
        }
      } else {
        // Cloud API not configured: send a helpful push alert so user can open 1-click WhatsApp wish
        await sendPushToUser(uid, {
          title: `Birthday Today: ${bday.personName}`,
          body: `Open Reminders to send your pre-filled WhatsApp wish to +${recipientDigits}.`,
          tag: `wa-bday-alert-${bday.id}-${zoned.year}`,
          url: '/?view=REMINDERS',
          category: 'PERSONAL',
          reminderId: bday.id
        }).catch(() => {});
      }
    }
  }
}

let whatsappTimer: NodeJS.Timeout | null = null;

export function startWhatsAppBirthdayScheduler() {
  if (whatsappTimer) return;
  whatsappTimer = setInterval(() => {
    void runWhatsAppBirthdayTick();
  }, 60_000);
}
