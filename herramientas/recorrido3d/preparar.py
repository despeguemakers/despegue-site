#!/usr/bin/env python3
"""Despegue · Recorrido inmersivo: de fotos del iPhone (0,5×) a habitaciones 3D envolventes.

Entrada estándar (recomendada):  una carpeta por inmueble con una subcarpeta numerada por ambiente.
    Inmueble/
      inmueble.json            (opcional: {"titulo": "...", "subtitulo": "..."})
      01 Salón/  IMG_0001.HEIC … IMG_0007.HEIC
      02 Cocina/ …
  Las fotos se ordenan por hora de captura (EXIF). Se admiten HEIC, JPG, PNG y panorámicas 2:1.

Para cada ambiente:
  1. Une las fotos en una vista esférica (OpenCV estima la rotación de cada foto; la proyección,
     la compensación de exposición y la mezcla son propias). Si algo falla, nunca rompe el recorrido:
     usa las fotos que sí encajan o, en último caso, una sola foto con el giro limitado.
  2. Mejora la imagen (blancos, exposición, sombras, claridad, nitidez).
  3. Calcula la profundidad con IA local (Depth Anything V2 Small, Apache-2.0) alineada con el suelo.
  4. Control de calidad con mensajes accionables para el asesor (calidad.json).

Uso:
  python preparar.py --carpeta Inmueble/ salida/
  python preparar.py tomas.json salida/            (configuración manual, admite panorámicas por URL)
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

try:  # fotos HEIC del iPhone
    import pillow_heif
    pillow_heif.register_heif_opener()
except Exception:  # noqa: BLE001
    pillow_heif = None

MODELOS = [
    "https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx",
    "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx",
]
LADO = 518
ANCHO_EQ, ANCHO_EQ_M, ANCHO_PROF = 4096, 2048, 1024
D_MIN, D_MAX = 0.35, 30.0
EXT = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".tif", ".tiff"}
FOV_05 = (89.9, 106.2)   # iPhone 0,5× (13 mm eq.) en vertical: ancho × alto


# ================================================================ utilidades
def descargar(url: str, destino: Path) -> Path:
    if destino.exists() and destino.stat().st_size > 0:
        return destino
    destino.parent.mkdir(parents=True, exist_ok=True)
    print(f"  descargando {url.split('/')[-1][:60]}…", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Despegue/1.0"})
    tmp = destino.with_suffix(".tmp")
    with urllib.request.urlopen(req, timeout=300) as r, open(tmp, "wb") as f:
        while b := r.read(1 << 20):
            f.write(b)
    tmp.rename(destino)
    return destino


def local(fuente: str, cache: Path) -> str:
    if fuente.startswith("http"):
        nombre = "".join(c if c.isalnum() else "_" for c in fuente)[-120:]
        return str(descargar(fuente, cache / "fuentes" / nombre))
    return fuente


def leer_foto(ruta: str, lado_max: int = 0) -> tuple[np.ndarray, dict]:
    """Abre una foto (HEIC/JPG…), la endereza según EXIF y devuelve también sus metadatos útiles."""
    im = Image.open(ruta)
    meta = {"archivo": Path(ruta).name, "focal35": None, "hora": None}
    try:
        ex = im.getexif()
        ifd = ex.get_ifd(0x8769)
        f35 = ifd.get(0xA405)
        meta["focal35"] = float(f35) if f35 else None
        h = ifd.get(0x9003) or ex.get(0x0132)
        if h:
            meta["hora"] = datetime.strptime(str(h)[:19], "%Y:%m:%d %H:%M:%S")
    except Exception:  # noqa: BLE001
        pass
    im = ImageOps.exif_transpose(im).convert("RGB")
    if lado_max and max(im.size) > lado_max:
        im.thumbnail((lado_max, lado_max), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0, meta


def abrir_equirect_simple(ruta: str) -> np.ndarray:
    return leer_foto(ruta)[0]


def direcciones(w: int, h: int):
    lon = ((np.arange(w) + .5) / w - .5) * 2 * math.pi
    lat = (.5 - (np.arange(h) + .5) / h) * math.pi
    return np.meshgrid(lon, lat)


def vec(lon, lat):
    return np.stack([np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)], -1)


def rot(yaw: float, pitch: float) -> np.ndarray:
    cp, sp, cy, sy = math.cos(pitch), math.sin(pitch), math.cos(yaw), math.sin(yaw)
    rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    return ry @ rx


def vista(eq: np.ndarray, yaw: float, pitch: float, fov: float, lado: int) -> np.ndarray:
    import cv2
    f = (lado / 2) / math.tan(fov / 2)
    xs, ys = np.meshgrid(np.arange(lado) - lado / 2 + .5, np.arange(lado) - lado / 2 + .5)
    d = np.stack([xs, -ys, np.full_like(xs, f)], -1) @ rot(yaw, pitch).T
    lon = np.arctan2(d[..., 0], d[..., 2])
    lat = np.arcsin(np.clip(d[..., 1] / np.linalg.norm(d, axis=-1), -1, 1))
    h, w = eq.shape[:2]
    return cv2.remap(eq, ((lon / (2 * math.pi) + .5) * w - .5).astype(np.float32),
                     ((.5 - lat / math.pi) * h - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def slug(t: str) -> str:
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-") or "ambiente"


def luminancia(x):
    return x @ np.array([.2126, .7152, .0722], np.float32)


# ================================================================ 1. unión de fotos
def calidad_foto(img: np.ndarray, meta: dict) -> dict:
    import cv2
    g = cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    s = 1000 / max(g.shape)
    g = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    nit = float(cv2.Laplacian(g, cv2.CV_32F).var())
    lum = luminancia(img[::4, ::4])
    return {"archivo": meta["archivo"], "nitidez": round(nit, 1), "brillo": round(float(lum.mean()), 3),
            "quemado": round(float((lum > .98).mean()), 3), "focal35": meta["focal35"]}


def mapa(img, K, R, d_cv):
    """Para cada dirección del mundo, coordenadas en la foto y peso (1 en el centro, 0 en el borde)."""
    h, w = img.shape[:2]
    c = d_cv @ R            # filas: (Rᵀ·d) -> del mundo a la cámara
    z = c[..., 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        px = K[0, 0] * c[..., 0] / z + K[0, 2]
        py = K[1, 1] * c[..., 1] / z + K[1, 2]
    dentro = (z > .05) & (px >= 0) & (px <= w - 1) & (py >= 0) & (py <= h - 1)
    bx = np.clip(np.minimum(px, w - 1 - px) / (w / 2), 0, 1)
    by = np.clip(np.minimum(py, h - 1 - py) / (h / 2), 0, 1)
    peso = np.where(dentro, np.minimum(bx, by) + 1e-3, 0).astype(np.float32)
    return (np.where(dentro, px, -10).astype(np.float32), np.where(dentro, py, -10).astype(np.float32)), peso


def dirs_cv(W, H, y0=0, y1=None):
    lon, lat = direcciones(W, H)
    lon, lat = lon[y0:y1], lat[y0:y1]
    d = vec(lon, lat)
    return np.stack([d[..., 0], -d[..., 1], d[..., 2]], -1)      # mundo OpenCV: y hacia abajo


def proyectar(fotos, Ks, Rs, W=ANCHO_EQ, confianza=None):
    """Proyecta las fotos (cámaras K, R de OpenCV) en una equirectangular W×W/2, compensando exposición.
    Devuelve imagen, cobertura (0/1), residuo medio en las zonas compartidas y ganancias."""
    import cv2
    H, n = W // 2, len(fotos)
    d = dirs_cv(512, 256)
    mues, pes = [], []
    for img, K, R in zip(fotos, Ks, Rs):
        m, w = mapa(img, K, R, d)
        mues.append(cv2.remap(img, m[0], m[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT))
        pes.append(w)
    filas, rhs = [], []
    for i in range(n):
        for j in range(i + 1, n):
            sel = (pes[i] > .05) & (pes[j] > .05)
            if sel.sum() < 100:
                continue
            li, lj = luminancia(mues[i])[sel].mean(), luminancia(mues[j])[sel].mean()
            if li > .02 and lj > .02:
                r = np.zeros(n); r[i], r[j] = 1, -1
                filas.append(r * math.sqrt(sel.sum())); rhs.append(math.log(lj / li) * math.sqrt(sel.sum()))
    filas.append(np.ones(n) * 50); rhs.append(0.0)               # media geométrica = 1
    g = np.exp(np.linalg.lstsq(np.array(filas), np.array(rhs), rcond=None)[0]) if len(filas) > 1 else np.ones(n)
    g = np.clip(g, .6, 1.6)
    res = []
    for i in range(n):
        for j in range(i + 1, n):
            sel = (pes[i] > .1) & (pes[j] > .1)
            if sel.sum() > 300:
                res.append(float(np.abs(mues[i][sel] * g[i] - mues[j][sel] * g[j]).mean()))
    conf = confianza if confianza is not None else [1.0] * n     # fotos sin encaje: solo rellenan huecos
    acum = np.zeros((H, W, 3), np.float32)
    peso = np.zeros((H, W), np.float32)
    for y0 in range(0, H, 256):                                  # por franjas: memoria acotada
        y1 = min(H, y0 + 256)
        d = dirs_cv(W, H, y0, y1)
        for img, K, R, gi, cf in zip(fotos, Ks, Rs, g, conf):
            m, w = mapa(img, K, R, d)
            if not (w > 0).any():
                continue
            c = cv2.remap(img, m[0], m[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
            w3 = w ** 3 * cf
            acum[y0:y1] += c * (w3 * gi)[..., None]
            peso[y0:y1] += w3
    eq = acum / np.maximum(peso, 1e-6)[..., None]
    return np.clip(eq, 0, 1), (peso > 1e-5).astype(np.float32), (float(np.median(res)) if res else 0.0), g


def K_desde_fov(img, hfov_deg):
    h, w = img.shape[:2]
    f = (w / 2) / math.tan(math.radians(hfov_deg) / 2)
    return np.array([[f, 0, w / 2], [0, f, h / 2], [0, 0, 1]], np.float64)


def unir_una(img, hfov):
    eq, cob, _, _ = proyectar([img], [K_desde_fov(img, hfov)], [np.eye(3)])
    return eq, cob


# ---------- registro propio: conocemos el lente (EXIF) y el orden de las tomas (protocolo)
def rasgos(img):
    import cv2
    g = cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    s = 1400 / max(g.shape)
    g = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else g
    g = cv2.createCLAHE(2.0, (8, 8)).apply(g)               # paredes lisas: realza la textura
    kp, des = cv2.SIFT_create(5000).detectAndCompute(g, None)
    pts = np.array([k.pt for k in kp], np.float64) / min(s, 1.0)
    return pts, des


def kabsch(a, b):
    """Rotación R que mejor cumple a ≈ R·b (vectores unitarios en filas)."""
    u, _, vt = np.linalg.svd(a.T @ b)
    d = np.sign(np.linalg.det(u @ vt))
    return u @ np.diag([1, 1, d]) @ vt


def rotacion_relativa(ra, rb, Ka, Kb, rng, razon=0.75, minimo=15):
    """R_ab tal que rayo_a ≈ R_ab · rayo_b, con RANSAC. Devuelve (R, inliers)."""
    import cv2
    if ra[1] is None or rb[1] is None or len(ra[0]) < 20 or len(rb[0]) < 20:
        return None, 0
    m = cv2.BFMatcher(cv2.NORM_L2).knnMatch(ra[1], rb[1], k=2)
    buenos = [x[0] for x in m if len(x) == 2 and x[0].distance < razon * x[1].distance]
    if len(buenos) < minimo:
        return None, len(buenos)
    pa = ra[0][[x.queryIdx for x in buenos]]; pb = rb[0][[x.trainIdx for x in buenos]]

    def rayos(p, K):
        v = np.c_[(p[:, 0] - K[0, 2]) / K[0, 0], (p[:, 1] - K[1, 2]) / K[1, 1], np.ones(len(p))]
        return v / np.linalg.norm(v, axis=1, keepdims=True)
    a, b = rayos(pa, Ka), rayos(pb, Kb)
    umbral = math.cos(3.0 / Ka[0, 0])                       # ~3 píxeles
    mejor, mejor_in = None, np.zeros(len(a), bool)
    for _ in range(400):
        i = rng.choice(len(a), 2, replace=False)
        R = kabsch(a[i], b[i])
        inl = np.einsum("ij,ij->i", a, b @ R.T) > umbral
        if inl.sum() > mejor_in.sum():
            mejor, mejor_in = R, inl
    if mejor is None or mejor_in.sum() < minimo:
        return None, int(mejor_in.sum())
    for _ in range(2):
        mejor = kabsch(a[mejor_in], b[mejor_in])
        mejor_in = np.einsum("ij,ij->i", a, b @ mejor.T) > umbral
    return mejor, int(mejor_in.sum())


def rot_eje(eje, ang):
    import cv2
    return cv2.Rodrigues(np.asarray(eje, np.float64).reshape(3, 1) * ang)[0]


def registrar(fotos, Ks, informe):
    """Rotación (cámara->mundo, ejes OpenCV) de cada foto. Encadena por orden de captura, cierra el giro
    completo, nivela el horizonte y usa el protocolo (pasos de 60°) cuando dos fotos no encajan."""
    import cv2
    rng = np.random.default_rng(3)
    R_ = [rasgos(f) for f in fotos]
    n = len(fotos)
    Rs, calidad, pendientes = [np.eye(3)] + [None] * (n - 1), [], []
    for i in range(1, n):
        R, inl = rotacion_relativa(R_[i - 1], R_[i], Ks[i - 1], Ks[i], rng)
        if R is not None and inl >= 25 and Rs[i - 1] is not None:
            Rs[i] = Rs[i - 1] @ R
            calidad.append(inl)
        else:
            pendientes.append(i)
    # fotos que no encajan con la anterior (p. ej. el techo): se buscan contra todas las ya colocadas
    for razon, minimo in ((0.75, 25), (0.8, 25), (0.85, 14)):
        for i in list(pendientes):
            mejor = (None, 0, -1)
            for j in range(n):
                if Rs[j] is None or j == i:
                    continue
                R, inl = rotacion_relativa(R_[j], R_[i], Ks[j], Ks[i], rng, razon, minimo)
                if R is not None and inl > mejor[1]:
                    mejor = (R, inl, j)
            if mejor[0] is not None and mejor[1] >= minimo:
                Rs[i] = Rs[mejor[2]] @ mejor[0]
                pendientes.remove(i)
    # nivelación: las tomas horizontales giran alrededor del eje vertical
    # el eje vertical es la normal del plano que forman las direcciones de las fotos de pared
    # (se excluyen techo y suelo en una segunda pasada, si no inclinarían el horizonte)
    adel = np.array([R[:, 2] for R in Rs if R is not None])
    up = -Rs[0][:, 1]
    for _ in range(2):
        sel = adel[np.abs(adel @ up) < .5] if len(adel) else adel
        if len(sel) >= 3:
            _, sv, vt = np.linalg.svd(sel)
            if sv[-1] < .6 * sv[0]:
                cand = vt[-1]
                up = cand if cand @ Rs[0][:, 1] < 0 else -cand          # en OpenCV «abajo» es +y
    # protocolo: si una foto quedó suelta, se coloca a 60° de la anterior (sentido de giro observado)
    giros = []
    for i in range(1, n):
        if Rs[i] is not None and Rs[i - 1] is not None:
            a, b = Rs[i - 1][:, 2], Rs[i][:, 2]
            giros.append(np.sign(np.cross(a, b) @ up))
    sentido = -1.0 if (giros and np.mean(giros) < 0) else 1.0
    for i in list(pendientes):
        if i < 6 and Rs[i - 1] is not None and abs(Rs[i - 1][:, 2] @ up) < .5:
            Rs[i] = rot_eje(-up, sentido * math.radians(60)) @ Rs[i - 1]
            informe.setdefault("por_protocolo", []).append(i)
            informe["avisos"].append(f"{informe['fotos'][i]['archivo']} no encajó con ninguna: se colocó según el protocolo (60°). Revisa el solape.")
            pendientes.remove(i)
    sueltas = list(pendientes)
    # cierre del giro: si la última toma horizontal ve la primera, se reparte el error acumulado
    anillo = [i for i in range(n) if Rs[i] is not None and abs(Rs[i][:, 2] @ up) < .5]
    if len(anillo) >= 4:
        ult = anillo[-1]
        R, inl = rotacion_relativa(R_[ult], R_[anillo[0]], Ks[ult], Ks[anillo[0]], rng)
        if R is not None and inl >= 25:
            err = Rs[ult] @ R @ Rs[anillo[0]].T                    # debería ser la identidad
            v = cv2.Rodrigues(err)[0].ravel()
            ang = float(np.linalg.norm(v))
            informe["cierre_grados"] = round(math.degrees(ang), 2)
            if 1e-6 < ang < math.radians(25):
                eje = v / ang
                for k, i in enumerate(anillo):
                    Rs[i] = rot_eje(eje, -ang * k / max(1, len(anillo) - 1)) @ Rs[i]
    # mundo nivelado: «arriba» -> -y; el frente es la primera foto
    y = -up / np.linalg.norm(up)
    z = Rs[0][:, 2] - (Rs[0][:, 2] @ y) * y
    z /= np.linalg.norm(z)
    x = np.cross(y, z)
    Rw = np.stack([x, y, z])                                      # mundo viejo -> nivelado
    Rs = [None if R is None else Rw @ R for R in Rs]
    # Techo y suelo: se encajan contra una vista virtual del mosaico ya unido mirando en su dirección
    # (entre la foto y esa vista el cambio de perspectiva es pequeño y los rasgos coinciden).
    if sueltas:
        ok = [i for i in range(n) if Rs[i] is not None]
        mos, mcob, _, _ = proyectar([fotos[i] for i in ok], [Ks[i] for i in ok], [Rs[i] for i in ok], W=2048)
        for i in list(sueltas):
            mejor = (None, 0)
            for pitch in (70, -70, 45, -45):
                for yaw in range(0, 360, 45):
                    Rv = matriz_vista(math.radians(yaw), math.radians(pitch))
                    v, vc = render_vista(mos, mcob, Ks[i], fotos[i].shape, Rv)
                    if vc < .3:
                        continue
                    R, inl = rotacion_relativa(rasgos(v), R_[i], Ks[i], Ks[i], rng, 0.85, 8)
                    if R is not None and inl > mejor[1]:
                        Rc = Rv @ R
                        inc = abs(math.degrees(math.asin(float(np.clip(-Rc[1, 2], -1, 1)))))
                        if inl >= 20 or 50 <= inc <= 95:          # pocas coincidencias: solo si la pose es de techo/suelo
                            mejor = (Rc, inl)
            if mejor[0] is not None and mejor[1] >= 10:
                Rs[i] = mejor[0]; sueltas.remove(i); continue
            Rf, score = encajar_fotometrico(fotos[i], Ks[i], mos, mcob)    # techos lisos: alineación por píxeles
            if Rf is not None:
                Rs[i] = Rf; sueltas.remove(i)
                informe.setdefault("fotometrico", []).append({"foto": informe["fotos"][i]["archivo"], "ncc": round(score, 3)})
    for i in sueltas:
        informe["avisos"].append(f"{informe['fotos'][i]['archivo']} no encajó y se descartó"
                                 + (" (si es la del techo, incluye el borde superior de las paredes: molduras, cortinas o lámparas)." if i >= 6 else "."))
    informe["encajes"] = calidad
    for i, R in enumerate(Rs):
        if R is not None:
            informe["fotos"][i]["inclinacion"] = round(math.degrees(math.asin(float(np.clip(-R[1, 2], -1, 1)))), 1)
    return Rs


def encajar_fotometrico(foto, K, mos, mcob, minimo=0.45):
    """Busca la orientación (rumbo, inclinación, giro) en que la foto coincide con el mosaico, comparando
    bordes píxel a píxel (no necesita rasgos: sirve para techos lisos con molduras o el borde de las paredes)."""
    import cv2
    s = 220 / max(foto.shape[:2])
    peq = cv2.resize(foto, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    Kp = K.copy(); Kp[:2] *= s
    def bordes(img):
        g = cv2.cvtColor((np.clip(img, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
        g = cv2.GaussianBlur(g, (0, 0), 1.2)
        return np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
    obj = bordes(peq)
    mos_p = cv2.resize(mos, (1024, 512), interpolation=cv2.INTER_AREA)
    cob_p = cv2.resize(mcob, (1024, 512), interpolation=cv2.INTER_NEAREST)

    def puntuar(yaw, pitch, roll):
        R = matriz_vista(math.radians(yaw), math.radians(pitch)) @ rot_eje([0, 0, 1], math.radians(roll))
        v, _ = render_vista(mos_p, cob_p, Kp, peq.shape, R)
        m = cv2.erode(cv2.remap(cob_p, *mapa_inv(Kp, peq.shape, R, cob_p.shape), cv2.INTER_NEAREST), np.ones((5, 5), np.uint8)) > .5
        if m.mean() < .12:
            return -1.0, R
        a, b = obj[m], bordes(v)[m]
        a = a - a.mean(); b = b - b.mean()
        return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-6)), R
    mejor = (-1.0, None, None)
    for pitch in (55, 65, 75, 85, -55, -65, -75, -85):
        for yaw in range(0, 360, 10):
            sc, R = puntuar(yaw, pitch, 0)
            if sc > mejor[0]:
                mejor = (sc, R, (yaw, pitch, 0))
    if mejor[2] is None:
        return None, -1.0
    y0, p0, r0 = mejor[2]
    for paso in (4, 1.5):                                          # refinamiento local
        for dy in (-2, -1, 0, 1, 2):
            for dp in (-2, -1, 0, 1, 2):
                for dr in (-2, 0, 2):
                    sc, R = puntuar(y0 + dy * paso, p0 + dp * paso, r0 + dr * paso / 2)
                    if sc > mejor[0]:
                        mejor = (sc, R, (y0 + dy * paso, p0 + dp * paso, r0 + dr * paso / 2))
        y0, p0, r0 = mejor[2]
    return (mejor[1], mejor[0]) if mejor[0] >= minimo else (None, mejor[0])


def mapa_inv(K, forma, R, forma_eq):
    """Coordenadas en la equirectangular (forma_eq) de cada píxel de una cámara K con rotación R."""
    h, w = forma[:2]
    H, W = forma_eq[:2]
    xs, ys = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    ray = np.stack([(xs - K[0, 2]) / K[0, 0], (ys - K[1, 2]) / K[1, 1], np.ones_like(xs)], -1) @ R.T
    lon = np.arctan2(ray[..., 0], ray[..., 2])
    lat = np.arcsin(np.clip(-ray[..., 1] / np.linalg.norm(ray, axis=-1), -1, 1))
    return ((lon / (2 * math.pi) + .5) * W - .5).astype(np.float32), ((.5 - lat / math.pi) * H - .5).astype(np.float32)


def matriz_vista(yaw, pitch):
    """Cámara (ejes OpenCV) que mira con ese rumbo e inclinación (arriba +) en el mundo nivelado."""
    f = np.array([math.sin(yaw) * math.cos(pitch), -math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
    r = np.array([math.cos(yaw), 0.0, -math.sin(yaw)])
    d = np.cross(f, r)
    return np.stack([r, d, f], 1)


def render_vista(eq, cob, K, forma, R):
    """Imagen que vería una cámara K con rotación R dentro de la equirectangular (y fracción con contenido)."""
    import cv2
    h, w = forma[:2]
    xs, ys = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    ray = np.stack([(xs - K[0, 2]) / K[0, 0], (ys - K[1, 2]) / K[1, 1], np.ones_like(xs)], -1) @ R.T
    lon = np.arctan2(ray[..., 0], ray[..., 2])
    lat = np.arcsin(np.clip(-ray[..., 1] / np.linalg.norm(ray, axis=-1), -1, 1))
    H, W = eq.shape[:2]
    mx = ((lon / (2 * math.pi) + .5) * W - .5).astype(np.float32); my = ((.5 - lat / math.pi) * H - .5).astype(np.float32)
    img = cv2.remap(eq, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    c = cv2.remap(cob, mx, my, cv2.INTER_NEAREST, borderMode=cv2.BORDER_WRAP)
    return img * c[..., None], float(c.mean())


def unir_fotos(rutas: list[str], informe: dict):
    """Fotos girando sobre un punto -> equirectangular + cobertura. Nunca lanza error: degrada con avisos."""
    fotos, metas = [], []
    for r in rutas:
        img, meta = leer_foto(r, 2400)
        fotos.append(img); metas.append(meta)
    informe["fotos"] = [calidad_foto(f, m) for f, m in zip(fotos, metas)]
    hfovs = []
    for f, m in zip(fotos, metas):
        f35 = m["focal35"] or 13.0
        vertical = f.shape[0] >= f.shape[1]
        corto, largo = 25.96, 34.62                       # sensor equivalente 4:3 en mm
        hfovs.append(math.degrees(2 * math.atan((corto if vertical else largo) / 2 / f35)))
    focales = [m["focal35"] for m in metas if m["focal35"]]
    if focales and float(np.median(focales)) > 18:
        informe["avisos"].append(f"Las fotos se tomaron con {np.median(focales):.0f} mm (1×). Usa 0,5× para cubrir el ambiente con 6 fotos.")
    if not focales:
        informe["avisos"].append("Las fotos no traen datos EXIF (¿capturas de pantalla o enviadas por WhatsApp?). Envía los archivos originales.")
    Ks = [K_desde_fov(f, h) for f, h in zip(fotos, hfovs)]
    if len(fotos) == 1:
        informe["avisos"].append("Solo hay una foto: el comprador podrá mirar en esa dirección, no alrededor.")
        eq, cob, _, _ = proyectar(fotos, Ks, [np.eye(3)])
        return eq, cob
    Rs = registrar(fotos, Ks, informe)
    usados = [i for i, R in enumerate(Rs) if R is not None]
    if len(usados) < 2:
        informe["avisos"].append("Las fotos no encajan entre sí. Se usa la mejor foto sola: repite este ambiente.")
        informe["estado"] = "repetir"
        mejor = int(np.argmax([q["nitidez"] for q in informe["fotos"]]))
        eq, cob, _, _ = proyectar([fotos[mejor]], [Ks[mejor]], [np.eye(3)])
        return eq, cob
    protocolo = set(informe.get("por_protocolo", []))
    eq, cob, residuo, gan = proyectar([fotos[i] for i in usados], [Ks[i] for i in usados], [Rs[i] for i in usados],
                                      confianza=[1e-4 if i in protocolo else 1.0 for i in usados])
    if len(protocolo) >= 2:
        informe["estado"] = "repetir"
    informe["residuo_union"] = round(residuo, 4)
    informe["ganancias"] = [round(float(x), 2) for x in gan]
    if residuo > 0.05:
        informe["avisos"].append("Se notan costuras: el móvil se desplazó entre fotos. Gira sobre el móvil, no sobre tu cuerpo.")
    if max(gan) / min(gan) > 1.45:
        informe["avisos"].append("La exposición cambió mucho entre fotos. Bloquea la exposición (mantén pulsado hasta ver «Bloqueo AE/AF»).")
    return eq, cob


def rellenar(eq: np.ndarray, cob: np.ndarray) -> np.ndarray:
    """Rellena techo/suelo/huecos no fotografiados con una extensión suave (sin inventar objetos)."""
    import cv2
    if cob.min() > 0:
        return eq
    H, W = cob.shape
    peq = cv2.resize(eq, (512, 256), interpolation=cv2.INTER_AREA)
    m = (cv2.resize(cob, (512, 256), interpolation=cv2.INTER_AREA) < .5).astype(np.uint8)
    rel = cv2.inpaint((peq * 255).astype(np.uint8), m, 15, cv2.INPAINT_TELEA)
    rel = cv2.GaussianBlur(cv2.resize(rel, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255, (0, 0), 10)
    a = cv2.GaussianBlur(cob, (0, 0), 6)[..., None]
    return np.clip(eq * a + rel * (1 - a), 0, 1)


def limites(cob: np.ndarray) -> dict:
    """Rango de mirada cuando el ambiente no está completo (el comprador nunca ve zonas vacías)."""
    H, W = cob.shape
    banda = cob[int(H * .38):int(H * .62)].mean(0) > .5
    out = {}
    if banda.mean() < .985:
        if not banda.any():
            return {"yaw": [-10, 10]}
        b = np.concatenate([banda, banda])
        mejor, ini, run, start = 0, 0, 0, 0
        for i, v in enumerate(b):
            if v:
                if run == 0:
                    start = i
                run += 1
                if mejor < run <= W:
                    mejor, ini = run, start
            else:
                run = 0
        a0 = (ini / W - .5) * 360
        out["yaw"] = [round(a0, 1), round(a0 + mejor / W * 360, 1)]
    filas = cob.mean(1) > (.5 if "yaw" not in out else .5 * banda.mean())
    if filas.any():
        top = int(np.argmax(filas)); bot = H - 1 - int(np.argmax(filas[::-1]))
        p_max, p_min = 90 - top / H * 180, 90 - bot / H * 180
        if p_max < 80 or p_min > -80:
            out["pitch"] = [round(p_min, 1), round(p_max, 1)]
    return out


# ================================================================ 2. mejora de imagen
def balance_blancos(x: np.ndarray, val: np.ndarray, intensidad: float = 1.0) -> np.ndarray:
    """Ganancias RGB. El color de la luz se estima en las zonas claras y casi neutras (techo blanco,
    sofás y marcos claros), no en la media de la imagen: así una pared crema no se «corrige» hacia el azul.
    Corrige casi del todo una dominante fuerte (bombillas, fluorescentes) y deja un punto de calidez."""
    p = x[::3, ::3][val[::3, ::3]]
    lum = luminancia(p)
    alto = (lum > np.percentile(lum, 75)) & (lum < np.percentile(lum, 99)) & (p.max(1) < .985)
    c = p[alto]
    if len(c) < 200:
        c = p
    sat = (c.max(1) - c.min(1)) / np.maximum(c.max(1), 1e-4)
    neutros = c[sat <= np.percentile(sat, 35)]
    e1 = np.median(neutros, 0) if len(neutros) > 50 else c.mean(0)         # zonas claras casi neutras
    e2 = np.array([np.percentile(p[:, k], 98) for k in range(3)])          # «parche blanco» (máximos)
    e3 = p.mean(0)                                                          # mundo gris
    ests = [e / max(float(e.mean()), 1e-4) for e in (e1, e2, e3)]
    luz = np.exp(np.array([.5, .25, .25]) @ np.log(np.maximum(np.array(ests), 1e-4)))   # media geométrica ponderada
    luz = luz / max(float(luz.mean()), 1e-4)
    dominante = float(np.log(max(luz[0], 1e-4) / max(luz[2], 1e-4)))      # >0 cálida, <0 fría
    fuerza = (0.45 + min(0.45, max(0.0, abs(dominante) - 0.08) * 1.3)) * intensidad
    gan = (1 / np.maximum(luz, 1e-4)) ** fuerza
    gan = gan / float(gan @ np.array([.2126, .7152, .0722]))                   # sin cambiar el brillo
    balance_blancos.ultima = round(dominante, 3)
    return (gan * np.array([1.02, 1.0, 0.975]) ** intensidad).astype(np.float32)


def mejorar(img: np.ndarray, intensidad: float = 1.0, mascara: np.ndarray | None = None) -> np.ndarray:
    import cv2
    x = img.astype(np.float32)
    lum = luminancia(x)
    val = (mascara > .5) if mascara is not None else np.ones(lum.shape, bool)
    if not val.any():
        val = np.ones(lum.shape, bool)
    x = x * balance_blancos(x, val, intensidad)
    lum = luminancia(x)
    med = float(np.median(lum[val]))
    g = math.log(0.43) / math.log(min(max(med, 0.05), 0.9))
    g = 1 + (min(max(g, 0.55), 1.35) - 1) * intensidad
    x = np.clip(x, 0, None) ** g
    lum = np.clip(luminancia(x), 1e-4, None)
    curva = lum + 0.18 * intensidad * lum * (1 - lum) ** 3 * 4 - 0.06 * intensidad * np.clip(lum - .8, 0, None) * 5
    x = x * (np.clip(curva, 0, 1.2) / lum)[..., None]
    base = cv2.GaussianBlur(x, (0, 0), max(x.shape[1] / 160, 2))
    x = x + 0.12 * intensidad * (x - base)
    fino = cv2.GaussianBlur(x, (0, 0), 1.1)
    x = x + 0.28 * intensidad * (x - fino)
    gris = luminancia(x)[..., None]
    extra = 0.10 if abs(getattr(balance_blancos, "ultima", 0) or 0) < 0.35 else -0.04
    x = gris + (x - gris) * (1 + extra * intensidad)
    return np.clip(x, 0, 1)


# ================================================================ 3. profundidad
class Profundidad:
    def __init__(self, cache: Path, sin_ia: bool):
        self.sesion = None
        if sin_ia:
            return
        import onnxruntime as ort
        rutas = [Path(os.environ["MODELO_PROFUNDIDAD"])] if os.environ.get("MODELO_PROFUNDIDAD") else []
        for url in MODELOS:
            try:
                rutas.append(descargar(url, cache / "modelos" / url.split("/")[-1]))
                break
            except Exception as e:  # noqa: BLE001
                print(f"  (aviso) {url.split('/')[-1]}: {e}", flush=True)
        for ruta in rutas:
            try:
                so = ort.SessionOptions()
                so.intra_op_num_threads = os.cpu_count() or 2
                self.sesion = ort.InferenceSession(str(ruta), so, providers=["CPUExecutionProvider"])
                self.entrada = self.sesion.get_inputs()[0].name
                print(f"  modelo de profundidad: {ruta.name}", flush=True)
                return
            except Exception as e:  # noqa: BLE001
                print(f"  (aviso) no se pudo abrir {ruta}: {e}", flush=True)
        print("  (aviso) sin modelo de IA: se usará una caja de habitación aproximada", flush=True)

    def disparidad(self, im: np.ndarray) -> np.ndarray:
        x = (im - np.array([.485, .456, .406], np.float32)) / np.array([.229, .224, .225], np.float32)
        x = x.transpose(2, 0, 1)[None].astype(np.float32)
        return np.squeeze(self.sesion.run(None, {self.entrada: x})[0]).astype(np.float32)


VISTAS = [(math.radians(a), 0.0, math.radians(100)) for a in range(0, 360, 45)] + [
    (0.0, math.radians(80), math.radians(110)), (0.0, math.radians(-80), math.radians(110))]


def caja(lon, lat, h_cam, dims=(4.6, 5.8, 2.6)):
    d = vec(lon, lat)
    ax, az = dims[0] / 2, dims[1] / 2
    with np.errstate(divide="ignore", invalid="ignore"):
        t = np.stack([ax / np.abs(d[..., 0]), az / np.abs(d[..., 2]),
                      np.where(d[..., 1] > 0, (dims[2] - h_cam) / d[..., 1], h_cam / -d[..., 1])], -1)
    return np.nanmin(np.where(t > 0, t, np.inf), -1)


def profundidad_equirect(eq, prof, h_cam, cob=None, techo_tipo: float = 2.6) -> np.ndarray:
    import cv2
    W, H = ANCHO_PROF, ANCHO_PROF // 2
    lon, lat = direcciones(W, H)
    if prof.sesion is None:
        return caja(lon, lat, h_cam).astype(np.float32)
    cobp = cv2.resize(cob, (W, H), interpolation=cv2.INTER_AREA) if cob is not None else np.ones((H, W), np.float32)
    dirs = vec(lon, lat)
    capas, pesos = [], []
    for yaw, pitch, fov in VISTAS:
        im = vista(eq, yaw, pitch, fov, LADO)
        disp = cv2.resize(prof.disparidad(im), (LADO, LADO), interpolation=cv2.INTER_LINEAR)
        c = dirs @ rot(yaw, pitch)
        z = c[..., 2]
        f = (LADO / 2) / math.tan(fov / 2)
        with np.errstate(divide="ignore", invalid="ignore"):
            px = c[..., 0] / z * f + LADO / 2
            py = -c[..., 1] / z * f + LADO / 2
        dentro = (z > 0.05) & (px >= 1) & (px < LADO - 1) & (py >= 1) & (py < LADO - 1)
        val = cv2.remap(disp, np.where(dentro, px - .5, -10).astype(np.float32), np.where(dentro, py - .5, -10).astype(np.float32),
                        cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        r = np.hypot((px - LADO / 2) / (LADO / 2), (py - LADO / 2) / (LADO / 2))
        w = np.where(dentro, np.clip(1 - r, 0, 1) ** 2, 0).astype(np.float32) * np.clip(cobp, 0, 1)
        capas.append(val.astype(np.float32)); pesos.append(w)
    n = len(capas)
    activas = [i for i in range(n) if pesos[i].sum() > 50]
    k = 2 * n
    filas, rhs, wts = [], [], []
    rng = np.random.default_rng(7)

    def fila(idx, i, signo=1.0):
        a = np.zeros((idx.size, k), np.float32)
        a[:, 2 * i] = signo * capas[i].flat[idx]
        a[:, 2 * i + 1] = signo
        return a

    for i in activas:
        for j in activas:
            if j <= i:
                continue
            idx = np.flatnonzero((pesos[i] > .02) & (pesos[j] > .02))
            if idx.size < 200:
                continue
            idx = rng.choice(idx, min(idx.size, 3000), replace=False)
            filas.append(fila(idx, i) + fila(idx, j, -1.0)); rhs.append(np.zeros(idx.size, np.float32))
            wts.append(np.sqrt(pesos[i].flat[idx] * pesos[j].flat[idx]))
    sen = np.sin(lat).astype(np.float32)
    for i in activas:
        idx = np.flatnonzero((pesos[i] > .05) & (lat < math.radians(-35)))
        if idx.size >= 200:
            idx = rng.choice(idx, min(idx.size, 3000), replace=False)
            filas.append(fila(idx, i)); rhs.append((-sen.flat[idx] / h_cam).astype(np.float32))
            wts.append(np.full(idx.size, 1.5, np.float32))
        idx = np.flatnonzero((pesos[i] > .05) & (lat > math.radians(50)))
        if idx.size >= 200:
            idx = rng.choice(idx, min(idx.size, 3000), replace=False)
            filas.append(fila(idx, i)); rhs.append((sen.flat[idx] / (techo_tipo - h_cam)).astype(np.float32))
            wts.append(np.full(idx.size, 0.35, np.float32))
        idx = np.flatnonzero(pesos[i] > .3)          # ancla suave para vistas aisladas: pared típica a 3 m
        if idx.size >= 200:
            idx = rng.choice(idx, min(idx.size, 600), replace=False)
            filas.append(fila(idx, i)); rhs.append(np.full(idx.size, 1 / 3.0, np.float32))
            wts.append(np.full(idx.size, 0.05, np.float32))
    if not filas:
        return caja(lon, lat, h_cam).astype(np.float32)
    A, b, w = np.concatenate(filas), np.concatenate(rhs), np.concatenate(wts)
    meds = [np.median(capas[i][pesos[i] > .1]) for i in activas if (pesos[i] > .1).any()]
    escala_d = max(float(np.median(meds)) if meds else 1.0, 1e-6)
    A[:, 0::2] /= escala_d
    for _ in range(5):
        Aw = A * w[:, None]
        sol = np.linalg.solve(Aw.T @ Aw + 1e-4 * np.eye(k), Aw.T @ (b * w))
        res = np.abs(A @ sol - b)
        w = np.where(res < np.median(res) * 2.5 + 1e-6, w, w * 0.05)
    s, t = sol[0::2] / escala_d, sol[1::2]
    num = sum(pesos[i] * (s[i] * capas[i] + t[i]) for i in range(n))
    den = sum(pesos) + 1e-6
    disp = (num / den).astype(np.float32)
    disp = cv2.bilateralFilter(disp, 7, float(np.std(disp)) * .25 + 1e-4, 5)
    dist = 1 / np.clip(disp, 1 / D_MAX, 1 / D_MIN)
    mala = ~np.isfinite(dist) | (den < 1e-3)
    return np.where(mala, caja(lon, lat, h_cam), dist).astype(np.float32)


def medidas(dist: np.ndarray, h_cam: float) -> dict:
    H, W = dist.shape
    lon, lat = direcciones(W, H)
    p = vec(lon, lat) * dist[..., None]
    y = p[..., 1]
    techo = lat > math.radians(45)
    alto = float(np.median(y[techo]) + h_cam) if techo.any() else None
    pts = p[np.abs(lat) < math.radians(20)][:, [0, 2]]
    if len(pts) < 50:
        return {}
    c = pts - pts.mean(0)
    _, _, vt = np.linalg.svd(c[:: max(1, len(c) // 20000)], full_matrices=False)
    q = c @ vt.T
    a = float(np.percentile(q[:, 0], 96) - np.percentile(q[:, 0], 4))
    b = float(np.percentile(q[:, 1], 96) - np.percentile(q[:, 1], 4))
    out = {"ancho": round(min(a, b), 1), "largo": round(max(a, b), 1), "superficie": round(a * b)}
    if alto and 2.0 < alto < 6.0:
        out["alto"] = round(alto, 1)
    return out


def yaw_inicial(dist: np.ndarray, cob: np.ndarray | None) -> float:
    """Encuadre de entrada: la dirección con más profundidad (se ve el ambiente entero, no una pared)."""
    import cv2
    H, W = dist.shape
    banda = dist[int(H * .42):int(H * .58)].mean(0)
    if cob is not None:
        c = cv2.resize(cob, (W, H), interpolation=cv2.INTER_AREA)[int(H * .42):int(H * .58)].mean(0)
        banda = banda * (c > .9)
    k = W // 6
    s = np.convolve(np.concatenate([banda[-k:], banda, banda[:k]]), np.ones(2 * k + 1) / (2 * k + 1), "same")[k:-k]
    return round((int(np.argmax(s)) / W - .5) * 360, 1)


def guardar_distancia(dist: np.ndarray, ruta: Path) -> None:
    q = (np.log(np.clip(dist, D_MIN, D_MAX) / D_MIN) / math.log(D_MAX / D_MIN) * 65535).round().astype(np.uint32)
    rgb = np.zeros((*dist.shape, 3), np.uint8)
    rgb[..., 0], rgb[..., 1] = (q >> 8).astype(np.uint8), (q & 255).astype(np.uint8)
    Image.fromarray(rgb).save(ruta, optimize=True)


def guardar_jpg(img: np.ndarray, ruta: Path, ancho: int, calidad: int) -> None:
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
    if im.width != ancho:
        im = im.resize((ancho, ancho // 2), Image.LANCZOS)
    im.save(ruta, quality=calidad, optimize=True, progressive=True, subsampling=0 if calidad >= 88 else 2)


# ================================================================ entrada estándar por carpetas
def leer_hora(p: Path):
    try:
        ex = Image.open(p).getexif()
        h = ex.get_ifd(0x8769).get(0x9003) or ex.get(0x0132)
        return datetime.strptime(str(h)[:19], "%Y:%m:%d %H:%M:%S") if h else None
    except Exception:  # noqa: BLE001
        return None


def config_desde_carpeta(carpeta: Path) -> dict:
    cfg = {"titulo": carpeta.name, "altura_camara": 1.5}
    extra = carpeta / "inmueble.json"
    if extra.exists():
        cfg.update(json.loads(extra.read_text(encoding="utf-8")))
    ambientes, vistos = [], set()
    for sub in sorted([p for p in carpeta.iterdir() if p.is_dir()], key=lambda p: p.name):
        fotos = [p for p in sub.iterdir() if p.suffix.lower() in EXT]
        if not fotos:
            continue
        horas = {p: (leer_hora(p) or datetime.max) for p in fotos}
        fotos.sort(key=lambda p: (horas[p], p.name))
        nombre = re.sub(r"^\s*\d+\s*[-_.)]*\s*", "", sub.name).strip() or sub.name
        aid = slug(nombre)
        while aid in vistos:
            aid += "-2"
        vistos.add(aid)
        ambientes.append({"id": aid, "nombre": nombre, "fuente": {"fotos": [str(p) for p in fotos]}})
    if not ambientes:
        raise SystemExit("No se encontraron subcarpetas con fotos (una por ambiente: «01 Salón», «02 Cocina»…).")
    cfg["ambientes"] = ambientes
    return cfg


# ================================================================ principal
def procesar_ambiente(amb, cache, prof, h_cam, sal):
    import cv2
    informe = {"id": amb["id"], "nombre": amb["nombre"], "estado": "ok", "avisos": []}
    f = amb["fuente"]
    if "panoramica" in f:
        eq = abrir_equirect_simple(local(f["panoramica"], cache))
        cob = np.ones(eq.shape[:2], np.float32)
    else:
        eq, cob = unir_fotos([local(x, cache) for x in f["fotos"]], informe)
        q = informe.get("fotos", [])
        if len(q) > 1:
            med = float(np.median([y["nitidez"] for y in q]))
            anillo = [x for x in q if "inclinacion" in x and abs(x["inclinacion"]) < 35]   # techos lisos no cuentan
            med = float(np.median([y["nitidez"] for y in anillo])) if anillo else med
            borrosas = [x["archivo"] for x in anillo if x["nitidez"] < 0.35 * med]
            if borrosas:
                informe["avisos"].append(f"Fotos movidas o desenfocadas: {', '.join(borrosas)}. Apoya los codos o usa un trípode.")
        oscuras = [x["archivo"] for x in q if x["brillo"] < .16]
        if oscuras:
            informe["avisos"].append(f"Fotos muy oscuras: {', '.join(oscuras)}. Enciende todas las luces y abre cortinas.")
    if eq.shape[1] != ANCHO_EQ:
        eq = cv2.resize(eq, (ANCHO_EQ, ANCHO_EQ // 2), interpolation=cv2.INTER_AREA if eq.shape[1] > ANCHO_EQ else cv2.INTER_CUBIC)
        cob = cv2.resize(cob, (ANCHO_EQ, ANCHO_EQ // 2), interpolation=cv2.INTER_AREA)
    H, W = cob.shape
    horiz = float((cob[int(H * .4):int(H * .6)].mean(0) > .5).mean())
    informe["cobertura_alrededor"] = round(horiz * 100)
    informe["cobertura_techo"] = round(float(cob[:int(H * .2)].mean()) * 100)
    if horiz < .97:
        informe["avisos"].append(f"Falta parte del ambiente ({100 - round(horiz * 100)} % sin fotografiar). Haz 6 fotos girando, una cada 60°.")
        if horiz < .75:
            informe["estado"] = "repetir"
    if informe["cobertura_techo"] < 40:
        informe["avisos"].append("Falta la foto del techo: el comprador no podrá mirar hacia arriba.")
    if informe["avisos"] and informe["estado"] == "ok":
        informe["estado"] = "aceptable"
    eq = rellenar(mejorar(eq, float(amb.get("mejora", 1.0)), cob), cob)
    informe["dominante_luz"] = getattr(balance_blancos, "ultima", None)
    if (informe["dominante_luz"] or 0) > 0.6:
        informe["avisos"].append("Luz muy cálida (solo bombillas): el color no se puede corregir del todo. Fotografía de día, con cortinas abiertas y las luces encendidas.")
        if informe["estado"] == "ok":
            informe["estado"] = "aceptable"
    dist = profundidad_equirect(eq, prof, h_cam, cob)
    aid = amb["id"]
    guardar_jpg(eq, sal / f"{aid}.jpg", ANCHO_EQ, 86)
    guardar_jpg(eq, sal / f"{aid}_m.jpg", ANCHO_EQ_M, 84)
    guardar_distancia(dist, sal / f"{aid}_d.png")
    info = {k: v for k, v in amb.items() if k not in ("fuente", "mejora")}
    info["medidas"] = medidas(dist, h_cam)
    if "yaw_inicial" not in info:
        info["yaw_inicial"] = yaw_inicial(dist, cob)
    lim = limites(cob)
    if lim:
        info["limites"] = lim
    return info, informe


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada", nargs="?", help="tomas.json (configuración manual)")
    ap.add_argument("salida", nargs="?")
    ap.add_argument("--carpeta", help="carpeta del inmueble con una subcarpeta por ambiente")
    ap.add_argument("--cache", default=str(Path.home() / ".cache" / "despegue-recorrido3d"))
    ap.add_argument("--sin-ia", action="store_true")
    ap.add_argument("--publicar-todo", action="store_true", help="incluye también los ambientes marcados «repetir»")
    a = ap.parse_args()
    if a.carpeta:
        salida = a.salida or a.entrada
        cfg = config_desde_carpeta(Path(a.carpeta))
    else:
        if not (a.entrada and a.salida):
            ap.error("uso: preparar.py tomas.json salida/   o   preparar.py --carpeta Inmueble/ salida/")
        salida = a.salida
        cfg = json.loads(Path(a.entrada).read_text(encoding="utf-8"))
    sal, cache = Path(salida), Path(a.cache)
    sal.mkdir(parents=True, exist_ok=True)
    h_cam = float(cfg.get("altura_camara", 1.5))
    prof = Profundidad(cache, a.sin_ia)
    man = {k: v for k, v in cfg.items() if k != "ambientes"}
    man["ambientes"], informes = [], []
    for amb in cfg["ambientes"]:
        print(f"· {amb['nombre']}", flush=True)
        info, inf = procesar_ambiente(amb, cache, prof, h_cam, sal)
        informes.append(inf)
        if inf["estado"] == "repetir" and not a.publicar_todo:
            inf["publicado"] = False
            print("  ↳ no se publica: se devuelve al asesor con las indicaciones", flush=True)
        else:
            inf["publicado"] = True
            man["ambientes"].append(info)
        print(f"  {inf['estado'].upper()}  " + (" | ".join(inf["avisos"]) or "sin observaciones"), flush=True)
    if not man["ambientes"]:
        print("Ningún ambiente apto para publicar.", flush=True)
    ids = {x["id"] for x in man["ambientes"]}
    for x in man["ambientes"]:                       # puertas hacia ambientes no publicados: fuera
        if "salidas" in x:
            x["salidas"] = [s_ for s_ in x["salidas"] if s_["a"] in ids]
    if man.get("inicio") not in ids and man["ambientes"]:
        man["inicio"] = man["ambientes"][0]["id"]
    man["codificacion"] = {"d_min": D_MIN, "d_max": D_MAX}
    (sal / "manifiesto.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")
    estados = [i["estado"] for i in informes]
    estado = "repetir" if "repetir" in estados else ("aceptable" if "aceptable" in estados else "ok")
    (sal / "calidad.json").write_text(json.dumps({"estado": estado, "ambientes": informes}, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    print(f"Listo: {len(man['ambientes'])} ambientes en {sal} · calidad: {estado.upper()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
