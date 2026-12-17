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
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { db, FieldValue, logger, clienteGoogle } from './comun.js';

const HUELLAS = new Set(JSON.parse(readFileSync(new URL('./tarjetas-codigos.json', import.meta.url), 'utf8')));
const ACTIVAR = '/tarjeta/';
const huella = c => createHash('sha256').update('despegue-nfc:' + c).digest('hex');
export const limpiar = u => String(u || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
export const valido = c => /^[A-Z2-9]{8}$/.test(c) && HUELLAS.has(huella(c));
/* Válida si es de las 100 impresas o si la emitió el servidor al grabarla desde la app (modo NFC automático). */
async function esValida(c) {
  if (valido(c)) return true;
  if (!/^[A-Z2-9]{8}$/.test(c)) return false;
  return (await db.doc(`tarjetas/${c}`).get()).data()?.emitida === true;
}
const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function emitir() {
  for (let i = 0; i < 5; i++) {
    const b = randomBytes(8); const c = [...b].map(x => ALFA[x % 32]).join('');
    if (valido(c)) continue;
    try { await db.doc(`tarjetas/${c}`).create({ codigo: c, estado: 'nueva', emitida: true, creada: FieldValue.serverTimestamp(), escaneos: 0 }); return c; } catch { /* existe: otro intento */ }
  }
  throw new Error('No se pudo crear el código. Inténtalo de nuevo.');
}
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
  if (ruta.startsWith('/t/v/')) return vendedor(req, res, ruta);
  const m = ruta.match(/^\/t\/([A-Za-z0-9]{4,20})$/);
  const c = limpiar(m?.[1] || req.query.u || req.query.uid);
  const ir = u => res.redirect(302, u);
  if (!c) return ir(ACTIVAR);
  if (!(await esValida(c))) return ir(`${ACTIVAR}?u=${c}`);
  const ref = db.doc(`tarjetas/${c}`);
  const d = (await ref.get()).data();
  const estado = estadoDe(d), dest = destinoDe(d);
  await registrarEscaneo(ref, req.query.c, estado);
  if (estado === 'activa' && d?.por === 'vendedor' && d?.vendida !== true) { const r = await consumirPendiente(c); if (r) return ir(`${ACTIVAR}?u=${c}&lista=1`); }
  if ((estado === 'activa' || estado === 'pendiente') && dest) return ir(dest);
  if (estado === 'nueva') { const r = await consumirPendiente(c); if (r) return ir(`${ACTIVAR}?u=${c}&lista=1`); }
  return ir(`${ACTIVAR}?u=${c}`);
}

async function api(req, res) {
  if (req.method === 'GET') {
    const c = limpiar(req.query.uid || req.query.u);
    if (!(await esValida(c))) return res.json({ ok: false, status: 'desconocida' });
    const d = (await db.doc(`tarjetas/${c}`).get()).data();
    const estado = estadoDe(d), dest = destinoDe(d);
    return res.json({ ok: true, status: estado, dest: (estado === 'activa' || estado === 'pendiente') ? dest : '', negocio: estado === 'activa' ? (d?.negocio || '') : '' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido.' });
  let d;
  try { d = typeof req.body === 'string' ? JSON.parse(req.body) : (Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body); }
  catch { return res.json({ ok: false, error: 'Datos no válidos. Vuelve a intentarlo.' }); }
  const c = limpiar(d?.uid);
  if (!(await esValida(c))) return res.json({ ok: false, error: 'No reconocemos esta tarjeta. Vuelve a acercar el móvil a la tarjeta.' });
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

/* ───────────── Modo vendedor (despegue.io/vendedor) ─────────────
   Herramienta interna: negocios con ficha cerca, prioridad de visita y tarjeta preparada en la puerta.
   Clave: solo su huella con sal está aquí; la clave la tiene el titular.
   Tarjeta preparada: se guarda "vendedor/pendiente" (10 min). La siguiente tarjeta NUEVA que se toque queda
   enlazada a ese negocio (directo a la ventana de reseñas) y el vendedor ve la confirmación. */

const SAL = 'c483188ca32c5c2c';
const CLAVE = Buffer.from('ebb6cf921c3e963c60f928d671a4e32672f9a00d0c0ea92c008893dc913990c7', 'hex');
const claveOk = k => { const h = createHash('sha256').update(SAL + ':' + String(k || '').trim().toLowerCase()).digest(); return timingSafeEqual(h, CLAVE); };
const LIMITE_MES = 1000; // cupo gratis mensual de Google para Nearby/Text Search Enterprise: no generar coste
const TIPOS = {
  restauracion: ['restaurant', 'cafe', 'bar', 'bakery', 'meal_takeaway', 'ice_cream_shop'],
  belleza: ['hair_care', 'beauty_salon', 'nail_salon', 'barber_shop', 'spa'],
  salud: ['dentist', 'physiotherapist', 'veterinary_care', 'doctor', 'pharmacy'],
  motor: ['car_repair', 'car_wash', 'car_dealer'],
  tiendas: ['clothing_store', 'florist', 'pet_store', 'furniture_store', 'shoe_store', 'jewelry_store', 'book_store', 'hardware_store', 'electronics_store'],
  servicios: ['gym', 'real_estate_agency', 'laundry', 'lodging', 'travel_agency', 'insurance_agency']
};
TIPOS.todos = Object.values(TIPOS).flat();
const CAMPOS = ['id', 'displayName', 'formattedAddress', 'shortFormattedAddress', 'location', 'rating', 'userRatingCount', 'primaryTypeDisplayName', 'googleMapsUri', 'websiteUri', 'nationalPhoneNumber', 'internationalPhoneNumber', 'businessStatus'].map(c => 'places.' + c).join(',');

async function cupo() {
  const mes = new Date().toISOString().slice(0, 7), ref = db.doc(`vendedor/uso-${mes}`);
  return db.runTransaction(async t => { const n = ((await t.get(ref)).data()?.n || 0); if (n >= LIMITE_MES) return false; t.set(ref, { n: n + 1 }, { merge: true }); return true; });
}
async function places(metodo, cuerpo) {
  if (!(await cupo())) throw new Error('Llegaste a las 1.000 búsquedas gratis de este mes. El día 1 se reinicia.');
  const cl = await clienteGoogle();
  const r = await cl.request({ url: `https://places.googleapis.com/v1/places:${metodo}`, method: 'POST', data: cuerpo, validateStatus: () => true,
    headers: { 'X-Goog-FieldMask': CAMPOS, 'X-Goog-User-Project': 'despegue-labs', 'Content-Type': 'application/json' } });
  if (r.status !== 200) { logger.error('places', r.status, JSON.stringify(r.data).slice(0, 500)); throw new Error(r.status === 403 ? 'Google Maps aún no está activado en el proyecto.' : 'Google Maps no respondió (' + r.status + ').'); }
  return r.data.places || [];
}
function evaluar(p, nuestros) {
  const n = p.userRatingCount || 0, nota = p.rating || 0, motivos = []; let s = 0;
  if (n === 0) { s += 2; motivos.push('Sin reseñas: comprueba que el local existe'); } else if (n < 20) { s += 3; motivos.push(n === 1 ? 'Solo 1 reseña' : `Solo ${n} reseñas`); } else if (n < 60) { s += 2; motivos.push(`${n} reseñas, margen para crecer`); } else if (n < 150) s += 1;
  if (n >= 5 && nota && nota < 4.0) { s += 2; motivos.push(`Nota ${nota.toFixed(1).replace('.', ',')}`); } else if (n >= 5 && nota && nota < 4.4) { s += 1; motivos.push(`Nota mejorable (${nota.toFixed(1).replace('.', ',')})`); }
  if (!p.websiteUri) { s += 1; motivos.push('Sin web'); }
  if (n > 500) { s -= 2; motivos.push('Ya tiene muchas reseñas'); }
  const cliente = nuestros.get(p.id) || '';
  const prioridad = cliente ? 'cliente' : s >= 4 ? 'alta' : s >= 2 ? 'media' : 'baja';
  return { id: p.id, nombre: p.displayName?.text || '', direccion: p.shortFormattedAddress || p.formattedAddress || '', tipo: p.primaryTypeDisplayName?.text || '',
    lat: p.location?.latitude, lng: p.location?.longitude, nota, resenas: n, web: p.websiteUri || '', telefono: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
    maps: p.googleMapsUri || '', puntos: s, prioridad, motivos, tarjeta: cliente };
}
async function nuestrosPlaceIds() {
  const m = new Map(); (await db.collection('tarjetas').where('estado', '==', 'activa').get()).forEach(d => d.data().placeId && m.set(d.data().placeId, d.id)); return m;
}
const num = (v, a, b) => { const x = Number(v); return Number.isFinite(x) && x >= a && x <= b ? x : null; };

export async function vendedor(req, res, ruta) {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let b = req.body; try { if (typeof b === 'string') b = JSON.parse(b); else if (Buffer.isBuffer(b)) b = JSON.parse(b.toString('utf8')); } catch { b = {}; }
  b = b || {};
  if (!claveOk(req.get('x-clave') || b.clave)) return res.status(401).json({ ok: false, error: 'Clave incorrecta.' });
  const accion = ruta.slice('/t/v/'.length);
  try {
    if (accion === 'entrar') return res.json({ ok: true });
    if (accion === 'cerca' || accion === 'buscar') {
      const lat = num(b.lat, -90, 90), lng = num(b.lng, -180, 180);
      let lista;
      if (accion === 'cerca') {
        if (lat === null || lng === null) return res.json({ ok: false, error: 'No llegó tu ubicación.' });
        const radio = num(b.radio, 100, 3000) || 500;
        lista = await places('searchNearby', { includedTypes: TIPOS[b.tipo] || TIPOS.todos, maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'es', regionCode: 'ES',
          locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: radio } } });
      } else {
        const texto = txt(b.texto, 120); if (texto.length < 2) return res.json({ ok: false, error: 'Escribe el nombre del negocio.' });
        const c = { textQuery: texto, pageSize: 10, languageCode: 'es', regionCode: 'ES' };
        if (lat !== null && lng !== null) c.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 3000 } };
        lista = await places('searchText', c);
      }
      const nuestros = await nuestrosPlaceIds();
      const r = lista.filter(p => !p.businessStatus || p.businessStatus === 'OPERATIONAL').map(p => evaluar(p, nuestros));
      return res.json({ ok: true, negocios: r });
    }
    if (accion === 'preparar') {
      const placeId = txt(b.placeId, 300); if (!PLACE.test(placeId)) return res.json({ ok: false, error: 'Negocio no válido.' });
      const p = { placeId, negocio: txt(b.nombre, 120), direccion: txt(b.direccion, 200), maps: MAPS.test(String(b.maps || '')) ? txt(b.maps, 600) : '', telefono: txt(b.telefono, 40),
        nota: num(b.nota, 0, 5) || 0, resenas: num(b.resenas, 0, 1e7) || 0, hasta: Date.now() + 10 * 60 * 1000, creada: Date.now() };
      const codigo = limpiar(b.codigo);
      if (codigo) {
        if (!(await esValida(codigo))) return res.json({ ok: false, error: 'Ese código no es de nuestras tarjetas.' });
        const r = await asignar(codigo, p, { forzar: b.forzar === true, soloSinVender: true });
        return res.json(r);
      }
      await db.doc('vendedor/pendiente').set(p);
      return res.json({ ok: true, esperando: true });
    }
    if (accion === 'liberar') {
      const c = limpiar(b.codigo); if (!(await esValida(c))) return res.json({ ok: false, error: 'Código no válido.' });
      await db.doc(`tarjetas/${c}`).set({ estado: 'nueva', placeId: '', negocio: '', direccion: '', destino: '', telefono: '', vendida: false, por: 'vendedor', cliente: FieldValue.delete(), liberada: FieldValue.serverTimestamp() }, { merge: true });
      return res.json({ ok: true });
    }
    if (accion === 'emitir') return res.json({ ok: true, codigo: await emitir() });
    if (accion === 'nueva') {
      const placeId = txt(b.placeId, 300); if (!PLACE.test(placeId)) return res.json({ ok: false, error: 'Negocio no válido.' });
      const p = { placeId, negocio: txt(b.nombre, 120), direccion: txt(b.direccion, 200), maps: MAPS.test(String(b.maps || '')) ? txt(b.maps, 600) : '', telefono: txt(b.telefono, 40),
        nota: num(b.nota, 0, 5) || 0, resenas: num(b.resenas, 0, 1e7) || 0 };
      const codigo = await emitir(); const r = await asignar(codigo, p, {});
      return res.json(r.ok ? { ...r, url: 'https://despegue.io/t/' + codigo } : r);
    }
    if (accion === 'vender') { const c = limpiar(b.codigo); if (!(await esValida(c))) return res.json({ ok: false, error: 'Código no válido.' }); return res.json(await vender(c, b.vendida !== false)); }
    if (accion === 'cliente') {
      const c = limpiar(b.codigo); if (!(await esValida(c))) return res.json({ ok: false, error: 'Código no válido.' });
      const cl = { nombre: txt(b.nombre, 80), cargo: txt(b.cargo, 30), whatsapp: txt(b.whatsapp, 30), email: txt(b.email, 120), tarjetas: num(b.tarjetas, 1, 20) || 1,
        precio: num(b.precio, 0, 10000) || 0, quienFicha: txt(b.quienFicha, 30), interesGestion: txt(b.interes, 10), garantia: txt(b.garantia, 200), notas: txt(b.notas, 600),
        consiente: b.consiente === true, fecha: new Date().toISOString() };
      if (cl.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cl.email)) return res.json({ ok: false, error: 'Revisa el email.' });
      if (!cl.whatsapp && !cl.email) return res.json({ ok: false, error: 'Pon al menos un WhatsApp o un email.' });
      await db.doc(`tarjetas/${c}`).set({ cliente: cl }, { merge: true });
      const vs = await db.collection('ventas').where('codigo', '==', c).get(); let ultima = null;
      vs.forEach(d => { const f = d.data().fecha?.toMillis?.() || 0; if (!ultima || f > ultima.f) ultima = { ref: d.ref, f }; });
      const datos = { contacto: cl.nombre, cargo: cl.cargo, whatsapp: cl.whatsapp, email: cl.email, tarjetasVendidas: cl.tarjetas, precio: cl.precio, quienFicha: cl.quienFicha,
        interesGestion: cl.interesGestion, garantia: cl.garantia, notas: cl.notas, consiente: cl.consiente, estadoCRM: cl.interesGestion === 'Sí' ? 'auditoría pendiente' : 'tarjeta vendida' };
      if (ultima) await ultima.ref.set(datos, { merge: true }); else await db.collection('ventas').add({ fecha: FieldValue.serverTimestamp(), codigo: c, ...datos });
      return res.json({ ok: true });
    }
    if (accion === 'cancelar') { await db.doc('vendedor/pendiente').delete(); return res.json({ ok: true }); }
    if (accion === 'estado') {
      const d = (await db.doc('vendedor/pendiente').get()).data();
      return res.json({ ok: true, pendiente: d && d.hasta > Date.now() ? { negocio: d.negocio, hasta: d.hasta } : null, ultima: d?.asignadaA ? { codigo: d.asignadaA, negocio: d.negocio } : null });
    }
    if (accion === 'tarjetas') {
      const s = await db.collection('tarjetas').limit(300).get();
      const t = []; s.forEach(d => { const x = d.data(); t.push({ codigo: d.id, estado: estadoDe(x), negocio: x.negocio || '', direccion: x.direccion || x.ciudad || '', escaneos: x.escaneos || 0, vendida: esDeCliente(x), por: x.por || '', telefono: x.telefono || '', cliente: x.cliente || null,
        ultimo: x.ultimoEscaneo?.toDate ? x.ultimoEscaneo.toDate().toISOString() : (x.ultimoEscaneo || ''), asignada: x.asignada?.toDate ? x.asignada.toDate().toISOString() : '' }); });
      t.sort((a, b) => String(b.asignada || b.ultimo).localeCompare(String(a.asignada || a.ultimo)));
      return res.json({ ok: true, tarjetas: t.filter(x => x.estado !== 'nueva'), libres: t.filter(x => x.estado === 'nueva').length, total: HUELLAS.size - 1 });
    }
    return res.status(404).json({ ok: false, error: 'Acción desconocida.' });
  } catch (e) { logger.error('vendedor', accion, e.message); return res.json({ ok: false, error: e.message || 'Error del servidor.' }); }
}

/* Una tarjeta es de un cliente (no se reutiliza sola) si se marcó vendida o si la activó el propio cliente. */
const esDeCliente = x => !!x && (x.vendida === true || (x.por !== 'vendedor' && x.estado && x.estado !== 'nueva'));
async function asignar(codigo, p, { forzar = false, soloSinVender = false } = {}) {
  const ref = db.doc(`tarjetas/${codigo}`);
  return db.runTransaction(async t => {
    const x = (await t.get(ref)).data();
    const ocupada = { ok: false, ocupada: true, negocio: x?.negocio || '', error: `Esta tarjeta ya es de ${x?.negocio || 'otro negocio'}.` };
    if (esDeCliente(x) && x.placeId !== p.placeId && !forzar) return ocupada;
    if (x && x.placeId && x.placeId !== p.placeId && !forzar && !soloSinVender) return ocupada;
    t.set(ref, { codigo, estado: 'activa', placeId: p.placeId, negocio: p.negocio, direccion: p.direccion, destino: p.maps, telefono: p.telefono,
      nota: p.nota || 0, resenas: p.resenas || 0, asignada: FieldValue.serverTimestamp(), por: 'vendedor', vendida: false, escaneos: x?.escaneos || 0 }, { merge: true });
    return { ok: true, codigo, negocio: p.negocio };
  });
}
async function vender(codigo, si) {
  const ref = db.doc(`tarjetas/${codigo}`);
  return db.runTransaction(async t => {
    const x = (await t.get(ref)).data();
    if (!x || !x.placeId) return { ok: false, error: 'Esa tarjeta no tiene negocio.' };
    t.set(ref, { vendida: si, vendidaEn: si ? FieldValue.serverTimestamp() : null }, { merge: true });
    if (si && x.vendida !== true) t.create(db.collection('ventas').doc(), { fecha: FieldValue.serverTimestamp(), codigo, placeId: x.placeId, negocio: x.negocio || '', direccion: x.direccion || '',
      telefono: x.telefono || '', notaAlVender: x.nota || 0, resenasAlVender: x.resenas || 0, estadoCRM: 'tarjeta vendida', notas: '' });
    return { ok: true };
  });
}

/* Llamada desde GET /t/<código> para una tarjeta nueva: si el vendedor tiene una tarjeta preparada, se enlaza aquí. */
export async function consumirPendiente(codigo) {
  const ref = db.doc('vendedor/pendiente');
  const p = await db.runTransaction(async t => { const d = (await t.get(ref)).data(); if (!d || !(d.hasta > Date.now())) return null; t.set(ref, { hasta: 0, asignadaA: codigo }, { merge: true }); return d; });
  if (!p) return null;
  const r = await asignar(codigo, p, { soloSinVender: true });
  return r.ok ? r : null;
}
