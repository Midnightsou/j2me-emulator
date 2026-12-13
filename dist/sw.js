const CACHE_NAME = 'j2me-vault-offline-v3';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/promo/nostalgia-reel.mp4',
  '/standalone-vm/main.html',
  '/standalone-vm/j2me-player-bridge.js',
  '/standalone-vm/bld/main-all.js',
  '/standalone-vm/bld/native.js',
];

function withIsolationHeaders(response) {
  if (!response || response.type === 'opaque') return response;
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => {
              if (res && res.ok) return cache.put(url, res);
            })
            .catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

async function handleRangeRequest(request) {
  const url = new URL(request.url);
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(url.pathname);
  if (!cached) {
    return fetch(request);
  }

  const buf = await cached.arrayBuffer();
  const rangeHeader = request.headers.get('range') || '';
  const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  if (!match) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': cached.headers.get('Content-Type') || 'video/mp4',
        'Content-Length': String(buf.byteLength),
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  }

  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), buf.byteLength - 1) : buf.byteLength - 1;
  const sliced = buf.slice(start, end + 1);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Serve <video> byte-range requests cleanly offline
  if (request.headers.has('range')) {
    event.respondWith(handleRangeRequest(request));
    return;
  }

  // SPA navigation routes: network-first, fallback to cached /index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(url.pathname, copy));
          return withIsolationHeaders(res);
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const fallback = (await cache.match(url.pathname)) || (await cache.match('/index.html'));
          return fallback ? withIsolationHeaders(fallback) : new Response('Offline', { status: 503 });
        })
    );
    return;
  }

  // Same-origin JS, CSS, WASM, VM files & JARs: cache-first with background refresh
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(url.pathname);
      const networkPromise = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            cache.put(url.pathname, res.clone());
          }
          return res;
        })
        .catch(() => null);

      const chosen = cached || (await networkPromise);
      return chosen ? withIsolationHeaders(chosen) : new Response('Offline', { status: 503 });
    })
  );
});
