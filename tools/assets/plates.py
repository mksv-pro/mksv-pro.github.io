"""The home page's other plates, from Wikimedia Commons (public domain; public/home/art-credits.txt), read from .film/art/more:

  public/home/img/<name>.webp: the ink alone, cream, its strength in the alpha (like front_images.py's)

And order(), the way a pen would go through a drawing (figures.py's).

  uv run --no-sync python site/tools/assets/plates.py     (from EnvS/)
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, percentile_filter, zoom
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

SITE = Path(__file__).resolve().parents[2]; ART = SITE / ".film/art/more"; OUT = SITE / "public/home/img"
# name: file, crop (left, top, right, bottom), longest side, radius of the local paper if not 40 (px)
ENGRAVINGS = {"arch": ("piranesi-14", (.10, .09, .91, .87), 880), "fire": ("kircher-fire", (.01, .01, .99, .86), 880, 8),
              "telescope": ("hevelius", (.03, .02, .97, .97), 880), "atlantis": ("atlantis", (.02, .02, .98, .98), 880), "lens": ("schem3", (.06, .02, .95, .98), 880)}
def ink(file, crop, side, r):
    im = Image.open(ART / f"{file}.jpg").convert("L"); w, h = im.size; im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    k = side / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); a = np.asarray(im, "f4") / 255
    s = 4; paper = percentile_filter(a[::s, ::s], 92, size=max(3, 2 * r // s + 1)); paper = gaussian_filter(zoom(paper, s, order=1)[:a.shape[0], :a.shape[1]], r / 2)
    if paper.shape != a.shape: paper = np.pad(paper, [(0, a.shape[0] - paper.shape[0]), (0, a.shape[1] - paper.shape[1])], "edge")
    return np.clip((1 - a / np.maximum(paper, .05) - .10) / .55, 0, 1)

def vignette(h, w, m=.10):
    y, x = np.mgrid[0:h, 0:w]; d = np.minimum(np.minimum(x / w, 1 - x / w), np.minimum(y / h, 1 - y / h)) / m; d = np.clip(d, 0, 1); return d * d * (3 - 2 * d)

def order(k, seed):
    """When a pen started at seed reaches each pixel, going quickly along the ink (more so along the strong lines) and slowly over paper."""
    h, w = k.shape; strong = gaussian_filter(k, 2.5); strong = strong / strong.max(); cost = 1 + 14 * (1 - k) ** 2 + 5 * (1 - strong); n = np.arange(h * w).reshape(h, w); I, J, V = [], [], []
    for dy, dx, l in ((0, 1, 1), (1, 0, 1), (1, 1, 2 ** .5), (1, -1, 2 ** .5)):
        a = (slice(0, h - dy), slice(max(0, -dx), w - max(0, dx))); b = (slice(dy, h), slice(max(0, dx), w - max(0, -dx))); I.append(n[a].ravel()); J.append(n[b].ravel()); V.append(((cost[a] + cost[b]) / 2 * l).ravel())
    g = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (h * w, h * w)).tocsr()
    t = dijkstra(g, directed=False, indices=int(seed[1] * (h - 1)) * w + int(seed[0] * (w - 1))).reshape(h, w)
    on = k > .25; _, (iy, ix) = distance_transform_edt(~on, return_indices=True); t = t[iy, ix]            # (paper: the time of the nearest line)
    q = np.sort(t[on]); return np.interp(t, q[::max(1, len(q) // 4096)], np.linspace(0, 1, len(q[::max(1, len(q) // 4096)])))   # (as much ink laid at every moment)

if __name__ == "__main__":
    for name, (f, crop, side, *r) in ENGRAVINGS.items():
        k = ink(f, crop, side, *(r or [40])); k = k * vignette(*k.shape); o = np.empty((*k.shape, 4), "u1"); o[..., :3] = (229, 215, 200); o[..., 3] = (k * 235).round()
        p = OUT / f"{name}.webp"; Image.fromarray(o, "RGBA").save(p, quality=40, alpha_quality=22, method=6); print(name, o.shape[1::-1], p.stat().st_size // 1024, "kB")
