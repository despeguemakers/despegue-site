// Umbral — aplicación web (escritorio + móvil), sin framework. Rutas por hash.
// Todo texto dinámico pasa por h() (escape HTML).
import { CONSEJOS } from "./consejos.js";
import "./demo.js";
const MARCA = { nombre: "Despegue", lema: "Cada inmueble, listo para mostrarse." };
const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ESTADOS = { borrador: "Borrador", en_proceso: "En proceso", publicada: "Publicada", reservada: "Reservada", cerrada: "Cerrada", descartada: "Descartada" };
const TIPOS = { apartamento: "Apartamento", casa: "Casa", local: "Local comercial", oficina: "Oficina", terreno: "Terreno", galpon: "Galpón", otro: "Otro" };
const VISITA = { programada: "Programada", confirmada: "Confirmada", realizada: "Realizada", cancelada: "Cancelada" };
const SIMB = { USD: "$", EUR: "€", VES: "Bs.", COP: "$", MXN: "$", PEN: "S/" };
let token = localStorage.getItem("token");
let yo = null;
const blobCache = new Map();
const FMT = new Intl.NumberFormat("es", { useGrouping: "always", maximumFractionDigits: 0 });

// ---------- iconos (trazos propios, 24×24) ----------
const P = {
  panel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  edificio: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10"/><path d="M2.5 21h19"/><path d="M8 7h4M8 11h4M8 15h4"/>',
  agenda: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
  ajustes: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.2-4.2"/>',
  video: '<rect x="2.5" y="6" width="13.5" height="12" rx="2"/><path d="M16 10.5l5.5-3v9l-5.5-3z"/>',
  globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  compartir: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  ojo: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  tel: '<path d="M5 3h3.5l1.5 4.5-2.2 1.4a12 12 0 0 0 7.3 7.3l1.4-2.2L21 15.5V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.2a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.5"/>',
  cama: '<path d="M3 6.5V19M3 15h18v4M21 15v-2.5a3 3 0 0 0-3-3h-7.5V15"/><circle cx="6.8" cy="12" r="1.6"/>',
  bano: '<path d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5z"/><path d="M6.5 12V5.5a2 2 0 0 1 3.6-1.2"/><path d="M7 19l-1 2M17 19l1 2"/>',
  area: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9h3.5M3.5 15h3.5M9 3.5V7M15 3.5V7"/>',
  auto: '<path d="M3.5 13.5l2-5.5h13l2 5.5V18h-17z"/><path d="M3.5 13.5h17"/><circle cx="7.5" cy="16" r=".6"/><circle cx="16.5" cy="16" r=".6"/>',
  subir: '<path d="M12 15.5V4M7 8.5l5-5 5 5"/><path d="M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15"/>',
  x: '<path d="M17 7L7 17M7 7l10 10"/>',
  salir: '<path d="M9 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3H9"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  chat: '<path d="M20.5 11.6a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.3-4.4a8.5 8.5 0 1 1 15.7-4.5z"/>',
  externo: '<path d="M14 3.5h6.5V10M20.5 3.5L11 13"/><path d="M19 14v4.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 3 18.5v-11A2.5 2.5 0 0 1 5.5 5H10"/>',
  check: '<path d="M4.5 12.5l5 5L20 7"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  editar: '<path d="M4 20h4.5L20 8.5 15.5 4 4 15.5z"/><path d="M13.5 6l4.5 4.5"/>',
  atras: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  equipo: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20a6.5 6.5 0 0 0-3.8-5.9"/>',
  imagen: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15.5l-5-5L5 21"/>',
  cargando: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
  alerta: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  calendario_ok: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 10h18M9 15l2 2 4-4"/>',
  dinero: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
  libro: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"/><path d="M8 7.5h8M8 11h5"/>',
  red: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.8 7.2l-4.6 8.6M13.2 7.2l4.6 8.6M7.5 18h9"/>',
  sobre: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  oferta: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.5"/>',
  mas_menu: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  rayo: '<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12z"/>',
  copiar: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  claqueta: '<path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 9l2.5-5.5 15 3.5L21 9"/><path d="M8 4.5l2 4M13 5.5l2 3.5"/>',
  enlace: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
};
const I = (n, cls = "") => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ""}</svg>`;
const LOGO = (s = 30) => `<svg width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#16263B"/>
  <path d="M10 25V14.5a6 6 0 0 1 12 0V25" fill="none" stroke="#B4893F" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M6.5 25h19" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`;

// ---------- utilidades ----------
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "ver" + (err ? " err" : "");
  clearTimeout(t._t);
  t._t = setTimeout(() => (t.className = ""), 3400);
}

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = opts.body;
  if (body && !(body instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
  const r = await fetch(path, { ...opts, headers, body });
  if (r.status === 401 && token) { salir(); throw new Error("Tu sesión venció. Vuelve a entrar."); }
  if (r.status === 204) return null;
  const ct = r.headers.get("content-type") || "";
  const data = ct.includes("json") ? await r.json() : await r.blob();
  if (!r.ok) {
    const d = data && data.detail;
    const msg = typeof d === "string" ? d : d?.mensaje || (Array.isArray(d) ? d.map((x) => x.msg).join(". ") : d?.errores?.map((e) => `${e.archivo}: ${e.error}`).join(". ")) || "Ocurrió un error";
    throw new Error(msg);
  }
  return data;
}

async function blobURL(path) {
  if (blobCache.has(path)) return blobCache.get(path);
  const b = await api(path);
  const u = URL.createObjectURL(b);
  blobCache.set(path, u);
  return u;
}

function cargarImagenes(root = app) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      io.unobserve(e.target);
      blobURL(e.target.dataset.src).then((u) => { e.target.src = u; }).catch(() => {});
    }
  }, { rootMargin: "300px" });
  root.querySelectorAll("img[data-src]").forEach((i) => io.observe(i));
}

// Enlaces públicos de una captación: landing completa, solo recorrido 360° y solo video.
const ENLACES = (c) => ({ landing: `${location.origin}/inmobiliaria/demo/`, tour: `${location.origin}/inmobiliaria/demo/tour/`,
  video: `${location.origin}/inmobiliaria/demo/video.mp4` });
const ESTADO_PIEZA = { pendiente: "Por grabar", grabado: "Grabado", en_edicion: "En edición", listo: "Listo", publicado: "Publicado" };
const ORDEN_PIEZA = Object.keys(ESTADO_PIEZA);
const AMBIENTES = { fachada: "Fachada", sala: "Sala", comedor: "Comedor", cocina: "Cocina", habitacion: "Habitación", bano: "Baño",
  estudio: "Estudio", terraza: "Terraza", vista: "Vista", piscina: "Piscina", jardin: "Jardín", areas: "Áreas comunes", otro: "Otro" };
const precio = (c) => c.precio == null ? "Precio a consultar" :
  `${SIMB[c.moneda] || ""}${FMT.format(Math.round(c.precio))} ${c.moneda}${c.operacion === "alquiler" ? " / mes" : ""}`;
const ubic = (c) => [c.zona, c.ciudad].filter(Boolean).join(", ");
const iniciales = (n) => (n || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
const pill = (estado, mapa = ESTADOS) => `<span class="pill ${estado}">${h(mapa[estado] || estado)}</span>`;
const num = (v) => (Number(v) % 1 ? Number(v).toLocaleString("es", { maximumFractionDigits: 1 }) : Number(v));

function rasgos(c) {
  const r = [];
  if (c.m2) r.push(`<span>${I("area")} ${num(c.m2)} m²</span>`);
  if (c.habitaciones) r.push(`<span>${I("cama")} ${c.habitaciones} hab.</span>`);
  if (c.banos) r.push(`<span>${I("bano")} ${c.banos} ${c.banos === 1 ? "baño" : "baños"}</span>`);
  if (c.estacionamientos) r.push(`<span>${I("auto")} ${c.estacionamientos}</span>`);
  return r.length ? `<div class="rasgos">${r.join("")}</div>` : "";
}

function salir() { token = null; yo = null; localStorage.removeItem("token"); location.hash = "#/acceso"; }

function form(el) {
  const o = {};
  for (const [k, v] of new FormData(el)) if (v !== "") o[k] = v;
  return o;
}

// Reduce fotos en el navegador antes de subir (ahorra datos). Las 360 se envían tal cual.
async function reducir(file, max = 2560) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 1.5e6) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.86));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

function subirConProgreso(url, fd, barra) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.upload.onprogress = (e) => { if (e.lengthComputable) barra.style.width = `${(100 * e.loaded) / e.total}%`; };
    x.onload = () => {
      let d = {}; try { d = JSON.parse(x.responseText); } catch {}
      if (x.status < 300) res(d);
      else rej(new Error(d?.detail?.errores?.map((e) => `${e.archivo}: ${e.error}`).join(". ") || d.detail || "Error al subir"));
    };
    x.onerror = () => rej(new Error("Sin conexión"));
    x.send(fd);
  });
}

const dinero = (v, mon = "USD") => `${SIMB[mon] || ""}${FMT.format(Math.round(v || 0))} ${mon}`;

function comisionCartera(caps, inmo, pctVenta, mesesAlq, reparto, avance = 1) {
  pctVenta ??= Number(inmo.comision_venta_pct); mesesAlq ??= Number(inmo.comision_alquiler_meses); reparto ??= Number(inmo.reparto_asesor_pct);
  const activas = caps.filter((c) => !["cerrada", "descartada"].includes(c.estado) && c.precio);
  const filas = activas.map((c) => ({ c, com: c.operacion === "venta" ? (Number(c.precio) * Number(c.comision_pct ?? pctVenta)) / 100 : Number(c.precio) * mesesAlq }));
  const total = filas.reduce((a, f) => a + f.com, 0) * avance;
  return { filas, total, asesor: (total * reparto) / 100 };
}

// ---------- Contratos de servicio (paso 1 de toda captación) ----------
// Plantillas orientativas: la inmobiliaria las adapta en Ajustes y las revisa con su abogado.
const TEXTO_CONTRATO = `CONTRATO DE PRESTACIÓN DE SERVICIOS DE CORRETAJE INMOBILIARIO

En {{ciudad}}, a {{fecha}}.

REUNIDOS: de una parte, {{propietario}}, en adelante EL PROPIETARIO; y de otra, {{asesor}}, asesor de {{inmobiliaria}}, en adelante EL ASESOR.

PRIMERA · Objeto. EL PROPIETARIO encarga a EL ASESOR la promoción y comercialización en {{operacion}} del inmueble «{{inmueble}}», ubicado en {{direccion}}, por un precio de referencia de {{precio}}.

SEGUNDA · Modalidad. {{modalidad}}

TERCERA · Honorarios. Al perfeccionarse la operación, EL PROPIETARIO pagará a EL ASESOR unos honorarios del {{porcentaje}} % sobre el precio final de venta (o el equivalente pactado en alquiler), más los impuestos aplicables.

CUARTA · Duración. El presente encargo tiene una vigencia de {{dias}} días desde su firma, prorrogable por acuerdo de las partes.

QUINTA · Servicios incluidos. Fotografía y video profesional, recorrido inmersivo 3D, página web propia del inmueble, difusión en redes y portales, gestión de visitas y ofertas, e informes periódicos de actividad al propietario.

SEXTA · Datos personales. Los datos del propietario solo los verán el asesor captador y el administrador de la inmobiliaria, y nunca se publicarán.

Y en prueba de conformidad, las partes firman el presente documento.

EL PROPIETARIO                         EL ASESOR`;
const MODALIDAD = {
  true: "Encargo EN EXCLUSIVA: durante la vigencia del contrato EL PROPIETARIO no encargará la comercialización del inmueble a otros intermediarios. Si la operación se cierra en ese plazo, se devengarán los honorarios aunque el comprador lo aporte un tercero.",
  false: "Encargo SIN EXCLUSIVA: EL PROPIETARIO puede encargar la comercialización a otros intermediarios. Los honorarios solo se devengan si la operación se cierra con un cliente aportado por EL ASESOR.",
};
const CONTRATOS_BASE = [
  { id: "exc-5", nombre: "Exclusiva · 5 %", exclusiva: true, pct: 5, dias: 180, texto: TEXTO_CONTRATO },
  { id: "exc-6", nombre: "Exclusiva · 6 %", exclusiva: true, pct: 6, dias: 180, texto: TEXTO_CONTRATO },
  { id: "nex-5", nombre: "Sin exclusiva · 5 %", exclusiva: false, pct: 5, dias: 90, texto: TEXTO_CONTRATO },
  { id: "nex-6", nombre: "Sin exclusiva · 6 %", exclusiva: false, pct: 6, dias: 90, texto: TEXTO_CONTRATO },
];
const ENVIO = { firma: "Firma digital", correo: "Correo electrónico", papel: "En papel (lo imprimo)" };
const EST_CONTRATO = { borrador: "Sin enviar", enviado: "Enviado", firmado: "Firmado" };
const contratosDe = (inmo) => (Array.isArray(inmo?.contratos) && inmo.contratos.length ? inmo.contratos : CONTRATOS_BASE);
function rellenarContrato(t, d) {
  const v = { ciudad: d.ciudad || "____", fecha: new Date().toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" }),
    propietario: d.propietario_nombre || "____", asesor: yo?.nombre || "____", inmobiliaria: yo?.inmobiliaria || "____",
    operacion: d.operacion === "alquiler" ? "alquiler" : "venta", inmueble: d.titulo || "____", direccion: d.direccion || "____",
    precio: d.precio ? dinero(d.precio, d.moneda) : "a convenir", modalidad: MODALIDAD[String(!!t.exclusiva)],
    porcentaje: String(d.comision_pct ?? t.pct), dias: String(d.contrato_dias ?? t.dias) };
  return (t.texto || TEXTO_CONTRATO).replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] ?? "");
}
// Comisión de una captación: usa el % de SU contrato; si no hay, el de la inmobiliaria.
function comisionDe(c, inmo) {
  const pct = Number(c.comision_pct ?? inmo.comision_venta_pct), reparto = Number(inmo.reparto_asesor_pct);
  const total = !c.precio ? 0 : c.operacion === "alquiler" ? Number(c.precio) * Number(inmo.comision_alquiler_meses) : (Number(c.precio) * pct) / 100;
  return { total, asesor: (total * reparto) / 100, pct };
}
function abrirModal(html, etiqueta = "Ventana") {
  const caja = document.createElement("div"); caja.className = "modal-fondo";
  caja.innerHTML = `<div class="modal ancho" role="dialog" aria-modal="true" aria-label="${h(etiqueta)}"><button class="modal-x" aria-label="Cerrar">${I("x")}</button>${html}</div>`;
  const cerrar = () => caja.remove();
  caja.onclick = (e) => { if (e.target === caja) cerrar(); };
  caja.querySelector(".modal-x").onclick = cerrar;
  document.body.append(caja); addEventListener("hashchange", cerrar, { once: true });
  return { caja, cerrar };
}
function verContrato(texto, titulo = "Contrato de servicio") {
  abrirModal(`<h2>${h(titulo)}</h2><p class="sutil">Vista previa con los datos de la captación. Plantilla orientativa: revísala con tu abogado.</p>
    <pre class="contrato">${h(texto)}</pre>`, titulo);
}
// Envía el contrato: firma digital (proveedor de firma, fase S2), correo (abre el cliente de correo) o papel.
function enviarContrato(c, texto) {
  if (c.contrato_envio === "correo" && c.propietario_email) {
    const asunto = `Contrato de servicio · ${c.titulo}`;
    const cuerpo = `Hola ${c.propietario_nombre || ""},\n\nTe envío el contrato de servicio para la comercialización de tu inmueble. Si estás de acuerdo, respóndeme con tu conformidad o devuélvemelo firmado.\n\n${texto}`;
    location.href = `mailto:${encodeURIComponent(c.propietario_email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo.slice(0, 1800))}`;
  }
  return c.contrato_envio === "papel" ? "borrador" : "enviado";
}

// Asistente de marketing: 5 videos con ángulo, guion y copy a partir de los datos del inmueble (cero tokens).
function ideasVideo(c) {
  const tipo = (TIPOS[c.tipo] || "inmueble").toLowerCase(), zona = c.zona || c.ciudad || "la zona", p = precio(c);
  const hab = c.habitaciones ? `${c.habitaciones} habitaciones` : "", m2 = c.m2 ? `${num(c.m2)} m²` : "";
  const datos = [hab, c.banos ? `${c.banos} baños` : "", m2].filter(Boolean).join(" · ");
  const tags = ["#inmuebles", "#bienesraices", `#${(c.ciudad || "venezuela").replace(/\s+/g, "").toLowerCase()}`,
    `#${tipo.replace(/\s+/g, "")}en${c.operacion}`, c.zona ? `#${c.zona.replace(/\s+/g, "").toLowerCase()}` : ""].filter(Boolean).join(" ");
  const enlace = ENLACES(c).landing;
  const cta = `Escríbeme y te envío el recorrido completo 👉 ${enlace}\nCód. ${c.codigo}`;
  const porM2 = c.m2 && c.precio && c.operacion === "venta" ? `${dinero(c.precio / c.m2, c.moneda)} por m²` : "";
  return [
    { t: "Recorrido de 30 segundos", a: "Cámara al pecho, entrando por la puerta y avanzando sin cortes bruscos. Termina en el mejor espacio.",
      g: `Gancho (0-3 s): «Esto es lo que compras con ${p} en ${zona}». Recorrido: entrada → sala → cocina → habitación principal. Cierre en pantalla: precio y zona.`,
      copy: `🏡 Esto es lo que compras con ${p} en ${zona}.\n${datos}\n\n${cta}` },
    { t: "El espacio estrella", a: "Un solo plano lento del espacio que más vende (vista, terraza o cocina), luz natural, sin música fuerte.",
      g: `Gancho: «No es la fachada: es lo que hay detrás de esta puerta». Abre la puerta y muestra el espacio estrella 8-10 segundos. Cierra con: «${hab || "Espacios amplios"} en ${zona}».`,
      copy: `✨ Lo que más enamora de este ${tipo} en ${zona}.\n${datos}\n\n${cta}` },
    { t: "3 razones para vivir en " + zona, a: "Tú a cámara en la calle o en el balcón, intercalando tomas del entorno: comercios, transporte, áreas verdes.",
      g: `«3 razones para vivir en ${zona}: 1) [cercanía a…], 2) [seguridad / servicios], 3) [valor de la zona]. Y este ${tipo} está a ${p}».`,
      copy: `📍 3 razones para vivir en ${zona} (y un ${tipo} que lo tiene todo).\n${datos} · ${p}\n\n${cta}` },
    { t: "¿Cuánto cuesta vivir aquí?", a: "Formato educativo: tú a cámara con los números en pantalla. Genera confianza y guardados.",
      g: `«¿Cuánto cuesta vivir en ${zona}? Este ${tipo} de ${m2 || "excelente tamaño"} está en ${p}${porM2 ? ` — ${porM2}` : ""}. Te explico qué incluye y cómo se puede pagar».`,
      copy: `💰 ¿Cuánto cuesta vivir en ${zona}? Te lo explico con números reales.\n${datos}${porM2 ? ` · ${porM2}` : ""}\n\n${cta}` },
    { t: "Antes de que se venda", a: "Historia del asesor: por qué este inmueble es una oportunidad hoy. Tono cercano, 20-25 segundos.",
      g: `«Esta semana hubo varias visitas a este ${tipo} en ${zona} y te cuento por qué: [motivo real]. Si lo estabas buscando, este es el momento».`,
      copy: `⏳ Si buscabas ${tipo} en ${zona}, este es el momento.\n${datos} · ${p}\n\n${cta}` },
  ].map((x) => ({ ...x, copy: x.copy + "\n\n" + tags }));
}

// Menú «Compartir»: landing completa, solo 360°, solo video o mensaje de WhatsApp listo.
function abrirCompartir(c, ancla) {
  document.querySelector(".menu-compartir")?.remove();
  const e = ENLACES(c);
  const texto = `🏡 ${c.titulo} — ${precio(c)}${ubic(c) ? " · " + ubic(c) : ""}`;
  const ops = [
    ["landing", "edificio", "Landing completa", "Video, fotos, 360°, visita y ofertas. Mide visitas y capta interesados.", e.landing],
    ...(c.tiene_tour || c.tour_path ? [["tour", "globo", "Solo recorrido 360°", "Para un cliente que ya está en conversación.", e.tour]] : []),
    ...(c.tiene_video || c.video_path ? [["video", "video", "Solo video", "Enlace directo al video vertical.", e.video]] : []),
  ];
  const m = document.createElement("div");
  m.className = "menu-compartir"; m.setAttribute("role", "dialog"); m.setAttribute("aria-label", "Compartir");
  m.innerHTML = `<div class="mc-cab"><b>Compartir</b><span class="sutil">${h(c.codigo || "")}</span></div>
    ${ops.map(([k, ic, t, d, u]) => `<div class="mc-op"><span class="mc-ic">${I(ic, "s")}</span><div class="mc-tx"><b>${t}</b><small>${d}</small></div>
      <div class="mc-acc"><button class="btn sec mini-btn" data-copiar="${h(u)}" title="Copiar enlace" aria-label="Copiar enlace de ${t}">${I("enlace", "s")}</button>
      <a class="btn wa mini-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto + "\n" + u)}" aria-label="Enviar ${t} por WhatsApp">${I("chat", "s")}</a></div></div>`).join("")}
    <div class="mc-pie"><label>Mensaje sugerido</label><textarea rows="3">${h(texto + "\n¿Te gustaría visitarlo esta semana? Aquí lo ves completo 👉 " + e.landing)}</textarea>
    <div class="acciones"><button class="btn sec" data-copiar-msg>${I("copiar", "s")} Copiar mensaje</button>
    <a class="btn wa" data-wa-msg target="_blank" rel="noopener" href="#">${I("chat", "s")} Abrir WhatsApp</a></div></div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), ancho = Math.min(380, innerWidth - 24);
  m.style.width = ancho + "px";
  m.style.left = Math.max(12, Math.min(innerWidth - ancho - 12, r.right - ancho)) + "px";
  m.style.top = Math.min(r.bottom + 8 + scrollY, scrollY + innerHeight - m.offsetHeight - 12) + "px";
  const ta = m.querySelector("textarea");
  const wa = m.querySelector("[data-wa-msg]");
  const actWa = () => (wa.href = `https://wa.me/?text=${encodeURIComponent(ta.value)}`); actWa(); ta.oninput = actWa;
  m.querySelectorAll("[data-copiar]").forEach((b) => (b.onclick = () => navigator.clipboard.writeText(b.dataset.copiar).then(() => toast("Enlace copiado"))));
  m.querySelector("[data-copiar-msg]").onclick = () => navigator.clipboard.writeText(ta.value).then(() => toast("Mensaje copiado"));
  const cerrar = (ev) => { if (!m.contains(ev.target) && ev.target !== ancla && !ancla.contains(ev.target)) { m.remove(); document.removeEventListener("pointerdown", cerrar, true); } };
  setTimeout(() => document.addEventListener("pointerdown", cerrar, true));
  addEventListener("hashchange", () => m.remove(), { once: true });
}

// ---------- estructura (lateral escritorio + barras móviles) ----------
const NAV_GRUPOS = [
  ["Ventas", [["panel", "#/", "Panel"], ["edificio", "#/captaciones", "Captaciones"], ["equipo", "#/contactos", "Contactos"],
              ["oferta", "#/ofertas", "Ofertas"], ["agenda", "#/agenda", "Agenda"]]],
  ["Crecimiento", [["claqueta", "#/estudio", "Estudio de video"], ["sobre", "#/email", "Email marketing"], ["dinero", "#/cartera", "Mi cartera"], ["libro", "#/consejos", "Consejos"],
                   ["red", "#/red", "Red de códigos"]]],
  ["Cuenta", [["ajustes", "#/ajustes", "Ajustes"]]],
];
const NAV = [["panel", "#/", "Panel"], ["edificio", "#/captaciones", "Captaciones"], ["equipo", "#/contactos", "Contactos"],
             ["agenda", "#/agenda", "Agenda"], ["mas_menu", "#/mas", "Más"]];

function pintarMarco(seccion) {
  const conMarco = !!yo;
  document.body.classList.toggle("con-lateral", conMarco);
  $("#lateral").hidden = $("#barra-movil").hidden = $("#tabs").hidden = !conMarco;
  if (!conMarco) return;
  const activo = (k) => (k === seccion ? "activo" : "");
  $("#lateral").innerHTML = `<a class="marca" href="#/">${LOGO(34)}<span><b>${MARCA.nombre}</b><small>${h(yo.inmobiliaria)}</small></span></a>
    <a class="btn laton bloque nueva" href="#/nueva">${I("mas")} Nueva captación</a>
    <nav>${NAV_GRUPOS.map(([g, items]) => `<div class="sec">${g}</div>${items.map(([i, href, t]) => `<a class="${activo(i)}" href="${href}">${I(i)} ${t}</a>`).join("")}`).join("")}</nav>
    <div class="pie"><span class="avatar">${h(iniciales(yo.nombre))}</span><div class="quien"><b>${h(yo.nombre)}</b>
    <span>${yo.rol === "owner" ? "Administrador" : "Agente"}</span></div><button id="btnSalir" title="Cerrar sesión" aria-label="Cerrar sesión">${I("salir")}</button></div>`;
  $("#barra-movil").innerHTML = `<a class="marca" href="#/">${LOGO(28)}<b>${MARCA.nombre}</b></a>
    <a href="#/ajustes" class="avatar" aria-label="Mi cuenta">${h(iniciales(yo.nombre))}</a>`;
  const enMas = !NAV.slice(0, 4).some(([i]) => i === seccion);
  $("#tabs").innerHTML = NAV.map(([i, href, t]) => `<a class="${i === "mas_menu" ? (enMas ? "activo" : "") : activo(i)}" href="${href}">${I(i)}${t}</a>`).join("");
  $("#btnSalir").onclick = salir;
}

// ---------- vistas ----------
const vistas = {};

function pantallaAcceso(contenido) {
  document.body.classList.remove("con-lateral");
  app.style.padding = "0"; app.style.maxWidth = "none";
  app.innerHTML = `<div class="acceso">
    <section class="lado">
      <div class="marca">${LOGO(40)}<span><b>${MARCA.nombre}</b><small>Plataforma para inmobiliarias</small></span></div>
      <h2>Cada inmueble, <em>listo para mostrarse.</em></h2>
      <ul>
        <li>${I("video")}<div><b>Video vertical en minutos</b>Reel editado con tus fotos, precio y datos del asesor, listo para WhatsApp e Instagram.</div></li>
        <li>${I("globo")}<div><b>Recorrido virtual 360°</b>Un enlace para que el cliente recorra el inmueble desde su teléfono.</div></li>
        <li>${I("calendario_ok")}<div><b>Agenda conectada a Google</b>Visitas sin choques de horario y confirmación por WhatsApp.</div></li>
      </ul>
      <div class="legal">Tus datos están aislados de los de cualquier otra inmobiliaria.</div>
    </section>
    <section class="form"><div><div class="logo-movil">${LOGO(36)}<b>${MARCA.nombre}</b></div>${contenido}</div></section></div>`;
}

vistas.acceso = () => {
  pantallaAcceso(`<h1>Bienvenido</h1><p class="muted">Entra con tu cuenta de ${MARCA.nombre}.</p>
    <div class="demo-aviso">${I("rayo", "s")} Demo: pulsa <b>Entrar</b> para recorrer el producto con datos de ejemplo.</div>
    <form id="f"><label>Correo electrónico</label><input name="email" type="email" autocomplete="email" required value="demo@despegue.io">
    <label>Contraseña</label><input name="password" type="password" autocomplete="current-password" required value="demostracion">
    <button class="btn bloque">Entrar</button></form>
    <p class="alt">¿Tu inmobiliaria aún no usa ${MARCA.nombre}? <a href="#/registro"><b>Crear cuenta</b></a></p>`);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    try { const r = await api("/api/auth/login", { method: "POST", body: form(e.target) }); entrar(r.token); }
    catch (err) { toast(err.message, true); }
  };
};

vistas.registro = () => {
  pantallaAcceso(`<h1>Crea tu cuenta</h1><p class="muted">Configura tu inmobiliaria en menos de un minuto.</p>
    <form id="f"><label>Nombre de la inmobiliaria</label><input name="inmobiliaria" required minlength="2" autocomplete="organization">
    <label>Tu nombre</label><input name="nombre" required minlength="2" autocomplete="name">
    <label>Teléfono (WhatsApp)</label><input name="telefono" type="tel" autocomplete="tel" placeholder="+58 412 000 0000">
    <label>Correo electrónico</label><input name="email" type="email" required autocomplete="email">
    <label>Contraseña</label><input name="password" type="password" required minlength="8" autocomplete="new-password">
    <div class="ayuda">Mínimo 8 caracteres.</div>
    <button class="btn laton bloque">Crear cuenta</button></form>
    <p class="alt">¿Ya tienes cuenta? <a href="#/acceso"><b>Entrar</b></a></p>`);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    try { const r = await api("/api/auth/register", { method: "POST", body: form(e.target) }); entrar(r.token); }
    catch (err) { toast(err.message, true); }
  };
};

// Guía de inicio (patrón «Setup guide» de Stripe): pasos que llevan al asesor de cero a su primera venta.
function guiaInicio(caps, inmo) {
  const pasos = [
    ["Configura tus contratos de servicio", "Exclusiva o no, 5 % o 6 %: tu comisión por defecto.", Array.isArray(inmo.contratos) && inmo.contratos.length > 0, "#/ajustes?sec=contratos"],
    ["Registra tu primera captación", "Con su contrato, en tres pasos.", caps.length > 0, "#/nueva"],
    ["Envía un contrato al propietario", "Firma digital o correo, desde la ficha.", caps.some((c) => ["enviado", "firmado"].includes(c.contrato_estado)), caps[0] ? `#/c/${caps[0].id}` : "#/nueva"],
    ["Genera tu primer video", "Sube las fotos y lo editamos por ti.", caps.some((c) => c.tiene_video), caps[0] ? `#/c/${caps[0].id}` : "#/nueva"],
    ["Publica una landing", "Tu página del inmueble con visitas y ofertas.", caps.some((c) => c.estado === "publicada"), "#/captaciones"],
    ["Conecta Google Calendar", "Visitas sin choques de horario.", !!yo.google_conectado, "#/ajustes"],
  ];
  const hechos = pasos.filter((p) => p[2]).length;
  if (hechos === pasos.length || localStorage.getItem("guia-oculta")) return "";
  const sig = pasos.findIndex((p) => !p[2]);
  return `<section class="card guia"><div class="guia-cab"><div><h2>Guía de inicio</h2><div class="sutil">${hechos} de ${pasos.length} completados · cada paso te acerca a tu próxima comisión</div></div>
    <button class="btn-txt" id="guiaOcultar">Ocultar</button></div>
    <div class="guia-barra"><div style="width:${Math.round((hechos / pasos.length) * 100)}%"></div></div>
    <ol class="guia-pasos">${pasos.map(([t, d, ok, href], k) => `<li class="${ok ? "ok" : k === sig ? "sig" : ""}"><a href="${href}">
      <span class="gp-n">${ok ? I("check", "s") : k + 1}</span><span class="gp-tx"><b>${h(t)}</b><small>${h(d)}</small></span>
      ${k === sig ? `<span class="gp-ir">Empezar ${I("atras", "s gira")}</span>` : ""}</a></li>`).join("")}</ol></section>`;
}

vistas.panel = async () => {
  const [caps, visitas, ofertas, contactos, inmo, tareas] = await Promise.all([api("/api/captaciones"), api("/api/visitas"),
    api("/api/ofertas"), api("/api/contactos"), api("/api/inmobiliaria"), api("/api/tareas").catch(() => [])]);
  const ahora = new Date(), semana = new Date(Date.now() + 7 * 864e5);
  const porRevisar = ofertas.filter((o) => o.estado === "recibida").length;
  const leads7 = contactos.filter((c) => new Date(c.creado) > new Date(Date.now() - 7 * 864e5)).length;
  const vistas = caps.reduce((a, c) => a + (c.vistas_landing || 0), 0);
  const pot = comisionCartera(caps, inmo);
  const activas = caps.filter((c) => !["cerrada", "descartada"].includes(c.estado));
  const publicadas = caps.filter((c) => c.estado === "publicada").length;
  const proximas = visitas.filter((v) => v.estado !== "cancelada" && new Date(v.inicio) >= ahora).sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  const enSemana = proximas.filter((v) => new Date(v.inicio) <= semana).length;
  const conMedios = caps.filter((c) => c.tiene_video || c.tiene_tour).length;
  const hora = ahora.getHours();
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const fecha = ahora.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">${h(fecha)}</div><h1>${saludo}, ${h(yo.nombre.split(" ")[0])}</h1>
    <p class="muted">Este es el estado de tu cartera hoy.</p></div>
    <a class="btn laton" href="#/nueva">${I("mas")} Nueva captación</a></div>
  ${guiaInicio(caps, inmo)}
  <a class="card banda" href="#/cartera"><div><div class="sutil">Comisión potencial de tu cartera activa</div>
    <div class="precio-grande num">${h(dinero(pot.asesor))}</div><div class="sutil">Tu parte si liquidas toda la cartera · ${h(dinero(pot.total))} para la inmobiliaria</div></div>
    <span class="btn laton">${I("dinero", "s")} Ver mi cartera</span></a>
  <div class="kpis">
    <div class="kpi"><div class="et">${I("edificio")} Captaciones activas</div><div class="v num">${activas.length}</div><div class="d">${publicadas} publicadas · ${conMedios} con video o 360°</div></div>
    <div class="kpi"><div class="et">${I("ojo")} Vistas de landings</div><div class="v num">${vistas}</div><div class="d">Visitas a tus páginas de inmueble</div></div>
    <div class="kpi"><div class="et">${I("equipo")} Interesados · 7 días</div><div class="v num">${leads7}</div><div class="d">${contactos.length} contactos en tu base</div></div>
    <div class="kpi"><div class="et">${I("oferta")} Ofertas por revisar</div><div class="v num">${porRevisar}</div><div class="d">${enSemana} visitas en los próximos 7 días</div></div>
  </div>
  ${(() => {
    const hoyFin = new Date(); hoyFin.setHours(23, 59, 59, 999);
    const visitasHoy = proximas.filter((v) => new Date(v.inicio) <= hoyFin);
    const items = [
      ...ofertas.filter((o) => o.estado === "recibida").slice(0, 2).map((o) => ({ ic: "oferta", t: `Revisar oferta de ${o.cliente || "un cliente"}`,
        d: o.captacion_titulo || o.titulo || "", href: "#/ofertas", tag: "Urgente" })),
      ...visitasHoy.slice(0, 2).map((v) => ({ ic: "agenda", t: `Visita con ${v.cliente_nombre}`, d: `${new Date(v.inicio).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })} · ${v.titulo}`, href: "#/agenda", tag: "Hoy" })),
      ...tareas.slice(0, 4).map((t) => ({ ic: "claqueta", t: `${t.estado === "pendiente" ? "Grabar" : t.estado === "grabado" ? "Enviar a edición" : t.estado === "en_edicion" ? "Revisar edición" : "Publicar"}: ${t.titulo}`,
        d: t.captacion, href: `#/c/${t.captacion_id}?plan`, tag: ESTADO_PIEZA[t.estado] })),
    ];
    return `<section class="card tareas-hoy"><div class="card-tit"><div><h2>${I("lista", "s")} Tus tareas de hoy</h2>
      <div class="sutil">${items.length ? `${items.length} cosas para avanzar tus ventas` : "Estás al día"}</div></div><a class="muted" href="#/estudio">Estudio de video</a></div>
      ${items.length ? `<div class="tareas">${items.map((x) => `<a class="tarea" href="${x.href}"><span class="caja"></span><span class="t-ic">${I(x.ic, "s")}</span>
        <span class="t-tx"><b>${h(x.t)}</b><small>${h(x.d)}</small></span><span class="t-tag">${h(x.tag || "")}</span></a>`).join("")}</div>`
        : `<p class="muted" style="margin:0">Sin pendientes. Registra una captación para recibir tu plan de contenido.</p>`}</section>`;
  })()}
  <div class="panel-cols">
    <section class="card"><div class="card-tit"><h2>Captaciones recientes</h2><a class="muted" href="#/captaciones">Ver todas</a></div>
      ${caps.length ? `<div class="filas">${caps.slice(0, 6).map((c) => `<a class="fila-item" href="#/c/${c.id}">
        <img class="mini" ${c.portada_id ? `data-src="/api/media/${c.portada_id}"` : ""} alt="">
        <div class="info"><b>${h(c.titulo)}</b><span class="sutil">${h(ubic(c) || TIPOS[c.tipo])}</span></div>
        <div class="der"><div class="num" style="font-weight:600">${h(precio(c))}</div>${pill(c.estado)}</div></a>`).join("")}</div>`
        : `<div class="vacio">${I("edificio")}<h2>Empieza tu cartera</h2><p>Registra tu primera captación y genera su video en minutos.</p>
           <a class="btn" href="#/nueva">${I("mas")} Nueva captación</a></div>`}
    </section>
    <section class="card"><div class="card-tit"><h2>Próximas visitas</h2><a class="muted" href="#/agenda">Agenda</a></div>
      ${proximas.length ? `<div class="filas">${proximas.slice(0, 6).map((v) => { const d = new Date(v.inicio); return `<a class="fila-item" href="#/agenda">
        <div class="fecha-bloque"><small>${d.toLocaleDateString("es", { month: "short" }).replace(".", "")}</small><b>${d.getDate()}</b></div>
        <div class="info"><b>${h(v.cliente_nombre)}</b><span class="sutil">${d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })} · ${h(v.titulo)}</span></div>
        ${pill(v.estado, VISITA)}</a>`; }).join("")}</div>`
        : `<div class="vacio" style="padding:32px 10px">${I("agenda")}<p>No hay visitas programadas.</p><a class="btn sec" href="#/agenda">Agendar visita</a></div>`}
    </section>
  </div>`;
  $("#guiaOcultar") && ($("#guiaOcultar").onclick = () => { localStorage.setItem("guia-oculta", "1"); $(".guia").remove(); });
  cargarImagenes();
};

let filtro = "";
vistas.captaciones = async () => {
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Cartera</div><h1>Captaciones</h1><p class="muted" id="conteo">&nbsp;</p></div>
    <a class="btn laton" href="#/nueva">${I("mas")} Nueva captación</a></div>
  <div class="barra-herr"><div class="buscar">${I("buscar")}<input id="q" type="search" placeholder="Buscar por título, zona o ciudad"></div>
  <div class="segmento" id="filtros"><button data-e="">Todas</button>${Object.entries(ESTADOS).map(([k, v]) => `<button data-e="${k}">${v}</button>`).join("")}</div></div>
  <div class="rejilla" id="lista"></div>`;
  const pintar = async () => {
    const q = $("#q").value.trim();
    const qs = new URLSearchParams({ ...(filtro && { estado: filtro }), ...(q && { q }) });
    const lista = await api(`/api/captaciones?${qs}`);
    document.querySelectorAll("#filtros button").forEach((b) => b.classList.toggle("activo", b.dataset.e === filtro));
    $("#conteo").textContent = `${lista.length} ${lista.length === 1 ? "inmueble" : "inmuebles"}${filtro ? " · " + ESTADOS[filtro].toLowerCase() : ""}`;
    $("#lista").innerHTML = lista.length ? lista.map((c) => `<a class="prop" href="#/c/${c.id}">
      <div class="foto">${c.portada_id ? `<img data-src="/api/media/${c.portada_id}" alt="">` : `<div class="sin">${I("imagen")}</div>`}
        <div class="arriba">${pill(c.estado)}${["publicada", "reservada"].includes(c.estado) ? `<button class="compartir-flot" data-compartir="${c.id}" aria-label="Compartir landing" title="Compartir landing">${I("compartir", "s")}</button>` : ""}</div>
        <div class="abajo">${c.tiene_video ? `<span class="etq">${I("video")} Video</span>` : ""}${c.tiene_tour ? `<span class="etq">${I("globo")} 360°</span>` : ""}</div></div>
      <div class="cuerpo"><div class="precio num">${h(precio(c))}</div><div class="tit">${h(c.titulo)}</div>
        <div class="ubi">${I("pin", "s")} ${h(ubic(c) || TIPOS[c.tipo])}</div>${rasgos(c)}</div></a>`).join("")
      : `<div class="card vacio" style="grid-column:1/-1">${I("edificio")}<h2>${q || filtro ? "Sin resultados" : "Aún no hay captaciones"}</h2>
         <p>${q || filtro ? "Prueba con otro filtro o búsqueda." : "Registra la primera y genera su video y recorrido."}</p>
         ${q || filtro ? "" : `<a class="btn" href="#/nueva">${I("mas")} Nueva captación</a>`}</div>`;
    cargarImagenes();
  };
  $("#filtros").onclick = (e) => { const b = e.target.closest("button"); if (b) { filtro = b.dataset.e; pintar(); } };
  $("#lista").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-compartir]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const c = (await api(`/api/captaciones?q=`)).find((x) => x.id === b.dataset.compartir);
    if (c) abrirCompartir(c, b);
  });
  let t; $("#q").oninput = () => { clearTimeout(t); t = setTimeout(pintar, 300); };
  await pintar();
};

function formCaptacion(c = {}, op = {}) {
  const sel = (n, ops, v) => `<select name="${n}">${Object.entries(ops).map(([k, t]) => `<option value="${k}" ${k === v ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  const val = (k) => h(c[k] ?? "");
  return `<form id="f" class="form-ancho">${op.antes || ""}
  <section class="card"><fieldset><legend>Inmueble</legend><div class="campos">
    <div class="todo"><label>Título del anuncio</label><input name="titulo" required minlength="3" maxlength="140" value="${val("titulo")}" placeholder="Ej.: Apartamento con vista al Ávila"></div>
    <div><label>Operación</label>${sel("operacion", { venta: "Venta", alquiler: "Alquiler" }, c.operacion)}</div>
    <div><label>Tipo</label>${sel("tipo", TIPOS, c.tipo)}</div>
    <div><label>Estado</label>${sel("estado", ESTADOS, c.estado || "borrador")}</div>
  </div></fieldset></section>
  <section class="card"><fieldset><legend>Precio y ubicación</legend><div class="campos">
    <div><label>Precio</label><input name="precio" type="number" inputmode="decimal" min="0" step="any" value="${val("precio")}"></div>
    <div><label>Moneda</label>${sel("moneda", { USD: "USD", EUR: "EUR", VES: "VES", COP: "COP", MXN: "MXN", PEN: "PEN" }, c.moneda || "USD")}</div>
    <div></div>
    <div><label>Zona o urbanización</label><input name="zona" value="${val("zona")}"></div>
    <div><label>Ciudad</label><input name="ciudad" value="${val("ciudad")}"></div>
    <div class="todo"><label>Dirección exacta <span class="privado">${I("candado")} Privado</span></label><input name="direccion" value="${val("direccion")}"><div class="ayuda">No se muestra en la ficha pública.</div></div>
  </div></fieldset></section>
  <section class="card"><fieldset><legend>Características</legend><div class="campos">
    <div><label>Superficie (m²)</label><input name="m2" type="number" inputmode="decimal" min="0" step="any" value="${val("m2")}"></div>
    <div><label>Habitaciones</label><input name="habitaciones" type="number" inputmode="numeric" min="0" value="${val("habitaciones")}"></div>
    <div><label>Baños</label><input name="banos" type="number" inputmode="numeric" min="0" value="${val("banos")}"></div>
    <div><label>Puestos de estacionamiento</label><input name="estacionamientos" type="number" inputmode="numeric" min="0" value="${val("estacionamientos")}"></div>
    ${c.id ? `<div class="todo"><label>Descripción</label><textarea name="descripcion">${val("descripcion")}</textarea></div>` : `<div class="todo ayuda">La descripción comercial se redacta automáticamente; podrás editarla después.</div>`}
  </div></fieldset></section>
  ${op.sinPropietario ? "" : `<section class="card"><fieldset><legend>Propietario <span class="privado">${I("candado")} Privado</span></legend><div class="campos">
    <div><label>Nombre</label><input name="propietario_nombre" value="${val("propietario_nombre")}"></div>
    <div><label>Teléfono</label><input name="propietario_telefono" type="tel" value="${val("propietario_telefono")}"></div>
    <div><label>Correo (para enviarle informes)</label><input name="propietario_email" type="email" value="${val("propietario_email")}"></div>
    <div class="todo ayuda">${I("candado", "s")} Solo tú (asesor captador) y el administrador ven estos datos. Nunca aparecen en la landing ni en la red.</div>
  </div></fieldset></section>`}
  <section class="card"><fieldset><legend>Origen de la captación</legend><div class="campos">
    <div><label>¿Cómo llegó?</label>${sel("origen", { propia: "Captación propia", referida: "Referida por alguien" }, c.origen || "propia")}</div>
    <div data-ref ${c.origen === "referida" ? "" : "hidden"}><label>Referida por</label><input name="referido_por" maxlength="120" value="${val("referido_por")}" placeholder="Nombre del asesor, aliado o cliente"></div>
    <div data-ref ${c.origen === "referida" ? "" : "hidden"}><label>Comisión del referidor (%)</label><input name="referido_comision_pct" type="number" min="0" max="100" step="0.5" value="${val("referido_comision_pct")}" placeholder="Ej.: 20"></div>
  </div></fieldset></section>
  <div class="pie-form">${c.id ? `<button type="button" class="btn peligro" id="borrar">Eliminar</button><span style="flex:1"></span><a class="btn sec" href="#/c/${c.id}">Cancelar</a>` : `<a class="btn sec" href="#/captaciones">Cancelar</a>`}
    <button class="btn laton">${c.id ? "Guardar cambios" : op.textoBoton || "Crear y añadir fotos"}</button></div></form>`;
}

function activarOrigen() {
  const s = document.querySelector('select[name="origen"]');
  if (s) s.onchange = () => document.querySelectorAll("[data-ref]").forEach((d) => (d.hidden = s.value !== "referida"));
}

function limpiarNumeros(o) {
  if (o.origen === "propia") { o.referido_por = null; o.referido_comision_pct = null; }
  for (const k of ["precio", "m2", "referido_comision_pct"]) if (k in o && o[k] !== null) o[k] = o[k] === "" ? null : Number(o[k]);
  for (const k of ["habitaciones", "banos", "estacionamientos"]) if (k in o) o[k] = parseInt(o[k], 10);
  return o;
}

vistas.nueva = async () => {
  const inmo = await api("/api/inmobiliaria");
  const plantillas = contratosDe(inmo), envioDef = inmo.contrato_envio || "firma";
  const opcion = (t) => `<option value="${h(t.id)}">${h(t.nombre)} · ${t.dias} días</option>`;
  const contrato = `<section class="card paso-contrato"><div class="paso-n">1</div><fieldset><legend>Contrato de servicio con el propietario</legend>
    <p class="sutil" style="margin:2px 0 6px">Es el primer paso: fija tu comisión y protege tu trabajo. Lo preparamos con los datos de abajo.</p>
    <div class="campos">
      <div class="todo"><label>Plantilla</label><select name="contrato_plantilla" id="cPlant">${plantillas.map(opcion).join("")}</select>
        <div class="ayuda">Crea o edita plantillas en <a href="#/ajustes?sec=contratos">Ajustes › Contratos</a>.</div></div>
      <div><label>Comisión pactada (%)</label><input name="comision_pct" id="cPct" type="number" step="0.5" min="0" max="20" required></div>
      <div><label>Vigencia (días)</label><input name="contrato_dias" id="cDias" type="number" step="15" min="15" max="730" required></div>
      <div><label>Nombre del propietario</label><input name="propietario_nombre" required autocomplete="off"></div>
      <div><label>Correo del propietario</label><input name="propietario_email" type="email" autocomplete="off"></div>
      <div><label>Teléfono del propietario</label><input name="propietario_telefono" type="tel" autocomplete="off"></div>
      <div><label>¿Cómo lo enviamos?</label><select name="contrato_envio" id="cEnvio">${Object.entries(ENVIO).map(([k, t]) => `<option value="${k}" ${k === envioDef ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <div class="todo ayuda">${I("candado", "s")} Los datos del propietario solo los ven tú y el administrador.</div>
    </div>
    <div class="acciones" style="margin-top:14px"><button type="button" class="btn sec" id="cVer">${I("ojo", "s")} Ver contrato</button></div>
  </fieldset></section><div class="paso-sep"><div class="paso-n">2</div><b>Datos del inmueble</b></div>`;
  app.innerHTML = `<a class="migas" href="#/captaciones">${I("atras", "s")} Captaciones</a>
    <div class="cabecera"><div><div class="eyebrow">Nueva captación</div><h1>Registrar inmueble</h1>
    <p class="muted">Tres pasos: contrato, datos y fotos. Al terminar recibes tu video, tu landing y tu plan de contenido.</p></div></div>
    <ol class="pasos-top"><li class="activo"><span>1</span>Contrato</li><li class="activo"><span>2</span>Inmueble</li><li><span>3</span>Fotos y contenido</li></ol>
    <div class="nueva-grid"><div>${formCaptacion({}, { sinPropietario: true, antes: contrato, textoBoton: "Crear y enviar contrato" })}</div>
    <aside class="ganancia" id="ganancia"></aside></div>`;
  activarOrigen();
  const f = $("#f"), plantilla = () => plantillas.find((t) => t.id === $("#cPlant").value) || plantillas[0];
  const fijar = () => { const t = plantilla(); $("#cPct").value = t.pct; $("#cDias").value = t.dias; };
  const datos = () => limpiarNumeros({ ...form(f) });
  const pintar = () => {
    const d = datos(), t = plantilla(), pct = Number(d.comision_pct || t.pct);
    const com = comisionDe({ ...d, comision_pct: pct }, inmo);
    $("#ganancia").innerHTML = `<div class="g-tit">${I("dinero", "s")} Tu comisión estimada</div>
      <div class="g-monto num">${d.precio ? h(dinero(com.asesor, d.moneda)) : "—"}</div>
      <div class="sutil">${d.precio ? `${d.operacion === "alquiler" ? `${num(inmo.comision_alquiler_meses)} mes de alquiler` : `${num(pct)} % de ${h(dinero(d.precio, d.moneda))}`} = ${h(dinero(com.total, d.moneda))} · tu parte ${num(inmo.reparto_asesor_pct)} %` : "Escribe el precio para calcularla."}</div>
      <ul class="g-lista"><li class="${d.propietario_nombre ? "ok" : ""}">${I("check", "s")} Contrato ${t.exclusiva ? "en exclusiva" : "sin exclusiva"} · ${num(pct)} %</li>
        <li class="${d.titulo ? "ok" : ""}">${I("check", "s")} Datos del inmueble</li><li>${I("check", "s")} Fotos → video, landing y recorrido 3D</li></ul>
      <p class="g-pie">${t.exclusiva ? "La exclusiva te garantiza la comisión durante la vigencia." : "Sin exclusiva: muévete rápido, otro agente puede venderlo antes."}</p>`;
  };
  $("#cPlant").onchange = () => { fijar(); pintar(); };
  f.addEventListener("input", pintar);
  $("#cVer").onclick = () => verContrato(rellenarContrato(plantilla(), datos()));
  fijar(); pintar();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = datos(), t = plantilla();
    d.contrato_exclusiva = !!t.exclusiva; d.contrato_nombre = t.nombre;
    for (const k of ["comision_pct", "contrato_dias"]) d[k] = Number(d[k]);
    const texto = rellenarContrato(t, d);
    d.contrato_estado = enviarContrato(d, texto); if (d.contrato_estado === "enviado") d.contrato_enviado = new Date().toISOString();
    try {
      const c = await api("/api/captaciones", { method: "POST", body: d });
      toast(d.contrato_envio === "firma" ? "Captación creada y contrato enviado a firma digital" : d.contrato_envio === "correo" ? "Captación creada · revisa el correo y pulsa Enviar" : "Captación creada · imprime el contrato desde la ficha");
      location.hash = `#/c/${c.id}`;
    } catch (err) { toast(err.message, true); }
  };
};

vistas.editar = async (id) => {
  const c = await api(`/api/captaciones/${id}`);
  app.innerHTML = `<a class="migas" href="#/c/${id}">${I("atras", "s")} ${h(c.titulo)}</a>
    <div class="cabecera"><div><div class="eyebrow">Editar</div><h1>Datos del inmueble</h1></div></div>${formCaptacion(c)}`;
  activarOrigen();
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const datos = limpiarNumeros(form(e.target));
    for (const k of ["zona", "ciudad", "direccion", "propietario_nombre", "propietario_telefono", "descripcion", "precio", "m2",
      "habitaciones", "banos", "estacionamientos", "referido_por", "referido_comision_pct", "propietario_email"]) if (!(k in datos) || datos[k] === "") datos[k] = null;
    try { await api(`/api/captaciones/${id}`, { method: "PATCH", body: datos }); toast("Cambios guardados"); location.hash = `#/c/${id}`; }
    catch (err) { toast(err.message, true); }
  };
  $("#borrar").onclick = async () => {
    if (!confirm("¿Eliminar definitivamente esta captación, sus fotos y videos?")) return;
    await api(`/api/captaciones/${id}`, { method: "DELETE" }); toast("Captación eliminada"); location.hash = "#/captaciones";
  };
};

let sondeo = null;
// Tarjeta de contrato + acelerador de motivación en la ficha de la captación.
function tarjetaContrato(c, inmo) {
  const com = comisionDe(c, inmo), est = c.contrato_estado;
  const pasoActual = !est ? 0 : est === "firmado" ? 2 : 1;
  const pend = [!c.tiene_video && "video", !c.tiene_tour && "recorrido 3D", c.estado !== "publicada" && "landing publicada"].filter(Boolean);
  if (!est) return `<section class="card contrato-card falta"><div class="cc-izq"><span class="cc-ic">${I("alerta")}</span><div>
      <b>Falta el contrato de servicio</b><div class="sutil">Sin contrato no hay comisión asegurada. Prepáralo en un minuto con tu plantilla.</div></div></div>
      ${c.puede_editar !== false ? `<button class="btn laton" id="cPreparar">${I("editar", "s")} Preparar contrato</button>` : ""}</section>`;
  return `<section class="card contrato-card"><div class="cc-grid">
    <div><div class="cc-et">Contrato de servicio</div><div class="cc-tit">${h(c.contrato_nombre || (c.contrato_exclusiva ? "Exclusiva" : "Sin exclusiva"))}</div>
      <ol class="cc-linea">${["Preparado", "Enviado", "Firmado"].map((t, k) => `<li class="${k <= pasoActual ? "ok" : ""}">${t}</li>`).join("")}</ol>
      <div class="sutil">${num(c.comision_pct ?? inmo.comision_venta_pct)} % · ${c.contrato_dias || "—"} días · ${h(ENVIO[c.contrato_envio] || "")}${c.contrato_enviado ? ` · enviado el ${new Date(c.contrato_enviado).toLocaleDateString("es")}` : ""}</div>
      <div class="acciones" style="margin-top:12px"><button class="btn sec" id="cVerC">${I("ojo", "s")} Ver contrato</button>
        ${est !== "firmado" && c.puede_editar !== false ? `<button class="btn sec" id="cReenviar">${I("sobre", "s")} ${est === "enviado" ? "Reenviar" : "Enviar"}</button>
        <button class="btn" id="cFirmado">${I("check", "s")} Marcar como firmado</button>` : ""}</div></div>
    <div class="cc-motiva"><div class="cc-et">Si vendes este inmueble ganas</div><div class="cc-monto num">${c.precio ? h(dinero(com.asesor, c.moneda)) : "—"}</div>
      <div class="sutil">${pend.length ? `Te falta: ${h(pend.join(", "))}. Cada pieza acerca la venta.` : "Todo listo: ahora a mover el contenido y agendar visitas."}</div>
      ${pend.length ? `<a class="btn laton" href="#secPlan" data-salto>${I("rayo", "s")} Hacer la siguiente tarea</a>` : ""}</div></div></section>`;
}
function activarContrato(c, inmo) {
  const plantillas = contratosDe(inmo);
  const plantillaDe = () => plantillas.find((t) => t.id === c.contrato_plantilla) || plantillas.find((t) => !!t.exclusiva === !!c.contrato_exclusiva) || plantillas[0];
  const guardar = async (cambios, msg) => { await api(`/api/captaciones/${c.id}`, { method: "PATCH", body: cambios }); toast(msg); vistas.detalle(c.id); };
  $("#cVerC") && ($("#cVerC").onclick = () => verContrato(rellenarContrato(plantillaDe(), c), c.contrato_nombre));
  $("#cReenviar") && ($("#cReenviar").onclick = () => { const e = enviarContrato({ ...c, contrato_envio: c.contrato_envio === "papel" ? "correo" : c.contrato_envio }, rellenarContrato(plantillaDe(), c));
    guardar({ contrato_estado: e, contrato_enviado: new Date().toISOString() }, "Contrato enviado al propietario"); });
  $("#cFirmado") && ($("#cFirmado").onclick = () => guardar({ contrato_estado: "firmado", contrato_firmado: new Date().toISOString() }, "Contrato firmado · comisión asegurada"));
  $("#cPreparar") && ($("#cPreparar").onclick = () => {
    const { caja, cerrar } = abrirModal(`<h2>Preparar contrato</h2><form id="fcPrep"><div class="campos">
      <div class="todo"><label>Plantilla</label><select name="contrato_plantilla">${plantillas.map((t) => `<option value="${h(t.id)}">${h(t.nombre)}</option>`).join("")}</select></div>
      <div><label>Nombre del propietario</label><input name="propietario_nombre" required value="${h(c.propietario_nombre || "")}"></div>
      <div><label>Correo</label><input name="propietario_email" type="email" value="${h(c.propietario_email || "")}"></div>
      <div class="todo"><label>¿Cómo lo enviamos?</label><select name="contrato_envio">${Object.entries(ENVIO).map(([k, t]) => `<option value="${k}" ${k === (inmo.contrato_envio || "firma") ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      </div><div class="pie-form"><button class="btn laton">Crear y enviar</button></div></form>`, "Preparar contrato");
    caja.querySelector("#fcPrep").onsubmit = async (e) => {
      e.preventDefault(); const d = form(e.target), t = plantillas.find((x) => x.id === d.contrato_plantilla) || plantillas[0];
      Object.assign(d, { comision_pct: t.pct, contrato_dias: t.dias, contrato_exclusiva: !!t.exclusiva, contrato_nombre: t.nombre });
      d.contrato_estado = enviarContrato({ ...c, ...d }, rellenarContrato(t, { ...c, ...d }));
      if (d.contrato_estado === "enviado") d.contrato_enviado = new Date().toISOString();
      cerrar(); guardar(d, "Contrato preparado");
    };
  });
}

vistas.detalle = async (id) => {
  clearTimeout(sondeo);
  const [c, inmo] = await Promise.all([api(`/api/captaciones/${id}`), api("/api/inmobiliaria")]);
  const fotos = c.media.filter((m) => m.tipo === "foto");
  const f360 = c.media.filter((m) => m.tipo === "foto360");
  const ultimo = (t) => c.jobs.find((j) => j.tipo === t);
  const jv = ultimo("video"), jt = ultimo("tour");
  const enCurso = [jv, jt].some((j) => j && ["pendiente", "procesando"].includes(j.estado));
  const estadoJob = (j) => !j ? "" : `<div class="estado-job ${j.estado}">${
    { pendiente: I("cargando", "girando") + " En cola…", procesando: I("cargando", "girando") + " Procesando en el servidor…",
      listo: I("check") + " Listo", error: I("alerta") + " Error: " + h(j.error || "").slice(0, 160) }[j.estado]}</div>`;
  const publica = ["publicada", "reservada"].includes(c.estado);
  const datos = [["Operación", c.operacion === "venta" ? "Venta" : "Alquiler"], ["Tipo", TIPOS[c.tipo]], ["Superficie", c.m2 ? `${num(c.m2)} m²` : "—"],
    ["Habitaciones", c.habitaciones ?? "—"], ["Baños", c.banos ?? "—"], ["Estacionamiento", c.estacionamientos ?? "—"]];

  app.innerHTML = `<a class="migas" href="#/captaciones">${I("atras", "s")} Captaciones</a>
  <div class="det-cab"><div><div style="margin-bottom:10px">${pill(c.estado)} <span class="sutil num" style="margin-left:6px">${h(c.codigo)}</span></div><h1>${h(c.titulo)}</h1>
    <div class="ubi">${I("pin", "s")} ${h(ubic(c) || "Sin ubicación")}</div></div>
    <div class="acciones">${c.puede_editar !== false ? `<select id="estado" aria-label="Estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === c.estado ? "selected" : ""}>${v}</option>`).join("")}</select>
      <a class="btn sec" href="#/c/${id}/editar">${I("editar", "s")} Editar</a>` : `<span class="privado">${I("candado")} Captación de otro asesor</span>`}
      <button class="btn sec" id="preview">${I("ojo", "s")} Vista previa</button>
      ${publica ? `<button class="btn laton" id="btnCompartir">${I("compartir", "s")} Compartir</button>` : ""}</div></div>
  ${tarjetaContrato(c, inmo)}
  <nav class="saltos"><a href="#secPlan" data-salto>${I("lista", "s")} Plan de contenido</a><a href="#secFotos" data-salto>${I("imagen", "s")} Fotos</a>
    <a href="#secVideo" data-salto>${I("video", "s")} Video automático</a><a href="#sec360" data-salto>${I("globo", "s")} 360°</a></nav>

  <div class="det"><div>
    <section class="card plan" id="secPlan"><div class="card-tit"><div><h2>${I("claqueta", "s")} Plan de contenido · 5 videos sugeridos</h2>
      <div class="sutil">Graba con tu teléfono, sube el video crudo y nosotros lo editamos. Marca cada pieza a medida que avanzas.</div></div>
      <div class="plan-prog" id="planProg"></div></div>
      <div id="piezas"><div class="esqueleto"></div><div class="esqueleto"></div></div></section>

    <section class="card" id="secFotos"><div class="card-tit"><div><h2>Fotografías</h2><div class="sutil">${fotos.length} fotos · <span class="solo-pc">arrastra para ordenar; </span>el orden es el de la landing y el video</div></div></div>
      ${fotos.length ? `<div class="galeria" id="gfotos">${fotos.map((m, i) => `<figure draggable="true" data-id="${m.id}"><img data-src="/api/media/${m.id}" alt="Foto ${i + 1}">
        <span class="n">${i + 1}</span><button data-borrar="${m.id}" aria-label="Borrar foto">${I("x", "s")}</button>
        <select class="amb" data-amb="${m.id}" aria-label="Ambiente de la foto ${i + 1}"><option value="">Ambiente…</option>${Object.entries(AMBIENTES).map(([k, v]) => `<option value="${k}" ${m.ambiente === k ? "selected" : ""}>${v}</option>`).join("")}</select></figure>`).join("")}</div>
        <p class="ayuda">${I("rayo", "s")} Indica el ambiente de cada foto: la landing la mostrará con su propio título y movimiento de cámara (la sala se recorre de lado a lado, la cocina con acercamiento, las habitaciones con revelado).</p>` : ""}
      <label class="subir" id="zonaFotos">${I("subir")} <span>${fotos.length ? "Añadir más fotos" : "Sube las fotos del inmueble"}<span class="solo-pc"> · o arrástralas aquí</span></span>
        <input id="inFotos" type="file" accept="image/*" multiple hidden></label>
      <div class="progreso" id="pf" hidden><div></div></div></section>

    <section class="card" id="secVideo"><div class="card-tit"><div><h2>Video automático con fotos</h2><div class="sutil">Formato vertical 1080×1920 · WhatsApp, Instagram y TikTok</div></div></div>
      ${estadoJob(jv)}
      <div class="medio">${c.video_path ? `<video id="vid" controls playsinline preload="none"></video>` : `<div class="marco">${I("video")}</div>`}
        <div><ul class="lista-check"><li>${I("check")} Movimiento de cámara sobre cada foto</li><li>${I("check")} Precio, zona y características</li>
          <li>${I("check")} Cierre con tus datos de contacto</li></ul>
          <div class="acciones">
          <button class="btn laton" id="genVideo" ${fotos.length < 2 || enCurso ? "disabled" : ""}>${I("video", "s")} ${c.video_path ? "Regenerar video" : "Generar video"}</button>
          ${c.video_path ? `<button class="btn sec" id="verVideo">${I("ojo", "s")} Reproducir</button><button class="btn wa" id="compartirVideo">${I("compartir", "s")} Compartir</button>` : ""}</div>
          ${fotos.length < 2 ? `<p class="ayuda">Necesitas al menos 2 fotos.</p>` : ""}</div></div></section>

    <section class="card" id="sec360"><div class="card-tit"><div><h2>Recorrido virtual 360°</h2><div class="sutil">${f360.length} ambientes · fotos panorámicas 2:1</div></div>
      ${c.tour_path && publica ? `<a class="btn sec" href="${h(ENLACES(c).tour)}" target="_blank" rel="noopener">${I("externo", "s")} Abrir</a>` : ""}</div>
      ${estadoJob(jt)}
      ${f360.length ? `<div class="g360">${f360.map((m) => `<figure><img data-src="/api/media/${m.id}" alt="">
        <button data-borrar="${m.id}" aria-label="Borrar">${I("x", "s")}</button><input data-escena="${m.id}" value="${h(m.nombre_escena || "")}" placeholder="Nombre del ambiente"></figure>`).join("")}</div>` : ""}
      <label class="subir" id="zona360">${I("globo")} <span>Añadir fotos 360°<span class="solo-pc"> · o arrástralas aquí</span></span>
        <input id="in360" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
      <div class="progreso" id="p360" hidden><div></div></div>
      <div class="acciones" style="margin-top:14px"><button class="btn laton" id="genTour" ${!f360.length || enCurso ? "disabled" : ""}>${I("globo", "s")} ${c.tour_path ? "Regenerar recorrido" : "Generar recorrido"}</button></div>
      <div class="tour-ext"><label>¿Ya tienes un recorrido en Matterport, Kuula, CloudPano u otro? Pega el enlace</label>
        <div class="acciones"><input id="tourExt" type="url" placeholder="https://…" value="${h(c.tour_externo_url || "")}" style="flex:1"><button class="btn sec" id="guardarTourExt">Guardar</button></div>
        <div class="ayuda">La landing mostrará ese recorrido. Fotos 360° de cualquier cámara (formato 2:1) también funcionan con nuestro visor.</div></div></section>
  </div>

  <aside>
    <section class="card"><h3>Precio</h3><div class="precio-grande num" style="margin:6px 0 14px">${h(precio(c))}</div>
      <div class="ficha-datos">${datos.map(([k, v]) => `<div><small>${k}</small><b>${h(v)}</b></div>`).join("")}</div></section>
    <section class="card"><h3 style="margin-bottom:10px">Landing de alto impacto</h3>
      ${publica ? `<p class="sutil" style="margin:0 0 12px">${I("ojo", "s")} ${c.vistas_landing} visitas · recorrido al hacer scroll, 360°, video y formulario de oferta</p>
        <button class="btn wa bloque" id="compartirFicha">${I("chat", "s")} Compartir landing</button>
        <div class="acciones" style="margin-top:10px"><button class="btn sec" style="flex:1" id="copiar">${I("enlace", "s")} Copiar enlace</button>
        <a class="btn sec" style="flex:1" href="${h(ENLACES(c).landing)}" target="_blank" rel="noopener">${I("externo", "s")} Abrir</a></div>`
        : `<p class="muted" style="margin:0 0 12px">Cambia el estado a <b>Publicada</b> para activar la landing y su enlace.</p>`}
      <a class="btn sec bloque" style="margin-top:10px" href="#/agenda?c=${id}">${I("agenda", "s")} Agendar visita</a>
      <a class="btn sec bloque" style="margin-top:10px" href="#/email?c=${id}">${I("sobre", "s")} Enviar a mis contactos</a></section>
    ${c.puede_editar !== false ? `<section class="card informe"><h3 style="margin-bottom:6px">Informe al propietario</h3>
      <p class="sutil" style="margin:0 0 12px">Cuéntale al dueño cuántas visitas, interesados y ofertas va teniendo su inmueble.</p>
      <div class="mini-kpis" id="miniKpis"></div>
      <button class="btn laton bloque" id="abrirInforme">${I("sobre", "s")} Enviar informe por email</button></section>` : ""}
    <section class="card"><h3 style="margin-bottom:10px">Código y red</h3>
      <div class="ficha-datos" style="grid-template-columns:1fr"><div><small>Código ${MARCA.nombre}</small><b class="num">${h(c.codigo)}</b></div></div>
      <label>Código externo (Flex, MLS…)</label><input id="codExt" value="${h(c.codigo_externo || "")}" placeholder="Ej.: Flex 23-3879">
      <div id="avisoCod" class="ayuda"></div>
      <label style="display:flex;gap:10px;align-items:center;font-weight:500;color:var(--tinta)"><input type="checkbox" id="red" style="width:auto;min-height:0" ${c.compartir_red ? "checked" : ""}>
        Compartir en la red de inmobiliarias</label>
      <div id="redPct" ${c.compartir_red ? "" : "hidden"}><label>Comisión que compartes (%)</label>
        <input id="pctRed" type="number" min="0" max="100" step="0.5" value="${h(c.comision_compartida_pct ?? 50)}"></div>
      <div class="ayuda">Otras inmobiliarias podrán encontrarlo por código, sin ver datos del propietario.</div></section>
    <section class="card"><h3 style="margin-bottom:6px">Propietario <span class="privado">${I("candado")} Privado</span></h3>
      ${c.puede_editar === false ? `<p class="muted" style="margin:4px 0 0">${I("candado", "s")} Solo el asesor captador y el administrador ven los datos del propietario.</p>` : `
      <div class="dato-priv">${I("equipo", "s")} ${h(c.propietario_nombre || "Sin registrar")}</div>
      ${c.propietario_telefono ? `<div class="dato-priv">${I("tel", "s")} <a href="tel:${h(c.propietario_telefono)}">${h(c.propietario_telefono)}</a>
        <a class="btn wa mini-btn" style="margin-left:auto" href="https://wa.me/${h(c.propietario_telefono.replace(/\D/g, ""))}" target="_blank" rel="noopener" aria-label="WhatsApp al propietario">${I("chat", "s")}</a></div>` : ""}
      ${c.direccion ? `<div class="dato-priv">${I("pin", "s")} ${h(c.direccion)}</div>` : ""}
      <div class="ayuda">Visible solo para ti y el administrador.</div>`}
      <div class="origen-cap ${c.origen === "referida" ? "ref" : ""}">${c.origen === "referida"
        ? `${I("equipo", "s")} Referida por <b>${h(c.referido_por || "—")}</b>${c.referido_comision_pct != null ? ` · ${num(c.referido_comision_pct)}% de la comisión` : ""}`
        : `${I("check", "s")} Captación propia`}</div></section>
    <section class="card"><div class="card-tit" style="margin-bottom:8px"><h3>Descripción</h3><a class="sutil" href="#/c/${id}/editar">Editar</a></div><p class="desc">${h(c.descripcion || "")}</p></section>
  </aside></div>`;
  cargarImagenes();

  if ($("#estado")) $("#estado").onchange = async (e) => {
    try { await api(`/api/captaciones/${id}`, { method: "PATCH", body: { estado: e.target.value } }); toast("Estado actualizado"); vistas.detalle(id); }
    catch (err) { toast(err.message, true); }
  };
  const subir = async (lista, tipo, barraSel) => {
    const files = [...lista].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    const barra = $(barraSel); barra.hidden = false;
    const fd = new FormData(); fd.append("tipo", tipo);
    for (const f of files) fd.append("archivos", tipo === "foto" ? await reducir(f) : f);
    try {
      const r = await subirConProgreso(`/api/captaciones/${id}/media`, fd, barra.firstElementChild);
      toast(`${r.creados.length} ${r.creados.length === 1 ? "foto subida" : "fotos subidas"}` + (r.errores.length ? ` · ${r.errores.length} con error` : ""), !!r.errores.length);
    } catch (err) { toast(err.message, true); }
    vistas.detalle(id);
  };
  $("#inFotos").onchange = (e) => subir(e.target.files, "foto", "#pf");
  $("#in360").onchange = (e) => subir(e.target.files, "foto360", "#p360");
  const zona = (secSel, zonaSel, tipo, barra) => {
    const sec = $(secSel), z = $(zonaSel);
    sec.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); z.classList.add("soltar"); } });
    sec.addEventListener("dragleave", (e) => { if (!sec.contains(e.relatedTarget)) z.classList.remove("soltar"); });
    sec.addEventListener("drop", (e) => {
      z.classList.remove("soltar");
      if (e.dataTransfer.files.length) { e.preventDefault(); subir(e.dataTransfer.files, tipo, barra); }
    });
  };
  zona("#secFotos", "#zonaFotos", "foto", "#pf");
  zona("#sec360", "#zona360", "foto360", "#p360");
  const g = $("#gfotos");
  if (g) {
    let arrastrada = null;
    g.addEventListener("dragstart", (e) => { arrastrada = e.target.closest("figure"); arrastrada?.classList.add("moviendo"); });
    g.addEventListener("dragover", (e) => {
      const sobre = e.target.closest("figure");
      if (!arrastrada || !sobre || sobre === arrastrada) return;
      e.preventDefault();
      const r = sobre.getBoundingClientRect();
      g.insertBefore(arrastrada, e.clientX > r.left + r.width / 2 ? sobre.nextSibling : sobre);
    });
    g.addEventListener("dragend", async () => {
      if (!arrastrada) return;
      arrastrada.classList.remove("moviendo"); arrastrada = null;
      const ids = [...g.querySelectorAll("figure")].map((f) => f.dataset.id);
      g.querySelectorAll(".n").forEach((n, i) => (n.textContent = i + 1));
      try { await api(`/api/captaciones/${id}/media/orden`, { method: "PUT", body: { ids } }); toast("Orden guardado: así saldrá en el video"); }
      catch (err) { toast(err.message, true); }
    });
  }
  app.querySelectorAll("[data-borrar]").forEach((b) => (b.onclick = async (e) => {
    e.preventDefault();
    if (!confirm("¿Borrar esta foto?")) return;
    await api(`/api/media/${b.dataset.borrar}`, { method: "DELETE" }); vistas.detalle(id);
  }));
  app.querySelectorAll("[data-escena]").forEach((i) => (i.onchange = () =>
    api(`/api/media/${i.dataset.escena}`, { method: "PATCH", body: { nombre_escena: i.value } }).then(() => toast("Nombre del ambiente guardado"))));
  const encolar = (ruta) => async () => {
    try { await api(`/api/captaciones/${id}/${ruta}`, { method: "POST" }); toast("En proceso. Esta página se actualizará sola."); vistas.detalle(id); }
    catch (err) { toast(err.message, true); }
  };
  $("#genVideo").onclick = encolar("video");
  $("#genTour").onclick = encolar("tour");
  const urlVideo = `/api/captaciones/${id}/video.mp4?v=${encodeURIComponent(c.actualizado)}`;
  $("#verVideo") && ($("#verVideo").onclick = async () => { $("#vid").src = await blobURL(urlVideo); $("#vid").play(); });
  $("#compartirVideo") && ($("#compartirVideo").onclick = async () => {
    const u = await blobURL(urlVideo);
    const file = new File([await (await fetch(u)).blob()], "video.mp4", { type: "video/mp4" });
    if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: c.titulo }).catch(() => {});
    else { const a = document.createElement("a"); a.href = u; a.download = `${c.titulo}.mp4`; a.click(); }
  });
  $("#compartirFicha") && ($("#compartirFicha").onclick = () => {
    const texto = `${c.titulo} — ${precio(c)}`;
    if (navigator.share) navigator.share({ title: c.titulo, text: texto, url: urlLanding }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(texto + " " + urlLanding)}`, "_blank");
  });
  $("#copiar") && ($("#copiar").onclick = () => navigator.clipboard.writeText(urlLanding).then(() => toast("Enlace copiado")));
  activarContrato(c, inmo);
  $("#preview").onclick = async () => { const r = await api(`/api/captaciones/${id}/preview`, { method: "POST" }); window.open("/inmobiliaria/demo/", "_blank"); };
  const urlLanding = ENLACES(c).landing;
  $("#btnCompartir") && ($("#btnCompartir").onclick = (e) => abrirCompartir(c, e.currentTarget));
  app.querySelectorAll("[data-salto]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); $(a.getAttribute("href")).scrollIntoView({ behavior: "smooth", block: "start" }); }));
  pintarPlan(c);
  app.querySelectorAll("[data-amb]").forEach((sel) => (sel.onchange = () =>
    api(`/api/media/${sel.dataset.amb}`, { method: "PATCH", body: { ambiente: sel.value || null } }).then(() => toast(`Ambiente: ${AMBIENTES[sel.value] || "sin definir"}`)).catch((e) => toast(e.message, true))));
  $("#guardarTourExt") && ($("#guardarTourExt").onclick = async () => {
    try { await api(`/api/captaciones/${id}`, { method: "PATCH", body: { tour_externo_url: $("#tourExt").value.trim() || null } }); toast("Recorrido externo guardado"); }
    catch (err) { toast(err.message.includes("https") || err.message.includes("pattern") ? "El enlace debe empezar por https://" : err.message, true); }
  });
  if ($("#abrirInforme")) {
    api(`/api/captaciones/${id}/reporte`).then((m) => {
      $("#miniKpis").innerHTML = [["Vistas", m.vistas], ["Interesados", m.interesados], ["Visitas", m.visitas], ["Ofertas", m.ofertas]]
        .map(([k, v]) => `<div><b class="num">${v}</b><small>${k}</small></div>`).join("");
    }).catch(() => {});
    $("#abrirInforme").onclick = () => {
      const caja = document.createElement("div"); caja.className = "modal-fondo";
      caja.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Informe al propietario"><h2>Informe al propietario</h2>
        <p class="sutil">Se envía un correo con las visitas a la landing, interesados, visitas agendadas, ofertas y las acciones de marketing realizadas.</p>
        <form id="fInf"><label>Nombre del propietario</label><input name="propietario" value="${h(c.propietario_nombre || "")}">
        <label>Correo del propietario</label><input name="para" type="email" required value="${h(c.propietario_email || "")}">
        <div class="pie-form"><button type="button" class="btn sec" id="cerrarInf">Cancelar</button><button class="btn laton">Enviar informe</button></div></form></div>`;
      document.body.appendChild(caja);
      const cerrar = () => caja.remove();
      $("#cerrarInf").onclick = cerrar; caja.onclick = (e) => { if (e.target === caja) cerrar(); };
      $("#fInf").onsubmit = async (e) => {
        e.preventDefault();
        try { await api(`/api/captaciones/${id}/reporte`, { method: "POST", body: form(e.target) }); toast("Informe enviado al propietario"); cerrar(); }
        catch (err) { toast(err.message, true); }
      };
    };
  }
  if (location.hash.includes("?plan")) setTimeout(() => $("#secPlan")?.scrollIntoView({ behavior: "smooth" }), 300);
  const verificar = async () => {
    const v = $("#codExt").value.trim();
    if (!v) { $("#avisoCod").textContent = ""; return; }
    const r = await api(`/api/codigo-externo/verificar?codigo=${encodeURIComponent(v)}`);
    const otras = r.en_otras.map((x) => `${x.inmobiliaria} (${x.codigo})`);
    const prop = r.propias.filter((x) => x.id !== id).map((x) => x.codigo);
    $("#avisoCod").innerHTML = otras.length || prop.length
      ? `<span style="color:var(--aviso)">${I("alerta", "s")} Ya registrado por: ${h([...otras, ...prop].join(", "))}. Coordina antes de publicarlo.</span>` : "";
  };
  $("#codExt").onchange = async () => {
    try { await api(`/api/captaciones/${id}`, { method: "PATCH", body: { codigo_externo: $("#codExt").value.trim() || null } }); toast("Código externo guardado"); verificar(); }
    catch (err) { toast(err.message, true); }
  };
  if (c.codigo_externo) verificar();
  $("#red").onchange = async (e) => {
    $("#redPct").hidden = !e.target.checked;
    await api(`/api/captaciones/${id}`, { method: "PATCH", body: { compartir_red: e.target.checked, comision_compartida_pct: Number($("#pctRed").value) } });
    toast(e.target.checked ? "Compartido en la red" : "Retirado de la red");
  };
  $("#pctRed").onchange = () => api(`/api/captaciones/${id}`, { method: "PATCH", body: { comision_compartida_pct: Number($("#pctRed").value) } }).then(() => toast("Comisión compartida actualizada"));

  if (c.video_path) blobURL(`/api/captaciones/${id}/poster.jpg?v=${encodeURIComponent(c.actualizado)}`).then((u) => { const v = $("#vid"); if (v) v.poster = u; }).catch(() => {});
  if (enCurso) sondeo = setTimeout(() => location.hash.startsWith(`#/c/${id}`) && vistas.detalle(id), 4000);
};

// Plan de contenido: checklist de 5 piezas con guion, tomas, CTA y subida de video crudo.
async function pintarPlan(c) {
  const caja = $("#piezas"); if (!caja) return;
  let piezas;
  try { piezas = await api(`/api/captaciones/${c.id}/piezas`); }
  catch (err) { caja.innerHTML = `<p class="muted">${h(err.message)}</p>`; return; }
  const ideas = ideasVideo(c);
  const pub = piezas.filter((p) => p.estado === "publicado").length;
  $("#planProg").innerHTML = `<div class="anillo-prog" style="--p:${pub / piezas.length}"><b class="num">${pub}/${piezas.length}</b></div><small>publicados</small>`;
  caja.innerHTML = `<ol class="piezas">${piezas.map((p, i) => {
    const paso = ORDEN_PIEZA.indexOf(p.estado);
    return `<li class="pieza ${p.estado}" data-p="${p.id}">
      <button class="pz-check" data-avanzar="${p.id}" aria-label="Avanzar estado de ${h(p.titulo)}" title="Marcar siguiente paso">${p.estado === "publicado" ? I("check", "s") : `<span>${i + 1}</span>`}</button>
      <div class="pz-cuerpo">
        <div class="pz-cab"><b>${h(p.titulo)}</b><span class="pz-angulo">${h(p.angulo)}</span><span class="pz-dur">${I("reloj", "s")} ${p.duracion_s} s</span></div>
        <p class="pz-gancho">«${h(p.gancho)}»</p>
        <div class="pz-pasos">${ORDEN_PIEZA.map((e, k) => `<button class="${k <= paso ? "hecho" : ""} ${k === paso ? "actual" : ""}" data-estado="${e}" data-pid="${p.id}">${ESTADO_PIEZA[e]}</button>`).join("")}</div>
        <details><summary>Guion, tomas y llamado a la acción</summary>
          <div class="pz-det"><div><h4>Guion</h4><p>${h(p.guion)}</p><h4>Llamado a la acción</h4><p>${h(p.cta)}</p>
            <h4>Dónde publicarlo</h4><p>${(p.redes || []).map((r) => `<span class="chip-red">${h(r)}</span>`).join(" ")}</p></div>
            <div><h4>Tomas a grabar</h4><ul class="lista-check">${(p.tomas || []).map((t) => `<li>${I("check")} ${h(t)}</li>`).join("")}</ul></div></div>
          <div class="acciones"><button class="btn sec" data-copiar-guion="${i}">${I("copiar", "s")} Copiar guion</button>
            <button class="btn sec" data-copiar-copy="${i}">${I("copiar", "s")} Copiar texto para redes</button></div></details>
        <div class="pz-crudo">${(p.videos_crudos || []).map((v) => `<span class="crudo">${I("video", "s")} ${h(v.nombre_escena || "video")}</span>`).join("")}
          <label class="btn sec subir-crudo">${I("subir", "s")} ${p.videos_crudos?.length ? "Añadir otra toma" : "Subir video crudo"}<input type="file" accept="video/mp4,video/quicktime,video/*" multiple hidden data-crudo="${p.id}"></label>
          <div class="progreso" hidden><div></div></div></div>
      </div></li>`;
  }).join("")}</ol>`;
  const recargar = () => pintarPlan(c);
  const fijar = async (pid, estado) => {
    try { await api(`/api/piezas/${pid}`, { method: "PATCH", body: { estado } }); toast(`Pieza: ${ESTADO_PIEZA[estado]}`); recargar(); }
    catch (err) { toast(err.message, true); }
  };
  caja.querySelectorAll("[data-estado]").forEach((b) => (b.onclick = () => fijar(b.dataset.pid, b.dataset.estado)));
  caja.querySelectorAll("[data-avanzar]").forEach((b) => (b.onclick = () => {
    const p = piezas.find((x) => x.id === b.dataset.avanzar);
    fijar(p.id, ORDEN_PIEZA[Math.min(ORDEN_PIEZA.length - 1, ORDEN_PIEZA.indexOf(p.estado) + 1)]);
  }));
  caja.querySelectorAll("[data-copiar-guion]").forEach((b) => (b.onclick = () => {
    const p = piezas[b.dataset.copiarGuion];
    navigator.clipboard.writeText(`${p.titulo}\n\nGancho: ${p.gancho}\n\nGuion: ${p.guion}\n\nTomas:\n- ${(p.tomas || []).join("\n- ")}\n\nCierre: ${p.cta}`).then(() => toast("Guion copiado"));
  }));
  caja.querySelectorAll("[data-copiar-copy]").forEach((b) => (b.onclick = () => {
    const p = piezas[b.dataset.copiarCopy], x = ideas[b.dataset.copiarCopy];
    navigator.clipboard.writeText(`${p.gancho}\n\n${x ? x.copy : p.cta}`).then(() => toast("Texto copiado: pégalo en tu publicación"));
  }));
  caja.querySelectorAll("[data-crudo]").forEach((inp) => (inp.onchange = async () => {
    const files = [...inp.files].filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(f.name));
    if (!files.length) return toast("Elige un archivo de video (MP4 o MOV)", true);
    const barra = inp.closest(".pz-crudo").querySelector(".progreso"); barra.hidden = false;
    const fd = new FormData(); fd.append("tipo", "video_crudo"); fd.append("pieza_id", inp.dataset.crudo);
    files.forEach((f) => fd.append("archivos", f));
    try { await subirConProgreso(`/api/captaciones/${c.id}/media`, fd, barra.firstElementChild); toast("Video crudo recibido: queda listo para edición"); }
    catch (err) { toast(err.message, true); }
    recargar();
  }));
}

vistas.estudio = async () => {
  const [tareas, caps] = await Promise.all([api("/api/tareas"), api("/api/captaciones")]);
  const cols = ["pendiente", "grabado", "en_edicion", "listo"];
  const sinPlan = caps.filter((c) => !["cerrada", "descartada"].includes(c.estado) && !tareas.some((t) => t.captacion_id === c.id));
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Crecimiento</div><h1>Estudio de video</h1>
    <p class="muted">Tu producción de contenido en un tablero: graba, sube el crudo, recibe la edición y publica.</p></div>
    <a class="btn laton" href="#/nueva">${I("mas")} Nueva captación</a></div>
  <div class="estudio-pasos">${[["claqueta", "1. Graba", "Sigue el guion sugerido con tu teléfono, en vertical."], ["subir", "2. Sube el crudo", "Sin editar: nosotros nos encargamos."],
    ["rayo", "3. Edición", "Cortes, subtítulos, música y tu marca."], ["compartir", "4. Publica", "Descárgalo y súbelo a tus redes."]]
    .map(([ic, t, d]) => `<div class="ep">${I(ic)}<b>${t}</b><small>${d}</small></div>`).join("")}</div>
  <div class="kanban">${cols.map((e) => { const items = tareas.filter((t) => t.estado === e); return `<section class="col-k"><div class="col-cab">
    <b>${ESTADO_PIEZA[e]}</b><span class="num">${items.length}</span></div>
    ${items.map((t) => `<a class="tarjeta-k" href="#/c/${t.captacion_id}?plan"><small class="num">${h(t.codigo || "")}</small><b>${h(t.titulo)}</b>
      <span class="sutil">${h(t.captacion)}</span><span class="pz-angulo">${h(t.angulo)}</span></a>`).join("") || `<div class="vacio-k">Nada aquí</div>`}</section>`; }).join("")}</div>
  ${sinPlan.length ? `<section class="card" style="margin-top:18px"><div class="card-tit"><h2>Captaciones sin plan todavía</h2></div>
    <div class="filas">${sinPlan.slice(0, 8).map((c) => `<a class="fila-item" href="#/c/${c.id}?plan"><div class="info"><b>${h(c.titulo)}</b><span class="sutil">${h(ubic(c))}</span></div>
    <span class="btn sec">${I("claqueta", "s")} Crear plan</span></a>`).join("")}</div></section>` : ""}`;
};

vistas.agenda = async (params) => {
  const [visitas, caps] = await Promise.all([api("/api/visitas"), api("/api/captaciones")]);
  const pre = params.get("c");
  const porDia = {};
  for (const v of visitas.filter((v) => v.estado !== "cancelada")) {
    const d = new Date(v.inicio).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
    (porDia[d] ||= []).push(v);
  }
  const manana = new Date(Date.now() + 864e5); manana.setMinutes(0, 0, 0); manana.setHours(10);
  const local = new Date(manana - manana.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Operación</div><h1>Agenda de visitas</h1>
    <p class="muted">${visitas.filter((v) => v.estado !== "cancelada").length} visitas en los próximos 60 días</p></div>
    <button class="btn laton" id="abrirNueva">${I("mas")} Nueva visita</button></div>
  ${yo && !yo.google_conectado ? `<div class="card integra" style="padding:14px 18px"><span class="logo-int">${I("calendario_ok")}</span>
    <div class="info"><b>Conecta Google Calendar</b><div class="sutil">Cada visita aparecerá en tu calendario con recordatorio.</div></div>
    <a class="btn sec" href="#/ajustes">Conectar</a></div>` : ""}
  <section class="card" id="nueva" ${pre ? "" : "hidden"}><div class="card-tit"><h2>Nueva visita</h2></div>
  <form id="f"><div class="campos">
    <div class="todo"><label>Inmueble</label><select name="captacion_id" required>${caps.map((c) => `<option value="${c.id}" ${c.id === pre ? "selected" : ""}>${h(c.titulo)}</option>`).join("")}</select></div>
    <div><label>Cliente</label><input name="cliente_nombre" required minlength="2"></div>
    <div><label>Teléfono del cliente</label><input name="cliente_telefono" type="tel"></div>
    <div><label>Correo (opcional)</label><input name="cliente_email" type="email"></div>
    <div><label>Fecha y hora</label><input name="inicio" type="datetime-local" value="${local}" required></div>
    <div><label>Duración</label><select name="duracion_min"><option value="30">30 minutos</option><option value="45" selected>45 minutos</option><option value="60">1 hora</option><option value="90">1 h 30 min</option></select></div>
    <div><label>Notas</label><input name="notas"></div>
  </div><div class="pie-form"><button type="button" class="btn sec" id="cerrarNueva">Cancelar</button><button class="btn laton">Agendar visita</button></div></form></section>
  ${Object.keys(porDia).length ? Object.entries(porDia).map(([d, vs]) => `<div class="dia">${h(d)}</div>${vs.map((v) => {
    const i = new Date(v.inicio), f = new Date(v.fin);
    const hhmm = (x) => x.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
    return `<div class="card visita"><div class="hora num">${hhmm(i)}<small>hasta ${hhmm(f)}</small></div>
      <div><b>${h(v.cliente_nombre)}</b> ${pill(v.estado, VISITA)}
        <div class="sutil">${h(v.titulo)} · ${h(v.agente_nombre)}
        ${v.google_sync === "ok" ? ` · <span class="sync">${I("check", "s")} Google Calendar</span>` : v.google_sync === "error" ? ` · <span class="sync error">${I("alerta", "s")} Sin sincronizar</span>` : ""}</div></div>
      <div class="ctl">${v.cliente_telefono ? `<a class="btn wa" href="https://wa.me/${h(v.cliente_telefono.replace(/\D/g, ""))}" target="_blank" rel="noopener">${I("chat", "s")} WhatsApp</a>` : ""}
        <select data-v="${v.id}" aria-label="Estado de la visita">${Object.entries(VISITA).map(([k, t]) => `<option value="${k}" ${k === v.estado ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>`;
  }).join("")}`).join("") : `<div class="card vacio">${I("agenda")}<h2>Sin visitas próximas</h2><p>Agenda la primera visita de un cliente.</p></div>`}`;

  $("#abrirNueva").onclick = () => { $("#nueva").hidden = false; $("#nueva").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#cerrarNueva").onclick = () => ($("#nueva").hidden = true);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = form(e.target);
    d.inicio = new Date(d.inicio).toISOString();
    d.duracion_min = parseInt(d.duracion_min, 10);
    try {
      const v = await api("/api/visitas", { method: "POST", body: d });
      toast(v.google_sync === "ok" ? "Visita agendada y añadida a Google Calendar" : "Visita agendada");
      if (v.whatsapp_url && confirm("¿Enviar la confirmación por WhatsApp al cliente?")) window.open(v.whatsapp_url, "_blank");
      vistas.agenda(new URLSearchParams());
    } catch (err) { toast(err.message, true); }
  };
  app.querySelectorAll("[data-v]").forEach((s) => (s.onchange = async () => {
    try { await api(`/api/visitas/${s.dataset.v}`, { method: "PATCH", body: { estado: s.value } }); toast("Visita actualizada"); vistas.agenda(new URLSearchParams()); }
    catch (err) { toast(err.message, true); }
  }));
};

// Ajustes › Contratos de servicio: plantillas de la inmobiliaria (exclusiva / sin exclusiva, %, vigencia, texto).
function seccionContratos(inmo, editable) {
  const lista = contratosDe(inmo), dis = editable ? "" : "disabled";
  const fila = (t, k) => `<details class="plantilla" data-k="${k}"><summary><span class="pl-nom">${h(t.nombre)}</span>
      <span class="pill ${t.exclusiva ? "publicada" : "reservada"}">${t.exclusiva ? "Exclusiva" : "Sin exclusiva"}</span>
      <span class="num pl-pct">${num(t.pct)} %</span><span class="sutil">${t.dias} días</span></summary>
    <div class="campos"><div class="todo"><label>Nombre</label><input data-c="nombre" value="${h(t.nombre)}" ${dis}></div>
      <div><label>Modalidad</label><select data-c="exclusiva" ${dis}><option value="true" ${t.exclusiva ? "selected" : ""}>En exclusiva</option><option value="false" ${t.exclusiva ? "" : "selected"}>Sin exclusiva</option></select></div>
      <div><label>Comisión (%)</label><input data-c="pct" type="number" step="0.5" min="0" max="20" value="${t.pct}" ${dis}></div>
      <div><label>Vigencia (días)</label><input data-c="dias" type="number" step="15" min="15" max="730" value="${t.dias}" ${dis}></div>
      <div class="todo"><label>Texto del contrato</label><textarea data-c="texto" rows="10" ${dis}>${h(t.texto || TEXTO_CONTRATO)}</textarea>
        <div class="ayuda">Variables: {{propietario}} {{inmueble}} {{direccion}} {{precio}} {{porcentaje}} {{dias}} {{modalidad}} {{asesor}} {{inmobiliaria}} {{ciudad}} {{fecha}} {{operacion}}</div></div>
      ${editable ? `<div class="todo"><button type="button" class="btn peligro" data-quitar="${k}">Eliminar plantilla</button></div>` : ""}</div></details>`;
  return `<section class="card" id="secContratos"><div class="card-tit"><div><h2>Contratos de servicio</h2>
    <div class="sutil">El primer paso de cada captación. Tu % pactado alimenta el cálculo de comisión de cada inmueble.</div></div>
    ${editable ? `<button class="btn sec" id="plNueva">${I("mas", "s")} Nueva plantilla</button>` : ""}</div>
    <div id="plLista">${lista.map(fila).join("")}</div>
    <div class="campos" style="margin-top:6px"><div><label>Envío por defecto</label><select id="plEnvio" ${dis}>${Object.entries(ENVIO).map(([k, t]) => `<option value="${k}" ${k === (inmo.contrato_envio || "firma") ? "selected" : ""}>${t}</option>`).join("")}</select>
      <div class="ayuda">Firma digital: el propietario firma desde el móvil, con registro de fecha e IP. Correo: se abre tu correo con el contrato listo.</div></div></div>
    <p class="ayuda">${I("alerta", "s")} Plantillas orientativas. Revísalas con tu abogado; el contrato de arrendamiento lo sigue redactando el abogado.</p>
    ${editable ? `<div class="pie-form"><button class="btn laton" id="plGuardar">Guardar contratos</button></div>` : ""}</section>`;
}
function activarContratos(inmo) {
  if (!$("#plGuardar")) return;
  const lista = contratosDe(inmo).map((t) => ({ ...t }));
  const leer = () => document.querySelectorAll("#plLista .plantilla").forEach((el) => {
    const t = lista[+el.dataset.k]; if (!t) return;
    el.querySelectorAll("[data-c]").forEach((i) => { const k = i.dataset.c; t[k] = k === "exclusiva" ? i.value === "true" : ["pct", "dias"].includes(k) ? Number(i.value) : i.value; });
  });
  const enlazar = () => document.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => { leer(); lista.splice(+b.dataset.quitar, 1); repintar(); }));
  const repintar = () => { const tmp = document.createElement("div"); tmp.innerHTML = seccionContratos({ ...inmo, contratos: lista }, true);
    $("#plLista").replaceWith(tmp.querySelector("#plLista")); enlazar(); };
  enlazar();
  $("#plNueva").onclick = () => { leer(); lista.push({ id: "pl-" + Date.now(), nombre: "Nueva plantilla", exclusiva: true, pct: 5, dias: 180, texto: TEXTO_CONTRATO }); repintar();
    const ult = [...document.querySelectorAll("#plLista .plantilla")].pop(); ult.open = true; ult.scrollIntoView({ block: "center" }); };
  $("#plGuardar").onclick = async () => {
    leer();
    if (!lista.length || lista.some((t) => !t.nombre || !(t.pct >= 0))) return toast("Revisa nombre y % de cada plantilla", true);
    try { await api("/api/inmobiliaria", { method: "PATCH", body: { contratos: lista, contrato_envio: $("#plEnvio").value } }); inmo.contratos = lista; toast("Contratos guardados"); }
    catch (err) { toast(err.message, true); }
  };
}

vistas.ajustes = async (params) => {
  yo = await api("/api/me");
  const inmo = await api("/api/inmobiliaria");
  if (params.get("google") === "ok") toast("Google Calendar conectado");
  if (params.get("google") === "error") toast("No se pudo conectar Google: " + (params.get("msg") || ""), true);
  const usuarios = yo.rol === "owner" ? await api("/api/users") : [];
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Cuenta</div><h1>Ajustes</h1></div></div>
  <div class="form-ancho">
  <section class="card"><div class="integra"><span class="avatar" style="width:52px;height:52px;font-size:1.05rem">${h(iniciales(yo.nombre))}</span>
    <div class="info"><h2>${h(yo.nombre)}</h2><div class="sutil">${h(yo.email)} · ${yo.rol === "owner" ? "Administrador" : "Agente"} · ${h(yo.inmobiliaria)}</div></div>
    <button class="btn sec" id="salir2">${I("salir", "s")} Cerrar sesión</button></div></section>
  ${seccionContratos(inmo, yo.rol === "owner")}
  <section class="card"><div class="card-tit"><h2>Integraciones</h2></div>
    <div class="integra"><span class="logo-int">${I("calendario_ok")}</span>
    <div class="info"><b>Google Calendar</b><div class="sutil">${yo.google_conectado ? "Conectado. Las visitas se crean, actualizan y cancelan en tu calendario." : "Sincroniza automáticamente tus visitas con tu calendario."}</div></div>
    ${yo.google_conectado ? `<span class="pill publicada">Conectado</span><button class="btn sec" id="gOff">Desconectar</button>` : `<button class="btn" id="gOn">Conectar</button>`}</div></section>
  ${yo.rol === "owner" ? `<section class="card"><div class="card-tit"><h2>Comisiones, códigos y planes</h2></div><form id="fc"><div class="campos">
    <div><label>Comisión de venta (%)</label><input name="comision_venta_pct" type="number" step="0.5" min="0" max="100" value="${Number(inmo.comision_venta_pct)}"></div>
    <div><label>Comisión de alquiler (meses)</label><input name="comision_alquiler_meses" type="number" step="0.5" min="0" value="${Number(inmo.comision_alquiler_meses)}"></div>
    <div><label>Parte del asesor (%)</label><input name="reparto_asesor_pct" type="number" step="5" min="0" max="100" value="${Number(inmo.reparto_asesor_pct)}"></div>
    <div><label>Prefijo de códigos</label><input name="prefijo" maxlength="3" pattern="[A-Z]{3}" value="${h(inmo.prefijo || "")}" style="text-transform:uppercase"></div>
    <div class="dos"><label>Email marketing (complemento)</label><select name="plan_email"><option value="true" ${inmo.plan_email ? "selected" : ""}>Activo</option>
      <option value="false" ${inmo.plan_email ? "" : "selected"}>Inactivo</option></select></div>
    </div><div class="ayuda">El prefijo solo afecta a los inmuebles nuevos. Ej.: ${h(inmo.prefijo || "ABC")}-${String(new Date().getFullYear()).slice(2)}-00001</div>
    <div class="pie-form"><button class="btn laton">Guardar</button></div></form></section>
  <section class="card"><div class="card-tit"><h2>Equipo</h2><button class="btn sec" id="abrirAgente">${I("mas", "s")} Añadir agente</button></div>
    <table class="tabla"><thead><tr><th>Nombre</th><th class="solo-pc">Correo</th><th>Rol</th></tr></thead><tbody>
    ${usuarios.map((u) => `<tr><td><b>${h(u.nombre)}</b></td><td class="solo-pc">${h(u.email)}</td><td>${u.rol === "owner" ? "Administrador" : "Agente"}</td></tr>`).join("")}</tbody></table>
    <form id="fu" hidden style="margin-top:16px;border-top:1px solid var(--piedra-2);padding-top:6px"><div class="campos">
    <div><label>Nombre</label><input name="nombre" required></div><div><label>Teléfono</label><input name="telefono" type="tel"></div>
    <div><label>Correo</label><input name="email" type="email" required></div><div><label>Contraseña inicial</label><input name="password" type="password" minlength="8" required></div>
    </div><div class="pie-form"><button class="btn laton">Crear agente</button></div></form></section>` : ""}
  </div>`;
  activarContratos(inmo);
  if (params.get("sec") === "contratos") $("#secContratos")?.scrollIntoView({ block: "start" });
  $("#salir2").onclick = salir;
  $("#gOn") && ($("#gOn").onclick = async () => {
    try { location.href = (await api("/api/google/connect")).url; } catch (err) { toast(err.message, true); }
  });
  $("#gOff") && ($("#gOff").onclick = async () => { await api("/api/google", { method: "DELETE" }); vistas.ajustes(new URLSearchParams()); });
  $("#fc") && ($("#fc").onsubmit = async (e) => {
    e.preventDefault();
    const d = form(e.target);
    for (const k of ["comision_venta_pct", "comision_alquiler_meses", "reparto_asesor_pct"]) d[k] = Number(d[k]);
    d.plan_email = d.plan_email === "true"; if (d.prefijo) d.prefijo = d.prefijo.toUpperCase();
    try { await api("/api/inmobiliaria", { method: "PATCH", body: d }); toast("Configuración guardada"); }
    catch (err) { toast(err.message, true); }
  });
  $("#abrirAgente") && ($("#abrirAgente").onclick = () => ($("#fu").hidden = !$("#fu").hidden));
  $("#fu") && ($("#fu").onsubmit = async (e) => {
    e.preventDefault();
    try { await api("/api/users", { method: "POST", body: form(e.target) }); toast("Agente creado"); vistas.ajustes(new URLSearchParams()); }
    catch (err) { toast(err.message, true); }
  });
};

// ---------- Contactos ----------
const ORIGEN = { manual: "Manual", landing: "Landing", visita: "Visita", oferta: "Oferta", importado: "Importado" };
vistas.contactos = async () => {
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Ventas</div><h1>Contactos</h1><p class="muted" id="conteo">&nbsp;</p></div>
    <div class="acciones"><a class="btn sec" href="#/email">${I("sobre", "s")} Enviar campaña</a><button class="btn laton" id="nuevo">${I("mas")} Nuevo contacto</button></div></div>
  <section class="card" id="fNuevo" hidden><div class="card-tit"><h2>Nuevo contacto</h2></div><form id="f"><div class="campos">
    <div><label>Nombre</label><input name="nombre" required></div><div><label>Correo</label><input name="email" type="email"></div>
    <div><label>Teléfono</label><input name="telefono" type="tel"></div>
    <div class="dos"><label>¿Qué busca?</label><input name="interes" placeholder="Ej.: apartamento 2 hab. en Altamira hasta 120 mil"></div>
    <div><label>Etiquetas (separadas por coma)</label><input name="etiquetas" placeholder="compradores, inversores"></div>
  </div><div class="pie-form"><button type="button" class="btn sec" id="cancelar">Cancelar</button><button class="btn laton">Guardar</button></div></form></section>
  <div class="barra-herr"><div class="buscar">${I("buscar")}<input id="q" type="search" placeholder="Buscar por nombre, correo, teléfono o interés"></div></div>
  <section class="card" style="padding:6px 20px"><div class="tabla-scroll"><table class="tabla"><thead><tr><th>Contacto</th><th>Origen</th>
    <th class="solo-pc">Interés / inmueble</th><th class="solo-pc">Ofertas</th><th></th></tr></thead><tbody id="filas"></tbody></table></div></section>`;
  const pintar = async () => {
    const q = $("#q").value.trim();
    const lista = await api(`/api/contactos${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    $("#conteo").textContent = `${lista.length} ${lista.length === 1 ? "contacto" : "contactos"} en tu base de datos`;
    $("#filas").innerHTML = lista.length ? lista.map((c) => `<tr><td><b>${h(c.nombre)}</b><div class="sutil">${h(c.email || "")}${c.email && c.telefono ? " · " : ""}${h(c.telefono || "")}
        ${c.acepta_email ? "" : ` · <span style="color:var(--error)">dado de baja</span>`}</div>
        ${(c.etiquetas || []).map((e) => `<span class="pill" style="margin-top:4px">${h(e)}</span>`).join(" ")}</td>
      <td><span class="pill ${c.origen === "oferta" ? "publicada" : c.origen === "landing" ? "reservada" : ""}">${ORIGEN[c.origen]}</span></td>
      <td class="solo-pc"><div>${h(c.interes || "")}</div><div class="sutil">${h(c.captacion_titulo || "")}</div></td>
      <td class="solo-pc num">${c.n_ofertas || ""}</td>
      <td style="text-align:right;white-space:nowrap">${c.telefono ? `<a class="btn wa icono" title="WhatsApp" href="https://wa.me/${h(c.telefono.replace(/\D/g, ""))}" target="_blank" rel="noopener">${I("chat", "s")}</a>` : ""}
        <button class="btn sec icono" title="Eliminar" data-del="${c.id}">${I("x", "s")}</button></td></tr>`).join("")
      : `<tr><td colspan="5"><div class="vacio">${I("equipo")}<h2>Tu base de datos empieza aquí</h2><p>Los interesados de tus landings, visitas y ofertas se guardan solos.</p></div></td></tr>`;
    app.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!confirm("¿Eliminar este contacto?")) return;
      await api(`/api/contactos/${b.dataset.del}`, { method: "DELETE" }); pintar();
    }));
  };
  $("#nuevo").onclick = () => ($("#fNuevo").hidden = false);
  $("#cancelar").onclick = () => ($("#fNuevo").hidden = true);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = form(e.target);
    d.etiquetas = (d.etiquetas || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    try { await api("/api/contactos", { method: "POST", body: d }); toast("Contacto guardado"); e.target.reset(); $("#fNuevo").hidden = true; pintar(); }
    catch (err) { toast(err.message, true); }
  };
  let t; $("#q").oninput = () => { clearTimeout(t); t = setTimeout(pintar, 300); };
  await pintar();
};

// ---------- Ofertas (aprobación del máster) ----------
const OFERTA = { recibida: "Por revisar", aprobada: "Aprobada", rechazada: "Rechazada", contraoferta: "Contraoferta" };
vistas.ofertas = async () => {
  const lista = await api("/api/ofertas");
  const esMaster = yo.rol === "owner";
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Ventas</div><h1>Ofertas</h1>
    <p class="muted">${esMaster ? "Revisa y aprueba las ofertas antes de presentarlas al propietario." : "Las ofertas de tus inmuebles pasan por la aprobación de gerencia."}</p></div></div>
  ${lista.length ? lista.map((o) => {
    const dif = o.precio_pedido ? ((Number(o.monto) - Number(o.precio_pedido)) / Number(o.precio_pedido)) * 100 : null;
    return `<section class="card oferta-card"><div class="oferta-top"><div><div style="margin-bottom:8px"><span class="pill ${o.estado === "recibida" ? "en_proceso" : o.estado === "aprobada" ? "publicada" : o.estado === "rechazada" ? "descartada" : "reservada"}">${OFERTA[o.estado]}</span>
      <span class="sutil num" style="margin-left:6px">${h(o.codigo)}</span></div><h2>${h(o.titulo)}</h2>
      <div class="sutil">${h(o.cliente || "Cliente")} · ${h(o.cliente_email || "")} ${h(o.cliente_telefono || "")} · ${new Date(o.creado).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}</div></div>
      <div class="oferta-monto"><div class="precio-grande num">${h(dinero(o.monto, o.moneda))}</div>
      ${dif !== null ? `<div class="sutil">${dif >= 0 ? "+" : ""}${dif.toFixed(1)}% vs. precio pedido (${h(dinero(o.precio_pedido, o.moneda))})</div>` : ""}</div></div>
      <div class="ficha-datos" style="margin-top:14px"><div><small>Forma de pago</small><b>${h({ contado: "Contado", credito: "Crédito", mixto: "Mixto" }[o.forma_pago])}</b></div>
        <div><small>Condiciones</small><b>${h(o.condiciones || "—")}</b></div></div>
      ${o.comentario ? `<p class="muted" style="margin:12px 0 0"><b>Gerencia:</b> ${h(o.comentario)} ${o.revisor ? `· ${h(o.revisor)}` : ""}</p>` : ""}
      ${esMaster && o.estado === "recibida" ? `<div class="acciones" style="margin-top:16px">
        <button class="btn laton" data-rev="aprobada" data-id="${o.id}">${I("check", "s")} Aprobar y presentar</button>
        <button class="btn sec" data-rev="contraoferta" data-id="${o.id}">Pedir contraoferta</button>
        <button class="btn peligro" data-rev="rechazada" data-id="${o.id}">Rechazar</button></div>` : ""}
      ${o.cliente_telefono ? `<a class="btn wa" style="margin-top:12px" href="https://wa.me/${h(o.cliente_telefono.replace(/\D/g, ""))}" target="_blank" rel="noopener">${I("chat", "s")} Escribir al cliente</a>` : ""}</section>`;
  }).join("") : `<div class="card vacio">${I("oferta")}<h2>Aún no hay ofertas</h2><p>Comparte la landing de tus inmuebles: los clientes pueden ofertar desde ahí o desde tus correos.</p></div>`}`;
  app.querySelectorAll("[data-rev]").forEach((b) => (b.onclick = async () => {
    const comentario = prompt(b.dataset.rev === "aprobada" ? "Comentario para el asesor (opcional):" : "Motivo o indicación para el asesor:") ?? null;
    if (comentario === null) return;
    try { await api(`/api/ofertas/${b.dataset.id}`, { method: "PATCH", body: { estado: b.dataset.rev, comentario: comentario || null } }); toast("Oferta actualizada"); vistas.ofertas(); }
    catch (err) { toast(err.message, true); }
  }));
};

// ---------- Email marketing ----------
vistas.email = async (params) => {
  const [inmo, plantillas, caps, contactos, envios] = await Promise.all([api("/api/inmobiliaria"), api("/api/email/plantillas"),
    api("/api/captaciones"), api("/api/contactos"), api("/api/email/envios")]);
  const etiquetas = [...new Set(contactos.flatMap((c) => c.etiquetas || []))];
  const conEmail = contactos.filter((c) => c.email && c.acepta_email).length;
  const pre = params.get("c");
  const ESTADO_E = { pendiente: "Programado", enviando: "Enviando", enviado: "Enviado", error: "Error", cancelado: "Cancelado" };
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Crecimiento</div><h1>Email marketing</h1>
    <p class="muted">Correos ya redactados para cada momento de la venta. Tú solo eliges, ajustas y envías.</p></div></div>
  ${inmo.plan_email ? "" : `<section class="card upsell"><div><span class="eyebrow">Complemento · Email marketing</span><h2>Haz seguimiento automático a cada cliente</h2>
    <ul class="lista-check"><li>${I("check")} Plantillas redactadas para captar, presentar inmuebles y reactivar indecisos</li>
    <li>${I("check")} Recordatorio 24 h antes de cada visita y seguimiento automático después</li>
    <li>${I("check")} El cliente envía su oferta desde el correo; llega a ti y a gerencia para aprobar</li>
    <li>${I("check")} Base de datos propia, baja con un clic y envíos desde tu nombre</li></ul></div>
    ${yo.rol === "owner" ? `<button class="btn laton" id="activar">${I("rayo", "s")} Activar plan</button>` : `<p class="muted">Pide al administrador que active el plan.</p>`}</section>`}
  <div class="det"><div>
  <section class="card"><div class="card-tit"><h2>Nueva campaña</h2><span class="sutil">${conEmail} contactos pueden recibir correos</span></div>
    <div class="campos">
      <div class="todo"><label>¿Qué quieres lograr?</label><select id="pl">${plantillas.map((p) => `<option value="${p.id}">${h(p.nombre)} — ${h(p.uso)}</option>`).join("")}</select></div>
      <div class="dos"><label>Inmueble</label><select id="cap"><option value="">— Sin inmueble —</option>${caps.map((c) => `<option value="${c.id}" ${c.id === pre ? "selected" : ""}>${h(c.codigo)} · ${h(c.titulo)}</option>`).join("")}</select></div>
      <div><label>Destinatarios</label><select id="aud"><option value="">Todos (${conEmail})</option>${etiquetas.map((e) => `<option value="${h(e)}">Etiqueta: ${h(e)}</option>`).join("")}</select></div>
    </div>
    <button class="btn sec" id="borrador" style="margin-top:16px">${I("editar", "s")} Preparar borrador</button>
    <div id="editor" hidden><label>Asunto</label><input id="asunto"><label>Mensaje <span class="sutil">· {nombre} se reemplaza por el nombre de cada contacto</span></label>
      <textarea id="cuerpo" style="min-height:280px"></textarea>
      <div class="pie-form"><button class="btn laton" id="enviar">${I("sobre", "s")} Enviar campaña</button></div></div></section>
  </div><aside>
    <section class="card"><h3 style="margin-bottom:10px">Automatizaciones activas</h3>
      <div class="dato-priv">${I("reloj", "s")} Recordatorio 24 h antes de cada visita</div>
      <div class="dato-priv">${I("check", "s")} Seguimiento con enlace de oferta tras la visita</div>
      <div class="dato-priv">${I("oferta", "s")} Aviso inmediato de nuevas ofertas e interesados</div>
      <p class="ayuda">${inmo.plan_email ? "Funcionan solas con cada visita que agendas." : "Se activan con el plan."}</p></section>
  </aside></div>
  <section class="card" style="padding:6px 20px"><div class="card-tit" style="margin:14px 0 4px"><h2>Envíos recientes</h2></div><div class="tabla-scroll"><table class="tabla"><thead><tr>
    <th>Destinatario</th><th class="solo-pc">Asunto</th><th>Estado</th><th class="solo-pc">Fecha</th><th></th></tr></thead><tbody>
    ${envios.length ? envios.slice(0, 50).map((e) => `<tr><td><b>${h(e.contacto || e.destinatario)}</b><div class="sutil">${h(e.destinatario)}</div></td>
      <td class="solo-pc">${h(e.asunto)}</td><td><span class="pill ${e.estado === "enviado" ? "publicada" : e.estado === "error" ? "descartada" : e.estado === "pendiente" ? "en_proceso" : ""}">${ESTADO_E[e.estado]}</span></td>
      <td class="solo-pc sutil">${new Date(e.enviado || e.programado).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</td>
      <td>${e.estado === "pendiente" ? `<button class="btn sec icono" title="Cancelar" data-can="${e.id}">${I("x", "s")}</button>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="5" class="sutil" style="padding:18px 10px">Todavía no hay envíos.</td></tr>`}</tbody></table></div></section>`;
  $("#activar") && ($("#activar").onclick = async () => { await api("/api/inmobiliaria", { method: "PATCH", body: { plan_email: true } }); toast("Plan activado"); vistas.email(params); });
  $("#borrador").onclick = async () => {
    try {
      const r = await api("/api/email/vista-previa", { method: "POST", body: { plantilla: $("#pl").value, captacion_id: $("#cap").value || null } });
      $("#asunto").value = r.asunto; $("#cuerpo").value = r.cuerpo; $("#editor").hidden = false;
    } catch (err) { toast(err.message, true); }
  };
  $("#enviar").onclick = async () => {
    if (!confirm("¿Enviar esta campaña ahora?")) return;
    try {
      const r = await api("/api/email/enviar", { method: "POST", body: { plantilla: $("#pl").value, captacion_id: $("#cap").value || null,
        etiqueta: $("#aud").value || null, asunto: $("#asunto").value, cuerpo: $("#cuerpo").value } });
      toast(`Campaña en camino a ${r.destinatarios} contactos`); vistas.email(new URLSearchParams());
    } catch (err) { toast(err.message, true); }
  };
  app.querySelectorAll("[data-can]").forEach((b) => (b.onclick = async () => { await api(`/api/email/envios/${b.dataset.can}`, { method: "DELETE" }); vistas.email(params); }));
};

// ---------- Mi cartera (motivación) ----------
vistas.cartera = async () => {
  const [caps, inmo] = await Promise.all([api("/api/captaciones"), api("/api/inmobiliaria")]);
  const mias = yo.rol === "owner" ? caps : caps.filter((c) => c.agente_id === yo.id);
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Crecimiento</div><h1>Mi cartera</h1>
    <p class="muted">Lo que puedes ganar si liquidas tu cartera activa. Ajusta los porcentajes y mira tu meta.</p></div></div>
  <div class="det"><div>
    <section class="card"><div class="kpis" style="margin:0" id="res"></div></section>
    <section class="card" style="padding:6px 20px"><div class="tabla-scroll"><table class="tabla"><thead><tr><th>Inmueble</th><th>Precio</th><th>Comisión</th><th>Tu parte</th></tr></thead>
      <tbody id="filas"></tbody></table></div></section></div>
  <aside><section class="card"><h3 style="margin-bottom:6px">Escenario</h3>
    <label>Comisión de venta</label><div class="segmento" id="pcts">${[3, 4, 5, 6].map((p) => `<button data-p="${p}">${p}%</button>`).join("")}</div>
    <input id="pct" type="number" min="0" max="20" step="0.5" value="${Number(inmo.comision_venta_pct)}" style="margin-top:8px">
    <label>Comisión de alquiler (meses de canon)</label><input id="meses" type="number" min="0" max="6" step="0.5" value="${Number(inmo.comision_alquiler_meses)}">
    <label>Tu parte como asesor (%)</label><input id="rep" type="range" min="0" max="100" step="5" value="${Number(inmo.reparto_asesor_pct)}"><div class="sutil" id="repV"></div>
    <label>¿Cuánto de tu cartera cierras?</label><div class="segmento" id="avs">${[25, 50, 75, 100].map((p) => `<button data-a="${p}">${p}%</button>`).join("")}</div>
  </section></aside></div>`;
  let avance = 100;
  const pintar = () => {
    const pct = Number($("#pct").value), meses = Number($("#meses").value), rep = Number($("#rep").value);
    const r = comisionCartera(mias, inmo, pct, meses, rep, avance / 100);
    $("#repV").textContent = `${rep}% para ti · ${100 - rep}% para la inmobiliaria`;
    document.querySelectorAll("#pcts button").forEach((b) => b.classList.toggle("activo", Number(b.dataset.p) === pct));
    document.querySelectorAll("#avs button").forEach((b) => b.classList.toggle("activo", Number(b.dataset.a) === avance));
    const ventas = r.filas.filter((f) => f.c.operacion === "venta");
    const volumen = ventas.reduce((a, f) => a + Number(f.c.precio), 0) * (avance / 100);
    $("#res").innerHTML = `<div class="kpi" style="grid-column:span 2;background:var(--tinta);color:#fff;border-color:var(--tinta)"><div class="et" style="color:#C9D1DB">${I("dinero")} Tu ganancia si cierras el ${avance}%</div>
      <div class="v num" style="font-size:2.6rem;color:#fff">${h(dinero(r.asesor))}</div><div class="d" style="color:#AEB9C7">Comisión total de la operación: ${h(dinero(r.total))}</div></div>
      <div class="kpi"><div class="et">${I("edificio")} Inmuebles activos</div><div class="v num">${r.filas.length}</div><div class="d">${ventas.length} en venta</div></div>
      <div class="kpi"><div class="et">${I("rayo")} Volumen en venta</div><div class="v num" style="font-size:1.5rem">${h(dinero(volumen))}</div><div class="d">Precio total de lo que cierras</div></div>`;
    $("#filas").innerHTML = r.filas.length ? r.filas.map((f) => `<tr><td><a href="#/c/${f.c.id}"><b>${h(f.c.titulo)}</b></a><div class="sutil">${h(f.c.codigo)} · ${f.c.operacion === "venta" ? "Venta" : "Alquiler"}</div></td>
      <td class="num">${h(precio(f.c))}</td><td class="num">${h(dinero(f.com))}</td><td class="num"><b>${h(dinero((f.com * rep) / 100))}</b></td></tr>`).join("")
      : `<tr><td colspan="4" class="sutil" style="padding:18px 10px">Registra captaciones con precio para ver tu potencial.</td></tr>`;
  };
  $("#pcts").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("#pct").value = b.dataset.p; pintar(); } };
  $("#avs").onclick = (e) => { const b = e.target.closest("button"); if (b) { avance = Number(b.dataset.a); pintar(); } };
  ["#pct", "#meses", "#rep"].forEach((sel) => ($(sel).oninput = pintar));
  pintar();
};

// ---------- Consejos ----------
vistas.consejos = () => {
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Crecimiento</div><h1>Consejos y guiones</h1>
    <p class="muted">Qué decir para captar, cómo responder al cliente indeciso, cómo cerrar y qué grabar para redes.</p></div></div>
  <div class="segmento" id="cats" style="margin-bottom:18px">${CONSEJOS.map((c, i) => `<button data-i="${i}" class="${i ? "" : "activo"}">${h(c.cat)}</button>`).join("")}</div>
  <div id="lista"></div>`;
  const pintar = (i) => {
    document.querySelectorAll("#cats button").forEach((b) => b.classList.toggle("activo", Number(b.dataset.i) === i));
    $("#lista").innerHTML = CONSEJOS[i].items.map((x, k) => `<details class="card idea" ${k ? "" : "open"}><summary>${I(CONSEJOS[i].icono, "s")} ${h(x.t)}</summary>
      <p class="guion">${h(x.g)}</p><p class="sutil">${I("rayo", "s")} ${h(x.n)}</p>
      <button class="btn sec" data-c="${k}">${I("copiar", "s")} Copiar guion</button></details>`).join("");
    app.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => navigator.clipboard.writeText(CONSEJOS[i].items[b.dataset.c].g).then(() => toast("Guion copiado"))));
  };
  $("#cats").onclick = (e) => { const b = e.target.closest("button"); if (b) pintar(Number(b.dataset.i)); };
  pintar(0);
};

// ---------- Red de códigos ----------
vistas.red = () => {
  app.innerHTML = `<div class="cabecera"><div><div class="eyebrow">Red colaborativa</div><h1>Red de códigos</h1>
    <p class="muted">Busca cualquier inmueble compartido por otra inmobiliaria con su código de la plataforma o su código externo (Flex, MLS).</p></div></div>
  <form id="f" class="barra-herr"><div class="buscar">${I("buscar")}<input id="cod" placeholder="Ej.: ABR-26-00042 o Flex 23-3879" required></div>
    <button class="btn">Buscar</button></form><div id="res"></div>
  <section class="card"><h3 style="margin-bottom:8px">Cómo funciona</h3>
    <div class="dato-priv">${I("check", "s")} Cada inmueble recibe un código único: PREFIJO-AÑO-NÚMERO. Nunca se repite entre inmobiliarias.</div>
    <div class="dato-priv">${I("check", "s")} Puedes registrar el código externo (por ejemplo, Flex) y te avisamos si otra inmobiliaria ya lo tiene.</div>
    <div class="dato-priv">${I("check", "s")} Solo se muestran los inmuebles que su dueño decidió compartir, con la comisión que ofrece. Nunca los datos del propietario.</div></section>`;
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api(`/api/red/${encodeURIComponent($("#cod").value.trim())}`);
      $("#res").innerHTML = r.length ? r.map((x) => `<section class="card"><div class="oferta-top"><div><div style="margin-bottom:6px"><span class="pill reservada">${h(x.codigo)}</span>
        ${x.codigo_externo ? `<span class="sutil" style="margin-left:6px">${h(x.codigo_externo)}</span>` : ""} ${x.propia ? `<span class="pill">Tuyo</span>` : ""}</div>
        <h2>${h(x.titulo)}</h2><div class="sutil">${h([x.zona, x.ciudad].filter(Boolean).join(", "))} · ${h(TIPOS[x.tipo])} en ${x.operacion}</div></div>
        <div class="oferta-monto"><div class="precio-grande num">${h(dinero(x.precio, x.moneda))}</div>
        ${x.comision_compartida_pct != null ? `<div class="sutil">Comisión compartida: <b>${Number(x.comision_compartida_pct)}%</b></div>` : ""}</div></div>
        <div class="dato-priv" style="margin-top:10px">${I("edificio", "s")} ${h(x.inmobiliaria)} · ${h(x.agente || "")}</div>
        <div class="acciones" style="margin-top:12px">${x.slug_publico ? `<a class="btn sec" href="/inmobiliaria/demo/" target="_blank" rel="noopener">${I("externo", "s")} Ver landing</a>` : ""}
        ${x.agente_telefono && !x.propia ? `<a class="btn wa" href="https://wa.me/${h(x.agente_telefono.replace(/\D/g, ""))}?text=${encodeURIComponent(`Hola, tengo un cliente para el inmueble ${x.codigo}. ¿Compartimos?`)}" target="_blank" rel="noopener">${I("chat", "s")} Escribir al asesor</a>` : ""}</div></section>`).join("")
        : `<div class="card vacio">${I("red")}<h2>Sin resultados</h2><p>No hay inmuebles compartidos con ese código.</p></div>`;
    } catch (err) { toast(err.message, true); }
  };
};

// ---------- Más (móvil) ----------
vistas.mas = () => {
  app.innerHTML = `<div class="cabecera"><div><h1>Más herramientas</h1></div></div><div class="filas card">${NAV_GRUPOS.flatMap(([, it]) => it)
    .filter(([i]) => !["panel", "edificio", "equipo", "agenda"].includes(i))
    .map(([i, href, t]) => `<a class="fila-item" href="${href}"><span class="logo-int" style="width:40px;height:40px">${I(i)}</span><div class="info"><b>${t}</b></div></a>`).join("")}</div>`;
};

// ---------- router ----------
async function entrar(t) { token = t; localStorage.setItem("token", t); yo = null; location.hash = "#/"; }

async function router() {
  const [ruta, qs] = location.hash.slice(1).split("?");
  const params = new URLSearchParams(qs || "");
  const partes = (ruta || "/").split("/").filter(Boolean);
  if (partes[0] === "login") partes[0] = "acceso";
  const publica = ["acceso", "registro"].includes(partes[0]);
  if (!token && !publica) { location.hash = "#/acceso"; return; }
  if (token && publica) { location.hash = "#/"; return; }
  app.style.padding = ""; app.style.maxWidth = "";
  if (token && !yo) { try { yo = await api("/api/me"); } catch { return; } }
  const SEC = { c: "edificio", nueva: "edificio", captaciones: "edificio", agenda: "agenda", ajustes: "ajustes", contactos: "equipo",
    ofertas: "oferta", estudio: "claqueta", email: "sobre", cartera: "dinero", consejos: "libro", red: "red", mas: "mas_menu" };
  const seccion = !partes.length ? "panel" : SEC[partes[0]] || "";
  pintarMarco(seccion);
  document.title = `${MARCA.nombre}`;
  window.scrollTo(0, 0);
  try {
    if (!partes.length) await vistas.panel();
    else if (partes[0] === "c" && partes[2] === "editar") await vistas.editar(partes[1]);
    else if (partes[0] === "c") await vistas.detalle(partes[1]);
    else if (vistas[partes[0]]) await vistas[partes[0]](params);
    else app.innerHTML = `<div class="card vacio"><h2>Página no encontrada</h2><p><a href="#/">Volver al panel</a></p></div>`;
  } catch (err) { app.innerHTML = `<div class="card vacio">${I("alerta")}<h2>No se pudo cargar</h2><p>${h(err.message)}</p></div>`; }
}

window.addEventListener("hashchange", router);
router();

