self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// Solo pasa peticiones GET estáticas; deja pasar libremente API, detector y Next HMR
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/detector') ||
    url.pathname.startsWith('/_next')
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(
      () => new Response('Sin conexión', { status: 503, statusText: 'Offline' }),
    ),
  );
});
