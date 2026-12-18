"""Siege's abbey map: its grids (MAT, HGT, ROOF) drawn by rectangles, checked for reach, written into
public/siege/js/map.js's MAPS.abbey in place (its other tables stay hand-written there).

    python3 site/tools/assets/siege_abbey.py [--show]
"""
import pathlib
import sys

W, H = 48, 44
B = 3  # (the ground's height, fifths)
mat = [['W'] * W for _ in range(H)]
hgt = [[20] * W for _ in range(H)]
roof = [['.'] * W for _ in range(H)]


def fill(x0, y0, x1, y1, m, h=B, r='.'):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            mat[y][x] = m
            hgt[y][x] = h
            roof[y][x] = r


def b36(v):
    return '0123456789abcdefghijklmnopqrstuvwxyz'[v]


# the defenders' ground: the abbot's garden, north
fill(18, 2, 29, 6, 'g')
# a wall between the garden and the yard, its gate a vault
fill(22, 7, 25, 7, 'v', B, b36(17))
# the yard (mid), the bell tower in it, a well
fill(17, 8, 30, 25, 'c')
fill(22, 14, 24, 16, 'T', 20)
# the north walk, from the garden west to the cloister
fill(4, 2, 17, 3, 'f')
# the cloister (A): its arcade round the garth
fill(4, 5, 14, 15, 'v', B, b36(17))
fill(5, 6, 13, 14, 'o')
fill(6, 4, 6, 4, 'f')  # (the one door from the walk, at its far end: the retake to A takes its time)
fill(15, 9, 16, 11, 'p', B, b36(16))  # (A short: a planked passage from the yard)
# the orchard west, a breach in the curtain to it, the cloister's south door
fill(2, 17, 6, 26, 'o')
fill(8, 16, 9, 17, 'f'); fill(7, 17, 7, 17, 'f')
# the crypt: down from the yard, under, up into the orchard
fill(9, 19, 12, 21, 'e', 0, b36(10))
fill(13, 19, 13, 21, 's', 1, b36(10)); fill(14, 19, 14, 21, 's', 2, b36(11)); fill(15, 19, 16, 21, 'e', B, b36(13))
fill(8, 19, 8, 21, 's', 1, b36(10)); fill(7, 19, 7, 21, 's', 2, b36(11))
fill(12, 18, 12, 18, 's', 1, b36(13)); fill(12, 17, 12, 17, 's', 2, b36(13)); fill(12, 16, 12, 16, 'f', B, b36(15))  # (the crypt's stair up into the cloister: A's third way in)
# the church (B): the nave, the choir up a step, doors west (yard), east (the lane), south (barred), the choir's stair north
fill(33, 4, 42, 17, 'l', B, b36(19))
fill(33, 4, 42, 6, 'P', 5, b36(19)); fill(33, 7, 42, 7, 's', 4, b36(19))
fill(31, 11, 32, 12, 'l', B, b36(18))
fill(43, 9, 43, 10, 'l', B, b36(18)); fill(44, 6, 45, 26, 'f')
fill(37, 18, 37, 18, 'b')
# the cemetery south of the church, a way from it to the yard
fill(33, 19, 43, 26, 'e'); fill(31, 22, 32, 23, 'c')
# the curtain (rows 27-28): the main gate (a vault), the east gate, the breach west, a postern (barred)
fill(22, 26, 24, 26, 'c'); fill(22, 27, 24, 28, 'v', B, b36(17))
fill(43, 27, 44, 28, 'v', B, b36(17))
fill(3, 27, 5, 28, 'r')
fill(13, 27, 13, 28, 'f'); fill(13, 27, 13, 27, 'b'); fill(13, 26, 15, 26, 'c'); fill(15, 24, 16, 26, 'c')
# the lower town: a street under the curtain, houses, the attackers' camp in the village south
fill(2, 29, 45, 32, 'c')
fill(2, 33, 45, 40, 'd')
fill(20, 30, 26, 31, 'H', 20)  # (a house before the gate: no sight from the yard into the camp)
for x0, y0, x1, y1 in ((4, 34, 8, 36), (11, 34, 14, 35), (31, 34, 35, 36), (39, 34, 43, 35), (8, 38, 10, 40), (36, 38, 39, 40)):
    fill(x0, y0, x1, y1, 'H', 20)

fill(8, 12, 9, 12, 'k', B + 10)  # (stacked crates in the garth: no sight from the walk through the south door)
fill(7, 15, 7, 15, 'W', 20); fill(11, 15, 11, 15, 'W', 20)  # (piers each side of the south door: in through it, not seen from both corners at once)
fill(38, 7, 42, 7, 'W', 20)  # (a rood screen across the choir's east half: no sight from it to the east door)
fill(6, 11, 7, 11, 'k', B + 10)  # (more crates in the garth, staggered with the others)
for x, y in ((7, 8), (11, 12), (10, 13), (12, 9), (19, 11), (28, 23), (20, 22), (16, 37), (29, 38), (36, 23), (40, 21), (12, 31)):
    fill(x, y, x, y, 'k', B + 5)  # (crates: cover, out of reach on top)
MAT = [''.join(r) for r in mat]
HGT = [''.join(b36(v) for v in r) for r in hgt]
ROOF = [''.join(r) for r in roof]

# reach: a step up of one fifth at most, any drop, the roof 0.86 over the floor (in fifths: 5)
SOLID = set('WHTSLXYbk')
start = (23, 3)
seen = {start}
q = [start]
while q:
    x, y = q.pop()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        X, Y = x + dx, y + dy
        if not (0 <= X < W and 0 <= Y < H) or (X, Y) in seen or MAT[Y][X] in SOLID:
            continue
        if hgt[Y][X] - hgt[y][x] > 1:
            continue
        if roof[Y][X] != '.' and int(roof[Y][X], 36) - hgt[Y][X] < 5:
            continue
        seen.add((X, Y))
        q.append((X, Y))
open_ = [(x, y) for y in range(H) for x in range(W) if MAT[y][x] not in SOLID]
lost = [c for c in open_ if c not in seen]
print('open', len(open_), 'unreached', lost, file=sys.stderr)
if '--show' in sys.argv:
    for y, r in enumerate(MAT):
        print('%2d %s' % (y, r), file=sys.stderr)


def js(name, rows):
    return '    %s: [\n%s\n    ],\n' % (name, '\n'.join("      '%s'," % r for r in rows))


out = js('MAT', MAT) + js('HGT', HGT) + js('ROOF', ROOF)
P = pathlib.Path(__file__).resolve().parents[2] / 'public/siege/js/map.js'
src = P.read_text()
a = src.index('    MAT: [', src.index('MAPS.abbey = {'))
b = src.index('    DECOR:', a)
P.write_text(src[:a] + out + src[b:])
