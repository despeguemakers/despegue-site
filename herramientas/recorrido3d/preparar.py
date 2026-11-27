"""Despegue · Recorrido 3D desde fotos normales (procesamiento local, código abierto).

Para cada foto («sala centro», «sala izquierda», «sala techo»…) calcula un mapa de profundidad con
Depth Anything V2 (ONNX, corre en CPU) y deja listos los archivos que usa el visor web:
    <salida>/<id>.jpg      foto optimizada (máx. 1920 px)
    <salida>/<id>_d.png    profundidad relativa (8 bits, 0 = lejos, 255 = cerca)
    <salida>/manifiesto.json

Las fotos pueden venir de una URL, de un archivo o de una panorámica 360° (se recorta una vista normal).

Uso:
    python preparar.py tomas.json carpeta_salida [--cache DIR] [--sin-ia]
"""
from __future__ import annotations

import argparse
import io
import json
import math
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

MODELOS = [  # Depth Anything V2 Small (Apache 2.0), exportado a ONNX por la comunidad
    "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx",
    "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx",
]
LADO = 518  # resolución de entrada del modelo (múltiplo de 14)


def descargar(url: str, destino: Path) -> Path:
    if destino.exists() and destino.stat().st_size > 0:
        return destino
    destino.parent.mkdir(parents=True, exist_ok=True)
    print(f"  descargando {url.split('/')[-1][:60]}…", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Despegue/1.0"})
    with urllib.request.urlopen(req, timeout=180) as r, open(destino.with_suffix(".tmp"), "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    destino.with_suffix(".tmp").rename(destino)
    return destino


def abrir(fuente: str, cache: Path) -> Image.Image:
    if fuente.startswith("http"):
        nombre = "".join(c if c.isalnum() else "_" for c in fuente)[-120:]
        fuente = str(descargar(fuente, cache / "fuentes" / nombre))
    return Image.open(fuente).convert("RGB")


def vista_de_panoramica(pano: Image.Image, yaw: float, pitch: float, fov: float, ancho=1920, alto=1200) -> Image.Image:
    """Recorta una foto normal (rectilínea) de una panorámica equirectangular."""
    P = np.asarray(pano, dtype=np.uint8)
    H, W = P.shape[:2]
    f = (ancho / 2) / math.tan(math.radians(fov) / 2)
    xs, ys = np.meshgrid(np.arange(ancho) - ancho / 2 + .5, np.arange(alto) - alto / 2 + .5)
    d = np.stack([xs, -ys, np.full_like(xs, f)], -1)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    cp, sp, cy, sy = math.cos(math.radians(pitch)), math.sin(math.radians(pitch)), math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    y2, z2 = y * cp + z * sp, -y * sp + z * cp          # inclinar
    x3, z3 = x * cy + z2 * sy, -x * sy + z2 * cy        # girar
    lon, lat = np.arctan2(x3, z3), np.arcsin(np.clip(y2, -1, 1))
    u = ((lon / (2 * math.pi) + .5) * W).astype(np.int32) % W
    v = np.clip(((.5 - lat / math.pi) * H).astype(np.int32), 0, H - 1)
    return Image.fromarray(P[v, u])


class Profundidad:
    def __init__(self, cache: Path, sin_ia: bool):
        self.sesion = None
        if sin_ia:
            return
        import onnxruntime as ort
        for url in MODELOS:
            try:
                ruta = descargar(url, cache / "modelos" / url.split("/")[-1])
                self.sesion = ort.InferenceSession(str(ruta), providers=["CPUExecutionProvider"])
                self.entrada = self.sesion.get_inputs()[0].name
                print(f"  modelo de profundidad: {ruta.name}", flush=True)
                return
            except Exception as e:  # noqa: BLE001
                print(f"  (aviso) no se pudo usar {url.split('/')[-1]}: {e}", flush=True)
        print("  (aviso) sin modelo de IA: se usará una profundidad aproximada", flush=True)

    def calcular(self, im: Image.Image) -> np.ndarray:
        w, h = im.size
        if self.sesion is None:  # respaldo: suelo y techo cercanos, centro lejano
            yy, xx = np.mgrid[0:h, 0:w]
            r = np.hypot((xx - w / 2) / (w / 2), (yy - h * .45) / (h / 2))
            return np.clip(r, 0, 1).astype(np.float32)
        x = np.asarray(im.resize((LADO, LADO), Image.BICUBIC), dtype=np.float32) / 255.0
        x = (x - np.array([.485, .456, .406])) / np.array([.229, .224, .225])
        x = x.transpose(2, 0, 1)[None].astype(np.float32)
        out = self.sesion.run(None, {self.entrada: x})[0]
        d = np.squeeze(out).astype(np.float32)
        d = np.asarray(Image.fromarray(d).resize((w, h), Image.BICUBIC))
        lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
        return np.clip((d - lo) / max(hi - lo, 1e-6), 0, 1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("tomas")
    ap.add_argument("salida")
    ap.add_argument("--cache", default=str(Path.home() / ".cache" / "despegue-recorrido3d"))
    ap.add_argument("--sin-ia", action="store_true")
    a = ap.parse_args()
    cfg = json.loads(Path(a.tomas).read_text(encoding="utf-8"))
    sal, cache = Path(a.salida), Path(a.cache)
    sal.mkdir(parents=True, exist_ok=True)
    prof = Profundidad(cache, a.sin_ia)
    panos: dict[str, Image.Image] = {}
    for t in cfg["tomas"]:
        destino = sal / f"{t['id']}.jpg"
        t.setdefault("fov", 78 if "pano" in t else 70)
        if destino.exists() and (sal / f"{t['id']}_d.png").exists() and not os.environ.get("RECALCULAR"):
            continue
        print(f"· {t['id']}", flush=True)
        if "pano" in t:
            if t["pano"] not in panos:
                panos[t["pano"]] = abrir(t["pano"], cache)
            t.setdefault("fov", 78)
            im = vista_de_panoramica(panos[t["pano"]], t.get("yaw", 0), t.get("pitch", 0), t["fov"])
        else:
            t.setdefault("fov", 70)  # campo de visión típico de un teléfono en modo normal (0,5× ≈ 100)
            im = abrir(t["foto"], cache)
            im.thumbnail((1920, 1920), Image.LANCZOS)
        d = prof.calcular(im)
        im.save(destino, quality=86, optimize=True, progressive=True)
        dm = Image.fromarray((d * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        dm.thumbnail((640, 640), Image.LANCZOS)
        dm.save(sal / f"{t['id']}_d.png", optimize=True)
    man = {k: v for k, v in cfg.items() if k != "tomas"}
    man["tomas"] = [{k: v for k, v in t.items() if k not in ("pano", "foto", "yaw", "pitch")} for t in cfg["tomas"]]
    (sal / "manifiesto.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Listo: {len(cfg['tomas'])} tomas en {sal}")


if __name__ == "__main__":
    sys.exit(main())
