/* global PRECACHE, REVISION */
const scope = self.registration.scope;
const family = `ghostsignal:${scope}:`;
const cacheName = family + REVISION;
const files = PRECACHE.map((path) => new URL(path, scope).href);
const staticFiles = new Set(files);
const shell = new URL("index.html", scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        files.map((url) => new Request(url, { cache: "reload" })),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(family) && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  const navigation =
    request.mode === "navigate" && (url.href === scope || url.href === shell);
  const key = navigation ? shell : request.url;
  if (!navigation && !staticFiles.has(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(key)) ?? fetch(request);
    })(),
  );
});

self.addEventListener("message", (event) => {
  const port = event.ports[0];
  if (event.data !== "CHECK_OFFLINE" || !port) return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(cacheName);
        const keys = new Set((await cache.keys()).map((key) => key.url));
        port.postMessage({ ready: files.every((file) => keys.has(file)) });
      } catch {
        port.postMessage({ ready: false });
      }
    })(),
  );
});
