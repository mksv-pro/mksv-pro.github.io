/* Siege's weapons in three dimensions, as the shooters of the late nineties drew them: low-poly models
   (side profiles extruded, turned pieces, tubes), rasterised in software with a depth buffer, lit per
   pixel (a key light, the room's own light, a rim, a reflection of sky and ground on the metals), the
   materials solid procedural textures (wood grain, blued steel, brass, leather), dithered to 5 bits a
   channel and outlined dark. In the hand: gloved hands and sleeves, the moves (kick, bob, reload with
   the magazine or the ramrod, inspection, the knives' own keyframes); in profile for the menus.
   Units: metres; model space x right, y up, z forward (the barrel, the blade). Loaded after weapons.js. */
(function () {
  /* ---- 3x4 matrices [r00 r01 r02 tx  r10 r11 r12 ty  r20 r21 r22 tz] ---- */
  const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
  const tr = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const rx = (t) => { const c = Math.cos(t); const s = Math.sin(t); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }; // (+t: +z turns down)
  const ry = (t) => { const c = Math.cos(t); const s = Math.sin(t); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }; // (+t: +z turns right)
  const rz = (t) => { const c = Math.cos(t); const s = Math.sin(t); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
  const sc = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
  const chain = (...ms) => ms.reduce(mul, I()); // (the last applied first)
  const ap = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
  const apN = (m, n) => [m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[4] * n[0] + m[5] * n[1] + m[6] * n[2], m[8] * n[0] + m[9] * n[1] + m[10] * n[2]];
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { const f = Math.max(0, Math.min(1, t)); return f * f * (3 - 2 * f); };

  /* ---- materials: each (x, y, z in its part's space, out) writes [r, g, b, specular, shininess, metal
     (the highlight and reflection take the colour), emissive] ---- */
  const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 1023) / 1023; }; // (an integer hash: cheap)
  /** Smooth value noise (0..1) at s cells a metre: the hash eased between its lattice points, so no square specks up close. */
  const sn = (x, y, z, s) => { x *= s; y *= s; z *= s; const i = Math.floor(x); const j = Math.floor(y); const k = Math.floor(z); const u = x - i; const v = y - j; const w = z - k;
    const fu = u * u * (3 - 2 * u); const fv = v * v * (3 - 2 * v); const fw = w * w * (3 - 2 * w); const L = (a, b, t) => a + (b - a) * t;
    const H = (di, dj, dk) => hash(i + di, j + dj, k + dk);
    return L(L(L(H(0, 0, 0), H(1, 0, 0), fu), L(H(0, 1, 0), H(1, 1, 0), fu), fv), L(L(H(0, 0, 1), H(1, 0, 1), fu), L(H(0, 1, 1), H(1, 1, 1), fu), fv), fw); };
  const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const set = (o, r, g, b, sp, sh, metal = 0, em = 0) => { o[0] = r; o[1] = g; o[2] = b; o[3] = sp; o[4] = sh; o[5] = metal; o[6] = em; };
  const wood = (base, k) => (x, y, z, o) => { // the grain runs along z, wavering; pores
    const g = Math.sin(y * 260 * k + x * 90 + Math.sin(z * 16 + y * 50) * 2.6) * 0.5 + 0.5; const pore = 1 - 0.18 * ss(0.72, 0.9, sn(x, y, z * 0.2, 700));
    const f = (0.78 + 0.3 * g * g) * pore; set(o, base[0] * f, base[1] * f, base[2] * f, 0.35, 18);
  };
  let sleeveRGB = [52, 82, 170]; let bladeAt = () => [190, 196, 206]; let bladeL = 0.17; let bladeCurve = () => 0; let bladeH = () => 0.01;
  const MATS = {
    walnut: wood([118, 56, 30], 1), oak: wood([176, 122, 70], 0.8), darkwood: wood([92, 58, 36], 1.2),
    blued: (x, y, z, o) => { const b = 0.9 + sn(x, y, z * 0.15, 600) * 0.14; set(o, 46 * b, 48 * b, 56 * b, 1, 34, 0.55); }, // (polished along the bore)
    steel: (x, y, z, o) => { const b = 0.88 + sn(x, y, z * 0.05, 2200) * 0.18; set(o, 170 * b, 174 * b, 182 * b, 1, 50, 0.8); }, // (brushed: streaks along z)
    iron: (x, y, z, o) => { const pit = (0.94 + sn(x, y, z, 60) * 0.1) * (1 - 0.12 * ss(0.7, 0.9, sn(x, y, z, 260))); set(o, 104 * pit, 100 * pit, 96 * pit, 0.7, 22, 0.55); }, // (forged: a slow mottle, faint pits)
    black: (_x, _y, _z, o) => set(o, 30, 30, 34, 0.5, 30, 0.3),
    brass: (x, y, z, o) => { const b = 0.92 + sn(x, y, z * 0.3, 500) * 0.12; set(o, 222 * b, 170 * b, 74 * b, 1, 30, 1); },
    glove: (x, y, z, o) => { const p = 0.88 + sn(x, y, z, 700) * 0.18; set(o, 66 * p, 52 * p, 44 * p, 0.35, 12); },
    olive: (x, y, z, o) => { const p = 0.9 + sn(x, y, z, 500) * 0.12; set(o, 80 * p, 88 * p, 60 * p, 0.3, 12); }, // (a modern stock's green)
    cuff: (x, y, z, o) => { const b = 0.86 + sn(x, y, z, 400) * 0.18; set(o, 58 * b, 40 * b, 30 * b, 0.45, 18); },
    sleeve: (x, y, z, o) => { // a gambeson's sleeve, quilted in diamonds
      const u = (x + z) * 34; const v = y * 34; const st = Math.abs((u + v) % 1) < 0.08 || Math.abs((u - v + 100) % 1) < 0.08 ? 0.62 : 1; const w = 0.94 + hash(Math.floor(x * 1200), Math.floor(y * 1200), Math.floor(z * 1200)) * 0.1;
      set(o, sleeveRGB[0] * st * w, sleeveRGB[1] * st * w, sleeveRGB[2] * st * w, 0.08, 6);
    },
    mail: (x, y, z, o) => { const r = (Math.floor(x * 420) + Math.floor(y * 420) + Math.floor(z * 420)) % 2 ? 1.12 : 0.78; set(o, 132 * r, 136 * r, 146 * r, 0.9, 24, 0.6); },
    horn: (_x, y, z, o) => { const s = Math.sin(z * 90 + Math.sin(y * 300) * 2) > 0.7 ? 0.7 : 1; set(o, 218 * s, 204 * s, 168 * s, 0.6, 30); },
    cord: (x, y, z, o) => { const s = Math.abs(((z * 120 + Math.atan2(y, x) / 6.283) % 1 + 1) % 1 - 0.5) < 0.12 ? 0.66 : 1; set(o, 74 * s, 50 * s, 34 * s, 0.15, 8); },
    string: (_x, _y, _z, o) => set(o, 228, 218, 186, 0.1, 6),
    glow: (_x, _y, _z, o) => { const f = 0.8 + Math.random() * 0.4; set(o, 255 * f, 140 * f, 40 * f, 0, 1, 0, 1); },
    lens: (_x, _y, _z, o) => set(o, 40, 70, 120, 1.4, 80, 0, 0),
    glassb: (_x, _y, _z, o) => set(o, 90, 140, 210, 1.2, 60, 0.2),
    glassg: (_x, _y, _z, o) => set(o, 70, 150, 90, 1.2, 60, 0.2),
    clay: (x, y, z, o) => { const b = 0.9 + hash(Math.floor(x * 300), Math.floor(y * 300), Math.floor(z * 300)) * 0.15; set(o, 176 * b, 92 * b, 54 * b, 0.15, 8); },
    quilt: (_x, y, z, o) => { const st = Math.abs((y * 30) % 1) < 0.1 || Math.abs((z * 30 + 50) % 1) < 0.1 ? 0.7 : 1; set(o, 214 * st, 196 * st, 156 * st, 0.08, 6); },
    tabardDef: (x, y, _z, o) => { const cross = Math.abs(x) < 0.03 || Math.abs(y - 0.28) < 0.03; const w = 0.92 + hash(Math.floor(x * 300), Math.floor(y * 300), 1) * 0.12; if (cross) set(o, 236 * w, 236 * w, 230 * w, 0.1, 6); else set(o, 50 * w, 78 * w, 176 * w, 0.1, 6); }, // (the defenders: a white cross on blue)
    tabardAtt: (x, y, _z, o) => { const ch = Math.abs(y - 0.2 - (0.12 - Math.abs(x)) * 0.9) < 0.028; const w = 0.92 + hash(Math.floor(x * 300), Math.floor(y * 300), 2) * 0.12; if (ch) set(o, 232 * w, 190 * w, 70 * w, 0.4, 20, 0.4); else set(o, 160 * w, 40 * w, 34 * w, 0.1, 6); }, // (the attackers: a gold chevron on red)
    hose: (x, y, z, o) => { const w = 0.9 + hash(Math.floor(x * 500), Math.floor(y * 500), Math.floor(z * 500)) * 0.15; set(o, 84 * w, 66 * w, 52 * w, 0.05, 4); },
    boot: (x, y, z, o) => { const w = 0.9 + hash(Math.floor(x * 600), Math.floor(y * 600), Math.floor(z * 600)) * 0.12; set(o, 52 * w, 38 * w, 28 * w, 0.4, 14); },
    skin: (_x, _y, _z, o) => set(o, 222, 170, 132, 0.2, 10),
    staves: (x, y, z, o) => { const a = Math.atan2(z, x); const seam = Math.abs(((a / 6.2832) * 18 + 100) % 1 - 0.5) > 0.44; const w = 0.88 + hash(Math.floor(a * 3), Math.floor(y * 40), 3) * 0.2; set(o, (seam ? 70 : 142) * w, (seam ? 44 : 92) * w, (seam ? 26 : 50) * w, 0.2, 10); },
    straw: (x, y, z, o) => { const w = 0.75 + hash(Math.floor(x * 120), Math.floor(y * 400), Math.floor(z * 120)) * 0.4; set(o, 222 * w, 188 * w, 96 * w, 0.05, 4); },
    stone: (x, y, z, o) => { const row = Math.floor(y * 9); const joint = (y * 9) % 1 < 0.12 || ((Math.atan2(z, x) * 2 + row * 0.7 + 50) % 1) < 0.08; const w = 0.85 + hash(row, Math.floor(Math.atan2(z, x) * 2), 4) * 0.25; set(o, (joint ? 90 : 170) * w, (joint ? 86 : 162) * w, (joint ? 80 : 150) * w, 0.1, 6); },
    leaf: (x, y, z, o) => { const w = 0.6 + hash(Math.floor(x * 30), Math.floor(y * 30), Math.floor(z * 30)) * 0.55; set(o, 58 * w, 116 * w, 46 * w, 0.15, 6); },
    bark: (x, y, z, o) => { const w = 0.7 + Math.abs(Math.sin(Math.atan2(z, x) * 7 + y * 3)) * 0.35; set(o, 96 * w, 72 * w, 50 * w, 0.05, 4); },
    shingle: (x, _y, z, o) => { const w = ((Math.floor(z * 14) + Math.floor(x * 14)) % 2 ? 0.85 : 1.05) * (0.9 + hash(Math.floor(x * 14), Math.floor(z * 14), 5) * 0.15); set(o, 132 * w, 70 * w, 50 * w, 0.15, 8); },
    keg: (x, y, z, o) => { const band = Math.abs(y - 0.06) < 0.012 || Math.abs(y - 0.26) < 0.012; const a = Math.atan2(z, x); const seam = Math.abs(((a / 6.2832) * 14 + 100) % 1 - 0.5) > 0.44; set(o, band ? 60 : seam ? 54 : 104, band ? 60 : seam ? 36 : 66, band ? 66 : seam ? 22 : 38, band ? 0.8 : 0.15, 18, band ? 0.5 : 0); },
    canvas: (x, y, z, o) => { const w = 0.9 + hash(Math.floor(x * 200), Math.floor(y * 200), Math.floor(z * 200)) * 0.1; const st = Math.abs(((Math.atan2(z, x) / 6.2832) * 16 + 100) % 1 - 0.5) < 0.25; set(o, (st ? 168 : 226) * w, (st ? 46 : 214) * w, (st ? 38 : 182) * w, 0.08, 6); }, // (a pavilion's cloth: red and cream gores)
    awning: (x, _y, z, o) => { const st = Math.floor((x + z) * 4 + 100) % 2; set(o, st ? 176 : 228, st ? 52 : 216, st ? 40 : 186, 0.08, 6); },
    burlap: (x, y, z, o) => { const w = 0.85 + hash(Math.floor(x * 300), Math.floor(y * 300), Math.floor(z * 300)) * 0.2; set(o, 164 * w, 136 * w, 96 * w, 0.04, 4); },
    water: (_x, _y, _z, o) => set(o, 52, 74, 70, 1.6, 90, 0.3),
    spark: (_x, _y, _z, o) => { const f = 0.8 + Math.random() * 0.4; set(o, 255 * f, 220 * f, 120 * f, 0, 1, 0, 1); },
    blade: (_x, y, z, o) => { // the knife's finish: u along the blade, v across it (0 at the edge)
      const u = Math.max(0, Math.min(1, (z - 0.05) / bladeL)); const h = bladeH(u) || 0.001; const v = Math.max(0, Math.min(1, (y - bladeCurve(u) + h) / (2 * h)));
      const c = bladeAt(u, v); set(o, c[0], c[1], c[2], 1.3, 70, 0.75);
    },
  };
  const MATN = Object.keys(MATS); const MATF = MATN.map((k) => MATS[k]); const MID = Object.fromEntries(MATN.map((k, i) => [k, i]));

  /* ---- building: triangles into a part (positions and normals, 9 numbers a triangle each) ---- */
  function triangulate(poly) { // ear clipping; a simple polygon, either way round
    let area = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }); const sg = area > 0 ? 1 : -1;
    const idx = poly.map((_, i) => i); const out = [];
    const inT = (p, a, b, c) => { const d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]); const d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]); const d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
    for (let guard = 0; idx.length > 3 && guard < 500; guard += 1) {
      let cut = false;
      for (let i = 0; i < idx.length; i += 1) {
        const ia = idx[(i + idx.length - 1) % idx.length]; const ib = idx[i]; const ic = idx[(i + 1) % idx.length]; const a = poly[ia]; const b = poly[ib]; const c = poly[ic];
        if (((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg <= 1e-12) continue;
        if (idx.some((j) => j !== ia && j !== ib && j !== ic && inT(poly[j], a, b, c))) continue;
        out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) out.push(idx.slice());
    return out;
  }
  function builder() {
    const P = []; const N = []; const M = []; let m = I(); const stack = [];
    const b = {
      with(t, f) { stack.push(m); m = mul(m, t); f(); m = stack.pop(); },
      tri(p0, p1, p2, mat, n0, n1, n2) {
        const q0 = ap(m, p0); const q1 = ap(m, p1); const q2 = ap(m, p2); let a; let bb; let c;
        if (n0) { a = norm(apN(m, n0)); bb = norm(apN(m, n1)); c = norm(apN(m, n2)); } else { a = bb = c = norm(cross(sub(q1, q0), sub(q2, q0))); }
        P.push(...q0, ...q1, ...q2); N.push(...a, ...bb, ...c); M.push(MID[mat]);
      },
      quad(a, bb, c, d, mat, na, nb, nc, nd) { b.tri(a, bb, c, mat, na, nb, nc); b.tri(a, c, d, mat, na, nc, nd); },
      /** A 2D profile extruded: axis 'x' takes [z, y] points, 'z' takes [x, y], 'y' takes [x, z]; from a0 to a1 along the axis. */
      extrude(poly, axis, a0, a1, mat, o = {}) {
        const pt = (p, a) => (axis === 'x' ? [a, p[1], p[0]] : axis === 'z' ? [p[0], p[1], a] : [p[0], a, p[1]]);
        const n = poly.length; const nrm2 = (i) => { const p = poly[(i + n - 1) % n]; const q = poly[(i + 1) % n]; const d = [q[0] - p[0], q[1] - p[1]]; return [d[1], -d[0]]; };
        const n3 = (v) => norm(axis === 'x' ? [0, v[1], v[0]] : axis === 'z' ? [v[0], v[1], 0] : [v[0], 0, v[1]]);
        for (let i = 0; i < n; i += 1) { const j = (i + 1) % n;
          if (o.smooth) { const ni = n3(nrm2(i)); const nj = n3(nrm2(j)); b.quad(pt(poly[i], a0), pt(poly[j], a0), pt(poly[j], a1), pt(poly[i], a1), mat, ni, nj, nj, ni); } else b.quad(pt(poly[i], a0), pt(poly[j], a0), pt(poly[j], a1), pt(poly[i], a1), mat); }
        triangulate(poly).forEach(([i, j, k]) => { b.tri(pt(poly[i], a0), pt(poly[j], a0), pt(poly[k], a0), o.cap || mat); b.tri(pt(poly[i], a1), pt(poly[k], a1), pt(poly[j], a1), o.cap || mat); });
      },
      box(c, s, mat) { const [x, y, z] = c; const [w, h, d] = s; b.extrude([[z - d / 2, y - h / 2], [z + d / 2, y - h / 2], [z + d / 2, y + h / 2], [z - d / 2, y + h / 2]], 'x', x - w / 2, x + w / 2, mat); },
      /** A turned piece about the axis p0 to p1: prof [[radius, t 0..1], ...]; seg sides (few and flat: an octagonal barrel). */
      lathe(prof, p0, p1, seg, mat, o = {}) {
        const ax = sub(p1, p0); const L = Math.hypot(...ax); const az = norm(ax); const ref = Math.abs(az[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const u = norm(cross(ref, az)); const v = cross(az, u);
        const at = (r, t, ph) => [p0[0] + ax[0] * t + (u[0] * Math.cos(ph) + v[0] * Math.sin(ph)) * r, p0[1] + ax[1] * t + (u[1] * Math.cos(ph) + v[1] * Math.sin(ph)) * r, p0[2] + ax[2] * t + (u[2] * Math.cos(ph) + v[2] * Math.sin(ph)) * r];
        const nAt = (i, ph) => { const a = prof[Math.max(0, i - 1)]; const c = prof[Math.min(prof.length - 1, i + 1)]; const dr = c[0] - a[0]; const dl = (c[1] - a[1]) * L; const l = Math.hypot(dr, dl) || 1; const rr = dl / l; const aa = -dr / l;
          return [(u[0] * Math.cos(ph) + v[0] * Math.sin(ph)) * rr + az[0] * aa, (u[1] * Math.cos(ph) + v[1] * Math.sin(ph)) * rr + az[1] * aa, (u[2] * Math.cos(ph) + v[2] * Math.sin(ph)) * rr + az[2] * aa]; };
        const ph0 = o.phase || 0;
        for (let i = 0; i + 1 < prof.length; i += 1) for (let k = 0; k < seg; k += 1) {
          const a = ph0 + (k / seg) * 6.2832; const c = ph0 + ((k + 1) / seg) * 6.2832;
          const p00 = at(prof[i][0], prof[i][1], a); const p01 = at(prof[i][0], prof[i][1], c); const p11 = at(prof[i + 1][0], prof[i + 1][1], c); const p10 = at(prof[i + 1][0], prof[i + 1][1], a);
          if (o.flat) b.quad(p00, p01, p11, p10, mat); else b.quad(p00, p01, p11, p10, mat, nAt(i, a), nAt(i, c), nAt(i + 1, c), nAt(i + 1, a));
        }
        [[0, -1], [prof.length - 1, 1]].forEach(([i, s]) => { const r = prof[i][0]; if (r < 1e-4 || o.open) return; const cc = at(0, prof[i][1], 0); for (let k = 0; k < seg; k += 1) { const a = ph0 + (k / seg) * 6.2832; const c = ph0 + ((k + 1) / seg) * 6.2832; if (s < 0) b.tri(cc, at(r, prof[i][1], c), at(r, prof[i][1], a), o.cap || mat); else b.tri(cc, at(r, prof[i][1], a), at(r, prof[i][1], c), o.cap || mat); } });
      },
      cyl(p0, p1, r0, r1, seg, mat, o) { b.lathe([[r0, 0], [r1, 1]], p0, p1, seg, mat, o); },
      sphere(c, r, seg, mat) { const prof = []; for (let k = 0; k <= seg / 2; k += 1) { const t = k / (seg / 2); prof.push([Math.sin(t * Math.PI) * r, t]); } b.lathe(prof, [c[0], c[1] - r, c[2]], [c[0], c[1] + r, c[2]], seg, mat); },
      /** A tube along a polyline (fingers, rings, a bow), rounded at the joints. */
      tube(pts, r, seg, mat, o = {}) { for (let i = 0; i + 1 < pts.length; i += 1) b.cyl(pts[i], pts[i + 1], Array.isArray(r) ? r[i] : r, Array.isArray(r) ? r[i + 1] : r, seg, mat, { open: true }); if (!o.bare) pts.forEach((p, i) => b.sphere(p, (Array.isArray(r) ? r[i] : r) * 0.98, Math.max(4, seg - 2), mat)); },
      done() { return { P: new Float32Array(P), N: new Float32Array(N), M: new Uint8Array(M), n: M.length }; },
    };
    return b;
  }
  /** A model: named parts, each built by its own function. */
  function model(f) { const parts = {}; f((name, g) => { const b = builder(); g(b); parts[name] = b.done(); }); return parts; }

  /* A gloved hand round a grip: in its own frame the grip runs along y (radius r, centred at the origin),
     the palm on the +x side, the fingers round the front (+z) to the -x side, the thumb round the back;
     the wrist, its cuff and the quilted sleeve go off along `arm` (a unit vector) for `len`. */
  function hand(b, r, arm, len = 0.5, curl = 1) {
    const R0 = r + 0.001; const R1 = r + 0.017; const arc = []; const n = 7;
    for (let k = 0; k <= n; k += 1) { const th = -2.0 + (k / n) * 2.5; arc.push([R0 * Math.cos(th), R0 * Math.sin(th)]); }
    for (let k = n; k >= 0; k -= 1) { const th = -2.0 + (k / n) * 2.5; arc.push([R1 * Math.cos(th), R1 * Math.sin(th)]); }
    b.extrude(arc, 'y', -0.044, 0.04, 'glove', { smooth: true }); // the palm and the back of the hand, round the grip's back and right
    const Rf = r + 0.0085;
    [[0.029, 1], [0.009, 1.03], [-0.011, 1], [-0.03, 0.88]].forEach(([y, l]) => {
      const pts = []; const t1 = 0.45 + 2.85 * l * curl; for (let k = 0; k <= 5; k += 1) { const th = 0.45 + ((t1 - 0.45) * k) / 5; pts.push([Rf * Math.cos(th), y, Rf * Math.sin(th)]); }
      b.tube(pts, 0.0086, 7, 'glove', { bare: true }); b.sphere(pts[5], 0.0084, 6, 'glove'); b.sphere(pts[0], 0.0095, 6, 'glove');
    });
    const Rt = r + 0.0095; b.tube([[-1.85, 0.036], [-2.4, 0.043], [-2.95, 0.043], [2.75, 0.037]].map(([th, y]) => [Rt * Math.cos(th), y, Rt * Math.sin(th)]), [0.0108, 0.0102, 0.0096, 0.009], 7, 'glove'); // the thumb
    const w0 = [R1 * 0.35, -0.04, -R1 * 0.55]; const at = (d) => [w0[0] + arm[0] * d, w0[1] + arm[1] * d, w0[2] + arm[2] * d];
    b.cyl(at(-0.01), at(0.05), 0.026, 0.03, 8, 'glove'); b.cyl(at(0.045), at(0.085), 0.034, 0.035, 8, 'cuff');
    b.lathe([[0.036, 0], [0.041, 0.3], [0.05, 1]], at(0.08), at(len), 8, 'sleeve');
  }
  // the hand's frame onto a grip: the grip's axis up (tilted back by t), or along a fore-end (the left hand, mirrored)
  const onGrip = (x, y, z, t) => chain(tr(x, y, z), rx(t));
  const armFor = (t, v) => norm(apN(rx(-t), norm(v))); // (an arm's way in the gun's space, into the hand's tilted frame)
  const onForeEnd = (x, y, z) => [0, 0, 1, x, -1, 0, 0, y, 0, 1, 0, z];
  const LARM = norm([0.55, -0.62, -0.56]);

  /* ---- the guns ---- */
  const MODELS = {};
  MODELS.ak47 = () => model((mk) => {
    mk('body', (b) => {
      b.extrude([[-0.12, 0.026], [-0.41, -0.012], [-0.415, -0.128], [-0.385, -0.13], [-0.15, -0.036], [-0.12, -0.03]], 'x', -0.019, 0.019, 'walnut'); // the stock
      b.extrude([[-0.418, -0.13], [-0.408, -0.13], [-0.403, -0.011], [-0.413, -0.012]], 'x', -0.02, 0.02, 'blued'); // its butt plate
      b.extrude([[-0.021, -0.03], [0.021, -0.03], [0.021, 0.02], [0.015, 0.033], [0, 0.038], [-0.015, 0.033], [-0.021, 0.02]], 'z', -0.13, 0.175, 'blued', { smooth: true }); // the receiver
      b.box([0, -0.012, 0.09], [0.044, 0.03, 0.06], 'blued'); // the magazine well
      b.box([0.022, 0.013, 0.03], [0.004, 0.006, 0.17], 'black'); // the ejection port's edge (the far side)
      b.box([-0.0215, 0.004, 0.09], [0.002, 0.016, 0.07], 'black'); // the magazine well's stamped dimple (the near side)
      [[-0.1, 0.02], [-0.1, -0.02], [0.04, -0.022], [0.14, -0.022], [0.16, 0.02]].forEach(([z, y]) => b.sphere([-0.0212, y, z], 0.0028, 6, 'steel')); // rivets
      b.extrude([[-0.02, 0.034], [0.17, 0.034], [0.17, 0.04], [-0.02, 0.04]], 'x', -0.017, 0.017, 'blued'); // the dust cover's lip
      b.extrude([[0.03, 0.022], [0.075, 0.016], [0.075, 0.01], [0.03, 0.016]], 'x', 0.021, 0.025, 'steel'); // the selector (the far side)
      b.box([-0.0215, -0.02, -0.02], [0.002, 0.012, 0.04], 'blued'); // the trigger pin plate
      b.extrude([[0.02, -0.03], [0.034, -0.03], [0.012, -0.14], [-0.022, -0.14], [-0.03, -0.128]], 'x', -0.016, 0.016, 'darkwood'); // the pistol grip
      b.tube([[0.05, -0.03, 0], [0.05, -0.055, 0], [0.0, -0.058, 0], [-0.02, -0.04, 0], [-0.02, -0.03, 0]].map(([z, y]) => [0, y, z]), 0.003, 5, 'blued'); // the trigger guard
      b.tube([[0, -0.03, 0.025], [0, -0.045, 0.02], [0, -0.05, 0.03]], 0.0028, 4, 'black'); // the trigger
      b.extrude([[-0.024, -0.004], [-0.022, -0.024], [-0.012, -0.034], [0.012, -0.034], [0.022, -0.024], [0.024, -0.004], [0.017, 0.012], [-0.017, 0.012]], 'z', 0.175, 0.39, 'walnut', { smooth: true }); // the lower handguard
      b.extrude([[-0.017, 0.024], [0.017, 0.024], [0.016, 0.044], [0.008, 0.052], [-0.008, 0.052], [-0.016, 0.044]], 'z', 0.2, 0.37, 'walnut', { smooth: true }); // the upper, over the gas tube
      b.box([0, 0.02, 0.385], [0.03, 0.06, 0.03], 'blued'); // the gas block
      b.cyl([0, 0.038, 0.37], [0, 0.038, 0.52], 0.0095, 0.0095, 12, 'blued'); // the gas tube
      b.cyl([0, 0.012, 0.17], [0, 0.012, 0.62], 0.012, 0.0095, 16, 'blued'); // the barrel
      b.cyl([0, 0.012, 0.62], [0, 0.012, 0.655], 0.0115, 0.0115, 8, 'black'); // the muzzle nut
      b.box([0, 0.032, 0.6], [0.02, 0.04, 0.016], 'blued'); b.box([0, 0.058, 0.6], [0.0035, 0.018, 0.004], 'black'); // the front sight
      b.box([0, 0.046, 0.2], [0.026, 0.014, 0.04], 'blued'); b.box([0, 0.054, 0.21], [0.02, 0.006, 0.05], 'black'); // the rear sight
      b.cyl([0, -0.008, 0.4], [0, -0.008, 0.6], 0.003, 0.003, 4, 'steel'); // the cleaning rod
    });
    mk('handle', (b) => b.box([0.024, 0.016, 0.12], [0.014, 0.008, 0.012], 'steel')); // the charging handle (back with each shot)
    mk('mag', (b) => { // the curved magazine
      const back = [[0.065, -0.026], [0.07, -0.08], [0.083, -0.13], [0.102, -0.18], [0.128, -0.226]]; const front = [[0.118, -0.026], [0.125, -0.075], [0.142, -0.124], [0.165, -0.17], [0.19, -0.212]];
      b.extrude([...back, ...front.reverse()], 'x', -0.0135, 0.0135, 'blued');
      for (let k = 1; k < 4; k += 1) { const t = k / 4; const p = [lerp(0.067, 0.125, t * t), lerp(-0.03, -0.215, t)]; b.box([-0.0138, p[1], p[0] + 0.025], [0.002, 0.004, 0.05], 'steel'); }
    });
    mk('rhand', (b) => b.with(onGrip(0, -0.085, 0.007, 0.33), () => hand(b, 0.017, armFor(0.33, [0.5, -0.5, -0.7]))));
    mk('lhand', (b) => b.with(onForeEnd(0, -0.008, 0.29), () => hand(b, 0.026, LARM)));
  });
  /* The AWP (out of its century too: the cellar's other find): a green thumbhole stock and chassis, a fluted
     barrel with its brake, a long glass on two rings, the bolt (its own part: lifted, drawn, pushed and turned
     down after each shot), a box magazine. */
  MODELS.awp = () => model((mk) => {
    mk('body', (b) => {
      b.extrude([[-0.56, -0.14], [-0.56, 0.035], [-0.5, 0.04], [-0.44, 0.03], [-0.44, -0.13]], 'x', -0.021, 0.021, 'olive', { smooth: true }); // the butt
      b.box([0, -0.14, -0.565], [0.04, 0.02, 0.016], 'black'); b.extrude([[-0.575, -0.15], [-0.56, -0.15], [-0.56, 0.04], [-0.575, 0.036]], 'x', -0.022, 0.022, 'black'); // the pad
      b.extrude([[-0.44, 0.0], [-0.12, 0.006], [-0.12, 0.04], [-0.44, 0.036]], 'x', -0.02, 0.02, 'olive', { smooth: true }); // the comb
      b.extrude([[-0.44, -0.13], [-0.26, -0.11], [-0.25, -0.085], [-0.44, -0.095]], 'x', -0.019, 0.019, 'olive'); // the lower bar
      b.extrude([[-0.26, -0.11], [-0.2, -0.115], [-0.12, -0.012], [-0.15, 0.004], [-0.22, -0.085]], 'x', -0.017, 0.017, 'olive', { smooth: true }); // the grip, behind the thumbhole
      b.extrude([[-0.024, -0.008], [-0.024, -0.038], [-0.014, -0.046], [0.014, -0.046], [0.024, -0.038], [0.024, -0.008], [0.016, 0.014], [-0.016, 0.014]], 'z', -0.13, 0.42, 'olive', { smooth: true }); // the chassis and fore-end
      b.cyl([0, 0.03, -0.13], [0, 0.03, 0.12], 0.018, 0.018, 16, 'blued'); // the action
      b.box([0.0185, 0.034, 0.0], [0.002, 0.012, 0.07], 'black'); // the ejection port (the far side)
      b.lathe([[0.0125, 0], [0.0115, 0.08], [0.0095, 0.95], [0.0098, 1]], [0, 0.03, 0.12], [0, 0.03, 0.74], 16, 'blued'); // the barrel
      for (let k = 0; k < 6; k += 1) { const a = (k / 6) * 6.283; b.box([Math.cos(a) * 0.0103, 0.03 + Math.sin(a) * 0.0103, 0.42], [0.0016, 0.0016, 0.42], 'black'); } // its flutes
      b.cyl([0, 0.03, 0.74], [0, 0.03, 0.8], 0.0135, 0.0135, 12, 'black'); [0.755, 0.772].forEach((z) => b.box([0, 0.03, z], [0.03, 0.007, 0.006], 'steel')); // the brake
      b.lathe([[0.021, 0], [0.021, 0.12], [0.0155, 0.2], [0.0155, 0.62], [0.027, 0.75], [0.027, 1]], [0, 0.088, -0.17], [0, 0.088, 0.25], 16, 'black'); // the glass
      b.cyl([0, 0.088, -0.171], [0, 0.088, -0.169], 0.018, 0.018, 14, 'lens'); b.cyl([0, 0.088, 0.249], [0, 0.088, 0.251], 0.024, 0.024, 14, 'lens');
      b.cyl([0, 0.1, 0.03], [0, 0.118, 0.03], 0.009, 0.009, 10, 'black'); b.cyl([0.012, 0.088, 0.03], [0.03, 0.088, 0.03], 0.009, 0.009, 10, 'black'); // the turrets
      [-0.06, 0.09].forEach((z) => { b.box([0, 0.06, z], [0.024, 0.03, 0.02], 'black'); b.lathe([[0.0185, 0], [0.0185, 1]], [0, 0.088, z - 0.012], [0, 0.088, z + 0.012], 14, 'black', { open: true }); }); // the rings
      b.tube([[0, -0.046, -0.05], [0, -0.075, -0.035], [0, -0.075, 0.03], [0, -0.046, 0.045]], 0.0035, 6, 'black'); b.tube([[0, -0.046, 0.0], [0, -0.064, -0.004]], 0.003, 5, 'steel'); // the guard, the trigger
    });
    mk('bolt', (b) => { b.cyl([0, 0.03, -0.165], [0, 0.03, -0.128], 0.014, 0.016, 12, 'blued'); b.tube([[0.016, 0.03, -0.1], [0.04, 0.022, -0.105], [0.052, 0.012, -0.112]], 0.0035, 6, 'steel', { bare: true }); b.sphere([0.054, 0.01, -0.113], 0.009, 10, 'black'); });
    mk('mag', (b) => { b.box([0, -0.07, 0.02], [0.034, 0.05, 0.075], 'black'); b.box([0, -0.097, 0.02], [0.038, 0.008, 0.08], 'olive'); });
    mk('rhand', (b) => b.with(onGrip(0, -0.07, -0.17, 0.62), () => hand(b, 0.017, armFor(0.62, [0.5, -0.5, -0.7]))));
    mk('lhand', (b) => b.with(onForeEnd(0, -0.046, 0.28), () => hand(b, 0.026, LARM)));
  });
  /* The long guns of the century: a stock (its butt, its wrist, its fore-end under the barrel), the barrel
     (octagonal or round), bands, the lock on the near side (match: the serpentine and its glowing cord;
     flint: the cock and frizzen), the ramrod under the barrel (pulled out to reload). */
  const longGun = (o) => () => { const by = 0.02; const L = o.len; const md = model((mk) => {
    mk('body', (b) => {
      b.extrude([[-0.06, by + 0.004], [L * 0.72, by - 0.002], [L * 0.72, by - 0.016], [-0.03, -0.022], [-0.1, -0.036], [-0.17, -0.07], [-0.42, -0.125], [-0.43, -0.122], [-0.43, -0.006], [-0.4, 0.0], [-0.17, -0.006], [-0.1, 0.012]], 'x', -0.018, 0.018, o.wood); // the stock
      b.cyl([0, by, -0.08], [0, by, L], o.r * 1.1, o.r, o.oct ? 8 : 16, o.metal, { flat: o.oct, phase: o.oct ? 0.39 : 0 }); // the barrel
      if (o.flare) b.lathe([[o.r, 0], [o.r * 1.4, 0.4], [o.r * 3, 1]], [0, by, L], [0, by, L + 0.12], 12, o.metal, { open: true });
      [L * 0.25, L * 0.5].forEach((z) => b.box([0, by - 0.006, z], [0.04, 0.03, 0.012], 'brass')); // the bands
      b.box([0, by + o.r + 0.004, L - 0.02], [0.003, 0.008, 0.006], 'brass'); // the bead
      b.extrude([[-0.07, -0.004], [0.06, -0.004], [0.06, 0.03], [-0.05, 0.03]], 'x', -0.021, -0.017, 'iron'); // the lock plate (the near side)
      if (o.lock === 'match') {
        b.tube([[-0.021, -0.02, -0.05], [-0.024, 0.005, -0.035], [-0.024, 0.03, -0.02], [-0.024, 0.036, 0.0]], 0.0022, 5, 'brass'); // the serpentine
        b.tube([[-0.024, 0.036, 0.0], [-0.026, 0.034, 0.03]], 0.0018, 4, 'cord'); b.sphere([-0.026, 0.034, 0.032], 0.003, 6, 'glow'); // the match, alight
        b.box([-0.024, 0.024, 0.045], [0.012, 0.006, 0.018], 'brass'); // the pan
      } else {
        b.tube([[-0.024, 0.0, -0.04], [-0.026, 0.03, -0.035], [-0.026, 0.05, -0.02]], 0.0035, 5, 'steel'); b.box([-0.026, 0.05, -0.012], [0.006, 0.01, 0.014], 'black'); // the cock and its flint
        b.extrude([[0.0, 0.024], [0.012, 0.024], [0.012, 0.06], [0.004, 0.058]], 'x', -0.028, -0.022, 'steel'); // the frizzen
      }
      b.tube([[0, -0.03, -0.02], [0, -0.06, 0.0], [0, -0.06, 0.06], [0, -0.03, 0.08]], 0.003, 5, 'iron'); b.tube([[0, -0.03, 0.03], [0, -0.05, 0.028]], 0.003, 4, 'iron'); // the guard, the trigger
    });
    mk('rod', (b) => b.cyl([0, by - o.r - 0.006, 0.0], [0, by - o.r - 0.006, L * 0.7], 0.0035, 0.0035, 5, 'steel'));
    mk('rhand', (b) => b.with(onGrip(0, -0.022, -0.13, 0.95), () => hand(b, 0.018, armFor(0.95, [0.45, -0.45, -0.77]))));
    mk('lhand', (b) => b.with(onForeEnd(0, by - 0.018, L * 0.36), () => hand(b, 0.024, LARM)));
  }); md.info = { rodLen: L * 0.7, rodDy: o.r + 0.006, handZ: L * 0.36, handDy: 0.018 - o.r - 0.006, muzzleZ: L + (o.flare ? 0.12 : 0) }; return md; };
  MODELS.arquebus = longGun({ len: 0.86, r: 0.0135, oct: true, metal: 'iron', wood: 'walnut', lock: 'match' });
  MODELS.caliver = longGun({ len: 0.74, r: 0.012, oct: false, metal: 'steel', wood: 'darkwood', lock: 'flint' });
  MODELS.blunderbuss = longGun({ len: 0.4, r: 0.016, oct: false, metal: 'brass', wood: 'walnut', lock: 'flint', flare: true });
  /* The pistols: a bird's-head grip ending in a ball, the barrel (or six turning), the lock. */
  const pistol = (o) => () => model((mk) => {
    const by = 0.03;
    mk('body', (b) => {
      b.extrude([[-0.03, by + 0.01], [0.06, by + 0.004], [0.06, by - 0.016], [0.02, 0.0], [0.0, -0.03], [-0.04, -0.09], [-0.075, -0.1], [-0.065, -0.06], [-0.05, -0.0]], 'x', -0.014, 0.014, 'walnut');
      b.sphere([0, -0.098, -0.07], 0.022, 8, o.pommel);
      b.extrude([[-0.03, 0.0], [0.05, 0.0], [0.05, 0.035], [-0.02, 0.035]], 'x', -0.018, -0.014, 'iron'); // the lock plate
      b.tube([[0, 0.0, 0.03], [0, -0.03, 0.035], [0, -0.035, 0.0], [0, -0.02, -0.02]], 0.0028, 5, 'iron'); b.tube([[0, 0.0, 0.01], [0, -0.022, 0.012]], 0.0028, 4, 'iron');
      if (!o.pepper) { b.cyl([0, by, 0.0], [0, by, 0.3], 0.012, 0.0105, 8, 'iron', { flat: true, phase: 0.39 }); b.cyl([0, by, 0.29], [0, by, 0.31], 0.0125, 0.0125, 8, 'brass'); b.box([0, by + 0.014, 0.29], [0.003, 0.006, 0.005], 'brass');
        b.tube([[-0.018, -0.0, -0.03], [-0.02, 0.05, -0.01], [-0.02, 0.052, 0.012]], 0.003, 5, 'steel'); } // (the dog, its jaws)
      else { b.cyl([0, by, -0.005], [0, by, 0.012], 0.024, 0.024, 10, 'iron'); b.tube([[0, by + 0.024, -0.03], [0, by + 0.036, -0.02], [0, by + 0.028, 0.0]], 0.0035, 5, 'steel'); } // (the frame, the hammer)
    });
    if (o.pepper) mk('wheel', (b) => { for (let k = 0; k < 6; k += 1) { const a = (k / 6) * 6.283; b.cyl([Math.cos(a) * 0.0135, by + Math.sin(a) * 0.0135, 0.012], [Math.cos(a) * 0.0135, by + Math.sin(a) * 0.0135, 0.15], 0.0074, 0.007, 7, 'steel'); b.cyl([Math.cos(a) * 0.0135, by + Math.sin(a) * 0.0135, 0.149], [Math.cos(a) * 0.0135, by + Math.sin(a) * 0.0135, 0.151], 0.0042, 0.0042, 6, 'black'); } });
    else mk('wheel', (b) => { b.cyl([-0.021, 0.02, 0.012], [-0.017, 0.02, 0.012], 0.014, 0.014, 10, 'brass'); b.box([-0.022, 0.02, 0.012], [0.002, 0.004, 0.024], 'iron'); });
    mk('rhand', (b) => b.with(onGrip(0, -0.05, -0.037, 0.42), () => hand(b, 0.015, armFor(0.42, [0.5, -0.5, -0.7]))));
  });
  MODELS.wheellock = pistol({ pommel: 'brass' });
  MODELS.pepperbox = pistol({ pommel: 'horn', pepper: true });
  /* The crossbows: the tiller, the bow across (its string to the nut), the box of bolts on the repeater,
     the stirrup and a brass glass on the great one. */
  const crossbow = (o) => () => model((mk) => {
    const L = o.len;
    mk('body', (b) => {
      b.extrude([[-0.36, -0.12], [-0.36, -0.01], [-0.16, 0.004], [L, 0.012], [L, -0.012], [-0.02, -0.024], [-0.1, -0.036], [-0.18, -0.07]], 'x', -0.02, 0.02, o.wood);
      if (o.box) b.extrude([[0.02, 0.018], [0.42, 0.018], [0.42, 0.11], [0.06, 0.11]], 'x', -0.016, 0.016, 'oak');
      if (o.glass) { b.lathe([[0.016, 0], [0.013, 0.15], [0.013, 0.85], [0.019, 1]], [0, 0.07, -0.05], [0, 0.07, 0.25], 10, 'brass'); b.cyl([0, 0.07, 0.249], [0, 0.07, 0.252], 0.016, 0.016, 10, 'lens'); b.box([0, 0.045, 0.1], [0.008, 0.03, 0.04], 'brass'); }
      if (o.stirrup) b.tube([[0, 0.0, L], [0.04, -0.01, L + 0.07], [0, -0.012, L + 0.1], [-0.04, -0.01, L + 0.07], [0, 0.0, L]], 0.004, 5, 'iron');
      const pts = []; for (let k = -6; k <= 6; k += 1) { const x = (k / 6) * o.span; pts.push([x, 0.018, L - 0.03 - 0.07 * (k / 6) ** 2 + (Math.abs(k) === 6 ? 0.012 : 0)]); }
      b.tube(pts, o.prod, 6, o.prodMat);
      b.box([0, 0.024, -0.02], [0.03, 0.014, 0.03], 'iron'); // the nut
    });
    mk('string', (b) => { const z = L - 0.03 - 0.07 + 0.012; b.tube([[-o.span, 0.018, z], [0, 0.024, -0.02], [o.span, 0.018, z]], 0.0018, 4, 'string', { bare: true }); b.cyl([0, 0.03, -0.02], [0, 0.03, 0.3], 0.004, 0.004, 5, 'darkwood'); b.cyl([0, 0.03, 0.3], [0, 0.03, 0.33], 0.005, 0.0, 5, 'steel'); });
    if (o.box) mk('lever', (b) => b.tube([[0, 0.11, 0.06], [0, 0.17, -0.08], [0, 0.04, -0.12]], 0.007, 6, 'darkwood'));
    mk('rhand', (b) => b.with(onGrip(0, -0.015, -0.11, 0.95), () => hand(b, 0.019, armFor(0.95, [0.45, -0.45, -0.77]))));
    mk('lhand', (b) => b.with(onForeEnd(0, -0.006, L * 0.5), () => hand(b, 0.026, LARM)));
  });
  MODELS.repeater = crossbow({ len: 0.46, wood: 'oak', box: true, span: 0.3, prod: 0.011, prodMat: 'horn' });
  MODELS.greatbow = crossbow({ len: 0.6, wood: 'walnut', glass: true, stirrup: true, span: 0.38, prod: 0.012, prodMat: 'steel' });

  /* ---- the knives: the handle along -z, the guard, the blade along +z from 0.05 (its half-width by the
     shape, curved, single-edged with a spine or double-edged); the karambit's ring, the balisong's two
     handles ---- */
  const DOUBLE = { dagger: 1 };
  const knifeModels = {};
  function knifeModel(kn) {
    const id = kn.shapeId; if (knifeModels[id]) return knifeModels[id]; const sh = kn.shape;
    const L = 0.17 * sh.len; const curve = (u) => sh.curve * Math.sin(u * Math.PI * 0.85) * 0.03; const half = (u) => Math.max(0.0012, sh.blade(u) * 0.014);
    const md = model((mk) => {
      mk('blade', (b) => {
        // the section: single-edged, a squared spine, the flats, the grind down to the edge; double, a diamond with its ridge
        const n = 34; const t = 0.0029; const rows = [];
        for (let k = 0; k <= n; k += 1) { const u = k / n; const y = curve(u); const h = half(u) * (k === n ? 0.2 : 1); const z = 0.05 + L * u; const clip = sh.clip && u > 0.68 ? (u - 0.68) * 0.9 : 0; const tk = t * (1 - u * 0.6); const top = y + h * (0.5 - clip * 2);
          rows.push(DOUBLE[id] ? [[0, y + h, z], [tk * 0.3, y + h * 0.78, z], [tk, y, z], [tk * 0.3, y - h * 0.78, z], [0, y - h, z], [-tk * 0.3, y - h * 0.78, z], [-tk, y, z], [-tk * 0.3, y + h * 0.78, z]]
            : [[tk * 0.55, top, z], [tk, top - h * 0.08, z], [tk, y - h * 0.22, z], [tk * 0.22, y - h * 0.84, z], [0, y - h, z], [-tk * 0.22, y - h * 0.84, z], [-tk, y - h * 0.22, z], [-tk, top - h * 0.08, z], [-tk * 0.55, top, z]]); }
        for (let k = 0; k < n; k += 1) { const A = rows[k]; const B = rows[k + 1]; for (let i = 0; i < A.length; i += 1) { const j = (i + 1) % A.length; b.quad(A[i], A[j], B[j], B[i], 'blade'); } }
        const last = rows[n]; for (let i = 1; i + 1 < last.length; i += 1) b.tri(last[0], last[i], last[i + 1], 'blade');
        if (sh.fuller) b.box([0, curve(0.35) + half(0.35) * 0.1, 0.05 + L * 0.35], [0.0052, 0.003, L * 0.5], 'black');
      });
      mk('handle', (b) => {
        if (sh.fold) { b.extrude([[-0.075, -0.012], [0.05, -0.014], [0.05, 0.012], [-0.07, 0.014], [-0.08, 0.0]], 'x', -0.009, 0.009, 'horn'); b.cyl([-0.0095, 0, 0.044], [0.0095, 0, 0.044], 0.005, 0.005, 6, 'brass'); return; }
        if (id === 'butterfly') { b.box([0.0055, -0.002, -0.012], [0.007, 0.022, 0.13], 'steel'); b.cyl([-0.009, 0, 0.044], [0.009, 0, 0.044], 0.004, 0.004, 6, 'brass'); return; }
        const mat = { karambit: 'cord', kukri: 'darkwood', bowie: 'walnut', bayonet: 'black', falchion: 'walnut' }[id] || 'walnut';
        if (id === 'karambit') { b.tube([[0, 0, 0.045], [0, -0.006, -0.01], [0, -0.016, -0.055]], 0.012, 8, mat); b.tube(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * 6.283; return [0, -0.03 + Math.cos(a) * 0.017, -0.075 + Math.sin(a) * 0.017]; }), 0.0045, 6, 'steel', { bare: true }); }
        else b.lathe([[0.011, 0], [0.0135, 0.25], [0.0125, 0.7], [0.0145, 0.88], [0.012, 1]], [0, 0, 0.045], [0, 0, -0.07], 8, mat);
        if (id !== 'karambit') b.sphere([0, 0, -0.072], 0.012, 8, id === 'bowie' || id === 'falchion' ? 'brass' : 'steel'); // the pommel
        const gw = { dagger: 0.034, bayonet: 0.028, bowie: 0.03, falchion: 0.036, kukri: 0.02 }[id] || 0.018;
        b.box([0, 0, 0.047], [0.012, gw * 2, 0.007], id === 'bayonet' ? 'blued' : 'brass'); // the guard
        if (id === 'bayonet') b.tube(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * 6.283; return [Math.cos(a) * 0.011, gw + 0.002 + Math.sin(a) * 0.011, 0.047]; }), 0.0025, 5, 'blued', { bare: true });
      });
      if (id === 'butterfly') mk('h2', (b) => b.box([-0.0055, -0.002, -0.012], [0.007, 0.022, 0.13], 'steel'));
      mk('rhand', (b) => b.with(rx(Math.PI / 2), () => hand(b, 0.013, norm([0.35, -0.9, 0.2]), 0.55)));
    });
    md.info = { L, curve, half, pivot: sh.pivot === 'ring' ? [0, -0.03, -0.075] : [0, 0, 0] };
    return (knifeModels[id] = md);
  }

  /* ---- the gear, for the menus (turned pots, a vial, a flask, the gambeson, the helm, the tools) ---- */
  MODELS.firepot = () => model((mk) => mk('body', (b) => { b.lathe([[0.0, 0], [0.04, 0.05], [0.05, 0.3], [0.04, 0.75], [0.016, 0.88], [0.02, 1]], [0, -0.05, 0], [0, 0.05, 0], 12, 'clay'); b.tube([[0, 0.05, 0], [0.01, 0.07, 0.01], [0.0, 0.085, 0.03]], 0.004, 5, 'cord'); }));
  MODELS.incense = () => model((mk) => mk('body', (b) => { b.lathe([[0.0, 0], [0.045, 0.1], [0.05, 0.45], [0.03, 0.8], [0.008, 1]], [0, -0.05, 0], [0, 0.04, 0], 12, 'brass'); b.tube([[0, 0.04, 0], [0, 0.07, 0]], 0.003, 5, 'iron'); }));
  MODELS.vial = () => model((mk) => mk('body', (b) => { b.lathe([[0.0, 0], [0.024, 0.05], [0.026, 0.55], [0.01, 0.75], [0.01, 1]], [0, -0.05, 0], [0, 0.05, 0], 10, 'glassb'); b.cyl([0, 0.05, 0], [0, 0.065, 0], 0.011, 0.012, 8, 'darkwood'); }));
  MODELS.flask = () => model((mk) => mk('body', (b) => { b.lathe([[0.0, 0], [0.045, 0.06], [0.048, 0.45], [0.014, 0.7], [0.012, 1]], [0, -0.05, 0], [0, 0.05, 0], 12, 'glassg'); b.tube([[0, 0.05, 0], [0.01, 0.07, 0.0], [0.02, 0.08, 0.01]], 0.006, 5, 'quilt'); }));
  MODELS.gambeson = () => model((mk) => mk('body', (b) => { b.extrude([[-0.05, -0.06], [0.05, -0.06], [0.055, 0.03], [0.09, 0.02], [0.1, 0.035], [0.05, 0.06], [0.02, 0.055], [0, 0.045], [-0.02, 0.055], [-0.05, 0.06], [-0.1, 0.035], [-0.09, 0.02], [-0.055, 0.03]], 'x', -0.02, 0.02, 'quilt'); }));
  MODELS.helm = () => model((mk) => mk('body', (b) => { b.lathe([[0.075, 0], [0.072, 0.08], [0.05, 0.16], [0.05, 0.5], [0.035, 0.8], [0.0, 1]], [0, -0.03, 0], [0, 0.06, 0], 14, 'steel'); }));
  MODELS.tools = () => model((mk) => mk('body', (b) => { b.tube([[0, -0.03, -0.08], [0, 0.0, 0.0], [0, 0.03, 0.05]], 0.005, 6, 'iron'); b.tube([[0, 0.03, -0.08], [0, 0.0, 0.0], [0, -0.025, 0.05]], 0.005, 6, 'iron'); b.cyl([0.0, 0.0, -0.1], [0, 0.0, -0.07], 0.008, 0.008, 6, 'darkwood'); }));
  /* The weapons in the hand from siege_arms.py (arms.bin), when it has come: its parts over the procedural model's (which
     keeps what it alone has: info, a rod). The world's (men's weapons, weapons lying) stay the procedural ones: low. */
  const cache = {}; const lowCache = {}; const BIN = {}; const BIN_INFO = {}; let binV = 0;
  const low = (id) => (lowCache[id] ||= MODELS[id] && MODELS[id]());
  const get = (id) => (cache[id] ||= BIN[id] ? { ...low(id), ...BIN[id] } : low(id));
  const SELF = document.currentScript && document.currentScript.src;
  if (SELF && typeof fetch === 'function') {
    fetch(new URL('../arms.bin', SELF)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => {
      const n = new DataView(ab).getUint32(0, true); const J = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))); const at = 4 + n; const k = J.posK / 32767;
      const remap = J.mats.map((m) => MID[m] ?? 0);
      const soup = (e) => { // (indexed in the file, a triangle soup here as builder() makes them)
        const pos = new Int16Array(ab, at + e.po, e.nv * 3); const nrm = new Int8Array(ab, at + e.no, e.nv * 3); const idx = new Uint16Array(ab, at + e.io, e.nt * 3); const mt = new Uint8Array(ab, at + e.mo, e.nt);
        const P = new Float32Array(e.nt * 9); const N = new Float32Array(e.nt * 9); const M = new Uint8Array(e.nt);
        for (let i = 0; i < e.nt * 3; i += 1) { const v = idx[i] * 3; for (let c = 0; c < 3; c += 1) { P[i * 3 + c] = pos[v + c] * k; N[i * 3 + c] = nrm[v + c] / 127; } }
        for (let i = 0; i < e.nt; i += 1) M[i] = remap[mt[i]];
        return { P, N, M, n: e.nt };
      };
      const tpl = Object.fromEntries(Object.entries(J.templates || {}).map(([key, e]) => [key, soup(e)]));
      const placed = (t, m) => { const P = new Float32Array(t.P.length); const N = new Float32Array(t.N.length); // (a hand put on its weapon's grip)
        for (let i = 0; i < t.P.length; i += 3) { const p = ap(m, [t.P[i], t.P[i + 1], t.P[i + 2]]); const q = apN(m, [t.N[i], t.N[i + 1], t.N[i + 2]]); P.set(p, i); N.set(q, i); }
        return { P, N, M: t.M, n: t.n }; };
      Object.entries(J.models).forEach(([id, parts]) => {
        const out = {}; Object.entries(parts).forEach(([name, e]) => { out[name] = e.ref ? placed(tpl[e.ref], e.m) : soup(e); });
        BIN[id] = out; delete cache[id];
      });
      Object.assign(BIN_INFO, J.info || {}); binV += 1; Object.keys(KNIFE_VIEW).forEach((k) => delete KNIFE_VIEW[k]);
    }).catch((e) => console.warn('siege: arms.bin', e));
  }

  /* ---- the men in the world: jointed low-poly figures (each part built about its own joint: the hips, the
     waist, the neck, the shoulders carrying the weapon, the knees); metres, feet at the origin, facing +z ---- */
  const MEN = {};
  function manModel(team) {
    if (MEN[team]) return MEN[team];
    const md = model((mk) => {
      mk('pelvis', (b) => { b.box([0, 0, 0], [0.32, 0.14, 0.2], 'hose'); b.box([0, 0.07, 0], [0.35, 0.04, 0.22], 'cuff'); b.lathe([[0.16, 0], [0.21, 1]], [0, 0.07, 0], [0, -0.16, 0], 8, 'mail', { open: true }); });
      mk('torso', (b) => { // about the waist
        b.extrude([[-0.16, 0], [0.16, 0], [0.21, 0.4], [0.15, 0.48], [-0.15, 0.48], [-0.21, 0.4]], 'z', -0.11, 0.11, team === 'def' ? 'tabardDef' : 'tabardAtt');
        b.sphere([0.2, 0.42, 0], 0.075, 6, 'mail'); b.sphere([-0.2, 0.42, 0], 0.075, 6, 'mail'); b.cyl([0, 0.46, 0], [0, 0.55, 0], 0.048, 0.048, 6, 'skin');
      });
      mk('head', (b) => { // about the neck
        b.sphere([0, 0.11, 0.01], 0.1, 8, 'skin'); b.box([0.036, 0.125, 0.094], [0.022, 0.014, 0.01], 'black'); b.box([-0.036, 0.125, 0.094], [0.022, 0.014, 0.01], 'black'); b.box([0, 0.075, 0.1], [0.05, 0.012, 0.01], 'boot');
        if (team === 'def') b.lathe([[0.21, 0], [0.2, 0.06], [0.115, 0.18], [0.115, 0.62], [0.08, 0.88], [0, 1]], [0, 0.13, 0], [0, 0.33, 0], 10, 'steel'); // (a kettle hat)
        else { b.lathe([[0.125, 0], [0.122, 0.45], [0.09, 0.82], [0, 1]], [0, 0.1, 0], [0, 0.31, 0], 10, 'steel'); b.box([0, 0.3, -0.02], [0.012, 0.05, 0.22], 'brass'); b.box([0, 0.12, -0.12], [0.2, 0.04, 0.08], 'steel'); } // (a morion, its comb)
      });
      mk('arms', (b) => { // about the shoulders' line: both reach forward to the weapon
        b.tube([[0.2, 0, 0], [0.17, -0.2, 0.13], [0.06, -0.12, 0.31]], [0.055, 0.05, 0.043], 6, 'mail'); b.sphere([0.06, -0.12, 0.33], 0.046, 6, 'glove');
        b.tube([[-0.2, 0, 0], [-0.15, -0.19, 0.19], [-0.03, -0.1, 0.45]], [0.055, 0.05, 0.043], 6, 'mail'); b.sphere([-0.03, -0.1, 0.47], 0.046, 6, 'glove');
      });
      mk('thigh', (b) => b.tube([[0, 0, 0], [0, -0.44, 0.02]], [0.075, 0.06], 6, 'hose'));
      mk('shin', (b) => b.tube([[0, 0, 0], [0, -0.38, -0.01]], [0.06, 0.048], 6, 'hose'));
      mk('foot', (b) => { b.box([0, -0.05, 0.05], [0.1, 0.1, 0.23], 'boot'); b.box([0, -0.085, 0.05], [0.104, 0.03, 0.24], 'black'); }); // (about the ankle; its sole)
    });
    return (MEN[team] = md);
  }
  // where each weapon's right hand is in its model (to put it in a man's)
  const GRIP = { awp: [0, -0.07, -0.17], ak47: [0, -0.085, 0.007], wheellock: [0, -0.05, -0.037], pepperbox: [0, -0.05, -0.037], repeater: [0, -0.015, -0.11], greatbow: [0, -0.015, -0.11] };
  const gripOf = (id) => GRIP[id] || [0, -0.022, -0.13];
  /* The props, the keg (its fuse burning down), each in metres. */
  MODELS.barrel = () => model((mk) => mk('body', (b) => { b.lathe([[0.25, 0], [0.29, 0.5], [0.25, 1]], [0, 0, 0], [0, 0.88, 0], 12, 'staves'); b.cyl([0, 0.879, 0], [0, 0.881, 0], 0.25, 0.25, 12, 'oak'); [0.12, 0.76].forEach((y) => b.lathe([[0.275, 0], [0.276, 1]], [0, y, 0], [0, y + 0.03, 0], 12, 'iron', { open: true })); }));
  MODELS.hay = () => model((mk) => mk('body', (b) => { b.box([0, 0.3, 0], [0.95, 0.6, 0.55], 'straw'); [-0.25, 0.25].forEach((x) => b.box([x, 0.3, 0], [0.025, 0.62, 0.57], 'cord')); b.box([0.1, 0.75, 0.05], [0.7, 0.3, 0.5], 'straw'); }));
  MODELS.well = () => model((mk) => mk('body', (b) => { b.lathe([[0.95, 0], [0.95, 1], [0.78, 1], [0.78, 0]], [0, 0, 0], [0, 0.85, 0], 14, 'stone'); b.cyl([0, 0.5, 0], [0, 0.52, 0], 0.78, 0.78, 14, 'black');
    [-0.85, 0.85].forEach((x) => b.box([x, 1.3, 0], [0.12, 1.1, 0.12], 'oak')); b.cyl([-0.9, 1.75, 0], [0.9, 1.75, 0], 0.06, 0.06, 6, 'oak'); b.cyl([0, 1.75, 0], [0, 1.2, 0], 0.012, 0.012, 4, 'string'); b.lathe([[0.12, 0], [0.15, 1]], [0, 1.0, 0], [0, 1.2, 0], 8, 'oak');
    b.extrude([[-1.15, 1.85], [1.15, 1.85], [0, 2.5]], 'z', -0.7, 0.7, 'shingle'); }));
  MODELS.cart = () => model((mk) => mk('body', (b) => { b.box([0, 0.75, 0], [1.1, 0.12, 1.8], 'oak'); [-0.55, 0.55].forEach((x) => b.box([x, 0.98, 0], [0.06, 0.35, 1.8], 'oak')); b.box([0, 0.98, -0.9], [1.1, 0.35, 0.06], 'oak');
    [-0.62, 0.62].forEach((x) => { b.cyl([x - 0.04, 0.5, 0.2], [x + 0.04, 0.5, 0.2], 0.5, 0.5, 12, 'darkwood'); b.cyl([x - 0.06, 0.5, 0.2], [x + 0.06, 0.5, 0.2], 0.1, 0.1, 6, 'iron'); }); [-0.4, 0.4].forEach((x) => b.cyl([x, 0.7, 0.9], [x * 0.8, 0.45, 2.1], 0.04, 0.035, 5, 'oak')); b.box([0.2, 1.0, -0.3], [0.5, 0.4, 0.5], 'straw'); }));
  MODELS.tree = () => model((mk) => mk('body', (b) => { b.lathe([[0.32, 0], [0.22, 0.15], [0.18, 0.6], [0.14, 1]], [0, 0, 0], [0, 3.4, 0], 8, 'bark'); b.tube([[0, 2.6, 0], [0.7, 3.4, 0.2]], 0.08, 5, 'bark'); b.tube([[0, 2.9, 0], [-0.6, 3.7, -0.3]], 0.07, 5, 'bark');
    [[0, 4.4, 0, 1.5], [0.9, 3.9, 0.4, 1.1], [-0.9, 4.1, -0.3, 1.15], [0.2, 3.7, -1.0, 1.0], [-0.3, 3.8, 1.0, 1.0], [0.1, 5.2, 0.1, 0.9]].forEach(([x, y, z, r]) => b.sphere([x, y, z], r, 8, 'leaf')); }));
  MODELS.keg = () => model((mk) => { mk('body', (b) => { b.lathe([[0.17, 0], [0.2, 0.5], [0.17, 1]], [0, 0, 0], [0, 0.34, 0], 10, 'keg'); b.cyl([0, 0.339, 0], [0, 0.341, 0], 0.17, 0.17, 10, 'darkwood'); b.box([0, 0.2, 0.19], [0.14, 0.1, 0.02], 'quilt'); });
    mk('fuse', (b) => b.tube([[0, 0, 0], [0.03, 0.08, 0], [0.0, 0.16, 0.03], [-0.03, 0.24, 0]], 0.008, 4, 'cord', { bare: true })); mk('spark', (b) => b.sphere([0, 0, 0], 0.022, 6, 'spark')); });

  MODELS.torch = () => model((mk) => mk('body', (b) => { b.cyl([0, -0.42, 0], [0, -0.02, 0], 0.018, 0.024, 6, 'darkwood'); b.lathe([[0.03, 0], [0.036, 0.5], [0.028, 1]], [0, -0.06, 0], [0, 0.03, 0], 7, 'cord');
    b.lathe([[0.034, 0], [0.034, 1]], [0, -0.26, 0], [0, -0.22, 0], 7, 'iron', { open: true }); b.box([0, -0.24, 0.1], [0.014, 0.014, 0.14], 'iron'); b.box([0, -0.24, 0.17], [0.08, 0.1, 0.012], 'iron'); }));
  /* The castle's and the camp's things (metres; y up): a market stall, sacks, a broken column, an altar, rubble, a
     campfire, a pavilion, a rack of spears and shields, a standard, a trough, a trebuchet. */
  MODELS.stall = () => model((mk) => mk('body', (b) => { b.box([0, 0.45, 0.1], [1.9, 0.9, 0.8], 'oak'); b.box([0, 0.92, 0.1], [2.0, 0.05, 0.9], 'darkwood');
    [[-0.95, -0.35], [0.95, -0.35], [-0.95, 0.5], [0.95, 0.5]].forEach(([x, z]) => b.box([x, 1.15, z], [0.08, 2.3, 0.08], 'darkwood'));
    b.with(chain(tr(0, 2.2, 0.05), rx(-0.32)), () => b.box([0, 0, 0], [2.2, 0.03, 1.4], 'awning'));
    [[-0.6, 0.15], [-0.3, 0.3], [0.2, 0.05], [0.55, 0.25]].forEach(([x, z], i) => (i % 2 ? b.sphere([x, 1.04, z], 0.1, 8, 'clay') : b.lathe([[0.14, 0], [0.16, 0.6], [0.12, 1]], [x, 0.95, z], [x, 1.12, z], 8, 'straw'))); }));
  MODELS.barricade = () => model((mk) => mk('body', (b) => { // (a cell's width, 2.85 m: two posts, planks nailed across a little askew, braces behind)
    [-0.94, 0.94].forEach((x) => b.box([x, 1.42, 0.05], [0.16, 2.85, 0.16], 'darkwood'));
    for (let k = 0; k < 9; k += 1) { const t = Math.sin(k * 2.3) * 0.05; const w = 0.24 + 0.05 * Math.sin(k * 1.7); b.with(chain(tr(Math.sin(k * 3.1) * 0.04, 0.2 + k * 0.3, -0.04), rz(t)), () => b.box([0, 0, 0], [2.1, w, 0.05], k % 3 === 1 ? 'darkwood' : 'oak')); }
    [[0.6, 0.7], [-0.7, 0.75]].forEach(([y, r]) => b.with(chain(tr(0, 1.2 + y * 0.4, 0.13), rz(r)), () => b.box([0, 0, 0], [2.4, 0.14, 0.07], 'darkwood'))); }));
  MODELS.sacks = () => model((mk) => mk('body', (b) => [[-0.25, 0, 0, 0.2], [0.22, 0.05, 0.1, -0.3], [0, 0.42, 0.05, 0.6]].forEach(([x, y, z, t]) => b.with(chain(tr(x, y, z), ry(t), rz(y ? 1.4 : 0)), () => b.lathe([[0.18, 0], [0.27, 0.25], [0.26, 0.7], [0.12, 0.95], [0.05, 1]], [0, 0, 0], [0, 0.62, 0], 9, 'burlap')))));
  MODELS.column = () => model((mk) => mk('body', (b) => { b.box([0, 0.15, 0], [0.8, 0.3, 0.8], 'stone'); b.lathe([[0.34, 0], [0.3, 0.06], [0.28, 0.5], [0.27, 1]], [0, 0.3, 0], [0, 3.4, 0], 12, 'stone');
    b.with(chain(tr(0.05, 3.45, 0), rz(0.35)), () => b.lathe([[0.27, 0], [0.26, 1]], [0, -0.1, 0], [0, 0.35, 0], 12, 'stone')); }));
  MODELS.grave = () => model((mk) => mk('body', (b) => { // (a headstone, its top rounded, a cross cut in relief; the mound before it)
    b.box([0, 0.42, 0.3], [0.55, 0.84, 0.13], 'stone'); b.lathe([[0.275, 0], [0.24, 0.5], [0.0, 1]], [0, 0.84, 0.3], [0, 1.0, 0.3], 8, 'stone');
    b.box([0, 0.62, 0.23], [0.07, 0.36, 0.02], 'stone'); b.box([0, 0.68, 0.23], [0.24, 0.07, 0.02], 'stone');
    b.with(chain(tr(0, 0, -0.45), sc(1, 0.35, 1)), () => b.sphere([0, 0, 0], 0.55, 8, 'burlap')); }));
  MODELS.altar = () => model((mk) => mk('body', (b) => { b.box([0, 0.47, 0], [1.6, 0.94, 0.8], 'stone'); b.box([0, 0.98, 0], [1.8, 0.1, 0.95], 'stone'); b.box([0, 1.035, 0], [1.2, 0.01, 0.5], 'quilt');
    [-0.6, 0.6].forEach((x) => { b.cyl([x, 1.03, 0], [x, 1.33, 0], 0.035, 0.03, 6, 'brass'); b.cyl([x, 1.33, 0], [x, 1.5, 0], 0.025, 0.025, 6, 'string'); b.sphere([x, 1.54, 0], 0.025, 6, 'glow'); }); }));
  MODELS.rubble = () => model((mk) => mk('body', (b) => [[0, 0.1, 0, 0.5, 0.3, 0.4, 0.3], [0.4, 0.08, 0.3, 0.35, 0.2, 0.3, 1.1], [-0.35, 0.07, 0.25, 0.3, 0.18, 0.35, 2], [0.1, 0.3, 0.1, 0.3, 0.2, 0.25, 0.7], [-0.2, 0.06, -0.4, 0.4, 0.14, 0.3, 2.6], [0.45, 0.05, -0.3, 0.25, 0.12, 0.2, 0.2]]
    .forEach(([x, y, z, w, h, d, t]) => b.with(chain(tr(x, y, z), ry(t), rx(t * 0.2)), () => b.box([0, 0, 0], [w, h, d], 'stone')))));
  MODELS.campfire = () => model((mk) => mk('body', (b) => { for (let i = 0; i < 9; i += 1) { const a = (i / 9) * 6.2832; b.sphere([Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], 0.1, 6, 'stone'); }
    [0, 1.1, 2.2].forEach((a) => b.cyl([Math.cos(a) * 0.32, 0.05, Math.sin(a) * 0.32], [-Math.cos(a) * 0.05, 0.22, -Math.sin(a) * 0.05], 0.05, 0.04, 6, 'darkwood')); b.sphere([0, 0.02, 0], 0.18, 8, 'glow');
    b.cyl([-0.75, 0.1, -0.6], [0.75, 0.1, -0.75], 0.11, 0.11, 8, 'bark'); }));
  MODELS.tent = () => model((mk) => mk('body', (b) => { b.lathe([[1.5, 0], [1.5, 0.42], [1.35, 0.48], [0.05, 0.98], [0, 1]], [0, 0, 0], [0, 3.0, 0], 12, 'canvas', { flat: true });
    b.box([0, 0.6, 1.49], [0.7, 1.2, 0.04], 'black'); b.cyl([0, 2.9, 0], [0, 4.0, 0], 0.03, 0.025, 5, 'darkwood'); b.box([0.28, 3.8, 0], [0.5, 0.3, 0.01], 'tabardAtt'); b.sphere([0, 4.02, 0], 0.05, 6, 'brass'); }));
  MODELS.rack = () => model((mk) => mk('body', (b) => { [-0.7, 0.7].forEach((x) => b.box([x, 0.8, 0], [0.08, 1.6, 0.08], 'darkwood')); b.box([0, 1.35, 0], [1.6, 0.06, 0.08], 'oak'); b.box([0, 0.35, 0], [1.6, 0.06, 0.25], 'oak');
    [-0.5, -0.25, 0, 0.25, 0.5].forEach((x, i) => { b.cyl([x, 0.36, 0.05], [x + 0.03, 2.3, -0.02], 0.02, 0.018, 5, 'oak'); b.cyl([x + 0.03, 2.3, -0.02], [x + 0.035, 2.52, -0.025], 0.035, 0.002, 4, 'iron'); if (i % 2 === 0) b.cyl([x, 0.75, 0.12], [x, 0.75, 0.16], 0.28, 0.28, 10, 'tabardAtt'); }); }));
  MODELS.standard = () => model((mk) => mk('body', (b) => { b.cyl([0, 0, 0], [0, 5.8, 0], 0.045, 0.035, 6, 'darkwood'); b.cyl([-0.05, 5.4, 0], [1.05, 5.4, 0], 0.025, 0.025, 5, 'darkwood'); b.sphere([0, 5.85, 0], 0.07, 6, 'brass');
    b.with(chain(tr(0.5, 4.6, 0), rz(Math.PI)), () => b.box([0, 0, 0], [0.95, 1.55, 0.02], 'tabardAtt')); }));
  MODELS.trough = () => model((mk) => mk('body', (b) => { b.box([0, 0.3, -0.33], [1.4, 0.6, 0.06], 'darkwood'); b.box([0, 0.3, 0.33], [1.4, 0.6, 0.06], 'darkwood'); b.box([-0.67, 0.3, 0], [0.06, 0.6, 0.66], 'darkwood'); b.box([0.67, 0.3, 0], [0.06, 0.6, 0.66], 'darkwood');
    b.box([0, 0.05, 0], [1.3, 0.1, 0.6], 'darkwood'); b.box([0, 0.5, 0], [1.3, 0.01, 0.6], 'water'); }));
  MODELS.trebuchet = () => model((mk) => mk('body', (b) => { [-0.9, 0.9].forEach((x) => { b.box([x, 0.2, 0], [0.3, 0.3, 5.0], 'darkwood'); [-1.7, 1.7].forEach((z) => b.cyl([x, 0.3, z], [x, 4.15, 0], 0.13, 0.12, 4, 'darkwood', { flat: true, phase: 0.785 })); b.cyl([x, 0.3, 0], [x, 4.15, 0], 0.12, 0.11, 4, 'darkwood', { flat: true, phase: 0.785 }); });
    [-1.6, 1.6].forEach((z) => b.box([0, 0.2, z], [2.2, 0.26, 0.26], 'darkwood')); b.cyl([-1.1, 4.1, 0], [1.1, 4.1, 0], 0.12, 0.12, 8, 'iron');
    b.with(chain(tr(0, 4.1, 0), rx(-0.95)), () => { b.box([0, 0, 1.6], [0.26, 0.3, 7.2], 'oak'); b.box([0, -0.9, -1.75], [1.3, 1.5, 1.2], 'darkwood'); [-1.3, -2.2].forEach((z) => b.box([0, -0.9, z], [1.34, 1.54, 0.08], 'iron')); b.tube([[0, 0, 5.2], [0, -1.6, 5.6], [0, -3.0, 5.0]], 0.02, 4, 'cord', { bare: true }); });
    b.sphere([0.3, 0.6, 2.2], 0.32, 8, 'stone'); b.sphere([-0.4, 0.5, 2.6], 0.28, 8, 'stone'); }));
  // a fist for holding small things (its grip along +z), the keg tools' pliers
  MODELS.fist = () => model((mk) => mk('rhand', (b) => b.with(rx(Math.PI / 2), () => hand(b, 0.015, norm([0.35, -0.9, 0.2]), 0.55))));
  MODELS.pliers = () => model((mk) => mk('body', (b) => { b.tube([[-0.012, 0, -0.08], [0.004, 0, 0.0], [0.002, 0, 0.05]], 0.004, 5, 'steel'); b.tube([[0.012, 0, -0.08], [-0.004, 0, 0.0], [-0.002, 0, 0.05]], 0.004, 5, 'steel'); b.tube([[-0.012, 0, -0.08], [-0.02, 0, -0.16]], 0.008, 5, 'tabardAtt'); b.tube([[0.012, 0, -0.08], [0.02, 0, -0.16]], 0.008, 5, 'tabardAtt'); }));

  /* ---- rasterising: a part through matrix m into the target (buf, W, H), into the shared depth buffer ---- */
  const NEAR = 0.1; let ZB = null; const box = [0, 0, 0, 0]; const mo = new Float32Array(7); // (nearer than NEAR is cut: the stock and the sleeves leave the screen as in the old shooters)
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.47) * 9);
  let light = null; // { amb [r,g,b], key [x,y,z], flash }
  let rec = null; let recFlash = 0; // (recording: drawPart lists each part and its matrix for the graphics card instead of drawing it)
  let TID = null; let KA = null; let KB = null; // (the visibility buffer: each pixel's nearest triangle and its weights; shaded once, after)
  /* The vertices of the frame in one pool (9 numbers each: the view position, the model position for the
     material, the view normal), the triangles as three indices, their material and light: no allocation a
     triangle, so no collector's pauses. */
  let VP = new Float32Array(9 * 30000); let nV = 0; let TV = new Int32Array(3 * 12000); let TM = new Uint8Array(12000); let TL = []; let nT = 0;
  const growV = (n) => { if ((nV + n) * 9 > VP.length) { const v = new Float32Array(VP.length * 2); v.set(VP); VP = v; } };
  const growT = () => { if ((nT + 1) * 3 > TV.length) { const a = new Int32Array(TV.length * 2); a.set(TV); TV = a; const m = new Uint8Array(TM.length * 2); m.set(TM); TM = m; } };
  /** Start drawing into target t (its own buffers; t.keepZ: draw against the depth already in t.ZB, the world's). */
  function begin(t) { const n = t.W * t.H; if (!t.TID || t.TID.length !== n) { if (!t.keepZ) t.ZB = new Float32Array(n); t.TID = new Int32Array(n); t.KA = new Float32Array(n); t.KB = new Float32Array(n); }
    ZB = t.ZB; TID = t.TID; KA = t.KA; KB = t.KB; if (!t.keepZ) ZB.fill(1e9); TID.fill(-1); nV = 0; nT = 0; TL.length = 0; box[0] = t.W; box[1] = t.H; box[2] = -1; box[3] = -1; }
  function shade(t, x, y, mat, lx, ly, lz, nx, ny, nz, vx, vy, vz) {
    MATF[mat](lx, ly, lz, mo); let r = mo[0]; let g = mo[1]; let b = mo[2];
    if (!mo[6]) {
      const vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1; const dx = vx / vl; const dy = vy / vl; const dz = vz / vl; let nv = nx * dx + ny * dy + nz * dz;
      if (nv > 0) { nx = -nx; ny = -ny; nz = -nz; nv = -nv; } // (lit from either side: the camera sees the face)
      const K = light.key; const nd = nx * K[0] + ny * K[1] + nz * K[2]; const dif = Math.max(0, nd * 0.75 + 0.25) * (light.kk ?? 1); // (a wrapped key light)
      const rim = Math.max(0, nx * 0.55 + ny * 0.25 + nz * 0.8) * 0.35; const A = light.amb;
      const hx = K[0] - dx; const hy = K[1] - dy; const hz = K[2] - dz; const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1; const ndh = (nx * hx + ny * hy + nz * hz) / hl;
      const q = 1 - (1 - ndh) * mo[4] * 0.25; const sp = q > 0 ? q * q * q * q * mo[3] : 0; // (the highlight: x^n, near enough, cheaper)
      const rdy = dy - 2 * nv * ny; const env = rdy > 0 ? 150 + 105 * rdy : 120 + 60 * rdy; // (the sky above, the ground below, in the metals)
      const lr = A[0] * 0.5 + dif * 0.95 + rim * A[0]; const lg = A[1] * 0.5 + dif * 0.92 + rim * A[1]; const lb = A[2] * 0.5 + dif * 0.86 + rim * A[2];
      const m = mo[5]; const e = m * 0.55; const ek = (env / 255) * e * 1.6; const fl = light.flash;
      r = r * (lr * (1 - e) + ek + fl * 0.6) + sp * (m ? r * 1.4 : 200);
      g = g * (lg * (1 - e) + ek + fl * 0.4) + sp * (m ? g * 1.4 : 200);
      b = b * (lb * (1 - e) + ek + fl * 0.15) + sp * (m ? b * 1.4 : 200);
    }
    const d = BAYER[(y & 3) * 4 + (x & 3)];
    r += d; g += d; b += d; r = r < 0 ? 0 : r > 255 ? 248 : r & 0xf8; g = g < 0 ? 0 : g > 255 ? 248 : g & 0xf8; b = b < 0 ? 0 : b > 255 ? 248 : b & 0xf8;
    t.buf[y * t.W + x] = 0xff000000 | (b << 16) | (g << 8) | r;
  }
  function raster(t, va, vb, vc, mat) { // three vertices of the pool, in the view
    const W = t.W; const H = t.H; const f = t.f; const cx = t.cx ?? W / 2; const cy = t.cy ?? H / 2; const orth = t.ortho; const P = VP;
    const a9 = va * 9; const b9 = vb * 9; const c9 = vc * 9; const Az = P[a9 + 2]; const Bz = P[b9 + 2]; const Cz = P[c9 + 2];
    const ka2 = orth || f / Az; const kb2 = orth || f / Bz; const kc2 = orth || f / Cz;
    const pax = cx + P[a9] * ka2; const pay = cy - P[a9 + 1] * ka2; const pbx = cx + P[b9] * kb2; const pby = cy - P[b9 + 1] * kb2; const pcx = cx + P[c9] * kc2; const pcy = cy - P[c9 + 1] * kc2;
    const area = (pbx - pax) * (pcy - pay) - (pby - pay) * (pcx - pax); if (area < 1e-9 && area > -1e-9) return;
    let x0 = Math.floor(Math.min(pax, pbx, pcx)); let x1 = Math.ceil(Math.max(pax, pbx, pcx)); let y0 = Math.floor(Math.min(pay, pby, pcy)); let y1 = Math.ceil(Math.max(pay, pby, pcy));
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > W - 1) x1 = W - 1; if (y1 > H - 1) y1 = H - 1; if (x0 > x1 || y0 > y1) return;
    growT(); const id = nT; TV[id * 3] = va; TV[id * 3 + 1] = vb; TV[id * 3 + 2] = vc; TM[id] = mat; TL[id] = light; nT += 1;
    const ia = orth ? 1 : 1 / Az; const ib = orth ? 1 : 1 / Bz; const ic = orth ? 1 : 1 / Cz;
    const ax = (pby - pcy) / area; const ay = (pcx - pbx) / area; const a0 = ((pbx * pcy) - (pcx * pby)) / area; // (the weights as planes over the screen)
    const bx = (pcy - pay) / area; const by = (pax - pcx) / area; const b0 = ((pcx * pay) - (pax * pcy)) / area;
    if (x0 < box[0]) box[0] = x0; if (y0 < box[1]) box[1] = y0; if (x1 > box[2]) box[2] = x1; if (y1 > box[3]) box[3] = y1;
    const cx2 = -(ax + bx); const E = -1e-6;
    for (let y = y0; y <= y1; y += 1) { // (each row from where the three weights are all >= 0 to where one turns negative: the work as the area, not the box)
      const py = y + 0.5; const A0 = a0 + ay * py; const B0 = b0 + by * py; const C0 = 1 - A0 - B0; let lo = x0; let hi = x1;
      if (ax > 0) { const v = Math.ceil((E - A0) / ax - 0.5); if (v > lo) lo = v; } else if (ax < 0) { const v = Math.floor((E - A0) / ax - 0.5); if (v < hi) hi = v; } else if (A0 < E) continue;
      if (bx > 0) { const v = Math.ceil((E - B0) / bx - 0.5); if (v > lo) lo = v; } else if (bx < 0) { const v = Math.floor((E - B0) / bx - 0.5); if (v < hi) hi = v; } else if (B0 < E) continue;
      if (cx2 > 0) { const v = Math.ceil((E - C0) / cx2 - 0.5); if (v > lo) lo = v; } else if (cx2 < 0) { const v = Math.floor((E - C0) / cx2 - 0.5); if (v < hi) hi = v; } else if (C0 < E) continue;
      if (lo > 0) lo -= 1; if (hi < W - 1) hi += 1; if (lo < x0) lo = x0; if (hi > x1) hi = x1; // (one pixel of margin each side; the test below decides)
      let wa = A0 + ax * (lo + 0.5); let wb = B0 + bx * (lo + 0.5); let o = y * W + lo;
      for (let x = lo; x <= hi; x += 1, o += 1, wa += ax, wb += bx) {
        const wc = 1 - wa - wb; if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
        const iw = wa * ia + wb * ib + wc * ic; const z = orth ? wa * Az + wb * Bz + wc * Cz : 1 / iw;
        if (z >= ZB[o]) continue; ZB[o] = z; TID[o] = id;
        if (orth) { KA[o] = wa; KB[o] = wb; } else { KA[o] = wa * ia * z; KB[o] = wb * ib * z; }
      }
    }
  }
  /** Shade each pixel once from its triangle: the attributes at its weights, then the light. */
  function resolve(t) {
    const W = t.W; const orth = t.ortho; const P = VP;
    for (let y = Math.max(0, box[1]); y <= box[3]; y += 1) for (let x = Math.max(0, box[0]); x <= box[2]; x += 1) {
      const o = y * W + x; const id = TID[o]; if (id < 0) continue; const A = TV[id * 3] * 9; const B = TV[id * 3 + 1] * 9; const C = TV[id * 3 + 2] * 9; light = TL[id]; const ka = KA[o]; const kb = KB[o]; const kc = 1 - ka - kb;
      let nx = ka * P[A + 6] + kb * P[B + 6] + kc * P[C + 6]; let ny = ka * P[A + 7] + kb * P[B + 7] + kc * P[C + 7]; let nz = ka * P[A + 8] + kb * P[B + 8] + kc * P[C + 8]; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      shade(t, x, y, TM[id], ka * P[A + 3] + kb * P[B + 3] + kc * P[C + 3], ka * P[A + 4] + kb * P[B + 4] + kc * P[C + 4], ka * P[A + 5] + kb * P[B + 5] + kc * P[C + 5], nx, ny, nz,
        orth ? 0 : ka * P[A] + kb * P[B] + kc * P[C], orth ? 0 : ka * P[A + 1] + kb * P[B + 1] + kc * P[C + 1], orth ? 1 : ZB[o]);
    }
  }
  /** Each triangle of a part through matrix m into the pool (cut at the near plane), then rasterised. */
  function drawPart(t, part, m) {
    if (!part) return;
    if (rec) { rec.push({ part, m: t.mirror ? [-m[0], -m[1], -m[2], -m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11]] : m, flash: recFlash }); return; }
    const P = part.P; const N = part.N; const mir = t.mirror ? -1 : 1; const near = t.ortho ? -1e9 : NEAR;
    const m0 = m[0] * mir; const m1 = m[1] * mir; const m2 = m[2] * mir; const m3 = m[3] * mir; const m4 = m[4]; const m5 = m[5]; const m6 = m[6]; const m7 = m[7]; const m8 = m[8]; const m9 = m[9]; const m10 = m[10]; const m11 = m[11];
    for (let k = 0; k < part.n; k += 1) {
      growV(7); const base = nV; let ins = 0;
      for (let i = 0; i < 3; i += 1) { const o = k * 9 + i * 3; const px = P[o]; const py = P[o + 1]; const pz = P[o + 2]; const nx = N[o]; const ny = N[o + 1]; const nz = N[o + 2]; const q = (base + i) * 9;
        VP[q] = m0 * px + m1 * py + m2 * pz + m3; VP[q + 1] = m4 * px + m5 * py + m6 * pz + m7; VP[q + 2] = m8 * px + m9 * py + m10 * pz + m11; VP[q + 3] = px; VP[q + 4] = py; VP[q + 5] = pz;
        VP[q + 6] = m0 * nx + m1 * ny + m2 * nz; VP[q + 7] = m4 * nx + m5 * ny + m6 * nz; VP[q + 8] = m8 * nx + m9 * ny + m10 * nz; if (VP[q + 2] >= near) ins += 1; }
      nV += 3; if (!ins) continue;
      if (ins === 3) { raster(t, base, base + 1, base + 2, part.M[k]); continue; }
      const poly = []; // (cut at the near plane: new vertices in the pool)
      for (let i = 0; i < 3; i += 1) { const a = base + i; const b = base + ((i + 1) % 3); const za = VP[a * 9 + 2]; const zb = VP[b * 9 + 2]; if (za >= near) poly.push(a);
        if ((za >= near) !== (zb >= near)) { const s2 = (near - za) / (zb - za); const q = nV * 9; for (let j = 0; j < 9; j += 1) VP[q + j] = VP[a * 9 + j] + (VP[b * 9 + j] - VP[a * 9 + j]) * s2; poly.push(nV); nV += 1; } }
      for (let i = 1; i + 1 < poly.length; i += 1) raster(t, poly[0], poly[i], poly[i + 1], part.M[k]);
    }
  }
  /** The outline: a dark pixel round what was drawn, a darker line where the depth jumps (one piece over another). */
  function outline(t) {
    const W = t.W; const H = t.H; const x0 = Math.max(1, box[0] - 1); const y0 = Math.max(1, box[1] - 1); const x1 = Math.min(W - 2, box[2] + 1); const y1 = Math.min(H - 2, box[3] + 1);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const o = y * W + x; const z = ZB[o];
      if (z >= 1e9) { if (ZB[o - 1] < 1e9 || ZB[o + 1] < 1e9 || ZB[o - W] < 1e9 || ZB[o + W] < 1e9) t.buf[o] = 0xff0a0c10; continue; }
      const zr = ZB[o + 1]; const zd = ZB[o + W];
      if ((zr < 1e9 && zr - z > z * 0.06) || (zd < 1e9 && zd - z > z * 0.06)) { const v = t.buf[o]; t.buf[o] = 0xff000000 | ((((v >> 16) & 255) * 0.45) << 16) | ((((v >> 8) & 255) * 0.45) << 8) | ((v & 255) * 0.45); }
    }
  }

  /* ---- in the hand ---- */
  // where each is held: its origin in the view [x, y, z], yaw, pitch, roll; its reload ('mag', 'ram', 'crank', 'turn'); its muzzle (model space)
  const HOLD = {
    ak47: { at: [0.17, -0.135, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.03, reload: 'mag', muzzle: [0, 0.012, 0.66], smoke: 0.15, kick: 1 },
    awp: { at: [0.17, -0.15, 0.7], yaw: -0.06, pitch: 0.0, roll: 0.03, reload: 'mag', muzzle: [0, 0.03, 0.8], smoke: 0.12, kick: 2.4, bolt: true },
    arquebus: { at: [0.17, -0.13, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.035, reload: 'ram', muzzle: [0, 0.02, 0.87], smoke: 1, kick: 1.5 },
    caliver: { at: [0.17, -0.13, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.035, reload: 'ram', muzzle: [0, 0.02, 0.75], smoke: 1, kick: 1.3 },
    blunderbuss: { at: [0.17, -0.13, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.035, reload: 'ram', muzzle: [0, 0.02, 0.53], smoke: 1.4, kick: 2 },
    wheellock: { at: [0.13, -0.115, 0.38], yaw: -0.08, pitch: 0.0, roll: 0.03, reload: 'turn', muzzle: [0, 0.03, 0.31], smoke: 0.8, kick: 1.3 },
    pepperbox: { at: [0.13, -0.115, 0.38], yaw: -0.08, pitch: 0.0, roll: 0.03, reload: 'turn', muzzle: [0, 0.03, 0.155], smoke: 0.8, kick: 1.5 },
    repeater: { at: [0.17, -0.13, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.03, reload: 'crank', muzzle: [0, 0.03, 0.34], kick: 0.6 },
    greatbow: { at: [0.17, -0.13, 0.56], yaw: -0.07, pitch: 0.0, roll: 0.03, reload: 'crank', muzzle: [0, 0.03, 0.34], kick: 1.6 },
  };
  /** A pose from keyframes [[t, {name: value}], ...] at t: each value eased between its keys (0 where unset). */
  function keys(ks, t, names) { // (a Catmull-Rom spline through the keys: the move flows through each, not stopping at it)
    let k = 0; while (k < ks.length - 2 && t > ks[k + 1][0]) k += 1;
    const i0 = Math.max(0, k - 1); const i3 = Math.min(ks.length - 1, k + 2); const [t1, b] = ks[k]; const [t2, c] = ks[Math.min(k + 1, ks.length - 1)]; const a = ks[i0][1]; const d = ks[i3][1];
    const f = t2 > t1 ? Math.min(1, Math.max(0, (t - t1) / (t2 - t1))) : 1; const f2 = f * f; const f3 = f2 * f;
    const out = {}; names.forEach((n) => { const p0 = a[n] ?? 0; const p1 = b[n] ?? 0; const p2 = c[n] ?? 0; const p3 = d[n] ?? 0;
      out[n] = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3); }); return out;
  }
  // drawing: brought up from below past its place, then settling (CS deploys so, no holster before)
  // (it keeps the gun mostly translating: tipping it about its receiver swung the stock up across the screen)
  const GUN_LOW = { x: 0.035, y: -0.3, z: -0.04, pitch: 0.3, roll: 0.45, yaw: 0.1 };
  const GUN_DRAW = [[0, GUN_LOW], [0.3, { x: -0.004, y: 0.012, z: 0.004, pitch: -0.07, roll: -0.09, yaw: -0.02 }], [0.48, { y: -0.004, pitch: 0.025, roll: 0.03 }], [0.68, { y: 0.0015, pitch: -0.008 }], [1, {}]];
  /* The knife's moves, as offsets from its hold: x, y, z (metres), yaw, pitch, roll (radians) of the fist; arc (radians:
     the whole arm turned about the shoulder, the cut's sweep, in a plane tilted down across the view); flat (the knife
     rolled in the fist), spin (turns of it, out of the fist), open (a folding blade). Light, the forehand (side -1, the
     backhand, mirrors the sweep): cocked up and out, swept across and down with the edge leading, followed through.
     Heavy: drawn back with the point up, driven forward and down to the middle, held, withdrawn. */
  /* (offsets in the view's axes about the fist: yaw turns the blade left (-) or right, pitch tips it forward (+), roll in
     the picture). The wrist's turns in the cuts searched so the edge leads (the forehand pronated far over). */
  // (CS's: the fist stays in the picture; a cut is the wrist and a short reach, no swing of the whole arm)
  const KN_LIGHT = [[0, {}], [0.14, { x: 0.025, y: 0.03, z: -0.02, yaw: 0.45, roll: 0.25 }], [0.34, { x: -0.09, y: 0.005, z: 0.06, yaw: -0.4, pitch: 0.12, roll: -0.3 }],
    [0.48, { x: -0.11, y: -0.015, z: 0.05, yaw: -0.5, pitch: 0.18, roll: -0.35 }], [0.76, { x: -0.025, yaw: -0.08 }], [1, {}]];
  const KN_BACK = [[0, {}], [0.14, { x: -0.08, y: 0.035, z: -0.01, yaw: -0.55, roll: 0.2 }], [0.34, { x: 0.03, y: 0.015, z: 0.05, yaw: -0.35, pitch: 0.1, roll: -0.8 }],
    [0.48, { x: 0.05, y: -0.005, z: 0.04, yaw: -0.3, pitch: 0.15, roll: -1.0 }], [0.76, { x: 0.01, roll: -0.15 }], [1, {}]];
  const KN_HEAVY = [[0, {}], [0.28, { x: 0.02, y: 0.025, z: -0.06, yaw: 0.55, pitch: -0.2, roll: 0.1 }], [0.45, { x: -0.06, y: 0.02, z: 0.13, yaw: 0.85, pitch: 0.08 }],
    [0.62, { x: -0.06, y: 0.018, z: 0.12, yaw: 0.85, pitch: 0.08 }], [1, {}]];
  const KN_LOW = { x: 0.06, y: -0.26, z: -0.05, pitch: 0.7, roll: -0.5 }; // (the draw's start: below the view)
  const KN_SHOW = { x: -0.02, y: 0.05, z: -0.02, yaw: 0.2, pitch: -0.35, roll: 0.25 }; // (the inspection: brought in a little, the flat to the eye)
  const KN_SHOULDER = [0.18, -0.22, -0.08]; const KN_TILT = 0.3;
  const KNC = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'arc', 'flat', 'spin', 'open'];
  /* The fist at rest (ry rx rz, low at the right): the back of the glove up and to the eye, the blade out to the left
     and a little up and forward; the karambit's, reversed, the ring at the left, the claw out at the right. */
  const KN_BASES = { '': chain(ry(-1.382), rx(-0.342), rz(1.949)), karambit: chain(ry(-1.785), rx(0.308), rz(1.989)) };
  KN_BASES.left = chain(ry(-1.922), rx(0.43), rz(2.421)); // (the left hand, open and mirrored: its back to the eye, the fingers up and in)
  const KN_AT = { '': [0, 0.025, 0], karambit: [-0.1, 0.06, -0.03], left: [-0.02, 0.02, -0.03] };
  // the knife fist's wrist (siege_arms.py's hand(0.013, (0.25, -0.2, -0.95)) turned by rx(pi/2)), and the elbow's way from it, in the view
  const KN_WRIST = [0.023, 0.072, -0.006]; const KN_ARM = norm([0.25, 0.95, -0.2]); /* (the fist's own forearm, its wrist bent) */ const KN_ELBOWS = { '': norm([0.35, -0.5, -0.8]), karambit: norm([0.3, -0.65, -0.7]), left: norm([0.45, -0.55, -0.7]) };
  /* how each knife sits in the fist: the karambit reversed, its plane through the back of the hand (the ring round the
     forefinger's root, the hilt in the three other fingers, the claw out past the little finger, curving up over the
     back) */
  const KN_GRIP = { karambit: [0, 1, 0, -0.01, 1, 0, 0, -0.008, 0, 0, -1, -0.049] };
  const KN_RING = [0, 0.03, -0.076];
  /* Joins: a move cut short (a swing over another, an inspection broken off) eases from where the hand was to the new
     move's pose over 90 ms instead of jumping. One record for the gun, one for the knife. */
  const joins = { gun: { last: null, from: null, at: -9, sw: -1, insp: -1, wid: '' }, knife: { last: null, from: null, at: -9, sw: -1, insp: -1, wid: '' } };
  function joined(J, ch, a, wid) {
    const now = a.now || 0; const cut = J.wid === wid && ((a.swing >= 0 && J.sw >= 0 && a.swing < J.sw) || (J.insp >= 0 && J.insp < 0.97 && (a.inspect ?? -1) < 0) || ((a.inspect ?? -1) >= 0 && J.insp < 0 && J.sw >= 0));
    if (cut && J.last) { J.from = J.last; J.at = now; }
    J.sw = a.swing ?? -1; J.insp = a.inspect ?? -1; J.wid = wid; let out = ch;
    if (J.from) { const k = ease((now - J.at) / 0.09); if (k >= 1 || now < J.at) J.from = null; else { out = {}; Object.keys(ch).forEach((n) => { out[n] = (J.from[n] ?? 0) + (ch[n] - (J.from[n] ?? 0)) * k; }); } }
    J.last = out; return out;
  }
  const GUN_INSPECT = [[0, {}], [0.18, { yaw: 0.18, roll: -0.75, pitch: -0.12, x: -0.04, y: 0.035, z: -0.02 }], [0.5, { yaw: 0.2, roll: -0.8, pitch: -0.12, x: -0.04, y: 0.038, z: -0.02 }], [0.68, { yaw: -0.15, pitch: -0.3, roll: 0.6, y: 0.02 }], [0.86, { yaw: -0.15, pitch: -0.3, roll: 0.6, y: 0.02 }], [1, {}]];
  const puffs = []; const trail = []; let flashAt = null; // (the powder smoke, the knife's trail, the muzzle's flash this frame: view space)
  /**
   * What the visitor holds, for the graphics card: { parts: [{ part, m (model to view: x right, y up, z forward, metres) }],
   * flash: the muzzle [x, y, z] or null, puffs: [[x, y, z, radius, alpha]], trail: [[x, y, z, alpha]] (the knife tip's way),
   * sleeve: [r, g, b] }.
   * a: { kick, bobX, bobY, sway, raise (0..1), reload (0..1, or -1), inspect (0..1, or -1), swing (0..1, or -1), heavy, side,
   *      drawT (the knife's drawing out, 0..1), flash, shots, now, team, hand }
   */
  function viewRec(wid, kn, a) {
    sleeveRGB = a.team === 'att' ? [158, 44, 36] : [52, 82, 170]; const t = { mirror: a.hand === 'left' };
    rec = []; recFlash = 0; flashAt = null;
    if (a.defuseT >= 0) viewDefuse(t, a); else if (wid === 'knife') viewKnife(t, kn, a); else if (wid === 'nade') viewNade(t, a); else if (wid === 'keg') viewKeg(t, a); else viewGun(t, wid, a);
    const parts = rec; rec = null; const now = a.now || 0;
    for (let i = puffs.length - 1; i >= 0; i -= 1) if (now - puffs[i].t > 1.6) puffs.splice(i, 1); // (the smoke drifts up and away from the muzzle)
    const pf = puffs.map((q) => { const age = Math.max(0, now - q.t); return [q.x + age * q.vx, q.y + age * 0.06, q.z + age * 0.25, (0.02 + age * 0.05) * q.s, (1 - age / 1.6) * 0.5]; });
    for (let i = trail.length - 1; i >= 0; i -= 1) if (now - trail[i][1] > 0.1 || now < trail[i][1] || a.swing < 0) trail.splice(i, 1);
    return { parts, flash: flashAt, puffs: pf, trail: trail.map(([q, at, b]) => [q, b, Math.max(0, 1 - (now - at) / 0.1)]), sleeve: sleeveRGB.slice() };
  }
  const landDip = (a) => (a.land >= 0 && a.land < 0.35 ? Math.sin((a.land / 0.35) * Math.PI) * Math.min(0.045, (a.landV || 0) * 0.007) : 0); // (a landing: the weapon dips and comes back)
  /* The gun's pose: its hold, the walk (a figure of eight on the stride, rocking with each step; lowered and canted
     at a run), breathing at rest (a slow loop), the kick (back, up, a little aside: a.kick from a spring, so it
     overshoots coming back), the landing's dip, the sway. */
  function gunMatrix(h, a, extra) {
    const kick = (a.kick || 0) * (h.kick || 1); const raise = a.raise ?? 1; const d = 1 - ease(raise); const kr = a.kickSide || 0;
    const dip = landDip(a); const t = a.now || 0; const w = a.walk || 0; const ph = a.ph || 0; const rest = 1 - Math.min(1, w * 2);
    const bx = Math.sin(ph) * 0.012 * w; const by = -Math.abs(Math.cos(ph)) * 0.011 * w - 0.012 * w * w; // (the step, and lower at a run)
    const brx = Math.sin(t * 1.1) * 0.0016 * rest; const bry = Math.sin(t * 2.2) * 0.0024 * rest; // (breathing: a slow figure of eight)
    return chain(tr(h.at[0] + (a.bobX || 0) * 0.0012 + bx + brx + extra.x, h.at[1] - (a.bobY || 0) * 0.0012 + by + bry - d * 0.22 + kick * 0.006 + extra.y - dip, h.at[2] - kick * 0.04 + extra.z),
      ry(h.yaw + (a.sway || 0) * 0.003 + extra.yaw + Math.cos(ph) * 0.02 * w + kick * 0.02 * kr),
      rx(h.pitch - kick * 0.1 + d * 0.7 + extra.pitch + (a.swayY || 0) * 0.003 + dip * 2 + 0.05 * w * w),
      rz(h.roll + extra.roll + d * 0.4 - (a.sway || 0) * 0.002 + Math.sin(ph) * 0.035 * w + 0.07 * w * w + kick * 0.05 * kr));
  }
  const M0 = chain(); // (the identity: a part where the gun has it)
  /** From the left hand's place on the fore-end to its hold on the magazine (the boxes of the magazine and of the hand's front 9 cm: the palm to the magazine's side, a little above its middle). */
  const reachs = new WeakMap();
  function magReach(md) {
    if (!md.mag || !md.lhand) return [0, -0.06, -0.2]; let r = reachs.get(md); if (r) return r;
    const mid = (P) => { const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j += 1) { lo[j] = Math.min(lo[j], P[i + j]); hi[j] = Math.max(hi[j], P[i + j]); } return [lo, hi]; };
    const [ml, mh] = mid(md.mag.P); const zt = mid(md.lhand.P)[1][2] - 0.09; const HP = []; for (let i = 0; i < md.lhand.P.length; i += 3) if (md.lhand.P[i + 2] > zt) HP.push(md.lhand.P[i], md.lhand.P[i + 1], md.lhand.P[i + 2]);
    const [hl, hh] = mid(HP); // (the hand only: its forearm runs back and down, out of the picture)
    r = [(ml[0] + mh[0]) / 2 - (hl[0] + hh[0]) / 2 - 0.01, ml[1] + (mh[1] - ml[1]) * 0.45 - (hl[1] + hh[1]) / 2, (ml[2] + mh[2]) / 2 - (hl[2] + hh[2]) / 2];
    reachs.set(md, r); return r;
  }
  function viewGun(t, wid, a) {
    const md = get(wid); const h = HOLD[wid]; if (!md || !h) return;
    const ex = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }; const NM = ['x', 'y', 'z', 'yaw', 'pitch', 'roll'];
    const addK = (k) => NM.forEach((n) => { ex[n] += k[n]; });
    if (a.inspect >= 0) addK(keys(GUN_INSPECT, a.inspect, NM));
    let boltT = -1; // (the bolt's cycle, 0..1: after a shot, at the end of a reload)
    if (a.drawK >= 0 && a.drawK < 1) { addK(keys(GUN_DRAW, a.drawK, NM)); if (h.reload === 'mag' && !h.bolt && a.drawK > 0.72) ex.z -= 0.012 * Math.sin(((a.drawK - 0.72) / 0.28) * Math.PI); a = { ...a, raise: 1 }; }
    if (h.bolt && a.reload < 0 && a.cycle > 0.1 && a.cycle < 0.95) boltT = (a.cycle - 0.1) / 0.85;
    const rl = a.reload; let mag = null; let rod = null; let lh = null; let str = null; let wheel = 0;
    if (rl >= 0) {
      const tilt = ease(rl / 0.2) * (1 - ease((rl - 0.82) / 0.18));
      if (h.reload === 'mag') { ex.roll += 0.4 * tilt; ex.pitch += 0.1 * tilt; ex.y -= 0.02 * tilt; ex.yaw += 0.1 * tilt;
        /* (the left hand goes to the magazine and takes it: from there the magazine is in the hand (contact, not two
           paths that agree); out and down, gone, a new one up, seated with a push, the hand back on the fore-end) */
        const HM = magReach(md); const reach = ease((rl - 0.04) / 0.13) * (1 - ease((rl - 0.7) / 0.14));
        const down = ease((rl - 0.18) / 0.14) * (1 - ease((rl - 0.46) / 0.16)); const seat = rl > 0.62 && rl < 0.7 ? Math.sin(((rl - 0.62) / 0.08) * Math.PI) : 0;
        const tip = 0.35 * down; const carry = chain(tr(0, -0.32 * down - 0.012 * (1 - down) * ease((rl - 0.18) / 0.06) * (rl < 0.62 ? 1 : 0) + 0.006 * seat, 0.03 * down), tr(0, -0.026, 0.065), rx(tip), tr(0, 0.026, -0.065));
        const held = rl > 0.17 && rl < 0.66; mag = held ? carry : M0; if (rl > 0.32 && rl < 0.46) mag = null; // (the old one dropped out of sight, the new one not yet up)
        lh = held ? mul(carry, tr(HM[0], HM[1], HM[2])) : tr(HM[0] * reach, HM[1] * reach, HM[2] * reach);
        ex.y += 0.005 * seat; ex.pitch -= 0.03 * seat; // (the push that seats it jolts the gun)
        if (h.bolt) { if (rl > 0.74 && rl < 0.96) boltT = (rl - 0.74) / 0.22; } else if (rl > 0.78 && rl < 0.9) ex.z -= 0.012 * Math.sin(((rl - 0.78) / 0.12) * Math.PI); // (the bolt racked)
      } else if (h.reload === 'ram') { ex.pitch -= 0.5 * tilt; ex.y -= 0.1 * tilt; ex.z += 0.06 * tilt; ex.roll += 0.35 * tilt; ex.x -= 0.07 * tilt; ex.yaw += 0.1 * tilt;
        const r1 = ease((rl - 0.18) / 0.2); const r2 = ease((rl - 0.4) / 0.22); const r3 = ease((rl - 0.66) / 0.14); const I2 = md.info; // (drawn out past the muzzle, rammed down the bore, drawn and put back)
        const dz = (I2.muzzleZ + 0.02) * r1 - (I2.rodLen * 0.7) * r2 * (1 - r3) - (I2.muzzleZ + 0.02) * r3; const dy = I2.rodDy * r1 * (1 - r3);
        rod = tr(0, dy, dz); // (the left hand holds its end, the far one)
        lh = rl > 0.12 && rl < 0.84 ? tr(0, dy + I2.handDy, dz + I2.rodLen - I2.handZ) : tr(0, -0.3 * ease((rl - 0.04) / 0.08) * (1 - ease((rl - 0.84) / 0.1)), 0);
      } else if (h.reload === 'crank') { ex.pitch += 0.22 * tilt; ex.y -= 0.07 * tilt; ex.x -= 0.05 * tilt; ex.z += 0.06 * tilt; ex.roll -= 0.3 * tilt; ex.yaw += 0.25 * tilt; // (lowered and turned, not tipped up: the stock filled the view)
        str = tr(0, 0, 0.22 * (1 - ease((rl - 0.3) / 0.45))); lh = tr(0, -0.3 * tilt, 0); }
      else { ex.roll += 0.9 * tilt; ex.pitch -= 0.3 * tilt; ex.y -= 0.03 * tilt; wheel = rl * 18; }
    }
    if (h.reload === 'crank' && rl < 0 && a.cycle < 0.25) str = tr(0, 0, 0.2 * (1 - a.cycle / 0.25));
    // the bolt worked: up (a quarter turn about the bore), back, forward, down; the gun canted towards the hand doing it
    let bolt = null; if (boltT >= 0) { const up = ease(boltT / 0.2) * (1 - ease((boltT - 0.8) / 0.2)); const back = ease((boltT - 0.2) / 0.25) * (1 - ease((boltT - 0.55) / 0.25));
      bolt = chain(tr(0, 0, -0.075 * back), tr(0, 0.03, 0), rz(1.2 * up), tr(0, -0.03, 0)); ex.roll -= 0.18 * up; ex.yaw += 0.05 * up; ex.y -= 0.01 * up; }
    const M = gunMatrix(h, a, joined(joins.gun, ex, a, wid));
    drawPart(t, md.body, M);
    if (md.bolt) drawPart(t, md.bolt, bolt ? mul(M, bolt) : M);
    if (md.handle) drawPart(t, md.handle, a.cycle < 0.07 && rl < 0 ? mul(M, tr(0, 0, -0.07 * Math.sin((a.cycle / 0.07) * Math.PI))) : M); // (the carrier runs back and home with each shot)
    if (md.mag && mag) drawPart(t, md.mag, mag === M0 ? M : mul(M, mag)); else if (md.mag && rl < 0) drawPart(t, md.mag, M);
    if (md.rod) drawPart(t, md.rod, rod ? mul(M, rod) : M);
    if (md.string) drawPart(t, md.string, str ? mul(M, str) : M);
    if (md.lever) drawPart(t, md.lever, a.cycle < 0.2 ? mul(M, chain(tr(0, 0.11, 0.06), rx(-0.5 * Math.sin((a.cycle / 0.2) * Math.PI)), tr(0, -0.11, -0.06))) : M);
    if (md.wheel) { const c = wid === 'pepperbox' ? (a.shots || 0) * (Math.PI / 3) + wheel : wheel + (a.cycle < 0.15 ? a.cycle * 40 : 0); drawPart(t, md.wheel, mul(M, wid === 'pepperbox' ? chain(tr(0, 0.03, 0), rz(c), tr(0, -0.03, 0)) : chain(tr(-0.019, 0.02, 0.012), rx(c), tr(0.019, -0.02, -0.012)))); }
    drawPart(t, md.rhand, M);
    if (md.lhand) drawPart(t, md.lhand, lh ? mul(M, lh) : M);
    if (a.flash) { const p = ap(M, h.muzzle); if (t.mirror) p[0] = -p[0]; flashAt = p; if (h.smoke) for (let k = 0; k < 3; k += 1) puffs.push({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.6) * 0.06, s: h.smoke * (0.8 + Math.random() * 0.5), t: (a.now || 0) - k * 0.03 }); }
  }
  /* A throwable in the right fist: drawn back while the button is held (the fuse lit), swung forward and let go. */
  function viewNade(t, a) {
    const id = { he: 'firepot', smoke: 'incense', flash: 'vial', fire: 'flask' }[a.nade] || 'firepot'; const pot = get(id); const fist = get('fist'); const d = 1 - ease(a.raise ?? 1);
    const wind = a.pinT >= 0 ? ease(a.pinT / 0.3) : 0; const sw = a.throwT >= 0 && a.throwT < 0.7 ? a.throwT / 0.7 : -1; const dip = landDip(a);
    let x = 0.17 + (a.bobX || 0) * 0.0012 + 0.03 * wind; let y = -0.17 - (a.bobY || 0) * 0.0012 + 0.07 * wind - d * 0.2 - dip; let z = 0.42 - 0.08 * wind; let pr = -0.55 - 0.5 * wind;
    if (sw >= 0) { const e = Math.sin(Math.min(1, sw * 1.6) * Math.PI * 0.5); x -= 0.06 * e; y += 0.1 * Math.sin(sw * Math.PI) - 0.35 * Math.max(0, sw - 0.45); z += 0.25 * e; pr += 1.3 * e; }
    const M = chain(tr(x, y, z), ry(-0.32 + (a.sway || 0) * 0.003), rx(pr + (a.swayY || 0) * 0.003), rz(-0.25));
    drawPart(t, fist.rhand, M);
    if (sw < 0 || sw < 0.22) { const P = mul(M, chain(tr(0, 0.02, 0.06), rx(-Math.PI / 2), sc(0.55))); Object.values(pot).forEach((part) => { if (part.P) drawPart(t, part, P); });
      if (wind > 0.5 && (a.nade === 'he' || a.nade === 'fire')) drawPart(t, get('keg').spark, mul(P, chain(tr(0, 0.09, 0.02), sc(0.7)))); }
  }
  /* The keg in both hands; planting: set down before you, the fuse struck alight (sparks), the hands drawn back. */
  function viewKeg(t, a) {
    const kg = get('keg'); const fist = get('fist'); const d = 1 - ease(a.raise ?? 1); const p = a.plantT >= 0 ? a.plantT : -1; const dip = landDip(a);
    const down = p >= 0 ? ease(p / 0.55) : 0; const strike = p > 0.55 ? Math.sin(((p - 0.55) / 0.45) * Math.PI * 7) : 0;
    const K = chain(tr(0.04 + (a.bobX || 0) * 0.001, -0.4 - (a.bobY || 0) * 0.001 - down * 0.22 - d * 0.25 - dip, 0.78 + down * 0.08), ry(0.25 + (a.sway || 0) * 0.002), rx(-0.15 + down * 0.25));
    drawPart(t, kg.body, K); const fz = mul(K, tr(0, 0.34, 0)); drawPart(t, kg.fuse, fz);
    if (p > 0.72) drawPart(t, kg.spark, mul(K, tr(-0.03, 0.58, 0)));
    const lift = p > 0.55 ? 1 : 0; // (the right hand goes to the fuse with the flint; the left steadies the keg)
    drawPart(t, fist.rhand, mul(K, chain(tr(0.21 - lift * 0.17, 0.18 + lift * (0.34 + strike * 0.02), 0.0), ry(-Math.PI / 2 + lift * 1.2), rx(-0.3 - lift * 0.8))));
    drawPart(t, fist.rhand, mul(K, chain(sc(-1, 1, 1), tr(0.21, 0.18 - down * 0.05, 0.0), ry(-Math.PI / 2), rx(-0.3))));
  }
  /* Defusing: the keg below and before you, its fuse burning; the tools' pliers (or bare fingers) pinch it out. */
  function viewDefuse(t, a) {
    const kg = get('keg'); const fist = get('fist'); const p = a.defuseT; const cut = Math.sin(p * Math.PI * (a.tools ? 16 : 10));
    const K = chain(tr(0.0, -0.62, 0.8), ry(0.4), rx(0.3)); drawPart(t, kg.body, K);
    const burn = Math.max(0.05, (1 - (a.burn || 0)) * (1 - p * 0.3)); drawPart(t, kg.fuse, mul(K, chain(tr(0, 0.34, 0), sc(1, burn, 1)))); if (p < 0.97) drawPart(t, kg.spark, mul(K, tr(-0.03 * burn, 0.34 + 0.24 * burn, 0)));
    const R = mul(K, chain(tr(0.07 - 0.01 * cut, 0.34 + 0.24 * burn + 0.02, -0.16), ry(-0.5), rx(-0.25))); drawPart(t, fist.rhand, R);
    if (a.tools) drawPart(t, get('pliers').body, mul(R, chain(tr(0, 0.0, 0.07), sc(1 + cut * 0.15, 1, 1))));
    drawPart(t, fist.rhand, mul(K, chain(sc(-1, 1, 1), tr(0.22, 0.16, 0), ry(-Math.PI / 2), rx(-0.2))));
  }
  /* The knife: the fist at the right, the blade forward and up. Drawn up from below, inspected (brought up before the
     eyes, then the shape's own keys: rot about the view's axis, x and y, spin, roll to show the flats, open), swung. A
     knife spun out of the grip is tossed clear of it first (up along the blade, the further the more it is turned),
     and the fist opens while it is out: nothing passes through the fingers; the karambit turns about its ring. The
     forearm is drawn apart, from the wrist towards an elbow that follows the fist by half: the wrist bends, the arm
     does not swing with every turn of the hand. */
  const KNIFE_VIEW = {};
  const knifeView = (kn) => { const md = knifeModel(kn); const B = BIN['k_' + kn.shapeId]; if (!B) return md; return (KNIFE_VIEW[kn.shapeId] ||= { ...md, ...B, info: knifeInfo(kn) }); };
  /** The blade's table (L, curve(u), half(u), tip, base): siege_arms.py's, when its blades have come, else the procedural one's. */
  function knifeInfo(kn) {
    const md = knifeModel(kn); const I = BIN_INFO['k_' + kn.shapeId]; if (!I) return { ...md.info, tip: [0, md.info.curve(1), 0.05 + md.info.L], base: [0, md.info.curve(0.35), 0.05 + md.info.L * 0.35] };
    const at = (u, j) => { const k = Math.max(0, Math.min(1, u)) * 32; const i = Math.min(31, Math.floor(k)); return I.ch[i][j] + (I.ch[i + 1][j] - I.ch[i][j]) * (k - i); };
    return { L: I.L, curve: (u) => at(u, 0), half: (u) => at(u, 1), tip: I.tip, base: I.base, pivot: md.info.pivot };
  }
  const add = (c, k, s = 1) => { Object.keys(k).forEach((n) => { c[n] = (c[n] || 0) + k[n] * s; }); return c; };
  /* The fist (M) and the elbow (E), in the view: the arm swept about the shoulder (arc), the hand turned about the
     wrist (yaw, pitch, roll), so the wrist stays on the forearm; the forearm mostly its rest's, a quarter turned with the hand. */
  function knifeArm(c, a, mirror, side, id) {
    const d = 1 - ease(a.raise ?? 1); const now = a.now || 0; const w = a.walk || 0; const ph = a.ph || 0;
    const br = Math.sin(now * 1.6) * 0.003 - landDip(a); const tl = KN_TILT * side;
    const S = chain(sc(mirror, 1, 1), tr(...KN_SHOULDER), rz(tl), ry(c.arc || 0), rz(-tl), tr(-KN_SHOULDER[0], -KN_SHOULDER[1], -KN_SHOULDER[2]));
    const o = KN_AT[id] || KN_AT['']; const B = KN_BASES[id] || KN_BASES['']; const wb = ap(B, KN_WRIST);
    const P = [0.15 + o[0] + (a.bobX || 0) * 0.0012 + c.x + Math.sin(ph) * 0.012 * w, -0.13 + o[1] - (a.bobY || 0) * 0.0012 + c.y - Math.abs(Math.cos(ph)) * 0.011 * w - d * 0.22 + br, 0.3 + o[2] + c.z - d * 0.04];
    const M = mul(chain(S, tr(P[0] + wb[0], P[1] + wb[1], P[2] + wb[2]), ry(c.yaw + (a.sway || 0) * 0.003), rx(c.pitch + d * 0.6 + (a.swayY || 0) * 0.003),
      rz(c.roll - d * 0.3 + Math.sin(ph) * 0.04 * w + Math.sin(now * 0.8) * 0.01), tr(-wb[0], -wb[1], -wb[2])), B);
    const KE = ap(S, KN_ELBOWS[id] || KN_ELBOWS['']); const S0 = ap(S, [0, 0, 0]); const A = ap(M, KN_ARM); const M0 = ap(M, [0, 0, 0]); const W = ap(M, KN_WRIST);
    const dir = norm([0, 1, 2].map((i) => (KE[i] - S0[i]) * 0.75 + (A[i] - M0[i]) * 0.25)); // (mostly the way the elbow lies at rest, a quarter the hand's own)
    return [M, W.map((v, i) => v + dir[i] * 0.32)];
  }
  function forearm(M, E) { // (the frame from the wrist towards the elbow, its up the fist's)
    const W = ap(M, KN_WRIST); const z = norm([E[0] - W[0], E[1] - W[1], E[2] - W[2]]);
    const up = [M[1], M[5], M[9]]; let x = norm([up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]);
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]); if (det < 0) x = x.map((v) => -v);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], y[0], z[0], W[0], x[1], y[1], z[1], W[1], x[2], y[2], z[2], W[2]];
  }
  function viewKnife(t, kn, a) {
    const md = knifeView(kn); const sh = kn.shape; const info = md.info.tip ? md.info : knifeInfo(kn); const KH = BIN.knifehand;
    bladeAt = kn.colour; bladeL = info.L; bladeCurve = info.curve; bladeH = info.half;
    const P = window.SIEGE_ARMS.pose; const side = a.side || 1; const ring = sh.pivot === 'ring'; const folds = sh.fold || kn.shapeId === 'butterfly';
    const G = KN_GRIP[kn.shapeId];
    const one = (mirror, lag) => {
      const c = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, arc: 0, flat: 0, spin: 0, open: 1 };
      const shape = (ps) => { c.x += ps.x * 0.0012; c.y -= ps.y * 0.0011; c.roll -= ps.rot * 0.8; c.flat += ps.roll * 1.745; c.spin += ps.spin; c.open = ps.open; }; // (roll ±0.9: one flat, the other)
      if (a.drawT >= 0 && a.drawT < 1) { add(c, KN_LOW, 1 - ease(Math.min(1, a.drawT / 0.3))); const ps = P(sh.draw, a.drawT); ps.x = 0; ps.y = 0; shape(ps); }
      else if (a.inspect >= 0) { const u = a.inspect; add(c, KN_SHOW, ease(u / 0.16) * (1 - ease((u - 0.84) / 0.16))); shape(P(sh.inspect, u)); }
      if (a.swing >= 0) { const u = Math.max(0, Math.min(1, a.swing - lag)); add(c, keys(a.heavy ? KN_HEAVY : side > 0 ? KN_LIGHT : KN_BACK, u, KNC.slice(0, 8))); }
      const j = mirror > 0 ? joined(joins.knife, c, a, kn.shapeId) : c;
      const [M, E] = knifeArm(j, a, mirror, a.heavy ? 1 : side, kn.shapeId); const MG = G ? mul(M, G) : M;
      const twirl = kn.shapeId === 'butterfly'; // (its flips turn it about its own length, in the hand, the loose handle swinging)
      const off = twirl ? 0 : Math.abs(j.spin - Math.round(j.spin)); const toss = 0; // (spun round the forefinger, never thrown loose)
      const pv = ring ? (BIN_INFO.k_karambit ? KN_RING : info.pivot) : [0, 0, 0.035];
      const K = mul(MG, chain(tr(0, 0, toss), tr(...pv), rx(twirl ? 0 : -j.spin * 6.2832), tr(-pv[0], -pv[1], -pv[2]), rz(j.flat + (twirl ? j.spin * 6.2832 : 0))));
      const fold = folds ? (1 - j.open) * Math.PI * 0.97 : 0;
      const B = fold ? mul(K, chain(tr(0, 0, 0.044), rx(-fold), tr(0, 0, -0.044))) : K;
      drawPart(t, md.handle, K); md.blade && drawPart(t, md.blade, B);
      if (md.h2) drawPart(t, md.h2, mul(K, chain(tr(0, 0, 0.044), rx(Math.sin(j.open * Math.PI) * 2.6), tr(0, 0, -0.044))));
      if (KH) {
        const free = toss > 0.004 || (ring && off > 0.01) || (kn.shapeId === 'butterfly' && j.open < 0.97);
        drawPart(t, free ? KH.open : KH.rhand, M);
        drawPart(t, KH.forearm, forearm(M, E));
      } else drawPart(t, md.rhand, M);
      const cutting = a.swing >= 0 && (a.heavy ? a.swing > 0.32 && a.swing < 0.56 : a.swing > 0.15 && a.swing < 0.56);
      if (cutting && mirror > 0) { const tip = ap(B, info.tip); const base = ap(B, info.base); if (t.mirror) { tip[0] = -tip[0]; base[0] = -base[0]; } trail.push([tip, a.now || 0, base]); }
    };
    one(1, 0);
    if (KH) { const dip = a.swing >= 0 ? -0.06 * Math.sin(Math.min(1, a.swing) * Math.PI) : 0; const [L, LE] = knifeArm({ x: 0, y: dip, z: 0, yaw: 0, pitch: 0, roll: 0, arc: 0 }, a, -1, 1, 'left'); // (the left hand drops out of the cut's way)
      drawPart(t, KH.open, L); drawPart(t, KH.forearm, forearm(L, LE)); }
  }

  /* ---- in profile: side on, the muzzle (or the blade) to the right, filling w x h; into put(x, y, packed) ---- */
  function icon(id, w, h, kn, bg = 0) {
    const t = { buf: new Uint32Array(w * h).fill(bg), W: w, H: h }; let parts;
    if (id === 'knife') { const md = knifeView(kn); const I = knifeInfo(kn); bladeAt = kn.colour; bladeL = I.L; bladeCurve = I.curve; bladeH = I.half; parts = ['handle', 'blade', 'h2'].map((k) => md[k]).filter(Boolean); }
    else { const md = get(id); if (!md) return t; parts = Object.entries(md).filter(([k, p]) => p.P && !/hand/.test(k)).map(([, p]) => p); }
    sleeveRGB = [52, 82, 170]; light = { amb: [1, 1, 1], key: norm([-0.4, 0.7, -0.6]), flash: 0 };
    let z0 = 1e9; let z1 = -1e9; let y0 = 1e9; let y1 = -1e9; parts.forEach((p) => { for (let i = 0; i < p.P.length; i += 3) { z0 = Math.min(z0, p.P[i + 2]); z1 = Math.max(z1, p.P[i + 2]); y0 = Math.min(y0, p.P[i + 1]); y1 = Math.max(y1, p.P[i + 1]); } });
    const s = Math.min((w * 0.92) / (z1 - z0), (h * 0.86) / (y1 - y0)); t.ortho = s;
    const M = [0, 0, 1, -(z0 + z1) / 2, 0, 1, 0, -(y0 + y1) / 2, 1, 0, 0, 1]; // (model z to the right, y up; seen from its -x side)
    begin(t); parts.forEach((p) => drawPart(t, p, M)); resolve(t); outline(t);
    return t;
  }

  /* ---- in the world: the men, the props, the keg, weapons lying, things thrown ---- */
  /** The matrix from a thing's model (metres, scale k) standing at (x, y, z) facing ang, to the world (x, y the ground,
      z up): the model's x to its right as seen from behind, (-sin, cos); its z forward, (cos, sin); its y up. */
  function placeWorld(x, y, z, ang, k) { const c = Math.cos(ang) * k; const s = Math.sin(ang) * k; return [-s, 0, c, x, c, 0, s, y, 0, k, 0, z]; }
  const UNIT = 0.49; // (metres to the world's units: a man of 1.76 m is 0.86)
  /* A man's gait (per leg, its phase: the thigh back at +, forward at -): the stance while the thigh sweeps back, the
     foot flat on the ground and rolled off its toes at the end; the swing with the knee folded most at its middle.
     The hips set by the stance leg's reach (so the planted foot touches the ground: the bob comes of it). */
  const THIGH = 0.44; const SHIN = 0.38; const ANKLE = 0.1;
  const reach = (t, s) => ANKLE + THIGH * Math.cos(t) + SHIN * Math.cos(t + s);
  function legPose(ph, sp) {
    const t = Math.sin(ph) * (0.32 + 0.3 * sp) * sp; const stance = Math.cos(ph) > 0;
    const u = (((ph - 1.5 * Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / Math.PI; // (0..1 in the stance, 1..2 in the swing)
    let s; let toe; // (toe: the foot against flat, + toes down)
    if (stance) { s = 0.16 * sp * Math.sin(u * Math.PI); toe = u > 0.75 ? ((u - 0.75) / 0.25) * 0.55 * sp : 0; }
    else { const w = u - 1; s = (0.3 + 0.85 * sp) * sp * Math.pow(Math.sin(w * Math.PI), 0.8); toe = (t + s) * 0.45 + (w < 0.3 ? 0.4 * sp * (1 - w / 0.3) : -0.12 * sp * ((w - 0.3) / 0.7)); }
    return { t, s, toe, f: 0 };
  }
  const hash01 = (str) => { let h = 2166136261; for (let i = 0; i < (str || '').length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
  /** A man's parts and their matrices, posed: walking (by his stride), crouched, in the air, landing, kneeling at the keg, aiming (pitch), reloading, hit, fallen.
      a._pose keeps what eases from frame to frame (in the air, crouched). */
  function manParts(a, M0, now, kn) {
    const md = manModel(a.team); const out = []; const seed = hash01(a.name);
    const st = (a._pose ||= { at: now, air: 0, duck: 0 }); const dt = Math.min(0.1, Math.max(0, now - st.at)); st.at = now;
    const sp = Math.min(1, Math.hypot(a.vx || 0, a.vy || 0) / 3.4); const ph = (a.legBack ? -1 : 1) * (a.stride || 0); const air = a.z > (a.ground ?? a.z) + 0.05;
    st.air += ((air ? 1 : 0) - st.air) * Math.min(1, dt * 12); const dk = a.duck ?? (a.crouch ? 1 : 0); st.duck += (dk - st.duck) * Math.min(1, dt * 14);
    const L = [legPose(ph, sp), legPose(ph + Math.PI, sp)]; // (left, right)
    // crouched: thighs forward, knees folded (the hips at 0.66); in the air: tucked rising, reaching down falling; a landing: the knees give
    const D = st.duck; const A = st.air; const rise = (a.vz || 0) > 0 ? 1 : 0.4;
    const lt = now - (a.landAt ?? -9); const give = lt < 0.3 && !air ? Math.sin((lt / 0.3) * Math.PI) * Math.min(1, (a.landV || 0) / 4) : 0;
    L.forEach((l, i) => { const side = i ? 0.3 : -0.3;
      l.t += (-1.0 + l.t * 0.3 - l.t) * D; l.s += (1.55 - l.s) * D;
      l.t += ((-0.6 + side) * rise - l.t) * A; l.s += ((1.2 - side * 0.8) * rise - l.s) * A;
      l.t -= 0.35 * give; l.s += 0.7 * give; l.f = -(l.t + l.s) + l.toe * (1 - D); l.f += (0.35 - l.f) * A; });
    let hip = Math.max(reach(L[0].t, L[0].s), reach(L[1].t, L[1].s)); if (A > 0) hip += (0.92 - hip) * A;
    let lean = 0.1 * sp * sp + 0.22 * D; let armP = -(a.aimPitch || 0); let twist = Math.sin(ph) * 0.1 * sp; let sway = Math.sin(ph) * 0.018 * sp;
    if (sp < 0.15 && a.alive) { lean += Math.sin(now * 1.7 + seed * 9) * 0.012; sway += Math.sin(now * 0.45 + seed * 20) * 0.012; } // (at rest: breathing, the weight shifting)
    if (a.planting || a.defusing) { hip = 0.5; L[1].t = -1.5; L[1].s = 1.6; L[1].f = -0.1; L[0].t = -0.25; L[0].s = 1.85; L[0].f = 0.9; lean = 0.55; armP = 0.95; twist = 0; sway = 0; }
    const reloading = a.alive && now < (a.reloadUntil || 0); if (reloading) armP += 0.45;
    const fl = a.alive ? Math.max(0, 1 - (now - (a.hitAt ?? -9)) / 0.25) : 0; const fs = Math.sin(fl * Math.PI) * (hash01(a.name + Math.round((a.hitAt || 0) * 64)) - 0.5); // (a hit: jerked back, twisted)
    lean -= 0.22 * fl; twist += 0.35 * fs;
    let base = M0;
    if (!a.alive) { // fallen: the knees give first, then the body goes down away from the shot, bouncing once
      const tt = now - (a.diedAt ?? now); const dir = a.fallDir || 1; const buck = ease(tt / 0.2); const fall = Math.min(1, Math.max(0, (tt - 0.1) / 0.5)); const fa = fall * fall;
      const bounce = tt > 0.6 ? Math.sin((tt - 0.6) * 16) * Math.exp(-(tt - 0.6) * 7) * 0.08 : 0;
      L.forEach((l, i) => { l.t = -0.6 * buck + (i ? 0.25 : -0.15) * fa; l.s = (1.3 + seed * 0.4 * i) * buck * (1 - 0.6 * fa); l.f = 0.3; });
      hip = Math.max(reach(L[0].t, L[0].s), reach(L[1].t, L[1].s)); lean = 0.35 * buck * dir - 0.2 * fa * dir; armP += 0.9 * buck; twist = (seed - 0.5) * 0.8 * fa;
      base = mul(M0, chain(rx(-dir * (1.5 * fa + bounce)), rz(fa * (seed - 0.5) * 0.6)));
    }
    const kick = now - (a.lastShot || -9) < 0.1 ? 1 - (now - a.lastShot) / 0.1 : 0;
    // the hips turned towards the way walked (55% of it, the torso kept on the aim), the legs swinging along the rest; the pelvis rolling over the stance leg
    const hy = a.alive ? (a.legYaw || 0) * 0.55 : 0; const lr = a.alive ? (a.legYaw || 0) * 0.45 : 0;
    const pel = mul(base, chain(tr(sway, hip, 0), ry(hy + twist), rz(-sway * 2.5))); out.push([md.pelvis, pel]);
    const tor = mul(base, chain(tr(sway * 0.6, hip + 0.07, 0), ry(-twist * 0.5), rx(lean), rz(sway * 1.5))); out.push([md.torso, tor]);
    out.push([md.head, mul(tor, chain(tr(0, 0.52, 0), ry(twist * 0.4 + (sp < 0.15 && a.alive ? Math.sin(now * 0.31 + seed * 40) * 0.12 : 0)), rx(armP * 0.4 - lean * 0.6 + 0.12 * fl), rz(-sway * 1.5)))]); // (the head steadied against the body's sway; at rest, looking about)
    const arms = mul(tor, chain(tr(0, 0.42 + Math.cos(2 * ph) * 0.006 * sp, 0), rx(armP - lean + Math.sin(2 * ph) * 0.03 * sp), rz(reloading ? 0.35 : 0), tr(0, 0, -0.03 * kick))); out.push([md.arms, arms]);
    const wid = a.wid; const hand = [0.06, -0.12, 0.33];
    if (wid === 'knife' && kn) { const km = knifeModel(kn); const K = mul(arms, chain(tr(...hand), rx(Math.PI / 2 - 0.9))); bladeAt = kn.colour; bladeL = km.info.L; bladeCurve = km.info.curve; bladeH = km.info.half; out.push([km.handle, K], [km.blade, K]); }
    else if (wid && low(wid)) { const gm = low(wid); const gp = gripOf(wid); const G = mul(arms, tr(hand[0] - gp[0], hand[1] - gp[1], hand[2] - gp[2])); Object.entries(gm).forEach(([k, part]) => { if (part.P && !/hand/.test(k) && k !== 'rod') out.push([part, G]); }); }
    if (a.hasKeg) { const kg = get('keg'); out.push([kg.body, mul(tor, chain(tr(0, 0.12, -0.24), rx(Math.PI / 2), sc(0.8)))]); }
    [[-0.1, L[0]], [0.1, L[1]]].forEach(([x, l]) => { const th = mul(base, chain(tr(sway, hip - 0.02, 0), ry(hy + twist), rz(-sway * 2.5), tr(x, 0, 0), ry(lr), rx(l.t)));
      const sh = mul(th, chain(tr(0, -THIGH, 0.02), rx(l.s))); out.push([md.thigh, th], [md.shin, sh], [md.foot, mul(sh, chain(tr(0, -SHIN, -0.01), rx(l.f)))]); });
    return out;
  }
  /**
   * The things of the world, for the graphics card: [{ part, m (model to world: x, y the ground, z up), flash }].
   * items: [{ man: actor (x, y, z, a, team, wid, ...) } | { model: id, x, y, z, a, k, lying } | { keg, x, y, z, burn (0..1) } | { nade: id, x, y, z, spin }], each maybe with flash (0..1, a hit).
   */
  function worldRec(items, now, kn) {
    const out = [];
    items.forEach((it) => {
      const f = it.flash || 0; const put = (part, m) => { if (part) out.push({ part, m, flash: f }); };
      if (it.man) { // (the body's parts marked, and its ten bones in one record for render.js's skinned men: pelvis, torso, head, arms, then each leg's thigh, shin, foot)
        const a = it.man; const md = manModel(a.team); const bones = []; let leg = 0;
        manParts(a, placeWorld(a.x, a.y, a.z, a.a, UNIT), now, kn).forEach(([part, m]) => {
          const bi = part === md.pelvis ? 0 : part === md.torso ? 1 : part === md.head ? 2 : part === md.arms ? 3 : part === md.thigh ? 4 + 3 * leg : part === md.shin ? 5 + 3 * leg : part === md.foot ? 6 + 3 * leg++ : -1;
          if (bi < 0) put(part, m); else { bones[bi] = m; out.push({ part, m, flash: f, body: true }); } });
        out.push({ skin: a.team, bones, flash: f }); return; }
      if (it.keg) { const kg = get('keg'); const M0 = placeWorld(it.x, it.y, it.z, it.a || 0, UNIT); put(kg.body, M0); put(kg.fuse, mul(M0, chain(tr(0, 0.34, 0), sc(1, Math.max(0.05, 1 - it.burn), 1))));
        if (it.burn < 1) put(kg.spark, mul(M0, tr(-0.03 * (1 - it.burn), 0.34 + 0.24 * (1 - it.burn), 0))); return; }
      const md = low(it.model || it.nade); if (!md) return; let M0 = placeWorld(it.x, it.y, it.z, it.a || 0, it.k || UNIT);
      if (it.lying) M0 = mul(M0, chain(tr(0, 0.025, 0), rz(Math.PI / 2))); if (it.nade) M0 = mul(M0, chain(sc(0.6), rx(it.spin || 0)));
      Object.entries(md).forEach(([k, part]) => { if (part.P && !/hand/.test(k) && k !== 'rod') put(part, M0); });
    });
    return out;
  }

  window.SIEGE_MODELS = { viewRec, worldRec, icon, HOLD, knifeModel, knifeInfo, binV: () => binV, setBase: (v, k = '', at) => { KN_BASES[k] = chain(ry(v[0]), rx(v[1]), rz(v[2])); if (at) KN_AT[k] = at; }, MATN, UNIT, mat: { tr, rx, ry, rz, chain } };
}());
