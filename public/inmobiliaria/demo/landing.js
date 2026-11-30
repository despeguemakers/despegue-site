// Landing estándar de propiedad · Despegue. Se construye entera a partir de #datos (JSON).
(() => {
  "use strict";
  const D = JSON.parse(document.getElementById("datos").textContent);
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const suave = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const E = D.escenas || [];
  const iniciales = (n) => (n || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

  /* ---------- Contenido ---------- */
  const inmo = D.inmobiliaria || {}, as = D.asesor || {};
  $("#marca").innerHTML = `${esc(inmo.nombre || "Inmobiliaria")}<small>${esc(D.codigo || "")}</small>`;
  $("#pieMarca").textContent = `${inmo.nombre || ""} · ${D.codigo || ""}`;
  $("#sobre").textContent = `${D.tipo} ${D.operacion} · ${D.ubicacion}`;
  $("#titulo").innerHTML = esc(D.titulo).split(" ").map((w, i) => `<span class="w"><span style="transition-delay:${.15 + i * .06}s">${w}</span></span>`).join(" ");
  $("#precio").textContent = D.precio;
  const heroe = E[0];
  if (heroe) { $("#heroeFoto").src = heroe.grande; $("#heroeFoto").alt = heroe.titulo; }
  $("#cifrasIn").innerHTML = (D.cifras || []).map(([v, k]) => `<div class="cifra"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join("");
  if (!(D.cifras || []).length) $("#cifras").hidden = true;
  $("#detTit").innerHTML = `${esc(D.tipo)} ${esc(D.operacion)}${D.zona ? ` en <em>${esc(D.zona)}</em>` : ""}`;
  $("#desc").textContent = D.descripcion;
  $("#caract").innerHTML = (D.caracteristicas || []).map((x) => `<li>${esc(x)}</li>`).join("");
  $("#ficha").innerHTML = `<div><small>Precio</small><b>${esc(D.precio)}</b></div>` + (D.ficha || []).map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("");
  $("#ubicTit").innerHTML = D.zona ? `${esc(D.zona)}<br><em>${esc(D.ciudad)}</em>` : esc(D.ubicacion);
  const wa = as.whatsapp ? `https://wa.me/${as.whatsapp}?text=${encodeURIComponent(`Hola ${as.nombre || ""}, vi «${D.titulo}»${D.codigo ? ` (${D.codigo})` : ""} y me interesa. ${location.href}`)}` : "";
  $("#asesor").innerHTML = `<span class="av">${esc(iniciales(as.nombre))}</span><div><b>${esc(as.nombre || "Tu asesor")}</b><small>${esc(inmo.nombre || "")}</small>
    <div class="acc">${wa ? `<a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ""}${as.telefono ? `<a href="tel:${esc(as.telefono)}">Llamar</a>` : ""}</div></div>`;
  if (wa) $("#waFija").href = wa; else $("#waFija").remove();
  document.title = `${D.titulo} · ${D.precio}`;

  /* ---------- Galería y caja de luz ---------- */
  $("#nFotos").textContent = `${E.length} fotos`;
  $("#mosaico").innerHTML = E.map((e, i) => `<button type="button" data-i="${i}"><img loading="lazy" src="${esc(e.foto)}" alt="${esc(e.titulo)}"><span>${esc(e.titulo)}</span></button>`).join("");
  const caja = $("#cajaLuz"); let iLuz = 0;
  const verLuz = (i) => { iLuz = (i + E.length) % E.length; $("#clImg").src = E[iLuz].grande; $("#clCap").textContent = E[iLuz].titulo; caja.hidden = false; document.body.style.overflow = "hidden"; };
  const cerrarLuz = () => { caja.hidden = true; document.body.style.overflow = ""; };
  $("#mosaico").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) verLuz(+b.dataset.i); });
  $(".cl-x").onclick = cerrarLuz; $(".cl-ant").onclick = () => verLuz(iLuz - 1); $(".cl-sig").onclick = () => verLuz(iLuz + 1);
  caja.addEventListener("click", (e) => { if (e.target === caja) cerrarLuz(); });
  addEventListener("keydown", (e) => { if (caja.hidden) return; if (e.key === "Escape") cerrarLuz(); if (e.key === "ArrowLeft") verLuz(iLuz - 1); if (e.key === "ArrowRight") verLuz(iLuz + 1); });

  /* ---------- Recorrido por ambientes: cada foto con su movimiento de cámara ---------- */
  const R = E.length > 2 ? E.slice(1) : E;
  const rec = $("#recorrido"), capas = $("#capas");
  capas.innerHTML = R.map((e, i) => `<div class="capa" data-mov="${e.mov}"><img ${i < 2 ? "" : 'loading="lazy"'} src="${esc(e.grande)}" alt="${esc(e.titulo)}"></div>`).join("");
  $("#indice").innerHTML = R.map((e, i) => `<li><button type="button" data-i="${i}">${esc(e.titulo)}</button></li>`).join("");
  $("#leyT").textContent = `/ ${String(R.length).padStart(2, "0")}`;
  const capasEl = $$(".capa", capas), imgs = capasEl.map((c) => c.firstElementChild), botones = $$("#indice button");
  const POR = () => (innerWidth < innerHeight ? 1.25 : 1.05); // alto de cada escena (en pantallas)
  const medir = () => { rec.style.height = `${R.length * POR() * 100 + 40}vh`; };
  medir();
  const vertical = () => innerWidth / innerHeight < .9;
  // Movimientos: t va de 0 a 1 durante la escena. En pantallas verticales la foto horizontal se recorre de borde a borde
  // para que el visitante vea el ambiente completo (no un recorte).
  function mover(img, mov, t, i) {
    const e = suave(t);
    if (vertical() && mov !== "inclinar") {
      const dir = (mov === "deslizar-izq" || (mov !== "deslizar" && i % 2)) ? -1 : 1;
      const x = dir > 0 ? lerp(0, 100, e) : lerp(100, 0, e);
      img.style.objectPosition = `${x}% 50%`;
      img.style.transform = `scale(${lerp(1.06, 1.0, e)})`;
      return;
    }
    img.style.objectPosition = "50% 50%";
    let s = 1.1, x = 0, y = 0, r = 0;
    switch (mov) {
      case "acercar": s = lerp(1.02, 1.2, e); break;
      case "alejar": s = lerp(1.26, 1.02, e); break;
      case "deslizar": s = 1.14; x = lerp(-5, 5, e); break;
      case "deslizar-izq": s = 1.14; x = lerp(5, -5, e); break;
      case "inclinar": s = 1.16; y = lerp(6, -6, e); break;
      case "elevar": s = lerp(1.18, 1.08, e); y = lerp(-6, 4, e); break;
      case "orbita": s = lerp(1.18, 1.1, e); x = lerp(-3, 3, e); r = lerp(-1.2, 1.2, e); break;
      case "panoramica": s = lerp(1.2, 1.04, e); x = lerp(4, -4, e); break;
      case "revelar": s = 1.12; x = lerp(4, -2, e); break;
      default: s = lerp(1.05, 1.1, e); x = lerp(-1, 1, e);
    }
    img.style.transform = `translate3d(${x}%,${y}%,0) scale(${s}) rotate(${r}deg)`;
  }
  let actual = -1;
  function leyenda(i) {
    const e = R[i], L = $("#leyenda");
    L.classList.remove("on");
    $("#leyN").textContent = String(i + 1).padStart(2, "0");
    $("#leyAmb").innerHTML = `<span class="anim">${esc(e.etiqueta)}</span>`;
    $("#leyTit").innerHTML = `<span class="anim" style="transition-delay:.08s">${esc(e.titulo)}</span>`;
    $("#leyTxt").innerHTML = `<span class="anim" style="transition-delay:.16s">${esc(e.texto)}</span>`;
    void L.offsetWidth; L.classList.add("on");
    botones.forEach((b, k) => b.classList.toggle("on", k === i));
  }
  function pintarRecorrido() {
    const r = rec.getBoundingClientRect(), total = r.height - innerHeight;
    const p = clamp(-r.top / total), g = p * R.length, cur = Math.min(R.length - 1, Math.floor(g));
    const T = .18; // fracción de escena para la transición
    capasEl.forEach((c, i) => {
      let vis = 0;
      if (i === cur) vis = 1;
      else if (i === cur + 1) vis = clamp((g - cur - (1 - T)) / T);
      const mov = R[i].mov;
      if (mov === "revelar" && i === cur + 1) { c.style.opacity = vis > 0 ? 1 : 0; c.style.clipPath = `inset(0 ${100 - vis * 100}% 0 0)`; }
      else { c.style.opacity = vis; c.style.clipPath = ""; }
      c.style.zIndex = i === cur + 1 ? 2 : 1;
      if (vis > 0 || i === cur) mover(imgs[i], mov, clamp((g - i + T) / (1 + T)), i);
    });
    if (cur !== actual) { actual = cur; leyenda(cur); }
    $("#barraRec").style.transform = `scaleX(${p})`;
  }
  $("#indice").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]"); if (!b) return;
    const total = rec.offsetHeight - innerHeight;
    scrollTo({ top: rec.offsetTop + total * ((+b.dataset.i + .2) / R.length), behavior: reducido ? "auto" : "smooth" });
  });
  $("#verCompleta").onclick = () => verLuz(E.indexOf(R[Math.max(0, actual)]));

  /* ---------- Video (o reel con las fotos si aún no hay video editado) ---------- */
  if (D.video || E.length > 2) {
    $("#video").hidden = false; $('[data-si="video"]').hidden = false;
    const pv = $("#pantallaVideo");
    if (D.video) pv.innerHTML = `<video controls playsinline preload="none" ${D.poster ? `poster="${esc(D.poster)}"` : ""} src="${esc(D.video)}"></video>`;
    else {
      const sel = E.slice(0, 6);
      pv.innerHTML = `<div class="reel">${sel.map((e) => `<img loading="lazy" src="${esc(e.foto)}" alt="">`).join("")}</div><span class="reel-rec">● Reel</span>
        <p class="reel-sub" id="reelSub"></p><div class="reel-precio"><b>${esc(D.precio)}</b><small>${esc(D.ubicacion)}</small></div>`;
      const rimgs = $$(".reel img", pv); let k = 0;
      const paso = () => {
        rimgs.forEach((im, j) => { im.style.transition = "opacity .9s"; im.style.opacity = j === k ? 1 : 0; });
        const im = rimgs[k];
        if (!reducido) im.animate([{ transform: "scale(1.18) translateX(4%)" }, { transform: "scale(1.02) translateX(-4%)" }], { duration: 3400, easing: "ease-out", fill: "forwards" });
        $("#reelSub").textContent = sel[k].titulo;
        k = (k + 1) % rimgs.length;
      };
      paso(); setInterval(paso, 3000);
    }
  } else $('[data-si="video"]').hidden = true;

  /* ---------- Recorrido 360 (propio o de cualquier proveedor: Kuula, Matterport, etc.) ---------- */
  if (D.tour) {
    $("#tour").hidden = false;
    $("#cubre360").style.backgroundImage = `url("${(E[1] || E[0] || {}).foto || ""}")`;
    // En móvil el recorrido se abre a pantalla completa (incrustado bloquearía el desplazamiento de la página).
    // En escritorio se incrusta en modo «embed»: no captura la rueda hasta que el usuario interactúa.
    const propio = D.tour.startsWith("/") || D.tour.includes(location.host);
    $("#abrir360").onclick = () => {
      if (matchMedia("(pointer: coarse)").matches || innerWidth < 820) { location.href = D.tour; return; }
      $("#iframe360").src = propio ? D.tour + (D.tour.includes("?") ? "&" : "?") + "embed=1" : D.tour;
      $("#cubre360").remove();
    };
    $("#tourCompleto").href = D.tour;
  } else $('[data-si="tour"]').hidden = true;

  /* ---------- Formularios: visita y propuesta formal ---------- */
  const fV = $("#fVisita"), fO = $("#fOferta");
  const tab = (t) => {
    $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    fV.hidden = t !== "visita"; fO.hidden = t !== "oferta";
  };
  $$(".tabs button").forEach((b) => (b.onclick = () => tab(b.dataset.t)));
  $$("[data-tab]").forEach((a) => a.addEventListener("click", () => tab(a.dataset.tab)));
  $("#montoEt").textContent = `Monto ofrecido (${D.moneda})`;
  const monto = $("#monto");
  monto.addEventListener("input", () => {
    const n = monto.value.replace(/\D/g, "");
    monto.value = n ? Number(n).toLocaleString("es", { useGrouping: "always" }) : "";
  });
  async function enviar(f, tipo) {
    const st = $(".estado", f);
    const datos = Object.fromEntries(new FormData(f));
    if (datos.web) return;
    let ok = true;
    $$(".campo", f).forEach((c) => {
      const el = $("input,select,textarea", c);
      const mal = (el.required && !el.value.trim()) || (el.type === "email" && el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value));
      c.classList.toggle("error", !!mal); if (mal) ok = false;
    });
    if (tipo === "lead" && !datos.email && !datos.telefono) { ok = false; st.className = "estado mal"; st.textContent = "Déjanos un correo o un teléfono para contactarte."; return; }
    if (!ok) { st.className = "estado mal"; st.textContent = "Revisa los campos marcados."; return; }
    if (datos.monto) datos.monto = Number(String(datos.monto).replace(/\D/g, ""));
    const btn = $("button[type=submit]", f); btn.disabled = true; st.className = "estado"; st.textContent = "Enviando…";
    const ficha = { titulo: D.titulo, codigo: D.codigo, precio: D.precio, precio_num: D.precio_num, moneda: D.moneda, ubicacion: D.ubicacion,
      zona: D.zona, foto: (E[0] || {}).foto, asesor: as.nombre, asesor_email: as.email, inmobiliaria: inmo.nombre, url: location.href };
    const tareas = [];
    const ep = D.endpoints && D.endpoints[tipo];
    if (ep) tareas.push(fetch(ep, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tipo === "oferta" ? { ...datos, condiciones: [datos.condiciones, `Plazo propuesto: ${datos.plazo} días`].filter(Boolean).join("\n") } : datos) })
      .then((r) => { if (!r.ok) throw new Error(r.status); }));
    if (window.despegueEnviar) tareas.push(window.despegueEnviar(tipo, datos));
    if (D.correo_piloto) tareas.push(fetch(D.correo_piloto, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: tipo, datos, ficha }) }));
    try {
      if (!tareas.length) throw new Error("sin destino");
      await Promise.all(tareas);
      f.innerHTML = tipo === "oferta"
        ? `<div class="exito"><div class="sello">✦</div><h3>Propuesta enviada</h3><p>${esc(as.nombre || "Tu asesor")} recibió tu propuesta formal por ${esc(Number(datos.monto).toLocaleString("es", { useGrouping: "always" }))} ${esc(D.moneda)} para presentarla al propietario.${datos.email && !window.despegueEnviar ? ` Te enviamos una copia a ${esc(datos.email)}.` : ""}</p></div>`
        : `<div class="exito"><div class="sello">✓</div><h3>¡Gracias, ${esc(datos.nombre.split(" ")[0])}!</h3><p>${esc(as.nombre || "Tu asesor")} te contactará muy pronto para coordinar la visita.${datos.email && !window.despegueEnviar ? ` Revisa tu correo: te enviamos la ficha del inmueble.` : ""}</p></div>`;
    } catch (err) {
      btn.disabled = false; st.className = "estado mal"; st.textContent = "No pudimos enviarlo. Inténtalo de nuevo o escríbenos por WhatsApp.";
    }
  }
  fV.addEventListener("submit", (e) => { e.preventDefault(); enviar(fV, "lead"); });
  fO.addEventListener("submit", (e) => { e.preventDefault(); enviar(fO, "oferta"); });

  /* ---------- Compartir ---------- */
  $("#compartir").onclick = async () => {
    const datos = { title: D.titulo, text: `${D.titulo} — ${D.precio}`, url: location.href };
    if (navigator.share) navigator.share(datos).catch(() => {});
    else { await navigator.clipboard?.writeText(location.href); $("#compartir").title = "Enlace copiado"; }
  };

  /* ---------- Música de piano ---------- */
  const bM = $("#musica"), aviso = $("#avisoM");
  if (D.musica && !reducido) {
    bM.hidden = false;
    let audio = null, on = false;
    let apagada = false; try { apagada = localStorage.getItem("dl-musica-prop") === "off"; } catch (e) {}
    const crear = () => {
      const A = new (window.AudioContext || window.webkitAudioContext)(), el = new Audio(D.musica);
      el.loop = true; el.crossOrigin = "anonymous";
      const g = A.createGain(); g.gain.value = 0; A.createMediaElementSource(el).connect(g); g.connect(A.destination);
      return { A, el, g };
    };
    const fijar = (v, manual) => {
      audio ||= crear(); on = v;
      const { A, el, g } = audio, t = A.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
      bM.setAttribute("aria-pressed", v); bM.setAttribute("aria-label", v ? "Apagar música" : "Encender música");
      $("button", aviso).textContent = v ? "Apagar música" : "Encender música";
      aviso.classList.toggle("sonando", v);
      if (manual) try { localStorage.setItem("dl-musica-prop", v ? "on" : "off"); } catch (e) {}
      if (!v) { g.gain.linearRampToValueAtTime(0, t + .6); setTimeout(() => !on && el.pause(), 700); return Promise.resolve(false); }
      g.gain.linearRampToValueAtTime(.85, t + 2.5);
      return Promise.all([A.resume(), el.play()]).then(() => { $(".tx", aviso).textContent = "Suena el piano."; return true; }).catch(() => false);
    };
    bM.onclick = () => fijar(!on, true);
    $("button", aviso).onclick = (e) => { e.stopPropagation(); fijar(!on, true); };
    if (!apagada) setTimeout(() => fijar(true).then((ok) => {
      aviso.classList.add("ver");
      setTimeout(() => aviso.classList.remove("ver"), 9000);
      if (ok) return;
      const ir = (e) => { if (aviso.contains(e.target) || bM.contains(e.target)) return; ["pointerdown", "keydown", "touchend"].forEach((v) => removeEventListener(v, ir, true)); if (on) fijar(true); };
      ["pointerdown", "keydown", "touchend"].forEach((v) => addEventListener(v, ir, true));
    }), 900);
  }

  /* ---------- Desplazamiento ---------- */
  const cab = $("#cab"), barra = $(".progreso i"), fija = $("#barraFija"), hFoto = $("#heroeFoto"), contacto = $("#contacto");
  let ultimo = scrollY, pend = false;
  function cuadro() {
    pend = false;
    const y = scrollY, h = innerHeight;
    cab.classList.toggle("solida", y > h * .85 && (rec.getBoundingClientRect().bottom < 60 || rec.getBoundingClientRect().top > 60));
    cab.classList.toggle("oculta", y > ultimo && y > h);
    ultimo = y;
    barra.style.transform = `scaleX(${y / (document.documentElement.scrollHeight - h)})`;
    hFoto.style.setProperty("--hy", `${Math.min(y, h) * .18}px`);
    const rc = contacto.getBoundingClientRect();
    fija.classList.toggle("ver", y > h * .7 && !(rc.top < h && rc.bottom > 0));
    pintarRecorrido();
  }
  const pedir = () => { if (!pend) { pend = true; requestAnimationFrame(cuadro); } };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", () => { medir(); pedir(); });
  cuadro();
  requestAnimationFrame(() => document.body.classList.add("listo"));
  /* Enlaces del menú a secciones ocultas (sin video o sin recorrido): se quitan para no llevar a ninguna parte. */
  $$('a[href^="#"]').forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t && t.hidden) a.remove(); });
})();
