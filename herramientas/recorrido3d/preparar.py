#!/usr/bin/env python3
"""Despegue · Recorrido inmersivo: de fotos del iPhone (0,5×) a habitaciones 3D envolventes.

Para cada ambiente:
  1. Fuente: 6–7 fotos 0,5× tomadas girando sobre el centro (se unen con OpenCV)
     o una panorámica equirectangular ya hecha.
  2. Mejora automática: balance de blancos, exposición, sombras, claridad y nitidez.
  3. Profundidad con IA local (Depth Anything V2 Small, Apache-2.0, ONNX en CPU):
     10 vistas alrededor del punto, alineadas entre sí y con el suelo
     (altura de cámara conocida) -> distancia en METROS para cada dirección.
  4. Medidas aproximadas del ambiente (ancho × largo × alto).

Salida por ambiente: <id>.jpg (4096 px), <id>_m.jpg (2048 px, móviles), <id>_d.png (distancia
codificada en 16 bits, canales R/G) y manifiesto.json para el visor.

Uso:  python preparar.py tomas.json carpeta_salida [--cache DIR] [--sin-ia]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

MODELOS = [
    "https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx",
    "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx",
]
LADO = 518
ANCHO_EQ, ANCHO_EQ_M, ANCHO_PROF = 4096, 2048, 1024
D_MIN, D_MAX = 0.35, 30.0


# ---------------------------------------------------------------- utilidades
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


def abrir(fuente: str, cache: Path) -> np.ndarray:
    if fuente.startswith("http"):
        nombre = "".join(c if c.isalnum() else "_" for c in fuente)[-120:]
        fuente = str(descargar(fuente, cache / "fuentes" / nombre))
    im = Image.open(fuente)
    try:
        from PIL import ImageOps
        im = ImageOps.exif_transpose(im)  # fotos del iPhone giradas
    except Exception:  # noqa: BLE001
        pass
    return np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0


def direcciones(w: int, h: int) -> tuple[np.ndarray, np.ndarray]:
    """Longitud/latitud del centro de cada píxel de una equirectangular (u=0,5 mira al frente)."""
    lon = ((np.arange(w) + .5) / w - .5) * 2 * math.pi
    lat = (.5 - (np.arange(h) + .5) / h) * math.pi
    return np.meshgrid(lon, lat)


def vec(lon, lat):
    return np.stack([np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)], -1)


def rot(yaw: float, pitch: float) -> np.ndarray:
    """Matriz cámara->mundo: primero inclina (pitch, arriba +), luego gira (yaw, derecha +)."""
    cp, sp, cy, sy = math.cos(pitch), math.sin(pitch), math.cos(yaw), math.sin(yaw)
    rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    return ry @ rx


def muestrear(img: np.ndarray, u: np.ndarray, v: np.ndarray, envolver=True) -> np.ndarray:
    import cv2
    h, w = img.shape[:2]
    mx = (u * w - .5).astype(np.float32)
    my = (v * h - .5).astype(np.float32)
    borde = cv2.BORDER_WRAP if envolver else cv2.BORDER_REPLICATE
    return cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=borde)


def vista(eq: np.ndarray, yaw: float, pitch: float, fov: float, lado: int) -> np.ndarray:
    """Foto rectilínea (como la de un teléfono) recortada de la equirectangular."""
    f = (lado / 2) / math.tan(fov / 2)
    xs, ys = np.meshgrid(np.arange(lado) - lado / 2 + .5, np.arange(lado) - lado / 2 + .5)
    d = np.stack([xs, -ys, np.full_like(xs, f)], -1)
    d = d @ rot(yaw, pitch).T
    lon = np.arctan2(d[..., 0], d[..., 2])
    lat = np.arcsin(np.clip(d[..., 1] / np.linalg.norm(d, axis=-1), -1, 1))
    # la textura es periódica en horizontal: se muestrea con envoltura
    return muestrear(eq, lon / (2 * math.pi) + .5, .5 - lat / math.pi)


# ---------------------------------------------------------------- 1. unión de fotos 0,5×
def unir_fotos(fotos: list[np.ndarray]) -> np.ndarray:
    """Une las fotos tomadas girando sobre un punto en una equirectangular 2:1."""
    import cv2
    imgs = []
    for f in fotos:
        im = (f * 255).astype(np.uint8)[..., ::-1]
        s = 1600 / max(im.shape[:2])
        imgs.append(cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else im)
    st = cv2.Stitcher_create(cv2.Stitcher_PANORAMA)
    st.setPanoConfidenceThresh(0.6)
    est, pano = st.stitch(imgs)
    if est != cv2.Stitcher_OK:
        raise RuntimeError(f"No se pudieron unir las fotos (código {est}). Revisa el solape del 30 %.")
    pano = pano[..., ::-1].astype(np.float32) / 255
    h, w = pano.shape[:2]
    # El deformador esférico de OpenCV es proporcional al ángulo: si cubre la vuelta entera,
    # el ancho equivale a 360°. Se recoloca en un lienzo 2:1 centrado en el horizonte.
    escala = w / (2 * math.pi)
    alto_total = int(round(math.pi * escala))
    lienzo = np.zeros((alto_total, w, 3), np.float32)
    mascara = np.zeros((alto_total, w), np.uint8)
    y0 = max(0, (alto_total - h) // 2)
    hh = min(h, alto_total - y0)
    lienzo[y0:y0 + hh] = pano[:hh]
    mascara[y0:y0 + hh] = (pano[:hh].max(-1) > 0.004).astype(np.uint8)
    # Rellena techo y suelo no fotografiados con una extensión suave (sin inventar objetos).
    peq = cv2.resize(lienzo, (512, 256), interpolation=cv2.INTER_AREA)
    mpeq = cv2.resize(mascara, (512, 256), interpolation=cv2.INTER_NEAREST)
    relleno = cv2.inpaint((peq * 255).astype(np.uint8), (1 - mpeq).astype(np.uint8), 9, cv2.INPAINT_TELEA)
    relleno = cv2.GaussianBlur(cv2.resize(relleno, (w, alto_total), interpolation=cv2.INTER_CUBIC), (0, 0), 6) / 255
    m = cv2.GaussianBlur(mascara.astype(np.float32), (0, 0), 8)[..., None]
    return np.clip(lienzo * m + relleno * (1 - m), 0, 1)


# ---------------------------------------------------------------- 2. mejora de imagen
def mejorar(img: np.ndarray, intensidad: float = 1.0) -> np.ndarray:
    """Balance de blancos, exposición, sombras, claridad y nitidez. Conservador: el inmueble debe verse real."""
    import cv2
    x = img.astype(np.float32)
    # balance de blancos: mundo gris parcial, con los píxeles medios (sin ventanas quemadas ni negros)
    lum = x @ np.array([.2126, .7152, .0722], np.float32)
    sel = (lum > np.percentile(lum, 20)) & (lum < np.percentile(lum, 92))
    medias = x[sel].mean(0)
    gan = (medias.mean() / np.maximum(medias, 1e-4)) ** (0.35 * intensidad)
    x = x * gan * np.array([1.025, 1.0, 0.965], np.float32) ** intensidad  # ligera calidez: el inmueble se siente acogedor
    # exposición: lleva la mediana de luminancia a ~0,46 sin quemar luces
    lum = x @ np.array([.2126, .7152, .0722], np.float32)
    med = float(np.median(lum))
    g = math.log(0.43) / math.log(min(max(med, 0.05), 0.9))
    g = 1 + (min(max(g, 0.55), 1.35) - 1) * intensidad
    x = np.clip(x, 0, None) ** g
    # recuperación de sombras y compresión suave de luces (curva en S invertida en los extremos)
    lum = np.clip(x @ np.array([.2126, .7152, .0722], np.float32), 1e-4, None)
    curva = lum + 0.18 * intensidad * lum * (1 - lum) ** 3 * 4 - 0.06 * intensidad * np.clip(lum - .8, 0, None) * 5
    x = x * (np.clip(curva, 0, 1.2) / lum)[..., None]
    # claridad (contraste local a gran escala) y nitidez fina
    base = cv2.GaussianBlur(x, (0, 0), max(x.shape[1] / 160, 2))
    x = x + 0.12 * intensidad * (x - base)
    fino = cv2.GaussianBlur(x, (0, 0), 1.1)
    x = x + 0.28 * intensidad * (x - fino)
    # saturación medida
    gris = (x @ np.array([.2126, .7152, .0722], np.float32))[..., None]
    x = gris + (x - gris) * (1 + 0.10 * intensidad)
    return np.clip(x, 0, 1)


# ---------------------------------------------------------------- 3. profundidad
class Profundidad:
    def __init__(self, cache: Path, sin_ia: bool):
        self.sesion = None
        if sin_ia:
            return
        import onnxruntime as ort
        local = os.environ.get("MODELO_PROFUNDIDAD")
        rutas = [Path(local)] if local else []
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
        """Disparidad relativa (inversa de la distancia, salvo escala y desplazamiento)."""
        x = (im - np.array([.485, .456, .406], np.float32)) / np.array([.229, .224, .225], np.float32)
        x = x.transpose(2, 0, 1)[None].astype(np.float32)
        return np.squeeze(self.sesion.run(None, {self.entrada: x})[0]).astype(np.float32)


VISTAS = [(math.radians(a), 0.0, math.radians(100)) for a in range(0, 360, 45)] + [
    (0.0, math.radians(80), math.radians(110)), (0.0, math.radians(-80), math.radians(110))]


def caja(lon, lat, h_cam, dims=(4.6, 5.8, 2.6)):
    """Distancia a las paredes de una habitación tipo (respaldo sin IA)."""
    d = vec(lon, lat)
    ax, az = dims[0] / 2, dims[1] / 2
    with np.errstate(divide="ignore", invalid="ignore"):
        t = np.stack([ax / np.abs(d[..., 0]), az / np.abs(d[..., 2]),
                      np.where(d[..., 1] > 0, (dims[2] - h_cam) / d[..., 1], h_cam / -d[..., 1])], -1)
    return np.nanmin(np.where(t > 0, t, np.inf), -1)


def profundidad_equirect(eq: np.ndarray, prof: Profundidad, h_cam: float, techo_tipo: float = 2.6) -> np.ndarray:
    """Distancia en metros por dirección (ANCHO_PROF × ANCHO_PROF/2)."""
    import cv2
    W, H = ANCHO_PROF, ANCHO_PROF // 2
    lon, lat = direcciones(W, H)
    if prof.sesion is None:
        return caja(lon, lat, h_cam).astype(np.float32)
    dirs = vec(lon, lat)
    capas, pesos = [], []
    for yaw, pitch, fov in VISTAS:
        im = vista(eq, yaw, pitch, fov, LADO)
        disp = prof.disparidad(im)
        disp = cv2.resize(disp, (LADO, LADO), interpolation=cv2.INTER_LINEAR)
        # proyecta cada dirección de la equirectangular en esta vista
        c = dirs @ rot(yaw, pitch)        # mundo -> cámara
        z = c[..., 2]
        f = (LADO / 2) / math.tan(fov / 2)
        with np.errstate(divide="ignore", invalid="ignore"):
            px = c[..., 0] / z * f + LADO / 2
            py = -c[..., 1] / z * f + LADO / 2
        dentro = (z > 0.05) & (px >= 1) & (px < LADO - 1) & (py >= 1) & (py < LADO - 1)
        mx = np.where(dentro, px - .5, -10).astype(np.float32)
        my = np.where(dentro, py - .5, -10).astype(np.float32)
        val = cv2.remap(disp, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        # peso: máximo en el centro de la vista, cero en los bordes (costuras suaves)
        r = np.hypot((px - LADO / 2) / (LADO / 2), (py - LADO / 2) / (LADO / 2))
        w = np.where(dentro, np.clip(1 - r, 0, 1) ** 2, 0).astype(np.float32)
        capas.append(val.astype(np.float32))
        pesos.append(w)
    n = len(capas)
    # Alineación global (incógnitas: s_i, t_i por vista):
    #  · zonas compartidas entre vistas: s_i·d_i + t_i = s_j·d_j + t_j
    #  · suelo (mirando abajo > 35°): disparidad = sen(-lat) / h_cam   -> fija la escala en metros
    #  · techo (mirando arriba > 50°): ancla débil a un techo tipo de 2,6 m (evita que «flote»)
    k = 2 * n
    filas, rhs, wts = [], [], []
    rng = np.random.default_rng(7)

    def fila(idx, i, signo=1.0):
        a = np.zeros((idx.size, k), np.float32)
        a[:, 2 * i] = signo * capas[i].flat[idx]
        a[:, 2 * i + 1] = signo
        return a

    for i in range(n):
        for j in range(i + 1, n):
            idx = np.flatnonzero((pesos[i] > .02) & (pesos[j] > .02))
            if idx.size < 200:
                continue
            idx = rng.choice(idx, min(idx.size, 3000), replace=False)
            filas.append(fila(idx, i) + fila(idx, j, -1.0)); rhs.append(np.zeros(idx.size, np.float32))
            wts.append(np.sqrt(pesos[i].flat[idx] * pesos[j].flat[idx]))
    sen = np.sin(lat).astype(np.float32)
    for i in range(n):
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
    A, b, w = np.concatenate(filas), np.concatenate(rhs), np.concatenate(wts)
    escala_d = float(np.median([np.median(c[p > .1]) for c, p in zip(capas, pesos)]))
    A[:, 0::2] /= escala_d
    for it in range(5):  # mínimos cuadrados robustos: descarta muebles sobre el suelo, lámparas, errores
        Aw = A * w[:, None]
        sol = np.linalg.solve(Aw.T @ Aw + 1e-4 * np.eye(k), Aw.T @ (b * w))
        res = np.abs(A @ sol - b)
        corte = np.median(res) * 2.5 + 1e-6
        w = np.where(res < corte, w, w * 0.05)
    s, t = sol[0::2] / escala_d, sol[1::2]
    num = sum(pesos[i] * (s[i] * capas[i] + t[i]) for i in range(n))
    den = sum(pesos) + 1e-6
    disp = num / den
    disp = cv2.bilateralFilter(disp.astype(np.float32), 7, float(np.std(disp)) * .25 + 1e-4, 5)
    dist = 1 / np.clip(disp, 1 / D_MAX, 1 / D_MIN)
    # fuera de rango o sin cobertura: caja tipo
    mala = ~np.isfinite(dist) | (den < 1e-3)
    dist = np.where(mala, caja(lon, lat, h_cam), dist)
    return dist.astype(np.float32)


def medidas(dist: np.ndarray, h_cam: float) -> dict:
    """Ancho, largo y alto aproximados (m) a partir de la nube de puntos."""
    H, W = dist.shape
    lon, lat = direcciones(W, H)
    p = vec(lon, lat) * dist[..., None]
    y = p[..., 1]
    suelo = (lat < math.radians(-15)) & (np.abs(y + h_cam) < 0.25)
    paredes = (np.abs(lat) < math.radians(20))
    techo = lat > math.radians(45)
    alto = float(np.median(y[techo]) + h_cam) if techo.any() else None
    pts = p[paredes][:, [0, 2]]
    if len(pts) < 50:
        return {}
    c = pts - pts.mean(0)
    _, _, vt = np.linalg.svd(c[:: max(1, len(c) // 20000)], full_matrices=False)
    q = c @ vt.T
    a = float(np.percentile(q[:, 0], 96) - np.percentile(q[:, 0], 4))
    b = float(np.percentile(q[:, 1], 96) - np.percentile(q[:, 1], 4))
    largo, ancho = max(a, b), min(a, b)
    out = {"ancho": round(ancho, 1), "largo": round(largo, 1)}
    if alto and 2.0 < alto < 6.0:
        out["alto"] = round(alto, 1)
    out["superficie"] = round(ancho * largo)
    out["suelo_detectado"] = round(float(suelo.mean()), 3)
    return out


def guardar_distancia(dist: np.ndarray, ruta: Path) -> None:
    """Codifica log(distancia) en 16 bits repartidos en R (alto) y G (bajo)."""
    q = (np.log(np.clip(dist, D_MIN, D_MAX) / D_MIN) / math.log(D_MAX / D_MIN) * 65535).round().astype(np.uint32)
    rgb = np.zeros((*dist.shape, 3), np.uint8)
    rgb[..., 0], rgb[..., 1] = (q >> 8).astype(np.uint8), (q & 255).astype(np.uint8)
    Image.fromarray(rgb).save(ruta, optimize=True)


def guardar_jpg(img: np.ndarray, ruta: Path, ancho: int, calidad: int) -> None:
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
    if im.width != ancho:
        im = im.resize((ancho, ancho // 2), Image.LANCZOS)
    im.save(ruta, quality=calidad, optimize=True, progressive=True, subsampling=0 if calidad >= 88 else 2)


# ---------------------------------------------------------------- principal
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("tomas")
    ap.add_argument("salida")
    ap.add_argument("--cache", default=str(Path.home() / ".cache" / "despegue-recorrido3d"))
    ap.add_argument("--sin-ia", action="store_true")
    a = ap.parse_args()
    cfg = json.loads(Path(a.tomas).read_text(encoding="utf-8"))
    sal, cache = Path(a.salida), Path(a.cache)
    sal.mkdir(parents=True, exist_ok=True)
    h_cam = float(cfg.get("altura_camara", 1.5))
    prof = Profundidad(cache, a.sin_ia)
    man = {k: v for k, v in cfg.items() if k != "ambientes"}
    man["ambientes"] = []
    for amb in cfg["ambientes"]:
        aid = amb["id"]
        print(f"· {amb['nombre']}", flush=True)
        f = amb["fuente"]
        if "panoramica" in f:
            eq = abrir(f["panoramica"], cache)
        else:
            eq = unir_fotos([abrir(x, cache) for x in f["fotos"]])
        import cv2
        if eq.shape[1] > ANCHO_EQ:
            eq = cv2.resize(eq, (ANCHO_EQ, ANCHO_EQ // 2), interpolation=cv2.INTER_AREA)
        eq = mejorar(eq, float(amb.get("mejora", 1.0)))
        dist = profundidad_equirect(eq, prof, h_cam)
        guardar_jpg(eq, sal / f"{aid}.jpg", ANCHO_EQ, 86)
        guardar_jpg(eq, sal / f"{aid}_m.jpg", ANCHO_EQ_M, 84)
        guardar_distancia(dist, sal / f"{aid}_d.png")
        info = {k: v for k, v in amb.items() if k not in ("fuente", "mejora")}
        info["medidas"] = medidas(dist, h_cam)
        man["ambientes"].append(info)
        print(f"  medidas ≈ {info['medidas']}", flush=True)
    man["codificacion"] = {"d_min": D_MIN, "d_max": D_MAX}
    (sal / "manifiesto.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Listo: {len(man['ambientes'])} ambientes en {sal}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
