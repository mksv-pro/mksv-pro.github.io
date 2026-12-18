"""The mark (public/home/logo.svg): MS drawn, not set, on a vermilion square, a seal's place and colour on the
page's ink. The M from straight strokes meeting at a point, the S from two arcs of one radius, one stroke width
throughout; legible at 16 px (the tab).

  python3 site/tools/assets/logo.py      (from EnvS/)
"""
from pathlib import Path

SITE = Path(__file__).resolve().parents[2]; INK, VERMILION = "#180b10", "#d94336"
W = 9  # the stroke
R = 12.5  # the S's arcs
M = "M16 76V24l17 30 17-30v52"
S = f"M85 33a{R} {R} 0 1 0-{R} 14 {R} {R} 0 1 1-{R} 14.5"
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="{VERMILION}"/>'
       f'<path d="{M}{S}" fill="none" stroke="{INK}" stroke-width="{W}" stroke-linejoin="miter"/></svg>\n')
(SITE / "public/home/logo.svg").write_text(svg); print("logo.svg", len(svg), "bytes")
