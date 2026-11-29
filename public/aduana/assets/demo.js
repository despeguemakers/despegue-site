/* Despegue Aduana · demo con datos de ejemplo. Todo ocurre en el navegador: no se envía ni se guarda nada. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const DIA = 864e5;
  const ahora = Date.now();
  const BL = "DEMO2026GLT01";

  // Tramo actual: Manzanillo (Panamá) → Puerto Cabello. Coordenadas [lng, lat] por mar.
  const RUTA = [[-79.88, 9.36], [-79.2, 9.9], [-77.8, 10.6], [-76.3, 11.3], [-75.0, 11.9], [-73.4, 12.4], [-71.9, 12.75],
    [-70.6, 12.85], [-69.4, 12.62], [-68.6, 12.42], [-68.1, 11.6], [-68.0, 10.9], [-68.01, 10.485]];
  const ZARPE = ahora - 2 * DIA, LLEGADA = ahora + 2 * DIA;   // la demo siempre muestra el buque a mitad de tramo
  const DESCARGA = LLEGADA + DIA, DIAS_LIBRES = 10;
  const VELOCIDAD = 240;                                        // animación acelerada solo para la demo

  const fmt = (t, hora) => new Date(t).toLocaleDateString("es-VE", { weekday: "short", day: "numeric", month: "short", ...(hora ? { hour: "2-digit", minute: "2-digit" } : {}) });

  // ---------- Estado de la demo ----------
  const req = [
    { id: "bl", t: "Conocimiento de embarque (BL)", q: "Naviera", e: "ok" },
    { id: "fac", t: "Factura comercial", q: "Proveedor", e: "ok" },
    { id: "emp", t: "Lista de empaque", q: "Proveedor", e: "ok" },
    { id: "rs", t: "Registro sanitario del Ministerio de Salud", q: "Importador", e: "ok" },
    { id: "poder", t: "Poder al agente de aduanas", q: "Ya registrado: no se vuelve a pedir", e: "ok" },
    { id: "etq", t: "Etiquetado en español", q: "Proveedor · fotos de la etiqueta", e: "ok" },
    { id: "cso", t: "Certificado sanitario del país de origen", q: "Proveedor · urgente: el buque llega en 2 días", e: "mal" },
    { id: "psi", t: "Permiso sanitario de importación", q: "Importador · en trámite", e: "pend" },
    { id: "dua", t: "DUA registrada en SIDUNEA", q: "Agente de aduanas · cuando lo anterior esté listo", e: "neutro" },
  ];
  const bitacora = [
    { t: ahora - 2 * DIA, q: "Naviera", x: "Confirmó el zarpe de Manzanillo en el buque DEMO ATLÁNTICO." },
    { t: ahora - 3 * DIA, q: "Importador", x: "Subió el registro sanitario." },
    { t: ahora - 4 * DIA, q: "Agente de aduanas", x: "Aprobó la lista de requisitos para la partida 1905.31." },
    { t: ahora - 5 * DIA, q: "Sistema", x: "Leyó el BL en PDF y detectó naviera, buque, contenedor y mercancía." },
  ];
  const NOMBRE_ESTADO = { ok: "Listo", pend: "Pendiente", mal: "Falta", neutro: "Por hacer" };
  const CLASE = { ok: "ok", pend: "pend", mal: "mal", neutro: "gris", mar: "info" };
  let pestana = "rastreo";

  const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("ver"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("ver"), 2600); };
  const listos = () => req.filter((r) => r.e === "ok").length;

  function resumen() {
    $("#eta").textContent = fmt(LLEGADA);
    $("#avance").textContent = `${listos()} de ${req.length}`;
    const pend = req.length - listos();
    const n = $("#n-pend"); n.textContent = pend; n.style.display = pend ? "" : "none";
  }

  // ---------- Pestañas ----------
  const vistas = {
    rastreo() {
      const ev = [
        { t: ahora - 24 * DIA, b: "Contenedor cargado en Shanghái", s: "Puerto de origen" },
        { t: ahora - 23 * DIA, b: "Zarpe de Shanghái", s: "Buque DEMO PACÍFICO" },
        { t: ahora - 5 * DIA, b: "Llegada a Manzanillo, Panamá", s: "Transbordo" },
        { t: ZARPE, b: "Zarpe de Manzanillo", s: "Buque DEMO ATLÁNTICO" },
        { t: ahora, b: "En tránsito por el Caribe", s: "Posición por señal AIS", c: "ahora" },
        { t: LLEGADA, b: "Llegada estimada a Puerto Cabello", s: "Según la naviera", c: "futuro" },
        { t: DESCARGA, b: "Descarga del contenedor", s: "Empiezan los días libres", c: "futuro" },
        { t: DESCARGA + 2 * DIA, b: "Retiro del puerto", s: "Meta: con la DUA en canal verde", c: "futuro" },
      ];
      return `<p class="titulo-sec"><span>Eventos del contenedor <span class="cod">DEMU&nbsp;123456-0</span></span></p>
        <ul class="linea-t">${ev.map((e) => `<li class="${e.c || ""}"><b>${e.b}</b><small>${fmt(e.t)} · ${e.s}</small></li>`).join("")}</ul>
        <p class="nota">En producción, los eventos llegan de la naviera y la posición del buque de su señal AIS. En la demo la animación va acelerada.</p>`;
    },
    expediente() {
      return `<p class="titulo-sec"><span>Galletas dulces · partida <span class="cod">1905.31</span></span></p>
        <div class="barra-av" style="margin-bottom:14px"><i style="width:${(listos() / req.length) * 100}%"></i></div>
        <ul class="lista">${req.map((r) => {
          let acc = "";
          if (r.id === "dua" && r.e !== "ok") acc = listos() === req.length - 1 ? `<button class="subir" data-dua>Registrar</button>` : "";
          else if (r.e !== "ok") acc = `<button class="subir" data-subir="${r.id}">Subir</button>`;
          return `<li class="item"><span class="txt"><b>${r.t}</b><small>${r.q}</small></span><span class="acc">${acc}<span class="est ${CLASE[r.e]}">${NOMBRE_ESTADO[r.e]}</span></span></li>`;
        }).join("")}</ul>
        <p class="nota">Lista sugerida para esta partida arancelaria. El agente de aduanas la revisa y la aprueba. El certificado de origen solo se pide si se solicita preferencia arancelaria.</p>
        <input type="file" id="archivo" hidden accept=".pdf,image/*">`;
    },
    pagos() {
      const dua = req.find((r) => r.id === "dua").e === "ok";
      const p = [
        { b: "Honorarios de la agencia (anticipo)", s: "Comprobante recibido", e: "ok", x: "Pagado" },
        { b: "Impuesto de importación", s: dua ? "Liquidado en la DUA · vence en 5 días" : "Se liquida al registrar la DUA", e: dua ? "pend" : "neutro", x: dua ? "Por pagar" : "Por liquidar" },
        { b: "Tasa por determinación del régimen aduanero", s: dua ? "Liquidada en la DUA" : "Se liquida con la DUA", e: dua ? "pend" : "neutro", x: dua ? "Por pagar" : "Por liquidar" },
        { b: "IVA de importación", s: dua ? "Liquidado en la DUA" : "Se liquida con la DUA", e: dua ? "pend" : "neutro", x: dua ? "Por pagar" : "Por liquidar" },
        { b: "Almacenaje y servicios portuarios", s: "Se estima al descargar", e: "neutro", x: "Estimado" },
      ];
      return `<p class="titulo-sec">Pagos de esta importación</p>
        <ul class="lista">${p.map((x) => `<li class="item"><span class="txt"><b>${x.b}</b><small>${x.s}</small></span><span class="est ${CLASE[x.e]}">${x.x}</span></li>`).join("")}</ul>
        <p class="nota">La plataforma no paga impuestos ni maneja dinero: registra la liquidación, guarda los comprobantes y avisa antes de cada vencimiento.</p>`;
    },
    alertas() {
      const falta = req.filter((r) => r.e === "mal" || r.e === "pend").map((r) => r.t.toLowerCase());
      const a = [];
      if (falta.length) a.push({ e: "mal", b: `Faltan ${falta.length} documento${falta.length > 1 ? "s" : ""} y el buque llega en 2 días`, s: falta.join(" · "), btn: "Recordar al cliente" });
      a.push({ e: "mar", b: `Llegada confirmada por la naviera: ${fmt(LLEGADA)}`, s: "Se avisa si cambia la fecha o el puerto" });
      a.push({ e: "pend", b: `Devolver el contenedor vacío antes del ${fmt(DESCARGA + DIAS_LIBRES * DIA)}`, s: "Después empiezan los cobros por demora" });
      return `<div class="cuenta"><span class="dias">${DIAS_LIBRES}</span><span><b>días libres en puerto</b><br><small>Empiezan con la descarga: ${fmt(DESCARGA)}<br>Te avisamos cuando queden 5, 3 y 1 día.</small></span></div>
        <p class="titulo-sec">Alertas</p>
        <ul class="lista">${a.map((x) => `<li class="item"><span class="txt"><b>${x.b}</b><small>${x.s}</small></span><span class="acc">${x.btn ? `<button class="subir" data-recordar>${x.btn}</button>` : `<span class="est ${CLASE[x.e]}">Aviso</span>`}</span></li>`).join("")}</ul>
        <p class="nota">Los avisos llegan por correo y, en planes superiores, por WhatsApp.</p>`;
    },
    bitacora() {
      return `<p class="titulo-sec">Quién hizo qué y cuándo</p>
        <ul class="linea-t">${bitacora.map((x) => `<li><b>${x.q}</b><small>${fmt(x.t, true)} · ${x.x}</small></li>`).join("")}</ul>
        <p class="nota">La bitácora alimenta el libro de registro de operaciones de la agencia.</p>`;
    },
  };

  function pintar() {
    $("#contenido").innerHTML = vistas[pestana]();
    document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === pestana));
    resumen();
  }
  document.querySelector(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]"); if (!b) return;
    pestana = b.dataset.tab; pintar();
  });

  let pendienteSubir = null;
  $("#contenido").addEventListener("click", (e) => {
    const s = e.target.closest("[data-subir]");
    if (s) { pendienteSubir = s.dataset.subir; $("#archivo").click(); return; }
    if (e.target.closest("[data-dua]")) {
      req.find((r) => r.id === "dua").e = "ok";
      bitacora.unshift({ t: Date.now(), q: "Agente de aduanas", x: "Registró la DUA en SIDUNEA. Liquidación disponible en Pagos." });
      $("#estado-embarque").textContent = "DUA registrada";
      toast("DUA registrada. La liquidación ya aparece en Pagos.");
      pintar(); return;
    }
    if (e.target.closest("[data-recordar]")) {
      bitacora.unshift({ t: Date.now(), q: "Sistema", x: "Envió un recordatorio al importador con los documentos que faltan." });
      toast("Recordatorio enviado al cliente (demo).");
    }
  });
  $("#contenido").addEventListener("change", (e) => {
    if (e.target.id !== "archivo" || !pendienteSubir) return;
    const r = req.find((x) => x.id === pendienteSubir);
    const archivo = e.target.files[0];
    r.e = "ok"; r.q = archivo ? `Subido: ${archivo.name}` : "Subido";
    bitacora.unshift({ t: Date.now(), q: "Importador", x: `Subió «${r.t}». El archivo no sale de tu navegador: es una demo.` });
    toast(`${r.t}: listo.`);
    pendienteSubir = null; pintar();
  });

  $("#buscar").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#bl").value.replace(/\s+/g, "").toUpperCase();
    if (v !== BL) { toast("En la demo solo está el BL de ejemplo. Pídenos la demostración con el tuyo."); $("#bl").value = BL; }
    else toast("BL actualizado.");
  });

  // Compartir
  const modal = $("#modal");
  $("#compartir").addEventListener("click", () => {
    const txt = `Hola, te comparto el seguimiento de tu importación (BL ${BL}). Aquí ves dónde va el buque, la fecha de llegada y los documentos que faltan:\n${location.href}\n\nAgencia Aduanal Ejemplo`;
    $("#m-texto").value = txt; $("#m-wa").href = `https://wa.me/?text=${encodeURIComponent(txt)}`;
    modal.classList.add("abierto"); $("#m-cerrar").focus();
  });
  $("#m-cerrar").addEventListener("click", () => modal.classList.remove("abierto"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("abierto"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.classList.remove("abierto"); });
  $("#m-copiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#m-texto").value); toast("Mensaje copiado."); }
    catch { $("#m-texto").select(); toast("Selecciona el texto y cópialo."); }
  });

  pintar();

  // ---------- Mapa ----------
  const k = Math.cos((11 * Math.PI) / 180);
  const seg = RUTA.slice(1).map((p, i) => Math.hypot((p[0] - RUTA[i][0]) * k, p[1] - RUTA[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  function punto(f) {
    let d = Math.max(0, Math.min(1, f)) * total;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) {
        const a = RUTA[i], b = RUTA[i + 1], t = Math.min(1, d / seg[i]);
        const rumbo = (Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180) / Math.PI;
        return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], i, rumbo };
      }
      d -= seg[i];
    }
  }
  const linea = (coords) => ({ type: "Feature", geometry: { type: "LineString", coordinates: coords } });

  // Mapa con la identidad de Despegue: oscuro por defecto y claro con el botón sol (sin filtros que alteren el color de la ruta).
  const oscuro = () => document.documentElement.dataset.tema !== "claro";
  const pinturaMapa = () => oscuro()
    ? { "raster-saturation": -0.75, "raster-brightness-max": 0.42, "raster-contrast": 0.1, "raster-hue-rotate": 12 }
    : { "raster-saturation": -0.55, "raster-brightness-max": 1, "raster-contrast": -0.05, "raster-hue-rotate": 0 };
  let mapa;
  try {
    mapa = new maplibregl.Map({
      container: "mapa",
      style: {
        version: 8,
        sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' } },
        layers: [{ id: "mar", type: "background", paint: { "background-color": oscuro() ? "#0B1730" : "#AAD3DF" } }, { id: "osm", type: "raster", source: "osm", paint: pinturaMapa() }],
      },
      bounds: [[-80.6, 8.9], [-67.4, 13.3]],
      fitBoundsOptions: { padding: 30 },
      dragRotate: false, pitchWithRotate: false, touchPitch: false,
      cooperativeGestures: matchMedia("(max-width:900px)").matches,
      attributionControl: { compact: true },
    });
    mapa.touchZoomRotate.disableRotation();
    mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  } catch (err) {
    $("#mapa").insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:auto 12px 12px 12px;background:#fff;padding:10px;border-radius:10px;font-size:14px">Tu navegador no pudo cargar el mapa. El resto de la demo funciona igual.</p>');
    return;
  }

  const puerto = (cls, coord, nombre) => {
    const el = document.createElement("div"); el.className = `puerto ${cls}`; el.title = nombre;
    new maplibregl.Marker({ element: el }).setLngLat(coord).setPopup(new maplibregl.Popup({ offset: 12, closeButton: false }).setText(nombre)).addTo(mapa);
  };

  const barco = document.createElement("div");
  barco.className = "barco";
  barco.innerHTML = '<span class="pulso"></span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 L22 11 L22 28 Q16 31 10 28 L10 11 Z" fill="#E58A3A" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><rect x="13" y="13" width="6" height="9" rx="1" fill="#fff" opacity=".9"/></svg>';
  barco.setAttribute("aria-label", "Buque DEMO ATLÁNTICO");
  const marcador = new maplibregl.Marker({ element: barco });
  barco.addEventListener("click", () => toast("Buque DEMO ATLÁNTICO · 1 contenedor de esta importación a bordo"));

  addEventListener("tema", () => {
    if (!mapa.isStyleLoaded()) return;
    Object.entries(pinturaMapa()).forEach(([k, v]) => mapa.setPaintProperty("osm", k, v));
    mapa.setPaintProperty("mar", "background-color", oscuro() ? "#0B1730" : "#AAD3DF");
    if (mapa.getLayer("falta")) mapa.setPaintProperty("falta", "line-color", oscuro() ? "#F4B870" : "#0E1838");
  });
  mapa.on("load", () => {
    mapa.addSource("hecho", { type: "geojson", data: linea(RUTA.slice(0, 2)) });
    mapa.addSource("falta", { type: "geojson", data: linea(RUTA) });
    mapa.addLayer({ id: "falta", type: "line", source: "falta", paint: { "line-color": oscuro() ? "#F4B870" : "#0E1838", "line-width": 2, "line-dasharray": [1, 2.5], "line-opacity": 0.7 } });
    mapa.addLayer({ id: "hecho", type: "line", source: "hecho", paint: { "line-color": "#E58A3A", "line-width": 4 }, layout: { "line-cap": "round" } });
    puerto("", RUTA[0], "Manzanillo, Panamá · transbordo");
    puerto("destino", RUTA.at(-1), "Puerto Cabello, Venezuela · destino");
    marcador.setLngLat(RUTA[0]).addTo(mapa);

    const inicio = performance.now();
    let ultimo = 0;
    const paso = (t) => {
      const simulado = ahora + ((t - inicio) / 1000) * VELOCIDAD * 1000;
      const f = (simulado - ZARPE) / (LLEGADA - ZARPE);
      const { p, i, rumbo } = punto(f);
      marcador.setLngLat(p);
      barco.querySelector("svg").style.transform = `rotate(${rumbo}deg)`;
      if (t - ultimo > 500) {
        ultimo = t;
        mapa.getSource("hecho").setData(linea([...RUTA.slice(0, i + 1), p]));
        const resta = Math.max(0, LLEGADA - simulado);
        const h = Math.round(resta / 36e5);
        $("#etq-pos").textContent = f >= 1 ? "Llegó a Puerto Cabello (demo)" :
          `${Math.abs(p[1]).toFixed(2)}° N, ${Math.abs(p[0]).toFixed(2)}° O · faltan ${Math.floor(h / 24)} d ${h % 24} h · animación acelerada`;
        if (f >= 1) { $("#estado-embarque").textContent = "En puerto"; return; }
      }
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
})();
