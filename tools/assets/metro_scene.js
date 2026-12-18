/* The ghost station, for tools/assets/metro_bake.py: a ray marched through a signed-distance model of a
   Paris station, in metres, rendered once at build time into public/metro/station-*.webp (the page shows
   the picture; nothing is drawn by the visitor's graphics card). Section: platforms at y = 0 (4 m wide,
   z in [3, 7] and [-7, -3]), the track bed at y = -1 with two tracks (z = +-1.5); the vault, an ellipse
   (half-width 7, rise 3.3) over walls standing 2.2 m, 80 m long; tunnels either end, a lower ellipse.
   Furnished in the network's blue (tiled bench, seats, enamel plates, exit signs; direction signs white),
   dark poster screens in metal frames, the clear-bagged bins; the tiles aged; people waiting, rats between
   the rails, pigeons. A lab took it over and left it: racks against the far wall, junk over both platforms (monitors,
   towers, boxes, boards, tools, cables), work lamps, a Minitel on a stand. Lit low and cold: two strips over the platforms
   shining down (line lights, soft shadows, their streaks in the glaze), the tunnels' lamps. The samples,
   jittered, are averaged in a float buffer. Text (plates, signs) comes from a canvas atlas. */
export const SPACING = 200;

const VERT = `#version 300 es
in vec2 a; out vec2 v;
void main() { v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform vec3 uCam; uniform vec3 uLook; uniform float uTime, uN, uMinW;
uniform vec4 uMinitel; // (the Minitel's stand: x, z, the way it faces)
uniform float uMask; // (0: the picture; 1-4: where that live surface is seen, white, for the page's masks)
uniform vec2 uJitter; uniform sampler2D uPrev, uAtlas; uniform float uSpacing; uniform vec4 uTint0, uTint1;
uniform vec4 uP[9]; uniform float uPh[9], uPSt; // (the people at station uPSt, from metro.js: x, z, facing, kind (+ .25: a long coat); their strides' phases)

#define HALF 40.
#define LY 3.05
#define LZ 5.55
const float PI = 3.14159265;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return .5 * noise(p) + .25 * noise(p * 2.03 + 7.) + .125 * noise(p * 4.1 + 3.); }
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float sdRBox(vec3 p, vec3 b, float r) { return sdBox(p, b - r) - r; }
float sdCap(vec3 p, vec3 a, vec3 b) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - .035; }
float sdCap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.) / k1; }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }

// signed distance to an ellipse (negative inside): the closest point's angle by Newton's method, started
// at the scaled angle (exact to 1e-4 m in 4 steps here; the scaled-radius bound smeared the soft shadows)
float sdEllipse(vec2 p, vec2 ab) {
  p = abs(p);
  float t = atan(p.y * ab.x, p.x * ab.y);
  for (int i = 0; i < 4; i++) {
    vec2 c = ab * vec2(cos(t), sin(t)), dc = ab * vec2(-sin(t), cos(t)), r = c - p;
    t = clamp(t - dot(r, dc) / (dot(dc, dc) - dot(r, c)), 0., 1.5707963);
  }
  return length(ab * vec2(cos(t), sin(t)) - p) * sign(length(p / ab) - 1.);
}
float profile(vec2 q, float a, float b, float wallTop) {
  q.x = abs(q.x); q.y -= wallTop;
  if (q.y < 0.) return q.x - a;
  return sdEllipse(q, vec2(a, b));
}
float station(float x) { return floor(x / uSpacing + .5); }

// ---- the people on the platforms and the animals ------------------------------------------------------------
// a person in its own frame (x forward, y up, z to its left; feet, or a seat's front edge, at the origin):
// vec2(distance, part): 0 coat, 1 trousers, 2 skin, 3 hair, 4 shoes. kind: 0 standing, 1 sitting, 2 walking
vec2 person(vec3 q, float kind, float ph, float coat) {
  vec2 r = vec2(1e9, 0.); float d;
  if (kind != 1.) {
    float sw = kind == 2. ? sin(ph) * .24 : 0.;
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1. : 1.;
      d = sdCap(q, vec3(0., .9, s * .095), vec3(s * sw, .07, s * .11), .072); if (d < r.x) r = vec2(d, q.y < .12 ? 4. : 1.);
      d = sdCap(q, vec3(0., 1.42, s * .225), vec3(-s * sw * .6, .94, s * .25), .052); if (d < r.x) r = vec2(d, q.y < 1.0 ? 2. : 0.);
    }
    d = smin(sdEll(q - vec3(0., 1.25, 0.), vec3(.14, .25, .21)), sdEll(q - vec3(0., .95, 0.), vec3(.13, .17, .18)), .1);
    if (coat > .5) d = smin(d, sdEll(q - vec3(0., .72, 0.), vec3(.15, .3, .2)), .08); // (a long coat)
    if (d < r.x) r = vec2(d, 0.);
    d = sdCap(q, vec3(0., 1.45, 0.), vec3(.01, 1.55, 0.), .045); if (d < r.x) r = vec2(d, 2.);
    d = sdEll(q - vec3(.01, 1.63, 0.), vec3(.1, .115, .09)); if (d < r.x) r = vec2(d, q.y > 1.66 && q.x < .06 ? 3. : 2.);
  } else {
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1. : 1.;
      d = sdCap(q, vec3(-.3, .52, s * .1), vec3(.1, .54, s * .11), .08); if (d < r.x) r = vec2(d, 1.);
      d = sdCap(q, vec3(.1, .54, s * .11), vec3(.14, .07, s * .11), .068); if (d < r.x) r = vec2(d, q.y < .12 ? 4. : 1.);
      d = sdCap(q, vec3(-.27, 1.06, s * .225), vec3(.06, .66, s * .17), .052); if (d < r.x) r = vec2(d, q.x > .0 ? 2. : 0.);
    }
    d = smin(sdEll(q - vec3(-.27, .95, 0.), vec3(.14, .25, .21)), sdEll(q - vec3(-.3, .62, 0.), vec3(.15, .14, .19)), .1);
    if (d < r.x) r = vec2(d, 0.);
    d = sdEll(q - vec3(-.24, 1.33, 0.), vec3(.1, .115, .09)); if (d < r.x) r = vec2(d, q.y > 1.36 && q.x < -.18 ? 3. : 2.);
  }
  return r;
}
// the people at the camera's station, placed each frame by metro.js: a cheap box test first, the figure
// only close by
vec2 people(vec3 p, float lx) {
  vec2 r = vec2(1e9, 0.);
  for (int k = 0; k < 9; k++) {
    vec4 P = uP[k];
    float dx = lx - P.x, dz = p.z - P.y, cheb = max(abs(dx), abs(dz));
    if (cheb > .9) { if (cheb - .55 < r.x) r = vec2(cheb - .55, 0.); continue; }
    float kind = floor(P.w), coat = fract(P.w) > .1 ? 1. : 0.;
    vec2 f = vec2(cos(P.z), sin(P.z)), l = vec2(-f.y, f.x), dp = vec2(dx, dz);
    vec2 d = person(vec3(dot(dp, f), p.y, dot(dp, l)), kind, uPh[k], coat);
    if (d.x < r.x) r = vec2(d.x, 40. + float(k) * 5. + d.y);
  }
  return r;
}
// the rats between the rails, running in starts; the pigeons on the platforms, pecking
vec2 animals(vec3 p, float si, float lx) {
  vec2 r = vec2(1e9, 0.); float d;
  if (p.y < -.8) for (int k = 0; k < 3; k++) {
    float h = hash(vec2(si + 3., float(k))), u = uTime * (.3 + .2 * h) + h * 9.;
    float x = mod((floor(u) + smoothstep(0., .28, fract(u))) * 1.7 + h * 40., 34.) - 17.;
    vec3 q = vec3(lx - x, p.y + .945, p.z - (k == 1 ? 1.5 + .55 : -1.5 + (k == 0 ? .58 : -.58)));
    if (length(q) > .5) { float bd = length(q) - .4; if (bd < r.x) r = vec2(bd, 0.); continue; }
    d = sdEll(q, vec3(.1, .052, .048)); d = min(d, sdEll(q - vec3(.1, -.008, 0.), vec3(.055, .033, .032)));
    d = min(d, sdCap(q, vec3(-.08, -.02, 0.), vec3(-.3, -.045, .03 * sin(uTime * 9. + h * 6.)), .007));
    if (d < r.x) r = vec2(d, 16.);
  }
  if (abs(p.y) < .35) for (int k = 0; k < 3; k++) {
    float h = hash(vec2(si + 5., float(k) + 1.7));
    vec3 pos = k == 2 ? vec3(6.4, 0., 3.75) : vec3(-14. + h * 30. + float(k) * 4., 0., -3.65 - h * .9);
    float face = h * 6.28, peck = smoothstep(.55, 1., sin(uTime * (4. + h) + h * 20.));
    vec3 dp = vec3(lx, p.y, p.z) - pos; vec2 f = vec2(cos(face), sin(face));
    vec3 q = vec3(dot(dp.xz, f), dp.y, dot(dp.xz, vec2(-f.y, f.x)));
    if (length(q - vec3(0., .12, 0.)) > .45) { float bd = length(q - vec3(0., .12, 0.)) - .3; if (bd < r.x) r = vec2(bd, 0.); continue; }
    d = sdEll(q - vec3(0., .13, 0.), vec3(.14, .075, .07));
    d = min(d, length(q - vec3(.12 + .03 * peck, .22 - .12 * peck, 0.)) - .036);
    d = min(d, sdBox(q - vec3(-.16, .12, 0.), vec3(.07, .008, .035)));
    d = min(d, sdCap(q, vec3(0., .07, .02), vec3(0., 0., .02), .006));
    if (d < r.x) r = vec2(d, 17.);
  }
  return r;
}

// ---- the scene: vec2(distance, material) ----------------------------------------------------------------------
// 1 tiles, 2 tunnel, 3 track bed, 4 platform, 5 rail, 6 train, 7 frame, 8 poster, 9 plate, 10 seats and bench
// (the station's colour), 11 diffuser, 12 tunnel lamp, 13 luminaire housing (the station's colour), 14 rods,
// 15 bin bag, 16 rat, 17 pigeon, 18 exit sign, 19 direction sign, 20.. people (20 + 5 k + part)
// ---- the lab that took over the station, and left it --------------------------------------------------------------
// against the far wall three racks (fronts at z = -6, x in [3.1, 5], 2 m tall; the last one leaning), their
// cables up to a tray along the vault; on our platform a Minitel on its stand (uMinitel), screen toward us;
// over both platforms, junk: a prop in some cells of a 1.3 x 1.2 m grid (props()), cables along the floor
// and over the edge to the track, cables sagging from the trays, two work lamps on tripods.
// 21 stand, 22 Minitel case, 23 its screen, 24 rack, 25 rack front, 26 tray and cables,
// 100 beige plastic, 101 black plastic, 102 cardboard, 103 circuit board, 104 monitor glass, 105 red steel,
// 106 grey metal, 107 cable, 108 crate, 109 oscilloscope screen, 110 lamp
float sdTorus(vec3 p, vec2 t) { return length(vec2(length(p.xz) - t.x, p.y)) - t.y; }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
// one cell's prop, in the cell's frame (floor at y = 0), kind from its hash
vec2 prop(vec3 q, float h, float h2) {
  vec2 r = vec2(1e9, 0.); float d;
  q.xz = rot(q.xz, h2 * 6.28);
  float kind = floor(h * 9.);
  if (kind < 2.) { // a monitor, a second on it now and then
    for (int i = 0; i < 2; i++) {
      if (i == 1 && h2 < .55) break;
      vec3 m = q - vec3(0., float(i) * .4, 0.); if (i == 1) m.xz = rot(m.xz, .4);
      d = min(sdRBox(m - vec3(0., .19, 0.), vec3(.2, .18, .19), .03), sdRBox(m - vec3(0., .18, -.22), vec3(.13, .12, .1), .03));
      if (d < r.x) r = vec2(d, 100. + (h > .1 ? 0. : 1.));
      d = sdBox(m - vec3(0., .2, .19), vec3(.155, .13, .012)); if (d < r.x) r = vec2(d, 104.);
    }
  } else if (kind < 3.) { // a tower, its keyboard
    d = sdRBox(q - vec3(0., .23, 0.), vec3(.1, .23, .22), .01); if (d < r.x) r = vec2(d, h2 > .5 ? 101. : 100.);
    d = sdRBox(q - vec3(.32, .015, .05), vec3(.21, .015, .08), .008); if (d < r.x) r = vec2(d, 100.);
  } else if (kind < 5.) { // cardboard boxes, stacked askew
    float y = 0.;
    for (int i = 0; i < 3; i++) {
      float s = .16 + .12 * hash(vec2(h, float(i))), t = .1 + .1 * hash(vec2(h2, float(i)));
      vec3 b = q - vec3(.05 * float(i), y + t, 0.); b.xz = rot(b.xz, float(i) * .5 * h);
      d = sdRBox(b, vec3(s, t, s * .8), .01); if (d < r.x) r = vec2(d, 102.);
      y += 2. * t; if (hash(vec2(h * 3., float(i))) < .4) break;
    }
  } else if (kind < 6.) { // circuit boards in a pile, one against a crate
    for (int i = 0; i < 4; i++) { vec3 b = q - vec3(0., .012 + float(i) * .02, 0.); b.xz = rot(b.xz, float(i) * 1.3); d = sdBox(b, vec3(.15, .008, .12)); if (d < r.x) r = vec2(d, 103.); }
    d = max(sdBox(q - vec3(.1, .15, -.25), vec3(.26, .15, .18)), -sdBox(q - vec3(.1, .2, -.25), vec3(.24, .15, .16))); if (d < r.x) r = vec2(d, 108.);
  } else if (kind < 7.) { // a toolbox and an oscilloscope
    d = sdRBox(q - vec3(-.2, .1, 0.), vec3(.22, .1, .1), .015); d = min(d, sdCap(q, vec3(-.32, .24, 0.), vec3(-.08, .24, 0.), .012)); if (d < r.x) r = vec2(d, 105.);
    d = sdRBox(q - vec3(.25, .13, 0.), vec3(.17, .13, .15), .015); if (d < r.x) r = vec2(d, 106.);
    d = sdBox(q - vec3(.2, .15, .15), vec3(.09, .07, .006)); if (d < r.x) r = vec2(d, 109.);
  } else if (kind < 8.) { // a coil of cable, a laptop
    d = min(sdTorus(q - vec3(-.15, .035, 0.), vec2(.17, .035)), sdTorus(q - vec3(-.15, .1, 0.), vec2(.15, .03))); if (d < r.x) r = vec2(d, 107.);
    d = sdBox(q - vec3(.25, .01, .05), vec3(.16, .01, .11)); d = min(d, sdBox(q - vec3(.25, .12, -.06), vec3(.16, .11, .006))); if (d < r.x) r = vec2(d, 101.);
    d = sdBox(q - vec3(.25, .12, -.053), vec3(.14, .09, .002)); if (d < r.x) r = vec2(d, 104.);
  }
  return r;
}
vec2 props(vec3 p) {
  float side = sign(p.z), az = abs(p.z);
  if (p.y > 1.25 || az < 3.2 || p.x < -38. || p.x > 38.) return vec2(1e9, 0.);
  float ix = floor(p.x / 1.3), iz = clamp(floor((az - 3.3) / 1.2), 0., 2.);
  vec3 c = vec3((ix + .5) * 1.3, 0., side * (3.3 + (iz + .5) * 1.2));
  vec3 q = p - c;
  // the cell's edge, plus the gap every prop keeps from it (props fit within 0.46 m of their cell's
  // middle, cells are 0.6 and 0.65 m from it): a step never lands inside a neighbour's prop
  float wall = min(.65 - abs(q.x), .6 - abs(q.z));
  vec2 r = vec2(max(wall, 0.) + .14, 0.);
  float h = hash(vec2(ix, iz * side + 7.)), h2 = hash(vec2(iz * side, ix + 3.));
  bool empty = h2 > (iz == 0. ? .35 : .75)                                   // (the edge kept clearer)
    || (side < 0. && p.x > 2.4 && p.x < 5.7)                                   // (the racks)
    || length(c.xz - uMinitel.xy) < 1.4 || (side > 0. && c.x > 13.);          // (the Minitel; our feet)
  if (!empty) { vec2 d = prop(q, h, h2 / (iz == 0. ? .35 : .75)); if (d.x < r.x) r = d; }
  return r;
}
// a cable lying along a platform (z its middle, a and f its meander) or sagging from a tray (y over x)
float floorCable(vec3 p, float z0, float a, float f, float ph) {
  float zc = z0 + a * sin(p.x * f + ph), sl = a * f * cos(p.x * f + ph);
  return length(vec2((p.z - zc) / sqrt(1. + sl * sl), p.y - .022)) - .022;
}
vec2 lab(vec3 p, float lx) {
  vec2 r = vec2(1e9, 0.); float d;
  // the racks, the third leaning on the second
  if (p.z < -5.4 && p.x > 2.6 && p.x < 5.6 && p.y < 2.2) {
    float k = clamp(floor((p.x - 3.4) / .65 + .5), 0., 2.);
    vec3 q = vec3(p.x - 3.4 - k * .65, p.y, p.z + 6.45);
    if (k == 2.) q.xy = rot(q.xy, .07);
    q.y -= 1.;
    d = sdRBox(q, vec3(.3, 1., .45), .015); if (d < r.x) r = vec2(d, q.z > .43 ? 25. : 24.);
  }
  // the trays along both sides of the vault, the cables up from the racks, the cables sagging from the trays
  if (abs(p.z) > 5.3 && p.y > 1.8) {
    d = sdBox(vec3(lx, p.y - 3.78, abs(p.z) - 6.), vec3(HALF - 3., .05, .16)); if (d < r.x) r = vec2(d, 26.);
    d = sdCap(p, vec3(3.6, 2., -6.6), vec3(3.4, 3.72, -6.)); d = min(d, sdCap(p, vec3(4.3, 2., -6.6), vec3(4.6, 3.72, -6.)));
    float u = fract(lx / 2.6), sag = .55 * (1. - (2. * u - 1.) * (2. * u - 1.)) * step(.35, hash(vec2(floor(lx / 2.6), sign(p.z))));
    d = min(d, (length(vec2(p.y - 3.72 + sag, abs(p.z) - 5.9)) - .02) * .7);
    if (d < r.x) r = vec2(d, 26.);
  }
  // cables along the floor of both platforms, and over the edge down to the track
  if (p.y < .1 && abs(p.z) > 3.) {
    d = min(min(floorCable(p, -4.6, .5, .37, 1.), floorCable(p, -5.6, .35, .51, 4.)), min(floorCable(p, 4.4, .45, .41, 2.), floorCable(p, 5.5, .3, .6, 5.)));
    if (d < r.x) r = vec2(d, 107.);
  }
  for (int i = 0; i < 3; i++) {
    float x0 = -7. + float(i) * 6.3, sd = i == 1 ? 1. : -1.;
    d = min(sdCap(p, vec3(x0, .02, sd * 3.25), vec3(x0 + .1, .02, sd * 3.)), sdCap(p, vec3(x0 + .1, .02, sd * 3.), vec3(x0 + .35, -.97, sd * 2.6)));
    d = d - .022; if (d < r.x) r = vec2(d, 107.);
  }
  // the work lamps: three legs, a head
  for (int i = 0; i < 2; i++) {
    vec3 L = i == 0 ? vec3(6.4, 0., -4.3) : vec3(5.2, 0., 4.4);
    vec3 q = p - L;
    if (dot(q.xz, q.xz) > 1. || q.y > 2.1) continue;
    for (int j = 0; j < 3; j++) { float a = float(j) * 2.094; d = sdCap(q, vec3(0., 1.55, 0.), vec3(.42 * cos(a), 0., .42 * sin(a)), .015); if (d < r.x) r = vec2(d, 106.); }
    d = sdRBox(q - vec3(0., 1.72, 0.), vec3(.13, .1, .06), .02); if (d < r.x) r = vec2(d, 106.);
    d = sdBox(q - vec3(0., 1.72, (i == 0 ? 1. : -1.) * .062), vec3(.11, .08, .006)); if (d < r.x) r = vec2(d, 110.);
  }
  vec2 pr = props(p); if (pr.x < r.x) r = pr;
  vec3 dp = p - vec3(uMinitel.x, 0., uMinitel.y);
  if (dot(dp.xz, dp.xz) < 2.) {
    vec2 f = vec2(cos(uMinitel.z), sin(uMinitel.z));
    vec3 q = vec3(dot(dp.xz, f), p.y, dot(dp.xz, vec2(-f.y, f.x)));
    d = sdRBox(q - vec3(0., .52, 0.), vec3(.15, .52, .19), .02); if (d < r.x) r = vec2(d, 21.);
    d = max(sdRBox(q - vec3(0., 1.27, 0.), vec3(.17, .2, .21), .045), -sdBox(q - vec3(.2, 1.3, 0.), vec3(.05, .125, .155)));
    d = min(d, sdRBox(q - vec3(.24, 1.06, 0.), vec3(.13, .018, .2), .01)); if (d < r.x) r = vec2(d, 22.);
    d = sdBox(q - vec3(.155, 1.3, 0.), vec3(.004, .125, .155)); if (d < r.x) r = vec2(d, 23.);
  }
  return r;
}

vec2 map(vec3 p) {
  float si = station(p.x), lx = p.x - si * uSpacing;
  bool inSt = abs(lx) < HALF + 2.;
  float eSt = max(profile(p.zy, 7., 3.3, 2.2), abs(lx) - HALF);
  float eTu = profile(p.zy - vec2(0., -.4), 6.2, 3.0, 1.6);
  float e = min(eSt, eTu);
  vec2 r = vec2(-e, eSt < eTu ? 1. : 2.);
  float d;
  d = p.y + 1.; if (d < r.x) r = vec2(d, 3.);
  if (inSt) {
    vec3 q = vec3(lx, p.y + .5, abs(p.z) - 5.);
    d = sdBox(q, vec3(HALF, .5, 2.)); if (d < r.x) r = vec2(d, 4.);
    // the far wall, every 13 m: a poster in its dark metal frame; between, an enamel plate over a tiled
    // bench and its seats (in blue); a bin
    float rx = lx - 13. * clamp(floor(lx / 13. + .5), -2., 2.);
    vec3 w = vec3(rx, p.y, p.z + 7.);
    float ring = max(sdRBox(w - vec3(0., 1.3, 0.), vec3(2.86, 1.06, .07), .04), -sdBox(w - vec3(0., 1.3, 0.), vec3(2.6, .9, .2)));
    if (ring < r.x) r = vec2(ring, 7.);
    d = sdBox(w - vec3(0., 1.3, 0.), vec3(2.6, .9, .012)); if (d < r.x) r = vec2(d, 8.);
    d = sdRBox(vec3(abs(rx) - 6.5, p.y - 2.02, w.z), vec3(1., .24, .025), .05); if (d < r.x) r = vec2(d, 9.);
    vec3 s = vec3(abs(rx) - 6.5, p.y, p.z + 6.45);
    float cell = clamp(floor(s.x / .62 + .5), -2., 2.);
    vec3 sc = s - vec3(cell * .62, 0., 0.);
    d = min(sdRBox(sc - vec3(0., .45, .02), vec3(.24, .04, .2), .03), sdRBox(sc - vec3(0., .75, -.2), vec3(.24, .28, .035), .03));
    d = min(d, sdRBox(s - vec3(0., .2, -.15), vec3(1.72, .2, .4), .02));
    if (d < r.x) r = vec2(d, 10.);
    // hung over the far platform either side of each frame: the exit sign (blue, as every way out) and the
    // direction sign (white, as every transport indication: the line's roundel, its terminus)
    vec3 g = vec3(abs(rx) - 3.25, p.y - 2.75, p.z + 4.9);
    d = sdBox(g, vec3(.75, .16, .025)); if (d < r.x) r = vec2(d, rx < 0. ? 18. : 19.);
    d = max(length(vec2(abs(g.x) - .55, g.z)) - .01, abs(p.y - 3.75) - .84); if (d < r.x) r = vec2(d, 14.);
    vec3 b = vec3(abs(rx) - 3.65, p.y, p.z + 6.72);
    d = sdCap(b, vec3(0.), vec3(0., 1., 0.), .025); if (d < r.x) r = vec2(d, 14.);
    d = max(abs(length(b.xz) - .19) - .012, abs(b.y - .96) - .015); if (d < r.x) r = vec2(d, 14.);
    d = sdEll(b - vec3(0., .63, 0.), vec3(.19, .34, .19)); if (d < r.x) r = vec2(d, 15.);
    // the luminaires: a continuous strip over each platform, on rods
    vec3 l = vec3(lx, p.y - LY, abs(p.z) - LZ);
    d = sdRBox(l, vec3(HALF - 2., .07, .13), .03); if (d < r.x) r = vec2(d, l.y < -.05 ? 11. : 13.);
    vec3 rod = vec3(mod(lx + 1.5, 3.) - 1.5, p.y - LY - .5, l.z);
    d = max(length(rod.xz) - .012, abs(rod.y) - .45); if (d < r.x) r = vec2(d, 14.);
    if (si == uPSt && abs(p.z) > 3. && p.y < 2.1) { vec2 pp = people(p, lx); if (pp.x < r.x) r = pp; }
    vec2 an = animals(p, si, lx); if (an.x < r.x) r = an;
  }
  if (!inSt || abs(lx) > HALF) {
    vec3 l = vec3(mod(p.x + 12.5, 25.) - 12.5, p.y - 1.9, abs(p.z) - 5.75);
    d = length(l * vec3(.6, 1., 1.)) - .09; if (d < r.x) r = vec2(d, 12.);
  }
  vec2 rq = vec2(abs(abs(p.z) - 1.5) - .72, p.y + .87);
  d = length(max(abs(rq) - vec2(.035, .07), 0.)); if (d < r.x) r = vec2(d, 5.);
  if (si == 0.) { vec2 lab = lab(p, lx); if (lab.x < r.x) r = lab; }
  return r;
}

vec3 normal(vec3 p) {
  vec2 k = vec2(1., -1.) * .0012;
  return normalize(k.xyy * map(p + k.xyy).x + k.yyx * map(p + k.yyx).x + k.yxy * map(p + k.yxy).x + k.xxx * map(p + k.xxx).x);
}
vec2 march(vec3 ro, vec3 rd) {
  float t = .05; vec2 h;
  for (int i = 0; i < 150; i++) {
    h = map(ro + rd * t);
    if (h.x < .0005 * t) return vec2(t, h.y);
    t += h.x * .9;
    if (t > 260.) break;
  }
  return vec2(t, 0.);
}
float shadow(vec3 ro, vec3 rd, float tmax, float j) {
  float res = 1., t = .02 + .04 * j, ph = 1e10;
  for (int i = 0; i < 36; i++) {
    vec2 hm = map(ro + rd * t); float h = hm.x;
    if (hm.y == 0.) { t += max(h, .04); if (t > tmax) break; continue; } // (a figure's bounding box, not a surface: stepped over, no penumbra)
    float y = h * h / (2. * ph), d = sqrt(max(h * h - y * y, 0.));
    res = min(res, 8. * d / max(t - y, 1e-3));
    ph = h; t += clamp(h, .04, .7);
    if (res < .005 || t > tmax) break;
  }
  return smoothstep(0., 1., clamp(res, 0., 1.));
}
float ao(vec3 p, vec3 n) {
  float s = 0., w = 1.;
  for (int i = 1; i < 6; i++) { float h = .06 * float(i); vec2 m = map(p + n * h); s += (h - (m.y == 0. ? h : m.x)) * w; w *= .7; } // (a bounding box occludes nothing)
  return clamp(1. - 2.2 * s, 0., 1.);
}

// the glazed tiles, aged: 15 x 7.5 cm, rows offset by half, bevelled; yellowed, stained, the grout dark,
// dirtier toward the floor and down the walls from the vault
vec3 tiles(vec3 p, inout vec3 n, inout float gloss) {
  float far = smoothstep(9., 30., distance(p, uCam)); // (beyond ~10 m the joints blur into the glaze: no moire)
  vec2 q = vec2(abs(p.z), p.y - 2.2);
  float vv = q.y < 0. ? p.y : 2.2 + atan(q.y / 3.3, q.x / 7.) * 5.15;
  float row = floor(vv / .075);
  vec2 f = vec2(p.x / .15 + .5 * mod(row, 2.), vv / .075);
  vec2 id = floor(f), g = fract(f) - .5;
  float h = hash(id);
  vec2 edge = .5 - abs(g);
  float grout = mix(smoothstep(.02, .045, min(edge.x * .15, edge.y * .075) * 13.), .93, far);
  vec2 bev = vec2(smoothstep(.16, .0, edge.x) * sign(g.x), smoothstep(.2, .0, edge.y) * sign(g.y));
  vec3 tu = vec3(1., 0., 0.), tv = normalize(cross(n, tu)) * (n.z >= 0. ? 1. : -1.);
  n = normalize(n + (tu * bev.x + tv * bev.y) * .38 * grout * (1. - far));
  gloss = mix(.1, .85, grout) * (.75 + .25 * h);
  vec3 base = mix(vec3(.78, .78, .72), vec3(.86, .86, .81), h) * (.93 + .07 * hash(id + 7.));
  if (hash(id + 3.1) > .985) base *= .78; // (a tile replaced, a little off)
  float dirt = .38 * smoothstep(.35, .85, fbm(vec2(p.x * .35, vv * .6))) + .3 * smoothstep(1.4, 0., p.y)
             + .25 * smoothstep(.6, 1., noise(vec2(p.x * 4., 1.))) * smoothstep(3.2, 5., vv);
  base *= 1. - clamp(dirt, 0., .6);
  return mix(vec3(.13, .11, .09), base, grout);
}

vec3 personColour(float m, float si, inout float gloss) {
  float k = floor((m - 40.) / 5.), part = m - 40. - k * 5.;
  float h = hash(vec2(si + 1.7, k * 1.3)), h2 = hash(vec2(k, si * 2.1));
  gloss = .12;
  if (part < .5) { // coats: mostly dark, now and then a colour
    vec3 c = h < .2 ? vec3(.02) : h < .38 ? vec3(.03, .04, .08) : h < .5 ? vec3(.3, .19, .09) : h < .6 ? vec3(.08, .09, .05)
           : h < .7 ? vec3(.17, .03, .04) : h < .8 ? vec3(.12) : h < .9 ? vec3(.42, .06, .04) : vec3(.07, .11, .19);
    return c;
  }
  if (part < 1.5) return h2 < .5 ? vec3(.03, .045, .08) : vec3(.025);
  if (part < 2.5) return mix(vec3(.62, .43, .32), vec3(.17, .1, .06), h2);
  if (part < 3.5) return h > .8 ? vec3(.45, .33, .17) : vec3(.025, .018, .012);
  gloss = .4; return vec3(.015);
}

vec4 atlas(vec2 uv, float slot) { return texture(uAtlas, vec2(uv.x, (uv.y + slot) * .5)); }

// the light of the strip at x along the far or near platform: the far one's last few metres flicker
float strip(float k, float x) {
  if (k < .5 && x > -20. && x < 3.) return 0.;   // (dead: our side's strip, over a long stretch)
  if (k > .5 && x > 9. && x < 21.) return 0.;    // (and the far side's, past the racks)
  if (k > .5 && x > -27. && x < -21.) { float t = floor(uTime * 14.); return step(.25, hash(vec2(t, 1.))) * (.55 + .45 * hash(vec2(t, 2.))); }
  return 1.;
}

vec3 shade(vec3 ro, vec3 rd, vec2 h) {
  vec3 p = ro + rd * h.x, n = normal(p);
  float m = h.y, gloss = .2; vec3 emit = vec3(0.), col = vec3(.5);
  float si = station(p.x), lx = p.x - si * uSpacing, slot = mod(si, 2.);
  vec3 motte = (slot < .5 ? uTint0 : uTint1).rgb;
  if (m == 1.) col = tiles(p, n, gloss);
  else if (m == 2.) { col = vec3(.06, .055, .05) * (.6 + .6 * fbm(p.xy * vec2(.6, 2.))); gloss = .04; }
  else if (m == 3.) {
    float g = .7 + .3 * fbm(p.xz * 3.) + .1 * hash(floor(p.xz * 37.));
    col = vec3(.075, .07, .065) * g;
    float sleeper = step(abs(mod(p.x, .75) - .375), .12) * step(abs(abs(p.z) - 1.5), 1.2);
    col = mix(col, vec3(.12, .11, .1), sleeper * .8);
    gloss = .04 + .5 * smoothstep(.62, .7, fbm(p.xz * .7 + 9.)); // (puddles)
  }
  else if (m == 4.) {
    // the platform: dark asphalt, gum trodden in; at its edge a white line and the studded warning strip
    col = vec3(.1, .095, .09) * (.8 + .35 * fbm(p.xz * 1.5));
    vec2 gc = fract(p.xz * 3.) - .5; if (hash(floor(p.xz * 3.)) > .93 && length(gc) < .12) col *= .45;
    float az = abs(p.z);
    if (az < 3.12 && p.y > -.02) col = vec3(.75, .73, .68) * .9;
    else if (az < 3.55 && p.y > -.02) { col = vec3(.5, .48, .44); vec2 st = fract(vec2(p.x, az) * 16.) - .5; if (length(st) < .22) col *= 1.25; }
    if (p.y < -.03) col = vec3(.06, .055, .05);
    gloss = .25;
  }
  else if (m == 5.) { col = vec3(.45, .46, .48); gloss = .85; }
  else if (m == 7.) { col = vec3(.025, .028, .032); gloss = .65; } // (the frame: dark anthracite metal)
  else if (m == 8.) { col = vec3(.004, .005, .008); gloss = .95; emit = vec3(.006, .01, .02); } // (a screen: its picture is laid over the image, metro.js)
  else if (m == 21.) { col = vec3(.05, .07, .12); gloss = .5; }
  else if (m == 22.) { col = vec3(.34, .29, .22); gloss = .35; }
  else if (m == 23.) { col = vec3(.005); gloss = .9; emit = vec3(.02, .03, .03); }
  else if (m == 24.) { col = vec3(.025, .026, .03); gloss = .45; }
  else if (m == 25.) { col = vec3(.012); gloss = .3; emit = vec3(.002, .006, .004); }
  else if (m == 26.) { col = vec3(.03, .03, .032); gloss = .3; }
  else if (m == 9.) {
    float rx = lx - 13. * floor(lx / 13. + .5);
    vec2 uv = clamp(vec2((rx - sign(rx) * 6.5 + 1.) / 2., (2.26 - p.y) / .48), 0., 1.);
    // each plate its own name: the one in view (x = 6.5) the atlas's first row, left blank (the page writes
    // on it), the others rows 3-7 in turn
    float j = floor((lx - 6.5) / 13. + .5), row = j == 0. ? 0. : 3. + mod(j, 5.);
    col = pow(atlas(vec2(.75, row * .125) + uv * vec2(.25, .125), slot).rgb, vec3(2.2)); gloss = .2;
    emit = col * .12; // (enamel holding its deep blue under the cold light)
  }
  else if (m == 18. || m == 19.) {
    float rx = lx - 13. * floor(lx / 13. + .5);
    vec2 uv = vec2((rx - sign(rx) * 3.25 + .75) / 1.5, (2.91 - p.y) / .32);
    col = n.z > .5 ? pow(atlas(vec2(.75, m == 18. ? .125 : .25) + clamp(uv, 0., 1.) * vec2(.25, .125), slot).rgb, vec3(2.2))
                   : (m == 18. ? vec3(.01, .03, .12) : vec3(.7));
    gloss = .2; emit = col * .18;
  }
  else if (m == 10.) { // the station's colour: glossy seats, the bench under them in flat tiles
    col = motte * (.85 + .15 * hash(vec2(floor(p.x / .62), 3.)));
    if (p.y < .41) { vec2 t = fract(vec2(p.x, p.y + p.z) * 10.); col *= mix(.55, 1., smoothstep(.0, .06, min(min(t.x, 1. - t.x), min(t.y, 1. - t.y)))); }
    gloss = .75;
  }
  else if (m == 11.) return vec3(2.1, 2.45, 2.8) * strip(p.z < 0. ? 1. : 0., lx);
  else if (m == 12.) return vec3(2.2, 2.8, 3.6);
  else if (m == 13.) { col = vec3(.6, .62, .64); gloss = .5; } // (the luminaire's housing, painted grey)
  else if (m == 14.) { col = vec3(.2, .21, .2); gloss = .6; }
  else if (m == 15.) { col = vec3(.25, .42, .2); gloss = .9; emit = vec3(.004, .007, .003); } // (the bin's clear green bag)
  else if (m == 16.) { col = vec3(.06, .05, .045); gloss = .3; }
  else if (m == 17.) { col = vec3(.2, .21, .24); gloss = .25; }
  else if (m >= 100.) { // the junk: what the cell's hash says
    float ix = floor(p.x / 1.3), iz = clamp(floor((abs(p.z) - 3.3) / 1.2), 0., 2.), h = hash(vec2(ix, iz * sign(p.z) + 7.));
    if (m == 100.) { col = vec3(.62, .57, .46) * (.8 + .2 * h); gloss = .3; } // (old beige plastic)
    else if (m == 101.) { col = vec3(.02); gloss = .4; }
    else if (m == 102.) { col = vec3(.55, .37, .17) * (.75 + .25 * fbm(p.xy * 9.)); gloss = .05; }
    else if (m == 103.) { col = vec3(.03, .3, .12); vec2 c = fract(p.xz * 22.); if (c.x < .3 && c.y < .4) col = vec3(.02); gloss = .5; }
    else if (m == 104.) { col = vec3(.005); gloss = .9; if (h > .3) emit = (h > .7 ? vec3(.12, .7, .28) : h > .5 ? vec3(.15, .4, 1.) : vec3(.9, .5, .15)) * (.55 + .45 * step(.5, fract(p.y * 60.))); } // (some still on)
    else if (m == 105.) { col = vec3(.4, .03, .02); gloss = .5; }
    else if (m == 106.) { col = vec3(.15, .15, .16); gloss = .55; }
    else if (m == 107.) { col = vec3(.012); gloss = .35; }
    else if (m == 108.) { col = h > .66 ? vec3(.6, .45, .04) : h > .33 ? vec3(.05, .14, .4) : vec3(.25); gloss = .3; }
    else if (m == 109.) { col = vec3(.0); emit = vec3(.2, 1.2, .4); }
    else if (m == 110.) return vec3(9., 6.5, 3.4);
  }
  else if (m >= 40.) col = personColour(m, si, gloss);

  vec3 acc = vec3(0.), spec = vec3(0.);
  float occ = ao(p, n);
  bool inSt = abs(lx) < HALF + 30.;
  vec3 refl = reflect(rd, n);
  float fres = .04 + .96 * pow(1. - max(dot(-rd, n), 0.), 5.);
  float j = uMinW < .99 ? hash(gl_FragCoord.xy + uN * 7.13) : .5; // (moving: no per-pixel jitter, no grain)
  if (inSt) {
    for (int k = 0; k < 2; k++) {
      float side = k == 0 ? 1. : -1.;
      float cx = clamp(lx, -HALF + 2., HALF - 2.);
      vec3 Lp = vec3(si * uSpacing + cx, LY - .08, side * LZ);
      vec3 L = Lp - p; float dist = length(L); L /= dist;
      float I = 3. * strip(float(k), cx) * mix(.1, 1., smoothstep(.15, -.25, p.y - LY)); // (a downlight: the vault over it in its shadow)
      float sh = shadow(p + n * .02, L, dist - .2, j);
      acc += vec3(.78, .9, 1.) * I * max(dot(n, L), 0.) / (1. + dist * .45 + dist * dist * .14) * sh;
      vec2 o2 = p.yz, d2 = refl.yz, Lc = Lp.yz;
      float t = dot(Lc - o2, d2) / max(dot(d2, d2), 1e-4);
      if (t > 0.) {
        float miss = length(o2 + d2 * t - Lc), along = p.x + refl.x * t - si * uSpacing;
        float w = .05 + (1. - gloss) * .5 * t;
        spec += vec3(.8, .92, 1.) * 2.2 * exp(-miss * miss / (w * w)) * smoothstep(HALF, HALF - 4., abs(along)) * (.15 + .85 * gloss) / (1. + t * .1);
      }
    }
  }
  {
    float cell = floor(p.x / 25. + .5) * 25.;
    for (int k = -1; k <= 1; k++) {
      vec3 Lp = vec3(cell + float(k) * 25., 1.9, p.z > 0. ? 5.55 : -5.55);
      if (abs(Lp.x - si * uSpacing) < HALF + 6.) continue;
      vec3 L = Lp - p; float dist = length(L); L /= dist;
      acc += vec3(.55, .7, .9) * 1.2 * max(dot(n, L), 0.) / (dist * dist * .5 + 1.);
    }
  }
  // the work lamps: warm, a pool each in the blue
  for (int i = 0; i < 2; i++) {
    vec3 Lp = i == 0 ? vec3(6.4, 1.72, -4.24) : vec3(5.2, 1.72, 4.34), L = Lp - p; float dist = length(L); L /= dist;
    vec3 aim = normalize(i == 0 ? vec3(-.35, -.7, -.3) : vec3(.5, -.75, .2));
    float cone = smoothstep(.2, .75, dot(-L, aim));
    float sh = shadow(p + n * .02, L, dist - .2, j);
    acc += vec3(1., .66, .32) * 16. * cone * max(dot(n, L), 0.) / (1. + dist * dist * .3) * sh;
  }
  acc += vec3(.018, .028, .045) * (inSt ? 1. : .15) * (.5 + .5 * max(n.y, -.4));
  vec3 envRefl = inSt ? vec3(.14, .18, .24) * (.4 + .6 * smoothstep(-.2, .5, refl.y)) : vec3(.01);
  return col * acc * occ + emit + (spec + envRefl * .25) * fres * gloss * occ + spec * gloss * .45 * occ;
}

void main() {
  vec2 px = gl_FragCoord.xy + uJitter;
  vec2 uv = (px - .5 * uRes) / uRes.y;
  vec3 fw = normalize(uLook - uCam), rt = normalize(cross(fw, vec3(0., 1., 0.))), up = cross(rt, fw);
  vec3 rd = normalize(fw * 1.05 + rt * uv.x + up * uv.y);
  vec2 h = march(uCam, rd);
  if (uMask > 0.) { // (the surface uMask where nothing stands in front of it: its material, at the first hit)
    vec3 p = uCam + rd * h.x; float k = floor(p.x / 13. + .5), m = h.y;
    bool seen = uMask == 1. ? m == 23. : uMask == 2. ? m == 25. && p.x < 4.75 : uMask == 3. ? m == 8. && k == 1. : m == 8. && k == 0.;
    o = vec4(vec3(seen ? 1. : 0.), 1.); return;
  }
  vec3 c = h.y > 0. ? shade(uCam, rd, h) : vec3(0.);
  // the air: dust lit along the strips (the view ray's closest pass to each), dark haze beyond
  float si = station(uCam.x);
  for (int k = 0; k < 2; k++) {
    vec2 o2 = uCam.yz, d2 = rd.yz, Lc = vec2(LY - .1, k == 0 ? LZ : -LZ);
    float t = clamp(dot(Lc - o2, d2) / max(dot(d2, d2), 1e-4), 0., h.x);
    float miss = length(o2 + d2 * t - Lc), along = uCam.x + rd.x * t - si * uSpacing;
    c += vec3(.55, .75, 1.) * .06 * exp(-miss * 1.6) * smoothstep(HALF + 4., HALF - 6., abs(along));
  }
  c = mix(c, vec3(.006, .014, .03), 1. - exp(-h.x * .022)); // (a blue haze, thickening with distance)
  vec3 prev = texture(uPrev, gl_FragCoord.xy / uRes).rgb;
  o = vec4(mix(prev, c, max(1. / (uN + 1.), uMinW)), 1.);
}`;

const SHOW = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uImg; uniform float uExposure, uTime;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec3 c = texture(uImg, v).rgb * uExposure;
  c *= vec3(.86, .97, 1.14); // (the grade: cold, the shadows sinking into blue)
  float luma = dot(c, vec3(.2126, .7152, .0722));
  c += vec3(.0, .006, .02) * (1. - smoothstep(0., .25, luma));
  c = mix(vec3(luma), c, .85);
  c = aces(c);
  c *= 1. - .35 * pow(length(v - .5) * 1.25, 2.4); // (the lens's vignette)
  c = pow(c, vec3(1. / 2.2));
  c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  o = vec4(c, 1.);
}`;

export function makeScene(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  const prog = (fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const scene = prog(FRAG), show = prog(SHOW);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = 2048; atlasCanvas.height = 2048;
  const atlasTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let W = 0, H = 0, tex = [], fbo = [], ping = 0, n = 0;
  function resize(w, h) {
    if (w === W && h === H) return;
    W = w; H = h; canvas.width = w; canvas.height = h;
    tex.forEach((t) => gl.deleteTexture(t)); fbo.forEach((f) => gl.deleteFramebuffer(f));
    tex = []; fbo = [];
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      tex.push(t); fbo.push(f);
    }
    n = 0;
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

  /** One sample of the view into the buffer (still: added to the ones before; moving: alone). */
  function frame(s) {
    if (s.reset) n = 0;
    gl.viewport(0, 0, W, H);
    gl.useProgram(scene.p); const u = scene.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - ping]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[ping]); gl.uniform1i(u.uPrev, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.uAtlas, 1);
    gl.uniform2f(u.uRes, W, H); gl.uniform3fv(u.uCam, s.cam); gl.uniform3fv(u.uLook, s.look);
    gl.uniform1f(u.uTime, s.time); gl.uniform4fv(u.uMinitel, s.minitel); gl.uniform1f(u.uMask, s.mask || 0);
    gl.uniform1f(u.uN, n); gl.uniform1f(u.uMinW, s.minW); gl.uniform1f(u.uSpacing, SPACING);
    gl.uniform4fv(u.uTint0, s.tints[0]); gl.uniform4fv(u.uTint1, s.tints[1]);
    gl.uniform4fv(u['uP[0]'], s.people); gl.uniform1fv(u['uPh[0]'], s.strides); gl.uniform1f(u.uPSt, s.peopleAt);
    gl.uniform2f(u.uJitter, n ? halton(n, 2) - .5 : 0, n ? halton(n, 3) - .5 : 0);
    // in bands, each its own short draw: the whole picture in one draw ran past the driver's watchdog
    const bands = s.bands || 1;
    if (bands > 1) gl.enable(gl.SCISSOR_TEST);
    for (let b = 0; b < bands; b++) {
      const y0 = Math.floor((b * H) / bands), y1 = Math.floor(((b + 1) * H) / bands);
      if (bands > 1) gl.scissor(0, y0, W, y1 - y0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (bands > 1) gl.finish();
    }
    if (bands > 1) gl.disable(gl.SCISSOR_TEST);
    ping = 1 - ping; n += 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(show.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[ping]); gl.uniform1i(show.u.uImg, 0);
    gl.uniform1f(show.u.uExposure, s.exposure); gl.uniform1f(show.u.uTime, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return n;
  }
  // the atlas sent as its bytes, in RGBA order: some browsers' direct canvas-to-texture upload (Chrome on
  // Linux, some drivers) swapped red and blue, the enamel plates coming out brick red
  let allocated = false;
  function uploadAtlas(slot) {
    const g = atlasCanvas.getContext('2d'), y = slot == null ? 0 : slot * 1024, h = slot == null ? 2048 : 1024;
    const px = new Uint8Array(g.getImageData(0, y, 2048, h).data.buffer);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (!allocated) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2048, 2048, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); allocated = true; }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, 2048, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    n = 0;
  }
  return { gl, resize, frame, atlasCanvas, uploadAtlas, samples: () => n };
}
