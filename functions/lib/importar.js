/* Importar un anuncio público (rentahouse.com.ve) para preparar la demo del propio asesor.
   Solo dominios cuya página pública lo permite. Flex (flexmls.com) no se lee: su robots.txt lo prohíbe.
   Las fotos se copian a Storage de la inmobiliaria que prospecta y solo se usan en una demo sin indexar. */
import { HttpsError } from 'firebase-functions/v2/https';
import sharp from 'sharp';
import { quien } from './negocio.js';
import { guardarArchivo, logger, token } from './comun.js';

const PERMITIDOS = /^https:\/\/(www\.)?rentahouse\.com\.ve\/[\w\-./%]+\.html$/i;
const txt = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d|tr|td|span|dt|dd)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n');
const meta = (h, p) => (h.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']*)["']`, 'i')) || h.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${p}["']`, 'i')) || [])[1] || '';
const num = s => Number(String(s || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')) || null;

export function leerHTML(h) {
  const t = txt(h), linea = re => (t.match(re) || [])[1]?.trim() || '';
  const titulo = (meta(h, 'og:title') || linea(/<h1[^>]*>([^<]+)/i) || '').replace(/\s*[|\-–]\s*Rent.*$/i, '').trim();
  const precio = num(linea(/(?:USD|US\$|\$)\s*([\d.,]{4,})/i));
  const m2 = num(linea(/[ÁA]rea\s+(?:privada|de\s+construcci[oó]n|construida|total)[^\d]{0,20}([\d.,]+)\s*m/i) || linea(/([\d.,]+)\s*m(?:²|2|ts)/i));
  const hab = num(linea(/(\d+)\s*(?:dormitorios|habitaciones|hab\.)/i) || linea(/(?:dormitorios|habitaciones)\D{0,8}(\d+)/i));
  const banos = num(linea(/(\d+)\s*ba[ñn]os/i) || linea(/ba[ñn]os\D{0,15}(\d+)/i));
  const codigo = linea(/\b(?:RAH\s*VE\s*)?(\d{2}-\d{3,6})\b/);
  const asesor = linea(/Tu consulta llegar[áa] a\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})/) || linea(/M[áa]s propiedades de\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})/) || linea(/([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})\s+forma parte de la oficina/)
    || linea(/(?:Asesor(?:a)?|Agente)[\s:]*\n?\s*([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})/);
  const oficina = linea(/(?:la oficina|forma parte de la oficina)\s+((?:FC\s+)?RAH\s+[A-ZÁÉÍÓÚÑa-záéíóúñ ]{3,40}?)(?:[.,\n]|\s+a cargo)/) || linea(/((?:FC\s+)?RAH\s+[A-ZÁÉÍÓÚÑa-záéíóúñ ]{3,40})/) || linea(/(Rent[- ]?A[- ]?House[^\n]{0,40})/i);
  const zona = (titulo.match(/\ben\s+(?:Venta|Alquiler)\s+en\s+(.+)$/i) || [])[1] || '';
  const operacion = /alquiler/i.test(titulo) ? 'alquiler' : 'venta';
  const email = (t.match(/[A-Z0-9._%+-]+@(?!rentahouse\.com\.ve)[A-Z0-9.-]+\.[A-Z]{2,}/i) || [''])[0];
  const descripcion = (meta(h, 'og:description') || meta(h, 'description')).slice(0, 600);
  // Fotos: identificadores del CDN de Spark/Flex que aparezcan en el HTML (galería, scripts o metadatos).
  const ids = [...new Set([...h.matchAll(/sparkplatform\.com\/[a-z]+\/\d+x\d+\/(?:true|false)\/(\d{20,30}-[a-z])\.(?:jpg|jpeg|png|webp)/gi)].map(m => m[1]))];
  const otras = [...new Set([...h.matchAll(/https:\/\/[\w.-]*(?:sparkplatform|flexmls|rentahouse)[\w.\/-]*\.(?:jpg|jpeg|png|webp)/gi)].map(m => m[0]))].filter(u => !/logo|icon|avatar|banner/i.test(u));
  const fotos = ids.length ? ids.map(id => `https://cdn.resize.sparkplatform.com/ven/1280x960/true/${id}.jpg`) : otras;
  const video = (h.match(/youtube\.com\/embed\/([\w-]{6,})/) || [])[1] || '';
  return { titulo, zona, precio, moneda: 'USD', operacion, m2, hab, banos, codigo, asesor, oficina, email, descripcion, fotos: fotos.slice(0, 30), video };
}

export async function importarAnuncio(req) {
  const q = await quien(req, { admin: true });
  const url = String(req.data?.url || '').trim();
  if (!PERMITIDOS.test(url)) throw new HttpsError('invalid-argument', 'Por ahora importamos anuncios de rentahouse.com.ve. Los de Flex no se pueden leer automáticamente.');
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; DespegueDemo/1.0; +https://despegue.io)', 'accept-language': 'es' } });
  if (!r.ok) throw new HttpsError('not-found', `La página respondió ${r.status}.`);
  const datos = leerHTML(await r.text());
  if (!datos.fotos.length) throw new HttpsError('failed-precondition', 'No encontramos fotos en el anuncio. Súbelas a mano.');
  const lote = token(8), subidas = [];
  for (const [i, f] of datos.fotos.slice(0, 12).entries()) {
    try {
      const b = Buffer.from(await (await fetch(f)).arrayBuffer());
      const webp = await sharp(b).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const meta2 = await sharp(webp).metadata();
      subidas.push({ src: await guardarArchivo(`inmobiliarias/${q.tid}/importados/${lote}/${String(i).padStart(2, '0')}.webp`, webp, 'image/webp'), ancho: meta2.width, alto: meta2.height });
    } catch (e) { logger.warn('foto no importada', f, e.message); }
  }
  return { ...datos, fotos: subidas, origen: url, encontradas: datos.fotos.length };
}
