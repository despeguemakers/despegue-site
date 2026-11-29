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
9. Tipografía de panel por línea (demo, app, portal; la landing no cambia): Aduana = Barlow Condensed (titulares y cifras, mayúsculas,
   palabra clave en acento sin cursiva) + IBM Plex Mono (BL, contenedor, partida, IMO, MMSI) + Geist (texto).
   Fuentes OFL alojadas en `/aduana/assets/fuentes/`; estilos en `/aduana/assets/panel.css`.

Acentos: Inmobiliario latón `#C9A45C`/`#E3C58F` · Aduana ámbar `#E58A3A`/`#F4B870` · holding fuego del logo.
Antes de publicar: renderizar en 1440 px y 390 px, en oscuro y en claro, y revisar como el cliente (R2).
Reglas completas: documento del proyecto `claude/reglas-del-proyecto.md`.

## Despegue Aduana · MVP
- Servidor: `functions/lib/aduana.js` (+ `aduana-datos.js`, `aduana-rutas.json`). Pruebas: `node pruebas/aduana.test.mjs` y reglas en `pruebas/reglas.test.mjs`.
- App del agente `/aduana/app/` · portal del cliente `/aduana/s/?t=…` · piezas comunes `/aduana/assets/vista.js`.
- Rutas por agua: `python3 herramientas/aduana/rutas.py` (sin red; regenera `functions/lib/aduana-rutas.json`).
- Claves (las pone el titular): `bash herramientas/configurar-claves.sh aisstream|terminal49|maersk|cmacgm|hapag`.
