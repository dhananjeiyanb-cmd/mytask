import {
  ReminderItem,
  WhatsAppBirthdayConfig,
  WhatsAppBirthdayTemplate,
  WhatsAppDeliveryLog
} from '../types';
import { getCurrentUserIdToken } from '../lib/firebase';
import { formatReminderFullDate, getReminderOccurrenceInfo } from './reminderUtils';

export const DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES: WhatsAppBirthdayTemplate[] = [
  {
    id: 'tpl_warm_classic',
    name: 'Warm & Classic',
    body: 'Happy Birthday {{name}}! Wishing you a wonderful year ahead filled with good health, happiness, and success. Have a fantastic day! — {{sender}}',
    isDefault: true
  },
  {
    id: 'tpl_formal_academic',
    name: 'Professional / Colleague',
    body: 'Warm Birthday Wishes, {{name}}! May the coming year bring you continued success, good health, and memorable achievements. Best regards, {{sender}}'
  },
  {
    id: 'tpl_family_heartfelt',
    name: 'Family & Loved Ones',
    body: 'Happy Birthday dear {{name}}! Thank you for bringing so much joy and warmth into our lives. Wishing you endless happiness, love, and blessings always! — {{sender}}'
  },
  {
    id: 'tpl_short_sweet',
    name: 'Short & Sweet',
    body: 'Many more happy returns of the day, {{name}}! Wishing you all the very best today and always. — {{sender}}'
  }
];

export const DEFAULT_WHATSAPP_BIRTHDAY_CONFIG: WhatsAppBirthdayConfig = {
  enabled: true,
  senderWhatsAppNumber: '',
  senderName: 'Dhananjeiyan',
  defaultCountryCode: '91',
  sendTime: '09:00',
  timezone: 'Asia/Kolkata',
  activeTemplateId: DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES[0].id,
  templates: DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES,
  deliveryLogs: []
};

export const normalizeWhatsAppConfig = (
  raw?: Partial<WhatsAppBirthdayConfig> | null
): WhatsAppBirthdayConfig => {
  const templates =
    Array.isArray(raw?.templates) && raw!.templates.length > 0
      ? raw!.templates
      : DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES;
  const activeId =
    raw?.activeTemplateId && templates.some((t) => t.id === raw.activeTemplateId)
      ? raw.activeTemplateId
      : templates[0].id;

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : true,
    senderWhatsAppNumber: typeof raw?.senderWhatsAppNumber === 'string' ? raw.senderWhatsAppNumber : '',
    senderName: typeof raw?.senderName === 'string' && raw.senderName.trim() ? raw.senderName : 'Dhananjeiyan',
    defaultCountryCode:
      typeof raw?.defaultCountryCode === 'string' && raw.defaultCountryCode.replace(/\D/g, '')
        ? raw.defaultCountryCode.replace(/\D/g, '').slice(0, 4)
        : '91',
    sendTime: typeof raw?.sendTime === 'string' && /^\d{2}:\d{2}$/.test(raw.sendTime) ? raw.sendTime : '09:00',
    timezone: typeof raw?.timezone === 'string' && raw.timezone.trim() ? raw.timezone : 'Asia/Kolkata',
    activeTemplateId: activeId,
    templates,
    deliveryLogs: Array.isArray(raw?.deliveryLogs) ? raw!.deliveryLogs.slice(0, 100) : [],
    updatedAt: raw?.updatedAt
  };
};

/**
 * Strips punctuation and normalizes a phone/WhatsApp number to pure E.164 digits (no "+").
 * Example: "+91 98765-43210" -> "919876543210", "9876543210" (default CC 91) -> "919876543210".
 */
export const normalizeWhatsAppDigits = (
  rawNumber?: string | null,
  defaultCountryCode = '91'
): string => {
  if (!rawNumber || typeof rawNumber !== 'string') return '';
  let digits = rawNumber.replace(/\D/g, '');
  if (!digits) return '';

  // Remove international exit prefix "00" if present
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }
  // Remove single leading trunk zero on 11-digit local numbers (e.g. 09876543210)
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  const cleanCC = (defaultCountryCode || '91').replace(/\D/g, '') || '91';
  if (digits.length === 10) {
    digits = `${cleanCC}${digits}`;
  }

  if (digits.length < 8 || digits.length > 15) return '';
  return digits;
};

export const formatWhatsAppDisplay = (
  rawNumber?: string | null,
  defaultCountryCode = '91'
): string => {
  const digits = normalizeWhatsAppDigits(rawNumber, defaultCountryCode);
  if (!digits) return (rawNumber || '').trim();
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
};

export const getEffectiveWhatsAppNumber = (reminder: ReminderItem): string => {
  return (reminder.whatsappNumber || reminder.phone || '').trim();
};

export const getActiveBirthdayTemplate = (
  config: WhatsAppBirthdayConfig
): WhatsAppBirthdayTemplate => {
  const found = config.templates.find((t) => t.id === config.activeTemplateId);
  return found || config.templates[0] || DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES[0];
};

export const renderBirthdayMessage = (
  templateBody: string,
  params: {
    name: string;
    relation?: string;
    age?: number | null;
    sender?: string;
  }
): string => {
  const cleanName = (params.name || 'Friend').trim();
  const cleanRelation = (params.relation || '').trim();
  const cleanSender = (params.sender || 'Best Wishes').trim();
  const ageText = params.age && params.age > 0 ? String(params.age) : '';

  return (templateBody || DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES[0].body)
    .replace(/\{\{\s*name\s*\}\}/gi, cleanName)
    .replace(/\{\{\s*relation\s*\}\}/gi, cleanRelation)
    .replace(/\{\{\s*age\s*\}\}/gi, ageText)
    .replace(/\{\{\s*sender\s*\}\}/gi, cleanSender)
    .replace(/\s{2,}/g, ' ')
    .trim();
};

export const renderBirthdayMessageForReminder = (
  reminder: ReminderItem,
  config: WhatsAppBirthdayConfig,
  customTemplateBody?: string
): string => {
  const info = getReminderOccurrenceInfo(reminder);
  const personName = (
    reminder.personName ||
    reminder.title.replace(/'s\s+birthday$/i, '').replace(/\s+birthday$/i, '')
  ).trim();
  const tpl = customTemplateBody ?? getActiveBirthdayTemplate(config).body;

  return renderBirthdayMessage(tpl, {
    name: personName || reminder.title,
    relation: reminder.relation,
    age: info.turningAge,
    sender: config.senderName || 'Best Wishes'
  });
};

export const renderWhatsAppMessageForReminder = (
  reminder: ReminderItem,
  config: WhatsAppBirthdayConfig = DEFAULT_WHATSAPP_BIRTHDAY_CONFIG
): string => {
  if (reminder.type === 'BIRTHDAY') {
    return renderBirthdayMessageForReminder(reminder, config);
  }

  const info = getReminderOccurrenceInfo(reminder);
  const formattedDate = formatReminderFullDate(info.nextDate || reminder.date);
  const sender = (config.senderName || '').trim();

  if (reminder.type === 'SPECIAL_DAY') {
    const title = reminder.title.trim();
    const isAnniversary =
      /anniversary/i.test(title) || /anniversary/i.test(reminder.relation || '');
    const greeting = isAnniversary
      ? `Happy ${title}! Wishing you continued joy, love, and wonderful memories ahead.`
      : `Warm wishes on ${title}! Wishing you a joyful and memorable day.`;
    const extra = reminder.notes?.trim() ? `\n${reminder.notes.trim()}` : '';
    return `${greeting}${extra}${sender ? `\n— ${sender}` : ''}`.trim();
  }

  if (reminder.type === 'BILL') {
    const parts: string[] = [`Bill Reminder: ${reminder.title}`];
    if (reminder.amount) parts.push(`Amount: ${reminder.amount}`);
    parts.push(`Due: ${formattedDate}`);
    if (reminder.consumerNumber) parts.push(`A/C / ID: ${reminder.consumerNumber}`);
    if (reminder.notes?.trim()) parts.push(`Note: ${reminder.notes.trim()}`);
    return parts.join('\n');
  }

  const parts: string[] = [`Reminder: ${reminder.title}`];
  const schedule = reminder.allDay
    ? formattedDate
    : `${formattedDate} at ${reminder.time || '09:00'}`;
  parts.push(`Date: ${schedule}`);
  if (reminder.notes?.trim()) parts.push(reminder.notes.trim());
  if (sender) parts.push(`— ${sender}`);
  return parts.join('\n');
};

export const buildWhatsAppDirectUrl = (
  rawNumber: string,
  message: string,
  defaultCountryCode = '91'
): string | null => {
  const digits = normalizeWhatsAppDigits(rawNumber, defaultCountryCode);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

/**
 * Builds a 1-tap WhatsApp deep link that works directly on mobile phones (opens the WhatsApp app)
 * and desktop browsers. If a recipient number is saved, it opens that person's chat directly
 * with the message pre-filled; otherwise it opens WhatsApp's contact picker with the message ready.
 */
export const buildWhatsAppShareUrl = (
  rawNumber: string | undefined | null,
  message: string,
  defaultCountryCode = '91'
): string => {
  const digits = normalizeWhatsAppDigits(rawNumber, defaultCountryCode);
  if (digits) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
};

// ============================================================================
// Authenticated Backend API Clients for Automatic WhatsApp Delivery
// ============================================================================
export interface WhatsAppServerStatus {
  cloudApiConfigured: boolean;
  templateMode: boolean;
  syncedBirthdaysCount: number;
  autoSendEnabled: boolean;
  sendTime: string;
  timezone: string;
  recentLogs: WhatsAppDeliveryLog[];
}

export const fetchWhatsAppServerStatus = async (): Promise<WhatsAppServerStatus | null> => {
  try {
    const token = await getCurrentUserIdToken();
    if (!token) return null;
    const resp = await fetch('/api/whatsapp/status', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.success) return null;
    return {
      cloudApiConfigured: Boolean(data.cloudApiConfigured),
      templateMode: Boolean(data.templateMode),
      syncedBirthdaysCount: Number(data.syncedBirthdaysCount || 0),
      autoSendEnabled: Boolean(data.autoSendEnabled),
      sendTime: String(data.sendTime || '09:00'),
      timezone: String(data.timezone || 'Asia/Kolkata'),
      recentLogs: Array.isArray(data.recentLogs) ? data.recentLogs : []
    };
  } catch {
    return null;
  }
};

export const syncWhatsAppBirthdaySchedule = async (
  config: WhatsAppBirthdayConfig,
  reminders: ReminderItem[]
): Promise<WhatsAppServerStatus | null> => {
  try {
    const token = await getCurrentUserIdToken();
    if (!token) return null;

    const activeTemplate = getActiveBirthdayTemplate(config);
    const birthdays = reminders
      .filter((r) => r.type === 'BIRTHDAY' && !r.isCompleted)
      .map((r) => ({
        id: r.id,
        personName:
          r.personName ||
          r.title.replace(/'s\s+birthday$/i, '').replace(/\s+birthday$/i, '').trim() ||
          r.title,
        date: r.date,
        relation: r.relation || '',
        whatsappNumber: getEffectiveWhatsAppNumber(r),
        whatsappAutoSend: r.whatsappAutoSend !== false,
        lastWhatsappSentYear: r.lastWhatsappSentYear || 0
      }));

    const resp = await fetch('/api/whatsapp/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        config: {
          enabled: config.enabled,
          senderWhatsAppNumber: config.senderWhatsAppNumber,
          senderName: config.senderName,
          defaultCountryCode: config.defaultCountryCode,
          sendTime: config.sendTime,
          timezone: config.timezone,
          templateBody: activeTemplate.body
        },
        birthdays
      })
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.success) return null;
    return {
      cloudApiConfigured: Boolean(data.cloudApiConfigured),
      templateMode: Boolean(data.templateMode),
      syncedBirthdaysCount: Number(data.syncedBirthdaysCount || 0),
      autoSendEnabled: Boolean(data.autoSendEnabled),
      sendTime: String(data.sendTime || config.sendTime),
      timezone: String(data.timezone || config.timezone),
      recentLogs: Array.isArray(data.recentLogs) ? data.recentLogs : []
    };
  } catch {
    return null;
  }
};

export const sendWhatsAppBirthdayNowApi = async (params: {
  reminderId: string;
  personName: string;
  recipientNumber: string;
  message: string;
  defaultCountryCode?: string;
}): Promise<{
  success: boolean;
  cloudApiConfigured: boolean;
  messageId?: string;
  error?: string;
  log?: WhatsAppDeliveryLog;
}> => {
  const token = await getCurrentUserIdToken();
  if (!token) {
    return {
      success: false,
      cloudApiConfigured: false,
      error: 'Please sign in to send automated WhatsApp messages.'
    };
  }

  try {
    const resp = await fetch('/api/whatsapp/send-now', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(params)
    });
    const data = await resp.json().catch(() => ({}));
    return {
      success: Boolean(resp.ok && data?.success),
      cloudApiConfigured: Boolean(data?.cloudApiConfigured),
      messageId: typeof data?.messageId === 'string' ? data.messageId : undefined,
      error: typeof data?.message === 'string' ? data.message : undefined,
      log: data?.log
    };
  } catch (err: any) {
    return {
      success: false,
      cloudApiConfigured: false,
      error: err?.message || 'Unable to reach the WhatsApp dispatch server.'
    };
  }
};
