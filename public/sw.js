const CACHE_NAME = 'career-desk-static-v2';
const OFFLINE_URL = '/offline.html';

// Precache ONLY public static app-shell assets (never user/Supabase data or auth HTML).
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icon.svg',
  '/favicon.png',
  '/favicon-32x32.png',
  '/career-desk-mark.png',
  '/career-desk-logo.png',
  '/career-desk-logo.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

const STATIC_ASSET_EXTENSIONS = /\.(?:js|mjs|css|png|jpg|jpeg|svg|webp|ico|woff2?|ttf|webmanifest)$/i;
const SENSITIVE_PATH_PREFIXES = ['/auth/', '/rest/', '/storage/', '/realtime/', '/functions/', '/api/'];

function shouldBypassCache(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never touch Supabase or any third-party/cross-origin API request.
  const host = url.hostname.toLowerCase();
  if (host.includes('supabase')) return true;
  if (url.origin !== self.location.origin) return true;

  // Never cache authenticated requests or backend/API paths.
  if (request.headers.has('authorization') || request.headers.has('apikey')) return true;
  if (SENSITIVE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return true;

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_ASSETS.map((assetUrl) =>
          cache.add(new Request(assetUrl, { cache: 'reload' }))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;

  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassCache(request, url)) {
    return;
  }

  // Navigation requests: strictly network-first, fall back ONLY to /offline.html.
  // We intentionally do not cache authenticated HTML documents.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        if (cachedOffline) return cachedOffline;
        return new Response('Offline', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
    return;
  }

  // Same-origin static assets: cache-first with safe network fill.
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname === OFFLINE_URL ||
    STATIC_ASSET_EXTENSIONS.test(url.pathname);

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.ok &&
            networkResponse.type === 'basic'
          ) {
            const responseClone = networkResponse.clone();
            void caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
