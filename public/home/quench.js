// From the explosion to the painting: a quench. The fireball's matter spreads over the screen and breaks into
// spins, a lattice of the XY model in a heat bath (overdamped Langevin dynamics, neighbours pulling each other
// into line). The bath cools: domains form, grow and merge, their last defects still hot; a weak field, the
// direction of the painting's own brushstrokes, then takes them in. Every cell carries a piece of the picture,
// moved by its spin: out of line, confetti; in line, whole shards of it, sliding home as the cells close up.
// So the page is what the matter comes to at rest, never a picture uncovered. (front.js runs it: t in s.)
(() => {
  'use strict';
  const HEAD = `#version 300 es
    precision highp float; precision highp int; uniform vec2 res; uniform float t, aspect; uniform sampler2D noise; out vec4 o;
    const vec2 EYE = vec2(0.50, 0.44);   // (the fireball, in the film; y down)
    uint hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
    float rnd(ivec2 c, int k) { return float(hu(uint(c.x) + hu(uint(c.y) + hu(uint(k)))) >> 8) / 16777216.0; }
    float rise(float a, float b) { return smoothstep(a, b, t); }`;
  const SPIN = `${HEAD} uniform sampler2D spins, maps; uniform vec4 box; uniform float T, h; uniform int seed; uniform float start;
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(res) - 1; float a0 = 6.2831853 * rnd(c, seed);
      if (start > 0.5) { o = vec4(cos(a0), sin(a0), 0.0, 1.0); return; }
      vec4 s = texelFetch(spins, c, 0); vec2 f = vec2(0.0), g = vec2(0.0);
      for (int i = 0; i < 4; i++) { ivec2 e = ivec2[4](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1))[i], k = ivec2[4](ivec2(1, 1), ivec2(-1, 1), ivec2(-1, -1), ivec2(1, -1))[i]; f += texelFetch(spins, clamp(c + e, ivec2(0), m), 0).xy; g += texelFetch(spins, clamp(c + k, ivec2(0), m), 0).xy; }
      vec2 p = vec2(gl_FragCoord.x / res.x * aspect, 1.0 - gl_FragCoord.y / res.y), q = (p - box.xy) / box.z;
      vec2 run = textureLod(maps, vec2((clamp(q.x, 0.004, 0.996) + 1.0) / 3.0, clamp(q.y, 0.004, 0.996)), 0.0).rg * 2.0 - 1.0; run = run * step(0.0, q.x) * step(q.x, 1.0) + (texture(noise, p * 0.21).rg - 0.5) * 0.9; run = normalize(run + 1e-4);
      vec2 F = f + 0.6 * g + h * run; float dt = 0.09; float u = max(rnd(c, seed), 1e-6), gauss = sqrt(-2.0 * log(u)) * cos(6.2831853 * rnd(c, seed + 7919));
      float d = dt * (s.x * F.y - s.y * F.x) + sqrt(2.0 * T * dt) * gauss;
      vec2 n = vec2(cos(d) * s.x - sin(d) * s.y, sin(d) * s.x + cos(d) * s.y); o = vec4(normalize(n), mix(s.z, length(f + g) / 8.0, 0.06), 1.0);
    }`;
  const FILM = `uniform sampler2D film; uniform float filmAspect;
    vec3 reel(vec2 uv) { vec2 f = uv - 0.5; f *= aspect > filmAspect ? vec2(1.0, filmAspect / aspect) : vec2(aspect / filmAspect, 1.0); return texture(film, vec2(f.x + 0.5, 0.5 - f.y)).rgb; }`;
  // the fire's matter, fed back on itself: thrown outwards, folded by a curl, slowly cooling
  const FIRE = `${HEAD} ${FILM} uniform sampler2D matter; uniform float dt;
    float psi(vec2 p) { return texture(noise, p * 0.23 + vec2(0.011, -0.007) * t).r * 0.16 + texture(noise, p * 0.71 - vec2(0.02, 0.013) * t).g * 0.055; }
    void main() {
      vec2 uv = gl_FragCoord.xy / res, p = vec2(uv.x * aspect, 1.0 - uv.y); float e = 0.012; vec3 src = reel(uv);
      vec2 curl = vec2(psi(p + vec2(0, e)) - psi(p - vec2(0, e)), psi(p - vec2(e, 0)) - psi(p + vec2(e, 0))) / (2.0 * e); vec2 d = p - EYE * vec2(aspect, 1.0);
      vec2 v = d * (0.95 * rise(0.0, 0.7) * (1.0 - 0.75 * rise(1.6, 3.0))) + curl * 1.15 * rise(0.1, 1.2); vec2 b = p - v * dt; vec3 m = texture(matter, vec2(b.x / aspect, 1.0 - b.y)).rgb;
      m *= exp(-dt * (0.16 + 0.75 * rise(0.5, 1.4))); float l = max(m.r, max(m.g, m.b)); m = mix(m, vec3(0.70, 0.09, 0.13) * l, 1.0 - exp(-dt * 0.20));   // (white, then orange, then crimson)
      m = max(m, src * (1.0 - rise(0.4, 1.5))); o = vec4(mix(src, m, rise(0.0, 0.25)), 1.0);
    }`;
  const SHOW = `${HEAD} ${FILM} uniform sampler2D spins, matter, page; uniform vec2 grid;
    const vec3 OBS = vec3(24, 11, 16) / 255.0;
    vec3 ember(float v) { vec3 c = mix(OBS, vec3(0.30, 0.04, 0.16), smoothstep(0.0, 0.18, v)); c = mix(c, vec3(0.70, 0.08, 0.20), smoothstep(0.15, 0.38, v)); c = mix(c, vec3(0.90, 0.24, 0.17), smoothstep(0.36, 0.58, v)); c = mix(c, vec3(0.98, 0.56, 0.24), smoothstep(0.56, 0.78, v)); return mix(c, vec3(1.0, 0.91, 0.76), smoothstep(0.76, 1.0, v)); }
    float lum(vec3 k) { return dot(k, vec3(0.35, 0.5, 0.15)); } vec2 fold(vec2 u) { return 1.0 - abs(1.0 - mod(u, 2.0)); }
    void main() {
      vec2 uv = gl_FragCoord.xy / res, p = vec2(uv.x * aspect, 1.0 - uv.y);
      vec2 g = uv * grid; ivec2 c = ivec2(clamp(floor(g), vec2(0.0), grid - 1.0)); vec4 one = texelFetch(spins, c, 0), soft = texture(spins, uv); float order = soft.z;
      float whole = clamp(rise(5.2, 7.8) + smoothstep(0.80, 0.97, order) * rise(3.2, 5.4), 0.0, 1.0); vec2 s = mix(one.xy, soft.xy, whole); // (a cell by itself, then the field they make)
      float far = 0.34 * rise(0.9, 2.9) * pow(1.0 - rise(4.3, 8.5), 1.6); vec2 off = s * far / vec2(aspect, 1.0); off.y = -off.y;
      vec3 hot = texture(matter, fold(uv + off * 0.45)).rgb; vec3 pic = texture(page, fold(uv + off)).rgb;
      // the fire as heat: its folds deepened, then each spin hotter or colder as it points
      float lh = lum(hot), eddy = texture(noise, p * 0.55 + vec2(0.02, -0.03) * t).r * 0.6 + texture(noise, p * 1.7 - 0.03 * t).g * 0.4; float q0 = clamp(lh * 1.15 + (eddy - 0.5) * 1.1 * rise(0.7, 2.0) + 0.16 * rise(1.4, 2.6), 0.04, 1.0); float sway = dot(one.xy, vec2(0.77, 0.64));
      hot = mix(hot, ember(clamp(q0 + 0.26 * sway * rise(1.5, 2.6), 0.03, 1.0)), rise(0.35, 1.3));
      // what is hot shines by its heat alone; cooling, it takes its colours back, the ordered places first
      float cool = clamp(rise(3.9, 7.2) * 1.15 + (smoothstep(0.72, 0.98, order) - 0.6) * 0.75 * rise(3.4, 4.6) * (1.0 - rise(6.2, 7.6)), 0.0, 1.0); float l = lum(pic); pic = mix(ember(clamp(l * 1.15 + (eddy - 0.42) * 0.7 * (1.0 - cool) + 0.22 * sway * (1.0 - rise(4.0, 6.0)) + 0.14, 0.03, 1.0)), pic, cool);
      float turn = rnd(c, 11); vec3 col = mix(hot, pic, smoothstep(turn * 0.7, turn * 0.7 + 0.3, rise(2.0, 4.6)));
      // the cells: first one with the fire, then needles, then closing up again
      vec2 q = fract(g) - 0.5; vec2 a = vec2(dot(q, vec2(one.x, -one.y)), dot(q, vec2(one.y, one.x))); float open = rise(0.9, 2.2) * (1.0 - whole);
      float half_ = mix(0.75, 0.17, open), len = mix(0.75, 0.36, open); float sd = length(vec2(max(abs(a.x) - len, 0.0), a.y)) - half_; float pxs = grid.y / res.y; float needle = 1.0 - smoothstep(-pxs, pxs, sd);
      float tip = 0.72 + 0.56 * smoothstep(-0.3, 0.4, a.x); col = mix(col, mix(col * 0.30, col * mix(1.0, 1.45 * tip, open), needle), open);
      col += ember(0.62) * smoothstep(0.62, 0.22, order) * rise(3.4, 4.6) * (1.0 - rise(6.4, 8.0)) * 0.55;   // (the defects, the last to cool)
      col = mix(reel(gl_FragCoord.xy / res), col, rise(0.0, 0.45)); o = vec4(mix(col, texture(page, gl_FragCoord.xy / res).rgb, rise(8.0, 9.2)), 1.0);
    }`;
  const END = 9.2;
  /** gl, front.js's program(); sources: the units of the textures it has already. */
  window.Quench = (gl, program, { noise, maps, film }) => {
    const P = { spin: program(SPIN), fire: program(FIRE), show: program(SHOW) }; const [US, UM, UP] = [9, 10, 11]; let W = 0, H = 0, nx = 0, ny = 0, seed = 1, fresh = true;
    const target = (unit, filter) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return { x, unit, f: gl.createFramebuffer() }; };
    const spins = [target(US, gl.LINEAR), target(US, gl.LINEAR)], matter = [target(UM, gl.LINEAR), target(UM, gl.LINEAR)], page = target(UP, gl.LINEAR);
    const fit = (q, w, h, inner, type) => { gl.activeTexture(gl.TEXTURE0 + q.unit); gl.bindTexture(gl.TEXTURE_2D, q.x); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, null); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.x, 0); };
    const size = () => { const w = gl.canvas.width, h = gl.canvas.height; if (w === W && h === H) return; W = w; H = h; const cell = Math.max(9, Math.sqrt(innerWidth * innerHeight) / 110); nx = Math.round(innerWidth / cell); ny = Math.round(innerHeight / cell);
      for (const s of spins) fit(s, nx, ny, gl.RGBA16F, gl.HALF_FLOAT); for (const m of matter) fit(m, Math.round(w / 2), Math.round(h / 2), gl.RGBA16F, gl.HALF_FLOAT); fit(page, w, h, gl.RGBA8, gl.UNSIGNED_BYTE); fresh = true; };
    const bind = (q) => { gl.activeTexture(gl.TEXTURE0 + q.unit); gl.bindTexture(gl.TEXTURE_2D, q.x); };
    const run = (g, w, h, f, t, more) => { gl.useProgram(g.p); gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const u = g.u; gl.uniform2f(u.res, w, h); gl.uniform1f(u.t, t); gl.uniform1f(u.aspect, innerWidth / innerHeight);
      for (const [k, v] of Object.entries({ noise, maps, film, spins: US, matter: UM, page: UP })) if (u[k]) gl.uniform1i(u[k], v); more(u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    return {
      END, reset() { fresh = true; },
      /** One frame at t: draws the page's field into page with show(framebuffer), then the matter on the screen. */
      frame(t, dt, box, show) {
        size(); const T = 2.6 * Math.exp(-Math.max(0, t - 2.4) * 0.95) * (1 - ease((t - 6) / 2)), h = 1.8 * ease((t - 4.6) / 3);
        for (let i = 0; i < (fresh ? 1 : 3); i++) { bind(spins[0]); run(P.spin, nx, ny, spins[1].f, t, (u) => { gl.uniform1f(u.T, T); gl.uniform1f(u.h, h); gl.uniform4f(u.box, ...box); gl.uniform1i(u.seed, seed = (seed * 48271) % 2147483647); gl.uniform1f(u.start, fresh ? 1 : 0); }); spins.reverse(); }
        if (t < 5) { bind(matter[0]); run(P.fire, Math.round(W / 2), Math.round(H / 2), matter[1].f, fresh ? 0 : t, (u) => { gl.uniform1f(u.dt, dt); gl.uniform1f(u.filmAspect, 16 / 9); }); matter.reverse(); }
        fresh = false; if (t > 1.6) { bind({ unit: UP, x: null }); show(page.f); } bind(spins[0]); bind(matter[0]); bind(page);
        run(P.show, W, H, null, t, (u) => { gl.uniform2f(u.grid, nx, ny); gl.uniform1f(u.filmAspect, 16 / 9); }); gl.activeTexture(gl.TEXTURE3);
      },
    };
  };
})();
