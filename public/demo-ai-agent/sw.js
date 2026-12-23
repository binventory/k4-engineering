// Service worker of the visitor assistant demo (scope: /demo-ai-agent/).
// Keeps the app and the public fair data on the device, so the hall plan and the notebook work offline.
// Never touches the admin area, the chat API or any non-GET request.
// Raise the number in V whenever a file of the app changes.
const V = "da-v13", FIXED = "da-fixed-1"; // FIXED: files that do not change with the app version (fonts, card scanner)
const SCOPE = "/demo-ai-agent/";
const APP = ["fw.js", "rich.js", "card.js", "nb.js", "cal.js", "ux.js", "fairway.css", "fairway-mark.svg"].map((f) => SCOPE + f);
const FONTS = ["400", "500", "600", "700"].map((w) => `/fonts/inter-latin-${w}-normal.woff2`);
const DATA = ["da-meta", "da-list", "da-plan", "da-manifest"].map((f) => "/.netlify/functions/" + f);
const PATIENCE = 4000; // in a crowded hall the phone often has a connection that does not answer: then use the saved copy

self.addEventListener("install", (e) => {
  e.waitUntil(Promise.allSettled([
    caches.open(V).then((c) => c.addAll([SCOPE, ...APP, SCOPE + "icons/icon-192.png"])),
    caches.open(FIXED).then((c) => c.addAll(FONTS)),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== FIXED).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req, key = req) {
  const c = await caches.open(V), hit = await c.match(key);
  const net = fetch(req).then((r) => { if (r && r.ok) c.put(key, r.clone()).catch(() => {}); return r; });
  if (!hit) return net;
  return Promise.race([net.then((r) => (r.ok ? r : hit)), new Promise((res) => setTimeout(() => res(hit), PATIENCE))]).catch(() => hit);
}
async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && r.ok) c.put(req, r.clone()).catch(() => {});
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url), p = u.pathname;
  if (u.origin !== self.location.origin || p.startsWith(SCOPE + "admin")) return;                   // admin: always straight to the network
  const ready = p === "/.netlify/functions/da-chat" && /[?&](ask|sector)=/.test(u.search);          // answers to suggested questions
  if (ready || DATA.includes(p) || APP.includes(p)) e.respondWith(networkFirst(req));
  else if (req.mode === "navigate" && (p === SCOPE || p === SCOPE + "index.html")) e.respondWith(networkFirst(req, SCOPE)); // one saved page for every ?fair=
  else if (p.startsWith(SCOPE + "ocr/") || p.startsWith("/fonts/")) e.respondWith(cacheFirst(req, FIXED));
  else if (p.startsWith(SCOPE + "icons/") || p.startsWith(SCOPE + "logos/")) e.respondWith(cacheFirst(req, V));
});
