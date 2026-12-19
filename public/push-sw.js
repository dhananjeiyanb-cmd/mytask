/* Service Worker Push & Notification Click Handler */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Smart Reminder',
    body: 'You have a scheduled habit or water reminder.',
    tag: 'habit-reminder',
    url: '/?view=HABIT_TRACKER&tab=OVERVIEW',
    category: 'SYSTEM',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const isWater = payload.category === 'WATER';
  const isHabit = payload.category === 'HABIT';
  const glassSizeMl = Number(payload.glassSizeMl) > 0 ? Number(payload.glassSizeMl) : 250;

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'habit-reminder',
    renotify: true,
    requireInteraction: isWater || isHabit,
    vibrate: isWater || isHabit ? [200, 100, 200] : undefined,
    actions: isWater
      ? [
          { action: 'LOG_WATER', title: `Drank ${glassSizeMl}ml` },
          { action: 'SNOOZE_WATER', title: 'Snooze 10m' },
        ]
      : undefined,
    data: {
      url: payload.url || (isWater ? '/?view=HABIT_TRACKER&tab=WATER' : '/?view=HABIT_TRACKER&tab=OVERVIEW'),
      category: payload.category || 'SYSTEM',
      reminderId: payload.reminderId || '',
      occurrenceId: payload.occurrenceId || '',
      glassSizeMl,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || '';
  const baseUrl = data.url || '/?view=HABIT_TRACKER&tab=WATER';
  const separator = baseUrl.includes('?') ? '&' : '?';
  const targetUrl = action ? `${baseUrl}${separator}action=${encodeURIComponent(action)}` : baseUrl;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({
            type: 'HABIT_NOTIFICATION_CLICK',
            payload: { ...data, action },
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
