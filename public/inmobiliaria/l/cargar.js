/* Landing real de cada inmueble: lee /publico/{slug} en Firestore y la pinta con la plantilla estándar (demo/landing.js).
   Los formularios de visita y oferta crean el interesado directamente en el panel del asesor (reglas validadas en Firestore). */
const V = '11.0.2';
const fb = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
const cfg = await fetch('/__/firebase/init.json').then(r => r.json());
const db = fs.getFirestore(fb.initializeApp(cfg));
const num = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n || 0));
const dinero = (n, m) => m === 'USD' ? `$${num(n)} USD` : `${num(n)} €`;
const slug = (new URLSearchParams(location.search).get('s') || location.pathname.split('/l/')[1] || '').replace(/\/.*$/, '');

const AMB = {
  fachada: ['Fachada', 'La llegada', 'Así te recibe cada día.', ['elevar']],
  sala: ['Sala', 'La sala', 'Luz natural y espacio para reunir a los tuyos.', ['deslizar', 'acercar']],
  comedor: ['Comedor', 'El comedor', 'Sobremesas largas y conversaciones que no terminan.', ['orbita']],
  cocina: ['Cocina', 'La cocina', 'Pensada para cocinar con calma y recibir con estilo.', ['acercar']],
  habitacion: ['Habitación', 'Habitación', 'Calma al final del día.', ['revelar', 'acercar', 'deslizar-izq', 'inclinar']],
  bano: ['Baño', 'Baño', 'Acabados limpios y luminosos.', ['inclinar', 'deriva']],
  terraza: ['Terraza', 'La terraza', 'Tu lugar favorito para el atardecer.', ['panoramica']],
  vista: ['Vista', 'La vista', 'Lo que verás cada mañana.', ['panoramica']],
  piscina: ['Piscina', 'La piscina', 'Fines de semana sin salir de casa.', ['alejar']],
  jardin: ['Jardín', 'El jardín', 'Verde y aire libre a tu alcance.', ['alejar']],
  otro: ['Detalle', 'Un detalle', 'Cada espacio, pensado.', ['deriva']]
};
function escenas(fotos) {
  const cuenta = {};
  return fotos.map((f, i) => {
    const a = AMB[f.ambiente] ? f.ambiente : (i === 0 ? 'sala' : 'otro');
    const [et, tit, tx, movs] = AMB[a]; cuenta[a] = (cuenta[a] || 0) + 1; const n = cuenta[a];
    let titulo = tit;
    if (a === 'habitacion') titulo = n === 1 ? 'Habitación principal' : `Habitación ${n}`;
    else if (a === 'bano') titulo = n === 1 ? 'Baño principal' : `Baño ${n}`;
    else if (a === 'otro' && n > 1) titulo = `Detalle ${n}`;
    else if (n > 1) titulo = `${tit} · ${n}`;
    return { foto: f.src, grande: f.src, ambiente: a, etiqueta: et, titulo, texto: tx, mov: movs[(n - 1) % movs.length] };
  });
}
function noPublicada() {
  document.body.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;font-family:Geist,system-ui;background:#F4EFE6;color:#0E1838"><div><h1 style="font:400 40px/1.1 'Instrument Serif',Georgia,serif;margin:0 0 10px">Este inmueble ya no está publicado</h1><p>Puede que se haya vendido o que el enlace esté incompleto.</p></div></main>`;
}
// El servidor entrega los datos dentro de la página cuando las fotos están en Storage: cero esperas.
let p = window.__PUB?.p || null, fotos = window.__PUB?.fotos || null;
if (!p) {
  try { const d = slug ? await fs.getDoc(fs.doc(db, 'publico', slug)) : null; p = d && d.exists() ? d.data() : null; } catch (e) { p = null; }
}
if (!p) { noPublicada(); throw new Error('landing no publicada'); }
if (!fotos) fotos = (await fs.getDocs(fs.query(fs.collection(db, 'publico', slug, 'fotos'), fs.orderBy('orden')))).docs.map(d => d.data());
const [zona, ciudad] = String(p.zona || '').split(',').map(t => t.trim());
const tipo = /apartamento|piso|ático|atico|dúplex|duplex|casa|chalet|estudio|local|oficina|terreno|quinta|townhouse|penthouse|galpón|galpon/i.exec(p.titulo || '')?.[0] || 'Inmueble';
const Tipo = tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase();
const cifras = [p.m2 && [num(p.m2), 'm²'], p.hab && [p.hab, 'habitaciones'], p.banos && [p.banos, 'baños']].filter(Boolean);
const D = {
  titulo: p.titulo, tipo: Tipo, operacion: p.operacion === 'alquiler' ? 'en alquiler' : 'en venta', ubicacion: p.zona, zona: zona || p.zona, ciudad: ciudad || '',
  precio: dinero(p.precio, p.moneda) + (p.operacion === 'alquiler' ? ' / mes' : ''), precio_num: p.precio, moneda: p.moneda || 'USD', codigo: p.codigo || '',
  descripcion: p.descripcion || '', caracteristicas: [...cifras.map(([v, k]) => `${v} ${k}`), ...(p.destacados || [])],
  ficha: [p.m2 && ['Superficie', `${num(p.m2)} m²`], p.hab && ['Habitaciones', p.hab], p.banos && ['Baños', p.banos], ['Tipo', Tipo], ['Disponibilidad', p.disponibilidad || 'Disponible'], p.codigo && ['Código', p.codigo]].filter(Boolean),
  cifras, escenas: escenas(fotos), video: p.video || null, poster: null,
  // Recorrido virtual: el 360° propio si existe; si no, el recorrido con las fotos del inmueble (desde 3 fotos).
  tour: p.tour || (fotos.length >= 3 ? `/inmobiliaria/recorrido/?s=${slug}` : null), endpoints: {},
  asesor: { nombre: p.asesorNombre || '', telefono: p.asesorTel || '', whatsapp: String(p.asesorTel || '').replace(/\D/g, '') || null, email: null },
  inmobiliaria: { nombre: p.agencia || '' }, musica: null, correo_piloto: null
};
document.getElementById('datos').textContent = JSON.stringify(D);
const meta = (k, v, prop) => { const m = document.createElement('meta'); m.setAttribute(prop ? 'property' : 'name', k); m.content = v; document.head.appendChild(m); };
document.title = `${p.titulo} · ${D.precio}`;
if (!document.querySelector('meta[property="og:title"]')) { meta('og:title', `${p.titulo} — ${D.precio}`, true); meta('og:description', `${Tipo} ${D.operacion} en ${p.zona}`, true); }

window.despegueEnviar = async (tipoForm, datos) => {
  const d = { nombre: String(datos.nombre || '').trim().slice(0, 80), origen: 'Landing', estado: 'Nuevo', slug, consentimiento: true, creado: fs.serverTimestamp(), interes: tipoForm === 'oferta' ? 'oferta' : 'visita' };
  if (datos.telefono) d.telefono = String(datos.telefono).trim().slice(0, 30);
  if (datos.email) d.email = String(datos.email).trim().slice(0, 120);
  if (tipoForm === 'oferta') {
    d.oferta = Number(datos.monto) || 0;
    d.mensaje = [`Forma de pago: ${datos.forma_pago || '—'}`, `Plazo propuesto: ${datos.plazo || '—'} días`, datos.condiciones].filter(Boolean).join('. ').slice(0, 1000);
  } else if (datos.mensaje) d.mensaje = String(datos.mensaje).trim().slice(0, 1000);
  await fs.addDoc(fs.collection(db, 'inmobiliarias', p.tid, 'inmuebles', p.iid, 'interesados'), d);
};
const s = document.createElement('script'); s.src = '/inmobiliaria/demo/landing.js'; document.body.appendChild(s);
