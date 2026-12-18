"""The mark (public/home/logo.svg): a dial, the round left where Elugelab was (Ivy Mike, 1 November 1952: the film's
end and the cut into the page), graduated as an instrument, an index at the top, MS in blackletter (the type of the
name and of the section titles, UnifrakturMaguntia) as outlines
(an <img> cannot load the page's fonts). Dark inside, so that it reads on any tab.

  uv run --no-sync python site/tools/assets/logo.py      (from EnvS/; fontTools + brotli for the woff2)
"""
import math
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

SITE = Path(__file__).resolve().parents[2]; INK, CREAM, VERMILION = "#180b10", "#e5d7c8", "#d94336"
font = TTFont(SITE / "public/assets/fonts/UnifrakturMaguntia-Regular.woff2"); gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font["head"].unitsPerEm

def word(text, size, cx, baseline, track=0.):
    """text set at size (units of the viewBox), centred on cx: one path."""
    names = [cmap[ord(c)] for c in text]; adv = [gs[n].width * size / upm for n in names]; w = sum(adv) + track * (len(names) - 1)
    pen = SVGPathPen(gs); x = cx - w / 2
    for n, a in zip(names, adv):
        gs[n].draw(TransformPen(pen, (size / upm, 0, 0, -size / upm, x, baseline))); x += a + track
    return pen.getCommands()

ticks = []
for i in range(72):   # every 5 degrees; every 30 a longer one; none under the index
    if i == 0: continue
    a = math.radians(i * 5); r0 = 46.2; r1 = 41.6 if i % 6 == 0 else 43.9
    ticks.append(f"M{50 + r0 * math.sin(a):.2f} {50 - r0 * math.cos(a):.2f}L{50 + r1 * math.sin(a):.2f} {50 - r1 * math.cos(a):.2f}")
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48.6" fill="{INK}" stroke="{CREAM}" stroke-width="1.6"/><path d="{''.join(ticks)}" stroke="{CREAM}" stroke-width=".8" stroke-linecap="butt" opacity=".8"/><path d="M50 3.2L52.2 7.6H47.8Z" fill="{VERMILION}"/><path d="{word("MS", 38, 50, 61.5, -.3)}" fill="{CREAM}"/></svg>'''
(SITE / "public/home/logo.svg").write_text(svg); print("logo.svg", len(svg), "bytes")
