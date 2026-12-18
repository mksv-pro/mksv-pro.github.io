"""The front page's pictures and font (public/home/img/, public/assets/fonts/Inter-front.woff2).

  uv run --no-sync python site/tools/assets/front_images.py      (from EnvS/)

Artworks (site/.film/art/, from Wikimedia Commons; sources in public/home/art-credits.txt): the painting cropped to
its canvas; the engravings reduced to their ink (ivory, the paper gone to transparent).
Plates, computed: the trajectories of charged particles past a nucleus, the wave scattered by it, a volatility surface.
Previews of the other pages: screenshots of tools/build/smoke.py, in the page's three inks.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from scipy.ndimage import gaussian_filter, zoom
from scipy.special import eval_legendre, spherical_jn, spherical_yn

SITE = Path(__file__).resolve().parents[2]; ART = SITE / ".film/art"; OUT = SITE / "public/home/img"
FONT = Path("/usr/share/fonts/Adwaita/AdwaitaSans-Regular.ttf")
IVORY = (229, 215, 200)

def ink(a, name, q=62):
    """An alpha in [0, 1], saved as ivory ink."""
    a = (np.clip(a, 0, 1) * 255).astype("u1"); rgb = np.empty((*a.shape, 3), "u1"); rgb[:] = IVORY
    Image.fromarray(np.dstack([rgb, a])).save(OUT / f"{name}.webp", quality=30, alpha_quality=q, method=6); print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "kB")

def engraving(src, name, box, width, gain=2.6):
    """Ink = how much darker than the paper round it (the paper's own tone removed)."""
    im = Image.open(ART / src).convert("L"); w, h = im.size; im = im.crop([int(round(f * s)) for f, s in zip(box, (w, h, w, h))])
    im = im.resize((width, round(width * im.height / im.width)), Image.Resampling.LANCZOS); v = np.asarray(im, float) / 255
    paper = gaussian_filter(np.maximum(v, gaussian_filter(v, 12)), 18); ink(np.clip((paper - v) / paper * gain - .12, 0, 1) ** .9, name)

def painting():
    im = Image.open(ART / "boccioni.jpg").convert("RGB"); w, h = im.size
    im.crop((int(.012 * w), int(.012 * h), int(.988 * w), int(.982 * h))).resize((1024, 1024), Image.Resampling.LANCZOS).save(OUT / "boccioni.webp", quality=84, method=6)
    print("boccioni", (OUT / "boccioni.webp").stat().st_size // 1024, "kB")

def lines(size, draw, s=3):
    im = Image.new("L", (size[0] * s, size[1] * s)); draw(ImageDraw.Draw(im), s); return np.asarray(im.resize(size, Image.Resampling.LANCZOS), float) / 255

def trajectories(W=1500, H=1100):
    """Charged particles past a nucleus (Coulomb repulsion outside, a Woods-Saxon well inside), impact parameters evenly
    spread; lengths in nuclear radii, the beam's energy 0.9 of the barrier's top."""
    def go(d, s):
        sc = 95; cx, cy = .60 * W, .47 * H; R = 1.0; a = .12; V0 = 2.2; Z = 1.15; E = 1.05
        def force(p):
            r = np.hypot(*p) + 1e-9; c = Z / r ** 2 if r > 1.2 * R else Z * r / (1.2 * R) ** 3; e = np.exp((r - R) / a); ws = -V0 * e / a / (1 + e) ** 2 if r < 3 else 0
            return p / r * (c + ws)
        for b in np.linspace(-5.2, 5.2, 75):
            p = np.array([-11., b]); v = np.array([np.sqrt(2 * (E - Z / np.hypot(*p))), 0]); pts = [p.copy()]; dt = .02
            f = force(p)
            for _ in range(1500):
                v = v + f * dt / 2; p = p + v * dt; f = force(p); v = v + f * dt / 2; pts.append(p.copy())
                if abs(p[0]) > 12 or abs(p[1]) > 9: break
            q = [((cx + x * sc) * s, (cy + y * sc) * s) for x, y in pts]; d.line(q, fill=200 if abs(b) < 1.6 else 120, width=s if abs(b) < 1.6 else max(1, s - 1))
            for k in range(60, len(q) - 1, 130): x, y = q[k]; d.ellipse((x - s, y - s, x + s, y + s), fill=255)
        for r in (1, 1.2, 2.4, 4.8): # the radii
            d.ellipse([(cx - r * sc) * s, (cy - r * sc) * s, (cx + r * sc) * s, (cy + r * sc) * s], outline=90 if r > 1.2 else 220, width=max(1, s // 2) if r > 1.2 else s)
        for k in range(72): # graduations
            t = 2 * np.pi * k / 72; r0, r1 = 4.8, 4.8 + (.22 if k % 6 else .42); d.line([((cx + np.cos(t) * r * sc) * s, (cy + np.sin(t) * r * sc) * s) for r in (r0, r1)], fill=150, width=s)
    ink(lines((W, H), go), "trajectories")

def wave(W=1200, H=1200, ka=9.0):
    """A plane wave scattered by a hard sphere (partial waves, l up to 24), |psi|^2 engraved: lines as wide as it is strong."""
    y, x = np.mgrid[0:H // 2, 0:W // 2] * 2.0; X = (x / W - .42) * 7; Y = (y / H - .5) * 7; r = np.hypot(X, Y) + 1e-9; c = X / r; psi = np.zeros_like(r, complex); kr = ka * np.maximum(r, 1)
    for l in range(25):
        A = spherical_jn(l, ka) / (spherical_jn(l, ka) + 1j * spherical_yn(l, ka)); psi += (2 * l + 1) * 1j ** l * (spherical_jn(l, kr) - A * (spherical_jn(l, kr) + 1j * spherical_yn(l, kr))) * eval_legendre(l, c)
    I = np.where(r < 1, 0, abs(psi) ** 2); I = zoom(np.clip(I / 3.2, 0, 1) ** .8, 2, order=1)
    yy, xx = np.mgrid[0:H, 0:W]; ph = (yy + 5 * np.sin(xx / 90)) / 7.0 % 1; tri = abs(ph - .5) * 2; a = np.clip((I * .92 + .04 - tri) * 4 + .5, 0, 1)
    rr = np.hypot((xx / W - .42) * 7, (yy / H - .5) * 7); a = np.where(rr < 1, 0, a) + np.exp(-((rr - 1) * 60) ** 2); fade = np.clip((1 - np.hypot(xx / W - .5, yy / H - .5) / .5) * 3.2, 0, 1); ink(a * fade, "wave")

def volatility(W=1400, H=900):
    """An implied volatility surface (SVI slices, log-moneyness by maturity), hidden lines removed; under it, paths of the price
    that go with it (Heston)."""
    rng = np.random.default_rng(5)
    def go(d, s):
        k = np.linspace(-1, 1, 64); T = np.linspace(.08, 2, 40); K, TT = np.meshgrid(k, T)
        w = .035 * TT + .09 * TT ** .45 * (.5 * (-.55 * (K - .05) + np.sqrt((K - .05) ** 2 + .05))); sig = np.sqrt(w / TT)
        z = (sig - sig.min()) / np.ptp(sig)
        def P(i, j): u, v = k[j], (T[i] - T[0]) / np.ptp(T); return ((.5 * W + (u * .36 + (v - .5) * .30) * W) * s, (.60 * H + (u * .07 - (v - .5) * .36) * H - z[i, j] * .42 * H) * s)
        for i in range(len(T) - 2, -1, -1):
            for j in range(len(k) - 1): d.polygon([P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], fill=int(10 + 60 * z[i, j]), outline=int(120 + 130 * z[i, j]), width=max(1, s // 2))
        n, dt = 260, 1 / 260
        for _ in range(34):
            x, v, pts = 0., .05, []
            for t in range(n):
                a, b = rng.standard_normal(2); b = -.6 * a + .8 * b; x += -v / 2 * dt + np.sqrt(v * dt) * a; v = abs(v + 3 * (.05 - v) * dt + .6 * np.sqrt(v * dt) * b); pts.append(((.06 + .9 * t / n) * W * s, (.84 - .34 * x) * H * s))
            d.line(pts, fill=100, width=max(1, s // 2))
    ink(lines((W, H), go) * 1.7, "volatility")

INKS = np.array([(24, 11, 16), (91, 16, 34), (165, 30, 54), (217, 67, 54), (229, 215, 200)], float); AT = [0, .22, .48, .68, 1]
SHOTS = {"about": (".smoke/about.png", (0, 0, 1, 1), 1), "castle": ("public/assets/img/og.png", (.40, .04, .98, .82), .8), "shinbun": (".smoke/zzshin.png", (.25, 0, 1, 1), .9), "metro": ("public/metro/station-1920.webp", (.10, 0, .90, .95), .7),
         "planet": (".smoke/planet-2d-far.png", (.14, .12, .86, .90), 1.1), "games": (".smoke/bal_castle.png", (.08, .16, .97, .84), .8)}
def preview(name, src, box, gamma):
    im = Image.open(SITE / src).convert("RGB"); w, h = im.size; im = ImageOps.fit(im.crop([int(f * s) for f, s in zip(box, (w, h, w, h))]), (960, 720), Image.Resampling.LANCZOS)
    g = np.asarray(ImageOps.autocontrast(Image.fromarray(np.asarray(im).max(2)), cutoff=1), float) / 255; g = g ** gamma; yy, xx = np.mgrid[0:720, 0:960]
    g = np.clip(g + .10 * (np.sin((xx + yy) * .9) * np.sin((xx - yy) * .9)), 0, 1) # (a fine screen)
    Image.fromarray(np.dstack([np.interp(g, AT, INKS[:, c]) for c in range(3)]).astype("u1")).save(OUT / f"{name}.webp", quality=68, method=6)

def noise():
    """The film's grain (RGBA, soft, black and white), and the page's noise (two tileable fields of 5 octaves)."""
    rng = np.random.default_rng(4); g = rng.standard_normal((256, 256)); g = g + .5 * (np.roll(g, 1, 0) + np.roll(g, 1, 1)); g /= g.std()
    Image.fromarray(np.dstack([*[np.where(g > 0, 236, 0)] * 3, np.clip(abs(g) * 34, 0, 110)]).astype("u1")).save(OUT / "grain.webp", quality=50, alpha_quality=60)
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(256), np.fft.fftfreq(256))); ch = []
    for p in (1.7, 1.2):
        z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((256, 256))) / np.maximum(f, 1 / 110) ** p).real; ch.append(z.argsort(None).argsort().reshape(256, 256) / 65535) # (equalised)
    ch.append(rng.random((256, 256))); Image.fromarray((np.dstack(ch) * 255).astype("u1")).save(OUT / "noise.png", optimize=True)

def font():
    tmp = Path("/tmp/inter-front.ttf")
    subprocess.run([sys.executable, "-m", "fontTools.varLib.instancer", FONT, "opsz=32", "wght=400:700", "-o", tmp], check=True)
    subprocess.run([sys.executable, "-m", "fontTools.subset", tmp, "--unicodes=U+20-7E,U+A0-FF,U+2013,U+2014,U+2018-201D,U+2022,U+2026,U+2190-2193", "--layout-features=kern,liga,calt,ccmp,locl,mark", "--flavor=woff2", f"--output-file={SITE / 'public/assets/fonts/Inter-front.woff2'}"], check=True); tmp.unlink()

if __name__ == "__main__":
    only = sys.argv[1:]
    for f in (painting, trajectories, wave, volatility, noise, font):
        if not only or f.__name__ in only: f()
    if not only or "engravings" in only:
        engraving("piranesi.jpg", "piranesi", (.06, .05, .95, .95), 1300); engraving("guericke.jpg", "guericke", (.02, .03, .97, .95), 1500); engraving("tycho.jpg", "tycho", (.17, .17, .89, .81), 900, 1.7)
    if not only or "previews" in only:
        for n, a in SHOTS.items(): preview(n, *a)
