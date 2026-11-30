#!/usr/bin/env python3
"""Diagnóstico: por qué la foto del techo no encaja (inliers por vista virtual y contra cada foto)."""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import preparar as P

carpeta = Path(sys.argv[1])
fs = sorted(carpeta.glob("*.JPG")) + sorted(carpeta.glob("*.jpg"))
fotos = [P.leer_foto(str(f), 2400)[0] for f in fs]
Ks = [P.K_desde_fov(f, 89.9) for f in fotos]
rng = np.random.default_rng(3)
R_ = [P.rasgos(f) for f in fotos]
print("rasgos por foto:", [len(r[0]) for r in R_])
t = len(fotos) - 1
for j in range(t):
    for razon in (0.75, 0.85):
        R, inl = P.rotacion_relativa(R_[j], R_[t], Ks[j], Ks[t], rng, razon, 5)
        print(f"techo vs foto {j} (razón {razon}): inliers {inl}")
inf = {"avisos": [], "fotos": [P.calidad_foto(f, {"archivo": x.name, "focal35": 13}) for f, x in zip(fotos, fs)]}
fotos_anillo = fotos[:t]
Rs = P.registrar(fotos_anillo, Ks[:t], inf)
mos, mcob, _, _ = P.proyectar(fotos_anillo, Ks[:t], Rs, W=2048)
from PIL import Image
Image.fromarray((mos * 255).astype(np.uint8)).save("/tmp/diag_mosaico.jpg")
for pitch in (70, 45):
    for yaw in range(0, 360, 60):
        Rv = P.matriz_vista(math.radians(yaw), math.radians(pitch))
        v, vc = P.render_vista(mos, mcob, Ks[t], fotos[t].shape, Rv)
        r = P.rasgos(v)
        R, inl = P.rotacion_relativa(r, R_[t], Ks[t], Ks[t], rng, 0.85, 5)
        print(f"vista pitch {pitch} yaw {yaw}: cobertura {vc:.2f}, rasgos {len(r[0])}, inliers {inl}")
        if pitch == 70 and yaw == 0:
            Image.fromarray((v * 255).astype(np.uint8)).save("/tmp/diag_vista.jpg")
Image.fromarray((fotos[t] * 255).astype(np.uint8)).save("/tmp/diag_techo.jpg")
