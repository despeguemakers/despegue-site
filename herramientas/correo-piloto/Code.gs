/**
 * Despegue · Piloto de correo automático (Google Apps Script, se ejecuta con la cuenta de Google del propietario del script).
 *
 * Acciones (POST JSON en texto plano):
 *   lead      → confirmación elegante al interesado + aviso al asesor
 *   oferta    → propuesta formal de compra (en la voz del comprador) al asesor, lista para el propietario + copia al comprador
 *   reporte   → informe de gestión al propietario: vistas, interesados, visitas y ofertas
 *   contacto  → solicitud de demo desde despegue.io → aviso al equipo + confirmación al visitante
 *
 * Seguridad del piloto: los avisos internos solo van a las direcciones de la propiedad NOTIFICAR; los correos a terceros
 * tienen límite por destinatario y por hora. Propiedades del script: NOTIFICAR (lista separada por comas).
 */
const LIMITE_HORA = 40, LIMITE_DESTINATARIO = 4;

function doGet() { return salida({ ok: true, servicio: "despegue-correo-piloto" }); }

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents || "{}");
    const d = p.datos || {}, f = p.ficha || {};
    if (d.web) return salida({ ok: true });                       // trampa anti-bots
    const internos = (PropertiesService.getScriptProperties().getProperty("NOTIFICAR") || Session.getEffectiveUser().getEmail())
      .split(",").map((x) => x.trim()).filter(Boolean);
    const nombreEnvio = [f.asesor, f.inmobiliaria].filter(Boolean).join(" · ") || "Despegue";
    if (p.accion === "lead") {
      if (d.email) enviar(d.email, `Recibimos tu solicitud · ${f.titulo}`, correoLead(d, f), nombreEnvio, internos[0]);
      enviar(internos.join(","), `Nuevo interesado: ${d.nombre} · ${f.titulo}`, correoAvisoLead(d, f), "Despegue · Avisos", d.email, true);
    } else if (p.accion === "oferta") {
      enviar(internos.join(","), `Propuesta formal de compra · ${f.titulo} · ${dinero(d.monto, f.moneda)}`, correoOferta(d, f, true), `${d.nombre} vía Despegue`, d.email, true);
      if (d.email) enviar(d.email, `Copia de tu propuesta · ${f.titulo}`, correoOferta(d, f, false), nombreEnvio, internos[0]);
    } else if (p.accion === "reporte") {
      enviar(d.para, `Informe de gestión de su inmueble · ${f.titulo}`, correoReporte(d, f, p.metricas || {}, p.acciones || []), nombreEnvio, internos[0]);
    } else if (p.accion === "contacto") {
      enviar(internos.join(","), `Solicitud de demo · ${d.interes || "Despegue"} · ${d.nombre}`, correoAvisoContacto(d), "despegue.io", d.correo, true);
      if (d.correo) enviar(d.correo, "Recibimos tu solicitud · Despegue Labs", correoContacto(d), "Despegue Labs", internos[0]);
    } else return salida({ ok: false, error: "acción desconocida" });
    return salida({ ok: true });
  } catch (err) {
    console.error(err);
    return salida({ ok: false, error: String(err) });
  }
}

function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function enviar(para, asunto, html, nombre, responder, interno) {
  if (!para) return;
  const cache = CacheService.getScriptCache(), hora = "h" + new Date().toISOString().slice(0, 13);
  const n = Number(cache.get(hora) || 0);
  if (n >= LIMITE_HORA) throw new Error("Límite de envíos por hora alcanzado");
  if (!interno) {
    const k = "d" + para.toLowerCase();
    const m = Number(cache.get(k) || 0);
    if (m >= LIMITE_DESTINATARIO) return;
    cache.put(k, String(m + 1), 21600);
  }
  cache.put(hora, String(n + 1), 3600);
  const opts = { htmlBody: html, name: nombre };
  if (responder && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(responder)) opts.replyTo = responder;
  GmailApp.sendEmail(para, asunto, "Abre este correo en un cliente compatible con HTML.", opts);
}

/* ---------------- Plantillas ---------------- */
const C = { tinta: "#0F1A33", oro: "#B8935A", marfil: "#F4EFE6", papel: "#FBF8F2", gris: "#5B6275", linea: "#E6DFD2" };
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dinero = (n, m) => (n == null || n === "" ? "—" : `${Number(n).toLocaleString("es-ES", { maximumFractionDigits: 0 }).replace(/,/g, ".")} ${m || "USD"}`);
const PAGO = { contado: "Contado", credito: "Crédito hipotecario", mixto: "Mixto (contado + crédito)" };
const hoy = () => Utilities.formatDate(new Date(), "America/Caracas", "d 'de' MMMM 'de' yyyy").replace(/January|February|March|April|May|June|July|August|September|October|November|December/,
  (m) => ({ January: "enero", February: "febrero", March: "marzo", April: "abril", May: "mayo", June: "junio", July: "julio", August: "agosto", September: "septiembre", October: "octubre", November: "noviembre", December: "diciembre" })[m]);

function marco(contenido, pie) {
  return `<!doctype html><html><body style="margin:0;background:${C.marfil};font-family:Helvetica,Arial,sans-serif;color:${C.tinta}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.marfil};padding:28px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:18px;overflow:hidden;border:1px solid ${C.linea}">
${contenido}
<tr><td style="padding:22px 32px;background:${C.tinta};color:#AEB4C4;font-size:12px;line-height:1.6">${pie || "Enviado con Despegue · despegue.io"}</td></tr>
</table></td></tr></table></body></html>`;
}
const titular = (txt, sobre) => `<tr><td style="padding:34px 32px 8px"><div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.oro};font-weight:bold">${esc(sobre)}</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;margin-top:10px">${txt}</div></td></tr>`;
const parrafo = (t) => `<tr><td style="padding:10px 32px;font-size:15.5px;line-height:1.7;color:${C.gris}">${t}</td></tr>`;
const boton = (t, url, oscuro) => url ? `<tr><td style="padding:14px 32px 6px"><a href="${esc(url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:${oscuro ? C.tinta : C.oro};color:${oscuro ? "#fff" : "#1B1407"};font-weight:bold;font-size:15px;text-decoration:none">${esc(t)}</a></td></tr>` : "";
function tarjetaInmueble(f) {
  return `<tr><td style="padding:16px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.linea};border-radius:14px;overflow:hidden">
${f.foto ? `<tr><td><img src="${esc(f.foto)}" width="536" style="display:block;width:100%;height:auto;max-height:280px;object-fit:cover" alt=""></td></tr>` : ""}
<tr><td style="padding:16px 18px;background:${C.papel}"><div style="font-family:Georgia,serif;font-size:21px">${esc(f.titulo)}</div>
<div style="font-size:13px;color:${C.gris};margin-top:4px">${esc(f.ubicacion)} · Código ${esc(f.codigo)}</div>
<div style="font-family:Georgia,serif;font-size:22px;color:${C.oro};margin-top:8px">${esc(f.precio)}</div></td></tr></table></td></tr>`;
}
function tabla(filas) {
  return `<tr><td style="padding:8px 32px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid ${C.tinta}">
${filas.filter((r) => r[1] !== undefined && r[1] !== "").map(([k, v]) => `<tr><td style="padding:11px 0;border-bottom:1px solid ${C.linea};font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#8C91A0">${esc(k)}</td>
<td align="right" style="padding:11px 0;border-bottom:1px solid ${C.linea};font-size:15px;font-weight:bold">${v}</td></tr>`).join("")}</table></td></tr>`;
}
const wa = (t) => t ? `https://wa.me/${String(t).replace(/\D/g, "")}` : "";

function correoLead(d, f) {
  return marco(titular(`¡Gracias, ${esc(String(d.nombre).split(" ")[0])}!`, "Solicitud recibida") +
    parrafo(`Recibimos tu interés en esta propiedad. <b style="color:${C.tinta}">${esc(f.asesor || "Tu asesor")}</b> te contactará en menos de 24 horas para coordinar la visita.`) +
    tarjetaInmueble(f) + boton("Volver a ver la propiedad", f.url) +
    parrafo(`Mientras tanto, puedes recorrerla en 360° y ver el video desde el mismo enlace.`),
    `${esc(f.asesor || "")} · ${esc(f.inmobiliaria || "")}<br>Recibiste este correo porque solicitaste información en una página de Despegue.`);
}
function correoAvisoLead(d, f) {
  return marco(titular(`Nuevo interesado: ${esc(d.nombre)}`, "Despegue · aviso al asesor") +
    tabla([["Nombre", esc(d.nombre)], ["Correo", esc(d.email || "—")], ["Teléfono", esc(d.telefono || "—")], ["Mensaje", esc(d.mensaje || "—")], ["Inmueble", esc(f.titulo)], ["Código", esc(f.codigo)]]) +
    (d.telefono ? boton("Escribir por WhatsApp", wa(d.telefono), true) : "") +
    parrafo("El contacto ya quedó en tu base. Responde hoy: la velocidad de respuesta es la variable que más eleva la tasa de visitas."));
}
function correoOferta(d, f, paraAsesor) {
  const pub = Number(f.precio_num || 0), m = Number(d.monto || 0);
  const dif = pub ? ((m - pub) / pub * 100) : null;
  const zona = f.zona || f.ubicacion;
  const carta = `<tr><td style="padding:20px 32px 6px;font-family:Georgia,serif;font-size:16.5px;line-height:1.75;color:${C.tinta}">
<p style="margin:0 0 14px">${esc(hoy())}</p>
<p style="margin:0 0 14px">Hola, ${esc(String(f.asesor || "").split(" ")[0] || "estimado asesor")}:</p>
<p style="margin:0 0 14px">Gracias por mostrarme ${esc(String(f.titulo).toLowerCase().startsWith("el") || String(f.titulo).toLowerCase().startsWith("la") ? f.titulo : "el inmueble «" + f.titulo + "»")} en ${esc(zona)}. Después de evaluarlo con calma, quisiera presentar a través de usted una <b>propuesta formal de compra</b> al propietario, en los siguientes términos:</p></td></tr>`;
  const condiciones = tabla([["Inmueble", `${esc(f.titulo)}<br><span style="font-weight:normal;color:#8C91A0;font-size:12px">Código ${esc(f.codigo)}</span>`],
    ["Precio publicado", esc(f.precio)], ["Monto ofrecido", `<span style="font-family:Georgia,serif;font-size:22px;color:${C.oro}">${esc(dinero(m, f.moneda))}</span>`],
    ["Diferencia", dif == null ? "—" : `${dif >= 0 ? "+" : ""}${dif.toFixed(1).replace(".", ",")} %`], ["Forma de pago", esc(PAGO[d.forma_pago] || d.forma_pago)],
    ["Plazo de cierre", d.plazo ? `${esc(d.plazo)} días` : "—"], ["Condiciones", esc(d.condiciones || "Ninguna adicional")]]);
  const cierre = `<tr><td style="padding:6px 32px 22px;font-family:Georgia,serif;font-size:16.5px;line-height:1.75;color:${C.tinta}">
<p style="margin:0 0 14px">Esta propuesta se mantiene vigente por 7 días. Quedo atento a la respuesta del propietario y a su disposición para cualquier aclaratoria.</p>
<p style="margin:0">Atentamente,</p><p style="margin:6px 0 0"><b>${esc(d.nombre)}</b><br><span style="font-family:Helvetica,Arial;font-size:14px;color:${C.gris}">${esc(d.email || "")}${d.telefono ? " · " + esc(d.telefono) : ""}</span></p></td></tr>`;
  const notaAsesor = paraAsesor ? `<tr><td style="padding:22px 32px 0"><div style="background:${C.marfil};border-left:3px solid ${C.oro};border-radius:10px;padding:14px 16px;font-size:13.5px;color:${C.gris};line-height:1.6">
<b style="color:${C.tinta}">Para el asesor:</b> propuesta redactada a nombre del comprador y lista para reenviar al propietario. En Despegue queda registrada como <b>por aprobar</b> para la gerencia.</div></td></tr>` : "";
  const notaComprador = !paraAsesor ? `<tr><td style="padding:22px 32px 0"><div style="background:${C.marfil};border-radius:10px;padding:14px 16px;font-size:13.5px;color:${C.gris}">Esta es la copia de la propuesta que ${esc(f.asesor || "tu asesor")} presentará al propietario.</div></td></tr>` : "";
  return marco(notaAsesor + notaComprador + titular("Propuesta formal de compra", f.inmobiliaria || "Despegue") + carta + condiciones + cierre +
    (paraAsesor && d.telefono ? boton("Responder al comprador por WhatsApp", wa(d.telefono), true) : ""));
}
function correoReporte(d, f, m, acciones) {
  const kpi = (v, t) => `<td width="25%" style="padding:14px 8px;text-align:center;border-right:1px solid ${C.linea}"><div style="font-family:Georgia,serif;font-size:34px;color:${C.tinta}">${esc(v)}</div><div style="font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;color:#8C91A0;margin-top:4px">${esc(t)}</div></td>`;
  return marco(titular(`Así avanza la venta de su inmueble`, `Informe de gestión · ${esc(d.periodo || "esta semana")}`) +
    parrafo(`Estimado(a) ${esc(d.nombre_propietario || "propietario")}: le comparto el resumen de la actividad de su inmueble <b style="color:${C.tinta}">${esc(f.titulo)}</b>.`) +
    `<tr><td style="padding:10px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.linea};border-radius:14px;background:${C.papel}"><tr>
${kpi(m.vistas ?? 0, "Visitas a la página")}${kpi(m.interesados ?? 0, "Interesados")}${kpi(m.visitas ?? 0, "Visitas agendadas")}${kpi(m.ofertas ?? 0, "Ofertas")}</tr></table></td></tr>` +
    (m.mejor_oferta ? tabla([["Mejor oferta recibida", `<span style="font-family:Georgia,serif;font-size:20px;color:${C.oro}">${esc(m.mejor_oferta)}</span>`], ["Precio publicado", esc(f.precio)]]) : "") +
    (acciones.length ? `<tr><td style="padding:6px 32px"><div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.oro};font-weight:bold;margin:8px 0">Acciones de marketing realizadas</div>
${acciones.map((a) => `<div style="padding:9px 0;border-bottom:1px solid ${C.linea};font-size:15px">✓ ${esc(a)}</div>`).join("")}</td></tr>` : "") +
    tarjetaInmueble(f) + boton("Ver la página de su inmueble", f.url) +
    parrafo(`Quedo a su disposición para conversar sobre los próximos pasos.<br><br><b style="color:${C.tinta}">${esc(f.asesor || "")}</b><br>${esc(f.inmobiliaria || "")}`),
    `Informe generado por Despegue para ${esc(f.inmobiliaria || "su inmobiliaria")}.`);
}
function correoAvisoContacto(d) {
  return marco(titular(`Solicitud de demo: ${esc(d.nombre)}`, "despegue.io · nuevo lead") +
    tabla([["Nombre", esc(d.nombre)], ["Empresa", esc(d.empresa || "—")], ["Correo", esc(d.correo)], ["WhatsApp", esc(d.telefono || "—")], ["Interés", esc(d.interes)], ["Mensaje", esc(d.mensaje || "—")]]) +
    (d.telefono ? boton("Escribir por WhatsApp", wa(d.telefono), true) : ""));
}
function correoContacto(d) {
  return marco(titular(`Gracias, ${esc(String(d.nombre).split(" ")[0])}.`, "Despegue Labs") +
    parrafo(`Recibimos tu solicitud sobre <b style="color:${C.tinta}">${esc(d.interes)}</b>. Una persona de nuestro equipo te escribirá en menos de 24 horas hábiles.`) +
    boton("Mientras tanto, recorre la demo", "https://despegue.io/inmobiliaria/app/") ,
    "Despegue Labs · Calle de Manuel Tovar, 42 · Madrid, España");
}
