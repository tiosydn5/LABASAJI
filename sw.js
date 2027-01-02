/**
 * LabaSaji Service Worker (labasaji-v28)
 * Full Local-First Offline PWA:
 * - /api/*, /admin.html, /js/admin.js, /panduan-aktivasi.html are strictly Network-Only.
 * - All app shell assets (including local Tailwind, Lucide, Poppins woff2, icons) are precached.
 */

const CACHE_NAME = 'labasaji-v28';

const NETWORK_ONLY_PATHS = [
  '/admin.html',
  '/js/admin.js',
  '/panduan-aktivasi.html',
];

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tailwind.css',
  './css/style.css',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/living-kitchen-scene.jpg',
  './assets/poster-header-corners.png',
  './assets/fonts/poppins-400.woff2',
  './assets/fonts/poppins-500.woff2',
  './assets/fonts/poppins-600.woff2',
  './assets/fonts/poppins-700.woff2',
  './js/vendor/lucide.min.js',
  './js/app.js',
  './js/config.js',
  './js/license.js',
  './js/pwaInstall.js',
  './js/db.js',
  './js/utils.js',
  './js/router.js',
  './js/presets.js',
  './js/hppEngine.js',
  './js/ingredientCatalog.js',
  './js/opsEngine.js',
  './js/proOps.js',
  './js/analyticsCharts.js',
  './js/menuCatalogPoster.js',
  './js/simEngine.js',
  './js/pinAuth.js',
  './js/reports.js',
  './js/storeExtras.js',
  './js/motionEngine.js',
  './js/livingHeader.js',
  './js/views/dashboard.js',
  './js/views/dapur.js',
  './js/views/dapurBahan.js',
  './js/views/dapurSubResep.js',
  './js/views/dapurMenu.js',
  './js/views/dapurOpname.js',
  './js/views/kasir.js',
  './js/views/kasirPos.js',
  './js/views/kasirShift.js',
  './js/views/kasirPengeluaran.js',
  './js/views/kasirKasbon.js',
  './js/views/kasirAmplop.js',
  './js/views/belanja.js',
  './js/views/simulasi.js',
  './js/views/simBorongan.js',
  './js/views/menuMatrix.js',
  './js/views/upgradeModal.js',
  './js/views/placeholders.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // WAJIB: Bypass semua request /api/* serta halaman admin & panduan (Network-Only)
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/') || NETWORK_ONLY_PATHS.includes(url.pathname)) {
      return;
    }
  }

  if (request.method !== 'GET') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Same-origin app shell: Network-First with Cache Fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request, { cache: 'no-cache' });
          if (response && response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          return cached || cache.match('./index.html');
        }
      })
    );
    return;
  }

  // External assets fallback
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response('', { status: 503, statusText: 'Offline' });
      }
    })
  );
});
