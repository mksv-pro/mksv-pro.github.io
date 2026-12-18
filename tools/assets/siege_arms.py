"""Siege's weapons in the hand, modelled in Blender (headless) and written to public/siege/arms.bin: the guns, the knives'
hilts (k_<shape>; their blades stay models.js's), the knife's fist (shut, open, its forearm apart), the throwables and
the keg. models.js uses them in place of its own parts of the same names (body, wheel, mag, handle, bolt, rhand,
lhand...), so every move it makes of them is unchanged.

    PATH=/usr/local/bin:/usr/bin:/bin blender -b --factory-startup -P site/tools/assets/siege_arms.py [-- --preview DIR]

Coordinates are models.js's model space (metres, x right, y up, z forward along the barrel), built directly (Blender's
own axes only matter for the preview). Each piece: a bmesh, a material of models.js's, bevelled and/or subdivided,
then smoothed by angle. The pivots models.js turns parts about stay where its procedural parts had them (the wheel
about x through (-0.019, 0.02, 0.012), the AK's magazine about (0, -0.026, 0.065), the hands on the grips).

arms.bin: u32 n, n bytes of JSON {mats, posK, templates: {key: mesh}, models: {id: {part: mesh | {ref: key, m: 3x4 rows}}}}
(a mesh: {nv, nt, po, no, io, mo}; the hands are templates, one per grip, placed by each weapon's matrix), padded to 4, then
blocks (each padded to 4): i16 x3 positions (/ 32767 * posK), i8 x3 normals (/ 127), u16 x3 indices, u8 material
(an index into mats) per triangle.
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "siege", "arms.bin")
PREVIEW = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else None
POSK = 1.0
SMOOTH = math.radians(32)

bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene


# ---- pieces: geometry in bmesh, then modifiers, then triangles with normals ----

DEC, DEC_FROM = 0.45, 120  # collapse to 45 % of the triangles, any piece over 120

# the bevels' faces worn bright (the bluing rubbed off the edges, the brass polished): models.js's material for them
EDGE = {"blued": "iron", "black": "iron", "iron": "steel", "brass": "brass", "steel": "steel"}


class Piece:
    def __init__(self, mat, bevel=0.0, sub=0, smooth=SMOOTH, skin=None, edge=None, dec=True):
        self.bm = bmesh.new()
        self.dec = dec
        self.mat, self.bevel, self.sub, self.smooth, self.skin = mat, bevel, sub, smooth, skin
        self.edge = edge or EDGE.get(mat, mat)


def evaluate(pc):
    """The piece's triangles: [(p0, p1, p2), (n0, n1, n2)] in model space."""
    me = bpy.data.meshes.new("p")
    pc.bm.to_mesh(me)
    me.materials.append(None)
    me.materials.append(None)  # (slot 1: the bevel's faces)
    ob = bpy.data.objects.new("p", me)
    SCENE.collection.objects.link(ob)
    if pc.skin:
        ob.modifiers.new("skin", "SKIN")  # (it makes the radii's layer)
        for i, (rx, rz) in enumerate(pc.skin):
            me.skin_vertices[0].data[i].radius = (rx, rz)
        me.skin_vertices[0].data[0].use_root = True
    if pc.bevel:
        m = ob.modifiers.new("bev", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit, m.material = pc.bevel, 2, "ANGLE", math.radians(40), 1
    if pc.sub:
        ob.modifiers.new("sub", "SUBSURF").levels = pc.sub
    dg = bpy.context.evaluated_depsgraph_get()
    nt = sum(len(p.vertices) - 2 for p in ob.evaluated_get(dg).data.polygons)
    if nt > DEC_FROM and pc.dec:  # (the subdivided and bevelled curves carry ~2x the triangles their silhouette needs)
        ob.modifiers.new("dec", "DECIMATE").ratio = DEC
    dg = bpy.context.evaluated_depsgraph_get()
    m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    m2.shade_smooth()
    if pc.smooth is not None:
        m2.set_sharp_from_angle(angle=pc.smooth)
    m2.calc_loop_triangles()
    cn = m2.corner_normals
    out = []
    for lt in m2.loop_triangles:
        out.append(([tuple(m2.vertices[v].co) for v in lt.vertices], [tuple(cn[l].vector) for l in lt.loops], pc.edge if lt.material_index == 1 else pc.mat))
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(m2)
    return out


def V(*p):
    return Vector(p)


def quad(bm, vs, flip=False):
    try:
        bm.faces.new(list(reversed(vs)) if flip else vs)
    except ValueError:
        pass


def lathe(pc, prof, p0, p1, seg=16, phase=0.0, caps=(True, True), wob=None):
    """Turned about p0 -> p1: prof [(radius, t 0..1)]; wob(theta, t) scales the radius (folds, flutes)."""
    bm = pc.bm
    a, b = V(*p0), V(*p1)
    ax = b - a
    az = ax.normalized()
    ref = V(0, 1, 0) if abs(az.y) < 0.9 else V(1, 0, 0)
    u = ref.cross(az).normalized()
    v = az.cross(u)
    rings = []
    for r, t in prof:
        ring = []
        for k in range(seg):
            th = phase + 2 * math.pi * k / seg
            rr = r * (wob(th, t) if wob else 1.0)
            ring.append(bm.verts.new(a + ax * t + (u * math.cos(th) + v * math.sin(th)) * rr))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            quad(bm, [r0[k], r0[j], r1[j], r1[k]])
    if caps[0] and prof[0][0] > 1e-5:
        quad(bm, list(reversed(rings[0])))
    if caps[-1] and prof[-1][0] > 1e-5:
        quad(bm, rings[-1])
    return rings


def cyl(pc, p0, p1, r0, r1=None, seg=16, phase=0.0, caps=(True, True)):
    lathe(pc, [(r0, 0.0), (r0 if r1 is None else r1, 1.0)], p0, p1, seg, phase, caps)


def extrude(pc, poly, axis, a0, a1):
    """A 2D profile pushed along an axis: 'x' takes [z, y] points, 'z' takes [x, y], 'y' takes [x, z]."""
    pt = {"x": lambda p, s: V(s, p[1], p[0]), "z": lambda p, s: V(p[0], p[1], s), "y": lambda p, s: V(p[0], s, p[1])}[axis]
    bm = pc.bm
    f0 = [bm.verts.new(pt(p, a0)) for p in poly]
    f1 = [bm.verts.new(pt(p, a1)) for p in poly]
    n = len(poly)
    for i in range(n):
        j = (i + 1) % n
        quad(bm, [f0[i], f0[j], f1[j], f1[i]])
    quad(bm, list(reversed(f0)))
    quad(bm, f1)


def box(pc, c, s):
    out = bmesh.ops.create_cube(pc.bm, size=1.0)["verts"]
    for vt in out:
        vt.co = V(c[0] + vt.co.x * s[0], c[1] + vt.co.y * s[1], c[2] + vt.co.z * s[2])


def ball(pc, c, r, seg=16, rings=10, squash=(1, 1, 1)):
    prof = [(math.sin(math.pi * k / rings), k / rings) for k in range(rings + 1)]
    lathe(pc, [(p * r, t) for p, t in prof], (c[0], c[1] - r * squash[1], c[2]), (c[0], c[1] + r * squash[1], c[2]), seg, caps=(False, False))


def tube(pc, pts, r, seg=10):
    """A round bar along a polyline (guards, triggers, the dog): a curve with a bevel."""
    cu = bpy.data.curves.new("t", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = r, max(1, seg // 4 - 1), True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (q[0], q[1], q[2], 1.0)
    sp.use_endpoint_u = True
    sp.order_u = min(3, len(pts))
    sp.resolution_u = 6
    ob = bpy.data.objects.new("t", cu)
    SCENE.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    pc.bm.from_mesh(me)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)


def skeleton(pc, pts, radii, edges=None):
    """A skin-modifier body: points, their (rx, rz) radii, edges (default: a chain). Replaces the piece's mesh."""
    vs = [pc.bm.verts.new(V(*p)) for p in pts]
    for a, b in edges or [(i, i + 1) for i in range(len(pts) - 1)]:
        pc.bm.edges.new((vs[a], vs[b]))
    pc.skin = radii


def moved(pieces, m):
    """A hand (a Ref) placed by m; any other pieces moved in place."""
    if isinstance(pieces, Ref):
        return Ref(pieces.key, m @ pieces.m)
    for pc in pieces:
        bmesh.ops.transform(pc.bm, matrix=m, verts=pc.bm.verts)
    return pieces


class Ref:
    """A shared mesh (a hand round its grip, built once in arms.bin's templates) and the matrix placing it."""
    def __init__(self, key, m=None):
        self.key, self.m = key, m or Matrix.Identity(4)


TEMPLATES = {}


# ---- the gloved hand round a grip (models.js's hand(): the grip along y, radius r, the palm on +x, the fingers round
# the front (+z) to -x, the thumb round the back; the wrist, cuff and sleeve along `arm` for `length`) ----

def hand(r, arm, length=0.5, curl=1.0, part="all", hq=False):
    """part: all; hand (no cuff, no sleeve: the knife's, its forearm drawn apart); forearm (the cuff and sleeve alone,
    from the wrist at 0 along +z)."""
    key = "hand_%.3f_%.3f_%.3f_%.3f_%.2f_%.2f_%s%s" % (r, *arm, length, curl, part, "_hq" if hq else "")
    if key not in TEMPLATES:
        TEMPLATES[key] = lambda: hand_pieces(r, arm, length, curl, part, hq)
    return Ref(key)


def wrist_pieces(at, length, slim=False):
    """slim: the knife's (the nearest on the screen), a glove's snug wristband for the gauntlet's flared cuff."""
    c = Piece("cuff")
    s = Piece("sleeve")  # (wool, gathered in soft folds)
    if slim:
        lathe(c, [(0.029, 0.0), (0.032, 0.3), (0.033, 1.0)], at(0.045), at(0.085), 22)
        lathe(s, [(0.034, 0.0), (0.037, 0.1), (0.04, 0.3), (0.043, 0.6), (0.047, 1.0)], at(0.08), at(length), 18, caps=(False, False),
              wob=lambda t, u: 1 + 0.05 * math.sin(4 * t + 9 * u) * math.sin(math.pi * min(1.0, u * 1.4)))
        return [c, s]
    lathe(c, [(0.034, 0.0), (0.041, 0.45), (0.047, 1.0)], at(0.05), at(0.105), 22, wob=lambda t, s: 1 + 0.04 * math.sin(5 * t) * s)
    lathe(s, [(0.04, 0.0), (0.043, 0.1), (0.045, 0.3), (0.047, 0.5), (0.05, 0.75), (0.054, 1.0)], at(0.095), at(length), 18, caps=(False, False),
          wob=lambda t, u: 1 + 0.06 * math.sin(4 * t + 9 * u) * math.sin(math.pi * min(1.0, u * 1.4)))
    return [c, s]


def hand_pieces(r, arm, length, curl, part="all", hq=False):
    """hq: the knife's (the nearest thing on the screen): twice subdivided, never decimated."""
    S = 2 if hq else 1
    if part in ("forearm", "kforearm"):
        return wrist_pieces(lambda d: (0.0, 0.0, d - 0.05), length, part == "kforearm")
    R0, R1 = r + 0.002, r + 0.019
    out = []
    palm = Piece("glove", bevel=0.007, sub=S, dec=not hq)  # (its edges well rounded: a slab otherwise, over the grip)
    arc = [(-2.25 + 2.75 * k / 8) for k in range(9)]
    poly = [(R0 * math.cos(t), R0 * math.sin(t)) for t in arc] + [(R1 * math.cos(t), R1 * math.sin(t)) for t in reversed(arc)]
    extrude(palm, poly, "y", -0.046, 0.042)
    out.append(palm)
    Rf = r + 0.0095
    for y, ln, rad in ((0.03, 1.0, 0.0101), (0.0095, 1.04, 0.0105), (-0.011, 1.0, 0.0101), (-0.031, 0.86, 0.009)):
        f = Piece("glove", sub=S, dec=not hq)
        t1 = 0.45 + 3.45 * ln * curl  # (shut: the tips round to the heel of the palm, no grip showing between)
        pts = [(R1 * 0.97 * math.cos(0.3), y, R1 * 0.97 * math.sin(0.3))]
        pts += [(Rf * math.cos(0.45 + (t1 - 0.45) * k / 3), y + 0.001 * k, Rf * math.sin(0.45 + (t1 - 0.45) * k / 3)) for k in range(4)]
        skeleton(f, pts, [(rad * 1.12, rad * 1.05), (rad * 1.05, rad), (rad, rad * 0.95), (rad * 0.93, rad * 0.9), (rad * 0.86, rad * 0.82)])
        out.append(f)
    if hq:  # (the knuckles under the leather, and the seams down the back of the glove)
        kn = Piece("glove", sub=1, dec=False)
        for y, rad in ((0.03, 0.0082), (0.0095, 0.0088), (-0.011, 0.0082), (-0.031, 0.0072)):
            ball(kn, (R1 * 1.02 * math.cos(0.22), y, R1 * 1.02 * math.sin(0.22)), rad, seg=10, rings=6, squash=(1, 0.9, 1))
        out.append(kn)
        sm = Piece("cuff", dec=False)
        for y in (0.02, -0.001, -0.021):
            tube(sm, [(R1 * 1.03 * math.cos(t), y, R1 * 1.03 * math.sin(t)) for t in (0.0, -0.5, -1.0, -1.5)], 0.0009, seg=4)
        out.append(sm)
    Rt = r + 0.011
    th = Piece("glove", sub=S, dec=not hq)
    tp = [(-1.75, 0.03), (-2.3, 0.04), (-2.85, 0.044), (2.8, 0.04)]
    skeleton(th, [(R1 * math.cos(-1.5), 0.018, R1 * math.sin(-1.5))] + [(Rt * math.cos(a), y, Rt * math.sin(a)) for a, y in tp],
             [(0.014, 0.012), (0.0115, 0.0108), (0.0108, 0.0102), (0.0102, 0.0096), (0.0094, 0.009)])
    out.append(th)
    a = Vector(arm).normalized()
    w0 = V(R1 * 0.45, -0.006, -R1 * 0.6) if hq else V(R1 * 0.35, -0.04, -R1 * 0.55)  # (the knife's: the wrist behind the back of the hand, not down the grip)
    at = lambda d: tuple(w0 + a * d)  # noqa: E731
    g = Piece("glove", sub=1 if hq else 0, dec=not hq)
    lathe(g, [(0.027, 0.0), (0.028, 0.3), (0.03, 0.7), (0.033, 1.0)], at(-0.012), at(0.06), 18)
    out.append(g)
    return out if part == "hand" else out + wrist_pieces(at, length)


# ---- the knife's fist, modelled for itself (the nearest thing on the screen): one skin-modifier skeleton, twice
# subdivided, round a grip along y (radius r): the back of the hand on +x, the fingers round the front +z to -x and
# back under -z, the thumb over the forefinger, the wrist toward -z ----

FINGERS = ((0.027, 1.0, 0.0097, 0.0084, 0.003), (0.007, 1.06, 0.0101, 0.0088, 0.004),
           (-0.013, 1.0, 0.0094, 0.0082, 0.002), (-0.031, 0.82, 0.0082, 0.0073, -0.004))  # (y, length, half-width, half-thickness, knuckle further)


def knife_fist(r, arm, curl):
    """curl 1 shut round the grip, less open; the skin radii (across, through) along the palm, (through, across) along
    the fingers."""
    a = V(*arm).normalized()
    pts, rad, edges = [], [], []

    def node(p, rr, parent=None):
        pts.append(tuple(p))
        rad.append(rr)
        if parent is not None:
            edges.append((parent, len(pts) - 1))
        return len(pts) - 1

    W = V(0.021, -0.004, -0.066)
    i0 = node(W + a * 0.03, (0.026, 0.021))  # (the forearm's start, under the cuff)
    iw = node(W, (0.024, 0.0155), i0)
    ih = node(V(0.022, -0.002, -0.04), (0.031, 0.0155), iw)
    ic = node(V(0.023, -0.002, -0.026), (0.034, 0.015), ih)
    for y, ln, w, t, dz in FINGERS:
        dmin = r + t + 0.0012
        th = math.pi - (1 - curl) * 1.35
        p = V(0.024, y, 0.022 + dz)
        m = node(V(0.025, y * 0.88, -0.004 + dz * 0.5), (w * 1.3, t * 1.25), ic)
        k = node(p, (t * 1.05, w * 1.08), m)
        prev = k
        for j, L in enumerate((0.044 * ln, 0.026 * ln, 0.019 * ln)):
            d = V(math.cos(th), 0, math.sin(th))
            q = p + d * L
            prev = node(q, (t * (0.94 - 0.1 * j), w * (0.94 - 0.1 * j)), prev)
            best = 0.0
            for b in [k_ * 0.05 for k_ in range(1, 41)]:
                d2 = V(math.cos(th + b), 0, math.sin(th + b))
                q2 = q + d2 * 0.02
                near = (q + d2 * min(0.02, max(0.0, -V(q.x, 0, q.z).dot(V(d2.x, 0, d2.z))))).copy()
                near.y = 0
                if min(V(q2.x, 0, q2.z).length, near.length) < dmin:
                    break
                best = b
            th += min(best, 1.7) * curl + 0.15 * (1 - curl)
            p = q
    shut = [(0.012, 0.022, -0.036), (-0.002, 0.036, -0.03), (-0.022, 0.042, -0.016), (-0.033, 0.038, 0.003)]
    opn = [(0.012, 0.022, -0.036), (0.0, 0.046, -0.04), (-0.012, 0.062, -0.036), (-0.02, 0.074, -0.026)]
    tp = [V(*o).lerp(V(*s_), curl) for s_, o in zip(shut, opn)]
    prev = ih
    for j, q in enumerate(tp):
        prev = node(q, ((0.0125, 0.0145), (0.0108, 0.0118), (0.0098, 0.0105), (0.0085, 0.009))[j], prev)
    pc = Piece("glove", sub=2, smooth=None, dec=False)
    skeleton(pc, pts, rad, edges)
    return [pc]


def rx(t):
    return Matrix.Rotation(t, 4, "X")


def on_grip(x, y, z, t):
    return Matrix.Translation((x, y, z)) @ rx(t)


def arm_for(t, v):
    return tuple((rx(-t).to_3x3() @ Vector(v).normalized()).normalized())


ON_FORE_END = lambda x, y, z: Matrix(((0, 0, 1, x), (-1, 0, 0, y), (0, 1, 0, z), (0, 0, 0, 1)))  # noqa: E731
LARM = tuple(Vector((0.55, -0.62, -0.56)).normalized())


# ---- the weapons: {part: [pieces]} ----

def wheellock():
    """A German wheellock 'puffer': octagonal-to-round barrel with a muzzle ring, a walnut stock running down to a big
    ball pommel, bone inlays, the lock plate with its wheel (under a brass cover) and the dog holding the pyrite."""
    by = 0.03
    body = []
    st = Piece("walnut", bevel=0.003)
    extrude(st, [(-0.03, by + 0.009), (0.05, by + 0.004), (0.24, by - 0.004), (0.25, by - 0.012), (0.05, by - 0.017), (0.02, -0.002),
                 (-0.004, -0.032), (-0.04, -0.088), (-0.066, -0.1), (-0.072, -0.08), (-0.058, -0.052), (-0.048, -0.002)], "x", -0.0145, 0.0145)
    body.append(st)
    pm = Piece("brass", bevel=0.0)
    ball(pm, (0, -0.097, -0.07), 0.026, seg=18, rings=12)
    body.append(pm)
    ring = Piece("brass", bevel=0.001)
    lathe(ring, [(0.017, 0.0), (0.02, 0.4), (0.017, 1.0)], (0, -0.08, -0.058), (0, -0.07, -0.052), 18)  # (the pommel's collar)
    body.append(ring)
    br = Piece("iron", bevel=0.0012)
    lathe(br, [(0.0135, 0.0), (0.0125, 0.42)], (0, by, 0.0), (0, by, 0.31), 8, phase=math.pi / 8, caps=(True, False))
    body.append(br)
    br2 = Piece("iron")
    lathe(br2, [(0.0122, 0.0), (0.0122, 0.02), (0.0108, 0.06), (0.0104, 0.96), (0.0125, 0.975), (0.0125, 1.0), (0.006, 1.0), (0.006, 0.97)],
          (0, by, 0.125), (0, by, 0.312), 18, caps=(True, False))  # (round from the wedge, a moulded muzzle, the bore)
    body.append(br2)
    bore = Piece("black")
    cyl(bore, (0, by, 0.29), (0, by, 0.3115), 0.0062, seg=14)
    body.append(bore)
    sight = Piece("brass", bevel=0.0006)
    box(sight, (0, by + 0.0135, 0.295), (0.0025, 0.006, 0.008))
    body.append(sight)
    plate = Piece("iron", bevel=0.0015)
    extrude(plate, [(-0.035, 0.004), (0.06, 0.006), (0.066, 0.02), (0.06, 0.034), (-0.02, 0.036), (-0.04, 0.022)], "x", -0.0185, -0.0142)
    body.append(plate)
    cover = Piece("brass", bevel=0.0008)  # (the wheel's cover, pierced)
    cyl(cover, (-0.0215, 0.02, 0.012), (-0.0188, 0.02, 0.012), 0.0165, seg=20)
    body.append(cover)
    dog = Piece("steel")
    tube(dog, [(-0.0195, -0.002, -0.032), (-0.022, 0.03, -0.03), (-0.0225, 0.052, -0.012), (-0.022, 0.05, 0.004)], 0.0032)
    body.append(dog)
    jaw = Piece("steel", bevel=0.0008)
    box(jaw, (-0.022, 0.047, 0.008), (0.006, 0.012, 0.01))
    body.append(jaw)
    pyr = Piece("black", bevel=0.001)
    box(pyr, (-0.022, 0.038, 0.012), (0.006, 0.007, 0.008))
    body.append(pyr)
    gd = Piece("iron")
    tube(gd, [(0, 0.0, 0.034), (0, -0.026, 0.036), (0, -0.036, 0.01), (0, -0.03, -0.012), (0, -0.016, -0.02)], 0.0026)
    body.append(gd)
    tg = Piece("iron")
    tube(tg, [(0, -0.002, 0.012), (0, -0.016, 0.014), (0, -0.024, 0.008)], 0.0024)
    body.append(tg)
    inl = Piece("horn", bevel=0.0004)  # (bone inlays: a scroll of dots down the grip, both sides)
    for k in range(5):
        t = k / 4
        z, y = -0.012 - 0.042 * t, -0.012 - 0.07 * t
        for x in (-0.0146, 0.0146):
            ball(inl, (x, y, z), 0.0026, seg=8, rings=4, squash=(1, 1, 1))
    body.append(inl)
    rod = Piece("darkwood")
    cyl(rod, (0, by - 0.017, 0.06), (0, by - 0.017, 0.245), 0.0032, seg=8)
    body.append(rod)
    wheel = Piece("steel", bevel=0.0005)  # (the wheel's edge showing under the cover, its spindle's square)
    cyl(wheel, (-0.0186, 0.02, 0.012), (-0.0176, 0.02, 0.012), 0.0158, seg=24)
    box(wheel, (-0.0222, 0.02, 0.012), (0.002, 0.0045, 0.0045))
    rh = moved(hand(0.015, arm_for(0.42, (0.5, -0.5, -0.7))), on_grip(0, -0.05, -0.037, 0.42))
    return {"body": body, "wheel": [wheel], "rhand": rh}


def ak47():
    """The AK: milled receiver and dust cover, walnut stock, handguards with their ribs, the gas tube and block, the
    slant brake, a ribbed curved magazine, the charging handle; the hands on the grip and the fore-end."""
    body = []
    st = Piece("walnut", bevel=0.004)
    extrude(st, [(-0.12, 0.026), (-0.41, -0.012), (-0.415, -0.128), (-0.385, -0.132), (-0.15, -0.036), (-0.12, -0.03)], "x", -0.0195, 0.0195)
    body.append(st)
    bp = Piece("blued", bevel=0.0015)
    extrude(bp, [(-0.423, -0.134), (-0.41, -0.134), (-0.405, -0.01), (-0.418, -0.011)], "x", -0.0205, 0.0205)
    body.append(bp)
    rc = Piece("blued", bevel=0.0035)
    extrude(rc, [(-0.0215, -0.03), (0.0215, -0.03), (0.0215, 0.02), (0.016, 0.033), (0, 0.036), (-0.016, 0.033), (-0.0215, 0.02)], "z", -0.135, 0.175)
    body.append(rc)
    dc = Piece("blued", bevel=0.003)  # (the dust cover, ribbed)
    extrude(dc, [(-0.0172, 0.024), (0.0172, 0.024), (0.0172, 0.034), (0.01, 0.042), (-0.01, 0.042), (-0.0172, 0.034)], "z", -0.11, 0.17)
    body.append(dc)
    rib = Piece("blued", bevel=0.0006)
    for z in (-0.06, 0.0, 0.06, 0.12):
        box(rib, (0, 0.0425, z), (0.016, 0.0025, 0.012))
    body.append(rib)
    port = Piece("black", bevel=0.0005)
    box(port, (0.0216, 0.012, 0.05), (0.002, 0.014, 0.1))
    box(port, (-0.0216, 0.0, 0.09), (0.002, 0.016, 0.07))
    body.append(port)
    riv = Piece("steel")
    for z, y in ((-0.1, 0.018), (-0.1, -0.02), (0.04, -0.022), (0.14, -0.022), (0.16, 0.018)):
        ball(riv, (-0.0218, y, z), 0.0026, seg=8, rings=4)
    body.append(riv)
    sel = Piece("steel", bevel=0.0006)
    extrude(sel, [(0.03, 0.022), (0.085, 0.015), (0.085, 0.008), (0.03, 0.015)], "x", 0.0215, 0.025)
    body.append(sel)
    wel = Piece("blued", bevel=0.0012)
    box(wel, (0, -0.034, 0.09), (0.044, 0.012, 0.062))
    body.append(wel)
    gr = Piece("darkwood", bevel=0.003)
    extrude(gr, [(0.02, -0.03), (0.034, -0.03), (0.014, -0.14), (-0.022, -0.142), (-0.031, -0.128)], "x", -0.0158, 0.0158)
    body.append(gr)
    gd = Piece("blued")
    tube(gd, [(0, -0.03, 0.05), (0, -0.056, 0.05), (0, -0.059, 0.0), (0, -0.042, -0.02), (0, -0.03, -0.021)], 0.003)
    body.append(gd)
    tg = Piece("black")
    tube(tg, [(0, -0.03, 0.025), (0, -0.045, 0.02), (0, -0.05, 0.03)], 0.0028)
    body.append(tg)
    lh = Piece("walnut", bevel=0.003)
    extrude(lh, [(-0.024, -0.004), (-0.022, -0.024), (-0.012, -0.034), (0.012, -0.034), (0.022, -0.024), (0.024, -0.004), (0.017, 0.012), (-0.017, 0.012)], "z", 0.177, 0.39)
    body.append(lh)
    grooves = Piece("darkwood", bevel=0.0004)
    for z in (0.22, 0.25, 0.28, 0.31, 0.34):
        for x in (-0.0243, 0.0243):
            box(grooves, (x, -0.014, z), (0.0016, 0.014, 0.004))
    body.append(grooves)
    uh = Piece("walnut", bevel=0.003)
    extrude(uh, [(-0.017, 0.024), (0.017, 0.024), (0.016, 0.044), (0.008, 0.052), (-0.008, 0.052), (-0.016, 0.044)], "z", 0.2, 0.372)
    body.append(uh)
    gb = Piece("blued", bevel=0.0015)
    extrude(gb, [(-0.015, -0.004), (0.015, -0.004), (0.015, 0.04), (0.012, 0.05), (-0.012, 0.05), (-0.015, 0.04)], "z", 0.372, 0.4)
    body.append(gb)
    gt = Piece("blued")
    cyl(gt, (0, 0.038, 0.37), (0, 0.038, 0.52), 0.0095, seg=16)
    body.append(gt)
    bl = Piece("blued")
    lathe(bl, [(0.0125, 0.0), (0.0118, 0.2), (0.0096, 1.0)], (0, 0.012, 0.17), (0, 0.012, 0.62), 18)
    body.append(bl)
    brk = Piece("black", bevel=0.001)  # (the slant brake)
    lathe(brk, [(0.0122, 0.0), (0.0122, 1.0)], (0, 0.012, 0.62), (0, 0.012, 0.662), 18)
    body.append(brk)
    bore = Piece("black")
    cyl(bore, (0, 0.012, 0.66), (0, 0.012, 0.6625), 0.0048, seg=12)
    body.append(bore)
    fs = Piece("blued", bevel=0.0012)
    extrude(fs, [(0.585, 0.012), (0.612, 0.012), (0.608, 0.05), (0.59, 0.05)], "x", -0.009, 0.009)
    body.append(fs)
    post = Piece("black")
    cyl(post, (0, 0.045, 0.6), (0, 0.068, 0.6), 0.0018, seg=8)
    body.append(post)
    rs = Piece("blued", bevel=0.001)
    extrude(rs, [(0.18, 0.04), (0.235, 0.04), (0.235, 0.052), (0.18, 0.056)], "x", -0.013, 0.013)
    body.append(rs)
    rod = Piece("steel")
    cyl(rod, (0, -0.008, 0.4), (0, -0.008, 0.61), 0.003, seg=8)
    body.append(rod)
    handle = Piece("steel", bevel=0.0012)
    box(handle, (0.024, 0.016, 0.12), (0.014, 0.008, 0.012))
    ball(handle, (0.032, 0.016, 0.12), 0.0055, seg=10, rings=6)
    mag = Piece("blued", bevel=0.003)
    back = [(0.065, -0.026), (0.07, -0.08), (0.083, -0.13), (0.102, -0.18), (0.128, -0.226)]
    front = [(0.118, -0.026), (0.125, -0.075), (0.142, -0.124), (0.165, -0.17), (0.19, -0.212)]
    extrude(mag, back + list(reversed(front)), "x", -0.0138, 0.0138)
    mrib = Piece("blued", bevel=0.0008)
    for k in range(1, 5):
        t = k / 5
        p = (0.065 + (0.128 - 0.065) * t ** 1.4, -0.03 - 0.19 * t)
        for x in (-0.0142, 0.0142):
            box(mrib, (x, p[1], p[0] + 0.026), (0.0022, 0.005, 0.044))
    lip = Piece("steel", bevel=0.0006)
    box(lip, (0, -0.026, 0.09), (0.024, 0.004, 0.05))
    rh = moved(hand(0.017, arm_for(0.33, (0.5, -0.5, -0.7))), on_grip(0, -0.085, 0.007, 0.33))
    lhd = moved(hand(0.026, LARM), ON_FORE_END(0, -0.008, 0.29))
    return {"body": body, "handle": [handle], "mag": [mag, mrib, lip], "rhand": rh, "lhand": lhd}


def pepperbox():
    """The pepperbox: the wheellock's stock and pommel, a frame, six barrels turning (the 'wheel' part), the hammer."""
    w = wheellock()
    by = 0.03
    keep = [pc for pc in w["body"] if pc.mat in ("walnut", "brass", "horn")][:4]
    fr = Piece("iron", bevel=0.0015)
    cyl(fr, (0, by, -0.008), (0, by, 0.014), 0.026, seg=24)
    hm = Piece("steel")
    tube(hm, [(0, by + 0.02, -0.035), (0, by + 0.036, -0.024), (0, by + 0.03, -0.004)], 0.0036)
    gd = Piece("iron")
    tube(gd, [(0, 0.0, 0.03), (0, -0.026, 0.034), (0, -0.034, 0.008), (0, -0.026, -0.014), (0, -0.014, -0.02)], 0.0026)
    tg = Piece("iron")
    tube(tg, [(0, -0.002, 0.01), (0, -0.016, 0.012), (0, -0.023, 0.006)], 0.0024)
    bar = Piece("steel", bevel=0.0006)
    bores = Piece("black")
    for k in range(6):
        a = k / 6 * 2 * math.pi
        x, y = math.cos(a) * 0.0135, by + math.sin(a) * 0.0135
        lathe(bar, [(0.0076, 0.0), (0.0072, 0.9), (0.0081, 0.93), (0.0081, 1.0)], (x, y, 0.012), (x, y, 0.152), 12)
        cyl(bores, (x, y, 0.1505), (x, y, 0.1525), 0.0044, seg=10)
    hub = Piece("iron", bevel=0.0008)
    cyl(hub, (0, by, 0.012), (0, by, 0.14), 0.007, seg=12)
    return {"body": keep + [fr, hm, gd, tg], "wheel": [bar, bores, hub], "rhand": w["rhand"]}


def long_gun(L, r, oct_, metal, wood, lock, flare=False):
    """The long guns: a stock with its comb and wrist, the barrel (octagonal or round, a flared bell on the
    blunderbuss), brass bands and bead, the lock (match: the serpentine and its glowing match; flint: the cock and
    frizzen), the guard; the ramrod its own part (drawn to reload)."""
    by = 0.02
    body = []
    st = Piece(wood, bevel=0.004)
    extrude(st, [(-0.06, by + 0.004), (L * 0.72, by - 0.002), (L * 0.72, by - 0.016), (-0.03, -0.022), (-0.1, -0.036), (-0.17, -0.07), (-0.42, -0.125),
                 (-0.43, -0.122), (-0.43, -0.006), (-0.4, 0.0), (-0.17, -0.006), (-0.1, 0.012)], "x", -0.018, 0.018)
    body.append(st)
    bp = Piece("brass", bevel=0.0015)  # (the butt plate)
    extrude(bp, [(-0.437, -0.127), (-0.428, -0.127), (-0.428, -0.004), (-0.437, -0.006)], "x", -0.0185, 0.0185)
    body.append(bp)
    bl = Piece(metal, bevel=0.0012 if oct_ else 0.0)
    if oct_:
        lathe(bl, [(r * 1.15, 0.0), (r * 1.15, 0.03), (r * 1.08, 0.04), (r, 1.0)], (0, by, -0.08), (0, by, L), 8, phase=math.pi / 8)
    else:
        lathe(bl, [(r * 1.15, 0.0), (r * 1.12, 0.25), (r * 1.02, 0.3), (r, 0.97), (r * 1.12, 0.98), (r * 1.12, 1.0)], (0, by, -0.08), (0, by, L), 20)
    body.append(bl)
    if flare:
        fl = Piece(metal)
        lathe(fl, [(r, 0.0), (r * 1.4, 0.4), (r * 2.6, 0.9), (r * 3.0, 1.0), (r * 2.7, 1.0)], (0, by, L), (0, by, L + 0.12), 24, caps=(False, False))
        body.append(fl)
    bore = Piece("black")
    cyl(bore, (0, by, L + (0.118 if flare else -0.002)), (0, by, L + (0.12 if flare else 0.0005)), r * (2.6 if flare else 0.55), seg=16)
    body.append(bore)
    bands = Piece("brass", bevel=0.001)
    for z in (L * 0.25, L * 0.5):
        lathe(bands, [(r * 1.5, 0.0), (r * 1.62, 0.5), (r * 1.5, 1.0)], (0, by - 0.006, z - 0.006), (0, by - 0.006, z + 0.006), 16)
    box(bands, (0, by + r + 0.004, L - 0.02), (0.003, 0.008, 0.006))
    body.append(bands)
    pl = Piece("iron", bevel=0.0012)
    extrude(pl, [(-0.075, 0.0), (-0.06, -0.006), (0.055, -0.006), (0.066, 0.012), (0.055, 0.03), (-0.05, 0.03)], "x", -0.0215, -0.0172)
    body.append(pl)
    if lock == "match":
        sp = Piece("brass")
        tube(sp, [(-0.022, -0.02, -0.05), (-0.025, 0.005, -0.036), (-0.025, 0.03, -0.02), (-0.025, 0.037, 0.0)], 0.0024)
        body.append(sp)
        cd = Piece("cord")
        tube(cd, [(-0.025, 0.037, 0.0), (-0.026, 0.035, 0.016), (-0.027, 0.034, 0.03)], 0.002)
        body.append(cd)
        gl = Piece("glow")
        ball(gl, (-0.027, 0.034, 0.032), 0.0028, seg=8, rings=5)
        body.append(gl)
        pan = Piece("brass", bevel=0.0008)
        box(pan, (-0.025, 0.024, 0.045), (0.012, 0.006, 0.018))
        body.append(pan)
    else:
        ck = Piece("steel")
        tube(ck, [(-0.024, 0.0, -0.042), (-0.027, 0.028, -0.036), (-0.027, 0.048, -0.022)], 0.0036)
        body.append(ck)
        fn = Piece("black", bevel=0.0008)
        box(fn, (-0.027, 0.05, -0.013), (0.006, 0.01, 0.014))
        body.append(fn)
        fz = Piece("steel", bevel=0.0008)
        extrude(fz, [(0.0, 0.024), (0.012, 0.024), (0.013, 0.06), (0.004, 0.058)], "x", -0.028, -0.022)
        body.append(fz)
    gd = Piece("iron")
    tube(gd, [(0, -0.03, -0.02), (0, -0.058, 0.0), (0, -0.06, 0.04), (0, -0.05, 0.07), (0, -0.03, 0.08)], 0.0028)
    body.append(gd)
    tg = Piece("iron")
    tube(tg, [(0, -0.03, 0.03), (0, -0.044, 0.031), (0, -0.05, 0.025)], 0.0027)
    body.append(tg)
    rod = Piece("steel")
    lathe(rod, [(0.0035, 0.0), (0.0035, 0.97), (0.0048, 0.975), (0.0048, 1.0)], (0, by - r - 0.006, L * 0.7), (0, by - r - 0.006, 0.0), 8)
    rh = moved(hand(0.018, arm_for(0.95, (0.45, -0.45, -0.77))), on_grip(0, -0.022, -0.13, 0.95))
    lhd = moved(hand(0.024, LARM), ON_FORE_END(0, by - 0.018, L * 0.36))
    return {"body": body, "rod": [rod], "rhand": rh, "lhand": lhd}


def awp():
    """The AWP: the green thumbhole stock and chassis, the action, a fluted barrel and brake, the glass on two rings,
    the bolt (its own part), the box magazine."""
    body = []
    for poly, mat in (([(-0.56, -0.14), (-0.56, 0.035), (-0.5, 0.04), (-0.44, 0.03), (-0.44, -0.13)], "olive"),
                      ([(-0.44, 0.0), (-0.12, 0.006), (-0.12, 0.04), (-0.44, 0.036)], "olive"),
                      ([(-0.44, -0.13), (-0.26, -0.11), (-0.25, -0.085), (-0.44, -0.095)], "olive"),
                      ([(-0.26, -0.11), (-0.2, -0.115), (-0.12, -0.012), (-0.15, 0.004), (-0.22, -0.085)], "olive")):
        pc = Piece(mat, bevel=0.004)
        extrude(pc, poly, "x", -0.02, 0.02)
        body.append(pc)
    pad = Piece("black", bevel=0.003)
    extrude(pad, [(-0.578, -0.152), (-0.558, -0.15), (-0.558, 0.04), (-0.578, 0.036)], "x", -0.022, 0.022)
    body.append(pad)
    ch = Piece("olive", bevel=0.004)
    extrude(ch, [(-0.024, -0.008), (-0.024, -0.038), (-0.014, -0.046), (0.014, -0.046), (0.024, -0.038), (0.024, -0.008), (0.016, 0.014), (-0.016, 0.014)], "z", -0.13, 0.42)
    body.append(ch)
    act = Piece("blued", bevel=0.0015)
    cyl(act, (0, 0.03, -0.13), (0, 0.03, 0.12), 0.018, seg=24)
    box(act, (0, 0.05, -0.005), (0.03, 0.008, 0.2))
    body.append(act)
    port = Piece("black", bevel=0.0006)
    box(port, (0.0185, 0.034, 0.0), (0.003, 0.012, 0.07))
    body.append(port)
    bl = Piece("blued")
    lathe(bl, [(0.0125, 0.0), (0.0115, 0.08), (0.0095, 0.95), (0.0098, 1.0)], (0, 0.03, 0.12), (0, 0.03, 0.74), 24,
          wob=lambda t, u: 1 - (0.08 if 0.15 < u < 0.85 and math.cos(6 * t) > 0.5 else 0.0))
    body.append(bl)
    brk = Piece("black", bevel=0.001)
    cyl(brk, (0, 0.03, 0.74), (0, 0.03, 0.8), 0.0135, seg=20)
    for z in (0.755, 0.772):
        box(brk, (0, 0.03, z), (0.031, 0.007, 0.006))
    body.append(brk)
    sc = Piece("black", bevel=0.0)
    lathe(sc, [(0.021, 0.0), (0.021, 0.12), (0.0155, 0.2), (0.0155, 0.62), (0.027, 0.75), (0.027, 1.0)], (0, 0.088, -0.17), (0, 0.088, 0.25), 28)
    cyl(sc, (0, 0.1, 0.03), (0, 0.118, 0.03), 0.009, seg=14)
    cyl(sc, (0.012, 0.088, 0.03), (0.03, 0.088, 0.03), 0.009, seg=14)
    for z in (-0.06, 0.09):
        box(sc, (0, 0.06, z), (0.024, 0.03, 0.02))
        lathe(sc, [(0.0185, 0.0), (0.0195, 0.5), (0.0185, 1.0)], (0, 0.088, z - 0.012), (0, 0.088, z + 0.012), 24, caps=(False, False))
    body.append(sc)
    ln = Piece("lens")
    cyl(ln, (0, 0.088, -0.171), (0, 0.088, -0.169), 0.018, seg=20)
    cyl(ln, (0, 0.088, 0.249), (0, 0.088, 0.251), 0.024, seg=20)
    body.append(ln)
    gd = Piece("black")
    tube(gd, [(0, -0.046, -0.05), (0, -0.075, -0.035), (0, -0.075, 0.03), (0, -0.046, 0.045)], 0.0035)
    tube(gd, [(0, -0.046, 0.0), (0, -0.064, -0.004)], 0.003)
    body.append(gd)
    bolt = Piece("blued", bevel=0.001)
    cyl(bolt, (0, 0.03, -0.165), (0, 0.03, -0.128), 0.014, 0.016, seg=18)
    bh = Piece("steel")
    tube(bh, [(0.016, 0.03, -0.1), (0.04, 0.022, -0.105), (0.052, 0.012, -0.112)], 0.0035)
    bk = Piece("black")
    ball(bk, (0.054, 0.01, -0.113), 0.009, seg=14, rings=8)
    mag = Piece("black", bevel=0.002)
    box(mag, (0, -0.07, 0.02), (0.034, 0.05, 0.075))
    mb = Piece("olive", bevel=0.0015)
    box(mb, (0, -0.097, 0.02), (0.038, 0.008, 0.08))
    rh = moved(hand(0.017, arm_for(0.62, (0.5, -0.5, -0.7))), on_grip(0, -0.07, -0.17, 0.62))
    lhd = moved(hand(0.026, LARM), ON_FORE_END(0, -0.046, 0.28))
    return {"body": body, "bolt": [bolt, bh, bk], "mag": [mag, mb], "rhand": rh, "lhand": lhd}


def crossbow(L, wood, span, prod, prod_mat, box_=False, glass=False, stirrup=False):
    """The crossbows: the tiller, the prod across (its string to the nut, the bolt laid in: the 'string' part), the
    repeater's box of bolts and lever, the great one's brass glass and stirrup."""
    body = []
    t = Piece(wood, bevel=0.004)
    extrude(t, [(-0.36, -0.12), (-0.36, -0.01), (-0.16, 0.004), (L, 0.012), (L, -0.012), (-0.02, -0.024), (-0.1, -0.036), (-0.18, -0.07)], "x", -0.02, 0.02)
    body.append(t)
    if box_:
        bx = Piece("oak", bevel=0.0025)
        extrude(bx, [(0.02, 0.018), (0.42, 0.018), (0.42, 0.11), (0.06, 0.11)], "x", -0.016, 0.016)
        body.append(bx)
        straps = Piece("iron", bevel=0.0008)
        for z in (0.1, 0.33):
            box(straps, (0, 0.064, z), (0.034, 0.094, 0.01))
        body.append(straps)
    if glass:
        g = Piece("brass", bevel=0.0006)
        lathe(g, [(0.016, 0.0), (0.013, 0.15), (0.013, 0.85), (0.019, 1.0)], (0, 0.07, -0.05), (0, 0.07, 0.25), 20)
        box(g, (0, 0.045, 0.1), (0.008, 0.03, 0.04))
        body.append(g)
        ln = Piece("lens")
        cyl(ln, (0, 0.07, 0.249), (0, 0.07, 0.252), 0.016, seg=18)
        body.append(ln)
    if stirrup:
        st = Piece("iron")
        tube(st, [(0, 0.0, L), (0.04, -0.01, L + 0.07), (0, -0.012, L + 0.1), (-0.04, -0.01, L + 0.07), (0, 0.0, L)], 0.004)
        body.append(st)
    pr = Piece(prod_mat)
    pts = [((k / 6) * span, 0.018, L - 0.03 - 0.07 * (k / 6) ** 2 + (0.012 if abs(k) == 6 else 0)) for k in range(-6, 7)]
    tube(pr, pts, prod, seg=12)
    body.append(pr)
    nut = Piece("iron", bevel=0.001)
    box(nut, (0, 0.024, -0.02), (0.03, 0.014, 0.03))
    body.append(nut)
    tr_ = Piece("iron")
    tube(tr_, [(0, -0.024, -0.04), (0, -0.05, -0.06), (0, -0.07, -0.1)], 0.0035)
    body.append(tr_)
    z = L - 0.03 - 0.07 + 0.012
    sg = Piece("string")
    tube(sg, [(-span, 0.018, z), (0, 0.024, -0.02), (span, 0.018, z)], 0.0016, seg=6)
    shaft = Piece("darkwood")
    cyl(shaft, (0, 0.03, -0.02), (0, 0.03, 0.3), 0.004, seg=8)
    head = Piece("steel")
    lathe(head, [(0.005, 0.0), (0.0055, 0.3), (0.0, 1.0)], (0, 0.03, 0.3), (0, 0.03, 0.335), 8)
    fl = Piece("quilt")  # (three vanes at the bolt's tail)
    for a in (0, 2.1, 4.2):
        box(fl, (math.cos(a) * 0.006, 0.03 + math.sin(a) * 0.006, 0.0), (0.0012 + 0.006 * abs(math.cos(a)), 0.0012 + 0.006 * abs(math.sin(a)), 0.03))
    out = {"body": body, "string": [sg, shaft, head, fl]}
    if box_:
        lv = Piece("darkwood")
        tube(lv, [(0, 0.11, 0.06), (0, 0.17, -0.08), (0, 0.04, -0.12)], 0.007)
        out["lever"] = [lv]
    out["rhand"] = moved(hand(0.019, arm_for(0.95, (0.45, -0.45, -0.77))), on_grip(0, -0.015, -0.11, 0.95))
    out["lhand"] = moved(hand(0.026, LARM), ON_FORE_END(0, -0.006, L * 0.5))
    return out


def fist(r):
    """A bare gloved hand (the knives' grip, throwing, the keg): models.js's fist, about x by a quarter turn."""
    return {"rhand": moved(hand(r, tuple(Vector((0.35, -0.9, 0.2)).normalized()), 0.55), rx(math.pi / 2))}


# ---- the knives' hilts (the blade stays models.js's: its finish is painted along it from the shape's table). models.js's
# knifeModel(): the grip along z from the guard at 0.047 back to the pommel near -0.072, inside the fist (round the grip,
# radius 0.015, over z -0.046..0.042); the folding blades turn about x at z 0.044; the karambit's ring about (0, -0.03,
# -0.075) ----

def ring(pc, c, r, t, axis="x", seg=16):
    """A torus as a closed tube: round axis, centre c, radius r, bar t."""
    pts = []
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg
        u, v = math.cos(a) * r, math.sin(a) * r
        pts.append({"x": (c[0], c[1] + u, c[2] + v), "z": (c[0] + u, c[1] + v, c[2]), "y": (c[0] + u, c[1], c[2] + v)}[axis])
    tube(pc, pts, t, seg=8)


def grip(mat, prof, z0=0.045, z1=-0.066, seg=14, phase=0.0, wob=None, bevel=0.0):
    pc = Piece(mat, bevel=bevel)
    lathe(pc, prof, (0, 0, z0), (0, 0, z1), seg, phase=phase, wob=wob)
    return pc


def hilt(id_):
    """The hilts but the karambit's: {handle (, h2)}."""
    h = []
    if id_ == "dagger":  # (the rondel: two discs, the grip between, bound in wire)
        h.append(grip("walnut", [(0.0105, 0.0), (0.0118, 0.15), (0.0128, 0.5), (0.0118, 0.85), (0.0106, 1.0)], 0.044, -0.064, 8, math.pi / 8))
        w = Piece("brass")
        for z in (0.03, 0.0, -0.03):
            lathe(w, [(0.0122, 0.0), (0.0132, 0.5), (0.0122, 1.0)], (0, 0, z - 0.002), (0, 0, z + 0.002), 12)
        h.append(w)
        d = Piece("steel", bevel=0.0012)
        cyl(d, (0, 0, 0.044), (0, 0, 0.051), 0.024, seg=24)
        cyl(d, (0, 0, -0.064), (0, 0, -0.072), 0.021, seg=24)
        h.append(d)
        nut = Piece("brass")
        ball(nut, (0, 0, -0.075), 0.0055, seg=10, rings=6)
        h.append(nut)
    elif id_ == "karambit":
        g = Piece("cord")
        tube(g, [(0, 0, 0.045), (0, -0.006, -0.01), (0, -0.016, -0.055)], 0.0115, seg=12)
        h.append(g)
        b = Piece("steel", bevel=0.001)
        lathe(b, [(0.0125, 0.0), (0.0135, 0.5), (0.0125, 1.0)], (0, 0.0, 0.04), (0, 0.0, 0.05), 14)
        h.append(b)
        rg = Piece("steel")
        ring(rg, (0, -0.03, -0.075), 0.017, 0.0045, "x", 24)
        h.append(rg)
    elif id_ in ("butterfly",):
        for x, name in ((0.0055, "handle"), (-0.0055, "h2")):
            pc = Piece("steel", bevel=0.0012)
            extrude(pc, [(0.053, -0.008), (0.053, 0.008), (-0.07, 0.009), (-0.077, 0.0), (-0.07, -0.009)], "x", x - 0.0035, x + 0.0035)
            sl = Piece("black")  # (the channel's slots)
            for z in (0.02, -0.012, -0.044):
                box(sl, (x + (0.0036 if x > 0 else -0.0036), 0.0, z), (0.0006, 0.009, 0.022))
            pin = Piece("brass")
            cyl(pin, (x - 0.0045, 0, 0.044), (x + 0.0045, 0, 0.044), 0.0035, seg=10)
            parts = [pc, sl, pin]
            if x > 0:
                lt = Piece("steel")
                tube(lt, [(0.0, 0.006, -0.074), (0.0, 0.014, -0.082), (0.0, 0.0, -0.088)], 0.0018)
                parts.append(lt)
            if name == "handle":
                h += parts
            else:
                h2 = parts
        return {"handle": h, "h2": h2}
    elif id_ == "bayonet":
        h.append(grip("black", [(0.0115, 0.0), (0.0125, 0.1), (0.0125, 0.9), (0.0115, 1.0)], 0.044, -0.064, 16,
                      wob=lambda t, u: 1 + (0.06 if 0.1 < u < 0.9 and math.sin(u * 60) > 0.3 else 0.0)))
        gd = Piece("blued", bevel=0.0012)
        box(gd, (0, 0.006, 0.047), (0.014, 0.068, 0.008))
        h.append(gd)
        rg = Piece("blued")
        ring(rg, (0, 0.039, 0.047), 0.011, 0.0028, "z", 20)
        h.append(rg)
        pm = Piece("blued", bevel=0.0012)
        box(pm, (0, -0.002, -0.07), (0.016, 0.03, 0.014))
        h.append(pm)
    elif id_ == "falchion":
        mat = "walnut"
        h.append(grip(mat, [(0.0108, 0.0), (0.0124, 0.3), (0.0126, 0.6), (0.011, 1.0)], 0.044, -0.064, 14))
        q = Piece("brass")
        w = 0.036
        tube(q, [(0, -w - 0.006, 0.04), (0, -w, 0.047), (0, 0.0, 0.048), (0, w, 0.047), (0, w + 0.006, 0.056)], 0.0042)
        h.append(q)
        bk = Piece("brass", bevel=0.001)
        lathe(bk, [(0.013, 0.0), (0.015, 0.5), (0.013, 1.0)], (0, 0, 0.04), (0, 0, 0.05), 14)
        h.append(bk)
        pm = Piece("brass")
        ball(pm, (0, 0, -0.074), 0.0125, seg=16, rings=10, squash=(1, 0.8, 1))
        h.append(pm)
    elif id_ == "bowie":
        sl = Piece("walnut", bevel=0.0025)
        extrude(sl, [(0.044, -0.012), (0.044, 0.012), (-0.05, 0.013), (-0.068, 0.008), (-0.07, -0.012), (-0.055, -0.016), (0.0, -0.014)], "x", -0.0115, 0.0115)
        h.append(sl)
        pins = Piece("brass")
        for z in (0.022, -0.012, -0.046):
            cyl(pins, (-0.0118, 0, z), (0.0118, 0, z), 0.0026, seg=10)
        h.append(pins)
        gd = Piece("brass", bevel=0.0012)
        extrude(gd, [(0.043, -0.03), (0.052, -0.03), (0.052, 0.03), (0.047, 0.036), (0.043, 0.03)], "x", -0.006, 0.006)
        h.append(gd)
        cap = Piece("brass", bevel=0.0015)
        extrude(cap, [(-0.066, 0.01), (-0.07, -0.014), (-0.078, -0.013), (-0.075, 0.011)], "x", -0.0125, 0.0125)
        h.append(cap)
    elif id_ == "kukri":
        h.append(grip("darkwood", [(0.0115, 0.0), (0.012, 0.2), (0.0135, 0.25), (0.012, 0.3), (0.0128, 0.55), (0.0135, 0.6), (0.0125, 0.65), (0.012, 0.85),
                                   (0.0135, 0.9), (0.0135, 1.0)], 0.044, -0.068, 14))
        bl = Piece("steel", bevel=0.001)
        lathe(bl, [(0.0125, 0.0), (0.0135, 0.5), (0.012, 1.0)], (0, 0, 0.038), (0, 0, 0.05), 14)
        h.append(bl)
        cap = Piece("steel", bevel=0.001)
        cyl(cap, (0, 0, -0.068), (0, 0, -0.074), 0.0145, 0.0125, seg=14)
        h.append(cap)
    else:  # navaja: folding, the blade shut into the slot
        mat = "horn"
        sl = Piece(mat, bevel=0.002)
        extrude(sl, [(-0.075, -0.012), (0.04, -0.014), (0.04, 0.012), (-0.07, 0.014), (-0.08, 0.0)], "x", -0.009, 0.009)
        h.append(sl)
        bo = Piece("brass", bevel=0.0012)
        extrude(bo, [(0.038, -0.014), (0.052, -0.012), (0.052, 0.012), (0.038, 0.013)], "x", -0.0095, 0.0095)
        extrude(bo, [(-0.07, -0.013), (-0.075, -0.012), (-0.082, 0.0), (-0.074, 0.014), (-0.068, 0.014)], "x", -0.0095, 0.0095)
        h.append(bo)
        pin = Piece("brass")
        cyl(pin, (-0.0105, 0, 0.044), (0.0105, 0, 0.044), 0.004, seg=12)
        h.append(pin)
        rg = Piece("brass")
        ring(rg, (0, 0.0, -0.088), 0.008, 0.002, "x", 16)
        h.append(rg)
    return {"handle": h}


# ---- the blades: an outline in (z, y) (the spine and the edge, base to tip) and a section along it: single-edged, a
# squared spine, the flats, the grind to the edge; double, a diamond with its ridge. models.js paints the finish by z (u
# along the blade) and y (v across it, from the edge): each knife's table of the blade's middle and half-width by z goes
# with it ----

def path_outline(path, ws, we, n=40):
    """The spine and edge either side of a centre line path(u) -> (z, y): ws(u), we(u) its half-widths, spine side (+y
    going along +z) and edge side; the tip where both reach 0."""
    sp, ed = [], []
    for k in range(n + 1):
        u = k / n
        z0, y0 = path(max(0.0, u - 1e-3))
        z1, y1 = path(min(1.0, u + 1e-3))
        dz, dy = z1 - z0, y1 - y0
        ln = math.hypot(dz, dy)
        nz, ny = -dy / ln, dz / ln
        z, y = path(u)
        sp.append((z + nz * ws(u), y + ny * ws(u)))
        ed.append((z - nz * we(u), y - ny * we(u)))
    tip = ((sp[-1][0] + ed[-1][0]) / 2, (sp[-1][1] + ed[-1][1]) / 2)
    sp[-1] = ed[-1] = tip
    return sp, ed


def straight(L, y=lambda u: 0.0):
    return lambda u: (0.05 + L * u, y(u))


def claw(L, turn, power=1.4, up=0.0):
    """A centre line bending by turn radians (towards the edge: negative y) over its length L."""
    def f(u, steps=64):
        z, y = 0.05, 0.0
        n = max(1, math.ceil(steps * u))
        for k in range(n):
            w = (k + 0.5) / n * u
            t = turn * w ** power + up * w
            z += math.cos(t) * L * u / n
            y -= math.sin(t) * L * u / n
        return z, y
    return f


def blade_piece(sp, ed, tk, double=False, grind=0.42):
    pc = Piece("blade", smooth=math.radians(18))
    bm = pc.bm
    prof = ([(0, 0), (0.28, 0.12), (1, 0.5), (0.28, 0.88), (0, 1), (-0.28, 0.88), (-1, 0.5), (-0.28, 0.12)] if double
            else [(0.55, 0), (1, 0.07), (1, grind), (0.13, 0.94), (0, 1), (-0.13, 0.94), (-1, grind), (-1, 0.07), (-0.55, 0)])
    n = len(sp)
    secs = []
    for i in range(n - 1):
        (zs, ys), (ze, ye) = sp[i], ed[i]
        t = tk * (1 - 0.62 * i / (n - 1))
        secs.append([bm.verts.new(V(px * t, ys + (ye - ys) * f, zs + (ze - zs) * f)) for px, f in prof])
    tip = bm.verts.new(V(0, sp[-1][1], sp[-1][0]))
    for a, b in zip(secs, secs[1:]):
        for k in range(len(prof)):
            j = (k + 1) % len(prof)
            quad(bm, [a[k], a[j], b[j], b[k]])
    for k in range(len(prof)):
        quad(bm, [secs[-1][k], secs[-1][(k + 1) % len(prof)], tip])
    quad(bm, list(reversed(secs[0])))
    return pc


def blade_table(sp, ed):
    """{L, ch: 33 x (middle, half-width) by z, tip, base}: models.js's finish table and the smear's two points."""
    poly = sp + list(reversed(ed))
    zt = max(p[0] for p in poly)
    L = zt - 0.05
    ch = []
    for k in range(33):
        z = min(zt - 1e-5, 0.05 + L * k / 32 + 1e-5)
        ys = []
        for (z0, y0), (z1, y1) in zip(poly, poly[1:] + poly[:1]):
            if (z0 - z) * (z1 - z) <= 0 and z0 != z1:
                ys.append(y0 + (y1 - y0) * (z - z0) / (z1 - z0))
        lo, hi = (min(ys), max(ys)) if ys else (ch[-1][0] - ch[-1][1], ch[-1][0] + ch[-1][1])
        ch.append((round((lo + hi) / 2, 5), round(max(0.0008, (hi - lo) / 2), 5)))
    m = len(sp) * 35 // 100
    return {"L": round(L, 5), "ch": ch, "tip": [0, round(sp[-1][1], 5), round(sp[-1][0], 5)],
            "base": [0, round((sp[m][1] + ed[m][1]) / 2, 5), round((sp[m][0] + ed[m][0]) / 2, 5)]}


def ramp(u, a, b):
    return min(1.0, max(0.0, (u - a) / (b - a)))


def clip_spine(w, at, ty=0.0, bow=1.5):
    """A spine at w, dropping from u=at to the point's height ty (bow > 1: a concave clip)."""
    return lambda u: w - (w - ty) * ramp(u, at, 1.0) ** bow


def belly(w, at, p=2.0, ty=0.0):
    """An edge at w below, sweeping up from u=at to the point's height ty."""
    return lambda u: (w + ty) * (1 - ramp(u, at, 1.0) ** p) ** 0.5 - ty


BLADES = {  # shape: (centre line, spine half-width, edge half-width, thickness, double-edged, points)
    "dagger": lambda: (straight(0.17), lambda u: 0.0115 * (1 - u) ** 0.85, lambda u: 0.0115 * (1 - u) ** 0.85, 0.0042, True, 40),
    "karambit": lambda: (claw(0.125, 1.75, 1.25), lambda u: 0.0235 * (1 - u) ** 1.1, lambda u: 0.005 * (1 - u) ** 0.8, 0.0036, False, 48),
    "butterfly": lambda: (straight(0.165), clip_spine(0.0105, 0.72, 0.002, 1.6), belly(0.0105, 0.7, 2.0, 0.002), 0.0032, False, 40),
    "bayonet": lambda: (straight(0.19), lambda u: clip_spine(0.0125, 0.64, 0.002, 1.4)(u) + (0.0022 if 0.08 < u < 0.42 and int(u * 60) % 2 else 0.0),
                        belly(0.0125, 0.62, 2.0, 0.002), 0.0036, False, 72),
    "falchion": lambda: (claw(0.178, -0.32, 1.6), clip_spine(0.0135, 0.7, 0.004, 1.5), belly(0.0155, 0.55, 2.4, 0.004), 0.0034, False, 44),
    "bowie": lambda: (straight(0.18), clip_spine(0.019, 0.55, 0.0, 1.4), belly(0.019, 0.5, 2.2, 0.0), 0.0044, False, 48),
    "kukri": lambda: (claw(0.17, 0.62, 1.0, up=-0.18), lambda u: 0.007 + 0.004 * u * (1 - u ** 8),
                      lambda u: (0.006 + 0.02 * math.sin(math.pi * min(1.0, u * 1.08)) ** 1.4) * (1 - u ** 8), 0.0046, False, 48),
    "navaja": lambda: (claw(0.178, -0.22, 1.5), clip_spine(0.011, 0.74, 0.003, 1.5), belly(0.0125, 0.6, 2.6, 0.003), 0.003, False, 44),
}


def sweep(pc, centres, hx, hb, hf, seg=16):
    """A body swept along centres [(z, y)] in x=0: at each, a section x half-width hx[i], y back (+y) hb[i], front hf[i]."""
    bm = pc.bm
    rings = []
    for i, (z, y) in enumerate(centres):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            sy = math.sin(a)
            ring.append(bm.verts.new(V(hx[i] * math.cos(a), y + (hb[i] if sy > 0 else hf[i]) * sy, z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            quad(bm, [a[k], a[j], b[j], b[k]])
    quad(bm, list(reversed(rings[0])))
    quad(bm, rings[-1])


def karambit_hilt():
    """After the reference: a hilt curving back from the blade, swelling between the fingers on the front, a guard at
    the blade, chequered panels, the ring (and its spur) for the forefinger at the end."""
    zs = [0.05 - 0.112 * k / 28 for k in range(29)]
    cen = [(z, 0.0 + 0.02 * ramp(-z, 0.0, 0.062) ** 1.8) for z in zs]
    hx = [0.0095 + 0.0012 * math.sin(math.pi * k / 28) for k in range(29)]
    hb = [0.0125 + 0.002 * math.sin(math.pi * k / 28) for k in range(29)]
    hf = [0.0108 + 0.0042 * max(0.0, math.cos(math.pi * z / 0.0205)) ** 2 * (1 if -0.03 < z < 0.03 else 0) + 0.008 * ramp(z, 0.036, 0.046) * (1 - ramp(z, 0.046, 0.05))
          for z in zs]
    h = Piece("black", sub=1)
    sweep(h, cen, hx, hb, hf, 18)
    pn = Piece("cord", bevel=0.0006)
    for sx in (1, -1):
        box(pn, (sx * 0.0103, 0.003, -0.012), (0.0012, 0.012, 0.04))
    rg = Piece("iron", bevel=0.0012, sub=1)
    c = (0.0, 0.03, -0.076)
    ro, ri = 0.019, 0.0135
    pts = 24
    outer = [(c[2] + ro * math.cos(2 * math.pi * k / pts), c[1] + ro * math.sin(2 * math.pi * k / pts)) for k in range(pts)]
    for k in range(pts):  # (a flat ring: quads between the outer and inner circles, both faces)
        a, b = 2 * math.pi * k / pts, 2 * math.pi * (k + 1) / pts
        q = [(ro, a), (ro, b), (ri, b), (ri, a)]
        f0 = [rg.bm.verts.new(V(-0.0042, c[1] + r * math.sin(t), c[2] + r * math.cos(t))) for r, t in q]
        f1 = [rg.bm.verts.new(V(0.0042, c[1] + r * math.sin(t), c[2] + r * math.cos(t))) for r, t in q]
        quad(rg.bm, f0)
        quad(rg.bm, list(reversed(f1)))
        quad(rg.bm, [f0[0], f0[1], f1[1], f1[0]])
        quad(rg.bm, [f0[2], f0[3], f1[3], f1[2]])
    del outer
    sp = Piece("iron", bevel=0.0008)
    extrude(sp, [(-0.086, 0.047), (-0.096, 0.059), (-0.092, 0.042)], "x", -0.0045, 0.0045)
    return [h, pn, rg, sp]


def knife(id_):
    path, ws, we, tk, double, n = BLADES[id_]()
    if id_ == "karambit":  # (its claw hooks over the back of the fist, away from the hilt's finger swells)
        p0 = path
        path = lambda u: (p0(u)[0], -p0(u)[1])  # noqa: E731
        ws, we = we, ws  # (the edge kept on the inside of the curve)
    sp, ed = path_outline(path, ws, we, n)
    out = {"blade": [blade_piece(sp, ed, tk, double)], "_info": blade_table(sp, ed)}
    if id_ == "bayonet":  # (the fuller: a dark groove down both flats)
        fl = Piece("black")
        box(fl, (0, 0.0025, 0.12), (2 * tk * 0.92, 0.0028, 0.085))
        out["blade"].append(fl)
    if id_ == "karambit":
        out["handle"] = karambit_hilt()
        return out
    out.update(hilt(id_))
    return out


KNIVES = ("dagger", "karambit", "butterfly", "bayonet", "falchion", "bowie", "kukri", "navaja")


def knife_hands():
    """The knife's fist (shut round the grip, and open: the knife tossed, spun or flipped out of it), the forearm apart."""
    a = tuple(Vector((0.25, -0.2, -0.95)).normalized())
    for c in (1.0, 0.3):
        TEMPLATES.setdefault("kfist_%.2f" % c, lambda c=c: knife_fist(0.013, a, c))
    return {"rhand": moved(Ref("kfist_1.00"), rx(math.pi / 2)),
            "open": moved(Ref("kfist_0.30"), rx(math.pi / 2)),
            "forearm": hand(0.013, (0, 0, 1), 0.45, part="kforearm")}


# ---- the throwables (models.js's: about the origin, y up, from -0.05) and the keg (its foot at 0, the top at 0.34) ----

def firepot():
    p = Piece("clay", sub=1)
    lathe(p, [(0.0, 0.0), (0.03, 0.01), (0.045, 0.06), (0.05, 0.3), (0.047, 0.55), (0.036, 0.75), (0.017, 0.86), (0.016, 0.92), (0.021, 0.96), (0.02, 1.0)],
          (0, -0.05, 0), (0, 0.05, 0), 18)
    c = Piece("cord")
    lathe(c, [(0.0185, 0.0), (0.0205, 0.5), (0.0185, 1.0)], (0, 0.033, 0), (0, 0.04, 0), 14)
    for a in (0.0, 2.1, 4.2):
        tube(c, [(math.cos(a) * 0.019, 0.036, math.sin(a) * 0.019), (math.cos(a) * 0.047, 0.0, math.sin(a) * 0.047), (math.cos(a) * 0.05, -0.03, math.sin(a) * 0.05),
                 (math.cos(a) * 0.03, -0.05, math.sin(a) * 0.03)], 0.0022, seg=6)
    tube(c, [(0, 0.05, 0), (0.01, 0.07, 0.01), (0.0, 0.085, 0.03)], 0.0035, seg=8)
    w = Piece("quilt")
    lathe(w, [(0.0, 0.0), (0.019, 0.2), (0.017, 1.0)], (0, 0.049, 0), (0, 0.056, 0), 12)
    return {"body": [p, c, w]}


def incense():
    b = Piece("brass", bevel=0.0012)
    lathe(b, [(0.0, 0.0), (0.03, 0.02), (0.045, 0.12), (0.05, 0.4), (0.049, 0.47), (0.045, 0.5)], (0, -0.05, 0), (0, 0.04, 0), 20)
    lathe(b, [(0.047, 0.0), (0.046, 0.3), (0.035, 0.7), (0.012, 0.92), (0.0, 1.0)], (0, -0.004, 0), (0, 0.04, 0), 20)
    holes = Piece("black")
    for k in range(10):
        a = 2 * math.pi * k / 10
        box(holes, (math.cos(a) * 0.0425, 0.014, math.sin(a) * 0.0425), (0.004 + 0.004 * abs(math.sin(a)), 0.009, 0.004 + 0.004 * abs(math.cos(a))))
    ch = Piece("iron")
    ring(ch, (0, 0.05, 0), 0.008, 0.0022, "z", 14)
    tube(ch, [(0, 0.04, 0), (0, 0.07, 0)], 0.0025, seg=6)
    return {"body": [b, holes, ch]}


def vial():
    g = Piece("glassb")
    lathe(g, [(0.0, 0.0), (0.02, 0.01), (0.024, 0.05), (0.026, 0.5), (0.024, 0.6), (0.011, 0.75), (0.01, 0.95), (0.013, 1.0)], (0, -0.05, 0), (0, 0.05, 0), 18)
    k = Piece("darkwood", bevel=0.0008)
    lathe(k, [(0.0105, 0.0), (0.012, 0.6), (0.0115, 1.0)], (0, 0.048, 0), (0, 0.066, 0), 12)
    w = Piece("brass")
    for y in (0.044, 0.052):
        lathe(w, [(0.0112, 0.0), (0.0124, 0.5), (0.0112, 1.0)], (0, y - 0.0015, 0), (0, y + 0.0015, 0), 12)
    return {"body": [g, k, w]}


def flask():
    g = Piece("glassg")
    lathe(g, [(0.0, 0.0), (0.04, 0.02), (0.046, 0.08), (0.048, 0.4), (0.04, 0.58), (0.016, 0.72), (0.012, 0.78), (0.012, 0.98), (0.015, 1.0)], (0, -0.05, 0), (0, 0.05, 0), 20)
    r = Piece("quilt", sub=1)
    tube(r, [(0, 0.05, 0), (0.008, 0.065, 0.004), (0.018, 0.076, 0.012), (0.024, 0.07, 0.026)], 0.0065, seg=8)
    c = Piece("cord")
    lathe(c, [(0.0128, 0.0), (0.0142, 0.5), (0.0128, 1.0)], (0, 0.036, 0), (0, 0.042, 0), 12)
    return {"body": [g, r, c]}


def keg():
    """The powder keg: eighteen staves (their seams where models.js's staves paint them), four iron hoops, the head
    sunk in its chime, a bung; rope beckets at the sides."""
    st = Piece("staves")
    seams = lambda t, u: 1 - 0.012 * max(0.0, math.cos(18 * t)) ** 24  # noqa: E731
    lathe(st, [(0.165, 0.0), (0.18, 0.12), (0.192, 0.3), (0.2, 0.5), (0.192, 0.7), (0.18, 0.88), (0.165, 1.0)], (0, 0, 0), (0, 0.34, 0), 72, wob=seams,
          caps=(True, False))
    lathe(st, [(0.165, 0.0), (0.155, 1.0)], (0, 0.34, 0), (0, 0.3402, 0), 72, caps=(False, False))  # (the chime: the staves' ends, round the head)
    hd = Piece("oak", bevel=0.0)
    cyl(hd, (0, 0.322, 0), (0, 0.326, 0), 0.157, seg=36)
    lathe(hd, [(0.155, 0.0), (0.157, 1.0)], (0, 0.326, 0), (0, 0.34, 0), 36, caps=(False, False))
    bung = Piece("darkwood", bevel=0.001)
    cyl(bung, (0, 0.326, 0), (0, 0.334, 0), 0.016, 0.014, seg=14)
    hp = Piece("iron", bevel=0.001)
    for y, rr in ((0.025, 0.172), (0.085, 0.19), (0.255, 0.19), (0.315, 0.172)):
        lathe(hp, [(rr + 0.004, 0.0), (rr + 0.005, 0.5), (rr + 0.004, 1.0)], (0, y - 0.011, 0), (0, y + 0.011, 0), 48)
    rope = Piece("cord")
    for sx in (1, -1):
        tube(rope, [(sx * 0.196, 0.2, -0.035), (sx * 0.22, 0.21, -0.02), (sx * 0.225, 0.205, 0.0), (sx * 0.22, 0.21, 0.02), (sx * 0.196, 0.2, 0.035)], 0.0055, seg=8)
    lab = Piece("quilt", bevel=0.001)
    box(lab, (0, 0.17, 0.199), (0.12, 0.09, 0.004))
    return {"body": [st, hd, bung, hp, rope, lab]}


WEAPONS = {"wheellock": wheellock, "pepperbox": pepperbox, "ak47": ak47, "awp": awp,
           "arquebus": lambda: long_gun(0.86, 0.0135, True, "iron", "walnut", "match"),
           "caliver": lambda: long_gun(0.74, 0.012, False, "steel", "darkwood", "flint"),
           "blunderbuss": lambda: long_gun(0.4, 0.016, False, "brass", "walnut", "flint", flare=True),
           "repeater": lambda: crossbow(0.46, "oak", 0.3, 0.011, "horn", box_=True),
           "greatbow": lambda: crossbow(0.6, "walnut", 0.38, 0.012, "steel", glass=True, stirrup=True),
           "fist": lambda: fist(0.015), "knifehand": knife_hands,
           "firepot": firepot, "incense": incense, "vial": vial, "flask": flask, "keg": keg,
           **{"k_" + k: (lambda k=k: knife(k)) for k in KNIVES}}
MATS = sorted({"walnut", "darkwood", "oak", "blued", "steel", "iron", "black", "brass", "glove", "cuff", "sleeve", "horn", "olive", "cord", "glow", "lens", "string", "quilt", "clay", "glassb", "glassg", "staves", "blade"})


def pack(pieces, blobs, off):
    """One mesh's blocks; returns (entry, new offset)."""
    P, N, I, Mt, key = [], [], [], [], {}
    for pc in pieces:
        for ps, ns, mat in evaluate(pc):
            tri = []
            for p, n in zip(ps, ns):
                k = (round(p[0], 5), round(p[1], 5), round(p[2], 5), round(n[0], 2), round(n[1], 2), round(n[2], 2))
                if k not in key:
                    key[k] = len(P)
                    P.append(p)
                    N.append(n)
                tri.append(key[k])
            if len(set(tri)) == 3:
                I.append(tri)
                Mt.append(MATS.index(mat))
    assert len(P) < 65536, len(P)
    pb = struct.pack(f"<{len(P) * 3}h", *(round(c / POSK * 32767) for p in P for c in p))
    nb = struct.pack(f"<{len(N) * 3}b", *(max(-127, min(127, round(c * 127))) for n in N for c in n))
    ib = struct.pack(f"<{len(I) * 3}H", *(i for t in I for i in t))
    ent = {"nv": len(P), "nt": len(I)}
    for name, b in (("po", pb), ("no", nb), ("io", ib), ("mo", bytes(Mt))):
        ent[name] = off
        b += b"\0" * (-len(b) % 4)
        blobs.append(b)
        off += len(b)
    return ent, off


def export():
    blobs, meta, info, off = [], {}, {}, 0
    for wid, build in WEAPONS.items():
        meta[wid] = {}
        for part, pieces in build().items():
            if part == "_info":
                info[wid] = pieces
                continue
            if isinstance(pieces, Ref):
                meta[wid][part] = {"ref": pieces.key, "m": [round(pieces.m[r][c], 6) for r in range(3) for c in range(4)]}
                continue
            meta[wid][part], off = pack(pieces, blobs, off)
            print(f"{wid}.{part}: {meta[wid][part]['nt']} triangles")
    tpl = {}
    for k, build in TEMPLATES.items():
        tpl[k], off = pack(build(), blobs, off)
        print(f"{k}: {tpl[k]['nt']} triangles")
    hj = json.dumps({"mats": MATS, "posK": POSK, "templates": tpl, "models": meta, "info": info}, separators=(",", ":")).encode()
    hj += b" " * (-(len(hj) + 4) % 4)
    with open(OUT, "wb") as fh:
        fh.write(struct.pack("<I", len(hj)) + hj + b"".join(blobs))
    print(f"wrote {os.path.normpath(OUT)} ({os.path.getsize(OUT)} bytes)")


export()

if PREVIEW:  # each weapon from the player's side and from the right (workbench), for a look
    os.makedirs(PREVIEW, exist_ok=True)
    for wid, build in WEAPONS.items():
        for o in list(SCENE.objects):
            bpy.data.objects.remove(o)
        for part, pieces in build().items():
            if part == "_info":
                continue
            if isinstance(pieces, Ref):
                pieces = moved(TEMPLATES[pieces.key](), pieces.m)
            for pc in pieces:
                tris = evaluate(pc)
                me = bpy.data.meshes.new(part)
                vs = [Vector((p[0], -p[2], p[1])) for t, _, _ in tris for p in t]
                me.from_pydata(vs, [], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(tris))])
                me.shade_smooth()
                me.set_sharp_from_angle(angle=SMOOTH)
                ob = bpy.data.objects.new(part, me)
                ob.color = {"walnut": (0.45, 0.25, 0.15, 1), "darkwood": (0.3, 0.2, 0.13, 1), "glove": (0.35, 0.25, 0.18, 1), "sleeve": (0.2, 0.3, 0.7, 1),
                            "brass": (0.8, 0.6, 0.25, 1), "cuff": (0.5, 0.35, 0.2, 1), "horn": (0.85, 0.8, 0.65, 1), "black": (0.05, 0.05, 0.05, 1)}.get(pc.mat, (0.35, 0.36, 0.4, 1))
                SCENE.collection.objects.link(ob)
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        SCENE.collection.objects.link(cam)
        SCENE.camera = cam
        SCENE.render.engine = "BLENDER_WORKBENCH"
        SCENE.display.shading.light, SCENE.display.shading.color_type = "STUDIO", "OBJECT"
        SCENE.display.shading.show_cavity = True
        SCENE.render.resolution_x, SCENE.render.resolution_y = 900, 600
        for view, loc, rot in (("side", (-0.9, 0.12, 0.02), (90, 0, -90)), ("player", (0.02, 0.42, 0.06), (82, 0, 180 - 12))):
            cam.location = loc
            cam.rotation_euler = tuple(math.radians(a) for a in rot)
            cam.data.lens = 50 if view == "side" else 24
            SCENE.render.filepath = os.path.join(PREVIEW, f"{wid}_{view}.png")
            bpy.ops.render.render(write_still=True)
