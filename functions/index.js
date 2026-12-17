/* Servidor del MVP · Cloud Functions 2.ª generación en Madrid (europe-southwest1).
   - landing: las landings /l/{slug} salen ya con título, descripción e imagen (vista previa en WhatsApp y Google)
              y cuentan las visitas reales (sin robots) en el inmueble del asesor.
   - landing /l/{slug}/og.jpg: imagen 1200×630 generada desde la portada.
   - landing /c/…: catálogo público de la inmobiliaria (en su propio dominio o en /c/{tid}).
   - dominio: la inmobiliaria conecta su dominio desde Ajustes (Firebase Hosting crea el certificado).
   Sin modelos de IA ni servicios de pago: coste por captación prácticamente cero. */
import { onRequest, onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { setGlobalOptions, logger } from 'firebase-functions/v2';
import { db, FieldValue, clienteGoogle, secreto } from './lib/comun.js';
import * as N from './lib/negocio.js';
import * as VID from './lib/video.js';
import * as IMP from './lib/importar.js';
import { servirTarjeta } from './lib/tarjetas.js';
import { readFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';

setGlobalOptions({ region: 'europe-southwest1', maxInstances: 10 });
const PROYECTO = process.env.GCLOUD_PROJECT || 'despegue-labs';
const SITIO = 'despegue-inmobiliaria';
const PROPIOS = /(^|\.)despegue\.io$|\.web\.app$|\.firebaseapp\.com$|^localhost$|^127\./;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n || 0));
const dinero = (n, m) => m === 'USD' ? `$${num(n)} USD` : `${num(n)} €`;
const ROBOT = /bot|crawl|spider|facebookexternalhit|whatsapp|slack|telegram|preview|discord|linkedin|embedly|headless|lighthouse/i;
const host = req => String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');

let plantilla = existsSync(new URL('./plantilla.html', import.meta.url)) ? readFileSync(new URL('./plantilla.html', import.meta.url), 'utf8') : null;
async function obtenerPlantilla() {
  if (plantilla) return plantilla;
  const r = await fetch(`https://${SITIO}.web.app/inmobiliaria/l/index.html`);
  plantilla = await r.text(); return plantilla;
}

function tipoDe(t) {
  const x = /apartamento|piso|ático|atico|dúplex|duplex|casa|chalet|estudio|local|oficina|terreno|quinta|townhouse|penthouse|galpón|galpon/i.exec(t || '')?.[0] || 'Inmueble';
  return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
}

/* ---------- Landing con vista previa ---------- */
async function servirLanding(req, res, slug, base) {
  const d = await db.doc(`publico/${slug}`).get();
  const p = d.exists && d.data().publicado ? d.data() : null;
  let html = await obtenerPlantilla();
  res.set('Cache-Control', 'private, no-cache');
  if (!p) { res.status(404).send(html.replace('<meta name="robots" content="index,follow">', '<meta name="robots" content="noindex">')); return; }
  const precio = dinero(p.precio, p.moneda) + (p.operacion === 'alquiler' ? ' / mes' : '');
  const titulo = `${p.titulo} · ${precio}`;
  const desc = `${tipoDe(p.titulo)} en ${p.operacion === 'alquiler' ? 'alquiler' : 'venta'} en ${p.zona}${p.m2 ? ` · ${num(p.m2)} m²` : ''}${p.hab ? ` · ${p.hab} hab.` : ''}. Pide tu visita o haz tu oferta.`;
  const url = `https://${host(req)}${base}/l/${slug}`;
  const og = `${url}/og.jpg?v=${(p.actualizado?.toMillis?.() || 0).toString(36)}`;
  const metas = `<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(p.agencia || 'Despegue Inmobiliario')}">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(og)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;
  html = html.replace(/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>/, metas + (p.demo ? '\n<meta name="robots" content="noindex,nofollow">' : ''));
  // Si las fotos ya están en Storage (URL corta), la página llega con los datos y no espera a Firestore.
  const fotos = (await db.collection(`publico/${slug}/fotos`).orderBy('orden').get()).docs.map(x => x.data());
  if (fotos.every(f => /^https:/.test(f.src || ''))) {
    const { tid, iid, titulo: t, zona, precio: pr, moneda, operacion, m2, hab, banos, descripcion, destacados, disponibilidad, codigo, asesorNombre, asesorTel, agencia, video, tour } = p;
    const pre = JSON.stringify({ p: { tid, iid, titulo: t, zona, precio: pr, moneda, operacion, m2, hab, banos, descripcion, destacados, disponibilidad, codigo, asesorNombre, asesorTel, agencia, video: video || null, tour: tour || null, publicado: true }, fotos })
      .replace(/</g, '\\u003c');
    html = html.replace('<script id="datos"', `<script>window.__PUB=${pre}</script>\n<script id="datos"`);
  }
  res.status(200).send(html);
  if (!ROBOT.test(req.get('user-agent') || '') && req.method === 'GET') {
    const iref = db.doc(`inmobiliarias/${p.tid}/inmuebles/${p.iid}`);
    Promise.all([iref.update({ 'metricas.vistasLanding': FieldValue.increment(1), 'metricas.ultimaVista': FieldValue.serverTimestamp() }),
      iref.collection('stats').doc(new Date().toISOString().slice(0, 10)).set({ vistas: FieldValue.increment(1) }, { merge: true })])
      .catch(e => logger.warn('vista no contada', e.message));
  }
}

async function servirOG(res, slug) {
  const d = await db.doc(`publico/${slug}`).get();
  if (!d.exists || !d.data().publicado) { res.status(404).end(); return; }
  const q = await db.collection(`publico/${slug}/fotos`).orderBy('orden').limit(1).get();
  const src = q.docs[0]?.data().src || d.data().portada || '';
  let buf;
  if (src.startsWith('data:')) buf = Buffer.from(src.split(',')[1] || '', 'base64');
  else if (/^https:\/\/firebasestorage\.googleapis\.com\//.test(src)) buf = Buffer.from(await (await fetch(src)).arrayBuffer());
  if (!buf?.length) { res.status(404).end(); return; }
  const jpg = await sharp(buf).rotate().resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  res.set('Cache-Control', 'public, max-age=86400, s-maxage=86400').type('image/jpeg').send(jpg);
}

/* Último reel de venta de una landing publicada (landing, catálogo y propuestas comerciales). */
async function servirReel(res, slug, portada) {
  const p = (await db.doc(`publico/${slug}`).get()).data();
  if (!p?.publicado) { res.status(404).end(); return; }
  const v = (await db.collection(`inmobiliarias/${p.tid}/inmuebles/${p.iid}/videos`).where('tipo', '==', 'reel').get()).docs.map(x => x.data())
    .filter(x => x.estado === 'listo' && x.url).sort((a, b) => (b.listo?.toMillis?.() || 0) - (a.listo?.toMillis?.() || 0))[0];
  if (!v || (portada && !v.portada)) { res.status(404).end(); return; }
  res.set('Cache-Control', 'public, max-age=300, s-maxage=600').redirect(302, portada ? v.portada : v.url);
}

/* ---------- Catálogo de la inmobiliaria ---------- */
async function servirCatalogo(req, res, tidRuta) {
  let tid = tidRuta;
  const h = host(req);
  if (!tid && !PROPIOS.test(h)) tid = (await db.doc(`dominios/${h}`).get()).data()?.tid;
  if (!tid) { res.redirect(302, 'https://inmobiliaria.despegue.io/'); return; }
  const [inmo, pubs] = await Promise.all([db.doc(`inmobiliarias/${tid}`).get(), db.collection('publico').where('tid', '==', tid).where('publicado', '==', true).limit(60).get()]);
  if (!inmo.exists) { res.status(404).send('No encontrado'); return; }
  const nombre = inmo.data().nombre || 'Inmobiliaria';
  const base = PROPIOS.test(h) && h !== 'inmobiliaria.despegue.io' && !h.startsWith(SITIO) ? '/inmobiliaria' : '';
  const items = pubs.docs.map(x => ({ slug: x.id, ...x.data() })).sort((a, b) => (b.actualizado?.toMillis?.() || 0) - (a.actualizado?.toMillis?.() || 0));
  const tarjetas = items.map(p => `<a class="t" href="${base}/l/${esc(p.slug)}"><div class="f" style="background-image:url('${base}/l/${esc(p.slug)}/og.jpg')"><span>${esc(p.disponibilidad || 'Disponible')}</span></div>
    <div class="d"><h2>${esc(p.titulo)}</h2><p>${esc(p.zona)}</p><b>${esc(dinero(p.precio, p.moneda))}${p.operacion === 'alquiler' ? ' / mes' : ''}</b>
    <small>${[p.m2 && `${num(p.m2)} m²`, p.hab && `${p.hab} hab.`, p.banos && `${p.banos} baños`].filter(Boolean).join(' · ')}</small></div></a>`).join('');
  res.set('Cache-Control', 'public, max-age=60, s-maxage=300');
  res.status(200).send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(nombre)} · Inmuebles</title><meta name="description" content="${esc(`Inmuebles en venta y alquiler de ${nombre}.`)}">
<meta property="og:title" content="${esc(nombre)}"><meta property="og:description" content="${items.length} inmuebles disponibles">${items[0] ? `<meta property="og:image" content="https://${esc(h)}${base}/l/${esc(items[0].slug)}/og.jpg">` : ''}
<style>@font-face{font-family:"Instrument Serif";src:url(/assets/fonts/instrument-serif.woff2) format("woff2");font-display:swap}@font-face{font-family:Geist;src:url(/assets/fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box}body{margin:0;background:#F6F1E7;color:#0E1838;font-family:Geist,system-ui,sans-serif}header{padding:48px 20px 24px;max-width:1120px;margin:auto}
.e{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#9A7B3C}h1{font:400 clamp(40px,7vw,72px)/1 "Instrument Serif",Georgia,serif;margin:10px 0 6px}header p{color:#55607a;margin:0}
main{max-width:1120px;margin:auto;padding:8px 20px 64px;display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}
.t{background:#FFFDF8;border-radius:18px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 1px 0 rgba(14,24,56,.06),0 12px 32px -18px rgba(14,24,56,.35);transition:transform .25s}.t:hover{transform:translateY(-3px)}
.f{aspect-ratio:1200/630;background:#0E1838 center/cover;position:relative}.f span{position:absolute;left:12px;top:12px;background:#FFFDF8;border-radius:99px;padding:4px 10px;font-size:12px}
.d{padding:16px 18px 18px}.d h2{font:400 26px/1.1 "Instrument Serif",Georgia,serif;margin:0 0 4px}.d p{margin:0 0 10px;color:#55607a;font-size:14px}.d b{display:block;font-size:18px}.d small{color:#55607a}
.v{grid-column:1/-1;text-align:center;color:#55607a;padding:40px}footer{text-align:center;font-size:12px;color:#8a90a2;padding:0 0 32px}footer a{color:inherit}</style></head>
<body><header><div class="e">Inmuebles</div><h1>${esc(nombre)}</h1><p>${items.length ? `${items.length} ${items.length === 1 ? 'inmueble publicado' : 'inmuebles publicados'}` : 'Pronto publicaremos nuevos inmuebles.'}</p></header>
<main>${tarjetas || '<div class="v">Aún no hay inmuebles publicados.</div>'}</main><footer>Hecho con <a href="https://inmobiliaria.despegue.io/">Despegue Inmobiliario</a></footer></body></html>`);
}

export const landing = onRequest({ memory: '512MiB', concurrency: 40, timeoutSeconds: 30 }, async (req, res) => {
  try {
    const ruta = req.path.replace(/\/+$/, '');
    if (ruta === '/t' || ruta.startsWith('/t/')) return await servirTarjeta(req, res, ruta);
    let m = ruta.match(/^(\/inmobiliaria)?\/l\/([a-z0-9-]{3,60})\/og\.jpg$/);
    if (m) return await servirOG(res, m[2]);
    m = ruta.match(/^(\/inmobiliaria)?\/l\/([a-z0-9-]{3,60})\/reel(\.jpg)?$/);
    if (m) return await servirReel(res, m[2], !!m[3]);
    m = ruta.match(/^(\/inmobiliaria)?\/l\/([a-z0-9-]{3,60})$/);
    if (m) return await servirLanding(req, res, m[2], m[1] || '');
    m = ruta.match(/^(?:\/inmobiliaria)?\/c(?:\/([A-Za-z0-9]{10,40}))?$/);
    if (m) return await servirCatalogo(req, res, m[1]);
    m = ruta.match(/^\/cal\/([\w-]{20,40})\.ics$/); if (m) return await N.servirCalendario(res, m[1]);
    m = ruta.match(/^\/o\/([\w-]{20,40})$/); if (m) return await N.servirOferta(req, res, m[1]);
    m = ruta.match(/^\/f\/([\w-]{20,40})$/); if (m) return await N.servirFirma(req, res, m[1]);
    m = ruta.match(/^\/r\/([\w-]{20,40})$/); if (m) return await N.servirInforme(res, m[1]);
    res.status(404).send('No encontrado');
  } catch (e) { logger.error(e); res.status(500).send('Error temporal. Vuelve a intentarlo en un momento.'); }
});

/* ---------- Dominio propio de la inmobiliaria ---------- */
async function hosting(metodo, ruta, cuerpo) {
  const c = await clienteGoogle();
  const r = await c.request({ url: `https://firebasehosting.googleapis.com/v1beta1/projects/${PROYECTO}/sites/${SITIO}/customDomains${ruta}`, method: metodo, data: cuerpo, validateStatus: () => true });
  return r;
}
function resumen(cd) {
  const reg = [];
  for (const g of cd?.requiredDnsUpdates?.desired || []) for (const r of g.records || []) if (r.requiredAction !== 'NONE') reg.push({ nombre: r.domainName, tipo: r.type, valor: r.rdata, accion: r.requiredAction === 'REMOVE' ? 'borrar' : 'añadir' });
  for (const g of cd?.requiredDnsUpdates?.discovered || []) for (const r of g.records || []) if (r.requiredAction === 'REMOVE' && !reg.some(x => x.tipo === r.type && x.valor === r.rdata)) reg.push({ nombre: r.domainName, tipo: r.type, valor: r.rdata, accion: 'borrar' });
  const activo = cd?.hostState === 'HOST_ACTIVE' && cd?.ownershipState === 'OWNERSHIP_ACTIVE';
  const cert = cd?.cert?.state || '';
  return { registros: reg, activo, certificado: cert, estado: activo ? (/ACTIVE|PROPAGATED/.test(cert) ? 'activo' : 'certificando') : 'esperando-dns', revisado: cd?.requiredDnsUpdates?.checkTime || null };
}
export const dominio = onCall({ timeoutSeconds: 30 }, async (req) => {
  const uid = req.auth?.uid; if (!uid) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const tid = (await db.doc(`usuarios/${uid}`).get()).data()?.tid;
  const mi = tid && (await db.doc(`inmobiliarias/${tid}/miembros/${uid}`).get()).data();
  if (mi?.rol !== 'admin') throw new HttpsError('permission-denied', 'Solo el administrador de la inmobiliaria puede conectar un dominio.');
  const refI = db.doc(`inmobiliarias/${tid}`);
  const actual = (await refI.get()).data()?.dominio?.nombre || null;
  const accion = req.data?.accion;

  if (accion === 'conectar') {
    const d = String(req.data?.dominio || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
    if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) throw new HttpsError('invalid-argument', 'Escribe un dominio válido, por ejemplo propiedades.tuagencia.com');
    if (PROPIOS.test(d)) throw new HttpsError('invalid-argument', 'Ese dominio pertenece a Despegue.');
    if (actual && actual !== d) throw new HttpsError('failed-precondition', `Ya tienes conectado ${actual}. Quítalo antes de conectar otro.`);
    const ref = db.doc(`dominios/${d}`);
    const ok = await db.runTransaction(async t => { const x = await t.get(ref); if (x.exists && x.data().tid !== tid) return false; t.set(ref, { tid, creado: FieldValue.serverTimestamp() }, { merge: true }); return true; });
    if (!ok) throw new HttpsError('already-exists', 'Ese dominio ya está conectado a otra cuenta.');
    const r = await hosting('POST', `?customDomainId=${encodeURIComponent(d)}`, {});
    if (r.status >= 300 && r.status !== 409) { await ref.delete(); logger.error('hosting', r.status, r.data); throw new HttpsError('internal', 'No se pudo registrar el dominio. Inténtalo de nuevo en unos minutos.'); }
    await refI.update({ dominio: { nombre: d, estado: 'esperando-dns', desde: FieldValue.serverTimestamp() } });
    await new Promise(z => setTimeout(z, 2500));
    const g = await hosting('GET', `/${encodeURIComponent(d)}`);
    return { dominio: d, ...resumen(g.data) };
  }
  if (accion === 'estado') {
    if (!actual) return { dominio: null };
    const g = await hosting('GET', `/${encodeURIComponent(actual)}`);
    const s = resumen(g.data);
    await refI.update({ 'dominio.estado': s.estado });
    return { dominio: actual, ...s };
  }
  if (accion === 'quitar') {
    if (!actual) return { dominio: null };
    await hosting('DELETE', `/${encodeURIComponent(actual)}`);
    await db.doc(`dominios/${actual}`).delete();
    await refI.update({ dominio: FieldValue.delete() });
    return { dominio: null };
  }
  throw new HttpsError('invalid-argument', 'Acción no válida.');
});

/* ---------- CRM: equipo, agenda, ofertas, contratos, informes, cobros y video ---------- */
const llamable = fn => onCall({ timeoutSeconds: 60 }, fn);
export const invitar = llamable(N.invitar);
export const unirse = llamable(N.unirse);
export const calendario = llamable(N.calendario);
export const oferta = llamable(N.oferta);
export const contrato = llamable(N.contrato);
export const informe = llamable(N.informe);
export const pagar = llamable(N.pagar);
export const portal = llamable(N.portal);
export const servicios = llamable(async () => ({ correo: !!(await secreto('BREVO_KEY')), pagos: !!(await secreto('STRIPE_KEY')) }));
export const reel = onCall({ timeoutSeconds: 540, memory: '2GiB', cpu: 2, concurrency: 1 }, VID.reel);
export const procesarVideo = onCall({ timeoutSeconds: 540, memory: '4GiB', cpu: 2, concurrency: 1 }, VID.procesarVideo);
export const importarAnuncio = onCall({ timeoutSeconds: 120, memory: '1GiB' }, IMP.importarAnuncio);
export const stripeWebhook = onRequest({ timeoutSeconds: 30 }, N.webhookStripe);
export const alNuevoInteresado = onDocumentCreated({ document: 'inmobiliarias/{tid}/inmuebles/{iid}/interesados/{id}' }, N.alNuevoInteresado);
export const alNuevaVisita = onDocumentCreated({ document: 'inmobiliarias/{tid}/visitas/{id}' }, N.alNuevaVisita);
export const informeSemanal = onSchedule({ region: 'europe-west1', schedule: 'every monday 09:30', timeZone: 'Europe/Madrid', timeoutSeconds: 540 }, N.informesSemanales);
