/* Video en el servidor con el Estudio Despegue (FFmpeg + sharp, código abierto): céntimos por pieza, cero tokens.
   - reel: reel de venta vertical con gancho, rótulos por ambiente, precio y cierre con el asesor.
   - procesarVideo: respuesta en video lista para redes (vertical, silencios recortados, sonido nivelado,
     pregunta visible, rótulo del asesor y cierre con llamada a la acción). */
import { HttpsError } from 'firebase-functions/v2/https';
import sharp from 'sharp';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { db, FieldValue, bucket, guardarArchivo, logger, BASE } from './comun.js';
import { quien } from './negocio.js';
import { W, H, capa, png, lienzo, montar, guionReel, correr } from './estudio.js';

export const FAQ = ['¿Por qué se vende?', '¿Cuánto paga de comunidad e IBI?', '¿Cuántos metros útiles tiene?', '¿Qué orientación y cuánta luz tiene?', '¿Cómo es vivir en el barrio?', '¿Qué hay cerca: metro, colegios, compras?', '¿Necesita reforma?', '¿Tiene garaje y trastero?', '¿Qué calefacción y aire tiene?', '¿Qué gastos tiene comprarlo?', '¿El precio es negociable?', '¿Cuándo estaría disponible?', '¿Se puede financiar?', '¿Qué es lo que más me gusta de él?', '¿Cómo agendo una visita?'];
const FOTO_OK = /^https:\/\/firebasestorage\.googleapis\.com\/|^data:image\//;

async function permiso(req) {
  const q = await quien(req);
  const iid = String(req.data?.iid || ''); const ref = db.doc(`inmobiliarias/${q.tid}/inmuebles/${iid}`); const x = (await ref.get()).data();
  if (!x) throw new HttpsError('not-found', 'Inmueble no encontrado.');
  if (x.asesor !== q.uid && q.rol !== 'admin') throw new HttpsError('permission-denied', 'Este inmueble lo lleva otro asesor.');
  return { q, iid, ref, x: { id: iid, ...x } };
}
export async function contexto(tid, x) {
  const [asesor, inmo, pub] = await Promise.all([db.doc(`usuarios/${x.asesor}`).get(), db.doc(`inmobiliarias/${tid}`).get(), x.landing?.slug ? db.doc(`publico/${x.landing.slug}`).get() : null]);
  const a = asesor.data() || {}, p = pub?.data() || {};
  return { asesor: a.nombre || x.asesorNombre || '', telefono: p.asesorTel || a.telefono || '', agencia: inmo.data()?.nombre || '', destacados: p.destacados || x.landing?.destacados || [],
    url: x.landing?.slug ? `${BASE.replace('https://', '')}/l/${x.landing.slug}` : '', codigo: p.codigo || '' };
}
const bajar = async s => s.startsWith('data:') ? Buffer.from(s.split(',')[1], 'base64') : Buffer.from(await (await fetch(s)).arrayBuffer());

/* Reel de venta: se puede llamar desde el panel (onCall) o desde pruebas locales con datos ya resueltos. */
export async function crearReel({ x, fotos, ctx, dir }) {
  const guion = guionReel(x, fotos, ctx), bufs = new Map(), escenas = [];
  for (let i = 0; i < guion.length; i++) {
    const g = guion[i], foto = join(dir, `f${i}.jpg`), texto = join(dir, `t${i}.png`);
    if (g.foto) { if (!bufs.has(g.foto.src)) bufs.set(g.foto.src, g.foto.buf || await bajar(g.foto.src)); await lienzo(bufs.get(g.foto.src), foto, { oscuro: g.tipo === 'precio' ? 0.45 : 0.62 }); }
    else await sharp({ create: { width: W, height: H, channels: 3, background: '#0E1838' } }).jpeg().toFile(foto);
    await png(capa[g.tipo](g.datos), texto);
    escenas.push({ foto, texto, dur: g.dur, mov: g.foto ? g.mov : 'fijo', textoDesde: g.tipo === 'gancho' ? 0.1 : 0.3, trans: g.tipo === 'cierre' ? 'fadeblack' : g.tipo === 'precio' ? 'fade' : i % 2 ? 'smoothleft' : 'fade' });
  }
  const sal = join(dir, 'reel.mp4');
  const dur = await montar(dir, escenas, sal);
  const portada = await sharp(await sharp(join(dir, 'f0.jpg')).composite([{ input: join(dir, 't0.png') }]).toBuffer()).resize(540, 960).jpeg({ quality: 82 }).toBuffer();
  return { sal, dur, portada };
}
export async function reel(req) {
  const { q, iid, ref, x } = await permiso(req);
  const fotos = (await ref.collection('fotos').orderBy('orden').limit(12).get()).docs.map(d => d.data()).filter(f => FOTO_OK.test(f.src || ''));
  if (fotos.length < 3) throw new HttpsError('failed-precondition', 'Sube al menos 3 fotos para crear el reel.');
  const vref = ref.collection('videos').doc();
  await vref.set({ titulo: 'Reel de venta', estado: 'procesando', auto: true, tipo: 'reel', autor: q.uid, creado: FieldValue.serverTimestamp() });
  const dir = await mkdtemp(join(tmpdir(), 'reel-'));
  try {
    const { sal, dur, portada } = await crearReel({ x, fotos, ctx: await contexto(q.tid, x), dir });
    const ruta = `inmobiliarias/${q.tid}/inmuebles/${iid}/videos/${vref.id}-reel.mp4`;
    const url = await guardarArchivo(ruta, await readFile(sal), 'video/mp4');
    const purl = await guardarArchivo(ruta.replace('.mp4', '.jpg'), portada, 'image/jpeg');
    await vref.update({ estado: 'listo', url, ruta, portada: purl, duracion: Math.round(dur), listo: FieldValue.serverTimestamp() });
    await ref.update({ videosListos: FieldValue.increment(1) }).catch(() => {});
    return { url, duracion: Math.round(dur) };
  } catch (e) {
    logger.error('reel', e); await vref.update({ estado: 'error', error: String(e.message).slice(0, 300) });
    throw new HttpsError('internal', 'No se pudo crear el reel. Inténtalo de nuevo.');
  } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/* Análisis: duración, si tiene audio y dónde están los silencios del principio y del final. */
export async function analizar(ent) {
  let log = '', audio = true;
  try { log = await correr(['-i', ent, '-vn', '-af', 'silencedetect=noise=-38dB:d=0.5', '-f', 'null', '-'], { salida: true }); }
  catch (e) { log = e.message; audio = false; }
  const d = log.match(/Duration: (\d+):(\d+):([\d.]+)/); const dur = d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0;
  if (!/Stream #\d+:\d+.*Audio/.test(log)) audio = false;
  const ini = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => +m[1]), fin = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  let desde = 0, hasta = dur;
  if (audio && ini.length && ini[0] < 0.25 && fin[0] && fin[0] < dur - 1) desde = Math.max(0, fin[0] - 0.25);
  if (audio && ini.length > (desde ? 1 : 0) && ini.at(-1) > desde + 2 && (fin.length < ini.length || fin.at(-1) >= dur - 0.15)) hasta = Math.min(dur, ini.at(-1) + 0.35);
  return { dur, audio, desde, hasta: Math.min(hasta, desde + 120) };
}

/* Edición de una respuesta en video. Devuelve la ruta del archivo final. */
export async function editarRespuesta({ ent, dir, pregunta, ctx }) {
  const a = await analizar(ent), sal = join(dir, 'out.mp4');
  await png(capa.pregunta({ pregunta }), join(dir, 'banda.png'));
  await png(capa.rotulo({ asesor: ctx.asesor, agencia: ctx.agencia }), join(dir, 'rotulo.png'));
  await png(capa.cierre({ ...ctx }), join(dir, 'cierre.png'));
  const t = Math.max(1, a.hasta - a.desde).toFixed(2);
  const fil = [
    `[0:v]split[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:2,eq=brightness=-0.08[bg];[b]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,fps=30,format=yuv420p[base]`,
    `[1:v]format=rgba,fps=30[q1]`, `[2:v]format=rgba,fps=30,fade=t=in:st=0.6:d=0.4:alpha=1,fade=t=out:st=4.6:d=0.4:alpha=1[q2]`,
    `[base][q1]overlay=0:0:shortest=1[c1]`, `[c1][q2]overlay=0:0:shortest=1,format=yuv420p,setsar=1[v0]`,
    a.audio ? `[0:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.15[a0]` : `[4:a]anull[a0]`,
    `[3:v]fps=30,format=yuv420p,setsar=1,fade=t=in:st=0:d=0.35[v1]`, `[5:a]anull[a1]`,
    `[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`].join(';');
  await correr(['-ss', a.desde.toFixed(2), '-t', t, '-i', ent, '-loop', '1', '-t', t, '-i', join(dir, 'banda.png'), '-loop', '1', '-t', t, '-i', join(dir, 'rotulo.png'),
    '-loop', '1', '-t', '3', '-i', join(dir, 'cierre.png'), '-f', 'lavfi', '-t', t, '-i', 'anullsrc=r=48000:cl=stereo', '-f', 'lavfi', '-t', '3', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', fil, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', sal]);
  return { sal, a, dur: +t + 3 };
}
export async function procesarVideo(req) {
  const { q, iid, ref, x } = await permiso(req);
  const vref = ref.collection('videos').doc(String(req.data?.vid || '')); const v = (await vref.get()).data();
  if (!v?.ruta) throw new HttpsError('not-found', 'Video no encontrado.');
  if (!v.ruta.startsWith(`inmobiliarias/${q.tid}/inmuebles/${iid}/videos/`) || v.ruta.includes('..')) throw new HttpsError('permission-denied', 'Ese archivo no pertenece a este inmueble.');
  const f = bucket().file(v.ruta); const [meta] = await f.getMetadata();
  if (Number(meta.size) > 400 * 1024 * 1024) { await vref.update({ estado: 'edicion', nota: 'Muy pesado para el editor automático' }); return { ok: false }; }
  await vref.update({ estado: 'procesando' });
  const dir = await mkdtemp(join(tmpdir(), 'vid-'));
  try {
    const ent = join(dir, 'in'); await f.download({ destination: ent });
    const { sal, a, dur } = await editarRespuesta({ ent, dir, pregunta: v.faq != null ? FAQ[v.faq] : (v.titulo || x.titulo), ctx: await contexto(q.tid, x) });
    const ruta = v.ruta.replace(/(\.[^.\/]+)?$/, '') + '-editado.mp4';
    const url = await guardarArchivo(ruta, await readFile(sal), 'video/mp4');
    await vref.update({ estado: 'listo', url, rutaEditada: ruta, peso: (await stat(sal)).size, duracion: Math.round(dur), recorte: { desde: +a.desde.toFixed(1), hasta: +a.hasta.toFixed(1) }, listo: FieldValue.serverTimestamp() });
    await ref.update({ videosListos: FieldValue.increment(1) }).catch(() => {});
    return { ok: true, url };
  } catch (e) {
    logger.error('procesarVideo', e); await vref.update({ estado: 'edicion', nota: 'Pendiente de edición manual' });
    throw new HttpsError('internal', 'No se pudo editar el video automáticamente.');
  } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
