/* Estudio de video Despegue: piezas listas para Reels, TikTok y Shorts sin editor humano.
   - Reel de venta: gancho con precio en 3 s, un ambiente detrás de otro con rótulos de marca, ficha y cierre con el asesor.
   - Respuesta en video (las 15 preguntas): vertical 9:16, silencios del inicio y del final recortados, sonido nivelado,
     la pregunta siempre visible, rótulo del asesor y cierre con llamada a la acción.
   Todo con FFmpeg + sharp (código abierto) en el propio servidor: céntimos por pieza, cero tokens. */
import sharp from 'sharp';
import ffmpeg from 'ffmpeg-static';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Tipografías de marca (OFL) para el texto de los videos.
const FUENTES = fileURLToPath(new URL('../fuentes', import.meta.url));
const CONF = '/tmp/despegue-fonts.conf';
await mkdir('/tmp/despegue-fc', { recursive: true }).catch(() => {});
await writeFile(CONF, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${FUENTES}</dir><cachedir>/tmp/despegue-fc</cachedir></fontconfig>`);
process.env.FONTCONFIG_FILE = CONF;

export const W = 1080, H = 1920, FPS = 25;
const MARINO = '#0E1838', CHAMPAN = '#E3C58F', LATON = '#C9A45C';
const x = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export function correr(args, { salida = false } = {}) {
  return new Promise((ok, mal) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-y', ...(salida ? [] : ['-loglevel', 'error']), ...args]); let err = '';
    p.stderr.on('data', d => { err += d; if (err.length > 200000) err = err.slice(-200000); });
    p.on('close', c => c === 0 ? ok(err) : mal(new Error('ffmpeg ' + c + ': ' + err.slice(-3000))));
  });
}

/* Partir texto en líneas por ancho aproximado (las fuentes de marca rondan 0,5 em por carácter). */
export function lineas(t, maxCar) {
  const txt = String(t).trim(); if (!txt) return [];
  const n = Math.ceil(txt.length / maxCar), objetivo = Math.max(6, Math.ceil(txt.length / n) + 2);   // líneas equilibradas, sin palabras huérfanas
  const out = []; let l = '';
  for (const w of txt.split(/\s+/)) { const p = l ? l + ' ' + w : w; if (p.length > objetivo && l) { out.push(l); l = w; } else l = p; }
  if (l) out.push(l);
  if (out.length > 1 && out.at(-1).length < 5) { const u = out.pop(); out[out.length - 1] += ' ' + u; }
  return out;
}
const svg = cuerpo => Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs>
  <linearGradient id="arriba" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b1a" stop-opacity=".78"/><stop offset="1" stop-color="#070b1a" stop-opacity="0"/></linearGradient>
  <linearGradient id="abajo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b1a" stop-opacity="0"/><stop offset=".35" stop-color="#070b1a" stop-opacity=".55"/><stop offset="1" stop-color="#070b1a" stop-opacity=".9"/></linearGradient>
  <filter id="sombra" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="9" flood-color="#000" flood-opacity=".6"/></filter></defs>${cuerpo}</svg>`);
const textoSerif = (ls, y0, tam, color = '#fff', interl = 1.05) => ls.map((l, i) => `<text filter="url(#sombra)" x="${W / 2}" y="${y0 + i * tam * interl}" font-family="Instrument Serif" font-size="${tam}" fill="${color}" text-anchor="middle">${x(l)}</text>`).join('');
const textoSans = (l, y, tam, color = '#fff', peso = 600, sep = 0) => `<text filter="url(#sombra)" x="${W / 2}" y="${y}" font-family="Geist" font-weight="${peso}" font-size="${tam}" fill="${color}" text-anchor="middle" letter-spacing="${sep}">${x(l)}</text>`;
const chip = (t, cx, y) => { const w = t.length * 25 + 60; return `<rect x="${cx - w / 2}" y="${y - 52}" width="${w}" height="74" rx="37" fill="#FFFDF8" fill-opacity=".94"/><text x="${cx}" y="${y - 3}" font-family="Geist" font-weight="600" font-size="38" fill="${MARINO}" text-anchor="middle">${x(t)}</text>`; };

/* Capas de texto (PNG transparente 1080×1920). Zona segura: ni arriba (220 px) ni abajo (400 px) ni el borde derecho. */
export const capa = {
  gancho: ({ gancho, sub, cifras }) => {
    const ls = lineas(gancho, 16).slice(0, 4), tam = ls.length > 3 ? 108 : 124;
    const y0 = 600 - (ls.length - 1) * tam * 0.5;
    return svg(`<rect width="${W}" height="${H}" fill="url(#arriba)" opacity=".9"/><rect y="${H * 0.55}" width="${W}" height="${H * 0.45}" fill="url(#abajo)"/>
      ${textoSerif(ls, y0, tam)}${sub ? textoSans(sub.toUpperCase(), y0 + ls.length * tam * 1.05 + 30, 34, CHAMPAN, 600, 4) : ''}
      ${(cifras || []).slice(0, 3).map((c, i, a) => chip(c, W / 2 + (i - (a.length - 1) / 2) * 300, 1380)).join('')}`);
  },
  ambiente: ({ etiqueta, frase, n, total }) => {
    const ls = lineas(frase, 24).slice(0, 3);
    const alto = 150 + ls.length * 82;
    return svg(`<rect y="${H * 0.42}" width="${W}" height="${H * 0.58}" fill="url(#abajo)"/>
      <rect x="70" y="${1085}" width="${W - 140}" height="${alto}" rx="30" fill="${MARINO}" fill-opacity=".72"/>
      ${textoSans(etiqueta.toUpperCase(), 1150, 34, CHAMPAN, 600, 5)}${textoSerif(ls, 1250, 78)}
      ${textoSans(`${n} / ${total}`, 300, 28, '#ffffff', 500, 3)}`);
  },
  precio: ({ precio, operacion, extra }) => svg(`<rect width="${W}" height="${H}" fill="#070b1a" fill-opacity=".35"/>
      <rect x="90" y="660" width="${W - 180}" height="${extra?.length ? 520 : 400}" rx="36" fill="${MARINO}" fill-opacity=".8"/>
      ${textoSans((operacion === 'alquiler' ? 'Alquiler' : 'Precio').toUpperCase(), 760, 36, CHAMPAN, 600, 6)}
      ${textoSerif([precio], 900, precio.length > 12 ? 120 : 150)}
      ${(extra || []).slice(0, 2).map((e, i) => textoSans(e, 1020 + i * 64, 42, '#ffffff', 500)).join('')}`),
  cierre: ({ agencia, asesor, telefono, url, codigo }) => svg(`<rect width="${W}" height="${H}" fill="${MARINO}"/>
      <rect x="90" y="420" width="900" height="2" fill="${LATON}" fill-opacity=".6"/>
      ${textoSans((agencia || 'Despegue').toUpperCase(), 380, 34, CHAMPAN, 600, 6)}
      ${textoSerif(['Agenda tu', 'visita hoy'], 640, 150)}
      ${asesor ? textoSans(asesor, 1000, 52, '#ffffff', 600) : ''}${textoSans(telefono ? `WhatsApp ${telefono}` : 'Escríbeme por WhatsApp desde el enlace', 1080, telefono ? 44 : 34, CHAMPAN, 500)}
      ${url ? textoSans(url, 1220, Math.max(22, Math.min(34, Math.floor(1700 / url.length))), '#c9cfdf', 500) : ''}${codigo ? textoSans(`Ref. ${codigo}`, 1290, 30, '#8a90a2', 500, 2) : ''}`),
  pregunta: ({ pregunta }) => {
    const ls = lineas(pregunta, 22).slice(0, 3), alto = 90 + ls.length * 76;
    return svg(`<rect x="60" y="230" width="${W - 120}" height="${alto}" rx="28" fill="${MARINO}" fill-opacity=".9"/>
      ${textoSans('PREGUNTA FRECUENTE', 290, 26, CHAMPAN, 600, 5)}${textoSerif(ls, 370, 70)}`);
  },
  rotulo: ({ asesor, agencia }) => svg(asesor ? `<rect x="60" y="1330" width="${Math.min(W - 120, 140 + Math.max(asesor.length, (agencia || '').length * 0.7) * 26)}" height="124" rx="22" fill="#FFFDF8" fill-opacity=".95"/>
      <rect x="60" y="1330" width="10" height="124" rx="5" fill="${LATON}"/>
      <text x="100" y="1386" font-family="Geist" font-weight="600" font-size="42" fill="${MARINO}">${x(asesor)}</text>
      <text x="100" y="1430" font-family="Geist" font-weight="500" font-size="28" fill="#55607a">${x(agencia || '')}</text>` : '')
};
export const png = async (buf, ruta) => sharp(buf).png().toFile(ruta);

/* Foto → lienzo vertical: fondo desenfocado + foto nítida centrada (sin deformar ni recortar lo importante). */
export async function lienzo(buf, ruta, { oscuro = 0.62 } = {}) {
  const fondo = await sharp(buf).rotate().resize(W, H, { fit: 'cover' }).blur(30).modulate({ brightness: oscuro }).toBuffer();
  const frente = await sharp(buf).rotate().resize(W, Math.round(H * 0.6), { fit: 'cover', position: 'attention' }).toBuffer();
  await sharp(fondo).composite([{ input: frente, gravity: 'center' }]).jpeg({ quality: 90 }).toFile(ruta);
}

/* Montaje: cada escena es foto (con zoom lento) + capa de texto que entra con fundido; entre escenas, fundido cruzado. */
export async function montar(dir, escenas, salida) {
  const ent = [], F = 0.45; let fil = '';
  escenas.forEach((e, i) => {
    const d = Math.round(e.dur * FPS);
    ent.push('-i', e.foto, '-loop', '1', '-t', String(e.dur), '-i', e.texto);
    const zoom = e.mov === 'alejar' ? `z='if(eq(on,0),1.14,max(zoom-0.0012,1.0))'` : `z='min(zoom+0.0010,1.12)'`;
    const px = e.mov === 'izq' ? `x='(iw-iw/zoom)*(1-on/${d})'` : e.mov === 'der' ? `x='(iw-iw/zoom)*on/${d}'` : `x='iw/2-(iw/zoom/2)'`;
    fil += `[${i * 2}:v]scale=${W * 2}:${H * 2},zoompan=${zoom}:${px}:y='ih/2-(ih/zoom/2)':d=${d}:s=${W}x${H}:fps=${FPS},setsar=1[f${i}];`;
    fil += `[${i * 2 + 1}:v]format=rgba,fps=${FPS},fade=t=in:st=${e.textoDesde ?? 0.25}:d=0.45:alpha=1[t${i}];[f${i}][t${i}]overlay=0:0:shortest=1,format=yuv420p[v${i}];`;
  });
  let prev = 'v0', off = 0;
  for (let i = 1; i < escenas.length; i++) { off += escenas[i - 1].dur - F; const o = i === escenas.length - 1 ? 'vout' : `x${i}`; fil += `[${prev}][v${i}]xfade=transition=${escenas[i].trans || 'fade'}:duration=${F}:offset=${off.toFixed(2)}[${o}];`; prev = o; }
  if (escenas.length === 1) fil += '[v0]null[vout];';
  await correr([...ent, '-filter_complex', fil.replace(/;$/, ''), '-map', '[vout]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(FPS), salida]);
  return escenas.reduce((a, e) => a + e.dur, 0) - F * (escenas.length - 1);
}

/* ---------- Guion del reel de venta (reglas, sin IA de pago) ---------- */
const AMB = {
  fachada: ['La llegada', 'Así te recibe cada día', 'der'], sala: ['La sala', 'Luz natural y espacio para reunir a los tuyos', 'izq'],
  comedor: ['El comedor', 'Sobremesas largas sin prisa', 'der'], cocina: ['La cocina', 'Pensada para cocinar con calma', 'acercar'],
  habitacion: ['Habitación', 'Calma al final del día', 'izq'], bano: ['Baño', 'Acabados limpios y luminosos', 'acercar'],
  terraza: ['La terraza', 'Tu lugar favorito al atardecer', 'der'], vista: ['La vista', 'Lo que verás cada mañana', 'izq'],
  piscina: ['La piscina', 'Fines de semana sin salir de casa', 'alejar'], jardin: ['El jardín', 'Verde y aire libre a tu alcance', 'alejar'],
  otro: ['Detalle', 'Cada espacio, pensado', 'acercar']
};
const ORDEN = ['fachada', 'vista', 'sala', 'comedor', 'cocina', 'habitacion', 'bano', 'terraza', 'piscina', 'jardin', 'otro'];
export function guionReel(x, fotos, { destacados = [], asesor, telefono, agencia, url, codigo }) {
  const num = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n || 0));
  const precio = (x.moneda === 'USD' ? `$${num(x.precio)}` : `${num(x.precio)} €`);
  const zona = String(x.zona || '').split(',')[0].trim();
  const tipo = (/apartamento|piso|ático|atico|casa|chalet|estudio|local|oficina|terreno|quinta|townhouse|penthouse/i.exec(x.titulo || '')?.[0] || 'inmueble').toLowerCase();
  const gancho = x.operacion === 'alquiler' ? `${precio} al mes por este ${tipo} en ${zona}` : `¿${precio} por este ${tipo} en ${zona}?`;
  const cifras = [x.m2 && `${num(x.m2)} m²`, x.hab && `${x.hab} hab.`, x.banos && `${x.banos} ${x.banos == 1 ? 'baño' : 'baños'}`].filter(Boolean);
  const orden = fotos.map((f, k) => ({ ...f, amb: AMB[f.ambiente] ? f.ambiente : (k === 0 ? 'sala' : 'otro'), k }))
    .sort((a, b) => (ORDEN.indexOf(a.amb) - ORDEN.indexOf(b.amb)) || a.k - b.k).slice(0, 8);
  const dest = [...destacados]; const cuenta = {};
  const escenas = [{ tipo: 'gancho', foto: orden[0], dur: 3.2, datos: { gancho, sub: `${x.operacion === 'alquiler' ? 'En alquiler' : 'En venta'} · ${zona}`, cifras }, mov: 'acercar' }];
  orden.slice(1).forEach((f, i, a) => { cuenta[f.amb] = (cuenta[f.amb] || 0) + 1;
    const [et, frase, mov] = AMB[f.amb]; const etq = f.amb === 'habitacion' ? (cuenta[f.amb] === 1 ? 'Habitación principal' : `Habitación ${cuenta[f.amb]}`) : f.amb === 'bano' && cuenta[f.amb] > 1 ? `Baño ${cuenta[f.amb]}` : et;
    escenas.push({ tipo: 'ambiente', foto: f, dur: 2.5, mov, datos: { etiqueta: etq, frase: dest.length && (i % 2 === 0 || i >= a.length - dest.length) ? dest.shift() : frase, n: i + 2, total: a.length + 1 } }); });
  escenas.push({ tipo: 'precio', foto: orden[0], dur: 2.6, mov: 'alejar', datos: { precio: precio + (x.operacion === 'alquiler' ? ' / mes' : ''), operacion: x.operacion, extra: [cifras.join(' · '), x.exclusiva ? 'Exclusiva' : null].filter(Boolean) } });
  escenas.push({ tipo: 'cierre', foto: null, dur: 3.2, datos: { agencia, asesor, telefono, url, codigo } });
  return escenas;
}
