#!/usr/bin/env python3
"""Kamera-Simulation für den Strichcode der Customer App (Becker, Meier, Meier-Trinkwasser).
Nimmt Bildschirmfotos (Chrome, 360×800 bzw. 800×360, DPR 2 und 3), setzt sie in ein Videobild der Retail-Kamera
(1080×1920 hochkant bzw. 1920×1080 quer; Retail fordert 1920×1080) und verschlechtert sie wie eine Handykamera:
Optik-Unschärfe, Abtastung (INTER_AREA), Neigung/Drehung, Moiré, Kontrastverlust, Rauschen, JPEG.
Aufruf: python3 code39_kamera.py erzeuge <raw-ordner> <bild-ordner>   -> Bilder + faelle.json
        python3 code39_kamera.py dekodiere <bild-ordner>             -> zxing-cpp, ergänzt faelle.json um cpp_ok
Voraussetzung: pip install zxing-cpp opencv-python-headless numpy"""
import json, os, sys
import numpy as np, cv2

PROFILE = {   # leicht = guter Scan, mittel = typisch (Neigung, Moiré, JPEG 75), hart = schlechtes Licht/Wackeln
    "leicht": dict(unscharf=0.5, neigung=0, drehung=0, rauschen=2, kontrast=0.9, jpegq=90, moire=0.0),
    "mittel": dict(unscharf=0.8, neigung=6, drehung=2.5, rauschen=4, kontrast=0.75, jpegq=75, moire=0.06),
    "hart":   dict(unscharf=1.2, neigung=12, drehung=-4, rauschen=7, kontrast=0.55, jpegq=60, moire=0.12),
}
# art -> (Rahmen B×H, k = Kamerabildpunkte je CSS-px des Bildschirms)
SZENARIEN = {
    "inline":    ((1080, 1920), (1.6, 2.0, 2.4, 3.0)),    # ganzes Handy im Hochformat-Bild (k ≈ 2,4), bis nahe heran
    "gross":     ((1080, 1920), (1.2, 1.6, 2.0, 2.4)),    # Code senkrecht, Handy füllt das Bild
    "grossquer": ((1920, 1080), (1.2, 1.6, 2.0, 2.4)),    # Handy quer, Code waagrecht, Querformat-Bild
    "gross_im_querbild": ((1920, 1080), (0.8, 1.0, 1.2, 1.4)),   # senkrechter Code im Querformat-Bild (Laptop-Kamera)
}

def szene(img, bbox_css, dpr, k, rahmen, unscharf, neigung, drehung, rauschen, kontrast, jpegq, moire, rng):
    B, H = rahmen; f = k / dpr
    cx = (bbox_css[0] + bbox_css[2] / 2) * dpr; cy = (bbox_css[1] + bbox_css[3] / 2) * dpr
    ox = B / 2 + rng.uniform(-0.03, 0.03) * B - cx * f; oy = H / 2 + rng.uniform(-0.03, 0.03) * H - cy * f
    M = np.array([[f, 0, ox], [0, f, oy], [0, 0, 1]], dtype=np.float64)
    a = np.deg2rad(drehung)
    R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    P = np.array([[1, 0, 0], [0, 1, 0], [np.sin(np.deg2rad(neigung)) / (2.5 * B), 0, 1]])
    C = np.array([[1, 0, B / 2], [0, 1, H / 2], [0, 0, 1]])
    T = C @ P @ R @ np.linalg.inv(C) @ M
    src = cv2.GaussianBlur(img, (0, 0), 0.5 / f) if f < 1 else img
    out = cv2.warpPerspective(src, T, (B, H), flags=cv2.INTER_AREA if f < 1 else cv2.INTER_LINEAR,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=(70, 80, 75)).astype(np.float32)
    if unscharf > 0: out = cv2.GaussianBlur(out, (0, 0), unscharf)
    if moire > 0:
        yy, xx = np.mgrid[0:H, 0:B]; per = 2.3 + rng.uniform(0, 0.4)
        out *= (1 - moire * (0.5 + 0.5 * np.sin(2 * np.pi * (xx * 0.93 + yy * 0.37) / per)))[:, :, None].astype(np.float32)
    out = (out - 128) * kontrast + 128 + (1 - kontrast) * 40
    if rauschen > 0: out += rng.normal(0, rauschen, out.shape).astype(np.float32)
    out = np.clip(out, 0, 255).astype(np.uint8)
    if jpegq < 100:
        ok, enc = cv2.imencode(".jpg", out, [cv2.IMWRITE_JPEG_QUALITY, jpegq]); out = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return out

def erzeuge(raw, aus, wiederholungen=1):
    os.makedirs(aus, exist_ok=True)
    info = json.load(open(os.path.join(raw, "info.json"))); faelle = []
    rng = np.random.default_rng(20261209)
    for i in info:
        for art, (rahmen, kliste) in SZENARIEN.items():
            quelle = "gross" if art == "gross_im_querbild" else art
            if quelle not in i["aufnahmen"]: continue
            bb = i["aufnahmen"][quelle]
            img = cv2.imread(os.path.join(raw, f"{i['name']}-dpr{i['dpr']}-{quelle}.png"), cv2.IMREAD_COLOR)
            for k in kliste:
                for prof, par in PROFILE.items():
                    for w in range(wiederholungen):
                        name = f"{i['name']}-dpr{i['dpr']}-{art}-k{k}-{prof}-{w}.png"
                        cv2.imwrite(os.path.join(aus, name), szene(img, (bb["l"], bb["t"], bb["w"], bb["h"]), i["dpr"], k, rahmen, rng=rng, **par))
                        faelle.append(dict(datei=name, karte=i["name"], dpr=i["dpr"], art=art, k=k, profil=prof,
                                           px_modul=round(bb["modul"] * k, 2), code=bb["code"]))
    json.dump(faelle, open(os.path.join(aus, "faelle.json"), "w"), indent=1)
    print(len(faelle), "Bilder")

def dekodiere(aus):
    import zxingcpp
    faelle = json.load(open(os.path.join(aus, "faelle.json")))
    for f in faelle:
        res = zxingcpp.read_barcodes(cv2.imread(os.path.join(aus, f["datei"])), formats=zxingcpp.BarcodeFormat.Code39, try_rotate=True)
        f["cpp"] = [r.text for r in res]; f["cpp_ok"] = f["code"] in f["cpp"]
    json.dump(faelle, open(os.path.join(aus, "faelle.json"), "w"), indent=1)

if __name__ == "__main__":
    erzeuge(sys.argv[2], sys.argv[3]) if sys.argv[1] == "erzeuge" else dekodiere(sys.argv[2])
