// Cambia VERSION cada vez que publiques cambios
const VERSION = "bodega-v9";
const FOTOS = "bodega-fotos-2"; // nombre nuevo: borra las fotos viejas guardadas
const STORAGE = "https://pilozfeyqplsymydcxzx.supabase.co/storage/v1/object/public/PRODUCTOS/";
const MANUALES = "https://pilozfeyqplsymydcxzx.supabase.co/storage/v1/object/public/MANUALES/";
const PLANO = new URL("plano_bodega.svg", self.location).href;
const BASE = ["./", "index.html", "manifest.json", "supabase.js", "logo.png", "icon-192.png", "icon-512.png", "bodega_3d.html"];
const EXTRAS = [
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"];

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(VERSION);
  await c.addAll(BASE.map(u => new Request(u, { cache: "reload" })));
  await Promise.allSettled([PLANO, ...EXTRAS].map(u => c.add(u))); // opcionales: si uno falta, la instalación sigue
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("bodega-") && k !== VERSION && k !== FOTOS) await caches.delete(k);
  await self.clients.claim();
})()));

// Plano: primero el publicado (máx. 6 s), si no la copia
async function plano(req){
  const c = await caches.open(VERSION);
  try {
    const ctl = new AbortController(), id = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(req.url, { signal: ctl.signal, cache: "no-store" });
    clearTimeout(id);
    if (!r.ok) throw new Error(r.status);
    await c.put(PLANO, r.clone());
    return r;
  } catch (err) {
    return (await c.match(PLANO)) || Response.error();
  }
}

// Fotos: primero la red (revisa si cambió, máx. 4 s); sin señal o lenta, la copia guardada
async function foto(req){
  const c = await caches.open(FOTOS);
  try {
    const ctl = new AbortController(), id = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(req.url, { mode: "cors", cache: "no-cache", signal: ctl.signal });
    clearTimeout(id);
    if (!r.ok) throw new Error(r.status);
    await c.delete(req.url, { ignoreSearch: true }); // borra versiones viejas de la misma foto
    await c.put(req.url, r.clone());
    const k = await c.keys();
    if (k.length > 500) await c.delete(k[0]);
    return r;
  } catch (err) {
    return (await c.match(req.url)) || (await c.match(req.url, { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener("fetch", e => {
  const req = e.request, url = req.url;
  if (req.method !== "GET") return;
  if (url.startsWith(MANUALES)) return; // manuales y fichas (PDF): siempre a la red, nunca de la copia
  if (url.split("?")[0] === PLANO) return e.respondWith(plano(req));
  if (url.startsWith(STORAGE)) return e.respondWith(foto(req));
  const propio = new URL(url).origin === location.origin;
  if (!propio && !EXTRAS.includes(url)) return; // datos y sesión de Supabase van directo

  // Interfaz: responde con la copia y la actualiza por detrás
  const copia = caches.open(VERSION).then(c => c.match(req, { ignoreSearch: propio }));
  const red = fetch(req).then(async r => {
    if (r.ok) await (await caches.open(VERSION)).put(url.split("?")[0], r.clone());
    return r;
  });
  e.respondWith(copia.then(g => g || red));
  e.waitUntil(red.catch(() => {}));
});
