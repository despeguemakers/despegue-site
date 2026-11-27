#!/usr/bin/env python3
"""Control de calidad visual del recorrido (WebGL por software). Genera capturas en qa/ y un índice HTML.

Uso:  python qa.py https://despegue.io/inmobiliaria/demo/recorrido3d/ carpeta_salida
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

URL, SAL = sys.argv[1], Path(sys.argv[2])
SAL.mkdir(parents=True, exist_ok=True)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width": 1440, "height": 812})
        errores = []
        pg.on("pageerror", lambda e: errores.append(str(e)))
        await pg.goto(URL, wait_until="networkidle")
        await pg.wait_for_timeout(4000)
        print("modo:", await pg.evaluate("document.body.className || 'webgl'"))
        await pg.click(".ayuda-b")
        caps = []

        async def cap(nombre):
            await pg.screenshot(path=str(SAL / f"{nombre}.jpg"), quality=78, type="jpeg")
            caps.append(nombre)

        for i in range(4):
            await pg.mouse.move(720, 400); await pg.wait_for_timeout(1500); await cap(f"{i}-centro")
            await pg.mouse.move(250, 230); await pg.wait_for_timeout(1500); await cap(f"{i}-izq-arriba")
            await pg.mouse.move(720, 400)
            await pg.keyboard.down("w"); await pg.wait_for_timeout(800); await pg.keyboard.up("w"); await pg.wait_for_timeout(600); await cap(f"{i}-avanza")
            await pg.click("#sig"); await pg.wait_for_timeout(650); await cap(f"{i}-transicion"); await pg.wait_for_timeout(1500)
        m = await b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await m.goto(URL, wait_until="networkidle"); await m.wait_for_timeout(4000); await m.click(".ayuda-b"); await m.wait_for_timeout(1200)
        await m.screenshot(path=str(SAL / "movil.jpg"), quality=78, type="jpeg"); caps.append("movil")
        (SAL / "index.html").write_text("<body style='margin:0;background:#111;color:#fff;font:14px sans-serif'>" + "".join(
            f"<p>{c}</p><img src='{c}.jpg' style='max-width:100%'>" for c in caps) + f"<pre>{errores}</pre></body>")
        print("errores:", errores)
        await b.close()

asyncio.run(main())
