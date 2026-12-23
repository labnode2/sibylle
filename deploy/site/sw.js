// https://sibylle.cc/sw.js, where the app was until it moved to https://app.sibylle.cc. Browsers
// that had the app there fetch this instead of its service worker (frontend/src/sw.ts): it empties
// the app's cache, removes itself, then reloads the open windows, which nginx.conf leads to the app.
self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) await caches.delete(name);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        await client.navigate(client.url).catch(() => undefined);
      }
    })(),
  );
});
