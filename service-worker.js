// Finanzas 2.0 — Service Worker v1.0
// Estrategia: Cache-first para assets, Network-first para navegación, offline fallback.
// IMPORTANTE: No toca datos financieros (localStorage — fuera del alcance del SW).

const CACHE_NAME = 'finanzas2-v7';

// Recursos a precargar en la instalación
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './favicon-32x32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-192-maskable.png',
  './icon-512.png',
  './icon-512-maskable.png',
  // Estilos
  './styles/tokens.css',
  './styles/base.css',
  './styles/components.css',
  './styles/views.css',
  // Fuentes locales
  './assets/fonts/fonts.css',
  './assets/fonts/plus-jakarta-sans-400.woff2',
  './assets/fonts/plus-jakarta-sans-500.woff2',
  './assets/fonts/plus-jakarta-sans-600.woff2',
  './assets/fonts/plus-jakarta-sans-700.woff2',
  // Identidad visual y logos de billeteras
  './assets/icons/finanzas-logo.svg',
  './assets/icons/finanzas-mark.svg',
  './assets/icons/mercado-pago.svg',
  './assets/icons/lemon-cash.svg',
  './assets/icons/cocos.svg',
  './assets/icons/uala.svg',
  './assets/icons/astropay.svg',
  './assets/icons/naranja-x.svg',
  './assets/icons/claro-pay.svg',
  // Módulos JS
  './src/app.js',
  './src/domain/accountsConfig.js',
  './src/domain/distribution.js',
  './src/domain/ledger.js',
  './src/domain/validators.js',
  './src/state/store.js',
  './src/storage/backup.js',
  './src/storage/localStore.js',
  './src/storage/migration.js',
  './src/storage/schema.js',
  './src/ui/accountsView.js',
  './src/ui/formatters.js',
  './src/ui/historyView.js',
  './src/ui/homeView.js',
  './src/ui/icons.js',
  './src/ui/navigation.js',
  './src/ui/walletIcons.js',
  './src/ui/customDatePicker.js',
  './src/ui/customSelect.js',
  './src/ui/gestures.js',
];

// ─── INSTALL: precaché de todos los recursos locales (sin caché HTTP vieja) ─
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => (res.ok ? cache.put(url, res) : null))
            .catch((err) => {
              console.warn(`[SW] No se pudo precargar: ${url}`, err);
            })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE: eliminar cachés obsoletos ──────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log(`[SW] Eliminando caché obsoleto: ${name}`);
            return caches.delete(name);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH: estrategia híbrida ─────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  // Solo interceptar GET; ignorar chrome-extension, etc.
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Requests de navegación: Network-first → caché → offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match('./index.html').then(
            (cached) => cached || new Response('Offline', { status: 503 })
          )
        )
    );
    return;
  }

  // Assets locales (misma origin)
  if (url.origin === self.location.origin) {
    const isCodeOrDoc =
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.json');

    // JS/CSS/HTML/JSON: Network-first para reflejar cambios al instante, con fallback offline a caché
    if (isCodeOrDoc) {
      event.respondWith(
        fetch(event.request)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => caches.match(event.request).then((c) => c || new Response('', { status: 503 })))
      );
      return;
    }

    // Fuentes, SVG e iconos: Cache-first → network
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => new Response('', { status: 503 }));
      })
    );
    return;
  }

  // Recursos externos (CDN, etc.): Network-first; si falla, caché; si no hay, omitir.
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
