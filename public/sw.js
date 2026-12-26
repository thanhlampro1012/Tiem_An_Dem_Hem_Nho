/* Offline-first PWA Service Worker for Tiệm Ăn Đêm Hẻm Nhỏ (v14) */
const CACHE_PREFIX = 'midnight-alley-bistro-';
const CACHE_NAME = 'midnight-alley-bistro-v14';
const CORE_ASSETS = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const indexUrl = new URL('./index.html', self.registration.scope).toString();
  const isHtmlNav =
    event.request.mode === 'navigate' ||
    reqUrl.pathname.endsWith('/') ||
    reqUrl.pathname.endsWith('.html');

  // Network-First cho trang HTML để luôn nhận bản cập nhật mới nhất, tự fallback cache khi mất mạng
  if (isHtmlNav) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(indexUrl, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((cache) =>
            cache
              .match(indexUrl, { ignoreSearch: true })
              .then((c) => c || cache.match(event.request, { ignoreSearch: true }))
          )
        )
    );
    return;
  }

  // Cache-First cho tài nguyên tĩnh (.webp, JS đã gắn hash, manifest)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const copy = res.clone();
              void cache.put(event.request, copy).catch(() => {});
            }
            return res;
          })
          .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
      })
    )
  );
});
