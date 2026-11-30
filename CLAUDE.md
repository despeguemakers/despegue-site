# despegue-site · instrucciones para Claude

## R5 · Un solo formato para todo el conglomerado (obligatorio)

Toda página de una línea de software de Despegue Labs (landing, demo, bienvenida, portal) parte de la plantilla de
Despegue Inmobiliario: `public/inmobiliaria/index.html` + `public/inmobiliaria/assets/inmo.css` + `inmo.js`.
No se diseña desde cero. Solo cambian el color de acento, la metáfora del héroe, el contenido y, en paneles, la tipografía de panel.

No negociable:
1. Oscuro por defecto y botón sol/luna compartido (`/assets/tema.css`, `/assets/tema.js`), con bloque `[data-tema="claro"]` completo.
2. Logo del cohete (`/assets/home/logo-96.png`) + «Despegue» en Unbounded + nombre de la línea en versalitas.
3. Instrument Serif en titulares (palabra clave en `<em>` con el acento), Geist en texto, etiquetas en versalitas.
4. Cabecera de cristal en píldora; botones `oro`, `cristal`, `fantasma`.
5. Héroe fijo de 280 vh con una forma propia de la línea que se abre (casa, contenedor…), chips y frase final.
6. Cifras, método con teléfono, antes/después, galería horizontal, bento con foco, compartir, planes, preguntas, cierre con foto.
7. Grano, barra de progreso, apariciones, piano con aviso que se oculta en planes, `prefers-reduced-motion`.
8. La demo, la app y el portal de cada línea usan la misma identidad que su landing.
9. Tipografía de panel por línea (demo, app, portal; la landing no cambia).

Acentos: Inmobiliario latón `#C9A45C`/`#E3C58F` · holding fuego del logo.
Antes de publicar: renderizar en 1440 px y 390 px, en oscuro y en claro, y revisar como el cliente (R2).
Reglas completas: documento del proyecto `claude/reglas-del-proyecto.md`.

