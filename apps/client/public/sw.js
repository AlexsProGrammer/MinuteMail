// Only for notifications on phones. It caches nothing and handles no requests.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  if (!path) return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async ([tab]) => {
      if (!tab) return self.clients.openWindow(`/#${path}`);
      await tab.focus();
      tab.postMessage({ type: 'open-email', path });
    }),
  );
});
