// Modo claro / oscuro con botón sol-luna. El oscuro es el diseño original; la elección se recuerda.
(() => {
  const raiz = document.documentElement;
  const btn = document.querySelector(".tema-btn");
  if (!btn) return;
  const pintar = () => {
    const claro = raiz.dataset.tema === "claro";
    btn.setAttribute("aria-pressed", claro);
    btn.setAttribute("aria-label", claro ? "Cambiar a modo oscuro" : "Cambiar a modo claro");
    btn.title = claro ? "Modo oscuro" : "Modo claro";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = claro ? "#F6F7FB" : meta.dataset.oscuro || meta.content;
  };
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && !meta.dataset.oscuro) meta.dataset.oscuro = meta.content;
  pintar();
  btn.addEventListener("click", () => {
    const nuevo = raiz.dataset.tema === "claro" ? "oscuro" : "claro";
    const aplicar = () => {
      if (nuevo === "claro") raiz.dataset.tema = "claro"; else delete raiz.dataset.tema;
      try { localStorage.setItem("dl-tema", nuevo); } catch (e) {}
      pintar();
      dispatchEvent(new CustomEvent("tema", { detail: nuevo }));
    };
    const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar();
    const radio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(aplicar).ready.then(() => {
      raiz.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.16,1,.3,1)", pseudoElement: "::view-transition-new(root)" });
    });
  });
})();
