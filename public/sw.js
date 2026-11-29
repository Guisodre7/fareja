/* Raero — service worker: recebe notificações push e abre o painel ao tocar. Não guarda dados. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Raero', {
      body: data.body || 'Novo alerta de preço.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag || 'radar-aereo',
      renotify: true,
      data: { url: data.url || '/painel/#alertas' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/painel/#alertas', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).origin === target.origin && 'focus' in client) {
          client.postMessage({ hash: target.hash });
          return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
