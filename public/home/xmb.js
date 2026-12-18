// The sections as a cross bar: the scroll moves along four categories, each with its object (raw
// WebGL2, no library), its heat, and a drawing laid stroke by stroke. Off on narrow screens: the
// sections then stay a plain column (xmb.css keys everything on html.xmb-on).
(() => {
  'use strict';
  const root = document.documentElement; const track = document.querySelector('.xmb'); if (!track) return;
  const stage = track.querySelector('.stage'); const cv = track.querySelector('.xmb-gl');
  const IDS = ['about', 'work', 'contact', 'misc']; const N = IDS.length;
  const secs = IDS.map((id) => document.getElementById(id));
  const buttons = [...track.querySelectorAll('.xmb-icons button')];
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
  let on = false, top = 0, vh = 1, L = 0, R = 0, Y = 0;
  const measure = () => {
    on = wide.matches; root.classList.toggle('xmb-on', on);
    for (const s of secs) if (!on) { s.style.cssText = ''; s.inert = false; }
    if (!on) { stage.style.opacity = stage.style.visibility = ''; return; }
    vh = innerHeight; top = track.getBoundingClientRect().top + scrollY;
    const cs = getComputedStyle(track); const px = (v) => { const t = document.createElement('i'); t.style.cssText = `position:absolute;width:${v}`; stage.append(t); const w = t.getBoundingClientRect().width; t.remove(); return w; };
    L = px(cs.getPropertyValue('--L')); R = px(cs.getPropertyValue('--R')); Y = px(cs.getPropertyValue('--Y'));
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
  // (the object of where one is, large by its title; the others on a shelf above, in their order, clear of the figures)
  const icon = (i) => { const d = i - q; const a = Math.abs(d); const k = smooth(Math.min(a, 1)); const r = Math.min(vh * 0.036, innerWidth * 0.024); const mix = (x, y) => x + (y - x) * k; return { x: mix(L + R, L + r + i * r * 3.1), y: mix(Y, vh * 0.072), s: mix(R, r), a, d }; };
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
    buttons.forEach((b, i) => { const c = icon(i); b.style.transform = `translate(${(c.x - c.s).toFixed(1)}px, ${(c.y - c.s).toFixed(1)}px)`; b.style.width = b.style.height = `${(2 * c.s).toFixed(1)}px`; });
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
    const b = ev.target.closest('.xmb-icons button'); if (b) go(IDS[+b.dataset.i]);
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

  /* ---- the objects: four instruments, struts lit along a thermal ramp ---- */
  const gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }); let objs = [];
  const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
  const Mesh = () => { const V = []; const vx = (a, n) => V.push(...a, ...n);
    const quad = (a, b, c, d, na, nb = na, nc = na, nd = na) => { vx(a, na); vx(b, nb); vx(c, nc); vx(a, na); vx(c, nc); vx(d, nd); }; return { V, quad }; };
  // a strut: an octagonal section with smooth normals, run a little past its ends to close the joints
  const beam = (m, a, b, w) => {
    const d = v3.norm(v3.sub(b, a)); a = v3.sub(a, v3.mul(d, w * 0.6)); b = v3.add(b, v3.mul(d, w * 0.6));
    const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const n1 = v3.norm(v3.cross(d, up)), n2 = v3.cross(d, n1);
    const R = Array.from({ length: 8 }, (_, k) => { const t = k / 8 * 2 * Math.PI; return v3.add(v3.mul(n1, Math.cos(t)), v3.mul(n2, Math.sin(t))); });
    for (let k = 0; k < 8; k++) { const p = R[k], r = R[(k + 1) % 8]; m.quad(v3.add(a, v3.mul(p, w)), v3.add(a, v3.mul(r, w)), v3.add(b, v3.mul(r, w)), v3.add(b, v3.mul(p, w)), p, r, r, p); }
  };
  const torus = (m, R, r, frame, n = 128, s = 10) => {
    const [ex, ey, ez] = frame; const P = (i, j) => { const a = i / n * 2 * Math.PI, b = j / s * 2 * Math.PI; const radial = v3.add(v3.mul(ex, Math.cos(a)), v3.mul(ez, Math.sin(a)));
      const nrm = v3.add(v3.mul(radial, Math.cos(b)), v3.mul(ey, Math.sin(b))); return [v3.add(v3.mul(radial, R), v3.mul(nrm, r)), nrm]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1); m.quad(A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1]); }
    return (i) => { const a = i * 2 * Math.PI; return v3.add(v3.mul(ex, Math.cos(a) * R), v3.mul(ez, Math.sin(a) * R)); };
  };
  const ball = (m, r, c = [0, 0, 0], n = 14) => { const P = (u, v) => { const t = u / n * Math.PI, f = v / n * 2 * Math.PI; return [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; m.quad(...q.map((p) => v3.add(c, v3.mul(p, r))), ...q); } };
  // graduations on a ring: a tick every 5 degrees, longer every 30
  const ticks = (m, at, frame, R, w) => { const [ex, , ez] = frame; for (let k = 0; k < 72; k++) { const a = k / 72 * 2 * Math.PI; const u = v3.add(v3.mul(ex, Math.cos(a)), v3.mul(ez, Math.sin(a))); const l = k % 6 ? 0.022 : 0.05; beam(m, v3.mul(u, R), v3.mul(u, R + l), w); } return at; };
  const put = (dst, src) => { for (let i = 0; i < src.length; i++) dst.push(src[i]); };
  const rot = (ax, a) => { const c = Math.cos(a), s = Math.sin(a); return ax === 'x' ? (p) => [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]] : ax === 'z' ? (p) => [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]] : (p) => [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]]; };
  const fit = (P) => { const r = Math.max(...P.map((p) => Math.hypot(...p))); return P.map((p) => v3.mul(p, 1 / r)); };
  const map = (V, f, k = 1) => { const out = new Array(V.length); for (let i = 0; i < V.length; i += 6) { const p = f([V[i], V[i + 1], V[i + 2]]), n = f([V[i + 3], V[i + 4], V[i + 5]]); out[i] = p[0] * k; out[i + 1] = p[1] * k; out[i + 2] = p[2] * k; out[i + 3] = n[0]; out[i + 4] = n[1]; out[i + 5] = n[2]; } return out; };
  const edgesAt = (P, dist, eps = 1e-3) => { const E = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (Math.abs(Math.hypot(...v3.sub(P[i], P[j])) - dist) < eps) E.push([i, j]); return E; };
  const build = () => {
    // Dürer's solid (Melencolia I, 1514): a cube drawn out along a diagonal, its two ends cut off
    const melencolia = () => { const m = Mesh(); const u = v3.norm([1, 1, 1]); const A = (c) => v3.add(c, v3.mul(u, 0.62 * (c[0] * u[0] + c[1] * u[1] + c[2] * u[2])));
      const T = A([1, 1, 1]), B = A([-1, -1, -1]); const up = [[1, 1, -1], [1, -1, 1], [-1, 1, 1]], dn = [[-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
      const NU = up.map(A), ND = dn.map(A), cut = 0.3; const TU = NU.map((n) => v3.add(T, v3.mul(v3.sub(n, T), cut))), TD = ND.map((n) => v3.add(B, v3.mul(v3.sub(n, B), cut)));
      const all = fit([...NU, ...ND, ...TU, ...TD]).map((p) => v3.mul(p, 0.92)); const nu = all.slice(0, 3), nd = all.slice(3, 6), tu = all.slice(6, 9), td = all.slice(9, 12); const w = 0.032;
      for (let i = 0; i < 3; i++) { beam(m, tu[i], nu[i], w); beam(m, td[i], nd[i], w); beam(m, tu[i], tu[(i + 1) % 3], w); beam(m, td[i], td[(i + 1) % 3], w); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const d = up[i].reduce((s, x, k) => s + (x !== dn[j][k] ? 1 : 0), 0); if (d === 1) beam(m, nu[i], nd[j], w); }
      for (const p of all) ball(m, 0.062, p); return m.V; };
    // an armillary sphere on its stand: horizon and meridian fixed, inside them the equator, colures,
    // ecliptic (graduated) and tropics about the axis, the earth at the centre
    const armillary = () => { const m = Mesh(), e = 23.44 * Math.PI / 180, X = [1, 0, 0], Yv = [0, 1, 0], Z = [0, 0, 1]; const inner = Mesh();
      const EQ = [X, Yv, Z]; torus(inner, 1, 0.022, EQ); torus(inner, 1, 0.018, [Yv, X, Z]); torus(inner, 1, 0.018, [Yv, Z, X]);
      const tz = rot('z', e); const EC = [tz(X), tz(Yv), Z]; torus(inner, 1, 0.03, EC); ticks(inner, 0, EC, 1.02, 0.006);
      for (const sg of [-1, 1]) { const m2 = Mesh(); torus(m2, Math.cos(e), 0.012, EQ, 96, 6); for (let i = 0; i < m2.V.length; i += 6) m2.V[i + 1] += sg * Math.sin(e); put(inner.V, m2.V); }
      for (const sg of [-1, 1]) { const m2 = Mesh(); torus(m2, Math.cos(1.16), 0.01, EQ, 64, 6); for (let i = 0; i < m2.V.length; i += 6) m2.V[i + 1] += sg * Math.sin(1.16); put(inner.V, m2.V); }
      beam(inner, [0, -1.32, 0], [0, 1.32, 0], 0.016); ball(inner, 0.19, [0, 0, 0], 22); for (const y of [-1.32, 1.32]) ball(inner, 0.04, [0, y, 0]);
      put(m.V, map(inner.V, rot('z', 0.5)));
      torus(m, 1.12, 0.03, EQ); ticks(m, 0, EQ, 1.15, 0.006); torus(m, 1.17, 0.026, [Yv, Z, X]);
      beam(m, [0, -1.19, 0], [0, -1.62, 0], 0.045); ball(m, 0.07, [0, -1.42, 0]); { const f = Mesh(); torus(f, 0.36, 0.035, EQ, 64, 8); for (let i = 0; i < f.V.length; i += 6) f.V[i + 1] -= 1.62; put(m.V, f.V); }
      for (let k = 0; k < 3; k++) { const a = k / 3 * 2 * Math.PI; beam(m, [0, -1.62, 0], [0.36 * Math.cos(a), -1.62, 0.36 * Math.sin(a)], 0.02); }
      return map(m.V, (p) => p, 1 / 1.45).map((x, i) => (i % 6 === 1 ? x + 0.18 : x)); };
    // Leonardo's icosahedron for Pacioli (De divina proportione, 1509): the solid as struts, empty
    const icosa = () => { const m = Mesh(), g = (1 + Math.sqrt(5)) / 2, k = 0.92 / Math.hypot(1, g); const P = []; for (const a of [-1, 1]) for (const b of [-g, g]) P.push([0, a, b], [a, b, 0], [b, 0, a]);
      for (const [i, j] of edgesAt(P, 2)) beam(m, v3.mul(P[i], k), v3.mul(P[j], k), 0.04); for (const p of P) ball(m, 0.07, v3.mul(p, k)); return m.V; };
    // Kepler's nesting (Mysterium cosmographicum, 1596): a sphere, the cube in it, a sphere, the tetrahedron, a sphere
    const kepler = () => { const m = Mesh(), s = 0.95 / Math.sqrt(3); const C = []; for (const x of [-s, s]) for (const y of [-s, s]) for (const z of [-s, s]) C.push([x, y, z]);
      for (const [i, j] of edgesAt(C, 2 * s)) beam(m, C[i], C[j], 0.026); const T = C.filter((p) => p[0] * p[1] * p[2] > 0); for (const [i, j] of edgesAt(T, 2 * s * Math.SQRT2)) beam(m, T[i], T[j], 0.02);
      for (const p of C) ball(m, 0.05, p); const F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]]];
      for (const f of F) { torus(m, 0.95, 0.011, f); torus(m, s, 0.009, f, 96, 6); torus(m, s / 3, 0.008, f, 64, 6); } ball(m, 0.07); return m.V; };
    return [melencolia(), armillary(), icosa(), kepler()];
  };

  let prog = null, U = {};
  const setup = () => {
    if (!gl) return false;
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    penProg = gl.createProgram();
    gl.attachShader(penProg, sh(gl.VERTEX_SHADER, `#version 300 es
      uniform vec4 box; uniform vec2 res; uniform float shift; out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 0.5; vec2 s = (box.xy + vec2(shift, 0.0) + uv * box.zw) * res.y / res * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, 0.0, 1.0); }`));
    // The stone is painted by the ground itself (ground.js, STONE: the same folds at the same moment); over it, here at
    // the screen's own pixels, the pen's lines, then a raster: square dots on an ordered 8 x 8 screen, in the heat's
    // colours, dense in its lights, and going on past it, thinner, into the glow around.
    const G = window.Ground; if (G) gl.attachShader(penProg, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; precision highp int; in vec2 uv; uniform sampler2D tex; uniform float go, lev, fill, t, px, turned, shift; uniform vec4 box; uniform vec2 res; uniform vec3 hand, core; uniform int k; out vec4 o; ${G.HEAT} ${G.STONE}
      float bayer(ivec2 p) { int v = 0; for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v |= ((x ^ y) * 2 + y) << (2 * (2 - i)); } return (float(v) + 0.5) / 64.0; }
      void main() {
        vec2 f = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), s = f / px; ivec2 cell = ivec2(floor(s)); float by = bayer(cell & 7); vec2 in_ = floor(fract(s) * px + 0.01); float sq = max(in_.x, in_.y);   // (whole pixels: a dot and its gap)
        vec2 Pf = f / res.y - vec2(shift, 0.0), P = (vec2(cell) + 0.5) * px / res.y - vec2(shift, 0.0); vec2 cu = melt(P, box, core, t, lean(t)); float away = loose(cu, box, core);
        float T = marble(tex, turned, cu, away, 0.6), broad = marble(tex, turned, cu, away, 4.6), h = heat(k, P / vec2(aspect, 1.0), warpAt(P, t) * 0.30);
        // (its tones come up behind the pen: sparse dots, then closer, along a wide uneven front)
        float when = part(tex, turned, 1, cu, 5.0) * 0.75 + 0.25 * fbm(cu * 3.5), laid = smoothstep(0.0, 0.42, fill * 1.42 - when);
        vec2 hd = P - hand.xy; float near = exp(-dot(hd, hd) * 22.0) * hand.z; vec2 L = vec2(cos(t * 0.37), 0.6 * sin(t * 0.37) - 0.35) - 1.2 * hand.z * hd / (length(hd) + 0.1); vec2 e = vec2(0.012, 0.0);
        vec2 gr = vec2(part(tex, turned, 2, cu + e, 2.5) - part(tex, turned, 2, cu - e, 2.5), part(tex, turned, 2, cu + e.yx, 2.5) - part(tex, turned, 2, cu - e.yx, 2.5));   // (a light that goes round it, drawn by the pointer)
        float v = T * (0.96 + 0.07 * sin(cu.y * 9.0 + cu.x * 3.0 - t * 0.8) + 0.8 * clamp(dot(gr, -L), -0.5, 0.6)) + 0.25 * near * T * sin(length(hd) * 46.0 - t * 5.0);
        float stone = pow(clamp((v - 0.10) / 0.95, 0.0, 1.0), 1.15) * mix(1.0, 0.72, away);
        float haze = smoothstep(0.0, 0.30, broad) * 0.5 + 0.5 * exp(-dot(cu - core.xy, cu - core.xy) * 3.2); float glow = h * 0.62 * haze * smoothstep(0.25, 0.75, fbm(P * 2.6 + 3.0)) * (1.0 - smoothstep(0.05, 0.4, T)) * smoothstep(0.56, 0.70, gl_FragCoord.x / res.x); // (the same dots in the glow)
        float a = step(sq, px - (max(stone, glow) > 0.16 ? 1.9 : 2.9)) * step(by, max(stone, glow) * laid) * step(0.001, laid);
        vec3 c = mix(ramp(k, 0.26 + 0.58 * v), vec3(0.96, 0.88, 0.80), 0.30 * smoothstep(0.55, 1.0, v)); c = mix(ramp(k, min(h + 0.16, 0.95)), c, smoothstep(0.02, 0.16, stone)); a *= mix(0.50, 0.94, smoothstep(0.05, 0.5, stone));
        vec2 u = melt(Pf, box, core, t, lean(t)); float ink = part(tex, turned, 0, u, 0.0) * keep(u), tm = part(tex, turned, 1, u, 0.0), on = smoothstep(tm - 0.02, tm + 0.05, go), wet = on * (1.0 - smoothstep(tm + 0.03, tm + 0.22, go)); float line = smoothstep(0.10, 0.8, ink) * mix(0.75 * on * (1.0 - smoothstep(0.0, 0.8, laid)), 1.0, wet);
        c = mix(c, mix(vec3(0.93, 0.84, 0.77), ramp(k, 0.74), wet), line); a = max(a, line); float gap = 0.34 * smoothstep(0.03, 0.25, T) * laid * (1.0 - away) * smoothstep(0.12, 0.40, broad); o = vec4(mix(ramp(k, 0.10) * gap, c, a), a + gap * (1.0 - a)) * lev;   // (between the dots, the paint held back)
      }`));
    gl.linkProgram(penProg); for (const k of ['box', 'res', 'go', 'lev', 'fill', 't', 'px', 'hand', 'k', 'turned', 'core', 'shift', 'aspect', 'c', 'pal']) PU[k] = gl.getUniformLocation(penProg, k);
    prog = gl.createProgram();
    // (ol > 0: the hull, pushed out along the normals and drawn first under the object: its contour, a pale line)
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
      in vec3 p; in vec3 n; uniform mat3 rot; uniform vec3 at; uniform vec2 res; uniform float ol; out vec3 vn; out float vz;
      void main() { vec3 q = rot * (p + n * ol); vn = rot * n; vz = q.z; float f = 1.0 / (1.0 - q.z * 0.2);
        vec2 s = at.xy + vec2(q.x, -q.y) * at.z * f; gl_Position = vec4(s / res * 2.0 - 1.0, -q.z * 0.4, 1.0); gl_Position.y *= -1.0; }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; in vec3 vn; in float vz; uniform vec3 ramp[5]; uniform float lev; uniform float ol; out vec4 o;
      vec3 heat(float t) { t = clamp(t, 0.0, 1.0) * 4.0; return t < 1.0 ? mix(ramp[0], ramp[1], t) : t < 2.0 ? mix(ramp[1], ramp[2], t - 1.0) : t < 3.0 ? mix(ramp[2], ramp[3], t - 2.0) : mix(ramp[3], ramp[4], t - 3.0); }
      void main() {
        if (ol > 0.0) { o = vec4(vec3(0.9, 0.84, 0.78) * 0.5 * lev, 0.5 * lev); return; }
        vec3 n = normalize(vn); if (!gl_FrontFacing) n = -n; vec3 V = vec3(0.0, 0.0, 1.0);
        vec3 L1 = normalize(vec3(-0.5, 0.65, 0.6)), L2 = normalize(vec3(0.7, -0.3, 0.35));
        float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0); float sp = pow(max(dot(n, normalize(L1 + V)), 0.0), 48.0);
        float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0); float fog = clamp(0.55 + 0.45 * vz, 0.0, 1.0);
        float t = (0.08 + 0.58 * d1 + 0.18 * d2 + 0.32 * rim) * fog;
        vec3 c = heat(t * lev) + vec3(1.0, 0.95, 0.88) * sp * 0.55 * lev;
        o = vec4(c, 1.0); }`));
    gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n'); gl.linkProgram(prog);
    for (const k of ['rot', 'at', 'res', 'ramp', 'lev', 'ol']) U[k] = gl.getUniformLocation(prog, k);
    objs = build().map((V) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); return { vao, n: V.length / 6 }; });
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); return true;
  };

  /* ---- the figures: two marbles of the Metropolitan Museum, four views, looking to the text or past it, whole: where a
     photograph stops, the marble goes off into the dark. Each file holds the pen's lines, the moment it gets to each place
     and the marble's tones (tools/assets/figures.py). tall: at most, in heights of the screen; from, to: the part of its
     width that shows, fitted between the text and the edge; foot: how far below the screen, in its own height;
     core: its face, which holds. box: where it is, in heights of the screen; laid: how far its tones have come (ground.js reads them) ---- */
  const HEART = [0.79, 0.42]; const PEN_S = 4.5; let penProg = null, PU = {}, asked = false;
  const PENS = [['perseus', 1.22, 0.08, 0.86, 0.20, 0, [0.35, 0.22, 0.17]], ['ugolino', 1.06, 0.05, 0.92, 0.07, 1, [0.43, 0.22, 0.24]], ['son', 1.12, 0.14, 0.93, 0.06, 1, [0.58, 0.29, 0.25]], ['medusa', 0.88, 0.04, 0.96, -0.08, 1, [0.37, 0.45, 0.30]]]
    .map(([n, tall, from, to, foot, turned, core]) => ({ src: `home/img/fig-${n}.webp`, tall, from, to, foot, turned, core, box: [0, 0, 1, 1], laid: 0, tex: null, w: 0, h: 0, t: -1 }));
  let hand = [0, 0, 0], over = 0; addEventListener('pointermove', (ev) => { if (ev.pointerType === 'touch') return; hand[0] = ev.clientX / innerHeight; hand[1] = ev.clientY / innerHeight; over = 1; }, { passive: true });
  const fetchPens = () => {
    if (asked || !ready || !window.Ground) return; asked = true;
    for (const d of PENS) { const im = new Image(); im.src = d.src; im.decode().then(() => {
      d.w = im.naturalWidth; d.h = im.naturalHeight / 3; d.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.generateMipmap(gl.TEXTURE_2D); if (reduce) wake(); }).catch(() => {}); }
  };
  const drawPens = (now) => {
    const G = window.Ground; if (!G) return; hand[2] += (over - hand[2]) * 0.06; over *= 0.985; gl.useProgram(penProg); gl.disable(gl.DEPTH_TEST); gl.uniform2f(PU.res, cv.width, cv.height); gl.bindVertexArray(null);
    gl.uniform1f(PU.aspect, innerWidth / vh); gl.uniform2f(PU.c, ...HEART); gl.uniform3fv(PU.pal, G.PAL); gl.uniform1f(PU.t, G.clock(now)); gl.uniform1f(PU.px, Math.max(3, Math.round(3.5 * dpr))); gl.uniform3f(PU.hand, ...hand);
    PENS.forEach((d, i) => {
      const off = i - q; const a = Math.abs(off); if (a > 0.9) { d.t = -1; d.laid = 0; } if (!d.tex || a > 0.9 || e < 0.3) return; if (d.t < 0) { if (a > 0.55) return; d.t = now; }
      const room = innerWidth * 0.40, w = Math.min(vh * d.tall * d.w / d.h, room / (d.to - d.from)), h = w * d.h / d.w; const x = innerWidth - w * d.to - (room - w * (d.to - d.from)) * 0.4, y = vh - h * (1 - d.foot); const at = (now - d.t) / 1000;
      d.box = [x / vh, y / vh, w / vh, h / vh]; d.laid = reduce ? 1.1 : clamp((at - 0.7) / 5.3) * 1.05; const g = reduce ? 1.1 : clamp(at / PEN_S); gl.uniform4f(PU.box, ...d.box); gl.uniform1f(PU.shift, off * 0.16 * innerWidth / vh); gl.uniform1f(PU.go, (g * 0.55 + smooth(g) * 0.45) * 1.24 - 0.02); gl.uniform1i(PU.k, i); gl.uniform1f(PU.turned, d.turned); gl.uniform3f(PU.core, ...d.core);
      gl.uniform1f(PU.lev, clamp(1 - a * 1.9) * clamp(e * 1.4 - 0.4)); gl.uniform1f(PU.fill, d.laid); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.enable(gl.DEPTH_TEST);
  };
  let dpr = 1;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(stage.clientWidth * dpr), h = Math.round(stage.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
  const mat = (ay, ax, az) => { const [cy, sy, cx, sx, cz, sz] = [Math.cos(ay), Math.sin(ay), Math.cos(ax), Math.sin(ax), Math.cos(az), Math.sin(az)];
    const Ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Rx = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Rz = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
    const m3 = (a, b) => { const r = []; for (let c = 0; c < 3; c++) for (let rr = 0; rr < 3; rr++) r[c * 3 + rr] = a[rr] * b[c * 3] + a[3 + rr] * b[c * 3 + 1] + a[6 + rr] * b[c * 3 + 2]; return r; };
    return m3(Rz, m3(Rx, Ry)); };
  let ready = false, loop = 0, t0 = performance.now();
  const frame = (now) => {
    loop = 0; if (!ready || !on || e <= 0 || document.hidden) return;
    const t = reduce ? 0 : (now - t0) / 1000; gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(prog);
    gl.uniform2f(U.res, cv.width, cv.height);
    objs.forEach((o, i) => { const c = icon(i); 
      gl.uniformMatrix3fv(U.rot, false, mat(t * 0.32 + i * 1.7 + c.d * 1.4, 0.38 + 0.1 * Math.sin(t * 0.4 + i), 0.08 * Math.sin(t * 0.3 + i)));
      const sc = c.s * 0.92 * dpr; gl.uniform3f(U.at, c.x * dpr, c.y * dpr, sc); gl.uniform3fv(U.ramp, RAMPS[i]); gl.uniform1f(U.lev, (0.5 + 0.5 * (1 - Math.min(c.a, 1))) * e); gl.bindVertexArray(o.vao);
      gl.depthMask(false); gl.uniform1f(U.ol, 1.1 * dpr / sc); gl.drawArrays(gl.TRIANGLES, 0, o.n); gl.depthMask(true); gl.uniform1f(U.ol, 0); gl.drawArrays(gl.TRIANGLES, 0, o.n); });
    drawPens(now);
    if (!reduce) loop = requestAnimationFrame(frame);
  };
  const wake = () => { if (!loop && ready && on && e > 0) loop = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', wake);
  try { ready = setup(); } catch (err) { console.warn('xmb: no objects', err); ready = false; }

  window.Xmb = { go, figures: PENS, get q() { return q; }, get open() { return op; }, get fade() { return op > 0 ? (on ? clamp(1 - (scrollY - top - N * vh) / vh) : 0) : 1; }, get gone() { return on && scrollY > top + (N + 1) * vh; }, get at() { return HEART; } };
  measure(); wide.addEventListener('change', measure); addEventListener('load', measure);
  const id = location.hash.slice(1); if (IDS.includes(id)) addEventListener('load', () => setTimeout(() => go(id, 'instant'), 50));
})();
