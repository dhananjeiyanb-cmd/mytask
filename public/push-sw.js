/* Service Worker Push & Notification Click Handler */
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

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'habit-reminder',
    renotify: true,
    requireInteraction: payload.category === 'WATER' || payload.category === 'HABIT',
    data: {
      url: payload.url || '/?view=HABIT_TRACKER&tab=OVERVIEW',
      category: payload.category || 'SYSTEM',
      reminderId: payload.reminderId || '',
      occurrenceId: payload.occurrenceId || '',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/?view=HABIT_TRACKER&tab=WATER';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({
            type: 'HABIT_NOTIFICATION_CLICK',
            payload: data,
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
