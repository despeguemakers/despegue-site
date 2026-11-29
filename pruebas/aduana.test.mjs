// Pruebas de la lógica de rastreo de Despegue Aduana (sin red ni base de datos):
//   node pruebas/aduana.test.mjs
import assert from 'node:assert/strict';
process.env.GCLOUD_PROJECT ||= 'demo-despegue';
const A = await import('../functions/lib/aduana.js');
const { plantillaRequisitos } = await import('../functions/lib/aduana-datos.js');
let ok = 0; const caso = (n, f) => { f(); ok++; console.log('  ✓', n); };
const D = 864e5, ahora = Date.parse('2026-11-28T12:00:00Z');

caso('Dígito de control ISO 6346', () => {
  assert.equal(A.contenedorValido('MSKU 123456-5'), true);
  assert.equal(A.contenedorValido('DEMU1234560'), true);
  assert.equal(A.contenedorValido('DEMU1234567'), false);
  assert.equal(A.contenedorValido('ABC123'), false);
});
caso('Naviera por prefijo del BL, del contenedor o por formato', () => {
  assert.equal(A.detectarNaviera('MEDUAB123456', '').clave, 'msc');
  assert.equal(A.detectarNaviera('XYZ1', 'CMAU1234567').clave, 'cmacgm');
  assert.equal(A.detectarNaviera('HLCUBSC2411AB', '').clave, 'hapag');
  assert.equal(A.detectarNaviera('234567890', '').clave, 'maersk');
  assert.equal(A.detectarNaviera('ZZZ999999X', 'TGHU1234567').por, 'arrendadora');
});
const dcsa = [
  { eventType: 'EQUIPMENT', eventClassifierCode: 'ACT', equipmentEventTypeCode: 'LOAD', eventDateTime: new Date(ahora - 24 * D).toISOString(), equipmentReference: 'MSKU1234565', eventLocation: { UNLocationCode: 'CNSHA' }, transportCall: { vessel: { vesselIMONumber: '9778791', vesselName: 'MAERSK UNO' } } },
  { eventType: 'TRANSPORT', eventClassifierCode: 'ACT', transportEventTypeCode: 'DEPA', eventDateTime: new Date(ahora - 23 * D).toISOString(), transportCall: { location: { UNLocationCode: 'CNSHA' }, vessel: { vesselIMONumber: '9778791', vesselName: 'MAERSK UNO' } } },
  { eventType: 'TRANSPORT', eventClassifierCode: 'ACT', transportEventTypeCode: 'ARRI', eventDateTime: new Date(ahora - 5 * D).toISOString(), transportCall: { location: { UNLocationCode: 'PAMIT' } } },
  { eventType: 'TRANSPORT', eventClassifierCode: 'ACT', transportEventTypeCode: 'DEPA', eventDateTime: new Date(ahora - 2 * D).toISOString(), transportCall: { location: { UNLocationCode: 'PAMIT' }, vessel: { vesselIMONumber: '9456789', vesselName: 'FEEDER DOS' } } },
  { eventType: 'TRANSPORT', eventClassifierCode: 'EST', transportEventTypeCode: 'ARRI', eventDateTime: new Date(ahora + 2 * D).toISOString(), transportCall: { location: { UNLocationCode: 'VEPBL' } } },
];
caso('DCSA → modelo interno', () => {
  const ev = A.desdeDcsa({ events: dcsa }, 'maersk');
  assert.equal(ev.length, 5);
  assert.deepEqual(ev.map(e => e.tipo), ['carga', 'zarpe', 'llegada', 'zarpe', 'llegada']);
  assert.equal(ev[4].clase, 'estimado');
  assert.equal(ev[0].lugar.nombre, 'Shanghái');
});
caso('Estado, ETA, buque del tramo y posición estimada a mitad de tramo', () => {
  const d = A.derivar(A.desdeDcsa(dcsa, 'maersk'), [], ahora);
  assert.equal(d.estado, 'en_transito');
  assert.equal(d.pol.locode, 'CNSHA'); assert.equal(d.pod.locode, 'VEPBL');
  assert.equal(d.eta, ahora + 2 * D);
  assert.equal(d.buque.nombre, 'FEEDER DOS');
  const p = A.posicionEstimada(d.tramo, ahora);
  assert.ok(p.lng < -68 && p.lng > -80 && p.lat > 9 && p.lat < 13, JSON.stringify(p));
  assert.equal(p.fuente, 'estimada');
});
caso('La llegada real reemplaza a la estimada y deja el embarque en puerto', () => {
  const ev = A.desdeDcsa([...dcsa, { eventType: 'TRANSPORT', eventClassifierCode: 'ACT', transportEventTypeCode: 'ARRI', eventDateTime: new Date(ahora + 2.2 * D).toISOString(), transportCall: { location: { UNLocationCode: 'VEPBL' } } }], 'maersk');
  const d = A.derivar(ev, [], ahora + 3 * D);
  assert.equal(d.estado, 'en_puerto'); assert.equal(d.eta, null); assert.ok(d.ata);
  assert.equal(d.eventos.filter(e => e.lugar?.locode === 'VEPBL' && e.tipo === 'llegada').length, 1);
});
caso('Modo manual: hitos del agente bastan para estado y posición', () => {
  const m = [{ t: ahora - D, tipo: 'zarpe', clase: 'real', lugar: A.puerto('COCTG') }, { t: ahora + D, tipo: 'llegada', clase: 'estimado', lugar: A.puerto('VELAG') }];
  const d = A.derivar([], m, ahora);
  assert.equal(d.estado, 'en_transito'); assert.ok(A.posicionEstimada(d.tramo, ahora));
});
caso('Terminal49 → modelo interno', () => {
  const ev = A.desdeTerminal49([{ attributes: { event: 'container.transport.vessel_departed', timestamp: '2026-11-20T10:00:00Z', location_locode: 'PAMIT' }, relationships: { vessel: { data: { id: 'v1' } } } }],
    [{ type: 'vessel', id: 'v1', attributes: { name: 'FEEDER DOS', imo: '9456789' } }]);
  assert.equal(ev[0].tipo, 'zarpe'); assert.equal(ev[0].buque.imo, '9456789'); assert.equal(ev[0].lugar.nombre, 'Manzanillo, Panamá');
});
caso('Requisitos sugeridos por capítulo', () => {
  const g = plantillaRequisitos('1905.31');
  assert.equal(g.grupo, 'Alimentos y bebidas procesados');
  assert.ok(g.requisitos.some(r => r.id === 'rs') && g.requisitos.at(-1).id === 'dua');
  assert.equal(plantillaRequisitos('').grupo, 'General');
});
caso('Ruta por agua entre Manzanillo y Puerto Cabello, en los dos sentidos', () => {
  const ida = A.rutaEntre('PAMIT', 'VEPBL'), vuelta = A.rutaEntre('VEPBL', 'PAMIT');
  assert.ok(ida && ida.length > 3); const cerca = (a, b) => Math.abs(a.lng - b.lng) < 0.01 && Math.abs(a.lat - b.lat) < 0.01;
  assert.ok(cerca(ida[0], { lng: -79.88, lat: 9.36 }) && cerca(vuelta[0], { lng: -68.01, lat: 10.485 }));
  const t = { desde: A.puerto('PAMIT'), hasta: A.puerto('VEPBL'), t0: 0, t1: 4 * D, ruta: ida };
  // A mitad de viaje el buque está en el mar al norte de la Guajira (lat > 11.8), no sobre tierra colombiana.
  const p = A.posicionEstimada(t, 2.2 * D);
  assert.ok(p.lat > 11.8 && p.lng > -74 && p.lng < -69, JSON.stringify(p));
});
console.log(`✔ ${ok} pruebas de rastreo superadas`);
