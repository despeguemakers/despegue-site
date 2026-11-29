"""Despegue Aduana · rutas marítimas del Caribe y el golfo de México (se ejecuta una vez, sin red).

Por qué: la posición estimada entre dos puertos no puede ir en línea recta (Manzanillo → Puerto Cabello
cruzaría la Guajira y Falcón). Este script calcula, para cada par de puertos de la zona, una ruta por agua:
  1. Máscara de tierra a 1 km (paquete global-land-mask, datos GLOBE de la NOAA, incluidos en el paquete).
  2. Rejilla de 0,1° solo con celdas de mar y penalización cerca de la costa (los buques no la rozan).
  3. Dijkstra desde cada puerto y simplificación por línea de vista (menos puntos, mismo trazado).
Salida: functions/lib/aduana-rutas.json  { "VEPBL|COCTG": [[lng, lat], ...] }  (clave en orden alfabético).

Uso:  pip install global-land-mask numpy scipy && python3 herramientas/aduana/rutas.py
"""
import json, math, pathlib
import numpy as np
from global_land_mask import globe
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.ndimage import binary_dilation

RAIZ = pathlib.Path(__file__).resolve().parents[2]
PUERTOS = {  # [lng, lat]; mismos valores que functions/lib/aduana-datos.js
    "VEPBL": (-68.01, 10.485), "VELAG": (-66.94, 10.605), "VEMAR": (-71.60, 10.68), "VEGUT": (-64.59, 10.24),
    "PAMIT": (-79.88, 9.36), "PAONX": (-79.89, 9.35), "PACTB": (-79.91, 9.35), "COCTG": (-75.53, 10.39), "COBAQ": (-74.78, 10.98),
    "COSMR": (-74.22, 11.24), "JMKIN": (-76.83, 17.97), "DOCAU": (-69.63, 18.43), "DOHAI": (-70.01, 18.42), "BSFPO": (-78.77, 26.52),
    "CWWIL": (-68.93, 12.11), "AWORJ": (-70.03, 12.52), "TTPOS": (-61.52, 10.65), "TTPTS": (-61.49, 10.40), "PRSJU": (-66.10, 18.45),
    "CUMAR": (-82.77, 22.99), "GPPTP": (-61.53, 16.23), "MQFDF": (-61.07, 14.60), "USMIA": (-80.17, 25.77), "USPEF": (-80.12, 26.09),
    "USHOU": (-95.27, 29.73), "USMSY": (-90.06, 29.94), "USSAV": (-81.09, 32.08), "USJAX": (-81.55, 30.40), "USCHS": (-79.92, 32.78),
    "MXVER": (-96.13, 19.21), "MXATM": (-97.85, 22.48),
}
# Puertos río arriba o en lagunas: la ruta se calcula hasta su boca en el mar.
BOCA = {"USMSY": (-89.42, 28.9), "USHOU": (-94.7, 29.3), "VEMAR": (-71.55, 11.05)}
LAT0, LAT1, LNG0, LNG1, PASO = 5.0, 34.0, -98.5, -55.0, 0.1
lats = np.arange(LAT0, LAT1 + 1e-9, PASO); lngs = np.arange(LNG0, LNG1 + 1e-9, PASO)
LA, LO = np.meshgrid(lats, lngs, indexing="ij")
tierra = globe.is_land(LA, LO)
mar = ~tierra
cerca = binary_dilation(tierra, iterations=2) & mar        # a menos de ~20 km de la costa
idx = -np.ones(mar.shape, dtype=np.int64); idx[mar] = np.arange(mar.sum())
H, W = mar.shape

def km(a, b):
    (la1, lo1), (la2, lo2) = a, b
    p1, p2 = math.radians(la1), math.radians(la2)
    return 6371 * 2 * math.asin(math.sqrt(math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lo2 - lo1) / 2) ** 2))

filas, cols, pesos = [], [], []
for di, dj in [(0, 1), (1, 0), (1, 1), (1, -1)]:
    j0, j1 = (0, W - dj) if dj >= 0 else (-dj, W)
    a = mar[0:H - di, j0:j1]; b = mar[di:H, j0 + dj:j1 + dj]
    ii, jj = np.nonzero(a & b)
    i1, j1_ = ii, jj + j0
    i2, j2 = i1 + di, j1_ + dj
    lat_m = LAT0 + (i1 + i2) / 2 * PASO
    d = 111.2 * np.sqrt((di * PASO) ** 2 + (dj * PASO * np.cos(np.radians(lat_m))) ** 2)
    pen = 1 + 1.5 * (cerca[i1, j1_] | cerca[i2, j2])
    filas += [idx[i1, j1_], idx[i2, j2]]; cols += [idx[i2, j2], idx[i1, j1_]]; pesos += [d * pen, d * pen]
filas = np.concatenate(filas); cols = np.concatenate(cols); pesos = np.concatenate(pesos)
n = int(mar.sum())
G = coo_matrix((pesos, (filas, cols)), shape=(n, n)).tocsr()
celda = np.argwhere(mar)

def ajustar(lng, lat):
    """Celda de mar más cercana al puerto (los puertos están en la costa)."""
    i, j = round((lat - LAT0) / PASO), round((lng - LNG0) / PASO)
    for r in range(0, 40):
        mejor = None
        for a in range(i - r, i + r + 1):
            for b in range(j - r, j + r + 1):
                if 0 <= a < H and 0 <= b < W and mar[a, b] and not cerca[a, b] or (r > 6 and 0 <= a < H and 0 <= b < W and mar[a, b]):
                    d = (a - i) ** 2 + (b - j) ** 2
                    if mejor is None or d < mejor[0]: mejor = (d, a, b)
        if mejor: return idx[mejor[1], mejor[2]]
    raise RuntimeError(f"sin mar cerca de {lng},{lat}")

def visible(p, q):
    n = max(2, int(km((p[1], p[0]), (q[1], q[0])) / 2))
    for k in range(1, n):
        f = k / n
        if globe.is_land(p[1] + (q[1] - p[1]) * f, p[0] + (q[0] - p[0]) * f): return False
    return True

def simplificar(pts):
    out = [pts[0]]; i = 0
    while i < len(pts) - 1:
        j = len(pts) - 1
        while j > i + 1 and not visible(pts[i], pts[j]): j -= 1
        out.append(pts[j]); i = j
    return out

codigos = sorted(PUERTOS)
fuentes = [ajustar(*BOCA.get(c, PUERTOS[c])) for c in codigos]
dist, pred = dijkstra(G, directed=False, indices=fuentes, return_predecessors=True)
rutas = {}
for a in range(len(codigos)):
    for b in range(a + 1, len(codigos)):
        ca, cb = codigos[a], codigos[b]
        if {ca, cb} <= {"PAMIT", "PAONX", "PACTB"}: continue
        destino = fuentes[b]
        if not np.isfinite(dist[a, destino]): print("sin ruta", ca, cb); continue
        camino = []; k = destino
        while k != fuentes[a] and k >= 0: camino.append(k); k = pred[a, k]
        camino.append(fuentes[a]); camino.reverse()
        pts = [(LNG0 + celda[k][1] * PASO, LAT0 + celda[k][0] * PASO) for k in camino]
        pts = simplificar(pts)
        pts = [PUERTOS[ca]] + ([BOCA[ca]] if ca in BOCA else []) + pts + ([BOCA[cb]] if cb in BOCA else []) + [PUERTOS[cb]]
        rutas[f"{ca}|{cb}"] = [[round(x, 2), round(y, 2)] for x, y in pts]
destino = RAIZ / "functions/lib/aduana-rutas.json"
destino.write_text(json.dumps(rutas, separators=(",", ":")))
print(f"{len(rutas)} rutas · {sum(len(v) for v in rutas.values())} puntos · {destino.stat().st_size // 1024} KB → {destino}")
