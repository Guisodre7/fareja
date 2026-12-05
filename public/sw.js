/* Raero — service worker: recebe notificações push e abre o painel ao tocar. Não guarda dados. */
// sem endereço no aviso: no app, a conta; no painel pessoal (admin), os alertas
const PADRAO = self.location.hostname.startsWith('app.') ? '/conta' : '/painel/#alertas';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  // tela do Raero aberta: atualiza na hora, sem esperar o toque na notificação
  const avisarTelas = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((list) => list.forEach((c) => c.postMessage({ tipo: 'aviso', tag: data.tag || null })));
  const mostrar = self.registration.showNotification(data.title || 'Raero', {
    body: data.body || 'Novo alerta de preço.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'radar-aereo',
    renotify: true,
    data: { url: data.url || PADRAO },
  });
  event.waitUntil(Promise.all([avisarTelas, mostrar]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || PADRAO, self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        const atual = new URL(client.url);
        if (atual.origin === target.origin && 'focus' in client) {
          // mesma tela: só leva ao trecho certo; outra tela (ex.: app x painel): navega até ela
          if (atual.pathname === target.pathname) client.postMessage({ hash: target.hash });
          else if ('navigate' in client) client.navigate(target.href);
          return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
