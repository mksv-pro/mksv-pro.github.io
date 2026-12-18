"""The films inside the painting (public/home/worlds.webm, .mp4): three grey tiles side by side, one per subject,
12 s, looped; the page gives them their shape and colours (home/front.js).

  uv run --no-sync python site/tools/assets/worlds.py [sheet]     (from EnvS/; needs the films in site/.film/sci/)

nuclear:  a fission (computed below); two neutron stars merging (simulation); alpha tracks in a cloud chamber (filmed)
quantum:  a wave packet's flow in phase space; vortex lines of an eigenfunction; a condensate's vortices (film.py)
finance:  a contagion between banks; a sheaf of prices (both computed). The painting shows none of
          the finance tile; the sections of the page show each tile as their illustration (home/front.css, .ill)
Sources and licences: public/home/film-credits.txt.
"""
import math
import subprocess
from pathlib import Path

import film
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

SITE = Path(__file__).resolve().parents[2]; SCI = SITE / ".film/sci"; OUT = SITE / ".film"; HOME = SITE / "public/home"
N, FPS, T = 512, 30, 12; n = FPS * T; D = film.D; rng = np.random.default_rng(3)

def clip(name, t, frames, crop, speed=1.0, rgb=True):
    """Frames of a film; crop: centre x, centre y, side (of the height)."""
    cx, cy, s = crop; vf = f"setpts=(PTS-STARTPTS)/{speed},fps={FPS},crop=ih*{s}:ih*{s}:iw*{cx}-ih*{s}/2:ih*{cy}-ih*{s}/2,scale={N}:{N}:flags=lanczos"
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", str(SCI / name), "-an", "-vf", vf, "-frames:v", str(frames), "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True, check=True)
    a = np.frombuffer(r.stdout, "u1").reshape(-1, N, N, 3).astype("f4") / 255
    return np.concatenate([a, np.repeat(a[-1:], max(0, frames - len(a)), 0)])

yy, xx = np.mgrid[-1:1:N * 1j, -1:1:N * 1j].astype("f4")
def disc(r0, r1, sx=1.0, sy=1.0, cx=0.0, cy=0.0): return 1 - np.clip((np.hypot((xx - cx) / sx, (yy - cy) / sy) - r0) / (r1 - r0), 0, 1)

def fission(frames, A=240, Z=94, dx=1.0):
    """Quantum hydrodynamics of nuclear matter: psi = sqrt(rho) e^{iS}, i hbar dpsi/dt = [-hbar^2/2m Lap + U(rho) + V_C] psi,
    U = Thomas-Fermi kinetic + Skyrme t0, t3 (E/A = -16 MeV at 0.16 fm^-3) and the protons' Coulomb field (Z/A of the
    density). From an elongated shape, with a stretching kick. fm, MeV, fm/c. Column density along y."""
    hb, h2m, e2 = 197.327, 20.736, 1.44; kf = (1.5 * math.pi ** 2) ** (2 / 3) * h2m; r0 = .16
    # E/A(rho) = 3/5 kf rho^{2/3} + a rho + b rho^2, minimum -16 at r0
    e0 = .6 * kf * r0 ** (2 / 3); M = np.array([[r0, r0 ** 2], [1, 2 * r0]]); a, b = np.linalg.solve(M, [-16 - e0, -.4 * kf * r0 ** (-1 / 3)])
    S = (64, 64, 160); g = [(torch.arange(s, device=D) - s / 2 + .5) * dx for s in S]; X, Y, Zz = torch.meshgrid(*g, indexing="ij")
    k = [2 * math.pi * torch.fft.fftfreq(s, dx, device=D) for s in S]; K2 = k[0][:, None, None] ** 2 + k[1][None, :, None] ** 2 + k[2][None, None, :] ** 2
    R = 1.2 * A ** (1 / 3); c = R * 1.9; w = R / math.sqrt(1.9)
    psi = torch.sqrt(r0 / (1 + torch.exp((torch.sqrt((X ** 2 + Y ** 2) / w ** 2 * (1 + 1.0 * torch.exp(-(Zz - .8) ** 2 / 18)) + Zz ** 2 / c ** 2) - 1) * 6))).to(torch.complex64)
    G = 4 * math.pi * e2 / K2.clamp(min=1e-9); Rc = 60.; G = G * (1 - torch.cos(K2.sqrt() * Rc)); G[0, 0, 0] = 2 * math.pi * e2 * Rc ** 2   # (cut at Rc: no images)
    def U(p):
        rho = p.abs() ** 2; V = torch.fft.ifftn(torch.fft.fftn(rho * Z / A) * G).real * Z / A
        return kf * (rho + 1e-12) ** (2 / 3) + 2 * a * rho + 3 * b * rho ** 2 + V
    def norm(p): return p * math.sqrt(A / (float((p.abs() ** 2).sum()) * dx ** 3))
    psi = norm(psi); dt = .25
    for _ in range(60): psi = norm(torch.fft.ifftn(torch.fft.fftn(psi * torch.exp(-U(psi) * dt / hb)) * torch.exp(-h2m * K2 * dt / hb)))   # (its surface settles)
    psi = psi * torch.exp(1j * .0062 * (Zz ** 2 - .5 * (X ** 2 + Y ** 2))); Ek = torch.exp(-1j * h2m * K2 * dt / hb); out = []
    per = 14
    for i in range(frames):
        for _ in range(per): v = torch.exp(-.5j * U(psi) * dt / hb); psi = torch.fft.ifftn(torch.fft.fftn(psi * v) * Ek); psi = psi * torch.exp(-.5j * U(psi) * dt / hb)
        rho = psi.abs() ** 2; col = .55 * rho.sum(1) / (r0 * 2 * w) + .6 * rho[:, 32] / r0   # (x, z)
        q = torch.stack(torch.meshgrid(torch.linspace(-1, 1, N, device=D), torch.linspace(-1, 1, N, device=D), indexing="ij")[::-1], -1); th = .5; u, v = q[..., 0], q[..., 1]; L = 33.
        z, x = (u * math.cos(th) + v * math.sin(th)) * L, (-u * math.sin(th) + v * math.cos(th)) * L
        out.append(F.grid_sample(col[None, None].float(), torch.stack((z / 80, x / 32), -1)[None], mode="bicubic", align_corners=False)[0, 0].clamp(0, 1.2).cpu().numpy() / 1.2)
    return np.array(out)

def merger(frames):
    a = clip("merger.webm", .6, frames, (.48, .5, .62), 1.15).max(-1); return a ** .9 * disc(.8, 1)

def tracks(frames):
    a = clip("cloud.webm", 51.2, frames, (.40, .50, .92), 1.35).mean(-1); bg = np.median(a[::5], 0); a = np.clip(a - bg - .015, 0, 1)
    a = np.array([gaussian_filter(f, 1.1) for f in a]); a = a / np.quantile(a, .997); return np.clip(a, 0, 1) ** .7 * disc(.75, 1)

def flow(frames):
    a = clip("flow.webm", 24.6, frames, (.50, .49, .82), 1.1); d = np.clip(a.max(-1) - a.min(-1), 0, 1); return np.clip(d * 1.25, 0, 1) ** .8 * disc(.78, .98, 1.0, .92, .06, .02)

def vortex(frames):
    import cv2
    out = []
    for f in clip("vortex4.ogv", 1.0, frames, (.5, .5, .97)):
        h = cv2.cvtColor(f, cv2.COLOR_RGB2HSV); s = h[..., 1]; w = .5 + .5 * np.cos(np.deg2rad(h[..., 0] - 20)); gold = np.exp(-((h[..., 0] - 42) / 14) ** 2) * np.exp(-((s - .95) / .15) ** 2) * (h[..., 2] > .3)
        out.append(s * (.10 + .42 * w * h[..., 2]) + .45 * gold * h[..., 2])
    return np.clip(np.array(out), 0, 1)

def condensate(frames):
    film.rng = np.random.default_rng(5); a = film.condensate(frames); out = []
    for v in a: v = F.interpolate(v[None, None, :, 280:1000], (N, N), mode="area")[0, 0].cpu().numpy(); out.append(v ** 1.2 * disc(.8, 1))
    return np.array(out)

def contagion(frames, m=230):
    """Banks and their loans: a default takes its lenders down when the loss passes their capital (Eisenberg-Noe's
    threshold, by rounds). Drawn: the links dim, each failure and the loss running along its links."""
    z = rng.normal(size=(m, 2)) * [.36, .34]; z[:24] *= .45; size = rng.pareto(1.5, m) + 1; size[:24] += 5; size /= size.max(); E = []
    for i in range(m):
        d = np.hypot(*(z - z[i]).T) / (.25 + size); d[i] = 9
        E += [(i, j, size[j] * rng.uniform(.4, 1)) for j in np.argsort(d)[:4]]                         # i lends to j
    cap = .62 * np.bincount([e[0] for e in E], [e[2] for e in E], m) * rng.uniform(.3, .9, m); loss = np.zeros(m); when = np.full(m, 1e9); when[int(np.argmax(size))] = 0
    for r in range(14):
        loss = np.zeros(m)
        for i, j, w in E: loss[i] += w * (when[j] <= r)
        new = (loss > cap) & (when > 1e8); when[new] = r + 1 + rng.uniform(-.45, .45, new.sum())
    last = when[when < 1e8].max(); out = []; p = (z * .80 + [0, 0]) * N + N; s = 2
    for k in range(frames):
        t = -1.6 + (last + 2.2) * k / frames; im = Image.new("L", (N * s, N * s)); d = ImageDraw.Draw(im); a = .10 * math.sin(k / 50)
        q = ((p - N) @ np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])) + N
        for i, j, w in E:
            u = t - when[j]; d.line([*q[i], *q[j]], fill=38 if u < 0 else 70, width=2)
            if 0 < u < 1.2: e = min(1, u); d.line([*(q[j] + (q[i] - q[j]) * max(0, e - .35)), *(q[j] + (q[i] - q[j]) * e)], fill=255, width=4)
        for i in range(m):
            u = t - when[i]; r = 3 + 16 * size[i] ** .6; c = 90 if u < 0 else int(120 + 135 * math.exp(-u * .8)); r *= 1 + (.9 * math.exp(-u * 3) if u > 0 else 0); d.ellipse([q[i][0] - r, q[i][1] - r, q[i][0] + r, q[i][1] + r], fill=c)
        v = np.asarray(im.resize((N, N), Image.Resampling.LANCZOS), "f4") / 255; out.append(np.clip(v + .6 * gaussian_filter(v, 5), 0, 1))
    return np.array(out)

def prices(frames, m=70, steps=320):
    """Heston's model: dS/S = sqrt(v) dW, dv = k(th - v) dt + xi sqrt(v) dB, correlation -0.7."""
    v = np.full(m, .04); x = np.zeros(m); X = [x]; dt = 1.5 / steps
    for _ in range(steps): a, b = rng.normal(size=(2, m)); b = -.7 * a + .714 * b; x = x - v / 2 * dt + np.sqrt(v * dt) * a; v = np.maximum(1e-4, v + 3 * (.06 - v) * dt + .7 * np.sqrt(v * dt) * b); X.append(x)
    X = np.array(X); out = []; s = 2
    for k in range(frames):
        e = int(8 + (steps - 8) * min(1, k / (frames * .85))); im = Image.new("L", (N * s, N * s)); d = ImageDraw.Draw(im); tx = np.linspace(.04, .97, steps + 1) * N * s
        for j in range(m): y = (.5 - X[:, j] * .78) * N * s; d.line(list(zip(tx[:e], y[:e])), fill=60 + 130 * (j % 6 == 0), width=2 + (j % 6 == 0)); d.ellipse([tx[e - 1] - 5, y[e - 1] - 5, tx[e - 1] + 5, y[e - 1] + 5], fill=255)
        w = np.asarray(im.resize((N, N), Image.Resampling.LANCZOS), "f4") / 255; out.append(np.clip(w + .5 * gaussian_filter(w, 4), 0, 1))
    return np.array(out)

def weave(parts, over=30):
    """Films one into the next, the last into the first: while they cross, each is drawn along the other's slopes."""
    out = np.zeros((n, N, N), "f4"); per = n // len(parts)
    for i, p in enumerate(parts):
        for k in range(per + over):
            f = p[k]; w = min(1, (k + .5) / over, (per + over - k - .5) / over); w = w * w * (3 - 2 * w); o = (i * per + k) % n
            if w < 1:
                other = parts[i - 1][per + k] if k < over else parts[(i + 1) % len(parts)][k - per]; b = gaussian_filter(other, 9); gy, gx = np.gradient(b); a = (1 - w) * 900
                f = map_coordinates(f, [np.clip((yy + 1) / 2 * (N - 1) - a * gy, 0, N - 1), np.clip((xx + 1) / 2 * (N - 1) - a * gx, 0, N - 1)], order=1)
            out[o] += w * f
    return np.clip(out, 0, 1)

if __name__ == "__main__":
    tiles = [[fission, merger, tracks], [flow, vortex, condensate], [contagion, prices]]; film.W, film.H = 1280, 720
    a = np.concatenate([weave([f(n // len(row) + 30) for f in row]) for row in tiles], 2); print(a.shape, "mean", a.mean((0, 1)).reshape(3, -1).mean(1))
    step = n // 12; sheet = np.concatenate([np.concatenate([a[r * step * 1 + 0][:, :]], 1) for r in range(12)], 0); Image.fromarray((np.concatenate([sheet[:6 * N], sheet[6 * N:]], 1) * 255).astype("u1")).resize((1536, 1536)).save(OUT / "sheets/worlds.jpg")
    raw = ["-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{3 * N}x{N}", "-r", str(FPS), "-i", "-", "-an", "-map_metadata", "-1", "-pix_fmt", "yuv420p", "-color_range", "tv"]; data = (a * 255).astype("u1").tobytes()
    for q in [["-c:v", "libsvtav1", "-preset", "4", "-crf", "42", "-g", "120"], ["-c:v", "libx264", "-preset", "veryslow", "-crf", "31", "-movflags", "+faststart"]]:
        o = HOME / ("worlds.webm" if "libsvtav1" in q else "worlds.mp4"); subprocess.run(["ffmpeg", "-v", "error", "-y", *raw, *q, str(o)], input=data, check=True, stderr=subprocess.DEVNULL); print(o.name, o.stat().st_size // 1024, "kB")
