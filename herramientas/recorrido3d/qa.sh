#!/usr/bin/env bash
# Control de calidad visual en Cloud Shell: capturas WebGL del recorrido publicadas en el puerto 8080 (Vista previa web).
set -e
cd "$(dirname "$0")"
[ -x ~/.venv-qa/bin/python ] || python3 -m venv ~/.venv-qa
~/.venv-qa/bin/pip install -q --disable-pip-version-check playwright
~/.venv-qa/bin/python -m playwright install --with-deps chromium >/tmp/pw.log 2>&1
rm -rf ~/qa
~/.venv-qa/bin/python qa.py "${1:-https://despegue.io/inmobiliaria/demo/recorrido3d/?qa=1}" ~/qa
pkill -f "http.server 8080" 2>/dev/null || true
cd ~/qa && (python3 -m http.server 8080 >/dev/null 2>&1 &)
echo "QA-LISTO: abre Vista previa web en el puerto 8080"
