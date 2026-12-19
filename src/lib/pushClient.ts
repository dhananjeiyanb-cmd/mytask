import { getCurrentUserIdToken } from './firebase';

export type BrowserNotifPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export interface ShowBrowserNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  category?: string;
  glassSizeMl?: number;
  vibrate?: number[];
  requireInteraction?: boolean;
  actions?: Array<{ action: string; title: string }>;
  onClick?: () => void;
}

export function showBrowserDesktopNotification(options: ShowBrowserNotificationOptions): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const isWater = options.category === 'WATER';
  const glassSizeMl = options.glassSizeMl && options.glassSizeMl > 0 ? Math.round(options.glassSizeMl) : 250;
  const tag = options.tag || `reminder-${Date.now()}`;

  // Mobile Chrome & installed PWAs require ServiceWorkerRegistration.showNotification()
  // because `new Notification(...)` throws TypeError: Illegal constructor there.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg || navigator.serviceWorker.ready)
      .then((reg) => {
        if (!reg || typeof reg.showNotification !== 'function') {
          throw new Error('ServiceWorker showNotification unavailable');
        }
        const swOptions: NotificationOptions & {
          renotify?: boolean;
          vibrate?: number[];
          actions?: Array<{ action: string; title: string }>;
        } = {
          body: options.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          renotify: true,
          requireInteraction: options.requireInteraction ?? isWater,
          vibrate: options.vibrate ?? (isWater ? [200, 100, 200] : undefined),
          actions:
            options.actions ??
            (isWater
              ? [
                  { action: 'LOG_WATER', title: `Drank ${glassSizeMl}ml` },
                  { action: 'SNOOZE_WATER', title: 'Snooze 10m' }
                ]
              : undefined),
          data: {
            url: options.url || (isWater ? '/?view=HABIT_TRACKER&tab=WATER' : '/?view=HABIT_TRACKER&tab=OVERVIEW'),
            category: options.category || 'SYSTEM',
            glassSizeMl
          }
        };
        return reg.showNotification(options.title, swOptions);
      })
      .catch(() => {
        // Fallback to classic window Notification API for desktop browsers without an active SW
        try {
          const n = new Notification(options.title, {
            body: options.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag
          });
          n.onclick = () => {
            window.focus();
            if (options.onClick) options.onClick();
            n.close();
          };
        } catch {
          // ignore on restricted environments
        }
      });
    return true;
  }

  try {
    const n = new Notification(options.title, {
      body: options.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag
    });
    n.onclick = () => {
      window.focus();
      if (options.onClick) options.onClick();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isBackgroundPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function fetchPushServerConfig(): Promise<{
  publicKey: string;
  configuredViaEnv: boolean;
}> {
  const resp = await fetch('/api/push/vapid-public-key');
  if (!resp.ok) throw new Error('Unable to load push configuration');
  return await resp.json();
}

export async function fetchUserPushStatus(): Promise<{
  subscriptionCount: number;
  hasSchedule: boolean;
  vapidConfiguredViaEnv: boolean;
}> {
  const token = await getCurrentUserIdToken();
  if (!token) {
    return { subscriptionCount: 0, hasSchedule: false, vapidConfiguredViaEnv: false };
  }
  const resp = await fetch('/api/push/status', {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!resp.ok) {
    return { subscriptionCount: 0, hasSchedule: false, vapidConfiguredViaEnv: false };
  }
  return await resp.json();
}

export async function ensureBackgroundPushSubscription(): Promise<{
  success: boolean;
  message: string;
  configuredViaEnv?: boolean;
}> {
  if (!isBackgroundPushSupported()) {
    return { success: false, message: 'This browser does not support background Web Push.' };
  }
  if (Notification.permission !== 'granted') {
    return { success: false, message: 'Notification permission not granted yet.' };
  }
  const token = await getCurrentUserIdToken();
  if (!token) {
    return { success: false, message: 'Sign in required for background push.' };
  }
  return subscribeBrowserToBackgroundPush();
}

export async function subscribeBrowserToBackgroundPush(): Promise<{
  success: boolean;
  message: string;
  configuredViaEnv?: boolean;
}> {
  if (!isBackgroundPushSupported()) {
    return { success: false, message: 'This browser does not support Service Worker Web Push.' };
  }
  if (Notification.permission !== 'granted') {
    return { success: false, message: 'Please enable Browser Desktop Notifications first.' };
  }

  const token = await getCurrentUserIdToken();
  if (!token) {
    return { success: false, message: 'Please sign in to register background push notifications.' };
  }

  try {
    const { publicKey, configuredViaEnv } = await fetchPushServerConfig();
    if (!publicKey) {
      return { success: false, message: 'Server VAPID public key is unavailable.' };
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }

    const resp = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ subscription: subscription.toJSON() })
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      return { success: false, message: errData.message || 'Server rejected push subscription.' };
    }

    return {
      success: true,
      configuredViaEnv,
      message: configuredViaEnv
        ? 'Background Web Push subscribed with persistent server VAPID keys.'
        : 'Background Web Push subscribed (using ephemeral runtime VAPID keys; set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY env secrets for persistence across server restarts).'
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Unable to subscribe to Web Push in this browser context.'
    };
  }
}

export async function unsubscribeBrowserFromBackgroundPush(): Promise<void> {
  const token = await getCurrentUserIdToken();
  let endpoint: string | undefined;
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe();
      }
    } catch {
      // ignore
    }
  }
  if (token) {
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ endpoint })
    }).catch(() => {});
  }
}

export async function syncScheduleToPushServer(schedulePayload: Record<string, unknown>): Promise<void> {
  const token = await getCurrentUserIdToken();
  if (!token) return;
  await fetch('/api/push/sync-schedule', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(schedulePayload)
  }).catch(() => {});
}

export async function sendServerTestPush(): Promise<{ success: boolean; message: string }> {
  const token = await getCurrentUserIdToken();
  if (!token) {
    return { success: false, message: 'Sign in required to send a server push test.' };
  }
  try {
    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { success: false, message: data.message || 'Server test push failed.' };
    }
    return { success: true, message: `Delivered test push to ${data.sent || 1} subscribed device(s).` };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error sending test push.' };
  }
}
