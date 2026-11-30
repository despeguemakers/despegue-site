#!/usr/bin/env bash
# Publica despegue.io en Firebase Hosting (sitio despegue-labs). Pensado para Google Cloud Shell.
# 1) Antes del primer despliegue guarda una copia exacta de la landing de marketing actual y la publica en /marketing/.
# 2) Conserva en la raíz los archivos que esa landing usa (logo, video, favicon, páginas legales).
set -euo pipefail
cd "$(dirname "$0")"
RESPALDO="$HOME/respaldo-despegue-marketing"
ARCHIVOS="logo.png background.mp4 favicon.ico politicas-de-privacidad.html terminos-y-condiciones.html"

if [ ! -f "$RESPALDO/index.html" ]; then
  echo "→ Guardando copia de la landing actual de despegue.io…"
  mkdir -p "$RESPALDO"
  curl -fsSL "https://despegue.io/?v=$(date +%s)" -o "$RESPALDO/index.html"
  if ! grep -q "sibforms" "$RESPALDO/index.html"; then
    # La raíz ya es el holding: la copia publicada vive en /marketing/ (así funciona también en GitHub Actions).
    curl -fsSL "https://despegue.io/marketing/?v=$(date +%s)" -o "$RESPALDO/index.html"
    grep -q "sibforms" "$RESPALDO/index.html" || { echo "No encontré la landing de marketing; no se publica."; rm "$RESPALDO/index.html"; exit 1; }
  fi
fi
for f in $ARCHIVOS; do
  [ -f "$RESPALDO/$f" ] || curl -fsSL "https://despegue.io/$f" -o "$RESPALDO/$f" || echo "  (aviso) no se encontró $f"
done

mkdir -p public/marketing
cp "$RESPALDO"/* public/marketing/
for f in $ARCHIVOS; do [ -f "$RESPALDO/$f" ] && cp "$RESPALDO/$f" public/; done

# Recorrido 3D: fotos normales -> mapas de profundidad (Depth Anything V2, ONNX en CPU). Todo local y con caché.
R3D=public/inmobiliaria/demo/recorrido3d
if [ -f "$R3D/tomas.json" ] && [ "${SIN_3D:-0}" != "1" ]; then
  echo "→ Preparando el recorrido 3D (profundidad con IA local)…"
  VENV="$HOME/.venv-recorrido3d"
  [ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --disable-pip-version-check onnxruntime numpy pillow pillow-heif opencv-python-headless
  rm -rf "$R3D/media"
  "$VENV/bin/python" herramientas/recorrido3d/preparar.py "$R3D/tomas.json" "$R3D/media" --cache "$HOME/.cache/despegue-recorrido3d"
fi

PROYECTO="${FIREBASE_PROJECT:-}"
if [ -z "$PROYECTO" ]; then
  echo "→ Buscando el proyecto de Firebase que contiene el sitio despegue-labs…"
  for p in $(firebase projects:list --json | python3 -c "import sys,json;print(' '.join(x['projectId'] for x in json.load(sys.stdin).get('result',[])))"); do
    if firebase hosting:sites:list --project "$p" --json 2>/dev/null | grep -q '"despegue-labs"\|sites/despegue-labs'; then PROYECTO="$p"; break; fi
  done
fi
[ -n "$PROYECTO" ] || { echo "No encontré el proyecto. Ejecuta: FIREBASE_PROJECT=<id> ./deploy.sh"; exit 1; }
# Sitio del producto (inmobiliaria.despegue.io): misma web, con la página inmobiliaria en la raíz.
# Regla R1: despegue.io es el holding; cada producto vive en su propio sitio.
SITIO_INMO="despegue-inmobiliaria"
rm -rf build-inmobiliaria && cp -a public build-inmobiliaria
# R1: el sitio inmobiliario no lleva otras líneas de producto.
rm -rf build-inmobiliaria/aduana
cp public/inmobiliaria/index.html build-inmobiliaria/index.html
# Servidor (Cloud Functions en Madrid) y reglas de Storage. La plantilla de la landing viaja con la función.
cp public/inmobiliaria/l/index.html functions/plantilla.html
(cd functions && npm ci --no-audit --no-fund --omit=dev >/dev/null 2>&1 || npm i --no-audit --no-fund --omit=dev >/dev/null)
DESTINOS="functions,storage,hosting:despegue-labs,firestore:rules,firestore:indexes"
if firebase hosting:sites:list --project "$PROYECTO" --json 2>/dev/null | grep -q "$SITIO_INMO"; then
  DESTINOS="$DESTINOS,hosting:$SITIO_INMO"
elif firebase hosting:sites:create "$SITIO_INMO" --project "$PROYECTO" >/dev/null 2>&1; then
  echo "→ Sitio $SITIO_INMO creado"; DESTINOS="$DESTINOS,hosting:$SITIO_INMO"
else
  echo "  (aviso) no se pudo crear el sitio $SITIO_INMO; se publica solo despegue.io"
fi

echo "→ Publicando en el proyecto $PROYECTO ($DESTINOS)…"
firebase deploy --only "$DESTINOS" --project "$PROYECTO" --message "despegue.io + inmobiliaria" --force --non-interactive
echo "✔ Listo: https://despegue.io  ·  https://despegue.io/inmobiliaria/  ·  https://$SITIO_INMO.web.app"
