// Cambia VERSION cada vez que publiques cambios
const VERSION = "bodega-v31";
const FOTOS = "bodega-fotos-2"; // nombre nuevo: borra las fotos viejas guardadas
const STORAGE = "https://pilozfeyqplsymydcxzx.supabase.co/storage/v1/object/public/PRODUCTOS/";
const MANUALES = "https://pilozfeyqplsymydcxzx.supabase.co/storage/v1/object/public/MANUALES/";
const MODELOS = "https://pilozfeyqplsymydcxzx.supabase.co/storage/v1/object/public/MODELOS_3D/";
const VISOR_3D = "https://ajax.googleapis.com/ajax/libs/model-viewer/"; // CDN de <model-viewer>
const PLANO = new URL("plano_bodega_svg.svg", self.location).href;
const BASE = ["./", "index.html", "manifest.json", "supabase.js", "logo.png", "portada.jpg", "icon-192.png", "icon-512.png", "bodega_3d.html"];
const EXTRAS = [
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"];

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(VERSION);
  await c.addAll(BASE.map(u => new Request(u, { cache: "reload" })));
  // opcionales: si uno falta, la instalación sigue
  await Promise.allSettled([c.add(PLANO), ...EXTRAS.map(async u => {
    const previa = await caches.match(u); // la URL trae la versión: sirve la copia anterior
    return previa ? c.put(u, previa) : c.add(u);
  })]);
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("bodega-") && k !== VERSION && k !== FOTOS) await caches.delete(k);
  await self.clients.claim();
})()));

// Plano: copia inmediata y actualización por detrás; con ?t= (Recargar), primero la red (máx. 6 s)
async function plano(e){
  const req = e.request, clave = req.url.split("?")[0];
  const c = await caches.open(VERSION);
  const copia = await c.match(clave);
  const red = (async () => {
    const ctl = new AbortController(), id = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(req.url, { signal: ctl.signal, cache: "no-cache" });
      if (r.ok) await c.put(clave, r.clone());
      return r;
    } finally { clearTimeout(id); }
  })();
  if (copia && !req.url.includes("?")) { e.waitUntil(red.catch(() => {})); return copia; }
  try { const r = await red; return r.ok ? r : (copia || r); }
  catch (err) { return copia || Response.error(); }
}

// Fotos: Cache-First (la URL cambia con ?v= cuando se reemplaza una foto)
const enCurso = new Map(); // evita pedir dos veces la misma foto a la vez
async function foto(req){
  const c = await caches.open(FOTOS);
  const guardada = await c.match(req.url);
  if (guardada) return guardada;
  let p = enCurso.get(req.url);
  if (!p) {
    p = (async () => {
      const r = await fetch(req.url, { mode: "cors" });
      if (r.ok) {
        await c.delete(req.url, { ignoreSearch: true }); // borra versiones viejas de la misma foto
        await c.put(req.url, r.clone());
        const k = await c.keys();
        if (k.length > 1500) await c.delete(k[0]);
      }
      return r;
    })().finally(() => enCurso.delete(req.url));
    enCurso.set(req.url, p);
  }
  try { return (await p).clone(); }
  catch (err) { return (await c.match(req.url, { ignoreSearch: true })) || Response.error(); }
}

// Archivos propios: primero la red; sin conexión (o si tarda más de 4 s), la copia guardada
async function interfaz(e){
  const req = e.request;
  const red = fetch(req, { cache: "no-cache" }).then(async r => {
    if (r.ok) await (await caches.open(VERSION)).put(req.url.split("?")[0], r.clone());
    return r;
  });
  e.waitUntil(red.catch(() => {})); // si la red llega tarde, igual actualiza la copia
  const copia = await (await caches.open(VERSION)).match(req, { ignoreSearch: true });
  if (!copia) return red;
  const espera = new Promise(ok => setTimeout(ok, 4000, copia));
  return Promise.race([red.then(r => r.ok ? r : copia, () => copia), espera]);
}

// Librerías externas con versión fija: primero la copia
async function libreria(url){
  const c = await caches.open(VERSION);
  const copia = await c.match(url);
  if (copia) return copia;
  const r = await fetch(url); // en modo CORS, para poder guardarla
  if (r.ok) await c.put(url, r.clone());
  return r;
}

self.addEventListener("fetch", e => {
  const req = e.request, url = req.url;
  if (req.method !== "GET") return;
  if (url.startsWith(MANUALES)) return; // manuales y fichas (PDF): siempre a la red, nunca de la copia
  if (url.startsWith(MODELOS) || url.startsWith(VISOR_3D)) return; // modelos .glb y su visor: directo a la red, sin caché
  if (url.split("?")[0] === PLANO) return e.respondWith(plano(e));
  if (url.startsWith(STORAGE)) return e.respondWith(foto(req));
  const propio = new URL(url).origin === location.origin;
  if (!propio && !EXTRAS.includes(url)) return; // datos y sesión de Supabase van directo

  e.respondWith(propio ? interfaz(e) : libreria(url));
});
