/* Siege's own materials, painted once by the graphics card into a texture array (render.js): each a tile of five
   units, seamless, its colour and gloss in one layer, its relief (a normal) and its crevices' shade in another.
   Procedural: periodic value noise, Voronoi stones (border distance, Quilez), bonds of blocks and bricks.
   Units: q in map units across the tile (0..5); on a wall, q.y runs downwards (render.js's v = -z / 5). */
(function () {
  const NAMES = ['ashlar', 'mossyStone', 'rubble', 'brickRunning', 'brickHerringbone', 'cobbles', 'flagstones', 'slateTiles',
    'shingles', 'oakPlanks', 'planksUpright', 'halfTimber', 'beatenEarth', 'pebbles', 'grass', 'water'];
  // one small program a material (KIND set before compiling: the others' branches fold away), then the relief from its height
  const FS = (kind) => `#version 300 es
precision highp float; precision highp int;
#define uKind ${kind}
uniform float uTS;
layout(location = 0) out vec4 oAlb; layout(location = 1) out vec4 oH;
const float TL = 5.0;
uint pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v.x ^ v.y ^ v.z; }
float hf(vec2 i, float s) { return float(pcg(uvec3(ivec3(int(floor(i.x)), int(floor(i.y)), int(s)) + 65536))) / 4294967295.0; }
// value noise and its sum, wrapping every N cells (N integer: TL times the frequency)
float vn(vec2 p, vec2 N, float s) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, N); vec2 b = mod(i + 1.0, N);
  return mix(mix(hf(a, s), hf(vec2(b.x, a.y), s), f.x), mix(hf(vec2(a.x, b.y), s), hf(b, s), f.x), f.y); }
float fbm(vec2 p, vec2 N, float s, int o) { float a = 0.5; float r = 0.0; float w = 0.0; for (int k = 0; k < 6; k++) { if (k >= o) break; r += a * vn(p, N, s + float(k) * 13.0); w += a; p *= 2.0; N *= 2.0; a *= 0.5; } return r / w; }
float nz(vec2 q, float f, float s, int o) { return fbm(q * f, vec2(TL * f), s, o); } // (q in units, f cells a unit: TL * f must be whole)
// Voronoi: x the distance to the cell's border, y the cell's hash, z the distance to its seed (cell units)
vec3 voro(vec2 p, vec2 N, float s, float jit) {
  vec2 n = floor(p); vec2 f = fract(p); vec2 mr = vec2(0.0); vec2 mg = vec2(0.0); float md = 8.0; float id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j); vec2 c = mod(n + g, N); vec2 o = 0.5 + (vec2(hf(c, s), hf(c, s + 17.0)) - 0.5) * jit; vec2 r = g + o - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = hf(c, s + 33.0); } }
  float bd = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j); vec2 c = mod(n + g, N); vec2 o = 0.5 + (vec2(hf(c, s), hf(c, s + 17.0)) - 0.5) * jit; vec2 r = g + o - f;
    if (dot(mr - r, mr - r) > 1e-5) bd = min(bd, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec3(bd, id, sqrt(md));
}
// a bond of blocks: rows across the tile, k blocks a row (kmin + up to kvar more), each row shifted; x: the distance to the block's edge (units), y: its hash, zw: where in it (0..1)
vec4 bond(vec2 q, float rows, float kmin, float kvar, float half_, float s) {
  float ch = TL / rows; float r = floor(q.y / ch); float k = kmin + floor(hf(vec2(r, 1.0), s) * (kvar + 0.999)); float L = TL / k;
  float off = half_ > 0.5 ? mod(r, 2.0) * 0.5 * L : hf(vec2(r, 2.0), s) * L; float x = q.x + off; float c = floor(x / L); float lx = x - c * L; float ly = q.y - r * ch;
  return vec4(min(min(lx, L - lx), min(ly, ch - ly)), hf(vec2(mod(c, k), r) + 7.0, s), lx / L, ly / ch);
}
struct Mat { vec3 a; float h; float g; float ao; };
vec3 tint(vec3 c, float v, float amt) { return c * (1.0 - amt + 2.0 * amt * v); }
// a dressed stone face: raised from the joint by its bevel, chipped at the arrises, pitted
Mat dressed(vec2 q, vec4 b, float mortar, vec3 stoneA, vec3 stoneB, vec3 joint, float s) {
  float chip = (nz(q, 9.0, s + 3.0, 3) - 0.5) * 0.016; float d = b.x - mortar * 0.5 + chip; float face = smoothstep(0.0, 0.014, d);
  float pit = nz(q, 14.0, s + 5.0, 4); float fine = nz(q, 46.0, s + 9.0, 2); float v2 = hf(vec2(b.y * 977.0, 3.0), s);
  vec3 st = mix(stoneA, stoneB, b.y) * (0.86 + 0.28 * v2) * (0.8 + 0.34 * pit) * (0.92 + 0.16 * fine) * (0.9 + 0.1 * smoothstep(0.0, 0.05, d)); // (each block its own tone; the arrises dirtier)
  vec3 jt = joint * (0.85 + 0.3 * nz(q, 30.0, s + 11.0, 2));
  Mat m; m.a = mix(jt, st, face); m.h = face * (0.018 + 0.006 * pit + 0.002 * fine) + (1.0 - face) * 0.004 * fine; m.g = 0.12 + 0.1 * face * (1.0 - pit); m.ao = mix(0.55, 1.0, smoothstep(0.0, 0.05, d)); return m;
}
Mat planks(vec2 q, float across, float s) { // (boards along x, 'across' boards in the tile)
  vec4 b = bond(q, across, 2.0, 2.0, 0.0, s); float seam = smoothstep(0.0, 0.006, b.x - 0.003);
  float grain = nz(vec2(q.x * 0.25, q.y * 6.0), 4.0, s + b.y * 50.0, 4); float ring = sin((q.y * 90.0 + grain * 14.0 + b.y * 40.0)) * 0.5 + 0.5;
  vec3 wood = mix(vec3(0.46, 0.31, 0.18), vec3(0.36, 0.23, 0.13), b.y) * (0.8 + 0.25 * grain) * (0.9 + 0.12 * ring) * (0.9 + 0.15 * nz(q, 2.0, s + 21.0, 3));
  float ch = TL / across; vec2 nail = vec2(min(b.z, 1.0 - b.z) * TL / (2.0 + 2.0), abs(b.w - 0.5) - 0.28); float nl = length(vec2(nail.x - 0.04, nail.y * ch)); float isN = 1.0 - smoothstep(0.008, 0.012, nl);
  Mat m; m.a = mix(vec3(0.08, 0.06, 0.05), mix(wood, vec3(0.16, 0.15, 0.15), isN), seam); m.h = seam * (0.006 + 0.003 * ring + 0.003 * grain) - isN * 0.002; m.g = 0.22 + 0.15 * isN; m.ao = mix(0.5, 1.0, seam); return m;
}
Mat mat(vec2 q) {
  Mat m;
  if (uKind == 0 || uKind == 1) { // ashlar; mossy stone: the same, damp, moss in the joints and spreading
    vec4 b = bond(q, 20.0, 7.0, 3.0, 0.0, 1.0); m = dressed(q, b, 0.009, vec3(0.68, 0.62, 0.53), vec3(0.55, 0.55, 0.54), vec3(0.36, 0.33, 0.29), 1.0);
    m.a *= 1.0 - 0.14 * smoothstep(0.45, 0.8, nz(vec2(q.x * 3.0, q.y * 0.25), 2.0, 44.0, 4)); // (rain's streaks down the stone)
    if (uKind == 1) { float mo = smoothstep(0.5, 0.72, nz(q, 1.2, 40.0, 5) + (1.0 - m.ao) * 0.6 + 0.1 * nz(q, 12.0, 41.0, 2));
      m.a = mix(m.a * vec3(0.78, 0.8, 0.76), vec3(0.24, 0.32, 0.12) * (0.7 + 0.5 * nz(q, 24.0, 42.0, 3)), mo); m.h += mo * 0.006 * nz(q, 30.0, 43.0, 2); m.g *= 1.0 - mo; }
  } else if (uKind == 2) { // rubble: rough stones, flattish, in thick lime
    vec3 v = voro(vec2(q.x * 4.0, q.y * 5.6), vec2(20.0, 28.0), 3.0, 0.85); float d = v.x * 0.2 - 0.014 + (nz(q, 8.0, 4.0, 3) - 0.5) * 0.02; float st = smoothstep(0.0, 0.02, d);
    vec3 c = mix(mix(vec3(0.52, 0.5, 0.47), vec3(0.6, 0.54, 0.44), v.y), vec3(0.42, 0.42, 0.43), step(0.7, fract(v.y * 7.0))) * (0.78 + 0.35 * nz(q, 16.0, 5.0, 4));
    m.a = mix(vec3(0.6, 0.57, 0.51) * (0.85 + 0.25 * nz(q, 30.0, 6.0, 2)), c, st); m.h = st * (0.012 + 0.025 * sqrt(clamp(d * 12.0, 0.0, 1.0)) + 0.006 * nz(q, 18.0, 7.0, 3)); m.g = 0.1; m.ao = mix(0.5, 1.0, smoothstep(0.0, 0.04, d));
  } else if (uKind == 3) { // brick, running bond
    vec4 b = bond(q, 60.0, 20.0, 0.0, 1.0, 8.0); float burnt = step(0.86, b.y);
    m = dressed(q, b, 0.011, vec3(0.55, 0.27, 0.18), vec3(0.47, 0.22, 0.15), vec3(0.6, 0.57, 0.5), 8.0); m.a = mix(m.a, m.a * vec3(0.55, 0.5, 0.5), burnt * smoothstep(0.0, 0.02, b.x));
  } else if (uKind == 4) { // brick paving, basket weave: three bricks a square, the squares turned in turn
    float W = TL / 60.0; vec2 c = floor(q / (3.0 * W)); vec2 l = q - c * 3.0 * W; bool turn = mod(c.x + c.y, 2.0) > 0.5; if (turn) l = l.yx;
    float r = floor(l.y / W); float ly = l.y - r * W; float d = min(min(l.x, 3.0 * W - l.x), min(ly, W - ly)); float id = hf(c * 3.0 + vec2(r, turn ? 1.0 : 0.0), 9.0);
    m = dressed(q, vec4(d, id, 0.0, 0.0), 0.008, vec3(0.5, 0.31, 0.23), vec3(0.4, 0.26, 0.2), vec3(0.4, 0.38, 0.34), 9.0); m.g += 0.06;
    m.a *= 0.78 + 0.3 * nz(q, 1.4, 45.0, 4); // (worn and dirty where the feet go)
  } else if (uKind == 5) { // cobbles: rounded setts, sand between, polished by feet
    vec4 b = bond(q, 36.0, 26.0, 10.0, 0.0, 10.0); float chip = (nz(q, 12.0, 11.0, 3) - 0.5) * 0.028; float d = b.x - 0.007 + chip; float st = smoothstep(0.0, 0.006, d);
    float dome = smoothstep(0.0, 0.035, d); float sp = nz(q, 80.0, 12.0, 2); float v2 = hf(vec2(b.y * 811.0, 5.0), 10.0);
    vec3 c = (v2 < 0.33 ? vec3(0.5, 0.49, 0.47) : v2 < 0.66 ? vec3(0.42, 0.43, 0.46) : vec3(0.5, 0.45, 0.39)) * (0.8 + 0.4 * b.y) * (0.88 + 0.18 * nz(q, 22.0, 13.0, 3)) * (0.9 + 0.2 * step(0.62, sp));
    m.a = mix(vec3(0.27, 0.24, 0.2) * (0.8 + 0.3 * nz(q, 40.0, 14.0, 2)), c * (0.88 + 0.14 * dome), st); m.h = st * (0.008 + 0.016 * dome); m.g = 0.12 + 0.35 * dome * st; m.ao = mix(0.4, 1.0, smoothstep(0.0, 0.03, d));
  } else if (uKind == 6) { // flagstones: big worn slabs, a few cracks
    vec4 b = bond(q, 8.0, 4.0, 3.0, 0.0, 15.0); m = dressed(q, b, 0.02, vec3(0.6, 0.57, 0.5), vec3(0.52, 0.5, 0.47), vec3(0.4, 0.37, 0.32), 15.0);
    vec3 v = voro(q * 2.4, vec2(12.0), 16.0, 1.0); float crack = (1.0 - smoothstep(0.0, 0.025, v.x)) * step(0.55, b.y) * step(0.02, b.x);
    m.a *= 1.0 - 0.55 * crack; m.h -= crack * 0.004; m.ao *= 1.0 - 0.35 * crack; m.g += 0.12 * smoothstep(0.03, 0.1, b.x);
  } else if (uKind == 7) { // slate: dark, split in layers, a little sheen
    vec4 b = bond(q, 14.0, 9.0, 4.0, 0.0, 17.0); float lay = nz(vec2(q.x * 0.3, q.y * 3.0), 6.0, 18.0, 4); float v2 = hf(vec2(b.y * 613.0, 7.0), 17.0);
    m = dressed(q, b, 0.016, v2 < 0.5 ? vec3(0.33, 0.36, 0.4) : vec3(0.36, 0.34, 0.33), vec3(0.24, 0.27, 0.3), vec3(0.1, 0.1, 0.11), 17.0); m.a *= 0.8 + 0.4 * lay; m.h += 0.004 * step(0.55, lay); m.g = 0.4 * m.ao;
  } else if (uKind == 8) { // wooden shingles, each row over the next (thicker at its foot), weathered grey
    vec4 b = bond(q, 30.0, 30.0, 8.0, 0.0, 19.0); float gap = smoothstep(0.0, 0.004, b.x - 0.003 + (nz(q, 20.0, 20.0, 2) - 0.5) * 0.004);
    float gr = nz(vec2(q.x * 6.0, q.y * 0.4), 4.0, 21.0 + b.y * 30.0, 4);
    vec3 c = mix(vec3(0.42, 0.35, 0.27), vec3(0.47, 0.46, 0.43), b.y) * (0.75 + 0.35 * gr); float moss = smoothstep(0.62, 0.8, nz(q, 1.0, 22.0, 4));
    m.a = mix(vec3(0.1, 0.08, 0.07), mix(c, vec3(0.27, 0.33, 0.15), moss * 0.7), gap); m.h = gap * (0.004 + 0.014 * b.w + 0.002 * gr); m.g = 0.08; m.ao = mix(0.45, 1.0, gap) * (0.7 + 0.3 * b.w);
  } else if (uKind == 9) { m = planks(q, 20.0, 23.0); // boards along x (floors, ceilings)
  } else if (uKind == 10) { m = planks(q.yx, 18.0, 25.0); // boards upright (crates, doors)
  } else if (uKind == 11) { // half-timbering: oak posts, rails and braces over lime plaster (rails at the storey's foot and sill: q.y 0, 1.5, 2.5, 4)
    float px = mod(q.x, 1.25); float post = min(px, 1.25 - px) - 0.07; float rl = 9.0; for (int i = 0; i < 4; i++) { float y = float[4](0.0, 1.5, 2.5, 4.0)[i]; float dy = abs(q.y - y); rl = min(rl, min(dy, TL - dy) - 0.08); }
    float bay = floor(q.x / 1.25); float ys = q.y < 2.5 ? 0.0 : 2.5; float dir = mod(bay + (ys > 0.0 ? 1.0 : 0.0), 2.0) > 0.5 ? 1.0 : -1.0;
    vec2 lp = vec2(px - 0.625, q.y - ys - 1.25); float brace = abs(lp.y - dir * lp.x * 1.6) / sqrt(1.0 + 2.56) - 0.055; brace = max(brace, abs(lp.x) - 0.6);
    float tim = min(min(post, rl), brace); float isT = 1.0 - smoothstep(-0.004, 0.004, tim); float along = post < rl ? q.y : q.x;
    float gr = nz(post < rl ? vec2(q.x * 8.0, q.y * 0.5) : vec2(q.x * 0.5, q.y * 8.0), 4.0, 26.0, 4);
    vec3 wood = vec3(0.24, 0.16, 0.1) * (0.75 + 0.45 * gr); vec3 pl = vec3(0.8, 0.77, 0.71) * (0.8 + 0.26 * nz(q, 3.0, 27.0, 5)) * (0.94 + 0.08 * nz(q, 40.0, 28.0, 2));
    pl *= 1.0 - 0.12 * smoothstep(0.55, 0.8, nz(vec2(q.x * 2.0, q.y * 0.3), 3.0, 29.0, 4)); // (rain's streaks down the plaster)
    m.a = mix(pl * (0.8 + 0.2 * smoothstep(0.0, 0.06, tim)), wood, isT); m.h = isT * (0.02 + 0.004 * gr) + (1.0 - isT) * 0.003 * nz(q, 25.0, 30.0, 3); m.g = 0.06; m.ao = isT > 0.5 ? 1.0 : mix(0.6, 1.0, smoothstep(0.0, 0.05, tim));
  } else if (uKind == 12) { // beaten earth: dust, darker hollows, small stones
    float e = nz(q, 1.6, 31.0, 6); vec3 v = voro(q * 12.0, vec2(60.0), 32.0, 0.9); float peb = step(0.82, v.y) * smoothstep(0.0, 0.08, v.x - 0.22);
    vec3 c = mix(vec3(0.5, 0.41, 0.29), vec3(0.38, 0.3, 0.21), smoothstep(0.35, 0.65, e)) * (0.88 + 0.2 * nz(q, 30.0, 33.0, 3));
    m.a = mix(c, vec3(0.55, 0.53, 0.5) * (0.7 + 0.5 * fract(v.y * 13.0)), peb); m.h = e * 0.02 + peb * 0.008; m.g = 0.05; m.ao = 0.85 + 0.15 * e;
  } else if (uKind == 14) { // grass: tufts (blades as streaks of noise), bare earth showing in patches, clover's darker green
    float bare = smoothstep(0.62, 0.78, nz(q, 0.8, 46.0, 5)); float bl = nz(vec2(q.x * 3.0, q.y * 0.6), 20.0, 47.0, 3) * 0.55 + nz(vec2(q.x * 0.6, q.y * 3.0), 20.0, 48.0, 3) * 0.45; float tuft = nz(q, 3.0, 49.0, 4);
    vec3 gr = mix(vec3(0.24, 0.34, 0.12), vec3(0.42, 0.46, 0.2), tuft) * (0.7 + 0.5 * bl); vec3 dirt = vec3(0.42, 0.35, 0.24) * (0.85 + 0.25 * nz(q, 20.0, 50.0, 3));
    m.a = mix(gr, dirt, bare * 0.85); m.h = (1.0 - bare) * 0.008 * bl + 0.004 * tuft; m.g = 0.04; m.ao = 0.75 + 0.25 * bl;
  } else if (uKind == 15) { // water (its ripples move in render.js): deep, a little green
    m.a = vec3(0.13, 0.2, 0.2) * (0.9 + 0.2 * nz(q, 1.0, 51.0, 4)); m.h = 0.002 * nz(q, 6.0, 52.0, 3); m.g = 0.95; m.ao = 1.0;
  } else { // pebbles: gravel, every cell a stone
    vec3 v = voro(q * 10.0, vec2(50.0), 34.0, 1.0); float st = smoothstep(0.0, 0.08, v.x - 0.04); float dome = sqrt(clamp(v.x * 3.0, 0.0, 1.0));
    vec3 c = mix(mix(vec3(0.55, 0.53, 0.5), vec3(0.6, 0.52, 0.42), fract(v.y * 3.0)), vec3(0.4, 0.4, 0.41), step(0.75, fract(v.y * 7.0))) * (0.85 + 0.2 * dome);
    m.a = mix(vec3(0.42, 0.38, 0.32), c * 1.08, st); m.h = st * 0.012 * dome; m.g = 0.2 * st; m.ao = mix(0.5, 1.0, st);
  }
  return m;
}
void main() { // (the height in two bytes: 0..0.064 units in 65536 steps)
  vec2 q = gl_FragCoord.xy * (TL / uTS); Mat m = mat(q); float hn = floor(clamp(m.h / 0.064, 0.0, 1.0) * 65535.0);
  oAlb = vec4(clamp(m.a, 0.0, 1.0), clamp(m.g, 0.0, 1.0)); oH = vec4(floor(hn / 256.0) / 255.0, mod(hn, 256.0) / 255.0, clamp(m.ao, 0.0, 1.0), 1.0);
}`;
  const RELIEF_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uH; uniform float uTS; out vec4 o;
float hAt(ivec2 p) { int s = int(uTS); vec4 t = texelFetch(uH, ivec2((p.x + s) % s, (p.y + s) % s), 0); return (t.r * 65280.0 + t.g * 255.0) / 65535.0 * 0.064; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float e = 5.0 / uTS;
  vec3 n = normalize(vec3(-(hAt(p + ivec2(1, 0)) - hAt(p - ivec2(1, 0))) / (2.0 * e), -(hAt(p + ivec2(0, 1)) - hAt(p - ivec2(0, 1))) / (2.0 * e), 1.0));
  o = vec4(n * 0.5 + 0.5, texelFetch(uH, p, 0).b); }`;
  window.SIEGE_MATERIALS = { NAMES, FS, RELIEF_FS };
}());
