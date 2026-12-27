const CACHE_NAME = 'altsatir-shell-v26';
const PENDING_SHARE_KEY = 'altsatir-pending-share-v1';
const MAX_SHARE_FILES = 20;
const MAX_SHARE_FILE_BYTES = 12 * 1024 * 1024;
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './favicon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './manifest.webmanifest',
  './theme.js',
  './dictionary.js',
  './idioms.js',
  './study-tools.js',
  './subtitle-codec.js',
  './media-subtitles.js',
  './session.js',
  './subtitles.js',
  './media-player.js',
  './reader.js',
  './library.js',
  './practice.js',
  './app.js',
  './packs/travel-hotel.json',
  './packs/job-interview.json',
  './packs/er-shift.json',
  './packs/courtroom-cross.json',
  './packs/classic-noir.json',
  './packs/flatmate-morning.json',
  './packs/restaurant-crisis.json',
  './packs/startup-sprint.json',
  './packs/sitcom-party.json',
  './packs/scifi-signal.json',
  './stills/airport.svg',
  './stills/bogaz.svg',
  './stills/classic-noir.svg',
  './stills/coffee.svg',
  './stills/courtroom-cross.svg',
  './stills/detective.svg',
  './stills/er-shift.svg',
  './stills/flatmate-morning.svg',
  './stills/job-interview.svg',
  './stills/restaurant-crisis.svg',
  './stills/scifi-signal.svg',
  './stills/scifi.svg',
  './stills/sitcom-party.svg',
  './stills/startup-sprint.svg',
  './stills/travel-hotel.svg',
  './fonts/atkinson-next-400.woff2',
  './fonts/atkinson-next-600.woff2',
  './fonts/atkinson-next-700.woff2'
];

function storePendingShareInIdb(payload) {
  if (!globalThis.indexedDB || typeof globalThis.indexedDB.open !== 'function') {
    return Promise.resolve(false);
  }
  return new Promise(resolve => {
    try {
      const req = globalThis.indexedDB.open('altsatir-db-v1', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(payload, PENDING_SHARE_KEY);
          tx.oncomplete = () => { db.close?.(); resolve(true); };
          tx.onerror = () => { db.close?.(); resolve(false); };
          tx.onabort = () => { db.close?.(); resolve(false); };
        } catch {
          resolve(false);
        }
      };
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function handleShareTargetPost(request) {
  try {
    const formData = await request.formData();
    const title = String(formData.get('title') || '').trim().slice(0, 200);
    const text = String(formData.get('text') || '').slice(0, 500000);
    const sharedUrl = String(formData.get('url') || '').trim().slice(0, 2000);
    const rawFiles = typeof formData.getAll === 'function' ? formData.getAll('files') : [];
    const files = [];
    for (const item of rawFiles) {
      if (files.length >= MAX_SHARE_FILES) break;
      if (!item || typeof item === 'string' || typeof item.arrayBuffer !== 'function') continue;
      if (!Number.isFinite(item.size) || item.size <= 0 || item.size > MAX_SHARE_FILE_BYTES) continue;
      const buf = await item.arrayBuffer();
      if (!buf || buf.byteLength === 0 || buf.byteLength > MAX_SHARE_FILE_BYTES) continue;
      files.push({
        name: String(item.name || 'shared.srt').slice(0, 255),
        type: String(item.type || '').slice(0, 120),
        bytes: new Uint8Array(buf)
      });
    }
    if (title || text || sharedUrl || files.length) {
      await storePendingShareInIdb({
        createdAt: Date.now(),
        title,
        text,
        url: sharedUrl,
        files
      });
      return Response.redirect(new URL('/index.html?shared=1', self.location.origin).href, 303);
    }
  } catch {
    // Fall through to safe redirect
  }
  return Response.redirect(new URL('/index.html', self.location.origin).href, 303);
}

// Yeni sürüm bilerek beklemede kalır: sayfadaki "Yenile" düğmesi SKIP_WAITING gönderince devreye girer.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      // v22 ve öncesi dosyaları tek tek yeniler, önbelleği karışık kalabilir. Silinince eski worker da bu sürümü sunar.
      .then(() => caches.keys())
      .then(keys => Promise.all(keys.filter(key => /^altsatir-shell-v(1?\d|2[0-2])$/.test(key)).map(key => caches.delete(key))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME && key.startsWith('altsatir-shell-')).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const { request } = event;
  let url;
  try { url = new URL(request.url); } catch { return; }
  if (url.origin !== self.location.origin) return;

  if (request.method === 'POST' && url.searchParams.get('share-target') === '1') {
    event.respondWith(handleShareTargetPost(request));
    return;
  }

  if (request.method !== 'GET') return;

  // Her sürüm yalnız kendi önbelleğinden açılır; yeni dosyalar hep birlikte, yeni CACHE_NAME ile gelir.
  // Dosyalar arka planda tek tek yenilenirse eski sayfa yeni betiklerle karışır.
  const lookup = { cacheName: CACHE_NAME, ignoreSearch: request.mode === 'navigate' };
  event.respondWith(
    caches.match(request, lookup).then(cached => cached || fetch(request).catch(async () => {
      const fallback = request.mode === 'navigate' && await caches.match('./index.html', lookup);
      return fallback || Response.error();
    }))
  );
});
