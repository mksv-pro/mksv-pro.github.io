// The works' object: the inside of a dilution refrigerator, the "chandelier" that holds a superconducting quantum
// processor. Modelled here from nothing, hung as it is in the laboratory: four gilded plates, colder going down,
// their columns, the coaxial lines with the loops that let them shrink, the heat exchangers, the boards and, lowest, the
// shield around the chip. (instruments.js draws it; y up, about 1 to -1. A normal's length says the matter: 1 gold, 1.2 gold in a thin wire, 2 steel, 3 board.)
(() => {
  'use strict';
  const TAU = 2 * Math.PI; const P1 = 0.94, P2 = 0.36, P3 = 0.13, P4 = -0.27;   // (the plates)
  const at = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const tri = (V, a, b, c, na, nb, nc, m) => V.push(a[0], a[1], a[2], na[0] * m, na[1] * m, na[2] * m, b[0], b[1], b[2], nb[0] * m, nb[1] * m, nb[2] * m, c[0], c[1], c[2], nc[0] * m, nc[1] * m, nc[2] * m);
  const quad = (V, a, b, c, d, na, nb, nc, nd, m) => { tri(V, a, b, c, na, nb, nc, m); tri(V, a, c, d, na, nc, nd, m); };
  /** A turned piece about the vertical through (x, z): its profile [radius, y] from the top down, each step with its own flat normal. */
  const lathe = (V, x, z, prof, n, m = 1) => {
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; const l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y0 - y1) / l, ny = (r1 - r0) / l;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; const p = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)]; const na = [nr * Math.cos(a), ny, nr * Math.sin(a)], nb = [nr * Math.cos(b), ny, nr * Math.sin(b)]; quad(V, p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), na, nb, nb, na, m); } } };
  const rod = (V, x, z, y0, y1, r, n = 8, m = 1) => (r < 0.014 ? lathe(V, x, z, [[r, y0], [r, y1]], n, m === 1 ? 1.2 : m) : lathe(V, x, z, [[0, y0], [r, y0], [r, y1], [0, y1]], n, m));   // (a line: no ends)
  const plate = (V, y, r, h = 0.022) => lathe(V, 0, 0, [[0, y], [r - 0.006, y], [r, y - 0.006], [r, y - h], [r - 0.012, y - h - 0.004], [0, y - h - 0.004]], 72);
  /** A wire along a path. */
  const wire = (V, path, r, s = 8, m = 1) => {
    let nrm = null, last = null; if (m === 1) m = 1.2; const N = path.length;
    for (let i = 0; i < N; i++) { const d = norm(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)])); if (!nrm) nrm = norm(cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1])); const k = nrm[0] * d[0] + nrm[1] * d[1] + nrm[2] * d[2]; nrm = norm([nrm[0] - k * d[0], nrm[1] - k * d[1], nrm[2] - k * d[2]]); const bi = cross(d, nrm);
      const ring = []; for (let j = 0; j < s; j++) { const t = j / s * TAU, c = Math.cos(t), q = Math.sin(t); const n = [nrm[0] * c + bi[0] * q, nrm[1] * c + bi[1] * q, nrm[2] * c + bi[2] * q]; ring.push([[path[i][0] + n[0] * r, path[i][1] + n[1] * r, path[i][2] + n[2] * r], n]); }
      if (last) for (let j = 0; j < s; j++) { const a = last[j], b = last[(j + 1) % s], c = ring[(j + 1) % s], e = ring[j]; quad(V, a[0], b[0], c[0], e[0], a[1], b[1], c[1], e[1], m); } last = ring; } };
  /** A line from y0 to y1 at (r, a), turning once on itself at y, its loop flat against the cylinder or standing out of it. */
  const looped = (V, r, a, y0, y1, y, R, out, w) => { const c = at(r, a, 0), u = out ? [Math.cos(a), 0, Math.sin(a)] : [-Math.sin(a), 0, Math.cos(a)]; const path = [[c[0], y0, c[2]], [c[0], y + R * 1.2, c[2]]];
    for (let i = 0; i <= 22; i++) { const t = i / 22 * TAU, s = R * (1 - Math.cos(t)); path.push([c[0] + u[0] * s + u[2] * 0.026 * (i / 22 - 0.5), y + R * Math.sin(t) * -1 + R * 0.3 * (0.5 - i / 22), c[2] + u[2] * s - u[0] * 0.026 * (i / 22 - 0.5)]); } path.push([c[0], y - R * 1.2, c[2]], [c[0], y1, c[2]]); wire(V, path, w); };
  const spring = (V, x, z, y0, y1, R, turns, w, m = 1) => { const n = turns * 20, path = []; for (let i = 0; i <= n; i++) { const t = i / n; path.push([x + R * Math.cos(t * turns * TAU), y0 + (y1 - y0) * t, z + R * Math.sin(t * turns * TAU)]); } wire(V, path, w, 8, m); };
  const board = (V, a, r, y0, y1, w, d, m) => { const n = [Math.cos(a), 0, Math.sin(a)], u = [-n[2], 0, n[0]]; const p = (s, y, k) => [n[0] * (r + k) + u[0] * s, y, n[2] * (r + k) + u[2] * s], mi = (v) => [-v[0], -v[1], -v[2]], up = [0, 1, 0]; const f = (A, B, C, D, q) => quad(V, A, B, C, D, q, q, q, q, m);
    f(p(-w, y0, d), p(w, y0, d), p(w, y1, d), p(-w, y1, d), n); f(p(-w, y0, 0), p(w, y0, 0), p(w, y1, 0), p(-w, y1, 0), mi(n)); f(p(w, y0, 0), p(w, y0, d), p(w, y1, d), p(w, y1, 0), u); f(p(-w, y0, 0), p(-w, y0, d), p(-w, y1, d), p(-w, y1, 0), mi(u)); f(p(-w, y0, 0), p(w, y0, 0), p(w, y0, d), p(-w, y0, d), up); f(p(-w, y1, 0), p(w, y1, 0), p(w, y1, d), p(-w, y1, d), mi(up)); };

  // a piece of it at a time (xmb.js: one each idle moment). Seen a hand high: few lines, none thinner than the eye holds
  const W = 0.0115; const parts = [
    (V) => { // the plates, the columns and their collars, what it hangs by
      plate(V, P1, 0.655, 0.036); plate(V, P2, 0.61, 0.03); plate(V, P3, 0.58, 0.03); plate(V, P4, 0.57, 0.034);
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; for (const [y0, y1, r, w] of [[P1, P2, 0.56, 0.030], [P2, P3, 0.53, 0.026], [P3, P4, 0.52, 0.026]]) { const [x, , z] = at(r, a, 0); rod(V, x, z, y0 - 0.02, y1, w, 16); rod(V, x, z, y1 + 0.04, y1, w * 1.45, 16); } }
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; wire(V, [at(0.5, a, P1), at(0.06, a, 1.15)], 0.012, 8, 2); } rod(V, 0, 0, 1.18, 1.13, 0.075, 24, 2);
    },
    (V) => { // the first stage: a core, six bundles of lines, a loop between two of them
      rod(V, 0, 0, P1 - 0.03, P2, 0.11, 32); for (const y of [0.80, 0.53]) rod(V, 0, 0, y, y - 0.04, 0.135, 32);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, [cx, , cz] = at(0.37, a, 0); lathe(V, cx, cz, [[0, 0.67], [0.105, 0.67], [0.105, 0.645], [0, 0.645]], 28);
        for (let j = 0; j < 4; j++) { const b = (j + 0.5) / 4 * TAU + a; rod(V, cx + 0.068 * Math.cos(b), cz + 0.068 * Math.sin(b), P1 - 0.03, P2, W, 8, j % 2 ? 1 : 2); }
        looped(V, 0.50, a + TAU / 12 * 0.62, P1 - 0.03, P2, 0.63, 0.052, false, W); }
    },
    (V) => { // the second: the still and its coil; the third: the lines loop
      rod(V, 0, 0, P2 - 0.02, P3, 0.15, 36); spring(V, 0, 0, P2 - 0.04, P3 + 0.015, 0.19, 4, 0.014); rod(V, 0, 0, P3 - 0.02, P4, 0.12, 32); spring(V, 0, 0, P3 - 0.045, P4 + 0.02, 0.16, 6, 0.014);
      for (let i = 0; i < 12; i++) { const a = (i + 0.25) / 12 * TAU, [x, , z] = at(0.42, a, 0); rod(V, x, z, P2 - 0.02, P3, W, 8, i % 3 ? 1 : 2); looped(V, 0.45, a, P3 - 0.02, P4, -0.065, 0.058, false, W); }
    },
    (V) => { // below the coldest plate: boards, ribbed exchangers, the shield around the chip, a spring and two lines to each board
      const y0 = P4 - 0.03; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, n = [Math.cos(a), Math.sin(a)], u = [-n[1], n[0]]; board(V, a, 0.30, y0, -0.745, 0.155, 0.10, 3); board(V, a, 0.292, -0.722, -0.75, 0.163, 0.116, 1);
        const b = a + TAU / 6, [x, , z] = at(0.36, b, 0), prof = [[0, y0]]; for (let k = 0; k < 6; k++) { const y = y0 - 0.01 - k * 0.056; prof.push([0.060, y], [0.060, y - 0.032], [0.046, y - 0.036], [0.046, y - 0.052]); } prof.push([0.066, -0.645], [0.066, -0.70], [0, -0.70]); lathe(V, x, z, prof, 24);
        spring(V, n[0] * 0.38 + u[0] * 0.215, n[1] * 0.38 + u[1] * 0.215, y0, -0.69, 0.036, 6, W);
        for (const s of [-0.07, 0.07]) { const path = []; for (let j = 0; j <= 14; j++) { const t = j / 14; path.push([n[0] * (0.425 + 0.06 * Math.sin(Math.PI * t)) + u[0] * s, y0 - 0.43 * t, n[1] * (0.425 + 0.06 * Math.sin(Math.PI * t)) + u[1] * s]); } wire(V, path, W * 0.9, 7, 2); } }
      lathe(V, 0, 0, [[0.11, y0], [0.11, -0.66], [0.138, -0.665], [0.138, -0.71], [0.124, -0.715], [0.124, -0.975], [0.112, -0.995], [0, -1]], 48);
    },
  ];
  // Gilding under a laboratory's lamps: long lights at either side, a dark room, the warmth kept between the plates,
  // and at the edges a little of the section's own cold light.
  const LIGHT = `
    uniform float hung;   // (1 for the refrigerator: the shadows of its plates, the warmth between them)
    vec3 room(vec3 r, float soft) { float wd = 0.17 + soft, side = 0.17 / wd * exp(-pow((abs(r.x) - 0.62) / wd, 2.0)) * smoothstep(-0.9, 0.1, r.y + 0.3) * (r.x < 0.0 ? 1.0 : 0.62), top = smoothstep(0.45 - soft, 0.95 + soft, r.y), low = smoothstep(0.2, 1.0, -r.y); return vec3(1.0, 0.90, 0.74) * (side * 2.3 + top * 0.85) + vec3(1.0, 0.62, 0.30) * (0.10 + 0.16 * low + 0.20 * smoothstep(-0.3, 0.8, r.z)); }
    // (soft: how much of the room one pixel of a thin column takes in: its reflections are spread that far, or they break into beads)
    float speck(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z) - 0.5; }
    vec3 gilded(vec3 p, vec3 raw, vec3 n, vec3 rim) {
      float m = length(raw); vec3 flat_ = raw / m;
      // (cast, not polished: a worn skin that turns with it, dents in what it reflects, and the grain of a print)
      vec2 sk = abs(flat_.y) > 0.9 ? p.xz * 9.0 : vec2(atan(p.z, p.x) * 5.0 + p.x * 3.0, p.y * 9.0); float skin = 0.55 * vn(sk) + 0.45 * vn(sk * 3.1 + 7.0), pit = vn(sk * 7.3 + 3.0); n = normalize(n + 0.12 * vec3(vn(sk * 2.3 + 11.0) - 0.5, vn(sk * 2.3 + 23.0) - 0.5, 0.0));
      vec3 r = reflect(vec3(0.0, 0.0, -1.0), n); float soft = clamp(0.42 * length(fwidth(r)), 0.0, 0.6); float f = pow(1.0 - max(n.z, 0.0), 4.0), d = max(dot(n, normalize(vec3(-0.5, 0.55, 0.65))), 0.0);
      vec3 tint = m > 2.5 ? vec3(0.62, 0.33, 0.13) : m > 1.5 ? vec3(0.86, 0.80, 0.72) : vec3(1.0, 0.70, 0.27); float q = length(p.xz);
      float shade = mix(mix(0.80, 0.30, hung), 1.0, smoothstep(0.10, 0.52, q)); for (int i = 0; i < 4; i++) { float y = i == 0 ? 0.91 : i == 1 ? 0.34 : i == 2 ? 0.11 : -0.30; shade *= 1.0 - hung * 0.55 * exp(-max(y - p.y, 0.0) * 14.0) * step(p.y, y + 0.001) * step(abs(flat_.y), 0.9); }   // (under each plate, its shadow)
      if (m > 2.5) { float s = abs(fract(p.y * 11.0) - 0.5); tint *= mix(0.60, 1.0, smoothstep(0.02, 0.14, s)); }
      bool thin = m > 1.1 && m < 2.5; vec3 c = tint * ((thin ? vec3(0.42, 0.36, 0.28) + 0.45 * room(r, soft) : room(r, soft)) * (m > 2.5 ? 0.55 : 1.0) + 0.30 * d) * shade; c += hung * tint * vec3(1.0, 0.60, 0.24) * 0.62 * (1.0 - smoothstep(0.10, 0.58, q)) * smoothstep(-0.30, 0.0, p.y);   // (lit from within)
      if (abs(flat_.y) > 0.9) { f = 0.0; c += tint * vec3(0.34, 0.29, 0.21) * shade; } c += f * (rim * 0.40 + vec3(0.35, 0.26, 0.16)) * shade; c = mix(c, c * 0.55 + rim * (0.30 + 0.55 * max(dot(n, normalize(vec3(0.75, -0.45, 0.35))), 0.0)), 0.08 + 0.16 * (1.0 - shade) + 0.40 * smoothstep(0.1, 0.9, dot(n, normalize(vec3(0.8, -0.5, 0.2)))));   // (the section's own light in its shadows and down its far side)
      c *= mix(0.87, 1.12, skin) * mix(0.95, 1.03, smoothstep(0.25, 0.55, pit)); c /= 1.0 + 0.28 * max(c.r, max(c.g, c.b)); float lum = dot(c, vec3(0.3, 0.6, 0.1));
      return max(c + (speck(floor(gl_FragCoord.xy)) * 0.07 + speck(floor(gl_FragCoord.xy / 2.0) + 91.0) * 0.04) * (0.35 + 0.9 * lum) * vec3(1.0, 0.92, 0.80), 0.0);
    }`;
  window.Cryostat = { parts, LIGHT, wire, rod, lathe, quad, at };
})();
