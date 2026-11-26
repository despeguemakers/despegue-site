// Menú desplegable de Software y menú móvil.
document.querySelectorAll(".desplegable > button").forEach((b) => {
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const d = b.parentElement, abierto = d.classList.toggle("abierto");
    b.setAttribute("aria-expanded", abierto);
  });
});
document.addEventListener("click", () => document.querySelectorAll(".desplegable.abierto").forEach((d) => {
  d.classList.remove("abierto"); d.querySelector("button").setAttribute("aria-expanded", "false");
}));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.click(); });
const ham = document.querySelector(".hamburguesa");
if (ham) ham.addEventListener("click", () => {
  const c = document.querySelector(".cab"), a = c.classList.toggle("abierta");
  ham.setAttribute("aria-expanded", a);
});
const anio = document.getElementById("anio");
if (anio) anio.textContent = new Date().getFullYear();
