"""The sections' figures: four views of two marbles of the Metropolitan Museum (open access, CC0; public/home/art-credits.txt),
read from .film/art/met, cut out of their rooms: public/home/img/fig-<name>.webp, in grey, three panels one above the other:

  ink    the lines a hand would draw: the photograph's edges, thick and thin
  time   the moment the pen gets to each place, 0 to 1 (plates.py's order)
  tone   the marble's light, .12 to 1 in the figure, 0 outside it: xmb.js's raster

  uv run --no-sync python site/tools/assets/figures.py     (from EnvS/; needs opencv)
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from plates import order  # noqa: E402

SITE = Path(__file__).resolve().parents[2]; ART = SITE / ".film/art/met"; OUT = SITE / "public/home/img"
# name: crop (left, top, right, bottom), height, where the pen starts; then, in the crop: surely the figure, surely the room (polygons)
FIGURES = {
    "perseus": ((.10, .10, 1, 1), 900, (.35, .06), [[(.30, .10), (.45, .12), (.48, .30), (.60, .50), (.60, .95), (.15, .95), (.15, .62), (.32, .50)], [(.78, .48), (.97, .42), (.97, .9), (.85, .8)]],
                [[(0, 0), (.10, 0), (.05, .45), (0, .5)], [(.49, .08), (.62, 0), (1, 0), (1, .28), (.60, .41), (.555, .428), (.50, .422), (.468, .40), (.480, .36), (.490, .28), (.495, .18)]]),
    "ugolino": ((0, .05, 1, 1), 900, (.5, .05), [[(.42, .12), (.70, .12), (.72, .30), (.60, .45), (.55, .9), (.30, .9), (.08, .5), (.35, .42)]],
                [[(0, 0), (.25, 0), (.25, .30), (0, .38)], [(.86, 0), (1, 0), (1, .9), (.93, .9), (.90, .4)]]),
    "son": ((.10, .12, 1, 1), 820, (.35, .12), [[(.12, .18), (.35, .12), (.50, .22), (.62, .38), (.45, .55), (.6, .7), (.95, .95), (.25, .95), (.25, .62)]], None),
    "medusa": ((.22, .08, .80, .80), 760, (.45, .05), [[(.45, .16), (.60, .20), (.74, .32), (.85, .48), (.75, .75), (.50, .72), (.42, .40)]], [[(0, 0), (.22, 0), (.18, .25), (0, .30)], [(.64, .08), (.80, .0), (1, 0), (1, .24), (.88, .28), (.81, .33), (.80, .16)]]),
}

SON = [(.27, .585), (.17, .50), (.115, .42), (.08, .33), (.095, .26), (.15, .19), (.215, .142), (.29, .108), (.38, .10), (.455, .12), (.50, .165), (.55, .195), (.60, .222), (.648, .268), (.640, .30), (.652, .335), (.690, .365), (.690, .395), (.718, .43), (.705, .465), (.655, .505),
       (.635, .535), (.650, .58), (.69, .64), (.73, .72), (.78, .80), (.86, .86), (.88, .93), (.86, 1), (.17, 1), (.145, .90), (.142, .80), (.175, .725), (.24, .665), (.31, .625)]

def cut(im, yes, no):
    h, w = im.shape[:2]; m = np.full((h, w), cv2.GC_PR_FGD if no is None else cv2.GC_PR_BGD, "u1"); poly = lambda p: np.int32([(x * w, y * h) for x, y in p])
    if no is None: o = np.zeros((h, w), "f4"); cv2.fillPoly(o, [poly(SON)], 1.0); return cv2.GaussianBlur(o, (0, 0), 2.2)   # (marble on marble: its outline by hand)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); m[cv2.GaussianBlur(g, (0, 0), 6) > 135] = cv2.GC_PR_FGD
    for p in yes: cv2.fillPoly(m, [poly(p)], cv2.GC_FGD)
    for p in no: cv2.fillPoly(m, [poly(p)], cv2.GC_BGD)
    a, b = np.zeros((1, 65)), np.zeros((1, 65)); cv2.grabCut(im, m, None, a, b, 9, cv2.GC_INIT_WITH_MASK); k = np.isin(m, (1, 3)).astype("u1")
    n, lab, st, _ = cv2.connectedComponentsWithStats(k); keep = [i for i in range(1, n) if st[i, 4] > .02 * h * w]; k = np.isin(lab, keep).astype("u1")
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - k); k |= np.isin(lab, [i for i in range(1, n) if st[i, 4] < .002 * h * w]).astype("u1")
    return cv2.GaussianBlur(k.astype("f4"), (0, 0), 1.6)

def lines(g, mask, soft):
    """Strokes where the light turns: a difference of Gaussians, sharpened, and the figure's own outline."""
    d = cv2.GaussianBlur(g, (0, 0), 1.5) - .985 * cv2.GaussianBlur(g, (0, 0), 3.0); k = np.clip(-(d - .004) / .030, 0, 1)
    if soft: return k * np.clip(mask * 2 - .6, 0, 1)
    e = np.hypot(cv2.Sobel(mask, cv2.CV_32F, 1, 0), cv2.Sobel(mask, cv2.CV_32F, 0, 1)); return np.clip(k * np.clip(mask * 2 - .6, 0, 1) + np.clip(e * 1.2, 0, 1), 0, 1)

if __name__ == "__main__":
    for name, (c, side, seed, yes, no) in FIGURES.items():
        im = cv2.imread(str(ART / f"{name}.jpg")); h, w = im.shape[:2]; im = im[int(c[1] * h):int(c[3] * h), int(c[0] * w):int(c[2] * w)]
        k = side / im.shape[0]; im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); m = cut(im, yes, no); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype("f4") / 255
        if name == "perseus":                                                                 # (a bust: the shoulders and the chest go off in a curve)
            y, x = np.mgrid[0:im.shape[0], 0:im.shape[1]]; x = x / im.shape[1]; y = y / im.shape[0]; s = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
            m = (m * (1 - s(-.10, .30, y - .56 - .22 * np.sqrt(np.clip(1 - ((x - .42) / .55) ** 2, 0, 1)))) * (1 - s(.58, .98, x))).astype("f4")
        ink = lines(g, m, name == "perseus"); t = order(ink, seed).astype("f4"); w = ink + .02; t = cv2.GaussianBlur(t * w, (0, 0), 5) / cv2.GaussianBlur(w, (0, 0), 5)   # (one stroke runs into the next)
        on = m > .5; lo, hi = np.percentile(g[on], (3, 98)); v = np.clip((g - lo) / (hi - lo), 0, 1)
        v = cv2.createCLAHE(2.2, (6, 6)).apply((v * 255).astype("u1")).astype("f4") / 255; v = (.12 + .88 * v ** 1.25) * m
        p = OUT / f"fig-{name}.webp"; Image.fromarray((np.vstack([ink, t, v]) * 255).round().astype("u1")).save(p, quality=74, method=6); print(name, ink.shape[::-1], p.stat().st_size // 1024, "kB")
