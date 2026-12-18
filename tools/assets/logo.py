"""The mark (public/home/logo.svg): a barn owl's head, three-quarter view, after Thomas Bewick's wood engraving
(The Yellow Owl, History of British Birds, 1797-1804, public domain), drawn on a 24 x 24 grid in a disc: black,
grey and white. At 48 px a cell is two pixels.

  python3 site/tools/assets/logo.py      (from EnvS/)
"""
from pathlib import Path

SITE = Path(__file__).resolve().parents[2]
COLOUR = {"k": "#180b10", "g": "#8b7f7a", "c": "#e8dbc8"}
# . outside, k ink, g grey, c cream
GRID = """
........kkkkkkkk........
......kkkkkkkkkkkk......
.....kkkgkkkgkkkkkkk....
...kkkgkkkgkkkgkkkgkkk..
...kkkkkgkkkgkkkgkkkkk..
..kkkkkccccckkkkccckkkk.
.kkkkcccccccckkcccccckk.
.kkkcccccccccckcccccckk.
kkkkcccckkkccckcckkcckkk
kkkkccckkkkkcckckkkkckkk
kkkkccckkckkccgckkckckkk
kkkkccckkkkkccggkkkkckkk
kkkkcccckkkcccgggkkcckkk
kkkkccccccccccggkccckkkk
kkkkkcccccccccckkccckkkk
kkkkkkccccccccckcckkkkkk
.kkkkkkccccccckkckkkkkk.
.kkkkkgkkcccccgkkkgkkkk.
..kkgkkkgkkkgkkkgkkkkk..
...kkkkkkkkkkkgkkkcck...
...kgkkkkkkkgkkkkccck...
.....kgkkkgkkkkkcck.....
......kkgkkkkkkcck......
........kkkkkkkk........
""".split()
assert all(len(r) == len(GRID) == 24 for r in GRID), [len(r) for r in GRID]

N = len(GRID); paths = {k: "" for k in COLOUR}
for y, row in enumerate(GRID):
    x = 0
    while x < N:
        n = next((i for i in range(x, N) if row[i] != row[x]), N)
        if row[x] in paths: paths[row[x]] += f"M{x} {y}h{n - x}v1H{x}z"
        x = n
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {N} {N}" shape-rendering="crispEdges">'
       + "".join(f'<path fill="{COLOUR[k]}" d="{d}"/>' for k, d in paths.items()) + "</svg>\n")
(SITE / "public/home/logo.svg").write_text(svg); print("logo.svg", len(svg), "bytes")
