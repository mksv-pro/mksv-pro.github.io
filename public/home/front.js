/* The front page's field and its opening.
   The field: Boccioni's painting is the source of heat. Where the canvas gives way (an uneven front, from the left
   and from below) its pigments are let into a slow incompressible flow that carries and cools them; the page's
   gradients are that, computed on a coarse grid and graded as a thermal camera would. Other sources lie further down.
   The painting itself is alive: seen in relief, its strokes running along themselves.
   The opening: the mark's square opens on the film; the matter of its explosion, quenched, comes to rest as the page
   (quench.js). Skipped, the film burns away, darkest first. */
(() => {
  const root = document.documentElement; const $ = (s) => document.querySelector(s);
  const front = $('.front'); const cv = $('.field'); const paint = $('.paint img'); const reel = $('.reel'); const video = reel.querySelector('video'); const frame = reel.querySelector('.frame');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  // The film's explosion falls AFTER s before its end; its matter is taken over FROM s later
  const AFTER = 11.3; const FROM = 2.6;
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
uniform sampler2D dye, film, slopes; uniform float burn, filmAspect, zoomed; uniform vec4 hand; uniform vec2 focus, held; // (zoomed, focus: the page seen from inside the painting)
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
void main() {
  vec2 uv = gl_FragCoord.xy / res, p = at(uv), px = gl_FragCoord.xy; float grain = texture(noise, (px + floor(t * 12.) * vec2(37., 91.)) / 256.).b - .5;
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
    tex(2, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(4, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(5, gl.LINEAR, gl.CLAMP_TO_EDGE); dot(); tex(6, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); dot();
    const SH = 160; let SW = 284; const dyes = [0, 1].map(() => ({ x: tex(3, gl.LINEAR, gl.CLAMP_TO_EDGE), f: gl.createFramebuffer() })); let k = 0;
    const S = { burn: 1, t: 40 + Math.random() * 200, scale: 1, box: [0, 0, 1, 0], hand: [0, 0, 0, 0], last: 0, sy: 0, ready: false, live: 0, cam: [0, 0], lean: [0, 0], quench: null, zoom: 1, ms: [] };
    const size = () => {
      const w = innerWidth; const h = cv.clientHeight || innerHeight; const d = Math.min(1, devicePixelRatio || 1, Math.sqrt((S.quench ? 1.3e6 : 0.8e6) / (w * h))) * S.scale; // (a budget of pixels)
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const phone = w < 768; const s = phone ? 1.28 * w : Math.max(0.6 * w, 1.04 * h); S.base = [(w * (phone ? 1.16 : 1.03) - s) / h, (phone ? 0 : -0.05 * s) / h, s / h, phone ? -0.34 : -0.2]; S.box = S.base.slice();
      const n = Math.max(80, Math.min(300, Math.round((SH * w) / h))); if (n !== SW || !S.sized) { SW = n; S.sized = true; dyes.forEach((q) => { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, q.x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SW, SH, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.x, 0); }); if (S.ready) warm(); }
    };
    const set = (g, w, h, sy) => { gl.useProgram(g.p); gl.viewport(0, 0, w, h); gl.uniform2f(g.u.res, w, h); gl.uniform1f(g.u.t, S.t); gl.uniform1f(g.u.scroll, sy); gl.uniform4f(g.u.box, S.box[0], S.box[1] - sy, S.box[2], S.box[3]); gl.uniform1i(g.u.noise, 0); gl.uniform1i(g.u.paint, 1); gl.uniform1i(g.u.dye, 3); gl.uniform1i(g.u.maps, 5); gl.uniform1i(g.u.worlds, 6); gl.uniform1f(g.u.live, S.live); gl.uniform2f(g.u.cam, ...S.cam); const [a, sd, vr] = [[0, 0, 0, 0], [0, 0, 0, 0], 0]; gl.uniform4f(g.u.acts, ...a); gl.uniform4f(g.u.seeds, ...sd); gl.uniform1f(g.u.variant, vr); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, dyes[k].x); };
    const step = (dt, sy, ds) => { set(flow, SW, SH, sy); gl.bindFramebuffer(gl.FRAMEBUFFER, dyes[1 - k].f); gl.uniform1f(flow.u.dt, dt); gl.uniform1f(flow.u.dscroll, ds); gl.uniform4f(flow.u.hand, ...S.hand); gl.drawArrays(gl.TRIANGLES, 0, 3); k = 1 - k; };
    const reelIn = () => { if (video.readyState >= 2) { gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); gl.activeTexture(gl.TEXTURE3); } };
    const show = (sy, to = null) => { set(draw, cv.width, cv.height, sy); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.uniform1f(draw.u.burn, S.burn); gl.uniform1i(draw.u.film, 2); gl.uniform1i(draw.u.slopes, 8); gl.uniform1f(draw.u.filmAspect, 16 / 9); gl.uniform1f(draw.u.zoomed, S.zoom); gl.uniform4f(draw.u.hand, ...S.hand);
      const fx = S.box[0] + FOCUS[0] * S.box[2]; const fy = S.box[1] - sy + FOCUS[1] * S.box[2]; gl.uniform2f(draw.u.focus, fx, fy); const e = S.held ?? 1; gl.uniform2f(draw.u.held, fx * e + (innerWidth / innerHeight / 2) * (1 - e), fy * e + 0.5 * (1 - e));
      if (S.burn < 1) reelIn(); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const warm = () => { const sy = 0 /* (held: the head stays put in its frame) */; for (let i = 0; i < 150; i += 1) { S.t += 0.1; step(0.1, sy, 0); } }; // (15 s run ahead: the page opens on a field already spread)
    const tick = (now) => {
      requestAnimationFrame(tick); if (document.hidden || !S.ready || S.still) { S.last = now; return; }
      // the painting moves slowly: drawn every other frame outside the opening (the GPU halved, scrolling keeps its sixty)
      if (!S.quench && S.burn >= 1 && (S.skip = !S.skip)) return;
      const gap = now - S.last; S.last = now; const dt = Math.min(0.05, gap / 1000); const sy = 0 /* (held: the head stays put in its frame) */; S.t += dt; S.hand[2] *= 0.94; S.hand[3] *= 0.94;
      const w = innerWidth / innerHeight; for (const [i, goal] of [[0, S.hand[0] ? S.hand[0] / w - 0.5 : 0], [1, S.hand[0] ? S.hand[1] - 0.5 : 0]]) { S.lean[i] += (goal - S.lean[i]) * (1 - Math.exp(-dt * 2)); S.cam[i] = 0.10 * S.lean[i] + (i ? 0.03 * Math.cos(S.t * 0.11) + 0.06 * Math.min(1, sy) : 0.05 * Math.sin(S.t * 0.13)); }

      S.box = S.base; // (the painting holds still: the whole head is drawn back into a frame instead, front.css --zs)
      step(dt, sy, sy - S.sy); S.sy = sy;
      if (S.quench) { if (S.quench.t < 5) reelIn(); S.matter.frame(S.quench.t, dt, S.box, (to) => show(sy, to)); } else show(sy);
      // sixty a second, whatever the machine: the picture's grid made coarser when frames stay late (three times running: a page that loads is late too)
      S.ms.push(gap); S.sum = (S.sum || 0) + gap; if (S.sum > 800) { S.sum = 0; const q = Math.ceil(S.ms.length * 0.92); const m = S.ms.sort((a, b) => a - b).slice(0, q).reduce((a, b) => a + b) / q; S.ms = []; S.fps = 1000 / m; S.slow = m > (S.quench || S.burn < 1 ? 18 : 36) ? (S.slow || 0) + 1 : 0; if (S.slow > 2 && !S.quench && S.scale > 0.6) { S.slow = 0; S.scale *= 0.85; size(); } }
    };
    S.size = size; S.prepare = () => { if (!S.matter && S.ready && window.Quench) S.matter = Quench(gl, program, { noise: 0, maps: 5, film: 2 }); return S.matter; };
    S.wake = () => {}; S.rest = () => {}; S.snap = () => { show(0); return createImageBitmap(cv); }; // (the picture as it stands, for ground.js)
    addEventListener('pointermove', (e) => { const h = innerHeight; const x = e.clientX / h; const y = e.clientY / h; const f = 6; S.hand = [x, y, Math.max(-0.7, Math.min(0.7, (x - (S.px ?? x)) * f)), Math.max(-0.7, Math.min(0.7, (y - (S.py ?? y)) * f))]; S.px = x; S.py = y; }, { passive: true });
    const noise = new Image(); noise.src = 'home/img/noise.png';
    const pic = (n) => { const im = new Image(); im.src = `home/img/${n}.webp`; return im; }; const maps = pic('maps');
    Promise.all([noise, paint, maps].map((x) => x.decode())).then(() => {
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, noise); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, paint); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [u, im] of [[5, maps]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); }
      const b = tex(8, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const bf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, bf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b, 0); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, null);
      set(bake, 1024, 1024, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteFramebuffer(bf); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(gl.TEXTURE3);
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

  if (/[?&]goto=(\w+)/.test(location.search)) { const id = RegExp.$1; addEventListener('load', () => { setTimeout(() => { const el = document.getElementById(id); if (window.Xmb && Xmb.go(id, 'instant')) return; if (el) scrollTo({ top: el.offsetTop, behavior: 'instant' }); }, 600); }); }
  /* ---- going down: headings struck letter by letter; the head drawn back into a frame ---- */
  const split = (el) => { const t = el.textContent; el.setAttribute('aria-label', t.trim()); el.textContent = ''; [...t].forEach((ch, i) => { const c = document.createElement('span'); c.className = 'c'; c.setAttribute('aria-hidden', 'true'); c.style.setProperty('--i', i); c.textContent = ch; el.append(c); }); };
  for (const a of document.querySelectorAll('.side a')) { const i = a.querySelector('i'); const n = [...a.childNodes].find((x) => x.nodeType === 3 && x.textContent.trim()); if (!n) continue; const w = document.createElement('b'); w.style.fontWeight = 'inherit'; w.textContent = n.textContent.trim(); n.replaceWith(' ', w); split(w); w.removeAttribute('aria-label'); if (i) i.after(' '); }
  split($('#name'));
  const heads = [...document.querySelectorAll('.chars')]; heads.forEach(split);
  if (reduce) heads.forEach((h) => h.classList.add('in'));
  else { const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }, { threshold: 0.2 }); heads.forEach((h) => seen.observe(h)); }
  // the head drawn back (a) and gone (b); the painting itself is then ground.js's
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const held = ['.field', '.paint', '.hero'].map((q) => $(q)).filter(Boolean); let heldKey = '';
  let outQ = false; const out = () => {
    outQ = false; const p = scrollY / innerHeight; const a = ease(p / 0.75); const b = ease((p - 0.8) / 0.85);
    // (set on the layers that move, not on the root: a root variable restyles the whole page at every scroll)
    const v = [['--zs', (1 - 0.5 * a - 0.14 * b).toFixed(4)], ['--zo', (1 - b).toFixed(3)], ['--zh', (1 - ease(p / 0.42)).toFixed(3)]];
    const key = v.map((x) => x[1]).join(); if (key !== heldKey) { heldKey = key; for (const el of held) for (const [k, x] of v) el.style.setProperty(k, x); }
    if (root.classList.contains('past') !== b >= 1) root.classList.toggle('past', b >= 1);
    if (field && !reduce) { const off = p > 0.012; if (off !== !!field.off) { field.off = off; field.still = off; if (!off) field.wake(); } } // (left: it stops where it is)
  };
  addEventListener('scroll', () => { if (!outQ) { outQ = true; requestAnimationFrame(out); } }, { passive: true }); addEventListener('resize', out); out();

  /* ---- printer's marks and measures; text laid by a slit ---- */
  const mm = (px) => (px * 25.4 / 96).toFixed(1);
  const measure = () => { for (const c of document.querySelectorAll('.crop')) { const b = c.getBoundingClientRect(); c.dataset.mm = `${mm(b.width)} \u00d7 ${mm(b.height)} MM`; }
    for (const w of document.querySelectorAll('.work')) w.dataset.mm = `${mm(w.offsetHeight)} MM`; };
  measure(); addEventListener('resize', measure);
  const marks = [...document.querySelectorAll('.crop, .scan')];
  if (reduce) marks.forEach((m) => m.classList.add('in'));
  else { // (a scan is watched through its work or section: clipped shut, it never intersects itself)
    const seen2 = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { for (const m of e.target.watch) m.classList.add('in'); seen2.unobserve(e.target); } }, { rootMargin: '0px 0px 10% 0px' });
    for (const m of marks) { const t = m.classList.contains('scan') ? m.closest('article, section') : m; (t.watch ||= []).push(m); seen2.observe(t); } }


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
    scrollTo(0, 0); root.classList.remove('set', 'quenched'); root.classList.add('intro'); reel.className = 'reel'; reel.hidden = false; frame.style.clipPath = ''; for (const x of frame.getAnimations()) x.cancel();
    if (navigator.connection && navigator.connection.saveData) { mode = 'page'; reveal(); return; }
    const kind = video.canPlayType('video/webm; codecs="av01.0.08M.08, opus"') ? 'webm' : 'mp4'; video.src = `${video.dataset.src}.${kind}?v=${video.dataset.v || 0}`; video.load(); // (v: which cut, so that a browser holding another one fetches this one)
    const can = new Promise((r) => { video.oncanplay = () => r(true); video.onerror = () => r(false); });
    const logo = reel.querySelector('.logo'); const seal = logo.querySelector('img'); const tag = logo.querySelector('span'); for (const x of [seal, tag, logo, frame]) for (const q of x.getAnimations()) q.cancel();
    const go = (el, k, ms, easing = 'cubic-bezier(.6,0,.1,1)') => el.animate(k, { duration: ms, easing, fill: 'forwards' }).finished.catch(() => {});
    // the seal cut from its middle out; the name drawn out from its middle; then the film is the seal opened wide
    await go(seal, [{ clipPath: 'inset(50% 0 50% 0)' }, { clipPath: 'inset(0 0 0 0)' }], 520, 'cubic-bezier(.7,0,.2,1)'); await wait(250); if (!on()) return;
    await go(tag, [{ clipPath: 'inset(0 50%)', letterSpacing: '.3em' }, { clipPath: 'inset(0 0%)', letterSpacing: '0em' }], 650); await wait(650); if (!on()) return;
    const film = await Promise.race([can, wait(6000).then(() => false)]); if (!on()) return; if (!film) { burn(700); return; }
    play().catch(() => { if (on()) burn(700); });
    const d = seal.getBoundingClientRect(); const box = `${d.top}px ${innerWidth - d.right}px ${innerHeight - d.bottom}px ${d.left}px`;
    go(tag, [{ opacity: 1 }, { opacity: 0 }], 260); go(seal, [{ opacity: 1 }, { opacity: 0 }], 500);
    await go(frame, [{ clipPath: `inset(${box} round 50%)` }, { clipPath: 'inset(0px 0px 0px 0px round 0%)' }], 1100, 'cubic-bezier(.7,0,.2,1)'); if (!on()) return; reel.classList.add('open'); for (const q of frame.getAnimations()) q.cancel(); frame.style.clipPath = 'none';
    let last = -1; let still = 0; const watch = () => { // (the end near: it burns; stuck on a slow line: on to the page)
      if (!on()) return; if (video.ended) { burn(900); return; } if (field && video.currentTime > 1) field.prepare();
      if (video.currentTime > video.duration - AFTER + FROM) { if (field && field.matter) quench(); else burn(900); return; }
      still = video.currentTime === last && !document.hidden ? still + 1 : 0; last = video.currentTime; if (still > 240) { burn(900); return; } requestAnimationFrame(watch);
    }; watch();
  }
  /** From the explosion to the page: the quench, on the film's own clock (its sound goes on under it). */
  let rush = 1; function quench() {
    mode = 'quench'; const id = cue; const base = video.duration - AFTER + FROM; const M = field.matter; let last = performance.now(); let set = false; rush = 1; M.reset(); field.quench = { t: 0 }; field.size();
    const next = (now) => {
      if (id !== cue) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; let t = field.quench.t + dt * rush; if (rush === 1 && !video.paused && !video.ended) t += (video.currentTime - base - t) * 0.06; field.quench.t = Math.max(field.quench.t, t);
      if (t > 0.05) reel.classList.add('burn'); if (rush > 1) video.volume = Math.max(0, video.volume - dt * 1.2);
      if (t > 7.0 && !set) { set = true; root.classList.add('quenched'); reveal(); } if (t >= M.END) { end(); return; } requestAnimationFrame(next);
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
  function end() { mode = 'page'; if (field) { const was = field.quench; field.quench = null; if (was) field.size(); field.zoom = 1; field.held = 1; field.rest(); } reel.hidden = true; video.pause(); video.volume = 1; }
  function skip() { if (mode === 'page' && root.classList.contains('intro')) { reveal(); return; } if (mode === 'open') { cue += 1; burn(1100); } else if (mode === 'quench') rush = 4; }
  reel.querySelector('.skip').addEventListener('click', skip); for (const b of document.querySelectorAll('.again')) b.addEventListener('click', open);
  window.Front = { skip, field, get mode() { return mode; } }; // (the tests')
  const ready = document.fonts ? Promise.race([document.fonts.load('700 80px "Inter front"'), wait(1500)]) : Promise.resolve();
  ready.then(() => { if (root.classList.contains('intro')) open(); });
})();
