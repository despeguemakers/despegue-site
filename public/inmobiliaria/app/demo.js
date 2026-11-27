// Modo demostración: API simulada en el navegador con datos exportados del producto real.
// Todo lo que el visitante cambia vive en memoria de su pestaña; nada sale del navegador.
const BASE = new URL("./data/", import.meta.url).href;
const realFetch = window.fetch.bind(window);
const EXPORTADO = Date.parse("2026-11-26T17:30:00Z");
// Piloto de correo real (Google Apps Script). Vacío = el envío se simula.
const CORREO_PILOTO = "";
let D = null;
const blobs = new Map();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });
const vacio = () => new Response(null, { status: 204 });
const error = (msg, status = 422) => json({ detail: msg }, status);

async function cargar() {
  if (D) return D;
  D = await (await realFetch(BASE + "demo.json")).json();
  // Desplaza las fechas para que la agenda y la actividad siempre se vean "de esta semana".
  const d = Date.now() - EXPORTADO;
  const mover = (o, k) => { if (o[k]) o[k] = new Date(Date.parse(o[k]) + d).toISOString(); };
  D.visitas.forEach((v) => { mover(v, "inicio"); mover(v, "fin"); });
  [...D.ofertas, ...D.contactos, ...D.envios].forEach((o) => { mover(o, "creado"); mover(o, "enviado"); mover(o, "programado"); });
  return D;
}

function lista(params) {
  let l = D.captaciones;
  const e = params.get("estado"), q = (params.get("q") || "").toLowerCase();
  if (e) l = l.filter((c) => c.estado === e);
  if (q) l = l.filter((c) => [c.titulo, c.zona, c.ciudad, c.codigo, c.codigo_externo].join(" ").toLowerCase().includes(q));
  return l;
}

function sincronizar(id, cambios) {
  const c = D.captaciones.find((x) => x.id === id);
  if (c) Object.assign(c, cambios);
  if (D.detalles[id]) Object.assign(D.detalles[id], cambios);
}

async function archivo(nombre) {
  return new Response(await (await realFetch(BASE + nombre)).blob());
}


// Plan de contenido (misma lógica que app/contenido.py del producto real).
const TIPO_TXT = { apartamento: "apartamento", casa: "casa", local: "local comercial", oficina: "oficina", terreno: "terreno", galpon: "galpón", otro: "inmueble" };
function generarPiezas(c) {
  const tipo = TIPO_TXT[c.tipo] || "inmueble", zona = c.zona || c.ciudad || "la zona";
  const n = (v) => Math.round(Number(v)).toLocaleString("es", { useGrouping: "always" });
  const precio = c.precio == null ? "precio a consultar" : `US$${n(c.precio)}${c.operacion === "alquiler" ? " al mes" : ""}`;
  const attrs = [c.habitaciones && `${c.habitaciones} habitaciones`, c.banos && `${c.banos} baños`, c.estacionamientos && `${c.estacionamientos} puestos`, c.m2 && `${n(c.m2)} m²`].filter(Boolean).join(", ");
  const pm2 = c.operacion === "venta" && c.precio && c.m2 ? `${n(c.precio / c.m2)} por m²` : "";
  const op = c.operacion === "alquiler" ? "en alquiler" : "en venta", ref = c.codigo ? ` Código ${c.codigo}.` : "";
  return [
    { clave: "recorrido", titulo: "Recorrido en 30 segundos", angulo: "Descubrimiento", gancho: `Entra conmigo a este ${tipo} en ${zona} 👀`,
      guion: `Abre en la puerta y camina sin cortes hasta el espacio más lindo. Nombra cada ambiente mientras pasas: ${attrs || "ambientes principales"}. Cierra en la mejor vista y di el precio: ${precio}.${ref}`,
      tomas: ["Puerta de entrada abriéndose", "Caminata por la sala (vertical, a la altura del pecho)", "Cocina en paneo lento", "Habitación principal desde la puerta", "Mejor vista o balcón"],
      cta: "Escríbeme «RECORRIDO» y te envío el tour 360° completo.", redes: ["Instagram Reels", "TikTok", "Estados de WhatsApp"], duracion_s: 30 },
    { clave: "oportunidad", titulo: "Gran oportunidad", angulo: "Precio y valor", gancho: `¿${precio} por esto en ${zona}? Te explico por qué es una oportunidad.`,
      guion: `Muestra el precio en pantalla en los primeros 3 segundos. Compara con lo que se consigue en ${zona}${pm2 ? ` (${pm2})` : ""}. Enumera 3 razones de valor: ubicación, estado del inmueble y ${attrs ? attrs.split(", ")[0] : "distribución"}.`,
      tomas: ["Fachada o edificio", "Tú hablando a cámara (plano medio)", "3 tomas rápidas de los mejores ambientes"],
      cta: "Agenda tu visita esta semana: el enlace está en mi perfil.", redes: ["Instagram Reels", "TikTok", "Facebook"], duracion_s: 25 },
    { clave: "detalle", titulo: "Lo que más me enamoró", angulo: "Emoción y detalle diferenciador", gancho: "Este detalle hace que este inmueble no se parezca a ningún otro…",
      guion: "Elige UN detalle (luz natural, vista, acabados, terraza, cocina) y cuéntalo como una historia corta: qué sentiste al entrar y cómo se vive ese espacio un día normal.",
      tomas: ["Primer plano del detalle", "Toma amplia del espacio con luz natural", "Tu reacción a cámara"],
      cta: "Guárdalo para enseñárselo a quien busca algo así.", redes: ["Instagram Reels", "TikTok"], duracion_s: 20 },
    { clave: "zona", titulo: `Vivir en ${zona}`, angulo: "Estilo de vida y ubicación", gancho: `3 cosas que nadie te dice de vivir en ${zona}.`,
      guion: `Graba en la calle: comercios, transporte, colegios o parques cercanos. Termina entrando al inmueble: «y aquí te espera tu nuevo ${tipo} ${op}».`,
      tomas: ["Calle o plaza cercana", "Comercio o café de la zona", "Acceso al edificio", "Vista desde el inmueble"],
      cta: "Comenta «ZONA» y te mando la ficha completa con ubicación.", redes: ["Instagram Reels", "TikTok", "YouTube Shorts"], duracion_s: 35 },
    { clave: "urgencia", titulo: "Última oportunidad de visita", angulo: "Urgencia y llamado a la acción", gancho: "Este fin de semana muestro este inmueble por última vez a precio actual.",
      guion: `Directo a cámara: resume en una frase el inmueble (${attrs || tipo}, ${zona}, ${precio}). Explica que estás organizando visitas y que los cupos son limitados. Muestra el calendario.`,
      tomas: ["Tú a cámara en el inmueble", "Plano rápido de 3 ambientes", "Pantalla con el enlace de la landing"],
      cta: "Reserva tu visita en el enlace: quedan pocos cupos.", redes: ["Estados de WhatsApp", "Instagram Stories", "Facebook"], duracion_s: 20 },
  ].map((p, i) => ({ id: uid(), captacion_id: c.id, orden: i, estado: "pendiente", videos_crudos: [], ...p }));
}
function piezasDe(id) {
  D.piezas ||= {};
  if (!D.piezas[id]) {
    const c = { ...D.detalles[id], ...D.captaciones.find((x) => x.id === id) };
    D.piezas[id] = generarPiezas(c);
    if (id === D.demo_cap) { // el inmueble destacado ya trae avance para mostrar el flujo completo
      ["publicado", "listo", "en_edicion", "grabado"].forEach((e, i) => (D.piezas[id][i].estado = e));
      D.piezas[id][3].videos_crudos = [{ id: uid(), nombre_escena: "toma-calle-altamira.mov" }];
      D.piezas[id][2].videos_crudos = [{ id: uid(), nombre_escena: "detalle-terraza.mp4" }, { id: uid(), nombre_escena: "reaccion.mp4" }];
    }
  }
  return D.piezas[id];
}

async function manejar(path, metodo, body, params) {
  await cargar();
  const p = path.replace(/^\/api/, "");
  let m;
  if (p === "/auth/login" || p === "/auth/register") return json({ token: "demo", rol: "owner" });
  if (p === "/me") return json(D.me);
  if (p === "/inmobiliaria") { if (metodo === "PATCH") Object.assign(D.inmobiliaria, body); return json(D.inmobiliaria); }
  if (p === "/users") {
    if (metodo === "POST") D.users.push({ id: uid(), activo: true, rol: "agent", ...body });
    return json(D.users, metodo === "POST" ? 201 : 200);
  }
  if (p === "/captaciones" && metodo === "GET") return json(lista(params));
  if (p === "/captaciones" && metodo === "POST") {
    const id = uid(), n = D.captaciones.length + 1;
    const c = { id, ...body, estado: body.estado || "borrador", codigo: `${D.inmobiliaria.prefijo}-26-${String(100 + n).padStart(5, "0")}`,
      slug_publico: "demo", vistas_landing: 0, tiene_video: false, tiene_tour: false, actualizado: new Date().toISOString(),
      creado: new Date().toISOString(), agente_id: D.me.id, compartir_red: false,
      descripcion: body.descripcion || `${body.titulo}. Agenda tu visita hoy mismo.` };
    D.captaciones.unshift(c);
    D.detalles[id] = { ...c, media: [], jobs: [], url_publica: location.origin + "/inmobiliaria/demo/" };
    return json(c, 201);
  }
  if ((m = p.match(/^\/captaciones\/([^/]+)$/))) {
    const id = m[1];
    if (metodo === "PATCH") { sincronizar(id, body); return json(D.detalles[id]); }
    if (metodo === "DELETE") { D.captaciones = D.captaciones.filter((c) => c.id !== id); delete D.detalles[id]; return vacio(); }
    const det = D.detalles[id];
    return det ? json({ puede_editar: true, origen: "propia", ...det, ...D.captaciones.find((c) => c.id === id) }) : error("Captación no encontrada", 404);
  }
  if ((m = p.match(/^\/captaciones\/([^/]+)\/reporte$/))) {
    const id = m[1], cap = { ...D.detalles[id], ...D.captaciones.find((c) => c.id === id) };
    const ofs = D.ofertas.filter((o) => o.captacion_id === id);
    const met = { vistas: cap.vistas_landing || 0, interesados: D.contactos.filter((c) => c.captacion_titulo === cap.titulo).length + ofs.length,
      visitas: D.visitas.filter((v) => v.captacion_id === id && v.estado !== "cancelada").length, ofertas: ofs.length,
      mejor_oferta: ofs.length ? Math.max(...ofs.map((o) => o.monto)) : null, moneda: cap.moneda,
      piezas_publicadas: (D.piezas?.[id] || []).filter((x) => x.estado === "publicado").length };
    if (metodo === "GET") return json(met);
    if (!body?.para) return error("Indica el correo del propietario");
    const acciones = ["Landing del inmueble publicada con recorrido por ambientes", cap.tiene_video && "Video vertical para redes sociales",
      cap.tiene_tour && "Recorrido virtual 360°", met.piezas_publicadas && `${met.piezas_publicadas} videos publicados en redes`].filter(Boolean);
    if (CORREO_PILOTO) await realFetch(CORREO_PILOTO, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "reporte", datos: { para: body.para, nombre_propietario: body.propietario, periodo: "esta semana" },
        ficha: { titulo: cap.titulo, codigo: cap.codigo, precio: `$${Number(cap.precio).toLocaleString("es", { useGrouping: "always" })} ${cap.moneda}`,
          ubicacion: [cap.zona, cap.ciudad].filter(Boolean).join(", "), asesor: D.me.nombre, inmobiliaria: D.me.inmobiliaria,
          foto: "https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?auto=format&fit=crop&w=1200&q=75",
          url: location.origin + "/inmobiliaria/demo/" },
        metricas: { ...met, mejor_oferta: met.mejor_oferta ? `$${Number(met.mejor_oferta).toLocaleString("es", { useGrouping: "always" })} ${cap.moneda}` : null }, acciones }) });
    return json({ ok: true, metricas: met }, 202);
  }
  if ((m = p.match(/^\/captaciones\/([^/]+)\/piezas$/))) return json(piezasDe(m[1]));
  if ((m = p.match(/^\/captaciones\/([^/]+)\/piezas\/regenerar$/))) return json(piezasDe(m[1]));
  if ((m = p.match(/^\/piezas\/([^/]+)$/))) {
    D.piezas ||= {};
    const pz = Object.values(D.piezas).flat().find((x) => x.id === m[1]);
    if (!pz) return error("Pieza no encontrada", 404);
    Object.assign(pz, body); return json(pz);
  }
  if (p === "/tareas") {
    const activas = D.captaciones.filter((c) => !["cerrada", "descartada"].includes(c.estado));
    if (!D.piezas) piezasDe(D.demo_cap);
    return json(activas.flatMap((c) => (D.piezas[c.id] || []).filter((x) => x.estado !== "publicado")
      .map((x) => ({ id: x.id, titulo: x.titulo, angulo: x.angulo, estado: x.estado, captacion_id: c.id, captacion: c.titulo, codigo: c.codigo }))));
  }
  if ((m = p.match(/^\/captaciones\/([^/]+)\/(video|tour)$/)))
    return error("En la demostración el video y el recorrido ya vienen generados en el inmueble destacado (Penthouse).", 409);
  if ((m = p.match(/^\/captaciones\/([^/]+)\/video\.mp4$/))) return archivo(`${m[1]}.mp4`);
  if ((m = p.match(/^\/captaciones\/([^/]+)\/poster\.jpg$/))) return archivo(`${m[1]}.jpg`);
  if ((m = p.match(/^\/captaciones\/([^/]+)\/preview$/))) return json({ url: location.origin + "/inmobiliaria/demo/" });
  if ((m = p.match(/^\/captaciones\/([^/]+)\/media\/orden$/))) {
    const det = D.detalles[m[1]]; const orden = body.ids;
    det.media.sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id)); return json({ ok: true });
  }
  if ((m = p.match(/^\/media\/([^/]+)$/))) {
    const id = m[1];
    if (metodo === "DELETE") { Object.values(D.detalles).forEach((d) => (d.media = d.media.filter((x) => x.id !== id))); return vacio(); }
    if (metodo === "PATCH") { Object.values(D.detalles).forEach((d) => d.media.forEach((x) => { if (x.id === id) Object.assign(x, body); })); return json({ ok: true }); }
    if (blobs.has(id)) return new Response(blobs.get(id));
    return archivo(`media/${id}.jpg`);
  }
  if (p === "/visitas") {
    if (metodo === "POST") {
      const cap = D.captaciones.find((c) => c.id === body.captacion_id);
      const ini = new Date(body.inicio), fin = new Date(+ini + (body.duracion_min || 45) * 6e4);
      const choque = D.visitas.some((v) => v.estado !== "cancelada" && new Date(v.inicio) < fin && new Date(v.fin) > ini);
      if (choque) return error("El agente ya tiene una visita en ese horario", 409);
      const v = { id: uid(), ...body, inicio: ini.toISOString(), fin: fin.toISOString(), estado: "programada", google_sync: "no_conectado",
        titulo: cap?.titulo, agente_nombre: D.me.nombre };
      D.visitas.push(v);
      if (body.cliente_email && !D.contactos.some((c) => c.email === body.cliente_email))
        D.contactos.unshift({ id: uid(), nombre: body.cliente_nombre, email: body.cliente_email, telefono: body.cliente_telefono, origen: "visita",
          etiquetas: [], acepta_email: true, creado: new Date().toISOString(), captacion_titulo: cap?.titulo, n_ofertas: 0 });
      return json(v, 201);
    }
    return json([...D.visitas].sort((a, b) => a.inicio.localeCompare(b.inicio)));
  }
  if ((m = p.match(/^\/visitas\/([^/]+)$/))) { const v = D.visitas.find((x) => x.id === m[1]); Object.assign(v, body); return json(v); }
  if (p === "/contactos") {
    if (metodo === "POST") {
      if (body.email && D.contactos.some((c) => c.email === body.email)) return error("Ya tienes un contacto con ese correo", 409);
      const c = { id: uid(), origen: "manual", acepta_email: true, etiquetas: [], n_ofertas: 0, creado: new Date().toISOString(), ...body };
      D.contactos.unshift(c); return json(c, 201);
    }
    const q = (params.get("q") || "").toLowerCase();
    return json(q ? D.contactos.filter((c) => [c.nombre, c.email, c.telefono, c.interes].join(" ").toLowerCase().includes(q)) : D.contactos);
  }
  if ((m = p.match(/^\/contactos\/([^/]+)$/))) {
    if (metodo === "DELETE") { D.contactos = D.contactos.filter((c) => c.id !== m[1]); return vacio(); }
    const c = D.contactos.find((x) => x.id === m[1]); Object.assign(c, body); return json(c);
  }
  if (p === "/ofertas") return json(D.ofertas);
  if ((m = p.match(/^\/ofertas\/([^/]+)$/))) {
    const o = D.ofertas.find((x) => x.id === m[1]); Object.assign(o, body, { revisor: D.me.nombre, revisado: new Date().toISOString() }); return json(o);
  }
  if (p === "/email/plantillas") return json(D.plantillas);
  if (p === "/email/vista-previa") return json(D.previas[`${body.plantilla}|${body.captacion_id || ""}`] || D.previas[`${body.plantilla}|`]);
  if (p === "/email/envios") return json(D.envios);
  if ((m = p.match(/^\/email\/envios\/([^/]+)$/))) { const e = D.envios.find((x) => x.id === m[1]); if (e) e.estado = "cancelado"; return vacio(); }
  if (p === "/email/enviar") {
    if (!D.inmobiliaria.plan_email) return error("Activa el plan de Email marketing en Ajustes para enviar campañas", 402);
    const dest = D.contactos.filter((c) => c.email && c.acepta_email && (!body.etiqueta || (c.etiquetas || []).includes(body.etiqueta)));
    const cap = D.captaciones.find((c) => c.id === body.captacion_id);
    dest.forEach((c) => D.envios.unshift({ id: uid(), destinatario: c.email, contacto: c.nombre, plantilla: body.plantilla,
      asunto: body.asunto, estado: "enviado", programado: new Date().toISOString(), enviado: new Date().toISOString(), titulo: cap?.titulo }));
    return json({ campana: uid(), destinatarios: dest.length }, 202);
  }
  if ((m = p.match(/^\/red\/(.+)$/))) {
    const q = decodeURIComponent(m[1]).trim().toLowerCase();
    return json(D.red.filter((r) => r.codigo.toLowerCase() === q || (r.codigo_externo || "").toLowerCase() === q));
  }
  if (p.startsWith("/codigo-externo/verificar")) return json({ en_otras: [], propias: [] });
  if (p === "/google/connect") return error("En la demostración no se conecta Google Calendar. En tu cuenta real, las visitas se sincronizan con tu calendario.", 503);
  if (p === "/google") return vacio();
  return error("Función no disponible en la demostración", 404);
}

window.fetch = async (input, opts = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, opts);
  let body = null;
  if (opts.body && typeof opts.body === "string") { try { body = JSON.parse(opts.body); } catch { body = null; } }
  return manejar(url.pathname, (opts.method || "GET").toUpperCase(), body, url.searchParams);
};

// Subidas de fotos (XMLHttpRequest): se muestran al instante con URLs locales, sin salir del navegador.
const RealXHR = window.XMLHttpRequest;
window.XMLHttpRequest = function () {
  const real = new RealXHR(); let url = "";
  const fake = {
    upload: {}, status: 0, responseText: "",
    open(m, u) { url = u; if (!u.startsWith("/api/")) real.open(m, u); },
    setRequestHeader(k, v) { if (!url.startsWith("/api/")) real.setRequestHeader(k, v); },
    async send(fd) {
      if (!url.startsWith("/api/")) { real.onload = fake.onload; real.onerror = fake.onerror; return real.send(fd); }
      await cargar();
      const id = url.split("/")[3], tipo = fd.get("tipo") || "foto", det = D.detalles[id];
      const creados = [];
      if (tipo === "video_crudo") {
        const pz = piezasDe(id).find((x) => x.id === fd.get("pieza_id"));
        for (const f of fd.getAll("archivos")) { const v = { id: uid(), nombre_escena: f.name }; creados.push(v); pz?.videos_crudos.push(v); }
        if (pz && pz.estado === "pendiente") pz.estado = "grabado";
        fake.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 });
        fake.status = 201; fake.responseText = JSON.stringify({ creados, errores: [] });
        return setTimeout(() => fake.onload?.(), 500);
      }
      for (const f of fd.getAll("archivos")) {
        const mid = uid(); blobs.set(mid, f);
        const m = { id: mid, tipo, orden: det.media.filter((x) => x.tipo === tipo).length, ancho: 0, alto: 0,
          nombre_escena: tipo === "foto360" ? f.name.replace(/\.\w+$/, "") : null };
        det.media.push(m); creados.push(m);
      }
      const cap = D.captaciones.find((c) => c.id === id);
      if (cap && !cap.portada_id) cap.portada_id = creados.find((x) => x.tipo === "foto")?.id;
      fake.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 });
      fake.status = 201; fake.responseText = JSON.stringify({ creados, errores: [] });
      setTimeout(() => fake.onload?.(), 300);
    },
  };
  return fake;
};
