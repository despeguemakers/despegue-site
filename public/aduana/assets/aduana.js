// Despegue Aduana · landing comercial. Misma plantilla y misma narrativa por desplazamiento que Despegue Inmobiliario (regla R5).
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fino = matchMedia("(pointer: fine)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const tramo = (p, a, b) => clamp((p - a) / (b - a));
  const suave = (t) => 1 - Math.pow(1 - t, 3);

  requestAnimationFrame(() => document.body.classList.add("listo"));

  // Fotos remotas: si alguna no carga, se oculta y queda el fondo de marca.
  $$("img").forEach((i) => i.addEventListener("error", () => (i.style.visibility = "hidden"), { once: true }));

  /* Cabecera y menú móvil */
  const cab = $(".cab"), ham = $(".hamburguesa");
  ham.addEventListener("click", () => { const a = cab.classList.toggle("abierta"); ham.setAttribute("aria-expanded", a); });
  $$(".menu a").forEach((a) => a.addEventListener("click", () => cab.classList.remove("abierta")));

  /* Apariciones */
  const obs = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("visto"); obs.unobserve(e.target);
    if (e.target.classList.contains("plano")) contar();
  }), { threshold: .2 });
  $$(".revela:not(.umbral .revela), .plano").forEach((el) => obs.observe(el));
  $$("#planoSvg path").forEach((p) => p.style.setProperty("--l", Math.ceil(p.getTotalLength())));

  function contar() {
    $$(".cifra b").forEach((b) => {
      const fin = +b.dataset.n, t0 = performance.now();
      (function f(t) { const p = clamp((t - t0) / 1600); b.textContent = Math.round(fin * suave(p)); if (p < 1) requestAnimationFrame(f); })(t0);
    });
  }

  /* Foco de luz en tarjetas */
  $$(".foco").forEach((t) => t.addEventListener("pointermove", (e) => {
    const r = t.getBoundingClientRect();
    t.style.setProperty("--x", e.clientX - r.left + "px"); t.style.setProperty("--y", e.clientY - r.top + "px");
  }));

  /* Comparador antes / después */
  const comp = $("#comparador"), rango = $("#compRango");
  rango.addEventListener("input", () => comp.style.setProperty("--pos", rango.value + "%"));
  let compAuto = true;
  rango.addEventListener("pointerdown", () => (compAuto = false), { once: true });

  /* ---------- Héroe: un contenedor de 40′ visto de costado se abre hasta llenar la pantalla ---------- */
  const umbral = $(".umbral"), ventana = $("#ventana"), foto = $("#ventanaFoto"), poly = $("#marcoPoly");
  const texto = $("#umbralTexto"), chips = $("#umbralChips"), final = $("#umbralFinal"), marco = $("#marcoCasa");
  const ondas = $("#ondasCont"), puertas = $$("#puertas line"), N_ONDAS = 22;
  for (let i = 0; i < N_ONDAS; i++) ondas.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "line"));
  const lineasOnda = $$("line", ondas);
  function contenedor() {
    // Rectángulo en % de la pantalla con la proporción de un contenedor de 40′ (unos 2,3 : 1 en píxeles).
    const m = innerWidth < 1025, chico = innerWidth < 641;
    const anchoPx = chico ? innerWidth * .84 : m ? innerWidth * .62 : Math.min(innerWidth * .4, 640);
    const altoPx = anchoPx / 2.3;
    const w = anchoPx / innerWidth * 100, h = altoPx / innerHeight * 100;
    const cx = m ? 50 : 70, cy = chico ? 22 : m ? 26 : 50;
    return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  }
  const LLENO = [[0, 0], [100, 0], [100, 100], [0, 100]];
  function pintarUmbral(p) {
    const a = suave(tramo(p, .04, .55));
    const pts = contenedor().map(([x, y], i) => [lerp(x, LLENO[i][0], a), lerp(y, LLENO[i][1], a)]);
    ventana.style.clipPath = `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`;
    poly.setAttribute("points", pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" "));
    // Ondulado del costado y las dos puertas del fondo, que se abren con el desplazamiento.
    const [x0, y0] = pts[0], [x1] = pts[1], y1 = pts[2][1], ancho = x1 - x0, cuerpo = ancho * .86;
    lineasOnda.forEach((l, i) => { const x = x0 + cuerpo * (i + 1) / (N_ONDAS + 1);
      l.setAttribute("x1", x); l.setAttribute("x2", x); l.setAttribute("y1", y0 + (y1 - y0) * .06); l.setAttribute("y2", y1 - (y1 - y0) * .06); });
    const xp = x0 + cuerpo, abre = tramo(p, .02, .25) * ancho * .07;
    [[xp - abre, 0], [xp + (x1 - xp) / 2 + abre, 0]].forEach(([x], i) => { const l = puertas[i];
      l.setAttribute("x1", x); l.setAttribute("x2", x); l.setAttribute("y1", y0); l.setAttribute("y2", y1); });
    marco.style.setProperty("--marco", 1 - tramo(p, .3, .55));
    foto.style.setProperty("--z", lerp(1.32, 1, a));
    ventana.style.setProperty("--velo", tramo(p, .5, .95) * .9);
    const t = tramo(p, .02, .3);
    texto.style.setProperty("--op", 1 - t);
    texto.style.setProperty("--ty", -80 * t + "px");
    texto.style.pointerEvents = t > .6 ? "none" : "";
    chips.classList.toggle("on", p > .5 && p < .86);
    final.style.setProperty("--fin", tramo(p, .78, .95));
    $$("line", marco).forEach((l) => (l.style.opacity = 1 - tramo(p, .12, .4)));
  }

  /* ---------- Método: el teléfono cambia de pantalla según la fase ---------- */
  const metodo = $("#metodo"), fases = $$(".fase"), pants = $$(".pant"), barM = $("#metodoBar"), tel = $(".telefono");
  let faseActual = -1;
  function pintarMetodo(p) {
    const i = Math.min(fases.length - 1, Math.floor(p * fases.length));
    if (i !== faseActual) {
      faseActual = i;
      fases.forEach((f, k) => f.classList.toggle("activa", k === i));
      pants.forEach((s, k) => s.classList.toggle("activa", k === i));
    }
    barM.style.transform = `scaleX(${p})`;
    tel.style.setProperty("--ry", lerp(-14, 10, p) + "deg");
  }

  /* ---------- Galería horizontal fijada ---------- */
  const gal = $("#galeria"), pista = $("#pistaH"), fotosGal = $$(".prop-foto img");
  function medirGaleria() {
    const sobra = Math.max(0, pista.scrollWidth - innerWidth + 48);
    gal.style.height = innerHeight + sobra + "px";
    gal.dataset.sobra = sobra;
  }
  function pintarGaleria() {
    const r = gal.getBoundingClientRect(), sobra = +gal.dataset.sobra || 0;
    const p = sobra ? clamp(-r.top / sobra) : 0;
    pista.style.transform = `translate3d(${-sobra * p}px,0,0)`;
    fotosGal.forEach((im) => {
      const b = im.getBoundingClientRect();
      im.style.setProperty("--px", ((b.left + b.width / 2) / innerWidth - .5) * -30 + "px");
    });
  }

  /* ---------- Bucle de desplazamiento ---------- */
  const barra = $(".barra-progreso i"), finalFoto = $(".final-foto img");
  let ultimoY = scrollY, pendiente = false;
  const prog = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
  function cuadro() {
    pendiente = false;
    const y = scrollY;
    cab.classList.toggle("oculta", y > ultimoY && y > 300 && !cab.classList.contains("abierta"));
    ultimoY = y;
    barra.style.transform = `scaleX(${y / (document.documentElement.scrollHeight - innerHeight)})`;
    pintarUmbral(prog(umbral));
    pintarMetodo(prog(metodo));
    pintarGaleria();
    const rf = finalFoto.parentElement.getBoundingClientRect();
    finalFoto.style.setProperty("--py", (rf.top / innerHeight) * -60 + "px");
    if (compAuto) {
      const rc = comp.getBoundingClientRect(), q = clamp(1 - rc.top / innerHeight);
      const v = Math.round(lerp(88, 40, suave(q)));
      comp.style.setProperty("--pos", v + "%"); rango.value = v;
    }
  }
  const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", () => { medirGaleria(); pedir(); });
  medirGaleria(); cuadro();
  addEventListener("load", () => { medirGaleria(); cuadro(); });

  if (reducido) { chips.classList.add("on"); }
  /* Piano al entrar (el navegador lo permite tras el primer toque; el visitante puede apagarlo) */
  (() => {
    const b = $("#musica"), aviso = $("#avisoM");
    if (!b || reducido) { if (b) b.hidden = true; return; }
    const pieza = Math.min(5, Math.max(1, parseInt(new URLSearchParams(location.search).get("piano"), 10) || 1));
    const src = `/assets/home/musica/${["01-marmol", "02-atico", "03-horizonte", "04-nocturno", "05-brisa"][pieza - 1]}.mp3`;
    let audio = null, on = false, apagada = false;
    try { apagada = localStorage.getItem("dl-musica-aduana") === "off"; } catch (e) {}
    const crear = () => { const A = new (window.AudioContext || window.webkitAudioContext)(), el = new Audio(src); el.loop = true;
      const g = A.createGain(); g.gain.value = 0; A.createMediaElementSource(el).connect(g); g.connect(A.destination); return { A, el, g }; };
    const fijar = (v, manual) => {
      audio ||= crear(); on = v;
      const { A, el, g } = audio, t = A.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
      b.setAttribute("aria-pressed", v); b.setAttribute("aria-label", v ? "Apagar música" : "Encender música");
      $("button", aviso).textContent = v ? "Apagar música" : "Encender música"; aviso.classList.toggle("sonando", v);
      if (manual) try { localStorage.setItem("dl-musica-aduana", v ? "on" : "off"); } catch (e) {}
      if (!v) { g.gain.linearRampToValueAtTime(0, t + .6); setTimeout(() => !on && el.pause(), 700); return Promise.resolve(false); }
      g.gain.linearRampToValueAtTime(.85, t + 2.5);
      return Promise.all([A.resume(), el.play()]).then(() => { $(".tx", aviso).textContent = "Suena el piano de Despegue."; return true; }).catch(() => false);
    };
    b.onclick = () => fijar(!on, true);
    $("button", aviso).onclick = (e) => { e.stopPropagation(); fijar(!on, true); };
    if (apagada) return;
    setTimeout(() => fijar(true).then((ok) => {
      aviso.classList.add("ver"); setTimeout(() => aviso.classList.remove("ver"), 10000);
      if (ok) return;
      const ir = (e) => { if (aviso.contains(e.target) || b.contains(e.target)) return;
        ["pointerdown", "keydown", "touchend"].forEach((v) => removeEventListener(v, ir, true)); if (on) fijar(true); };
      ["pointerdown", "keydown", "touchend"].forEach((v) => addEventListener(v, ir, true));
    }), 1200);
  })();

  const anio = $("#anio"); if (anio) anio.textContent = new Date().getFullYear();
})();
