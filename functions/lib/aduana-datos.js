/* Despegue Aduana · datos de referencia (sin llamadas externas).
   - NAVIERAS: prefijos SCAC (BL) y BIC (dueño del contenedor) → naviera.
   - PUERTOS: UN/LOCODE → coordenadas [lng, lat] y nombre, para pintar la ruta y estimar la posición.
   - Plantillas de requisitos por capítulo arancelario (Venezuela). Son SUGERENCIAS: el agente las aprueba. */

export const NAVIERAS = {
  maersk:    { nombre: 'Maersk',            prefijos: ['MAEU', 'MSKU', 'MRKU', 'MRSU', 'MNBU', 'MCPU', 'SEAU', 'SUDU'] },
  msc:       { nombre: 'MSC',               prefijos: ['MEDU', 'MSCU', 'MSDU', 'MSMU', 'MSNU'] },
  cmacgm:    { nombre: 'CMA CGM',           prefijos: ['CMDU', 'CMAU', 'CGMU', 'ECMU', 'APLU', 'APZU', 'ANNU'] },
  hapag:     { nombre: 'Hapag-Lloyd',       prefijos: ['HLCU', 'HLXU', 'HLBU', 'HAMU', 'UACU'] },
  cosco:     { nombre: 'COSCO',             prefijos: ['COSU', 'CBHU', 'CSNU', 'CCLU'] },
  oocl:      { nombre: 'OOCL',              prefijos: ['OOLU', 'OOCU'] },
  one:       { nombre: 'ONE',               prefijos: ['ONEY', 'ONEU', 'NYKU', 'MOLU', 'KKFU'] },
  evergreen: { nombre: 'Evergreen',         prefijos: ['EGLV', 'EGHU', 'EISU', 'EMCU', 'EGSU'] },
  zim:       { nombre: 'ZIM',               prefijos: ['ZIMU', 'ZCSU'] },
  yangming:  { nombre: 'Yang Ming',         prefijos: ['YMLU', 'YMMU'] },
  hmm:       { nombre: 'HMM',               prefijos: ['HDMU'] },
  seaboard:  { nombre: 'Seaboard Marine',   prefijos: ['SMLU'] },
  crowley:   { nombre: 'Crowley',           prefijos: ['CAMN', 'CMCU'] },
};
// Arrendadoras: el contenedor no dice la naviera; hace falta el BL o que el agente la elija.
export const ARRENDADORAS = ['TGHU', 'TCNU', 'TCLU', 'FCIU', 'CAIU', 'TRHU', 'GESU', 'SEGU', 'BMOU', 'TEMU', 'DFSU', 'BSIU', 'CRSU', 'TLLU', 'XINU', 'GLDU', 'TRLU', 'UETU', 'FSCU', 'IPXU'];

export const PUERTOS = {
  // Venezuela
  VEPBL: [-68.01, 10.485, 'Puerto Cabello'], VELAG: [-66.94, 10.605, 'La Guaira'], VEMAR: [-71.60, 10.68, 'Maracaibo'], VEGUT: [-64.59, 10.24, 'Guanta'],
  // Caribe y Centroamérica
  PAMIT: [-79.88, 9.36, 'Manzanillo, Panamá'], PAONX: [-79.89, 9.35, 'Colón, Panamá'], PACTB: [-79.91, 9.35, 'Cristóbal, Panamá'], PABLB: [-79.57, 8.95, 'Balboa, Panamá'],
  COCTG: [-75.53, 10.39, 'Cartagena'], COBAQ: [-74.78, 10.98, 'Barranquilla'], COSMR: [-74.22, 11.24, 'Santa Marta'], COBUN: [-77.07, 3.89, 'Buenaventura'],
  JMKIN: [-76.83, 17.97, 'Kingston'], DOCAU: [-69.63, 18.43, 'Caucedo'], DOHAI: [-70.01, 18.42, 'Río Haina'], BSFPO: [-78.77, 26.52, 'Freeport'],
  CWWIL: [-68.93, 12.11, 'Willemstad, Curazao'], AWORJ: [-70.03, 12.52, 'Oranjestad, Aruba'], TTPOS: [-61.52, 10.65, 'Puerto España'], TTPTS: [-61.49, 10.40, 'Point Lisas'],
  PRSJU: [-66.10, 18.45, 'San Juan'], CUMAR: [-82.77, 22.99, 'Mariel'], GPPTP: [-61.53, 16.23, 'Pointe-à-Pitre'], MQFDF: [-61.07, 14.60, 'Fort-de-France'],
  // Norteamérica
  USMIA: [-80.17, 25.77, 'Miami'], USPEF: [-80.12, 26.09, 'Port Everglades'], USHOU: [-95.27, 29.73, 'Houston'], USMSY: [-90.06, 29.94, 'Nueva Orleans'],
  USSAV: [-81.09, 32.08, 'Savannah'], USJAX: [-81.55, 30.40, 'Jacksonville'], USCHS: [-79.92, 32.78, 'Charleston'], USORF: [-76.33, 36.92, 'Norfolk'],
  USNYC: [-74.14, 40.67, 'Nueva York'], USLAX: [-118.27, 33.73, 'Los Ángeles'], USLGB: [-118.21, 33.75, 'Long Beach'],
  MXVER: [-96.13, 19.21, 'Veracruz'], MXATM: [-97.85, 22.48, 'Altamira'], MXZLO: [-104.31, 19.06, 'Manzanillo, México'], MXLZC: [-102.18, 17.94, 'Lázaro Cárdenas'],
  // Sudamérica
  BRSSZ: [-46.30, -23.96, 'Santos'], ARBUE: [-58.37, -34.58, 'Buenos Aires'], CLSAI: [-71.62, -33.59, 'San Antonio'], PECLL: [-77.15, -12.05, 'Callao'], ECGYE: [-79.91, -2.28, 'Guayaquil'],
  // Europa y Mediterráneo
  ESALG: [-5.44, 36.13, 'Algeciras'], ESVLC: [-0.32, 39.44, 'Valencia'], ESBCN: [2.16, 41.35, 'Barcelona'], PTSIE: [-8.87, 37.95, 'Sines'], PTLIS: [-9.10, 38.70, 'Lisboa'],
  NLRTM: [4.05, 51.95, 'Róterdam'], BEANR: [4.30, 51.28, 'Amberes'], DEHAM: [9.93, 53.54, 'Hamburgo'], DEBRV: [8.55, 53.57, 'Bremerhaven'], FRLEH: [0.15, 49.47, 'El Havre'],
  GBFXT: [1.31, 51.95, 'Felixstowe'], ITGOA: [8.88, 44.40, 'Génova'], ITGIT: [15.90, 38.45, 'Gioia Tauro'], MTMAR: [14.54, 35.82, 'Marsaxlokk'], GRPIR: [23.60, 37.94, 'El Pireo'],
  TRMER: [34.64, 36.79, 'Mersin'], MAPTM: [-5.50, 35.88, 'Tánger Med'], EGPSD: [32.30, 31.25, 'Port Said'],
  // Asia y Oriente Medio
  CNSHA: [121.98, 30.63, 'Shanghái'], CNNGB: [121.85, 29.93, 'Ningbo'], CNYTN: [114.27, 22.57, 'Yantian'], CNSHK: [113.88, 22.48, 'Shekou'], CNTAO: [120.30, 36.02, 'Qingdao'],
  CNXMN: [118.07, 24.45, 'Xiamen'], CNTXG: [117.79, 38.97, 'Tianjin'], CNNSA: [113.65, 22.65, 'Nansha'], HKHKG: [114.13, 22.33, 'Hong Kong'], SGSIN: [103.75, 1.27, 'Singapur'],
  MYPKG: [101.30, 2.99, 'Port Klang'], MYTPP: [103.55, 1.36, 'Tanjung Pelepas'], KRPUS: [128.83, 35.08, 'Busan'], JPTYO: [139.78, 35.62, 'Tokio'], TWKHH: [120.28, 22.56, 'Kaohsiung'],
  VNCMT: [107.03, 10.53, 'Cai Mep'], VNSGN: [106.76, 10.76, 'Ho Chi Minh'], THLCH: [100.88, 13.08, 'Laem Chabang'], INNSA: [72.95, 18.95, 'Nhava Sheva'], INMUN: [69.70, 22.74, 'Mundra'],
  LKCMB: [79.85, 6.95, 'Colombo'], AEJEA: [55.03, 25.01, 'Jebel Ali'], SAJED: [39.15, 21.46, 'Yeda'],
};

/* ---------- Requisitos sugeridos por capítulo arancelario (Venezuela) ----------
   e: estado inicial (neutro = por hacer). q: quién lo aporta. */
const R = (id, t, q, extra = {}) => ({ id, t, q, e: 'neutro', archivos: [], ...extra });
const BASE = [
  R('bl', 'Conocimiento de embarque (BL)', 'Naviera'),
  R('fac', 'Factura comercial', 'Proveedor'),
  R('emp', 'Lista de empaque', 'Proveedor'),
  R('flete', 'Factura del flete y póliza de seguro', 'Importador · para el valor en aduana'),
  R('rif', 'RIF del importador vigente', 'Importador'),
  R('poder', 'Poder al agente de aduanas', 'Importador · solo la primera vez'),
  R('origen', 'Certificado de origen', 'Proveedor · solo si se pide preferencia arancelaria', { opcional: true }),
];
const GRUPOS = [
  { caps: [1, 2, 3, 4, 5], nombre: 'Productos de origen animal', extra: [
    R('zoo', 'Certificado zoosanitario del país de origen', 'Proveedor'),
    R('insai', 'Permiso sanitario de importación (INSAI)', 'Importador'),
    R('rs', 'Registro sanitario (si es para consumo humano)', 'Importador', { opcional: true }) ] },
  { caps: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15], nombre: 'Productos vegetales', extra: [
    R('fito', 'Certificado fitosanitario del país de origen', 'Proveedor'),
    R('insai', 'Permiso fitosanitario de importación (INSAI)', 'Importador') ] },
  { caps: [16, 17, 18, 19, 20, 21, 22], nombre: 'Alimentos y bebidas procesados', extra: [
    R('rs', 'Registro sanitario del Ministerio de Salud', 'Importador'),
    R('psi', 'Permiso sanitario de importación', 'Importador'),
    R('cso', 'Certificado sanitario o de libre venta del país de origen', 'Proveedor'),
    R('etq', 'Etiquetado en español', 'Proveedor · fotos de la etiqueta') ] },
  { caps: [30], nombre: 'Medicamentos', extra: [
    R('rs', 'Registro sanitario del medicamento', 'Importador'),
    R('psi', 'Permiso de importación del Ministerio de Salud', 'Importador'),
    R('cpp', 'Certificado de producto farmacéutico del país de origen', 'Proveedor') ] },
  { caps: [33, 34], nombre: 'Cosméticos e higiene', extra: [
    R('rs', 'Registro o notificación sanitaria', 'Importador'),
    R('etq', 'Etiquetado en español', 'Proveedor') ] },
  { caps: [28, 29, 38], nombre: 'Químicos', extra: [
    R('sunad', 'Permiso de sustancias químicas controladas (si aplica)', 'Importador', { opcional: true }),
    R('msds', 'Hoja de seguridad (MSDS)', 'Proveedor') ] },
  { caps: [61, 62, 63, 64], nombre: 'Textiles y calzado', extra: [
    R('etq', 'Etiquetado de composición y talla en español', 'Proveedor') ] },
  { caps: [84, 85], nombre: 'Máquinas y equipos eléctricos', extra: [
    R('conatel', 'Homologación de CONATEL (equipos de telecomunicaciones)', 'Importador', { opcional: true }),
    R('ficha', 'Ficha técnica o catálogo', 'Proveedor') ] },
  { caps: [87], nombre: 'Vehículos y repuestos', extra: [
    R('ficha', 'Ficha técnica (marca, modelo, año, serial)', 'Proveedor'),
    R('norma', 'Certificado de cumplimiento de normas técnicas (si aplica)', 'Importador', { opcional: true }) ] },
];
const FINAL = [R('dua', 'DUA registrada en SIDUNEA', 'Agente de aduanas · cuando lo anterior esté listo')];

export function plantillaRequisitos(partida) {
  const cap = parseInt(String(partida || '').replace(/\D/g, '').slice(0, 2), 10);
  const g = GRUPOS.find(x => x.caps.includes(cap));
  const vistos = new Set(); const lista = [];
  for (const r of [...BASE, ...(g?.extra || []), ...FINAL]) if (!vistos.has(r.id)) { vistos.add(r.id); lista.push({ ...r, archivos: [] }); }
  return { grupo: g?.nombre || 'General', requisitos: lista };
}

export const PAGOS_BASE = () => [
  { id: 'hon', b: 'Honorarios de la agencia', e: 'neutro', monto: null, vence: null },
  { id: 'ara', b: 'Impuesto de importación (arancel)', e: 'neutro', monto: null, vence: null },
  { id: 'tasa', b: 'Tasa por determinación del régimen aduanero', e: 'neutro', monto: null, vence: null },
  { id: 'iva', b: 'IVA de importación', e: 'neutro', monto: null, vence: null },
  { id: 'nav', b: 'Gastos en destino de la naviera (liberación del BL)', e: 'neutro', monto: null, vence: null },
  { id: 'alm', b: 'Almacenaje y servicios portuarios', e: 'neutro', monto: null, vence: null },
];
