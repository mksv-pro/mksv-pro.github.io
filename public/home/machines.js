// Four more machines in the refrigerator's matter, built piece by piece with its tools (cryostat.js: y up, a normal's
// length says the matter: 1 gold, 1.2 thin gold, 2 steel, 3 board, 6 what shines by itself, 7 walls, 8 roofs, 9 the ground). instruments.js draws them.
//   detector   a collider's, opened: tracker, two calorimeters, the eight coils of its toroid, a muon wheel (its beam is y)
//   tokamak    solenoid, D-shaped coils, rings, the vessel and its ports, cut away on the plasma
//   city       a town that goes through its ages, from the wall to the towers, and back
//   dish       a radio telescope: panels, ribs, the feed on four legs, the wheel that tips it, the frame on its rail
(() => {
  'use strict';
  const { wire, rod, lathe, quad, at } = window.Cryostat; const TAU = 2 * Math.PI;
  const range = (n, f) => { for (let i = 0; i < n; i++) f(i / n * TAU, i); };
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  /** A box: its centre and its three half edges. */
  const box = (V, c, x, y, z, m = 1) => { const p = (i, j, k) => c.map((q, n) => q + i * x[n] + j * y[n] + k * z[n]); const face = (a, b, d, e, n) => { n = unit(n); quad(V, a, b, d, e, n, n, n, n, m); };
    for (const s of [-1, 1]) { face(p(s, -1, -1), p(s, 1, -1), p(s, 1, 1), p(s, -1, 1), x); face(p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1), y); face(p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s), z); } };
  /** A box at (r, a, y), by its half sizes outwards, along y and round. */
  const block = (V, r, a, y, dr, dy, dt, m = 1) => box(V, at(r, a, y), [dr * Math.cos(a), 0, dr * Math.sin(a)], [0, dy, 0], [-dt * Math.sin(a), 0, dt * Math.cos(a)], m);
  /** A closed convex profile [radius, y] turned from the angle a0 to a1, its two cuts closed. */
  const sector = (V, prof, a0, a1, n, m = 1) => { const N = prof.length;
    for (let k = 0; k < N; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[(k + 1) % N], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y0 - y1) / l, ny = (r1 - r0) / l;
      for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, na = at(nr, a, ny), nb = at(nr, b, ny); quad(V, at(r0, a, y0), at(r0, b, y0), at(r1, b, y1), at(r1, a, y1), na, nb, nb, na, m); } }
    if (a1 - a0 < TAU - 1e-3) for (const a of [a0, a1]) { const q = [-Math.sin(a), 0, Math.cos(a)]; for (let k = 1; k < N - 1; k++) { const [A, B, C] = [prof[0], prof[k], prof[k + 1]].map(([r, y]) => at(r, a, y)); quad(V, A, B, C, C, q, q, q, q, m); } } };
  const tube = (r0, r1, y0, y1) => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];
  /** A flat coil in the half plane at the angle a: a closed path of [radius, y], th across it, w half its width. */
  const coil = (V, path, a, th, w, m = 1) => { const N = path.length, side = [-Math.sin(a) * w, 0, Math.cos(a) * w]; const edge = path.map((p, i) => { const u = path[(i + N - 1) % N], v = path[(i + 1) % N], l = Math.hypot(v[0] - u[0], v[1] - u[1]), n = [(v[1] - u[1]) / l, (u[0] - v[0]) / l]; return { n: at(n[0], a, n[1]), o: at(p[0] + n[0] * th, a, p[1] + n[1] * th), i: at(p[0] - n[0] * th, a, p[1] - n[1] * th) }; });
    const s = unit(side), off = (p, k) => p.map((x, q) => x + k * side[q]);
    for (let i = 0; i < N; i++) { const A = edge[i], B = edge[(i + 1) % N]; for (const q of ['o', 'i']) quad(V, off(A[q], -1), off(B[q], -1), off(B[q], 1), off(A[q], 1), A.n, B.n, B.n, A.n, m); for (const k of [-1, 1]) quad(V, off(A.o, k), off(B.o, k), off(B.i, k), off(A.i, k), s, s, s, s, m); } };
  const bar = (V, a, b, r, m = 1) => wire(V, [a, b], r, 8, m);
  const ring = (V, R, y, r, m = 1, n = 64) => { const p = []; for (let i = 0; i <= n; i++) p.push(at(R, i / n * TAU, y)); wire(V, p, r, 8, m); };

  const OPEN = [0.55, TAU - 1.35];   // (what is left of a shell once it is cut)
  const detector = [
    (V) => { // the beam, the tracker round it, its layers
      rod(V, 0, 0, 1.18, -1.18, 0.026, 12, 2); for (const y of [0.98, 0.80, -1.02]) rod(V, 0, 0, y + 0.02, y - 0.02, 0.055, 16);
      rod(V, 0, 0, 0.50, -0.50, 0.095, 28, 6); for (const y of [-0.42, -0.21, 0, 0.21, 0.42]) lathe(V, 0, 0, [[0.115, y + 0.018], [0.115, y - 0.018]], 28, 1);
      sector(V, tube(0.165, 0.19, -0.52, 0.52), ...OPEN, 40, 2); },
    (V) => { // the calorimeters: the first in slices along the beam, the second in wedges round it
      for (let i = 0; i < 9; i++) { const y = -0.5 + i * 0.112; sector(V, tube(0.215, 0.305, y, y + 0.082), ...OPEN, 44, 1); }
      const n = 18, w = (OPEN[1] - OPEN[0]) / n; for (let i = 0; i < n; i++) { const a = OPEN[0] + (i + 0.07) * w; for (const [y0, y1] of [[-0.50, -0.175], [-0.155, 0.155], [0.175, 0.50]]) sector(V, tube(0.335, 0.475, y0, y1), a, a + w * 0.86, 3, i % 2 ? 1 : 2); }
      for (const y of [-0.53, 0.53]) sector(V, tube(0.20, 0.49, y - 0.014, y + 0.014), ...OPEN, 44, 1); },
    (V) => { // the toroid: eight coils, the struts that hold them apart
      const path = []; const [r0, r1, h, c] = [0.565, 0.885, 0.66, 0.13]; for (const [x, y, s] of [[r1 - c, h - c, 0], [r0 + c, h - c, 1], [r0 + c, c - h, 2], [r1 - c, c - h, 3]]) for (let i = 0; i <= 6; i++) { const t = (s + i / 6) * TAU / 4; path.push([x + c * Math.cos(t), y + c * Math.sin(t)]); }
      range(8, (a) => { a += TAU / 16; coil(V, path, a, 0.040, 0.046); for (const y of [-0.42, 0.42]) bar(V, at(0.885, a, y), at(0.885, a + TAU / 8, y), 0.020, 2); }); },
    (V) => { // the wheel behind, and the feet
      const y = -0.88; ring(V, 0.86, y, 0.030); ring(V, 0.55, y, 0.022, 2); sector(V, tube(0.07, 0.24, y - 0.03, y + 0.03), 0, TAU, 40, 1); range(12, (a, i) => { bar(V, at(0.22, a, y), at(0.86, a, y), 0.016, 2); if (i % 2) sector(V, tube(0.59, 0.82, y - 0.012, y + 0.012), a + 0.06, a + TAU / 12 - 0.06, 4, 1); });
      range(8, (a) => bar(V, at(0.80, a + TAU / 16, -0.64), at(0.84, a + TAU / 16, y), 0.018)); },
  ];

  const CUT = [-0.10, TAU * 2 / 3 + 0.10];
  const dee = (R0, b, h, tri, n) => { const p = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; p.push([R0 + b * Math.cos(t + tri * Math.sin(t)), h * Math.sin(t)]); } return p; };
  const tokamak = [
    (V) => { // the solenoid in its modules, the plasma
      for (let i = 0; i < 7; i++) { const y = -0.66 + i * 0.19; sector(V, tube(0.05, 0.145, y, y + 0.16), 0, TAU, 32, i % 2 ? 2 : 1); }
      rod(V, 0, 0, 0.86, -0.80, 0.045, 14, 2); const P = dee(0.535, 0.165, 0.285, 0.35, 28), n = 72;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; P.forEach((p, k) => { const q = P[(k + 1) % P.length], u = P[(k + P.length - 1) % P.length], v = P[(k + 2) % P.length]; const N = (e, f) => unit([f[1] - e[1], e[0] - f[0]]), n0 = N(u, q), n1 = N(p, v); quad(V, at(p[0], a, p[1]), at(p[0], b, p[1]), at(q[0], b, q[1]), at(q[0], a, q[1]), at(n0[0], a, n0[1]), at(n0[0], b, n0[1]), at(n1[0], b, n1[1]), at(n1[0], a, n1[1]), 6); }); } },
    (V) => { // the vessel: two thirds of it, in ribs; its ports between the coils
      const S = dee(0.535, 0.215, 0.345, 0.35, 28), n = 12; for (let i = 0; i < n; i++) { if (i > 7) continue; const a0 = i / n * TAU + 0.02, a1 = (i + 1) / n * TAU - 0.02; S.forEach((p, k) => { const q = S[(k + 1) % S.length]; const g = unit([q[1] - p[1], p[0] - q[0]]); for (let j = 0; j < 4; j++) { const a = a0 + (a1 - a0) * j / 4, b = a0 + (a1 - a0) * (j + 1) / 4, na = at(g[0], a, g[1]), nb = at(g[0], b, g[1]); quad(V, at(p[0], a, p[1]), at(p[0], b, p[1]), at(q[0], b, q[1]), at(q[0], a, q[1]), na, nb, nb, na, 2); } });
        const m = (a0 + a1) / 2; block(V, 0.86, m, 0, 0.14, 0.075, 0.085, 2); block(V, 1.0, m, 0, 0.016, 0.105, 0.115, 1); } },
    (V) => { // the coils, but for the three before the plasma
      const D = []; const r = 0.205, h = 0.40; for (let i = 0; i <= 4; i++) D.push([r, h - 2 * h * i / 4]); for (let i = 1; i < 28; i++) { const t = -TAU / 4 + i / 28 * TAU / 2; D.push([r + 0.11 + 0.555 * Math.max(0, Math.cos(t)) ** 0.85 - 0.11 * (1 - Math.cos(t)), 0.555 * Math.sin(t)]); } range(12, (a, i) => { if (i < 9) coil(V, D, a, 0.040, 0.046); }); },
    (V) => { // the rings, the upper ones cut too, what holds them apart, the feeds
      for (const [R, y, w] of [[0.93, 0.33, 0.036], [0.93, -0.36, 0.036], [0.66, 0.66, 0.036], [0.66, -0.66, 0.036], [0.33, 0.71, 0.032], [0.33, -0.71, 0.032]]) sector(V, tube(R - w, R + w, y - w, y + w), ...(y > 0 ? CUT : [0, TAU]), 72, 1);
      range(12, (a, i) => { const b = a + TAU / 24; bar(V, at(0.93, b, -0.36), at(0.66, b, -0.66), 0.018, 2); bar(V, at(0.66, b, -0.66), at(0.33, b, -0.71), 0.018, 2); if (i < 8 && i % 2) bar(V, at(0.93, b, 0.33), at(0.66, b, 0.66), 0.018, 2); });
      range(4, (a) => { const [x, , z] = at(0.10, a, 0); wire(V, [[x, 0.68, z], at(0.14, a, 0.84), at(0.26, a, 0.90), at(0.33, a, 0.74)], 0.017); }); },
  ];

  // (the dish is built looking up, then tipped about z, then set on its axle)
  const TIP = 0.72, AXLE = 0.02; const tipped = (f) => (V) => { const U = []; f(U); const c = Math.cos(TIP), s = Math.sin(TIP); for (let i = 0; i < U.length; i += 6) V.push(U[i] * c + U[i + 1] * s, U[i + 1] * c - U[i] * s + AXLE, U[i + 2], U[i + 3] * c + U[i + 4] * s, U[i + 4] * c - U[i + 3] * s, U[i + 5]); };
  const bowl = (r) => 0.17 + 0.40 * r * r;
  const dish = [
    tipped((V) => { // the panels: four rings of them, a joint between two
      const R = [0.10, 0.32, 0.54, 0.74, 0.92]; for (let k = 0; k < 4; k++) { const n = [8, 16, 24, 24][k]; range(n, (a) => { const r0 = R[k] + 0.008, r1 = R[k + 1] - 0.008, g = 0.010 / r1; sector(V, [[r0, bowl(r0)], [r1, bowl(r1)], [r1, bowl(r1) - 0.014], [r0, bowl(r0) - 0.014]], a + g, a + TAU / n - g, 3, 2); }); } ring(V, 0.925, bowl(0.925), 0.018); }),
    tipped((V) => { // behind: ribs, hoops; before: the four legs, the mirror and the horn
      range(16, (a) => { const p = [], q = []; for (let k = 0; k <= 6; k++) { const r = 0.12 + 0.79 * k / 6; p.push(at(r, a, bowl(r) - 0.03)); q.push(at(r, a, bowl(r) - 0.03 - 0.20 * (1 - k / 6) ** 0.8)); } wire(V, q, 0.014); for (const k of [1, 2, 3, 4]) { bar(V, p[k], q[k], 0.010); bar(V, q[k], p[k + 1], 0.010); } });
      for (const r of [0.40, 0.66]) ring(V, r, bowl(r) - 0.03 - 0.20 * (1 - (r - 0.12) / 0.79) ** 0.8, 0.015); lathe(V, 0, 0, [[0, 0.02], [0.17, 0.02], [0.17, -0.10], [0, -0.10]], 28);
      range(4, (a) => { a += TAU / 8; bar(V, at(0.60, a, bowl(0.60)), at(0.07, a, 0.98), 0.017); }); lathe(V, 0, 0, [[0, 1.04], [0.07, 1.03], [0.125, 0.965], [0.10, 0.955], [0, 0.94]], 28); lathe(V, 0, 0, [[0, 0.40], [0.055, 0.40], [0.10, 0.16]], 24); rod(V, 0, 0, 0.415, 0.395, 0.04, 16, 6); }),
    tipped((V) => { // the wheel that tips it, toothed, and its weights
      for (const z of [-0.07, 0.07]) { const n = 26, p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI * (0.02 + 0.96 * i / n); p.push([0.40 * Math.cos(t), 0.40 * Math.sin(t) - 0.02, z]); } wire(V, p, 0.024); for (let i = 2; i < n; i += 4) bar(V, [0, -0.02, z], p[i], 0.012, 2); } for (let i = 0; i < 24; i++) { const t = -Math.PI * (0.04 + 0.92 * i / 23); box(V, [0.43 * Math.cos(t), 0.43 * Math.sin(t) - 0.02, 0], [0.016 * Math.cos(t), 0.016 * Math.sin(t), 0], [-0.013 * Math.sin(t), 0.013 * Math.cos(t), 0], [0, 0, 0.08]); } box(V, [0, -0.36, 0], [0.12, 0, 0], [0, 0.05, 0], [0, 0, 0.14], 2); }),
    (V) => { // the frame: two trestles, the axle, the platform, the wheels on the rail
      const y0 = -0.80; bar(V, [0, AXLE, -0.40], [0, AXLE, 0.40], 0.045); for (const z of [-0.36, 0.36]) { box(V, [0, AXLE, z], [0.07, 0, 0], [0, 0.06, 0], [0, 0, 0.04]); for (const x of [-0.46, 0.46]) { bar(V, [0, AXLE, z], [x, y0, z * 1.25], 0.027); bar(V, [x * 0.5, (AXLE + y0) / 2, z * 1.125], [0, y0, z * 1.25], 0.015, 2); } bar(V, [-0.23, (AXLE + y0) / 2, z * 1.125], [0.23, (AXLE + y0) / 2, z * 1.125], 0.017, 2); box(V, [0, y0, z * 1.25], [0.52, 0, 0], [0, 0.026, 0], [0, 0, 0.03]); }
      for (const x of [-0.46, 0.46]) { box(V, [x, y0, 0], [0.03, 0, 0], [0, 0.026, 0], [0, 0, 0.45]); for (const z of [-0.45, 0.45]) { const n = unit([x, 0, z]); wire(V, [[x - n[0] * 0.03, y0 - 0.07, z - n[2] * 0.03], [x + n[0] * 0.03, y0 - 0.07, z + n[2] * 0.03]], 0.055, 16, 2); } }
      sector(V, tube(0.60, 0.69, -0.96, -0.925), 0, TAU, 72, 1); ring(V, 0.643, -0.92, 0.012, 2); rod(V, 0, 0, y0, -0.96, 0.10, 24); range(8, (a) => bar(V, at(0.10, a, -0.94), at(0.62, a, -0.94), 0.015, 2)); box(V, [0.16, y0 + 0.11, 0], [0.13, 0, 0], [0, 0.09, 0], [0, 0, 0.16], 3); },
  ];

  // The city: each building has its time, from its birth to its end, counted in eras (0 the walled town, 1 to 2 the avenues,
  // 3 the towers), and rises out of the ground or goes back into it (instruments.js, TURNED_V). V.life: [from, to, birth, end, turns a second]
  const G0 = -0.36; const lives = (V, birth, end, f, spin = 0) => { const from = V.length / 6; f(); (V.life ||= []).push([from, V.length / 6, birth, end, spin]); }; const EVER = 9;
  const luck = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  // Nothing is drawn with a compass: a torn piece of land, a hill, a river across it, and plots that came one by one
  const seine = (x) => 0.36 + 0.16 * Math.sin(x * 2.7 + 0.7) + 0.05 * Math.sin(x * 7);
  const coast = (a) => 0.90 + 0.17 * Math.sin(2 * a + 0.9) + 0.09 * Math.sin(3 * a + 0.4) + 0.05 * Math.sin(7 * a + 2) + 0.035 * Math.sin(17 * a + 1) + 0.02 * Math.sin(31 * a);
  const bank = (x, z) => Math.min(1, Math.max(0, (Math.abs(z - seine(x)) - 0.05) / 0.22));
  const land = (x, z) => G0 + bank(x, z) * (0.15 * Math.exp(-((x - 0.02) ** 2 + (z + 0.02) ** 2) / 0.10) + 0.09 * Math.exp(-((x + 0.55) ** 2 + (z + 0.45) ** 2) / 0.05) + 0.018 * Math.sin(x * 9 + 1) * Math.sin(z * 11));
  /** Axes of a plot at (x, z), turned by b, k times as large: how to go from it along its front, up, and along its depth. */
  const plot = (x, z, b = 0, k = 1) => { const c = [x, land(x, z) - 0.012, z], u = [-Math.sin(b), 0, Math.cos(b)], v = [Math.cos(b), 0, Math.sin(b)]; return (X, y, Z) => c.map((q, i) => q + k * (u[i] * X + v[i] * Z + (i === 1 ? y : 0))); };
  const flat = (V, a, b, c, m) => { const e = b.map((x, i) => x - a[i]), f = c.map((x, i) => x - a[i]); let n = unit([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]); if (n[1] < 0 && m === 9) n = n.map((x) => -x); for (const q of [a, b, c]) V.push(...q, ...n.map((x) => x * m)); };
  const prism = (V, p, w, d, y0, y1, tw, td, m) => { // (a block whose top is tw by td: a gable, a mansard, a spire)
    const A = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => p(x, y0, z)), B = [[-tw, -td], [tw, -td], [tw, td], [-tw, td]].map(([x, z]) => p(x, y1, z)); const o = p(0, (y0 + y1) / 2, 0);
    for (const [a, b, c, e] of [[A[0], A[1], B[1], B[0]], [A[1], A[2], B[2], B[1]], [A[2], A[3], B[3], B[2]], [A[3], A[0], B[0], B[3]], [B[0], B[1], B[2], B[3]]]) { const s = b.map((x, i) => x - a[i]), q = [c, e].map((z) => z.map((x, i) => x - a[i])).sort((x, y) => Math.hypot(...y) - Math.hypot(...x))[0];
      let n = unit([s[1] * q[2] - s[2] * q[1], s[2] * q[0] - s[0] * q[2], s[0] * q[1] - s[1] * q[0]]); if (n.reduce((k, x, i) => k + x * (a[i] - o[i]), 0) < 0) n = n.map((x) => -x); quad(V, a, b, c, e, n, n, n, n, m); } };
  const house = (V, p, w, d, h) => { prism(V, p, w, d, 0, h, w, d, 7); prism(V, p, w * 1.15, d * 1.12, h, h + w * 1.9, 0, d * 1.12, 8); };
  const immeuble = (V, p, w, d, h) => { prism(V, p, w, d, 0, h, w, d, 7); prism(V, p, w, d, h, h + 0.065, w * 0.74, d * 0.62, 8); };
  const tower = (V, p, w, h, kind) => { const q = (dx, dz) => (x, y, z) => p(x + dx, y, z + dz);
    if (kind < 1) { [[1, 0.52], [0.76, 0.80], [0.48, 1]].forEach(([k, top]) => prism(V, p, w * k, w * k, 0, h * top, w * k, w * k, 7)); for (const s of [-1, 1]) prism(V, q(0, s * w * 0.80), w * 0.17, w * 0.06, h * 0.06, h * 0.78, w * 0.17, w * 0.06, 6); } // (set back, a strip of light up its faces)
    else if (kind < 2) { for (const s of [-1, 1]) prism(V, q(s * w * 0.78, 0), w * 0.24, w * 0.5, 0, h * (s < 0 ? 1 : 0.86), w * 0.20, w * 0.34, 7); prism(V, p, w * 0.56, w * 0.9, 0, h * 0.66, w * 0.56, w * 0.26, 8); for (const y of [0.74, 0.82]) prism(V, p, w * 0.7, w * 0.14, h * y, h * y + 0.02, w * 0.7, w * 0.14, 2); } // (Sant'Elia: the lifts stand out, bridges run to them)
    else { prism(V, p, w * 0.95, w * 0.95, 0, h * 0.94, w * 0.16, w * 0.16, 7); prism(V, p, w * 0.12, w * 0.12, h * 0.9, h * 1.12, 0.004, 0.004, 2); for (const y of [0.3, 0.55]) { const k = w * (0.95 - 0.8 * y); prism(V, p, k * 1.12, k * 1.12, h * y, h * y + 0.022, k * 1.12, k * 1.12, 6); } } };
  // the plots: thrown at random, kept where there is room; each has its age, the way to the nearest of three hearts
  const HEARTS = [[0, 0, 0], [0.58, -0.42, 0.42], [-0.62, 0.02, 0.50]], IRON = [-0.50, -0.36]; const plots = [];
  for (let i = 0; i < 2600 && plots.length < 46; i++) { const x = (luck(i) * 2 - 1) * 1.15, z = (luck(i + 5000) * 2 - 1) * 1.15, r = Math.hypot(x, z); if (r > coast(Math.atan2(z, x)) - 0.05 || Math.abs(z - seine(x)) < 0.15 || Math.hypot(x * 0.75, z * 1.15) < 0.22 || Math.hypot(x - IRON[0], z - IRON[1]) < 0.22) continue;
    const room = 0.155 + 0.10 * luck(i + 9000); if (plots.some((q) => Math.hypot(q.x - x, q.z - z) < (q.room + room) / 2)) continue;
    const [far, h] = HEARTS.map(([a, b, c], k) => [Math.hypot(x - a, z - b) + c, k]).sort((a, b) => a[0] - b[0])[0]; plots.push({ x, z, room, far: far + 0.14 * luck(i + 7000), h, s: i, b: Math.atan2(z - HEARTS[h][1], x - HEARTS[h][0]) + (luck(i + 3000) - 0.5) * 0.9 }); }
  const city = [
    (V) => { // the land, broken at its edge, its rock below; the river, which falls off it; the cathedral on its hill
      const A = 110, K = 13, P = (i, k) => { const a = i / A * TAU, r = coast(a) * k / K, x = r * Math.cos(a), z = r * Math.sin(a); return [x, land(x, z), z]; };
      for (let i = 0; i < A; i++) for (let k = 0; k < K; k++) { const [a, b, c, d] = [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)]; flat(V, a, b, c, 9); if (k) flat(V, a, c, d, 9); }
      const Q = (i, k) => { i %= A; const a = i / A * TAU, j = luck(Math.floor(i / 3) + k * 61), r = coast(a) * [1, 0.97 - 0.10 * j, 0.74 - 0.22 * j, 0.36 - 0.1 * j, 0][k]; return k ? [r * Math.cos(a), G0 - [0, 0.07, 0.15, 0.25, 0.28][k] - (k < 4 ? 0.09 * j : 0), r * Math.sin(a)] : P(i, K); };
      for (let i = 0; i < A; i++) for (let k = 0; k < 4; k++) { flat(V, Q(i, k), Q(i, k + 1), Q(i + 1, k + 1), 8); flat(V, Q(i, k), Q(i + 1, k + 1), Q(i + 1, k), 8); }
      const n = 90, up = [0, 1, 0], y = G0 + 0.012, w = (x) => 0.056 + 0.016 * Math.sin(x * 5); for (let i = 0; i < n; i++) { const x = -1.2 + 2.4 * i / n, X = x + 2.4 / n; if (Math.hypot(x, seine(x)) > coast(Math.atan2(seine(x), x)) || Math.hypot(X, seine(X)) > coast(Math.atan2(seine(X), X))) continue; quad(V, [x, y, seine(x) - w(x)], [X, y, seine(X) - w(X)], [X, y, seine(X) + w(X)], [x, y, seine(x) + w(x)], up, up, up, up, 6); }
      for (const [x, t] of [[-0.30, 0.012], [0.16, -0.02], [0.52, 0.02]]) box(V, [x, G0 + 0.035, seine(x)], [0.026, 0, t], [0, 0.011, 0], [-t * 3, 0, 0.085], 7);
      const p = plot(0, 0, 0.45, 1.15), q = (dx, dz) => (a, b, c) => p(a + dx, b, c + dz); prism(V, p, 0.065, 0.185, -0.1, 0.23, 0.065, 0.185, 7); prism(V, p, 0.075, 0.185, 0.23, 0.35, 0, 0.185, 8); prism(V, q(0, -0.05), 0.145, 0.055, -0.1, 0.22, 0.145, 0.055, 7); prism(V, q(0, -0.05), 0.145, 0.062, 0.22, 0.33, 0.145, 0, 8);
      for (const k of [-1, 1]) prism(V, q(k * 0.062, 0.20), 0.044, 0.044, -0.1, k < 0 ? 0.47 : 0.42, 0.042, 0.042, 7); prism(V, q(0, -0.05), 0.030, 0.030, 0.30, 0.70, 0.003, 0.003, 7); },
    (V) => { // the wall, bent to the ground, some of it never pulled down; the old houses, huddled; the woods
      const n = 9, ring = (i) => { const a = i / n * TAU + 0.25 * (luck(i % n + 40) - 0.5), r = 0.47 + 0.13 * luck(i % n + 60); return [r * 1.12 * Math.cos(a), r * 0.86 * Math.sin(a) - 0.06]; };
      for (let i = 0; i < n; i++) { const [x, z] = ring(i), [X, Z] = ring(i + 1), kept = i === 6 || i === 7, wet = (u, v) => Math.abs(v - seine(u)) < 0.09; lives(V, -1, kept ? EVER : 0.8 + 0.5 * luck(i + 80), () => { const h = 0.17 + 0.07 * luck(i + 20); if (!wet(x, z)) { const y = land(x, z) - 0.02; lathe(V, x, z, [[0, y + h], [0.052, y + h], [0.056, y]], 10, 7); lathe(V, x, z, [[0.002, y + h + 0.13], [0.068, y + h]], 10, 8); }
        for (let k = 0; k < 4; k++) { const [u0, u1] = [k / 4, (k + 1) / 4], a = [x + (X - x) * u0, z + (Z - z) * u0], b = [x + (X - x) * u1, z + (Z - z) * u1], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (wet(...c)) continue; const d = unit([b[0] - a[0], 0, b[1] - a[1]]), l = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2; box(V, [c[0], land(...c) + 0.035, c[1]], d.map((q) => q * l), [0, 0.075, 0], [-d[2] * 0.015, 0, d[0] * 0.015], 7); } }); }
      for (const q of plots) { const old = q.far < 0.56 || luck(q.s + 11) < 0.15, wood = !old && luck(q.s + 12) < 0.5; const end = 0.35 + q.far * 1.1 + 0.3 * luck(q.s + 13);
        if (old) lives(V, -1, luck(q.s + 14) < 0.24 ? EVER : end + 0.25, () => { for (let k = 0; k < (q.room > 0.2 ? 2 : 1); k++) { const b = q.b + k * 1.4 + luck(q.s + k), o = (k - 0.5) * 0.085; house(V, plot(q.x + o * Math.cos(q.b), q.z + o * Math.sin(q.b), b, 1.15 + 0.45 * luck(q.s + k + 20)), 0.042, 0.054 + 0.02 * luck(q.s + k + 30), 0.075 + 0.05 * luck(q.s + k + 40)); } });
        if (wood) lives(V, -1, end, () => { for (let k = 0; k < 3; k++) { const x = q.x + 0.06 * (luck(q.s + k + 50) - 0.5) * 2, z = q.z + 0.06 * (luck(q.s + k + 60) - 0.5) * 2, y = land(x, z); lathe(V, x, z, [[0.002, y + 0.12 + 0.09 * luck(q.s + k + 70)], [0.046, y - 0.01]], 7, 8); } }); } },
    (V) => { // the avenues, spreading from the hearts; then the towers, crowded about one of them, a few astray
      for (const q of plots) { const born = 0.35 + q.far * 1.1 + 0.3 * luck(q.s + 13); if (luck(q.s + 14) < 0.24 && q.far < 0.62) continue; const tall = luck(q.s + 15) < (q.h === 1 ? 0.95 : 0.20), gone = 1.75 + 0.8 * luck(q.s + 16), k = q.room * 5.7; if (!tall && luck(q.s + 17) < 0.12) continue;
        lives(V, born, tall ? gone : EVER, () => immeuble(V, plot(q.x, q.z, q.b, k), 0.070 + 0.035 * luck(q.s + 18), 0.058 + 0.02 * luck(q.s + 19), 0.11 + 0.10 * luck(q.s + 20))); if (tall) lives(V, gone + 0.12, EVER, () => tower(V, plot(q.x, q.z, q.b, 1.25), 0.058 + 0.03 * luck(q.s + 21), 0.50 + 0.46 * luck(q.s + 22), Math.floor(luck(q.s + 23) * 3))); } },
    (V) => { // the iron tower
      const p = plot(...IRON, 0.5, 1.15); lives(V, 1.45, EVER, () => { for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const path = []; for (let i = 0; i <= 10; i++) { const u = i / 10, w = 0.112 * (1 - u) ** 1.9 + 0.010; path.push(p(sx * w, 0.60 * u - 0.02, sz * w)); } wire(V, path, 0.019, 6, 7); } prism(V, p, 0.074, 0.074, 0.14, 0.165, 0.074, 0.074, 7); prism(V, p, 0.042, 0.042, 0.295, 0.318, 0.042, 0.042, 7); prism(V, p, 0.016, 0.016, 0.58, 0.80, 0.004, 0.004, 7); }); },
    (V) => { // what flies between the towers
      for (let i = 0; i < 7; i++) lives(V, 2.5, EVER, () => block(V, 0.40 + 0.08 * i, i * 2.4, G0 + 0.46 + 0.08 * (i % 4), 0.017, 0.014, 0.036, 6), (i % 2 ? 1 : -1) * (0.25 + 0.04 * i)); },
  ];
  window.Machines = { detector, tokamak, dish, city };
})();
