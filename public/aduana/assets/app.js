/* Despegue Aduana · torre de control del agente de aduanas (Firebase: Auth, Firestore, Storage y funciones en Madrid).
   La configuración pública se lee de /__/firebase/init.json. Las claves de navieras y AIS solo viven en el servidor. */
import { $, esc, fmt, hace, faltan, estado, REQ, PAGO, lineaTiempo, crearMapa, etiquetaPosicion } from "./vista.js";

const V = "11.0.2";
const raiz = $("#raiz");
let fb, fa, fs, fst, ffn, cfg;
try {
  [fb, fa, fs, fst, ffn] = await Promise.all(["app", "auth", "firestore", "storage", "functions"].map((m) => import(`https://www.gstatic.com/firebasejs/${V}/firebase-${m}.js`)));
  cfg = await fetch("/__/firebase/init.json").then((r) => r.json());
} catch {
  raiz.innerHTML = '<div class="acceso"><div class="tarjeta"><h1>Sin <em>conexión</em></h1><p>No pudimos cargar la torre de control. Revisa tu conexión y recarga la página.</p></div></div>';
  throw new Error("sin firebase");
}
const app = fb.initializeApp(cfg);
const auth = fa.getAuth(app); auth.languageCode = "es";
const db = fs.getFirestore(app);
const storage = fst.getStorage(app);
const servidor = (n, d) => ffn.httpsCallable(ffn.getFunctions(app, "europe-southwest1"), n)(d).then((r) => r.data);

const S = { u: null, aid: null, ag: null, emb: [], filtro: "activos", sel: null, pestana: "rastreo", mapa: null, desc: [], busca: "" };
const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("ver"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("ver"), 3200); };
const err = (e) => (e?.message || String(e)).replace(/^.*?:\s*/, "").replace("FirebaseError", "").trim();
const iniciales = (n) => n.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || n.slice(0, 2).toUpperCase();
const NAVIERAS = { maersk: "Maersk", msc: "MSC", cmacgm: "CMA CGM", hapag: "Hapag-Lloyd", cosco: "COSCO", oocl: "OOCL", one: "ONE", evergreen: "Evergreen", zim: "ZIM", yangming: "Yang Ming", hmm: "HMM", seaboard: "Seaboard Marine", crowley: "Crowley" };
const FUENTE = { maersk: "Maersk · API directa", cmacgm: "CMA CGM · API directa", hapag: "Hapag-Lloyd · API directa", terminal49: "Terminal49" };
const PUERTOS = [["VEPBL", "Puerto Cabello"], ["VELAG", "La Guaira"], ["VEMAR", "Maracaibo"], ["VEGUT", "Guanta"], ["PAMIT", "Manzanillo, Panamá"], ["PAONX", "Colón, Panamá"],
  ["PABLB", "Balboa, Panamá"], ["COCTG", "Cartagena"], ["COBAQ", "Barranquilla"], ["JMKIN", "Kingston"], ["DOCAU", "Caucedo"], ["CWWIL", "Willemstad"], ["TTPOS", "Puerto España"],
  ["PRSJU", "San Juan"], ["USMIA", "Miami"], ["USPEF", "Port Everglades"], ["USHOU", "Houston"], ["USSAV", "Savannah"], ["USNYC", "Nueva York"], ["MXVER", "Veracruz"],
  ["MXATM", "Altamira"], ["BRSSZ", "Santos"], ["ESALG", "Algeciras"], ["ESVLC", "Valencia"], ["ESBCN", "Barcelona"], ["PTLIS", "Lisboa"], ["NLRTM", "Róterdam"], ["BEANR", "Amberes"],
  ["DEHAM", "Hamburgo"], ["ITGOA", "Génova"], ["TRMER", "Mersin"], ["CNSHA", "Shanghái"], ["CNNGB", "Ningbo"], ["CNYTN", "Yantian"], ["CNSHK", "Shekou"], ["CNTAO", "Qingdao"],
  ["HKHKG", "Hong Kong"], ["SGSIN", "Singapur"], ["KRPUS", "Busan"], ["INNSA", "Nhava Sheva"], ["AEJEA", "Jebel Ali"]];
const opcPuertos = (sel) => PUERTOS.map(([c, n]) => `<option value="${c}"${c === sel ? " selected" : ""}>${n}</option>`).join("");
const TIPOS_HITO = [["zarpe", "Zarpe"], ["llegada", "Llegada"], ["carga", "Cargado en el buque"], ["descarga", "Descargado"], ["salida", "Retirado del puerto"], ["devolucion", "Vacío devuelto"]];
const yo = () => S.u?.displayName || S.u?.email || "Agencia";

/* ============ Acceso ============ */
const ERRORES = { "auth/invalid-credential": "Correo o contraseña incorrectos.", "auth/email-already-in-use": "Ese correo ya tiene cuenta: entra con él.",
  "auth/weak-password": "La contraseña necesita al menos 6 caracteres.", "auth/invalid-email": "Ese correo no es válido.", "auth/popup-closed-by-user": "Cerraste la ventana de Google.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos.", "auth/unauthorized-domain": "Este dominio aún no está autorizado para entrar con Google. Entra con tu correo." };
function cabecera(sesion) {
  ["#nuevo", "#salir", "#marca", "#plan"].forEach((s) => ($(s).hidden = !sesion));
}
function pantallaAcceso(msg = "", registro = false) {
  cabecera(false); document.body.classList.remove("viendo");
  raiz.innerHTML = `<div class="acceso"><form class="tarjeta" id="f-acceso" novalidate>
    <span class="etiqueta">Despegue Aduana</span>
    <h1>Tu torre de <em>control</em></h1>
    <p>Cada BL de tus clientes en un mapa, con su expediente, sus pagos y un portal para compartir.</p>
    <button class="btn cristal" type="button" id="google"><span>Entrar con Google</span></button>
    <span class="sep">o con tu correo</span>
    ${registro ? '<div class="campo"><label for="a-nom">Tu nombre</label><input id="a-nom" autocomplete="name" required></div>' : ""}
    <div class="campo"><label for="a-em">Correo</label><input id="a-em" type="email" autocomplete="email" required></div>
    <div class="campo"><label for="a-pw">Contraseña</label><input id="a-pw" type="password" autocomplete="${registro ? "new-password" : "current-password"}" minlength="6" required></div>
    ${msg ? `<p class="error">${esc(msg)}</p>` : ""}
    <button class="btn oro" type="submit"><span>${registro ? "Crear cuenta" : "Entrar"}</span></button>
    <p>${registro ? "¿Ya tienes cuenta?" : "¿Primera vez?"} <button class="enlace" type="button" id="cambiar">${registro ? "Entra" : "Crea tu cuenta"}</button>${registro ? "" : ' · <button class="enlace" type="button" id="olvido">Olvidé la contraseña</button>'}</p>
  </form></div>`;
  $("#google").onclick = async () => { try { await fa.signInWithPopup(auth, new fa.GoogleAuthProvider()); } catch (e) { pantallaAcceso(ERRORES[e.code] || "No se pudo entrar con Google.", registro); } };
  $("#cambiar").onclick = () => pantallaAcceso("", !registro);
  $("#olvido")?.addEventListener("click", async () => {
    const em = $("#a-em").value.trim(); if (!em) return pantallaAcceso("Escribe tu correo y vuelve a pulsar «Olvidé la contraseña».");
    try { await fa.sendPasswordResetEmail(auth, em); toast("Te enviamos un correo para cambiar la contraseña."); } catch (e) { pantallaAcceso(ERRORES[e.code] || "No se pudo enviar el correo."); }
  });
  $("#f-acceso").onsubmit = async (ev) => {
    ev.preventDefault();
    const em = $("#a-em").value.trim(), pw = $("#a-pw").value, nom = $("#a-nom")?.value.trim();
    try {
      if (registro) { const c = await fa.createUserWithEmailAndPassword(auth, em, pw); if (nom) await fa.updateProfile(c.user, { displayName: nom }); }
      else await fa.signInWithEmailAndPassword(auth, em, pw);
    } catch (e) { pantallaAcceso(ERRORES[e.code] || "No se pudo entrar. Inténtalo de nuevo.", registro); }
  };
}
function pantallaAlta(msg = "") {
  cabecera(false); $("#salir").hidden = false;
  raiz.innerHTML = `<div class="acceso"><form class="tarjeta" id="f-alta">
    <span class="etiqueta">Paso 1 de 1</span>
    <h1>Crea tu <em>agencia</em></h1>
    <p>Con este nombre te verán tus clientes en su portal. Lo puedes cambiar después.</p>
    <div class="campo"><label for="g-nom">Nombre de la agencia de aduanas</label><input id="g-nom" required minlength="2" maxlength="80" placeholder="Agencia Aduanal Ejemplo, C.A."></div>
    <div class="campo"><label for="g-yo">Tu nombre</label><input id="g-yo" required maxlength="80" value="${esc(S.u.displayName || "")}"></div>
    ${msg ? `<p class="error">${esc(msg)}</p>` : ""}
    <button class="btn oro" type="submit"><span>Empezar la prueba</span></button>
    <p class="ayuda">Prueba sin costo con hasta 10 embarques activos.</p>
  </form></div>`;
  $("#f-alta").onsubmit = async (ev) => {
    ev.preventDefault();
    const nombre = $("#g-nom").value.trim(), quien = $("#g-yo").value.trim();
    if (nombre.length < 2) return pantallaAlta("Escribe el nombre de la agencia.");
    const aid = fs.doc(fs.collection(db, "aduana")).id, ahora = Date.now();
    const b = fs.writeBatch(db);
    b.set(fs.doc(db, "aduana", aid), { nombre, iniciales: iniciales(nombre), propietario: S.u.uid, plan: "prueba", creada: ahora, pais: "VE" });
    b.set(fs.doc(db, "aduana", aid, "miembros", S.u.uid), { rol: "admin", nombre: quien, email: S.u.email || "", desde: ahora });
    b.set(fs.doc(db, "aduana_usuarios", S.u.uid), { aid, nombre: quien, email: S.u.email || "", creado: ahora });
    try { await b.commit(); if (quien && !S.u.displayName) await fa.updateProfile(S.u, { displayName: quien }); iniciar(aid); }
    catch (e) { pantallaAlta("No se pudo crear la agencia: " + err(e)); }
  };
}

/* ============ Torre de control ============ */
function iniciar(aid) {
  S.aid = aid; S.desc.forEach((f) => f()); S.desc = [];
  cabecera(true);
  raiz.innerHTML = `<div class="torre">
    <aside class="lista-emb" aria-label="Embarques">
      <header>
        <h2>Embarques <small id="n-emb"></small></h2>
        <div class="filtros" role="group" aria-label="Filtro"><button type="button" data-f="activos" aria-pressed="true">Activos</button><button type="button" data-f="archivados" aria-pressed="false">Archivados</button></div>
        <input class="mini-in" id="busca" placeholder="Buscar BL, cliente o mercancía" aria-label="Buscar">
      </header>
      <div class="emb-items" id="items"></div>
    </aside>
    <div class="detalle">
      <div class="zona-mapa"><div id="mapa" aria-label="Mapa del embarque">
        <div class="etiqueta-mapa"><b id="etq-b">Caribe</b><small id="etq-pos">Selecciona un embarque</small></div>
      </div></div>
      <section class="panel" id="panel" aria-label="Detalle del embarque"></section>
    </div>
  </div>`;
  S.mapa = crearMapa("mapa", { alBarco: () => { const e = actual(); if (e) toast(etiquetaPosicion(e)); } });
  $(".filtros").onclick = (ev) => { const b = ev.target.closest("[data-f]"); if (!b) return; S.filtro = b.dataset.f; document.querySelectorAll(".filtros button").forEach((x) => x.setAttribute("aria-pressed", x === b)); lista(); };
  $("#busca").oninput = (ev) => { S.busca = ev.target.value.trim().toLowerCase(); lista(); };
  S.desc.push(fs.onSnapshot(fs.doc(db, "aduana", aid), (s) => {
    S.ag = s.data() || {};
    $("#m-ini").textContent = S.ag.iniciales || "AG"; $("#m-nom").textContent = S.ag.nombre || "Agencia";
    $("#plan").innerHTML = S.ag.plan === "prueba" ? '<i class="punto"></i>Prueba · 10 embarques activos' : `<i class="punto"></i>Plan ${esc(S.ag.plan)}`;
  }));
  S.desc.push(fs.onSnapshot(fs.collection(db, "aduana", aid, "embarques"), (q) => {
    S.emb = q.docs.map((d) => ({ id: d.id, ...d.data() }));
    lista();
    if (!S.sel || !actual()) S.sel = (visibles()[0] || S.emb[0])?.id || null;
    detalle();
  }, (e) => toast("No se pudieron leer los embarques: " + err(e))));
}
const actual = () => S.emb.find((e) => e.id === S.sel);
const visibles = () => S.emb
  .filter((e) => (S.filtro === "activos" ? e.activo !== false : e.activo === false))
  .filter((e) => !S.busca || [e.bl, e.mercancia, e.cliente?.nombre, ...(e.contenedores || [])].join(" ").toLowerCase().includes(S.busca))
  .sort((a, b) => (a.eta || a.ata || 9e15) - (b.eta || b.ata || 9e15));

function lista() {
  const v = visibles();
  $("#n-emb").textContent = `${S.emb.filter((e) => e.activo !== false).length} activos`;
  $("#items").innerHTML = v.length ? v.map((e) => {
    const [txt, cls] = estado(e.estado);
    const pend = (e.requisitos || []).filter((r) => !r.opcional && r.e !== "ok").length;
    return `<button class="emb" type="button" data-id="${e.id}" aria-current="${e.id === S.sel}">
      <span class="l1"><span class="bl">${esc(e.bl)}</span><span class="est ${cls}">${txt}</span></span>
      <b>${esc(e.mercancia || "Sin mercancía")}</b>
      <span class="l1"><small>${esc(e.cliente?.nombre || "Sin cliente")}${pend ? ` · ${pend} doc. pendientes` : " · expediente listo"}</small><span class="eta">${e.ata ? "Llegó " + fmt(e.ata) : e.eta ? fmt(e.eta) : "—"}</span></span>
    </button>`;
  }).join("") : `<div class="vacio">${S.emb.length ? "<b>Nada por aquí</b><span>No hay embarques con ese filtro.</span>" : '<b>Tu primer BL</b><span>Agrega un BL y en segundos verás el buque, los hitos y la lista de documentos.</span><button class="btn oro" type="button" data-nuevo>Nuevo BL</button>'}</div>`;
}
$("#raiz").addEventListener("click", (ev) => {
  const b = ev.target.closest(".emb[data-id]");
  if (b) { S.sel = b.dataset.id; S.pestana = "rastreo"; document.body.classList.add("viendo"); lista(); detalle(); setTimeout(() => S.mapa?.redimensionar(), 60); scrollTo(0, 0); }
  if (ev.target.closest("[data-nuevo]")) modalNuevo();
});

function titulo(m) {
  const w = String(m || "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "Embarque <em>nuevo</em>";
  return w.length > 1 ? `${esc(w.slice(0, -1).join(" "))} <em>${esc(w.at(-1))}</em>` : `<em>${esc(w[0])}</em>`;
}
function editando() { const a = document.activeElement; return a && $("#contenido")?.contains(a) && a.matches("input,textarea,select"); }

function detalle() {
  const e = actual(); const panel = $("#panel"); if (!panel) return;
  if (!e) {
    panel.innerHTML = `<div class="resumen"><span class="etiqueta">Torre de control</span><h1 class="panel-tit">Agrega tu primer <em>BL</em></h1><p class="ruta">Escribe el BL que te entregó tu cliente o su proveedor. Detectamos la naviera, consultamos los hitos y te armamos la lista de documentos según la partida.</p></div><div class="contenido"><button class="btn oro" type="button" data-nuevo>Nuevo BL</button></div>`;
    $("#etq-b").textContent = "Caribe"; $("#etq-pos").textContent = "Sin embarques todavía";
    return;
  }
  S.mapa?.pintar(e);
  $("#etq-b").innerHTML = e.buque?.nombre ? `Buque <em>${esc(e.buque.nombre)}</em>` : `BL <em>${esc(e.bl)}</em>`;
  $("#etq-pos").textContent = etiquetaPosicion(e);
  if (editando() && panel.dataset.id === e.id) { resumen(e); return; }
  panel.dataset.id = e.id;
  panel.innerHTML = `<div class="resumen" id="resumen"></div>
    <div class="tabs" role="tablist">${[["rastreo", "Rastreo"], ["expediente", "Expediente"], ["pagos", "Pagos"], ["bitacora", "Bitácora"], ["cliente", "Cliente"]]
      .map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${S.pestana === k}">${n}${k === "expediente" ? ' <span class="n" id="n-pend"></span>' : ""}</button>`).join("")}</div>
    <div class="contenido" id="contenido" role="tabpanel"></div>
    <div class="acciones-pie"><button class="btn cristal" type="button" id="b-act"><span>Actualizar</span></button><button class="btn oro" type="button" id="b-comp"><span>Compartir<span class="largo"> con el cliente</span></span></button></div>`;
  resumen(e);
  $(".tabs").onclick = (ev) => { const b = ev.target.closest("[data-tab]"); if (!b) return; S.pestana = b.dataset.tab; document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", x === b)); contenido(actual()); };
  $("#b-act").onclick = async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try { const r = await servidor("aduanaActualizar", { aid: S.aid, eid: e.id }); toast(r.reciente ? "Ya estaba al día (se consultó hace menos de 3 minutos)." : "Consulta hecha."); }
    catch (x) { toast(err(x)); } finally { b.disabled = false; }
  };
  $("#b-comp").onclick = () => modalCompartir(actual());
  contenido(e);
}
function resumen(e) {
  const [txt, cls] = estado(e.estado);
  const req = (e.requisitos || []).filter((r) => !r.opcional);
  const listos = req.filter((r) => r.e === "ok").length;
  const libresFin = e.ata && e.diasLibres ? e.ata + e.diasLibres * 864e5 : null;
  $("#resumen").innerHTML = `<div class="t"><div>
      <button class="btn fantasma volver" type="button" id="volver" style="padding:6px 12px;margin-bottom:10px">← Embarques</button>
      <span class="etiqueta">BL <span class="cod">${esc(e.bl)}</span></span><h1 class="panel-tit" style="margin-top:10px">${titulo(e.mercancia)}</h1></div>
      <span class="est ${cls}">${txt}</span></div>
    <p class="ruta">${esc(e.pol?.nombre || "Origen por confirmar")} → <b>${esc(e.pod?.nombre || "destino por confirmar")}</b>${(e.contenedores || []).length ? ` · <span class="cod">${e.contenedores.map(esc).join(", ")}</span>` : ""}${e.naviera?.nombre ? ` · ${esc(e.naviera.nombre)}` : ""}</p>
    <div class="datos">
      <div class="dato"><small>${e.ata ? "Llegó" : "Llegada estimada"}</small><b>${fmt(e.ata || e.eta)}</b></div>
      <div class="dato"><small>Expediente</small><b>${listos} de ${req.length}</b></div>
      <div class="dato"><small>${libresFin ? "Libres hasta" : "Días libres"}</small><b>${libresFin ? fmt(libresFin) : e.diasLibres || "—"}</b></div>
    </div>`;
  $("#volver").onclick = () => { document.body.classList.remove("viendo"); scrollTo(0, 0); };
  const n = $("#n-pend"); if (n) { n.textContent = req.length - listos; n.style.display = req.length - listos ? "" : "none"; }
}

/* ---------- Escrituras ---------- */
async function mutar(id, fn, aviso) {
  const ref = fs.doc(db, "aduana", S.aid, "embarques", id);
  try { await fs.runTransaction(db, async (tx) => { const s = await tx.get(ref); tx.update(ref, fn(structuredClone(s.data()))); }); if (aviso) toast(aviso); return true; }
  catch (x) { toast("No se guardó: " + err(x)); return false; }
}
const nota = (d, x, q = "Agencia") => [...(d.bitacora || []), { t: Date.now(), q, x, por: yo() }].slice(-200);

/* ---------- Pestañas ---------- */
const V_TAB = {
  rastreo(e) {
    let aviso;
    if (e.modo === "manual") aviso = `<div class="aviso-linea"><span><b>Rastreo manual.</b> Registra los hitos abajo; el mapa, la ETA y el portal del cliente se actualizan solos. <button class="enlace" type="button" data-modo="auto">Activar rastreo automático</button></span></div>`;
    else if (e.estado === "buscando") aviso = `<div class="aviso-linea"><span><b>Consultando${e.naviera?.nombre ? " a " + esc(e.naviera.nombre) : ""}…</b> La primera consulta puede tardar unos minutos. Revisamos solos cada 15 minutos.</span></div>`;
    else if (e.estado === "sin_fuente" || (!e.fuente && e.modo !== "manual")) aviso = `<div class="aviso-linea mal"><span><b>Ninguna fuente automática respondió${e.naviera?.nombre ? " para " + esc(e.naviera.nombre) : ""}.</b> Registra los hitos a mano: el mapa, los avisos y el portal funcionan igual. ${e.error ? `<br><small class="cod">${esc(e.error)}</small>` : ""}</span></div>`;
    else aviso = `<div class="aviso-linea"><span><b>Fuente: ${esc(FUENTE[e.fuente] || e.fuente)}</b> · actualizado ${hace(e.actualizado)}. Se revisa solo cada ${e.eta && e.eta - Date.now() < 1728e5 ? "hora" : "4 horas"}.</span></div>`;
    const man = e.eventosManuales || [];
    const b = e.buque || {};
    const pos = e.posicion;
    return `${aviso}
      <p class="titulo-sec"><span>Hitos del contenedor</span></p>${lineaTiempo(e.linea || [])}
      <p class="titulo-sec"><span>Buque</span></p>
      <div class="aviso-linea"><span>${b.nombre ? `<b>${esc(b.nombre)}</b>` : "<b>Buque por confirmar</b>"}${b.imo ? ` · IMO <span class="cod">${esc(b.imo)}</span>` : ""}${b.mmsi ? ` · MMSI <span class="cod">${esc(b.mmsi)}</span>` : ""}<br>
        ${pos?.fuente === "ais" ? `Posición por señal AIS ${hace(pos.t)}.` : pos?.fuente === "estimada" ? "Posición estimada por la ruta: no hay señal AIS reciente de este buque (en alta mar la cobertura terrestre no llega)." : "Sin posición en el mar."}</span></div>
      <form class="mini-form" id="f-buque"><div class="fila3">
        <input class="mini-in" name="nombre" placeholder="Nombre del buque" value="${esc(b.nombre || "")}">
        <input class="mini-in cod" name="imo" placeholder="IMO (7 dígitos)" inputmode="numeric" value="${esc(b.imo || "")}">
        <input class="mini-in cod" name="mmsi" placeholder="MMSI (9 dígitos)" inputmode="numeric" value="${esc(b.mmsi || "")}"></div>
        <button class="btn cristal" type="submit" style="padding:9px 14px"><span>Guardar buque</span></button>
        <span class="ayuda">Con el IMO o el MMSI buscamos su señal AIS cada 15 minutos.</span></form>
      <p class="titulo-sec"><span>Registrar un hito a mano</span></p>
      <form class="mini-form" id="f-hito">
        <div class="fila3">
          <select class="mini-in" name="tipo">${TIPOS_HITO.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select>
          <select class="mini-in" name="clase"><option value="real">Ya ocurrió</option><option value="estimado">Previsto</option></select>
          <input class="mini-in" type="datetime-local" name="t" required>
        </div>
        <select class="mini-in" name="puerto">${opcPuertos("VEPBL")}</select>
        <button class="btn cristal" type="submit" style="padding:9px 14px"><span>Agregar hito</span></button>
        ${man.length ? `<ul class="lista">${man.map((m, i) => `<li class="item"><span class="txt"><b>${esc(TIPOS_HITO.find((x) => x[0] === m.tipo)?.[1] || m.tipo)} · ${esc(m.lugar?.nombre || "")}</b><small>${fmt(m.t, true)} · ${m.clase === "real" ? "ocurrió" : "previsto"}</small></span><span class="acc"><button class="enlace" type="button" data-quitar-hito="${i}">Quitar</button></span></li>`).join("")}</ul>` : ""}
      </form>
      ${e.modo !== "manual" ? '<p class="nota"><button class="enlace" type="button" data-modo="manual">Pasar este embarque a rastreo manual</button> (útil si la naviera no publica hitos).</p>' : ""}`;
  },
  expediente(e) {
    const r = e.requisitos || [];
    return `<p class="titulo-sec"><span>${esc(e.grupo || "Requisitos")}${e.partida ? ` · partida <span class="cod">${esc(e.partida)}</span>` : ""}</span></p>
      <ul class="lista">${r.map((x) => `<li class="item"><span class="txt"><b>${esc(x.t)}${x.opcional ? '<span class="chip-op">si aplica</span>' : ""}</b><small>${esc(x.q || "")}</small>
        ${(x.archivos || []).length ? `<span class="archivos">${x.archivos.map((a, i) => `<button class="archivo" type="button" data-archivo="${esc(a.ruta)}" title="${a.por === "cliente" ? "Lo subió el cliente" : "Lo subió la agencia"} · ${fmt(a.t, true)}">${esc(a.nombre || "archivo " + (i + 1))}</button>`).join("")}</span>` : ""}</span>
        <span class="acc"><button class="subir" type="button" data-subir="${x.id}">Subir</button>
        <select data-req="${x.id}" aria-label="Estado">${Object.entries(REQ).map(([k, [n]]) => `<option value="${k}"${k === x.e ? " selected" : ""}>${n}</option>`).join("")}</select></span></li>`).join("")}</ul>
      <form class="mini-form" id="f-req"><input class="mini-in" name="t" placeholder="Agregar otro requisito" required maxlength="120"><button class="btn cristal" type="submit" style="padding:9px 14px"><span>Agregar</span></button></form>
      <input type="file" id="archivo" hidden accept=".pdf,image/*">
      <p class="nota">Lista sugerida según el capítulo arancelario. Revísala y ajústala: la responsabilidad del expediente es del agente de aduanas. El cliente sube sus documentos desde su portal y quedan «En revisión».</p>`;
  },
  pagos(e) {
    const p = e.pagos || [];
    return `<p class="titulo-sec"><span>Pagos de esta importación</span></p>
      <ul class="lista">${p.map((x) => `<li class="item" style="display:block"><span style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span class="txt"><b>${esc(x.b)}</b><small>${x.monto != null ? `<span class="cod">${Number(x.monto).toLocaleString("es-VE", { minimumFractionDigits: 2 })}</span> ${esc(x.moneda || "USD")}` : "Sin monto"}${x.vence ? " · vence " + fmt(Date.parse(x.vence + "T12:00:00")) : ""}</small></span>
        <span class="acc"><select data-pago="${x.id}" aria-label="Estado">${Object.entries(PAGO).map(([k, [n]]) => `<option value="${k}"${k === x.e ? " selected" : ""}>${n}</option>`).join("")}</select></span></span>
        <span class="pago-ed"><input class="mini-in cod" type="number" step="0.01" min="0" placeholder="Monto" data-monto="${x.id}" value="${x.monto ?? ""}"><input class="mini-in" type="date" data-vence="${x.id}" value="${esc(x.vence || "")}"><label><input type="checkbox" data-visible="${x.id}"${x.visibleCliente ? " checked" : ""}> Ver en portal</label></span></li>`).join("")}</ul>
      <form class="mini-form" id="f-pago"><input class="mini-in" name="b" placeholder="Agregar otro concepto" required maxlength="100"><button class="btn cristal" type="submit" style="padding:9px 14px"><span>Agregar</span></button></form>
      <p class="nota">La plataforma no paga impuestos ni maneja dinero: registra la liquidación, guarda los comprobantes en el expediente y avisa antes de cada vencimiento. El cliente ve el estado de cada pago; el monto solo si marcas «Ver en portal».</p>`;
  },
  bitacora(e) {
    const b = [...(e.bitacora || [])].reverse();
    return `<form class="mini-form" id="f-nota" style="margin-top:0"><textarea class="mini-in" name="x" rows="2" maxlength="500" placeholder="Anota una novedad: inspección, llamada con el cliente, cambio de canal…" required></textarea>
        <span style="display:flex;justify-content:space-between;align-items:center;gap:8px"><label class="ayuda" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="interno"> Solo para la agencia</label><button class="btn cristal" type="submit" style="padding:9px 14px"><span>Anotar</span></button></span></form>
      <p class="titulo-sec"><span>Bitácora del embarque</span></p>
      ${b.map((x) => `<div class="bit-li${x.q === "Interno" ? " interno" : ""}"><b>${esc(x.q)}${x.por ? ` · ${esc(x.por)}` : ""}</b><span>${esc(x.x)}</span><small>${fmt(x.t, true)}</small></div>`).join("") || '<p class="nota">Sin novedades.</p>'}
      <p class="nota">Las notas «Solo para la agencia» no aparecen en el portal del cliente.</p>`;
  },
  cliente(e) {
    const c = e.cliente || {};
    return `<form class="mini-form" id="f-cli" style="margin-top:0;border-style:solid">
        <div class="campo"><label>Cliente (importador)</label><input name="nombre" maxlength="80" value="${esc(c.nombre || "")}"></div>
        <div class="fila"><div class="campo"><label>WhatsApp</label><input name="telefono" maxlength="30" inputmode="tel" placeholder="+58 412 0000000" value="${esc(c.telefono || "")}"></div>
        <div class="campo"><label>Correo</label><input name="correo" type="email" maxlength="120" value="${esc(c.correo || "")}"></div></div>
        <div class="fila"><div class="campo"><label>Mercancía</label><input name="mercancia" maxlength="80" value="${esc(e.mercancia || "")}"></div>
        <div class="campo"><label>Partida arancelaria</label><input class="cod" name="partida" maxlength="14" value="${esc(e.partida || "")}"></div></div>
        <div class="campo"><label>Días libres en puerto</label><input name="diasLibres" type="number" min="0" max="60" value="${e.diasLibres ?? ""}"></div>
        <button class="btn oro" type="submit"><span>Guardar</span></button></form>
      <p class="titulo-sec"><span>Embarque</span></p>
      <p class="nota">Creado ${fmt(e.creado, true)} · naviera ${esc(e.naviera?.nombre || "sin detectar")}${e.naviera?.por ? ` (por ${esc(e.naviera.por)})` : ""}.</p>
      <p style="margin-top:12px"><button class="btn fantasma" type="button" data-archivar="${e.activo === false ? "no" : "si"}"><span>${e.activo === false ? "Reactivar embarque" : "Archivar embarque"}</span></button></p>`;
  },
};
let pendienteSubir = null;
function contenido(e) {
  const c = $("#contenido"); if (!c || !e) return;
  c.innerHTML = V_TAB[S.pestana](e);
  const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const ft = c.querySelector('#f-hito [name="t"]'); if (ft) ft.value = ahora;
}

$("#raiz").addEventListener("submit", async (ev) => {
  const f = ev.target; const e = actual(); if (!e || !f.id?.startsWith("f-") || ["f-acceso", "f-alta"].includes(f.id)) return;
  ev.preventDefault(); const d = Object.fromEntries(new FormData(f));
  if (f.id === "f-hito") {
    const t = Date.parse(d.t); if (!t) return toast("Pon la fecha del hito.");
    const p = PUERTOS.find((x) => x[0] === d.puerto);
    const hito = { t, tipo: d.tipo, clase: d.clase, lugar: { locode: p[0], nombre: p[1] }, buque: null, cont: null, por: S.u.uid };
    const nombre = TIPOS_HITO.find((x) => x[0] === d.tipo)[1];
    if (await mutar(e.id, (x) => ({ eventosManuales: [...(x.eventosManuales || []), hito].slice(-60), bitacora: nota(x, `Registró a mano: ${nombre} en ${p[1]} (${d.clase === "real" ? "ocurrió" : "previsto"} ${fmt(t, true)}).`) }), "Hito agregado. Recalculando ruta…"))
      servidor("aduanaActualizar", { aid: S.aid, eid: e.id, recalcular: true }).catch((x) => toast(err(x)));
  }
  if (f.id === "f-buque") {
    const imo = d.imo.replace(/\D/g, ""), mmsi = d.mmsi.replace(/\D/g, "");
    if (imo && imo.length !== 7) return toast("El IMO tiene 7 dígitos.");
    if (mmsi && mmsi.length !== 9) return toast("El MMSI tiene 9 dígitos.");
    if (await mutar(e.id, (x) => ({ buque: { ...(x.buque || {}), nombre: d.nombre.trim().toUpperCase() || null, imo: imo || null, mmsi: mmsi || null, manual: true } }), "Buque guardado. Buscaremos su señal AIS en la próxima pasada."))
      servidor("aduanaActualizar", { aid: S.aid, eid: e.id, recalcular: true }).catch(() => {});
  }
  if (f.id === "f-req") await mutar(e.id, (x) => ({ requisitos: [...(x.requisitos || []), { id: "r" + Date.now().toString(36), t: d.t.trim(), q: "Agregado por la agencia", e: "neutro", archivos: [] }] }), "Requisito agregado.");
  if (f.id === "f-pago") await mutar(e.id, (x) => ({ pagos: [...(x.pagos || []), { id: "p" + Date.now().toString(36), b: d.b.trim(), e: "neutro", monto: null, vence: null }] }), "Concepto agregado.");
  if (f.id === "f-nota") {
    const interno = !!d.interno;
    if (await mutar(e.id, (x) => ({ bitacora: nota(x, d.x.trim(), interno ? "Interno" : "Agencia") }), "Anotado.")) f.reset();
  }
  if (f.id === "f-cli") {
    await mutar(e.id, () => ({ cliente: { nombre: d.nombre.trim(), telefono: d.telefono.trim(), correo: d.correo.trim() }, mercancia: d.mercancia.trim(), partida: d.partida.trim(),
      diasLibres: d.diasLibres === "" ? null : Math.min(60, Math.max(0, parseInt(d.diasLibres, 10) || 0)) }), "Datos guardados.");
  }
});
$("#raiz").addEventListener("change", async (ev) => {
  const t = ev.target; const e = actual(); if (!e) return;
  if (t.dataset.req) { const n = REQ[t.value][0]; await mutar(e.id, (x) => { const r = x.requisitos.find((y) => y.id === t.dataset.req); r.e = t.value; return { requisitos: x.requisitos, bitacora: nota(x, `${r.t}: ${n}.`) }; }); }
  if (t.dataset.pago) { await mutar(e.id, (x) => { const p = x.pagos.find((y) => y.id === t.dataset.pago); p.e = t.value; return { pagos: x.pagos, bitacora: nota(x, `${p.b}: ${PAGO[t.value][0]}.`) }; }); }
  if (t.dataset.monto) await mutar(e.id, (x) => { const p = x.pagos.find((y) => y.id === t.dataset.monto); p.monto = t.value === "" ? null : Math.round(parseFloat(t.value) * 100) / 100; p.moneda = p.moneda || "USD"; return { pagos: x.pagos }; }, "Monto guardado.");
  if (t.dataset.vence) await mutar(e.id, (x) => { const p = x.pagos.find((y) => y.id === t.dataset.vence); p.vence = t.value || null; if (t.value && p.e === "neutro") p.e = "pend"; return { pagos: x.pagos }; }, "Vencimiento guardado.");
  if (t.dataset.visible) await mutar(e.id, (x) => { const p = x.pagos.find((y) => y.id === t.dataset.visible); p.visibleCliente = t.checked; return { pagos: x.pagos }; });
  if (t.id === "archivo" && pendienteSubir) {
    const f = t.files[0]; const rid = pendienteSubir; pendienteSubir = null; if (!f) return;
    if (f.size > 20 * 1024 * 1024) return toast("El archivo debe pesar menos de 20 MB.");
    const ruta = `aduana/${S.aid}/embarques/${e.id}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_").slice(-60)}`;
    toast("Subiendo…");
    try {
      await fst.uploadBytes(fst.ref(storage, ruta), f, { contentType: f.type || "application/pdf" });
      await mutar(e.id, (x) => { const r = x.requisitos.find((y) => y.id === rid); r.archivos = [...(r.archivos || []), { ruta, nombre: f.name.slice(0, 80), por: "agencia", t: Date.now() }]; if (r.e !== "ok") r.e = "rev"; return { requisitos: x.requisitos, bitacora: nota(x, `Subió «${f.name}» para: ${r.t}.`) }; }, "Documento guardado en el expediente.");
    } catch (x) { toast("No se pudo subir: " + err(x)); }
  }
});
$("#raiz").addEventListener("click", async (ev) => {
  const e = actual(); if (!e) return;
  const s = ev.target.closest("[data-subir]"); if (s) { pendienteSubir = s.dataset.subir; $("#archivo").click(); return; }
  const a = ev.target.closest("[data-archivo]");
  if (a) { try { open(await fst.getDownloadURL(fst.ref(storage, a.dataset.archivo)), "_blank", "noopener"); } catch (x) { toast("No se pudo abrir: " + err(x)); } return; }
  const q = ev.target.closest("[data-quitar-hito]");
  if (q) { const i = +q.dataset.quitarHito; if (await mutar(e.id, (x) => ({ eventosManuales: (x.eventosManuales || []).filter((_, k) => k !== i), bitacora: nota(x, "Quitó un hito registrado a mano.") }), "Hito quitado.")) servidor("aduanaActualizar", { aid: S.aid, eid: e.id, recalcular: true }).catch(() => {}); return; }
  const m = ev.target.closest("[data-modo]");
  if (m) { const modo = m.dataset.modo; if (await mutar(e.id, (x) => ({ modo, bitacora: nota(x, modo === "manual" ? "Pasó el embarque a rastreo manual." : "Activó el rastreo automático.") }), modo === "manual" ? "Rastreo manual activado." : "Rastreo automático activado.") && modo === "auto") servidor("aduanaActualizar", { aid: S.aid, eid: e.id }).catch(() => {}); return; }
  const ar = ev.target.closest("[data-archivar]");
  if (ar) { const activo = ar.dataset.archivar === "no"; await mutar(e.id, (x) => ({ activo, bitacora: nota(x, activo ? "Reactivó el embarque." : "Archivó el embarque.") }), activo ? "Embarque reactivado." : "Embarque archivado."); }
});

/* ---------- Modales ---------- */
const modal = $("#modal");
const cerrar = () => modal.classList.remove("abierto");
modal.addEventListener("click", (ev) => { if (ev.target === modal || ev.target.closest("[data-cerrar]")) cerrar(); });
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") cerrar(); });
function abrir(html, ancha) { const c = $("#modal-caja"); c.className = "caja" + (ancha ? " ancha" : ""); c.innerHTML = html; modal.classList.add("abierto"); c.querySelector("input,button")?.focus(); }

function modalNuevo(msg = "") {
  abrir(`<form id="f-nuevo" style="display:grid;gap:12px">
    <h2 id="modal-tit">Nuevo <em>BL</em></h2>
    <p>Detectamos la naviera, consultamos los hitos y armamos la lista de documentos según la partida.</p>
    <div class="fila"><div class="campo"><label for="n-bl">Número de BL</label><input id="n-bl" class="cod" required maxlength="30" autocomplete="off" spellcheck="false" placeholder="MEDU1234567"></div>
    <div class="campo"><label for="n-cont">Contenedor (opcional)</label><input id="n-cont" class="cod" maxlength="15" autocomplete="off" spellcheck="false" placeholder="MSKU 123456-5"></div></div>
    <div class="fila"><div class="campo"><label for="n-merc">Mercancía</label><input id="n-merc" maxlength="80" placeholder="Galletas dulces"></div>
    <div class="campo"><label for="n-part">Partida arancelaria</label><input id="n-part" class="cod" maxlength="14" placeholder="1905.31"></div></div>
    <div class="fila"><div class="campo"><label for="n-cli">Cliente</label><input id="n-cli" maxlength="80" placeholder="Importadora Ejemplo, C.A."></div>
    <div class="campo"><label for="n-tel">WhatsApp del cliente</label><input id="n-tel" maxlength="30" inputmode="tel" placeholder="+58 412 0000000"></div></div>
    <div class="fila"><div class="campo"><label for="n-nav">Naviera</label><select id="n-nav"><option value="">Detectar sola</option>${Object.entries(NAVIERAS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></div>
    <div class="campo"><label for="n-dias">Días libres en puerto</label><input id="n-dias" type="number" min="0" max="60" placeholder="10"></div></div>
    <details><summary class="ayuda" style="cursor:pointer">Si ya sabes la llegada (o la naviera no tiene API)</summary>
      <div class="fila" style="margin-top:10px"><div class="campo"><label for="n-pod">Puerto de destino</label><select id="n-pod">${opcPuertos("VEPBL")}</select></div>
      <div class="campo"><label for="n-eta">Llegada estimada</label><input id="n-eta" type="date"></div></div></details>
    ${msg ? `<p class="error">${esc(msg)}</p>` : ""}
    <div class="fila-b"><button class="btn oro" type="submit" id="n-ok"><span>Rastrear</span></button><button class="btn fantasma" type="button" data-cerrar>Cancelar</button></div>
  </form>`, true);
  $("#f-nuevo").onsubmit = async (ev) => {
    ev.preventDefault(); const b = $("#n-ok"); b.disabled = true; b.querySelector("span").textContent = "Consultando…";
    const eta = $("#n-eta").value;
    try {
      const r = await servidor("aduanaRastrear", { aid: S.aid, bl: $("#n-bl").value, contenedor: $("#n-cont").value, mercancia: $("#n-merc").value, partida: $("#n-part").value,
        cliente: { nombre: $("#n-cli").value, telefono: $("#n-tel").value }, naviera: $("#n-nav").value || null, diasLibres: $("#n-dias").value,
        eta: eta ? eta + "T12:00:00Z" : null, pod: eta ? $("#n-pod").value : null });
      cerrar(); S.sel = r.eid; S.pestana = "rastreo"; document.body.classList.add("viendo"); lista(); detalle(); setTimeout(() => S.mapa?.redimensionar(), 60);
      toast(r.repetido ? "Ese BL ya estaba en tu torre: te lo mostramos." : r.naviera?.nombre ? `Naviera detectada: ${r.naviera.nombre}.` : "Embarque creado. Elige la naviera o registra los hitos a mano.");
    } catch (x) { modalNuevo(err(x)); }
  };
}
$("#nuevo").onclick = () => modalNuevo();
$("#salir").onclick = () => fa.signOut(auth);

async function modalCompartir(e) {
  if (!e) return;
  abrir('<h2 id="modal-tit">Compartir con <em>el cliente</em></h2><p>Creando el enlace…</p>');
  let url;
  try { url = (await servidor("aduanaCompartir", { aid: S.aid, eid: e.id })).url; } catch (x) { abrir(`<h2 id="modal-tit">No se pudo <em>compartir</em></h2><p>${esc(err(x))}</p><div class="fila-b"><button class="btn fantasma" data-cerrar>Cerrar</button></div>`); return; }
  const txt = `Hola${e.cliente?.nombre ? " " + e.cliente.nombre : ""}, te comparto el seguimiento de tu importación (BL ${e.bl}). Aquí ves dónde va el buque, la fecha de llegada y los documentos que faltan; puedes subirlos desde el mismo enlace:\n${url}\n\n${S.ag?.nombre || ""}`;
  const tel = (e.cliente?.telefono || "").replace(/\D/g, "");
  abrir(`<h2 id="modal-tit">Compartir con <em>el cliente</em></h2>
    <p>Tu cliente ve el buque, los hitos, los documentos y los pagos con la marca de tu agencia. No ve tus notas internas ni sus datos de contacto.</p>
    <textarea id="m-texto" aria-label="Mensaje para el cliente">${esc(txt)}</textarea>
    <div class="fila-b"><a class="btn oro" target="_blank" rel="noopener" href="https://wa.me/${tel}?text=${encodeURIComponent(txt)}">Enviar por WhatsApp</a>
    <button class="btn cristal" type="button" id="m-copiar">Copiar</button><a class="btn fantasma" href="${esc(url)}" target="_blank" rel="noopener">Ver portal</a></div>
    <p class="ayuda"><button class="enlace" type="button" id="m-revocar">Desactivar este enlace</button> · <button class="enlace" type="button" data-cerrar>Cerrar</button></p>`, true);
  $("#m-copiar").onclick = async () => { try { await navigator.clipboard.writeText($("#m-texto").value); toast("Mensaje copiado."); } catch { $("#m-texto").select(); toast("Selecciona el texto y cópialo."); } };
  $("#m-revocar").onclick = async () => { try { await servidor("aduanaCompartir", { aid: S.aid, eid: e.id, revocar: true }); cerrar(); toast("Enlace desactivado: el cliente ya no puede abrirlo."); } catch (x) { toast(err(x)); } };
}

/* ============ Sesión ============ */
fa.onAuthStateChanged(auth, async (u) => {
  S.u = u; S.desc.forEach((f) => f()); S.desc = [];
  if (!u) return pantallaAcceso();
  try {
    const s = await fs.getDoc(fs.doc(db, "aduana_usuarios", u.uid));
    if (s.exists()) iniciar(s.data().aid); else pantallaAlta();
  } catch (x) { raiz.innerHTML = `<div class="acceso"><div class="tarjeta"><h1>Algo <em>falló</em></h1><p>${esc(err(x))}</p></div></div>`; }
});
