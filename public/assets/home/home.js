// Despegue Labs · interacciones de la home.
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const body = document.body;
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finoPuntero = matchMedia("(pointer: fine)").matches;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------- Intro con cuenta regresiva (una vez por sesión) ---------- */
  let vista = false;
  try { vista = sessionStorage.getItem("dl-intro") === "1"; } catch (e) {}
  const arrancar = () => body.classList.add("listo");
  if (vista || reducido) { body.classList.add("sin-intro"); requestAnimationFrame(arrancar); }
  else {
    setTimeout(arrancar, 1400);
    try { sessionStorage.setItem("dl-intro", "1"); } catch (e) {}
  }
  body.classList.remove("cargando");

  /* ---------- Campo de estrellas (canvas) ---------- */
  const lienzo = $("#estrellas"), ctx = lienzo.getContext("2d");
  let W = 0, H = 0, dpr = 1, estrellas = [], velExtra = 0, ultimoScroll = scrollY;
  const raton = { x: 0, y: 0, sx: 0, sy: 0 };
  function medir() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    lienzo.width = W * dpr; lienzo.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(900, (W * H) / 2200));
    estrellas = Array.from({ length: n }, () => nueva(true));
  }
  function nueva(inicio) {
    const r = Math.random();
    return {
      x: (Math.random() - .5) * 2, y: (Math.random() - .5) * 2,
      z: inicio ? Math.random() : 1, pz: 0,
      c: r < .08 ? "252,207,0" : r < .14 ? "143,168,240" : r < .17 ? "224,33,63" : "238,241,250",
    };
  }
  function dibujar() {
    const vel = 0.0009 + velExtra;
    velExtra *= 0.92;
    raton.sx = lerp(raton.sx, raton.x, .05); raton.sy = lerp(raton.sy, raton.y, .05);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2 - raton.sx * 40, cy = H / 2 - raton.sy * 40, f = Math.max(W, H) * .6;
    for (const s of estrellas) {
      s.pz = s.z; s.z -= vel;
      if (s.z <= 0.02) { Object.assign(s, nueva(false)); s.pz = s.z; continue; }
      const x = cx + (s.x / s.z) * f, y = cy + (s.y / s.z) * f;
      if (x < -50 || x > W + 50 || y < -50 || y > H + 50) { Object.assign(s, nueva(false)); s.pz = s.z; continue; }
      const px = cx + (s.x / s.pz) * f, py = cy + (s.y / s.pz) * f;
      const a = clamp(1.15 - s.z), t = (1 - s.z) * 1.8 + .25;
      ctx.strokeStyle = `rgba(${s.c},${a})`; ctx.lineWidth = t; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x + .01, y + .01); ctx.stroke();
    }
    if (!document.hidden) requestAnimationFrame(dibujar);
  }
  medir();
  addEventListener("resize", () => { clearTimeout(medir.t); medir.t = setTimeout(medir, 150); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !reducido) requestAnimationFrame(dibujar); });
  if (reducido) { velExtra = 0; dibujar(); } else requestAnimationFrame(dibujar);

  /* ---------- Luz que sigue al cursor + parallax ---------- */
  const luz = $(".cursor-luz");
  let lx = -999, ly = -999, tx = -999, ty = -999;
  addEventListener("pointermove", (e) => {
    tx = e.clientX; ty = e.clientY;
    raton.x = e.clientX / innerWidth - .5; raton.y = e.clientY / innerHeight - .5;
  }, { passive: true });
  if (finoPuntero && !reducido) {
    (function seguir() {
      lx = lerp(lx, tx, .12); ly = lerp(ly, ty, .12);
      luz.style.transform = `translate3d(${lx}px,${ly}px,0)`;
      requestAnimationFrame(seguir);
    })();
  } else luz.style.display = "none";

  /* ---------- Cabecera: menú, móvil y ocultar al bajar ---------- */
  const cab = $(".cab");
  $$(".desplegable > button").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const a = b.parentElement.classList.toggle("abierto");
    b.setAttribute("aria-expanded", a);
  }));
  document.addEventListener("click", () => $$(".desplegable.abierto").forEach((d) => {
    d.classList.remove("abierto"); $("button", d).setAttribute("aria-expanded", "false");
  }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.click(); });
  const ham = $(".hamburguesa");
  ham.addEventListener("click", (e) => {
    e.stopPropagation();
    const a = cab.classList.toggle("abierta"); ham.setAttribute("aria-expanded", a);
  });
  $$(".menu a").forEach((a) => a.addEventListener("click", () => cab.classList.remove("abierta")));

  /* ---------- Palabra rotativa con efecto de descifrado ---------- */
  const rota = $(".rota");
  if (rota) {
    const palabras = rota.dataset.palabras.split("|");
    let i = 0;
    const pintar = (txt, cls) => { rota.innerHTML = [...txt].map((c) => `<span class="c ${cls || ""}">${c === " " ? "&nbsp;" : c}</span>`).join(""); };
    pintar(palabras[0]);
    const signos = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ#%&*+<>/";
    const cambiar = () => {
      const sig = palabras[(i = (i + 1) % palabras.length)];
      $$(".c", rota).forEach((c, k) => setTimeout(() => c.classList.add("sale"), k * 25));
      setTimeout(() => {
        pintar(sig, "entra");
        $$(".c", rota).forEach((c, k) => {
          const real = c.innerHTML; let n = 0;
          setTimeout(() => {
            c.classList.remove("entra");
            const iv = setInterval(() => {
              c.textContent = signos[(Math.random() * signos.length) | 0].toLowerCase();
              if (++n > 4) { clearInterval(iv); c.innerHTML = real; }
            }, 40);
          }, k * 35);
        });
      }, 380);
    };
    if (!reducido) setInterval(cambiar, 3200);
  }

  /* ---------- Botones magnéticos ---------- */
  if (finoPuntero && !reducido) $$(".iman").forEach((b) => {
    b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--mx", ((e.clientX - r.left - r.width / 2) * .22) + "px");
      b.style.setProperty("--my", ((e.clientY - r.top - r.height / 2) * .3) + "px");
    });
    b.addEventListener("pointerleave", () => { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); });
  });

  /* ---------- Foco de luz e inclinación 3D en tarjetas ---------- */
  $$(".foco").forEach((t) => t.addEventListener("pointermove", (e) => {
    const r = t.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    t.style.setProperty("--x", x + "px"); t.style.setProperty("--y", y + "px");
    if (finoPuntero && !reducido && t.classList.contains("inclina")) {
      t.style.setProperty("--rx", ((y / r.height - .5) * -6) + "deg");
      t.style.setProperty("--ry", ((x / r.width - .5) * 8) + "deg");
    }
  }));
  $$(".inclina").forEach((t) => t.addEventListener("pointerleave", () => { t.style.setProperty("--rx", "0deg"); t.style.setProperty("--ry", "0deg"); }));

  // Insignia del héroe sigue al ratón
  const insignia = $(".insignia");
  if (finoPuntero && !reducido && insignia) addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    insignia.style.transform = `rotateY(${x * 18}deg) rotateX(${-y * 14}deg)`;
  }, { passive: true });

  /* ---------- Texto dividido en palabras ---------- */
  const dividir = (el, clave = []) => {
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w, k) => {
      const esClave = clave.some((c) => w.toLowerCase().startsWith(c));
      return `<span class="p${esClave ? " clave" : ""}" style="transition-delay:${k * 0.035}s">${w}</span>`;
    }).join(" ");
  };
  $$(".dividir").forEach((el) => dividir(el));
  const manifiesto = $("#manifiesto");
  dividir(manifiesto, ["despegue", "inteligencia", "artificial", "ventas"]);
  $$(".p", manifiesto).forEach((p) => (p.style.transitionDelay = "0s"));

  /* ---------- Apariciones al entrar en pantalla ---------- */
  const obs = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add("visto");
    obs.unobserve(en.target);
    if (en.target.classList.contains("cifras")) contar();
    if (en.target.id === "consola") agente();
  }), { threshold: .25 });
  $$(".revela:not(.hero .revela), .dividir, .bento, .cifras, #consola").forEach((el) => obs.observe(el));

  /* ---------- Contadores ---------- */
  function contar() {
    $$(".cifra b").forEach((b) => {
      const fin = +b.dataset.hasta, ini = performance.now(), dur = 1600;
      (function paso(t) {
        const p = clamp((t - ini) / dur), e = 1 - Math.pow(1 - p, 4);
        b.textContent = Math.round(fin * e);
        if (p < 1) requestAnimationFrame(paso);
      })(ini);
    });
  }

  /* ---------- Consola del agente IA ---------- */
  const guion = [
    ["yo", "› Nueva captación: Penthouse en Altamira · 24 fotos"],
    ["", "  Analizando fotos y ordenando escenas…", 900],
    ["prog", "  Editando video vertical", 1500],
    ["ok", "  ✓ Video listo · 0:42 · con precio y datos del asesor"],
    ["ok", "  ✓ Recorrido 360° publicado"],
    ["ok", "  ✓ Landing en vivo · despegue.io/l/pent-altamira"],
    ["yo", "› Seguimiento de clientes"],
    ["", "  18 contactos interesados en Altamira…", 800],
    ["ok", "  ✓ 18 correos personalizados enviados"],
    ["am", "  ★ María G. pidió visita · agendada jue 10:00 en Google Calendar"],
    ["am", "  ★ Nueva oferta: US$ 372.000 · esperando tu aprobación"],
    ["yo", "› Resumen: 3 h de trabajo ahorradas hoy"],
  ];
  function agente() {
    const caja = $("#consola");
    let k = 0;
    const max = 13;
    const linea = () => {
      if (k >= guion.length) { setTimeout(() => { caja.innerHTML = ""; k = 0; linea(); }, 3500); return; }
      const [tipo, txt, espera] = guion[k++];
      $$(".cur", caja).forEach((c) => c.classList.remove("cur"));
      const d = document.createElement("div");
      d.className = "l cur " + (tipo === "prog" ? "" : tipo);
      if (tipo === "prog") {
        d.innerHTML = txt + '<span class="prog"><i></i></span><span class="pct">0%</span>';
        caja.appendChild(d);
        requestAnimationFrame(() => requestAnimationFrame(() => ($("i", d).style.width = "100%")));
        let p = 0; const iv = setInterval(() => { p = Math.min(100, p + 7); $(".pct", d).textContent = p + "%"; if (p >= 100) clearInterval(iv); }, 95);
      } else {
        d.textContent = "";
        caja.appendChild(d);
        let c = 0; const iv = setInterval(() => { d.textContent = txt.slice(0, (c += 2)); if (c >= txt.length) clearInterval(iv); }, 14);
        if (tipo && tipo !== "yo") blip(tipo === "am" ? 1320 : 990, .04);
      }
      while (caja.children.length > max) caja.firstChild.remove();
      setTimeout(linea, (espera || 0) + 520 + txt.length * 7);
    };
    linea();
  }

  /* ---------- Desplazamiento: secuencia, vitrina, manifiesto, cabecera ---------- */
  const sec = $("#secuencia"), ruta = $("#ruta"), cohete = $("#cohete"), tc = $("#tcuenta"), barra = $("#secbar");
  const pasos = $$(".paso"), hitos = $$(".hitos circle");
  const largo = ruta.getTotalLength();
  ruta.style.strokeDasharray = largo; ruta.style.strokeDashoffset = largo;
  const pantalla = $("#pantalla"), telefono = $("#telefono"), escena = $(".escena");
  const palabrasM = $$(".p", manifiesto);
  let ultimoY = scrollY, pendiente = false;

  function alDesplazar() {
    pendiente = false;
    const y = scrollY, vh = innerHeight;
    // Cabecera
    cab.classList.toggle("oculta", y > ultimoY && y > 400 && !cab.classList.contains("abierta"));
    ultimoY = y;
    // Velocidad de estrellas
    velExtra = Math.min(.02, velExtra + Math.abs(y - ultimoScroll) * .00004); ultimoScroll = y;
    // Secuencia de lanzamiento
    const r = sec.getBoundingClientRect();
    const p = clamp(-r.top / (r.height - vh));
    ruta.style.strokeDashoffset = largo * (1 - p);
    const pt = ruta.getPointAtLength(largo * p), pt2 = ruta.getPointAtLength(Math.min(largo, largo * p + 2));
    const ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI;
    cohete.setAttribute("transform", `translate(${pt.x},${pt.y}) rotate(${ang + 45})`);
    const idx = Math.min(3, Math.floor(p * 4 + .0001));
    tc.textContent = "0" + Math.max(0, 3 - idx);
    pasos.forEach((el, i) => el.classList.toggle("activo", i === idx));
    hitos.forEach((h, i) => h.classList.toggle("on", p >= i / 3 - .001));
    barra.style.transform = `scaleX(${p})`;
    // Vitrina: la pantalla se endereza al entrar
    const re = escena.getBoundingClientRect();
    const q = clamp(1 - (re.top - vh * .15) / (vh * .75));
    pantalla.style.setProperty("--rot", (24 * (1 - q)) + "deg");
    pantalla.style.setProperty("--esc", .88 + .12 * q);
    telefono.style.setProperty("--ty", (140 - 200 * q) + "px");
    // Manifiesto palabra por palabra
    const rm = manifiesto.getBoundingClientRect();
    const m = clamp((vh * .82 - rm.top) / (rm.height + vh * .35));
    const n = Math.round(m * palabrasM.length);
    palabrasM.forEach((w, i) => w.classList.toggle("on", i < n));
  }
  addEventListener("scroll", () => { if (!pendiente) { pendiente = true; requestAnimationFrame(alDesplazar); } }, { passive: true });
  addEventListener("resize", alDesplazar);
  alDesplazar();

  /* ---------- Sonido ambiental generado (Web Audio, sin archivos) ---------- */
  let audio = null, sonidoOn = false;
  const btnSon = $(".sonido");
  function crearAudio() {
    // Canción generativa original: Am – F – C – G a 92 BPM (pad, arpegio, bajo y percusión suave).
    const A = new (window.AudioContext || window.webkitAudioContext)();
    const master = A.createGain(); master.gain.value = 0;
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(A.destination);
    // Reverberación sintética
    const rev = A.createConvolver(), largo = A.sampleRate * 3, ir = A.createBuffer(2, largo, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 2.6); }
    rev.buffer = ir; const revG = A.createGain(); revG.gain.value = .45; rev.connect(revG); revG.connect(master);
    const eco = A.createDelay(1); eco.delayTime.value = 60 / 92 * .75; const ecoG = A.createGain(); ecoG.gain.value = .32;
    eco.connect(ecoG); ecoG.connect(eco); ecoG.connect(master); ecoG.connect(rev);
    const ruido = A.createBuffer(1, A.sampleRate, A.sampleRate); { const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const acordes = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
    const raices = [45, 41, 48, 43];
    const paso = 60 / 92 / 4;
    const nota = (f, t, dur, tipo, vol, destino, ataque = .01, corte = 2400) => {
      const o = A.createOscillator(), g = A.createGain(), lp = A.createBiquadFilter();
      o.type = tipo; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = corte;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(lp); lp.connect(g); destino.forEach((d) => g.connect(d)); o.start(t); o.stop(t + dur + .05);
    };
    const bombo = (t) => {
      const o = A.createOscillator(), g = A.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .18);
      g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + .4);
    };
    const plato = (t, v) => {
      const s = A.createBufferSource(), hp = A.createBiquadFilter(), g = A.createGain();
      s.buffer = ruido; hp.type = "highpass"; hp.frequency.value = 7500;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .06);
      s.connect(hp); hp.connect(g); g.connect(master); s.start(t, Math.random() * .5, .08);
    };
    let n = 0, siguiente = A.currentTime + .1;
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    function programar(i, t) {
      const compas = Math.floor(i / 16), c = compas % 4, s = i % 16, ciclo = Math.floor(compas / 4);
      const ac = acordes[c];
      if (s === 0) ac.forEach((m) => nota(hz(m), t, paso * 17, "sawtooth", .035, [master, rev], .9, 1100));
      if (s === 0 || s === 6 || s === 10) nota(hz(raices[c]), t, paso * 5, "sine", .26, [master], .02, 600);
      if (ciclo >= 1 && s % 2 === 0) nota(hz(ac[arp[(s / 2) % 8]] + 12 + (ciclo % 2 ? 12 : 0)), t, paso * 3, "triangle", .07, [master, eco], .005, 3200);
      if (ciclo >= 2) { if (s === 0 || s === 8) bombo(t); if (s % 4 === 2) plato(t, .05); }
      if (ciclo >= 2 && c === 3 && s === 12) nota(hz(ac[2] + 24), t, paso * 6, "sine", .05, [eco, rev], .01, 5000);
    }
    const reloj = setInterval(() => {
      if (A.state !== "running") return;
      while (siguiente < A.currentTime + .15) { programar(n++, siguiente); siguiente += paso; }
    }, 25);
    return { A, master, reloj };
  }
  function blip(f = 880, vol = .05) {
    if (!sonidoOn || !audio) return;
    const { A } = audio, o = A.createOscillator(), g = A.createGain(), t = A.currentTime;
    o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + .12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
    o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + .3);
  }
  function rugido() {
    if (!sonidoOn || !audio) return;
    const { A } = audio, t = A.currentTime, len = A.sampleRate * 3;
    const buf = A.createBuffer(1, len, A.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = A.createBufferSource(); src.buffer = buf;
    const lp = A.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(2400, t + 1.6);
    const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .5); g.gain.exponentialRampToValueAtTime(.001, t + 3);
    const sub = A.createOscillator(), sg = A.createGain(); sub.frequency.setValueAtTime(48, t); sub.frequency.exponentialRampToValueAtTime(30, t + 2.5);
    sg.gain.setValueAtTime(.4, t); sg.gain.exponentialRampToValueAtTime(.001, t + 2.8);
    src.connect(lp); lp.connect(g); g.connect(A.destination); sub.connect(sg); sg.connect(A.destination);
    src.start(t); sub.start(t); sub.stop(t + 3);
  }
  const aviso = document.createElement("div");
  aviso.className = "aviso-musica"; aviso.setAttribute("role", "status");
  aviso.innerHTML = '<span class="ondas"><i></i><i></i><i></i><i></i></span><span class="txt">Estás escuchando el ambiente de Despegue.</span><button type="button">Apagar música</button><button type="button" class="x" aria-label="Cerrar aviso">×</button>';
  document.body.appendChild(aviso);
  const txtAviso = $(".txt", aviso), btnAviso = $("button", aviso);
  let apagadaPorUsuario = false;
  try { apagadaPorUsuario = localStorage.getItem("dl-musica") === "off"; } catch (e) {}
  function fijarSonido(on, manual) {
    if (on && !audio) audio = crearAudio();
    if (!audio) return;
    sonidoOn = on;
    if (on) audio.A.resume();
    const t = audio.A.currentTime;
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setValueAtTime(audio.master.gain.value, t);
    audio.master.gain.linearRampToValueAtTime(on ? .5 : 0, t + (on ? 2.5 : .6));
    btnSon.setAttribute("aria-pressed", on);
    btnSon.setAttribute("aria-label", on ? "Apagar música" : "Encender música");
    btnAviso.textContent = on ? "Apagar música" : "Encender música";
    txtAviso.textContent = on ? "Estás escuchando el ambiente de Despegue." : "Música apagada.";
    aviso.classList.toggle("sonando", on);
    if (manual) { try { localStorage.setItem("dl-musica", on ? "on" : "off"); } catch (e) {} }
  }
  btnSon.addEventListener("click", () => fijarSonido(!sonidoOn, true));
  btnAviso.addEventListener("click", (e) => { e.stopPropagation(); fijarSonido(!sonidoOn, true); });
  $(".x", aviso).addEventListener("click", (e) => { e.stopPropagation(); aviso.classList.remove("visible"); });
  // Arranque automático: el navegador solo permite sonar tras la primera interacción del visitante.
  if (!apagadaPorUsuario && !reducido) {
    setTimeout(() => {
      fijarSonido(true, false);
      aviso.classList.add("visible");
      if (audio.A.state !== "running") {
        txtAviso.textContent = "La música empieza con tu primer toque.";
        const empezar = (e) => {
          if (e && aviso.contains(e.target)) return;
          if (sonidoOn) audio.A.resume().then(() => { if (sonidoOn) txtAviso.textContent = "Estás escuchando el ambiente de Despegue."; });
          ["pointerdown", "keydown", "touchend"].forEach((ev) => removeEventListener(ev, empezar, true));
        };
        ["pointerdown", "keydown", "touchend"].forEach((ev) => addEventListener(ev, empezar, true));
      }
      setTimeout(() => aviso.classList.add("compacto"), 9000);
    }, vista ? 300 : 1500);
  }
  $$(".btn, .tarjeta, .menu a, .desplegable > button").forEach((el) => el.addEventListener("pointerenter", () => blip(1046, .025)));

  /* ---------- Botón "Iniciar despegue" ---------- */
  const lanzar = $("#lanzar"), cuenta = $(".cuenta-final");
  lanzar.addEventListener("click", () => {
    if (lanzar.disabled) return;
    lanzar.disabled = true;
    const destino = "/marketing/";
    if (reducido) { location.href = destino; return; }
    let n = 3;
    const tic = () => {
      cuenta.textContent = n; blip(n ? 660 : 1320, .07);
      if (n-- > 0) return setTimeout(tic, 520);
      cuenta.textContent = "";
      despegar(destino);
    };
    tic();
  });
  function despegar(destino) {
    rugido();
    body.classList.add("temblor");
    velExtra = .06;
    const r = lanzar.getBoundingClientRect();
    const img = new Image(); img.src = "/assets/home/logo-256.webp"; img.className = "cohete-vuelo"; img.alt = "";
    img.style.left = (r.left + r.width / 2 - 60) + "px"; img.style.top = (r.top - 130) + "px";
    const flash = document.createElement("div"); flash.className = "destello";
    body.append(flash, img);
    img.animate([
      { transform: "translate(0,0) scale(1) rotate(0deg)" },
      { transform: "translate(0,12px) scale(1.05) rotate(-6deg)", offset: .25 },
      { transform: `translate(${innerWidth * .4}px,${-innerHeight * 1.3}px) scale(.4) rotate(20deg)` },
    ], { duration: 1700, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards" });
    flash.animate([{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: 0 }], { duration: 1500, fill: "forwards" });
    setTimeout(() => body.classList.remove("temblor"), 1300);
    setTimeout(() => { location.href = destino; }, 1750);
  }
  addEventListener("pageshow", () => { lanzar.disabled = false; $$(".cohete-vuelo,.destello").forEach((e) => e.remove()); });

  const anio = $("#anio"); if (anio) anio.textContent = new Date().getFullYear();
})();

/* ---------- Formulario de captación de leads ---------- */
(() => {
  const f = document.getElementById("form-lead");
  if (!f) return;
  const estado = f.querySelector(".estado");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    let ok = true;
    f.querySelectorAll(".campo").forEach((c) => {
      const el = c.querySelector("input,select,textarea");
      const mal = el.required && (!el.value.trim() || (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value)));
      c.classList.toggle("error", mal); if (mal) ok = false;
    });
    const acepto = f.elements.acepto;
    f.querySelector(".consent").classList.toggle("error", !acepto.checked);
    if (!acepto.checked) ok = false;
    if (!ok) { estado.className = "estado mal"; estado.textContent = "Revisa los campos marcados."; return; }
    const datos = Object.fromEntries(new FormData(f));
    datos.origen = "despegue.io"; datos.fecha = new Date().toISOString();
    const endpoint = f.dataset.endpoint;
    try {
      if (endpoint) {
        const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
        if (!r.ok) throw new Error(r.status);
        estado.className = "estado ok"; estado.textContent = "¡Listo! Te contactaremos en menos de 24 horas hábiles.";
      } else {
        // Mientras se conecta el CRM, el lead se envía por correo para no perderlo.
        const cuerpo = `Nombre: ${datos.nombre}\nEmpresa: ${datos.empresa || "-"}\nCorreo: ${datos.correo}\nWhatsApp: ${datos.telefono || "-"}\nInterés: ${datos.interes}\n\n${datos.mensaje || ""}`;
        location.href = `mailto:${f.dataset.correo}?subject=${encodeURIComponent("Solicitud de demo · " + datos.interes)}&body=${encodeURIComponent(cuerpo)}`;
        estado.className = "estado ok"; estado.textContent = "Se abrió tu correo con la solicitud lista: solo pulsa «Enviar».";
      }
      f.classList.add("enviado");
    } catch (err) {
      estado.className = "estado mal"; estado.textContent = "No pudimos enviar tu solicitud. Inténtalo de nuevo en un momento.";
    }
  });
})();
