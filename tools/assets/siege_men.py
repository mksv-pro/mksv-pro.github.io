"""Siege's men, modelled in Blender (headless) and written to public/siege/men.bin for render.js's skinned draw.

    PATH=/usr/local/bin:/usr/bin:/bin blender -b --factory-startup -P site/tools/assets/siege_men.py [-- --preview]

The body is a skin-modifier skeleton subdivided once, the head, hands, helmets (a morion for the attackers, a kettle hat
for the defenders) and the tabard turned or extruded pieces. Coordinates are models.js's model space (metres, x right,
y up, z forward); Blender's are (x, -z, y). Ten bones, the parts models.js's manParts poses, each at its rest origin
(BONES): a vertex follows its nearest bone and that bone's nearest neighbour in the tree, weighted by distance.
The arms are one bone (both reach forward to the weapon, as manParts holds them).

men.bin: u32 n, n bytes of JSON {mats, posK, bones, origins, meshes: {att|def: {nv, ni, vo, io}}}, padded to 4, then per mesh
16-byte vertices (i16 x3 position / 32767 * posK; i8 x3 normal, pad; u8 bone0, bone1, weight0 (/255), material index
into mats; 2 pad) and u16 indices.
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "siege", "men.bin")
PREVIEW = "--preview" in sys.argv


def B(p):
    """Model (x right, y up, z forward) to Blender (z up, facing -y)."""
    return Vector((p[0], -p[2], p[1]))


def M(v):
    return (v[0], v[2], -v[1])


# bone: rest origin (manParts's frames at rest: translations only), segments for the distances, neighbours
NAMES = ["pelvis", "torso", "head", "arms", "thighL", "shinL", "footL", "thighR", "shinR", "footR"]
BONES = {
    "pelvis": ((0, 0.92, 0), [((0, 0.86, 0), (0, 1.0, 0)), ((-0.1, 0.9, 0), (0.1, 0.9, 0))], ["torso", "thighL", "thighR"]),
    "torso": ((0, 0.99, 0), [((0, 1.02, 0), (0, 1.5, 0)), ((-0.13, 1.42, 0), (0.13, 1.42, 0))], ["pelvis", "head", "arms"]),
    "head": ((0, 1.51, 0), [((0, 1.56, 0.01), (0, 1.74, 0.01))], ["torso"]),
    "arms": ((0, 1.41, 0), [((0.2, 1.41, 0), (0.17, 1.21, 0.13)), ((0.17, 1.21, 0.13), (0.06, 1.29, 0.33)),
                            ((-0.2, 1.41, 0), (-0.15, 1.22, 0.19)), ((-0.15, 1.22, 0.19), (-0.03, 1.31, 0.47))], ["torso"]),
}
for s, sx in (("L", -1), ("R", 1)):
    x = 0.1 * sx
    BONES[f"thigh{s}"] = ((x, 0.9, 0), [((x, 0.9, 0), (x, 0.46, 0.02))], ["pelvis", f"shin{s}"])
    BONES[f"shin{s}"] = ((x, 0.46, 0.02), [((x, 0.46, 0.02), (x, 0.08, 0.01))], [f"thigh{s}", f"foot{s}"])
    BONES[f"foot{s}"] = ((x, 0.08, 0.01), [((x, 0.08, 0.01), (x, 0.03, 0.17)), ((x, 0.05, -0.05), (x, 0.08, 0.01))], [f"shin{s}"])


def seg_d(p, a, b):
    a, b, p = Vector(a), Vector(b), Vector(p)
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def bone_d(p, n):
    return min(seg_d(p, a, b) for a, b in BONES[n][1])


def weigh(p, only=None):
    """The nearest bone (of `only` if given) and its nearest neighbour, weighted by inverse distance to the 6th."""
    cands = only or NAMES
    d = {n: bone_d(p, n) for n in cands}
    b0 = min(d, key=d.get)
    nb = [n for n in BONES[b0][2] if only is None or n in only]
    if not nb:
        return b0, b0, 1.0
    b1 = min(nb, key=lambda n: bone_d(p, n))
    d0, d1 = max(d[b0], 1e-4), max(bone_d(p, b1), 1e-4)
    k0, k1 = d0 ** -6, d1 ** -6
    return b0, b1, k0 / (k0 + k1)


# ---- the body: a skin-modifier skeleton (model coords, radius across x, across z) ----
SKEL = [  # name, point, (rx, rz), parent
    ("pelvis", (0, 0.93, 0), (0.15, 0.1), None),
    ("waist", (0, 1.04, 0), (0.135, 0.095), "pelvis"),
    ("chest", (0, 1.27, 0.005), (0.175, 0.11), "waist"),
    ("yoke", (0, 1.42, 0), (0.15, 0.085), "chest"),
    ("neck0", (0, 1.47, 0), (0.06, 0.06), "yoke"),
    ("neck1", (0, 1.56, 0.012), (0.05, 0.05), "neck0"),
]
for s, sx in (("L", -1), ("R", 1)):
    x = 0.1 * sx
    SKEL += [
        (f"hip{s}", (x, 0.86, 0), (0.1, 0.1), "pelvis"),
        (f"knee{s}", (x, 0.46, 0.02), (0.066, 0.07), f"hip{s}"),
        (f"calf{s}", (x, 0.3, 0.0), (0.066, 0.074), f"knee{s}"),
        (f"ankle{s}", (x, 0.09, 0.0), (0.055, 0.06), f"calf{s}"),
        (f"toe{s}", (x, 0.04, 0.17), (0.055, 0.035), f"ankle{s}"),
    ]
ARM = {"R": [(0.2, 1.41, 0), (0.17, 1.21, 0.13), (0.06, 1.29, 0.31)], "L": [(-0.2, 1.41, 0), (-0.15, 1.22, 0.19), (-0.03, 1.31, 0.45)]}
for s, (sh, el, wr) in ARM.items():
    SKEL += [(f"sh{s}", sh, (0.06, 0.06), "yoke"), (f"el{s}", el, (0.047, 0.047), f"sh{s}"), (f"wr{s}", wr, (0.038, 0.038), f"el{s}")]

bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new("skel")
idx = {n: i for i, (n, *_) in enumerate(SKEL)}
me.from_pydata([B(p) for _, p, _, _ in SKEL], [(idx[par], idx[n]) for n, _, _, par in SKEL if par], [])
body = bpy.data.objects.new("body", me)
bpy.context.scene.collection.objects.link(body)
sk = body.modifiers.new("skin", "SKIN")
sk.use_smooth_shade = True
for i, (n, p, (rx, rz), par) in enumerate(SKEL):
    sv = me.skin_vertices[0].data[i]
    sv.radius = (rx, rz)
    sv.use_root = par is None
body.modifiers.new("sub", "SUBSURF").levels = 1
dg = bpy.context.evaluated_depsgraph_get()
bm_body = bmesh.new()
bm_body.from_object(body, dg)

# ---- the other pieces, in bmesh (model coords through B) ----


def lathe(bm, prof, c, seg, phase=0.0, shape=None, cap=True):
    """Turned about the vertical through c: prof [(radius, height)], bottom to top. shape(theta) scales the radius."""
    rings = []
    for r, h in prof:
        ring = []
        for k in range(seg):
            t = phase + 2 * math.pi * k / seg
            f = shape(t, h) if shape else (1.0, 0.0)
            ring.append(bm.verts.new(B((c[0] + r * math.sin(t) * f[0], c[1] + h + f[1], c[2] + r * math.cos(t) * f[0]))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((a[k], a[j], b[j], b[k]))
    if cap and prof[-1][0] > 1e-4:
        bm.faces.new(list(reversed(rings[-1])))
    return rings


def ellipsoid(bm, c, r, seg=10, rings=6):
    prof = [(math.sin(math.pi * k / rings), -math.cos(math.pi * k / rings)) for k in range(rings + 1)]
    vs = []
    top = bm.verts.new(B((c[0], c[1] + r[1], c[2])))
    bot = bm.verts.new(B((c[0], c[1] - r[1], c[2])))
    for s_, h in prof[1:-1]:
        ring = [bm.verts.new(B((c[0] + r[0] * s_ * math.sin(2 * math.pi * k / seg), c[1] + r[1] * h, c[2] + r[2] * s_ * math.cos(2 * math.pi * k / seg)))) for k in range(seg)]
        vs.append(ring)
    for k in range(seg):
        j = (k + 1) % seg
        bm.faces.new((bot, vs[0][j], vs[0][k]))
        bm.faces.new((top, vs[-1][k], vs[-1][j]))
    for a, b in zip(vs, vs[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((a[k], a[j], b[j], b[k]))


def box(bm, c, s):
    out = bmesh.ops.create_cube(bm, size=1.0)["verts"]
    for v in out:
        p = M(v.co)
        v.co = B((c[0] + p[0] * s[0], c[1] + p[1] * s[1], c[2] + p[2] * s[2]))


def piece(build):
    bm = bmesh.new()
    build(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def head(bm):
    ellipsoid(bm, (0, 1.625, 0.012), (0.092, 0.112, 0.1), seg=12, rings=8)


def nose(bm):
    box(bm, (0, 1.615, 0.112), (0.026, 0.04, 0.03))


def eyes(bm):
    for x in (-0.034, 0.034):
        box(bm, (x, 1.638, 0.1), (0.022, 0.012, 0.012))


def beard(bm):
    box(bm, (0, 1.57, 0.085), (0.1, 0.035, 0.05))


def hands(bm):
    for s, (_, _, wr) in ARM.items():
        d = (Vector(wr) - Vector(ARM[s][1])).normalized()
        c = Vector(wr) + d * 0.035
        ellipsoid(bm, tuple(c), (0.04, 0.05, 0.045), seg=8, rings=5)


def morion(bm):  # the attackers': a high crown, a brim swept up in front and behind, a comb
    lathe(bm, [(0.17, 0.0), (0.16, 0.012), (0.118, 0.03), (0.122, 0.09), (0.105, 0.16), (0.07, 0.2), (0.0, 0.215)], (0, 1.655, 0.01), 16,
          shape=lambda t, h: (1.0 + (0.12 if h < 0.02 else 0.0) * abs(math.cos(t)), (0.06 * abs(math.cos(t)) ** 2 if h < 0.02 else 0.0)), cap=False)
    pts = [(z, 1.68 + 0.17 * math.sqrt(max(0.0, 1 - (z / 0.12) ** 2))) for z in [-0.12 + 0.24 * k / 10 for k in range(11)]]
    vs = [(bm.verts.new(B((-0.008, y, z))), bm.verts.new(B((0.008, y, z)))) for z, y in pts]
    for (a0, a1), (b0, b1) in zip(vs, vs[1:]):
        bm.faces.new((a0, b0, b1, a1))
    # (the comb's two sides are the same quads both ways round: drawn double-sided by the shader's flip)


def kettle(bm):  # the defenders': a wide flat brim, a round crown
    lathe(bm, [(0.2, 0.0), (0.205, 0.012), (0.13, 0.03), (0.118, 0.05), (0.112, 0.12), (0.08, 0.17), (0.0, 0.185)], (0, 1.655, 0.01), 16, cap=False)


def tabard(bm):  # front and back panels over the mail, from the shoulders to mid-thigh, shoulders joined over the top
    for zs in (1, -1):
        rows = [(1.44, 0.135), (1.3, 0.175), (1.1, 0.16), (0.95, 0.17), (0.78, 0.17)]
        vs = []
        for y, hw in rows:
            z = zs * (0.122 if y > 1.2 else 0.112 if y > 1.0 else 0.125 + 0.08 * (0.95 - min(y, 0.95)))
            vs.append([bm.verts.new(B((x, y, z))) for x in (-hw, -hw * 0.33, hw * 0.33, hw)])
        for a, b in zip(vs, vs[1:]):
            for k in range(3):
                f = (a[k], a[k + 1], b[k + 1], b[k])
                bm.faces.new(f if zs > 0 else tuple(reversed(f)))


def belt(bm):
    lathe(bm, [(0.142, 0.0), (0.142, 0.04)], (0, 0.99, 0), 14, shape=lambda t, h: (1.0 if abs(math.cos(t)) < 0.5 else 1.03, 0.0), cap=False)


# per piece: material (or a function of the face's centre and its nearest bone), bones allowed (None: any)
def body_mat(c, b0):
    if b0 in ("footL", "footR") or c[1] < 0.3:
        return "boot"
    if b0.startswith(("thigh", "shin")) or b0 == "pelvis":
        return "cuff" if 0.3 <= c[1] < 0.34 else "hose"
    if b0 == "arms":
        return "mail"
    if c[1] > 1.47:
        return "skin"
    return "mail"


PIECES = {
    "body": (bm_body, body_mat, None),
    "head": (piece(head), "skin", ["head"]), "nose": (piece(nose), "skin", ["head"]), "eyes": (piece(eyes), "black", ["head"]),
    "hands": (piece(hands), "glove", ["arms"]),
    "tabard": (piece(tabard), None, ["torso", "pelvis"]),
    "belt": (piece(belt), "cuff", ["torso", "pelvis"]),
}
TEAMS = {
    "att": dict(PIECES, helm=(piece(morion), "steel", ["head"]), beard=(piece(beard), "boot", ["head"])),
    "def": dict(PIECES, helm=(piece(kettle), "steel", ["head"])),
}
MATS = ["boot", "hose", "cuff", "mail", "skin", "black", "glove", "steel", "tabardAtt", "tabardDef"]


def export(team):
    """Indexed triangles: (position, normal, bone0, bone1, weight0, material) deduplicated."""
    verts, index, key = [], [], {}
    for name, (bm, mat, only) in TEAMS[team].items():
        bm = bm.copy()
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update()
        for f in bm.faces:
            c = M(f.calc_center_median())
            fm = mat(c, weigh(c, only)[0]) if callable(mat) else mat or ("tabardAtt" if team == "att" else "tabardDef")
            smooth = name in ("body", "head", "hands", "helm")
            for lv in f.loops:
                p = M(lv.vert.co)
                n = M(lv.vert.normal if smooth else f.normal)
                b0, b1, w = weigh(p, only)
                k = (round(p[0], 4), round(p[1], 4), round(p[2], 4), round(n[0], 2), round(n[1], 2), round(n[2], 2), fm)
                if k not in key:
                    key[k] = len(verts)
                    verts.append((p, n, NAMES.index(b0), NAMES.index(b1), w, MATS.index(fm)))
                index.append(key[k])
        bm.free()
    return verts, index


POSK = 2.0
blobs, meta = [], {}
off = 0
for team in TEAMS:
    v, ix = export(team)
    vb = b"".join(struct.pack("<3h3bx4B2x", *(round(c / POSK * 32767) for c in p), *(max(-127, min(127, round(c * 127))) for c in n),
                              b0, b1, round(w * 255), m) for p, n, b0, b1, w, m in v)
    ib = struct.pack(f"<{len(ix)}H", *ix)
    ib += b"\0" * (-len(ib) % 4)
    meta[team] = {"nv": len(v), "ni": len(ix), "vo": off, "io": off + len(vb)}
    blobs += [vb, ib]
    off += len(vb) + len(ib)
    print(f"{team}: {len(v)} vertices, {len(ix) // 3} triangles")
head_json = json.dumps({"mats": MATS, "posK": POSK, "bones": NAMES, "origins": [BONES[n][0] for n in NAMES], "meshes": meta}, separators=(",", ":")).encode()
head_json += b" " * (-(len(head_json) + 4) % 4)
with open(OUT, "wb") as fh:
    fh.write(struct.pack("<I", len(head_json)) + head_json + b"".join(blobs))
print(f"wrote {os.path.normpath(OUT)} ({os.path.getsize(OUT)} bytes)")

if PREVIEW:  # a look at both, side by side (workbench), to the scratch folder given by $PREVIEW_OUT
    for i, team in enumerate(TEAMS):
        v, ix = export(team)
        pm = bpy.data.meshes.new(team)
        pm.from_pydata([B(p) + Vector((0.6 * i - 0.3, 0, 0)) for p, *_ in v], [], [tuple(ix[k:k + 3]) for k in range(0, len(ix), 3)])
        for poly in pm.polygons:
            poly.use_smooth = True
        ob = bpy.data.objects.new(team, pm)
        bpy.context.scene.collection.objects.link(ob)
    body.hide_render = True
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (1.6, -2.6, 1.3)
    cam.rotation_euler = (math.radians(82), 0, math.radians(32))
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "OBJECT"
    sc.render.resolution_x, sc.render.resolution_y = 800, 800
    sc.render.filepath = os.environ.get("PREVIEW_OUT", "/tmp/men.png")
    bpy.ops.render.render(write_still=True)
