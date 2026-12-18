"""The home page's film (public/home/film.mp4, film.webm): people at work in laboratories, then the works and the
machines under a computed price, then the explosion, held while the page cuts to itself (home/front.js). Graded as
print film: colour kept but drawn down, blacks to the page's obsidian, highlights to its ivory, halation, grain; the
explosion in the red. A composed sound. The first cut (black and cream, a condensate after the explosion):
site/.film/versions/v1.

  uv run --no-sync python site/tools/assets/film.py [sheet]     (from EnvS/; needs the films in site/.film/footage/)

Sources and licences of the shots: public/home/film-credits.txt. `sheet`: only a contact sheet of the edit.
"""
import math
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

SITE = Path(__file__).resolve().parents[2]; FOOT = SITE / ".film/footage"; OUT = SITE / ".film"; HOME = SITE / "public/home"
W, H, FPS, SR = 1280, 720, 30, 48000
D = "cuda" if torch.cuda.is_available() else "cpu"; torch.manual_seed(7); rng = np.random.default_rng(7)
BLACK, CREAM, RED = ([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)] for c in ("180b10", "e5d7c8", "c4273a"))

S, B, G, P, A, N = "SteelASy1936.mp4", "BoulderD1931_2.mp4", "GoldenGa1936.mp4", "pm1-edits.ia.mp4", "AtomicPo1958.mp4", "255-s-4655.mp4"
E1, E3 = "../doc/eng1.mp4", "../doc/eng3.mp4"
PIC = (240, 1440, 0, 1080)  # (the picture within the National Archives' frame: x, width, y, height)
# film, in (s), length (frames), speed, zoom from → to, vertical place of the crop (0 top, 1 bottom), inner box
SHOTS = [
    (E1, 44.2, 46, 1.0, 1.03, 1.09, .55, None),   # a radio telescope at dusk
    (E1, 82.2, 30, 1.0, 1.10, 1.16, .30, None),   # a face lit by the instrument
    (E1, 112.6, 24, 1.0, 1.04, 1.10, .50, None),  # the blackboard
    (E1, 94.2, 20, 1.0, 1.06, 1.12, .40, None),   # at the apparatus
    (E1, 127.0, 20, 1.0, 1.12, 1.20, .35, None),  # soldering
    (E1, 135.0, 18, 1.0, 1.08, 1.16, .45, None),  # the equations
    (E1, 108.3, 15, 1.0, 1.08, 1.14, .50, None),  # the tubes alight
    (E1, 141.6, 14, 1.0, 1.10, 1.16, .45, None),  # hands on the instrument
    (E1, 146.4, 14, 1.0, 1.06, 1.12, .35, None),  # at the console
    (E3, 369.5, 22, 1.0, 1.04, 1.10, .55, None),  # the drafting room against the light
    (S, 356.0, 30, 1.0, 1.06, 1.12, .40, None),   # steel poured
    (S, 748.0, 22, 1.0, 1.12, 1.05, .45, None),   # the ladle overflows
    (B, 90.4, 18, 1.0, 1.05, 1.10, .50, None),    # the canyon blasted
    (S, 49.0, 15, 1.0, 1.06, 1.10, .45, None),    # the man on the beam
    (A, 83.0, 13, 1.0, 1.06, 1.12, .30, None),    # the pylon
    (P, 636.1, 13, 1.0, 1.14, 1.22, .50, None),   # the reactor's core
    (P, 980.2, 12, 1.0, 1.14, 1.18, .50, None),   # the control room
    (P, 1036.0, 10, 1.0, 1.14, 1.20, .50, None),  # the gauges
    (N, 261.0, 16, 1.0, 1.04, 1.08, .80, PIC),    # Saturn V: the engines
    (N, 267.2, 22, 1.0, 1.08, 1.14, .55, PIC),    # and it leaves
]
FIRE = 10                                         # (the first shot of the works: the price, the louder sound)                                # (shots of the first part, of the second)
BOOM = ("gov.doe.0800013.mpeg", 334.4, 205, 2.8, 1.10, 1.03, .42, None)   # Castle Bravo, held
# From the explosion to the page: (s) after it, the cuts the page makes between the fire and the painting, closer
# and closer, the last one opening on the page (drawn there: home/front.js, CUTS; here their blows); the length left
CUTS, AFTER = (3.0, 3.75, 4.4, 4.95, 5.4, 5.8, 6.1, 6.35, 6.6), 291

def read(shot):
    f, t, n, speed, *_, box = shot
    crop = f"crop={box[1]}:{box[3]}:{box[0]}:{box[2]}," if box else ""
    inter = "bwdif=0," if f.endswith("mpeg") else ""
    cmd = ["ffmpeg", "-v", "fatal", "-ss", str(t), "-i", str(FOOT / f), "-an", "-vf",
           f"{inter}{crop}setpts=(PTS-STARTPTS)/{speed},fps={FPS},scale=1280:960:flags=lanczos,format=rgb24", "-frames:v", str(n), "-f", "rawvideo", "-"]
    a = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.uint8).reshape(-1, 960, 1280, 3)
    assert len(a) == n, (f, t, len(a))
    return torch.tensor(a.copy())

def framed(x, shot):
    """Crop to 16:9 with the slow push, then the levels of the shot set once for all its frames."""
    *_, z0, z1, place, _ = shot; n = len(x); out = []
    for i, fr in enumerate(x):
        fr = fr.to(D).float().permute(2, 0, 1) / 255; z = z0 + (z1 - z0) * i / max(1, n - 1); w = 1280 / z; h = 720 / z; cx = 640; cy = h / 2 + (960 - h) * place
        g = torch.stack(torch.meshgrid(torch.linspace(cy - h / 2, cy + h / 2, H, device=D) / 480 - 1, torch.linspace(cx - w / 2, cx + w / 2, W, device=D) / 640 - 1, indexing="ij")[::-1], -1)
        out.append(F.grid_sample(fr[None], g[None], mode="bicubic", align_corners=False)[0].permute(1, 2, 0).cpu())       # (kept off the card)
    x = torch.stack(out); y = x[:, ::7, ::7].mean(-1).flatten(); lo, hi = torch.quantile(y, .03), torch.quantile(y, .992)
    x = ((x - lo) / (hi - lo)).clamp(0, 1); m = float(x.mean())
    return x.pow_(max(.8, min(2.6, math.log(.30) / math.log(m))))       # (every shot to the same weight: dark, and no flicker from cut to cut)

def blur(x, s):
    r = int(3 * s); k = torch.exp(-torch.arange(-r, r + 1, device=D).float() ** 2 / (2 * s * s)); k /= k.sum()
    return F.conv2d(F.conv2d(F.pad(x[None, None], (r, r, r, r), mode="reflect"), k[None, None, None]), k[None, None, :, None])[0, 0]

yy, xx = torch.meshgrid(torch.linspace(-1, 1, H, device=D), torch.linspace(-1, 1, W, device=D), indexing="ij")
VIGN = 1 - .42 * (xx ** 2 * .8 + yy ** 2 * .6)

def grade(v, red=False, grain=.035, weave=1.0):
    """As print film: the colour drawn down (more in the shadows), blacks to obsidian and highlights to ivory, a red
    halation round the lights, vignette, the gate's weave, a little grain (the page lays the rest over the film,
    home/img/grain.webp: in the file it would be most of its weight). v: (H, W, 3), or (H, W) for grey."""
    if v.dim() == 2: v = v[..., None].expand(H, W, 3)
    y = v @ torch.tensor([.3, .59, .11], device=D); k, c, r = (torch.tensor(q, device=D) for q in (BLACK, CREAM, RED))
    if weave: v, y = (torch.roll(q, (round(rng.normal(0, 1.1)), round(rng.normal(0, .7))), (0, 1)) for q in (v, y))
    g = F.interpolate(torch.randn(1, 1, H * 10 // 18, W * 10 // 18, device=D), (H, W), mode="bicubic")[0, 0]
    y2 = ((y + .22 * blur(y ** 3, 14)).clamp(0, 1) * VIGN * (1 + .03 * rng.normal()) + grain * g * (.25 + 1.5 * (y * (1 - y)).clamp(0))).clamp(0, 1)
    if red: q = y2[..., None]; return torch.where(q < .62, k + (r - k) * (q / .62), r + (c - r) * ((q - .62) / .38) ** 1.6)
    sat = (.30 + .32 * y)[..., None]; v = y2[..., None] + sat * (v - y[..., None]) * VIGN[..., None]; glow = blur(y ** 4, 22)[..., None] * torch.tensor([.20, .05, .03], device=D)
    v = (v + glow).clamp(0, 1); v = v * v * (3 - 2 * v) * .35 + v * .65                                     # (the print's toe and shoulder)
    return k + (c - k) * v

def price(n):
    """A price simulated (geometric Brownian motion with rising volatility) over the works; it ends in a fall."""
    m = n * 8; s = np.linspace(.004, .016, m); x = np.cumsum(.0022 + s * rng.standard_normal(m)); k = int(m * .86)
    x[k:] -= np.linspace(0, 1, m - k) ** 1.5 * 1.6 * np.ptp(x)
    return (x - x.min()) / np.ptp(x)

def price_layer(x, i, n):
    """The line so far, the window full from the start: it is drawn over the cuts and ignores them."""
    from PIL import Image, ImageDraw, ImageFont
    k = int((i + 1) / n * len(x)); im = Image.new("L", (W * 2, H * 2)); d = ImageDraw.Draw(im)
    pts = [(2 * W * (.05 + .80 * j / len(x)), 2 * H * (.86 - .62 * x[j])) for j in range(0, k)]
    d.line(pts, fill=255, width=9, joint="curve"); X, Y = pts[-1]; d.line([(0, Y), (2 * W, Y)], fill=80, width=2); d.ellipse((X - 15, Y - 15, X + 15, Y + 15), fill=255)
    d.text((X + 26, Y - 96), f"{100 * math.exp(1.1 * x[k - 1]):.2f}", font=ImageFont.truetype(str(OUT / "Inter.ttf") if (OUT / "Inter.ttf").exists() else FONT, 72), fill=255)
    return torch.tensor(np.asarray(im.resize((W, H), Image.Resampling.LANCZOS)), device=D).float() / 255
FONT = next(str(f) for f in (OUT / "AdwaitaSans-Regular.ttf", Path("/usr/share/fonts/Adwaita/AdwaitaSans-Regular.ttf")) if f.exists())   # (a copy in .film/ for the Mac)

def condensate(n, tail=0, N=768, L=32.0, mu=14.0, Om=.9, gam=.06, dt=.0025, t0=.8, t1=12.0):
    """Damped Gross-Pitaevskii in the rotating frame (hbar = m = 1): from random phases (a quench),
    the vortices settle in their lattice. |psi|^2 / mu, seen
    from the laboratory (so it turns), the view falling into it until the fluid fills the window."""
    x = (torch.arange(N, device=D) - N / 2) * L / N; k = 2 * math.pi * torch.fft.fftfreq(N, L / N, device=D).float()
    X, Y, KX, KY = x[None, :], x[:, None], k[None, :], k[:, None]; f = 1 / (1j - gam)
    V = .5 * (X ** 2 * 1.03 + Y ** 2 * .97); Ve = V - .5 * Om ** 2 * (X ** 2 + Y ** 2)
    psi = torch.fft.ifft2(torch.fft.fft2(torch.randn(N, N, device=D) + 1j * torch.randn(N, N, device=D)) * torch.exp(-(KX ** 2 + KY ** 2) * .45 ** 2 / 2))
    psi = (psi / psi.abs().mean() * torch.sqrt((mu - Ve).clamp(0))).to(torch.complex64)
    Ex = torch.exp(f * dt / 4 * (KX + Om * Y) ** 2); Ey = torch.exp(f * dt / 2 * (KY - Om * X) ** 2); fft, ifft = torch.fft.fft, torch.fft.ifft
    step = 0; out = []
    for i in range(n + tail):
        t = t0 + (t1 - t0) * i / (n - 1)
        while step * dt < t:
            psi = psi * torch.exp(f * dt / 2 * (Ve + psi.abs() ** 2 - mu)); psi = ifft(fft(psi, dim=1) * Ex, dim=1)
            psi = ifft(fft(psi, dim=0) * Ey, dim=0); psi = ifft(fft(psi, dim=1) * Ex, dim=1); psi = psi * torch.exp(f * dt / 2 * (Ve + psi.abs() ** 2 - mu)); step += 1
        s = min(1, i / (n - 1)); e = s * s * (3 - 2 * s); half = (13.2 * (1 - e) + 4.2 * e) * .9985 ** max(0, i - n); a = .16 * t     # (half the window's height, in the trap's units)
        u, v = xx * half * W / H, yy * half; gx = (u * math.cos(a) - v * math.sin(a)) / (L / 2); gy = (u * math.sin(a) + v * math.cos(a)) / (L / 2)
        out.append(F.grid_sample((psi.abs() ** 2 / mu)[None, None].float(), torch.stack((gx, gy), -1)[None], mode="bicubic", align_corners=False)[0, 0].clamp(0, 1.1) / 1.1)
    return out

def frames():
    works = SHOTS[FIRE:]; n_works = sum(s[2] for s in works); x = price(n_works); done = 0
    for j, s in enumerate(SHOTS):
        for v in (condensate(s[2]) if s[0] == "condensate" else framed(read(s), s)):
            v = v.to(D)
            if j >= FIRE:
                p = price_layer(x, done, n_works)[..., None]; done += 1; v = (v * .82) * (1 - .7 * blur(p[..., 0], 5).clamp(0, 1)[..., None]) + p
            yield grade(v.clamp(0, 1))
    b = framed(read(BOOM), BOOM); last = None
    for i, v in enumerate(b):
        v = v.to(D).mean(-1); e = i / (len(b) - 1); last = v ** (.75 + .55 * e); yield grade(last, red=True)
    for i in range(AFTER - len(b)): yield grade(last * max(0, 1 - i / 20), red=True, grain=0, weave=0)      # (the page has covered it)

def sound(path):
    """Rumble and metal under the fire, a blow at each cut, the price's ticks, all of it cut dead at the explosion:
    silence, until the cuts to the page: a blow each, higher and closer, over a breath that rises; the last, deep,
    opens two near tones that beat, and goes."""
    cuts = np.cumsum([0] + [s[2] for s in SHOTS]) / FPS; boom = cuts[-1]; T = boom + AFTER / FPS
    t = np.arange(int(T * SR)) / SR; a = np.zeros((len(t), 2)); n0 = int(boom * SR)
    def band(lo, hi, m): # filtered noise
        f = np.fft.rfft(rng.standard_normal((m, 2)), axis=0); w = np.fft.rfftfreq(m, 1 / SR)[:, None]; f *= np.exp(-(w / hi) ** 4) * (1 - np.exp(-(w / lo) ** 2)) / np.sqrt(np.maximum(w, 8)); y = np.fft.irfft(f, m, axis=0); return y / np.abs(y).max()
    u = t[:n0]; rise = (u / boom)[:, None]
    a[:n0] += band(18, 90, n0) * (.45 + .4 * rise) + band(150, 900, n0) * .16 * (.4 + rise) * (1 + .4 * np.sin(2 * np.pi * 7 * u))[:, None]
    for f0, g in ((36.7, .3), (55, .18), (73.6, .1)): a[:n0] += (g * np.sin(2 * np.pi * f0 * u + 2 * np.sin(2 * np.pi * .31 * u)))[:, None] * np.minimum(1, u / .5)[:, None]
    f1 = cuts[FIRE]; r = np.clip((u - f1) / (boom - f1), 0, 1); ph = 2 * np.pi * np.cumsum(90 * 2 ** (3.2 * r)) / SR
    a[:n0] += (.15 * r ** 2 * (np.sin(ph) + np.sin(1.012 * ph) + .5 * np.sin(1.5 * ph)))[:, None]          # the price's climb
    for c in cuts[:-1]:                                                                                  # struck iron: inharmonic partials
        k = int(c * SR); m = min(int(1.6 * SR), n0 - k); s = np.arange(m) / SR; big = .3 + .25 * c / f1 if c < f1 else .85   # (the people: soft, then the works: struck)
        hit = .8 * np.sin(2 * np.pi * (42 * s + 5 * (1 - np.exp(-s / .04)))) * np.exp(-s / .28)
        for p, d in ((173, .5), (311, .34), (467, .25), (733, .16), (1180, .08)): hit += .11 * np.sin(2 * np.pi * p * (1 + .01 * rng.normal()) * s) * np.exp(-s / d)
        a[k:k + m] += big * hit[:, None]
    for c in np.arange(f1, boom, .0625): k = int(c * SR); m = min(240, n0 - k); a[k:k + m] += .10 * rng.standard_normal((m, 2)) * np.exp(-np.arange(m) / 40)[:, None]
    a[:n0] = np.tanh(1.25 * a[:n0]); a[n0 - 96:n0] *= np.linspace(1, 0, 96)[:, None]
    q0, q1 = boom + CUTS[0], boom + CUTS[-1]; k0, k1 = int(q0 * SR), int(q1 * SR); b = np.zeros_like(a)
    u = np.linspace(0, 1, k1 - k0)[:, None]; b[k0:k1] += u ** 2 * (.5 * band(200, 2600, k1 - k0) + .5 * band(25, 120, k1 - k0))
    for j, c in enumerate(CUTS):
        k = int((boom + c) * SR); end = j == len(CUTS) - 1; s = np.arange(len(t) - k) / SR; f = 46 if end else 44 * 1.07 ** j
        hit = np.sin(2 * np.pi * (f * s + 6 * (1 - np.exp(-s / .035)))) * np.exp(-s / (1.1 if end else .22))
        for p, d in ((173, .5), (311, .34), (467, .25), (733, .16)): hit += .10 * np.sin(2 * np.pi * p * 1.04 ** j * s) * np.exp(-s / (d * (3 if end else 1)))
        b[k:] += (1.1 if end else .5 + .05 * j) * hit[:, None]
    s = t[k1:] - q1; env = np.minimum(1, s / .5) * np.clip((T - .05 - q1 - s) / 2.4, 0, 1) ** 1.3
    for ch, d in ((0, 0), (1, .9)): b[k1:, ch] += .2 * env * (np.sin(2 * np.pi * (110 + d) * s) + .6 * np.sin(2 * np.pi * (165 - d) * s) + .4 * np.sin(2 * np.pi * (220.6 - d) * s))
    a += np.tanh(1.1 * b)
    with wave.open(str(path), "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(a * .8, -1, 1) * 32767).astype("<i2").tobytes())

if __name__ == "__main__":
    raw = OUT / "film.mkv"; n = sum(s[2] for s in SHOTS) + AFTER; means = []
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "8", "-preset", "veryfast", "-pix_fmt", "yuv444p", str(raw)], stdin=subprocess.PIPE)
    for f in frames(): means.append(float(f.mean())); p.stdin.write((f.clamp(0, 1) * 255).byte().cpu().numpy().tobytes())
    p.stdin.close(); p.wait(); assert len(means) == n
    print(f"{n} frames, {n / FPS:.2f} s; mean light of each shot:", *(f"{np.mean(q):.2f}" for q in np.split(means, np.cumsum([s[2] for s in SHOTS] + [BOOM[2]]))))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-vf", "select='not(mod(n\\,11))',scale=320:-1,tile=7x8", "-frames:v", "1", "-fps_mode", "vfr", OUT / "sheets/film.jpg"], check=True)
    if "sheet" in sys.argv: sys.exit()
    snd = OUT / "film.wav"; sound(snd); col = ["-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-vf", "scale=out_color_matrix=bt709:out_range=tv"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-i", snd, *col, "-c:v", "libx264", "-preset", "veryslow", "-crf", "26", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart", "-map_metadata", "-1", HOME / "film.mp4"], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-i", snd, *col, "-c:v", "libsvtav1", "-preset", "4", "-crf", "34", "-svtav1-params", "film-grain=0", "-c:a", "libopus", "-b:a", "80k", "-map_metadata", "-1", HOME / "film.webm"], check=True)
    for q in ("mp4", "webm"): print(q, (HOME / f"film.{q}").stat().st_size // 1024, "kB")
