/* Despegue · Recorrido 3D desde fotos normales.
 * Cada foto se convierte en una superficie 3D con su mapa de profundidad (Depth Anything V2, calculado en local).
 * El ratón mueve la cámara con paralaje real; W/A/S/D y las flechas caminan entre las tomas del inmueble.
 * Sin librerías: WebGL 1 puro. Si el equipo no tiene WebGL, se usa un modo con paralaje 2D.
 */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const suave = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BASE = "media/";
  let M, T = {}, actual, cv, gl, prog, plano2d = false;
  const malla = new Map();          // id -> {buf, ibuf, n, tex, listo}
  const raton = { x: 0, y: 0, sx: 0, sy: 0 }, ocioso = { t: 0 };
  let anim = null, auto = null;

  /* ---------- Matemática mínima de matrices ---------- */
  const persp = (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const rotY = (r) => [Math.cos(r), 0, -Math.sin(r), 0, 0, 1, 0, 0, Math.sin(r), 0, Math.cos(r), 0, 0, 0, 0, 1];
  const rotX = (r) => [1, 0, 0, 0, 0, Math.cos(r), Math.sin(r), 0, 0, -Math.sin(r), Math.cos(r), 0, 0, 0, 0, 1];
  const tras = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  // Vista de una cámara en (x,y,z) que gira yaw (izq +) y pitch (arriba +): V = Rx(-p)·Ry(-y)·T(-pos)
  const vista = (c) => mul(rotX(-c.pitch), mul(rotY(-c.yaw), tras(-c.x, -c.y, -c.z)));

  /* ---------- WebGL ---------- */
  const VS = `attribute vec3 p;attribute vec2 uv;uniform mat4 mvp;varying vec2 v;void main(){v=uv;gl_Position=mvp*vec4(p,1.);}`;
  const FS = `precision mediump float;varying vec2 v;uniform sampler2D tex;uniform float a;uniform float luz;
    void main(){vec4 c=texture2D(tex,v);vec2 q=v-.5;float vig=1.-dot(q,q)*.35;gl_FragColor=vec4(c.rgb*vig*luz,a);}`;
  function iniciarGL() {
    cv = $("#lienzo");
    gl = cv.getContext("webgl", { antialias: true, alpha: false, premultipliedAlpha: false });
    if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    prog.p = gl.getAttribLocation(prog, "p"); prog.uv = gl.getAttribLocation(prog, "uv");
    prog.mvp = gl.getUniformLocation(prog, "mvp"); prog.a = gl.getUniformLocation(prog, "a"); prog.luz = gl.getUniformLocation(prog, "luz");
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.getExtension("OES_element_index_uint");
    return true;
  }
  const cargarImg = (src) => new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = mal; i.src = src; });

  // Superficie 3D: cada píxel de la foto se coloca a la distancia que indica su profundidad.
  async function preparar(id) {
    if (malla.has(id)) return malla.get(id);
    const pr = (async () => {
      const t = T[id];
      const [foto, prof] = await Promise.all([cargarImg(BASE + id + ".jpg"), cargarImg(BASE + id + "_d.png")]);
      if (plano2d) return { foto };
      const c = document.createElement("canvas"); c.width = prof.width; c.height = prof.height;
      const cx = c.getContext("2d"); cx.drawImage(prof, 0, 0); const D = cx.getImageData(0, 0, c.width, c.height).data;
      const asp = foto.width / foto.height, tx = Math.tan((t.fov || 70) * Math.PI / 360), ty = tx / asp;
      const NX = 200, NY = Math.round(200 / asp);
      const pos = new Float32Array((NX + 1) * (NY + 1) * 5);
      let k = 0;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, v = j / NY;
        const d = D[(Math.min(c.height - 1, Math.round(v * (c.height - 1))) * c.width + Math.min(c.width - 1, Math.round(u * (c.width - 1)))) * 4] / 255;
        const dist = 1 / lerp(.13, .62, Math.pow(d, 1.15));            // profundidad relativa -> distancia (1,6 m a 7,7 m)
        pos[k++] = (u * 2 - 1) * tx * dist; pos[k++] = (1 - v * 2) * ty * dist; pos[k++] = -dist; pos[k++] = u; pos[k++] = v;
      }
      const idx = new Uint32Array(NX * NY * 6); k = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c2 = a + NX + 1, d2 = c2 + 1;
        idx[k++] = a; idx[k++] = c2; idx[k++] = b; idx[k++] = b; idx[k++] = c2; idx[k++] = d2;
      }
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
      const ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, foto);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return { buf, ibuf, n: idx.length, tex, fov: t.fov || 70, asp, foto };
    })();
    malla.set(id, pr); return pr;
  }

  function dibujar(m, cam, alfa) {
    const asp = cv.width / cv.height;
    // El campo de visión de la cámara es algo menor que el de la foto para no ver los bordes al moverse.
    const fovH = (m.fov * Math.PI / 180) * .8 * cam.zoom, fovV = 2 * Math.atan(Math.tan(fovH / 2) / Math.max(asp, m.asp * .82));
    gl.uniformMatrix4fv(prog.mvp, false, new Float32Array(mul(persp(fovV, asp, .05, 60), vista(cam))));
    gl.uniform1f(prog.a, alfa); gl.uniform1f(prog.luz, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibuf);
    gl.enableVertexAttribArray(prog.p); gl.vertexAttribPointer(prog.p, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(prog.uv); gl.vertexAttribPointer(prog.uv, 2, gl.FLOAT, false, 20, 12);
    gl.bindTexture(gl.TEXTURE_2D, m.tex);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
  }

  /* ---------- Cámara: mirada del ratón + deriva cinematográfica + transiciones ---------- */
  const base = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, zoom: 1 });
  function camaraRaton(c, f = 1) {
    const t = performance.now() / 1000, deriva = reducido ? 0 : 1;
    c.yaw += (-raton.sx * .2 + Math.sin(t * .23) * .018 * deriva) * f;
    c.pitch += (-raton.sy * .12 + Math.sin(t * .17) * .01 * deriva) * f;
    c.x += (raton.sx * .22 + Math.sin(t * .19) * .05 * deriva) * f;
    c.y += (-raton.sy * .14) * f + (raton.sy < -.35 ? (-raton.sy - .35) * .3 : 0) * f;   // apuntar arriba: la cámara sube
    c.z += (-.06 - Math.sin(t * .11) * .05 * deriva) * f;
    return c;
  }
  const MOV = { // cámara de salida (A) y de llegada (B) para cada dirección
    w: { a: (e) => ({ z: -1.3 * e, zoom: 1 - .12 * e }), b: (e) => ({ z: 1.0 * (1 - e), zoom: 1 + .08 * (1 - e) }) },
    s: { a: (e) => ({ z: 1.0 * e }), b: (e) => ({ z: -1.2 * (1 - e) }) },
    a: { a: (e) => ({ yaw: .55 * e, x: -.35 * e }), b: (e) => ({ yaw: -.5 * (1 - e), x: .35 * (1 - e) }) },
    d: { a: (e) => ({ yaw: -.55 * e, x: .35 * e }), b: (e) => ({ yaw: .5 * (1 - e), x: -.35 * (1 - e) }) },
    arriba: { a: (e) => ({ pitch: .55 * e, y: .3 * e }), b: (e) => ({ pitch: -.5 * (1 - e), y: -.3 * (1 - e) }) },
    abajo: { a: (e) => ({ pitch: -.55 * e, y: -.3 * e }), b: (e) => ({ pitch: .5 * (1 - e), y: .3 * (1 - e) }) },
  };
  const sumar = (c, d) => { for (const k in d) c[k] = k === "zoom" ? c[k] * d[k] : c[k] + d[k]; return c; };

  function cuadro() {
    raton.sx = lerp(raton.sx, raton.x, .06); raton.sy = lerp(raton.sy, raton.y, .06);
    if (!plano2d) {
      const w = cv.clientWidth * Math.min(devicePixelRatio, 2), h = cv.clientHeight * Math.min(devicePixelRatio, 2);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(.04, .06, .12, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const mA = malla.get(actual)?.__v;
      if (anim) {
        const p = clamp((performance.now() - anim.t0) / anim.dur, 0, 1), e = suave(p), mov = MOV[anim.dir];
        const fade = clamp((p - .38) / .42, 0, 1);
        if (anim.mA) dibujar(anim.mA, sumar(camaraRaton(base()), mov.a(e)), 1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        if (anim.mB && fade > 0) dibujar(anim.mB, sumar(camaraRaton(base()), mov.b(e)), fade);
        if (p >= 1) { const fin = anim.fin; anim = null; fin(); }
      } else if (mA) dibujar(mA, camaraRaton(base()), 1);
    } else plano2dPintar();
    requestAnimationFrame(cuadro);
  }

  /* ---------- Navegación ---------- */
  async function ir(dir, destino) {
    destino ||= T[actual].enlaces?.[dir];
    if (!destino || anim) { if (!destino && !anim) aviso(dir === "w" ? "No hay paso hacia adelante desde aquí" : "No hay más tomas en esa dirección"); return false; }
    const mB = await usar(destino);
    const mA = malla.get(actual)?.__v;
    if (plano2d) { plano2dIr(destino, dir); return true; }
    await new Promise((fin) => { anim = { t0: performance.now(), dur: reducido ? 250 : (dir === "w" || dir === "s" ? 1500 : 1150), dir, mA, mB, fin }; });
    actual = destino; pintarUI();
    precargar(destino);
    return true;
  }
  async function usar(id) { const m = await preparar(id); malla.get(id).__v = m; return m; }
  const precargar = (id) => Object.values(T[id].enlaces || {}).forEach((e) => usar(e).catch(() => {}));

  function pintarUI() {
    const t = T[actual], en = t.enlaces || {};
    $("#ambiente").textContent = t.ambiente; $("#vista").textContent = t.vista;
    const nombre = (id) => id ? (T[id].ambiente === t.ambiente ? T[id].vista : T[id].ambiente) : "";
    for (const k of ["w", "s", "a", "d", "arriba", "abajo"]) {
      const b = $(`[data-ir="${k}"]`); if (!b) continue;
      b.hidden = !en[k]; b.querySelector("span").textContent = nombre(en[k]);
    }
    document.querySelectorAll("#ambientes button").forEach((b) => b.classList.toggle("on", b.dataset.amb === t.ambiente));
  }
  function aviso(txt) { const a = $("#aviso"); a.textContent = txt; a.classList.add("ver"); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove("ver"), 1700); }

  // Recorrido automático (modo video): sigue la ruta del inmueble con movimientos de cámara.
  async function automatico() {
    if (auto) { auto = null; $("#auto").classList.remove("on"); $("#auto").innerHTML = "▶ Recorrido automático"; return; }
    auto = {}; $("#auto").classList.add("on"); $("#auto").innerHTML = "❚❚ Pausar";
    const ruta = M.ruta || M.tomas.map((t) => t.id);
    let i = Math.max(0, ruta.indexOf(actual));
    while (auto) {
      await new Promise((r) => setTimeout(r, 2600));
      if (!auto) break;
      i = (i + 1) % ruta.length;
      const sig = ruta[i], dir = Object.entries(T[actual].enlaces || {}).find(([, v]) => v === sig)?.[0] || "w";
      await ir(dir, sig);
    }
  }

  /* ---------- Modo sin WebGL: paralaje 2D ---------- */
  let capa2d = null;
  function plano2dPintar() {
    if (!capa2d) return;
    const x = -raton.sx * 30, y = -raton.sy * 18, t = performance.now() / 1000;
    capa2d.style.transform = `translate(${x + Math.sin(t * .2) * 6}px,${y}px) scale(1.12)`;
  }
  async function plano2dIr(id, dir) {
    const m = await preparar(id);
    const nueva = document.createElement("img"); nueva.className = "foto2d"; nueva.src = m.foto.src; nueva.style.opacity = 0;
    $("#escena2d").append(nueva);
    const sale = { w: "scale(1.5)", s: "scale(.9)", a: "translateX(12%) scale(1.15)", d: "translateX(-12%) scale(1.15)", arriba: "translateY(12%) scale(1.15)", abajo: "translateY(-12%) scale(1.15)" }[dir];
    if (capa2d) { capa2d.style.transition = "transform .8s ease-in, opacity .8s"; capa2d.style.transform = sale; capa2d.style.opacity = 0; }
    await new Promise((r) => setTimeout(r, 380));
    nueva.style.transition = "opacity .7s"; nueva.style.opacity = 1;
    const vieja = capa2d; capa2d = nueva; setTimeout(() => vieja?.remove(), 900);
    actual = id; pintarUI();
  }

  /* ---------- Arranque ---------- */
  async function iniciar() {
    M = await (await fetch(BASE + "manifiesto.json")).json();
    M.tomas.forEach((t) => (T[t.id] = t)); actual = M.inicio;
    plano2d = !iniciarGL();
    if (plano2d) { $("#lienzo").remove(); aviso("Modo compatible: activa la aceleración por hardware para la vista 3D."); }
    const amb = [...new Set(M.tomas.map((t) => t.ambiente))];
    $("#ambientes").innerHTML = amb.map((a) => `<button data-amb="${a}">${a}</button>`).join("");
    $("#ambientes").onclick = (e) => { const b = e.target.closest("button"); if (!b || T[actual].ambiente === b.dataset.amb) return;
      ir("w", M.tomas.find((t) => t.ambiente === b.dataset.amb && /centro/i.test(t.vista))?.id || M.tomas.find((t) => t.ambiente === b.dataset.amb).id); };
    $("#cargaTxt").textContent = `${amb.length} ambientes · ${M.tomas.length} tomas`;
    document.title = `Recorrido 3D — ${M.titulo}`;
    const m0 = await usar(actual);
    if (plano2d) { capa2d = document.createElement("img"); capa2d.className = "foto2d"; capa2d.src = m0.foto.src; $("#escena2d").append(capa2d); }
    pintarUI(); precargar(actual);
    $("#cargando").classList.add("fuera");
    requestAnimationFrame(cuadro);
    // Entrada al ratón: la posición del puntero (o el arrastre en pantallas táctiles) mueve la cámara.
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { raton.x = e.clientX / innerWidth * 2 - 1; raton.y = e.clientY / innerHeight * 2 - 1; } });
    let toque = null;
    addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" && !e.target.closest("button,a")) toque = [e.clientX, e.clientY, raton.x, raton.y]; });
    addEventListener("pointermove", (e) => { if (toque && e.pointerType !== "mouse") { raton.x = clamp(toque[2] - (e.clientX - toque[0]) / innerWidth * 2.4, -1, 1); raton.y = clamp(toque[3] - (e.clientY - toque[1]) / innerHeight * 2.4, -1, 1); } });
    addEventListener("pointerup", () => (toque = null));
    document.addEventListener("mouseleave", () => { raton.x = 0; raton.y = 0; });
    addEventListener("keydown", (e) => {
      const k = { w: "w", arrowup: "w", s: "s", arrowdown: "s", a: "a", arrowleft: "a", d: "d", arrowright: "d", q: "arriba", e: "abajo", pageup: "arriba", pagedown: "abajo" }[e.key.toLowerCase()];
      if (!k || e.repeat) return; e.preventDefault();
      if (k === "w" && !T[actual].enlaces?.w && T[actual].enlaces?.arriba && raton.y < -.4) return ir("arriba");
      ir(k);
    });
    document.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => ir(b.dataset.ir)));
    $("#auto").onclick = automatico;
    $("#pantalla").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  }
  iniciar().catch((e) => { console.error(e); $("#cargando p").textContent = "No se pudo cargar el recorrido."; });
})();
