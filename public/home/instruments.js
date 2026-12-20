// The sections' objects. None is shown as it is modelled: its picture, made small, is told in the square dots of the
// titles and of the marbles, its shadows in the deep colours of its page, its lights in the pale ones, the two mixed dot
// by dot. And matter leaves it without end, coloured by its age, first a veil, then crumbs on the same raster.
//   cryostat     the inside of a dilution refrigerator (cryostat.js)
//   city, detector, tokamak, dish   four more machines (machines.js)
//   pasta        nuclear matter in the crust of a neutron star, in its sponge phase: a gyroid carved in a ball
//   pulsar       a neutron star, the lines of its field, its two beams
//   stellarator  a plasma twisted on itself in the coils that hold it
//   hopf         circles, each linked once with every other: the fibres over two parallels and a pole of the sphere
//   knot         a vortex ring tied in a trefoil
//   ferro        a ferrofluid raised in spikes by a field
//   aizawa       the attractor of that name: a ball, and the column it falls back through
// A solid is either turned (parts: triangles, positions and normals, a normal's length saying the matter) or a field
// (map: distance and matter at p, marched). y up, within a unit of the centre.
(() => {
  'use strict';
  const TAU = 2 * Math.PI;
  const mat = (ay, ax, az) => { const [cy, sy, cx, sx, cz, sz] = [Math.cos(ay), Math.sin(ay), Math.cos(ax), Math.sin(ax), Math.cos(az), Math.sin(az)];
    const Ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Rx = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Rz = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
    const m3 = (a, b) => { const r = []; for (let c = 0; c < 3; c++) for (let rr = 0; rr < 3; rr++) r[c * 3 + rr] = a[rr] * b[c * 3] + a[3 + rr] * b[c * 3 + 1] + a[6 + rr] * b[c * 3 + 2]; return r; };
    return m3(Rz, m3(Rx, Ry)); };

  /* ---- the solids ---- */
  const trefoil = (V) => { // the core, and two lines wound round it as the fluid turns
    const n = 420, at = (u) => [(Math.sin(u) + 2 * Math.sin(2 * u)) * 0.305, (Math.cos(u) - 2 * Math.cos(2 * u)) * 0.305, -Math.sin(3 * u) * 0.30]; const path = []; for (let i = 0; i <= n; i++) path.push(at(i / n * TAU));
    Cryostat.wire(V, path, 0.085, 14, 4);
    for (const s of [0, 0.5]) { const w = []; for (let i = 0; i <= n * 3; i++) { const u = i / n / 3 * TAU, a = at(u), b = at(u + 0.01), d = b.map((x, k) => x - a[k]), l = Math.hypot(...d), r = [a[0], a[1], a[2] * 0.2], m = r[0] * d[0] + r[1] * d[1] + r[2] * d[2]; const e = r.map((x, k) => x - m * d[k] / l / l), el = Math.hypot(...e) || 1, N = e.map((x) => x / el), B = [(d[1] * N[2] - d[2] * N[1]) / l, (d[2] * N[0] - d[0] * N[2]) / l, (d[0] * N[1] - d[1] * N[0]) / l];
      const t = u * 21 + s * TAU; w.push(a.map((x, k) => x + 0.165 * (N[k] * Math.cos(t) + B[k] * Math.sin(t)))); } Cryostat.wire(V, w, 0.016, 6, 5); } };
  const aizawa = (V) => { // x' = (z - b) x - d y, y' = d x + (z - b) y, z' = c + a z - z^3/3 - (x^2 + y^2)(1 + e z) + f z x^3
    const [a, b, c, d, e, f] = [0.95, 0.7, 0.6, 3.5, 0.25, 0.1]; let p = [0.1, 0, 0]; const path = []; const D = ([x, y, z]) => [(z - b) * x - d * y, d * x + (z - b) * y, c + a * z - z * z * z / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x];
    const h = 0.022; for (let i = 0; i < 3300; i++) { const k1 = D(p), k2 = D(p.map((x, j) => x + h / 2 * k1[j])), k3 = D(p.map((x, j) => x + h / 2 * k2[j])), k4 = D(p.map((x, j) => x + h * k3[j])); p = p.map((x, j) => x + h / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); if (i > 300) path.push([p[0] * 0.62, (p[2] - 0.62) * 0.74, p[1] * 0.62]); }
    Cryostat.wire(V, path, 0.0150, 5, 5); };

  // (map(p): distance, matter; tone(p, matter, n, light): how light it is there; aura(P, t): light outside any surface: how much, how solid)
  const PLAIN = 'float tone(vec3 p, float m, vec3 n, float l) { return l; } vec2 aura(vec2 P) { return vec2(0.0); }';
  const FIELDS = {
    pasta: `
      // (a ball carved right through: the two faces of a gyroid, its channels slowly widening and closing; a hot heart seen through them)
      vec2 map(vec3 p) { float r = length(p); if (r > 1.12) return vec2(r - 0.98, 4.0); vec3 q = p * 7.6 + vec3(0.0, t * 0.10, 0.0); float g = sin(q.x) * cos(q.y) + sin(q.y) * cos(q.z) + sin(q.z) * cos(q.x);
        float w = 0.50 + 0.16 * sin(t * 0.35 + p.y * 2.0), sheet = (abs(g) - w) / 12.5, ball = r - 0.98, k = 0.035, h = max(k - abs(sheet - ball), 0.0) / k; float d = max(sheet, ball) + h * h * k * 0.25, heart = r - 0.40; return heart < d ? vec2(heart, 5.0) : vec2(d, 4.0); }
      float tone(vec3 p, float m, vec3 n, float l) { if (m > 4.5) return 0.95; float r = length(p); return l * mix(0.50, 1.05, smoothstep(0.55, 0.97, r)) + 0.50 * (1.0 - smoothstep(0.38, 0.72, r)); } vec2 aura(vec2 P) { return vec2(0.0); }`,
    ferro: `
      vec4 spike(vec3 d) { // the nearest of n directions spread evenly on the sphere, and how far (Keinert et al., Spherical Fibonacci mapping, 2015)
        const float n = 84.0, PHI = 1.61803398875; float phi = min(atan(d.z, d.x), 3.14159265), c = d.y, k = max(2.0, floor(log(n * 3.14159265 * 2.2360679775 * (1.0 - c * c)) / log(PHI + 1.0))), Fk = pow(PHI, k) / 2.2360679775; vec2 F = vec2(round(Fk), round(Fk * PHI));
        vec2 ka = 2.0 * F / n, kb = 6.28318531 * (fract((F + 1.0) * (PHI - 1.0)) - (PHI - 1.0)); mat2 iB = mat2(ka.y, -ka.x, kb.y, -kb.x) / (ka.y * kb.x - ka.x * kb.y); vec2 c0 = floor(iB * vec2(phi, c - (1.0 - 1.0 / n))); float best = 8.0; vec3 q = d;
        for (int s = 0; s < 4; s++) { float i = dot(F, vec2(float(s & 1), float(s >> 1)) + c0); i = clamp(i, 0.0, n - 1.0); float a = 6.28318531 * fract(i * (PHI - 1.0)), y = 1.0 - (2.0 * i + 1.0) / n, si = sqrt(1.0 - y * y); vec3 e = vec3(cos(a) * si, y, sin(a) * si); float u = dot(e - d, e - d); if (u < best) { best = u; q = e; } } return vec4(q, sqrt(best)); }
      vec2 map(vec3 p) { float r = length(p); if (r > 1.15) return vec2(r - 1.0, 4.0); vec4 s = spike(p / max(r, 1e-3)); float w = 0.5 + 0.5 * sin(dot(s.xyz, vec3(1.6, 2.6, 1.1)) * 1.9 - t * 0.9), h = 0.10 + 0.34 * w * w;
        return vec2((r - 0.53 - 0.05 * sin(t * 0.6) - h * exp(-s.w * 10.5) * 1.15 + 0.04 * smoothstep(0.1, 0.3, s.w)) * 0.42, 5.0); }
      float tone(vec3 p, float m, vec3 n, float l) { float s = pow(max(dot(n, normalize(vec3(-0.45, 0.62, 0.9))), 0.0), 16.0), b = pow(max(dot(n, normalize(vec3(0.85, -0.3, 0.5))), 0.0), 9.0); return 0.10 + 0.18 * l + 0.95 * s + 0.38 * b + 0.30 * smoothstep(0.62, 0.98, length(p)); } vec2 aura(vec2 P) { return vec2(0.0); }`,
    hopf: `
      vec2 fibre(vec3 h, float lat, float n, float w) { float a = atan(h.y, h.x) - t * 0.16, st = 6.28318531 / n; a = mod(a + st * 0.5, st) - st * 0.5; float c = acos(clamp(h.z, -1.0, 1.0)); return vec2(length(vec2(c - lat, a * sin(0.5 * (c + lat)))) * 0.5 - w, 4.0); }
      vec4 lift(vec3 p) { p *= 2.46; float k = dot(p, p); return vec4(2.0 * p.x, 2.0 * p.z, 2.0 * p.y, k - 1.0) / (k + 1.0); }
      vec2 map(vec3 p) { float r = length(p); if (r > 1.15) return vec2(r - 1.02, 4.0); vec4 q = lift(p); vec3 h = vec3(2.0 * (q.x * q.z + q.y * q.w), 2.0 * (q.y * q.z - q.x * q.w), dot(q.xy, q.xy) - dot(q.zw, q.zw));
        float k = (1.0 + dot(p, p) * 6.05) / 2.0 / 2.46; float d = min(fibre(h, 1.5708, 12.0, 0.062).x, min(fibre(h, 0.86, 8.0, 0.056).x, acos(clamp(h.z, -1.0, 1.0)) * 0.5 - 0.075)); return vec2(d * k * 0.72, 4.0); }
      float tone(vec3 p, float m, vec3 n, float l) { vec4 q = lift(p); float u = atan(q.y, q.x); return l * mix(0.62, 1.0, smoothstep(0.2, 0.9, length(p))) + 0.42 * pow(0.5 + 0.5 * cos(u - t * 0.9), 6.0); } vec2 aura(vec2 P) { return vec2(0.0); }`,
    pulsar: `
      const vec3 AX = vec3(0.5150, 0.8572, 0.0);   // (its poles, off the axis it turns about)
      // (lines r = L sin^2 of a dipole, n round the axis: a tube of flux, thin where the field is strong)
      float lines(float r, float c, float s, float a, float L, float n, float turn, float w) { float st = 6.28318531 / n; a = mod(a + turn * st + st * 0.5, st) - st * 0.5; float g = min(sqrt(1.0 + 4.0 * c * c / (s * s)), 5.0); return length(vec2((r - L * s * s) / g, r * s * a)) - w; }
      vec2 map(vec3 p) { float r = length(p), star = r - 0.28; if (r > 1.14) return vec2(r - 1.08, 5.0); vec3 u = vec3(-AX.y, AX.x, 0.0); float c = dot(p, AX) / max(r, 1e-3), s = sqrt(max(1.0 - c * c, 1e-4)), a = atan(p.z, dot(p, u));
        float o = lines(r, c, s, a, 1.04, 5.0, 0.0, 0.006 + 0.031 * r), i = lines(r, c, s, a, 0.64, 5.0, 0.5, 0.006 + 0.028 * r); float d = min(o, i) * 0.6; return star < d ? vec2(star, 4.0) : vec2(d, 5.0); }
      float tone(vec3 p, float m, vec3 n, float l) { float r = length(p); if (m > 4.5) return 0.10 + 0.70 * l + 0.45 * pow(0.5 + 0.5 * cos(r * 8.0 - t * 2.4), 10.0) + 0.35 * smoothstep(0.50, 0.26, r); float c = abs(dot(p / r, AX)); return 0.30 + 0.62 * l + 0.7 * smoothstep(0.72, 0.93, c); }
      vec2 aura(vec2 P) { vec3 b = rot * AX; vec2 d = vec2(b.x, -b.y); float L = length(d); d /= max(L, 1e-3); float s = dot(P, d), w = abs(dot(P, vec2(-d.y, d.x))), r = abs(s) / max(L, 0.25); float wide = 0.030 + 0.115 * r, x = w / wide;
        float pulse = 0.5 + 0.5 * sin(r * 9.0 - t * 5.0), k = exp(-x * x) * smoothstep(0.20, 0.33, abs(s) + 0.2 * (1.0 - L)) * exp(-r * 0.45) * smoothstep(2.4, 0.9, abs(s)) * (s * b.z > 0.0 ? 1.0 : 0.85); return vec2(mix(0.50, 1.0, exp(-x * x * 2.2)) * mix(0.86, 1.0, pulse), min(1.0, k * (1.25 + 0.45 * pulse))); }`,
    stellarator: `
      // (three periods; the section, an ellipse, makes half a turn in each; the coils are flat bands that keep its shape)
      const vec2 AB = vec2(0.250, 0.125);
      vec2 cut(vec3 p, out float a) { a = atan(p.z, p.x); vec2 q = vec2(length(p.xz) - 0.645, p.y) - 0.05 * vec2(cos(3.0 * a), sin(3.0 * a)); float c = cos(1.5 * a), s = sin(1.5 * a); return mat2(c, -s, s, c) * q; }
      vec2 map(vec3 p) { float a; vec2 e = cut(p, a); float k0 = length(e / AB), k1 = length(e / (AB * AB)), pl = k0 * (k0 - 1.0) / max(k1, 1e-3); float st = 6.28318531 / 9.0, da = mod(a + st * 0.5, st) - st * 0.5;
        vec2 b = abs(vec2(pl - 0.085, length(p.xz) * da)) - vec2(0.014, 0.044); float coil = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.012; return pl < coil ? vec2(pl * 0.55, 4.0) : vec2(coil * 0.55, 5.0); }
      float tone(vec3 p, float m, vec3 n, float l) { if (m > 4.5) return 0.04 + 0.66 * l; float a; vec2 e = cut(p, a); float ep = atan(e.y / AB.y, e.x / AB.x), line = 0.5 + 0.5 * cos(4.0 * ep + 3.0 * a - t * 1.2); return 0.30 + 0.46 * l + 0.30 * smoothstep(0.15, 0.75, line); } vec2 aura(vec2 P) { return vec2(0.0); }`,
  };
  // each: what it is made of, how it stands at the moment t, its size, and how its matter goes: outwards, round, along its axis
  const KINDS = {
    cryostat: { parts: () => Cryostat.parts, pose: (t) => [t * 0.22, 0.40 + 0.16 * Math.sin(t * 0.23), 0.20 + 0.13 * Math.sin(t * 0.31)], size: 0.87, way: [1, 0.10, 0] },
    city: { parts: () => Machines.city, pose: (t) => [t * 0.13, 0.42 + 0.06 * Math.sin(t * 0.19), 0.07 * Math.sin(t * 0.23)], size: 0.74, way: [0.9, 0.12, 0],
      era: (t) => { const s = (t - 2) % 54, f = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }; return 3 * (s < 18 ? 1 : s < 28 ? 1 - f((s - 18) / 10) : s < 34 ? 0 : (s - 34) / 20); } },   // (the towers, held; back to the wall; then all the ages again)
    detector: { parts: () => Machines.detector, pose: (t) => [-2.15 + 0.55 * Math.sin(t * 0.23), 0.56 + 0.12 * Math.sin(t * 0.21), 1.06 + 0.10 * Math.sin(t * 0.27)], size: 0.90, way: [1, 0.12, 0] },
    tokamak: { parts: () => Machines.tokamak, pose: (t) => [3.60 + 0.60 * Math.sin(t * 0.23), 0.50 + 0.12 * Math.sin(t * 0.19), 0.18 + 0.08 * Math.sin(t * 0.27)], size: 0.95, way: [0.7, 0.6, 0] },
    dish: { parts: () => Machines.dish, pose: (t) => [0.5 + t * 0.14, 0.26 + 0.07 * Math.sin(t * 0.21), 0.08 * Math.sin(t * 0.26)], size: 0.92, way: [0.9, 0.12, 0] },
    pasta: { pose: (t) => [t * 0.17, 0.46 + 0.14 * Math.sin(t * 0.21), 0.16 * Math.sin(t * 0.16)], size: 0.98, way: [0.9, 0.16, 0] },
    pulsar: { pose: (t) => [t * 0.55, 0.24, 0.20], size: 0.95, reach: 2.4, way: [0.35, 0.10, 1.5], axis: [0.5150, 0.8572, 0] },
    stellarator: { pose: (t) => [t * 0.14, 0.80 + 0.12 * Math.sin(t * 0.22), 0.14 + 0.08 * Math.sin(t * 0.27)], size: 0.98, way: [0.55, 0.75, 0] },
    hopf: { pose: (t) => [t * 0.12, 0.92 + 0.30 * Math.sin(t * 0.19), 0.2 * Math.sin(t * 0.15)], size: 0.95, way: [0.6, 0.55, 0] },
    knot: { parts: () => [trefoil], pose: (t) => [0.55 * Math.sin(t * 0.31), 0.35 * Math.sin(t * 0.23), t * 0.16], size: 0.98, way: [0.6, 0.6, 0] },
    ferro: { pose: (t) => [t * 0.13, 0.3 * Math.sin(t * 0.17), 0.1], size: 0.98, way: [1.15, 0, 0] },
    aizawa: { parts: () => [aizawa], pose: (t) => [t * 0.30, 0.26 + 0.10 * Math.sin(t * 0.2), 0.16 * Math.sin(t * 0.17)], size: 0.92, way: [0.6, 0.3, 0] },
  };
  // (a machine that is cut away sways, and keeps its opening before the eye)
  // a page's colours (ground.js PAL and FAR): deep: its shadows; lights; hue: what leaves, young to old; crumbs: the two it ends in
  const c = (...h) => h.flatMap((x) => [1, 3, 5].map((k) => parseInt(x.slice(k, k + 2), 16) / 255));
  const PALETTES = [
    { deep: c('#1a0a2c', '#54104e', '#b3243c'), lights: c('#f0701a', '#ffb54c', '#fff1d6'), hue: c('#ffb238', '#ffd98c', '#fff0d8', '#ff8a1e', '#e02c1c', '#8a123c', '#3b1470'), crumbs: c('#ffd9a8', '#ff7a2a') },
    { deep: c('#120d38', '#2438b2', '#4ca8f0'), lights: c('#db6b1a', '#ffbd3d', '#fff5d1'), hue: c('#ffb238', '#facc4c', '#f5e6bd', '#70c2f0', '#1f80e0', '#2433a8', '#3a1a85'), crumbs: c('#70c2f0', '#f7d166') },
    { deep: c('#051f24', '#0a5a52', '#1fa078'), lights: c('#a8b81c', '#eedd5a', '#fdfadc'), hue: c('#f0d84a', '#f2f4a0', '#c8dc30', '#2fb46c', '#0d7a6e', '#0d4a6e', '#0a1e36'), crumbs: c('#e6ec7c', '#3cc48c') },
    { deep: c('#170b3e', '#5a18a0', '#c42cb0'), lights: c('#ff6a1c', '#ffbe6a', '#ffecec'), hue: c('#ffc26a', '#ffe6da', '#ff7a2c', '#f0288c', '#8a14b4', '#1f3fa0', '#101a4a'), crumbs: c('#ffb07a', '#e060d8') },
  ];

  /* ---- the programs ---- */
  const BOX = [-2.6, -2.0, 7.0, 5.0];   // (the sheet about the object, in its sizes, y down: left, top, width, height)
  const HEAD = (noise) => `#version 300 es
    precision highp float; precision highp int; uniform float t; const vec4 BOX = vec4(${BOX.map((x) => x.toFixed(2))}); ${noise}`;
  const FULL = `#version 300 es
    void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const TURNED_V = `#version 300 es
    precision highp float; in vec3 p; in vec3 n; in vec3 life; uniform mat3 rot; uniform vec3 at; uniform vec2 res; uniform float t, era; out vec3 nv, vp, raw;
    // (life: its birth, its end, how fast it goes round; none: it is always there)
    void main() { vec3 p1 = p, n1 = n; if (life.y != 0.0) { float up = smoothstep(life.x, life.x + 0.28, era) * (1.0 - smoothstep(life.y, life.y + 0.28, era)); p1.y = mix(-0.40, p.y, up); float a = life.z * t, c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p1.xz = m * p1.xz; n1.xz = m * n1.xz; }
      vec3 q = rot * p1; nv = rot * n1; vp = p; raw = n; float f = 1.0 / (1.0 - q.z * 0.2); vec2 s = at.xy + vec2(q.x, -q.y) * at.z * f; gl_Position = vec4(s.x / res.x * 2.0 - 1.0, 1.0 - s.y / res.y * 2.0, -q.z * 0.4, 1.0); }`;
  const TURNED = (noise) => `${HEAD(noise)} ${Cryostat.LIGHT}
    in vec3 nv, vp, raw; uniform vec3 rim; out vec4 o;
    void main() { vec3 n = normalize(nv); if (n.z < 0.0) n = -n; float m = length(raw); if (m > 6.5) { // (stone, slate and earth: three clear tones, darker at the foot)
        float s = max(dot(n, normalize(vec3(-0.72, 0.30, 0.55))), 0.0), foot = mix(0.50, 1.0, smoothstep(-0.37, -0.20, vp.y)); o = vec4(vec3(m > 8.5 ? 0.22 + 0.32 * s : m > 7.5 ? 0.14 + 0.36 * s : (0.22 + 0.74 * s) * foot), 1.0); return; }
      if (m > 5.5) { float a = atan(vp.z, vp.x), R = length(vp.xz), w = R > 0.2 ? 0.5 + 0.5 * cos(5.0 * atan(vp.y * 0.6, R - 0.52) + 4.0 * a - t * 1.6) : 0.5 + 0.5 * cos(2.0 * a + vp.y * 22.0 - t * 1.6); o = vec4(vec3(0.26 + 0.40 * smoothstep(0.2, 0.8, w) + 0.30 * max(dot(n, normalize(vec3(-0.5, 0.65, 0.6))), 0.0)), 1.0); return; }   // (the lines wound round it)
      if (m < 3.5) { vec3 g = gilded(vp, raw, n, rim); o = vec4(hung > 0.5 ? g : g * mix(0.50, 1.02, smoothstep(-0.35, 0.75, dot(n, normalize(vec3(-0.55, 0.62, 0.45))))), 1.0); return; }
      float l = 0.10 + 0.66 * max(dot(n, normalize(vec3(-0.5, 0.65, 0.6))), 0.0) + 0.16 * max(dot(n, normalize(vec3(0.7, -0.4, 0.4))), 0.0) + 0.3 * pow(max(dot(n, normalize(vec3(-0.3, 0.4, 0.9))), 0.0), 24.0);
      float run = pow(0.5 + 0.5 * cos(atan(vp.y, vp.x) * 2.0 + length(vp) * 5.0 - t * 1.3), 5.0); l = l * mix(0.70, 1.0, smoothstep(0.1, 0.8, length(vp))) + 0.34 * run; o = vec4(vec3(m > 4.5 ? 0.30 + 0.75 * l : l), 1.0); }`;
  const MARCHED = (noise, k) => `${HEAD(noise)}
    uniform mat3 rot; uniform vec2 res; uniform float size; out vec4 o; ${FIELDS[k].includes('tone') ? '' : PLAIN} ${FIELDS[k]}
    void main() { vec2 uv = gl_FragCoord.xy / res, P = (BOX.xy + vec2(uv.x, 1.0 - uv.y) * BOX.zw) / size; vec2 au = aura(P); float l = 0.0, a = 0.0;
      if (dot(P, P) < 1.32) { vec3 ro = vec3(P.x, -P.y, 1.2) * rot, rd = vec3(0.0, 0.0, -1.0) * rot; float d = 0.0; vec2 m = vec2(1.0); for (int i = 0; i < 72; i++) { m = map(ro + rd * d); if (m.x < 0.0025 || d > 2.4) break; d += m.x; }
        if (m.x < 0.012 && d < 2.4) { vec3 p = ro + rd * d; vec2 e = vec2(0.006, -0.006); vec3 n = rot * normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
          vec3 nn = n * rot; float ao = clamp(0.35 + 5.5 * map(p + nn * 0.10).x, 0.0, 1.0);
          l = 0.10 + 0.70 * max(dot(n, normalize(vec3(-0.5, 0.65, 0.6))), 0.0) + 0.18 * max(dot(n, normalize(vec3(0.7, -0.4, 0.4))), 0.0) + 0.22 * pow(1.0 - max(n.z, 0.0), 3.0) + 0.3 * pow(max(dot(n, normalize(vec3(-0.3, 0.4, 0.9))), 0.0), 24.0); l = clamp(tone(p, m.y, n, l) * mix(0.45, 1.0, ao), 0.0, 1.0); a = 1.0; } }
      l = a > 0.5 ? mix(l, au.x, au.y * 0.35) : au.x; a = max(a, au.y); o = vec4(vec3(l) * a, a); }`;
  // (how much, its age, its shade, the last two times how much)
  const FLOW = (noise) => `${HEAD(noise)}
    uniform sampler2D old, body; uniform vec2 res, axis; uniform vec3 way; uniform float dt; out vec4 o;
    float psi(vec2 p) { return 0.95 * vn(p * 0.75 + vec2(t * 0.10, -t * 0.07)) + 0.34 * vn(p * 1.9 + vec2(-t * 0.16, t * 0.13) + 7.0) + 0.05 * vn(p * 4.6 + t * 0.2 + 3.0); }
    void main() {
      vec2 uv = gl_FragCoord.xy / res, p = BOX.xy + vec2(uv.x, 1.0 - uv.y) * BOX.zw; float e = 0.05, off = length(p);
      vec2 curl = vec2(psi(p + vec2(0.0, e)) - psi(p - vec2(0.0, e)), psi(p - vec2(e, 0.0)) - psi(p + vec2(e, 0.0))) / (2.0 * e), out_ = p / (off + 0.25);
      float jet = vn(out_ * 1.7 + vec2(t * 0.11, 9.0 - t * 0.08));   // (some sides give more than others, and it turns)
      vec2 v = way.x * out_ * mix(0.18, 0.95, smoothstep(0.30, 0.72, jet)) * smoothstep(0.0, 0.7, off) + curl * mix(0.30, 0.62, smoothstep(0.3, 1.8, off)) + way.y * vec2(-out_.y, out_.x) * exp(-0.35 * off);
      float al = dot(p, axis), ac = abs(dot(p, vec2(-axis.y, axis.x))), beam = way.z * exp(-ac * ac * 7.0); v += axis * sign(al) * beam * length(axis);
      vec2 b = (p - v * dt - BOX.xy) / BOX.zw; vec4 c = texture(old, vec2(b.x, 1.0 - b.y)); if (b.x < 0.0 || b.y < 0.0 || b.x > 1.0 || b.y > 1.0) c = vec4(0.0);
      float age = c.y / max(c.x, 1e-3); c.y += c.x * dt * 0.25; c *= exp(-dt * (0.34 + 0.55 * smoothstep(0.55, 1.15, age)));
      float m = texture(body, uv).a * smoothstep(1.5, 1.1, off), from = smoothstep(0.42, 0.70, vn(p * 2.6 + vec2(t * 0.22, -t * 0.17))), shade = vn(p * 0.9 + vec2(4.0 - t * 0.06, t * 0.09));
      o = mix(c, vec4(1.0, 0.0, shade, 1.0), m * from * (1.0 - exp(-dt * 5.0)));
    }`;
  const SHED = (noise) => `${HEAD(noise)}
    uniform sampler2D old, body; uniform vec4 at; uniform vec2 res; uniform float lev, cell, front, gold; uniform vec3 deepC[3], lightC[3], hueC[7], crumbC[2]; out vec4 o;   // (at: its centre and its size, in pixels; where the menu begins below it, in its sizes)
    float bayer(ivec2 p) { int v = 0; for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v |= ((x ^ y) * 2 + y) << (2 * (2 - i)); } return (float(v) + 0.5) / 64.0; }
    float grain(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z) - 0.5; }
    vec3 dye(vec2 p) { vec2 b = (p - BOX.xy) / BOX.zw; return b.x < 0.0 || b.y < 0.0 || b.x > 1.0 || b.y > 1.0 ? vec3(0.0) : texture(old, vec2(b.x, 1.0 - b.y)).xyz; }
    vec3 hue(float x) { x = clamp(x, 0.0, 0.9999) * 6.0; int i = int(x); float f = x - float(i); vec3 a = hueC[i], b = hueC[i + 1]; return sqrt(mix(a * a, b * b, f * f * (3.0 - 2.0 * f))); }
    vec4 seen(vec2 p) { vec2 b = (p - BOX.xy) / BOX.zw; return texture(body, vec2(b.x, 1.0 - b.y)); }
    vec3 deep(float x) { return x < 0.5 ? mix(deepC[0], deepC[1], x * 2.0) : mix(deepC[1], deepC[2], x * 2.0 - 1.0); }
    vec3 lights(float x) { return x < 0.5 ? mix(lightC[0], lightC[1], x * 2.0) : mix(lightC[1], lightC[2], x * 2.0 - 1.0); }
    vec4 machine(vec2 f) { // (a cell: the mean of what it covers; under the dots, the same picture, dim)
      vec2 s = floor(f / cell), in_ = f - s * cell; vec4 m = vec4(0.0); for (int i = 0; i < 4; i++) m += 0.25 * seen(((s + vec2(0.25 + 0.5 * float(i & 1), 0.25 + 0.5 * float(i >> 1))) * cell - at.xy) / at.z);
      vec4 u = seen((f - at.xy) / at.z); float by = bayer(ivec2(s) & 7), v = dot(m.rgb, vec3(0.45, 0.45, 0.10)) / max(m.a, 0.05), w = dot(u.rgb, vec3(0.45, 0.45, 0.10)) / max(u.a, 0.05); v = smoothstep(0.12, 0.84, v); w = smoothstep(0.12, 0.84, w);
      vec3 c = by < smoothstep(0.30, 0.60, v) ? lights(smoothstep(0.32, 1.0, v)) : deep(smoothstep(0.0, 0.62, v)); float there = m.a > 0.55 ? 1.0 : step(by, m.a * 1.25 - 0.08), dot_ = step(max(floor(in_.x), floor(in_.y)), cell - 1.9) * there;
      vec3 under = mix(deep(w * 0.7) * 0.55, lights(w) * 0.55, smoothstep(0.45, 0.80, w)); float ua = u.a * 0.82 * smoothstep(0.2, 0.8, u.a); return vec4(mix(under, c, dot_), max(ua, dot_)); }
    void main() {
      vec2 f = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), p = (f - at.xy) / at.z; if (front > 0.5) { vec4 m = machine(f); o = vec4(m.rgb * m.a, m.a) * lev * (1.0 - smoothstep(at.w - 0.40, at.w - 0.05, p.y)); return; }
      float off = length(p), g = grain(floor(f)); vec3 c = dye(p);
      vec2 s = f / cell, in_ = floor(fract(s) * cell + 0.01); vec3 k = dye(((floor(s) + 0.5) * cell - at.xy) / at.z);
      float age = c.y / max(c.x, 0.01), shade = c.z / max(c.x, 0.01), kage = k.y / max(k.x, 0.01), kshade = k.z / max(k.x, 0.01);
      float a = 0.80 * smoothstep(0.0, 0.95, c.x) * mix(0.45, 1.0, vn(p * 1.1 + vec2(t * 0.10, -t * 0.12))), fall = smoothstep(0.30, 0.75, age + 0.25 * (vn(p * 1.8 + t * 0.1) - 0.5));
      float crumb = step(bayer(ivec2(floor(s)) & 7), smoothstep(0.02, 0.40, k.x) * (1.15 - kage)) * step(max(in_.x, in_.y), cell - 1.9); a = mix(a * 0.90, crumb * 0.90, fall);
      vec3 col = hue(mix(age, kage, fall) * 0.95 + 0.42 * (mix(shade, kshade, fall) - 0.42)); float lit = 0.5 + 0.5 * vn(p * 1.4 - t * 0.12); col *= mix(0.55, 1.05, lit); col = mix(col, mix(crumbC[0], crumbC[1], smoothstep(0.45, 0.65, kshade)), 0.75 * fall);
      { // the body of colour: lobes that wander, dark behind the object, lit at the rim, pale on one side, deep on the other
        vec2 d = p + 0.55 * (vec2(vn(p * 0.9 + t * 0.09), vn(p * 0.9 - t * 0.08 + 5.0)) - 0.5); float r = length(d * vec2(1.0, 0.92)), turn = t * 0.13, lobe = 1.70 + 0.60 * (vn(normalize(d + 1e-4) * 1.3 + t * 0.10) - 0.5) * 2.0;
        float x = r / lobe, side = dot(d, vec2(cos(turn), sin(turn))) / lobe; float h = smoothstep(1.05, 0.10, x) * 0.50; vec3 hc = mix(deepC[0], hue(0.66 - 0.30 * side + 0.14 * x), smoothstep(0.30, 0.92, x + 0.22 * side)) * mix(1.0, 0.8, x);
        col = hc * h * (1.0 - a) + col * a; a = a + h * (1.0 - a); col /= max(a, 0.01); }
      a *= (1.0 - 0.92 * smoothstep(at.w - 0.45, at.w + 0.45, p.y)) * (1.0 - 0.60 * smoothstep(1.2, 2.6, p.x)) * smoothstep(4.3, 2.8, p.x) * smoothstep(2.9, 2.3, p.y) * smoothstep(-2.6, -1.6, p.x) * smoothstep(-2.0, -1.2, p.y);   // (thin behind the title, clear of the menu and of the list)
      col += g * 0.05; o = vec4(clamp(col, 0.0, 1.0) * a, a) * lev;
    }`;

  /** The objects of one canvas. gl: its context; begin, places: how it makes a program and finds its uniforms; noise:
      ground.js's; half: whether it can keep the flow (else the objects alone); want: [[kind, palette], ...], one a place.
      programs: to wait for; jobs: the solids to make, a piece at a time; then finish(), then draw(i, ...). */
  window.Instruments = { KINDS, PALETTES, open: (gl, { begin, places, noise, half, want }) => {
    const W = 840, H = Math.round(W * BOX[3] / BOX[2]), k = W / BOX[2]; const kinds = [...new Set(want.map((w) => w[0]))]; const made = {}; let flowP, shedP, FU, SU, body, dpr = 1, res = [1, 1];
    shedP = begin(FULL, SHED(noise)); if (half) flowP = begin(FULL, FLOW(noise)); let turnedP = null;
    for (const n of kinds) { if (KINDS[n].parts) { turnedP ??= begin(TURNED_V, TURNED(noise), ['p', 'n', 'life']); made[n] = { V: [] }; } else made[n] = { p: begin(FULL, MARCHED(noise, n)) }; }
    const jobs = kinds.flatMap((n) => (KINDS[n].parts ? [...KINDS[n].parts().map((f) => () => { f(made[n].V); }), () => { const m = made[n], vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.V), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); if (m.V.life) { const L = new Float32Array(m.V.length / 2); for (const [a, b, ...x] of m.V.life) for (let i = a; i < b; i++) L.set(x, i * 3); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, L, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0); }
      gl.bindVertexArray(null); m.vao = vao; m.n = m.V.length / 6; m.V = null; }] : []));
    const tex = (inner, type) => { const x = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, x); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, W, H, 0, gl.RGBA, type, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f }; };
    const slots = want.map(([kind, palette]) => ({ kind, pal: PALETTES[palette], dye: null, last: 0 })); let TU = null;
    const bind = (u, x) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, x); };
    const finish = () => { SU = places(shedP); if (flowP) FU = places(flowP); if (turnedP) TU = places(turnedP); for (const n of kinds) if (made[n].p) made[n].U = places(made[n].p);
      body = tex(gl.RGBA8, gl.UNSIGNED_BYTE); const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      const none = tex(gl.RGBA8, gl.UNSIGNED_BYTE); for (const s of slots) s.none = none; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); };
    /** Its picture, as it stands at the moment t. */
    const picture = (s, t) => { const K = KINDS[s.kind], m = made[s.kind], rot = mat(...K.pose(t)); gl.bindFramebuffer(gl.FRAMEBUFFER, body.f); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (m.vao) { gl.enable(gl.DEPTH_TEST); gl.useProgram(turnedP); gl.uniform1f(TU.t, t); gl.uniform1f(TU.era, K.era ? K.era(t) : 0); gl.uniform1f(TU.hung, s.kind === 'cryostat' ? 1 : 0); gl.uniformMatrix3fv(TU.rot, false, rot); gl.uniform2f(TU.res, W, H); gl.uniform3f(TU.at, -BOX[0] * k, -BOX[1] * k, k * K.size); gl.uniform3fv(TU.rim, s.pal.deep.slice(3, 6)); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); gl.bindVertexArray(null); }
      else { const r = (K.reach || 1.2) * k, x = -BOX[0] * k, y = H + BOX[1] * k; gl.disable(gl.DEPTH_TEST); gl.useProgram(m.p); gl.uniform1f(m.U.t, t); gl.uniformMatrix3fv(m.U.rot, false, rot); gl.uniform2f(m.U.res, W, H); gl.uniform1f(m.U.size, K.size); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x - r), Math.max(0, y - r), 2 * r, 2 * r); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); }
      gl.disable(gl.DEPTH_TEST); return rot; };
    const carry = (s, t, rot, now) => { const K = KINDS[s.kind], fresh = !s.last; const gap = fresh ? 0 : Math.min(0.05, (now - s.last) / 1000); s.last = now; if (!s.dye) s.dye = [0, 1].map(() => tex(gl.RGBA16F, gl.HALF_FLOAT)); gl.viewport(0, 0, W, H);
      if (fresh) for (const q of s.dye) { gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clear(gl.COLOR_BUFFER_BIT); }
      const a = K.axis || [0, 0, 0], ax = [rot[0] * a[0] + rot[3] * a[1] + rot[6] * a[2], -(rot[1] * a[0] + rot[4] * a[1] + rot[7] * a[2])];
      gl.useProgram(flowP); gl.uniform2f(FU.res, W, H); gl.uniform1i(FU.old, 3); gl.uniform1i(FU.body, 4); gl.uniform3f(FU.way, ...K.way); gl.uniform2f(FU.axis, ...ax); gl.uniform1f(FU.t, t); gl.uniform1f(FU.dt, gap); bind(4, body.x); bind(3, s.dye[0].x); gl.bindFramebuffer(gl.FRAMEBUFFER, s.dye[1].f); gl.drawArrays(gl.TRIANGLES, 0, 3); s.dye.reverse(); };
    /** Draw the object of place i: x, y, size in css pixels, y from the top; lev: how strong; edge: where what is below it begins. */
    const draw = (i, { x, y, size, lev, t, now, edge, still }) => { const s = slots[i], P = s.pal; const rot = picture(s, t); if (flowP && !still) carry(s, t, rot, now); x *= dpr; y *= dpr; size *= dpr;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, ...res); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(shedP); bind(3, s.dye ? s.dye[0].x : s.none.x); bind(4, body.x); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(SU.old, 3); gl.uniform1i(SU.body, 4); gl.uniform2f(SU.res, ...res); gl.uniform4f(SU.at, x, y, size, (edge * dpr - y) / size); gl.uniform1f(SU.t, t); gl.uniform1f(SU.lev, lev); gl.uniform3fv(SU.deepC, P.deep); gl.uniform3fv(SU.lightC, P.lights); gl.uniform3fv(SU.hueC, P.hue); gl.uniform3fv(SU.crumbC, P.crumbs);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x + BOX[0] * size), res[1] - (y + (BOX[1] + BOX[3]) * size), BOX[2] * size, BOX[3] * size);
      for (const front of [0, 1]) { gl.uniform1f(SU.front, front); gl.uniform1f(SU.cell, Math.max(3, Math.round((front ? 2 : 3) * dpr))); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.SCISSOR_TEST); };
    return { programs: [shedP, flowP, turnedP, ...kinds.map((n) => made[n].p)].filter(Boolean), jobs, finish, draw, rest: (i) => { slots[i].last = 0; }, fit: (w, h, d) => { res = [w, h]; dpr = d; } };
  } };
})();
