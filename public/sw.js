// Schoolwell PWA Service Worker
const CACHE_NAME = 'schoolwell-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// A fetch handler is required by Chrome for PWA installability criteria
self.addEventListener('fetch', (event) => {
  // Let network handle requests directly; can be expanded for offline assets
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // API reads already have session-aware sharing in the app. Let the browser
  // fetch them directly, without another worker hop or an offline fallback.
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});
