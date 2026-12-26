# Cambios en index.html

## 1. CSS
**Insertar ANTES de:**
```
</style>
<script type="module"
```
**Este bloque:**
```
/* === AUDITORÍA DE FOTOS === */
.aud-bar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:10px 0 0;font-size:13px}
.aud-bar input{width:auto;min-height:0}
.aud-bar a{color:var(--tit);font-weight:700}
#bAud.on{background:#f18d1a;color:#0c0c13;border-color:#f18d1a}
.aud{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}
.aud button,.aud label{font-size:12px;font-weight:600;padding:9px 4px;border-radius:8px;text-align:center;cursor:pointer}
.aud label{background:#313c8e;color:#fff;border:2px solid #313c8e}
.aud label:focus-within{border-color:#f18d1a}
.aud input{position:absolute;width:1px;height:1px;opacity:0}
.aud .ok{grid-column:1/-1;background:#1e7e34;color:#fff}
.aud .ok:disabled{cursor:default}
.aud.subiendo{opacity:.5;pointer-events:none}
```

## 2. HTML: barra de auditoría
**Insertar ANTES de:**
```
<div class="chip-ubi" id="chipUbi"
```
**Este bloque:**
```
<div class="aud-bar">
        <button type="button" class="sec" id="bAud" aria-pressed="false">📷 Auditoría de fotos</button>
        <span id="audOpc" hidden><label><input type="checkbox" id="audSolo" checked> Solo sin verificar (<b id="audN">0</b>)</label> · <a href="https://google.com" target="_blank" rel="noopener">Abrir Google (Lens)</a></span>
      </div>
```

## 3. Foto: preferir codigo_en_minusculas.jpg
**REEMPLAZAR:**
```
  return verFotos[n] ? n : idxFotos.get(sinExt(n));
```
**Por:**
```
  const jpg = sinExt(n) + ".jpg"; // el nombre que sube la auditoría
  return verFotos[jpg] ? jpg : verFotos[n] ? n : idxFotos.get(sinExt(n));
```

## 4. Foto: la verificada manda sobre columnas foto/imagen
**Insertar DESPUÉS de:**
```
function urlBaseFoto(r){
```
**Este bloque:**
```
  const propia = String(r.codigo ?? "").trim().toLowerCase() + ".jpg";
  if (r.foto_verificada && verFotos[propia]) return PRE_FOTOS + encodeURIComponent(propia);
```

## 5. JavaScript del módulo
**Insertar ANTES de:**
```
let lista = [];
```
**Este bloque:**
```
// ---- Auditoría y actualización de fotos ----
let audOn = false;
const audRecientes = new Set(); // recién subidas: siguen visibles para revisarlas
const pasaAud = r => !audOn || !$("audSolo").checked || !r.foto_verificada || audRecientes.has(r.codigo);
function audBotones(r){
  const c = esc(r.codigo), ok = r.foto_verificada;
  const subir = (texto, camara) => `<label>${texto}<input type="file" accept="image/*" ${camara ? 'capture="environment"' : ""} data-cod="${c}"></label>`;
  return `<div class="aud">
    <button type="button" class="ok" data-aud="ok" data-cod="${c}" ${ok ? "disabled" : ""}>${ok ? "✔ Verificada" : "✅ Marcar Verificada"}</button>
    ${subir("📷 Tomar / Subir Foto", true)}${subir("🖼️ Elegir archivo", false)}
    <button type="button" class="sec" data-aud="google" data-cod="${c}">🔍 Buscar en Google</button>
    <button type="button" class="sec" data-aud="prompt" data-cod="${c}">✨ Copiar Prompt IA</button>
  </div>`;
}
async function marcarVerificada(codigo){
  const { data, error } = await sb.from("inventario").update({ foto_verificada: true }).eq("codigo", codigo).select("codigo").abortSignal(limite());
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Supabase no actualizó ningún registro (falta permiso UPDATE en inventario)");
  datos.forEach(r => { if (r.codigo === codigo) r.foto_verificada = true; });
  idb("copia", "readwrite", s => s.put({ filas: datos, cuando: new Date().toISOString() }, "inventario")).catch(() => {});
}
async function aJpeg(archivo){
  const url = URL.createObjectURL(archivo), img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => { throw new Error("formato de imagen no compatible"); });
    const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(img.naturalWidth * k); lienzo.height = Math.round(img.naturalHeight * k);
    const g = lienzo.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, lienzo.width, lienzo.height); // PNG transparente → fondo blanco
    g.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise(ok => lienzo.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) throw new Error("no se pudo convertir la imagen");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
async function subirFoto(codigo, archivo){
  const nombre = String(codigo).trim().toLowerCase() + ".jpg";
  if (/[\/\\?#%]/.test(nombre)) throw new Error("el código tiene caracteres que no sirven como nombre de archivo");
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(nombre, await aJpeg(archivo), { upsert: true, contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  verFotos[nombre] = Date.now(); // la URL queda con ?v=<ahora>: salta la caché vieja
  indexarFotos(); sinFoto.clear();
  try { localStorage.setItem("bodega_fotos_ver", JSON.stringify(verFotos)); } catch(_) {}
}
$("bAud").onclick = () => {
  audOn = !audOn; audRecientes.clear();
  $("bAud").classList.toggle("on", audOn); $("bAud").setAttribute("aria-pressed", audOn);
  $("audOpc").hidden = !audOn; tope = LOTE; pintar();
};
$("audSolo").onchange = () => { audRecientes.clear(); tope = LOTE; pintar(); };
$("cuerpo").addEventListener("click", async e => {
  const b = e.target.closest("button[data-aud]"); if (!b) return;
  const r = datos.find(x => String(x.codigo) === b.dataset.cod); if (!r) return;
  const nombre = [r.nombre, r.descripcion].filter(Boolean).join(" ");
  if (b.dataset.aud === "google") return window.open("https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(nombre + " fondo blanco"), "_blank", "noopener");
  if (b.dataset.aud === "prompt") {
    const texto = `Fotografía de estudio de producto industrial: ${nombre}, aislado sobre fondo blanco puro (#FFFFFF), iluminación uniforme, sin sombras duras, alta nitidez, formato cuadrado`;
    try { await navigator.clipboard.writeText(texto); avisar("✨ Prompt copiado"); }
    catch (_) { prompt("Copia el texto:", texto); }
    return;
  }
  if (!navigator.onLine) return avisar("Sin conexión: conéctate para marcarla.");
  b.disabled = true;
  try { await marcarVerificada(r.codigo); audRecientes.delete(r.codigo); pintar(); avisar("✅ " + r.codigo + " verificada"); }
  catch (err) { b.disabled = false; avisar("No se pudo marcar: " + err.message); }
});
$("cuerpo").addEventListener("change", async e => {
  const inp = e.target.closest("input[data-cod]"), archivo = inp?.files[0]; if (!archivo) return;
  const r = datos.find(x => String(x.codigo) === inp.dataset.cod), caja = inp.closest(".aud");
  inp.value = "";
  if (!r) return;
  if (!navigator.onLine) return avisar("Sin conexión: la foto no se subió.");
  caja.classList.add("subiendo"); avisar("Subiendo foto de " + r.codigo + "…");
  let subida = false;
  try {
    await subirFoto(r.codigo, archivo); subida = true;
    audRecientes.add(r.codigo);
    await marcarVerificada(r.codigo);
    avisar("✅ Foto de " + r.codigo + " subida y verificada");
  } catch (err) { avisar((subida ? "Foto subida, pero sin marcar: " : "No se pudo subir: ") + err.message); }
  caja.classList.remove("subiendo");
  if (subida) { pintar(); enviarProductos(); }
});
```

## 6. tarjeta(): botones
**REEMPLAZAR:**
```
>${ubiTxt}</button>
    </article>`;
```
**Por:**
```
>${ubiTxt}</button>
      ${audOn ? audBotones(r) : ""}
    </article>`;
```

## 7. pintar(): filtro
**REEMPLAZAR:**
```
coincideUbiPlano(r.ubicacion) && t.every
```
**Por:**
```
coincideUbiPlano(r.ubicacion) && pasaAud(r) && t.every
```

## 8. pintar(): contador
**Insertar ANTES de:**
```
  lista = f;
```
**Este bloque:**
```
  $("audN").textContent = datos.filter(r => !r.foto_verificada).length;
```

## sw.js
Cambiar `const VERSION = "bodega-v19";` por `const VERSION = "bodega-v20";`
