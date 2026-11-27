/* Recorrido virtual Despegue: caminar entre fotos 360° como en un videojuego.
 * - Cada punto es una foto 360° (2:1) tomada de pie en un lugar del inmueble, con su posición (x, y en metros) en el plano.
 * - Los puntos del suelo y las teclas W/A/S/D (o flechas) llevan de un punto a otro con una transición de avance.
 * - El ángulo de cada paso se calcula con la geometría del plano: no hay que marcar flechas a mano.
 * - Funciona con WebGL (Pannellum) y, si el equipo no lo tiene, con un modo plano arrastrable.
 */
window.Recorrido = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const norm = (a) => ((a + 540) % 360) - 180;
  const rumbo = (a, b) => Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI; // 0 = norte, horario
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let C, P = {}, actual = null, v = null, plano = null, ocupado = false, historial = [];
  const cache = new Map();

  function aviso(t) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove("ver"), 1800); }

  // ---------- imágenes: reducir al tamaño de textura del equipo ----------
  function maxTex() { try { const gl = document.createElement("canvas").getContext("webgl"); return gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 0; } catch (e) { return 0; } }
  const TEX = maxTex();
  const LIM = Math.min(TEX || 4096, innerWidth < 900 ? 4096 : 8192);
  function preparar(id) {
    if (cache.has(id)) return cache.get(id);
    const pr = new Promise((ok, mal) => {
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => {
        if (im.naturalWidth <= LIM) return ok(P[id].img);
        const c = document.createElement("canvas"); c.width = LIM; c.height = LIM / 2;
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        c.toBlob((b) => ok(URL.createObjectURL(b)), "image/jpeg", .9);
      };
      im.onerror = mal; im.src = P[id].img;
    });
    cache.set(id, pr); return pr;
  }
  const precargarVecinos = (id) => P[id].enlaces.forEach((e) => preparar(e).catch(() => {}));

  // ---------- geometría ----------
  const yawHacia = (a, b) => norm(rumbo(P[a], P[b]) - P[a].norte);          // ángulo local en la foto de a
  const pitchSuelo = (a, b) => -Math.max(14, Math.min(34, Math.atan(1.45 / dist(P[a], P[b])) * 180 / Math.PI));
  function mejorPaso(yaw, margen) {
    let mejor = null, dif = margen;
    for (const e of P[actual].enlaces) { const d = Math.abs(norm(yawHacia(actual, e) - yaw)); if (d < dif) { dif = d; mejor = e; } }
    return mejor;
  }

  // ---------- interfaz ----------
  function pintarInfo() {
    const p = P[actual];
    $("#ambiente").textContent = p.ambiente; $("#punto").textContent = p.nombre;
    document.querySelectorAll("#ambientes button").forEach((b) => b.classList.toggle("on", b.dataset.amb === p.ambiente));
    pintarMapa();
  }
  function pintarMapa() {
    const pts = Object.values(P), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minX = Math.min(...xs) - 1, maxX = Math.max(...xs) + 1, minY = Math.min(...ys) - 1, maxY = Math.max(...ys) + 1;
    const W = 170, H = Math.max(90, Math.min(150, W * (maxY - minY) / (maxX - minX)));
    const sx = (x) => ((x - minX) / (maxX - minX)) * W, sy = (y) => H - ((y - minY) / (maxY - minY)) * H;
    const svg = $("#mapaSvg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.style.height = H + "px";
    const lineas = []; pts.forEach((p) => p.enlaces.forEach((e) => { if (p.id < e) lineas.push(`<line x1="${sx(p.x)}" y1="${sy(p.y)}" x2="${sx(P[e].x)}" y2="${sy(P[e].y)}"/>`); }));
    const yaw = v ? v.getYaw() : plano ? plano.yaw : 0, mira = P[actual].norte + yaw;
    const a = P[actual], cx = sx(a.x), cy = sy(a.y);
    const cono = `<path class="cono" d="M${cx} ${cy} L${cx + 28 * Math.sin((mira - 32) * Math.PI / 180)} ${cy - 28 * Math.cos((mira - 32) * Math.PI / 180)} A28 28 0 0 1 ${cx + 28 * Math.sin((mira + 32) * Math.PI / 180)} ${cy - 28 * Math.cos((mira + 32) * Math.PI / 180)}Z"/>`;
    svg.innerHTML = `<g class="lin">${lineas.join("")}</g>${cono}` + pts.map((p) => `<circle data-id="${p.id}" class="${p.id === actual ? "yo" : ""}" cx="${sx(p.x)}" cy="${sy(p.y)}" r="${p.id === actual ? 6 : 4.5}"><title>${p.ambiente} · ${p.nombre}</title></circle>`).join("");
  }

  // ---------- movimiento ----------
  async function ir(destino, opciones = {}) {
    if (ocupado || !destino || destino === actual) return;
    ocupado = true;
    const desde = actual, haciaYaw = P[desde].enlaces.includes(destino) ? yawHacia(desde, destino) : (v ? v.getYaw() : plano.yaw);
    // Al avanzar se sigue mirando en la dirección del paso; al retroceder se conserva la mirada (de espaldas al paso).
    const llegada = norm(rumbo(P[desde], P[destino]) - P[destino].norte + (opciones.atras ? 180 : 0));
    try {
      const pano = preparar(destino);
      if (!opciones.atras) historial.push(desde);
      if (v) {
        if (!reducido) await new Promise((r) => {
          if (opciones.atras) v.lookAt(v.getPitch(), v.getYaw(), 118, 380, r); else v.lookAt(Math.max(-10, v.getPitch()), haciaYaw, 55, 420, r);
        });
        const src = await pano;
        if (!v.getConfig().scenes?.[destino]) v.addScene(destino, escena(destino, src));
        $("#flash").classList.add("on");
        v.loadScene(destino, 0, llegada, 100);
      } else await plano.ir(destino, await pano, opciones.atras ? (plano.yaw) : haciaYaw, llegada);
      actual = destino; pintarInfo(); precargarVecinos(destino);
    } catch (e) { aviso("No se pudo cargar ese punto"); }
    setTimeout(() => { $("#flash").classList.remove("on"); ocupado = false; }, v ? 650 : 450);
  }
  function tecla(k) {
    const yaw = v ? v.getYaw() : plano.yaw;
    if (k === "w") { const d = mejorPaso(yaw, 62); d ? ir(d) : aviso("No hay paso en esta dirección. Gira con A o D."); }
    else if (k === "s") {
      const d = mejorPaso(norm(yaw + 180), 70) || historial[historial.length - 1];
      if (d) { if (historial[historial.length - 1] === d) historial.pop(); ir(d, { atras: true }); } else aviso("Estás en el punto de inicio.");
    } else if (k === "a" || k === "d") {
      const lado = k === "a" ? -1 : 1, d = mejorPaso(norm(yaw + 90 * lado), 40);
      if (d) ir(d); else girar(lado * 45);
    }
  }
  function girar(g) {
    if (v) v.lookAt(v.getPitch(), norm(v.getYaw() + g), v.getHfov(), reducido ? false : 380, pintarMapa);
    else plano.girar(g);
  }

  // Empieza mirando hacia el primer paso posible (ligeramente desplazado) para que el visitante vea por dónde caminar.
  const yawInicial = () => C.mirar ?? norm(yawHacia(C.inicio, P[C.inicio].enlaces[0]) + 22);

  // ---------- Pannellum (WebGL) ----------
  function marcador(div, args) {
    div.classList.add("paso");
    div.innerHTML = `<span class="disco"><i></i></span><span class="rot">${args.texto}</span>`;
  }
  function escena(id, src, yaw) {
    return { type: "equirectangular", panorama: src, hfov: 100, yaw: yaw ?? 0, pitch: -4, minHfov: 50, maxHfov: 115,
      hotSpots: P[id].enlaces.map((e) => ({ pitch: pitchSuelo(id, e), yaw: yawHacia(id, e), cssClass: "punto",
        createTooltipFunc: marcador, createTooltipArgs: { texto: P[e].ambiente === P[id].ambiente ? P[e].nombre : P[e].ambiente },
        clickHandlerFunc: () => ir(e) })) };
  }
  async function conWebGL() {
    const src = await preparar(C.inicio);
    v = pannellum.viewer("pano", { default: { firstScene: C.inicio, autoLoad: true, sceneFadeDuration: 650, showControls: false,
      compass: false, keyboardZoom: false, disableKeyboardCtrl: true, autoRotate: reducido ? 0 : -1, autoRotateInactivityDelay: 8000, autoRotateStopDelay: 0 },
      scenes: { [C.inicio]: escena(C.inicio, src, yawInicial()) } });
    v.on("load", () => { $("#cargando").classList.add("fuera"); $("#flash").classList.remove("on"); });
    v.on("error", () => { try { v.destroy(); } catch (e) {} v = null; sinWebGL(); });
    v.on("animatefinished", pintarMapa);
    $("#pano").addEventListener("pointerup", pintarMapa);
  }

  // ---------- Modo plano (equipos sin WebGL) ----------
  function sinWebGL() {
    const cont = $("#pano"); cont.innerHTML = ""; cont.classList.add("modo-plano");
    const capa = () => { const d = document.createElement("div"); d.className = "tira"; cont.append(d); return d; };
    let tira = capa(), arr = null;
    plano = { yaw: yawInicial(),
      ancho() { return cont.clientHeight * 2; },
      pintar() {
        const W = this.ancho(), x = -((this.yaw + 180) / 360) * W + cont.clientWidth / 2;
        tira.style.backgroundPositionX = x + "px";
        cont.querySelectorAll(".punto").forEach((m) => {
          let px = ((+m.dataset.yaw + 180) / 360) * W + x; px = ((px % W) + W) % W;
          if (px > cont.clientWidth + 60) px -= W;
          m.style.transform = `translate(${px}px, ${(.5 - (+m.dataset.pitch) / 180) * cont.clientHeight}px)`;
        });
      },
      marcar(id) {
        cont.querySelectorAll(".punto").forEach((m) => m.remove());
        P[id].enlaces.forEach((e) => {
          const m = document.createElement("div"); m.className = "punto plano-p"; m.dataset.yaw = yawHacia(id, e); m.dataset.pitch = pitchSuelo(id, e);
          marcador(m, { texto: P[e].ambiente === P[id].ambiente ? P[e].nombre : P[e].ambiente }); m.onclick = () => ir(e); cont.append(m);
        });
      },
      girar(g) { this.yaw = norm(this.yaw + g); this.pintar(); pintarMapa(); },
      async ir(id, src, hacia, llegada) {
        this.yaw = hacia; this.pintar();
        tira.style.transition = "transform .45s ease-in, opacity .45s"; tira.style.transform = "scale(1.35)"; tira.style.opacity = "0";
        const nueva = capa(); nueva.style.backgroundImage = `url("${src}")`; nueva.style.opacity = "0"; cont.prepend(nueva);
        await new Promise((r) => setTimeout(r, 420));
        tira.remove(); tira = nueva; this.yaw = llegada; this.marcar(id); this.pintar();
        tira.style.transition = "opacity .35s"; tira.style.opacity = "1";
      },
    };
    preparar(C.inicio).then((src) => {
      tira.style.backgroundImage = `url("${src}")`; plano.marcar(C.inicio); plano.pintar(); $("#cargando").classList.add("fuera");
    });
    cont.addEventListener("pointerdown", (e) => { if (e.target.closest(".punto")) return; arr = e.clientX; cont.setPointerCapture(e.pointerId); });
    cont.addEventListener("pointermove", (e) => { if (arr === null) return; plano.yaw = norm(plano.yaw - (e.clientX - arr) * 360 / plano.ancho()); arr = e.clientX; plano.pintar(); pintarMapa(); });
    cont.addEventListener("pointerup", () => (arr = null));
    addEventListener("resize", () => plano.pintar());
    aviso("Modo compatible: activa la aceleración por hardware del navegador para la vista 3D completa.");
  }

  // ---------- arranque ----------
  function iniciar(config) {
    C = config; config.puntos.forEach((p) => (P[p.id] = p)); actual = C.inicio;
    document.title = `Recorrido virtual — ${C.titulo}`;
    const ambientes = [...new Set(config.puntos.map((p) => p.ambiente))];
    $("#ambientes").innerHTML = ambientes.map((a) => `<button data-amb="${a}">${a}</button>`).join("");
    $("#ambientes").onclick = (e) => { const b = e.target.closest("button"); if (b) ir(config.puntos.find((p) => p.ambiente === b.dataset.amb).id); };
    $("#mapaSvg").addEventListener("click", (e) => { const c = e.target.closest("[data-id]"); if (c) ir(c.dataset.id); });
    addEventListener("keydown", (e) => {
      if (e.target.closest("input,textarea")) return;
      const k = { w: "w", arrowup: "w", s: "s", arrowdown: "s", a: "a", arrowleft: "a", d: "d", arrowright: "d" }[e.key.toLowerCase()];
      if (k) { e.preventDefault(); if (!e.repeat || k === "a" || k === "d") tecla(k); document.querySelector(`#pad [data-k="${k}"]`)?.classList.add("on"); }
    });
    addEventListener("keyup", () => document.querySelectorAll("#pad button").forEach((b) => b.classList.remove("on")));
    $("#pad").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) tecla(b.dataset.k); });
    $("#pantalla").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
    const g = $("#giro");
    if (window.DeviceOrientationEvent && navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches) {
      g.hidden = false;
      g.onclick = async () => { try { if (DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) {}
        if (v) (v.isOrientationActive() ? v.stopOrientation() : v.startOrientation()); };
    }
    const n = config.puntos.length;
    $("#cargaTxt").textContent = `${ambientes.length} ambientes · ${n} puntos para caminar`;
    pintarInfo();
    (TEX ? conWebGL() : Promise.resolve(sinWebGL())).catch(() => sinWebGL());
    precargarVecinos(C.inicio);
  }
  return { iniciar };
})();
