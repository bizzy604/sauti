/*
 * Sauti candidate PWA service worker (03 §9.11, D-06). Scope: /m/ only.
 * - /m/* navigations: network-first, falling back to the last cached copy (the candidate keeps the last
 *   home/briefing when the network drops; the page shows "Updated HH:MM · offline").
 * - /_next/static/*: cache-first (content-hashed, immutable).
 * - Everything else (api, other apps): untouched.
 * Bump VERSION to invalidate old caches on deploy.
 */
const VERSION = "sauti-m-v1";
const SHELL = ["/m", "/m/manifest.webmanifest", "/m/icons/icon-192.png", "/m/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { credentials: "include" })).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("sauti-m-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  if (req.mode === "navigate" && (url.pathname === "/m" || url.pathname.startsWith("/m/"))) {
    event.respondWith(
      fetch(req).then((res) => {
        // only cache real pages (not a redirect to /login)
        if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("/m")).then((hit) => hit || new Response(
        "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Sauti · offline</title>" +
        "<body style='font-family:system-ui;background:#FBFAF6;color:#1C1B18;padding:32px'><h1 style='font-size:20px'>You're offline</h1>" +
        "<p>Open Sauti once with a connection and it will be available offline next time.</p></body>",
        { headers: { "Content-Type": "text/html; charset=utf-8" }, status: 503 },
      ))),
    );
  }
});
