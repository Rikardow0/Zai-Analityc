// Handles system notification taps on PC and mobile PWAs.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetTab =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.targetTab === 'string'
      ? event.notification.data.targetTab
      : 'dashboard';

  const targetHash = `#${targetTab}`;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({ type: 'ZAI_NAVIGATE_TAB', tab: targetTab });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(`./${targetHash}`);
        }
        return undefined;
      })
  );
});
