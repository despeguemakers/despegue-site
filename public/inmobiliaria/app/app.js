/* Despegue Inmobiliario · aplicación real (diseño v4.2) sobre Firebase.
   Auth (correo o Google) · Firestore en Madrid con reglas por inmobiliaria · Storage para fotos y videos.
   La configuración pública se lee de /__/firebase/init.json (Firebase Hosting), sin claves en el código. */
const V_SDK = '11.0.2';
const fb = await import(`https://www.gstatic.com/firebasejs/${V_SDK}/firebase-app.js`);
const fa = await import(`https://www.gstatic.com/firebasejs/${V_SDK}/firebase-auth.js`);
const fs = await import(`https://www.gstatic.com/firebasejs/${V_SDK}/firebase-firestore.js`);
const fst = await import(`https://www.gstatic.com/firebasejs/${V_SDK}/firebase-storage.js`);

const cfg = await fetch('/__/firebase/init.json').then(r => r.json());
const app = fb.initializeApp(cfg);
const auth = fa.getAuth(app);
auth.languageCode = 'es';
const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
let storage = null; try { storage = fst.getStorage(app); } catch (e) { storage = null; }
const ffn = await import(`https://www.gstatic.com/firebasejs/${V_SDK}/firebase-functions.js`);
const servidor = (nombre, datos) => ffn.httpsCallable(ffn.getFunctions(app, 'europe-southwest1'), nombre)(datos).then(r => r.data);

/* ============ Utilidades ============ */
const P = {
  hoy: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  casas: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 20v-10"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  escuela: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  torre: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.5 2 4.5 4.5"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>', atras: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', play: '<path d="M8 5.5v13l11-6.5z"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lupa: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  chispa: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  subir: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  avion: '<path d="M2 16l20-8-6 12-3-5z"/><path d="M13 15l-4 4v-6"/>',
  alerta: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  cubo: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12L3 7"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
  enviar: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
  wa: '<path d="M20.5 3.5A11 11 0 0 0 3.3 17.2L2 22l4.9-1.3A11 11 0 0 0 20.5 3.5z"/><path d="M8.5 8.5c.5 2.5 2.5 5 5 6l1.5-1.5 2.5 1-1 2c-4 0-9-5-9-9l2-1 1 2.5z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  foto: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
  grabar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
  diana: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'
};
const I = (n, c = '') => `<svg class="ico ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
const num = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n || 0));
const eur = (n, m = 'EUR') => m === 'USD' ? '$' + num(n) : num(n) + ' €';
/* Suma por moneda: «12.125 € · $9.250» (nunca mezcla euros con dólares). */
const total = (lista, f) => { const t = {}; lista.forEach(x => { const m = x.moneda || 'EUR'; t[m] = (t[m] || 0) + f(x); }); const k = Object.keys(t); return k.length ? k.map(m => eur(t[m], m)).join(' · ') : eur(0); };
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aviso = t => { const a = $('#aviso'); a.innerHTML = I('check') + esc(t); a.classList.add('ver'); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove('ver'), 2800); };
const hoyClave = () => new Date().toISOString().slice(0, 10);
const tel = t => String(t || '').replace(/[^\d]/g, '');
const waLink = (txt, telefono) => 'https://wa.me/' + (tel(telefono) || '') + '?text=' + encodeURIComponent(txt);
const tono = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return `linear-gradient(135deg,hsl(${(h % 50) + 25} 28% 72%),hsl(${(h % 50) + 25} 22% 38%))`; };
const diasDesde = ts => ts ? Math.floor((Date.now() - (ts.toMillis ? ts.toMillis() : ts)) / 864e5) : 0;
const leerLocal = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/* ============ Dominio ============ */
const ETAPAS = ['Contrato', 'Producción', 'Lanzamiento', 'Demanda', 'Cierre'];
const QUE_ES = ['Firma del propietario: tu comisión queda blindada.', 'Con 6 a 10 buenas fotos ya tienes landing. Video y 360° la hacen más fuerte.', 'Landing, portales y redes: tu inmueble se ve.', 'Interesados, visitas y ofertas: la demanda trabaja.', 'Arras, notaría y cobro: el inmueble despega.'];
const PASOS = [
  ['Contrato enviado al propietario', 'Contrato firmado'],
  ['Fotos del inmueble subidas', 'Fotos 360° o de giro de cada ambiente', 'Video de recorrido grabado'],
  ['Landing publicada', 'Video principal publicado', 'Publicado en portales'],
  ['Primeras 3 visitas realizadas', 'Informe semanal enviado al propietario', 'Oferta recibida'],
  ['Arras firmadas', 'Fecha de notaría confirmada', 'Factura de honorarios emitida']
];
const ACCION = { 'Contrato enviado al propietario': 'Envía el contrato al propietario', 'Contrato firmado': 'Consigue la firma del contrato', 'Fotos del inmueble subidas': 'Sube las fotos', 'Fotos 360° o de giro de cada ambiente': 'Haz las fotos 360° de cada ambiente', 'Video de recorrido grabado': 'Graba el video de recorrido', 'Landing publicada': 'Publica la landing', 'Video principal publicado': 'Publica el video principal', 'Publicado en portales': 'Publica en portales', 'Primeras 3 visitas realizadas': 'Consigue las 3 primeras visitas', 'Informe semanal enviado al propietario': 'Envía el informe semanal al propietario', 'Oferta recibida': 'Consigue una oferta', 'Arras firmadas': 'Firma las arras', 'Fecha de notaría confirmada': 'Confirma la fecha de notaría', 'Factura de honorarios emitida': 'Emite la factura de honorarios' };
const SIGUIENTE = ['Conseguir la firma del contrato', 'Subir las fotos del inmueble', 'Publicar la landing y el video', 'Agendar visitas con los interesados', 'Cerrar arras y notaría'];
const FAQ = ['¿Por qué se vende?', '¿Cuánto paga de comunidad e IBI?', '¿Cuántos metros útiles tiene?', '¿Qué orientación y cuánta luz tiene?', '¿Cómo es vivir en el barrio?', '¿Qué hay cerca: metro, colegios, compras?', '¿Necesita reforma?', '¿Tiene garaje y trastero?', '¿Qué calefacción y aire tiene?', '¿Qué gastos tiene comprarlo?', '¿El precio es negociable?', '¿Cuándo estaría disponible?', '¿Se puede financiar?', '¿Qué es lo que más me gusta de él?', '¿Cómo agendo una visita?'];
const DISP = ['Disponible', 'Reservado', 'Vendido'];
const AMBIENTES = [['fachada', 'Fachada'], ['sala', 'Sala'], ['comedor', 'Comedor'], ['cocina', 'Cocina'], ['habitacion', 'Habitación'], ['bano', 'Baño'], ['terraza', 'Terraza'], ['vista', 'Vista'], ['piscina', 'Piscina'], ['jardin', 'Jardín'], ['otro', 'Otro']];
const EST_V = { subiendo: ['', 'Subiendo…'], procesando: ['', 'Editando automáticamente…'], edicion: ['', 'Pendiente de edición'], listo: ['av', 'Editado · listo'], pub: ['ok', 'Publicado'], error: ['mal', 'No se pudo editar'] };
const SEGUIMIENTO = [
  ['Primer contacto (en 5 min)', 'Hola {n}, soy {a} y llevo la venta del {t}. ¡Gracias por escribir! ¿Te viene bien verlo esta semana? Te propongo dos horarios y te envío el recorrido.'],
  ['Día 2 · sin respuesta', 'Hola {n}, te escribo de nuevo por el {t}. Grabé un video respondiendo las dudas más comunes. ¿Te lo paso?'],
  ['Tras la visita', 'Hola {n}, gracias por venir a ver el {t}. ¿Qué es lo que más te gustó y qué te frena? Si quieres, te preparo los números de la hipoteca.'],
  ['Nueva información', 'Hola {n}, novedad en el {t}: hay movimiento con el precio. ¿Lo hablamos?'],
  ['Reactivar (frío)', 'Hola {n}, sigo con tu búsqueda en mente. Ha entrado un inmueble que encaja con lo que me contaste. ¿Te enseño un video de 30 segundos?']
];
const AL_PROP = [
  ['Informe con datos y propuesta de ajuste', 'Hola {p}, te paso el resumen del {t}: {v} vistas, {i} interesados y {vi} visitas. Los compradores filtran en los portales por tramos de precio; si ajustamos para entrar en el tramo inferior, aparecemos en muchas más búsquedas. Te propongo probarlo 2 semanas y medir. ¿Lo vemos?'],
  ['Presentar una oferta', 'Hola {p}, tenemos una oferta por el {t}. Te la envío por escrito con precio, forma de pago y plazos. Mi recomendación es responder antes de 48 horas para no enfriar al comprador.'],
  ['Pedir la exclusiva', 'Hola {p}, con la exclusiva puedo invertir en el {t}: video profesional, recorrido 3D, campaña en redes e informe semanal. Un solo interlocutor y un precio coherente en todos los portales. ¿Te envío el contrato para firmarlo desde el móvil?']
];
const ESTRATEGIA = [
  ['diana', 'Entrar en el tramo de precio inferior', 'Los compradores filtran por tramos en los portales. Un ajuste pequeño puede ponerte en muchas más búsquedas.', 'Proponer al propietario', 'prop'],
  ['video', 'Completar las 15 preguntas en video', 'Cada pregunta respondida es una duda menos en la visita y un comprador mejor filtrado.', 'Ir al reto', 'videos'],
  ['wa', 'Seguimiento a todos los interesados esta semana', 'Ningún interesado debería pasar 48 horas sin noticias tuyas.', 'Ver interesados', 'int'],
  ['mail', 'Campaña a tu base de compradores', 'Envía el inmueble a quien ya busca en esa zona (complemento de email marketing).', 'Ver difusión', 'dif']
];

/* ============ Estado ============ */
const S = { user: null, perfil: null, tid: null, inmo: null, miembro: null, inm: [], videos: {}, interesados: {}, fotos: {}, privado: {}, miembros: [], visitas: [], invitaciones: [], servicios: null, listo: false };
let desuscribir = [];
const limpiar = () => { desuscribir.forEach(f => f && f()); desuscribir = []; };
const reparto = () => (S.inmo?.reparto ?? 50) / 100;
const comision = x => x.operacion === 'alquiler' ? x.precio * reparto() : x.precio * (x.pct || 0) / 100 * reparto();
const haceCuanto = f => { const m = Math.round((Date.now() - f.getTime()) / 6e4); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
const misInm = () => S.inm.filter(x => x.asesor === S.user.uid);
const nuevosDe = id => (S.interesados[id] || []).filter(d => d.estado === 'Nuevo');
const activos = () => misInm().filter(x => x.disponibilidad !== 'Vendido');
const enJuego = () => activos().reduce((a, x) => a + comision(x), 0);
const enJuegoTxt = () => total(activos(), comision);
const inmDe = id => (S.inmTodos || S.inm).find(y => y.id === id);
const esAdmin = () => S.miembro?.rol === 'admin';
const nombreCorto = () => (S.perfil?.nombre || S.user?.displayName || 'asesor').split(' ')[0];
const rellenar = (t, x, n) => t.replaceAll('{n}', n || '').replaceAll('{t}', (x.titulo || '').replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase())).replaceAll('{p}', S.privado[x.id]?.nombre || '').replaceAll('{a}', S.perfil?.nombre || '').replaceAll('{v}', (x.metricas?.vistas || 0).toLocaleString('es-ES')).replaceAll('{i}', x.metricas?.interesados || 0).replaceAll('{vi}', x.metricas?.visitas || 0);
const refInm = id => fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', id);

function suscribirInmuebles() {
  const q = fs.query(fs.collection(db, 'inmobiliarias', S.tid, 'inmuebles'), fs.orderBy('creado', 'desc'));
  desuscribir.push(fs.onSnapshot(q, snap => {
    S.inmTodos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    S.inm = S.inmTodos.filter(x => !x.demo);          // las demos de prospección no ensucian la cartera ni «Hoy»
    S.demos = S.inmTodos.filter(x => x.demo);
    S.listo = true;
    (esAdmin() ? S.inmTodos : S.inm.filter(x => x.asesor === S.user.uid)).forEach(x => suscribirDetalle(x.id));
    render();
  }, e => { console.error(e); aviso('No se pudieron cargar los inmuebles'); }));
}
const subsDetalle = {};
function suscribirDetalle(id) {
  if (subsDetalle[id]) return;
  const x = inmDe(id); if (!x) return;
  const base = ['inmobiliarias', S.tid, 'inmuebles', id];
  subsDetalle[id] = [
    fs.onSnapshot(fs.query(fs.collection(db, ...base, 'videos'), fs.orderBy('creado', 'desc')), s => { S.videos[id] = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }),
    fs.onSnapshot(fs.query(fs.collection(db, ...base, 'interesados'), fs.orderBy('creado', 'desc')), s => {
      const primera = !(id in S.interesados);
      S.interesados[id] = s.docs.map(d => ({ id: d.id, ...d.data() }));
      if (!primera) s.docChanges().filter(c => c.type === 'added' && c.doc.data().origen === 'Landing' && !c.doc.metadata.hasPendingWrites).forEach(c => aviso(`Nuevo interesado desde la landing: ${c.doc.data().nombre} · ${inmDe(id)?.titulo || ''}`));
      render(); }),
    fs.onSnapshot(fs.query(fs.collection(db, ...base, 'fotos'), fs.orderBy('orden')), s => { S.fotos[id] = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); migrarFotos(id); })
  ];
  if (x.asesor === S.user.uid || esAdmin()) {
    subsDetalle[id].push(fs.onSnapshot(fs.doc(db, ...base, 'privado', 'propietario'), d => { S.privado[id] = d.exists() ? d.data() : {}; }, () => {}));
  }
  desuscribir.push(() => { (subsDetalle[id] || []).forEach(f => f()); delete subsDetalle[id]; });
}

/* ============ Hojas (modales) ============ */
let ultimoFoco = null;
function hoja(html, activar) {
  const h = $('#hoja'); ultimoFoco = document.activeElement;
  h.querySelector('.panel').innerHTML = `<div class="agarre"></div>${html}`; h.hidden = false; document.body.style.overflow = 'hidden';
  h.onclick = e => { if (e.target === h) cerrarHoja(); };
  h.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrarHoja);
  activar && activar(h);
  const f = h.querySelector('input,textarea,button.btn.prim'); f && f.focus();
}
function cerrarHoja() { $('#hoja').hidden = true; document.body.style.overflow = ''; ultimoFoco?.focus?.(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#hoja').hidden) cerrarHoja(); });
const pista = (e, grande) => `<div class="pista ${grande ? 'grande' : ''}" role="img" aria-label="Etapa ${e + 1} de 5: ${ETAPAS[e]}">${ETAPAS.map((_, i) => `<i class="${i < e ? 'ok' : i === e ? 'act' : ''}"></i>`).join('')}</div>
 <div class="pista-et ${grande ? 'grande' : ''}" aria-hidden="true">${ETAPAS.map((n, i) => `<span class="${i === e ? 'act' : ''}">${n}</span>`).join('')}</div>`;

/* ============ Acceso ============ */
const ERRORES = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/user-not-found': 'No hay ninguna cuenta con ese correo.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Entra con ella.', 'auth/weak-password': 'La contraseña debe tener al menos 8 caracteres.',
  'auth/invalid-email': 'Ese correo no parece válido.', 'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de terminar.',
  'auth/popup-blocked': 'Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.', 'auth/too-many-requests': 'Demasiados intentos. Espera un minuto.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet.'
};
let modoAcceso = new URLSearchParams(location.search).has('registro') ? 'registro' : 'entrar';
function pantallaAcceso(err = '') {
  if (!err && sessionStorage.getItem('inv')) err = 'Te han invitado a un equipo: entra con el correo al que llegó la invitación.';
  document.body.classList.add('fuera');
  $('#raiz').hidden = true; $('#abajo').hidden = true; $('#rail').hidden = true;
  const b = $('#bienvenida'); b.hidden = false;
  const reg = modoAcceso === 'registro';
  b.innerHTML = `<div class="bv vista acceso">
   <span class="eyebrow">Despegue Inmobiliario</span>
   <h1>${reg ? 'Crea tu <em>acceso.</em>' : 'Bienvenido <em>de nuevo.</em>'}</h1>
   <p>${reg ? 'En 3 minutos tienes tu primer inmueble con contrato, landing y plan de videos.' : 'Entra para ver tu siguiente movimiento.'}</p>
   <button class="btn google" id="google"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.4v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.2z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg> Continuar con Google</button>
   <div class="o"><span>o con tu correo</span></div>
   <form id="fAcceso" novalidate>
    ${reg ? `<label class="campo"><span>Tu nombre</span><input id="nom" autocomplete="name" required></label>` : ''}
    <label class="campo"><span>Correo</span><input id="email" type="email" autocomplete="email" required></label>
    <label class="campo"><span>Contraseña</span><input id="pass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="8" required></label>
    <p class="error" role="alert">${esc(err)}</p>
    <button class="btn oro ancho" type="submit">${reg ? 'Crear mi cuenta' : 'Entrar'} ${I('flecha')}</button>
   </form>
   <div class="pie-acceso">${reg ? '¿Ya tienes cuenta? <button class="enlace-claro" id="cambiar">Entrar</button>' : '¿Primera vez? <button class="enlace-claro" id="cambiar">Crea tu cuenta gratis</button> · <button class="enlace-claro" id="olvido">Olvidé mi contraseña</button>'}</div>
   <p class="legal">Al continuar aceptas los <a href="/terminos-y-condiciones.html" target="_blank" rel="noopener">términos</a> y la <a href="/politicas-de-privacidad.html" target="_blank" rel="noopener">política de privacidad</a>. ¿Solo quieres mirar? <a href="/inmobiliaria/prueba/">Ver la demo</a>.</p>
  </div>`;
  const ocupado = on => b.querySelectorAll('button').forEach(x => x.disabled = on);
  $('#google').onclick = async () => {
    ocupado(true);
    try { await fa.signInWithPopup(auth, new fa.GoogleAuthProvider()); }
    catch (e) { ocupado(false); if (e.code !== 'auth/cancelled-popup-request') pantallaAcceso(ERRORES[e.code] || 'No se pudo entrar con Google.'); }
  };
  $('#cambiar').onclick = () => { modoAcceso = reg ? 'entrar' : 'registro'; pantallaAcceso(); };
  const olv = $('#olvido'); if (olv) olv.onclick = async () => {
    const em = $('#email').value.trim(); if (!em) { pantallaAcceso('Escribe tu correo y vuelve a pulsar «Olvidé mi contraseña».'); return; }
    try { await fa.sendPasswordResetEmail(auth, em); aviso('Te enviamos un correo para cambiar la contraseña'); } catch (e) { pantallaAcceso(ERRORES[e.code] || 'No se pudo enviar el correo.'); }
  };
  $('#fAcceso').onsubmit = async ev => {
    ev.preventDefault();
    const em = $('#email').value.trim(), pw = $('#pass').value, nom = reg ? $('#nom').value.trim() : '';
    if (reg && nom.length < 2) return pantallaAcceso('Escribe tu nombre.');
    if (reg && pw.length < 8) return pantallaAcceso(ERRORES['auth/weak-password']);
    ocupado(true);
    try {
      if (reg) { const c = await fa.createUserWithEmailAndPassword(auth, em, pw); await fa.updateProfile(c.user, { displayName: nom }); }
      else await fa.signInWithEmailAndPassword(auth, em, pw);
    } catch (e) { ocupado(false); pantallaAcceso(ERRORES[e.code] || 'No se pudo completar. Inténtalo de nuevo.'); }
  };
  ($('#nom') || $('#email')).focus();
}

/* ============ Alta de la inmobiliaria (primer acceso) ============ */
let alta = { paso: 1, tipo: 'asesor', nombre: '', empresa: '', meta: 6000 };
function pantallaAlta(err = '') {
  document.body.classList.add('fuera');
  $('#raiz').hidden = true; $('#abajo').hidden = true; $('#rail').hidden = true;
  const b = $('#bienvenida'); b.hidden = false;
  alta.nombre = alta.nombre || S.user.displayName || '';
  b.innerHTML = `<div class="bv vista">${alta.paso === 1 ? `
   <span class="eyebrow">Paso 1 de 2 · Bienvenido</span>
   <h1>¿Cómo <em>trabajas?</em></h1>
   <p>Así preparamos tu panel desde el primer minuto.</p>
   <div class="opciones" role="radiogroup"><button class="opcion ${alta.tipo === 'asesor' ? 'on' : ''}" role="radio" aria-checked="${alta.tipo === 'asesor'}" data-t="asesor"><b>Soy asesor</b><small>Trabajo por mi cuenta o en una red</small></button><button class="opcion ${alta.tipo === 'agencia' ? 'on' : ''}" role="radio" aria-checked="${alta.tipo === 'agencia'}" data-t="agencia"><b>Dirijo una agencia</b><small>Quiero ver a mi equipo</small></button></div>
   <label class="campo"><span>Tu nombre</span><input id="aNom" value="${esc(alta.nombre)}" autocomplete="name"></label>
   ${alta.tipo === 'agencia' ? `<label class="campo"><span>Nombre de la inmobiliaria</span><input id="aEmp" value="${esc(alta.empresa)}" autocomplete="organization"></label>` : ''}`
  : `<span class="eyebrow">Paso 2 de 2 · Tu meta</span>
   <h1>¿Cuánto quieres <em>ganar al mes?</em></h1>
   <p>La usamos para ordenar tu día: primero lo que más te acerca.</p>
   <div class="meta-n" id="bvMeta" aria-live="polite">${eur(alta.meta)}</div>
   <input type="range" min="2000" max="30000" step="500" value="${alta.meta}" id="bvRango" aria-label="Meta mensual en euros">`}
   <p class="error" role="alert">${esc(err)}</p>
   <div class="pie"><div class="puntos-p">${[1, 2].map(i => `<i class="${i <= alta.paso ? 'on' : ''}"></i>`).join('')}</div><div class="fila"><button class="saltar" id="salir">Cerrar sesión</button><button class="btn oro" id="sig">${alta.paso < 2 ? 'Continuar' : 'Crear mi panel'} ${I('flecha')}</button></div></div></div>`;
  b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { alta.nombre = $('#aNom').value; alta.tipo = x.dataset.t; pantallaAlta(); });
  const r = $('#bvRango'); if (r) r.oninput = () => { alta.meta = +r.value; $('#bvMeta').textContent = eur(alta.meta); };
  $('#salir').onclick = () => fa.signOut(auth);
  $('#sig').onclick = async () => {
    if (alta.paso === 1) {
      alta.nombre = $('#aNom').value.trim(); if ($('#aEmp')) alta.empresa = $('#aEmp').value.trim();
      if (alta.nombre.length < 2) return pantallaAlta('Escribe tu nombre.');
      if (alta.tipo === 'agencia' && alta.empresa.length < 2) return pantallaAlta('Escribe el nombre de tu inmobiliaria.');
      alta.paso = 2; return pantallaAlta();
    }
    $('#sig').disabled = true;
    try {
      const uid = S.user.uid, tid = fs.doc(fs.collection(db, 'inmobiliarias')).id, ahora = fs.serverTimestamp();
      const nombre = alta.tipo === 'agencia' ? alta.empresa : alta.nombre;
      const bt = fs.writeBatch(db);
      bt.set(fs.doc(db, 'inmobiliarias', tid), { nombre, propietario: uid, plan: 'prueba', creada: ahora, reparto: alta.tipo === 'agencia' ? 50 : 100, tipo: alta.tipo });
      bt.set(fs.doc(db, 'inmobiliarias', tid, 'miembros', uid), { rol: 'admin', nombre: alta.nombre, email: S.user.email || '', desde: ahora });
      bt.set(fs.doc(db, 'usuarios', uid), { tid, nombre: alta.nombre, email: S.user.email || '', creado: ahora, meta: alta.meta });
      await bt.commit();
      if (alta.nombre !== S.user.displayName) fa.updateProfile(S.user, { displayName: alta.nombre }).catch(() => {});
      await cargarPerfil();
    } catch (e) { console.error(e); pantallaAlta('No se pudo crear tu panel. Revisa tu conexión e inténtalo de nuevo.'); }
  };
}

async function cargarPerfil() {
  const p = await fs.getDoc(fs.doc(db, 'usuarios', S.user.uid));
  const inv = sessionStorage.getItem('inv');
  if (!p.exists() && inv) {
    try { await servidor('unirse', { codigo: inv }); sessionStorage.removeItem('inv'); return cargarPerfil(); }
    catch (e) { sessionStorage.removeItem('inv'); alta.error = String(e.message || '').replace(/^.*?: /, ''); }
  }
  if (!p.exists()) return pantallaAlta(alta.error || '');
  S.perfil = p.data(); S.tid = S.perfil.tid;
  const [inmo, mie] = await Promise.all([fs.getDoc(fs.doc(db, 'inmobiliarias', S.tid)), fs.getDoc(fs.doc(db, 'inmobiliarias', S.tid, 'miembros', S.user.uid))]);
  S.inmo = inmo.data(); S.miembro = mie.data();
  document.body.classList.remove('fuera');
  $('#bienvenida').hidden = true; $('#raiz').hidden = false; $('#abajo').hidden = false; $('#rail').hidden = false;
  suscribirInmuebles();
  if (esAdmin()) desuscribir.push(fs.onSnapshot(fs.collection(db, 'inmobiliarias', S.tid, 'miembros'), s => { S.miembros = s.docs.map(d => ({ id: d.id, ...d.data() })); }));
  if (esAdmin()) {
    desuscribir.push(fs.onSnapshot(fs.query(fs.collection(db, 'inmobiliarias', S.tid, 'prospectos'), fs.orderBy('creado', 'desc')), s => { S.prospectos = s.docs.map(d => ({ id: d.id, ...d.data() })); if (location.hash.startsWith('#/prospectos')) render(); }, () => {}));
    desuscribir.push(fs.onSnapshot(fs.query(fs.collection(db, 'inmobiliarias', S.tid, 'solicitudes'), fs.orderBy('creado', 'desc')), s => { S.solicitudes = s.docs.map(d => ({ id: d.id, ...d.data() })); if (location.hash.startsWith('#/prospectos')) render(); }, () => {}));
  }
  if (esAdmin()) desuscribir.push(fs.onSnapshot(fs.collection(db, 'inmobiliarias', S.tid, 'invitaciones'), s => { S.invitaciones = s.docs.map(d => ({ id: d.id, ...d.data() })); if (location.hash.startsWith('#/equipo')) render(); }, () => {}));
  desuscribir.push(fs.onSnapshot(fs.doc(db, 'inmobiliarias', S.tid), d => { if (d.exists()) { S.inmo = d.data(); if (/#\/(cuenta|ajustes)/.test(location.hash)) render(); } }, () => {}));
  desuscribir.push(fs.onSnapshot(fs.query(fs.collection(db, 'inmobiliarias', S.tid, 'visitas'), fs.where('inicio', '>=', fs.Timestamp.fromMillis(Date.now() - 14 * 864e5)), fs.orderBy('inicio')), s => { S.visitas = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => console.warn('agenda', e)));
  servidor('servicios').then(r => { S.servicios = r; }).catch(() => {});
  if (new URLSearchParams(location.search).get('pago') === 'ok') { aviso('Suscripción activada. ¡Gracias!'); history.replaceState(null, '', location.pathname + location.hash); }
  render();
}

{ const inv = new URLSearchParams(location.search).get('inv'); if (inv) { sessionStorage.setItem('inv', inv); history.replaceState(null, '', location.pathname + location.hash); } }
fa.onAuthStateChanged(auth, async u => {
  limpiar(); Object.assign(S, { user: u, perfil: null, tid: null, inmo: null, miembro: null, inm: [], videos: {}, interesados: {}, fotos: {}, privado: {}, miembros: [], visitas: [], invitaciones: [], servicios: null, listo: false });
  if (!u) return pantallaAcceso();
  try { await cargarPerfil(); } catch (e) { console.error(e); pantallaAcceso('No se pudo cargar tu cuenta. Recarga la página.'); }
});

/* ============ Escrituras ============ */
async function crearInmueble(n) {
  const ref = fs.doc(fs.collection(db, 'inmobiliarias', S.tid, 'inmuebles'));
  const ahora = fs.serverTimestamp();
  const bt = fs.writeBatch(db);
  bt.set(ref, {
    asesor: S.user.uid, asesorNombre: S.perfil?.nombre || '', titulo: n.titulo, zona: n.zona, precio: +n.precio, moneda: n.moneda || 'USD', operacion: n.op,
    pct: n.op === 'alquiler' ? 100 : n.pct, exclusiva: n.ex, diasContrato: n.ex ? 180 : 90, etapa: 0, disponibilidad: 'Disponible',
    pasos: PASOS[0].map((t, i) => ({ t, hecho: i === 0 })), siguiente: 'Conseguir la firma del contrato',
    metricas: { vistas: 0, interesados: 0, visitas: 0, ofertas: 0 }, m2: +n.m2 || null, hab: +n.hab || null, banos: +n.banos || null,
    creado: ahora, actualizado: ahora, etapaDesde: ahora
  });
  bt.set(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', ref.id, 'privado', 'propietario'), { email: n.email, nombre: n.propNombre || '', telefono: n.propTel || '', direccion: n.direccion || '' });
  await bt.commit();
  return ref.id;
}
async function guardarPasos(x, pasos) {
  let etapa = x.etapa, cambios = { pasos, actualizado: fs.serverTimestamp() };
  if (pasos.every(p => p.hecho) && etapa < 4) {
    etapa++; Object.assign(cambios, { etapa, pasos: PASOS[etapa].map(t => ({ t, hecho: false })), siguiente: SIGUIENTE[etapa], etapaDesde: fs.serverTimestamp() });
    setTimeout(() => aviso(`${x.titulo} avanza a ${ETAPAS[etapa]}`), 300);
  } else {
    const p = pasos.find(z => !z.hecho); if (p) cambios.siguiente = p.t;
  }
  await fs.updateDoc(refInm(x.id), cambios);
}
async function marcarPaso(x, texto) {
  const pasos = (x.pasos || []).map(p => p.t === texto ? { ...p, hecho: true } : p);
  if (pasos.some((p, i) => p.hecho !== (x.pasos[i] || {}).hecho)) await guardarPasos(x, pasos);
}

/* ============ Motor del «siguiente movimiento» (reglas, sin IA de pago) ============ */
function movimientos() {
  const lista = [];
  for (const x of misInm()) {
    if (x.disponibilidad === 'Vendido') continue;
    const g = comision(x), dias = diasDesde(x.etapaDesde);
    const venc = (S.interesados[x.id] || []).filter(d => d.estado !== 'Nuevo' && d.estado !== 'Descartado' && d.proxima?.toMillis && d.proxima.toMillis() <= Date.now());
    if (venc.length) lista.push({ id: 'seg-' + x.id + '-' + venc.map(d => d.id).join(''), p: 90, inm: x.id, t: `Vuelve a escribir a ${venc[0].nombre}${venc.length > 1 ? ` y ${venc.length - 1} más` : ''} por ${x.titulo}`, d: `Estado: ${venc[0].estado}. El seguimiento a tiempo es lo que convierte un interesado en visita.`, g: comision(x), moneda: x.moneda, b: 'Escribir', ir: 'int', min: 1 });
    const nv = nuevosDe(x.id); if (nv.length) lista.push({ id: 'int-' + x.id + '-' + nv.length, p: 100, inm: x.id, t: `Responde a ${nv[0].nombre}${nv.length > 1 ? ` y ${nv.length - 1} más` : ''} por ${x.titulo}`, d: 'Quien responde en menos de 5 minutos multiplica sus opciones de cerrar la visita. La plantilla está lista.', b: 'Responder', ir: 'int', min: 1, g, moneda: x.moneda });
    if ((x.videosListos || 0) > 0) lista.push({ id: 'pub-' + x.id, p: 80, inm: x.id, t: `Publica el video editado de ${x.titulo}`, d: 'Ya está editado y subtitulado. Publicar 3 a 5 veces por semana es lo que separa a quien vende de quien espera.', b: 'Ver el video', ir: 'videos', min: 1, g, moneda: x.moneda });
    const pend = (x.pasos || []).find(p => !p.hecho);
    if (pend) lista.push({ id: 'paso-' + x.id + '-' + pend.t, p: 60 + (dias > 7 ? 15 : 0), inm: x.id, t: `${ACCION[pend.t] || pend.t}: ${x.titulo}`, d: dias > 7 ? `Lleva ${dias} días en ${ETAPAS[x.etapa]}. Este paso lo desatasca.` : `Es el siguiente paso de la etapa ${ETAPAS[x.etapa]}.`, b: 'Hacerlo ahora', ir: x.etapa === 1 ? 'fotos' : x.etapa === 2 ? 'dif' : 'resumen', min: 5, g, moneda: x.moneda });
    const faq = x.faqHechas || 0;
    if (x.etapa >= 1 && faq < 15) lista.push({ id: 'faq-' + x.id + '-' + faq, p: 40, inm: x.id, t: `Graba «${FAQ[Math.min(faq, 14)]}» para ${x.titulo}`, d: 'Vertical, 20 a 30 segundos. Nosotros editamos, subtitulamos y publicamos.', b: 'Ver el guion', ir: 'videos', min: 5, g, moneda: x.moneda });
  }
  const ahora = Date.now(), finHoy = new Date(); finHoy.setHours(23, 59, 59, 999);
  for (const v of misVisitas()) {
    if (!['Agendada', 'Confirmada'].includes(v.estado)) continue;
    const t = v.inicio.toMillis(), x = inmDe(v.iid); if (!x) continue;
    if (t >= ahora && t <= finHoy.getTime()) lista.push({ id: 'vis-' + v.id, p: 120, inm: v.iid, href: '#/agenda', t: `Visita a las ${hora(v.inicio.toDate())} con ${v.nombre} · ${x.titulo}`, d: v.estado === 'Confirmada' ? 'Confirmada. Llega 10 minutos antes y abre ventanas y luces.' : 'Aún sin confirmar: un recordatorio por WhatsApp evita plantones.', b: 'Ver agenda', min: 1, g: comision(x), moneda: x.moneda });
    else if (t + (v.minutos || 45) * 6e4 < ahora) lista.push({ id: 'cierre-' + v.id, p: 95, inm: v.iid, href: '#/agenda', t: `¿Cómo fue la visita con ${v.nombre}?`, d: `${x.titulo}. Márcala para que te recordemos el seguimiento correcto.`, b: 'Marcar resultado', min: 1, g: comision(x), moneda: x.moneda });
  }
  for (const x of misInm()) {
    for (const d of S.interesados[x.id] || []) if (['aceptada', 'contraoferta', 'rechazada'].includes(d.ofertaEstado))
      lista.push({ id: 'ofr-' + d.id + '-' + d.ofertaEstado, p: 115, inm: x.id, ir: 'int', t: `El propietario ${{ aceptada: 'aceptó', contraoferta: 'contraofertó', rechazada: 'rechazó' }[d.ofertaEstado]} la oferta de ${d.nombre}`, d: d.ofertaEstado === 'contraoferta' ? `Contraoferta: ${eur(d.contraoferta, x.moneda)}. Llévasela al comprador hoy.` : d.ofertaEstado === 'aceptada' ? 'Llama al comprador y prepara arras o reserva.' : 'Pregunta al comprador si puede mejorarla.', b: 'Abrir', min: 2, g: comision(x), moneda: x.moneda });
    const ult = x.informe?.enviado?.toMillis?.() || 0;
    if (x.landing?.publicada && x.disponibilidad !== 'Vendido' && ahora - ult > 7 * 864e5 && new Date().getDay() >= 1)
      lista.push({ id: 'inf-' + x.id + '-' + hoyClave().slice(0, 8) + Math.floor(new Date().getDate() / 7), p: 50, inm: x.id, ir: 'prop', t: `Envía el informe semanal de ${x.titulo}`, d: 'Un propietario informado cada semana renueva la exclusiva y acepta mejor los ajustes de precio.', b: 'Enviar informe', min: 1, g: comision(x), moneda: x.moneda });
  }
  return lista.sort((a, b) => b.p - a.p || b.g - a.g);
}
const hechosHoy = () => leerLocal('hechos-' + hoyClave(), []);
const marcarHecho = id => { const h = hechosHoy(); if (!h.includes(id)) { h.push(id); guardarLocal('hechos-' + hoyClave(), h); } };

/* ============ Marco ============ */
const rutaActual = () => { const r = (location.hash || '#/').split('?')[0]; return r.startsWith('#/inmueble/') ? '#/inmueble' : r; };
function marco(ruta) {
  const nav = [['hoy', 'Hoy', '#/'], ['casas', 'Inmuebles', '#/inmuebles'], ['chat', 'Interesados', '#/interesados'], ['agenda', 'Agenda', '#/agenda'], ['video', 'Videos', '#/videos'], ['escuela', 'Escuela', '#/escuela'], ['torre', esAdmin() && S.inmo?.tipo === 'agencia' ? 'Torre de control' : 'Equipo', '#/equipo']];
  if (esAdmin()) nav.push(['enviar', 'Prospección', '#/prospectos']);
  const act = r => ruta === r || (r === '#/inmuebles' && ruta === '#/inmueble');
  const prueba = S.inmo?.plan === 'prueba';
  $('#rail').innerHTML = `<div class="marca"><span class="logo">${I('avion')}</span>Despegue</div>
   <a href="#/nuevo" class="crear ${ruta === '#/nuevo' ? 'on' : ''}">${I('mas')} Nuevo inmueble</a>
   <button class="buscar-rail" id="buscarR">${I('lupa')} Buscar <kbd>/</kbd></button>
   ${nav.map(n => `<a href="${n[2]}" class="${act(n[2]) ? 'on' : ''}" ${act(n[2]) ? 'aria-current="page"' : ''}>${I(n[0])}${n[1]}</a>`).join('')}
   <div class="pie">${esc(S.inmo?.nombre || '')}${prueba ? ` · <a href="/inmobiliaria/#planes" style="color:var(--champan)">Prueba gratis</a>` : ''}<br><button class="enlace-claro" id="salirR">${I('salir')} Cerrar sesión</button></div>`;
  const mov = [nav[0], nav[1], ['mas', 'Crear', '#/nuevo'], nav[2], nav[3]]; // «Tú» queda en el avatar de arriba // Interesados en el centro del pulgar
  $('#abajo').innerHTML = mov.map(n => n[0] === 'mas'
    ? `<button class="crear" id="crearM" aria-label="Crear"><span class="b">${I('mas')}</span>${n[1]}</button>`
    : `<a href="${n[2]}" class="${act(n[2]) ? 'on' : ''}" ${act(n[2]) ? 'aria-current="page"' : ''}>${I(n[0])}${n[1]}</a>`).join('');
  $('#top').innerHTML = `<div class="marca"><span class="logo">${I('avion')}</span>Despegue</div>
   <div class="top-der"><button class="chip" id="buscarTop" aria-label="Buscar" style="border:0;cursor:pointer">${I('lupa')} Buscar</button>${prueba ? `<a class="chip oro" href="/inmobiliaria/#planes">Prueba gratis</a>` : ''}<a class="avatar" href="#/cuenta" aria-label="Tu cuenta">${esc((S.perfil?.nombre || '?').split(' ').map(w => w[0]).slice(0, 2).join(''))}</a></div>`;
  $('#crearM').onclick = hojaCrear; $('#buscarTop').onclick = hojaBuscar;
  $('#salirR').onclick = () => fa.signOut(auth); $('#buscarR').onclick = hojaBuscar;
}

/* ============ Vistas ============ */
const VV = {};
VV.hoy = () => {
  if (!S.listo) return '<div class="vista"><p class="sub">Cargando…</p></div>';
  const meta = S.perfil?.meta || 6000;
  const hechos = hechosHoy();
  const todos = movimientos(), pend = todos.filter(m => !hechos.includes(m.id)), m = pend[0];
  const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  if (!misInm().length) return `<div class="vista">
   <div class="eyebrow">${fecha}</div><h1 class="saludo">Hola, ${esc(nombreCorto())}.</h1>
   <p class="sub">Empecemos por lo que hace ganar dinero: tu primer inmueble.</p>
   <div class="tarjeta mov seccion"><div class="eyebrow">Tu primer movimiento</div><h2 class="big">Crea tu primer inmueble en 3 minutos</h2>
    <p>Contrato con tu comisión, datos básicos y fotos. Con eso preparamos la landing, el video y tu plan de 15 preguntas.</p>
    <div class="acc"><a class="btn oro" href="#/nuevo">${I('mas')} Crear inmueble</a><a class="btn fant" href="/inmobiliaria/prueba/" target="_blank" rel="noopener">Ver un ejemplo</a></div></div>
   <div class="tarjeta como seccion"><h2>Cómo funciona Despegue</h2>${pasosGeneracion()}</div></div>`;
  const movHtml = m ? `<div class="tarjeta mov" id="mov">
    <div class="eyebrow">Tu siguiente movimiento</div><h2 class="big">${esc(m.t)}</h2><p>${esc(m.d)}</p>
    <div class="gana"><b>${eur(m.g, m.moneda)}</b><span style="color:#B9BFD1;font-size:13px">es tu comisión si este inmueble despega</span></div>
    <div class="acc"><a class="btn oro" id="hacer" href="${m.href || `#/inmueble/${m.inm}?t=${m.ir}`}">${I('chispa')} ${m.b}</a><button class="btn fant" id="hecho">${I('check')} Ya lo hice</button></div>
    <div class="meta-mov"><span>${I('reloj')} ${m.min} min</span></div></div>`
    : `<div class="tarjeta mov dia-hecho" id="mov"><div class="eyebrow">Día completado</div><div class="serif">Has hecho todo lo que movía tus ventas hoy.</div><p style="margin:0 auto">Una lección de 60 segundos te deja más preparado para mañana.</p><div class="acc" style="justify-content:center;margin-top:16px"><a class="btn oro" href="#/escuela">${I('play')} Ir a la Escuela</a></div></div>`;
  const total = Math.min(todos.length, 8), hech = Math.min(hechos.filter(h => todos.some(t => t.id === h)).length, total);
  return `<div class="vista">
   <div class="eyebrow">${fecha}</div><h1 class="saludo">${new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 20 ? 'Buenas tardes' : 'Buenas noches'}, ${esc(nombreCorto())}.</h1>
   <p class="sub">${pend.length ? `Tienes <b>${pend.length} ${pend.length === 1 ? 'movimiento' : 'movimientos'}</b> en tu cartera. Empieza por el primero.` : 'Tu día de ventas está hecho.'}</p>
   <div class="tarjeta meta-linea"><div class="fila entre"><span class="eyebrow">Tu meta mensual</span><span class="tenue" style="font-size:13px"><b class="oro serif" style="font-size:22px">${enJuegoTxt()}</b> en juego · meta ${eur(meta, S.perfil?.moneda)}</span></div>
    <div class="barra" style="margin-top:10px"><i style="width:${Math.min(100, enJuego() / meta * 100)}%"></i></div><small class="tenue">Comisión potencial de tu cartera activa frente a tu meta.</small></div>
   <div class="progreso-dia"><span>${hech} de ${total} hechos hoy</span><div class="barra"><i style="width:${total ? hech / total * 100 : 0}%"></i></div></div>
   <div class="rejilla dos-col"><div>${movHtml}
    ${pend.length > 1 ? `<div class="tarjeta" style="margin-top:16px"><div class="fila entre" style="margin-bottom:4px"><h2>Después</h2><small class="tenue">ordenado por impacto</small></div>
     <ul class="cola">${pend.slice(1, 6).map((x, i) => `<li><span class="num">${i + 2}</span><div class="tx"><b><a href="${x.href || `#/inmueble/${x.inm}?t=${x.ir}`}" style="text-decoration:none">${esc(x.t)}</a></b><small>${I('reloj')} ${x.min} min</small></div><div class="der"><b>${eur(x.g, x.moneda)}</b><small>en juego</small></div></li>`).join('')}</ul></div>` : ''}
   </div><div class="rejilla" style="align-content:start">
    <div class="meta"><div class="tarjeta"><span class="eyebrow">Inmuebles</span><div class="n">${misInm().length}</div><small class="tenue">${misInm().filter(x => x.etapa >= 2).length} lanzados</small></div>
     <div class="tarjeta"><span class="eyebrow">Interesados</span><div class="n">${misInm().reduce((a, x) => a + (S.interesados[x.id] || []).length, 0)}</div><small class="tenue">${misInm().reduce((a, x) => a + nuevosDe(x.id).length, 0)} sin responder</small></div></div>
    <div class="tarjeta"><span class="eyebrow">Escuela · 60 segundos</span>
     <div class="leccion" style="margin-top:12px"><span class="play">${I('play')}</span><div><h3>El gancho de los 3 primeros segundos</h3><p class="sub" style="font-size:13.5px;margin-top:4px">Precio + pregunta retiene más que cualquier adjetivo.</p><a class="btn sec" style="margin-top:12px;padding:8px 12px" href="#/escuela">Ver lecciones</a></div></div></div>
   </div></div></div>`;
};
VV.hoy.activar = () => { const b = $('#hecho'); if (b) b.onclick = () => { const m = movimientos().filter(x => !hechosHoy().includes(x.id))[0]; if (m) { marcarHecho(m.id); aviso('Hecho. Siguiente movimiento listo.'); render(); } }; };

VV.inmuebles = q => {
  const f = q.get('etapa'), todos = esAdmin() ? S.inm : misInm();
  const lista = todos.filter(x => f == null || x.etapa === +f);
  if (S.listo && !todos.length) return `<div class="vista"><div class="eyebrow">Tu cartera</div><h1 class="saludo">Aún <em>vacía.</em></h1><p class="sub">Tu primer inmueble está a 3 minutos.</p><div class="fila seccion" style="gap:8px;flex-wrap:wrap"><a class="btn prim" href="#/nuevo">${I('mas')} Crear inmueble</a><button class="btn sec" id="importarB">${I('subir')} Importar desde CSV o Flex</button></div></div>`;
  return `<div class="vista">
   <div class="fila entre" style="flex-wrap:wrap;gap:8px"><div class="eyebrow">${esAdmin() && S.inmo?.tipo === 'agencia' ? 'Cartera de la agencia' : 'Tu cartera'}</div><button class="btn sec mini" id="importarB">${I('subir')} Importar CSV</button></div>
   <h1 class="saludo">${enJuegoTxt()} <em class="oro">en juego</em></h1>
   <p class="sub">Cada inmueble avanza por cinco etapas hasta despegar. Tú solo haces lo que marca «Siguiente».</p>
   <div class="filtros" role="group" aria-label="Filtrar por etapa"><button data-e="" class="${f == null ? 'on' : ''}">Todos<b>${todos.length}</b></button>
    ${ETAPAS.map((n, i) => `<button data-e="${i}" class="${f == i ? 'on' : ''}">${n}<b>${todos.filter(x => x.etapa === i).length}</b></button>`).join('')}</div>
   <div class="lista-inm">${lista.map(x => { const dias = diasDesde(x.etapaDesde); return `<a class="inm" href="#/inmueble/${x.id}">
    <div class="foto" style="background-image:${x.portadaMini ? `url('${x.portadaMini}')` : tono(x.id)}"><span class="chip ${x.exclusiva ? 'oro' : ''}">${x.exclusiva ? 'Exclusiva' : 'Sin exclusiva'} · ${x.operacion === 'alquiler' ? '1 mes' : x.pct + ' %'}</span>
     <span class="precio">${eur(x.precio, x.moneda)}${x.operacion === 'alquiler' ? '<small style="font-size:14px"> / mes</small>' : ''}</span></div>
    <div class="cuerpo"><div class="fila entre"><div><h3>${esc(x.titulo)}</h3><small class="tenue">${esc(x.zona)}${esAdmin() && x.asesor !== S.user.uid ? ' · ' + esc(x.asesorNombre) : ''}</small></div><div style="text-align:right"><div class="gan">${eur(comision(x), x.moneda)}</div><small class="tenue" style="font-size:11.5px">comisión</small></div></div>
     ${pista(x.etapa)}
     <div class="sig">${I('flecha')}<span><b>Siguiente:</b> ${esc(x.siguiente || '')}</span>${dias > 7 ? `<span class="chip mal" style="margin-left:auto">${dias} días</span>` : ''}</div></div></a>`; }).join('') || '<p class="sub">No hay inmuebles en esta etapa.</p>'}</div></div>`;
};
VV.inmuebles.activar = () => { const ib = $('#importarB'); if (ib) ib.onclick = hojaImportar; VV.inmuebles.activar2(); };
VV.inmuebles.activar2 = () => document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { location.hash = '#/inmuebles' + (b.dataset.e !== '' ? '?etapa=' + b.dataset.e : ''); });

const PESTANAS = [['resumen', 'Resumen'], ['tareas', 'Tareas'], ['fotos', 'Fotos'], ['videos', 'Videos'], ['int', 'Interesados'], ['prop', 'Propietario'], ['dif', 'Difusión']];
function tareasDe(x) {
  const t = [];
  const pend = (x.pasos || []).filter(p => !p.hecho);
  pend.forEach((p, i) => t.push({ g: i === 0 ? 'Hoy' : 'Esta semana', t: p.t, por: 'tú', paso: true, como: 'Es un paso de la etapa actual. Al marcarlo, el inmueble avanza.', min: 5 }));
  const nuevos = (S.interesados[x.id] || []).filter(d => d.estado === 'Nuevo');
  nuevos.forEach(d => t.push({ g: 'Hoy', t: `Responder a ${d.nombre}`, por: 'tú', como: 'Usa la plantilla «Primer contacto». Proponer dos horarios concretos duplica la tasa de visita.', min: 1, ir: 'int' }));
  const faq = new Set((S.videos[x.id] || []).filter(v => v.faq != null).map(v => v.faq));
  const sigFaq = FAQ.findIndex((_, i) => !faq.has(i));
  if (x.etapa >= 1 && sigFaq >= 0) t.push({ g: 'Esta semana', t: `Grabar «${FAQ[sigFaq]}»`, por: 'tú', como: 'Vertical, 20 a 30 s. Empieza con la pregunta en voz alta, responde con 3 datos y cierra con una llamada a escribirte.', min: 5, ir: 'videos' });
  if (x.etapa >= 3) t.push({ g: 'Esta semana', t: 'Enviar el informe semanal al propietario', por: 'tú', como: 'Ya está redactado con los datos de la semana. Revisa y envía.', min: 1, ir: 'prop' });
  (S.videos[x.id] || []).filter(v => v.estado === 'edicion').forEach(v => t.push({ g: 'Lo hace Despegue', t: `Editar «${v.titulo}»`, por: 'despegue', como: 'Cortes, subtítulos, portada con el gancho y tu cierre de marca.' }));
  if (x.etapa >= 1) t.push({ g: 'Lo hace Despegue', t: 'Generar landing, video y recorrido con tus fotos', por: 'despegue', como: 'En cuanto subas las fotos, preparamos la landing, el video y el recorrido.', hecha: x.etapa >= 2 });
  return t;
}
VV.inmueble = (q, id) => {
  const x = inmDe(id);
  if (!x) return S.listo ? `<div class="vista"><p class="sub">Este inmueble no existe o no tienes acceso.</p><a class="btn sec" href="#/inmuebles">Volver a la cartera</a></div>` : '<div class="vista"><p class="sub">Cargando…</p></div>';
  suscribirDetalle(id);
  const tab = q.get('t') || 'resumen';
  const ints = S.interesados[id] || [], vids = S.videos[id] || [], tar = tareasDe(x), priv = S.privado[id] || {};
  const pendT = tar.filter(t => t.por === 'tú').length;
  const faqHechas = new Set(vids.filter(v => v.faq != null).map(v => v.faq)).size;
  const puedeEditar = x.asesor === S.user.uid || esAdmin();
  const cab = `<a href="#/inmuebles" class="fila tenue" style="text-decoration:none;font-size:13.5px;margin-bottom:12px">${I('atras')} Cartera</a>
   <div class="det-cab">
    <div class="det-foto" style="background-image:${x.portadaMini ? `url('${x.portadaMini}')` : tono(x.id)}"><span class="chip ${x.disponibilidad === 'Disponible' ? 'ok' : x.disponibilidad === 'Reservado' ? 'av' : 'mal'}" style="position:absolute;left:14px;top:14px">${esc(x.disponibilidad)}</span><div class="over"><div class="serif">${esc(x.titulo)}</div><small>${esc(x.zona)} · ${eur(x.precio, x.moneda)}${x.operacion === 'alquiler' ? ' / mes' : ''}</small></div></div>
    <div><span class="eyebrow">Si este inmueble despega, ${x.asesor === S.user.uid ? 'ganas' : 'gana ' + esc(x.asesorNombre || 'el asesor')}</span>
     <div class="serif" style="font-size:54px;line-height:1;color:var(--laton-osc);margin:8px 0 6px">${eur(comision(x), x.moneda)}</div>
     <p class="sub">${x.exclusiva ? 'Exclusiva' : 'Sin exclusiva'} · ${x.operacion === 'alquiler' ? '1 mes de renta' : x.pct + ' %'} · parte del asesor ${Math.round(reparto() * 100)} %</p>
     <div style="margin-top:16px">${pista(x.etapa, true)}</div>
     <div class="acciones-ficha">${puedeEditar ? `<button class="btn prim mini" id="subirF">${I('foto')} Subir fotos</button>` : ''}${x.landing?.publicada ? `<a class="btn oro mini" href="${urlLanding(x)}" target="_blank" rel="noopener">${I('web')} Ver landing</a>` : puedeEditar ? `<button class="btn oro mini" id="publicarL">${I('web')} Publicar landing</button>` : ''}</div>
     <div class="mini-kpis">${[['Vistas', x.metricas?.vistas || 0], ['Interesados', ints.length], ['Visitas', ints.filter(d => /Visita/.test(d.estado)).length], ['Ofertas', ints.filter(d => d.oferta || d.estado === 'Oferta').length]].map(k => `<div><b>${k[1].toLocaleString('es-ES')}</b><small>${k[0]}</small></div>`).join('')}</div></div>
   </div>
   <nav class="pestanas" aria-label="Secciones del inmueble">${PESTANAS.map(p => `<a href="#/inmueble/${id}?t=${p[0]}" class="${tab === p[0] ? 'on' : ''}" ${tab === p[0] ? 'aria-current="page"' : ''}>${p[1]}${p[0] === 'tareas' && pendT ? `<b>${pendT}</b>` : p[0] === 'int' && ints.length ? `<b>${ints.length}</b>` : p[0] === 'videos' ? `<b>${faqHechas}/15</b>` : p[0] === 'fotos' ? `<b>${(S.fotos[id] || []).length}</b>` : ''}</a>`).join('')}</nav>`;
  let c = '';
  if (tab === 'resumen') c = `<div class="rejilla dos-col"><div class="rejilla" style="align-content:start">
    <div class="tarjeta fase"><div class="fila entre"><div><span class="eyebrow">Etapa ${x.etapa + 1} de 5 · ${ETAPAS[x.etapa]}</span><h2 style="margin-top:4px">${QUE_ES[x.etapa]}</h2></div><span class="chip">${(x.pasos || []).filter(p => p.hecho).length}/${(x.pasos || []).length}</span></div>
     <ul class="check" id="check">${(x.pasos || []).map((p, i) => `<li class="${p.hecho ? 'hecho' : ''}"><button class="c" data-i="${i}" ${puedeEditar ? '' : 'disabled'} aria-pressed="${!!p.hecho}" aria-label="${p.hecho ? 'Desmarcar' : 'Marcar como hecho'}: ${esc(p.t)}">${p.hecho ? I('check') : ''}</button><div><b>${esc(p.t)}</b></div></li>`).join('')}</ul>
     ${x.etapa < 4 ? `<small class="tenue" style="display:block;margin-top:10px">Al completar la lista, el inmueble pasa a ${ETAPAS[x.etapa + 1]}.</small>` : ''}</div>
    <div class="tarjeta"><div class="fila entre"><h2>Tareas pendientes</h2><a class="enlace" href="#/inmueble/${id}?t=tareas">Ver todas</a></div>
     <ul class="cola">${tar.filter(t => t.por === 'tú').slice(0, 3).map(t => `<li><span class="num">${I(t.ir === 'videos' ? 'video' : t.ir === 'int' ? 'wa' : 'doc')}</span><div class="tx"><b>${esc(t.t)}</b><small>${t.g} · ${t.min} min</small></div></li>`).join('') || '<li><div class="tx"><b>Nada pendiente por tu parte</b></div></li>'}</ul></div>
   </div><div class="rejilla" style="align-content:start">
    <div class="tarjeta"><h2>Estrategia recomendada</h2>${ESTRATEGIA.slice(0, 2).map(e => `<div class="estr">${I(e[0])}<div><b>${e[1]}</b><small>${e[2]}</small><a class="enlace" href="#/inmueble/${id}?t=${e[4]}">${e[3]} →</a></div></div>`).join('')}</div>
    <div class="tarjeta"><div class="contrato"><span class="doc">${I('doc')}</span><div style="flex:1"><h3>Contrato de servicio</h3><small class="tenue">${x.exclusiva ? 'Exclusiva' : 'Sin exclusiva'} · ${x.operacion === 'alquiler' ? '1 mes' : x.pct + ' %'} · ${x.diasContrato} días</small></div>${(() => { const ct = x.contrato || {}; const ch = ct.estado === 'firmado' ? ['ok', 'Firmado'] : ct.estado === 'enviado' ? ['av', 'Enviado · sin firmar'] : x.etapa > 0 ? ['', 'Firmado fuera de Despegue'] : ['av', 'Sin enviar']; return `<span class="chip ${ch[0]}">${ch[1]}</span></div>
     ${ct.estado === 'firmado' ? `<small class="tenue" style="display:block;margin-top:8px">Firmó ${esc(ct.firmante || 'el propietario')}${ct.firmado?.toDate ? ' el ' + ct.firmado.toDate().toLocaleDateString('es-ES') : ''}.</small><a class="btn sec" style="width:100%;margin-top:10px" href="${esc(ct.pdf)}" target="_blank" rel="noopener">${I('doc')} Descargar PDF firmado</a>`
     : puedeEditar ? `<button class="btn ${ct.estado === 'enviado' ? 'sec' : 'prim'}" style="width:100%;margin-top:12px" id="contratoB">${I('enviar')} ${ct.estado === 'enviado' ? 'Reenviar para firma' : 'Enviar para firma electrónica'}</button>` : ''}`; })()}</div>
    <div class="tarjeta"><h2>Disponibilidad</h2><small class="tenue">Al cambiarla se actualizan la landing y los canales conectados.</small>
     <div class="segm" role="radiogroup" aria-label="Disponibilidad">${DISP.map(d => `<button role="radio" aria-checked="${x.disponibilidad === d}" class="${x.disponibilidad === d ? 'on' : ''}" data-disp="${d}" ${puedeEditar ? '' : 'disabled'}>${d}</button>`).join('')}</div></div>
    ${puedeEditar ? `<button class="btn sec" id="borrar" style="color:var(--arcilla)">Eliminar inmueble</button>` : ''}
   </div></div>`;
  if (tab === 'tareas') { const grupos = ['Hoy', 'Esta semana', 'Lo hace Despegue']; c = `<div class="tarjeta"><div class="fila entre"><div><h2>Todo lo que mueve este inmueble</h2><small class="tenue">Tú haces lo que solo tú puedes hacer. Lo demás lo hacemos nosotros.</small></div><span class="chip">${pendT} pendientes</span></div>
   ${grupos.map(g => { const ts = tar.filter(t => t.g === g); if (!ts.length) return ''; return `<h3 class="grupo">${g === 'Lo hace Despegue' ? I('chispa') + ' ' : ''}${g}</h3><ul class="check tareas">${ts.map(t => `<li class="${t.hecha ? 'hecho' : ''}">
    ${t.por === 'tú' && t.paso ? `<button class="c" data-paso="${esc(t.t)}" aria-label="Marcar: ${esc(t.t)}"></button>` : t.por === 'tú' ? `<span class="c"></span>` : `<span class="c auto">${t.hecha ? I('check') : I('reloj')}</span>`}
    <div style="flex:1;min-width:0"><b>${esc(t.t)}</b><details><summary>Cómo hacerlo${t.min ? ` · ${t.min} min` : ''}</summary><p>${esc(t.como)}</p></details></div>
    ${t.ir ? `<a class="btn sec mini" href="#/inmueble/${id}?t=${t.ir}">Hacer</a>` : ''}</li>`).join('')}</ul>`; }).join('')}</div>`; }
  if (tab === 'videos') { const porFaq = i => vids.find(v => v.faq === i); c = `<div class="rejilla dos-col"><div class="rejilla" style="align-content:start">
   <div class="tarjeta reto"><span class="eyebrow">Reto de las 15 preguntas</span>
    <div class="fila entre" style="margin-top:6px;flex-wrap:wrap;gap:10px"><h2 class="serif" style="font-size:30px;font-weight:400">${faqHechas} de 15 grabadas</h2><button class="btn prim" id="grabarSig">${I('grabar')} Grabar la siguiente</button></div>
    <div class="barra" style="margin:12px 0 8px"><i style="width:${faqHechas / 15 * 100}%"></i></div>
    <small class="tenue">Cada pregunta que respondes en video es una duda menos en la visita. Grabas 20 a 40 segundos con el móvil. Lo devolvemos en vertical, sin silencios al principio ni al final, con el sonido nivelado, la pregunta en pantalla, tu nombre y un cierre para agendar visita.</small>
    <ol class="faq">${FAQ.map((f, i) => { const v = porFaq(i); const e = v ? EST_V[v.estado] || EST_V.edicion : null; return `<li><span class="n">${i + 1}</span><span class="q">${f}</span>${v ? `<span class="chip ${e[0]}">${e[1]}</span>` : `<button class="btn sec mini" data-grabar="${i}">${I('grabar')} Grabar</button>`}</li>`; }).join('')}</ol></div></div>
   <div class="rejilla" style="align-content:start">
    <div class="tarjeta"><div class="fila entre" style="flex-wrap:wrap;gap:8px"><h2>Biblioteca de este inmueble</h2><div class="fila" style="gap:6px">${puedeEditar && (S.fotos[id] || []).length >= 3 ? `<button class="btn oro mini" id="reelB">${I('chispa')} Crear reel de venta</button>` : ''}<button class="btn sec mini" id="subirV">${I('subir')} Subir</button></div></div>
     <div class="biblio">${vids.map(v => tarjetaVideo(v, x)).join('') || '<p class="sub">Todavía no hay videos. Empieza por un recorrido de 30 segundos.</p>'}</div></div>
    <div class="tarjeta como"><h2>Cómo funciona el video</h2>${pasosVideo()}</div></div></div>`; }
  if (tab === 'int') c = `<div class="rejilla dos-col"><div class="tarjeta"><div class="fila entre" style="flex-wrap:wrap;gap:10px"><div><h2>Interesados</h2><small class="tenue">El seguimiento sale por tu WhatsApp, con un toque.</small></div><button class="btn prim mini" id="nuevoInt">${I('mas')} Añadir</button></div>
    ${ints.length ? ints.map((d, i) => `<div class="lead int"><span class="avatar">${esc(d.nombre.split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div class="tx"><b>${esc(d.nombre)}</b> <span class="chip ${d.estado === 'Nuevo' ? 'mal' : d.estado === 'Oferta' ? 'oro' : ''}">${esc(d.estado)}</span><small>${esc(d.origen || '')}${d.interes ? ' · quiere ' + esc(d.interes === 'info' ? 'más información' : d.interes === 'oferta' ? 'ofertar' : 'visitarlo') : ''}${d.telefono ? ' · ' + esc(d.telefono) : ''}${d.email ? ` · <a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}${d.creado?.toDate ? ' · ' + haceCuanto(d.creado.toDate()) : ''}</small>${d.proxima?.toDate && d.estado !== 'Descartado' ? `<small class="nota">${I('reloj')} Próximo seguimiento: ${d.proxima.toDate().toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</small>` : ''}${d.oferta ? `<small class="nota"><b>Oferta: ${eur(d.oferta, x.moneda)}</b></small>` : ''}${d.nota || d.mensaje ? `<small class="nota">${esc(d.nota || d.mensaje)}</small>` : ''}</div><button class="btn prim mini" data-seg="${i}">${I('wa')} Seguimiento</button></div>`).join('')
    : `<p class="sub" style="margin-top:12px">Aún no hay interesados. Añádelos cuando te escriban por portales, redes o la landing, y aquí tendrás su seguimiento.</p>`}</div>
   <div class="tarjeta"><h2>Plantillas de seguimiento</h2><small class="tenue">Cuándo usar cada una.</small><ul class="cola">${SEGUIMIENTO.map(s => `<li><span class="num">${I('wa')}</span><div class="tx"><b>${s[0]}</b><small>${esc(rellenar(s[1], x, '[nombre]')).slice(0, 90)}…</small></div></li>`).join('')}</ul></div></div>`;
  if (tab === 'prop') c = `<div class="rejilla dos-col"><div class="rejilla" style="align-content:start">
    <div class="tarjeta"><h2>Propietario</h2>${puedeEditar ? `<div class="fila entre" style="margin-top:8px"><div><b>${esc(priv.nombre || 'Sin nombre')}</b><br><small class="tenue">${esc(priv.email || '')}${priv.telefono ? ' · ' + esc(priv.telefono) : ''}</small></div><button class="btn sec mini" id="editProp">Editar</button></div><small class="tenue" style="display:block;margin-top:8px">${I('alerta')} Solo lo ven tú y la dirección de la agencia.</small>` : '<p class="sub">Los datos del propietario solo los ve el asesor captador.</p>'}</div>
    ${puedeEditar ? `<div class="tarjeta"><h2>Mensajes al propietario</h2><small class="tenue">Con los datos reales del inmueble. Se envían por tu WhatsApp.</small>
     ${AL_PROP.filter((_, i) => i < 2 || !x.exclusiva).map(m => `<div class="plantilla-p"><b>${m[0]}</b><p>${esc(rellenar(m[1], x))}</p><a class="btn prim mini" href="${waLink(rellenar(m[1], x), priv.telefono)}" target="_blank" rel="noopener">${I('wa')} Abrir en WhatsApp</a></div>`).join('')}</div>` : ''}
   </div><div class="rejilla" style="align-content:start">
    ${puedeEditar ? `<div class="tarjeta"><h2>Informe semanal</h2><small class="tenue">Visitas a la landing, interesados, visitas y ofertas, con una recomendación.${S.servicios?.correo ? ' Cada lunes le llega solo por correo si tiene email.' : ''}</small>
     <button class="btn prim" style="width:100%;margin-top:12px" id="informeB">${I('wa')} Enviar informe al propietario</button>${x.informe?.enviado?.toDate ? `<small class="tenue" style="display:block;margin-top:6px">Último envío: ${x.informe.enviado.toDate().toLocaleDateString('es-ES')}</small>` : ''}</div>` : ''}
    <div class="tarjeta"><h2>Estrategia de venta</h2>${ESTRATEGIA.map(e => `<div class="estr">${I(e[0])}<div style="flex:1"><b>${e[1]}</b><small>${e[2]}</small><a class="enlace" href="#/inmueble/${id}?t=${e[4]}">${e[3]} →</a></div></div>`).join('')}</div></div></div>`;
  if (tab === 'fotos') { const fts = S.fotos[id] || []; c = `<div class="rejilla dos-col"><div class="tarjeta"><div class="fila entre" style="flex-wrap:wrap;gap:10px"><div><h2>Fotos del inmueble</h2><small class="tenue">${fts.length ? `${fts.length} fotos · la primera es la portada` : 'Sube 6 a 10 fotos. Con eso montamos la landing.'}</small></div>${puedeEditar ? `<button class="btn prim mini" id="subirF2">${I('subir')} Subir fotos</button>` : ''}</div>
    ${fts.length ? `<div class="galeria">${fts.map((f, i) => `<figure><img src="${f.src}" alt="Foto ${i + 1}" loading="lazy">${i === 0 ? '<span class="chip oro">Portada</span>' : ''}${f.qc && !f.qc.ok ? `<span class="chip av" title="${esc(f.qc.nota)}">Revisar</span>` : ''}${puedeEditar ? `<button class="quitar" data-quitar="${f.id}" aria-label="Quitar foto ${i + 1}">×</button><select class="amb" data-amb="${f.id}" aria-label="Ambiente de la foto ${i + 1}"><option value="">¿Qué ambiente?</option>${AMBIENTES.map(a => `<option value="${a[0]}" ${f.ambiente === a[0] ? 'selected' : ''}>${a[1]}</option>`).join('')}</select>` : ''}</figure>`).join('')}</div><p class="tenue" style="font-size:13px;margin-top:10px">${I('chispa')} Indica el ambiente de cada foto: la landing recorre la casa en ese orden, con el movimiento de cámara adecuado a cada espacio.</p>` : `<button class="subir" id="subirF3" style="width:100%;margin-top:14px;cursor:pointer">${I('foto')}<h3 style="margin-top:8px">Elegir fotos</h3><small class="tenue">Desde la galería o la cámara del móvil</small></button>`}</div>
   <div class="tarjeta como"><h2>Cómo hacer las fotos</h2><ol class="flujo"><li><b>Móvil en 0,5× y horizontal</b><span>Desde la esquina o el centro de cada ambiente, a la altura del pecho.</span></li><li><b>Luz natural</b><span>Cortinas abiertas y luces encendidas. Nunca contra la ventana.</span></li><li><b>Orden</b><span>Fachada o vista, salón, cocina, dormitorios, baños y extras.</span></li><li><b>Control automático</b><span>Revisamos resolución, luz y nitidez de cada foto y te avisamos si hay que repetir alguna.</span></li></ol></div></div>`; }
  if (tab === 'dif') { const L = x.landing || {}; const fts = (S.fotos[id] || []).length; c = `<div class="rejilla dos-col"><div class="rejilla" style="align-content:start">
    <div class="tarjeta canal"><div class="fila entre"><div class="fila">${I('web')}<h2>Landing del inmueble</h2></div><span class="chip ${L.publicada ? 'ok' : ''}">${L.publicada ? 'Publicada' : 'Sin publicar'}</span></div>
     <p class="sub">Fotos, precio, datos clave, tu WhatsApp y un formulario de visita y oferta. Cada persona que lo rellena entra sola en «Interesados» y te avisa en «Hoy». Nunca muestra la dirección exacta ni los datos del propietario.</p>
     ${L.publicada ? `<div class="enlace-landing"><code>${esc(urlLanding(x))}</code></div><div class="fila" style="gap:8px;flex-wrap:wrap"><a class="btn prim mini" href="${urlLanding(x)}" target="_blank" rel="noopener">Abrir landing</a><a class="btn sec mini" href="${waLink(`Te comparto este inmueble: ${x.titulo} en ${x.zona} · ${eur(x.precio, x.moneda)}\n${urlLanding(x)}`)}" target="_blank" rel="noopener">${I('wa')} Compartir</a><button class="btn sec mini" id="copiarL">Copiar enlace</button>${puedeEditar ? `<button class="btn sec mini" id="actualizarL">Actualizar</button><button class="btn sec mini" id="despublicarL">Despublicar</button>` : ''}</div>`
      : puedeEditar ? (fts ? `<button class="btn oro" id="publicarL2">${I('web')} Publicar landing</button>` : `<p class="tenue" style="font-size:13.5px">Primero sube las fotos.</p><button class="btn prim mini" id="subirF4">${I('subir')} Subir fotos</button>`) : ''}</div>
    <div class="tarjeta canal"><div class="fila entre"><div class="fila">${I('cubo')}<h2>Recorrido virtual</h2></div><span class="chip ${L.publicada && fts >= 3 ? 'ok' : ''}">${L.publicada && fts >= 3 ? 'En la landing' : 'Desde 3 fotos'}</span></div><p class="sub">Se crea solo con tus fotos: un ambiente detrás de otro, mirada libre con el dedo o el ratón y recorrido guiado. Pon el ambiente a cada foto para que el orden sea el de una visita real.</p>${L.publicada && fts >= 3 ? `<div class="fila" style="gap:8px;flex-wrap:wrap"><a class="btn prim mini" href="/inmobiliaria/recorrido/?s=${esc(L.slug)}" target="_blank" rel="noopener">Abrir recorrido</a><a class="btn sec mini" href="${waLink(`Recorre ${x.titulo} desde tu móvil:\n${location.origin}/inmobiliaria/recorrido/?s=${L.slug}`)}" target="_blank" rel="noopener">${I('wa')} Compartir</a></div>` : ''}</div>
    <div class="tarjeta canal"><div class="fila entre"><div class="fila">${I('mail')}<h2>Correos automáticos</h2></div><span class="chip ${S.servicios?.correo ? 'ok' : 'av'}">${S.servicios?.correo ? 'Activos' : 'Pendientes de activar'}</span></div><p class="sub">Confirmación al interesado en cuanto deja sus datos, aviso a ti, confirmación de visitas, contrato firmado en PDF e informe semanal al propietario.${S.servicios?.correo ? '' : ' Se activan cuando la agencia conecta su cuenta de correo (Brevo).'}</p></div>
   </div><div class="rejilla" style="align-content:start"><div class="tarjeta como"><h2>Cómo se genera todo</h2>${pasosGeneracion()}</div></div></div>`; }
  return `<div class="vista">${cab}<div class="seccion">${c}</div></div>`;
};
VV.inmueble.activar = (q, id) => {
  const x = inmDe(id); if (!x) return;
  document.querySelectorAll('#check .c').forEach(b => b.onclick = async () => { const pasos = x.pasos.map((p, i) => i === +b.dataset.i ? { ...p, hecho: !p.hecho } : p); b.disabled = true; try { await guardarPasos(x, pasos); } catch (e) { aviso('No se pudo guardar'); b.disabled = false; } });
  document.querySelectorAll('[data-paso]').forEach(b => b.onclick = async () => { b.disabled = true; await marcarPaso(x, b.dataset.paso).catch(() => aviso('No se pudo guardar')); aviso('Tarea hecha'); });
  document.querySelectorAll('[data-disp]').forEach(b => b.onclick = async () => { const d = b.dataset.disp; await fs.updateDoc(refInm(id), { disponibilidad: d, actualizado: fs.serverTimestamp() }); if (x.landing?.publicada) await fs.updateDoc(fs.doc(db, 'publico', x.landing.slug), { disponibilidad: d, actualizado: fs.serverTimestamp() }).catch(() => {}); aviso(`${x.titulo}: ${d}${x.landing?.publicada ? ' · landing actualizada' : ''}`); });
  document.querySelectorAll('[data-grabar]').forEach(b => b.onclick = () => hojaGrabar(x, +b.dataset.grabar));
  const gs = $('#grabarSig'); if (gs) gs.onclick = () => { const h = new Set((S.videos[id] || []).map(v => v.faq)); const i = FAQ.findIndex((_, k) => !h.has(k)); if (i < 0) aviso('¡Reto completado!'); else hojaGrabar(x, i); };
  const sv = $('#subirV'); if (sv) sv.onclick = () => hojaSubirVideo(id);
  document.querySelectorAll('[data-publicar]').forEach(b => b.onclick = () => publicarVideo(x, b.dataset.publicar));
  document.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => hojaSeguimiento(x, (S.interesados[id] || [])[+b.dataset.seg]));
  const ni = $('#nuevoInt'); if (ni) ni.onclick = () => hojaInteresado(x);
  const ep = $('#editProp'); if (ep) ep.onclick = () => hojaPropietario(x);
  ['#subirF', '#subirF2', '#subirF3', '#subirF4'].forEach(sel => { const b = $(sel); if (b) b.onclick = () => hojaFotos(x); });
  ['#publicarL', '#publicarL2', '#actualizarL'].forEach(sel => { const b = $(sel); if (b) b.onclick = () => hojaPublicar(x); });
  const dl = $('#despublicarL'); if (dl) dl.onclick = async () => { await despublicar(x); aviso('Landing despublicada'); };
  const cl = $('#copiarL'); if (cl) cl.onclick = () => navigator.clipboard?.writeText(urlLanding(x)).then(() => aviso('Enlace copiado'), () => aviso(urlLanding(x)));
  document.querySelectorAll('[data-amb]').forEach(sel => sel.onchange = async () => { await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'fotos', sel.dataset.amb), { ambiente: sel.value }); if (x.landing?.publicada) aviso('Ambiente guardado. Pulsa «Actualizar» en Difusión para llevarlo a la landing.'); });
  document.querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => { await fs.deleteDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'fotos', b.dataset.quitar)); aviso('Foto quitada'); });
  const cb = $('#contratoB'); if (cb) cb.onclick = () => enviarContrato(x, cb);
  const ib = $('#informeB'); if (ib) ib.onclick = () => enviarInforme(x, ib);
  const rb = $('#reelB'); if (rb) rb.onclick = async () => { aviso('Montando tu reel de venta: gancho con precio, ambientes, ficha y cierre contigo. Tarda menos de un minuto…'); const r = await llamar('reel', { iid: x.id }, rb, 'Creando reel…').catch(() => null); if (r) aviso(`Reel listo: ${r.duracion} s en vertical. Está en la biblioteca.`); };
  const br = $('#borrar'); if (br) br.onclick = () => hoja(`<span class="eyebrow">Eliminar</span><h2 class="serif">¿Eliminar «${esc(x.titulo)}»?</h2><p class="sub">Se borra de tu cartera. Esta acción no se puede deshacer.</p><div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="ok" style="background:var(--arcilla)">Eliminar</button></div>`, h => h.querySelector('#ok').onclick = async () => { await fs.deleteDoc(refInm(id)); cerrarHoja(); location.hash = '#/inmuebles'; aviso('Inmueble eliminado'); });
};

function pasosGeneracion() { return `<ol class="flujo">
 <li><b>Fotos · tú, 5 min</b><span>Con el móvil en 0,5×, desde el centro de cada ambiente: 6 a 10 fotos.</span></li>
 <li><b>Control de calidad · automático</b><span>Revisamos nitidez, horizonte y luz. Si una foto falla, te decimos cuál repetir.</span></li>
 <li><b>Landing · automática</b><span>Con tus fotos y los datos del contrato montamos la página con tu marca, el formulario de visitas y el botón de oferta.</span></li>
 <li><b>Video reel · automático</b><span>Ordenamos las fotos, añadimos movimiento, rótulos (precio, zona, m²) y tu cierre: un video vertical listo para redes.</span></li>
 <li><b>Recorrido 3D · automático</b><span>Con una foto 360° por ambiente, o con las fotos de giro, unimos las escenas en un recorrido para el móvil.</span></li></ol>`; }
function pasosVideo() { return `<ol class="flujo">
 <li><b>Grabas · 30 s</b><span>Vertical, con luz de ventana. Empiezas diciendo la pregunta y cierras invitando a escribirte.</span></li>
 <li><b>Lo etiquetas</b><span>Eliges a qué inmueble pertenece y qué pregunta responde. Se guarda en su biblioteca.</span></li>
 <li><b>Editamos · 24 h</b><span>Quitamos silencios, añadimos subtítulos, portada con el gancho, música y tu cierre de marca.</span></li>
 <li><b>Publicas · 1 toque</b><span>Cuando tu audiencia está activa. También aparece en la landing del inmueble.</span></li></ol>`; }
function tarjetaVideo(v, x) { const e = EST_V[v.estado] || EST_V.edicion;
  return `<div class="vcard"><div class="vthumb" style="background-image:${v.portada ? `url('${esc(v.portada)}')` : tono(x?.id || v.id)};background-size:cover;background-position:center">${I('play')}${v.duracion ? `<span>${v.duracion} s</span>` : ''}</div>
   <div class="vtx"><b>${esc(v.titulo)}</b>${x && location.hash.startsWith('#/videos') ? `<small>${esc(x.titulo)}</small>` : ''}<span class="chip ${e[0]}">${e[1]}${v.progreso != null && v.estado === 'subiendo' ? ' ' + v.progreso + ' %' : ''}</span>
   <div class="fila" style="gap:6px;flex-wrap:wrap">${v.url ? `<a class="btn sec mini" href="${esc(v.url)}" target="_blank" rel="noopener">${I('play')} Ver / descargar</a>` : ''}${v.estado === 'listo' ? `<button class="btn prim mini" data-publicar="${v.id}">Marcar como publicado</button>` : ''}</div></div></div>`; }

/* ============ Hojas de trabajo ============ */
function hojaGrabar(x, i) {
  hoja(`<span class="eyebrow">Pregunta ${i + 1} de 15 · ${esc(x.titulo)}</span><h2 class="serif">${FAQ[i]}</h2>
   <div class="guion"><div><small>Gancho · 3 s</small><p>Di la pregunta mirando a cámara: «${FAQ[i]}»</p></div>
    <div><small>Respuesta · 20 a 30 s</small><p>Tres datos concretos. Enseña lo que dices: si hablas de luz, graba la ventana.</p></div>
    <div><small>Cierre · 3 s</small><p>«Escríbeme y te envío el recorrido completo».</p></div></div>
   <ul class="tips"><li>${I('check')} Móvil en vertical y a la altura de los ojos</li><li>${I('check')} De cara a la ventana, nunca a contraluz</li><li>${I('check')} No importa equivocarse: cortamos nosotros</li></ul>
   <label class="btn prim" style="width:100%;margin-top:14px">${I('grabar')} Grabar con la cámara<input type="file" accept="video/*" capture="user" id="cam" hidden></label>
   <button class="btn sec" style="width:100%;margin-top:10px" id="yaTengo">${I('subir')} Ya lo tengo grabado</button>
   <div class="acc"><button class="btn sec" data-cerrar>Ahora no</button></div>`,
  h => { h.querySelector('#cam').onchange = e => { const f = e.target.files[0]; if (f) { cerrarHoja(); subirVideo(x.id, f, FAQ[i], i); } };
    h.querySelector('#yaTengo').onclick = () => { cerrarHoja(); hojaSubirVideo(x.id, i); }; });
}
function hojaSubirVideo(inmId, faq) {
  const mios = (esAdmin() ? S.inm : misInm());
  if (!mios.length) return aviso('Primero crea un inmueble');
  hoja(`<span class="eyebrow">Subir video</span><h2 class="serif">Etiquétalo y nosotros lo editamos</h2>
   <label class="subir" style="display:block;cursor:pointer">${I('subir')}<h3 style="margin-top:8px" id="nomV">Elegir video</h3><small class="tenue">Vertical, hasta 3 minutos. Desde la galería o la cámara.</small><input type="file" accept="video/*" id="fileV" hidden></label>
   <label class="campo"><span>¿De qué inmueble es?</span><select id="selInm">${mios.map(x => `<option value="${x.id}" ${x.id === inmId ? 'selected' : ''}>${esc(x.titulo)} · ${esc(x.zona)}</option>`).join('')}</select></label>
   <label class="campo"><span>¿Qué responde?</span><select id="selFaq"><option value="">Recorrido u otro (escribe el título abajo)</option>${FAQ.map((f, i) => `<option value="${i}" ${i === faq ? 'selected' : ''}>${i + 1}. ${f}</option>`).join('')}</select></label>
   <label class="campo" id="campoT"><span>Título</span><input id="titV" placeholder="Ej.: Recorrido en 30 segundos" autocomplete="off"></label>
   <p class="error" id="errV" role="alert"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="okV">Enviar a edición</button></div>`,
  h => { const f = h.querySelector('#fileV'), sf = h.querySelector('#selFaq'), ct = h.querySelector('#campoT');
    const sync = () => { ct.style.display = sf.value === '' ? 'block' : 'none'; }; sync(); sf.onchange = sync;
    f.onchange = () => { if (f.files.length) h.querySelector('#nomV').textContent = f.files[0].name; };
    h.querySelector('#okV').onclick = () => { const inm = h.querySelector('#selInm').value, fq = sf.value === '' ? null : +sf.value, tit = fq != null ? FAQ[fq] : h.querySelector('#titV').value.trim();
      if (!f.files.length) { h.querySelector('#errV').textContent = 'Elige el video que quieres subir.'; return; }
      if (!tit) { h.querySelector('#errV').textContent = 'Escribe un título para encontrarlo después.'; return; }
      if (f.files[0].size > 500 * 1024 * 1024) { h.querySelector('#errV').textContent = 'El video supera 500 MB. Recórtalo o grábalo en 1080p.'; return; }
      cerrarHoja(); subirVideo(inm, f.files[0], tit, fq); }; });
}
async function subirVideo(inmId, archivo, titulo, faq) {
  const base = ['inmobiliarias', S.tid, 'inmuebles', inmId, 'videos'];
  const ref = fs.doc(fs.collection(db, ...base));
  const ruta = `inmobiliarias/${S.tid}/inmuebles/${inmId}/videos/${ref.id}-${archivo.name.replace(/[^\w.\-]/g, '_')}`;
  await fs.setDoc(ref, { titulo, faq, estado: 'subiendo', progreso: 0, ruta, autor: S.user.uid, creado: fs.serverTimestamp() });
  aviso('Subiendo video…');
  try {
    if (!storage) throw new Error('sin-storage');
    const t = fst.uploadBytesResumable(fst.ref(storage, ruta), archivo, { contentType: archivo.type || 'video/mp4' });
    let ultimo = 0;
    t.on('state_changed', s => { const p = Math.round(s.bytesTransferred / s.totalBytes * 100); if (p - ultimo >= 10) { ultimo = p; fs.updateDoc(ref, { progreso: p }).catch(() => {}); } });
    await t;
    await fs.updateDoc(ref, { estado: 'procesando', progreso: 100 });
    if (faq != null) await fs.updateDoc(refInm(inmId), { faqHechas: fs.increment(1) }).catch(() => {});
    aviso('Recibido. Lo editamos en unos minutos: vertical, sonido nivelado y comprimido para redes.');
    servidor('procesarVideo', { iid: inmId, vid: ref.id }).catch(e => console.warn('edición automática', e));
  } catch (e) {
    console.error(e); await fs.deleteDoc(ref).catch(() => {});
    aviso(e.message === 'sin-storage' || /storage|bucket|unauthorized|404/i.test(String(e.code || e.message)) ? 'La subida de videos se activa en cuanto el almacenamiento esté listo.' : 'No se pudo subir el video. Inténtalo de nuevo.');
  }
}
async function publicarVideo(x, vid) { await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'videos', vid), { estado: 'pub', publicado: fs.serverTimestamp() }); await fs.updateDoc(refInm(x.id), { videosListos: fs.increment(-1) }).catch(() => {}); aviso('Marcado como publicado'); }
function hojaInteresado(x) {
  hoja(`<span class="eyebrow">${esc(x.titulo)}</span><h2 class="serif">Nuevo interesado</h2>
   <label class="campo"><span>Nombre</span><input id="iNom" autocomplete="off"></label>
   <label class="campo"><span>Teléfono (WhatsApp)</span><input id="iTel" type="tel" inputmode="tel" placeholder="+34 600 000 000" autocomplete="off"></label>
   <label class="campo"><span>¿De dónde viene?</span><select id="iOri">${['Idealista', 'Fotocasa', 'Instagram', 'TikTok', 'Landing', 'Referido', 'Cartel', 'Otro'].map(o => `<option>${o}</option>`).join('')}</select></label>
   <label class="campo"><span>Nota</span><input id="iNota" placeholder="Qué busca, presupuesto, dudas…" autocomplete="off"></label>
   <p class="error" id="errI" role="alert"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="ok">Guardar</button></div>`,
  h => h.querySelector('#ok').onclick = async () => { const nombre = h.querySelector('#iNom').value.trim(); if (nombre.length < 2) { h.querySelector('#errI').textContent = 'Escribe el nombre.'; return; }
    const ref = fs.doc(fs.collection(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'interesados'));
    const bt = fs.writeBatch(db);
    bt.set(ref, { nombre, telefono: h.querySelector('#iTel').value.trim(), origen: h.querySelector('#iOri').value, nota: h.querySelector('#iNota').value.trim(), estado: 'Nuevo', creado: fs.serverTimestamp() });
    await bt.commit(); cerrarHoja(); aviso('Interesado guardado. Respóndele ahora.'); });
}
function hojaSeguimiento(x, d) {
  hoja(`<span class="eyebrow">Seguimiento · ${esc(d.nombre)}</span><h2 class="serif">${esc(d.estado)}${d.nota ? ' · ' + esc(d.nota) : ''}</h2>
   <label class="campo"><span>Estado</span><select id="est">${['Nuevo', 'Contactado', 'Visita agendada', 'Visita hecha', 'Oferta', 'Descartado'].map(e => `<option ${e === d.estado ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
   <label class="campo"><span>Plantilla</span><select id="pl">${SEGUIMIENTO.map((s, i) => `<option value="${i}" ${(d.estado === 'Visita hecha' && i === 2) || (d.estado === 'Nuevo' && i === 0) ? 'selected' : ''}>${s[0]}</option>`).join('')}</select></label>
   <label class="campo"><span>Mensaje · edítalo si quieres</span><textarea id="txt"></textarea></label>
   ${d.telefono ? '' : '<p class="tenue" style="font-size:13px">Sin teléfono guardado: WhatsApp te pedirá elegir el contacto.</p>'}
   <div class="fila" style="gap:8px;flex-wrap:wrap;margin:6px 0 4px"><button class="btn sec mini" id="agV">${I('agenda')} Agendar visita</button>${d.oferta ? `<button class="btn oro mini" id="ofP">${d.ofertaToken ? 'Reenviar' : 'Enviar'} oferta al propietario</button>` : ''}</div>
   ${d.oferta ? `<p class="tenue" style="font-size:13px">Oferta: <b>${eur(d.oferta, x.moneda)}</b>${d.ofertaEstado ? ` · ${{ enviada: 'enviada al propietario, sin respuesta', aceptada: '✅ aceptada', contraoferta: `contraoferta de ${eur(d.contraoferta, x.moneda)}`, rechazada: 'rechazada' }[d.ofertaEstado] || ''}` : ''}${d.respuestaPropietario ? ` · «${esc(d.respuestaPropietario)}»` : ''}</p>` : ''}
   <div class="acc"><button class="btn sec" data-cerrar>Cerrar</button><a class="btn prim" id="wa" target="_blank" rel="noopener">${I('wa')} Abrir en WhatsApp</a></div>`,
  h => { const pl = h.querySelector('#pl'), tx = h.querySelector('#txt'), wa = h.querySelector('#wa'), est = h.querySelector('#est');
    const set = () => { tx.value = rellenar(SEGUIMIENTO[+pl.value][1], x, d.nombre.split(' ')[0]); wa.href = waLink(tx.value, d.telefono); }; set(); pl.onchange = set; tx.oninput = () => wa.href = waLink(tx.value, d.telefono);
    const guardarEstado = async nuevo => { if (nuevo === d.estado) return; const bt = fs.writeBatch(db); const dias = { Contactado: 2, 'Visita agendada': 0, 'Visita hecha': 1, Oferta: 1 }[nuevo];
      bt.update(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'interesados', d.id), { estado: nuevo, ultimo: fs.serverTimestamp(), proxima: dias == null ? null : fs.Timestamp.fromMillis(Date.now() + Math.max(dias, 0.5) * 864e5) });
      await bt.commit(); };
    est.onchange = () => guardarEstado(est.value).then(() => aviso('Estado actualizado'));
    wa.onclick = () => { if (d.estado === 'Nuevo' && est.value === 'Nuevo') guardarEstado('Contactado'); setTimeout(cerrarHoja, 300); };
    h.querySelector('#agV').onclick = () => hojaVisita(x, d);
    const op = h.querySelector('#ofP'); if (op) op.onclick = () => enviarOferta(x, d, op); });
}
function hojaPropietario(x) {
  const p = S.privado[x.id] || {};
  hoja(`<span class="eyebrow">Datos privados</span><h2 class="serif">Propietario de ${esc(x.titulo)}</h2>
   <label class="campo"><span>Nombre</span><input id="pNom" value="${esc(p.nombre || '')}" autocomplete="off"></label>
   <label class="campo"><span>Correo</span><input id="pEm" type="email" value="${esc(p.email || '')}" autocomplete="off"></label>
   <label class="campo"><span>Teléfono (WhatsApp)</span><input id="pTel" type="tel" value="${esc(p.telefono || '')}" autocomplete="off"></label>
   <label class="campo"><span>Dirección</span><input id="pDir" value="${esc(p.direccion || '')}" autocomplete="off"></label>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="ok">Guardar</button></div>`,
  h => h.querySelector('#ok').onclick = async () => { await fs.setDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'privado', 'propietario'), { nombre: h.querySelector('#pNom').value.trim(), email: h.querySelector('#pEm').value.trim(), telefono: h.querySelector('#pTel').value.trim(), direccion: h.querySelector('#pDir').value.trim() }, { merge: true }); cerrarHoja(); aviso('Guardado'); });
}
function hojaCrear() {
  hoja(`<span class="eyebrow">Crear</span><h2 class="serif">¿Qué quieres hacer?</h2>
   <div class="menu-crear"><a href="#/nuevo" data-cerrar>${I('casas')}<div><b>Nuevo inmueble</b><small>Contrato, datos y fotos · 3 min</small></div></a>
    <button id="mcV">${I('video')}<div><b>Subir un video</b><small>Lo etiquetas a un inmueble y lo editamos</small></div></button></div>`,
  h => { h.querySelector('#mcV').onclick = () => { cerrarHoja(); hojaSubirVideo((misInm()[0] || {}).id); }; });
}

let nuevo = { moneda: leerLocal('moneda', 'USD'), ex: true, pct: 5, precio: '', op: 'venta', paso: 1, email: '', titulo: '', zona: '', m2: '', hab: '', banos: '', propNombre: '', propTel: '', direccion: '' };
VV.nuevo = () => {
  const g = nuevo.precio ? (nuevo.op === 'alquiler' ? +nuevo.precio * reparto() : +nuevo.precio * nuevo.pct / 100 * reparto()) : 0;
  return `<div class="vista">
   <div class="eyebrow">Nuevo inmueble · paso ${nuevo.paso} de 2</div>
   <h1 class="saludo">${nuevo.paso === 1 ? 'Primero, <em>tu comisión.</em>' : 'Ahora, <em>el inmueble.</em>'}</h1>
   <p class="sub">${nuevo.paso === 1 ? 'El contrato es el paso uno. Lo demás lo preparamos nosotros.' : 'Solo lo imprescindible. Las fotos las subes después desde la ficha.'}</p>
   <div class="pasos" aria-hidden="true"><span class="on"></span><span class="${nuevo.paso > 1 ? 'on' : ''}"></span></div>
   <div class="rejilla dos-col"><div class="tarjeta">
    ${nuevo.paso === 1 ? `<h2>Contrato de servicio</h2>
    <div class="opciones" role="radiogroup" aria-label="Tipo de contrato">${[[true, 5], [true, 6], [false, 5], [false, 6]].map(o => `<button class="opcion ${nuevo.ex === o[0] && nuevo.pct === o[1] ? 'on' : ''}" role="radio" aria-checked="${nuevo.ex === o[0] && nuevo.pct === o[1]}" data-ex="${o[0]}" data-pct="${o[1]}"><span class="pct">${o[1]} %</span><b>${o[0] ? 'Exclusiva' : 'Sin exclusiva'}</b><small>${o[0] ? '180 días · comisión blindada' : '90 días · compites con otros'}</small></button>`).join('')}</div>
    <div class="rejilla" style="grid-template-columns:1fr 1fr;gap:10px"><label class="campo"><span>Moneda</span><select id="moneda"><option value="USD" ${nuevo.moneda === 'USD' ? 'selected' : ''}>Dólares (US$)</option><option value="EUR" ${nuevo.moneda === 'EUR' ? 'selected' : ''}>Euros (€)</option></select></label>
    <label class="campo"><span>Operación</span><select id="op"><option value="venta" ${nuevo.op === 'venta' ? 'selected' : ''}>Venta</option><option value="alquiler" ${nuevo.op === 'alquiler' ? 'selected' : ''}>Alquiler</option></select></label></div>
    <label class="campo"><span>Precio ${nuevo.op === 'alquiler' ? 'mensual ' : ''}(${nuevo.moneda === 'USD' ? 'US$' : '€'})</span><input id="precio" inputmode="numeric" autocomplete="off" placeholder="Ej.: 350.000" value="${nuevo.precio ? Number(nuevo.precio).toLocaleString('es-ES') : ''}"></label>
    <label class="campo"><span>Nombre del propietario</span><input id="propNombre" autocomplete="off" value="${esc(nuevo.propNombre)}"></label>
    <label class="campo"><span>Correo del propietario</span><input id="email" type="email" autocomplete="off" placeholder="propietario@correo.com" value="${esc(nuevo.email)}"></label>
    <label class="campo"><span>Teléfono del propietario (opcional)</span><input id="propTel" type="tel" autocomplete="off" value="${esc(nuevo.propTel)}"></label>`
    : `<h2>Datos básicos</h2>
    <label class="campo"><span>Título del anuncio</span><input id="titulo" placeholder="Ej.: Apartamento con vista al Ávila" autocomplete="off" value="${esc(nuevo.titulo)}"></label>
    <label class="campo"><span>Zona (pública)</span><input id="zona" placeholder="Ej.: Altamira, Caracas" autocomplete="off" value="${esc(nuevo.zona)}"></label>
    <label class="campo"><span>Dirección exacta (privada)</span><input id="direccion" placeholder="Calle, número, piso" autocomplete="off" value="${esc(nuevo.direccion)}"></label>
    <div class="rejilla" style="grid-template-columns:1fr 1fr 1fr;gap:10px"><label class="campo"><span>m²</span><input id="m2" inputmode="numeric" value="${esc(nuevo.m2)}"></label><label class="campo"><span>Habitaciones</span><input id="hab" inputmode="numeric" value="${esc(nuevo.hab)}"></label><label class="campo"><span>Baños</span><input id="banos" inputmode="numeric" value="${esc(nuevo.banos)}"></label></div>`}
    ${nuevo.err ? `<p class="error" role="alert">${esc(nuevo.err)}</p>` : ''}
    <button class="btn prim" style="margin-top:18px;width:100%" id="sig">${nuevo.paso === 1 ? 'Continuar' : 'Crear inmueble'} ${I(nuevo.paso === 1 ? 'flecha' : 'avion')}</button>
    ${nuevo.paso > 1 ? `<button class="btn sec" style="width:100%;margin-top:10px" id="atras">${I('atras')} Volver</button>` : ''}
   </div>
   <div class="ganancia-viva" aria-live="polite"><span class="eyebrow" style="color:var(--champan)">Tu comisión estimada</span>
    <div class="n">${g ? eur(g, nuevo.moneda) : '—'}</div><p>${g ? `${nuevo.ex ? 'Exclusiva' : 'Sin exclusiva'} · ${nuevo.op === 'alquiler' ? '1 mes' : nuevo.pct + ' %'} · tu parte del ${Math.round(reparto() * 100)} %` : 'Escribe el precio y la verás crecer.'}</p>
    <ul class="entrega"><li>${I('doc')} Contrato con tu comisión</li><li>${I('video')} Plan de 15 videos con guion</li><li>${I('cubo')} Recorrido 3D</li><li>${I('web')} Landing con ofertas y visitas</li><li>${I('chat')} Seguimiento por WhatsApp</li></ul></div>
   </div></div>`;
};
VV.nuevo.activar = () => {
  const lee = () => ['titulo', 'zona', 'direccion', 'm2', 'hab', 'banos', 'email', 'propNombre', 'propTel'].forEach(k => { const e = $('#' + k); if (e) nuevo[k] = e.value.trim(); });
  document.querySelectorAll('.opcion[data-pct]').forEach(b => b.onclick = () => { lee(); nuevo.ex = b.dataset.ex === 'true'; nuevo.pct = +b.dataset.pct; render(); });
  const p = $('#precio'); if (p) p.oninput = () => { nuevo.precio = p.value.replace(/\D/g, '').slice(0, 9); nuevo.err = '';
    const g = nuevo.precio ? (nuevo.op === 'alquiler' ? +nuevo.precio * reparto() : +nuevo.precio * nuevo.pct / 100 * reparto()) : 0; $('.ganancia-viva .n').textContent = g ? eur(g, nuevo.moneda) : '—'; };
  if (p) p.onblur = () => { if (nuevo.precio) p.value = Number(nuevo.precio).toLocaleString('es-ES'); };
  const o = $('#op'); if (o) o.onchange = () => { lee(); nuevo.op = o.value; render(); };
  const mo = $('#moneda'); if (mo) mo.onchange = () => { lee(); nuevo.moneda = mo.value; guardarLocal('moneda', mo.value); render(); };
  const at = $('#atras'); if (at) at.onclick = () => { lee(); nuevo.paso = 1; nuevo.err = ''; render(); };
  $('#sig').onclick = async () => {
    lee(); nuevo.err = '';
    if (nuevo.paso === 1) {
      if (!nuevo.precio) nuevo.err = 'Escribe el precio para calcular tu comisión.';
      else if (!/^\S+@\S+\.\S+$/.test(nuevo.email)) nuevo.err = 'Necesitamos el correo del propietario para el contrato.';
      if (nuevo.err) return render();
      nuevo.paso = 2; return render();
    }
    if (nuevo.titulo.length < 3) { nuevo.err = 'Escribe un título para el anuncio.'; return render(); }
    if (nuevo.zona.length < 2) { nuevo.err = 'Escribe la zona.'; return render(); }
    $('#sig').disabled = true;
    try { const id = await crearInmueble(nuevo); nuevo = { moneda: leerLocal('moneda', 'USD'), ex: true, pct: 5, precio: '', op: 'venta', paso: 1, email: '', titulo: '', zona: '', m2: '', hab: '', banos: '', propNombre: '', propTel: '', direccion: '' }; aviso('Inmueble creado. Siguiente: la firma del contrato.'); location.hash = '#/inmueble/' + id; }
    catch (e) { console.error(e); nuevo.err = 'No se pudo crear. Revisa tu conexión e inténtalo de nuevo.'; render(); }
  };
};

VV.videos = q => {
  const f = q.get('inm'); const mios = esAdmin() ? S.inm : misInm();
  mios.forEach(x => suscribirDetalle(x.id));
  const todos = mios.flatMap(x => (S.videos[x.id] || []).map(v => ({ ...v, _x: x })));
  const lista = todos.filter(v => !f || v._x.id === f);
  const n = e => todos.filter(v => v.estado === e).length;
  return `<div class="vista"><div class="eyebrow">Estudio de video</div>
   <h1 class="saludo">Tú grabas. <em>Nosotros editamos.</em></h1>
   <p class="sub">Cada video queda etiquetado en su inmueble. Cuantas más preguntas respondes en video, menos visitas pierdes.</p>
   <div class="fila" style="gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn prim" id="subirG">${I('subir')} Subir video</button></div>
   <div class="kpis seccion">${[['Publicados', n('pub'), 'en total'], ['Listos', n('listo'), 'para publicar'], ['En edición', n('edicion'), 'listos en 24 h'], ['Inmuebles', mios.length, 'con biblioteca']].map(k => `<div class="tarjeta"><span class="eyebrow">${k[0]}</span><div class="n">${k[1]}</div><small>${k[2]}</small></div>`).join('')}</div>
   <div class="filtros"><button data-fi="" class="${!f ? 'on' : ''}">Todos<b>${todos.length}</b></button>${mios.map(x => `<button data-fi="${x.id}" class="${f === x.id ? 'on' : ''}">${esc(x.titulo)}<b>${(S.videos[x.id] || []).length}</b></button>`).join('')}</div>
   <div class="rejilla dos-col"><div class="tarjeta"><div class="biblio ancha">${lista.map(v => tarjetaVideo(v, v._x)).join('') || '<p class="sub">Aún no hay videos. Sube el primero o empieza el reto de las 15 preguntas desde la ficha de un inmueble.</p>'}</div></div>
   <div class="tarjeta como"><h2>Cómo funciona</h2>${pasosVideo()}</div></div></div>`;
};
VV.videos.activar = () => { $('#subirG').onclick = () => hojaSubirVideo((misInm()[0] || {}).id); document.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => location.hash = '#/videos' + (b.dataset.fi ? '?inm=' + b.dataset.fi : '')); };

const LECC = [
  ['Contrato', 'Cómo pedir la exclusiva sin sonar a vendedor', 'Enseña lo que harás: video, 3D e informe semanal. La exclusiva se pide sola.'],
  ['Producción', 'Las 6 fotos que hacen el recorrido 3D', 'Centro del ambiente, 0,5×, giro completo y una al techo.'],
  ['Lanzamiento', 'El gancho de los 3 primeros segundos', 'Precio + pregunta retiene más que cualquier adjetivo.'],
  ['Lanzamiento', 'Publicar 3 a 5 veces por semana', 'La constancia vence a la producción perfecta.'],
  ['Demanda', 'Responder en menos de 5 minutos', 'Cada minuto de espera enfría al interesado.'],
  ['Cierre', 'Presentar una oferta al propietario', 'Ordena precio, forma de pago y plazos, sin opinar.']];
VV.escuela = () => `<div class="vista"><div class="eyebrow">Escuela Despegue</div>
  <h1 class="saludo">Aprende en 60 segundos, <em>aplícalo hoy.</em></h1>
  <p class="sub">Lecciones cortas, cada una ligada a una etapa de tus inmuebles.</p>
  <div class="rejilla tres seccion">${LECC.map(l => { const x = misInm().find(z => ETAPAS[z.etapa] === l[0]); return `<div class="tarjeta"><span class="chip">${l[0]}</span><div class="leccion" style="margin-top:14px"><span class="play">${I('play')}</span><div><h3>${l[1]}</h3><p class="sub" style="font-size:13.5px;margin-top:4px">${l[2]}</p></div></div>${x ? `<a class="btn sec" style="margin-top:14px;width:100%" href="#/inmueble/${x.id}">Aplicar a ${esc(x.titulo)} ${I('flecha')}</a>` : ''}</div>`; }).join('')}</div></div>`;

VV.equipo = () => {
  if (!(esAdmin() && S.inmo?.tipo === 'agencia')) return `<div class="vista"><div class="eyebrow">Equipo</div><h1 class="saludo">Trabajas <em>por tu cuenta.</em></h1>
   <p class="sub">La Torre de control (ver a todo el equipo, quién está atascado y quién lleva ritmo) es del plan Agencia.</p><a class="btn prim seccion" href="/inmobiliaria/#planes">Ver el plan Agencia</a></div>`;
  const porAsesor = S.miembros.map(m => { const xs = S.inm.filter(x => x.asesor === m.id); return { ...m, n: xs.length, juego: xs.reduce((a, x) => a + comision(x), 0), juegoTxt: total(xs, comision), atasc: xs.filter(x => diasDesde(x.etapaDesde) > 7).length, nuevos: xs.reduce((a, x) => a + nuevosDe(x.id).length, 0) }; });
  const et = ETAPAS.map((_, i) => S.inm.filter(x => x.etapa === i).length), sum = Math.max(1, et.reduce((a, b) => a + b, 0)), col = ['#C9BFAE', '#A68B5B', '#2A4078', '#0E1838', '#2F7D5B'];
  const atascados = S.inm.filter(x => diasDesde(x.etapaDesde) > 7).sort((a, b) => diasDesde(b.etapaDesde) - diasDesde(a.etapaDesde)).slice(0, 5);
  return `<div class="vista"><div class="eyebrow">Torre de control · ${esc(S.inmo.nombre)}</div>
   <h1 class="saludo">${total(S.inm, comision)} <em class="oro">en juego.</em></h1>
   <p class="sub">Lo que importa del equipo, sin informes que nadie lee.</p>
   <div class="kpis seccion">${[['Inmuebles', S.inm.length, 'en la cartera'], ['Exclusivas', S.inm.length ? Math.round(S.inm.filter(x => x.exclusiva).length / S.inm.length * 100) + ' %' : '—', 'de la cartera'], ['Sin responder', S.inm.reduce((a, x) => a + nuevosDe(x.id).length, 0), 'interesados nuevos'], ['Atascados', atascados.length, 'más de 7 días']].map(k => `<div class="tarjeta"><span class="eyebrow">${k[0]}</span><div class="n">${k[1]}</div><small>${k[2]}</small></div>`).join('')}</div>
   <div class="tarjeta seccion"><h2>Dónde está cada inmueble</h2><div class="reparto">${et.map((n, i) => n ? `<div style="width:${n / sum * 100}%;background:${col[i]}">${n}</div>` : '').join('') || '<div style="width:100%;background:var(--arena);color:var(--gris)">Sin inmuebles</div>'}</div>
    <div class="leyenda">${ETAPAS.map((n, i) => `<span><i style="background:${col[i]}"></i>${n}</span>`).join('')}</div></div>
   <div class="rejilla dos-col seccion"><div class="tarjeta"><h2 style="margin-bottom:12px">Equipo</h2><div class="scroll-x"><table class="equipo"><thead><tr><th>Persona</th><th>En juego</th><th class="opc">Inmuebles</th><th>Sin responder</th></tr></thead>
    <tbody>${porAsesor.sort((a, b) => b.juego - a.juego).map(a => `<tr><td><div class="fila"><span class="avatar">${esc((a.nombre || '?').split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div><b>${esc(a.nombre)}</b><br><small class="tenue">${a.rol === 'admin' ? 'Dirección' : 'Asesor'}</small></div></div></td><td class="num">${a.juegoTxt}</td><td class="num opc">${a.n}</td><td><span class="chip ${a.nuevos ? 'mal' : 'ok'}">${a.nuevos}</span>${a.id !== S.user.uid ? ` <button class="enlace" data-quitarm="${a.id}" data-nombre="${esc(a.nombre)}" style="font-size:12px">Quitar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="tarjeta"><h2>Necesitan un empujón</h2><small class="tenue">Más de 7 días en la misma etapa.</small>
     <ul class="cola" style="margin-top:8px">${atascados.map(x => `<li><span class="num" style="border-color:var(--arcilla);color:var(--arcilla)">${I('alerta')}</span><div class="tx"><b><a href="#/inmueble/${x.id}" style="text-decoration:none">${esc(x.titulo)}</a></b><small>${esc(x.asesorNombre || '')} · ${ETAPAS[x.etapa]}</small></div><span class="chip mal">${diasDesde(x.etapaDesde)} días</span></li>`).join('') || '<li><div class="tx"><b>Nada atascado.</b><small>Buen ritmo.</small></div></li>'}</ul></div></div>${bloqueInvitar()}</div>`;
};
VV.equipo.activar = () => activarEquipo();

VV.cuenta = () => `<div class="vista"><div class="eyebrow">Tu cuenta</div><h1 class="saludo">${esc(S.perfil?.nombre || '')}</h1>
  <p class="sub">${esc(S.user?.email || '')} · ${esc(S.inmo?.nombre || '')} · ${esAdmin() ? 'Dirección' : 'Asesor'}</p>
  <div class="rejilla dos-col seccion">${bloquePlan()}
  <div class="tarjeta"><h2>Tu WhatsApp</h2><p class="sub" style="margin-top:6px">Aparece en tus landings para que los interesados te escriban.</p><div class="fila" style="gap:8px;margin-top:10px"><input id="telC" type="tel" value="${esc(S.perfil?.telefono || '')}" placeholder="+58 412 000 0000" style="flex:1;padding:10px 12px;border:1px solid var(--arena-2);border-radius:10px"><button class="btn prim mini" id="guardarTel">Guardar</button></div></div>
  <div class="tarjeta"><h2>Sesión</h2><p class="sub" style="margin-top:6px">Cierra la sesión en este dispositivo.</p><button class="btn sec" style="margin-top:12px" id="salirC">${I('salir')} Cerrar sesión</button></div></div>
  <div class="rejilla dos-col seccion"><a class="tarjeta" href="#/escuela" style="text-decoration:none"><h2>${I('escuela')} Escuela</h2><p class="sub">Lecciones de 60 segundos.</p></a><a class="tarjeta" href="#/equipo" style="text-decoration:none"><h2>${I('torre')} Equipo</h2><p class="sub">Tu equipo y la Torre de control.</p></a>${esAdmin() ? `<a class="tarjeta" href="#/ajustes" style="text-decoration:none"><h2>${I('web')} Ajustes de la inmobiliaria</h2><p class="sub">Nombre, reparto, catálogo y dominio propio.</p></a>` : ''}</div></div>`;
VV.cuenta.activar = () => { activarPlan(); $('#salirC').onclick = () => fa.signOut(auth); $('#guardarTel').onclick = async () => { const t = $('#telC').value.trim(); await fs.updateDoc(fs.doc(db, 'usuarios', S.user.uid), { telefono: t }); S.perfil.telefono = t; aviso('WhatsApp guardado'); }; };



/* ============ Interesados: todos los contactos de mi cartera en una sola bandeja ============ */
const ESTADOS_INT = ['Nuevo', 'Contactado', 'Visita agendada', 'Visita hecha', 'Oferta', 'Descartado'];
function todosInteresados() {
  const r = [];
  for (const x of misInm()) for (const d of S.interesados[x.id] || []) r.push({ x, d });
  const ahora = Date.now(), peso = ({ d }) => d.estado === 'Nuevo' ? 0 : d.proxima?.toMillis && d.proxima.toMillis() <= ahora && d.estado !== 'Descartado' ? 1 : d.estado === 'Descartado' ? 3 : 2;
  return r.sort((a, b) => peso(a) - peso(b) || (b.d.creado?.toMillis?.() || 0) - (a.d.creado?.toMillis?.() || 0));
}
VV.interesados = q => {
  const f = q.get('e') || 'activos', todos = todosInteresados();
  const lista = todos.filter(({ d }) => f === 'activos' ? d.estado !== 'Descartado' : d.estado === f);
  const n = e => todos.filter(({ d }) => e === 'activos' ? d.estado !== 'Descartado' : d.estado === e).length;
  const venc = todos.filter(({ d }) => d.estado !== 'Nuevo' && d.estado !== 'Descartado' && d.proxima?.toMillis && d.proxima.toMillis() <= Date.now()).length;
  return `<div class="vista"><div class="eyebrow">Interesados</div><h1 class="saludo">${n('Nuevo') ? `${n('Nuevo')} sin responder` : 'Bandeja al día'}${venc ? ` · ${venc} por seguir` : ''}</h1>
  <p class="sub">Todos tus contactos de la landing, portales y redes. Los más urgentes, arriba.</p>
  <div class="filtros" style="margin-top:16px">${['activos', ...ESTADOS_INT].map(e => `<a href="#/interesados?e=${encodeURIComponent(e)}" class="${f === e ? 'on' : ''}">${e === 'activos' ? 'Activos' : e}<b>${n(e)}</b></a>`).join('')}</div>
  <div class="tarjeta seccion">${lista.length ? lista.map(({ x, d }, i) => `<div class="lead int"><span class="avatar">${esc(d.nombre.split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div class="tx"><b>${esc(d.nombre)}</b> <span class="chip ${d.estado === 'Nuevo' ? 'mal' : d.estado === 'Oferta' ? 'oro' : ''}">${esc(d.estado)}</span>
    <small><a href="#/inmueble/${x.id}?t=int">${esc(x.titulo)}</a> · ${esc(d.origen || '')}${d.creado?.toDate ? ' · ' + haceCuanto(d.creado.toDate()) : ''}</small>
    <small>${[d.telefono && esc(d.telefono), d.email && `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>`].filter(Boolean).join(' · ') || 'Sin contacto'}${d.oferta ? ` · <b>Oferta ${eur(d.oferta, x.moneda)}</b>` : ''}</small>
    ${d.proxima?.toDate && d.estado !== 'Descartado' ? `<small class="nota">${I('reloj')} Seguimiento: ${d.proxima.toDate().toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</small>` : ''}</div>
    <button class="btn prim mini" data-gi="${i}">${I('wa')} Seguimiento</button></div>`).join('')
    : `<p class="sub">${todos.length ? 'Nada en este filtro.' : 'Aún no hay interesados. Publica la landing de un inmueble y llegarán solos.'}</p>`}</div></div>`;
};
VV.interesados.activar = q => {
  const f = q.get('e') || 'activos';
  const lista = todosInteresados().filter(({ d }) => f === 'activos' ? d.estado !== 'Descartado' : d.estado === f);
  document.querySelectorAll('[data-gi]').forEach(b => b.onclick = () => { const { x, d } = lista[+b.dataset.gi]; hojaSeguimiento(x, d); });
};


/* ============ Prospección (solo dirección): de un anuncio de Flex a una propuesta personalizada ============ */
const EST_P = ['Por contactar', 'Contactado', 'Respondió', 'Demo enviada', 'Cliente', 'Descartado'];
const urlPropuesta = id => `${location.origin}/inmobiliaria/servicio/?p=${id}`;
function leerAnuncio(t) {
  const txt = String(t || '').replace(/\r/g, '');
  const lineas = txt.split('\n').map(l => l.trim()).filter(Boolean);
  const email = (txt.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [''])[0].toLowerCase();
  const tels = [...txt.matchAll(/(\+?\d[\d\s().-]{8,}\d)/g)].map(m => m[1].replace(/[^\d+]/g, '')).filter(n => n.replace(/\D/g, '').length >= 10 && n.replace(/\D/g, '').length <= 13);
  const tel = tels.find(n => /^(\+?58)?0?4\d{9}$/.test(n.replace(/^\+/, '')) || /^\+?58/.test(n)) || tels[0] || '';
  const codigo = (txt.match(/\b(\d{2}-\d{3,6})\b/) || ['', ''])[1];
  const precio = (txt.match(/(?:US\$|\$|USD)\s?([\d.,]{4,})/i) || ['', ''])[1];
  let nombre = '';
  const iMail = lineas.findIndex(l => email && l.toLowerCase().includes(email)), iTel = lineas.findIndex(l => tel && l.replace(/[^\d+]/g, '').includes(tel.replace(/^\+/, '').slice(-9)));
  const ref = [iMail, iTel].filter(i => i >= 0).sort((a, b) => a - b)[0];
  const esNombre = l => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ.]+){1,3}$/.test(l) && !/Caracas|Venezuela|Rent|House|Flex|Inmueble|Apartamento|Casa|Oficina|Precio/i.test(l);
  if (ref != null) for (let i = ref; i >= Math.max(0, ref - 6); i--) if (esNombre(lineas[i])) { nombre = lineas[i]; break; }
  if (!nombre) nombre = lineas.find(esNombre) || '';
  const oficina = (lineas.find(l => /rent\s?-?a\s?-?house|remax|re\/max|century|coldwell|keller/i.test(l)) || '').slice(0, 80);
  const inmueble = (lineas.find(l => /apartamento|casa|townhouse|penthouse|oficina|local|terreno|quinta|anexo/i.test(l) && l.length < 120) || '').slice(0, 120);
  return { nombre, email, telefono: tel, codigo, precio, oficina, inmueble };
}
/* Demo con el inmueble del propio asesor: fotos guardadas desde su anuncio → landing con recorrido + reel en unos 2 minutos. */
async function crearDemo(p, archivos, c, estado) {
  const paso = t => { if (estado) estado.textContent = t; };
  paso('Creando el inmueble…');
  const id = await crearInmueble({ titulo: c.titulo, zona: c.zona, precio: c.precio, moneda: c.moneda, op: c.op, pct: 5, ex: false, m2: c.m2, hab: c.hab, banos: c.banos, email: '', propNombre: '', propTel: '', direccion: '' });
  await fs.updateDoc(refInm(id), { demo: { prospecto: p.id, oficina: p.oficina || '' }, asesorNombre: p.nombre || '', codigoFlex: p.codigo || '' });
  const listas = [];
  if (archivos.importadas) {   // fotos ya copiadas a Storage por el servidor desde el anuncio
    const bt = fs.writeBatch(db);
    archivos.importadas.forEach((f, i) => bt.set(fs.doc(fs.collection(db, 'inmobiliarias', S.tid, 'inmuebles', id, 'fotos')), { src: f.src, ancho: f.ancho || 0, alto: f.alto || 0, qc: [], orden: i, creado: fs.serverTimestamp() }));
    await bt.commit(); listas.push(...archivos.importadas);
    await fs.updateDoc(refInm(id), { portadaMini: archivos.importadas[0].src }).catch(() => {});
  } else {
    for (const [i, a] of [...archivos].slice(0, 12).entries()) { paso(`Preparando foto ${i + 1} de ${Math.min(archivos.length, 12)}…`); const f = await prepararFoto(a); if (f) listas.push(f); }
    paso('Subiendo fotos…');
    await guardarFotos({ id, titulo: c.titulo }, listas);
  }
  for (let t = 0; t < 40 && (S.fotos[id] || []).length < listas.length; t++) await new Promise(r => setTimeout(r, 500));
  paso('Publicando la landing con recorrido virtual…');
  const x = inmDe(id);
  await publicar({ ...x, demo: { prospecto: p.id, oficina: p.oficina || '' }, asesorNombre: p.nombre || '', codigoFlex: p.codigo || '' }, [], p.telefono || '');
  const slug = inmDe(id)?.landing?.slug || x.landing?.slug || (await fs.getDoc(refInm(id))).data().landing?.slug;
  await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'prospectos', p.id), { demo: { iid: id, slug }, estado: p.estado === 'Por contactar' ? 'Por contactar' : p.estado });
  await fs.updateDoc(fs.doc(db, 'propuestas', p.propuesta), { demo: slug }).catch(e => console.warn(e));
  paso('Montando el reel de venta (menos de un minuto)…');
  await servidor('reel', { iid: id }).catch(e => console.warn('reel', e));
  return slug;
}
function hojaDemo(p) {
  hoja(`<span class="eyebrow">Demo para ${esc(p.nombre || 'el asesor')}</span><h2 class="serif">Su captación, lanzada</h2>
   <p class="sub" style="font-size:14px">Guarda las fotos del anuncio en tu ordenador o móvil (en Flex: clic derecho → «Guardar imagen», o Ctrl+S para guardar la página completa con sus fotos) y súbelas aquí.</p>
   <label class="subir" style="display:block;cursor:pointer">${I('subir')}<h3 style="margin-top:8px" id="dNom">Elegir de 6 a 12 fotos</h3><input type="file" accept="image/*" multiple id="dFotos" hidden></label>
   <div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:10px">
    <label class="campo" style="flex:2;min-width:220px"><span>Título</span><input id="dTit" value="${esc(p.inmueble || '')}" placeholder="Apartamento en Los Palos Grandes"></label>
    <label class="campo" style="flex:1;min-width:160px"><span>Zona</span><input id="dZona" placeholder="Los Palos Grandes, Caracas"></label>
    <label class="campo" style="flex:1;min-width:120px"><span>Precio (USD)</span><input id="dPre" inputmode="numeric" value="${esc(String(p.precio || '').replace(/[^\d]/g, ''))}"></label>
    <label class="campo" style="width:90px"><span>m²</span><input id="dM2" inputmode="numeric"></label><label class="campo" style="width:80px"><span>Hab.</span><input id="dHab" inputmode="numeric"></label><label class="campo" style="width:80px"><span>Baños</span><input id="dBan" inputmode="numeric"></label>
    <label class="campo" style="width:130px"><span>Operación</span><select id="dOp"><option value="venta">Venta</option><option value="alquiler">Alquiler</option></select></label></div>
   <p class="tenue" style="font-size:12.5px">La demo sale con su nombre, su WhatsApp y su código Flex, sin indexar en Google. Si no la acepta, se borra.</p>
   <p class="error" id="dErr" role="alert"></p><p class="qc" id="dEst"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn oro" id="dOk">Crear demo</button></div>`,
  h => {
    const fi = h.querySelector('#dFotos'); fi.onchange = () => h.querySelector('#dNom').textContent = `${fi.files.length} fotos elegidas`;
    h.querySelector('#dOk').onclick = async () => {
      const c = { titulo: h.querySelector('#dTit').value.trim(), zona: h.querySelector('#dZona').value.trim(), precio: Number(h.querySelector('#dPre').value.replace(/[^\d]/g, '')), moneda: 'USD', op: h.querySelector('#dOp').value,
        m2: h.querySelector('#dM2').value, hab: h.querySelector('#dHab').value, banos: h.querySelector('#dBan').value };
      const err = h.querySelector('#dErr');
      if (fi.files.length < 3) return err.textContent = 'Sube al menos 3 fotos.';
      if (!c.titulo || !c.zona || !c.precio) return err.textContent = 'Faltan título, zona o precio.';
      err.textContent = ''; const b = h.querySelector('#dOk'); b.disabled = true;
      try {
        const slug = await crearDemo(p, fi.files, c, h.querySelector('#dEst'));
        const url = `${location.origin}/l/${slug}`;
        hoja(`<span class="eyebrow">Demo lista</span><h2 class="serif">${esc(c.titulo)}</h2><p class="sub">Landing con recorrido virtual y reel de venta con el nombre de ${esc(p.nombre || 'el asesor')}.</p>
          <div class="enlace-landing"><code>${esc(url)}</code></div>
          <div class="acc"><a class="btn sec" href="${url}" target="_blank" rel="noopener">Ver la landing</a>${p.telefono ? `<a class="btn prim" target="_blank" rel="noopener" href="${waLink(msgWA({ ...p, demo: { slug } }), p.telefono)}" data-cerrar>${I('wa')} Enviársela por WhatsApp</a>` : ''}</div>`);
      } catch (e) { console.error(e); b.disabled = false; err.textContent = 'No se pudo crear la demo: ' + (e.message || ''); }
    };
  });
}
function msgWA(p) {
  const n = (p.nombre || '').split(' ')[0];
  if (p.demo?.slug) return `Hola${n ? ' ' + n : ''}, vi tu captación${p.codigo ? ' Flex ' + p.codigo : ''} y me tomé la libertad de prepararle, sin costo, su propia landing con recorrido virtual y un reel listo para Instagram. Los interesados te escriben directo a tu WhatsApp.\n\nMírala aquí: ${location.origin}/l/${p.demo.slug}\n\nSi te gusta, es tuya: te la dejo activa y te doy acceso a tu panel. ¿Te la activo?`;
  return `Hola${n ? ' ' + n : ''}, vi tu captación${p.codigo ? ' Flex ' + p.codigo : ''}${p.inmueble ? ` (${p.inmueble})` : ''}. Te propongo algo: nos mandas las fotos y en 24 h te devolvemos, sin costo, su landing con recorrido virtual y un reel listo para Instagram; los interesados te llegan directo a tu WhatsApp.\n\nMira cómo queda: ${urlPropuesta(p.propuesta)}\n\n¿Te preparo la de este inmueble?`;
}
function correoP(p) {
  const n = (p.nombre || '').split(' ')[0];
  return { asunto: `${n ? n + ', tu' : 'Tu'} captación${p.codigo ? ' ' + p.codigo : ''} lanzada en 24 h (gratis)`,
    cuerpo: `Hola${n ? ' ' + n : ''}:\n\nVi tu captación${p.codigo ? ' con código Flex ' + p.codigo : ''}${p.inmueble ? ' (' + p.inmueble + ')' : ''} y te propongo lanzarla sin costo.\n\nNos mandas las fotos por WhatsApp y en 24 horas te devolvemos:\n- Su landing con recorrido virtual, con tu nombre y tu WhatsApp.\n- Un reel de venta listo para Instagram y TikTok.\n- Los interesados entrando directo a tu WhatsApp.\n\nAsí se ve: ${urlPropuesta(p.propuesta)}\n\n¿Te preparo la de este inmueble? Responde a este correo o escríbeme por WhatsApp.\n\nUn saludo,\n${S.perfil?.nombre || ''}\nDespegue Inmobiliario` };
}
VV.prospectos = q => {
  if (!esAdmin()) return '<div class="vista"><p class="sub">Solo la dirección.</p></div>';
  const f = q.get('e') || 'todos', L = (S.prospectos || []).filter(p => f === 'todos' || p.estado === f), sol = (S.solicitudes || []).filter(s => s.estado === 'Nueva');
  return `<div class="vista"><div class="eyebrow">Prospección</div><h1 class="saludo">${(S.prospectos || []).length} <em class="oro">asesores</em> en tu lista</h1>
  <p class="sub">Abre el anuncio de Flex, selecciona todo (Ctrl+A), copia (Ctrl+C) y pégalo aquí. Sacamos nombre, correo, teléfono y código, y creamos su propuesta personalizada.</p>
  ${sol.length ? `<div class="tarjeta seccion" style="border:1px solid var(--laton)"><h2>${sol.length} ${sol.length === 1 ? 'asesor pidió' : 'asesores pidieron'} su captación gratis</h2>${sol.map(s => `<div class="lead int"><span class="avatar">${esc(s.nombre.slice(0, 2).toUpperCase())}</span><div class="tx"><b>${esc(s.nombre)}</b><small>${esc(s.whatsapp)}${s.email ? ' · ' + esc(s.email) : ''}${s.creado?.toDate ? ' · ' + haceCuanto(s.creado.toDate()) : ''}</small>${s.mensaje ? `<small class="nota">${esc(s.mensaje)}</small>` : ''}</div><div class="fila" style="gap:6px"><a class="btn prim mini" target="_blank" rel="noopener" href="${waLink(`Hola ${s.nombre.split(' ')[0]}, soy ${S.perfil?.nombre || ''} de Despegue. ¡Gracias por pedir tu captación! Mándame por aquí de 6 a 10 fotos, el precio y la zona, y en 24 h te la devuelvo lanzada.`, s.whatsapp)}" data-solok="${s.id}">${I('wa')} Escribir</a></div></div>`).join('')}</div>` : ''}
  <div class="tarjeta seccion" style="border:1px solid var(--laton)"><h2>${I('chispa')} Demo automática desde Rent-A-House</h2><p class="sub" style="font-size:14px">Pega el enlace del anuncio en rentahouse.com.ve: importamos datos y fotos, y en unos 2 minutos tienes su landing con recorrido virtual y su reel.</p>
   <div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:10px"><input id="rahUrl" placeholder="https://rentahouse.com.ve/…html" style="flex:1;min-width:260px;padding:12px;border:1px solid var(--arena-2);border-radius:10px"><button class="btn oro" id="rahOk">Importar y crear demo</button></div><p class="qc" id="rahEst"></p></div>
  <div class="tarjeta seccion"><h2>Añadir desde un anuncio</h2>
   <input id="pEnl" placeholder="Enlace del anuncio en Flex (opcional, como referencia)" style="width:100%;padding:12px;border:1px solid var(--arena-2);border-radius:10px;margin:10px 0 8px">
   <textarea id="pTxt" rows="5" placeholder="Pega aquí el texto del anuncio (Ctrl+A, Ctrl+C en la página de Flex)" style="width:100%;padding:12px;border:1px solid var(--arena-2);border-radius:10px"></textarea>
   <div id="pPrev"></div><div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn prim" id="pLeer">Leer anuncio</button><button class="btn sec" id="pCsv">${I('subir')} Exportar lista (CSV)</button></div></div>
  <div class="filtros" style="margin-top:16px">${['todos', ...EST_P].map(e => `<a href="#/prospectos?e=${encodeURIComponent(e)}" class="${f === e ? 'on' : ''}">${e === 'todos' ? 'Todos' : e}<b>${e === 'todos' ? (S.prospectos || []).length : (S.prospectos || []).filter(p => p.estado === e).length}</b></a>`).join('')}</div>
  <div class="tarjeta seccion">${L.length ? L.map(p => { const c = correoP(p); return `<div class="lead int"><span class="avatar">${esc((p.nombre || '?').split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div class="tx"><b>${esc(p.nombre || 'Sin nombre')}</b> <span class="chip">${esc(p.estado)}</span>
    <small>${[p.oficina, p.codigo && 'Flex ' + p.codigo, p.inmueble].filter(Boolean).map(esc).join(' · ')}</small><small>${[p.telefono, p.email].filter(Boolean).map(esc).join(' · ') || 'Sin contacto'}</small></div>
    <div class="fila" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">${p.telefono ? `<a class="btn prim mini" target="_blank" rel="noopener" href="${waLink(msgWA(p), p.telefono)}" data-env="${p.id}">${I('wa')} WhatsApp</a>` : ''}${p.email ? `<a class="btn sec mini" href="mailto:${esc(p.email)}?subject=${encodeURIComponent(c.asunto)}&body=${encodeURIComponent(c.cuerpo)}" data-env="${p.id}">Correo</a>` : ''}
    ${p.demo?.slug ? `<a class="btn oro mini" target="_blank" rel="noopener" href="/l/${esc(p.demo.slug)}">Su demo</a>` : `<button class="btn oro mini" data-demo="${p.id}">Crear demo</button>`}<a class="btn sec mini" target="_blank" rel="noopener" href="${urlPropuesta(p.propuesta)}">Propuesta</a><button class="btn sec mini" data-pcont="${p.id}">Contacto</button><select data-pest="${p.id}" style="padding:6px;border-radius:8px">${EST_P.map(e => `<option ${p.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></div></div>`; }).join('')
    : '<p class="sub">Aún no hay prospectos. Pega tu primer anuncio arriba.</p>'}</div></div>`;
};
VV.prospectos.activar = () => {
  if (!esAdmin()) return;
  const col = fs.collection(db, 'inmobiliarias', S.tid, 'prospectos');
  // El panel se redibuja al llegar datos nuevos: el borrador vive fuera del DOM para no perder lo pegado.
  const B = (VV.prospectos.borrador = VV.prospectos.borrador || { enl: '', txt: '', datos: null });
  $('#pEnl').value = B.enl; $('#pTxt').value = B.txt;
  $('#pEnl').oninput = e => B.enl = e.target.value; $('#pTxt').oninput = e => B.txt = e.target.value;
  const mostrar = () => {
    const datos = B.datos;
    const campo = (k, l) => `<label class="campo" style="flex:1;min-width:180px"><span>${l}</span><input data-pk="${k}" value="${esc(datos[k] || '')}"></label>`;
    $('#pPrev').innerHTML = `<div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:10px">${campo('nombre', 'Nombre')}${campo('email', 'Correo')}${campo('telefono', 'WhatsApp')}${campo('codigo', 'Código Flex')}${campo('oficina', 'Oficina')}${campo('inmueble', 'Inmueble')}</div>
      ${(S.prospectos || []).some(p => (datos.email && p.email === datos.email) || (datos.telefono && p.telefono === datos.telefono)) ? '<p class="error">Este asesor ya está en tu lista.</p>' : ''}<button class="btn oro" id="pGuardar" style="margin-top:8px">Guardar y crear su propuesta</button>`;
    document.querySelectorAll('[data-pk]').forEach(i => i.oninput = () => { datos[i.dataset.pk] = i.value; });
    $('#pGuardar').onclick = async () => {
      document.querySelectorAll('[data-pk]').forEach(i => datos[i.dataset.pk] = i.value.trim().slice(0, 120));
      if (!datos.email && !datos.telefono) return aviso('Falta el correo o el WhatsApp');
      const pref = fs.doc(fs.collection(db, 'propuestas'));
      try {
        await fs.setDoc(pref, { tid: S.tid, nombre: datos.nombre || '', codigo: datos.codigo || '', creada: fs.serverTimestamp() });
        await fs.addDoc(col, { ...datos, enlace: B.enl.trim().slice(0, 400), propuesta: pref.id, estado: 'Por contactar', creado: fs.serverTimestamp(), por: S.user.uid });
        VV.prospectos.borrador = { enl: '', txt: '', datos: null }; aviso('Prospecto guardado con su propuesta'); render();
      } catch (e) { console.error(e); aviso('No se pudo guardar'); }
    };
  };
  if (B.datos) mostrar();
  $('#pLeer').onclick = () => { B.datos = leerAnuncio($('#pTxt').value); mostrar(); };
  $('#pCsv').onclick = () => {
    const filas = [['nombre', 'email', 'whatsapp', 'codigo_flex', 'oficina', 'inmueble', 'estado', 'propuesta'], ...(S.prospectos || []).map(p => [p.nombre, p.email, p.telefono, p.codigo, p.oficina, p.inmueble, p.estado, urlPropuesta(p.propuesta)])];
    const csv = '﻿' + filas.map(f => f.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'prospectos-despegue.csv'; a.click();
  };
  document.querySelectorAll('[data-pest]').forEach(s => s.onchange = () => fs.updateDoc(fs.doc(col, s.dataset.pest), { estado: s.value }));
  document.querySelectorAll('[data-env]').forEach(a => a.addEventListener('click', () => { const p = S.prospectos.find(x => x.id === a.dataset.env); if (p?.estado === 'Por contactar') fs.updateDoc(fs.doc(col, p.id), { estado: 'Contactado', contactado: fs.serverTimestamp() }); }));
  $('#rahOk').onclick = async () => {
    const url = $('#rahUrl').value.trim(), est = $('#rahEst'), b = $('#rahOk'); if (!url) return;
    b.disabled = true; est.textContent = 'Leyendo el anuncio y copiando las fotos…';
    try {
      const d = await servidor('importarAnuncio', { url });
      est.textContent = `${d.fotos.length} fotos importadas · ${d.titulo}`;
      const pref = fs.doc(fs.collection(db, 'propuestas'));
      await fs.setDoc(pref, { tid: S.tid, nombre: d.asesor || '', codigo: d.codigo || '', creada: fs.serverTimestamp() });
      const pr = await fs.addDoc(col, { nombre: d.asesor || '', email: d.email || '', telefono: '', codigo: d.codigo || '', oficina: d.oficina || '', inmueble: d.titulo || '', precio: String(d.precio || ''), enlace: url, propuesta: pref.id, estado: 'Por contactar', creado: fs.serverTimestamp(), por: S.user.uid });
      const p = { id: pr.id, nombre: d.asesor || '', oficina: d.oficina || '', codigo: d.codigo || '', telefono: '', propuesta: pref.id, estado: 'Por contactar' };
      const slug = await crearDemo(p, { importadas: d.fotos }, { titulo: d.titulo, zona: d.zona || 'Venezuela', precio: d.precio || 0, moneda: 'USD', op: d.operacion, m2: d.m2, hab: d.hab, banos: d.banos }, est);
      est.innerHTML = `Demo lista para ${esc(d.asesor || 'el asesor')}: <a href="/l/${esc(slug)}" target="_blank" rel="noopener">abrir su landing</a>. ${d.email ? '' : 'El anuncio no publica su correo ni su WhatsApp: añádelos en su ficha.'}`;
      $('#rahUrl').value = '';
    } catch (e) { console.error(e); est.textContent = String(e.message || 'No se pudo importar').replace(/^.*?: /, ''); }
    b.disabled = false;
  };
  document.querySelectorAll('[data-pcont]').forEach(b => b.onclick = () => { const p = S.prospectos.find(x => x.id === b.dataset.pcont);
    hoja(`<span class="eyebrow">Contacto</span><h2 class="serif">${esc(p.nombre || 'Asesor')}</h2><label class="campo"><span>WhatsApp</span><input id="cTel" value="${esc(p.telefono || '')}" inputmode="tel" placeholder="+58 414 000 0000"></label><label class="campo"><span>Correo</span><input id="cMail" value="${esc(p.email || '')}" type="email"></label><div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="cOk">Guardar</button></div>`,
      h => h.querySelector('#cOk').onclick = async () => { await fs.updateDoc(fs.doc(col, p.id), { telefono: h.querySelector('#cTel').value.trim().slice(0, 30), email: h.querySelector('#cMail').value.trim().toLowerCase().slice(0, 120) }); cerrarHoja(); aviso('Contacto guardado'); }); });
  document.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => hojaDemo(S.prospectos.find(x => x.id === b.dataset.demo)));
  document.querySelectorAll('[data-solok]').forEach(a => a.addEventListener('click', () => fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'solicitudes', a.dataset.solok), { estado: 'Contactada' })));
};

/* ============ Ajustes de la inmobiliaria (solo dirección) ============ */
const urlCatalogo = () => S.inmo?.dominio?.estado === 'activo' ? `https://${S.inmo.dominio.nombre}/` : `https://inmobiliaria.despegue.io/c/${S.tid}`;
let estadoDominio = null;
function tablaDNS(e) {
  if (!e?.dominio) return '';
  const est = { activo: ['ok', 'Activo con HTTPS'], certificando: ['av', 'DNS correcto · creando el certificado (hasta 24 h)'], 'esperando-dns': ['av', 'Esperando los registros DNS'] }[e.estado] || ['av', 'Comprobando…'];
  return `<div class="fila entre" style="flex-wrap:wrap;gap:8px;margin-top:12px"><b>${esc(e.dominio)}</b><span class="chip ${est[0]}">${est[1]}</span></div>
   ${e.registros?.length ? `<p class="sub" style="margin-top:10px;font-size:14px">En el panel donde compraste el dominio (GoDaddy, Hostinger, Cloudflare…), abre «DNS» y deja estos registros:</p>
   <div class="dns">${e.registros.map(r => `<div class="dns-f ${r.accion === 'borrar' ? 'borrar' : ''}"><span class="chip ${r.accion === 'borrar' ? 'mal' : 'ok'}">${r.accion === 'borrar' ? 'Borrar' : 'Añadir'}</span><div><small>Tipo</small><b>${esc(r.tipo)}</b></div><div><small>Nombre</small><b>${esc(r.nombre === e.dominio ? '@' : r.nombre.replace('.' + e.dominio.split('.').slice(-2).join('.'), ''))}</b></div><div class="v"><small>Valor</small><code>${esc(r.valor)}</code></div><button class="btn sec mini" data-copiar="${esc(r.valor)}">Copiar</button></div>`).join('')}</div>
   <p class="tenue" style="font-size:13px">Los cambios de DNS tardan de minutos a unas horas. Pulsa «Comprobar» cuando los hayas guardado.</p>` : ''}
   <div class="acc" style="justify-content:flex-start;margin-top:10px"><button class="btn sec mini" id="compDom">Comprobar</button><button class="btn sec mini" id="quitarDom">Quitar dominio</button></div>`;
}
VV.ajustes = () => {
  if (!esAdmin()) return `<div class="vista"><h1 class="saludo">Ajustes</h1><p class="sub">Solo la dirección de la inmobiliaria puede cambiar estos ajustes.</p></div>`;
  const i = S.inmo || {};
  return `<div class="vista"><div class="eyebrow">Ajustes</div><h1 class="saludo">${esc(i.nombre || 'Tu inmobiliaria')}</h1>
  <div class="rejilla dos-col seccion">
   <div class="tarjeta"><h2>Datos de la inmobiliaria</h2>
    <label class="campo"><span>Nombre comercial</span><input id="ajNom" value="${esc(i.nombre || '')}" maxlength="80"></label>
    <label class="campo"><span>Comisión para el asesor (%)</span><input id="ajRep" type="number" min="0" max="100" value="${esc(i.reparto ?? 50)}"></label>
    <button class="btn prim" id="ajGuardar">Guardar</button></div>
   <div class="tarjeta"><h2>Tu catálogo público</h2><p class="sub" style="margin-top:6px">Todas las landings publicadas por tu equipo, en una sola página que puedes compartir.</p>
    <div class="fila" style="gap:8px;margin-top:12px;flex-wrap:wrap"><a class="btn prim" target="_blank" rel="noopener" href="${urlCatalogo()}">${I('web')} Ver catálogo</a><button class="btn sec" data-copiar="${urlCatalogo()}">Copiar enlace</button></div></div>
  </div>
  <div class="tarjeta seccion"><h2>Servicios conectados</h2><div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:8px"><span class="chip ${S.servicios?.correo ? 'ok' : 'av'}">Correos automáticos · ${S.servicios?.correo ? 'activos' : 'pendientes'}</span><span class="chip ${S.servicios?.pagos ? 'ok' : 'av'}">Cobros con Stripe · ${S.servicios?.pagos ? 'activos' : 'pendientes'}</span><a class="chip" href="#/agenda">Google Calendar · desde Agenda</a></div></div>
  <div class="tarjeta seccion"><h2>Dominio propio</h2>
   <p class="sub" style="margin-top:6px">Usa tu dominio para el catálogo y las landings (por ejemplo <b>propiedades.tuagencia.com</b>). Nosotros creamos el certificado HTTPS; tú solo copias los registros DNS que te mostramos.</p>
   <div id="domZona">${i.dominio?.nombre ? (estadoDominio ? tablaDNS(estadoDominio) : `<p class="tenue" style="margin-top:10px">Consultando ${esc(i.dominio.nombre)}…</p>`) :
   `<div class="fila" style="gap:8px;margin-top:12px;flex-wrap:wrap"><input id="domIn" placeholder="propiedades.tuagencia.com" autocomplete="off" autocapitalize="none" spellcheck="false" style="flex:1;min-width:220px;padding:12px;border:1px solid var(--arena-2);border-radius:10px"><button class="btn oro" id="domOk">Conectar</button></div>`}</div>
   <p class="error" id="domErr" role="alert"></p></div></div>`;
};
VV.ajustes.activar = () => {
  if (!esAdmin()) return;
  document.querySelectorAll('[data-copiar]').forEach(b => b.onclick = () => { navigator.clipboard?.writeText(b.dataset.copiar); aviso('Copiado'); });
  $('#ajGuardar').onclick = async () => {
    const nombre = $('#ajNom').value.trim().slice(0, 80), reparto = Math.max(0, Math.min(100, Number($('#ajRep').value) || 0));
    if (!nombre) return aviso('Escribe el nombre');
    try { await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid), { nombre, reparto }); S.inmo = { ...S.inmo, nombre, reparto }; aviso('Ajustes guardados'); render(); } catch (e) { console.error(e); aviso('No se pudo guardar'); }
  };
  const err = t => { const e = $('#domErr'); if (e) e.textContent = t || ''; };
  const llamar = async (datos, boton) => {
    err(''); if (boton) { boton.disabled = true; boton.dataset.t = boton.textContent; boton.textContent = 'Un momento…'; }
    try { estadoDominio = await servidor('dominio', datos); S.inmo = { ...S.inmo, dominio: estadoDominio.dominio ? { nombre: estadoDominio.dominio, estado: estadoDominio.estado } : undefined }; if (!estadoDominio.dominio) estadoDominio = null; render(); }
    catch (e) { console.error(e); err(e.message?.replace(/^.*?: /, '') || 'No se pudo completar. Inténtalo de nuevo.'); if (boton) { boton.disabled = false; boton.textContent = boton.dataset.t; } }
  };
  $('#domOk') && ($('#domOk').onclick = () => { const d = $('#domIn').value.trim(); if (!d) return err('Escribe tu dominio'); llamar({ accion: 'conectar', dominio: d }, $('#domOk')); });
  $('#compDom') && ($('#compDom').onclick = () => llamar({ accion: 'estado' }, $('#compDom')));
  $('#quitarDom') && ($('#quitarDom').onclick = () => { if (confirmarQuitar()) llamar({ accion: 'quitar' }, $('#quitarDom')); });
  if (S.inmo?.dominio?.nombre && !estadoDominio) llamar({ accion: 'estado' });
};
let confirmaQuitar = 0;
function confirmarQuitar() { if (Date.now() - confirmaQuitar < 4000) return true; confirmaQuitar = Date.now(); aviso('Pulsa otra vez «Quitar dominio» para confirmar'); return false; }

/* ============ Fotos: compresión y control de calidad en el móvil ============ */
/* Cada foto se comprime en el móvil (WebP, ~1280 px) y se sube a Storage en Madrid; en Firestore queda solo su URL.
   Si Storage no respondiera, se guarda comprimida dentro de Firestore para no perder el trabajo del asesor. */
async function prepararFoto(archivo) {
  const bmp = await createImageBitmap(archivo);
  const lado = (max, w, h) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };
  const pintar = (max) => { const [w, h] = lado(max, bmp.width, bmp.height); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h); return c; };
  // Control de calidad: resolución, luz media y nitidez (varianza del laplaciano sobre una copia pequeña).
  const pq = pintar(320), g = pq.getContext('2d').getImageData(0, 0, pq.width, pq.height).data, W = pq.width, H = pq.height;
  const gris = new Float32Array(W * H); let suma = 0;
  for (let i = 0; i < W * H; i++) { const v = 0.299 * g[i * 4] + 0.587 * g[i * 4 + 1] + 0.114 * g[i * 4 + 2]; gris[i] = v; suma += v; }
  const media = suma / (W * H); let lap = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; const l = 4 * gris[i] - gris[i - 1] - gris[i + 1] - gris[i - W] - gris[i + W]; lap += l * l; n++; }
  const nitidez = lap / n, notas = [];
  if (Math.max(bmp.width, bmp.height) < 1000) notas.push('resolución baja');
  if (media < 60) notas.push('muy oscura'); else if (media > 225) notas.push('sobreexpuesta');
  if (nitidez < 40) notas.push('poco nítida');
  const aBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/webp', q));
  const aURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  let c = pintar(1280), b = await aBlob(c, 0.78);
  if (b.size > 600000) { c = pintar(1024); b = await aBlob(c, 0.7); }
  const mini = await aURL(await aBlob(pintar(480), 0.7));
  return { blob: b, src: null, aURL: () => aURL(b), mini, ancho: c.width, alto: c.height, qc: { ok: !notas.length, nota: notas.join(', '), luz: Math.round(media), nitidez: Math.round(nitidez) } };
}
function hojaFotos(x) {
  hoja(`<span class="eyebrow">${esc(x.titulo)}</span><h2 class="serif">Subir fotos</h2>
   <p class="sub" style="font-size:14px">Elige 6 a 10 fotos. Revisamos cada una (resolución, luz y nitidez) antes de guardarla.</p>
   <label class="subir" style="display:block;cursor:pointer">${I('foto')}<h3 style="margin-top:8px" id="nomF">Elegir fotos</h3><small class="tenue">JPG, PNG, HEIC o WebP · desde la galería o la cámara</small><input type="file" accept="image/*" multiple id="fileF" hidden></label>
   <div id="resF"></div>
   <div class="acc"><button class="btn sec" data-cerrar>Cerrar</button><button class="btn prim" id="okF" disabled>Guardar fotos</button></div>`,
  h => { const inp = h.querySelector('#fileF'), ok = h.querySelector('#okF'), res = h.querySelector('#resF'); let listas = [];
    inp.onchange = async () => {
      const arch = [...inp.files].filter(f => f.type.startsWith('image/')).slice(0, 15);
      if (!arch.length) return;
      h.querySelector('#nomF').textContent = `Procesando ${arch.length} fotos…`; ok.disabled = true;
      listas = [];
      for (const a of arch) { try { listas.push(await prepararFoto(a)); } catch (e) { console.error(e); } }
      const malas = listas.filter(f => !f.qc.ok);
      res.innerHTML = `<div class="miniaturas">${listas.map(f => `<div style="background-image:url('${f.mini}');background-size:cover;background-position:center">${f.qc.ok ? `<span>${I('check')}</span>` : `<span style="background:var(--ambar)">!</span>`}</div>`).join('')}</div>
        <div class="qc" style="${malas.length ? 'color:var(--ambar)' : ''}">${I(malas.length ? 'alerta' : 'check')} ${listas.length - malas.length} de ${listas.length} superan el control de calidad${malas.length ? ': ' + [...new Set(malas.map(m => m.qc.nota))].join('; ') + '. Puedes guardarlas igual o repetirlas.' : '.'}</div>`;
      h.querySelector('#nomF').textContent = `${listas.length} fotos listas`; ok.disabled = !listas.length;
    };
    ok.onclick = async () => { ok.disabled = true; ok.textContent = 'Guardando…';
      try { await guardarFotos(x, listas); cerrarHoja(); aviso(`${listas.length} fotos guardadas. Ya puedes publicar la landing.`); }
      catch (e) { console.error(e); ok.disabled = false; ok.textContent = 'Guardar fotos'; aviso('No se pudieron guardar las fotos'); } };
  });
}
async function subirFoto(x, fid, blob) {
  if (!storage) return null;
  const ruta = `inmobiliarias/${S.tid}/inmuebles/${x.id}/fotos/${fid}.webp`;
  const r = fst.ref(storage, ruta);
  await fst.uploadBytes(r, blob, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
  return await fst.getDownloadURL(r);
}
/* Fotos antiguas guardadas dentro de Firestore: se pasan a Storage una sola vez y la landing se actualiza sola. */
const migrando = new Set();
async function migrarFotos(id) {
  const x = inmDe(id), fts = (S.fotos[id] || []).filter(f => String(f.src || '').startsWith('data:'));
  if (!storage || !x || !fts.length || migrando.has(id) || !(x.asesor === S.user.uid || esAdmin())) return;
  migrando.add(id);
  try {
    for (const f of fts) {
      const blob = await (await fetch(f.src)).blob();
      const url = await subirFoto(x, f.id, blob);
      await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', id, 'fotos', f.id), { src: url });
    }
    await new Promise(r => setTimeout(r, 1500));
    const y = inmDe(id);
    if (y?.landing?.publicada && (S.fotos[id] || []).every(f => /^https:/.test(f.src))) await publicar(y, y.landing.destacados || [], S.perfil?.telefono || '');
  } catch (e) { console.warn('migración de fotos pendiente', e); }
  finally { migrando.delete(id); }
}
async function guardarFotos(x, listas) {
  const ya = (S.fotos[x.id] || []).length;
  for (let i = 0; i < listas.length; i += 4) {   // lotes pequeños: cada foto pesa hasta ~0,8 MB
    const bt = fs.writeBatch(db);
    const lote = listas.slice(i, i + 4);
    await Promise.all(lote.map(async f => {
      f.ref = fs.doc(fs.collection(db, 'inmobiliarias', S.tid, 'inmuebles', x.id, 'fotos'));
      f.src = await subirFoto(x, f.ref.id, f.blob).catch(e => { console.warn('Storage', e); return null; }) || await f.aURL();
    }));
    lote.forEach((f, k) => bt.set(f.ref, { src: f.src, ancho: f.ancho, alto: f.alto, qc: f.qc, orden: ya + i + k, creado: fs.serverTimestamp(), ...(f.ruta ? { ruta: f.ruta } : {}) }));
    await bt.commit();
  }
  const cambios = { actualizado: fs.serverTimestamp() };
  if (!ya && listas[0]) cambios.portadaMini = listas[0].mini;
  await fs.updateDoc(refInm(x.id), cambios);
  if (ya + listas.length >= 3) await marcarPaso({ ...x, ...inmDe(x.id) }, 'Fotos del inmueble subidas').catch(() => {});
}

/* ============ Landing pública ============ */
const urlLanding = x => `${location.origin}${location.hostname === 'inmobiliaria.despegue.io' ? '' : '/inmobiliaria'}/l/${x.landing?.slug || ''}`;
const slugDe = t => (t || 'inmueble').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + Math.random().toString(36).slice(2, 6);
function descripcionDe(x, destacados) {
  const tipo = /apartamento|piso|ático|atico|dúplex|duplex|casa|chalet|estudio|local|oficina|terreno|quinta|townhouse|penthouse/i.exec(x.titulo || '')?.[0] || 'Inmueble';
  const partes = [`${tipo.charAt(0).toUpperCase() + tipo.slice(1)} en ${x.operacion === 'alquiler' ? 'alquiler' : 'venta'} en ${x.zona}`];
  const datos = [x.m2 && `${x.m2} m²`, x.hab && `${x.hab} ${x.hab == 1 ? 'habitación' : 'habitaciones'}`, x.banos && `${x.banos} ${x.banos == 1 ? 'baño' : 'baños'}`].filter(Boolean);
  if (datos.length) partes.push(`con ${datos.join(', ')}`);
  let d = partes.join(' ') + '.';
  if (destacados.length) d += ` Lo que lo hace especial: ${destacados.join(', ').toLowerCase()}.`;
  d += ' Pide tu visita o haz tu oferta desde esta página y te respondo personalmente.';
  return d;
}
function hojaPublicar(x) {
  const L = x.landing || {};
  hoja(`<span class="eyebrow">${L.publicada ? 'Actualizar' : 'Publicar'} landing</span><h2 class="serif">${esc(x.titulo)}</h2>
   <label class="campo"><span>Lo mejor del inmueble (separado por comas)</span><input id="dest" value="${esc((L.destacados || []).join(', '))}" placeholder="Ej.: vista al Ávila, terraza, pozo de agua, planta eléctrica" autocomplete="off"></label>
   <label class="campo"><span>Código Flex (opcional)</span><input id="flexP" value="${esc(x.codigoFlex || '')}" placeholder="Ej.: 25-8169" autocomplete="off" inputmode="numeric" maxlength="20"></label>
   <label class="campo"><span>Tu WhatsApp para los interesados</span><input id="telA" type="tel" value="${esc(S.perfil?.telefono || '')}" placeholder="+58 412 000 0000" autocomplete="tel"></label>
   <p class="tenue" style="font-size:13px">La descripción se redacta sola con los datos del inmueble y lo que escribas arriba. No se publican la dirección exacta ni los datos del propietario.</p>
   <p class="error" id="errP" role="alert"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn oro" id="okP">${I('web')} ${L.publicada ? 'Actualizar' : 'Publicar'}</button></div>`,
  h => h.querySelector('#okP').onclick = async () => {
    const fts = S.fotos[x.id] || []; if (!fts.length) { h.querySelector('#errP').textContent = 'Sube al menos una foto.'; return; }
    const b = h.querySelector('#okP'); b.disabled = true; b.textContent = 'Publicando…';
    const tel = h.querySelector('#telA').value.trim();
    try {
      if (tel !== (S.perfil?.telefono || '')) { await fs.updateDoc(fs.doc(db, 'usuarios', S.user.uid), { telefono: tel }); S.perfil.telefono = tel; }
      const flex = h.querySelector('#flexP').value.trim().slice(0, 20);
      if (flex !== (x.codigoFlex || '')) { await fs.updateDoc(refInm(x.id), { codigoFlex: flex }); x = { ...x, codigoFlex: flex }; }
      await publicar(x, h.querySelector('#dest').value.split(',').map(t => t.trim()).filter(Boolean), tel);
      cerrarHoja(); aviso('Landing publicada. Compártela y los interesados llegarán solos.');
    } catch (e) { console.error(e); b.disabled = false; b.textContent = 'Publicar'; h.querySelector('#errP').textContent = 'No se pudo publicar. Inténtalo de nuevo.'; }
  });
}
async function publicar(x, destacados, tel) {
  const slug = x.landing?.slug || slugDe(x.titulo);
  const fts = S.fotos[x.id] || [];
  const pub = {
    tid: S.tid, iid: x.id, asesor: x.asesor, asesorNombre: x.asesorNombre || S.perfil?.nombre || '', asesorTel: tel || '', agencia: x.demo?.oficina || S.inmo?.nombre || '', ...(x.demo ? { demo: true } : {}),
    titulo: x.titulo, zona: x.zona, precio: x.precio, moneda: x.moneda || 'USD', operacion: x.operacion, m2: x.m2 || null, hab: x.hab || null, banos: x.banos || null,
    descripcion: descripcionDe(x, destacados), destacados, disponibilidad: x.disponibilidad || 'Disponible', portada: x.portadaMini || fts[0]?.src || '',
    codigo: x.codigoFlex ? `Flex ${x.codigoFlex}` : x.codigo || ('DSP-' + new Date().getFullYear().toString().slice(2) + '-' + slug.slice(-4).toUpperCase()),
    nFotos: fts.length, publicado: true, actualizado: fs.serverTimestamp()
  };
  const ref = fs.doc(db, 'publico', slug);
  const bt = fs.writeBatch(db);
  bt.set(ref, pub, { merge: true });
  fts.slice(0, 3).forEach((f, i) => bt.set(fs.doc(db, 'publico', slug, 'fotos', String(i).padStart(2, '0')), { src: f.src, orden: i, ambiente: f.ambiente || '' }));
  await bt.commit();
  for (let i = 3; i < fts.length; i += 3) { const b2 = fs.writeBatch(db); fts.slice(i, i + 3).forEach((f, k) => b2.set(fs.doc(db, 'publico', slug, 'fotos', String(i + k).padStart(2, '0')), { src: f.src, orden: i + k, ambiente: f.ambiente || '' })); await b2.commit(); }
  await fs.updateDoc(refInm(x.id), { landing: { slug, publicada: true, destacados, publicadaEn: fs.serverTimestamp() }, actualizado: fs.serverTimestamp() });
  const y = { ...x, ...inmDe(x.id) };
  if ((y.etapa || 0) < 2) {
    await fs.updateDoc(refInm(x.id), { etapa: 2, etapaDesde: fs.serverTimestamp(), pasos: PASOS[2].map(t => ({ t, hecho: t === 'Landing publicada' })), siguiente: 'Video principal publicado' });
    setTimeout(() => aviso(`${x.titulo} avanza a ${ETAPAS[2]}`), 300);
  } else await marcarPaso(y, 'Landing publicada').catch(() => {});
}
async function despublicar(x) {
  await fs.updateDoc(fs.doc(db, 'publico', x.landing.slug), { publicado: false, actualizado: fs.serverTimestamp() });
  await fs.updateDoc(refInm(x.id), { 'landing.publicada': false });
}


/* ================== CRM: agenda, ofertas, contratos, informes, equipo, cobros, video, búsqueda e importación ================== */
const fmtVisita = f => f.toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const hora = f => f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const gcal = v => { const f = v.inicio.toDate(), fin = new Date(f.getTime() + (v.minutos || 45) * 6e4), z = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Visita · ${v.titulo} · ${v.nombre}`)}&dates=${z(f)}/${z(fin)}&details=${encodeURIComponent([v.telefono && 'Tel: ' + v.telefono, v.notas].filter(Boolean).join('\n'))}&location=${encodeURIComponent(v.zona || '')}`; };
const misVisitas = () => (S.visitas || []).filter(v => esAdmin() || v.asesor === S.user.uid);
const llamar = async (nombre, datos, boton, txt = 'Un momento…') => {
  const t = boton?.textContent; if (boton) { boton.disabled = true; boton.textContent = txt; }
  try { return await servidor(nombre, datos); }
  catch (e) { console.error(e); aviso(String(e.message || 'No se pudo completar').replace(/^.*?: /, '')); throw e; }
  finally { if (boton) { boton.disabled = false; boton.textContent = t; } }
};
function hojaEnlace({ eyebrow, titulo, texto, url, wa, waTxt, correo, extra = '' }) {
  hoja(`<span class="eyebrow">${esc(eyebrow)}</span><h2 class="serif">${esc(titulo)}</h2><p class="sub" style="font-size:14px">${texto}</p>
   <div class="enlace-landing"><code>${esc(url)}</code></div>${correo ? `<p class="tenue" style="font-size:13px">${I('check')} También se lo enviamos por correo.</p>` : ''}${extra}
   <div class="acc"><button class="btn sec" id="copEnl">Copiar enlace</button>${waTxt ? `<a class="btn prim" target="_blank" rel="noopener" href="${waLink(waTxt + '\n' + url, wa)}">${I('wa')} Enviar por WhatsApp</a>` : ''}</div>`,
  h => h.querySelector('#copEnl').onclick = () => { navigator.clipboard?.writeText(url); aviso('Enlace copiado'); });
}

/* ---------- 1. Agenda de visitas ---------- */
function hojaVisita(x, d, v) {
  const ini = v?.inicio?.toDate?.() || (() => { const f = new Date(Date.now() + 864e5); f.setHours(17, 0, 0, 0); return f; })();
  const local = new Date(ini.getTime() - ini.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const nombre = d?.nombre || v?.nombre || '';
  hoja(`<span class="eyebrow">${esc(x?.titulo || v?.titulo || '')}</span><h2 class="serif">${v ? 'Cambiar visita' : 'Agendar visita'}${nombre ? ' · ' + esc(nombre) : ''}</h2>
   <label class="campo"><span>Día y hora</span><input type="datetime-local" id="vIni" value="${local}"></label>
   <label class="campo"><span>Duración</span><select id="vMin">${[30, 45, 60, 90].map(m => `<option value="${m}" ${(v?.minutos || 45) === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
   <label class="campo"><span>Nota para la visita (opcional)</span><input id="vNota" value="${esc(v?.notas || '')}" placeholder="Punto de encuentro, llaves, quién abre…" maxlength="300"></label>
   <p class="error" id="errV" role="alert"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="okV">${I('check')} Guardar visita</button></div>`,
  h => h.querySelector('#okV').onclick = async () => {
    const val = h.querySelector('#vIni').value, f = val ? new Date(val) : null;
    if (!f || isNaN(f)) { h.querySelector('#errV').textContent = 'Elige el día y la hora.'; return; }
    const b = h.querySelector('#okV'); b.disabled = true;
    const notas = h.querySelector('#vNota').value.trim().slice(0, 300);
    const datos = { iid: x?.id || v.iid, titulo: x?.titulo || v.titulo, zona: x?.zona || v?.zona || '', interesado: d?.id || v?.interesado || null, nombre, telefono: d?.telefono || v?.telefono || '', email: d?.email || v?.email || '',
      inicio: fs.Timestamp.fromDate(f), minutos: +h.querySelector('#vMin').value, notas, estado: v?.estado === 'Confirmada' ? 'Confirmada' : 'Agendada', asesor: v?.asesor || S.user.uid,
      zonaHoraria: Intl.DateTimeFormat().resolvedOptions().timeZone, actualizada: fs.serverTimestamp() };
    try {
      if (v) await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'visitas', v.id), datos);
      else {
        await fs.addDoc(fs.collection(db, 'inmobiliarias', S.tid, 'visitas'), { ...datos, creada: fs.serverTimestamp() });
        if (d?.id) await fs.updateDoc(fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', datos.iid, 'interesados', d.id), { estado: 'Visita agendada', ultimo: fs.serverTimestamp(), proxima: fs.Timestamp.fromDate(f) });
      }
    } catch (e) { console.error(e); b.disabled = false; h.querySelector('#errV').textContent = 'No se pudo guardar la visita.'; return; }
    const txt = `Hola ${nombre.split(' ')[0]}, te confirmo la visita a ${datos.titulo} el ${fmtVisita(f)}.${notas ? ' ' + notas + '.' : ''} Cualquier cambio me escribes por aquí. ¡Nos vemos!`;
    hoja(`<span class="eyebrow">Visita ${v ? 'actualizada' : 'agendada'}</span><h2 class="serif">${esc(fmtVisita(f))}</h2><p class="sub">${esc(nombre)} · ${esc(datos.titulo)}</p>
      ${datos.email ? `<p class="tenue" style="font-size:13px">${I('check')} ${S.servicios?.correo ? 'Le enviamos la confirmación por correo.' : 'Con los correos automáticos activos, le llegaría la confirmación por correo.'}</p>` : ''}
      <div class="acc"><a class="btn sec" target="_blank" rel="noopener" href="${gcal({ ...datos, inicio: datos.inicio })}">Añadir a Google Calendar</a>${datos.telefono ? `<a class="btn prim" target="_blank" rel="noopener" href="${waLink(txt, datos.telefono)}" data-cerrar>${I('wa')} Confirmar por WhatsApp</a>` : '<button class="btn prim" data-cerrar>Listo</button>'}</div>`);
  });
}
async function accionVisita(v, accion) {
  const ref = fs.doc(db, 'inmobiliarias', S.tid, 'visitas', v.id);
  const iref = v.interesado ? fs.doc(db, 'inmobiliarias', S.tid, 'inmuebles', v.iid, 'interesados', v.interesado) : null;
  if (accion === 'confirmar') { await fs.updateDoc(ref, { estado: 'Confirmada' }); window.open(waLink(`Hola ${v.nombre.split(' ')[0]}, te recuerdo la visita a ${v.titulo} el ${fmtVisita(v.inicio.toDate())}. ¿Sigue en pie?`, v.telefono), '_blank', 'noopener'); return; }
  if (accion === 'hecha') { await fs.updateDoc(ref, { estado: 'Hecha' }); if (iref) await fs.updateDoc(iref, { estado: 'Visita hecha', ultimo: fs.serverTimestamp(), proxima: fs.Timestamp.fromMillis(Date.now() + 864e5) }).catch(() => {}); aviso('Visita hecha. Mañana te recordamos el seguimiento.'); const x = inmDe(v.iid); await marcarPaso(x, 'Primeras 3 visitas realizadas').catch(() => {}); return; }
  if (accion === 'novino') { await fs.updateDoc(ref, { estado: 'No asistió' }); aviso('Anotado. Reprograma desde «Interesados».'); return; }
  if (accion === 'cancelar') { await fs.updateDoc(ref, { estado: 'Cancelada' }); if (iref) await fs.updateDoc(iref, { estado: 'Contactado' }).catch(() => {}); aviso('Visita cancelada'); return; }
  if (accion === 'cambiar') hojaVisita(inmDe(v.iid), null, v);
}
VV.agenda = () => {
  const ahora = Date.now(), hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const vs = misVisitas();
  const porCerrar = vs.filter(v => v.inicio.toMillis() + (v.minutos || 45) * 6e4 < ahora && ['Agendada', 'Confirmada'].includes(v.estado));
  const prox = vs.filter(v => v.inicio.toMillis() >= hoy0.getTime() && !['Cancelada', 'Hecha', 'No asistió'].includes(v.estado) && !porCerrar.includes(v));
  const dias = {}; prox.forEach(v => { const k = v.inicio.toDate().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); (dias[k] = dias[k] || []).push(v); });
  const fila = (v, cerrar) => `<div class="lead int"><span class="avatar" style="width:auto;padding:0 10px;border-radius:10px">${hora(v.inicio.toDate())}</span><div class="tx"><b>${esc(v.nombre)}</b> <span class="chip ${v.estado === 'Confirmada' ? 'ok' : 'av'}">${esc(v.estado)}</span>
    <small><a href="#/inmueble/${v.iid}?t=int">${esc(v.titulo)}</a>${v.telefono ? ' · ' + esc(v.telefono) : ''}${esAdmin() && v.asesor !== S.user.uid ? ' · ' + esc((S.miembros.find(m => m.id === v.asesor) || {}).nombre || 'otro asesor') : ''}</small>${v.notas ? `<small class="nota">${esc(v.notas)}</small>` : ''}</div>
    <div class="fila" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">${cerrar ? `<button class="btn prim mini" data-va="${v.id}:hecha">${I('check')} Hecha</button><button class="btn sec mini" data-va="${v.id}:novino">No vino</button>`
      : `${v.estado !== 'Confirmada' && v.telefono ? `<button class="btn prim mini" data-va="${v.id}:confirmar">${I('wa')} Confirmar</button>` : ''}<a class="btn sec mini" target="_blank" rel="noopener" href="${gcal(v)}">Calendar</a><button class="btn sec mini" data-va="${v.id}:cambiar">Cambiar</button><button class="btn sec mini" data-va="${v.id}:cancelar">Cancelar</button>`}</div></div>`;
  const semana = prox.filter(v => v.inicio.toMillis() < ahora + 7 * 864e5).length;
  return `<div class="vista"><div class="eyebrow">Agenda</div><h1 class="saludo">${semana ? `${semana} ${semana === 1 ? 'visita' : 'visitas'} <em class="oro">esta semana</em>` : 'Agenda <em>libre</em>'}</h1>
   <p class="sub">Agenda visitas desde cada interesado. Confírmalas por WhatsApp con un toque.</p>
   ${porCerrar.length ? `<div class="tarjeta seccion"><h2>¿Cómo fueron?</h2><small class="tenue">Marca el resultado y te recordamos el seguimiento.</small>${porCerrar.map(v => fila(v, true)).join('')}</div>` : ''}
   <div class="tarjeta seccion">${Object.keys(dias).length ? Object.entries(dias).map(([d, l]) => `<h3 class="grupo" style="text-transform:capitalize">${d}</h3>${l.map(v => fila(v)).join('')}`).join('')
     : `<p class="sub">No hay visitas próximas. Abre un interesado y pulsa «Agendar visita».</p><a class="btn prim mini" href="#/interesados">Ver interesados</a>`}</div>
   <div class="tarjeta seccion"><h2>${I('reloj')} Tu agenda en Google Calendar</h2><p class="sub" style="font-size:14px">Suscríbete una vez y tus visitas aparecen solas en Google Calendar, el iPhone u Outlook, con aviso una hora antes. Google actualiza los calendarios suscritos cada pocas horas; para verla al momento usa «Calendar» en cada visita.</p>
    <div id="calZona"><button class="btn prim mini" id="calB" style="margin-top:10px">Conectar con Google Calendar</button></div></div></div>`;
};
VV.agenda.activar = () => {
  document.querySelectorAll('[data-va]').forEach(b => b.onclick = async () => { const [id, a] = b.dataset.va.split(':'); const v = (S.visitas || []).find(z => z.id === id); if (!v) return; b.disabled = true; try { await accionVisita(v, a); } catch (e) { console.error(e); aviso('No se pudo guardar'); } b.disabled = false; });
  const cb = $('#calB'); if (cb) cb.onclick = async () => { const r = await llamar('calendario', {}, cb).catch(() => null); if (!r) return;
    const webcal = r.url.replace(/^https:/, 'webcal:');
    $('#calZona').innerHTML = `<div class="enlace-landing" style="margin-top:10px"><code>${esc(r.url)}</code></div><div class="fila" style="gap:8px;flex-wrap:wrap"><a class="btn prim mini" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}">Abrir en Google Calendar</a><a class="btn sec mini" href="${esc(webcal)}">iPhone / Outlook</a><button class="btn sec mini" id="calCop">Copiar enlace</button></div><p class="tenue" style="font-size:12.5px">Es un enlace privado: no lo compartas.</p>`;
    $('#calCop').onclick = () => { navigator.clipboard?.writeText(r.url); aviso('Copiado'); }; };
};

/* ---------- 5. Ofertas al propietario y contrato con firma ---------- */
async function enviarOferta(x, d, boton) {
  const r = await llamar('oferta', { iid: x.id, interesado: d.id }, boton).catch(() => null); if (!r) return;
  hojaEnlace({ eyebrow: 'Oferta para el propietario', titulo: `${eur(d.oferta, x.moneda)} por ${x.titulo}`, texto: 'El propietario la abre en su móvil y responde con un toque: aceptar, contraofertar o rechazar. Te avisamos al instante.', url: r.url, wa: r.telefono, correo: r.enviado,
    waTxt: `Hola${S.privado[x.id]?.nombre ? ' ' + S.privado[x.id].nombre.split(' ')[0] : ''}, tenemos una oferta de ${eur(d.oferta, x.moneda)} por ${x.titulo}. Puedes verla y responder aquí:` });
}
async function enviarContrato(x, boton) {
  const r = await llamar('contrato', { iid: x.id }, boton).catch(() => null); if (!r) return;
  if (r.firmado) { window.open(r.url, '_blank', 'noopener'); return; }
  await marcarPaso({ ...x, ...inmDe(x.id) }, 'Contrato enviado al propietario').catch(() => {});
  hojaEnlace({ eyebrow: 'Contrato de servicio', titulo: 'Listo para firmar', texto: 'El propietario lo lee y lo firma con el dedo desde el móvil. Al firmar, recibís los dos el PDF y el inmueble pasa a Producción.', url: r.url, wa: r.telefono, correo: r.enviado,
    waTxt: `Hola${S.privado[x.id]?.nombre ? ' ' + S.privado[x.id].nombre.split(' ')[0] : ''}, te envío el contrato de servicio de ${x.titulo} para que lo firmes desde el móvil:`,
    extra: '<p class="tenue" style="font-size:12.5px">Plantilla orientativa: revísala con tu asesor legal antes de usarla con clientes.</p>' });
}

/* ---------- 7. Informe semanal ---------- */
async function enviarInforme(x, boton) {
  const r = await llamar('informe', { iid: x.id }, boton).catch(() => null); if (!r) return;
  await marcarPaso({ ...x, ...inmDe(x.id) }, 'Informe semanal enviado al propietario').catch(() => {});
  hojaEnlace({ eyebrow: 'Informe semanal', titulo: x.titulo, texto: 'Visitas a la landing, interesados, visitas y ofertas de la semana, con una recomendación. Siempre actualizado.', url: r.url, wa: r.telefono,
    waTxt: `Hola${r.nombre ? ' ' + r.nombre.split(' ')[0] : ''}, aquí tienes el informe de esta semana de ${x.titulo}:`, extra: `<p><a class="btn sec mini" href="${r.url}" target="_blank" rel="noopener">Ver el informe</a></p>` });
}

/* ---------- 3. Equipo: invitar y quitar asesores ---------- */
function bloqueInvitar() {
  const inv = S.invitaciones || [];
  return `<div class="tarjeta seccion"><h2>Invitar asesores</h2><p class="sub" style="font-size:14px">Cada asesor ve sus inmuebles e interesados; tú ves a todo el equipo.</p>
   <div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:10px"><input id="invNom" placeholder="Nombre" autocomplete="off" style="flex:1;min-width:140px;padding:11px;border:1px solid var(--arena-2);border-radius:10px"><input id="invEmail" type="email" placeholder="correo@ejemplo.com" autocomplete="off" style="flex:2;min-width:200px;padding:11px;border:1px solid var(--arena-2);border-radius:10px"><button class="btn prim" id="invB">Invitar</button></div>
   ${inv.length ? `<h3 class="grupo">Pendientes</h3>${inv.map(i => `<div class="fila entre" style="padding:8px 0;border-top:1px solid var(--arena)"><div><b>${esc(i.nombre || i.email)}</b><br><small class="tenue">${esc(i.email)}</small></div><button class="btn sec mini" data-revocar="${i.id}">Revocar</button></div>`).join('')}` : ''}</div>`;
}
function activarEquipo() {
  const b = $('#invB'); if (b) b.onclick = async () => {
    const email = $('#invEmail').value.trim(), nombre = $('#invNom').value.trim();
    const r = await llamar('invitar', { email, nombre }, b, 'Invitando…').catch(() => null); if (!r) return;
    hojaEnlace({ eyebrow: 'Invitación', titulo: nombre || email, texto: 'Que entre con este enlace usando su correo. Al aceptar, aparece en tu Torre de control.', url: r.url, correo: r.enviado, waTxt: `Hola${nombre ? ' ' + nombre.split(' ')[0] : ''}, te invito a trabajar conmigo en Despegue. Entra aquí con ${email}:` });
  };
  document.querySelectorAll('[data-revocar]').forEach(x => x.onclick = () => llamar('invitar', { accion: 'revocar', codigo: x.dataset.revocar }, x).then(() => aviso('Invitación revocada')).catch(() => {}));
  document.querySelectorAll('[data-quitarm]').forEach(x => x.onclick = () => hoja(`<span class="eyebrow">Equipo</span><h2 class="serif">¿Quitar a ${esc(x.dataset.nombre)}?</h2><p class="sub">Dejará de ver la cartera de la agencia. Sus inmuebles siguen en tu Torre de control.</p><div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="okQ" style="background:var(--arcilla)">Quitar</button></div>`,
    h => h.querySelector('#okQ').onclick = async () => { await fs.deleteDoc(fs.doc(db, 'inmobiliarias', S.tid, 'miembros', x.dataset.quitarm)); cerrarHoja(); aviso('Asesor quitado del equipo'); }));
}

/* ---------- 4. Plan y cobros ---------- */
function bloquePlan() {
  const i = S.inmo || {}, st = i.stripe || {};
  const nombre = { prueba: 'Prueba gratis de 14 días', asesor: 'Plan Asesor', agencia: 'Plan Agencia', cancelado: 'Suscripción cancelada' }[i.plan] || 'Plan ' + esc(i.plan);
  const estado = { trialing: 'en prueba', active: 'activo', past_due: 'pago pendiente', canceled: 'cancelado', unpaid: 'impagado' }[st.estado] || '';
  return `<div class="tarjeta"><h2>Plan</h2><p class="sub" style="margin-top:6px">${nombre}${estado ? ` · <b>${estado}</b>` : ''}${st.finPeriodo?.toDate ? ` · ${st.cancelaAlFinal ? 'termina' : 'renueva'} el ${st.finPeriodo.toDate().toLocaleDateString('es-ES')}` : ''}</p>
   ${st.estado === 'past_due' ? `<p class="error" style="margin-top:8px">No pudimos cobrar la última cuota. Actualiza el pago para evitar que el panel quede en solo lectura.</p>` : ''}
   ${!esAdmin() ? '<p class="tenue" style="font-size:13px">El plan lo gestiona la dirección de tu inmobiliaria.</p>' : st.suscripcion ? `<button class="btn prim" style="margin-top:12px" id="portalB">Gestionar suscripción y facturas</button>`
   : `<div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn prim" data-plan="asesor">Plan Asesor · 80 €/mes</button><button class="btn oro" data-plan="agencia">Plan Agencia · 500 €/mes</button></div><small class="tenue" style="display:block;margin-top:8px">14 días gratis · IVA aparte · cancela cuando quieras.</small>`}</div>`;
}
function activarPlan() {
  document.querySelectorAll('[data-plan]').forEach(b => b.onclick = async () => { const r = await llamar('pagar', { plan: b.dataset.plan }, b, 'Abriendo pago seguro…').catch(() => null); if (r?.url) location.href = r.url; });
  const p = $('#portalB'); if (p) p.onclick = async () => { const r = await llamar('portal', {}, p, 'Abriendo…').catch(() => null); if (r?.url) location.href = r.url; };
}

/* ---------- 8. Búsqueda global e importación ---------- */
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function hojaBuscar() {
  hoja(`<span class="eyebrow">Buscar</span><input id="bq" placeholder="Inmueble, zona, código, nombre, teléfono o correo" autocomplete="off" style="width:100%;padding:14px;border:1px solid var(--arena-2);border-radius:12px;font-size:16px;margin-top:8px"><div id="bres" style="margin-top:12px"></div>`,
  h => { const q = h.querySelector('#bq'), r = h.querySelector('#bres'); setTimeout(() => q.focus(), 50);
    q.oninput = () => { const t = norm(q.value.trim()); if (t.length < 2) { r.innerHTML = ''; return; }
      const inms = (esAdmin() ? S.inm : misInm()).filter(x => norm([x.titulo, x.zona, x.codigo, x.codigoFlex, x.landing?.slug].join(' ')).includes(t)).slice(0, 6);
      const ints = todosInteresados().filter(({ d }) => norm([d.nombre, d.telefono, d.email].join(' ')).includes(t) || String(d.telefono || '').replace(/\D/g, '').includes(t.replace(/\D/g, '') || '#')).slice(0, 8);
      const vis = misVisitas().filter(v => norm([v.nombre, v.titulo].join(' ')).includes(t)).slice(0, 4);
      r.innerHTML = (inms.length ? `<h3 class="grupo">Inmuebles</h3>${inms.map(x => `<a class="fila entre res" href="#/inmueble/${x.id}" data-cerrar style="padding:10px 0;border-top:1px solid var(--arena);text-decoration:none"><div><b>${esc(x.titulo)}</b><br><small class="tenue">${esc(x.zona)} · ${eur(x.precio, x.moneda)}</small></div>${I('flecha')}</a>`).join('')}` : '')
        + (ints.length ? `<h3 class="grupo">Interesados</h3>${ints.map(({ x, d }, i) => `<button class="fila entre res" data-bi="${i}" style="width:100%;padding:10px 0;border:0;border-top:1px solid var(--arena);background:none;text-align:left;cursor:pointer"><div><b>${esc(d.nombre)}</b> <span class="chip">${esc(d.estado)}</span><br><small class="tenue">${esc(x.titulo)}${d.telefono ? ' · ' + esc(d.telefono) : ''}</small></div>${I('wa')}</button>`).join('')}` : '')
        + (vis.length ? `<h3 class="grupo">Visitas</h3>${vis.map(v => `<a class="fila entre res" href="#/agenda" data-cerrar style="padding:10px 0;border-top:1px solid var(--arena);text-decoration:none"><div><b>${esc(v.nombre)}</b><br><small class="tenue">${esc(fmtVisita(v.inicio.toDate()))} · ${esc(v.titulo)}</small></div>${I('reloj')}</a>`).join('')}` : '')
        || '<p class="sub">Sin resultados.</p>';
      r.querySelectorAll('[data-bi]').forEach(b => b.onclick = () => { const { x, d } = ints[+b.dataset.bi]; hojaSeguimiento(x, d); });
      r.querySelectorAll('a[data-cerrar]').forEach(a => a.addEventListener('click', () => cerrarHoja()));
    }; });
}
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && S.tid && $('#hoja').hidden) { e.preventDefault(); hojaBuscar(); } });

function leerCSV(txt) {
  const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const filas = []; let f = [], c = '', q = false;
  for (let i = 0; i < txt.length; i++) { const ch = txt[i];
    if (q) { if (ch === '"' && txt[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { f.push(c); c = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; f.push(c); filas.push(f); f = []; c = ''; } else c += ch; }
  if (c || f.length) { f.push(c); filas.push(f); }
  const cab = (filas.shift() || []).map(h => norm(h).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return filas.filter(r => r.some(v => v.trim())).map(r => Object.fromEntries(cab.map((h, i) => [h, (r[i] || '').trim()])));
}
const COLS = 'titulo;zona;precio;moneda;operacion;comision;exclusiva;m2;habitaciones;banos;codigo_flex;propietario;telefono_propietario;email_propietario;direccion';
function hojaImportar() {
  const plantilla = 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + COLS + '\nApartamento con vista al Ávila;Altamira, Caracas;185000;USD;venta;5;si;120;3;2;25-8169;María Pérez;+58 412 0000000;maria@ejemplo.com;Av. San Juan Bosco\n');
  hoja(`<span class="eyebrow">Importar</span><h2 class="serif">Trae tu cartera en un minuto</h2>
   <p class="sub" style="font-size:14px">Exporta tus inmuebles desde Flex, una hoja de cálculo o tu CRM anterior como CSV. Columnas: <code style="font-size:12px">${COLS.replaceAll(';', ', ')}</code>. Solo «titulo» y «precio» son obligatorias.</p>
   <p><a class="btn sec mini" href="${plantilla}" download="plantilla-despegue.csv">Descargar plantilla</a></p>
   <label class="subir" style="display:block;cursor:pointer">${I('subir')}<h3 style="margin-top:8px" id="nomCsv">Elegir archivo CSV</h3><input type="file" accept=".csv,text/csv" id="fCsv" hidden></label>
   <div id="prevCsv"></div><p class="error" id="errCsv" role="alert"></p>
   <div class="acc"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn prim" id="okCsv" disabled>Importar</button></div>`,
  h => { let filas = [];
    h.querySelector('#fCsv').onchange = async e => { const a = e.target.files[0]; if (!a) return; h.querySelector('#nomCsv').textContent = a.name;
      filas = leerCSV(await a.text()).filter(r => r.titulo && Number(String(r.precio).replace(/[^\d.]/g, '')) > 0).slice(0, 200);
      h.querySelector('#prevCsv').innerHTML = filas.length ? `<p class="qc">${I('check')} ${filas.length} inmuebles listos: ${filas.slice(0, 3).map(r => esc(r.titulo)).join(', ')}${filas.length > 3 ? '…' : ''}</p>` : '';
      h.querySelector('#errCsv').textContent = filas.length ? '' : 'No encontré filas con «titulo» y «precio».';
      const ok = h.querySelector('#okCsv'); ok.disabled = !filas.length; ok.textContent = `Importar ${filas.length}`; };
    h.querySelector('#okCsv').onclick = async () => { const ok = h.querySelector('#okCsv'); ok.disabled = true; let n = 0;
      for (const r of filas) {
        const si = v => /^(s|si|sí|yes|y|1|x|true)$/i.test(String(v).trim());
        try { const id = await crearInmueble({ titulo: r.titulo.slice(0, 120), zona: (r.zona || '').slice(0, 120), precio: Number(String(r.precio).replace(/[^\d.]/g, '')), moneda: /usd|\$/i.test(r.moneda) ? 'USD' : /eur|€/i.test(r.moneda) ? 'EUR' : (S.perfil?.moneda || 'USD'),
            op: /alq|rent/i.test(r.operacion) ? 'alquiler' : 'venta', pct: Number(String(r.comision).replace(',', '.')) || 5, ex: r.exclusiva ? si(r.exclusiva) : false, m2: r.m2, hab: r.habitaciones, banos: r.banos,
            email: r.email_propietario || '', propNombre: r.propietario || '', propTel: r.telefono_propietario || '', direccion: r.direccion || '' });
          if (r.codigo_flex) await fs.updateDoc(refInm(id), { codigoFlex: r.codigo_flex.slice(0, 20) });
          n++; ok.textContent = `Importando ${n} de ${filas.length}…`; } catch (e) { console.error(e); } }
      cerrarHoja(); aviso(`${n} inmuebles importados. Siguiente paso: el contrato y las fotos.`); };
  });
}

/* ============ Enrutador ============ */
function render() {
  if (!S.tid) return;
  const h = location.hash || '#/'; const [ruta, qs] = h.split('?'); const q = new URLSearchParams(qs || '');
  const partes = ruta.split('/'); const clave = partes[1] || 'hoy';
  const v = VV[clave] || VV.hoy;
  const foco = document.activeElement?.id;
  marco(rutaActual());
  $('#vista').innerHTML = v(q, partes[2]); v.activar && v.activar(q, partes[2]);
  if (foco && $('#' + foco) && /INPUT|TEXTAREA|SELECT/.test($('#' + foco).tagName)) $('#' + foco).focus();
  const pt = document.querySelector('.pestanas a.on'); if (pt) pt.parentNode.scrollLeft = pt.offsetLeft - pt.parentNode.clientWidth / 2 + pt.clientWidth / 2;
  document.title = ({ agenda: 'Agenda', hoy: 'Hoy', inmuebles: 'Inmuebles', inmueble: inmDe(partes[2])?.titulo || 'Inmueble', nuevo: 'Nuevo inmueble', escuela: 'Escuela', equipo: 'Equipo', videos: 'Videos', cuenta: 'Tu cuenta', ajustes: 'Ajustes', interesados: 'Interesados', prospectos: 'Prospección' }[clave] || 'Hoy') + ' · Despegue';
}
addEventListener('hashchange', () => { render(); scrollTo({ top: 0 }); });
addEventListener('scroll', () => $('#top').classList.toggle('sombra', scrollY > 8), { passive: true });
