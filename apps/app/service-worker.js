/* Keeps the app in the browser so that it starts offline. scripts/service-worker.ts fills in the
   version and the files after the web export. Data and photos do not pass through here. */
const CACHE = `kirja-${'__VERSION__'}`;
const FILES = ['__FILES__'];
const WAIT_MS = 4000;
/** Holds what other apps share until the import reads it, see src/features/imports/shared.web.ts. */
const SHARED = 'shared-with-kirja';
const MAX_PHOTOS = 20;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })))),
  );
});

// A new version waits until the old one is closed, its files belong together.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('kirja-') && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === 'POST' && url.pathname === '/share-in') {
    event.respondWith(takeShared(request));
    return;
  }
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (['/api/', '/share/', '/calendar/'].some((path) => url.pathname.startsWith(path))) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (FILES.includes(url.pathname)) event.respondWith(openFile(request, url.pathname));
});

/** Keeps a shared link, text or photo on this device and opens the import with it. */
async function takeShared(request) {
  const form = await request.formData();
  await caches.delete(SHARED);
  const cache = await caches.open(SHARED);
  const photos = form.getAll('photos').filter((file) => typeof file !== 'string');
  await Promise.all(
    photos
      .slice(0, MAX_PHOTOS)
      .map((photo, index) =>
        cache.put(`/shared/photo-${String(index).padStart(2, '0')}`, new Response(photo)),
      ),
  );
  const parts = ['title', 'text', 'url'].map((name) => form.get(name));
  const text = parts.filter((part) => typeof part === 'string' && part).join('\n');
  await cache.put('/shared/note', Response.json({ text, at: Date.now() }));
  return Response.redirect(`/recipe/import?shared=${Date.now()}`, 303);
}

/** The current page from the server, or the kept one when the server does not answer in time. */
async function openPage(request) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(WAIT_MS) });
    if (response.status < 500) return response;
  } catch {
    // Offline, or too slow to wait for.
  }
  return (await caches.match('/index.html', { cacheName: CACHE })) ?? Response.error();
}

async function openFile(request, path) {
  const kept = await caches.match(path, { cacheName: CACHE });
  if (!kept) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('Range') ?? '');
  if (!range) return kept;
  // Safari plays sounds only when it gets the part it asked for.
  const data = await kept.blob();
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : data.size - 1, data.size - 1);
  if (start > end) return new Response(null, { status: 416 });
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': kept.headers.get('Content-Type') ?? '',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${data.size}`,
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}
