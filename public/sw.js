// Service Worker for My Digital Wardrobe PWA Shell
// SECURITY RULE: NEVER cache /api/*, /auth/*, supabase.co URLs, signed URLs, or private user media.

const SHELL_CACHE = 'mdw-shell-v2';
const SHELL_ASSETS = [
  '/offline',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
      ),
  );
  self.clients.claim();
});

function isSensitiveOrDynamicRequest(url) {
  if (url.origin !== self.location.origin) {
    return true; // Never cache third-party or Supabase Storage / signed URLs
  }
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.includes('token=')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (isSensitiveOrDynamicRequest(url)) {
    return; // Pass straight to network without touching caches
  }

  // Navigation requests: network first with offline shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/offline');
        return cached || new Response('Offline — reconnect to access private wardrobe data.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }),
    );
    return;
  }

  // Only cache immutable static application shell assets & content-hashed production assets.
  // Never cache unhashed /_next/static/ dev chunks (which share paths across edits and cause hydration mismatches).
  const isHashedNextStatic =
    url.pathname.startsWith('/_next/static/') &&
    !url.search &&
    (/[-.][a-f0-9]{8,}\./i.test(url.pathname) || url.pathname.startsWith('/_next/static/media/'));

  const isStaticAsset =
    isHashedNextStatic ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/offline';

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return response;
      });
    }),
  );
});
