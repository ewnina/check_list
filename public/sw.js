// Service worker mínimo: permite instalar la app y muestra una página sin conexión.
// No guarda páginas ni datos de la sesión: todo lo autenticado va siempre a la red.
const VERSION = "v1";
const CACHE = `cleanerfumi-${VERSION}`;
const OFFLINE = "/offline.html";
const ESTATICOS = [OFFLINE, "/icon-192.png", "/logo-cleanerfumi.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ESTATICOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }

  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((resp) => {
            const copia = resp.clone();
            caches.open(CACHE).then((c) => c.put(request, copia));
            return resp;
          }),
      ),
    );
  }
});
