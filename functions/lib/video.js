/* Video con FFmpeg (código abierto, en el propio servidor): coste por inmueble de céntimos.
   - reel: video vertical 9:16 con las fotos del inmueble, movimiento suave y fundidos.
   - procesar: deja cualquier video subido en vertical 9:16, con volumen normalizado y comprimido para redes. */
import { HttpsError } from 'firebase-functions/v2/https';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { db, FieldValue, bucket, guardarArchivo, logger } from './comun.js';
import { quien } from './negocio.js';

function correr(args) {
  return new Promise((ok, mal) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = '';
    p.stderr.on('data', d => { err += d; if (err.length > 4000) err = err.slice(-4000); });
    p.on('close', c => c === 0 ? ok() : mal(new Error('ffmpeg ' + c + ': ' + err)));
  });
}
async function permiso(req) {
  const q = await quien(req);
  const iid = String(req.data?.iid || ''); const ref = db.doc(`inmobiliarias/${q.tid}/inmuebles/${iid}`); const x = (await ref.get()).data();
  if (!x) throw new HttpsError('not-found', 'Inmueble no encontrado.');
  if (x.asesor !== q.uid && q.rol !== 'admin') throw new HttpsError('permission-denied', 'Este inmueble lo lleva otro asesor.');
  return { q, iid, ref, x };
}

export async function reel(req) {
  const { q, iid, ref, x } = await permiso(req);
  const fotos = (await ref.collection('fotos').orderBy('orden').limit(10).get()).docs.map(d => d.data().src).filter(s => /^https:\/\/firebasestorage\.googleapis\.com\/|^data:image\//.test(s || ''));
  if (fotos.length < 3) throw new HttpsError('failed-precondition', 'Sube al menos 3 fotos para crear el reel.');
  const vref = ref.collection('videos').doc();
  await vref.set({ titulo: 'Reel automático con las fotos', estado: 'procesando', auto: true, autor: q.uid, creado: FieldValue.serverTimestamp() });
  const dir = await mkdtemp(join(tmpdir(), 'reel-'));
  try {
    const W = 1080, H = 1920, D = 2.6, F = 0.5, fps = 25;
    for (let i = 0; i < fotos.length; i++) {
      const s = fotos[i]; const buf = s.startsWith('data:') ? Buffer.from(s.split(',')[1], 'base64') : Buffer.from(await (await fetch(s)).arrayBuffer());
      const fondo = await sharp(buf).rotate().resize(W, H, { fit: 'cover' }).blur(28).modulate({ brightness: 0.7 }).toBuffer();
      const frente = await sharp(buf).rotate().resize(W, Math.round(H * 0.62), { fit: 'cover', position: 'attention' }).toBuffer();
      await sharp(fondo).composite([{ input: frente, gravity: 'center' }]).jpeg({ quality: 88 }).toFile(join(dir, `f${i}.jpg`));
    }
    const n = fotos.length, cuadros = Math.round(D * fps);
    const ent = []; for (let i = 0; i < n; i++) ent.push('-i', join(dir, `f${i}.jpg`));
    let fil = ''; for (let i = 0; i < n; i++) fil += `[${i}:v]scale=${W * 2}:${H * 2},zoompan=z='min(zoom+0.0011,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${cuadros}:s=${W}x${H}:fps=${fps},setsar=1,format=yuv420p[v${i}];`;
    let prev = 'v0'; for (let i = 1; i < n; i++) { const o = i === n - 1 ? 'vout' : `x${i}`; fil += `[${prev}][v${i}]xfade=transition=fade:duration=${F}:offset=${(i * (D - F)).toFixed(2)}[${o}];`; prev = o; }
    if (n === 1) fil += '[v0]null[vout];';
    const sal = join(dir, 'reel.mp4');
    await correr([...ent, '-filter_complex', fil.replace(/;$/, ''), '-map', '[vout]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(fps), sal]);
    const ruta = `inmobiliarias/${q.tid}/inmuebles/${iid}/videos/${vref.id}-reel.mp4`;
    const url = await guardarArchivo(ruta, await readFile(sal), 'video/mp4');
    const dur = Math.round(n * (D - F) + F);
    await vref.update({ estado: 'listo', url, ruta, duracion: dur, listo: FieldValue.serverTimestamp() });
    await ref.update({ videosListos: FieldValue.increment(1) }).catch(() => {});
    return { url, duracion: dur };
  } catch (e) {
    logger.error('reel', e); await vref.update({ estado: 'error', error: String(e.message).slice(0, 300) });
    throw new HttpsError('internal', 'No se pudo crear el reel. Inténtalo de nuevo.');
  } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

export async function procesarVideo(req) {
  const { q, iid, ref } = await permiso(req);
  const vref = ref.collection('videos').doc(String(req.data?.vid || '')); const v = (await vref.get()).data();
  if (!v?.ruta) throw new HttpsError('not-found', 'Video no encontrado.');
  if (!v.ruta.startsWith(`inmobiliarias/${q.tid}/inmuebles/${iid}/videos/`) || v.ruta.includes('..')) throw new HttpsError('permission-denied', 'Ese archivo no pertenece a este inmueble.');
  const f = bucket().file(v.ruta); const [meta] = await f.getMetadata();
  if (Number(meta.size) > 400 * 1024 * 1024) { await vref.update({ estado: 'edicion', nota: 'Muy pesado para el editor automático' }); return { ok: false }; }
  await vref.update({ estado: 'procesando' });
  const dir = await mkdtemp(join(tmpdir(), 'vid-'));
  try {
    const ent = join(dir, 'in'), sal = join(dir, 'out.mp4');
    await f.download({ destination: ent });
    const vf = "split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.08[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p";
    try { await correr(['-i', ent, '-t', '120', '-vf', vf, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-r', '30', sal]); }
    catch (e) { await correr(['-i', ent, '-t', '120', '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', '-r', '30', sal]); }
    const ruta = v.ruta.replace(/(\.[^.\/]+)?$/, '') + '-editado.mp4';
    const url = await guardarArchivo(ruta, await readFile(sal), 'video/mp4');
    await vref.update({ estado: 'listo', url, rutaEditada: ruta, peso: (await stat(sal)).size, listo: FieldValue.serverTimestamp() });
    await ref.update({ videosListos: FieldValue.increment(1) }).catch(() => {});
    return { ok: true, url };
  } catch (e) {
    logger.error('procesarVideo', e); await vref.update({ estado: 'edicion', nota: 'Pendiente de edición manual' });
    throw new HttpsError('internal', 'No se pudo editar el video automáticamente.');
  } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
