#!/usr/bin/env python3
"""Creates the launcher icons per app (src/<app>/res) from the wheat emblem of beta/<app>/icons/icon-512.png.
Run from the repository root: python3 tools/apk-android/icons.py"""
import os
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HIER = os.path.dirname(os.path.abspath(__file__))
# the same wheat emblem for both apps (taken from the Customer App icon); background = manifest background colour of the app
src = Image.open(os.path.join(ROOT, "beta", "customer-app", "icons", "icon-512.png")).convert("RGB")
SRC_BG = (0xf4, 0xef, 0xe6)
for app, bg in (("customer", SRC_BG), ("retail", (0xee, 0xf6, 0xef))):
    # crop the wheat emblem (left part of the wordmark), keep it square
    from PIL import ImageChops
    band = src.crop((60, 195, 131, 320)); diff = ImageChops.difference(band, Image.new("RGB", band.size, SRC_BG)).convert("L").point(lambda v: 255 if v > 24 else 0)
    emb = band.crop(diff.getbbox())
    mask = ImageChops.difference(emb, Image.new("RGB", emb.size, SRC_BG)).convert("L").point(lambda v: min(255, v * 6))   # tight box around the wheat emblem only (the wordmark starts further right)
    res = os.path.join(HIER, "app", "src", app, "res"); os.makedirs(os.path.join(res, "values"), exist_ok=True)
    def canvas(size, frac):
        c = Image.new("RGB", (size, size), bg); h = int(size * frac); w = int(emb.width * h / emb.height)
        e = emb.resize((w, h), Image.LANCZOS); m = mask.resize((w, h), Image.LANCZOS); c.paste(e, ((size - w) // 2, (size - h) // 2), m); return c
    os.makedirs(os.path.join(res, "mipmap-xxxhdpi"), exist_ok=True)
    canvas(432, 0.40).save(os.path.join(res, "mipmap-xxxhdpi", "ic_foreground.png"))
    for d, px in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
        p = os.path.join(res, "mipmap-" + d); os.makedirs(p, exist_ok=True); canvas(px, 0.62).save(os.path.join(p, "ic_launcher.png"))
    open(os.path.join(res, "values", "colors.xml"), "w").write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_background">#%02x%02x%02x</color>\n</resources>\n' % bg)
print("icons ok")



