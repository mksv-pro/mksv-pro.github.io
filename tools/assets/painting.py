"""What the front page needs to bring the painting to life (public/home/img/: fusion.webp, maps.webp).

  uv run --no-sync python site/tools/assets/painting.py     (from EnvS/; needs site/.film/art/, site/.film/depth/)

fusion.webp: the painting again, three times side by side, its waves, rays and houses become other works each time
(La citta che sale, Russolo's Lampi, Sant'Elia's station, Boccioni's La strada entra nella casa): each work laid on its region by a homography, then bent onto the painting's own forms by
optical flow, in the painting's colours. The page passes from one to the other bending both (a cross-warp).
maps.webp, three tiles: 1. where the worlds are (red nuclear, green quantum, blue finance); 2. the painting's lines of
force (its structure tensor's axis; red, green) and where it is fused (blue); 3. the flow from one to the other (red,
green) and the depth (blue: Depth Anything V2 small, the faces and the street corrected by hand).
Coordinates: fractions of the painting, y down.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

SITE = Path(__file__).resolve().parents[2]; ART = SITE / ".film/art"; OUT = SITE / "public/home/img"; N, M = 1024, 512
yy, xx = np.mgrid[0:1:N * 1j, 0:1:N * 1j].astype("f4")
load = lambda p: np.asarray(Image.open(p).convert("RGB"), "f4") / 255
lab = lambda a: cv2.cvtColor(a.clip(0, 1).astype("f4"), cv2.COLOR_RGB2LAB); rgb = lambda a: cv2.cvtColor(a.astype("f4"), cv2.COLOR_LAB2RGB).clip(0, 1)
blob = lambda x, y, rx, ry, p=2: np.exp(-(((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2) ** (p / 2))
def poly(pts, soft): m = np.zeros((N, N), "f4"); cv2.fillPoly(m, [np.int32(np.array(pts) * N)], 1.); return blur(m, soft * N)

A = cv2.resize(load(OUT / "boccioni.webp"), (N, N)); LA = lab(A)

def laid(src, quad, dst):
    """src's quad (fractions) on the painting's dst."""
    h, w = src.shape[:2]; H = cv2.getPerspectiveTransform(np.float32(np.array(quad) * [w, h]), np.float32(np.array(dst) * N))
    k = max(1., (np.ptp(np.array(quad)[:, 0]) * w) / (np.ptp(np.array(dst)[:, 0]) * N)); src = cv2.GaussianBlur(src, (0, 0), .45 * k) if k > 1.2 else src
    return cv2.warpPerspective(src, H, (N, N), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

def bent(b, reach):
    """The flow f with b(q + f) on the painting's forms at q: between the two pictures' modelling (local contrast evened)."""
    def form(a): g = cv2.resize(lab(a)[..., 0], (M, M), interpolation=cv2.INTER_AREA); g = blur(g, 3); d = g - blur(g, 28); return (127 + 60 * d / (np.sqrt(blur(d ** 2, 28)) + 2)).clip(0, 255).astype("u1")
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(2); dis.setVariationalRefinementAlpha(60.)
    f = dis.calc(form(A), form(b), None) / M; f = np.dstack([blur(f[..., i], 9) for i in (0, 1)]); r = np.hypot(f[..., 0], f[..., 1])[..., None]; return cv2.resize(f * reach / np.maximum(reach, r), (N, N))

def moved(b, f): return cv2.remap(b.astype("f4"), (xx + f[..., 0]) * (N - 1), (yy + f[..., 1]) * (N - 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

def tuned(b, keep, s=.07):
    """b in the painting's light and colours, taken region by region; keep: how much of b's own hue stays."""
    L = lab(b); out = np.empty_like(L)
    for i in range(3):
        mb, ma = blur(L[..., i], s * N), blur(LA[..., i], s * N); sb, sa = (np.sqrt(blur((x - m) ** 2, s * N)) + 1 for x, m in ((L[..., i], mb), (LA[..., i], ma)))
        t = (L[..., i] - mb) * np.clip(sa / sb, .5, 1.9) + ma; out[..., i] = t if i == 0 else t * (1 - keep) + (L[..., i] * 1.05) * keep
    return rgb(out)

BOT, TL = [(.20, .55), (1.02, .55), (1.02, 1.13), (.20, 1.13)], [(.0, -.04), (.62, -.04), (.62, .27), (.0, .27)]   # (the regions: the waves below, the rays above,
RT, LT = [(.885, -.03), (1.07, -.03), (1.03, .50), (.835, .40)], [(-.05, .22), (.175, .14), (.185, .62), (.06, .72)]    #  the houses at right and at left)
MASKS = lambda: [poly([(.20, .98), (.24, .84), (.38, .755), (.55, .77), (.68, .80), (.72, .66), (.80, .63), (.97, .74), (1.05, .9), (1.05, 1.05), (.2, 1.05)], .022),
                 poly([(-.05, -.05), (.60, -.05), (.50, .06), (.37, .10), (.30, .2), (.16, .24), (-.05, .12)], .025),
                 poly([(.90, -.05), (1.05, -.05), (1.05, .40), (.93, .36), (.86, .30)], .022), poly([(-.05, .22), (.14, .18), (.15, .40), (.13, .62), (-.05, .66)], .022)]

def fusion():
    """Three fusions, each work in another region each time (the page turns from one to the next): waves, rays, houses."""
    city, sky, street = load(ART / "citta.jpg"), load(ART / "lampi.jpg"), load(ART / "strada.jpg")
    st = np.asarray(Image.open(ART / "santelia.png").convert("RGBA"), "f4") / 255; st = st[..., :3] * st[..., 3:] + 1 - st[..., 3:]
    box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    tower = lambda q, d: (lambda b: rgb(np.dstack([LA[..., 0] * .18 + .82 * blur(LA[..., 0], 14) * (.12 + 1.28 * lab(b)[..., 0] / 100), *(blur(LA[..., i], 7) * 1.12 for i in (1, 2))])))(laid(st, q, d))
    VARIANTS = [  # per region (waves, rays, right houses, left houses): the picture laid there, how far it may bend, how much of its hue
        [(laid(city, box(.25, .0, 1.0, .80), BOT), .06, .42), (laid(sky, box(.30, .08, .82, .36), TL), .05, .25),
         (tower(box(.67, .10, .87, .42), RT), .03, 1), (tower(box(.13, .10, .33, .42), LT), .03, 1)],
        [(laid(street, box(.05, .50, .95, 1.0), BOT), .06, .42), (laid(city, box(.0, .0, .55, .30), TL), .05, .3),
         (laid(sky, box(.55, .05, .80, .60), RT), .04, .3), (laid(street, box(.0, .10, .25, .60), LT), .04, .4)],
        [(laid(sky, box(.10, .40, .90, .95), BOT), .06, .3), (laid(street, box(.20, .0, .90, .35), TL), .05, .35),
         (laid(city, box(.75, .0, 1.0, .60), RT), .04, .4), (tower(box(.13, .10, .33, .42), LT), .03, 1)],
    ]
    masks = [np.clip(m * 1.15 - .05, 0, 1) for m in MASKS()]; W = np.maximum.reduce(masks); out = []; G = None
    for v, works in enumerate(VARIANTS):
        B, g = A.copy(), np.zeros((N, N, 2), "f4")
        for (b, reach, keep), m in zip(works, masks):
            f = bent(b, reach); c = moved(b, f); c = tuned(c, keep) if keep < 1 else c
            B = B * (1 - m[..., None]) + c * m[..., None]; g += f * m[..., None]
        out.append(B); G = g if v == 0 else G   # (the page bends along the first one's flow only)
    return np.concatenate(out, 1), W, G

def depth():
    d = cv2.resize(np.load(SITE / ".film/depth/boccioni.npy"), (N, N)); d = .10 + .62 * d
    for x, y, rx, ry, h in ((.32, .50, .13, .15, .30), (.52, .52, .10, .13, .26), (.50, .37, .30, .13, .16), (.42, .86, .22, .13, .06), (.28, .70, .16, .08, -.10), (.68, .16, .10, .16, -.08)): d = d + h * blob(x, y, rx, ry, 4)
    return np.clip(blur(d, 5), 0, 1)

def force():
    """Axis of the strokes (least change), signed along a slow turn about the faces, fading where it would flip."""
    g = blur(LA[..., 0], 2.5); gy, gx = np.gradient(g); J = [blur(q, 11) for q in (gx * gx, gx * gy, gy * gy)]; th = .5 * np.arctan2(2 * J[1], J[0] - J[2]) + np.pi / 2
    coh = np.hypot(J[0] - J[2], 2 * J[1]) / (J[0] + J[2] + 1e-3); e = np.dstack([np.cos(th), np.sin(th)]); r = np.dstack([-(yy - .5), xx - .42]); r /= np.linalg.norm(r, axis=-1, keepdims=True) + .05
    v = e * (e * r).sum(-1, keepdims=True) * np.sqrt(coh)[..., None]; return np.dstack([blur(v[..., i], 6) for i in (0, 1)])

def zones():
    faces = 1 - np.clip(blob(.31, .505, .125, .15, 6) + blob(.53, .52, .105, .12, 6), 0, 1)
    nuc = poly([(.47, .36), (.62, .37), (.86, .44), (.82, .56), (.74, .60), (.60, .53), (.55, .44)], .035) + .55 * blob(.66, .47, .17, .10)
    qua = poly([(.60, .64), (.74, .62), (.98, .70), (1.0, 1.0), (.26, 1.0), (.30, .84), (.48, .78), (.62, .80)], .04)
    fin = np.clip(1.15 - xx / .24, 0, 1) * np.clip(yy * 5, 0, 1) + .7 * blob(.10, .50, .16, .34) + .5 * blob(.12, .86, .18, .16)
    return np.dstack([np.clip(q, 0, 1) * faces for q in (nuc, qua, fin)])

if __name__ == "__main__":
    B, W, G = fusion(); F, Z, d = force(), zones(), depth(); im = lambda a: Image.fromarray((a.clip(0, 1) * 255).round().astype("u1"))
    im(B).save(OUT / "fusion.webp", quality=78, method=6)   # (the three fusions side by side)
    tiles = [Z, np.dstack([F * .5 + .5, W]), np.dstack([G * 5 + .5, d])]; im(np.concatenate([cv2.resize(t.astype("f4"), (M, M), interpolation=cv2.INTER_AREA) for t in tiles], 1)).save(OUT / "maps.webp", quality=92, method=6, lossless=False, exact=True)
    for q in ("fusion", "maps"): print(q, (OUT / f"{q}.webp").stat().st_size // 1024, "kB")
    im(np.concatenate([A, B, np.repeat(d[..., None], 3, 2)], 1)).resize((3500, 700)).save(SITE / ".film/sheets/painting.jpg")
