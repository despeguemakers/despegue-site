/* Piezas comunes del servidor: base de datos, almacenamiento, secretos, correo (Brevo) y páginas públicas. */
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { GoogleAuth } from 'google-auth-library';
import { randomBytes, randomUUID } from 'node:crypto';
import { logger } from 'firebase-functions/v2';

if (!getApps().length) initializeApp();
export const db = getFirestore();
export { FieldValue, Timestamp, logger };
export const PROYECTO = process.env.GCLOUD_PROJECT || 'despegue-labs';
export const BASE = 'https://inmobiliaria.despegue.io';
export const bucket = () => getStorage().bucket();
export const token = (n = 18) => randomBytes(n).toString('base64url');

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n || 0));
export const dinero = (n, m) => m === 'USD' ? `$${num(n)} USD` : `${num(n)} €`;
export const fecha = (d, tz = 'Europe/Madrid') => new Date(d).toLocaleString('es-ES', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/* Secretos en Secret Manager (los crea el titular; nunca viajan por el código ni por el chat). */
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
export const clienteGoogle = () => auth.getClient();
const cacheSec = new Map();
export async function secreto(nombre) {
  const c = cacheSec.get(nombre); if (c && Date.now() - c.t < 300000) return c.v;
  let v = null;
  try {
    const cl = await auth.getClient();
    const r = await cl.request({ url: `https://secretmanager.googleapis.com/v1/projects/${PROYECTO}/secrets/${nombre}/versions/latest:access`, validateStatus: () => true });
    if (r.status === 200) v = Buffer.from(r.data.payload.data, 'base64').toString('utf8').trim();
  } catch (e) { logger.warn('secreto', nombre, e.message); }
  cacheSec.set(nombre, { v, t: Date.now() });
  return v;
}

/* Subida con enlace de descarga estable (mismo formato que getDownloadURL del cliente). */
export async function guardarArchivo(ruta, buffer, tipo) {
  const t = randomUUID();
  const f = bucket().file(ruta);
  await f.save(buffer, { resumable: false, contentType: tipo, metadata: { cacheControl: 'private, max-age=31536000', metadata: { firebaseStorageDownloadTokens: t } } });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket().name}/o/${encodeURIComponent(ruta)}?alt=media&token=${t}`;
}

/* Correo transaccional con Brevo (300 al día gratis). Sin clave configurada no falla: devuelve false. */
export async function correo({ para, nombre, asunto, html, responderA, adjuntos }) {
  if (!para || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) return false;
  const clave = await secreto('BREVO_KEY');
  if (!clave) { logger.info('correo pendiente: falta BREVO_KEY', asunto); return false; }
  const remitente = (await secreto('BREVO_REMITENTE')) || 'avisos@mail.despegue.io';
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': clave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Despegue Inmobiliario', email: remitente }, to: [{ email: para, name: nombre || undefined }], subject: asunto,
      htmlContent: marcoCorreo(asunto, html), replyTo: responderA ? { email: responderA } : undefined, attachment: adjuntos?.length ? adjuntos : undefined })
  });
  if (!r.ok) { logger.error('brevo', r.status, await r.text()); return false; }
  return true;
}
function marcoCorreo(titulo, cuerpo) {
  return `<div style="background:#F6F1E7;padding:28px 12px;font-family:Helvetica,Arial,sans-serif;color:#0E1838"><div style="max-width:560px;margin:auto;background:#FFFDF8;border-radius:16px;padding:28px">
  <div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#9A7B3C">Despegue Inmobiliario</div>
  <h1 style="font-family:Georgia,serif;font-weight:400;font-size:28px;line-height:1.15;margin:10px 0 16px">${esc(titulo)}</h1>
  <div style="font-size:15px;line-height:1.55">${cuerpo}</div></div>
  <p style="text-align:center;font-size:11px;color:#8a90a2;margin-top:16px">Recibes este correo por una gestión inmobiliaria en curso.</p></div>`;
}
export const boton = (url, txt) => `<p style="margin:22px 0"><a href="${esc(url)}" style="background:#0E1838;color:#fff;text-decoration:none;padding:13px 20px;border-radius:999px;display:inline-block">${esc(txt)}</a></p>`;

/* Páginas públicas del servidor (oferta, firma, informe) con el diseño v4. */
export function pagina(titulo, cuerpo, { robots = 'noindex' } = {}) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="${robots}">
<title>${esc(titulo)}</title><style>@font-face{font-family:"Instrument Serif";src:url(/assets/fonts/instrument-serif.woff2) format("woff2");font-display:swap}@font-face{font-family:Geist;src:url(/assets/fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box}body{margin:0;background:#F6F1E7;color:#0E1838;font-family:Geist,system-ui,sans-serif;line-height:1.5}main{max-width:720px;margin:auto;padding:36px 18px 64px}
.e{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#9A7B3C}h1{font:400 clamp(34px,6vw,54px)/1.05 "Instrument Serif",Georgia,serif;margin:10px 0 8px}h2{font:400 26px/1.15 "Instrument Serif",Georgia,serif;margin:0 0 8px}
.t{background:#FFFDF8;border-radius:18px;padding:22px;margin:16px 0;box-shadow:0 1px 0 rgba(14,24,56,.06),0 12px 32px -20px rgba(14,24,56,.35)}.s{color:#55607a}
.k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}.k div{background:#F6F1E7;border-radius:14px;padding:14px}.k b{display:block;font:400 34px/1 "Instrument Serif",Georgia,serif}.k small{color:#55607a}
label{display:block;margin:12px 0 4px;font-size:13px;color:#55607a}input,textarea,select{width:100%;padding:12px;border:1px solid #e6dcc8;border-radius:12px;font:inherit;background:#fff}
button,.b{display:inline-block;border:0;border-radius:999px;padding:13px 20px;font:600 15px Geist,system-ui;cursor:pointer;text-decoration:none;margin:6px 6px 0 0}.p{background:#0E1838;color:#fff}.o{background:#C9A45C;color:#0E1838}.g{background:#efe7d6;color:#0E1838}
.doc{white-space:pre-wrap;font-size:14px;max-height:52vh;overflow:auto;border:1px solid #e6dcc8;border-radius:12px;padding:16px;background:#fff}canvas{width:100%;height:180px;border:1px dashed #C9A45C;border-radius:12px;background:#fff;touch-action:none}
.ok{background:#e4f1ea;color:#1f5e43;border-radius:12px;padding:14px}.mal{background:#f7e3dc;color:#8a3b22;border-radius:12px;padding:14px}footer{text-align:center;font-size:12px;color:#8a90a2;margin-top:30px}</style></head>
<body><main>${cuerpo}<footer>Despegue Inmobiliario</footer></main></body></html>`;
}
