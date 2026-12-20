// The sections as a cross bar: the scroll moves along four categories, each with its object (raw
// WebGL2, no library), its heat, and a drawing laid stroke by stroke. Off on narrow screens: the
// sections then stay a plain column (xmb.css keys everything on html.xmb-on).
(() => {
  'use strict';
  const root = document.documentElement; const track = document.querySelector('.xmb'); if (!track) return;
  const stage = track.querySelector('.stage'); const cv = track.querySelector('.xmb-gl');
  const IDS = ['about', 'work', 'contact', 'misc']; const N = IDS.length;
  const secs = IDS.map((id) => document.getElementById(id));
  const links = IDS.map((id) => document.querySelector(`.side a[href="#${id}"]`));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const wide = matchMedia('(min-width: 48.01rem) and (min-height: 30rem)');
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)); const smooth = (x) => x * x * (3 - 2 * x);

  // thermal ramps, cold to hot, for the objects and the drawings (the grounds have their own, in ground.js)
  const RAMPS = [
    ['#180b10', '#7a1020', '#d94336', '#f08a3c', '#f6dca0'],
    ['#180b10', '#2a1a5e', '#2f6fc0', '#3fb7c9', '#d8f0e8'],
    ['#180b10', '#12402f', '#2f8a5a', '#d9b23a', '#f4eaa8'],
    ['#180b10', '#4b1d6e', '#b0246a', '#f0782e', '#ffe38a'],
  ].map((r) => r.flatMap((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255)));

  /* ---- layout: where the bar stands (px), from the css variables ---- */
  let on = false, top = 0, vh = 1, L = 0, R = 0, Y = 0, edge = 0;   // (L, Y, R: where the object hangs, its size; edge: where the menu begins, below it)
  const measure = () => {
    on = wide.matches; root.classList.toggle('xmb-on', on);
    for (const s of secs) if (!on) { s.style.cssText = ''; s.inert = false; }
    if (!on) { stage.style.opacity = stage.style.visibility = ''; return; }
    vh = innerHeight; top = track.getBoundingClientRect().top + scrollY;
    const cs = getComputedStyle(track); const px = (v) => { const t = document.createElement('i'); t.style.cssText = `position:absolute;width:${v}`; stage.append(t); const w = t.getBoundingClientRect().width; t.remove(); return w; };
    L = px(cs.getPropertyValue('--X')); R = px(cs.getPropertyValue('--R')); Y = px(cs.getPropertyValue('--Y'));
    edge = links[0] ? links[0].getBoundingClientRect().top : vh;
    size(); setTitles(); last = -1; update();
  };

  /* ---- the titles in the statues' raster: square dots, a cell a pixel of the letters drawn small; from the section's
     palest heat to the next along the word, each on a cell of ink that holds it off the ground. It comes apart and together with the scroll ---- */
  const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  const titles = secs.map((s) => { const h = s.querySelector('h2'); return { h, text: h.textContent.trim(), cv: null, dots: [], seen: -1 }; }); let face = false;
  const setTitles = () => {
    root.classList.toggle('dotted', on && face); if (!on || !face) return; const k = Math.min(2, devicePixelRatio || 1);
    titles.forEach((t, i) => {
      if (!t.cv) { t.cv = document.createElement('canvas'); t.cv.className = 'dots'; t.cv.setAttribute('aria-hidden', 'true'); t.h.append(t.cv); }
      const px = parseFloat(getComputedStyle(t.h).fontSize) * k; const c = Math.max(2, Math.round(px / 27)); const fs = px / c; const o = document.createElement('canvas'); let x = o.getContext('2d'); const font = `${fs}px Fraktur`; x.font = font;
      const w = Math.ceil(x.measureText(t.text).width) + 4, h = Math.ceil(fs * 1.5); o.width = w; o.height = h; x = o.getContext('2d', { willReadFrequently: true }); x.font = font; x.fillText(t.text, 2, fs * 1.05); const a = x.getImageData(0, 0, w, h).data;
      const hue = [4, 4, 4, 3, 3].map((n) => RAMPS[i].slice(n * 3, n * 3 + 3)); t.dots = []; t.c = c;
      for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const v = a[(y * w + X) * 4 + 3] / 255; if (v < 0.3) continue;
        const u = Math.min(0.999, X / w * 0.85 + y / h * 0.15) * 4, n = Math.floor(u), col = hue[n].map((z, j) => Math.round(255 * (z + (hue[n + 1][j] - z) * (u - n)))); const gap = Math.max(1, Math.round(c * 0.2));
        t.dots.push([X * c, y * c, Math.max(1, (v < 0.6 ? c - 2 * gap : c - gap)), `rgb(${col})`, (BAYER[(y & 7) * 8 + (X & 7)] + 0.5) / 64 * 0.75 + X / w * 0.25]); }
      t.cv.width = w * c; t.cv.height = h * c; t.cv.style.cssText = `width:${w * c / k}px;height:${h * c / k}px;left:${-2 * c / k}px`; t.seen = -1;
    });
  };
  const drawTitle = (t, seen) => { if (!t.cv || Math.abs(seen - t.seen) < 0.004) return; t.seen = seen; const x = t.cv.getContext('2d'); x.clearRect(0, 0, t.cv.width, t.cv.height);
    x.fillStyle = 'rgb(24 11 16)'; x.globalAlpha = 0.5; const c = t.c, m = Math.max(1, Math.round(c / 3)); x.beginPath(); for (const [X, y, , , at] of t.dots) if (at < seen) x.rect(X - m, y - m, c + 2 * m, c + 2 * m); x.fill(); x.globalAlpha = 1;
    for (const [X, y, d, col, at] of t.dots) if (at < seen) { x.fillStyle = col; x.fillRect(X, y, d, d); } };
  document.fonts.load('40px Fraktur', 'AWCE').then((f) => { face = f.length > 0; measure(); }).catch(() => {});

  /* ---- where the scroll is: p runs 0 → N-1; q holds on each category, then turns quickly to the next ---- */
  let q = 0, e = 0, op = 0, last = -1, active = -1, raf = 0;
  // (the object of where one is hangs in the corner over the menu, and comes with its section)
  const large = (i) => { const d = i - q, a = Math.abs(d); return { x: L + d * 0.16 * innerWidth, y: Y, s: R, a, d, seen: clamp(1.12 - a * 2.4) }; };
  const update = () => {
    raf = 0; if (!on) return;
    // (the track: half a screen while the painting is drawn out in rows, half while the rows settle into the first section, then a screen a category)
    const p = clamp((scrollY - top - vh) / vh, 0, N - 1); const f = Math.floor(Math.min(p, N - 1.0001)); q = f + smooth(clamp((p - f - 0.3) / 0.4));
    op = smooth(clamp((scrollY - top - 0.5 * vh) / (0.5 * vh))); e = op * clamp(1 - (scrollY - top - N * vh) / vh);
    const so = op.toFixed(3); if (stage.style.opacity !== so) { stage.style.opacity = so; stage.style.visibility = op > 0 ? '' : 'hidden'; }
    const key = `${q.toFixed(4)} ${e.toFixed(3)}`; if (key === last) return; last = key;
    secs.forEach((s, i) => {
      const d = i - q; const a = Math.abs(d);
      s.style.opacity = clamp(1 - a * 1.9).toFixed(3); s.style.transform = `translate3d(${(d * 16).toFixed(2)}vw, 0, 0)`;
      drawTitle(titles[i], reduce ? 1 : clamp(1.15 - a * 2.6) * clamp(op * 1.6 - 0.6)); const hide = a > 0.5; if (s.inert !== hide) s.inert = hide; s.style.visibility = a > 0.9 ? 'hidden' : '';
    });
    const now = Math.round(q); if (now !== active) { active = now; links.forEach((l, i) => l && l.classList.toggle('here', i === now && e > 0.5)); }
    else links.forEach((l, i) => l && l.classList.toggle('here', i === now && e > 0.5));
    if (scrollY > top - 1.2 * vh) fetchPens();
    wake();
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', () => requestAnimationFrame(measure));

  const bare = () => history.replaceState(null, '', location.pathname + location.search);   // (one page, one address: no #section)
  const go = (id, behavior = 'smooth') => {
    const i = IDS.indexOf(id); if (i < 0 || !on) return false;
    scrollTo({ top: top + (i + 1) * vh + 2, behavior: reduce ? 'instant' : behavior }); bare(); return true;
  };
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href^="#"]'); if (a && !ev.ctrlKey && !ev.metaKey) {
      const id = a.getAttribute('href').slice(1); if (go(id)) { ev.preventDefault(); return; }
      const el = id && document.getElementById(id); if (el) { ev.preventDefault(); el.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' }); bare(); return; }
    }
  });
  // the arrows: down or right to the next section, up or left to the one before, from the painting to the last; pressed
  // again on the way, one further (on the terminal, up and down go through its lines first: below)
  let aim = -1, aimAt = 0;
  addEventListener('keydown', (ev) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (!k || !on || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    if (ev.target.closest?.('input, textarea, select') || root.classList.contains('intro')) return; ev.preventDefault(); if (ev.repeat) return;
    const now = performance.now(); const from = now - aimAt < 900 ? aim : op < 0.5 ? -1 : active; aim = clamp(from + k, -1, N - 1); aimAt = now; if (aim === from) return;
    if (aim < 0) scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' }); else go(IDS[aim]);
  });
  // a work opens when pointed at or focused; the first is open to begin with
  const works = [...document.querySelectorAll('.works .work')]; const open = (w) => works.forEach((x) => x.classList.toggle('on', x === w));
  for (const w of works) { w.addEventListener('pointerenter', () => open(w)); w.addEventListener('focusin', () => open(w)); } if (works[0]) open(works[0]);

  /* ---- the terminal: a key a version, arrows and Enter; at its foot, the moon and the hour in Paris ---- */
  const ways = [...document.querySelectorAll('.term .ways a')]; let sel = 0;
  const pick = (k) => { sel = (k + ways.length) % ways.length; ways.forEach((a, i) => a.classList.toggle('sel', i === sel)); };
  if (ways.length) pick(0);
  ways.forEach((a, i) => a.addEventListener('pointerenter', () => pick(i)));
  addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest('input, textarea')) return;
    const near = on ? active === N - 1 && e > 0.5 : (() => { const r = ways[0]?.closest('.term').getBoundingClientRect(); return r && r.top < innerHeight && r.bottom > 0; })(); if (!near) return;
    const a = ways.find((x) => x.dataset.k === ev.key.toLowerCase());
    if (a) { ev.preventDefault(); ev.stopImmediatePropagation(); a.click(); return; }
    const k = { ArrowDown: 1, ArrowUp: -1 }[ev.key]; if (k && sel + k >= 0) { ev.preventDefault(); ev.stopImmediatePropagation(); if (sel + k >= ways.length) return; pick(sel + k); ways[sel].focus({ preventScroll: true }); return; }
    if (ev.key === 'Enter' && !ev.target.closest('a, button')) { ev.preventDefault(); ways[sel].click(); }
  }, true);
  const sky = document.querySelector('.term-foot .sky');
  const tell = () => { if (!sky) return; const now = new Date(); const syn = 29.530588853; const age = ((now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 % syn + syn) % syn;
    const lit = Math.round((1 - Math.cos(2 * Math.PI * age / syn)) / 2 * 100); const hm = now.toLocaleTimeString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
    sky.textContent = `moon ${age < syn / 2 ? 'waxing' : 'waning'} ${lit}% \u00b7 Paris ${hm}`; };
  tell(); setInterval(tell, 30000);

  /* ---- the objects (instruments.js): one a section, and its page's colours. ?about=hopf (work, contact, misc) tries another ---- */
  const gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  const asked0 = new URLSearchParams(location.search); const WANT = ['city', 'cryostat', 'pulsar', 'tokamak'].map((k, i) => { const v = asked0.get(IDS[i]); return [window.Instruments && v && Object.hasOwn(Instruments.KINDS, v) ? v : k, i]; });
  let tools = null, penProg = null, cellProg = null;
  // (asked for, then left to the driver; finish() once it is done: ground.js, the same)
  const later = gl && gl.getExtension('KHR_parallel_shader_compile'); const half = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const begin = (v, f, names = []) => { const p = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(k); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); } names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return p; };
  const places = (p) => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((x) => gl.getShaderInfoLog(x)).join('') + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } return u; };
  const done = () => !later || [penProg, cellProg, ...(tools ? tools.programs : [])].every((p) => !p || gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR));
  const setup = () => {
    // The stone is painted by the ground itself (ground.js, STONE: the same folds at the same moment); over it, here at
    // the screen's own pixels, the pen's lines, then a raster: square dots on an ordered 8 x 8 screen, in the heat's
    // colours, dense in its lights, and going on past it, thinner, into the glow around.
    // Twice: a pixel for each cell of the raster, with all that holds for the whole cell (CELL); then the screen's pixels (DOTS).
    const G = window.Ground; const BOX = `#version 300 es
      uniform vec4 box; uniform vec2 res, cells; uniform float shift, px; void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec2 s = (box.xy + vec2(shift, 0.0) + (k * 2.0 - 0.5) * box.zw) * res.y;`;
    const PEN = G && `#version 300 es
      precision highp float; precision highp int; uniform sampler2D tex; uniform float go, lev, fill, t, px, turned, shift; uniform vec4 box; uniform vec2 res; uniform vec3 hand, core; uniform int k; ${G.HEAT} ${G.STONE}
      vec2 bent(vec2 P) { return melt(P, box, core, lean(t), warpAt(P, t), drift(P, t)); }`;
    if (G) {
      cellProg = begin(`${BOX} s = s / px + (k * 2.0 - 1.0); gl_Position = vec4(s / cells * 2.0 - 1.0, 0.0, 1.0); }`, `${PEN}
      layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;   // (o0: the dot's colour and strength; o1: there and its size, the paint held back, laid, whether the pen may be here)
      float bayer(ivec2 p) { int v = 0; for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v |= ((x ^ y) * 2 + y) << (2 * (2 - i)); } return (float(v) + 0.5) / 64.0; }
      void main() {
        ivec2 cell = ivec2(gl_FragCoord.xy); float by = bayer(cell & 7); vec2 P = (vec2(cell) + 0.5) * px / res.y - vec2(shift, 0.0); vec2 cu = bent(P); float away = loose(cu, box, core);
        float T = marble(tex, turned, cu, away, 0.6), broad = marble(tex, turned, cu, away, 4.6), h = heat(k, P / vec2(aspect, 1.0), warpAt(P, t) * 0.30);
        // (its tones come up behind the pen: sparse dots, then closer, along a wide uneven front)
        float pen = part(tex, turned, 1, cu, 5.0), when = pen * 0.75 + 0.25 * fbm(cu * 3.5), laid = smoothstep(0.0, 0.42, fill * 1.42 - when);
        vec2 hd = P - hand.xy; float near = exp(-dot(hd, hd) * 22.0) * hand.z; vec2 L = vec2(cos(t * 0.37), 0.6 * sin(t * 0.37) - 0.35) - 1.2 * hand.z * hd / (length(hd) + 0.1); vec2 e = vec2(0.012, 0.0);
        vec2 gr = vec2(part(tex, turned, 2, cu + e, 2.5) - part(tex, turned, 2, cu - e, 2.5), part(tex, turned, 2, cu + e.yx, 2.5) - part(tex, turned, 2, cu - e.yx, 2.5));   // (a light that goes round it, drawn by the pointer)
        float v = T * (0.96 + 0.07 * sin(cu.y * 9.0 + cu.x * 3.0 - t * 0.8) + 0.8 * clamp(dot(gr, -L), -0.5, 0.6)) + 0.25 * near * T * sin(length(hd) * 46.0 - t * 5.0);
        float stone = pow(clamp((v - 0.10) / 0.95, 0.0, 1.0), 1.15) * mix(1.0, 0.72, away);
        float haze = smoothstep(0.0, 0.30, broad) * 0.5 + 0.5 * exp(-dot(cu - core.xy, cu - core.xy) * 3.2); float glow = h * 0.62 * haze * smoothstep(0.25, 0.75, fbm(P * 2.6 + 3.0)) * (1.0 - smoothstep(0.05, 0.4, T)) * smoothstep(0.56, 0.70, (float(cell.x) + 0.5) * px / res.x); // (the same dots in the glow)
        float there = step(by, max(stone, glow) * laid) * step(0.001, laid) * (max(stone, glow) > 0.16 ? 1.0 : 0.5);
        vec3 c = mix(ramp(k, 0.26 + 0.58 * v), vec3(0.96, 0.88, 0.80), 0.30 * smoothstep(0.55, 1.0, v)); c = mix(ramp(k, min(h + 0.16, 0.95)), c, smoothstep(0.02, 0.16, stone));
        float gap = 0.34 * smoothstep(0.03, 0.25, T) * laid * (1.0 - away) * smoothstep(0.12, 0.40, broad);
        bool pens = go < 1.219 && go > pen - 0.20 && (laid < 0.85 || go < pen + 0.40); o0 = vec4(c, mix(0.50, 0.94, smoothstep(0.05, 0.5, stone))); o1 = vec4(there, gap, laid, pens ? 1.0 : 0.0);
      }`);
      penProg = begin(`${BOX} s = s / res * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, 0.0, 1.0); }`, `${PEN}
      uniform sampler2D cell0, cell1; out vec4 o;
      void main() {
        vec2 f = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), s = f / px; ivec2 cell = ivec2(floor(s)); vec2 in_ = floor(fract(s) * px + 0.01); float sq = max(in_.x, in_.y);   // (whole pixels: a dot and its gap)
        vec4 A = texelFetch(cell0, cell, 0), B = texelFetch(cell1, cell, 0); float laid = B.z, a = step(sq, px - (B.x > 0.75 ? 1.9 : 2.9)) * step(0.25, B.x) * A.a; vec3 c = A.rgb;
        if (B.w > 0.5) { vec2 Pf = f / res.y - vec2(shift, 0.0);
          vec2 u = bent(Pf); float ink = part(tex, turned, 0, u, 0.0) * keep(u), tm = part(tex, turned, 1, u, 0.0), on = smoothstep(tm - 0.02, tm + 0.05, go), wet = on * (1.0 - smoothstep(tm + 0.03, tm + 0.22, go)); float line = smoothstep(0.10, 0.8, ink) * mix(0.75 * on * (1.0 - smoothstep(0.0, 0.8, laid)), 1.0, wet);
          c = mix(c, mix(vec3(0.93, 0.84, 0.77), ramp(k, 0.74), wet), line); a = max(a, line); }
        o = vec4(mix(ramp(k, 0.10) * B.y, c, a), a + B.y * (1.0 - a)) * lev;   // (between the dots, the paint held back)
      }`);
    }
    if (G && window.Instruments && window.Cryostat) tools = Instruments.open(gl, { begin, places, noise: G.NOISE, half, want: WANT });
  };
  const finish = () => {
    if (tools) tools.finish(); if (penProg) { PU = places(penProg); CU = places(cellProg); cellTex = [1, 2].map((i) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return x; }); cellFbo = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  };

  /* ---- the figures: two marbles of the Metropolitan Museum, four views, looking to the text or past it, whole: where a
     photograph stops, the marble goes off into the dark. Each file holds the pen's lines, the moment it gets to each place
     and the marble's tones (tools/assets/figures.py). tall: at most, in heights of the screen; from, to: the part of its
     width that shows, fitted between the text and the edge; foot: how far below the screen, in its own height;
     core: its face, which holds. box: where it is, in heights of the screen; laid: how far its tones have come (ground.js reads them) ---- */
  const HEART = [0.79, 0.42]; const PEN_S = 4.5; let PU = {}, CU = {}, cellTex = [], cellFbo = null, cellKey = '', asked = false;
  const PENS = [['perseus', 1.22, 0.08, 0.86, 0.20, 0, [0.35, 0.22, 0.17]], ['ugolino', 1.06, 0.05, 0.92, 0.07, 1, [0.43, 0.22, 0.24]], ['son', 1.12, 0.14, 0.93, 0.06, 1, [0.58, 0.29, 0.25]], ['medusa', 0.88, 0.04, 0.96, -0.08, 1, [0.37, 0.45, 0.30]]]
    .map(([n, tall, from, to, foot, turned, core]) => ({ src: `home/img/fig-${n}.webp`, tall, from, to, foot, turned, core, box: [0, 0, 1, 1], laid: 0, tex: null, w: 0, h: 0, t: -1 }));
  let hand = [0, 0, 0], over = 0; addEventListener('pointermove', (ev) => { if (ev.pointerType === 'touch') return; hand[0] = ev.clientX / innerHeight; hand[1] = ev.clientY / innerHeight; over = 1; }, { passive: true });
  const fetchPens = () => {
    if (asked || !ready || !window.Ground) return; asked = true;
    for (const d of PENS) { fetch(d.src).then((x) => x.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none' })).then((im) => {
      d.w = im.width; d.h = im.height / 3; d.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.generateMipmap(gl.TEXTURE_2D); im.close(); if (reduce) wake(); }).catch(() => {}); }
  };
  const drawPens = (now) => {
    const G = window.Ground; if (!G || !penProg) return; hand[2] += (over - hand[2]) * 0.06; over *= 0.985; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
    const px = Math.max(3, Math.round(3.5 * dpr)), W = Math.ceil(cv.width / px), H = Math.ceil(cv.height / px);
    if (cellKey !== `${W} ${H}`) { cellKey = `${W} ${H}`; gl.bindFramebuffer(gl.FRAMEBUFFER, cellFbo); cellTex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, W, H, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0); }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); }
    for (const [p, u] of [[cellProg, CU], [penProg, PU]]) { gl.useProgram(p); gl.uniform2f(u.res, cv.width, cv.height); gl.uniform2f(u.cells, W, H); gl.uniform1f(u.aspect, innerWidth / vh); gl.uniform2f(u.c, ...HEART); gl.uniform3fv(u.pal, G.PAL); gl.uniform1f(u.t, G.clock(now)); gl.uniform1f(u.px, px); gl.uniform3f(u.hand, ...hand); gl.uniform1i(u.cell0, 1); gl.uniform1i(u.cell1, 2); }
    PENS.forEach((d, i) => {
      const off = i - q; const a = Math.abs(off); if (a > 0.9) { d.t = -1; d.laid = 0; } if (!d.tex || a > 0.9 || e < 0.3) return; if (d.t < 0) { if (a > 0.55) return; d.t = now; }
      const room = innerWidth * 0.40, w = Math.min(vh * d.tall * d.w / d.h, room / (d.to - d.from)), h = w * d.h / d.w; const x = innerWidth - w * d.to - (room - w * (d.to - d.from)) * 0.4, y = vh - h * (1 - d.foot); const at = (now - d.t) / 1000;
      d.box = [x / vh, y / vh, w / vh, h / vh]; d.laid = reduce ? 1.1 : clamp((at - 0.7) / 5.3) * 1.05; const g = reduce ? 1.1 : clamp(at / PEN_S); gl.bindTexture(gl.TEXTURE_2D, d.tex);
      for (const [p, u, to] of [[cellProg, CU, cellFbo], [penProg, PU, null]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, to ? W : cv.width, to ? H : cv.height); if (to) gl.disable(gl.BLEND); else gl.enable(gl.BLEND); gl.useProgram(p);
        gl.uniform4f(u.box, ...d.box); gl.uniform1f(u.shift, off * 0.16 * innerWidth / vh); gl.uniform1f(u.go, (g * 0.55 + smooth(g) * 0.45) * 1.24 - 0.02); gl.uniform1i(u.k, i); gl.uniform1f(u.turned, d.turned); gl.uniform3f(u.core, ...d.core);
        gl.uniform1f(u.lev, clamp(1 - a * 1.9) * clamp(e * 1.4 - 0.4)); gl.uniform1f(u.fill, d.laid); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    });
    gl.enable(gl.DEPTH_TEST);
  };
  let dpr = 1;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(stage.clientWidth * dpr), h = Math.round(stage.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
  let ready = false, loop = 0, t0 = performance.now();
  const frame = (now) => {
    loop = 0; if (!ready || !on || e <= 0 || document.hidden) return;
    const t = reduce ? 12 : (now - t0) / 1000 + 12; gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (tools) { tools.fit(cv.width, cv.height, dpr); for (let i = 0; i < N; i++) { const c = large(i), lev = c.seen * clamp(op * 1.6 - 0.6) * e; if (lev > 0.002) tools.draw(i, { x: c.x, y: c.y, size: c.s, lev, t, now, edge, still: reduce }); else tools.rest(i); } }
    gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    drawPens(now);
    if (!reduce) loop = requestAnimationFrame(frame);
  };
  const wake = () => { if (!loop && ready && on && e > 0) loop = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', wake);
  // made while one looks at the painting, a piece at a time: the programs by the driver, then the objects one by one
  if (gl) { const t1 = performance.now(); const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 16); let asked_ = false;
    const make = () => {
      try {
        if (!asked_) { const f = window.Front && Front.field; if (f && !f.ready && performance.now() - t1 < 4000) { setTimeout(make, 60); return; } setup(); asked_ = true; }
        if (tools && tools.jobs.length) { tools.jobs.shift()(); idle(make); return; }
        if (!done()) { setTimeout(make, 30); return; }
        finish(); ready = true; last = -1; update(); fetchPens();
      } catch (err) { console.warn('xmb: no objects', err); ready = false; }
    }; setTimeout(make, 0); }

  window.Xmb = { go, figures: PENS, get q() { return q; }, get open() { return op; }, get fade() { return op > 0 ? (on ? clamp(1 - (scrollY - top - N * vh) / vh) : 0) : 1; }, get gone() { return on && scrollY > top + (N + 1) * vh; }, get at() { return HEART; },
    /** The light of what the refrigerator sheds, on the ground under it: where, how large (heights of the screen), how strong. */ get lamp() { const c = large(1); return ready && tools && WANT[1][0] === 'cryostat' ? [c.x / vh, c.y / vh, c.s / vh, 0.28 * smooth(clamp(c.seen)) * op] : [0, 0, 1, 0]; } };
  measure(); wide.addEventListener('change', measure); addEventListener('load', measure);
  const id = location.hash.slice(1); if (IDS.includes(id)) addEventListener('load', () => setTimeout(() => go(id, 'instant'), 50));
})();
