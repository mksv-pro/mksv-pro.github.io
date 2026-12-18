/* The front page's field and its opening.
   The field: Boccioni's painting is the source of heat. Where the canvas gives way (an uneven front, from the left
   and from below) its pigments are let into a slow incompressible flow that carries and cools them; the page's
   gradients are that, computed on a coarse grid and graded as a thermal camera would. Other sources lie further down.
   The painting itself is alive: seen in relief, its strokes running along themselves.
   The opening: the mark's dial opens on the film; from its explosion, cuts on the round of the fire through archive
   stills only (Edgerton's rapatronic fireballs, Ivy Mike, 1952: its observers, Elugelab before and after), and the
   crater left where the island was opens, as the dial did, on the page. Skipped, the film burns away, darkest first. */
(() => {
  const root = document.documentElement; const $ = (s) => document.querySelector(s);
  const front = $('.front'); const cv = $('.field'); const paint = $('.paint img'); const reel = $('.reel'); const video = reel.querySelector('video'); const frame = reel.querySelector('.frame');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  // From the film's explosion (AFTER s before its end) to the page: when each cut falls (s after it: as in tools/assets/film.py),
  // what it shows (1 the film, 6 + i the i-th still of home/img/cuts.webp, tools/assets/cuts_atlas.py), its zoom from and
  // to, and the point held at the centre: each cut matches the last one's round there, and the scale goes on growing.
  // The last still (the disc the fireball covered) holds on while the page opens from its centre, as the dial did, to the corners.
  const AFTER = 9.7; const CUTS = [3.0, 3.75, 4.4, 4.95, 5.4, 5.8, 6.1, 6.35, 6.6]; const LAST = 8.6;
  const SCENES = [[1, 1.12, 1.4, 0.5, 0.44], [6, 1.25, 1.6, 0.47, 0.42], [7, 1.2, 1.55, 0.5, 0.6], [8, 1.05, 1.25, 0.5, 0.55], [9, 1.3, 1.6, 0.27, 0.36], [10, 1.4, 1.75, 0.36, 0.38], [11, 1.1, 1.3, 0.43, 0.55], [12, 1.05, 1.12, 0.54, 0.5]];
  const FOCUS = [0.31, 0.49]; // (the shader's zoom, at rest)

  /* ---- the field ---- */
  const VERT = '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }';
  const COMMON = `#version 300 es
precision highp float;
uniform vec2 res; uniform float t, scroll; uniform vec4 box; uniform sampler2D noise, paint; out vec4 o; // (lengths in window heights, y down; box: the painting's left, top, width)
vec2 at(vec2 uv) { return vec2(uv.x * res.x / res.y, 1. - uv.y); }
vec2 inPaint(vec2 p) { return (p - box.xy) / box.z; }
/** How whole the canvas is at q: 1, then down to 0 towards its left and its foot, along an uneven front. */
float whole(vec2 q) {
  vec2 n = texture(noise, q * .55 + vec2(.004, -.003) * t).rg * .65 + texture(noise, q * 1.9 - vec2(.006, .002) * t).gr * .35 - .5;
  float left = smoothstep(box.w, box.w + .42, q.x + n.x * .5 - .24 * smoothstep(.55, .95, q.y)), foot = (1. - smoothstep(.93, 1.16, q.y + n.y * .34)) * smoothstep(1.02, .95, q.y);
  return left * foot * smoothstep(.0, .15, q.x + n.x * .2) * step(q.x, 1.2); // (nothing past the canvas's own edge)
}`;
  // what both the page and its points and fragments know of the painting: maps (tools/assets/painting.py), worlds (worlds.py)
  const LIVING = `
uniform sampler2D maps, worlds; uniform float live; uniform vec2 cam; uniform vec4 acts, seeds; // (acts: nuclear, quantum, finance, fusion, one at a time; seeds: where the fusion spreads from)
vec3 map(int i, vec2 q) { return textureLod(maps, vec2((clamp(q.x, .004, .996) + float(i)) / 3., clamp(q.y, .004, .996)), 0.).rgb; }
/** The worlds' zones at q, as far as each has spread now: patches that open where the noise is lowest first. */
vec3 zone(vec2 q) { float n = textureLod(noise, q * .55, 2.).g; return map(0, q) * smoothstep(vec3(n * .7), vec3(n * .7 + .3), acts.xyz * 1.3 - .15); }
/** A world's light at w (its tile, 0 to 1); lod: its glow. */
float world(int i, vec2 w, float lod) { vec2 e = smoothstep(vec2(0.), vec2(.06), w) * smoothstep(vec2(1.), vec2(.94), w); return textureLod(worlds, vec2((clamp(w.x, .01, .99) + float(i)) / 3., w.y), lod).r * e.x * e.y * live; }
vec2 nuc(vec2 q) { return (q - vec2(.665, .475)) / .46 + .5; } vec2 qua(vec2 q) { return (q - vec2(.66, .835)) / .74 + .5; } vec2 fin(vec2 q) { return (q - vec2(-.02, .50)) / .86 + .5; }`;
  const FLOW = `${COMMON}
${LIVING}
uniform sampler2D dye; uniform float dt, dscroll; uniform vec4 hand;
float psi(vec2 p) { return .075 * texture(noise, p * .16 + vec2(.0035, .002) * t).r + .022 * texture(noise, p * .47 - vec2(.004, .006) * t).g; }
void main() {
  vec2 uv = gl_FragCoord.xy / res, p = at(uv), w = p + vec2(0., scroll); float e = .02;
  vec2 v = vec2(psi(w + vec2(0., e)) - psi(w - vec2(0., e)), psi(w - vec2(e, 0.)) - psi(w + vec2(e, 0.))) / (2. * e) * 1.5 + vec2(-.026, .012);
  vec2 d = p - hand.xy; v += hand.zw * exp(-dot(d, d) * 60.);
  vec2 b = p - v * dt; vec4 c = texture(dye, vec2(b.x * res.y / res.x, 1. - b.y - dscroll));
  if (b.x < 0. || b.x > res.x / res.y) c = vec4(0.);
  c *= exp(-dt * .075);
  vec2 q = inPaint(p); float a = q.x < 1.15 && q.y > -.1 ? whole(q) : 0.;
  float edge = smoothstep(.03, .4, a); vec3 k = textureLod(paint, clamp(q, 0., 1.), 4.).rgb; float l = dot(k, vec3(.5, .4, .1)); // (a warm eye: the reds burn, the blues hardly)
  c = mix(c, vec4(k, .25 + 1.15 * l), edge * (1. - exp(-dt * 1.6)));
  if (q.x > -.5 && q.x < 1. && q.y < 1.1 && q.y > -.1) { vec3 z = q.x < 0. ? vec3(0.) : zone(q); float a = world(0, nuc(q), 4.) * z.r, g = world(1, qua(q), 4.) * z.g, f = world(2, fin(q), 3.) * z.b; c = mix(c, vec4(mix(vec3(.91, .40, .22), vec3(.62, .22, .50), g / (a + g + .001)), 1.15), (1. - exp(-dt * 1.4)) * clamp(a + g * .7 + f * .5, 0., 1.)); }
  for (int i = 0; i < 4; i++) { // the other sources, down the page
    float f = float(i); vec2 s = vec2((i % 2 == 0 ? .16 : .80) * res.x / res.y + .10 * sin(t * (.05 + .013 * f) + f), 1.35 + .95 * f + .08 * cos(t * .041 + 2. * f)) - vec2(0., scroll);
    vec2 r = (p - s) * vec2(1., 1.5); float g = exp(-dot(r, r) * (18. + 9. * f)) * (.7 + .3 * sin(t * .23 + f * 1.7));
    c = mix(c, vec4(i == 2 ? vec3(.61, .40, .66) : vec3(.85, .26, .21), 1.), g * (1. - exp(-dt * .8)));
  }
  o = c;
}`;
  // once, at the start: the slopes the light grazes (the strokes' and the relief's) and the broad light of each place
  const BAKE = `${COMMON}${LIVING}
float lum(vec3 k) { return dot(k, vec3(.35, .5, .15)); } float L(vec2 q) { return lum(textureLod(paint, q, 0.).rgb); } float D(vec2 q) { return map(2, q).b; }
void main() { vec2 q = gl_FragCoord.xy / res, e = vec2(1.6 / 1024., 0.), f = vec2(.012, 0.); vec2 sl = vec2(L(q + e) - L(q - e), L(q + e.yx) - L(q - e.yx)) * .55 + vec2(D(q + f) - D(q - f), D(q + f.yx) - D(q - f.yx)) * 2.2; o = vec4(sl * .5 + .5, lum(textureLod(paint, q, 4.5).rgb), 1.); }`;
  const DRAW = `${COMMON}${LIVING}
uniform sampler2D dye, film, plate, slopes; uniform float burn, filmAspect, zoomed, rush, iris; uniform vec4 hand, shot; uniform vec2 focus, held; // (shot: kind, zoom, centre; zoomed, focus: the page seen from inside the painting)
const vec3 OBS = vec3(24, 11, 16) / 255., BUR = vec3(53, 19, 33) / 255., DEE = vec3(91, 16, 34) / 255., CRI = vec3(165, 30, 54) / 255., VER = vec3(217, 67, 54) / 255., ORA = vec3(232, 121, 69) / 255., IVO = vec3(229, 215, 200) / 255.;
vec3 heat(float h) { vec3 c = mix(OBS, BUR, smoothstep(0., .16, h)); c = mix(c, DEE, smoothstep(.12, .3, h)); c = mix(c, CRI, smoothstep(.28, .52, h)); c = mix(c, VER, smoothstep(.5, .74, h)); c = mix(c, ORA, smoothstep(.74, 1., h)); return c; }
vec3 ember(float v) { return mix(heat(.18 + v * 1.15), vec3(1., .90, .74), smoothstep(.62, 1., v)); }
vec3 violet(float v) { vec3 c = mix(vec3(.10, .04, .16), vec3(.36, .12, .46), smoothstep(0., .35, v)); c = mix(c, vec3(.80, .18, .46), smoothstep(.3, .68, v)); return mix(c, vec3(.98, .80, .84), smoothstep(.7, 1., v)); }
vec3 copper(float v) { return mix(mix(DEE, vec3(.70, .36, .24), smoothstep(.1, .5, v)), IVO, smoothstep(.5, 1., v)); }
float lum(vec3 k) { return dot(k, vec3(.35, .5, .15)); }
/** Through the relief: where the sight line meets it (the camera's shift is cam, for the whole depth). */
vec2 relief(vec2 q) { float h = 1.; for (int i = 0; i < 8; i++) { if (map(2, q - cam * (h - .5)).b >= h) break; h -= .125; }
  float lo = h, hi = min(1., h + .125); for (int j = 0; j < 2; j++) { float m = .5 * (lo + hi); if (map(2, q - cam * (m - .5)).b >= m) lo = m; else hi = m; } return q - cam * (.5 * (lo + hi) - .5); }
/** Light on the relief's own forms at s, from sun (in the picture's plane, z up): shading, and the shadows its higher parts cast. */
float volume(vec2 s, vec2 sun) { float e = .006, d = map(2, s).b; vec3 n = normalize(vec3(map(2, s - vec2(e, 0.)).b - map(2, s + vec2(e, 0.)).b, map(2, s - vec2(0., e)).b - map(2, s + vec2(0., e)).b, e * 1.4));
  vec3 L = normalize(vec3(-sun * .9, .55)); float lit = (.3 + .9 * max(dot(n, L), 0.)) / (.3 + .9 * L.z), shade = 1.; // (1 where flat)
  for (int i = 1; i <= 3; i++) { float k = float(i) * .032; shade = min(shade, 1. - .32 * smoothstep(.0, .05, map(2, s - sun * k).b - d - k * .9)); }
  return clamp(lit, .7, 1.25) * shade; }
/** The painting at q, alive: relief, strokes that run along themselves, a grazing light. */
vec3 canvas(vec2 q) {
  vec2 s = relief(q); vec3 g = map(1, s); vec2 run = g.rg * 2. - 1.;
  // the strokes run along themselves: two reads along the lines of force, crossfaded
  vec2 u = s - run * .0042; float way = (.012 + .05 * g.b) * (1. - .9 * smoothstep(.42, .62, map(2, s).b) * (1. - g.b)), ph = fract(t * .05), mixed = abs(ph * 2. - 1.);
  vec2 ua = clamp(u + run * (ph - .5) * way, .002, .998), ub = clamp(u + run * (fract(ph + .5) - .5) * way, .002, .998);
  vec3 k = mix(texture(paint, ua).rgb, texture(paint, ub).rgb, mixed);
  // grazing light on the strokes and on the relief
  vec3 rise = texture(slopes, ua).rgb; vec2 sun = normalize(vec2(-.75 + cam.x * 5., -.55 + cam.y * 5.)); vec3 k0 = k; k *= clamp(1. + .6 * dot(rise.rg * 2. - 1.004, sun), .7, 1.3) * volume(s, sun); k = mix(vec3(lum(k)), k, 1.12) * lum(k0) / max(lum(k), .04) * mix(1., lum(k) / max(lum(k0), .04), .6); float l = lum(k); // (light changes the value, never the hue)
  return k;
}
/** One of the cuts between the explosion and the page: the film, or an archive still. */
vec3 cut(vec2 uv) {
  float ra = res.x / res.y; vec3 c = vec3(0.); int kind = int(shot.x + .5);
  vec2 f = vec2(uv.x - .5, .5 - uv.y) / (shot.y * (1. + rush)); vec3 k;
  if (kind == 1) { f *= ra > filmAspect ? vec2(1., filmAspect / ra) : vec2(ra / filmAspect, 1.); vec2 h = .5 / vec2(shot.y); k = texture(film, clamp(shot.zw, h, 1. - h) + f).rgb; }
  else { float i = float(kind - 6); f *= ra > 16. / 9. ? vec2(1., 16. / 9. / ra) : vec2(ra * 9. / 16., 1.); vec2 h = .5 / vec2(shot.y); vec2 q = clamp(clamp(shot.zw, h, 1. - h) + f, .002, .998); k = texture(plate, (vec2(mod(i, 4.), floor(i / 4.)) + q) / vec2(4., 2.)).rgb; } // (the stills: graded already, in the film's inks)
  c = k;
  return c * (1. - .5 * dot(uv - .5, uv - .5) * 1.6);
}
void main() {
  vec2 uv = gl_FragCoord.xy / res, p = at(uv), px = gl_FragCoord.xy; float grain = texture(noise, (px + floor(t * 12.) * vec2(37., 91.)) / 256.).b - .5;
  if (shot.x > .5) { float r = length((uv - .5) * vec2(res.x / res.y, 1.)) - iris; // (in it, the page; its rim a cream line, as the dial's)
    if (r > 0.) { vec3 c = cut(uv); c = mix(c, IVO, (1. - smoothstep(1., 3., r * res.y)) * step(.001, iris)); o = vec4(c + grain * .09 * (.35 + dot(c, vec3(.4))), 1.); return; } }
  if (zoomed > 1.) { p = focus + (p - held) / zoomed; uv = vec2(p.x * res.y / res.x, 1. - p.y); }
  vec4 d = texture(dye, uv); float fine = texture(noise, (p + vec2(0., scroll)) * 1.3).r;
  // a 45 degree dot screen
  vec2 s = mat2(.7071, .7071, -.7071, .7071) * px * ${'DOT'}; float dots = .5 + .25 * (cos(s.x) + cos(s.y));
  float h = d.a * (.80 + .34 * fine);
  vec3 c = mix(heat(h * .84), d.rgb * h * 1.15, .22);
  vec2 q0 = inPaint(p), q = q0 + (texture(noise, q0 * .25 + .004 * t).rg - .5) * .012;
  if (q.x > -.1 && q.x < 1. && q.y < 1.1 && q.y > 0.) {
    float a = whole(q);
    if (a > .004) {
      vec2 lag = (texture(noise, q * .9 - .005 * t).gr - .5) * .15 * smoothstep(.75, .1, a); // (the matter slips as it goes)
      vec3 k = canvas(clamp(q + lag, .002, .998)); float l = lum(k);
      float m = smoothstep(.14, .72, a * (.8 + .2 * l) + (l - .42) * .55 * (1. - a) * smoothstep(0., .25, a));
      k = mix(heat(l * 1.25 + .12), k, smoothstep(.2, .95, a)); c = mix(c, k, m);
    }
  }
  c *= 1. - .5 * exp(-(p.y + scroll) * 16.) * smoothstep(1., .5, uv.x); // (under the head's small type)
  c += grain * .055 * (.35 + dot(c, vec3(.4)));
  if (burn < 1.) { // the film's frame, laid as the video was; it opens darkest first, its edge alight
    float ra = res.x / res.y; vec2 f = uv - .5; f *= ra > filmAspect ? vec2(1., filmAspect / ra) : vec2(ra / filmAspect, 1.); vec3 k = texture(film, vec2(f.x + .5, .5 - f.y)).rgb;
    float l = dot(k, vec3(.3, .5, .2)), n = texture(noise, p * .8).r * .6 + texture(noise, p * 2.7).g * .4, at = .12 + .42 * l + .52 * n + (dots - .5) * .03, w = burn * 1.35 - .08 - at;
    float open = smoothstep(0., .03, w); vec3 glow = mix(VER, ORA, smoothstep(.06, .0, abs(w))) * exp(-abs(w + .01) * 26.) * 1.25 * smoothstep(0., .08, burn);
    c = mix(mix(k, k * vec3(.75, .25, .2), smoothstep(-.18, 0., w)), c, open) + glow;
  }
  o = vec4(c, 1.);
}`;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]glshot/.test(location.search) });
  let field = null;
  if (gl && gl.getExtension('EXT_color_buffer_float')) {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const program = (src) => { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i += 1) { const x = gl.getActiveUniform(p, i).name; u[x] = gl.getUniformLocation(p, x); } return { p, u }; };
    const flow = program(FLOW); const bake = program(BAKE); const draw = program(DRAW.replace('DOT', (2.1 / Math.min(1.5, devicePixelRatio || 1) / 1.35).toFixed(3)));
    const tex = (unit, filter, wrap) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return x; };
    tex(0, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); tex(1, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); const dot = () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([24, 11, 16, 0]));
    tex(2, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(4, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(5, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(6, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(7, gl.LINEAR, gl.CLAMP_TO_EDGE); dot();
    const SH = 160; let SW = 284; const dyes = [0, 1].map(() => ({ x: tex(3, gl.LINEAR, gl.CLAMP_TO_EDGE), f: gl.createFramebuffer() })); let k = 0;
    const S = { burn: 1, t: 40 + Math.random() * 200, scale: 1, box: [0, 0, 1, 0], hand: [0, 0, 0, 0], last: 0, sy: 0, ready: false, live: 0, cam: [0, 0], lean: [0, 0], shot: null, zoom: 1, ms: [] };
    const size = () => {
      const w = innerWidth; const h = cv.clientHeight || innerHeight; const d = Math.min(1.25, devicePixelRatio || 1, Math.sqrt(1.3e6 / (w * h))) * S.scale; // (a budget of pixels)
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const phone = w < 768; const s = phone ? 1.28 * w : Math.max(0.6 * w, 1.04 * h); S.base = [(w * (phone ? 1.16 : 1.03) - s) / h, (phone ? 0 : -0.05 * s) / h, s / h, phone ? -0.34 : -0.2]; S.box = S.base.slice();
      const n = Math.max(80, Math.min(420, Math.round((SH * w) / h))); if (n !== SW || !S.sized) { SW = n; S.sized = true; dyes.forEach((q) => { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, q.x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SW, SH, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.x, 0); }); if (S.ready) warm(); }
    };
    const set = (g, w, h, sy) => { gl.useProgram(g.p); gl.viewport(0, 0, w, h); gl.uniform2f(g.u.res, w, h); gl.uniform1f(g.u.t, S.t); gl.uniform1f(g.u.scroll, sy); gl.uniform4f(g.u.box, S.box[0], S.box[1] - sy, S.box[2], S.box[3]); gl.uniform1i(g.u.noise, 0); gl.uniform1i(g.u.paint, 1); gl.uniform1i(g.u.dye, 3); gl.uniform1i(g.u.maps, 5); gl.uniform1i(g.u.worlds, 6); gl.uniform1f(g.u.live, S.live); gl.uniform2f(g.u.cam, ...S.cam); const [a, sd, vr] = [[0, 0, 0, 0], [0, 0, 0, 0], 0]; gl.uniform4f(g.u.acts, ...a); gl.uniform4f(g.u.seeds, ...sd); gl.uniform1f(g.u.variant, vr); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, dyes[k].x); };
    const step = (dt, sy, ds) => { set(flow, SW, SH, sy); gl.bindFramebuffer(gl.FRAMEBUFFER, dyes[1 - k].f); gl.uniform1f(flow.u.dt, dt); gl.uniform1f(flow.u.dscroll, ds); gl.uniform4f(flow.u.hand, ...S.hand); gl.drawArrays(gl.TRIANGLES, 0, 3); k = 1 - k; };
    const show = (sy) => { set(draw, cv.width, cv.height, sy); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.uniform1f(draw.u.burn, S.burn); gl.uniform1i(draw.u.film, 2); gl.uniform1i(draw.u.slopes, 8); gl.uniform1i(draw.u.plate, 7); gl.uniform1f(draw.u.filmAspect, 16 / 9); gl.uniform1f(draw.u.zoomed, S.zoom); gl.uniform4f(draw.u.hand, ...S.hand);
      const c = S.shot; gl.uniform4f(draw.u.shot, ...(c ? c.slice(0, 4) : [0, 1, 0, 0])); gl.uniform1f(draw.u.rush, c ? c[4] : 0); gl.uniform1f(draw.u.iris, S.iris || 0); const fx = S.box[0] + FOCUS[0] * S.box[2]; const fy = S.box[1] - sy + FOCUS[1] * S.box[2]; gl.uniform2f(draw.u.focus, fx, fy); const e = S.held ?? 1; gl.uniform2f(draw.u.held, fx * e + (innerWidth / innerHeight / 2) * (1 - e), fy * e + 0.5 * (1 - e));
      if ((S.burn < 1 || (c && c[0] === 1)) && video.readyState >= 2) { gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); gl.activeTexture(gl.TEXTURE3); } gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const warm = () => { const sy = 0 /* (held: the head stays put in its frame) */; for (let i = 0; i < 150; i += 1) { S.t += 0.1; step(0.1, sy, 0); } }; // (15 s run ahead: the page opens on a field already spread)
    const tick = (now) => {
      requestAnimationFrame(tick); if (document.hidden || !S.ready || S.still) { S.last = now; return; }
      // the painting moves slowly: drawn every other frame outside the film's cuts (the GPU halved, scrolling keeps its sixty)
      if (!S.shot && S.burn >= 1 && (S.skip = !S.skip)) return;
      const gap = now - S.last; S.last = now; const dt = Math.min(0.05, gap / 1000); const sy = 0 /* (held: the head stays put in its frame) */; S.t += dt; S.hand[2] *= 0.94; S.hand[3] *= 0.94;
      const w = innerWidth / innerHeight; for (const [i, goal] of [[0, S.hand[0] ? S.hand[0] / w - 0.5 : 0], [1, S.hand[0] ? S.hand[1] - 0.5 : 0]]) { S.lean[i] += (goal - S.lean[i]) * (1 - Math.exp(-dt * 2)); S.cam[i] = 0.10 * S.lean[i] + (i ? 0.03 * Math.cos(S.t * 0.11) + 0.06 * Math.min(1, sy) : 0.05 * Math.sin(S.t * 0.13)); }

      S.box = S.base; // (the painting holds still: the whole head is drawn back into a frame instead, front.css --zs)
      step(dt, sy, sy - S.sy); S.sy = sy; show(sy);
      // sixty a second, whatever the machine: the picture's grid made coarser when frames stay late (three times running: a page that loads is late too)
      S.ms.push(gap); S.sum = (S.sum || 0) + gap; if (S.sum > 800) { S.sum = 0; const q = Math.ceil(S.ms.length * 0.92); const m = S.ms.sort((a, b) => a - b).slice(0, q).reduce((a, b) => a + b) / q; S.ms = []; S.fps = 1000 / m; S.slow = m > (S.shot || S.burn < 1 ? 18 : 36) ? (S.slow || 0) + 1 : 0; if (S.slow > 2 && S.scale > 0.6) { S.slow = 0; S.scale *= 0.85; size(); } }
    };
    S.wake = () => {}; S.rest = () => {};
    addEventListener('pointermove', (e) => { const h = innerHeight; const x = e.clientX / h; const y = e.clientY / h; const f = 6; S.hand = [x, y, Math.max(-0.7, Math.min(0.7, (x - (S.px ?? x)) * f)), Math.max(-0.7, Math.min(0.7, (y - (S.py ?? y)) * f))]; S.px = x; S.py = y; }, { passive: true });
    const noise = new Image(); noise.src = 'home/img/noise.png';
    const pic = (n) => { const im = new Image(); im.src = `home/img/${n}.webp`; return im; }; const maps = pic('maps'); const plate = pic('cuts');
    Promise.all([noise, paint, maps].map((x) => x.decode())).then(() => {
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, noise); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, paint); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [u, im] of [[5, maps]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); }
      const b = tex(8, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const bf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, bf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b, 0); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, null);
      set(bake, 1024, 1024, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteFramebuffer(bf); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(gl.TEXTURE3);
      plate.decode().then(() => { gl.activeTexture(gl.TEXTURE7); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, plate); }, () => {});
      size(); S.ready = true; warm(); S.sy = 0 /* (held: the head stays put in its frame) */; show(S.sy); root.classList.add('gl'); S.still = reduce; S.wake(); if (!reduce) requestAnimationFrame(tick); else addEventListener('scroll', () => show(0 /* (held: the head stays put in its frame) */), { passive: true });
    }).catch((e) => console.warn(e));
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.ready = false; root.classList.remove('gl'); });
    let due = 0; addEventListener('resize', () => { clearTimeout(due); due = setTimeout(() => { size(); if (reduce) show(0 /* (held: the head stays put in its frame) */); }, 80); });
    S.parts = { gl, step, show }; field = S; // (parts: the measures')
  }

  /* ---- what one sees, said when the pointer is on it ---- */
  const note = $('.note'); const NOTES = [[0.31, 0.15, 0.22, 0.10, 'L. Russolo, Lampi, 1910'], [0.95, 0.16, 0.06, 0.2, 'A. Sant\u2019Elia, La Citt\u00e0 Nuova, 1914']];
  addEventListener('pointermove', (e) => {
    if (!field || !field.ready || e.pointerType === 'touch') return; const h = innerHeight; const x = (e.clientX / h - field.box[0]) / field.box[2]; const y = ((e.clientY + scrollY) / h - field.box[1]) / field.box[2];
    const over = e.target.closest && e.target.closest('a, button, p, h1'); const n = over ? null : NOTES.find(([a, b, c, d]) => ((x - a) / c) ** 2 + ((y - b) / d) ** 2 < 1); note.classList.toggle('on', !!n); if (n) { note.textContent = n[4]; note.style.transform = `translate(${Math.min(e.clientX + 18, innerWidth - 270)}px, ${Math.min(e.clientY + 22, h - 60)}px)`; }
  }, { passive: true });

  if (/[?&]goto=(\w+)/.test(location.search)) { const id = RegExp.$1; addEventListener('load', () => { setTimeout(() => { const el = document.getElementById(id); if (el) scrollTo({ top: el.offsetTop, behavior: 'instant' }); }, 600); }); }
  /* ---- going down: headings struck letter by letter; the head drawn back into a frame ---- */
  const split = (el) => { const t = el.textContent; el.setAttribute('aria-label', t.trim()); el.textContent = ''; [...t].forEach((ch, i) => { const c = document.createElement('span'); c.className = 'c'; c.setAttribute('aria-hidden', 'true'); c.style.setProperty('--i', i); c.textContent = ch; el.append(c); }); };
  for (const a of document.querySelectorAll('.side a')) { const i = a.querySelector('i'); const n = [...a.childNodes].find((x) => x.nodeType === 3 && x.textContent.trim()); if (!n) continue; const w = document.createElement('b'); w.style.fontWeight = 'inherit'; w.textContent = n.textContent.trim(); n.replaceWith(' ', w); split(w); w.removeAttribute('aria-label'); if (i) i.after(' '); }
  const heads = [...document.querySelectorAll('.chars')]; heads.forEach(split);
  if (reduce) heads.forEach((h) => h.classList.add('in'));
  else { const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }, { threshold: 0.5 }); heads.forEach((h) => seen.observe(h)); }
  // the head drawn back into a frame (a), then laid down and lifted away (b), the page coming up under it
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const held = ['.field', '.paint', '.hero', '.frame0'].map((q) => $(q)).filter(Boolean); let heldKey = '';
  let outQ = false; const out = () => {
    outQ = false; const p = scrollY / innerHeight; const a = ease(p / 0.75); const b = ease((p - 0.8) / 0.85);
    // (set on the four layers that move, not on the root: a root variable restyles the whole page at every scroll)
    const v = [['--zs', (1 - 0.5 * a - 0.12 * b).toFixed(4)], ['--zr', `${(62 * b).toFixed(2)}deg`], ['--zy', `${(-0.36 * b * innerHeight).toFixed(1)}px`], ['--zo', (1 - b).toFixed(3)], ['--zf', (a * (1 - b)).toFixed(3)]];
    const key = v.map((x) => x[1]).join(); if (key !== heldKey) { heldKey = key; for (const el of held) for (const [k, x] of v) el.style.setProperty(k, x); }
    if (root.classList.contains('past') !== b >= 1) root.classList.toggle('past', b >= 1);
    if (field && !reduce) { const off = b >= 1; if (off !== !!field.off) { field.off = off; field.still = off; if (!off) field.wake(); } } // (out of sight: no frames drawn)
  };
  addEventListener('scroll', () => { if (!outQ) { outQ = true; requestAnimationFrame(out); } }, { passive: true }); addEventListener('resize', out); out();

  /* ---- printer's marks and measures; text laid by a slit ---- */
  const mm = (px) => (px * 25.4 / 96).toFixed(1);
  const measure = () => { for (const c of document.querySelectorAll('.crop')) { const b = c.getBoundingClientRect(); c.dataset.mm = `${mm(b.width)} \u00d7 ${mm(b.height)} MM`; }
    for (const w of document.querySelectorAll('.work')) w.dataset.mm = `${mm(w.offsetHeight)} MM`; };
  measure(); addEventListener('resize', measure);
  // the engravings' nearer planes fetched only as their section comes near
  const planes = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('close'); planes.unobserve(e.target); } }, { rootMargin: '100% 0px' });
  for (const sec of document.querySelectorAll('main > section:not(.hero)')) planes.observe(sec);
  const marks = [...document.querySelectorAll('.crop, .scan')];
  if (reduce) marks.forEach((m) => m.classList.add('in'));
  else { // (a scan is watched through its work or section: clipped shut, it never intersects itself)
    const seen2 = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { for (const m of e.target.watch) m.classList.add('in'); seen2.unobserve(e.target); } }, { rootMargin: '0px 0px -12% 0px' });
    for (const m of marks) { const t = m.classList.contains('scan') ? m.closest('article, section') : m; (t.watch ||= []).push(m); seen2.observe(t); } }


  /* ---- the painting as a plate: its edges ruled in centimetres (60.5 cm a side), Fig. 1 at their corner, its parts
     lettered and led out into the dark on its left, its two centre lines; the pointer read off the rules ---- */
  const plot = $('.plot'); const CM = 60.5; const PARTS = [['a', 0.31, 0.52, 'two faces, at a balcony'], ['b', 0.66, 0.27, 'the houses lean in over them'], ['c', 0.36, 0.67, 'the street below, its passers-by']];
  let plate = null; // (the box: left, top, side, in px; the rules' place; the pointer's marks)
  const svg = (tag, a, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; plot.append(e); return e; };
  function chart() {
    if (!plot) return; const w = innerWidth; const h = innerHeight; plot.textContent = ''; plate = null; if (w < 768) return;
    plot.setAttribute('viewBox', `0 0 ${w} ${h}`); const rem = parseFloat(getComputedStyle(root).fontSize); const pad = Math.min(2.6 * rem, Math.max(1.1 * rem, 0.024 * w));
    const s = Math.max(0.6 * w, 1.04 * h); const x0 = Math.round(w * 1.03 - s); const y0 = -0.05 * s; const u = s / CM; // (as front.js S.base: where the field draws it)
    const top = Math.round(pad + 4.4 * rem); const right = w - pad; const cap = $('.cap'); const foot = Math.round((cap ? cap.getBoundingClientRect().top : h - 4 * rem) - 1.4 * rem);
    // the rules: a tick a centimetre, longer every 5, numbered every 10, from the painting's own edges
    svg('line', { class: 'r', x1: x0, y1: top, x2: right, y2: top }); svg('line', { class: 'r', x1: x0, y1: top, x2: x0, y2: foot });
    for (let c = 0; c <= CM; c += 1) {
      const x = Math.round(x0 + c * u); const l = c % 10 === 0 ? 9 : c % 5 === 0 ? 6 : 3; if (x <= right) { svg('line', { class: 't', x1: x, y1: top, x2: x, y2: top - l }); if (c % 10 === 0 && c && x < right - 20) svg('text', { class: 'n', x, y: top - 13, 'text-anchor': 'middle' }, c); }
      const y = Math.round(y0 + c * u); if (y > top && y < foot) { svg('line', { class: 't', x1: x0, y1: y, x2: x0 - l, y2: y }); if (c % 10 === 0) svg('text', { class: 'n', x: x0 - 13, y: y + 3, 'text-anchor': 'end' }, c); }
    }
    svg('path', { class: 'r', d: `M${right} ${top}v${10}M${right} ${foot}v${-10}h${-10}M${x0} ${foot}h${10}` }); // (the plate's other corners)
    svg('text', { class: 'fig', x: x0 - 13, y: top - 13, 'text-anchor': 'end' }, 'Fig. 1'); svg('text', { class: 'n', x: right, y: top - 24, 'text-anchor': 'end' }, 'cm');
    const xy = svg('text', { class: 'xy', x: x0 - 13, y: top + 16, 'text-anchor': 'end' }, '');
    // the centre lines, the construction under the picture
    const cx = Math.round(x0 + s / 2); const cy = Math.round(y0 + s / 2); svg('line', { class: 'c', x1: cx, y1: top, x2: cx, y2: foot }); svg('line', { class: 'c', x1: x0, y1: cy, x2: right, y2: cy });
    // the parts, led out left past the rule to where there is room
    const room = x0 - 30 - (pad + 14 * rem);
    for (const [k, px, py, say] of PARTS) {
      const x = Math.round(x0 + px * s); const y = Math.round(y0 + py * s); if (y < top + 30 || y > foot - 10 || x > right - 10) continue;
      svg('circle', { cx: x, cy: y, r: 7, class: 'l' }); svg('circle', { cx: x, cy: y, r: 1.6, class: 'dot' }); svg('line', { class: 'l', x1: x - 7, y1: y, x2: x0 - 30, y2: y });
      svg('text', { class: 'k', x: x0 - 36, y: y + 3.5, 'text-anchor': 'end' }, k); if (room > 190) svg('text', { class: 'say', x: x0 - 50, y: y + 4.5, 'text-anchor': 'end' }, say);
    }
    const mx = svg('line', { class: 'hit', x1: 0, y1: top, x2: 0, y2: top - 9, visibility: 'hidden' }); const my = svg('line', { class: 'hit', x1: x0, y1: 0, x2: x0 - 9, y2: 0, visibility: 'hidden' });
    plate = { x0, y0, s, u, top, right, foot, xy, mx, my };
  }
  chart(); document.fonts.ready.then(chart); let charting = 0; addEventListener('resize', () => { clearTimeout(charting); charting = setTimeout(chart, 120); });
  addEventListener('pointermove', (e) => {
    if (!plate || e.pointerType === 'touch') return; const p = plate; const x = e.clientX; const y = e.clientY;
    const on = scrollY < innerHeight * 0.3 && x >= p.x0 && x <= p.right && y >= p.top && y <= p.foot;
    for (const m of [p.mx, p.my]) m.setAttribute('visibility', on ? 'visible' : 'hidden'); if (!on) { p.xy.textContent = ''; return; }
    p.mx.setAttribute('x1', x); p.mx.setAttribute('x2', x); p.my.setAttribute('y1', y); p.my.setAttribute('y2', y);
    p.xy.textContent = `x ${((x - p.x0) / p.u).toFixed(1)}  y ${((y - p.y0) / p.u).toFixed(1)}`;
  }, { passive: true });

  /* ---- the plates drift a little against the page ---- */
  const drift = [['.piranesi', 0.10], ['.trajectories', -0.07], ['.tycho', 0.06], ['.guericke', -0.05], ['.vitruvius', 0.05], ['.plates', -0.04]].map(([s, r]) => ({ el: $(s), r, planes: [...$(s).querySelectorAll('.pl')] })); // (planes: the nearer parts of an engraving, moving the more)
  let moved = false; const shift = () => { moved = false; const h = innerHeight; for (const d of drift) { const b = d.el.parentElement.getBoundingClientRect(); if (b.bottom > -h && b.top < 2 * h) { d.el.style.transform = `translate3d(0, ${(b.top * -d.r).toFixed(1)}px, 0)`; for (const [k, pl] of d.planes.entries()) pl.style.transform = `translate3d(${(b.top * 0.012 * (k + 1)).toFixed(1)}px, ${(b.top * -0.07 * (k + 1)).toFixed(1)}px, 0) scale(${1 + 0.03 * (k + 1)})`; } } };
  if (!reduce) { addEventListener('scroll', () => { if (!moved) { moved = true; requestAnimationFrame(shift); } }, { passive: true }); shift(); }

  /* ---- the versions: each with its picture; leaving for one, its colour comes up ---- */
  const nameOf = (a) => a.getAttribute('href').replace(/\/$/, '').split('/').pop();
  const VIA = { castle: '#12100c', shinbun: '#0b0b0b', metro: '#05070b', planet: '#2d2547', games: '#0b0a08' };
  front.addEventListener('click', (e) => {
    const a = e.target.closest('.ways a, .side a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; const c = VIA[nameOf(a)]; if (reduce || !c) return;
    e.preventDefault(); const v = document.createElement('div'); v.className = 'veil'; v.style.background = c; document.body.append(v); let gone = false;
    const go = () => { if (gone) return; gone = true; try { sessionStorage.setItem('via-gate', c); } catch { /* (no storage: no veil there) */ } location.href = a.href; };
    v.animate([{ clipPath: 'inset(100% 0 0)' }, { clipPath: 'inset(0)' }], { duration: 420, easing: 'cubic-bezier(.7,0,.15,1)', fill: 'forwards' }).finished.then(go, go); setTimeout(go, 900);
  });
  addEventListener('pageshow', (e) => { if (e.persisted) document.querySelectorAll('.veil').forEach((v) => v.remove()); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; const playing = !reel.hidden;
    if (playing && (k === 'Escape' || (k === ' ' && e.target === document.body))) { e.preventDefault(); skip(); return; }
    if (k.length === 1 && (!playing || k === 'a')) { const a = document.querySelector(`.side a[data-key="${CSS.escape(k.toLowerCase())}"]`); if (a) { e.preventDefault(); a.click(); } }
  });

  /* ---- the opening ---- */
  let cue = 0; let mode = 'page'; const sound = reel.querySelector('.sound');
  const label = () => { sound.textContent = video.muted ? 'sound' : 'mute'; };
  /** The film plays with its sound. A browser that refuses sound before a first click or key: silent until that one. */
  async function play() {
    video.muted = false; video.volume = 1; try { await video.play(); } catch { video.muted = true; await video.play(); } label();
  }
  const loud = (e) => { if (mode === 'page' || !video.muted || hushed || (e.target.closest && e.target.closest('.aside'))) return; video.muted = false; label(); }; let hushed = false;
  for (const x of ['pointerup', 'keydown', 'touchend']) addEventListener(x, loud, { passive: true });
  sound.addEventListener('click', () => { video.muted = !video.muted; hushed = video.muted; label(); });

  async function open() {
    const id = cue += 1; const on = () => id === cue && mode === 'open'; mode = 'open'; if (field) field.wake(); hushed = false; try { sessionStorage.setItem('film', '1'); } catch { /* (it will play again) */ }
    scrollTo(0, 0); root.classList.remove('set'); root.classList.add('intro'); reel.className = 'reel'; reel.hidden = false; frame.style.clipPath = ''; for (const x of frame.getAnimations()) x.cancel();
    if (navigator.connection && navigator.connection.saveData) { mode = 'page'; reveal(); return; }
    const kind = video.canPlayType('video/webm; codecs="av01.0.08M.08, opus"') ? 'webm' : 'mp4'; video.src = `${video.dataset.src}.${kind}?v=${video.dataset.v || 0}`; video.load(); // (v: which cut, so that a browser holding another one fetches this one)
    const can = new Promise((r) => { video.oncanplay = () => r(true); video.onerror = () => r(false); });
    const logo = reel.querySelector('.logo'); const dial = logo.querySelector('img'); const tag = logo.querySelector('span'); for (const x of [dial, tag, logo, frame]) for (const q of x.getAnimations()) q.cancel();
    const go = (el, k, ms, easing = 'cubic-bezier(.6,0,.1,1)') => el.animate(k, { duration: ms, easing, fill: 'forwards' }).finished.catch(() => {});
    // the dial opens, turning, as an aperture; the name is drawn out from its middle; then the film is the dial opened wide
    go(dial, [{ transform: 'rotate(-150deg) scale(.7)' }, { transform: 'none' }], 900, 'cubic-bezier(.2,.8,.1,1)'); await go(dial, [{ clipPath: 'circle(0 at 50% 50%)' }, { clipPath: 'circle(50% at 50% 50%)' }], 700); await wait(250); if (!on()) return;
    await go(tag, [{ clipPath: 'inset(0 50%)', letterSpacing: '.3em' }, { clipPath: 'inset(0 0%)', letterSpacing: '0em' }], 650); await wait(650); if (!on()) return;
    const film = await Promise.race([can, wait(6000).then(() => false)]); if (!on()) return; if (!film) { burn(700); return; }
    play().catch(() => { if (on()) burn(700); });
    const d = dial.getBoundingClientRect(); const cx = d.left + d.width / 2; const cy = d.top + d.height / 2; const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    go(tag, [{ opacity: 1 }, { opacity: 0 }], 260); go(dial, [{ transform: 'none', opacity: 1 }, { transform: 'rotate(90deg) scale(1.35)', opacity: 0, offset: 0.45 }, { transform: 'rotate(90deg) scale(1.35)', opacity: 0 }], 1100);
    await go(frame, [{ clipPath: `circle(${d.width / 2}px at ${cx}px ${cy}px)` }, { clipPath: `circle(${far}px at ${cx}px ${cy}px)` }], 1100, 'cubic-bezier(.7,0,.2,1)'); if (!on()) return; reel.classList.add('open'); for (const q of frame.getAnimations()) q.cancel(); frame.style.clipPath = 'none';
    let last = -1; let still = 0; const watch = () => { // (the end near: it burns; stuck on a slow line: on to the page)
      if (!on()) return; if (video.ended) { burn(900); return; } if (video.currentTime > video.duration - AFTER + CUTS[0]) { if (field && field.ready) cuts(); else burn(900); return; }
      still = video.currentTime === last && !document.hidden ? still + 1 : 0; last = video.currentTime; if (still > 240) { burn(900); return; } requestAnimationFrame(watch);
    }; watch();
  }
  /** From the explosion to the page, on the film's own clock (its sound has the same cuts). */
  function cuts() {
    mode = 'cuts'; const id = cue; const t0 = performance.now(); const from = video.currentTime; let set = false; const ease = (u) => 1 - (1 - u) ** 3;
    const next = (now) => {
      if (id !== cue) return; const t = Math.max((now - t0) / 1000 * (video.paused ? 1 : 0) + from, video.currentTime) - (video.duration - AFTER); reel.classList.add('burn');
      let i = CUTS.length - 1; while (i > 0 && t < CUTS[i]) i -= 1;
      if (i < SCENES.length) { const [kind, a, b, x, y] = SCENES[i]; const u = Math.min(1, Math.max(0, (t - CUTS[i]) / (CUTS[i + 1] - CUTS[i]))); field.shot = [kind, a * (b / a) ** u, x, y, 0.05 * Math.exp(-u * 14)]; } else {
        const [kind, , b, x, y] = SCENES[SCENES.length - 1]; const u = Math.min(1, (t - CUTS[i]) / (LAST - CUTS[i])); const e = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
        const z = 1 + 0.12 * u; field.shot = u < 1 ? [kind, b * z, x, y, 0] : null; field.iris = e * (Math.hypot(innerWidth / innerHeight / 2, 0.5) + 0.01); if (!set && u > 0.35) { set = true; reveal(); }
        if (u >= 1) { field.iris = 0; if (video.ended || t > AFTER - 0.1) { end(); return; } }
      }
      requestAnimationFrame(next);
    }; requestAnimationFrame(next);
  }
  /** The film burns away in `ms`, and the page sets itself behind. */
  function burn(ms) {
    if (mode !== 'open') return; mode = 'burn'; const id = cue; const t0 = performance.now(); const v0 = video.volume;
    if (!field || !field.ready || !video.videoWidth) { reel.animate([{ opacity: 1 }, { opacity: 0 }], ms * 0.6).finished.then(() => end(), () => {}); reveal(); return; }
    field.burn = 0; let set = false;
    const next = (now) => {
      if (id !== cue) return; const u = Math.min(1, (now - t0) / ms); field.burn = u * u * (1.6 - 0.6 * u) * 0.999 + 0.0001; if (u > 0.02) reel.classList.add('burn'); if (ms < 2000) video.volume = v0 * Math.min(1, Math.max(0, 1 - u));
      if (u > 0.4 && !set) { set = true; reveal(); } if (u < 1) requestAnimationFrame(next); else { field.burn = 1; end(); }
    }; requestAnimationFrame(next);
  }
  function reveal() { root.classList.add('set'); root.classList.remove('intro'); if (mode === 'page') end(); }
  function end() { mode = 'page'; if (field) { field.shot = null; field.iris = 0; field.zoom = 1; field.held = 1; field.rest(); } reel.hidden = true; video.pause(); video.volume = 1; }
  function skip() { if (mode === 'page' && root.classList.contains('intro')) { reveal(); return; } if (mode === 'open') { cue += 1; burn(1100); } else if (mode === 'cuts') { cue += 1; reveal(); end(); } }
  reel.querySelector('.skip').addEventListener('click', skip); for (const b of document.querySelectorAll('.again')) b.addEventListener('click', open);
  window.Front = { skip, field, get mode() { return mode; } }; // (the tests')
  const ready = document.fonts ? Promise.race([document.fonts.load('700 80px "Inter front"'), wait(1500)]) : Promise.resolve();
  ready.then(() => { if (root.classList.contains('intro')) open(); });
})();
