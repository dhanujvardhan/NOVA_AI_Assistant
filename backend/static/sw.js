const CACHE_NAME = "nova-v12";
const ASSETS_TO_CACHE = [
  "/",
  "/static/styles.css",
  "/static/app.js",
  "/static/manifest.json",
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
  "/static/icons/favicon.png"
];

// Install: Cache core assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activate: Clean up older caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Notification click: Bring app to focus
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) {
        let client = clientList[0];
        client.focus();
        return;
      }
      return clients.openWindow("/");
    })
  );
});

// Fetch: Network first for APIs, Cache first with network fallback for assets
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Network first for APIs and core app shell so updates appear immediately
  if (
    url.pathname === "/" ||
    url.pathname.startsWith("/tasks") ||
    url.pathname.startsWith("/notes") ||
    url.pathname.startsWith("/ai") ||
    url.pathname.startsWith("/auth") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/subscription") ||
    url.pathname === "/static/app.js" ||
    url.pathname === "/static/styles.css"
  ) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({ error: "Offline mode: local cache in use" }), {
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    return;
  }

  // Static assets: cache first, fallback to network
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, networkResponse.clone());
            });
          }
        }).catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request);
    })
  );
});
