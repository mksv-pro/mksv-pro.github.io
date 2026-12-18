/* The ghost station (metro/): one picture, rendered at build time (tools/assets/metro_bake.py), and on it
   the few things that live, each a small canvas laid onto its surface in perspective (the corners come
   with the picture, station.json): the Minitel's screen (the service itself, service.js), the
   racks' fronts, two poster screens. Each, and the plate and the two signs, opens something. Nothing here asks the graphics card for more than
   compositing; the canvases draw only while the picture is on screen, about nine times a second. */
const root = document.documentElement;
const D = JSON.parse(document.getElementById('digest').textContent);
const stage = document.querySelector('.stage'), layer = stage.querySelector('.live'), card = document.querySelector('.card');
const masks = JSON.parse(stage.dataset.masks); // (where each live surface is seen, baked with the picture)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const view = await (await fetch(stage.dataset.view)).json();
const { connect } = await import(`./service.js?v=${root.dataset.service || ''}`); // (versioned: the service worker serves cache first)

// ---- a rectangle onto four corners: the projective map as a CSS matrix3d (a square's basis, twice) --------
const adj = (m) => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6],
  m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
const mm = (a, b) => { const c = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.push(a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]); return c; };
const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
function basis(p) { const m = [p[0][0], p[1][0], p[2][0], p[0][1], p[1][1], p[2][1], 1, 1, 1]; const v = mv(adj(m), [p[3][0], p[3][1], 1]); return mm(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]); }
function matrix(w, h, quad) {
  const t = mm(basis(quad), adj(basis([[0, 0], [w, 0], [w, h], [0, h]])));
  const k = t.map((x) => x / t[8]);
  return `matrix3d(${[k[0], k[3], 0, k[6], k[1], k[4], 0, k[7], 0, 0, 1, 0, k[2], k[5], 0, k[8]].map((x) => +x.toFixed(9)).join(',')})`;
}

// ---- what each surface opens --------------------------------------------------------------------------------
const links = D.contact.map((c) => `<a href="${esc(c.href)}">${esc(c.text)}</a>`).join('');
const emu = D.work.find((w) => w.demo) || D.work[0];
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const CARDS = {
  rack: { kind: 'Racks 1–4', h: 'Computing, close to the metal', body: `<p>Where the interests meet the hardware: algorithm–hardware co-design, high-performance computing, machine learning for physics.</p><ul>${D.interests.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` },
  screenNear: { kind: 'Advertisement', h: cap(emu.title), body: `<p>${esc(emu.text)}</p><p class="links"><a href="../emulator/">Try the emulator &rarr;</a>${emu.links.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}</p>` },
  screenMid: { kind: 'Now showing', h: 'Learning, and its machine', body: '<p>In turn: a network learning (its loss coming down, epoch after epoch), and a roofline (kernels placed by arithmetic intensity under the machine’s two ceilings, memory bandwidth and peak compute: where an algorithm meets its hardware).</p>' },
  plate: { kind: 'Station', get h() { return `${cap(NAMES[named].toLowerCase())}: ${D.name}`; }, body: `<p>${esc(D.role)}, ${esc(D.place)}.</p><p class="links"><a href="../about/">The essentials on one page &rarr;</a></p>${document.getElementById('also').innerHTML}` },
  exit: { kind: 'Sortie', h: 'Exit 1: write, read, follow', body: `<p class="links">${links}</p>` },
  direction: { kind: 'Direction', h: D.seeking ? cap(D.seeking.what) : 'PhD', body: D.seeking
    ? `<p>${esc(D.seeking.posts.map((q) => `${q.kind}, from ${q.from}`).join(' · '))}, in ${esc(D.seeking.domain)}.</p><p class="links"><a href="${esc(D.contact[0].href)}">Write to me &rarr;</a></p>` : '' },
};
const LABEL = { minitel: 'The Minitel: 3615 MKSV', rack: 'The racks', screenNear: 'Screen: the emulator', screenMid: 'Screen: learning, and a roofline',
  plate: 'The station: about', exit: 'Exit: contact', direction: 'Direction: what is sought' };
const KEYS = { exit: 'contact', direction: 'seeking interests', rack: 'interests', screenNear: emu.key, plate: 'edu' };
function open(name) {
  layer.querySelectorAll('.spot').forEach((b) => b.classList.toggle('on', b.dataset.name === name));
  if (name === 'minitel') { approach(); return; }
  const c = CARDS[name];
  card.innerHTML = `<button type="button" class="x" aria-label="Close">&times;</button><p class="kind">${esc(c.kind)}</p><h2>${esc(c.h)}</h2>${c.body}`;
  card.hidden = false;
  card.querySelector('.x').addEventListener('click', () => { card.hidden = true; layer.querySelectorAll('.spot').forEach((b) => b.classList.remove('on')); });
  root.dataset.spotNow = KEYS[name] || '';
}

// ---- the surfaces: a button each, a canvas on the live ones ------------------------------------------------
const LIVE = { minitel: [320, 250], rack: [520, 400], screenNear: [640, 220], screenMid: [640, 220], plate: [512, 128] };
const spots = Object.entries(view.quads).filter(([name]) => LABEL[name]).map(([name, quad]) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = `spot ${name}`; b.dataset.name = name; b.setAttribute('aria-label', LABEL[name] || name);
  const [w, h] = LIVE[name] || [200, 60];
  b.style.width = `${w}px`; b.style.height = `${h}px`;
  let cv = null;
  if (LIVE[name]) { cv = document.createElement('canvas'); cv.width = w; cv.height = h; b.appendChild(cv); }
  b.addEventListener('click', () => open(name));
  if (masks[name]) { // (cut to where it is seen: what stands in front of it stays in front)
    const cut = document.createElement('div'); cut.className = 'cut';
    cut.style.maskImage = cut.style.webkitMaskImage = `url("${masks[name]}")`;
    cut.appendChild(b); layer.appendChild(cut);
  } else layer.appendChild(b);
  return { name, quad, b, w, h, g: cv && cv.getContext('2d') };
});
function place() {
  const W = stage.clientWidth, H = stage.clientHeight;
  spots.forEach((s) => { s.b.style.transform = matrix(s.w, s.h, s.quad.map(([x, y]) => [x * W, y * H])); });
}
new ResizeObserver(place).observe(stage);

// ---- what the live surfaces show ----------------------------------------------------------------------------
const GREEN = '#7ee0a0', AMBER = '#ffb02e';
const seeds = Array.from({ length: 4 * 18 * 6 }, () => Math.random());
function rack(g, w, h, t) { // (four racks of 1U servers and their activity lights; one uplink amber now and then: a rat at the cable)
  g.clearRect(0, 0, w, h);
  const cw = w / 4, uh = (h - 28) / 18;
  for (let r = 0; r < 4; r++) for (let u = 0; u < 18; u++) {
    const y = 14 + u * uh, x0 = r * cw + 14;
    g.fillStyle = 'rgba(40,48,60,.55)'; g.fillRect(x0, y, cw - 28, uh - 4);
    for (let k = 0; k < 6; k++) {
      const i = (r * 18 + u) * 6 + k, s = seeds[i], on = Math.sin(t * (3 + s * 9) + s * 40) > 0.2 - s * 0.5;
      g.fillStyle = i === 77 && Math.sin(t * 0.7) > 0.6 ? AMBER : on ? (k < 4 ? GREEN : '#5aa0ff') : 'rgba(30,60,40,.5)';
      g.fillRect(x0 + 8 + k * 9, y + 6, 4, 4);
    }
  }
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(cw + 16, 2, cw * 2 - 32, 11);
  g.fillStyle = GREEN; g.font = '9px ui-monospace, monospace'; g.fillText(`job 40961  ${(76 + 20 * ((t * 0.02) % 1)).toFixed(1)}%  512 GPUs`, cw + 22, 11);
}
function ad(g, w, h, t) { // (the emulator's advertisement: the cross section it emulates, wobbling as its parameters do)
  g.fillStyle = '#f2ece0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0b2d6b'; g.fillRect(0, 0, w, 8);
  g.fillStyle = '#1b1814'; g.font = '700 34px "Helvetica Neue", Arial, sans-serif'; g.fillText('Nuclear scattering, emulated', 24, 52);
  g.font = '400 18px "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#4a4239'; g.fillText('Hundreds of times faster than its solver.', 24, 80);
  g.fillStyle = '#c9302c'; g.font = '700 18px "Helvetica Neue", Arial, sans-serif'; g.fillText('Try it, live, on this site  →', 24, 196);
  g.strokeStyle = '#0b2d6b'; g.lineWidth = 2.5; g.beginPath();
  for (let x = 0; x <= 230; x += 3) {
    const a = (x / 230) * 3.1, y = 150 - 38 * Math.exp(-a * 0.5) * (Math.abs(Math.cos(a * (3.2 + 0.25 * Math.sin(t * 0.8)))) + 0.15);
    if (x) g.lineTo(380 + x, y); else g.moveTo(380 + x, y);
  }
  g.stroke();
}
let loss = [];
function learning(g, w, h, t) { // (a loss curve, drawn as it comes, then again)
  const n = Math.floor((t * 6) % 220);
  if (n < loss.length - 1) loss = [];
  while (loss.length <= n) { const e = loss.length; loss.push(2.4 * Math.exp(-e / 45) + 0.18 + 0.12 * Math.exp(-e / 120) * (Math.random() - 0.5) + 0.03 * Math.random()); }
  g.fillStyle = '#05080d'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,150,200,.25)'; g.lineWidth = 1;
  for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(40, 30 + k * 36); g.lineTo(w - 20, 30 + k * 36); g.stroke(); }
  g.fillStyle = '#9fb3d1'; g.font = '16px ui-monospace, monospace'; g.fillText(`training · epoch ${n}  loss ${loss[n].toFixed(3)}`, 40, 22);
  g.strokeStyle = '#5ad1ff'; g.lineWidth = 2; g.beginPath();
  loss.forEach((v, e) => { const x = 40 + (e / 220) * (w - 60), y = 200 - (v / 2.8) * 160; if (e) g.lineTo(x, y); else g.moveTo(x, y); });
  g.stroke();
}
function roofline(g, w, h, t) { // (log-log: bandwidth's slope, compute's ceiling, kernels climbing toward them)
  g.fillStyle = '#05080d'; g.fillRect(0, 0, w, h);
  const X = (ai) => 50 + (Math.log10(ai / 0.1) / 4) * (w - 80), Y = (f) => h - 26 - (Math.log10(f) / 4.5) * (h - 50);
  g.strokeStyle = AMBER; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(0.1), Y(200)); g.lineTo(X(10), Y(20000)); g.lineTo(X(1000), Y(20000)); g.stroke();
  g.fillStyle = '#9fb3d1'; g.font = '15px ui-monospace, monospace'; g.fillText('roofline · FLOP/s against FLOP/byte', 50, 20);
  [[0.25, 0.3], [1.2, 0.55], [4, 0.4], [30, 0.7], [200, 0.85]].forEach(([ai, eff], k) => {
    const f = Math.min(ai * 2000, 20000) * eff * (0.75 + 0.25 * Math.sin(t * 0.6 + k));
    g.fillStyle = '#5ad1ff'; g.beginPath(); g.arc(X(ai), Y(f), 5, 0, 7); g.fill();
  });
}
/* the plate in view: its name, one of the network's own, bent (the station's other plates have theirs baked
   in: tools/assets/metro_bake.html); another every twelve seconds, and on each visit */
const NAMES = ['BIT-HAKEIM', 'HÔTEL DE HILBERT', 'SERVEURS-BABYLONE', 'BOLTZARIS', 'CLUSTER – LA SORBONNE', 'PORTE LOGIQUE',
  'CHÂTEAU D’OCTETS', 'QUBIT-SÉBASTOPOL', 'MONTE-CARLO – BIENVENÜE', 'CHARLES DE GAUSS – ÉTOILE', 'SAINT-PAULI',
  'TENSEUR-DAUBENTON', 'GARE DE LYAPUNOV', 'MARKOV-CAULAINCOURT', 'MARCADET-POISSON', 'JOULES JOFFRIN', 'ABSCISSES',
  'PÈRE-LA-CHAÎNE', 'SAINT-MANDELBROT', 'CHAUSSÉE D’ANTIFERRO', 'CHAMP MOYEN – CLEMENCEAU', 'RUE DU BACKPROP',
  'ASSEMBLEUR NATIONAL', 'CONVOLUTION', 'ARTS ET MATRICES', 'GRANDS BOOLÉENS', 'CARDINAL LEMME', 'GARE DE L’ESTIMATEUR',
  'SAINT-GERMAIN-DES-PRIORS', 'PORTE MAILLAGE', 'BELL-VILLE', 'π-GALLE', 'TROTTER-CADÉRO', 'BIBLIOTHÈQUE STANDARD',
  'EXCELMANS', 'SIMPLEXE', 'LA BIFURCATION', 'ODE-ON', 'OPÉRATEUR', 'VARIANCE', 'PLACE DE CLICHÉS'];
let named = Math.floor(Math.random() * NAMES.length), namedAt = 0, set = '';
function plate(g, w, h, t) {
  if (!namedAt) namedAt = t;
  if (t - namedAt > 12 && card.hidden) { named = (named + 1 + Math.floor(Math.random() * (NAMES.length - 1))) % NAMES.length; namedAt = t; }
  const name = NAMES[named], a = Math.min(1, (t - namedAt) / 0.6); // (a new name comes up out of the enamel)
  if (a === 1 && set === name) return;
  set = a === 1 ? name : '';
  g.clearRect(0, 0, w, h);
  g.globalAlpha = reduce ? 1 : a; g.fillStyle = '#e6ecf6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 66;
  do { g.font = `700 ${size}px "Arial Narrow", "Liberation Sans Narrow", "Roboto Condensed", Arial, sans-serif`; size -= 2; } while (g.measureText(name).width > 460 && size > 10);
  g.fillText(name, w / 2, 68);
  g.globalAlpha = 1;
}
const DRAW = { plate, rack, screenNear: ad, screenMid: (g, w, h, t) => ((t % 60) < 36.6 ? learning : roofline)(g, w, h, t) }; // (the loss for one run, then the roofline)
let onScreen = true;
new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; }).observe(stage);
function tick(now) {
  requestAnimationFrame(tick);
  if (!onScreen || document.hidden) return;
  spots.forEach((s) => { if (s.g && DRAW[s.name]) DRAW[s.name](s.g, s.w, s.h, reduce ? 3 : now / 1000); });
}
requestAnimationFrame(tick);

// ---- the Minitel: the service itself runs on its screen; clicked, the view steps up to it and the keys
// (the keyboard's, or the row under the picture) are its own; Escape, or the last button, steps back --------
const tube = spots.find((s) => s.name === 'minitel');
const service = connect({
  canvas: tube.b.querySelector('canvas'), digest: D, mirror: document.querySelector('.mirror'),
  onSpot: (keys) => { if (active) root.dataset.spotNow = keys; },
});
const keys = document.querySelector('.keys');
let active = false;
function approach() {
  if (active) return;
  active = true; card.hidden = true;
  const q = view.quads.minitel, W = stage.clientWidth, H = stage.clientHeight;
  const cx = ((q[0][0] + q[2][0]) / 2) * W, cy = ((q[0][1] + q[2][1]) / 2) * H, s = Math.min(7, 0.42 / (q[1][0] - q[0][0]));
  stage.style.transform = `translate(${W / 2 - s * cx}px, ${H / 2 - s * cy}px) scale(${s})`; // (its screen to the middle of the view)
  stage.classList.add('near'); keys.hidden = false;
}
function stepBack() { active = false; stage.style.transform = ''; stage.classList.remove('near'); keys.hidden = true; }
const MAP = { Enter: 'ENVOI', Home: 'SOMMAIRE', PageDown: 'SUITE', ArrowRight: 'SUITE', ArrowDown: 'SUITE', PageUp: 'RETOUR', ArrowLeft: 'RETOUR',
  ArrowUp: 'RETOUR', Backspace: 'CORRECTION', Delete: 'ANNULATION' };
addEventListener('keydown', (e) => {
  if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { e.preventDefault(); stepBack(); return; }
  const k = MAP[e.key] || (/^\d$/.test(e.key) ? e.key : null);
  if (k) { e.preventDefault(); service.key(k); }
});
keys.addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  if (b.dataset.k === 'LEAVE') stepBack(); else service.key(b.dataset.k);
});
addEventListener('keydown', (e) => { if (!active && e.key === 'Escape') card.hidden = true; });

// arriving from another version: the surface that holds that entry, opened
const want = ((window.Elsewhere && window.Elsewhere.take()) || '').split(' ').filter(Boolean);
const hit = Object.keys(KEYS).find((n) => want.some((w) => KEYS[n].split(' ').includes(w)));
if (hit) open(hit); // (else the picture alone)
