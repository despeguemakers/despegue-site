/* Despegue Aduana · portal del cliente. El enlace (?t=…) es la credencial: lee una copia pública con lo justo
   (sin notas internas, contactos ni rutas de archivos) y permite subir documentos por el servidor. */
import { $, esc, fmt, hace, estado, REQ, PAGO, lineaTiempo, crearMapa, etiquetaPosicion } from "./vista.js";

const V = "11.0.2";
const t = new URLSearchParams(location.search).get("t") || "";
const toast = (m) => { const x = $("#toast"); x.textContent = m; x.classList.add("ver"); clearTimeout(toast.h); toast.h = setTimeout(() => x.classList.remove("ver"), 3200); };
const panel = $("#panel");
const fallo = (titulo, txt) => { panel.innerHTML = `<div class="resumen"><span class="etiqueta">Portal del cliente</span><h1 class="panel-tit">${titulo}</h1><p class="ruta">${txt}</p></div>`; $("#etq-pos").textContent = "Sin datos"; };
if (!/^[A-Za-z0-9_-]{16,40}$/.test(t)) { fallo("Enlace <em>incompleto</em>", "Pide a tu agente de aduanas que te envíe de nuevo el enlace de seguimiento."); throw new Error("sin token"); }

const [fb, fs, ffn] = await Promise.all(["app", "firestore", "functions"].map((m) => import(`https://www.gstatic.com/firebasejs/${V}/firebase-${m}.js`)));
const app = fb.initializeApp(await fetch("/__/firebase/init.json").then((r) => r.json()));
const db = fs.getFirestore(app);
const subir = ffn.httpsCallable(ffn.getFunctions(app, "europe-southwest1"), "aduanaSubirCliente");
const mapa = crearMapa("mapa", { alBarco: () => E && toast(etiquetaPosicion(E)) });
let E = null, pestana = "rastreo", pendiente = null;

const TABS = [["rastreo", "Rastreo"], ["documentos", "Documentos"], ["pagos", "Pagos"], ["novedades", "Novedades"]];
const VISTA = {
  rastreo: (e) => `<p class="titulo-sec"><span>Hitos de tu contenedor</span></p>${lineaTiempo(e.eventos || [])}
    <p class="nota">Actualizado ${hace(e.actualizado)}. ${e.posicion?.fuente === "estimada" ? "En alta mar la posición es estimada por la ruta: se corrige al recibir la señal AIS del buque." : ""}</p>`,
  documentos: (e) => `<p class="titulo-sec"><span>Documentos de tu importación</span></p>
    <ul class="lista">${(e.requisitos || []).map((r) => { const [n, c] = REQ[r.e] || REQ.neutro; const puede = r.e !== "ok" && !/^Agente|^Naviera/.test(r.q || "");
      return `<li class="item"><span class="txt"><b>${esc(r.t)}${r.opcional ? '<span class="chip-op">si aplica</span>' : ""}</b><small>${esc(r.q || "")}${r.n ? ` · ${r.n} archivo${r.n > 1 ? "s" : ""} recibido${r.n > 1 ? "s" : ""}` : ""}</small></span>
      <span class="acc">${puede ? `<button class="subir" type="button" data-subir="${esc(r.id)}">Subir</button>` : ""}<span class="est ${c}">${n}</span></span></li>`; }).join("")}</ul>
    <input type="file" id="archivo" hidden accept=".pdf,image/*">
    <p class="nota">Sube PDF o fotos de hasta 7 MB. Tu agente los revisa y te avisa si falta algo.</p>`,
  pagos: (e) => `<p class="titulo-sec"><span>Pagos</span></p>
    <ul class="lista">${(e.pagos || []).map((p) => { const [n, c] = PAGO[p.e] || PAGO.neutro;
      return `<li class="item"><span class="txt"><b>${esc(p.b)}</b><small>${p.monto != null ? `<span class="cod">${Number(p.monto).toLocaleString("es-VE", { minimumFractionDigits: 2 })}</span> · ` : ""}${p.vence ? "vence " + fmt(Date.parse(p.vence + "T12:00:00")) : "sin fecha"}</small></span><span class="est ${c}">${n}</span></li>`; }).join("")}</ul>
    <p class="nota">Los impuestos se pagan por los canales oficiales. Este portal solo muestra el estado que registra tu agente.</p>`,
  novedades: (e) => `<p class="titulo-sec"><span>Novedades</span></p>${[...(e.bitacora || [])].reverse().map((b) => `<div class="bit-li"><b>${esc(b.q)}</b><span>${esc(b.x)}</span><small>${fmt(b.t, true)}</small></div>`).join("") || '<p class="nota">Sin novedades por ahora.</p>'}`,
};
function titulo(m) { const w = String(m || "Tu importación").trim().split(/\s+/); return w.length > 1 ? `${esc(w.slice(0, -1).join(" "))} <em>${esc(w.at(-1))}</em>` : `<em>${esc(w[0])}</em>`; }
function pintar() {
  const e = E; const [txt, cls] = estado(e.estado);
  $("#p-ini").textContent = e.agencia?.iniciales || "AG"; $("#p-nom").textContent = e.agencia?.nombre || "Tu agencia de aduanas";
  document.title = `BL ${e.bl} · ${e.agencia?.nombre || "Seguimiento"}`;
  const wa = (e.agencia?.whatsapp || "").replace(/\D/g, "");
  if (wa) { const a = $("#p-wa"); a.hidden = false; a.href = `https://wa.me/${wa}?text=${encodeURIComponent(`Hola, te escribo por mi importación con BL ${e.bl}.`)}`; }
  const req = (e.requisitos || []).filter((r) => !r.opcional), listos = req.filter((r) => r.e === "ok").length;
  const libres = e.ata && e.diasLibres ? e.ata + e.diasLibres * 864e5 : null;
  if (document.activeElement?.id === "archivo") return;
  panel.innerHTML = `<div class="resumen"><div class="t"><div><span class="etiqueta">BL <span class="cod">${esc(e.bl)}</span></span><h1 class="panel-tit" style="margin-top:10px">${titulo(e.mercancia)}</h1></div><span class="est ${cls}">${txt}</span></div>
      <p class="ruta">${esc(e.pol?.nombre || "Origen")} → <b>${esc(e.pod?.nombre || "destino")}</b>${(e.contenedores || []).length ? ` · <span class="cod">${e.contenedores.map(esc).join(", ")}</span>` : ""}${e.naviera ? ` · ${esc(e.naviera)}` : ""}</p>
      <div class="datos"><div class="dato"><small>${e.ata ? "Llegó" : "Llegada estimada"}</small><b>${fmt(e.ata || e.eta)}</b></div><div class="dato"><small>Documentos</small><b>${listos} de ${req.length}</b></div>
      <div class="dato"><small>${libres ? "Libres hasta" : "Días libres"}</small><b>${libres ? fmt(libres) : e.diasLibres || "—"}</b></div></div></div>
    <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === pestana}">${n}${k === "documentos" && req.length - listos ? ` <span class="n">${req.length - listos}</span>` : ""}</button>`).join("")}</div>
    <div class="contenido" id="contenido" role="tabpanel">${VISTA[pestana](e)}</div>`;
  $("#etq-b").innerHTML = e.buque?.nombre ? `Buque <em>${esc(e.buque.nombre)}</em>` : `BL <em>${esc(e.bl)}</em>`;
  $("#etq-pos").textContent = etiquetaPosicion(e);
  mapa?.pintar(e);
}
panel.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-tab]"); if (b) { pestana = b.dataset.tab; pintar(); return; }
  const s = ev.target.closest("[data-subir]"); if (s) { pendiente = s.dataset.subir; $("#archivo").click(); }
});
panel.addEventListener("change", async (ev) => {
  if (ev.target.id !== "archivo" || !pendiente) return;
  const f = ev.target.files[0]; const id = pendiente; pendiente = null; if (!f) return;
  if (f.size > 7 * 1024 * 1024) return toast("El archivo debe pesar menos de 7 MB.");
  toast("Subiendo…");
  const datos = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = mal; r.readAsDataURL(f); });
  try { await subir({ t, req: id, nombre: f.name, tipo: f.type || "application/pdf", datos }); toast("Recibido. Tu agente lo revisará."); }
  catch (x) { toast((x?.message || "No se pudo subir.").replace(/^.*?:\s*/, "")); }
});
fs.onSnapshot(fs.doc(db, "aduana_compartido", t), (s) => {
  if (!s.exists()) return fallo("Enlace <em>inactivo</em>", "Este enlace ya no está activo. Pide uno nuevo a tu agente de aduanas.");
  E = s.data(); pintar();
}, () => fallo("Enlace <em>inactivo</em>", "Este enlace ya no está activo. Pide uno nuevo a tu agente de aduanas."));
