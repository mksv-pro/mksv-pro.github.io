"""The archive stills the opening cuts through between the film's explosion and the page (public/home/img/cuts.webp):
seven 640x360 frames on a 4 by 2 grid, graded in the film's two inks (as .film/versions/v1/film.py grade(red=True)).
front.js SCENES shows tile i as kind 6 + i. Sources, all public domain (see public/home/film-credits.txt):
Edgerton's rapatronic photographs (US government, Wikimedia Commons), Operation Ivy (US DOE, archive.org
gov.doe.0800012, CC0).

  python3 site/tools/assets/cuts_atlas.py      (from EnvS/; needs site/.film/doc/ivy/)
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

SITE = Path(__file__).resolve().parents[2]; IVY = SITE / ".film/doc/ivy"; W, H = 640, 360
BLACK, CREAM, RED = (np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], float) / 255 for c in ("180b10", "e5d7c8", "c4273a"))
SHOTS = [  # (source, second or None for a photograph): in the order of the cuts, each round on the last one's
    ("rap/Rapatronic_Picture_002.jpg", None),    # 0 a fireball, a millisecond old, on its tower's cables
    ("rap/Rapatronic_Picture_007.jpg", None),    # 1 another, larger
    ("ivy.ogv", 3426.0),                         # 2 Mike: the fireball rising over the horizon
    ("ivy.ogv", 3402.0),                         # 3 the men who watch it
    ("ivy.ogv", 3307.0),                         # 4 what they see: the fireball over the clouds
    ("ivy.ogv", 1402.0),                         # 5 the atoll on the chart, a hand on it
    ("ivy.ogv", 3624.0),                         # 6 the disc the fireball covered, on a city's map: the page opens in it
]

def frame(src, t, tmp):
    """The still, grey, 0..1, W x H: a photograph whole on black (it is round on black), a film frame inside its gate."""
    out = f"{tmp}/x.png"
    if t is None: vf = f"scale=-2:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:-1:-1:black,format=gray"; cmd = ["-i", str(IVY / src)]
    else: vf = f"crop=iw*.9:ih*.88,scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},format=gray"; cmd = ["-ss", str(t), "-i", str(IVY / src)]
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *cmd, "-frames:v", "1", "-vf", vf, out], check=True)
    return np.asarray(Image.open(out), float) / 255

def grade(v):
    """Levels set (1st and 99.5th percentiles), a soft vignette, the two inks: black to red, red to cream."""
    lo, hi = np.percentile(v, [1, 99.5]); v = np.clip((v - lo) / max(hi - lo, 1e-3), 0, 1)
    y, x = np.mgrid[0:H, 0:W]; v = v * (1 - .35 * (((x / W - .5) * 1.6) ** 2 + ((y / H - .5) * 1.6) ** 2))[...]
    v = v[..., None]
    return np.where(v < .62, BLACK + (RED - BLACK) * (v / .62), RED + (CREAM - RED) * np.clip((v - .62) / .38, 0, 1) ** 1.6)

atlas = np.zeros((2 * H, 4 * W, 3))
with tempfile.TemporaryDirectory() as tmp:
    for i, (src, t) in enumerate(SHOTS):
        atlas[H * (i // 4):H * (i // 4 + 1), W * (i % 4):W * (i % 4 + 1)] = grade(frame(src, t, tmp))
Image.fromarray((atlas * 255 + .5).astype(np.uint8)).save(SITE / "public/home/img/cuts.webp", quality=82, method=6)
print("cuts.webp", (SITE / "public/home/img/cuts.webp").stat().st_size // 1024, "kB")
