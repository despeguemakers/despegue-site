#!/usr/bin/env python3
"""Simula la captura de un asesor con el iPhone (0,5×, vertical, 6 fotos cada 60° + techo) a partir de
una panorámica. Sirve para probar el flujo completo sin salir a fotografiar.

Imperfecciones simuladas: giro irregular (±7°), teléfono inclinado (±5°) y torcido (±3°),
exposición distinta en cada foto (±18 %) y EXIF de iPhone (13 mm equivalentes y hora de captura).

Uso:  python simular_iphone.py panoramica.jpg carpeta_ambiente [--semilla 1] [--fallos]
      --fallos  además deja una foto borrosa y un hueco sin fotografiar (para probar el control de calidad)
"""
import argparse
import math
import sys
from datetime import datetime, timedelta
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from preparar import abrir_equirect_simple, rot  # noqa: E402

HFOV, VFOV = 89.9, 106.2      # iPhone 0,5× (13 mm eq.) en vertical


def toma(eq, yaw, pitch, roll, ancho=1512):
    alto = int(round(ancho * 4 / 3))
    f = (ancho / 2) / math.tan(math.radians(HFOV) / 2)
    xs, ys = np.meshgrid(np.arange(ancho) - ancho / 2 + .5, np.arange(alto) - alto / 2 + .5)
    cr, sr = math.cos(roll), math.sin(roll)
    x, y = xs * cr - ys * sr, xs * sr + ys * cr
    d = np.stack([x, -y, np.full_like(x, f)], -1) @ rot(yaw, pitch).T
    lon = np.arctan2(d[..., 0], d[..., 2]); lat = np.arcsin(np.clip(d[..., 1] / np.linalg.norm(d, axis=-1), -1, 1))
    h, w = eq.shape[:2]
    mx = ((lon / (2 * math.pi) + .5) * w - .5).astype(np.float32); my = ((.5 - lat / math.pi) * h - .5).astype(np.float32)
    return cv2.remap(eq, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


def guardar(img, ruta, hora):
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    ex = Image.Exif()
    ex[0x010F], ex[0x0110] = "Apple", "iPhone (simulado)"
    ifd = ex.get_ifd(0x8769)
    ifd[0xA405] = 13                                   # FocalLengthIn35mmFilm
    ifd[0x9003] = hora.strftime("%Y:%m:%d %H:%M:%S")    # DateTimeOriginal
    im.save(ruta, quality=90, exif=ex)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("panoramica"); ap.add_argument("salida")
    ap.add_argument("--semilla", type=int, default=1); ap.add_argument("--fallos", action="store_true")
    a = ap.parse_args()
    rng = np.random.default_rng(a.semilla)
    eq = abrir_equirect_simple(a.panoramica)
    sal = Path(a.salida); sal.mkdir(parents=True, exist_ok=True)
    hora = datetime(2026, 11, 27, 10, 0, 0)
    tomas = [(k * 60 + rng.uniform(-7, 7), rng.uniform(-5, 5)) for k in range(6)] + [(rng.uniform(-20, 20), 72 + rng.uniform(-6, 6))]
    if a.fallos:
        tomas.pop(3)                                   # hueco: se saltó una foto
    for i, (y, p) in enumerate(tomas):
        img = toma(eq, math.radians(y), math.radians(p), math.radians(rng.uniform(-3, 3)))
        img = np.clip(img * rng.uniform(.82, 1.18), 0, 1)
        if a.fallos and i == 1:
            img = cv2.GaussianBlur(img, (0, 0), 6)      # foto movida
        guardar(img, sal / f"IMG_{4100 + i}.JPG", hora + timedelta(seconds=7 * i))
    print(f"{len(tomas)} fotos simuladas en {sal}")


if __name__ == "__main__":
    main()
