#!/usr/bin/env bash
# Prueba de extremo a extremo «como si llegaran las fotos de un asesor»:
# panorámicas 8K -> fotos simuladas de iPhone 0,5× (con imperfecciones) -> carpeta estándar -> preparar -> capturas QA.
set -e
cd "$(dirname "$0")"
V=~/.venv-recorrido3d
[ -x $V/bin/python ] || python3 -m venv $V
$V/bin/pip install -q --disable-pip-version-check onnxruntime numpy pillow pillow-heif opencv-python-headless
P="https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG"
C=~/.cache/despegue-recorrido3d/fuentes; mkdir -p $C
I=~/prueba_inmueble; rm -rf $I ~/prueba_web; mkdir -p $I
echo '{"titulo":"Prueba iPhone 0,5×","subtitulo":"Fotos simuladas de un asesor"}' > $I/inmueble.json
n=0
for par in "lythwood_lounge:Salón principal:" "relax_inn_seaview_suite:Suite principal:" "en_suite:Baño en suite:" "hotel_room:Dormitorio con errores:--fallos"; do
  IFS=: read -r pano nombre extra <<< "$par"; n=$((n+1))
  f=$C/$pano.jpg; [ -s $f ] || curl -sL -o $f "$P/$pano.jpg"
  $V/bin/python simular_iphone.py $f "$I/0$n $nombre" --semilla $n $extra
done
mkdir -p ~/prueba_web
cp ../../public/inmobiliaria/demo/recorrido3d/{index.html,visor.js,visor.css} ~/prueba_web/
mkdir -p ~/prueba_web/assets && cp -r ../../public/assets/fonts ~/prueba_web/assets/
time $V/bin/python preparar.py --carpeta $I ~/prueba_web/media
pkill -f "http.server 8081" 2>/dev/null || true
(cd ~/prueba_web && python3 -m http.server 8081 >/dev/null 2>&1 &)
sleep 1
./qa.sh "http://localhost:8081/?qa=1"
cp ~/prueba_web/media/calidad.json ~/qa/
