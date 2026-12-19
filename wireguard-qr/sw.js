'use strict';

// Bump on every release of the application shell. Never store files, camera frames or diagnostics.
const scope = self.registration.scope;
const prefix = 'wgqr:' + scope + ':';
const cacheName = prefix + '2026.12.19.3';
const index = new URL('index.html', scope).href;
const shell = new Set([
  'index.html', 'manifest.webmanifest', 'styles.css?v=18', 'app.js?v=22',
  'assets/favicon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/pwa.css?v=1', 'assets/pwa.js?v=1',
  'assets/qr-core.js?v=3', 'assets/qr-render.js?v=2', 'assets/qr-encoder.js?v=4',
  'assets/qr-transfer.js?v=2', 'assets/qr-resilient.js?v=3', 'assets/qr-camera.js?v=8',
  'assets/zip-core.js?v=2', 'assets/qr-telemetry.js?v=6', 'assets/qr-calibration.js?v=9',
  'assets/qr-calibration-view.js?v=5', 'assets/qr-playback.js?v=6',
  'assets/qr-large-store.js?v=1', 'assets/qr-large.js?v=2', 'assets/qr-reception.js?v=1',
  'assets/qr-dashboard.js?v=2', 'assets/qr-video.js?v=1', 'assets/qr-diagnostics.js?v=2', 'assets/qr-samples.js?v=1',
  'assets/qr-live.js?v=1', 'assets/qr-duplex.js?v=1', 'assets/qr-presentation.js?v=1',
  'assets/qr-encoder-worker.js?v=4', 'assets/qr-decoder-worker.js?v=5'
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(Array.from(shell, url => new Request(url, { cache: 'reload', redirect: 'error' })))));
});

// Let existing transfers finish on their own version before activating a new worker.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const page = url.origin + url.pathname;
  const key = request.mode === 'navigate' && (page === scope || page === index) ? index : url.href;
  if (!shell.has(key)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(key)).then(hit => hit || fetch(request)));
});
