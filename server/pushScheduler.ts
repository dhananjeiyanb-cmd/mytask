import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as webpush from 'web-push';
import type { PushSubscription } from 'web-push';

// ============================================================================
// Firebase Auth ID Token Verification (Starter-Tier Native X.509 Verification)
// ============================================================================
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function readFirebaseProjectId(): string {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed.projectId === 'string' ? parsed.projectId : '';
  } catch {
    return process.env.FIREBASE_PROJECT_ID || '';
  }
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Google Firebase public keys');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

function decodeBase64Url(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(
  authHeader: string | undefined
): Promise<{ uid: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8'));
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8'));
    const signature = decodeBase64Url(parts[2]);

    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (!FIREBASE_PROJECT_ID) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const isValid = verifier.verify(cert, signature);
    if (!isValid) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined
    };
  } catch {
    return null;
  }
}

// ============================================================================
// VAPID Key Management (Server-Side Only — Private Key Never Sent to Client)
// ============================================================================
const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
const envSubject = (process.env.VAPID_SUBJECT || 'mailto:notifications@workhabit.local').trim();

let activeVapidPublicKey = envPub;
let activeVapidPrivateKey = envPriv;
const vapidConfiguredViaEnv = Boolean(envPub && envPriv);

if (!vapidConfiguredViaEnv) {
  const generated = webpush.generateVAPIDKeys();
  activeVapidPublicKey = generated.publicKey;
  activeVapidPrivateKey = generated.privateKey;
}

webpush.setVapidDetails(envSubject, activeVapidPublicKey, activeVapidPrivateKey);

export function getVapidPublicInfo() {
  return {
    publicKey: activeVapidPublicKey,
    configuredViaEnv: vapidConfiguredViaEnv
  };
}

// ============================================================================
// SSRF-Safe Push Subscription Validation
// ============================================================================
const PRIVATE_HOST_REGEX =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\]|::1|fc|fd|fe80|172\.(1[6-9]|2\d|3[0-1])\.)/i;

export function validatePushSubscription(sub: unknown): PushSubscription | null {
  if (!sub || typeof sub !== 'object') return null;
  const candidate = sub as Record<string, unknown>;
  if (typeof candidate.endpoint !== 'string' || candidate.endpoint.length > 2000) return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidate.endpoint);
  } catch {
    return null;
  }
  if (parsedUrl.protocol !== 'https:') return null;
  if (PRIVATE_HOST_REGEX.test(parsedUrl.hostname)) return null;

  const keys = candidate.keys as Record<string, unknown> | undefined;
  if (!keys || typeof keys !== 'object') return null;
  if (typeof keys.p256dh !== 'string' || keys.p256dh.length < 16 || keys.p256dh.length > 300) return null;
  if (typeof keys.auth !== 'string' || keys.auth.length < 8 || keys.auth.length > 200) return null;

  return {
    endpoint: candidate.endpoint,
    keys: {
      p256dh: keys.p256dh,
      auth: keys.auth
    }
  };
}

// ============================================================================
// Per-User Subscription & Schedule Store + Background Scheduler
// ============================================================================
export interface SyncedWaterSchedule {
  enabled: boolean;
  startTime: string;
  endTime: string;
  intervalMinutes: number;
  activeDays: number[];
  dailyTargetMl: number;
  todayConsumedMl: number;
  glassSizeMl?: number;
  autoPauseWhenGoalReached: boolean;
}

export interface SyncedHabitReminder {
  id: string;
  name: string;
  reminderTime?: string;
  specificDays: number[];
  completedToday: boolean;
}

export interface SyncedRoutineReminder {
  id: string;
  title: string;
  time: string;
  repeatDays: number[];
  completedToday: boolean;
}

export interface SyncedSnoozeItem {
  id: string;
  occurrenceId: string;
  category: string;
  title: string;
  message: string;
  triggerAtIso: string;
}

export interface UserPushSchedule {
  timezone: string;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  water?: SyncedWaterSchedule;
  habits?: SyncedHabitReminder[];
  routines?: SyncedRoutineReminder[];
  snoozed?: SyncedSnoozeItem[];
  updatedAtIso: string;
}

const userSubscriptions = new Map<string, Map<string, PushSubscription>>();
const userSchedules = new Map<string, UserPushSchedule>();
const deliveredOccurrences = new Set<string>();

export function registerUserSubscription(uid: string, sub: PushSubscription): number {
  let subs = userSubscriptions.get(uid);
  if (!subs) {
    subs = new Map<string, PushSubscription>();
    userSubscriptions.set(uid, subs);
  }
  subs.set(sub.endpoint, sub);
  return subs.size;
}

export function removeUserSubscription(uid: string, endpoint?: string): number {
  const subs = userSubscriptions.get(uid);
  if (!subs) return 0;
  if (endpoint) {
    subs.delete(endpoint);
  } else {
    subs.clear();
  }
  if (subs.size === 0) {
    userSubscriptions.delete(uid);
    return 0;
  }
  return subs.size;
}

export function updateUserSchedule(uid: string, schedule: UserPushSchedule): void {
  userSchedules.set(uid, {
    ...schedule,
    timezone: typeof schedule.timezone === 'string' && schedule.timezone ? schedule.timezone : 'Asia/Kolkata',
    updatedAtIso: new Date().toISOString()
  });
}

export function getUserPushStatus(uid: string) {
  const subs = userSubscriptions.get(uid);
  return {
    subscriptionCount: subs ? subs.size : 0,
    hasSchedule: userSchedules.has(uid),
    vapidConfiguredViaEnv
  };
}

interface PushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
  category: string;
  reminderId?: string;
  occurrenceId?: string;
  glassSizeMl?: number;
}

export async function sendPushToUser(
  uid: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  const subs = userSubscriptions.get(uid);
  if (!subs || subs.size === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  let sent = 0;
  let failed = 0;
  let removed = 0;
  const serialized = JSON.stringify(payload);

  for (const [endpoint, sub] of Array.from(subs.entries())) {
    try {
      await webpush.sendNotification(sub, serialized, { TTL: 300 });
      sent++;
    } catch (err: any) {
      failed++;
      const statusCode = err?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        subs.delete(endpoint);
        removed++;
      }
    }
  }

  if (subs.size === 0) {
    userSubscriptions.delete(uid);
  }

  return { sent, failed, removed };
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function getZonedNow(tz: string): { dateStr: string; hhmm: string; dayOfWeek: number; totalMinutes: number } {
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
    weekday: 'short',
    hour12: false
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : (map.hour || '00').padStart(2, '0');
  const minute = (map.minute || '00').padStart(2, '0');
  const weekdayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6
  };

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${hour}:${minute}`,
    dayOfWeek: weekdayMap[map.weekday || 'Mon'] ?? 1,
    totalMinutes: Number(hour) * 60 + Number(minute)
  };
}

function isQuietTime(nowMin: number, start: string, end: string): boolean {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  if (s === null || e === null) return false;
  if (s <= e) return nowMin >= s && nowMin <= e;
  return nowMin >= s || nowMin <= e;
}

function buildWaterTimes(startTime: string, endTime: string, intervalMinutes: number): string[] {
  const start = parseMinutes(startTime);
  const end = parseMinutes(endTime);
  const step = Math.max(5, Math.min(480, Math.round(intervalMinutes || 45)));
  if (start === null || end === null || end < start) return [];
  const list: string[] = [];
  for (let t = start; t <= end; t += step) {
    const h = String(Math.floor(t / 60)).padStart(2, '0');
    const m = String(t % 60).padStart(2, '0');
    list.push(`${h}:${m}`);
    if (list.length >= 120) break;
  }
  return list;
}

async function runPushSchedulerTick() {
  if (userSubscriptions.size === 0) return;

  // Keep delivered occurrence cache bounded
  if (deliveredOccurrences.size > 5000) {
    deliveredOccurrences.clear();
  }

  const nowMs = Date.now();

  for (const [uid, schedule] of Array.from(userSchedules.entries())) {
    const subs = userSubscriptions.get(uid);
    if (!subs || subs.size === 0) continue;

    const zoned = getZonedNow(schedule.timezone);
    if (
      schedule.quietHoursEnabled &&
      isQuietTime(zoned.totalMinutes, schedule.quietHoursStart, schedule.quietHoursEnd)
    ) {
      continue;
    }

    // 1. Water Reminder Schedule
    if (schedule.water && schedule.water.enabled) {
      const w = schedule.water;
      const goalReached = w.autoPauseWhenGoalReached && w.todayConsumedMl >= w.dailyTargetMl;
      const activeDays =
        Array.isArray(w.activeDays) && w.activeDays.length > 0 ? w.activeDays : [0, 1, 2, 3, 4, 5, 6];
      const dayActive = activeDays.includes(zoned.dayOfWeek);

      if (!goalReached && dayActive) {
        const times = buildWaterTimes(w.startTime, w.endTime, w.intervalMinutes);
        const matchedSlot = times.find((slotHHMM) => {
          const slotMin = parseMinutes(slotHHMM);
          if (slotMin === null) return false;
          const diff = zoned.totalMinutes - slotMin;
          return diff === 0 || diff === 1;
        });

        if (matchedSlot) {
          const occKey = `${uid}:water:${zoned.dateStr}:${matchedSlot}`;
          if (!deliveredOccurrences.has(occKey)) {
            deliveredOccurrences.add(occKey);
            const glassSizeMl = w.glassSizeMl && w.glassSizeMl > 0 ? Math.round(w.glassSizeMl) : 250;
            await sendPushToUser(uid, {
              title: 'WATER REMINDER',
              body: `Time to drink ${glassSizeMl} ml of water. Today: ${w.todayConsumedMl} / ${w.dailyTargetMl} ml.`,
              tag: `water-${matchedSlot}`,
              url: '/?view=HABIT_TRACKER&tab=WATER',
              category: 'WATER',
              occurrenceId: occKey,
              glassSizeMl
            });
          }
        }
      }
    }

    // 2. Habit Reminders
    if (Array.isArray(schedule.habits)) {
      for (const habit of schedule.habits) {
        if (habit.completedToday || !habit.reminderTime) continue;
        if (!Array.isArray(habit.specificDays) || !habit.specificDays.includes(zoned.dayOfWeek)) continue;
        if (habit.reminderTime === zoned.hhmm) {
          const occKey = `${uid}:habit:${habit.id}:${zoned.dateStr}:${zoned.hhmm}`;
          if (!deliveredOccurrences.has(occKey)) {
            deliveredOccurrences.add(occKey);
            await sendPushToUser(uid, {
              title: `Habit Reminder: ${habit.name}`,
              body: `Scheduled for ${zoned.hhmm}. Open Habit Tracker to mark complete or snooze.`,
              tag: `habit-${habit.id}`,
              url: '/?view=HABIT_TRACKER&tab=HABITS',
              category: 'HABIT',
              reminderId: habit.id,
              occurrenceId: occKey
            });
          }
        }
      }
    }

    // 3. Routine Reminders
    if (Array.isArray(schedule.routines)) {
      for (const routine of schedule.routines) {
        if (routine.completedToday || !routine.time) continue;
        if (!Array.isArray(routine.repeatDays) || !routine.repeatDays.includes(zoned.dayOfWeek)) continue;
        if (routine.time === zoned.hhmm) {
          const occKey = `${uid}:routine:${routine.id}:${zoned.dateStr}:${zoned.hhmm}`;
          if (!deliveredOccurrences.has(occKey)) {
            deliveredOccurrences.add(occKey);
            await sendPushToUser(uid, {
              title: `Routine: ${routine.title}`,
              body: `Scheduled at ${zoned.hhmm} in your Daily Routine.`,
              tag: `routine-${routine.id}`,
              url: '/?view=HABIT_TRACKER&tab=ROUTINE',
              category: 'HABIT',
              reminderId: routine.id,
              occurrenceId: occKey
            });
          }
        }
      }
    }

    // 4. Snoozed Occurrences
    if (Array.isArray(schedule.snoozed)) {
      for (const s of schedule.snoozed) {
        const triggerMs = Date.parse(s.triggerAtIso);
        if (!Number.isFinite(triggerMs)) continue;
        if (triggerMs <= nowMs && nowMs - triggerMs <= 90_000) {
          const occKey = `${uid}:snooze:${s.id}`;
          if (!deliveredOccurrences.has(occKey)) {
            deliveredOccurrences.add(occKey);
            await sendPushToUser(uid, {
              title: `Snoozed Reminder: ${s.title}`,
              body: s.message || 'Your snoozed reminder is due now.',
              tag: `snooze-${s.id}`,
              url: s.category === 'WATER' ? '/?view=HABIT_TRACKER&tab=WATER' : '/?view=HABIT_TRACKER&tab=HABITS',
              category: s.category || 'HABIT',
              occurrenceId: occKey
            });
          }
        }
      }
    }
  }
}

let schedulerInterval: NodeJS.Timeout | null = null;

export function startPushScheduler() {
  if (schedulerInterval) return;
  schedulerInterval = setInterval(() => {
    void runPushSchedulerTick();
  }, 30_000);
}
