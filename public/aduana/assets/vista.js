/* Despegue Aduana · piezas compartidas por la app del agente y el portal del cliente:
   mapa (MapLibre con la identidad Despegue), línea de tiempo, estados y formatos. */
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (t, hora) => t ? new Date(t).toLocaleDateString("es-VE", { weekday: "short", day: "numeric", month: "short", ...(hora ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "—";
export const hace = (t) => {
  if (!t) return "nunca"; const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};
export const faltan = (t) => {
  if (!t) return ""; const h = Math.round((t - Date.now()) / 36e5);
  if (h <= 0) return "llegada prevista ya pasó"; return h < 48 ? `faltan ${h} h` : `faltan ${Math.round(h / 24)} días`;
};

export const ESTADOS = {
  buscando: ["Buscando el BL", "gris"], sin_fuente: ["Sin fuente automática", "pend"], sin_datos: ["Sin hitos todavía", "gris"],
  en_origen: ["En puerto de origen", "gris"], en_transito: ["En tránsito", "info"], transbordo: ["En transbordo", "info"],
  en_puerto: ["En puerto de destino", "ok"], retirado: ["Retirado del puerto", "ok"], devuelto: ["Vacío devuelto", "ok"],
};
export const estado = (e) => ESTADOS[e] || ["Sin datos", "gris"];
export const REQ = { neutro: ["Por hacer", "gris"], pend: ["Pendiente", "pend"], rev: ["En revisión", "info"], ok: ["Listo", "ok"], mal: ["Falta", "mal"] };
export const PAGO = { neutro: ["Por liquidar", "gris"], pend: ["Por pagar", "pend"], ok: ["Pagado", "ok"], mal: ["Vencido", "mal"] };
const TIPO = { carga: "Cargado en el buque", zarpe: "Zarpe", llegada: "Llegada", descarga: "Descargado del buque", salida: "Retirado del puerto",
  devolucion: "Contenedor vacío devuelto", entrada: "Entró a la terminal", documento: "Documento emitido", otro: "Evento" };

/** Línea de tiempo de hitos (los futuros quedan con el punto hueco; el último real, con pulso). */
export function lineaTiempo(eventos = []) {
  if (!eventos.length) return '<p class="nota">Todavía no hay hitos. Aparecerán aquí en cuanto la naviera los publique.</p>';
  const ahora = Date.now();
  const ultimoReal = eventos.reduce((i, e, k) => (e.clase === "real" && e.t <= ahora ? k : i), -1);
  return `<ul class="linea-t">${eventos.map((e, k) => {
    const futuro = e.clase !== "real" || e.t > ahora;
    const lugar = e.lugar?.nombre ? ` · ${esc(e.lugar.nombre)}` : "";
    const buque = e.buque ? (typeof e.buque === "string" ? e.buque : e.buque.nombre) : "";
    const extra = [futuro ? (e.clase === "plan" ? "Planificado" : "Estimado") : null, buque ? `Buque <span class="cod">${esc(buque)}</span>` : null, e.fuente === "manual" ? "Registrado por la agencia" : null].filter(Boolean).join(" · ");
    return `<li class="${futuro ? "futuro" : k === ultimoReal ? "ahora" : ""}"><b>${TIPO[e.tipo] || "Evento"}${lugar}</b><small>${fmt(e.t, true)}${extra ? " · " + extra : ""}</small></li>`;
  }).join("")}</ul>`;
}

/* ---------- Geometría ---------- */
const rad = (g) => (g * Math.PI) / 180, grados = (r) => (r * 180) / Math.PI;
function intermedio(a, b, f) {
  const [p1, l1, p2, l2] = [rad(a.lat), rad(a.lng), rad(b.lat), rad(b.lng)];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-9) return [a.lng, a.lat];
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2), y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2), z = A * Math.sin(p1) + B * Math.sin(p2);
  return [grados(Math.atan2(y, x)), grados(Math.atan2(z, Math.hypot(x, y)))];
}
/** Puntos de una ruta por círculo máximo (crudos: pueden saltar en el antimeridiano). */
function trazo(puntos) {
  const out = [];
  for (let i = 0; i < puntos.length - 1; i++) for (let k = 0; k <= 24; k++) { if (i && !k) continue; out.push(intermedio(puntos[i], puntos[i + 1], k / 24)); }
  return out;
}
/** Longitudes continuas (MapLibre dibuja bien más allá de ±180°). */
function continuo(c, desde) {
  const out = c.map((p) => [...p]);
  if (desde && out.length) { while (out[0][0] - desde[0] > 180) out.forEach((p) => (p[0] -= 360)); while (out[0][0] - desde[0] < -180) out.forEach((p) => (p[0] += 360)); }
  for (let i = 1; i < out.length; i++) { while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360; while (out[i][0] - out[i - 1][0] < -180) out[i][0] += 360; }
  return out;
}
const cerca = (a, b) => a && b && Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lng - b.lng) < 0.05;
/** Índice i del tramo [R[i], R[i+1]] más cercano a p (para una posición AIS que no cae justo sobre la ruta). */
function masCercano(R, p) {
  const k = Math.cos(rad(p.lat)); let mejor = [Infinity, 0];
  for (let i = 0; i < R.length - 1; i++) {
    const ax = R[i].lng * k, ay = R[i].lat, bx = R[i + 1].lng * k, by = R[i + 1].lat, px = p.lng * k, py = p.lat;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)) : 0;
    const d = (px - ax - t * (bx - ax)) ** 2 + (py - ay - t * (by - ay)) ** 2;
    if (d < mejor[0]) mejor = [d, i];
  }
  return mejor[1];
}
const rumbo = (a, b) => { const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat)); const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng)); return (grados(Math.atan2(y, x)) + 360) % 360; };

/* ---------- Mapa ---------- */
const oscuro = () => document.documentElement.dataset.tema !== "claro";
const pintura = () => oscuro()
  ? { "raster-saturation": -0.75, "raster-brightness-max": 0.42, "raster-contrast": 0.1, "raster-hue-rotate": 12 }
  : { "raster-saturation": -0.55, "raster-brightness-max": 1, "raster-contrast": -0.05, "raster-hue-rotate": 0 };
const CARIBE = [[-85, 6], [-58, 21]];
const linea = (c) => ({ type: "Feature", geometry: { type: "LineString", coordinates: c } });

export function crearMapa(contenedor, { alBarco } = {}) {
  if (!window.maplibregl) return null;
  const mapa = new maplibregl.Map({
    container: contenedor,
    style: { version: 8, sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' } },
      layers: [{ id: "mar", type: "background", paint: { "background-color": oscuro() ? "#0B1730" : "#AAD3DF" } }, { id: "osm", type: "raster", source: "osm", paint: pintura() }] },
    bounds: CARIBE, fitBoundsOptions: { padding: 30 }, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    cooperativeGestures: matchMedia("(max-width:900px)").matches, attributionControl: { compact: true },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  const listo = new Promise((r) => { mapa.once("style.load", r); mapa.once("load", r); });
  listo.then(() => {
    mapa.addSource("hecho", { type: "geojson", data: linea([]) });
    mapa.addSource("falta", { type: "geojson", data: linea([]) });
    mapa.addLayer({ id: "falta", type: "line", source: "falta", paint: { "line-color": oscuro() ? "#F4B870" : "#0E1838", "line-width": 2, "line-dasharray": [1, 2.5], "line-opacity": 0.7 } });
    mapa.addLayer({ id: "hecho", type: "line", source: "hecho", paint: { "line-color": "#E58A3A", "line-width": 4 }, layout: { "line-cap": "round", "line-join": "round" } });
  });
  addEventListener("tema", () => {
    if (!mapa.isStyleLoaded()) return;
    Object.entries(pintura()).forEach(([k, v]) => mapa.setPaintProperty("osm", k, v));
    mapa.setPaintProperty("mar", "background-color", oscuro() ? "#0B1730" : "#AAD3DF");
    if (mapa.getLayer("falta")) mapa.setPaintProperty("falta", "line-color", oscuro() ? "#F4B870" : "#0E1838");
  });
  const barco = document.createElement("div");
  barco.className = "barco";
  barco.innerHTML = '<span class="pulso"></span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 L22 11 L22 28 Q16 31 10 28 L10 11 Z" fill="#E58A3A" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><rect x="13" y="13" width="6" height="9" rx="1" fill="#fff" opacity=".9"/></svg>';
  if (alBarco) barco.addEventListener("click", alBarco);
  const mBarco = new maplibregl.Marker({ element: barco });
  let puertos = [];
  let ultimaClave = "";

  /** Pinta un embarque (documento del agente o copia pública del portal). */
  async function pintar(e) {
    await listo;
    puertos.forEach((m) => m.remove()); puertos = [];
    const con = (l) => l && l.lat != null && l.lng != null;
    const escalas = [];
    if (con(e.pol)) escalas.push({ ...e.pol, tipo: "origen" });
    for (const ev of e.linea || e.eventos || []) {
      if (ev.clase === "real" && (ev.tipo === "llegada" || ev.tipo === "zarpe") && con(ev.lugar) && ev.t <= Date.now()
        && !escalas.some((x) => Math.abs(x.lat - ev.lugar.lat) < 0.05 && Math.abs(x.lng - ev.lugar.lng) < 0.05)) escalas.push({ ...ev.lugar, tipo: "escala" });
    }
    const destino = con(e.pod) ? e.pod : null;
    const pos = con(e.posicion) ? e.posicion : null;
    const llego = ["en_puerto", "retirado", "devuelto"].includes(e.estado);
    let cHecho = [], cFalta = [], nFoco = 0;
    const R = e.tramo?.ruta;
    if (!llego && pos && R?.length > 1) {
      // Tramo actual por agua (ruta calculada); los tramos anteriores, por círculo máximo.
      const k = escalas.findIndex((x) => cerca(x, e.tramo.desde));
      const antes = k >= 0 ? escalas.slice(0, k + 1) : [...escalas, e.tramo.desde];
      const seg = Math.min(R.length - 2, pos.segmento ?? masCercano(R, pos));
      cHecho = [...(antes.length > 1 ? trazo(antes) : []), ...R.slice(0, seg + 1).map((p) => [p.lng, p.lat]), [pos.lng, pos.lat]];
      cFalta = [[pos.lng, pos.lat], ...R.slice(seg + 1).map((p) => [p.lng, p.lat])];
      nFoco = seg + 2;
    } else {
      const hecho = escalas.filter((x) => !destino || llego || !cerca(x, destino));
      if (pos && !llego) hecho.push(pos); else if (llego && destino) hecho.push(destino);
      if (hecho.length > 1) cHecho = trazo(hecho);
      if (!llego && destino && hecho.length) cFalta = trazo([hecho.at(-1), destino]);
    }
    cHecho = continuo(cHecho);
    cFalta = continuo(cFalta, cHecho.at(-1));
    // Lo que se encuadra debe quedar entre -180° y 180° (si no, cae en otra copia del mundo).
    const ref = (cFalta[0] || cHecho.at(-1) || [0])[0];
    const corr = ref > 180 ? -360 * Math.ceil((ref - 180) / 360) : ref < -180 ? 360 * Math.ceil((-180 - ref) / 360) : 0;
    if (corr) [cHecho, cFalta].forEach((c) => c.forEach((p) => (p[0] += corr)));
    mapa.getSource("hecho").setData(linea(cHecho));
    mapa.getSource("falta").setData(linea(cFalta));
    const marca = (l, cls, titulo, coord) => {
      const el = document.createElement("div"); el.className = `puerto ${cls}`; el.title = titulo;
      puertos.push(new maplibregl.Marker({ element: el }).setLngLat(coord || [l.lng, l.lat]).setPopup(new maplibregl.Popup({ offset: 12, closeButton: false }).setText(titulo)).addTo(mapa));
    };
    escalas.filter((x) => !llego || !cerca(x, destino)).forEach((x, i) => marca(x, "", `${x.nombre || "Puerto"} · ${i === 0 ? "origen" : "escala"}`));
    if (destino) marca(destino, "destino", `${destino.nombre || "Destino"} · destino`, cFalta.at(-1) || (llego ? cHecho.at(-1) : null));
    if (pos && !llego) {
      const coord = cHecho.at(-1) || [pos.lng, pos.lat];
      const r = pos.rumbo ?? (cFalta.length > 1 ? rumbo(pos, { lng: cFalta[1][0], lat: cFalta[1][1] }) : destino ? rumbo(pos, destino) : 0);
      barco.querySelector("svg").style.transform = `rotate(${r}deg)`;
      barco.dataset.fuente = pos.fuente || "";
      mBarco.setLngLat(coord).addTo(mapa);
    } else mBarco.remove();
    const clave = `${e.bl}|${destino?.lng}|${escalas.length}|${e.tramo?.t0 || ""}`;
    if (clave !== ultimaClave) {
      ultimaClave = clave;
      // En tránsito se encuadra el tramo actual (lo que le importa al agente); si no, toda la ruta.
      const todos = nFoco ? [...cHecho.slice(-nFoco), ...cFalta] : [...cHecho, ...cFalta];
      if (todos.length > 1) {
        const b = todos.reduce((b, [x, y]) => [[Math.min(b[0][0], x), Math.min(b[0][1], y)], [Math.max(b[1][0], x), Math.max(b[1][1], y)]], [[Infinity, Infinity], [-Infinity, -Infinity]]);
        mapa.fitBounds(b, { padding: { top: 90, bottom: 60, left: 40, right: 40 }, maxZoom: 7, duration: 0 });
      } else if (destino) mapa.jumpTo({ center: [destino.lng, destino.lat], zoom: 5 });
      else mapa.fitBounds(CARIBE, { padding: 30, duration: 0 });
    }
  }
  return { mapa, pintar, redimensionar: () => mapa.resize() };
}

/** Texto de la etiqueta flotante del mapa. */
export function etiquetaPosicion(e) {
  const p = e.posicion;
  if (["en_puerto", "retirado", "devuelto"].includes(e.estado)) return `En ${e.pod?.nombre || "destino"}${e.ata ? " desde el " + fmt(e.ata) : ""}`;
  if (!p) return e.estado === "buscando" ? "Consultando a la naviera…" : "Sin posición todavía";
  const coord = `${Math.abs(p.lat).toFixed(2)}° ${p.lat >= 0 ? "N" : "S"}, ${Math.abs(p.lng).toFixed(2)}° ${p.lng >= 0 ? "E" : "O"}`;
  const fuente = p.fuente === "ais" ? `señal AIS ${hace(p.t)}${p.velocidad != null ? ` · ${(+p.velocidad).toFixed(1)} nudos` : ""}` : p.fuente === "estimada" ? "posición estimada por la ruta" : "en puerto";
  return `${coord} · ${fuente}${e.eta ? " · " + faltan(e.eta) : ""}`;
}
