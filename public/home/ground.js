// The ground behind the page, on the graphics card. As the head draws back the painting rolls up into a
// twisted volume, melting into its own colours; its rows are then drawn out across the screen, and the
// rows settle into each section's heat: a dark core, hot lids, colour in bands, a silk of fine threads.
// (front.js hands over the painting's last picture; xmb.js says which section one is in. Without it, or
// on a narrow screen, front.css simply scales the head down.)
(() => {
  'use strict';
  const root = document.documentElement; const cv = document.querySelector('.ground'); if (!cv || !matchMedia('(min-width: 48.01rem)').matches) return;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)); const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const NOISE = `
    float hash(vec2 p) { uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; return float((n * 2246822519u) >> 8) / 16777216.0; }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
    float fbm(vec2 p) { return 0.55 * vn(p) + 0.3 * vn(p * 2.1 + 7.3) + 0.15 * vn(p * 4.3 + 1.7); }`;
  // the sheet: flat and full screen at m = 0, at 1 rolled on itself, twisted, swollen and pinched
  const SHEET_V = `#version 300 es
    precision highp float; precision highp int; in vec2 uv; uniform float m, t, turn, aspect; out vec2 st; out vec3 nr; ${NOISE}
    vec3 at(vec2 u) {
      float phi = max(m * 5.9, 0.001), R = aspect / phi, k = m * m; float th = (u.x - 0.5) * phi, v = u.y - 0.5;
      float n = fbm(vec2(u.x * 2.4 + t * 0.06, u.y * 3.0 - t * 0.05)) - 0.5;
      float a = th + k * (v * 2.6 + 0.7 * n) + turn; float r = R * (1.0 + k * (0.9 * n + 0.24 * sin(v * 7.0 + th * 2.0 + t * 0.35))) * mix(1.0, 0.18 + 0.95 * pow(max(sin(3.1416 * clamp(u.y, 0.004, 0.996)), 0.0), 0.7), k);
      vec3 p = vec3(sin(a) * r, -v * mix(1.0, 1.18, k) + k * (0.10 * sin(th + t * 0.3) + 0.12 * n), cos(a) * r - R);
      float l = k * (0.42 * v + 0.10 * sin(t * 0.21)); p.xy = mat2(cos(l), sin(l), -sin(l), cos(l)) * p.xy; return p * mix(1.0, 0.74, m);
    }
    void main() {
      vec3 p = at(uv), a = at(uv + vec2(0.004, 0.0)) - p, b = at(uv + vec2(0.0, 0.004)) - p; nr = normalize(cross(b, a)); st = uv;
      float w = 1.0 - p.z / 2.4; gl_Position = vec4(p.x * 2.0 / aspect, p.y * 2.0, -p.z * 0.25 * w, w);
    }`;
  const SHEET_F = `#version 300 es
    precision highp float; precision highp int; in vec2 st; in vec3 nr; uniform sampler2D snap; uniform float m, t; out vec4 o; ${NOISE}
    void main() {
      vec3 n = normalize(nr); if (n.z < 0.0) n = -n; vec3 c = texture(snap, st).rgb; vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
      float d = max(dot(n, L), 0.0), rim = pow(1.0 - n.z, 2.5), sp = pow(max(dot(n, normalize(L + vec3(0, 0, 1))), 0.0), 40.0);
      vec3 lit = c * (0.46 + 1.25 * d) + c * c * rim * 1.4 + vec3(1.0, 0.86, 0.72) * sp * 0.28; c = mix(c, lit, min(m * 1.6, 1.0));
      vec2 e = min(st, 1.0 - st); float f = fbm(st * vec2(5.0, 9.0) + t * 0.05); float a = mix(1.0, smoothstep(0.0, 0.24, min(e.x * 1.7, e.y) - 0.10 * f + 0.02), ease_(m));
      if (a < 0.03) discard; o = vec4(c * a, a);
    }`.replace('void main', 'float ease_(float x) { return x * x * (3.0 - 2.0 * x); }\n    void main');
  // each section's heat: a shape about c, where its figure stands (xmb.js), sharp on its inside and long on its outside
  const HEAT = `${NOISE}
    uniform float aspect; uniform vec2 c; uniform vec3 pal[28];
    vec3 ramp(int k, float x) { x = clamp(x, 0.0, 0.9999) * 6.0; int i = int(x); float f = x - float(i); return mix(pal[k * 7 + i], pal[k * 7 + i + 1], f * f * (3.0 - 2.0 * f)); }
    float bell(float x) { return exp(-x * x); }
    float lean(float d, float tight, float loose) { return bell(d / (d < 0.0 ? tight : loose)); }
    float shape(int k, vec2 p) {
      if (k == 0) { float r = length(p * vec2(0.92, 1.0)); float a = atan(p.y, p.x); return lean(r - 0.36, 0.06, 0.26) * (0.30 + 0.70 * smoothstep(-0.8, 0.8, sin(a - 2.2))); }              // a crescent
      if (k == 1) { float e = 0.36 * exp(-p.x * p.x * 1.5) - 0.02; return lean(abs(p.y) - e, 0.05, 0.16) * (0.40 + 0.60 * bell(p.x * 0.85)); }                                                    // an eye's lids
      if (k == 2) { float d = p.y < 0.0 ? length(p) : abs(p.x); return lean(d - 0.37, 0.05, 0.22) * (1.0 - smoothstep(0.10, 0.75, p.y)); }                                                        // a vault
      float low = smoothstep(-0.05, 0.40, p.y); float n = mix(0.86, 1.7, low); float d = pow(pow(abs(p.x * 0.85), n) + pow(abs(p.y), n), 1.0 / n);   // a lozenge, pointed above; round, wide and faint below
      return lean(d - mix(0.50, 0.66, low), mix(0.07, 0.30, low), 0.24) * (1.0 - 0.45 * low);
    }
    vec2 warpAt(vec2 P, float t) { return vec2(fbm(P * 1.3 + t * 0.030), fbm(P * 1.3 + 9.0 - t * 0.026)) - 0.5; }
    float heat(int k, vec2 u, vec2 warp) { vec2 p = vec2((u.x - c.x) * aspect, u.y - c.y) + warp; float h = max(shape(k, p), 0.46 * shape(k, p / 1.75 + warp * 0.5));   // (and its echo, further out)
      return pow(clamp(h, 0.0, 1.0), 1.25) * 0.90; }`;
  // A marble in the heat: one matter with it. Its face holds; away from it (core: where, how wide, in the figure) the
  // stone lets go along the ground's own threads, and is drawn out into them. (tools/assets/figures.py: the file's panels)
  const STONE = `
    const vec2 ALONG = vec2(0.94, -0.34);   // (the way the threads run)
    float part(sampler2D x, float turned, int i, vec2 u, float lod) { float m = 0.003 + 0.0016 * exp2(lod), y = clamp(u.y, m, 1.0 - m), past = (u.y - y) / 0.035; return textureLod(x, vec2(mix(u.x, 1.0 - u.x, turned), (y + float(i)) / 3.0), lod).r * (i == 2 ? exp(-past * past) : 1.0); }   // (clear of the panels above and below)
    float keep(vec2 u) { vec2 e = smoothstep(vec2(0.0), vec2(0.16, 0.05), u) * smoothstep(vec2(0.0), vec2(0.16, 0.26), 1.0 - u); return e.x * e.y; }
    float loose(vec2 u, vec4 box, vec3 core) { return smoothstep(core.z, core.z + 0.62, length((u - core.xy) * vec2(box.z / box.w, 1.0))); }
    /** Where the stone seen at P (heights of the screen) comes from, in the figure. */
    vec2 melt(vec2 P, vec4 box, vec3 core, float t, vec2 lean) {
      vec2 u = (P - box.xy) / box.zw; float far = loose(u, box, core); vec2 n = vec2(fbm(P * 2.1 + vec2(0.05, 0.02) * t), fbm(P * 2.1 + 11.0 - vec2(0.03, 0.045) * t)) - 0.5;
      vec2 warp = warpAt(P, t); vec2 sl = mat2(0.94, 0.34, -0.34, 0.94) * (P + warp * 0.22); float thread = 0.65 * vn(vec2(sl.x * 2.2, sl.y * 30.0)) + 0.35 * vn(vec2(sl.x * 5.0, sl.y * 120.0)) - 0.5;
      vec2 d = n * 0.46 * far + ALONG * (thread * 0.62 - 0.10) * far * far + lean * (1.0 - u.y); return u - d;
    }
    /** The marble's light at u, drawn out along the threads where it is loose. */
    float marble(sampler2D x, float turned, vec2 u, float far, float lod) { float s = 0.0, w = 0.0; for (int i = 0; i < 5; i++) { float k = float(i), g = exp(-k * 0.45); vec2 v = u - ALONG * k * 0.055 * far; s += g * part(x, turned, 2, v, lod + far * 1.5) * keep(v); w += g; } return s / w; }
    vec2 lean(float t) { return vec2(0.022 * sin(t * 0.5) + 0.010 * sin(t * 0.23 + 1.0), 0.006 * sin(t * 0.41)); }`;
  const FULL_V = `#version 300 es
    out vec2 uv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const GROUND_F = `#version 300 es
    precision highp float; precision highp int; in vec2 uv; out vec4 o; uniform sampler2D snap, vol, plate0, plate1, plate2; uniform float m, s, g, t, q, fade; uniform vec3 far[24]; ${HEAT} ${STONE}
    uniform sampler2D figA, figB; uniform vec4 fbox[2]; uniform vec3 fcore[2]; uniform vec3 fis[2];   // (fis: turned round, there, laid)
    float stone(int j, vec2 u, float away, float lod) { return j == 0 ? marble(figA, fis[0].x, u, away, lod) : marble(figB, fis[1].x, u, away, lod); }
    const vec3 INK = vec3(0.094, 0.043, 0.063);
    vec3 cold(int k, float x) { x = clamp(x, 0.0, 0.9999) * 5.0; int i = int(x); float f = x - float(i); return mix(far[k * 6 + i], far[k * 6 + i + 1], f * f * (3.0 - 2.0 * f)); }
    // the heat of the figure, over a second one that folds across the whole page in the section's other colours
    vec3 section(int k, int j, vec2 u, vec2 warp, float silk) {
      vec2 P = u * vec2(aspect, 1.0); float fk = float(k); float h = clamp(heat(k, u, warp) * (1.0 + 0.30 * (silk - 0.5)), 0.0, 1.0);
      float f = fbm(P * vec2(0.75, 1.05) + warp * 3.0 + fk * 5.3 + vec2(0.018, -0.012) * t); float fold = 0.5 + 0.5 * sin(6.2832 * (f * 1.9 + 0.42 * P.y * (fk < 2.0 ? 1.0 : -1.0) - 0.25 * P.x + 0.012 * t));
      float lo = smoothstep(0.10, 1.0, fold); lo = pow(lo, 1.5) * (0.60 + 0.55 * vn(P * 1.1 + fk * 3.0)) * (1.0 + 0.34 * (silk - 0.5)); vec2 d = vec2((u.x - c.x) * aspect, u.y - c.y); lo *= 0.22 + 0.78 * smoothstep(0.10, 0.66, length(d));   // (darker about the figure)
      float body = 0.0, T = 0.0;
      if (fis[j].y > 0.0) {
        vec2 v = melt(P, fbox[j], fcore[j], t, lean(t)); float away = loose(v, fbox[j], fcore[j]);
        if (v.x > -0.3 && v.y > -0.3 && v.x < 1.4 && v.y < 1.3) {
          T = stone(j, v, away, 1.6); float broad = stone(j, v, away, 4.6); vec2 e = vec2(0.02, 0.0); vec2 gr = vec2(stone(j, v + e, away, 3.2) - stone(j, v - e, away, 3.2), stone(j, v + e.yx, away, 3.2) - stone(j, v - e.yx, away, 3.2));
          float when = j == 0 ? part(figA, fis[0].x, 1, v, 5.0) : part(figB, fis[1].x, 1, v, 5.0); body = smoothstep(0.02, 0.34, max(broad, T * 0.8)) * fis[j].y * smoothstep(0.0, 0.6, fis[j].z * 1.6 - when);
          // the threads run over its forms, its light is the heat's own
          vec2 Q = P + gr * 0.30; vec2 sl = mat2(0.94, 0.34, -0.34, 0.94) * (Q + warp * 0.7); float run = 0.6 * vn(sl * vec2(7.0, 210.0)) + 0.4 * vn(sl * vec2(20.0, 420.0)); silk = mix(silk, run, body);
          float lit = 0.07 + 0.74 * T + 0.30 * dot(gr, normalize(vec2((c.x - u.x) * aspect, c.y - u.y - 0.45) + 1e-4) * -1.0); float rim = max(1.0 - smoothstep(0.10, 0.36, broad), away);   // (at its edges, and where it goes off, never darker than the ground: no outline)
          h = mix(h, max(clamp(lit * (0.86 + 0.28 * run) + 0.28 * h * (1.0 - broad), 0.0, 0.86), h * rim), body * 0.90); lo = mix(lo, max(lo * 0.55 + 0.30 * (1.0 - T) * broad, lo * rim), body);
        }
      }
      vec3 a = ramp(k, h), b = cold(k, clamp(lo, 0.0, 1.0)); vec3 col = 1.0 - (1.0 - a) * (1.0 - b * 0.86 * (1.0 - 0.75 * smoothstep(0.35, 0.8, h)));
      float ghost = dot(textureLod(snap, fract(u * vec2(0.5, 0.42) + vec2(0.45, 0.13 + 0.17 * fk)), 1.5).rgb, vec3(0.35, 0.5, 0.15)); return col * (0.80 + 0.75 * ghost * max(h, lo * 0.7));
    }
    float plate(sampler2D x, vec4 b, float a) { vec2 z = (uv - b.xy - 0.5 * b.zw) * vec2(aspect, 1.0); z = mat2(cos(a), -sin(a), sin(a), cos(a)) * z; vec2 k = z / (b.zw * vec2(aspect, 1.0)) + 0.5; vec2 d = k * 2.0 - 1.0; float f = 1.0 - smoothstep(0.15, 0.95, length(d)); return f > 0.0 ? texture(x, k).a * f : 0.0; }
    void main() {
      vec2 P = uv * vec2(aspect, 1.0); vec2 warp = warpAt(P, t);
      vec2 sl = mat2(0.94, 0.34, -0.34, 0.94) * (P + warp * 0.22); float silk = 0.6 * vn(sl * vec2(9.0, 330.0)) + 0.4 * vn(sl * vec2(26.0, 610.0) + 4.0);
      vec3 col = INK;
      if (m > 0.0 && g < 1.0) {
        vec3 own = textureLod(snap, clamp(0.5 + (uv - 0.5) * 0.86 + warp * 0.30, 0.0, 1.0), 6.2).rgb; own = max(mix(vec3(dot(own, vec3(0.333))), own, 1.7), 0.0);
        float lo = fbm(P * 1.1 - t * 0.02 + 3.0); col = mix(INK, own, m * smoothstep(0.22, 0.72, lo) * 0.80 * (0.86 + 0.28 * silk));
        float pl = plate(plate0, vec4(-0.08, -0.12, 0.56, 0.4156 * aspect), -0.24) + plate(plate1, vec4(0.54, -0.16, 0.54, 0.4081 * aspect), 0.35) + plate(plate2, vec4(0.34, 1.16 - 0.5242 * aspect, 0.62, 0.5242 * aspect), 0.14);
        col += vec3(0.90, 0.84, 0.78) * pl * 0.13 * smoothstep(0.35, 1.0, m) * (1.0 - s);
        // every row drawn out from the middle of the volume, some before others
        float rn = 0.5 * vn(vec2(uv.y * 17.0, 2.0)) + 0.3 * vn(vec2(uv.y * 73.0, 5.0)) + 0.2 * vn(vec2(uv.y * 310.0, 8.0)); float k = smoothstep(rn * 0.62, rn * 0.62 + 0.38, s); float pull = exp(-4.6 * k);
        vec2 at = vec2(0.5 + (uv.x - 0.5) * pull + (rn - 0.5) * 0.05 * k, 0.5 + (uv.y - 0.5) * mix(1.0, 0.50, s)); vec4 v = texture(vol, vec2(at.x, 1.0 - at.y));
        v *= 1.0 + s * 0.5 * (vn(vec2(uv.x * 3.0, uv.y * 420.0)) - 0.5); col = col * (1.0 - v.a) + v.rgb;
        col *= mix(1.0, 0.86, s);
      }
      if (g > 0.0) {
        int i = int(clamp(floor(q), 0.0, 2.0)); float f = q - float(i); vec3 sec = f <= 0.001 ? section(i, 0, uv, warp * 0.30, silk) : f >= 0.999 ? section(i + 1, 1, uv, warp * 0.30, silk) : mix(section(i, 0, uv + vec2(f * 0.16, 0.0), warp * 0.30, silk), section(i + 1, 1, uv - vec2((1.0 - f) * 0.16, 0.0), warp * 0.30, silk), smoothstep(0.0, 1.0, f));
        // (darker where one reads: the column, the title, the menu)
        vec2 rd = vec2((uv.x - 0.415) / 0.25, (uv.y - 0.60) / 0.36) + warp * 0.5; float col_ = 1.0 - smoothstep(0.45, 1.25, pow(pow(abs(rd.x), 3.0) + pow(abs(rd.y), 3.0), 0.3333)), head = bell((uv.x - 0.41) / 0.23) * bell((uv.y - 0.23) / 0.12), nav = bell((uv.y - 0.50) / 0.24) * bell((uv.x - 0.07) / 0.10);
        sec = mix(INK, sec, (1.0 - 0.82 * col_) * (1.0 - 0.74 * head) * (1.0 - 0.66 * nav));
        float rn = 0.6 * vn(vec2(uv.y * 23.0, 11.0)) + 0.4 * vn(vec2(uv.y * 190.0, 3.0)); col = mix(col, sec, smoothstep(rn * 0.5, rn * 0.5 + 0.5, g));
      }
      col = mix(INK, col, fade); o = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
    }`;
  const hex = (L) => L.flat().flatMap((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255));
  const FAR = hex([['#180b10', '#1b0c34', '#3b1470', '#7a1a78', '#c22a5c', '#f08a5a'], ['#180b10', '#1a0f3c', '#3a1a86', '#1b5fae', '#19a3a6', '#b8ecd0'],
    ['#180b10', '#0a1e36', '#0d4a6e', '#12827c', '#5fb84a', '#f0dc6a'], ['#180b10', '#101a4a', '#1f3fa0', '#5a3cc8', '#c03aa8', '#ff9a6a']]);
  // ink to light, seven stops a section: the order of colours on a hot body, turned to each one's key
  const PAL = hex([['#180b10', '#3a0a2a', '#8e0f2c', '#f02a14', '#ff8a1e', '#ffd9a8', '#fff1dc'], ['#180b10', '#1c1250', '#2433a8', '#1f7fe0', '#6fc6f2', '#f3f0ff', '#f7e94a'],
    ['#180b10', '#04291f', '#065a3c', '#12a06a', '#b9d81c', '#f2f4a0', '#fdf6dc'], ['#180b10', '#3a0d63', '#8a14b4', '#f0288c', '#ff6a1c', '#ffc26a', '#ffe9f4']]);

  const program = (v, f) => { const p = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(k); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.bindAttribLocation(p, 0, 'uv'); gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  let sheet, ground, vao, count = 0, fbo, volume, depth;
  const texture = (unit, mips) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0])); return x; };
  const figs = new Set(); const load = (unit, src, mips) => { const im = new Image(); im.src = src; im.decode().then(() => { gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); if (mips) gl.generateMipmap(gl.TEXTURE_2D); figs.add(src); wake(); }).catch(() => {}); };
  const setup = () => {
    sheet = program(SHEET_V, SHEET_F); ground = program(FULL_V, GROUND_F); texture(0, true); volume = texture(1); texture(2, true); texture(3, true); for (let i = 4; i < 9; i++) texture(i, true);
    const X = 150, Y = 96, V = [], I = []; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { V.push(i / X, j / Y); if (i < X && j < Y) { const k = j * (X + 1) + i; I.push(k, k + 1, k + X + 1, k + 1, k + X + 2, k + X + 1); } }
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); count = I.length;
    fbo = gl.createFramebuffer(); depth = gl.createRenderbuffer(); gl.clearColor(0, 0, 0, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  const size = () => {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, Math.sqrt(1.25e6 / (w * h))); cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, cv.width, cv.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, volume, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  };

  /* ---- the painting as it stood when one left it ---- */
  let have = false, asking = false, plates = false, loop = 0, t0 = performance.now(), last = 0, seen = '';
  const ask = () => {
    const f = window.Front && Front.field; if (asking || !f || !f.snap) return; asking = true;
    f.snap().then((b) => { gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); b.close(); have = true; asking = false; wake(); }, () => { asking = false; });
    if (!plates) { plates = true; ['arch', 'fire', 'telescope'].forEach((n, i) => load(2 + i, `home/img/${n}.webp`, true)); if (window.Xmb) Xmb.figures.forEach((f, i) => load(5 + i, f.src, true)); }
  };
  const clock = (now) => (reduce ? 20 : 20 + (now - t0) / 1000);
  const draw = (now) => {
    loop = 0; const p = scrollY / innerHeight; const X = window.Xmb; const g = X ? X.open : 0;
    if (p < 0.012) { if (root.classList.contains('grounded')) root.classList.remove('grounded'); have = false; return; }
    if (!have) { ask(); return; } if (document.hidden || (X && X.gone)) return;
    const m = ease((p - 0.012) / 0.92), s = ease((p - 0.98) / 0.60), q = X ? X.q : 0; const key = `${m} ${s} ${g} ${q}`; const moved = key !== seen;
    if (!reduce) loop = requestAnimationFrame(draw); if (!moved && now - last < 30) return; last = now; seen = key;   // (thirty a second when nothing is scrolled)
    const t = clock(now), A = innerWidth / innerHeight; gl.viewport(0, 0, cv.width, cv.height);
    if (g < 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.useProgram(sheet.p); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform1i(sheet.u.snap, 0); gl.uniform1f(sheet.u.m, m); gl.uniform1f(sheet.u.t, t); gl.uniform1f(sheet.u.turn, 1.5 * ease((p - 0.35) / 1.1)); gl.uniform1f(sheet.u.aspect, A); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, volume);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(ground.p); const u = ground.u; ['snap', 'vol', 'plate0', 'plate1', 'plate2'].forEach((n, i) => gl.uniform1i(u[n], i));
    for (const [k, v] of Object.entries({ m, s, g, t, q, aspect: A, fade: X ? X.fade : 1 - clamp((p - 1.6) / 0.3) })) gl.uniform1f(u[k], v); gl.uniform2f(u.c, ...(X ? X.at : [0.33, 0.23])); gl.uniform3fv(u.pal, PAL); gl.uniform3fv(u.far, FAR);
    const F = X && X.figures; const i0 = Math.min(2, Math.floor(q)); const two = [0, 1].map((j) => F && F[i0 + j]); gl.uniform1i(u.figA, 5 + i0); gl.uniform1i(u.figB, 6 + i0);
    if (two[1]) { gl.uniform4fv(u.fbox, two.flatMap((x) => x.box)); gl.uniform3fv(u.fcore, two.flatMap((x) => x.core)); gl.uniform3fv(u.fis, two.flatMap((x) => [x.turned, figs.has(x.src) ? 1 : 0, x.laid])); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    root.classList.add('grounded');
  };
  const wake = () => { if (!loop) loop = requestAnimationFrame(draw); };
  try { setup(); size(); } catch (err) { console.warn('ground:', err); window.groundErr = String(err); return; }
  window.Ground = { HEAT, STONE, PAL, clock }; // (the figures stand in the same light)
  root.classList.add('ground-ok'); addEventListener('scroll', wake, { passive: true }); document.addEventListener('visibilitychange', wake); let due = 0; addEventListener('resize', () => { clearTimeout(due); due = setTimeout(() => { size(); seen = ''; have = false; wake(); }, 90); });
  cv.addEventListener('webglcontextlost', () => { root.classList.remove('grounded', 'ground-ok'); have = false; cv.remove(); }); wake();
})();
