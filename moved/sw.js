// Replaces the app's offline copy on phones that installed it from the old address,
// so they see the notice. Leaves saved data (IndexedDB) alone.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  // Not awaited: the reload waits for this worker to finish activating, so waiting for it would hang both.
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
