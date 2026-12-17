/* Tarjetas NFC de reseñas (Despegue Labs).
   El chip lleva grabado https://despegue.io/t/<CÓDIGO> (8 caracteres, alfabeto sin 0/O/1/I).
   - Solo existen los códigos cuya huella está en tarjetas-codigos.json (el código real no está en el repositorio).
   - GET /t/<CÓDIGO>: tarjeta activa o pendiente → 302 directo a Google; nueva → página de activación; desconocida → aviso.
   - GET /t/api?uid=<CÓDIGO>: estado para la página de activación.
   - POST /t/api: activación (solo una vez por tarjeta). Destino solo a Google Maps.
   Firestore (solo servidor; las reglas no dan acceso a clientes):
     tarjetas/{código}        estado, negocio, ciudad, destino, placeId, activada, escaneos, ultimoEscaneo
     tarjetas/{código}/escaneos/{auto}
     activaciones/{auto}      datos del formulario + puntuación del lead
   Para pasar una tarjeta a "activa" (directo a la ventana de reseña): poner el campo placeId en tarjetas/{código}. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { db, FieldValue, logger } from './comun.js';

const HUELLAS = new Set(JSON.parse(readFileSync(new URL('./tarjetas-codigos.json', import.meta.url), 'utf8')));
const ACTIVAR = '/tarjeta/';
const huella = c => createHash('sha256').update('despegue-nfc:' + c).digest('hex');
export const limpiar = u => String(u || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
export const valido = c => /^[A-Z2-9]{8}$/.test(c) && HUELLAS.has(huella(c));
const MAPS = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.page|(www\.)?google\.[a-z.]{2,6}\/maps|maps\.google\.[a-z.]{2,6})(\/|\?|$)/i;
const PLACE = /^[A-Za-z0-9_-]{10,300}$/;

function destinoDe(d) {
  if (d?.placeId && PLACE.test(d.placeId)) return 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(d.placeId);
  if (d?.destino && MAPS.test(d.destino)) return d.destino;
  return '';
}
function estadoDe(d) {
  if (!d) return 'nueva';
  if (d.estado === 'bloqueada') return 'bloqueada';
  if (d.placeId && PLACE.test(d.placeId)) return 'activa';
  return d.estado || 'nueva';
}
async function registrarEscaneo(ref, c, estado) {
  try {
    await ref.set({ escaneos: FieldValue.increment(1), ultimoEscaneo: FieldValue.serverTimestamp() }, { merge: true });
    await ref.collection('escaneos').add({ fecha: FieldValue.serverTimestamp(), estado, contador: String(c || '').slice(0, 12) });
  } catch (e) { logger.warn('escaneo', e.message); }
}
function puntuar(d) {
  let p = 0;
  if (d.owner === 'Nadie') p += 3; else if (d.owner === 'Yo') p += 2;
  if (d.growth === 'Sí') p += 3; else if (d.growth === 'Quizás') p += 1;
  if (d.call === 'Sí') p += 3;
  let prio = p >= 7 ? 'LLAMAR esta semana' : (p >= 4 ? 'WhatsApp' : 'Solo emails');
  if (d.call !== 'Sí' && prio === 'LLAMAR esta semana') prio = 'WhatsApp';
  return [p, prio];
}
const txt = (v, n) => String(v ?? '').trim().slice(0, n);

/** /t, /t/<código>, /t/api */
export async function servirTarjeta(req, res, ruta) {
  res.set('Cache-Control', 'no-store');
  if (ruta === '/t/api') return api(req, res);
  const m = ruta.match(/^\/t\/([A-Za-z0-9]{4,20})$/);
  const c = limpiar(m?.[1] || req.query.u || req.query.uid);
  const ir = u => res.redirect(302, u);
  if (!c) return ir(ACTIVAR);
  if (!valido(c)) return ir(`${ACTIVAR}?u=${c}`);
  const ref = db.doc(`tarjetas/${c}`);
  const d = (await ref.get()).data();
  const estado = estadoDe(d), dest = destinoDe(d);
  await registrarEscaneo(ref, req.query.c, estado);
  if ((estado === 'activa' || estado === 'pendiente') && dest) return ir(dest);
  return ir(`${ACTIVAR}?u=${c}`);
}

async function api(req, res) {
  if (req.method === 'GET') {
    const c = limpiar(req.query.uid || req.query.u);
    if (!valido(c)) return res.json({ ok: false, status: 'desconocida' });
    const d = (await db.doc(`tarjetas/${c}`).get()).data();
    const estado = estadoDe(d), dest = destinoDe(d);
    return res.json({ ok: true, status: estado, dest: (estado === 'activa' || estado === 'pendiente') ? dest : '' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido.' });
  let d;
  try { d = typeof req.body === 'string' ? JSON.parse(req.body) : (Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body); }
  catch { return res.json({ ok: false, error: 'Datos no válidos. Vuelve a intentarlo.' }); }
  const c = limpiar(d?.uid);
  if (!valido(c)) return res.json({ ok: false, error: 'No reconocemos esta tarjeta. Vuelve a acercar el móvil a la tarjeta.' });
  if (d.privacy !== true) return res.json({ ok: false, error: 'Falta aceptar la política de privacidad.' });
  const f = {
    business: txt(d.business, 120), city: txt(d.city, 80), maps: txt(d.maps, 600), name: txt(d.name, 80),
    phone: txt(d.phone, 30), email: txt(d.email, 120), owner: txt(d.owner, 20), growth: txt(d.growth, 20), call: txt(d.call, 10),
    marketing: d.marketing === true
  };
  if (f.business.length < 2 || f.city.length < 2) return res.json({ ok: false, error: 'Escribe el nombre del negocio y la ciudad.' });
  if (f.name.length < 2) return res.json({ ok: false, error: 'Escribe tu nombre.' });
  if (f.phone.replace(/\D/g, '').length < 9) return res.json({ ok: false, error: 'Revisa el WhatsApp, con prefijo.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return res.json({ ok: false, error: 'Revisa el email.' });
  if (f.maps && !MAPS.test(f.maps)) return res.json({ ok: false, error: 'Ese enlace no es de Google Maps. Cópialo desde el botón «Compartir» de tu ficha.' });
  const destino = f.maps || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(f.business + ' ' + f.city));
  const [puntos, prioridad] = puntuar(f);
  const ref = db.doc(`tarjetas/${c}`);
  try {
    const ok = await db.runTransaction(async t => {
      const x = (await t.get(ref)).data();
      if (x && x.estado && x.estado !== 'nueva') return false;
      t.set(ref, { codigo: c, estado: 'pendiente', negocio: f.business, ciudad: f.city, destino, placeId: '', activada: FieldValue.serverTimestamp(), escaneos: x?.escaneos || 0 }, { merge: true });
      t.create(db.collection('activaciones').doc(), { fecha: FieldValue.serverTimestamp(), codigo: c, negocio: f.business, ciudad: f.city, maps: f.maps,
        nombre: f.name, whatsapp: f.phone, email: f.email, quienGestiona: f.owner || '—', quiereMasClientes: f.growth || '—', llamar: f.call || '—',
        puntos, prioridad, aceptaNovedades: f.marketing, aceptaPrivacidad: true, estadoCRM: 'nuevo', precioMensual: '', notas: '' });
      return true;
    });
    if (!ok) return res.json({ ok: false, error: 'Esta tarjeta ya está activada. Escríbenos por WhatsApp si necesitas cambiarla.' });
    logger.info('tarjeta activada', c, f.business, f.city, prioridad);
    return res.json({ ok: true });
  } catch (e) {
    logger.error('activar', e);
    return res.json({ ok: false, error: 'Error del servidor. Inténtalo de nuevo en un minuto.' });
  }
}
