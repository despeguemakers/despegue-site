/* Lógica del CRM en el servidor: equipo, agenda, ofertas, contratos, informes, cobros y video. */
import { HttpsError } from 'firebase-functions/v2/https';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { db, FieldValue, Timestamp, BASE, token, esc, dinero, num, fecha, correo, boton, pagina, guardarArchivo, secreto, logger, bucket } from './comun.js';

/* ---------- Identidad de quien llama ---------- */
export async function quien(req, { admin = false } = {}) {
  const uid = req.auth?.uid; if (!uid) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const perfil = (await db.doc(`usuarios/${uid}`).get()).data();
  const tid = perfil?.tid; if (!tid) throw new HttpsError('failed-precondition', 'Tu cuenta no tiene inmobiliaria.');
  const mi = (await db.doc(`inmobiliarias/${tid}/miembros/${uid}`).get()).data();
  if (!mi) throw new HttpsError('permission-denied', 'No perteneces a esta inmobiliaria.');
  if (admin && mi.rol !== 'admin') throw new HttpsError('permission-denied', 'Solo la dirección de la inmobiliaria puede hacerlo.');
  return { uid, tid, rol: mi.rol, perfil, email: req.auth.token.email || perfil.email || '' };
}
async function inmuebleDe(q, iid) {
  const ref = db.doc(`inmobiliarias/${q.tid}/inmuebles/${iid}`);
  const x = (await ref.get()).data();
  if (!x) throw new HttpsError('not-found', 'Inmueble no encontrado.');
  if (x.asesor !== q.uid && q.rol !== 'admin') throw new HttpsError('permission-denied', 'Este inmueble lo lleva otro asesor.');
  const priv = (await db.doc(`inmobiliarias/${q.tid}/inmuebles/${iid}/privado/propietario`).get()).data() || {};
  return { ref, x: { id: iid, ...x }, priv };
}

/* ---------- 3. Equipo: invitar asesores (límite por plan) ---------- */
export async function invitar(req) {
  const q = await quien(req, { admin: true });
  const inmo = (await db.doc(`inmobiliarias/${q.tid}`).get()).data();
  if (req.data?.accion === 'revocar') {
    const c = String(req.data.codigo || '');
    const inv = (await db.doc(`invitaciones/${c}`).get()).data();
    if (inv?.tid !== q.tid) throw new HttpsError('not-found', 'Invitación no encontrada.');
    await Promise.all([db.doc(`invitaciones/${c}`).delete(), db.doc(`inmobiliarias/${q.tid}/invitaciones/${c}`).delete()]);
    return { ok: true };
  }
  if (inmo.plan === 'cancelado' || inmo.stripe?.estado === 'past_due') throw new HttpsError('failed-precondition', 'Reactiva tu suscripción para invitar a tu equipo.');
  if (inmo.plan === 'asesor' || (inmo.plan === 'prueba' && inmo.tipo !== 'agencia'))
    throw new HttpsError('failed-precondition', 'Tu plan es de un solo perfil. Con el plan Agencia invitas a todo tu equipo.');
  const email = String(req.data?.email || '').trim().toLowerCase(), nombre = String(req.data?.nombre || '').trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'Escribe un correo válido.');
  const tid = q.tid, c = token(12), d = { tid, email, nombre, rol: 'asesor', creada: FieldValue.serverTimestamp(), por: q.uid };
  await Promise.all([db.doc(`invitaciones/${c}`).set(d), db.doc(`inmobiliarias/${tid}/invitaciones/${c}`).set({ email, nombre, creada: FieldValue.serverTimestamp() })]);
  const url = `${BASE}/inmobiliaria/app/?inv=${c}`;
  const enviado = await correo({ para: email, nombre, asunto: `${inmo.nombre} te invita a Despegue`, responderA: q.email,
    html: `<p>Hola${nombre ? ' ' + esc(nombre.split(' ')[0]) : ''},</p><p>${esc(q.perfil.nombre || 'La dirección')} te ha invitado a trabajar en el panel de <b>${esc(inmo.nombre)}</b>: tus inmuebles, interesados, visitas y landings en un solo sitio.</p>${boton(url, 'Aceptar la invitación')}<p class="s">Entra con este mismo correo (${esc(email)}).</p>` });
  return { url, codigo: c, enviado };
}
export async function unirse(req) {
  const uid = req.auth?.uid; if (!uid) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const c = String(req.data?.codigo || ''); const ref = db.doc(`invitaciones/${c}`);
  return db.runTransaction(async t => {
    const inv = (await t.get(ref)).data();
    if (!inv) throw new HttpsError('not-found', 'Esta invitación ya no es válida. Pide una nueva a tu inmobiliaria.');
    const email = String(req.auth.token.email || '').toLowerCase();
    if (email !== inv.email) throw new HttpsError('permission-denied', `La invitación es para ${inv.email}. Entra con ese correo.`);
    const u = await t.get(db.doc(`usuarios/${uid}`));
    if (u.exists) throw new HttpsError('already-exists', 'Este correo ya tiene un panel propio.');
    const nombre = inv.nombre || req.auth.token.name || email.split('@')[0];
    t.set(db.doc(`usuarios/${uid}`), { tid: inv.tid, nombre, email, creado: FieldValue.serverTimestamp(), meta: 6000 });
    t.set(db.doc(`inmobiliarias/${inv.tid}/miembros/${uid}`), { rol: 'asesor', nombre, email, desde: FieldValue.serverTimestamp() });
    t.delete(ref); t.delete(db.doc(`inmobiliarias/${inv.tid}/invitaciones/${c}`));
    return { tid: inv.tid };
  });
}

/* ---------- 1. Agenda: calendario suscribible (Google Calendar, Apple, Outlook) ---------- */
export async function calendario(req) {
  const q = await quien(req);
  let t = q.perfil.calendario;
  if (!t || req.data?.renovar) {
    if (t) await db.doc(`calendarios/${t}`).delete().catch(() => {});
    t = token(20);
    await Promise.all([db.doc(`calendarios/${t}`).set({ uid: q.uid, tid: q.tid }), db.doc(`usuarios/${q.uid}`).update({ calendario: t })]);
  }
  return { url: `${BASE}/cal/${t}.ics` };
}
const icsTxt = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
const icsFecha = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export async function servirCalendario(res, t) {
  const c = (await db.doc(`calendarios/${t}`).get()).data();
  if (!c) { res.status(404).send('Calendario no encontrado'); return; }
  const desde = Timestamp.fromMillis(Date.now() - 30 * 864e5);
  const vs = await db.collection(`inmobiliarias/${c.tid}/visitas`).where('asesor', '==', c.uid).where('inicio', '>=', desde).orderBy('inicio').limit(500).get();
  const ev = vs.docs.map(d => { const v = d.data(), ini = v.inicio.toDate(), fin = new Date(ini.getTime() + (v.minutos || 45) * 6e4);
    return ['BEGIN:VEVENT', `UID:${d.id}@despegue.io`, `DTSTAMP:${icsFecha(Date.now())}`, `DTSTART:${icsFecha(ini)}`, `DTEND:${icsFecha(fin)}`,
      `SUMMARY:${icsTxt(`Visita · ${v.titulo} · ${v.nombre}`)}`, `DESCRIPTION:${icsTxt([v.telefono && `Teléfono: ${v.telefono}`, v.notas, `Estado: ${v.estado}`].filter(Boolean).join('\n'))}`,
      `LOCATION:${icsTxt(v.zona || '')}`, `STATUS:${v.estado === 'Cancelada' ? 'CANCELLED' : v.estado === 'Confirmada' ? 'CONFIRMED' : 'TENTATIVE'}`, 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:Visita en 1 hora', 'END:VALARM', 'END:VEVENT'].join('\r\n'); });
  res.set('Content-Type', 'text/calendar; charset=utf-8').set('Cache-Control', 'private, max-age=300')
    .send(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Despegue//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Visitas · Despegue', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', ...ev, 'END:VCALENDAR'].join('\r\n'));
}

/* ---------- 5a. Ofertas: el propietario responde desde un enlace ---------- */
export async function oferta(req) {
  const q = await quien(req); const { x, priv } = await inmuebleDe(q, req.data?.iid);
  const iref = db.doc(`inmobiliarias/${q.tid}/inmuebles/${x.id}/interesados/${req.data?.interesado}`);
  const d = (await iref.get()).data(); if (!d?.oferta) throw new HttpsError('failed-precondition', 'Este interesado no tiene una oferta registrada.');
  let t = d.ofertaToken;
  if (!t) { t = token(); await db.doc(`ofertas/${t}`).set({ tid: q.tid, iid: x.id, interesado: iref.id, titulo: x.titulo, zona: x.zona, precio: x.precio, moneda: x.moneda || 'USD', monto: d.oferta, mensaje: d.mensaje || '', comprador: d.nombre.split(' ')[0], asesor: q.perfil.nombre || '', asesorEmail: q.email, estado: 'pendiente', creada: FieldValue.serverTimestamp() }); }
  await iref.update({ ofertaToken: t, ofertaEstado: d.ofertaEstado || 'enviada', estado: 'Oferta', ultimo: FieldValue.serverTimestamp() });
  const url = `${BASE}/o/${t}`;
  const enviado = await correo({ para: priv.email, nombre: priv.nombre, asunto: `Oferta de ${dinero(d.oferta, x.moneda)} por ${x.titulo}`, responderA: q.email,
    html: `<p>Hola${priv.nombre ? ' ' + esc(priv.nombre.split(' ')[0]) : ''},</p><p>Hemos recibido una oferta por tu inmueble <b>${esc(x.titulo)}</b>: <b>${dinero(d.oferta, x.moneda)}</b>.</p>${boton(url, 'Ver la oferta y responder')}<p>Puedes aceptarla, hacer una contraoferta o rechazarla con un toque.</p>` });
  return { url, enviado, telefono: priv.telefono || '' };
}
export async function servirOferta(req, res, t) {
  const ref = db.doc(`ofertas/${t}`); const o = (await ref.get()).data();
  if (!o) { res.status(404).send(pagina('Oferta no encontrada', '<h1>Esta oferta no existe</h1><p class="s">Puede que el enlace esté incompleto.</p>')); return; }
  res.set('Cache-Control', 'private, no-store');
  if (req.method === 'POST' && o.estado === 'pendiente') {
    const r = String(req.body?.respuesta || ''); if (!['aceptada', 'contraoferta', 'rechazada'].includes(r)) { res.status(400).send('Respuesta no válida'); return; }
    const contra = r === 'contraoferta' ? Math.round(Number(String(req.body?.monto || '').replace(/[^\d]/g, '')) || 0) : null;
    if (r === 'contraoferta' && !contra) { res.status(400).send(pagina('Falta el monto', '<h1>Indica el monto de tu contraoferta</h1><a class="b g" href="">Volver</a>')); return; }
    const nota = String(req.body?.nota || '').slice(0, 500);
    await ref.update({ estado: r, contraoferta: contra, nota, respondida: FieldValue.serverTimestamp() });
    await db.doc(`inmobiliarias/${o.tid}/inmuebles/${o.iid}/interesados/${o.interesado}`).update({ ofertaEstado: r, contraoferta: contra, respuestaPropietario: nota, ultimo: FieldValue.serverTimestamp(), proxima: Timestamp.fromMillis(Date.now()) });
    const txt = { aceptada: 'aceptó la oferta', contraoferta: `hizo una contraoferta de ${dinero(contra, o.moneda)}`, rechazada: 'rechazó la oferta' }[r];
    await correo({ para: o.asesorEmail, asunto: `El propietario ${txt} · ${o.titulo}`, html: `<p>Oferta de ${esc(o.comprador)}: ${dinero(o.monto, o.moneda)}.</p><p>El propietario ${esc(txt)}.${nota ? `<br>Comentario: «${esc(nota)}»` : ''}</p>${boton(`${BASE}/inmobiliaria/app/#/interesados`, 'Abrir el panel')}` });
    o.estado = r; o.contraoferta = contra;
  }
  const hecho = o.estado !== 'pendiente';
  res.send(pagina(`Oferta · ${o.titulo}`, `<div class="e">Oferta recibida</div><h1>${esc(o.titulo)}</h1><p class="s">${esc(o.zona)} · precio publicado ${dinero(o.precio, o.moneda)}</p>
   <div class="t"><div class="k"><div><small>Oferta</small><b>${dinero(o.monto, o.moneda)}</b></div><div><small>Diferencia</small><b>${o.precio ? Math.round((o.monto - o.precio) / o.precio * 100) + ' %' : '—'}</b></div></div>
   ${o.mensaje ? `<p class="s" style="margin-top:12px">${esc(o.mensaje)}</p>` : ''}<p class="s">Comprador: ${esc(o.comprador)} · Asesor: ${esc(o.asesor)}</p></div>
   ${hecho ? `<div class="ok">Respuesta registrada: <b>${{ aceptada: 'oferta aceptada', contraoferta: 'contraoferta de ' + dinero(o.contraoferta, o.moneda), rechazada: 'oferta rechazada' }[o.estado]}</b>. Tu asesor ya está avisado.</div>`
   : `<form method="post" class="t"><h2>Tu respuesta</h2>
     <label for="m">Si haces una contraoferta, ¿qué monto aceptarías?</label><input id="m" name="monto" inputmode="numeric" placeholder="${num(Math.round((o.monto + o.precio) / 2))}">
     <label for="n">Comentario para el asesor (opcional)</label><textarea id="n" name="nota" rows="2"></textarea>
     <button class="p" name="respuesta" value="aceptada">Aceptar oferta</button><button class="o" name="respuesta" value="contraoferta">Enviar contraoferta</button><button class="g" name="respuesta" value="rechazada">Rechazar</button>
     <p class="s" style="font-size:13px">Aceptar no es vinculante hasta la firma del contrato de arras o reserva.</p></form>`}`));
}

/* ---------- 5b. Contrato de servicio con firma electrónica simple ---------- */
function textoContrato(x, priv, inmo, asesor) {
  const op = x.operacion === 'alquiler' ? 'alquiler' : 'venta';
  const hon = x.operacion === 'alquiler' ? 'una mensualidad de la renta pactada' : `el ${x.pct} % del precio final de ${op}`;
  return `CONTRATO DE SERVICIOS DE INTERMEDIACIÓN INMOBILIARIA

Entre ${inmo.nombre} (en adelante, la AGENCIA), representada por ${asesor}, y ${priv.nombre || '[nombre del propietario]'} (en adelante, el PROPIETARIO).

1. OBJETO. El PROPIETARIO encarga a la AGENCIA la promoción y la intermediación para la ${op} del inmueble «${x.titulo}», situado en ${priv.direccion || x.zona}.

2. PRECIO DE SALIDA. ${dinero(x.precio, x.moneda)}${x.operacion === 'alquiler' ? ' al mes' : ''}, modificable de común acuerdo por escrito (también por correo o mensajería).

3. DURACIÓN Y EXCLUSIVIDAD. ${x.exclusiva ? 'El encargo se otorga EN EXCLUSIVA' : 'El encargo se otorga SIN exclusividad'} durante ${x.diasContrato || 180} días desde la firma. ${x.exclusiva ? 'Durante ese plazo el PROPIETARIO no encargará la ' + op + ' a otras agencias y remitirá a la AGENCIA a los interesados que le contacten directamente.' : ''}

4. HONORARIOS. El PROPIETARIO abonará a la AGENCIA ${hon}, más los impuestos aplicables, a la firma del contrato de arras, reserva o ${x.operacion === 'alquiler' ? 'arrendamiento' : 'compraventa'} con un comprador presentado por la AGENCIA.

5. COMPROMISOS DE LA AGENCIA. Fotografía y presentación del inmueble, landing propia, difusión en portales y redes, filtro de interesados, acompañamiento en las visitas, gestión de ofertas e informe semanal de actividad al PROPIETARIO.

6. COMPROMISOS DEL PROPIETARIO. Aportar información veraz y la documentación del inmueble, facilitar las visitas acordadas y comunicar cualquier cambio de disponibilidad.

7. DATOS PERSONALES. Los datos de ambas partes se tratarán solo para gestionar este encargo y se conservarán el tiempo legalmente exigible.

8. FIRMA ELECTRÓNICA. Las partes aceptan la firma electrónica de este documento. Se registran la fecha y hora, la dirección IP, el dispositivo y la huella SHA-256 del texto firmado.`;
}
export async function contrato(req) {
  const q = await quien(req); const { ref, x, priv } = await inmuebleDe(q, req.data?.iid);
  if (x.contrato?.estado === 'firmado') return { firmado: true, url: x.contrato.pdf };
  const inmo = (await db.doc(`inmobiliarias/${q.tid}`).get()).data();
  const texto = textoContrato(x, priv, inmo, q.perfil.nombre || inmo.nombre);
  const t = x.contrato?.token || token();
  await db.doc(`firmas/${t}`).set({ tid: q.tid, iid: x.id, titulo: x.titulo, texto, hash: createHash('sha256').update(texto).digest('hex'), propietario: priv.nombre || '', propietarioEmail: priv.email || '', asesorEmail: q.email, agencia: inmo.nombre, estado: 'pendiente', creada: FieldValue.serverTimestamp() });
  await ref.update({ contrato: { estado: 'enviado', token: t, enviado: FieldValue.serverTimestamp() } });
  const url = `${BASE}/f/${t}`;
  const enviado = await correo({ para: priv.email, nombre: priv.nombre, asunto: `Contrato para firmar · ${x.titulo}`, responderA: q.email,
    html: `<p>Hola${priv.nombre ? ' ' + esc(priv.nombre.split(' ')[0]) : ''},</p><p>Te envío el contrato de servicio de <b>${esc(x.titulo)}</b>. Puedes leerlo y firmarlo desde el móvil en un minuto.</p>${boton(url, 'Leer y firmar')}` });
  return { url, enviado, telefono: priv.telefono || '' };
}
function lineas(txt, font, size, ancho) {
  const out = [];
  for (const par of txt.split('\n')) {
    if (!par.trim()) { out.push(''); continue; }
    let l = '';
    for (const w of par.split(' ')) { const p = l ? l + ' ' + w : w; if (font.widthOfTextAtSize(p, size) > ancho && l) { out.push(l); l = w; } else l = p; }
    out.push(l);
  }
  return out;
}
const winAnsi = s => String(s).replace(/[^\x20-\x7E\xA0-\xFF\n€—–‘’“”•…]/g, '?');
export async function pdfContrato(f, firma) {
  const pdf = await PDFDocument.create(); const fn = await pdf.embedFont(StandardFonts.Helvetica), fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  let pag = pdf.addPage([595, 842]), y = 790; const M = 56, A = 595 - 2 * M;
  const escribir = (t, font = fn, size = 10.5, color = rgb(0.05, 0.09, 0.22)) => { for (const l of lineas(winAnsi(t), font, size, A)) { if (y < 70) { pag = pdf.addPage([595, 842]); y = 790; } pag.drawText(l, { x: M, y, size, font, color }); y -= size * 1.45; } };
  const [tit, ...resto] = f.texto.split('\n');
  escribir(tit, fb, 14); y -= 6; escribir(resto.join('\n'));
  y -= 14; if (y < 220) { pag = pdf.addPage([595, 842]); y = 790; }
  escribir('FIRMA DEL PROPIETARIO', fb, 11);
  const png = await pdf.embedPng(Buffer.from(firma.imagen.split(',')[1], 'base64'));
  const h = 80, w = Math.min(240, png.width * h / png.height); pag.drawImage(png, { x: M, y: y - h, width: w, height: h }); y -= h + 12;
  escribir(`${firma.nombre} · Documento: ${firma.documento}`, fb, 10.5);
  y -= 10; escribir('REGISTRO DE FIRMA ELECTRÓNICA', fb, 9.5, rgb(0.6, 0.48, 0.24));
  escribir(`Fecha (UTC): ${firma.fecha}\nIP: ${firma.ip}\nDispositivo: ${firma.ua.slice(0, 160)}\nHuella SHA-256 del texto: ${f.hash}\nReferencia: ${firma.ref}`, fn, 8.5, rgb(0.33, 0.38, 0.48));
  return Buffer.from(await pdf.save());
}
export async function servirFirma(req, res, t) {
  const ref = db.doc(`firmas/${t}`); const f = (await ref.get()).data();
  res.set('Cache-Control', 'private, no-store');
  if (!f) { res.status(404).send(pagina('Contrato no encontrado', '<h1>Este contrato no existe</h1>')); return; }
  if (req.method === 'POST' && f.estado === 'pendiente') {
    const nombre = String(req.body?.nombre || '').trim().slice(0, 100), documento = String(req.body?.documento || '').trim().slice(0, 30), imagen = String(req.body?.firma || '');
    if (nombre.length < 4 || documento.length < 4 || !req.body?.acepto || !/^data:image\/png;base64,/.test(imagen) || imagen.length > 400000) {
      res.status(400).send(pagina('Faltan datos', '<h1>Faltan datos para firmar</h1><p class="s">Escribe tu nombre completo y tu documento, marca la casilla y dibuja tu firma.</p><a class="b g" href="">Volver</a>')); return;
    }
    const firma = { nombre, documento, imagen, fecha: new Date().toISOString(), ip: String(req.get('x-forwarded-for') || req.ip || '').split(',')[0].trim(), ua: String(req.get('user-agent') || ''), ref: t.slice(0, 10) };
    const pdf = await pdfContrato(f, firma);
    const ruta = `inmobiliarias/${f.tid}/inmuebles/${f.iid}/contratos/contrato-${t.slice(0, 10)}.pdf`;
    const url = await guardarArchivo(ruta, pdf, 'application/pdf');
    await ref.update({ estado: 'firmado', firmante: nombre, documento, ip: firma.ip, ua: firma.ua, firmado: FieldValue.serverTimestamp(), pdf: url });
    const iref = db.doc(`inmobiliarias/${f.tid}/inmuebles/${f.iid}`); const x = (await iref.get()).data();
    const cambios = { contrato: { estado: 'firmado', token: t, pdf: url, ruta, firmado: FieldValue.serverTimestamp(), firmante: nombre }, actualizado: FieldValue.serverTimestamp() };
    if ((x.etapa || 0) === 0) Object.assign(cambios, { etapa: 1, etapaDesde: FieldValue.serverTimestamp(), pasos: ['Fotos del inmueble subidas', 'Fotos 360° o de giro de cada ambiente', 'Video de recorrido grabado'].map(p => ({ t: p, hecho: false })), siguiente: 'Subir las fotos del inmueble' });
    await iref.update(cambios);
    const adj = [{ name: `Contrato - ${f.titulo}.pdf`.replace(/[\\/:*?"<>|]/g, ''), content: pdf.toString('base64') }];
    await correo({ para: f.propietarioEmail, asunto: `Contrato firmado · ${f.titulo}`, html: '<p>Gracias por tu confianza. Te adjuntamos tu copia del contrato firmado.</p>', adjuntos: adj });
    await correo({ para: f.asesorEmail, asunto: `${nombre} firmó el contrato · ${f.titulo}`, html: '<p>El contrato está firmado. El inmueble pasa a Producción: el siguiente paso son las fotos.</p>', adjuntos: adj });
    f.estado = 'firmado'; f.pdf = url;
  }
  if (f.estado === 'firmado') { res.send(pagina('Contrato firmado', `<div class="e">${esc(f.agencia)}</div><h1>Contrato firmado</h1><div class="ok">Gracias. El contrato de «${esc(f.titulo)}» quedó firmado.</div><p><a class="b p" href="${esc(f.pdf)}" target="_blank" rel="noopener">Descargar copia en PDF</a></p>`)); return; }
  res.send(pagina(`Contrato · ${f.titulo}`, `<div class="e">${esc(f.agencia)} · Contrato de servicio</div><h1>${esc(f.titulo)}</h1><p class="s">Léelo con calma. Firmar te lleva un minuto.</p>
   <div class="t"><div class="doc">${esc(f.texto)}</div></div>
   <form method="post" class="t" id="fo"><h2>Firma</h2>
    <label for="n">Nombre completo</label><input id="n" name="nombre" required minlength="4" autocomplete="name" value="${esc(f.propietario)}">
    <label for="d">Documento de identidad (DNI, NIE, cédula o pasaporte)</label><input id="d" name="documento" required minlength="4">
    <label>Dibuja tu firma</label><canvas id="c"></canvas><button type="button" class="g" id="borrar">Borrar firma</button>
    <label style="display:flex;gap:10px;align-items:flex-start;margin-top:14px"><input type="checkbox" name="acepto" value="1" required style="width:auto;margin-top:3px"> He leído el contrato y lo firmo electrónicamente.</label>
    <input type="hidden" name="firma" id="fi"><button class="p" style="margin-top:14px">Firmar contrato</button></form>
   <script>const c=document.getElementById('c'),x=c.getContext('2d');let r=devicePixelRatio||1,dib=false,hay=false;function aj(){c.width=c.clientWidth*r;c.height=c.clientHeight*r;x.scale(r,r);x.lineWidth=2.4;x.lineCap='round';x.strokeStyle='#0E1838'}aj();
   const p=e=>{const b=c.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};c.onpointerdown=e=>{dib=true;hay=true;x.beginPath();x.moveTo(...p(e));c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(dib){x.lineTo(...p(e));x.stroke()}};c.onpointerup=()=>dib=false;
   document.getElementById('borrar').onclick=()=>{x.clearRect(0,0,c.width,c.height);hay=false};
   document.getElementById('fo').onsubmit=e=>{if(!hay){e.preventDefault();alert('Dibuja tu firma en el recuadro.');return}document.getElementById('fi').value=c.toDataURL('image/png')};</script>`));
}

/* ---------- 7. Informe semanal al propietario ---------- */
async function datosInforme(tid, iid) {
  const iref = db.doc(`inmobiliarias/${tid}/inmuebles/${iid}`); const x = (await iref.get()).data(); if (!x) return null;
  const hace7 = Date.now() - 7 * 864e5, dias = [...Array(7)].map((_, i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const [stats, ints, vis] = await Promise.all([
    Promise.all(dias.map(d => iref.collection('stats').doc(d).get())),
    iref.collection('interesados').get(),
    db.collection(`inmobiliarias/${tid}/visitas`).where('iid', '==', iid).get()]);
  const vistas7 = stats.reduce((a, s) => a + (s.data()?.vistas || 0), 0);
  const I = ints.docs.map(d => d.data()), V = vis.docs.map(d => d.data());
  const nuevos7 = I.filter(d => (d.creado?.toMillis?.() || 0) >= hace7).length;
  const visitas7 = V.filter(v => v.estado !== 'Cancelada' && v.inicio.toMillis() >= hace7 && v.inicio.toMillis() <= Date.now()).length;
  const proximas = V.filter(v => v.estado !== 'Cancelada' && v.inicio.toMillis() > Date.now()).length;
  const ofertas = I.filter(d => d.oferta).map(d => d.oferta);
  const recom = [];
  if (vistas7 >= 60 && !nuevos7) recom.push('Muchas visitas a la landing y ningún contacto nuevo: el precio o la primera foto pueden estar frenando. Conviene revisarlos juntos.');
  if (nuevos7 && !visitas7) recom.push('Hay interesados nuevos pendientes de visitar. Facilitar horarios esta semana acelera la venta.');
  if (ofertas.length) recom.push(`Hay ${ofertas.length} ${ofertas.length === 1 ? 'oferta' : 'ofertas'} sobre la mesa; la más alta es de ${dinero(Math.max(...ofertas), x.moneda)}.`);
  if (!recom.length) recom.push('Seguimos con la difusión: landing, portales y videos. Te avisaremos de cada oferta.');
  return { x, vistas7, vistasTot: x.metricas?.vistasLanding || 0, nuevos7, intTot: I.length, visitas7, proximas, ofertas: ofertas.length, recom };
}
export async function informe(req) {
  const q = await quien(req); const { ref, x, priv } = await inmuebleDe(q, req.data?.iid);
  let t = x.informe?.token;
  if (!t) { t = token(); await db.doc(`informes/${t}`).set({ tid: q.tid, iid: x.id }); }
  await ref.update({ informe: { token: t, enviado: FieldValue.serverTimestamp() } });
  return { url: `${BASE}/r/${t}`, telefono: priv.telefono || '', nombre: priv.nombre || '' };
}
export async function servirInforme(res, t) {
  const r = (await db.doc(`informes/${t}`).get()).data(); const d = r && await datosInforme(r.tid, r.iid);
  res.set('Cache-Control', 'private, no-store');
  if (!d) { res.status(404).send(pagina('Informe no encontrado', '<h1>Informe no disponible</h1>')); return; }
  const { x } = d;
  res.send(pagina(`Informe semanal · ${x.titulo}`, `<div class="e">Informe semanal · ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</div><h1>${esc(x.titulo)}</h1><p class="s">${esc(x.zona)} · ${dinero(x.precio, x.moneda)} · ${esc(x.disponibilidad || 'Disponible')}</p>
   <div class="t"><h2>Últimos 7 días</h2><div class="k"><div><b>${num(d.vistas7)}</b><small>visitas a la landing</small></div><div><b>${d.nuevos7}</b><small>interesados nuevos</small></div><div><b>${d.visitas7}</b><small>visitas realizadas</small></div><div><b>${d.proximas}</b><small>visitas agendadas</small></div></div></div>
   <div class="t"><h2>Desde el inicio</h2><div class="k"><div><b>${num(d.vistasTot)}</b><small>visitas a la landing</small></div><div><b>${d.intTot}</b><small>interesados</small></div><div><b>${d.ofertas}</b><small>ofertas</small></div></div></div>
   <div class="t"><h2>Lo que recomendamos</h2>${d.recom.map(t => `<p>${esc(t)}</p>`).join('')}</div>
   ${x.landing?.slug ? `<a class="b p" href="/l/${esc(x.landing.slug)}">Ver la landing de tu inmueble</a>` : ''}`));
}
export async function informesSemanales() {
  const qs = await db.collectionGroup('inmuebles').where('landing.publicada', '==', true).get();
  let n = 0;
  for (const d of qs.docs) {
    const x = d.data(); if (x.disponibilidad === 'Vendido') continue;
    const tid = d.ref.parent.parent.id;
    const priv = (await d.ref.collection('privado').doc('propietario').get()).data() || {};
    if (!priv.email) continue;
    let t = x.informe?.token; if (!t) { t = token(); await db.doc(`informes/${t}`).set({ tid, iid: d.id }); }
    const ok = await correo({ para: priv.email, nombre: priv.nombre, asunto: `Informe semanal · ${x.titulo}`, html: `<p>Hola${priv.nombre ? ' ' + esc(priv.nombre.split(' ')[0]) : ''},</p><p>Este es el resumen de la semana de tu inmueble: visitas a la landing, interesados, visitas y ofertas.</p>${boton(`${BASE}/r/${t}`, 'Ver el informe')}` });
    await d.ref.update({ informe: { token: t, enviado: FieldValue.serverTimestamp(), auto: ok } });
    if (ok) n++;
  }
  logger.info('informes semanales enviados', n);
}

/* ---------- 2. Correos automáticos al llegar un interesado o una visita ---------- */
export async function alNuevoInteresado(ev) {
  const d = ev.data?.data(); if (!d) return;
  const { tid, iid } = ev.params;
  const iref = db.doc(`inmobiliarias/${tid}/inmuebles/${iid}`); const x = (await iref.get()).data(); if (!x) return;
  await iref.update({ 'metricas.interesados': FieldValue.increment(1) }).catch(() => {});
  const asesor = (await db.doc(`usuarios/${x.asesor}`).get()).data() || {};
  const url = x.landing?.slug ? `${BASE}/l/${x.landing.slug}` : BASE;
  // Freno anti abuso: como mucho 20 confirmaciones por hora y landing (los formularios son públicos).
  const lim = db.doc(`limites/${d.slug || iid}-${new Date().toISOString().slice(0, 13)}`);
  const n = await db.runTransaction(async t => { const c = ((await t.get(lim)).data()?.n || 0) + 1; t.set(lim, { n: c, caduca: Timestamp.fromMillis(Date.now() + 864e5) }); return c; });
  if (d.email && n <= 20) await correo({ para: d.email, nombre: d.nombre, responderA: asesor.email, asunto: `Recibimos tu ${d.interes === 'oferta' ? 'oferta' : 'solicitud'} · ${x.titulo}`,
    html: `<p>Hola ${esc(String(d.nombre).split(' ')[0])},</p><p>Gracias por tu interés en <b>${esc(x.titulo)}</b> (${esc(x.zona)}). Soy ${esc(asesor.nombre || 'tu asesor')} y te contacto en breve${asesor.telefono ? ` desde el ${esc(asesor.telefono)}` : ''} para ${d.interes === 'oferta' ? 'trasladar tu oferta al propietario' : 'concretar la visita'}.</p>${boton(url, 'Volver a ver el inmueble')}` });
  if (asesor.email) await correo({ para: asesor.email, asunto: `Nuevo interesado: ${d.nombre} · ${x.titulo}`,
    html: `<p><b>${esc(d.nombre)}</b> ${d.interes === 'oferta' ? `ha ofertado <b>${dinero(d.oferta, x.moneda)}</b>` : 'quiere visitarlo'}.</p><p>${[d.telefono, d.email].filter(Boolean).map(esc).join(' · ')}</p>${d.mensaje ? `<p>«${esc(d.mensaje)}»</p>` : ''}<p>Responder en los primeros 5 minutos multiplica las opciones de cerrar la visita.</p>${boton(`${BASE}/inmobiliaria/app/#/interesados`, 'Responder ahora')}` });
}
export async function alNuevaVisita(ev) {
  const v = ev.data?.data(); if (!v || !v.email) return;
  const asesor = (await db.doc(`usuarios/${v.asesor}`).get()).data() || {};
  await correo({ para: v.email, nombre: v.nombre, responderA: asesor.email, asunto: `Visita agendada · ${v.titulo}`,
    html: `<p>Hola ${esc(String(v.nombre).split(' ')[0])},</p><p>Tu visita a <b>${esc(v.titulo)}</b> queda agendada para el <b>${esc(fecha(v.inicio.toDate(), v.zonaHoraria || 'Europe/Madrid'))}</b>.</p><p>Te acompaña ${esc(asesor.nombre || 'tu asesor')}${asesor.telefono ? ` (${esc(asesor.telefono)})` : ''}. Si necesitas cambiarla, responde a este correo.</p>` });
}

/* ---------- 4. Cobros con Stripe (S1–S5) ---------- */
const PRECIOS = { asesor: 'price_1UgdejQwGwwPgszYABmfQRtl', agencia: 'price_1UgdgrQwGwwPgszYKYaUk6D3' };
async function stripe(ruta, datos, metodo = 'POST') {
  const k = await secreto('STRIPE_KEY'); if (!k) throw new HttpsError('failed-precondition', 'Los pagos se activan en cuanto el titular configure Stripe en el servidor.');
  const cuerpo = new URLSearchParams(); const plano = (o, p = '') => { for (const [a, b] of Object.entries(o || {})) { const n = p ? `${p}[${a}]` : a; if (b && typeof b === 'object') plano(b, n); else if (b != null) cuerpo.append(n, String(b)); } }; plano(datos);
  const r = await fetch(`https://api.stripe.com/v1/${ruta}${metodo === 'GET' ? '?' + cuerpo : ''}`, { method: metodo, headers: { authorization: `Bearer ${k}`, 'content-type': 'application/x-www-form-urlencoded' }, body: metodo === 'GET' ? undefined : cuerpo });
  const j = await r.json(); if (!r.ok) { logger.error('stripe', r.status, j.error?.message); throw new HttpsError('internal', 'Stripe no respondió. Inténtalo en unos minutos.'); }
  return j;
}
export async function pagar(req) {
  const q = await quien(req, { admin: true }); const plan = req.data?.plan === 'agencia' ? 'agencia' : 'asesor';
  const inmo = (await db.doc(`inmobiliarias/${q.tid}`).get()).data();
  const s = await stripe('checkout/sessions', { mode: 'subscription', 'line_items': { 0: { price: PRECIOS[plan], quantity: 1 } }, client_reference_id: q.tid,
    customer: inmo.stripe?.cliente, customer_email: inmo.stripe?.cliente ? undefined : q.email, allow_promotion_codes: true, billing_address_collection: 'required',
    automatic_tax: { enabled: true }, tax_id_collection: { enabled: true }, ...(inmo.stripe?.cliente ? { customer_update: { address: 'auto', name: 'auto' } } : {}),
    subscription_data: { trial_period_days: inmo.stripe?.suscripcion ? undefined : 14, metadata: { tid: q.tid, plan } }, metadata: { tid: q.tid, plan },
    success_url: `${BASE}/inmobiliaria/app/?pago=ok#/cuenta`, cancel_url: `${BASE}/inmobiliaria/app/#/cuenta` });
  return { url: s.url };
}
export async function portal(req) {
  const q = await quien(req, { admin: true }); const inmo = (await db.doc(`inmobiliarias/${q.tid}`).get()).data();
  if (!inmo.stripe?.cliente) throw new HttpsError('failed-precondition', 'Aún no tienes una suscripción.');
  const s = await stripe('billing_portal/sessions', { customer: inmo.stripe.cliente, return_url: `${BASE}/inmobiliaria/app/#/cuenta` });
  return { url: s.url };
}
function firmaValida(raw, cabecera, secretoWh) {
  const p = Object.fromEntries(String(cabecera || '').split(',').map(x => x.split('=')));
  if (!p.t || !p.v1 || Math.abs(Date.now() / 1000 - Number(p.t)) > 600) return false;
  const esperada = createHmac('sha256', secretoWh).update(`${p.t}.${raw}`).digest('hex');
  return esperada.length === p.v1.length && timingSafeEqual(Buffer.from(esperada), Buffer.from(p.v1));
}
export async function webhookStripe(req, res) {
  const wh = await secreto('STRIPE_WEBHOOK');
  if (!wh || !firmaValida(req.rawBody?.toString('utf8') || '', req.get('stripe-signature'), wh)) { res.status(400).send('firma no válida'); return; }
  const e = req.body, o = e.data?.object || {};
  const tid = o.metadata?.tid || o.client_reference_id || o.subscription_details?.metadata?.tid;
  const refI = tid ? db.doc(`inmobiliarias/${tid}`) : null;
  const avisar = async (asunto, html) => { const i = refI && (await refI.get()).data(); const u = i && (await db.doc(`usuarios/${i.propietario}`).get()).data(); if (u?.email) await correo({ para: u.email, asunto, html }); };
  if (refI && !(await refI.get()).exists) { res.json({ ok: true }); return; }
  switch (e.type) {
    case 'checkout.session.completed':
      if (refI) await refI.update({ plan: o.metadata?.plan || 'asesor', stripe: { cliente: o.customer, suscripcion: o.subscription, estado: 'trialing' } }); break;
    case 'customer.subscription.created': case 'customer.subscription.updated':
      if (refI) await refI.update({ 'stripe.estado': o.status, 'stripe.cliente': o.customer, 'stripe.suscripcion': o.id, 'stripe.finPeriodo': Timestamp.fromMillis(o.current_period_end * 1000), 'stripe.cancelaAlFinal': !!o.cancel_at_period_end, ...(o.metadata?.plan ? { plan: o.metadata.plan } : {}) }); break;
    case 'customer.subscription.deleted':
      if (refI) await refI.update({ 'stripe.estado': 'canceled', plan: 'cancelado' }); break;
    case 'customer.subscription.trial_will_end':
      await avisar('Tu prueba termina en 3 días', '<p>Tu prueba de Despegue termina en 3 días. Si quieres seguir, no tienes que hacer nada: el cobro se hará automáticamente. Puedes cambiar o cancelar tu plan desde «Tu cuenta».</p>' + boton(`${BASE}/inmobiliaria/app/#/cuenta`, 'Gestionar mi plan')); break;
    case 'invoice.payment_failed': {
      const t2 = o.subscription_details?.metadata?.tid || tid; if (t2) await db.doc(`inmobiliarias/${t2}`).update({ 'stripe.estado': 'past_due', 'stripe.impagoDesde': FieldValue.serverTimestamp() }).catch(() => {});
      await avisar('No pudimos cobrar tu suscripción', '<p>El último cobro de Despegue no se pudo completar. Tienes 7 días para actualizar tu método de pago antes de que el panel quede en solo lectura.</p>' + boton(`${BASE}/inmobiliaria/app/#/cuenta`, 'Actualizar el pago')); break; }
    case 'invoice.paid': {
      const t2 = o.subscription_details?.metadata?.tid || tid; if (t2) await db.doc(`inmobiliarias/${t2}`).update({ 'stripe.estado': 'active', 'stripe.impagoDesde': FieldValue.delete() }).catch(() => {}); break; }
  }
  res.json({ ok: true });
}

/* ---------- 6. Video: reel automático con las fotos y edición de videos subidos ---------- */
export { bucket };
