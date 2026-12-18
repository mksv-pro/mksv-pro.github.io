"""The home page's engravings cut into planes (public/home/img/<name>-mid.webp, -near.webp, RGBA): the parts nearer than
two depths, the page moving each plane at its own pace over the whole engraving (a diorama).

  uv run --no-sync python site/tools/assets/engraving_layers.py     (from EnvS/; on the Mac: Depth Anything V2 small, Apache 2.0)
"""
from pathlib import Path
import numpy as np, torch
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as blur
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

IMG = Path(__file__).resolve().parents[2] / "public/home/img"; NAMES = ("tycho", "guericke", "piranesi")
NEAR = {"mid": .45, "near": .7}   # (depth thresholds, 0 far .. 1 near, after 1-99 % normalisation)
m = "depth-anything/Depth-Anything-V2-Small-hf"; P = AutoImageProcessor.from_pretrained(m); M = AutoModelForDepthEstimation.from_pretrained(m).eval()

for n in NAMES:
    im = Image.open(IMG / f"{n}.webp").convert("RGBA"); w, h = im.size; acc = 0
    for s in (392, 700):   # (two scales averaged: the large one for the hatching's edges, the small one for the masses)
        x = P(images=im.convert("RGB"), return_tensors="pt", size={"height": s // 14 * 14, "width": s // 14 * 14})
        with torch.no_grad(): d = M(**x).predicted_depth[None]
        d = torch.nn.functional.interpolate(d, (h, w), mode="bicubic")[0, 0].numpy(); acc = acc + d / 2
    d = np.clip((acc - np.percentile(acc, 1)) / (np.percentile(acc, 99) - np.percentile(acc, 1)), 0, 1); d = blur(d, 1.5)
    a = np.asarray(im, "f4")
    for k, t in NEAR.items():
        mask = np.clip((d - t) / .06 + .5, 0, 1) * a[..., 3] / 255
        out = a.copy(); out[..., 3] = mask * 255
        Image.fromarray(out.round().astype("u1"), "RGBA").save(IMG / f"{n}-{k}.webp", quality=82, method=6)
        print(n, k, f"{mask.mean():.2f} of the plate", (IMG / f"{n}-{k}.webp").stat().st_size // 1024, "kB")
