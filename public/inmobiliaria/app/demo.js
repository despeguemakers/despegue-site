// Modo demostración: API simulada en el navegador con datos exportados del producto real.
// Todo lo que el visitante cambia vive en memoria de su pestaña; nada sale del navegador.
const BASE = new URL("./data/", import.meta.url).href;
const realFetch = window.fetch.bind(window);
const EXPORTADO = Date.parse("2026-11-26T17:30:00Z");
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
    return det ? json({ ...det, ...D.captaciones.find((c) => c.id === id) }) : error("Captación no encontrada", 404);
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
    if (metodo === "PATCH") { Object.values(D.detalles).forEach((d) => d.media.forEach((x) => { if (x.id === id) x.nombre_escena = body.nombre_escena; })); return json({ ok: true }); }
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
