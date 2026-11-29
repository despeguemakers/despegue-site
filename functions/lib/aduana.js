/* Despegue Aduana · servidor del MVP.
   Cómo se rastrea un BL (en orden; si una fuente falla se pasa a la siguiente):
   1. API directa de la naviera con estándar DCSA Track & Trace (Maersk, CMA CGM, Hapag-Lloyd) si hay clave.
   2. Terminal49 (agregador; clave de desarrollador gratuita hasta 100 contenedores) para el resto.
   3. Modo manual: el agente registra los hitos y la ETA. La app funciona igual, sin depender de nadie.
   Posición del buque: AIS en vivo (aisstream.io, solo desde el servidor) cuando hay señal;
   si no, posición estimada entre el último zarpe real y la llegada prevista (se indica siempre como «estimada»).
   Las claves viven en Secret Manager y nunca llegan al navegador. */
import { HttpsError } from 'firebase-functions/v2/https';
import { db, FieldValue, logger, secreto, token, bucket } from './comun.js';
import { NAVIERAS, ARRENDADORAS, PUERTOS, plantillaRequisitos, PAGOS_BASE } from './aduana-datos.js';
import { readFileSync } from 'node:fs';

/* Rutas por agua entre puertos del Caribe y el golfo (herramientas/aduana/rutas.py). Sin ellas, círculo máximo. */
let RUTAS = null;
export function rutaEntre(a, b) {
  if (!a || !b) return null;
  RUTAS ??= (() => { try { return JSON.parse(readFileSync(new URL('./aduana-rutas.json', import.meta.url), 'utf8')); } catch { return {}; } })();
  const r = RUTAS[`${a}|${b}`] || RUTAS[`${b}|${a}`]?.slice().reverse();
  return r ? r.map(([lng, lat]) => ({ lng, lat })) : null;
}

const HORA = 36e5, DIA = 24 * HORA;
const LIMITE_PRUEBA = 10;           // embarques activos durante la prueba
const URL_PORTAL = 'https://despegue.io/aduana/s/?t=';

/* ---------- Identificadores ---------- */
export const limpiar = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const VAL = Object.fromEntries('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c, i) => [c, [10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38][i]]));
/** Dígito de control ISO 6346 del contenedor (4 letras + 6 números + 1 dígito). */
export function contenedorValido(c) {
  c = limpiar(c);
  if (!/^[A-Z]{3}[UJZ]\d{7}$/.test(c)) return false;
  let t = 0; for (let i = 0; i < 10; i++) t += (VAL[c[i]] ?? +c[i]) * 2 ** i;
  return (t % 11) % 10 === +c[10];
}
/** Naviera a partir del BL o del contenedor (prefijo SCAC o código de dueño BIC). */
export function detectarNaviera(bl, contenedor) {
  const prefijos = [limpiar(bl).slice(0, 4), limpiar(contenedor).slice(0, 4)];
  for (const p of prefijos) for (const [clave, n] of Object.entries(NAVIERAS)) if (n.prefijos.includes(p)) return { clave, nombre: n.nombre, por: p };
  if (/^\d{9,10}$/.test(limpiar(bl))) return { clave: 'maersk', nombre: 'Maersk', por: 'formato del BL', dudosa: true };
  if (ARRENDADORAS.includes(prefijos[1])) return { clave: null, nombre: null, por: 'arrendadora' };
  return { clave: null, nombre: null, por: null };
}

/* ---------- Geografía ---------- */
const rad = g => g * Math.PI / 180, grados = r => r * 180 / Math.PI;
export function puerto(locode) { const p = PUERTOS[limpiar(locode)]; return p ? { locode: limpiar(locode), lng: p[0], lat: p[1], nombre: p[2] } : null; }
/** Punto intermedio sobre el círculo máximo (f entre 0 y 1). */
export function intermedio(a, b, f) {
  const [φ1, λ1, φ2, λ2] = [rad(a.lat), rad(a.lng), rad(b.lat), rad(b.lng)];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d < 1e-9) return { lat: a.lat, lng: a.lng };
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return { lat: +grados(Math.atan2(z, Math.hypot(x, y))).toFixed(4), lng: +grados(Math.atan2(y, x)).toFixed(4) };
}
const km = (a, b) => 6371 * 2 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2));

/* ---------- Modelo interno de eventos ----------
   { t, tipo: carga|zarpe|llegada|descarga|salida|devolucion|entrada|documento|otro, clase: real|estimado|plan,
     lugar: {locode, nombre, lat, lng}|null, buque: {nombre, imo}|null, cont, fuente } */
const NOMBRE_TIPO = { carga: 'Cargado en el buque', zarpe: 'Zarpe', llegada: 'Llegada', descarga: 'Descargado del buque', salida: 'Retirado del puerto',
  devolucion: 'Contenedor vacío devuelto', entrada: 'Entró a la terminal', documento: 'Documento emitido', otro: 'Evento' };
export const textoEvento = e => `${NOMBRE_TIPO[e.tipo] || 'Evento'}${e.lugar?.nombre ? ` · ${e.lugar.nombre}` : ''}`;
function lugarDe(locode, nombre) {
  const p = puerto(locode);
  return p || (locode || nombre ? { locode: limpiar(locode) || null, nombre: nombre || locode || null, lat: null, lng: null } : null);
}
const ms = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : null; };

/* DCSA Track & Trace 2.x → modelo interno. */
export function desdeDcsa(lista, fuente) {
  const out = [];
  for (const ev of Array.isArray(lista) ? lista : (lista?.events || [])) {
    const t = ms(ev.eventDateTime); if (!t) continue;
    const clase = { ACT: 'real', EST: 'estimado', PLN: 'plan' }[ev.eventClassifierCode] || 'real';
    const tc = ev.transportCall || {};
    const loc = ev.eventLocation || tc.location || {};
    const lugar = lugarDe(loc.UNLocationCode || tc.UNLocationCode, loc.locationName || loc.facilityName);
    const v = tc.vessel || {};
    const buque = v.vesselIMONumber || v.vesselName ? { nombre: v.vesselName || null, imo: v.vesselIMONumber ? String(v.vesselIMONumber) : null } : null;
    let tipo = 'otro';
    if (ev.eventType === 'TRANSPORT') tipo = { DEPA: 'zarpe', ARRI: 'llegada' }[ev.transportEventTypeCode] || 'otro';
    else if (ev.eventType === 'EQUIPMENT') tipo = { LOAD: 'carga', DISC: 'descarga', GTIN: ev.emptyIndicatorCode === 'EMPTY' ? 'devolucion' : 'entrada', GTOT: 'salida' }[ev.equipmentEventTypeCode] || 'otro';
    else if (ev.eventType === 'SHIPMENT') tipo = 'documento';
    out.push({ t, tipo, clase, lugar, buque, cont: ev.equipmentReference || null, fuente });
  }
  return out;
}

/* Terminal49 (JSON:API) → modelo interno. */
export function desdeTerminal49(eventos, incluidos = []) {
  const porId = Object.fromEntries(incluidos.map(x => [`${x.type}:${x.id}`, x]));
  return eventos.map(ev => {
    const a = ev.attributes || {}; const nombre = String(a.event || '');
    const t = ms(a.timestamp); if (!t) return null;
    const loc = porId[`port:${ev.relationships?.location?.data?.id}`]?.attributes || {};
    const ves = porId[`vessel:${ev.relationships?.vessel?.data?.id}`]?.attributes || {};
    const tipo = /vessel_loaded|transshipment_loaded/.test(nombre) ? 'carga' : /vessel_departed|transshipment_departed/.test(nombre) ? 'zarpe'
      : /vessel_arrived|transshipment_arrived/.test(nombre) ? 'llegada' : /vessel_discharged|transshipment_discharged/.test(nombre) ? 'descarga'
      : /full_out|available|picked/.test(nombre) ? 'salida' : /empty_in|empty_returned/.test(nombre) ? 'devolucion' : /full_in/.test(nombre) ? 'entrada' : 'otro';
    return { t, tipo, clase: a.estimated ? 'estimado' : 'real', lugar: lugarDe(a.location_locode || loc.code, loc.name),
      buque: ves.name || ves.imo ? { nombre: ves.name || null, imo: ves.imo ? String(ves.imo) : null } : null, cont: null, fuente: 'terminal49' };
  }).filter(Boolean);
}

/* ---------- Fuentes ---------- */
async function pedir(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(20000) });
  const txt = await r.text(); let json = null; try { json = JSON.parse(txt); } catch { /* respuesta no JSON */ }
  if (!r.ok) throw new Error(`${r.status} ${txt.slice(0, 160)}`);
  return json;
}
/* Navieras con API DCSA propia. Cabeceras de CMA CGM y Hapag-Lloyd por confirmar con la primera clave real:
   si fallan, el sistema pasa solo a Terminal49 o al modo manual y lo deja en la bitácora técnica. */
const DCSA = {
  maersk: { secreto: 'MAERSK_KEY', url: bl => `https://api.maersk.com/track-and-trace-private/events?transportDocumentReference=${encodeURIComponent(bl)}`,
    cabeceras: k => ({ 'Consumer-Key': k, Accept: 'application/json' }) },
  cmacgm: { secreto: 'CMACGM_KEY', url: bl => `https://apis.cma-cgm.net/operation/trackandtrace/v1/events?transportDocumentReference=${encodeURIComponent(bl)}`,
    cabeceras: k => ({ KeyId: k, Accept: 'application/json' }) },
  hapag: { secreto: 'HLAG_KEY', url: bl => `https://api.hlag.com/hlag/external/v2/events?transportDocumentReference=${encodeURIComponent(bl)}`,
    cabeceras: k => { const [id, sec] = k.split(':'); return { 'X-IBM-Client-Id': id, 'X-IBM-Client-Secret': sec || '', Accept: 'application/json' }; } },
};
async function consultarDcsa(clave, e) {
  const cfg = DCSA[clave]; const k = cfg && await secreto(cfg.secreto); if (!k) return null;
  const json = await pedir(cfg.url(e.bl), { headers: cfg.cabeceras(k) });
  return { fuente: clave, eventos: desdeDcsa(json, clave) };
}
const T49 = 'https://api.terminal49.com/v2';
async function consultarTerminal49(e, ref) {
  const k = await secreto('T49_KEY'); if (!k) return null;
  const h = { Authorization: `Token ${k}`, 'Content-Type': 'application/vnd.api+json', Accept: 'application/json' };
  let solicitud = e.t49?.solicitud;
  if (!solicitud) {
    const scac = Object.values(NAVIERAS).find(n => n.nombre === e.naviera?.nombre)?.prefijos[0];
    const r = await pedir(`${T49}/tracking_requests`, { method: 'POST', headers: h, body: JSON.stringify({ data: { type: 'tracking_request',
      attributes: { request_type: 'bill_of_lading', request_number: e.bl, scac } } }) });
    solicitud = r?.data?.id; await ref.update({ t49: { solicitud } });
  }
  const s = await pedir(`${T49}/tracking_requests/${solicitud}`, { headers: h });
  const est = s?.data?.attributes?.status;
  if (est === 'failed') throw new Error(`Terminal49 no encontró el BL: ${s.data.attributes.failed_reason || 'sin motivo'}`);
  const envio = s?.data?.relationships?.tracked_object?.data;
  if (!envio) return { fuente: 'terminal49', eventos: [], pendiente: true };
  const sh = await pedir(`${T49}/shipments/${envio.id}?include=containers`, { headers: h });
  const conts = (sh.included || []).filter(x => x.type === 'container');
  let eventos = [];
  for (const c of conts.slice(0, 5)) {
    const te = await pedir(`${T49}/containers/${c.id}/transport_events?include=location,vessel`, { headers: h });
    eventos = eventos.concat(desdeTerminal49(te.data || [], te.included || []).map(x => ({ ...x, cont: c.attributes?.number || null })));
  }
  const a = sh.data?.attributes || {};
  if (a.pod_eta_at) eventos.push({ t: ms(a.pod_eta_at), tipo: 'llegada', clase: 'estimado', lugar: lugarDe(a.port_of_discharge_locode, a.port_of_discharge_name),
    buque: a.pod_vessel_name ? { nombre: a.pod_vessel_name, imo: a.pod_vessel_imo ? String(a.pod_vessel_imo) : null } : null, cont: null, fuente: 'terminal49' });
  return { fuente: 'terminal49', eventos: eventos.filter(x => x.t), contenedores: conts.map(c => c.attributes?.number).filter(Boolean) };
}

/* ---------- Derivar el estado del embarque ---------- */
export function derivar(eventos, manuales = [], ahora = Date.now()) {
  const todos = [...eventos, ...manuales.map(m => ({ ...m, lugar: m.lugar?.locode ? (puerto(m.lugar.locode) || m.lugar) : (m.lugar || null), fuente: 'manual' }))]
    .filter(x => x?.t).sort((a, b) => a.t - b.t);
  // Un evento real reemplaza al estimado del mismo tipo y lugar.
  const reales = todos.filter(x => x.clase === 'real');
  const vigentes = todos.filter(x => x.clase === 'real' || !reales.some(r => r.tipo === x.tipo && r.lugar?.locode && r.lugar.locode === x.lugar?.locode));
  const primerZarpe = vigentes.find(x => x.tipo === 'zarpe') || vigentes.find(x => x.tipo === 'carga');
  const ultimaLlegada = [...vigentes].reverse().find(x => x.tipo === 'llegada' || x.tipo === 'descarga');
  const pol = primerZarpe?.lugar || null, pod = ultimaLlegada?.lugar || null;
  const llegadaReal = vigentes.find(x => x.clase === 'real' && (x.tipo === 'llegada' || x.tipo === 'descarga') && pod?.locode && x.lugar?.locode === pod.locode);
  const eta = llegadaReal ? null : ultimaLlegada?.t || null;
  const ultReal = [...vigentes].reverse().find(x => x.clase === 'real');
  let estado = 'sin_datos';
  if (ultReal) estado = { devolucion: 'devuelto', salida: llegadaReal ? 'retirado' : 'en_origen', descarga: llegadaReal ? 'en_puerto' : 'transbordo', llegada: llegadaReal ? 'en_puerto' : 'transbordo',
    zarpe: 'en_transito', carga: 'en_origen', entrada: llegadaReal ? 'en_puerto' : 'en_origen', documento: 'en_origen', otro: 'en_transito' }[ultReal.tipo] || 'en_transito';
  // Tramo actual: último zarpe real y la siguiente llegada (para el mapa y la posición estimada).
  const zarpe = [...vigentes].reverse().find(x => x.tipo === 'zarpe' && x.clase === 'real');
  const sig = zarpe && vigentes.find(x => x.t > zarpe.t && x.tipo === 'llegada' && x.lugar?.lat != null);
  const tramo = zarpe?.lugar?.lat != null && sig && !(sig.clase === 'real' && sig.t <= ahora)
    ? { desde: zarpe.lugar, hasta: sig.lugar, t0: zarpe.t, t1: sig.t, ruta: rutaEntre(zarpe.lugar.locode, sig.lugar.locode) } : null;
  const buque = (zarpe || [...vigentes].reverse().find(x => x.buque))?.buque || null;
  return { eventos: vigentes.slice(-80), pol, pod, eta, ata: llegadaReal?.t || null, estado, tramo, buque };
}
export function posicionEstimada(tramo, ahora = Date.now()) {
  if (!tramo) return null;
  const f = Math.min(0.97, Math.max(0.03, (ahora - tramo.t0) / Math.max(HORA, tramo.t1 - tramo.t0)));
  const r = tramo.ruta;
  if (!r || r.length < 2) return { ...intermedio(tramo.desde, tramo.hasta, f), t: ahora, fuente: 'estimada' };
  // A lo largo de la ruta por agua: misma fracción del recorrido que del tiempo.
  const tramos = r.slice(1).map((p, i) => km(r[i], p)); const total = tramos.reduce((a, b) => a + b, 0);
  let d = f * total;
  for (let i = 0; i < tramos.length; i++) {
    if (d <= tramos[i] || i === tramos.length - 1) {
      const p = intermedio(r[i], r[i + 1], Math.min(1, d / (tramos[i] || 1)));
      return { ...p, t: ahora, fuente: 'estimada', segmento: i };
    }
    d -= tramos[i];
  }
}

/* ---------- Permisos ---------- */
async function miembro(req, aid) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  if (!aid || typeof aid !== 'string') throw new HttpsError('invalid-argument', 'Falta la agencia.');
  const m = await db.doc(`aduana/${aid}/miembros/${req.auth.uid}`).get();
  if (!m.exists) throw new HttpsError('permission-denied', 'No perteneces a esta agencia.');
  return m.data();
}
const texto = (v, n = 120) => String(v ?? '').trim().slice(0, n);

/* ---------- Refrescar un embarque ---------- */
export async function refrescar(ref, opciones = {}) {
  const snap = await ref.get(); if (!snap.exists) return null;
  const e = snap.data(); const ahora = Date.now();
  const cambios = { actualizado: ahora };
  const intentos = [];
  let r = null;
  if (e.modo !== 'manual' && !opciones.sinFuentes) {
    for (const f of [() => e.naviera?.clave && consultarDcsa(e.naviera.clave, e), () => consultarTerminal49(e, ref)]) {
      try { r = await f(); if (r && (r.eventos.length || r.pendiente)) break; if (r) intentos.push(`${r.fuente}: sin eventos`); }
      catch (err) { intentos.push(err.message.slice(0, 160)); logger.warn('aduana fuente', e.bl, err.message); r = null; }
    }
  }
  if (r?.eventos?.length) { cambios.eventos = r.eventos; cambios.fuente = r.fuente; if (r.contenedores?.length) cambios.contenedores = [...new Set([...(e.contenedores || []), ...r.contenedores])]; }
  const d = derivar(cambios.eventos || e.eventos || [], e.eventosManuales || [], ahora);
  Object.assign(cambios, { linea: d.eventos, pol: d.pol, pod: d.pod, eta: d.eta, ata: d.ata, tramo: d.tramo, buque: e.buque?.manual ? e.buque : d.buque ? { ...d.buque, mmsi: e.buque?.mmsi || null } : (e.buque || null) });
  cambios.estado = r?.pendiente && !(e.eventos || []).length ? 'buscando' : d.estado === 'sin_datos' && e.modo !== 'manual' && !r ? 'sin_fuente' : d.estado;
  if (!opciones.sinFuentes) cambios.error = r ? null : (intentos.join(' · ') || null);
  // Cambio de ETA mayor a 12 h: queda en la bitácora (y el cliente lo ve en su portal).
  const bit = [];
  if (e.eta && d.eta && Math.abs(d.eta - e.eta) > 12 * HORA) bit.push({ t: ahora, q: 'Naviera', x: `Cambió la llegada estimada: ${new Date(e.eta).toISOString().slice(0, 10)} → ${new Date(d.eta).toISOString().slice(0, 10)}.` });
  if (!e.ata && d.ata) bit.push({ t: ahora, q: 'Naviera', x: `El buque llegó a ${d.pod?.nombre || 'destino'}.` });
  if (bit.length) cambios.bitacora = [...(e.bitacora || []), ...bit].slice(-200);
  if (d.estado === 'devuelto') cambios.activo = false;
  // Posición: AIS fresco (< 6 h) o estimada.
  cambios.posicion = await posicionActual({ ...e, ...cambios }, ahora);
  const urgente = d.eta && d.eta - ahora < 2 * DIA;
  cambios.proxima = ahora + (r?.pendiente ? 0.25 * HORA : urgente ? HORA : 4 * HORA);
  if (opciones.sinFuentes) { delete cambios.proxima; delete cambios.actualizado; }
  await ref.update(cambios);
  return { ...e, ...cambios };
}
async function posicionActual(e, ahora) {
  const imo = e.buque?.imo, mmsi = e.buque?.mmsi;
  if (e.estado === 'en_transito' || e.estado === 'transbordo') {
    const id = imo || (mmsi && `mmsi-${mmsi}`);
    if (id) {
      const b = await db.doc(`aduana_buques/${id}`).get();
      const p = b.exists && b.data().pos;
      if (p && ahora - p.t < 6 * HORA) return { lat: p.lat, lng: p.lng, rumbo: p.cog ?? null, velocidad: p.sog ?? null, t: p.t, fuente: 'ais' };
    }
    return posicionEstimada(e.tramo, ahora);
  }
  if (['en_puerto', 'retirado', 'devuelto'].includes(e.estado) && e.pod?.lat != null) return { lat: e.pod.lat, lng: e.pod.lng, t: ahora, fuente: 'puerto' };
  if (e.estado === 'en_origen' && e.pol?.lat != null) return { lat: e.pol.lat, lng: e.pol.lng, t: ahora, fuente: 'puerto' };
  return e.posicion || null;
}

/* ---------- Llamables ---------- */
export async function rastrear(req) {
  const d = req.data || {}; await miembro(req, d.aid);
  const bl = limpiar(d.bl); const cont = limpiar(d.contenedor);
  if (bl.length < 6 || bl.length > 24) throw new HttpsError('invalid-argument', 'El número de BL no parece válido.');
  if (cont && !contenedorValido(cont)) throw new HttpsError('invalid-argument', `El contenedor ${cont} no pasa el dígito de control ISO 6346. Revísalo.`);
  const ag = await db.doc(`aduana/${d.aid}`).get();
  const col = db.collection(`aduana/${d.aid}/embarques`);
  const activos = await col.where('activo', '==', true).get();
  const repetido = activos.docs.find(x => x.data().bl === bl);
  if (repetido) return { eid: repetido.id, repetido: true };
  if (ag.data()?.plan === 'prueba' && activos.size >= LIMITE_PRUEBA) throw new HttpsError('resource-exhausted', `La prueba permite ${LIMITE_PRUEBA} embarques activos. Archiva uno o activa tu plan.`);
  let nav = detectarNaviera(bl, cont);
  if (d.naviera && NAVIERAS[d.naviera]) nav = { clave: d.naviera, nombre: NAVIERAS[d.naviera].nombre, por: 'agente' };
  const { grupo, requisitos } = plantillaRequisitos(d.partida);
  const ahora = Date.now();
  const eventosManuales = [];
  const pod = puerto(d.pod);
  if (d.eta && ms(d.eta)) eventosManuales.push({ t: ms(d.eta), tipo: 'llegada', clase: 'estimado', lugar: pod, buque: null, cont: null });
  const ref = col.doc();
  await ref.set({
    bl, contenedores: cont ? [cont] : [], naviera: nav, modo: d.modo === 'manual' ? 'manual' : 'auto', fuente: null, estado: 'buscando', activo: true,
    mercancia: texto(d.mercancia, 80), partida: texto(d.partida, 14), grupo, diasLibres: Math.min(60, Math.max(0, parseInt(d.diasLibres, 10) || 0)) || null,
    cliente: { nombre: texto(d.cliente?.nombre, 80), telefono: texto(d.cliente?.telefono, 30), correo: texto(d.cliente?.correo, 120) },
    eventos: [], linea: [], eventosManuales, requisitos, pagos: PAGOS_BASE(), eta: null, pol: null, pod: null, buque: null, posicion: null, tramo: null,
    bitacora: [{ t: ahora, q: 'Sistema', x: nav.nombre ? `Embarque creado. Naviera: ${nav.nombre} (por ${nav.por}). Requisitos sugeridos: ${grupo}.` : 'Embarque creado. No se reconoció la naviera: elígela o registra los hitos a mano.' }],
    creado: ahora, creadoPor: req.auth.uid, actualizado: 0, proxima: 0, compartir: null,
  });
  try { await refrescar(ref); } catch (err) { logger.warn('aduana primer refresco', bl, err.message); }
  return { eid: ref.id, naviera: nav };
}

export async function actualizar(req) {
  const d = req.data || {}; await miembro(req, d.aid);
  const ref = db.doc(`aduana/${d.aid}/embarques/${String(d.eid || '')}`);
  const s = await ref.get(); if (!s.exists) throw new HttpsError('not-found', 'No existe ese embarque.');
  // recalcular: tras un hito manual se recalculan estado, ETA y posición sin consultar fuentes externas.
  if (d.recalcular) { await refrescar(ref, { sinFuentes: true }); return { ok: true }; }
  if (Date.now() - (s.data().actualizado || 0) < 3 * 60e3) return { ok: true, reciente: true };
  await refrescar(ref);
  return { ok: true };
}

export async function compartir(req) {
  const d = req.data || {}; await miembro(req, d.aid);
  const ref = db.doc(`aduana/${d.aid}/embarques/${String(d.eid || '')}`);
  const s = await ref.get(); if (!s.exists) throw new HttpsError('not-found', 'No existe ese embarque.');
  const actual = s.data().compartir?.token;
  if (d.revocar) {
    if (actual) { await db.doc(`aduana_tokens/${actual}`).delete(); await db.doc(`aduana_compartido/${actual}`).delete(); }
    await ref.update({ compartir: null }); return { ok: true };
  }
  if (actual) return { url: URL_PORTAL + actual };
  const t = token(16);
  await db.doc(`aduana_tokens/${t}`).set({ aid: d.aid, eid: ref.id, creado: Date.now() });
  await ref.update({ compartir: { token: t, desde: Date.now(), por: req.auth.uid } });   // el disparador escribe la copia pública
  return { url: URL_PORTAL + t };
}

/* Copia pública del portal: solo lo que el cliente necesita ver (sin contactos, montos internos ni rutas de archivos). */
export async function sincronizarPortal(event) {
  const antes = event.data?.before?.data(); const despues = event.data?.after?.data();
  const tAntes = antes?.compartir?.token, tDespues = despues?.compartir?.token;
  if (tAntes && tAntes !== tDespues) await db.doc(`aduana_compartido/${tAntes}`).delete().catch(() => {});
  if (!tDespues) return;
  const ag = (await db.doc(`aduana/${event.params.aid}`).get()).data() || {};
  await db.doc(`aduana_compartido/${tDespues}`).set({
    agencia: { nombre: ag.nombre || 'Agencia de aduanas', iniciales: ag.iniciales || '', whatsapp: ag.whatsapp || '' },
    bl: despues.bl, contenedores: despues.contenedores || [], naviera: despues.naviera?.nombre || null, mercancia: despues.mercancia || '',
    estado: despues.estado, eta: despues.eta || null, ata: despues.ata || null, pol: despues.pol || null, pod: despues.pod || null,
    buque: despues.buque?.nombre ? { nombre: despues.buque.nombre } : null, posicion: despues.posicion || null, tramo: despues.tramo || null,
    diasLibres: despues.diasLibres || null,
    eventos: (despues.linea || []).map(x => ({ t: x.t, tipo: x.tipo, clase: x.clase, lugar: x.lugar ? { nombre: x.lugar.nombre, lat: x.lugar.lat, lng: x.lugar.lng } : null, buque: x.buque?.nombre || null })),
    requisitos: (despues.requisitos || []).map(r => ({ id: r.id, t: r.t, q: r.q, e: r.e, opcional: !!r.opcional, n: (r.archivos || []).length })),
    pagos: (despues.pagos || []).map(p => ({ b: p.b, e: p.e, vence: p.vence || null, monto: p.visibleCliente ? p.monto ?? null : null })),
    bitacora: (despues.bitacora || []).filter(b => b.q !== 'Interno').slice(-30),
    actualizado: Date.now(),
  });
}

/* El cliente sube un documento desde su portal (el enlace es la credencial). */
const TIPOS = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };
export async function subirCliente(req) {
  const d = req.data || {};
  const t = String(d.t || ''); if (!/^[A-Za-z0-9_-]{16,40}$/.test(t)) throw new HttpsError('invalid-argument', 'Enlace no válido.');
  const map = await db.doc(`aduana_tokens/${t}`).get(); if (!map.exists) throw new HttpsError('not-found', 'Este enlace ya no está activo.');
  const { aid, eid } = map.data();
  const ext = TIPOS[d.tipo]; if (!ext) throw new HttpsError('invalid-argument', 'Sube un PDF o una foto.');
  const buf = Buffer.from(String(d.datos || ''), 'base64');
  if (!buf.length || buf.length > 7 * 1024 * 1024) throw new HttpsError('invalid-argument', 'El archivo debe pesar menos de 7 MB.');
  const ref = db.doc(`aduana/${aid}/embarques/${eid}`);
  const nombre = texto(d.nombre, 80).replace(/[^\p{L}\p{N} ._-]/gu, '') || `documento.${ext}`;
  const ruta = `aduana/${aid}/embarques/${eid}/cliente-${Date.now()}.${ext}`;
  await db.runTransaction(async tx => {
    const s = await tx.get(ref); if (!s.exists) throw new HttpsError('not-found', 'El embarque ya no existe.');
    const reqs = s.data().requisitos || []; const r = reqs.find(x => x.id === d.req);
    if (!r) throw new HttpsError('not-found', 'Ese requisito no existe.');
    if ((r.archivos || []).length >= 6) throw new HttpsError('resource-exhausted', 'Ya hay varios archivos en este requisito. Habla con tu agente.');
    await bucket().file(ruta).save(buf, { resumable: false, contentType: d.tipo, metadata: { metadata: { origen: 'cliente', nombre } } });
    r.archivos = [...(r.archivos || []), { ruta, nombre, por: 'cliente', t: Date.now() }];
    if (r.e !== 'ok') r.e = 'rev';
    tx.update(ref, { requisitos: reqs, bitacora: FieldValue.arrayUnion({ t: Date.now(), q: 'Cliente', x: `Subió «${nombre}» para: ${r.t}.` }) });
  });
  return { ok: true };
}

/* ---------- Tarea programada: AIS + refresco de navieras ---------- */
const CARIBE = [[[5, -90], [32, -55]]];   // zona de aproximación a Venezuela, Caribe y golfo de México
async function escucharAis(clave, suscripcion, segundos, alMensaje) {
  if (typeof WebSocket === 'undefined') { logger.warn('AIS: este Node no trae WebSocket'); return; }
  await new Promise(resolver => {
    const ws = new WebSocket('wss://stream.aisstream.io/v0/stream');
    const fin = setTimeout(() => { try { ws.close(); } catch { /* cerrado */ } resolver(); }, segundos * 1000);
    ws.onopen = () => ws.send(JSON.stringify({ APIKey: clave, ...suscripcion }));
    ws.onmessage = async m => {
      try {
        const raw = typeof m.data === 'string' ? m.data : m.data instanceof Blob ? await m.data.text() : Buffer.from(m.data).toString('utf8');
        alMensaje(JSON.parse(raw));
      } catch { /* mensaje ilegible */ }
    };
    ws.onerror = e => { logger.warn('AIS error', e?.message || ''); };
    ws.onclose = () => { clearTimeout(fin); resolver(); };
  });
}
export async function tareaProgramada() {
  const ahora = Date.now();
  const snap = await db.collectionGroup('embarques').where('activo', '==', true).limit(500).get();
  const embarques = snap.docs;
  // 1) AIS
  const clave = await secreto('AISSTREAM_KEY');
  if (clave && embarques.length) {
    const imos = new Set(), mmsiDirectos = new Map();
    for (const d of embarques) { const b = d.data().buque; if (b?.imo) imos.add(b.imo); if (b?.mmsi) mmsiDirectos.set(String(b.mmsi), b.imo || `mmsi-${b.mmsi}`); }
    const cache = new Map();
    for (const imo of imos) { const s = await db.doc(`aduana_buques/${imo}`).get(); if (s.exists && s.data().mmsi) cache.set(String(s.data().mmsi), imo); }
    const objetivos = new Map([...cache, ...mmsiDirectos]);
    const sinMmsi = new Set([...imos].filter(i => ![...objetivos.values()].includes(i)));
    const tareas = [], posiciones = new Map(), estaticos = new Map();
    if (objetivos.size) tareas.push(escucharAis(clave, { BoundingBoxes: [[[-90, -180], [90, 180]]], FiltersShipMMSI: [...objetivos.keys()].slice(0, 50), FilterMessageTypes: ['PositionReport'] }, 70, m => {
      const p = m.Message?.PositionReport; const mmsi = String(m.MetaData?.MMSI || p?.UserID || ''); const id = objetivos.get(mmsi);
      if (!p || !id || Math.abs(p.Latitude) > 90) return;
      posiciones.set(id, { mmsi, nombre: m.MetaData?.ShipName?.trim() || null, pos: { lat: p.Latitude, lng: p.Longitude, sog: p.Sog ?? null, cog: p.Cog ?? null, t: Date.now() } });
    }));
    if (sinMmsi.size) tareas.push(escucharAis(clave, { BoundingBoxes: CARIBE, FilterMessageTypes: ['ShipStaticData'] }, 70, m => {
      const s = m.Message?.ShipStaticData; const imo = s?.ImoNumber ? String(s.ImoNumber) : null;
      if (imo && sinMmsi.has(imo)) estaticos.set(imo, { mmsi: String(m.MetaData?.MMSI || s.UserID), nombre: s.Name?.trim() || null });
    }));
    await Promise.all(tareas);
    // Una escritura por buque y pasada (no una por mensaje).
    for (const [id, v] of [...estaticos, ...posiciones]) await db.doc(`aduana_buques/${id}`).set(v, { merge: true });
    logger.info('aduana AIS', { buscados: objetivos.size, posiciones: posiciones.size, nuevosMmsi: estaticos.size });
  }
  // 2) Navieras y posición
  let n = 0;
  for (const d of embarques) {
    const e = d.data();
    try {
      if ((e.proxima || 0) <= ahora && n < 60) { n++; await refrescar(d.ref); continue; }
      const pos = await posicionActual(e, ahora);
      if (pos && (!e.posicion || e.posicion.fuente !== pos.fuente || km(e.posicion, pos) > 2)) await d.ref.update({ posicion: pos });
    } catch (err) { logger.warn('aduana tarea', d.ref.path, err.message); }
  }
  logger.info('aduana tarea', { activos: embarques.length, refrescados: n });
}
