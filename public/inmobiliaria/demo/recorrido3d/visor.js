/* Despegue · Recorrido inmersivo.
 * Cada ambiente es una habitación 3D envolvente: la vista de 360° colocada a su distancia real
 * (profundidad con IA local, en metros). El ratón guía la mirada con paralaje; W/S o la rueda avanzan
 * dentro del ambiente y cruzan al siguiente con una transición de cámara. WebGL 1 sin librerías.
 */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const suave = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const angDif = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const RAD = Math.PI / 180;
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tactil = matchMedia("(pointer: coarse)").matches;
  const movil = tactil || Math.min(screen.width, screen.height) < 760;
  const BASE = "media/";
  const NX = movil ? 192 : 288, NY = NX / 2;
  const params = new URLSearchParams(location.search);
  const embebido = params.has("embed") || window.top !== window;   // dentro de la landing
  let activo = !embebido, perdido = false;
  const MAX_CACHE = movil ? 3 : 4;                                // ambientes en memoria de la GPU

  let M, A = {}, orden = [], actual, gl, prog, cv, sinGL = false;
  const cache = new Map();
  const cam = { yaw: 0, pitch: 0, x: 0, y: 0, z: 0, vy: 0, vp: 0 };   // mirada base y posición (m)
  const hov = { x: 0, y: 0, sx: 0, sy: 0, activo: false };              // ratón normalizado −1..1
  const teclas = new Set();
  let trans = null, auto = null, empujeW = 0, ultimoT = performance.now(), ayudaVista = false;

  /* ---------------- matrices ---------------- */
  const persp = (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  function vistaM(c) {
    const fx = Math.sin(c.yaw) * Math.cos(c.pitch), fy = Math.sin(c.pitch), fz = -Math.cos(c.yaw) * Math.cos(c.pitch);
    let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;          // derecha = adelante × arriba
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;                                  // arriba = derecha × adelante
    return new Float32Array([rx, ux, -fx, 0, 0, uy, -fy, 0, rz, uz, -fz, 0,
      -(rx * c.x + rz * c.z), -(ux * c.x + uy * c.y + uz * c.z), fx * c.x + fy * c.y + fz * c.z, 1]);
  }
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + i] * b[j * 4 + k]; o[j * 4 + i] = s; } return o; };

  /* ---------------- WebGL ---------------- */
  const VS = `attribute vec3 p;attribute vec2 uv;uniform mat4 mvp;varying vec2 v;void main(){v=uv;gl_Position=mvp*vec4(p,1.);}`;
  const FS = `precision mediump float;varying vec2 v;uniform sampler2D tex;uniform float a;uniform float expo;
    void main(){vec3 c=texture2D(tex,v).rgb*expo;gl_FragColor=vec4(c,a);}`;
  function iniciarGL() {
    cv = $("#lienzo");
    try { gl = cv.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance" }); } catch { gl = null; }
    if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    prog.p = gl.getAttribLocation(prog, "p"); prog.uv = gl.getAttribLocation(prog, "uv");
    prog.mvp = gl.getUniformLocation(prog, "mvp"); prog.a = gl.getUniformLocation(prog, "a"); prog.expo = gl.getUniformLocation(prog, "expo");
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.getExtension("OES_element_index_uint");
    if (!cv.__escucha) {
      cv.__escucha = true;
      cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); perdido = true; trans = null; });
      cv.addEventListener("webglcontextrestored", async () => { cache.clear(); iniciarGL(); await usar(actual); perdido = false; precargar(actual); });
    }
    prog.aniso = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    return true;
  }
  const cargarImg = (src) => new Promise((ok, mal) => { const i = new Image(); i.decoding = "async"; i.onload = () => ok(i); i.onerror = mal; i.src = src; });

  // Malla esférica: cada vértice se coloca a la distancia (m) que la IA estimó en esa dirección.
  function preparar(id) {
    if (cache.has(id)) return cache.get(id);
    const pr = (async () => {
      const [foto, prof] = await Promise.all([cargarImg(BASE + id + (movil ? "_m.jpg" : ".jpg")), cargarImg(BASE + id + "_d.png")]);
      if (sinGL) return { foto };
      const c = document.createElement("canvas"); c.width = prof.width; c.height = prof.height;
      const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(prof, 0, 0);
      const D = cx.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
      const { d_min, d_max } = M.codificacion, L = Math.log(d_max / d_min);
      const dist = (u, v) => { const x = Math.min(W - 1, Math.round(u * (W - 1))), y = Math.min(H - 1, Math.round(v * (H - 1))), k = (y * W + x) * 4;
        return d_min * Math.exp(((D[k] << 8) | D[k + 1]) / 65535 * L); };
      const buf = new Float32Array((NX + 1) * (NY + 1) * 5); let k = 0;
      const prof3 = new Float32Array((NX + 1) * (NY + 1));
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, v = j / NY, lon = (u - .5) * 2 * Math.PI, lat = (.5 - v) * Math.PI;
        const d = dist(u % 1, v); prof3[j * (NX + 1) + i] = d;
        buf[k++] = Math.sin(lon) * Math.cos(lat) * d; buf[k++] = Math.sin(lat) * d; buf[k++] = -Math.cos(lon) * Math.cos(lat) * d; buf[k++] = u; buf[k++] = v;
      }
      const idx = new Uint32Array(NX * NY * 6); k = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c2 = a + NX + 1, d2 = c2 + 1;
        idx[k++] = a; idx[k++] = c2; idx[k++] = b; idx[k++] = b; idx[k++] = c2; idx[k++] = d2;
      }
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, foto);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (prog.aniso) gl.texParameterf(gl.TEXTURE_2D, prog.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(prog.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      // distancia hacia una dirección (para no atravesar paredes)
      const hacia = (yaw) => { const u = ((yaw / (2 * Math.PI) + .5) % 1 + 1) % 1; let m = 1e9; for (const v of [.5, .56, .62]) m = Math.min(m, prof3[Math.round(v * NY) * (NX + 1) + Math.round(u * NX)]); return m; };
      return { vb, ib, n: idx.length, tex, foto, hacia };
    })();
    cache.set(id, pr); return pr;
  }

  function dibujar(m, c, alfa) {
    const asp = cv.width / cv.height;
    const fov = (movil && asp < 1 ? 84 : 72) * RAD * (c.zoom || 1);
    gl.uniformMatrix4fv(prog.mvp, false, mul(persp(fov, asp, .03, 80), vistaM(c)));
    gl.uniform1f(prog.a, alfa); gl.uniform1f(prog.expo, c.expo || 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.enableVertexAttribArray(prog.p); gl.vertexAttribPointer(prog.p, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(prog.uv); gl.vertexAttribPointer(prog.uv, 2, gl.FLOAT, false, 20, 12);
    gl.bindTexture(gl.TEXTURE_2D, m.tex);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
  }

  /* ---------------- cámara ---------------- */
  // Mirada final = mirada base + desplazamiento por el ratón; posición = paso del usuario + paralaje del ratón.
  function limitar(c, id = actual) {
    const L = A[id]?.limites; if (!L) return c;
    const asp = innerWidth / innerHeight, medV = ((movil && asp < 1 ? 84 : 72) / 2) * RAD, medH = Math.atan(Math.tan(medV) * asp);
    if (L.yaw) {
      const a = L.yaw[0] * RAD, b = L.yaw[1] * RAD, centro = (a + b) / 2, holgura = Math.max(0, (b - a) / 2 - medH * .75);
      const d = angDif(c.yaw, centro); if (Math.abs(d) > holgura) c.yaw = centro + Math.sign(d) * holgura;
    }
    if (L.pitch) {
      let lo = L.pitch[0] * RAD + medV * .7, hi = L.pitch[1] * RAD - medV * .7;
      if (lo > hi) lo = hi = (lo + hi) / 2;
      c.pitch = clamp(c.pitch, lo, hi);
    }
    return c;
  }
  function camaraFinal(base, conRaton = true) {
    const t = performance.now() / 1000, f = conRaton ? 1 : 0, deriva = reducido ? 0 : 1;
    const yaw = base.yaw + (hov.sx * .32 + Math.sin(t * .21) * .012 * deriva) * f;
    const pitch = clamp(base.pitch - (hov.sy * .2 - Math.sin(t * .17) * .008 * deriva) * f, -1.35, 1.35);
    const rx = Math.cos(base.yaw), rz = Math.sin(base.yaw);           // eje derecho de la mirada base
    const lado = hov.sx * .16 * f, alto = -hov.sy * .12 * f + Math.max(0, -hov.sy - .4) * .18 * f;
    return limitar({ yaw, pitch, x: base.x + rx * lado, y: base.y + alto, z: base.z + rz * lado, zoom: base.zoom, expo: base.expo });
  }

  function mover(dt) {
    const m = cache.get(actual)?.__v; if (!m) return;
    let avance = 0, giro = 0;
    if (teclas.has("w")) avance += 1; if (teclas.has("s")) avance -= 1;
    if (teclas.has("a")) giro -= 1; if (teclas.has("d")) giro += 1;
    cam.vy = lerp(cam.vy, giro * 1.05, .12); cam.yaw += cam.vy * dt;
    if (hov.activo && !arrastre && !tactil && Math.abs(hov.x) > .78 && !auto) cam.yaw += Math.sign(hov.x) * (Math.abs(hov.x) - .78) * 2.2 * dt; // giro continuo al acercarse al borde
    if (!arrastre) { cam.yaw += cam.vp * dt; cam.vp *= Math.pow(.04, dt); }                                          // inercia del arrastre
    limitar(cam);
    if (avance) intentarAvanzar(avance * 1.1 * dt, m);
    else empujeW = Math.max(0, empujeW - dt * 2);
  }
  function intentarAvanzar(paso, m) {
    const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const nx = cam.x + fx * paso, nz = cam.z + fz * paso, r = Math.hypot(nx, nz);
    const limite = Math.min(1.1, m.hacia(Math.atan2(nx, -nz)) * .5);
    if (r <= limite || paso < 0 && r < Math.hypot(cam.x, cam.z)) { cam.x = nx; cam.z = nz; empujeW = 0; return; }
    if (paso > 0) { empujeW += Math.abs(paso) * 3; if (empujeW > .45) { empujeW = 0; const s = salidaEnVista(); if (s) irA(s.a, s); else if (!(A[actual].salidas || []).length) irA(orden[(orden.indexOf(actual) + 1) % orden.length]); else aviso("Gira hacia una puerta o usa ‹ › para cambiar de ambiente"); } }
  }
  function salidaEnVista(margen = 34) {
    const yaw = camaraFinal(cam).yaw;
    let mejor = null, md = margen * RAD;
    for (const s of A[actual].salidas || []) { const d = Math.abs(angDif(yaw, s.yaw * RAD)); if (d < md) { md = d; mejor = s; } }
    return mejor;
  }

  /* ---------------- bucle ---------------- */
  let arrastre = null;
  function cuadro(now) {
    const dt = Math.min(.05, (now - ultimoT) / 1000); ultimoT = now;
    hov.sx = lerp(hov.sx, hov.x, 1 - Math.pow(.0009, dt)); hov.sy = lerp(hov.sy, hov.y, 1 - Math.pow(.0009, dt));
    if (!trans) mover(dt);
    if (auto && !trans) { cam.yaw += .32 * dt; cam.pitch = lerp(cam.pitch, Math.sin(now / 5200) * .1, .02); }
    if (!sinGL && !perdido) {
      const pr = Math.min(devicePixelRatio || 1, movil ? 2 : 1.75);
      const w = Math.round(cv.clientWidth * pr), h = Math.round(cv.clientHeight * pr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(.03, .035, .045, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (trans) pintarTransicion(now);
      else { const m = cache.get(actual)?.__v; if (m) dibujar(m, camaraFinal(cam), 1); }
    } else if (sinGL) pintar2d();
    pista();
    requestAnimationFrame(cuadro);
  }

  /* ---------------- transición entre ambientes ---------------- */
  async function irA(id, salida) {
    if (trans || id === actual || !A[id]) return;
    const mB = await usar(id), mA = cache.get(actual)?.__v;
    const destino = A[id];
    const yawSalida = salida ? salida.yaw * RAD : cam.yaw;
    const entrada = (salida?.entrada ?? destino.yaw_inicial ?? 0) * RAD;
    if (sinGL) { $("#escena").classList.add("fundido"); await new Promise((r) => setTimeout(r, 380)); actual = id; Object.assign(cam, { yaw: entrada, pitch: 0, x: 0, y: 0, z: 0 }); pintarUI(); requestAnimationFrame(() => $("#escena").classList.remove("fundido")); return; }
    const desde = { ...cam };
    trans = { t0: performance.now(), dur: reducido ? 300 : 1500, mA, mB, desde, yawSalida, entrada, id };
    $("#escena").classList.add("viajando");
  }
  function pintarTransicion(now) {
    const T = trans, p = clamp((now - T.t0) / T.dur, 0, 1), e = suave(p);
    // ambiente actual: gira hacia la puerta y avanza 1,4 m
    const g = suave(clamp(p / .45, 0, 1)), yawA = T.desde.yaw + angDif(T.yawSalida, T.desde.yaw) * g;
    const av = 1.4 * suave(clamp((p - .1) / .7, 0, 1));
    const cA = { ...T.desde, yaw: yawA, pitch: T.desde.pitch * (1 - g), x: T.desde.x + Math.sin(yawA) * av, z: T.desde.z - Math.cos(yawA) * av, zoom: 1 - .1 * e, expo: 1 + .25 * e };
    // nuevo ambiente: llega desde 1 m atrás
    const q = clamp((p - .35) / .65, 0, 1), eq = suave(q), atras = 1 - eq;
    const cB = { yaw: T.entrada, pitch: 0, x: -Math.sin(T.entrada) * atras, y: 0, z: Math.cos(T.entrada) * atras, zoom: 1 + .08 * atras, expo: 1 + .25 * atras };
    const fade = clamp((p - .35) / .45, 0, 1);
    if (T.mA) dibujar(T.mA, camaraFinal(cA, false), 1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (fade > 0) dibujar(T.mB, camaraFinal(cB, false), fade);
    if (p >= 1) {
      Object.assign(cam, { yaw: T.entrada, pitch: 0, x: 0, y: 0, z: 0, vy: 0, vp: 0 });
      actual = T.id; limitar(cam); trans = null; $("#escena").classList.remove("viajando");
      pintarUI(); precargar(actual); podar();
    }
  }
  async function usar(id) { const m = await preparar(id); if (cache.has(id)) { cache.get(id).__v = m; cache.get(id).__t = performance.now(); } return m; }
  function podar() {
    if (sinGL || cache.size <= MAX_CACHE) return;
    const vivos = new Set([actual, ...(A[actual].salidas || []).map((s) => s.a), orden[(orden.indexOf(actual) + 1) % orden.length]]);
    const resto = [...cache.entries()].filter(([id, p]) => !vivos.has(id) && p.__v).sort((a, b) => a[1].__t - b[1].__t);
    while (cache.size > MAX_CACHE && resto.length) {
      const [id, p] = resto.shift(), m = p.__v;
      gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); gl.deleteTexture(m.tex); cache.delete(id);
    }
  }
  const precargar = (id) => { const v = new Set((A[id].salidas || []).map((s) => s.a)); const i = orden.indexOf(id); v.add(orden[(i + 1) % orden.length]); v.add(orden[(i - 1 + orden.length) % orden.length]); v.forEach((x) => usar(x).catch(() => {})); };

  /* ---------------- interfaz ---------------- */
  const fmt = (n) => String(n).replace(".", ",");
  function pintarUI() {
    const a = A[actual], md = a.medidas || {};
    $("#nombre").textContent = a.nombre;
    $("#titulo-escena").classList.toggle("largo", a.nombre.length > 18);
    $("#medidas").textContent = M.mostrar_medidas && md.ancho ? `≈ ${fmt(md.ancho)} × ${fmt(md.largo)} m${md.alto ? ` · ${fmt(md.alto)} m de altura` : ""}` : "";
    $("#indice").textContent = `${String(orden.indexOf(actual) + 1).padStart(2, "0")} / ${String(orden.length).padStart(2, "0")}`;
    document.querySelectorAll("#ambientes button").forEach((b) => { const on = b.dataset.id === actual; b.classList.toggle("on", on); if (on) b.scrollIntoView({ block: "nearest", inline: "center", behavior: reducido ? "auto" : "smooth" }); });
    $("#titulo-escena").classList.remove("entra"); void $("#titulo-escena").offsetWidth; $("#titulo-escena").classList.add("entra");
  }
  let pistaPrev = "";
  function pista() {
    const s = trans ? null : salidaEnVista(24), el = $("#puerta");
    const txt = s ? A[s.a].nombre : "";
    if (txt === pistaPrev) return; pistaPrev = txt;
    el.hidden = !s; if (s) { el.querySelector("b").textContent = txt; el.onclick = () => irA(s.a, s); }
  }
  function aviso(t) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove("ver"), 2200); }
  const paso = (d) => irA(orden[(orden.indexOf(actual) + d + orden.length) % orden.length]);

  async function automatico() {
    const b = $("#auto");
    if (auto) { auto = null; b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); return; }
    auto = {}; b.classList.add("on"); b.setAttribute("aria-pressed", "true"); cerrarAyuda();
    while (auto) {
      const inicio = cam.yaw;
      while (auto && Math.abs(cam.yaw - inicio) < Math.PI * 1.15) await new Promise((r) => setTimeout(r, 120));
      if (!auto) break;
      paso(1);
      await new Promise((r) => setTimeout(r, 1800));
    }
  }
  function cerrarAyuda() { if (ayudaVista) return; ayudaVista = true; $("#ayuda").classList.add("fuera"); try { localStorage.setItem("dsp-r3d-ayuda", "1"); } catch {} }

  /* ---------------- modo compatible (sin WebGL): perspectiva real calculada en la CPU ---------------- */
  const r2 = { c: null, cx: null, src: null, id: null, w: 0, h: 0, dirs: null, img: null, ultimo: "" };
  function fuente2d(foto) {
    const c = document.createElement("canvas"); c.width = 2048; c.height = 1024;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(foto, 0, 0, 2048, 1024);
    return x.getImageData(0, 0, 2048, 1024).data;
  }
  function pintar2d() {
    const m = cache.get(actual)?.__v; if (!m) return;
    if (!r2.c) { r2.c = document.createElement("canvas"); r2.c.className = "lienzo2d"; $("#escena2d").appendChild(r2.c); r2.cx = r2.c.getContext("2d"); }
    if (r2.id !== actual) { r2.src = fuente2d(m.foto); r2.id = actual; r2.ultimo = ""; }
    const asp = innerWidth / innerHeight, h = Math.round(Math.min(540, 300 + 240 / Math.max(asp, 1))), w = Math.round(h * asp);
    if (r2.w !== w || r2.h !== h) {
      r2.w = r2.c.width = w; r2.h = r2.c.height = h; r2.img = r2.cx.createImageData(w, h); r2.ultimo = "";
      const f = (h / 2) / Math.tan((asp < 1 ? 84 : 72) * RAD / 2); r2.dirs = new Float32Array(w * h * 3);
      for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - w / 2 + .5, dy = -(y - h / 2 + .5), n = Math.hypot(dx, dy, f); r2.dirs[k++] = dx / n; r2.dirs[k++] = dy / n; r2.dirs[k++] = f / n; }
    }
    const c = camaraFinal(cam), clave = c.yaw.toFixed(4) + c.pitch.toFixed(4) + actual;
    if (clave === r2.ultimo) return; r2.ultimo = clave;
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const D = r2.dirs, S = r2.src, O = r2.img.data, n = w * h, TW = 2048, TH = 1024, I2P = 1 / (2 * Math.PI);
    for (let i = 0, k = 0, o = 0; i < n; i++, k += 3, o += 4) {
      const x = D[k], y0 = D[k + 1], z0 = D[k + 2];
      const y = y0 * cp + z0 * sp, z = -y0 * sp + z0 * cp;          // inclinar
      const X = x * cy + z * sy, Z = -x * sy + z * cy;              // girar
      const u = Math.atan2(X, Z) * I2P + .5, v = .5 - Math.asin(y < -1 ? -1 : y > 1 ? 1 : y) / Math.PI;
      const s = ((v * TH | 0) * TW + ((u * TW | 0) % TW)) * 4;
      O[o] = S[s]; O[o + 1] = S[s + 1]; O[o + 2] = S[s + 2]; O[o + 3] = 255;
    }
    r2.cx.putImageData(r2.img, 0, 0);
  }

  /* ---------------- entrada ---------------- */
  function entradas() {
    const esc = $("#escena");
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { hov.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); hov.y = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); hov.activo = !e.target.closest(".barra"); if (!hov.activo) { hov.x *= .4; hov.y *= .4; } }
      if (arrastre) {
        const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y; arrastre.x = e.clientX; arrastre.y = e.clientY;
        const k = (tactil ? 1.25 : .9) * (72 * RAD) / innerHeight;
        cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -1.2, 1.2); cam.vp = -dx * k / Math.max(.008, (performance.now() - arrastre.t) / 1000) * .35; arrastre.t = performance.now();
      }
    });
    esc.addEventListener("pointerdown", (e) => { if (e.button > 0) return; activo = true; arrastre = { x: e.clientX, y: e.clientY, t: performance.now() }; esc.setPointerCapture?.(e.pointerId); esc.classList.add("arrastrando"); cerrarAyuda(); if (auto) automatico(); });
    addEventListener("pointerup", () => { arrastre = null; esc.classList.remove("arrastrando"); });
    document.addEventListener("mouseleave", () => { hov.x = 0; hov.y = 0; hov.activo = false; });
    esc.addEventListener("wheel", (e) => { if (!activo) return; e.preventDefault(); cerrarAyuda(); const m = cache.get(actual)?.__v; if (m && !trans) intentarAvanzar(-e.deltaY * .0016, m); }, { passive: false });
    // pellizco en móvil = avanzar / retroceder
    let pinza = null;
    esc.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { pinza = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); arrastre = null; } }, { passive: true });
    esc.addEventListener("touchmove", (e) => { if (pinza && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); const m = cache.get(actual)?.__v; if (m) intentarAvanzar((d - pinza) * .006, m); pinza = d; } }, { passive: true });
    esc.addEventListener("touchend", () => (pinza = null), { passive: true });
    const MAPA = { w: "w", arrowup: "w", s: "s", arrowdown: "s", a: "a", arrowleft: "a", d: "d", arrowright: "d" };
    addEventListener("keydown", (e) => {
      if (e.target.closest("input,textarea")) return;
      const k = MAPA[e.key.toLowerCase()];
      if (k) { e.preventDefault(); teclas.add(k); cerrarAyuda(); if (auto) automatico(); return; }
      if (e.key === "Enter" && !$("#puerta").hidden) $("#puerta").click();
      if (e.key === "PageDown" || e.key === "]") paso(1);
      if (e.key === "PageUp" || e.key === "[") paso(-1);
      if (e.key.toLowerCase() === "f") pantalla();
    });
    addEventListener("keyup", (e) => { const k = MAPA[e.key.toLowerCase()]; if (k) teclas.delete(k); });
    addEventListener("blur", () => teclas.clear());
    $("#ambientes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { if (auto) automatico(); irA(b.dataset.id); } });
    $("#ant").onclick = () => paso(-1); $("#sig").onclick = () => paso(1);
    $("#auto").onclick = automatico; $("#pant").onclick = pantalla;
    $("#btnAyuda").onclick = () => { ayudaVista = false; $("#ayuda").classList.remove("fuera"); };
    $("#ayuda").onclick = cerrarAyuda;
  }
  const pantalla = () => {
    if (embebido) { const u = new URL(location.href); u.searchParams.delete("embed"); window.open(u.href, "_blank", "noopener"); return; }
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
  };

  /* ---------------- arranque ---------------- */
  async function iniciar() {
    M = await (await fetch(BASE + "manifiesto.json", { cache: "no-cache" })).json();
    M.ambientes.forEach((a) => { A[a.id] = a; orden.push(a.id); });
    actual = M.inicio && A[M.inicio] ? M.inicio : orden[0];
    sinGL = !iniciarGL();
    if (sinGL) { $("#lienzo").remove(); document.body.classList.add("sin-gl"); }
    $("#propiedad").textContent = M.titulo; $("#zona").textContent = M.subtitulo || "";
    document.title = `${M.titulo} · Recorrido inmersivo`;
    $("#ambientes").innerHTML = orden.map((id, i) => `<button type="button" data-id="${id}"><i>${String(i + 1).padStart(2, "0")}</i>${A[id].nombre}</button>`).join("");
    if (embebido) { document.body.classList.add("embebido"); ayudaVista = true; $("#ayuda").classList.add("fuera"); }
    if (tactil) {
      document.body.classList.add("tactil");
      const li = document.querySelectorAll(".ayuda li");
      const t = ["Arrastra con un dedo para mirar alrededor", "Pellizca para avanzar o retroceder", "Desliza la barra inferior para cambiar de ambiente", "Mira hacia una puerta y toca «Entrar a…»"];
      li.forEach((el, i) => { el.lastChild.textContent = t[i]; });
      li[1].querySelector(".g").innerHTML = "<kbd>⇱</kbd>"; li[2].querySelector(".g").innerHTML = "<kbd>‹ ›</kbd>";
    }
    entradas();
    await usar(actual);
    cam.yaw = (A[actual].yaw_inicial || 0) * RAD; limitar(cam);
    pintarUI(); precargar(actual);
    try { if (localStorage.getItem("dsp-r3d-ayuda")) { ayudaVista = true; $("#ayuda").classList.add("fuera"); } } catch {}
    $("#cargando").classList.add("fuera");
    requestAnimationFrame((t) => { ultimoT = t; cuadro(t); });
    if (params.has("auto")) automatico();
  }
  iniciar().catch((e) => { console.error(e); $("#cargando p").textContent = "No se pudo cargar el recorrido."; });
})();
