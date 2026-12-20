"""The home's blackletter: UnifrakturMaguntia (j. 'mach' wust, 2017-03-19, OFL) with the letters one stumbles on made plain:
its own modern A, k and x, and the W of Grenze Gotisch (Omnibus-Type, OFL), for it has none. Renamed, as the licence asks.
Writes public/assets/fonts/Front-Fraktur.woff2.

  uv run --no-sync --with brotli python site/tools/assets/front_fraktur.py     (from EnvS/)
"""
import io
import urllib.request
import zipfile
from pathlib import Path

from fontTools import subset
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SITE = Path(__file__).resolve().parents[2]; CACHE = SITE / ".cache/fonts"; OUT = SITE / "public/assets/fonts/Front-Fraktur.woff2"
MAGUNTIA = "https://sourceforge.net/projects/unifraktur/files/fonts/UnifrakturMaguntia.2017-03-19.zip/download"
GRENZE = "https://raw.githubusercontent.com/google/fonts/main/ofl/grenzegotisch/GrenzeGotisch%5Bwght%5D.ttf"
PLAIN = {"A": "A.modern2", "k": "k.modern", "x": "x.modern"}


def get(url, name):
    p = CACHE / name
    if not p.exists(): CACHE.mkdir(parents=True, exist_ok=True); p.write_bytes(urllib.request.urlopen(url).read())
    return p.read_bytes()


if __name__ == "__main__":
    z = zipfile.ZipFile(io.BytesIO(get(MAGUNTIA, "maguntia.zip"))); f = TTFont(io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith("/UnifrakturMaguntia.ttf")))))
    g = instantiateVariableFont(TTFont(io.BytesIO(get(GRENZE, "grenze.ttf"))), {"wght": 560}); gs = g.getGlyphSet(); w = g.getBestCmap()[ord("W")]
    k = 1.06 * f["head"].unitsPerEm / g["head"].unitsPerEm; pen = TTGlyphPen(None); gs[w].draw(TransformPen(pen, (k, 0, 0, k, 0, 0))); f["glyf"]["W"] = pen.glyph(); f["hmtx"]["W"] = (round(gs[w].width * k), round(g["hmtx"][w][1] * k))
    for t in f["cmap"].tables:
        for c, n in PLAIN.items():
            if ord(c) in t.cmap: t.cmap[ord(c)] = n
    for r in f["name"].names:
        if r.nameID in (1, 3, 4, 6, 16): r.string = "FrontFraktur" if r.nameID == 6 else "Front Fraktur"
    o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["kern"]; o.hinting = False; o.name_IDs = ["*"]; s = subset.Subsetter(o); s.populate(unicodes=[*range(32, 127), 0xA0, 0xB7, 0xE9, 0xE8, 0x2019]); s.subset(f)
    f.flavor = "woff2"; f.save(OUT); print(OUT.stat().st_size // 1024, "kB")
