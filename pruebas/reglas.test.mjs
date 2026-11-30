// Pruebas de aislamiento multiinquilino. Se ejecutan contra los emuladores de Firestore y Storage:
//   npx firebase emulators:exec --only firestore,storage --project demo-despegue "node pruebas/reglas.test.mjs"
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, writeBatch, collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

const env = await initializeTestEnvironment({
  projectId: 'demo-despegue',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
});
let ok = 0;
const caso = async (nombre, fn) => { try { await fn(); ok++; console.log('  ✓', nombre); } catch (e) { console.error('  ✗', nombre, '\n', e); process.exitCode = 1; } };

// Alta de una inmobiliaria tal como la hace la app: un solo lote atómico.
async function alta(db, uid, tid, nombre) {
  const b = writeBatch(db);
  b.set(doc(db, 'inmobiliarias', tid), { nombre, propietario: uid, plan: 'prueba', creada: 1, reparto: 50, tipo: 'agencia' });
  b.set(doc(db, 'inmobiliarias', tid, 'miembros', uid), { rol: 'admin', nombre, email: uid + '@x.es', desde: 1 });
  b.set(doc(db, 'usuarios', uid), { tid, nombre, email: uid + '@x.es', creado: 1, meta: 6000 });
  await b.commit();
}
const A = env.authenticatedContext('ana').firestore();
const B = env.authenticatedContext('beto').firestore();
const anon = env.unauthenticatedContext().firestore();

console.log('Firestore');
await caso('Ana da de alta su inmobiliaria', () => assertSucceeds(alta(A, 'ana', 'tA', 'Inmo Ana')));
await caso('Beto da de alta la suya', () => assertSucceeds(alta(B, 'beto', 'tB', 'Inmo Beto')));
await caso('Nadie puede crear una inmobiliaria con plan de pago', () => {
  const b = writeBatch(B);
  b.set(doc(B, 'inmobiliarias', 'tX'), { nombre: 'Trampa', propietario: 'beto', plan: 'agencia', creada: 1, reparto: 50 });
  b.set(doc(B, 'inmobiliarias', 'tX', 'miembros', 'beto'), { rol: 'admin', nombre: 'b', email: 'b', desde: 1 });
  return assertFails(b.commit());
});
await caso('Ana cambia su meta', () => assertSucceeds(updateDoc(doc(A, 'usuarios', 'ana'), { meta: 9000 })));
await caso('Ana NO se cambia de inmobiliaria', () => assertFails(updateDoc(doc(A, 'usuarios', 'ana'), { tid: 'tB' })));
await caso('Nadie puede subirse el plan después', () => assertFails(updateDoc(doc(A, 'inmobiliarias', 'tA'), { plan: 'agencia' })));
await caso('Nadie se cuela como miembro de otra inmobiliaria', () => assertFails(setDoc(doc(B, 'inmobiliarias', 'tA', 'miembros', 'beto'), { rol: 'admin', nombre: 'b', email: 'b', desde: 1 })));
await caso('Ana crea un inmueble', () => assertSucceeds(setDoc(doc(A, 'inmobiliarias', 'tA', 'inmuebles', 'i1'), { asesor: 'ana', titulo: 'Ático', precio: 485000 })));
await caso('Ana guarda los datos privados del propietario', () => assertSucceeds(setDoc(doc(A, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'privado', 'propietario'), { nombre: 'Luis', telefono: '600' })));
await caso('Beto NO lee la inmobiliaria de Ana', () => assertFails(getDoc(doc(B, 'inmobiliarias', 'tA'))));
await caso('Beto NO lee los inmuebles de Ana', () => assertFails(getDocs(collection(B, 'inmobiliarias', 'tA', 'inmuebles'))));
await caso('Beto NO lee los datos del propietario de Ana', () => assertFails(getDoc(doc(B, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'privado', 'propietario'))));
await caso('Beto NO escribe en la inmobiliaria de Ana', () => assertFails(setDoc(doc(B, 'inmobiliarias', 'tA', 'inmuebles', 'i2'), { asesor: 'beto' })));
await caso('Sin sesión no se lee nada', () => assertFails(getDoc(doc(anon, 'inmobiliarias', 'tA'))));
await caso('Ana no puede quitarse el inmueble cambiando el asesor', () => assertFails(updateDoc(doc(A, 'inmobiliarias', 'tA', 'inmuebles', 'i1'), { asesor: 'otro' })));

// Un asesor del equipo de Ana (lo añade el administrador desde el servidor).
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'inmobiliarias', 'tA', 'miembros', 'carla'), { rol: 'asesor', nombre: 'Carla', email: 'c', desde: 1 }));
const C = env.authenticatedContext('carla').firestore();
await caso('Carla (asesora de Ana) ve los inmuebles del equipo', () => assertSucceeds(getDoc(doc(C, 'inmobiliarias', 'tA', 'inmuebles', 'i1'))));
await caso('Carla NO ve el propietario de un inmueble que no captó', () => assertFails(getDoc(doc(C, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'privado', 'propietario'))));
await caso('Carla NO cambia la configuración de la agencia', () => assertFails(updateDoc(doc(C, 'inmobiliarias', 'tA'), { reparto: 90 })));
await caso('Ana (administradora) sí la cambia', () => assertSucceeds(updateDoc(doc(A, 'inmobiliarias', 'tA'), { reparto: 60 })));

console.log('Landing pública e interesados');
const lead = (db, slug, extra = {}) => addDoc(collection(db, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'interesados'), { nombre: 'Luis Pérez', telefono: '+58 412 0000000', mensaje: 'Quiero verlo', interes: 'visita', origen: 'Landing', estado: 'Nuevo', slug, creado: serverTimestamp(), consentimiento: true, ...extra });
await caso('Ana publica la landing de su inmueble', () => assertSucceeds((async () => { const b = writeBatch(A); b.set(doc(A, 'publico', 'atico-a1'), { tid: 'tA', iid: 'i1', asesor: 'ana', titulo: 'Ático', publicado: true }); b.set(doc(A, 'publico', 'atico-a1', 'fotos', '1'), { src: 'data:image/webp;base64,AA', orden: 1 }); await b.commit(); })()));
await caso('Beto NO publica landings en nombre de Ana', () => assertFails(setDoc(doc(B, 'publico', 'trampa'), { tid: 'tA', iid: 'i1', asesor: 'beto', publicado: true })));
await caso('Cualquiera ve una landing publicada', () => assertSucceeds(getDoc(doc(anon, 'publico', 'atico-a1'))));
await caso('Cualquiera ve sus fotos', () => assertSucceeds(getDocs(collection(anon, 'publico', 'atico-a1', 'fotos'))));
await caso('Un visitante sin sesión deja sus datos en la landing', () => assertSucceeds(lead(anon, 'atico-a1')));
await caso('Un visitante NO puede leer los interesados', () => assertFails(getDocs(collection(anon, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'interesados'))));
await caso('Sin consentimiento no se guarda', () => assertFails(lead(anon, 'atico-a1', { consentimiento: false })));
await caso('No se pueden colar campos extra', () => assertFails(lead(anon, 'atico-a1', { asesor: 'hacker' })));
await caso('No se puede escribir en un inmueble sin landing publicada', () => assertFails(lead(anon, 'no-existe')));
await caso('Al despublicar, la landing deja de aceptar interesados', async () => { await updateDoc(doc(A, 'publico', 'atico-a1'), { publicado: false }); await assertFails(lead(anon, 'atico-a1')); await assertFails(getDoc(doc(anon, 'publico', 'atico-a1'))); });

console.log('Agenda, invitaciones y estadísticas');
const visita = (db, asesor) => setDoc(doc(db, 'inmobiliarias', 'tA', 'visitas', 'v-' + asesor), { asesor, iid: 'i1', titulo: 'Ático', nombre: 'Luis', inicio: new Date(Date.now() + 864e5), estado: 'Agendada' });
await caso('Carla agenda su visita', () => assertSucceeds(visita(C, 'carla')));
await caso('Carla NO agenda visitas a nombre de Ana', () => assertFails(setDoc(doc(C, 'inmobiliarias', 'tA', 'visitas', 'falsa'), { asesor: 'ana', inicio: new Date(), estado: 'Agendada' })));
await caso('Ana (dirección) ve la agenda del equipo', () => assertSucceeds(getDocs(collection(A, 'inmobiliarias', 'tA', 'visitas'))));
await caso('Ana puede reasignar el estado de una visita de Carla', () => assertSucceeds(updateDoc(doc(A, 'inmobiliarias', 'tA', 'visitas', 'v-carla'), { estado: 'Confirmada' })));
await caso('Beto NO ve la agenda de otra inmobiliaria', () => assertFails(getDocs(collection(B, 'inmobiliarias', 'tA', 'visitas'))));
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'inmobiliarias', 'tA', 'invitaciones', 'abc'), { email: 'x@y.com' }));
await caso('Carla NO ve las invitaciones pendientes', () => assertFails(getDoc(doc(C, 'inmobiliarias', 'tA', 'invitaciones', 'abc'))));
await caso('Ana sí las ve', () => assertSucceeds(getDoc(doc(A, 'inmobiliarias', 'tA', 'invitaciones', 'abc'))));
await caso('Nadie se fabrica una invitación', () => assertFails(setDoc(doc(A, 'invitaciones', 'falsa'), { tid: 'tA', email: 'a@b.com' })));
await caso('Ana NO infla el contador de visitas de la landing', () => assertFails(setDoc(doc(A, 'inmobiliarias', 'tA', 'inmuebles', 'i1', 'stats', '2026-11-28'), { vistas: 9999 })));
await caso('Ana NO se marca un contrato como firmado sin firma', () => assertFails(updateDoc(doc(A, 'inmobiliarias', 'tA', 'inmuebles', 'i1'), { contrato: { estado: 'firmado' } })));
await caso('Nadie lee los enlaces de firma desde el cliente', () => assertFails(getDoc(doc(A, 'firmas', 'x'))));

console.log('Prospección');
await caso('Ana crea una propuesta comercial', () => assertSucceeds(setDoc(doc(A, 'propuestas', 'p1'), { tid: 'tA', nombre: 'María', codigo: '25-1', creada: new Date() })));
await caso('Carla (asesora) NO crea propuestas', () => assertFails(setDoc(doc(C, 'propuestas', 'p2'), { tid: 'tA', nombre: 'X', codigo: '', creada: new Date() })));
await caso('Cualquiera abre una propuesta por su enlace', () => assertSucceeds(getDoc(doc(anon, 'propuestas', 'p1'))));
await caso('Nadie lista todas las propuestas', () => assertFails(getDocs(collection(anon, 'propuestas'))));
await caso('Un asesor pide su captación gratis desde la propuesta', () => assertSucceeds(addDoc(collection(anon, 'inmobiliarias', 'tA', 'solicitudes'), { propuesta: 'p1', nombre: 'María', whatsapp: '+584141234567', email: '', mensaje: 'Hola', estado: 'Nueva', creado: serverTimestamp() })));
await caso('No se cuelan solicitudes en otra inmobiliaria', () => assertFails(addDoc(collection(anon, 'inmobiliarias', 'tB', 'solicitudes'), { propuesta: 'p1', nombre: 'María', whatsapp: '1', email: '', mensaje: '', estado: 'Nueva', creado: serverTimestamp() })));
await caso('Carla NO ve los prospectos de la dirección', () => assertFails(getDocs(collection(C, 'inmobiliarias', 'tA', 'prospectos'))));
await caso('Ana sí los ve', () => assertSucceeds(getDocs(collection(A, 'inmobiliarias', 'tA', 'prospectos'))));

console.log('Storage');
const sA = env.authenticatedContext('ana').storage();
const sB = env.authenticatedContext('beto').storage();
const foto = new Uint8Array([1, 2, 3]);
await caso('Ana sube una foto a su inmueble', () => assertSucceeds(uploadBytes(ref(sA, 'inmobiliarias/tA/inmuebles/i1/fotos/1.jpg'), foto, { contentType: 'image/jpeg' })));
await caso('Ana sube un video', () => assertSucceeds(uploadBytes(ref(sA, 'inmobiliarias/tA/inmuebles/i1/videos/1.mp4'), foto, { contentType: 'video/mp4' })));
await caso('Un ejecutable disfrazado no entra', () => assertFails(uploadBytes(ref(sA, 'inmobiliarias/tA/inmuebles/i1/fotos/x.exe'), foto, { contentType: 'application/octet-stream' })));
await caso('Beto NO descarga las fotos de Ana', () => assertFails(getBytes(ref(sB, 'inmobiliarias/tA/inmuebles/i1/fotos/1.jpg'))));
await caso('Beto NO sube archivos a la inmobiliaria de Ana', () => assertFails(uploadBytes(ref(sB, 'inmobiliarias/tA/inmuebles/i1/fotos/2.jpg'), foto, { contentType: 'image/jpeg' })));

await env.cleanup();
console.log(process.exitCode ? 'FALLAN PRUEBAS' : `✔ ${ok} pruebas de seguridad superadas`);
assert.ok(!process.exitCode);
