// The planet (planet/): a small world in WebGL. The cities of a life lie along its equator, between a main
// street and a river that rings the whole planet; each city keeps its own hour (the shader lights every
// longitude with its own sun) and its real weather. The camera is a tiny-planet shot: close, wide, the
// horizon bending away. Geometry is generated once, merged per longitude sector, toon-shaded and inked
// with an inverted hull whose width boils three times a second.
// Local frames: at (θ, φ) on the sphere, U is up, E along the equator (θ growing), N toward the north pole.
// A lot's frame has x along the street, y up, z toward the street (its front at z = 0).
import * as THREE from './vendor/three.module.min.js';

THREE.ColorManagement.enabled = false;   // colours are used as written: the shading is done in sRGB, like gouache
const q = new URLSearchParams(location.search);
const cv = document.querySelector('canvas.world'), card = document.querySelector('.card'), wxEl = document.querySelector('.wx');
const skyEl = document.querySelector('.sky'), sky2El = document.querySelector('.sky2'), seamEl = document.querySelector('.seam');
const fadeEl = document.querySelector('.fade'), links = [...document.querySelectorAll('nav.places a')];
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, RP = 60;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = x => ((x + Math.PI) % TAU + TAU) % TAU - Math.PI;
const inBand = (x, a, b, e) => smooth(a - e, a + e, x) * (1 - smooth(b - e, b + e, x));
const ih = (a, b, c) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pick = (s, arr) => arr[Math.floor(ih(s, 77, 3) * arr.length)];

// futurist colours, and the blues kept blue
const P = {
  ink: '#22182c', paper: '#fbf3e4', white: '#f4ece0', cream: '#efd9ae', stone: '#e3bd86', granite: '#b3a7ae', grey: '#968cab',
  ochre: '#f2913a', orange: '#f06a32', red: '#df4630', terra: '#d4582e', rose: '#e45a8e', magenta: '#c23a7c', pink: '#f08fb0',
  gold: '#f8c630', lemon: '#f5dd5a', lime: '#a8cc48', green: '#2f9a5e', deep: '#1f6e4c', teal: '#1e8c96', mint: '#6fd0b0',
  blue: '#2450c8', cobalt: '#1c63d6', azul: '#2e6fd8', sky: '#58a0ea', navy: '#1a2c78', zinc: '#6a80b4', slate: '#3e4a7a',
  violet: '#6a3f9a', lilac: '#b896dc', brick: '#b5482e', bronze: '#a0683a', glass: '#2c3a7e', sand: '#f0c47c', grass: '#79b84c',
  skin: '#f0b48a', olive: '#8a9a30',
};
const RGB = {};
const rgb = h => RGB[h] || (RGB[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const mixH = (a, b, t) => { const x = rgb(a), y = rgb(b); return [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]; };

// ---- the cities: each its own clock, sun and weather -------------------------------------------------

// span: equator angles (rad); geo: lat, lon (deg); tz: IANA zone; t: mean temperatures by month
const CITIES = [
  { id: 'ancora', name: 'Vila Praia de Âncora', span: [-1.5, -.95], geo: [41.81, -8.86], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'viana', name: 'Viana do Castelo', span: [-.95, -.45], geo: [41.69, -8.83], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'porto', name: 'Porto', span: [-.45, .35], geo: [41.15, -8.61], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'ozoir', name: 'Ozoir-la-Ferrière', span: [.68, 1.35], geo: [48.76, 2.67], tz: 'Europe/Paris', t: 'fr' },
  { id: 'paris', name: 'Paris', span: [1.35, 3.6], geo: [48.86, 2.35], tz: 'Europe/Paris', t: 'fr' },
  { id: 'shanghai', name: 'Shanghai', span: [4.15, 4.783], geo: [31.23, 121.47], tz: 'Asia/Shanghai', t: 'cn' },
];
const CITY = Object.fromEntries(CITIES.map(c => [c.id, c]));
const DIST = [[-1.5, -.95, 'ancora'], [-.95, -.45, 'viana'], [-.45, .35, 'porto'], [.35, .68, 'air'],
  [.68, 1.35, 'ozoir'], [1.35, 3.6, 'paris'], [3.6, 4.15, 'savanna'], [4.15, 4.783, 'shanghai']];
const norm = th => ((th + 1.5) % TAU + TAU) % TAU - 1.5;
const distOf = th => { const t = norm(th); return (DIST.find(d => t >= d[0] && t < d[1]) || DIST[0])[2]; };
const now = new Date(), doy = (now - new Date(now.getFullYear(), 0, 0)) / 864e5;
const decl = 23.44 * Math.PI / 180 * Math.sin(TAU * (doy - 81) / 365);
function tzOffset(tz) {   // hours east of UTC, today
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric',
    month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map(x => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(now / 6e4) * 6e4) / 9e5) / 4;
}
for (const c of CITIES) {   // sunrise/sunset on the local clock: declination + hour angle, no equation of time (±15 min)
  const lat = c.geo[0] * Math.PI / 180, h0 = Math.acos(clamp(-Math.tan(lat) * Math.tan(decl), -1, 1)), len = h0 * 24 / Math.PI;
  c.off = tzOffset(c.tz); const noon = 12 - c.geo[1] / 15 + c.off;
  c.SR = noon - len / 2; c.SS = noon + len / 2; c.top = Math.PI / 2 - lat + decl; c.mid = (c.span[0] + c.span[1]) / 2;
}
const hOverride = q.has('h') ? +q.get('h') : null;   // ?h= is Paris time
const hourIn = c => ((hOverride != null ? hOverride - CITY.paris.off : Date.now() / 36e5 % 24) + c.off + 48) % 24;
const HOME = CITY.ozoir, isDawn = h => h > HOME.SR - 1 && h < HOME.SR + 1;
function sunOf(c) {   // [elevation, azimuth from east toward south, night 0..1, warmth 0..1]
  const h = hourIn(c), day = (h - c.SR) / (c.SS - c.SR);
  let e;
  if (day > 0 && day < 1) e = c.top * Math.sin(Math.PI * day);
  else { const d = Math.min(Math.abs(h - c.SR), Math.abs(h - c.SS), Math.abs(h - c.SR + 24), Math.abs(h - c.SS - 24)); e = -Math.min(.5, d * .12); }
  return [e, Math.PI * clamp(day, 0, 1), 1 - smooth(-.13, .07, e), (1 - smooth(.04, .42, e)) * smooth(-.16, 0, e)];
}
const SKYK = c => [[c.SR - 1.6, '#0b1238', '#28306a'], [c.SR - .3, '#6c5bb0', '#f7a982'], [c.SR + 1.1, '#3c7fd8', '#cfe7f8'],
  [c.SS - 1, '#3c7fd8', '#cfe7f8'], [c.SS + .3, '#5d3d96', '#f2875a'], [c.SS + 1.6, '#0b1238', '#28306a']];
function skyOf(c) {   // [top, bottom] as rgb arrays, the weather greying them
  const h = hourIn(c), K = SKYK(c);
  let top, bot;
  if (h <= K[0][0] || h >= K[5][0]) { top = rgb(K[0][1]); bot = rgb(K[0][2]); }
  else {
    let i = 0; while (h > K[i + 1][0]) i++;
    const t = (h - K[i][0]) / (K[i + 1][0] - K[i][0]);
    top = mixH(K[i][1], K[i + 1][1], t); bot = mixH(K[i][2], K[i + 1][2], t);
  }
  const w = WX[c.id], grey = clamp(w.cloud / 100, 0, 1) * .5 + wet(w) * .25 + (w.kind === 'fog') * .4, n = sunOf(c)[2];
  const g = (x, gr) => x.map((v, i) => lerp(v, gr[i] * lerp(1, .3, n), grey));
  return [g(top, [128, 138, 166]), g(bot, [208, 212, 222])];
}

// ---- the calendar: each city's feasts, by the real date (?date=YYYY-MM-DD to see another) ---------------

const TODAY = q.has('date') ? new Date(q.get('date') + 'T12:00') : new Date();
const CNY = { 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23] };  // Chinese New Year
function between(m0, d0, m1, d1) {
  const v = (TODAY.getMonth() + 1) * 100 + TODAY.getDate(), a = m0 * 100 + d0, b = m1 * 100 + d1;
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}
const FEST = {
  joao: between(6, 18, 6, 25), agonia: between(8, 14, 8, 24), quatorze: between(7, 13, 7, 14),
  noel: between(12, 1, 1, 6), reveillon: between(12, 31, 1, 1),
  cny: (() => { const c = CNY[TODAY.getFullYear()]; if (!c) return false; const d = (TODAY - new Date(TODAY.getFullYear(), c[0] - 1, c[1])) / 864e5; return d > -2 && d < 16; })(),
};
const festOf = id => ({ porto: FEST.joao && 'São João', viana: FEST.agonia && 'Agonia', paris: (FEST.quatorze && '14 juillet') || (FEST.noel && 'Noël'),
  ozoir: FEST.noel && 'Noël', shanghai: FEST.cny && 'Chinese New Year' })[id] || (FEST.reveillon && 'Réveillon') || '';
const FIRE = { porto: FEST.joao || FEST.reveillon, viana: FEST.agonia || FEST.reveillon, paris: FEST.quatorze || FEST.reveillon,
  shanghai: FEST.cny || FEST.reveillon, ozoir: FEST.reveillon, ancora: FEST.reveillon };

// ---- weather: Open-Meteo for each city, cached 30 min; a seasonal guess when offline ----------------

const MEAN = { fr: [5, 5, 10, 13, 17, 21, 24, 23, 19, 14, 9, 6], pt: [10, 11, 13, 14, 16, 19, 20, 21, 19, 17, 13, 11],
  cn: [4, 6, 10, 16, 21, 25, 29, 29, 25, 19, 13, 7] };
const WX = Object.fromEntries(CITIES.map(c => [c.id, { temp: MEAN[c.t][now.getMonth()], kind: 'clear', wind: 10, dir: 260, cloud: 40 }]));
function kindOf(code) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return 'clear';
}
async function fetchCity([lat, lon]) {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover');
  const j = (await r.json()).current;
  return { temp: j.temperature_2m, kind: kindOf(j.weather_code), wind: j.wind_speed_10m, dir: j.wind_direction_10m, cloud: j.cloud_cover };
}
async function loadWeather() {
  try {
    const c = JSON.parse(localStorage.getItem('planet-wx3') || 'null');
    if (c && Date.now() - c.at < 18e5) Object.assign(WX, c.wx);
    else {
      const got = await Promise.all(CITIES.map(c => fetchCity(c.geo)));
      CITIES.forEach((c, i) => { WX[c.id] = got[i]; });
      localStorage.setItem('planet-wx3', JSON.stringify({ at: Date.now(), wx: WX }));
    }
  } catch { /* keep the seasonal guess */ }
  for (const k in WX) {   // ?t= ?w= ?wind= for every city; ?<city>=rain (or snow…) for one
    if (q.has('t')) WX[k].temp = +q.get('t');
    if (q.has('w')) WX[k].kind = q.get('w');
    if (q.has('wind')) WX[k].wind = +q.get('wind');
    if (q.has(k)) WX[k].kind = q.get(k);
  }
}
const wet = w => w.kind === 'rain' || w.kind === 'storm' ? 1 : 0;
const wxLabel = w => ({ clear: w.cloud > 60 ? 'cloudy' : 'clear', rain: 'rain', snow: 'snow', storm: 'storm', fog: 'fog' })[w.kind] || w.kind;
function cityWeights(th) {   // how much each city owns angle th: 1 inside its span, fading over ~.12 rad beyond
  const t = norm(th);
  const w = CITIES.map(c => {
    const d = t >= c.span[0] && t <= c.span[1] ? 0 : Math.min(Math.abs(wrapA(t - c.span[0])), Math.abs(wrapA(t - c.span[1])));
    return Math.exp(-((d / .12) ** 2));
  });
  const s = w.reduce((x, y) => x + y, 0) || 1;
  return w.map(x => x / s);
}
const cityAt = th => { const w = cityWeights(th); return CITIES[w.indexOf(Math.max(...w))]; };

// ---- the ground: heights and colours as functions of (θ, φ) ---------------------------------------------

const RIV = [-.165, -.075], RIVC = (RIV[0] + RIV[1]) / 2, WATER = -1.2;   // the river's banks (latitudes), ringing the planet; the mirror's radius, from RP
function frame(th, ph) {   // [U, E, N]
  const ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
  return [[cp * st, sp, cp * ct], [ct, 0, -st], [-sp * st, cp, -sp * ct]];
}
const gauss = (dt, dp, r) => Math.exp(-(dt * dt + dp * dp) / (r * r));
const ancoraSea = th => inBand(norm(th), -1.56, -.93, .04);
const vn1 = x => { const i = Math.floor(x), f = x - i; return lerp(ih(i, 0, 41), ih(i + 1, 0, 41), f * f * (3 - 2 * f)); };
function Hgt(th, ph) {   // off the ring, blended into the caps' ground
  const h = ringHgt(th, ph), k = CAPS ? capK(th, ph) : 0;
  return k > 0 ? lerp(h, capHgt(uvec(th, ph)), k) : h;
}
function ringHgt(th, ph) {
  const t = norm(th);
  let h = 6 * gauss(wrapA(th + .74), ph - .3, .1);   // Santa Luzia, over Viana
  h += 3 * gauss(wrapA(th - 2.0), ph - .36, .09);   // Montmartre
  h += inBand(t, -.45, .35, .06) * (3.6 * smooth(.04, .3, ph) + 2.6 * smooth(-.18, -.4, ph));   // the Ribeira's slope, and Gaia's
  h = lerp(h, -.12, inBand(ph, -.07, .05, .004));   // the street and the quay, level
  h = lerp(h, -1.8, inBand(ph, RIV[0], RIV[1], .003));   // the river, between quay walls: the mirror shows through
  return lerp(h, lerp(-.1, -.5, smooth(.05, .12, ph)), ancoraSea(th) * smooth(.04, .06, ph));   // Âncora's beach, down to the sea
}
// the ring's edges (latitudes) in each district; the streets widen them as they build
const EDGE = Object.fromEntries(DIST.map(d => [d[2], { n: .07, s: RIV[0] - .03 }]));
EDGE.ancora.n = .13; EDGE.air = { n: .26, s: -.22 }; EDGE.savanna = { n: .3, s: -.26 };
function groundCol(th, ph, h) {
  const d = distOf(th), s = ih(Math.floor(th * 40), Math.floor(ph * 40), 5);
  if (h < -.6) return rgb('#8a7f9a');   // quay walls
  if (Math.abs(ph) < .03) return rgb(d === 'savanna' ? '#d8a050' : d === 'air' ? '#8fb85a' : '#7a6e86');   // the street
  if (ph >= .03 && ph < .05) return rgb(d === 'savanna' ? '#d8a050' : '#c9b49e');   // the pavement
  if (ph <= -.03 && ph > RIV[1]) return rgb(d === 'paris' ? '#e2c890' : d === 'savanna' ? '#d8a050' : '#c4b0a4');   // the quay
  if (d === 'ancora' && ph > 0) return rgb('#f3d08e');   // the beach
  if (d === 'savanna') return mixH('#e0b050', '#c89040', s);
  if (d === 'air') return rgb(ph > .08 && ph < .14 ? '#6c6278' : '#8fbf58');
  return rgb(d === 'ozoir' ? '#8cc060' : d === 'shanghai' ? '#a89cb0' : d === 'porto' && ph < 0 ? '#c8a890' : '#d6c2a8');
}

// ---- the builder: primitives in a local frame, merged by longitude sector ------------------------------

const SECT = 32;
class Geo {
  constructor(outline) { this.n = 0; this.cap = 8192; this.P = new Float32Array(this.cap * 3); this.N = new Float32Array(this.cap * 3);
    this.C = new Uint8Array(this.cap * 3); this.G = new Uint8Array(this.cap); this.O = outline ? new Float32Array(this.cap * 3) : null; }
  grow() {
    this.cap *= 2;
    for (const k of ['P', 'N', 'C', 'O']) if (this[k]) { const a = new this[k].constructor(this.cap * 3); a.set(this[k]); this[k] = a; }
    const g = new Uint8Array(this.cap); g.set(this.G); this.G = g;
  }
  v(p, n, c, g, cen) {
    if (this.n === this.cap) this.grow();
    const i = this.n * 3;
    this.P[i] = p[0]; this.P[i + 1] = p[1]; this.P[i + 2] = p[2];
    this.N[i] = n[0]; this.N[i + 1] = n[1]; this.N[i + 2] = n[2];
    this.C[i] = c[0]; this.C[i + 1] = c[1]; this.C[i + 2] = c[2]; this.G[this.n] = g;
    if (this.O) { const dx = p[0] - cen[0], dy = p[1] - cen[1], dz = p[2] - cen[2], l = Math.hypot(dx, dy, dz) || 1; this.O[i] = dx / l; this.O[i + 1] = dy / l; this.O[i + 2] = dz / l; }
    this.n++;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, n * 3), 3, true));
    g.setAttribute('glow', new THREE.BufferAttribute(this.G.slice(0, n), 1));
    if (this.O) g.setAttribute('onor', new THREE.BufferAttribute(this.O.slice(0, n * 3), 3));
    g.computeBoundingSphere();
    return g;
  }
}
const CH = Array.from({ length: SECT }, () => ({ s: new Geo(true), f: new Geo(false) }));
let TG = CH[0], NOOUT = false, ROUND = false, HS = 1;   // HS: heights stretched, the figurine's tall skyline   // ROUND: vertex normals from CEN (spheres shade round)
let O = [0, 0, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], lo = [0, 0, 0], lc = 1, ls = 0, CEN = [0, 0, 0], ANG_ = 0;   // ANG_: the last frame's turn (trees planted in a lot follow it)
const sector = th => Math.floor(((th % TAU) + TAU) % TAU / TAU * SECT) % SECT;
function frameAt(th, ph, a = 0, r = null) {   // a: the local x axis, turned from E toward N; z = x × up
  const [U, E, N] = frame(th, ph), ca = Math.cos(a), sa = Math.sin(a), rr = r ?? RP + Hgt(th, ph);
  X = [E[0] * ca + N[0] * sa, E[1] * ca + N[1] * sa, E[2] * ca + N[2] * sa]; Y = U;
  Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  O = [U[0] * rr, U[1] * rr, U[2] * rr]; lo = [0, 0, 0]; lc = 1; ls = 0; ANG_ = a;
  TG = CH[sector(th)];
}
const at = (th, ph, side = 1, yaw = 0) => frameAt(th, ph, (side > 0 ? 0 : Math.PI) + yaw);   // a lot: its front faces the street
function local(x, y, z, r = 0) { lo = [x, y, z]; lc = Math.cos(r); ls = Math.sin(r); }
function W(x, y, z) {
  const xr = lo[0] + x * lc + z * ls, zr = lo[2] - x * ls + z * lc, yr = (lo[1] + y) * HS;
  return [O[0] + X[0] * xr + Y[0] * yr + Z[0] * zr, O[1] + X[1] * xr + Y[1] * yr + Z[1] * zr, O[2] + X[2] * xr + Y[2] * yr + Z[2] * zr];
}
function Wd(x, y, z) { const xr = x * lc + z * ls, zr = -x * ls + z * lc; y *= HS; return [X[0] * xr + Y[0] * y + Z[0] * zr, X[1] * xr + Y[1] * y + Z[1] * zr, X[2] * xr + Y[2] * y + Z[2] * zr]; }
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
function poly(pts, col, glow = 0, want = null) {   // a convex face, turned outward (away from CEN, or toward `want`)
  const q2 = [];
  for (const p of pts) if (!q2.length || !same(q2[q2.length - 1], p)) q2.push(p);
  if (q2.length > 2 && same(q2[0], q2[q2.length - 1])) q2.pop();
  const n = q2.length;
  if (n < 3) return;
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {   // Newell's normal
    const a = q2[i], b = q2[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    cx += a[0]; cy += a[1]; cz += a[2];
  }
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-9) return;
  nx /= l; ny /= l; nz /= l;
  const wv = want || [cx / n - CEN[0], cy / n - CEN[1], cz / n - CEN[2]];
  if (nx * wv[0] + ny * wv[1] + nz * wv[2] < 0) { q2.reverse(); nx = -nx; ny = -ny; nz = -nz; }
  const g = want || NOOUT ? TG.f : TG.s, c = rgb(col), nn = [nx, ny, nz];
  const vn2 = p => { if (!ROUND) return nn; const d = [p[0] - CEN[0], p[1] - CEN[1], p[2] - CEN[2]], m = Math.hypot(...d) || 1; return [d[0] / m, d[1] / m, d[2] / m]; };
  for (let i = 1; i < n - 1; i++) { g.v(q2[0], vn2(q2[0]), c, glow, CEN); g.v(q2[i], vn2(q2[i]), c, glow, CEN); g.v(q2[i + 1], vn2(q2[i + 1]), c, glow, CEN); }
}
function loft(b, t, y0, y1, col, glow = 0) {   // b, t: [x0, z0, x1, z1] at y0 and y1; boxes, hips, gables, mansards
  const B = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => W(p[0], y0, p[1]));
  const T = [[t[0], t[1]], [t[2], t[1]], [t[2], t[3]], [t[0], t[3]]].map(p => W(p[0], y1, p[1]));
  CEN = W((b[0] + b[2] + t[0] + t[2]) / 4, (y0 + y1) / 2, (b[1] + b[3] + t[1] + t[3]) / 4);
  for (let i = 0; i < 4; i++) poly([B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]], col, glow);
  poly(T, col, glow);
}
const box = (x0, y0, z0, x1, y1, z1, col, g = 0) => loft([x0, z0, x1, z1], [x0, z0, x1, z1], y0, y1, col, g);
function hip(x0, z0, x1, z1, y, h, col, o = .12) {   // a hipped roof over a rectangle, overhanging by o
  const w = x1 - x0, d = z1 - z0, k = Math.min(w, d) / 2, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  loft([x0 - o, z0 - o, x1 + o, z1 + o], w >= d ? [x0 + k, zm, x1 - k, zm] : [xm, z0 + k, xm, z1 - k], y, y + h, col);
}
const gable = (x0, z0, x1, z1, y, h, col, o = .12) => loft([x0 - o, z0 - o, x1 + o, z1 + o], [x0 - o, (z0 + z1) / 2, x1 + o, (z0 + z1) / 2], y, y + h, col);
function cyl(x, z, r0, r1, y0, y1, n, col, glow = 0) {
  const B = [], T = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; B.push(W(x + r0 * Math.cos(a), y0, z + r0 * Math.sin(a))); T.push(W(x + r1 * Math.cos(a), y1, z + r1 * Math.sin(a))); }
  CEN = W(x, (y0 + y1) / 2, z);
  for (let i = 0; i < n; i++) poly([B[i], B[(i + 1) % n], T[(i + 1) % n], T[i]], col, glow);
  if (r1 > 1e-3) poly(T, col, glow);
}
function sph(x, y, z, rx, ry, col, n = 8, m = 4, glow = 0, rz = rx) {
  const R = [];
  for (let j = 0; j <= m; j++) {
    const a = -Math.PI / 2 + Math.PI * j / m, ring = [];
    for (let i = 0; i < n; i++) { const b = i / n * TAU; ring.push(W(x + rx * Math.cos(a) * Math.cos(b), y + ry * Math.sin(a), z + rz * Math.cos(a) * Math.sin(b))); }
    R.push(ring);
  }
  CEN = W(x, y, z); ROUND = true;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) poly([R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i]], col, glow);
  ROUND = false;
}
function ext(prof, z0, z1, col, glow = 0) {   // a convex profile in (x, y), extruded along z
  const A = prof.map(p => W(p[0], p[1], z0)), B = prof.map(p => W(p[0], p[1], z1)), n = prof.length;
  CEN = W(prof.reduce((s, p) => s + p[0], 0) / n, prof.reduce((s, p) => s + p[1], 0) / n, (z0 + z1) / 2);
  poly(A, col, glow); poly(B, col, glow);
  for (let i = 0; i < n; i++) poly([A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]], col, glow);
}
function win(x0, y0, x1, y1, z, col, glow = 0) {   // a flat quad on a facade, facing +z
  poly([W(x0, y0, z), W(x1, y0, z), W(x1, y1, z), W(x0, y1, z)], col, glow, Wd(0, 0, 1));
}
function pad(x0, z0, x1, z1, y, col, glow = 0) { poly([W(x0, y, z0), W(x1, y, z0), W(x1, y, z1), W(x0, y, z1)], col, glow, Wd(0, 1, 0)); }
function beam(a, b, r, col) {   // a thin square bar from a to b (local points)
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
  if (l < 1e-6) return;
  const u = d.map(v => v / l), s = Math.abs(u[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
  let p = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]]; const pl = Math.hypot(...p); p = p.map(v => v / pl * r);
  const qv = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  const ring = o => [[o[0] + p[0] + qv[0], o[1] + p[1] + qv[1], o[2] + p[2] + qv[2]], [o[0] - p[0] + qv[0], o[1] - p[1] + qv[1], o[2] - p[2] + qv[2]],
    [o[0] - p[0] - qv[0], o[1] - p[1] - qv[1], o[2] - p[2] - qv[2]], [o[0] + p[0] - qv[0], o[1] + p[1] - qv[1], o[2] + p[2] - qv[2]]];
  const A = ring(a).map(v => W(...v)), B = ring(b).map(v => W(...v));
  CEN = W((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  for (let i = 0; i < 4; i++) poly([A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]], col);
}
function windows(w, y0, floors, fh, o = {}) {   // a facade's grid, at z (default the front); lit ones glow at night
  const bays = o.bays ?? Math.max(1, Math.round(w / (o.bay ?? 1.1))), ww = o.ww ?? .46, wh = o.wh ?? .58, z = o.z ?? 0, s = o.seed ?? 1;
  for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) {
    const xc = -w / 2 + w * (i + .5) / bays, hw = w / bays * ww / 2, y = y0 + f * fh + fh * (1 - wh) * .55, yt = y + fh * wh;
    if (o.frame) win(xc - hw - .07, y - .07, xc + hw + .07, yt + .07, z + .012, o.frame);
    win(xc - hw, y, xc + hw, yt, z + .024, o.glass ?? P.glass, ih(s, f, i) < (o.lit ?? .5) ? 1 : 0);
    if (o.shut) { win(xc - hw * 1.9, y, xc - hw - .02, yt, z + .02, o.shut); win(xc + hw + .02, y, xc + hw * 1.9, yt, z + .02, o.shut); }
    if (o.balc && f >= (o.balcFrom ?? 1)) { box(xc - hw - .12, y - .06, z, xc + hw + .12, y + .02, z + .28, o.balc); if (ih(s, f, i + 50) < .07) balcony(xc, y + .02, z + .15); }
  }
}

// ---- the buildings, city by city: (w, d, seed, row) in the lot's frame, front at z = 0 -----------------

let th_ = 0, ph_ = 0, SEED = 1;   // the lot being built
const BALC = [];   // people on balconies: instance matrices, filled as the town is built
function balcony(x, y, z) { const o = W(x, y, z); BALC.push([X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2], 0, 0, 0, 1]); }
const TREES = [];   // [θ, φ, kind, seed, scale, x, z, a]: x, z in that lot's frame, turned a (frameAt)
function ancoraHouse(w, d, s) {   // white, one or two floors, a coloured skirting (the barra), a low tiled roof
  const fl = 1 + (ih(s, 1, 1) < .5), H = fl * 1.05 + .2, bar = pick(s, [P.azul, P.gold, P.ochre, P.cobalt, P.teal]), ww = w * .86;
  box(-ww / 2, -2, -d, ww / 2, H, 0, P.white);
  win(-ww / 2, -.1, ww / 2, .42, .015, bar); win(-ww / 2, .42, -ww / 2 + .18, H, .015, bar); win(ww / 2 - .18, .42, ww / 2, H, .015, bar);
  windows(ww, .25, fl, 1.05, { bays: 2, frame: bar, seed: s, lit: .55 });
  win(-.25, 0, .25, .85, .03, pick(s + 3, [P.blue, P.deep, P.red]));
  hip(-ww / 2, -d, ww / 2, 0, H, .65, P.terra);
}
function vianaHouse(w, d, s) {   // granite and whitewash, granite frames, wooden shutters
  const fl = 2 + (ih(s, 1, 1) < .45), fh = 1.05, H = fl * fh + .25, grn = ih(s, 2, 1) < .4, ww = w * .96;
  box(-ww / 2, -2, -d, ww / 2, H, 0, grn ? P.granite : P.white);
  if (!grn) { win(-ww / 2, -.1, -ww / 2 + .22, H, .015, P.granite); win(ww / 2 - .22, -.1, ww / 2, H, .015, P.granite); }
  windows(ww, .2, fl, fh, { bays: 2 + (w > 3.6), frame: P.granite, shut: pick(s, [P.deep, P.blue, P.red, P.teal]), balc: ih(s, 4, 1) < .4 ? P.ink : null, seed: s });
  hip(-ww / 2, -d, ww / 2, 0, H, .8, P.terra);
}
const PORTO = [P.ochre, P.rose, P.gold, P.red, P.lemon, P.mint, P.azul, P.cobalt, P.white, P.terra, P.lilac, P.teal];
function portoHouse(w, d, s, k = 0) {   // the Ribeira: tall, narrow, every colour, azulejos, iron balconies, washing
  const fl = 3 + Math.floor(ih(s, 1, 1) * 3) - (k > 3), fh = .95, H = fl * fh + .3, col = pick(s, PORTO), ww = w * .985;
  box(-ww / 2, -3, -d, ww / 2, H, 0, col);
  if (col === P.azul || col === P.cobalt || col === P.teal) for (let y = .3; y < H - .2; y += .5) win(-ww / 2 + .1, y, ww / 2 - .1, y + .05, .014, P.white);   // the tiles' white
  windows(ww, .3, fl, fh, { bays: ww > 2.6 ? 3 : 2, ww: .5, wh: .66, frame: P.white, balc: P.ink, seed: s, lit: .55 });
  box(-ww / 2 - .02, H - .12, -d, ww / 2 + .02, H, .1, P.white);
  hip(-ww / 2, -d, ww / 2, 0, H, .9, P.terra, .15);
  if (ih(s, 6, 1) < .35) {   // washing on a line across the facade
    const y = .3 + fh * (1 + Math.floor(ih(s, 7, 1) * (fl - 1))) - .1;
    box(-ww / 2 + .1, y, .22, ww / 2 - .1, y + .03, .25, P.ink);
    for (let i = 0; i < 4; i++) { const x = -ww / 2 + .3 + i * (ww - .6) / 4; win(x, y - .35, x + .25, y, .24, pick(s + i, [P.red, P.white, P.gold, P.blue, P.rose])); }
  }
}
function gaiaLodge(w, d, s) {   // the port lodges across the Douro: long, white, saw-tooth roofs
  const H = 1.6 + ih(s, 1, 1) * .8, n = Math.max(2, Math.round(w / 2.2));
  box(-w / 2, -2, -d, w / 2, H, 0, P.white);
  win(-w / 2, -.1, w / 2, .35, .015, P.ochre);
  for (let i = 0; i < 3; i++) win(-w / 2 + w * (i + .3) / 3, .3, -w / 2 + w * (i + .7) / 3, 1.2, .02, P.ink);
  for (let i = 0; i < n; i++) { const x0 = -w / 2 + w * i / n; loft([x0, -d, x0 + w / n, 0], [x0 + w / n / 2, -d, x0 + w / n / 2, 0], H, H + .8, P.terra); }
  win(-w * .3, H - .55, w * .3, H - .15, .03, pick(s, [P.ink, P.red, P.navy]));   // the painted name board
}
function haussmann(w, d, s, k = 0) {   // cut stone, balconies at the 2nd and 5th, a zinc mansard, chimney pots
  const fl = 5 + (k > 0 && ih(s, 1, 1) < .5), fh = 1.0, H = fl * fh + .7, ww = w * .995;
  const col = pick(s, [P.cream, P.cream, P.stone, '#f2e2c0']);
  box(-ww / 2, -2, -d, ww / 2, H, 0, col);
  if (k === 0 || ih(s, 3, 3) < .4) {   // a shop: its front, an awning
    const sh = pick(s + 1, [P.red, P.deep, P.navy, P.bronze, P.magenta, P.teal]);
    win(-ww / 2 + .1, 0, ww / 2 - .1, 1.05, .02, sh);
    win(-ww / 2 + .3, .1, ww / 2 - .3, .9, .03, P.glass, 1);
    if (ih(s, 2, 2) < .6) loft([-ww / 2 + .15, 0, ww / 2 - .15, 0], [-ww / 2 + .15, .6, ww / 2 - .15, .6], 1.15, .9, sh);
  }
  windows(ww, 1.2, fl - 1, fh, { bay: 1.05, ww: .5, wh: .64, seed: s, lit: .55, frame: '#fff4dc' });
  for (const f of [2, fl - 1]) {   // the continuous balconies, someone out on one now and then
    box(-ww / 2, .2 + f * fh, 0, ww / 2, .28 + f * fh, .3, P.ink);
    if (ih(s, f, 61) < .3) balcony((ih(s, f, 62) - .5) * (ww - .6), .28 + f * fh, .16);
  }
  box(-ww / 2, H - .2, 0, ww / 2, H, .12, col);   // cornice
  loft([-ww / 2, -d, ww / 2, 0], [-ww / 2 + .05, -d + .7, ww / 2 - .05, -.7], H, H + 1.25, P.zinc);
  const nd = Math.max(1, Math.round(ww / 1.6));
  for (let i = 0; i < nd; i++) {   // dormers
    const x = -ww / 2 + ww * (i + .5) / nd;
    box(x - .22, H + .25, -.55, x + .22, H + .85, -.25, P.zinc);
    gable(x - .22, -.55, x + .22, -.25, H + .85, .25, P.zinc, .04);
    win(x - .13, H + .35, x + .13, H + .75, -.24, P.glass, ih(s, 9, i) < .5 ? 1 : 0);
  }
  for (const sx of [-1, 1]) {   // chimney stacks on the party walls, their pots
    const x = sx * (ww / 2 - .25);
    box(x - .2, H, -d * .6, x + .2, H + 1.7, -d * .6 + .5, P.brick);
    for (let j = 0; j < 3; j++) cyl(x - .12 + j * .12, -d * .6 + .25, .05, .05, H + 1.7, H + 1.95, 5, P.terra);
  }
}
function pavillon(w, d, s) {   // Ozoir: a house in its garden, a hedge, a gate, a tree
  pad(-w / 2, -d, w / 2, 0, .02, '#7fb85a');
  box(-w / 2, 0, -.35, -.5, .6, -.05, P.deep); box(.5, 0, -.35, w / 2, .6, -.05, P.deep);
  const hw = Math.min(w * .32, 1.7), z0 = -d * .82, z1 = -d * .32, fl = 1 + (ih(s, 1, 1) < .45), H = fl * 1.05 + .1;
  local(ih(s, 5, 1) * .8 - .4, 0, 0);
  box(-hw, -1, z0, hw, H, z1, pick(s, [P.white, P.cream, '#f5d9c8', '#e9e2d0']));
  windows(hw * 2, .15, fl, 1.05, { bays: 2, z: z1, shut: pick(s + 2, [P.blue, P.white, P.deep, P.red]), seed: s, lit: .6 });
  win(-.2, 0, .2, .85, z1 + .03, P.navy);
  gable(-hw, z0, hw, z1, H, 1.3, pick(s + 1, [P.terra, P.brick, P.slate]), .18);
  local(0, 0, 0);
  TREES.push([th_, ph_, 'round', s, .9 + ih(s, 6, 1) * .5, w * .35 * (ih(s, 7, 1) < .5 ? -1 : 1), -d * .15, ANG_]);
}
function shikumen(w, d, s) {   // Shanghai lane houses: grey brick, a stone gate, a black lacquered door
  const H = 2.3;
  box(-w / 2, -2, -d, w / 2, H, 0, '#8c8aa2');
  for (let y = .3; y < H; y += .38) win(-w / 2 + .05, y, w / 2 - .05, y + .04, .012, '#c46a50');   // red brick courses
  box(-.55, 0, 0, .55, 1.55, .12, P.stone); win(-.35, 0, .35, 1.2, .13, P.ink);
  windows(w, 1.35, 1, .9, { bays: 2, frame: P.brick, seed: s, lit: .6 });
  gable(-w / 2, -d, w / 2, 0, H, .9, P.slate, .2);
  if (ih(s, 3, 1) < .5) sph(.75, 1.7, .35, .16, .2, P.red, 6, 3, 2);
}
function bund(w, d, s, i) {   // the Bund: stone banks, columns, a dome, the Customs House clock, the Peace Hotel's green roof
  const fl = 6 + (ih(s, 1, 1) * 3 | 0), fh = 1.1, H = fl * fh + .6;
  box(-w / 2, -2, -d, w / 2, H, 0, pick(s, [P.stone, P.cream, '#e8d0a8']));
  for (let c = 0; c < 4; c++) cyl(-w / 2 + w * (c + .5) / 4, .25, .2, .2, 0, 2.6, 7, P.white);
  box(-w / 2, 2.6, 0, w / 2, 2.85, .45, P.white);
  windows(w, 3.0, fl - 2, fh, { bay: 1.1, seed: s, frame: P.white });
  box(-w / 2 - .05, H - .3, -d, w / 2 + .05, H, .2, P.white);
  if (i % 3 === 0) { cyl(0, -d / 2, w * .3, w * .3, H, H + .6, 10, P.stone); sph(0, H + .6, -d / 2, w * .28, w * .25, P.zinc, 10, 3); }
  else if (i % 3 === 1) { box(-1, H, -2, 1, H + 4, 0, P.stone); win(-.6, H + 2.4, .6, H + 3.6, .02, P.white, 2); loft([-1, -2, 1, 0], [-.3, -1.3, .3, -.7], H + 4, H + 5.2, P.zinc); }
  else loft([-w / 2 + .4, -d + .4, w / 2 - .4, -.4], [-.1, -d / 2 - .1, .1, -d / 2 + .1], H, H + 3.2, P.deep);
}
function deco(w, d, s) {   // 1930s Shanghai: setbacks, vertical piers, a neon sign down the side
  const fl = 7 + (ih(s, 1, 1) * 6 | 0), fh = 1.0, col = pick(s, [P.stone, P.cream, P.ochre, P.white, P.rose]);
  const t1 = fl * .6 * fh, t2 = fl * .85 * fh, H = fl * fh;
  box(-w / 2, -2, -d, w / 2, t1, 0, col); box(-w / 2 + .5, t1, -d + .5, w / 2 - .5, t2, -.5, col); box(-w / 2 + 1, t2, -d + 1, w / 2 - 1, H, -1, col);
  windows(w, .4, Math.floor(t1 / fh), fh, { bay: .9, ww: .55, seed: s, lit: .55 });
  for (let i = 0; i <= 3; i++) win(-w / 2 + w * i / 3 - .06, .3, -w / 2 + w * i / 3 + .06, t1, .03, P.white);
  win(w / 2 - .45, 1.2, w / 2 - .15, t1 - .4, .05, pick(s + 1, [P.pink, P.mint, P.red, P.gold]), 2);
}
function pudong(w, d, s) {   // glass towers across the Huangpu
  const H = 10 + ih(s, 1, 1) * 14, col = pick(s, [P.teal, P.azul, P.slate, P.sky, P.navy]);
  box(-w / 2, -2, -d, w / 2, H, 0, col);
  for (let y = .8; y < H - .5; y += .9) win(-w / 2 + .15, y, w / 2 - .15, y + .4, .02, ih(s, y * 10, 1) < .5 ? P.gold : '#9ec6f0', ih(s, y * 10, 2) < .6 ? 1 : 0);
  box(-w / 2 + .4, H, -d + .4, w / 2 - .4, H + 1, -.4, col);
}
function oz70(w, d, s) {   // near the station: a small 1970s block, flat roof, balconies
  const fl = 3 + (ih(s, 1, 1) < .5), H = fl;
  box(-w / 2, -2, -d, w / 2, H, 0, pick(s, [P.white, P.cream, '#e9d8c4']));
  windows(w, .3, fl, 1, { bay: 1.2, balc: P.red, balcFrom: 1, seed: s });
  box(-w / 2 - .05, H, -d, w / 2 + .05, H + .2, .05, P.grey);
}

// the town: rows of lots along the street, north of it, and south beyond the river
const RES = [];   // reserved lots: {th, hw (units), side, r0, r1 (rows)}
const reserved = (th, ph, side, w, k) => RES.some(r => r.side === side && k >= r.r0 && k <= r.r1 && Math.abs(wrapA(th - r.th)) * RP * Math.cos(ph) < r.hw + w / 2);
const LOTS = [];   // what a click can name: {th, ph, label, city, side}
const LBL = new Map();
const built = () => CH.reduce((a, c) => a + c.s.n + c.f.n, 0);   // vertices so far (a builder may switch sectors)
const FOREIGN = [];   // houses that wander into other cities, more of them near the borders
function clearing(w, d, s, dn) {   // a hole in the town: a garden, a building site, a market, a vacant lot
  const r = ih(s, 31, 3), x0 = -w / 2 + .2, x1 = w / 2 - .2;
  if (r < .4 || dn === 'ozoir') {
    pad(x0, -d, x1, 0, .03, '#86bc5a');
    for (let i = 0; i < 2 + (ih(s, 32, 3) * 3 | 0); i++) TREES.push([th_, ph_, ih(s, i, 33) < .3 ? 'pine' : 'round', s + i, .8 + ih(s, i, 34) * .6, lerp(x0, x1, ih(s, i, 35)), -d * ih(s, i, 36), ANG_]);
  } else if (r < .65) {   // a crane over a half-built block
    pad(x0, -d, x1, 0, .03, '#c9a37a');
    box(x0 + .3, -1, -d + .3, x1 - .3, 2.2 + ih(s, 37, 3) * 2, -.6, P.stone);
    for (let x = x0 + .3; x < x1 - .2; x += 1.1) beam([x, 0, -.4], [x, 4.6, -.4], .04, P.ochre);
    for (let y = 1.2; y < 4.6; y += 1.2) beam([x0 + .3, y, -.4], [x1 - .3, y, -.4], .04, P.ochre);
    const a = ih(s, 38, 3) * TAU, cx = 0, cz = -d / 2, L = 9, H = 13;
    beam([cx, 0, cz], [cx, H, cz], .2, P.gold);
    beam([cx - Math.cos(a) * 3, H, cz - Math.sin(a) * 3], [cx + Math.cos(a) * L, H, cz + Math.sin(a) * L], .14, P.gold);
    box(cx - Math.cos(a) * 3 - .4, H - .7, cz - Math.sin(a) * 3 - .4, cx - Math.cos(a) * 3 + .4, H, cz - Math.sin(a) * 3 + .4, P.grey);
    beam([cx + Math.cos(a) * L * .7, H, cz + Math.sin(a) * L * .7], [cx + Math.cos(a) * L * .7, H - 5, cz + Math.sin(a) * L * .7], .02, P.ink);
  } else if (r < .85 && dn !== 'ancora') {   // a market: striped awnings
    pad(x0, -d, x1, 0, .03, '#d6c2a8');
    const n = Math.max(1, Math.floor((x1 - x0) / 1.6));
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, (i + .5) / n), c = pick(s + i, [P.red, P.azul, P.green, P.gold, P.rose]), z = -d * (.3 + .4 * ih(s, i, 39));
      box(x - .6, 0, z - .4, x + .6, .8, z + .4, P.bronze);
      for (let k = 0; k < 3; k++) box(x - .5 + k * .35, .8, z - .3, x - .25 + k * .35, .95, z + .3, pick(s + i + k, [P.red, P.orange, P.lime, P.gold]));
      loft([x - .7, z - .5, x + .7, z + .5], [x - .7, z - .5, x + .7, z - .2], 1.6, 1.9, c);
      for (const sx of [-.65, .65]) beam([x + sx, 0, z + .45], [x + sx, 1.6, z + .45], .03, P.ink);
    }
  } else {   // a vacant lot and a parked car
    pad(x0, -d, x1, 0, .03, '#b8a890');
    const c = pick(s, [P.red, P.azul, P.lemon, P.mint, P.white]);
    box(-.9, .15, -d / 2 - .4, .9, .6, -d / 2 + .4, c); box(-.5, .6, -d / 2 - .35, .5, .95, -d / 2 + .35, c);
    win(-.45, .65, .45, .9, -d / 2 + .36, P.glass);
  }
}
function street(th0, th1, side, rows, lot, build, every = 6, label = null) {   // rows: depths, or [depth, the lane behind]
  let ph = side > 0 ? .052 : RIV[0] - .025;
  const dn = distOf((th0 + th1) / 2), lbl = label || LBL.get(build) || 'A house';
  rows.forEach((row, k) => {
    const [d, lane] = Array.isArray(row) ? row : [row, 1.4], outer = k === rows.length - 1;
    let th = th0 + .02, n = 0;
    for (;;) {
      const s = SEED++, w = lot[0] + ih(s, 9, 9) * lot[1], cp = Math.cos(ph), dth = w / (RP * cp);
      if (th + dth > th1 - .02) break;
      const tc = th + dth / 2;
      // beyond the street front the rows wander, turn, and break into islands
      const off = k ? Math.sin(tc * 23 + k * 2.1 + side) * .7 + Math.sin(tc * 61 + k * 4) * .3 + (ih(s, 21, 3) - .5) * .5 : 0;
      const php = ph + side * off / RP;
      if (!reserved(tc, php, side, w, k)) {
        th_ = tc; ph_ = php;
        if (k && vn1(tc * 7 + k * 5.3 + (side > 0 ? 0 : 50)) < .2 + .16 * k / rows.length) { at(tc, php, side); HS = 1; clearing(w, d, s, dn); }
        else {
          const r = ih(s, 23, 3), near = Math.min(tc - th0, th1 - tc);
          let b = build, lb = lbl;
          if (k && ih(s, 24, 3) < (near < .09 ? .3 : .035)) {
            const f = FOREIGN.filter(x => x[0] !== build)[ih(s, 25, 3) * (FOREIGN.length - 1) | 0];
            if (f) { b = f[0]; lb = `${f[1]}, far from home`; }
          }
          at(tc, php, side, (ih(s, 22, 3) - .5) * (k ? .5 : .12));
          HS = 1.7 * (r < .1 ? .6 : r > .9 ? 1.45 : 1) * (outer && r > .975 ? 2.4 : 1);
          const n0 = built();
          b(w, d, s, k); HS = 1;
          if (built() > n0) LOTS.push({ th: tc, ph: php + side * d / 2 / RP, label: lb, city: cityAt(tc).id, side });
        }
      }
      th += dth; n++;
      if (n % every === 0) th += 1.9 / (RP * cp);
    }
    ph += side * (d + lane) / RP;
  });
  const e = EDGE[dn];
  if (side > 0) e.n = Math.max(e.n, ph + 1.2 / RP); else e.s = Math.min(e.s, ph - 1.2 / RP);
}
function rond(thc, phc, R, n, build, label, centre) {   // a round place: the houses face its middle, a monument there
  const cp = Math.cos(phc), w = TAU * R / n * .97;
  frameAt(thc, phc, 0); HS = 1;
  cyl(0, 0, R + .4, R + .4, -.8, .05, 28, '#d9c6a6');
  centre();
  for (let i = 0; i < n; i++) {
    const al = (i + .5) / n * TAU, th = thc + R * Math.cos(al) / (RP * cp), ph = phc + R * Math.sin(al) / RP, s = SEED++;
    frameAt(th, ph, al - Math.PI / 2); th_ = th; ph_ = ph;
    HS = 1.7 * (ih(s, 23, 3) > .8 ? 1.4 : 1); build(w, 3.4, s, 1); HS = 1;
    LOTS.push({ th, ph, label, city: cityAt(th).id, side: 1 });
  }
  for (let i = 0; i < 7; i++) { const al = i / 7 * TAU, r = R * .6; TREES.push([thc + r * Math.cos(al) / (RP * cp), phc + r * Math.sin(al) / RP, 'plane', SEED++, .8, 0, 0, 1]); }
}

// ---- landmarks ---------------------------------------------------------------------------------------

function santaLuzia() {   // the basilica on its hill: white, neo-Byzantine, a dome and four small towers
  frameAt(-.74, .3, 0);
  box(-3, -3, -2.2, 3, 3.2, 2.2, P.white);
  box(-1.4, -3, 2.2, 1.4, 4, 3.4, P.white); win(-.7, 1.2, .7, 3.2, 3.42, P.glass, 1); win(-.6, 3.3, .6, 3.8, 3.43, P.rose);
  cyl(0, 0, 1.8, 1.8, 3.2, 5.4, 12, P.white); sph(0, 5.4, 0, 1.9, 2.3, P.white, 12, 4); cyl(0, 0, .1, 0, 7.6, 8.6, 4, P.gold);
  for (const [x, z] of [[-2.6, -1.8], [2.6, -1.8], [-2.6, 1.8], [2.6, 1.8]]) { cyl(x, z, .6, .6, 3.2, 5.5, 8, P.white); sph(x, 5.5, z, .65, .8, P.white, 8, 3); }
}
function fort() {   // Santiago da Barra (the castle): low granite walls, diamond bastions, a tower and its flag
  at(-.865, .056, 1);
  const G = P.granite;
  box(-5, -2, -9, 5, 1.6, -1, G);
  for (const [x, z] of [[-5, -1], [5, -1], [-5, -9], [5, -9]]) { local(x, 0, z, Math.PI / 4); box(-1.4, -2, -1.4, 1.4, 1.8, 1.4, G); local(0, 0, 0); }
  for (let x = -4.6; x < 4.8; x += .8) box(x, 1.6, -1.25, x + .4, 2, -.95, G);
  win(-.8, 0, .8, 1.4, -.98, P.ink);
  box(-1.8, 1.6, -6.5, 1.8, 5, -3, P.stone); windows(3.6, 2.2, 2, 1.2, { z: -3, bays: 2, seed: 4, frame: G });
  for (let x = -1.6; x < 1.8; x += .7) box(x, 5, -3.2, x + .35, 5.5, -2.9, P.stone);
  box(1.2, 5, -5, 1.3, 8.5, -4.9, P.ink);
  win(1.3, 7.3, 2.1, 8.4, -4.95, P.deep); win(2.1, 7.3, 3.2, 8.4, -4.95, P.red);   // Portugal's flag
}
const SPAN = (RIV[1] - RIV[0]) * RP / 2;   // half the river's width
function eiffelBridge() {   // Viana's iron bridge across the Lima: a lattice truss on granite piers
  frameAt(-.62, RIVC, Math.PI / 2, RP);
  const L = SPAN + 1.5;
  for (const x of [-L * .33, L * .33]) box(x - .6, -2, -1.5, x + .6, 1.2, 1.5, P.granite);
  box(-L, .9, -1.4, L, 1.2, 1.4, P.ink);
  for (const z of [-1.3, 1.3]) {
    beam([-L, 1.2, z], [L, 1.2, z], .07, P.bronze); beam([-L, 3, z], [L, 3, z], .08, P.bronze);
    for (let x = -L; x < L - .1; x += 1) { beam([x, 1.2, z], [x + 1, 3, z], .05, P.bronze); beam([x + 1, 1.2, z], [x, 3, z], .05, P.bronze); }
  }
}
function luisBridge() {   // Porto's Dom Luís I: an iron arch spanning the Douro, a deck at the river, a deck at the top
  frameAt(.08, RIVC, Math.PI / 2, RP);
  const L = SPAN + .6, top = 6;
  for (const z of [-.9, .9]) { let prev = null; for (let i = 0; i <= 16; i++) { const u = i / 8 - 1, p = [u * L, -1 + (1 - u * u) * (top + .6), z]; if (prev) beam(prev, p, .16, P.bronze); prev = p; } }
  box(-L - 2, top, -1.1, L + 2, top + .35, 1.1, P.bronze);
  box(-L, .3, -1.1, L, .55, 1.1, P.bronze);
  for (let i = -3; i <= 3; i++) { const x = i * L / 4; beam([x, -1 + (1 - (x / L) ** 2) * (top + .6), 0], [x, top, 0], .1, P.bronze); }
  for (const x of [-L - 1.6, L + 1.6]) box(x - .8, -2, -1.2, x + .8, top + 1.4, 1.2, P.granite);
}
function stoneBridge(th, gild = false) {   // Paris: stone arches; Alexandre III's gilded posts
  frameAt(th, RIVC, Math.PI / 2, RP);
  const L = SPAN + .6;
  box(-L, .4, -1.3, L, .9, 1.3, P.stone);
  for (const x of [-L / 3, L / 3]) box(x - .5, -2, -1.2, x + .5, .4, 1.2, P.stone);
  for (const z of [-1.3, 1.3]) for (let x = -L; x <= L; x += .5) box(x, .9, z - .06, x + .25, 1.3, z + .06, P.stone);
  if (gild) for (const x of [-L, L]) for (const z of [-1.4, 1.4]) { box(x - .3, 0, z - .3, x + .3, 4, z + .3, P.stone); sph(x, 4.5, z, .4, .5, P.gold, 6, 3, 2); }
}
function birHakeim() {   // Bir-Hakeim: the métro on an iron deck above the road
  stoneBridge(2.18);
  const L = SPAN + .6;
  for (let x = -L; x <= L; x += 1.5) { cyl(x, -.7, .12, .12, .9, 3.2, 5, P.ink); cyl(x, .7, .12, .12, .9, 3.2, 5, P.ink); }
  box(-L - 1, 3.2, -1, L + 1, 3.5, 1, P.deep);
}
function gardenBridge() {   // Shanghai's Waibaidu: a steel truss in two spans
  frameAt(4.24, RIVC, Math.PI / 2, RP);
  const L = SPAN + .6;
  box(-L, .5, -1.2, L, .8, 1.2, P.slate);
  for (const z of [-1.2, 1.2]) for (const sg of [-1, 1]) {
    let prev = null;
    for (let i = 0; i <= 6; i++) { const u = i / 6, x = sg * L * u, p = [x, .8 + Math.sin(u * Math.PI) * 2.2, z]; if (prev) beam(prev, p, .09, P.slate); prev = p; beam([x, .8, z], p, .05, P.slate); }
  }
}
function clerigos() {   // the Clérigos tower: a granite baroque shaft, the highest thing in Porto
  frameAt(-.06, .29, 0);
  box(-1.2, -2, -1.2, 1.2, 9, 1.2, P.granite);
  for (let y = 2; y < 9; y += 2.3) { box(-1.3, y, -1.3, 1.3, y + .25, 1.3, P.stone); win(-.35, y + .6, .35, y + 1.7, 1.21, P.ink); }
  box(-.9, 9, -.9, .9, 11, .9, P.granite); sph(0, 11, 0, .9, 1.2, P.granite, 8, 3); cyl(0, 0, .25, 0, 12, 13.4, 6, P.stone);
  box(-3.5, -2, -2, -1.2, 4, 2, P.granite); gable(-3.5, -2, -1.2, 2, 4, 1, P.terra);
}
function se() {   // Porto's cathedral: a fortress church, two square towers, battlements
  frameAt(.17, .26, 0);
  box(-3, -2, -4, 3, 5, 0, P.granite);
  for (const x of [-2.5, 2.5]) { box(x - 1, -2, -1, x + 1, 8, 1, P.granite); for (let i = 0; i < 3; i++) box(x - 1 + i * .75, 8, .6, x - .6 + i * .75, 8.5, 1, P.granite); cyl(x, 0, .5, 0, 8, 9.4, 4, P.zinc); }
  win(-.7, 3, .7, 4.4, .02, P.rose); win(-.6, 0, .6, 2.2, 1.02, P.ink);
}
function carmo() {   // Carmo's church: its whole side a wall of blue-and-white azulejos
  at(.26, .052, 1);
  box(-3, -2, -5, 3, 4.5, 0, P.white);
  for (let x = -2.8; x < 2.8; x += .4) for (let y = .2; y < 4.2; y += .4) win(x, y, x + .36, y + .36, .02, (Math.floor(x * 2.5) + Math.floor(y * 2.5)) & 1 ? P.azul : '#cfe0fa');
  box(-3, 4.5, -5, 3, 5.6, 0, P.white); loft([-1.5, -3, 1.5, 0], [0, -1.5, 0, -1.5], 5.6, 7.2, P.white);
  cyl(0, -1.5, .1, .1, 7.2, 8, 4, P.ink);
}
function serraPilar() {   // the round monastery church across the river, at the bridge's top
  frameAt(.08, RIV[0] - .09, Math.PI);
  cyl(0, 0, 2.6, 2.6, -1, 4, 14, P.white); sph(0, 4, 0, 2.7, 2, P.zinc, 14, 3); cyl(0, 0, .3, 0, 5.8, 7, 4, P.white);
  box(-5, -1, -2, -2.4, 3, 2, P.white); gable(-5, -2, -2.4, 2, 3, 1, P.terra);
}
function church() {   // Ozoir's Saint-Pierre: a nave, a bell tower, a slate spire
  at(.8, .052, 1);
  box(-1.6, -2, -7, 1.6, 3.4, -2, P.cream); gable(-1.6, -7, 1.6, -2, 3.4, 1.8, P.slate);
  box(-1.2, -2, -2.4, 1.2, 6, 0, P.cream); cyl(0, -1.2, 1.2, 0, 6, 10.5, 4, P.slate);
  cyl(0, -1.2, .06, .06, 10.5, 11.5, 4, P.ink); win(-.45, 0, .45, 1.8, .01, P.bronze); win(-.5, 3.8, .5, 4.8, .01, P.glass, 1);
}
function mairie() {   // the mairie: brick and stone, a clock, the flag
  at(1.28, .052, 1);
  box(-3.5, -2, -5, 3.5, 3.6, 0, '#e8c8a8'); windows(7, .3, 2, 1.5, { bays: 5, frame: P.white, seed: 8, lit: .5 });
  hip(-3.5, -5, 3.5, 0, 3.6, 1.6, P.slate); box(-.7, 3.6, -1, .7, 5.2, 0, '#e8c8a8'); win(-.45, 4.1, .45, 4.95, .01, P.white, 2);
  box(2.6, 3.6, -.3, 2.66, 7, -.24, P.ink);
  win(2.66, 6, 3.3, 6.9, -.26, P.blue); win(3.3, 6, 3.94, 6.9, -.26, P.white); win(3.94, 6, 4.6, 6.9, -.26, P.red);
}
function home() {   // home: the pavillon, its window lit, a hedge, the gate, a mailbox
  at(1.05, .052, 1);
  pad(-3, -7, 3, 0, .02, '#86c060');
  box(-3, 0, -.4, -.6, .7, -.1, P.deep); box(.6, 0, -.4, 3, .7, -.1, P.deep);
  box(-.62, 0, -.3, -.5, 1.1, -.18, P.ink); box(.5, 0, -.3, .62, 1.1, -.18, P.ink);
  box(.8, 0, .1, .95, .9, .25, P.ink); box(.65, .9, .05, 1.1, 1.25, .35, P.gold);
  box(-2, -1, -5.6, 2, 2.4, -2.4, '#f5e3c8');
  win(-1.5, 1.4, -.6, 2.1, -2.38, P.gold, 2); win(.6, 1.4, 1.5, 2.1, -2.38, P.glass, 1);
  win(-1.5, .3, -.6, 1, -2.38, P.glass, 1); win(-.25, 0, .25, 1, -2.38, P.red);
  gable(-2, -5.6, 2, -2.4, 2.4, 1.6, P.terra, .2);
  box(1.2, 2.4, -4.4, 1.6, 4.2, -3.9, P.brick);
  TREES.push([1.05, .052, 'round', 3, 1.4, -2.2, -5, 0]);
}
function eiffel() {   // the tower, on the Champ-de-Mars across the Seine
  frameAt(2.26, RIV[0] - .2, Math.PI);
  pad(-6, -6, 6, 6, .02, '#7fb85a');
  const B = P.bronze, leg = [[-3, -3], [3, -3], [3, 3], [-3, 3]];
  const hwAt = y => y < 11 ? lerp(3, .51, clamp(y / 11, 0, 1) ** .7) : lerp(.51, .09, (y - 11.4) / 9.6);
  for (const [x, z] of leg) for (const [dx, dz] of [[.4, .4], [-.4, .4], [-.4, -.4], [.4, -.4]]) beam([x + dx, 0, z + dz], [x * .42 + dx * .4, 5, z * .42 + dz * .4], .1, B);
  for (let i = 0; i < 4; i++) {   // the arches under the first floor
    const [x, z] = leg[i], [x2, z2] = leg[(i + 1) % 4]; let prev = null;
    for (let k = 0; k <= 8; k++) { const u = k / 8, p = [lerp(x, x2, u) * .75, 2 + Math.sin(u * Math.PI) * 2.6, lerp(z, z2, u) * .75]; if (prev) beam(prev, p, .07, B); prev = p; }
  }
  box(-1.8, 5, -1.8, 1.8, 5.5, 1.8, B);
  for (const [x, z] of leg) beam([x * .42, 5.5, z * .42], [x * .17, 11, z * .17], .12, B);
  box(-.9, 11, -.9, .9, 11.4, .9, B);
  for (const [x, z] of leg) beam([x * .17, 11.4, z * .17], [x * .03, 21, z * .03], .1, B);
  box(-.4, 21, -.4, .4, 22, .4, B); cyl(0, 0, .12, .04, 22, 24.5, 4, B); sph(0, 21.6, 0, .25, .25, P.gold, 6, 3, 2);
  for (const y of [7.5, 9.3, 13.5, 16, 18.5]) { const r = hwAt(y); for (const [a, b] of [[[-r, -r], [r, -r]], [[r, -r], [r, r]], [[r, r], [-r, r]], [[-r, r], [-r, -r]]]) beam([a[0], y, a[1]], [b[0], y, b[1]], .05, B); }
}
function sacreCoeur() {   // on the hill of Montmartre: white travertine, domes, the campanile
  frameAt(2.0, .34, 0);
  box(-3.2, -3, -3, 3.2, 3.4, 2.2, P.white);
  cyl(0, -.2, 1.9, 1.9, 3.4, 5.6, 12, P.white); sph(0, 5.6, -.2, 2, 2.8, P.white, 12, 4); cyl(0, -.2, .3, .3, 8.2, 9.2, 8, P.white); sph(0, 9.2, -.2, .4, .6, P.white, 8, 3);
  for (const x of [-2.4, 2.4]) { cyl(x, 1.6, .7, .7, 3.4, 4.6, 8, P.white); sph(x, 4.6, 1.6, .75, 1, P.white, 8, 3); }
  box(-1.2, -3, -4.8, 1.2, 6.5, -3, P.white); sph(0, 6.5, -3.9, 1, 1.4, P.white, 8, 3);
  for (let i = 0; i < 3; i++) win(-1.6 + i * 1.2, .5, -1 + i * 1.2, 2.6, 2.22, P.ink);
}
function notreDame() {   // across the river: two square towers, a rose, a nave, a spire
  at(2.95, RIV[0] - .025, -1);
  box(-3, -2, -9, 3, 4.2, -3, P.stone); gable(-2.2, -9, 2.2, -3, 4.2, 2, P.zinc);
  box(-3.4, -2, -3, 3.4, 5.2, 0, P.stone);
  for (const x of [-2.1, 2.1]) { box(x - 1.3, 5.2, -3, x + 1.3, 8.2, 0, P.stone); win(x - .4, 5.8, x + .4, 7.8, .02, P.ink); }
  win(-1, 2.3, 1, 4.3, .02, P.violet); win(-.45, 2.85, .45, 3.75, .03, P.rose, 1);
  for (const x of [-2.2, 0, 2.2]) win(x - .6, 0, x + .6, 1.8, .02, P.ink);
  cyl(0, -6, .35, 0, 6.2, 11, 4, P.zinc);
}
function kiosk() {   // a Paris newspaper kiosk, a Morris column, a café terrace
  at(1.8, .045, 1);
  cyl(-1, .6, .9, .9, 0, 2.2, 6, P.deep); win(-1.8, .4, -.2, 1.8, 1.39, '#f6e6c0');
  for (let i = 0; i < 6; i++) win(-1.7 + i * .25, .5, -1.5 + i * .25, 1.7, 1.41, pick(i + 3, [P.red, P.gold, P.azul, P.rose, P.white, P.mint]));
  cyl(-1, .6, 1.1, .3, 2.2, 3, 6, P.deep); sph(-1, 3.05, .6, .25, .3, P.deep, 6, 3);
  win(-1.8, 2.25, -.2, 2.65, 1.37, P.gold);
  cyl(1.6, .9, .5, .5, 0, 2.8, 10, P.deep);
  for (let i = 0; i < 10; i++) { local(1.6, 0, .9, i / 10 * TAU); win(-.18, .7, .18, 2.3, .5, pick(i + 9, [P.red, P.gold, P.azul, P.rose, P.lemon, P.mint])); local(0, 0, 0); }
  cyl(1.6, .9, .6, .1, 2.8, 3.5, 10, P.deep);
  for (let i = 0; i < 3; i++) {   // the terrace
    const x = 3.2 + i * 1.1;
    cyl(x, .9, .32, .32, .7, .75, 8, P.white); cyl(x, .9, .04, .04, 0, .7, 4, P.ink);
    for (const dx of [-.45, .45]) { box(x + dx - .15, 0, .75, x + dx + .15, .4, 1.05, P.bronze); box(x + dx - .15, .4, .95, x + dx + .15, .85, 1.05, P.bronze); }
  }
}
function guimard() {   // the métro: Guimard's cast-iron entrance, its two lamps, the sign
  at(2.6, .045, 1);
  pad(-.9, -.2, .9, 2.4, .03, P.ink);
  for (const x of [-1, 1]) {
    box(x - .05, 0, -.2, x + .05, .9, 2.4, P.deep);
    let prev = [x, 0, 2.4];
    for (let i = 1; i <= 8; i++) { const u = i / 8, p = [x * (1 - .25 * Math.sin(u * 2.6)), u * 3, 2.4 + Math.sin(u * 3) * .3]; beam(prev, p, .07, P.deep); prev = p; }
    sph(prev[0], prev[1] + .2, prev[2], .2, .32, P.orange, 6, 3, 2);
  }
  box(-.9, 0, -.25, .9, .9, -.15, P.deep);
  win(-.8, 2.2, .8, 2.65, 2.45, P.lemon); win(-.7, 2.3, .7, 2.55, 2.46, P.deep);
}
function mailbox() {   // Letters: Porto's red CTT pillar box, by the post office
  at(-.2, .045, 1);
  cyl(0, 1, .45, .45, 0, 1.4, 10, P.red); sph(0, 1.4, 1, .47, .32, P.red, 10, 3);
  win(-.25, 1, .25, 1.07, 1.45, P.ink); win(-.2, .5, .2, .78, 1.45, P.white);
  box(-1.4, -2, -4, 1.4, 3, 0, P.lemon); win(-.9, 0, .9, 1.9, .02, P.red); win(-1.2, 2.25, 1.2, 2.75, .02, P.red);
}
function airfield() {   // the airfield: a strip, a hangar, a windsock
  frameAt(.5, .11, 0);
  for (let x = -7; x < 7; x += 1.6) pad(x, -.1, x + .8, .1, .03, P.white);
  frameAt(.47, .2, Math.PI);
  ext(Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * Math.PI) * 3, Math.sin(i / 8 * Math.PI) * 2.6]), -3, 3, P.zinc);
  win(-1.6, 0, 1.6, 2, 3.02, P.ink);
  frameAt(.6, .06, 0);
  box(-.05, 0, -.05, .05, 3, .05, P.ink); beam([0, 2.9, 0], [1.2, 2.7, 0], .18, P.orange);
}
function yuGarden() {   // the Yu garden: a teahouse with upturned eaves, red columns, over a pond
  at(4.34, .052 + 6.8 / RP, 1);
  pad(-4, -8, 4, -.5, .03, '#2a70b8');
  local(0, 0, -4);
  for (const [x, z] of [[-1.8, -1.4], [1.8, -1.4], [-1.8, 1.4], [1.8, 1.4]]) cyl(x, z, .14, .14, 0, 2, 6, P.red);
  box(-1.7, 1.2, -1.3, 1.7, 2.1, 1.3, P.red);
  loft([-2.8, -2.2, 2.8, 2.2], [-1.4, -.9, 1.4, .9], 2.1, 3, P.slate);
  box(-1.3, 3, -.8, 1.3, 3.6, .8, P.red);
  loft([-2, -1.4, 2, 1.4], [-.4, -.1, .4, .1], 3.6, 4.8, P.slate);
  local(0, 0, 0);
  for (let i = 0; i < 6; i++) box(-3 + i * .9 - .02, 0, -1 - (i & 1) * .6, -3 + (i + 1) * .9, .3, -.6 - (i & 1) * .6, P.stone);
}
function pearl() {   // the Oriental Pearl: three legs, a pink sphere, a smaller one, the spire
  frameAt(4.3, RIV[0] - .09, Math.PI);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; beam([Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], [Math.cos(a) * .5, 7, Math.sin(a) * .5], .3, P.grey); }
  cyl(0, 0, .6, .5, 0, 20, 8, P.grey);
  sph(0, 7, 0, 2.6, 2.6, P.rose, 12, 6); sph(0, 16, 0, 1.6, 1.6, P.rose, 10, 5);
  sph(0, 20.6, 0, .6, .6, P.rose, 8, 4, 2); cyl(0, 0, .15, .03, 21, 27, 5, P.grey);
  for (let k = 0; k < 4; k++) sph(0, 10.4 + k * 1.2, 0, .55, .45, P.magenta, 8, 3, 2);
}
function shanghaiTower() {   // the Shanghai Tower: a glass shaft turning as it rises
  frameAt(4.5, RIV[0] - .14, Math.PI);
  for (let i = 0; i < 14; i++) { local(0, 0, 0, i * .12); const r = lerp(3, 1.6, i / 14); cyl(0, 0, r, r * .97, i * 2.4, (i + 1) * 2.4, 6, i % 2 ? P.sky : '#7fb4ec', i % 3 === 0 ? 1 : 0); }
  local(0, 0, 0, 1.7); loft([-1.4, -1.4, 1.4, 1.4], [-.6, -.6, .3, .3], 33.6, 36, P.sky);
  local(0, 0, 0);
}
function swfc() {   // the "bottle opener": a tapering slab with a hole at the top
  frameAt(4.56, RIV[0] - .2, Math.PI);
  loft([-2.4, -1.6, 2.4, 1.6], [-1.4, -.4, 1.4, .4], -1, 24, P.slate);
  loft([-1.4, -.4, -.6, .4], [-1.1, -.2, -.5, .2], 24, 28.5, P.slate); loft([.6, -.4, 1.4, .4], [.5, -.2, 1.1, .2], 24, 28.5, P.slate);
  box(-1.1, 28.5, -.3, 1.1, 29.4, .3, P.slate);
  for (let y = 1; y < 23; y += 1.1) win(-2.3 + y * .04, y, 2.3 - y * .04, y + .5, 1.62 - y * .05, '#9ec6f0', ih(y * 9, 1, 3) < .5 ? 1 : 0);
}
function jinMao() {   // Jin Mao: a pagoda in steel, its tiers getting shorter
  frameAt(4.42, RIV[0] - .17, Math.PI);
  let y = -1, r = 2.2;
  for (let i = 0; i < 11; i++) { const h = lerp(3.4, 1, i / 11); loft([-r, -r, r, r], [-r * .94, -r * .94, r * .94, r * .94], y, y + h, i % 2 ? P.grey : '#b8b0c8', i % 3 === 1 ? 1 : 0); y += h; r *= .9; }
  cyl(0, 0, r, .05, y, y + 4, 4, P.grey);
}
function fortLagarteira() {   // Âncora's little fort on the beach: a low square of granite, a watchtower
  frameAt(-1.24, .09, 0);
  box(-2.6, -1, -2.6, 2.6, 1.5, 2.6, P.granite);
  for (let x = -2.4; x < 2.5; x += .7) box(x, 1.5, 2.3, x + .35, 1.9, 2.6, P.granite);
  cyl(2.6, 2.6, .55, .55, 0, 2.6, 8, P.granite); cyl(2.6, 2.6, .65, 0, 2.6, 3.4, 8, P.terra);
}
const VIA = .052 + (4.9 + 1.4 + 4.9 + 1.7) / RP;   // the lane where line 2 runs overhead, behind the second row
function viaduct() {   // Paris's overhead métro: stone piers, an iron deck
  for (let th = 1.4; th < 3.55; th += 3 / RP) { at(th, VIA, 1); box(-.35, -1, -.5, .35, 3, .5, P.stone); }
  for (let th = 1.4; th < 3.55; th += 1.5 / RP) { at(th, VIA, 1); box(-.8, 3, -.85, .8, 3.35, .85, P.deep); }
}

// ---- the street: lamps, trees, quay walls, feast strings ---------------------------------------------

function streetLife() {
  for (const [th0, th1, d] of DIST) {
    if (d === 'savanna' || d === 'air') continue;
    const step = d === 'paris' ? 4.2 : 5;
    for (let th = th0 + .03; th < th1 - .02; th += step / RP) {
      for (const [ph, side] of [[.046, 1], [-.068, -1]]) {
        at(th, ph, side);
        if (d === 'paris') { cyl(0, 0, .09, .06, 0, 2.6, 6, P.deep); box(-.16, 2.6, -.16, .16, 3, .16, '#f8e8a0', 2); cyl(0, 0, .22, 0, 3, 3.25, 4, P.deep); }
        else if (d === 'shanghai') { cyl(0, 0, .07, .07, 0, 2.6, 5, P.ink); sph(0, 2.75, 0, .22, .28, P.red, 6, 3, 2); }
        else { cyl(0, 0, .07, .05, 0, 2.5, 5, P.ink); box(-.12, 2.5, -.12, .12, 2.8, .12, '#f8e8a0', 2); }
      }
      if ((d === 'paris' || d === 'shanghai' || d === 'ozoir') && ih(th * 1000, 3, 3) < .9) TREES.push([th + 2 / RP, -.058, 'plane', th * 1000 | 0, 1.1, 0, 0, 1]);
      if ((d === 'ancora' || d === 'viana') && ih(th * 1000, 4, 3) < .7) TREES.push([th + 2 / RP, -.06, 'palm', th * 1000 | 0, 1, 0, 0, 1]);
    }
    if (d === 'ancora') continue;
    for (const ph of [RIV[1] + .002, RIV[0] - .002]) for (let th = th0; th < th1; th += 1.2 / RP) {   // the quay parapets
      at(th, ph, ph > RIVC ? -1 : 1); box(-.62, -1.5, -.15, .62, .5, .15, d === 'paris' ? P.stone : P.granite);
    }
    if (d === 'paris') for (let th = th0 + .05; th < th1 - .05; th += 2.4 / RP) {   // the bouquinistes' green boxes on the parapet
      if (ih(th * 999, 1, 2) < .5) continue;
      at(th, RIV[1] + .004, 1); box(-.5, .5, -.18, .5, .85, .18, P.deep); loft([-.5, -.18, .5, .18], [-.5, -.05, .5, .05], .85, .98, P.deep);
    }
  }
  for (let th = .72; th < 1.33; th += 1 / RP) { frameAt(th, RIV[0] - .012, 0); pad(-.55, -.6, .55, .6, .02, '#8a7a70'); }   // the RER E's track
  if (FEST.noel) {   // a Christmas tree on Ozoir's roundabout
    frameAt(.95, -.01, 0);
    cyl(0, 0, 1.1, 1.1, 0, .3, 10, '#7fb85a');
    for (let i = 0; i < 4; i++) cyl(0, 0, 1 - i * .2, .15, .3 + i * .9, 1.6 + i * .9, 7, P.deep);
    NOOUT = true;
    for (let i = 0; i < 24; i++) { const a = i * 2.4, y = .5 + (i % 12) * .3, r = 1 - y / 4.5; sph(Math.cos(a) * r, y, Math.sin(a) * r, .08, .08, pick(i, [P.gold, P.red, P.white]), 4, 2, 2); }
    sph(0, 4.5, 0, .2, .2, P.gold, 5, 2, 2);
    NOOUT = false;
  }
}
function garlands() {   // feast strings across the main street, by the date
  const sets = [];
  if (FEST.noel) sets.push([.7, 3.6, 'lights']);
  if (FEST.joao) sets.push([-.45, .35, 'flags']);
  if (FEST.quatorze) sets.push([1.35, 3.6, 'tricolore']);
  sets.push([4.15, 4.783, 'lanterns']);   // Shanghai keeps its lanterns all year
  for (const [a0, a1, kind] of sets) for (let th = a0 + .04; th < a1 - .02; th += 3.4 / RP) {
    if (distOf(th) === 'savanna' || distOf(th) === 'air') continue;
    frameAt(th, 0, Math.PI / 2);
    const L = .05 * RP, n = kind === 'lanterns' ? 6 : 14;
    NOOUT = kind !== 'lanterns';
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = (u - .5) * L * 2.05, y = 3.3 - Math.sin(u * Math.PI) * .7;
      const col = kind === 'tricolore' ? [P.blue, P.white, P.red][i % 3] : kind === 'flags' ? pick(i + th * 99, [P.red, P.gold, P.azul, P.green, P.rose])
        : kind === 'lanterns' ? P.red : pick(i, [P.gold, P.white, P.gold, P.rose]);
      if (kind === 'lights') sph(x, y, 0, .045, .045, col, 4, 2, 2);
      else if (kind === 'lanterns') sph(x, y - .3, 0, .2, .26, col, 6, 3, 2);
      else win(x - .12, y - .35, x + .12, y, 0, col);
    }
    NOOUT = false;
  }
}

for (const [f, l] of [[ancoraHouse, 'A fisherman’s house'], [vianaHouse, 'A granite house'], [portoHouse, 'A house on the Ribeira'], [gaiaLodge, 'A port wine lodge'],
  [haussmann, 'A Haussmann building'], [pavillon, 'A pavillon'], [shikumen, 'A shikumen'], [deco, 'An Art Deco block'], [pudong, 'A tower in Pudong'], [oz70, 'A 1970s block']]) LBL.set(f, l);
for (const f of [portoHouse, haussmann, shikumen, pavillon, vianaHouse, ancoraHouse]) FOREIGN.push([f, LBL.get(f)]);

// ---- the whole town, generated once ---------------------------------------------------------------------

function buildTown() {
  const r = (th, hw, side, r0, r1) => RES.push({ th, hw, side, r0, r1 });
  r(-.865, 7, 1, 0, 1); r(.26, 3.6, 1, 0, 0); r(-.06, 3.5, 1, 3, 3); r(.17, 3.5, 1, 3, 3); r(.08, 4, -1, 1, 2); r(.8, 3.2, 1, 0, 0);
  r(1.28, 3.8, 1, 0, 0); r(1.05, 3.4, 1, 0, 0); r(2.0, 6, 1, 2, 2); r(-.74, 5, 1, 2, 2); r(2.26, 6.5, -1, 0, 3); r(2.95, 4, -1, 0, 1); r(4.34, 4.4, 1, 1, 2);
  r(4.3, 3.4, -1, 0, 2); r(4.42, 2.8, -1, 0, 2); r(4.5, 3.4, -1, 0, 2); r(4.56, 2.8, -1, 0, 2); r(-.2, 1.6, 1, 0, 0);
  r(3.42, 9.5, -1, 1, 2); r(-.3, 9, 1, 1, 3); r(4.62, 9.5, 1, 1, 3);   // the round places
  street(-1.5, -.95, -1, [4, 4], [2.6, 1.2], ancoraHouse, 5);
  street(-.95, -.45, 1, [4.2, 4.2, 4.2], [3, 1.4], vianaHouse);
  street(-.95, -.45, -1, [4, 4], [3, 1.4], vianaHouse);
  street(-.45, .35, 1, [3, 3, 3, 3], [2.2, 1], portoHouse, 8);
  street(-.45, .35, -1, [7], [7, 4], gaiaLodge, 3);
  street(-.45, .35, -1, [7, 3, 3], [2.4, 1], (w, d, s, k) => k && portoHouse(w, d, s, 4), 7, 'A house in Gaia');
  street(.68, 1.35, 1, [6, 6, 6], [4.2, 1.6], (w, d, s, k) => (k === 0 && ih(s, 2, 9) < .25 ? oz70 : pavillon)(w, d, s), 6, 'A house in Ozoir');
  street(.68, 1.35, -1, [6, 6], [4.2, 1.6], pavillon);
  street(1.35, 3.6, 1, [4.9, [4.9, 3.4], 4.9], [3.8, 2.2], haussmann, 7);
  street(1.35, 3.6, -1, [4.9, 4.9, 4.9], [3.8, 2.2], haussmann, 7);
  let bi = 0;
  street(4.15, 4.783, 1, [5.4], [5, 3], (w, d, s) => bund(w, d, s, bi++), 99, 'A bank on the Bund');
  street(4.15, 4.783, 1, [5.4, 5.4, 5.4], [3, 3], (w, d, s, k) => k && (k > 1 ? deco : shikumen)(w, d, s), 5, 'A lane house, or a 1930s block');
  rond(3.42, -.35, 5.6, 9, haussmann, 'A Haussmann building on the place', () => {   // a Bastille: the column and its gilded genius
    cyl(0, 0, 1.3, 1.3, 0, .9, 10, P.stone); cyl(0, 0, .38, .3, .9, 10, 10, '#4f6a58'); sph(0, 10.5, 0, .35, .6, P.gold, 6, 3, 2);
  });
  rond(-.3, .21, 5, 8, portoHouse, 'A house on the praça', () => {   // a fountain and a statue
    cyl(0, 0, 2, 2, 0, .5, 12, P.granite); cyl(0, 0, 1.75, 1.75, .3, .52, 12, '#7fb8e8'); box(-.4, .5, -.4, .4, 3.4, .4, P.granite); sph(0, 3.9, 0, .4, .6, '#4f6a58', 6, 3);
  });
  rond(4.62, .3, 5.6, 9, deco, 'An Art Deco block on the square', () => {   // a round pavilion, red columns
    cyl(0, 0, 1.8, 1.8, 0, .4, 12, P.stone); for (let i = 0; i < 6; i++) cyl(Math.cos(i * 1.047) * 1.4, Math.sin(i * 1.047) * 1.4, .12, .12, .4, 2.6, 6, P.red);
    cyl(0, 0, 2.5, .2, 2.6, 3.9, 8, P.deep); sph(0, 4, 0, .2, .3, P.gold, 5, 2, 2);
  });
  street(4.15, 4.783, -1, [7, 7], [5, 2], pudong, 3);
  HS = 1.3;
  santaLuzia(); fort(); eiffelBridge(); luisBridge(); clerigos(); se(); carmo(); serraPilar(); church(); mairie(); home();
  eiffel(); sacreCoeur(); notreDame(); kiosk(); guimard(); mailbox(); airfield(); yuGarden(); pearl(); shanghaiTower(); swfc(); jinMao();
  fortLagarteira();
  HS = 1;
  birHakeim(); stoneBridge(2.7); stoneBridge(3.25, true); gardenBridge(); viaduct();
  streetLife(); garlands();
  for (let i = 0; i < 5000; i++) {   // inside the ring: acacias in the savanna, palms on the beach, trees by the airfield
    const th = ih(i, 1, 13) * TAU, ph = lerp(-.3, .32, ih(i, 2, 13)), d = distOf(th), e = EDGE[d];
    if (ph > e.n - .01 || ph < e.s + .01 || (ph > -.2 && ph < .06)) continue;
    if (d === 'savanna' && ih(i, 3, 13) < .5) TREES.push([th, ph, 'acacia', i, .9 + ih(i, 4, 13) * .6, 0, 0, 1]);
    if (d === 'ancora' && ph < .11 && ih(i, 3, 13) < .5) TREES.push([th, ph, 'palm', i, 1, 0, 0, 1]);
    if (d === 'air' && (ph > .2 || ph < 0) && ih(i, 3, 13) < .5) TREES.push([th, ph, ih(i, 5, 13) < .4 ? 'pine' : 'round', i, .9, 0, 0, 1]);
  }
}

// ---- the rest of the planet: off the ring every patch is a neighbourhood with its own grid, angle and style ----
// A Voronoi of ~100 seeds (a jittered Fibonacci sphere) covers the caps; each cell is a quarter, a wood, fields,
// a lake or one set piece. The ring's edges are widened and softened so nothing built off it touches the town.

const NE = 720, EN = new Float32Array(NE), ES = new Float32Array(NE);
let CAPS = false;   // on once the ring is built: Hgt and the ground then know the caps
function edges() {
  for (let i = 0; i < NE; i++) { const e = EDGE[distOf(i / NE * TAU - Math.PI)]; EN[i] = e.n; ES[i] = e.s; }
  for (const [A, sg] of [[EN, 1], [ES, -1]]) {   // max-filter ±10 samples, then a box blur of ±12
    const M = A.map((_, i) => { let m = -9; for (let k = -10; k <= 10; k++) m = Math.max(m, sg * A[(i + k + NE) % NE]); return sg * m; });
    for (let i = 0; i < NE; i++) { let s = 0; for (let k = -12; k <= 12; k++) s += M[(i + k + NE) % NE]; A[i] = s / 25; }
  }
}
const edgeAt = (A, th) => { const u = ((th + Math.PI) / TAU % 1 + 1) % 1 * NE, i = Math.floor(u) % NE; return lerp(A[i], A[(i + 1) % NE], u - Math.floor(u)); };
const offRing = (th, ph, m = 0) => ph > edgeAt(EN, th) + m || ph < edgeAt(ES, th) - m;
const capK = (th, ph) => Math.max(smooth(edgeAt(EN, th) + .01, edgeAt(EN, th) + .12, ph), smooth(edgeAt(ES, th) - .01, edgeAt(ES, th) - .12, ph));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const uvec = (th, ph) => [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)];
const toTP = v => [Math.atan2(v[0], v[2]), Math.asin(clamp(v[1], -1, 1))];

// the built styles: [builder, lot width (min, spread), depth, street, pavement]
const STY = {
  porto: [portoHouse, [2.2, 1], 3, 1.3, '#c8a890'], viana: [vianaHouse, [3, 1.4], 4.2, 1.5, '#d6c2a8'], ancora: [ancoraHouse, [2.6, 1.2], 4, 1.4, '#e8d4a8'],
  paris: [haussmann, [3.8, 2.2], 4.9, 2.4, '#d6c2a8'], ozoir: [pavillon, [4.2, 1.6], 6, 1.6, '#8cc060'], lane: [shikumen, [3, 1], 5.4, 1.3, '#a89cb0'],
  deco: [deco, [3.4, 2], 5.4, 2.2, '#b8a8b8'], pudong: [pudong, [5, 2], 7, 3, '#9c94b0'], oz70: [oz70, [4.2, 1.6], 6, 2, '#c4b8a8'], gaia: [gaiaLodge, [6, 4], 7, 2.4, '#c8a890'],
  mix: [null, [2.6, 2.4], 5, 1.8, '#c9b49e'], mont: [portoHouse, [2.2, .9], 3, 1.1, '#c8a890'],
};
const QR = 34;   // a quarter's grid reaches ±QR from its seed (cells are ~15 across)
const MIXB = [portoHouse, haussmann, vianaHouse, ancoraHouse, shikumen, deco, oz70, pavillon];
const SPECIAL = ['collider', 'jussieu', 'fair', 'port', 'stadium', 'cemetery', 'observatory', 'windmills', 'railyard', 'pagoda',
  'lake', 'lake', 'lake', 'paddy', 'peak', 'peak', 'vines', 'vines'];
const BUILT = ['porto', 'paris', 'paris', 'ozoir', 'lane', 'deco', 'pudong', 'viana', 'ancora', 'mix', 'mix', 'mix', 'oz70', 'gaia', 'porto', 'paris'];
const NATURE = ['forest', 'forest', 'fields', 'fields', 'savanna', 'vines'];
const CELLS = [], PEAKS = [];
let CV = null;   // the seeds, flat (x, y, z), for cellOf
function cellsInit() {
  const add = (th, ph, kind) => {
    const [U, E, N] = frame(th, ph), i = CELLS.length, rot = ih(i, 7, 51) * TAU;
    const A = [0, 1, 2].map(k => E[k] * Math.cos(rot) + N[k] * Math.sin(rot)), B = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
    CELLS.push({ i, th, ph, U, A, B, rot, kind, h0: 0 });
  };
  add(0, Math.PI / 2 - .02, 'mont'); add(2.4, -Math.PI / 2 + .02, 'pudong');   // a hill town on the north pole; towers hanging off the south
  const n = 104, ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = clamp(1 - 2 * (i + .5) / n + (ih(i, 2, 51) - .5) * .03, -.985, .985), th = wrapA(i * ga + (ih(i, 1, 51) - .5) * .5), ph = Math.asin(y);
    if (!offRing(th, ph, .05) || Math.abs(ph) > 1.25) continue;
    add(th, ph, null);
  }
  const order = CELLS.slice(2).sort((a, b) => ih(a.i, 3, 52) - ih(b.i, 3, 52));
  order.forEach((c, k) => { c.kind = k < SPECIAL.length ? SPECIAL[k] : ih(c.i, 4, 52) < .66 ? pick(c.i * 7 + 1, BUILT) : pick(c.i * 5 + 2, NATURE); });
  CV = new Float64Array(CELLS.length * 3);
  CELLS.forEach((c, i) => CV.set(c.U, i * 3));
  PEAKS.push({ v: uvec(0, Math.PI / 2), h: 8, r: .2 });
  for (const c of CELLS) if (c.kind === 'peak') PEAKS.push({ v: c.U, h: 7 + ih(c.i, 5, 52) * 4, r: .15 });
  CAPS = true;
  for (const c of CELLS) c.h0 = capHgt(c.U, false);
}
function cellOf(v) {
  let b = 0, bd = -2;
  for (let i = 0, n = CELLS.length; i < n; i++) { const d = v[0] * CV[i * 3] + v[1] * CV[i * 3 + 1] + v[2] * CV[i * 3 + 2]; if (d > bd) { bd = d; b = i; } }
  return b;
}
const cellPt = (c, u, w) => { const p = [0, 1, 2].map(k => c.U[k] * RP + c.A[k] * u + c.B[k] * w), l = Math.hypot(...p); return p.map(x => x / l); };
const NAT = { forest: 1, fields: 1, savanna: 1, vines: 1 };
function capHgt(v, flat = true) {   // the caps' ground, above RP: rolling hills, peaks, and what each cell does to them
  const [x, y, z] = v;
  let h = .9 + .8 * Math.sin(x * 4.1 + 1.3) * Math.sin(y * 3.7 + .4) * Math.sin(z * 4.4 + 2.2) + .45 * Math.sin(x * 9.3 - z * 7.1 + y * 5);
  for (const p of PEAKS) { const d = Math.acos(clamp(dot3(v, p.v), -1, 1)) / p.r; if (d < 3) h += p.h * Math.exp(-d * d); }
  if (!flat) return h;
  const c = CELLS[cellOf(v)], u = RP * dot3(v, c.A), w = RP * dot3(v, c.B), rr = Math.hypot(u, w);
  switch (c.kind) {
    case 'lake': return lerp(h, -1.8, smooth(10, 7.5, rr));
    case 'paddy': { const inn = ((u % 3.4) + 3.4) % 3.4 < 2.8 && ((w % 3.4) + 3.4) % 3.4 < 2.8; return rr < 12 ? (inn ? -1.8 : .25) : h; }
    case 'vines': return Math.floor(h * 2.2 / .55) * .55;
    case 'port': return u < -2 && rr < 16 ? -1.8 : lerp(h, c.h0, smooth(16, 10, rr));
    case 'peak': case 'mont': return h;
    default: return NAT[c.kind] || STY[c.kind] ? h : lerp(h, c.h0, smooth(15, 10, rr));
  }
}
function capCol(v, h) {
  const c = CELLS[cellOf(v)], u = RP * dot3(v, c.A), w = RP * dot3(v, c.B), s = ih(Math.floor(u / 6), Math.floor(w / 6), c.i + 9);
  if (h < -1) return rgb('#5a6a9a');
  if (h > 8.4) return rgb('#f4f0f4');   // snow on the peaks
  const st = STY[c.kind];
  if (st) { const per = st[3] + 2 * st[2], m = ((w + QR) % per + per) % per; return rgb(m < st[3] ? '#7a6e86' : st[4]); }
  switch (c.kind) {
    case 'forest': return mixH('#3f8a4a', '#2c6e46', s);
    case 'fields': { const k = ih(Math.floor(u / 5), Math.floor(w / 4), c.i); return mixH(pick(k * 1e4 | 0, ['#a8cc48', '#e8c050', '#c8a860', '#79b84c', '#d8a050', '#9a88c8', '#e0d070']), '#6a5a40', ((u * 3 % 2) + 2) % 2 < .25 ? .25 : 0); }
    case 'vines': return ((w * 1.6 % 2) + 2) % 2 < 1.1 ? rgb('#6a9a38') : rgb('#b08a5a');
    case 'savanna': return mixH('#e0b050', '#c89040', s);
    case 'peak': return h > 5.5 ? mixH('#9a8c98', '#b8acb4', s) : mixH('#8fbf58', '#7aa848', s);
    case 'lake': return rgb(h < .2 ? '#e8d4a0' : '#8fbf58');
    case 'paddy': return rgb('#7fb050');
    case 'port': return rgb(Math.abs(u + 2) < .6 ? '#8a7f9a' : '#9a96a8');
    case 'stadium': return rgb(Math.hypot(u / 1.4, w) < 6 ? '#4f9a48' : '#c4b0a4');
    case 'cemetery': return rgb(Math.abs(u % 4) < .5 || Math.abs(w % 4) < .5 ? '#d6c2a8' : '#8fae6a');
    case 'railyard': return rgb(Math.abs(w) < 8 ? '#6c6278' : '#c4b0a4');
    case 'fair': return rgb(s < .5 ? '#d6c2a8' : '#e2c890');
    default: return rgb(Math.abs(u) < 1.2 || Math.abs(w) < 1.2 ? '#c9b49e' : '#8fbf58');
  }
}
function lotFrame(th, ph, X, yaw) {   // a frame at (θ, φ) whose x axis is X (a tangent from elsewhere, projected), turned by yaw
  const [, E, N] = frame(th, ph);
  frameAt(th, ph, Math.atan2(dot3(X, N), dot3(X, E)) + yaw);
}
function quarter(c) {   // rows of lots back to back between streets, on the cell's own grid; the chaos is in the details
  const [b0, lot, d, S] = STY[c.kind], per = S + 2 * d, R = QR, wild = c.kind === 'mix' || ih(c.i, 6, 53) < .35;
  const ok = (u, w) => { const v = cellPt(c, u, w), [th, ph] = toTP(v); return cellOf(v) === c.i && offRing(th, ph, .012) && (c.kind !== 'mont' || Math.hypot(u, w) > 5); };
  for (let w0 = -R; w0 < R; w0 += per) for (const side of [-1, 1]) {
    const wf = side < 0 ? w0 + S : w0 + per;   // the front line; the lot runs back from it, away from its street
    let u = -R + ih(c.i, w0 * 7 | 0, 54) * 3, n = 0;
    while (u < R) {
      const s = SEED++, wd = lot[0] + ih(s, 9, 9) * lot[1], uc = u + wd / 2, wb = wf - side * d;
      u += wd; if (++n % (5 + (c.i % 4)) === 0) u += 1.9;
      if (!(ok(uc, (wf + wb) / 2) && ok(u - wd, wf) && ok(u, wf) && ok(u - wd, wb) && ok(u, wb))) continue;
      if (ih(s, 12, 9) < .04) continue;   // a gap
      const [th, ph] = toTP(cellPt(c, uc, wf));
      lotFrame(th, ph, side > 0 ? c.A : c.A.map(x => -x), (ih(s, 22, 3) - .5) * (wild ? .45 : .08));
      th_ = th; ph_ = ph;
      if (ih(s, 13, 9) < (wild ? .12 : .06)) { HS = 1; clearing(wd, d, s, c.kind === 'ozoir' ? 'ozoir' : 'x'); continue; }
      let b = b0, lb = LBL.get(b0);
      if (!b || ih(s, 24, 3) < (wild ? .25 : .05)) { b = MIXB[ih(s, 25, 3) * MIXB.length | 0]; lb = `${LBL.get(b)}, out of place`; }
      const r = ih(s, 23, 3);
      HS = (c.kind === 'pudong' ? 1 : 1.55) * (r < .12 ? .6 : r > .9 ? 1.45 : 1) * (r > .985 && c.kind !== 'pudong' ? 2.2 : 1);
      const n0 = built();
      b(wd, d, s, 1 + (ih(s, 26, 3) * 3 | 0)); HS = 1;
      if (built() > n0) LOTS.push({ th, ph, label: lb, city: cityAt(th).id, side: 1 });
      occupy(c, u - wd, Math.min(wf, wb), u, Math.max(wf, wb));
    }
  }
}
const OCC = new Set();   // what the caps already hold, on a 2-unit grid: the filler goes only where it is empty
const occKey = v => (Math.floor(v[0] * RP / 2) + 64) * 16384 + (Math.floor(v[1] * RP / 2) + 64) * 128 + Math.floor(v[2] * RP / 2) + 64;
function occupy(c, u0, w0, u1, w1) { for (let u = u0; u <= u1 + .01; u += 1.5) for (let w = w0; w <= w1 + .01; w += 1.5) OCC.add(occKey(cellPt(c, u, w))); }
function toLocal(p) { const d = [p[0] - O[0], p[1] - O[1], p[2] - O[2]]; return [dot3(d, X), dot3(d, Y), dot3(d, Z)]; }
function setPiece(c, fn, label) {   // a set piece at the cell's centre, on its own grid
  frameAt(c.th, c.ph, c.rot); HS = 1; fn(c); HS = 1; occupy(c, -14, -14, 14, 14);
  LOTS.push({ th: c.th, ph: c.ph, label, city: cityAt(c.th).id, side: 1 });
}
function stripes(x, z, r0, r1, y0, y1, n, c1, c2) {   // a cone or drum in alternating colours (tents, carousels)
  CEN = W(x, (y0 + y1) / 2, z);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = (i + 1) / n * TAU, col = i % 2 ? c1 : c2;
    poly([W(x + r0 * Math.cos(a), y0, z + r0 * Math.sin(a)), W(x + r0 * Math.cos(b), y0, z + r0 * Math.sin(b)), W(x + r1 * Math.cos(b), y1, z + r1 * Math.sin(b)), W(x + r1 * Math.cos(a), y1, z + r1 * Math.sin(a))], col);
  }
}
const SETS = {
  collider: [c => {   // a ring of magnets in the grass, a detector like an onion, the control hall
    const R = 11, n = 44;
    for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + .8) / n * TAU; beam([R * Math.cos(a0), .6, R * Math.sin(a0)], [R * Math.cos(a1), .6, R * Math.sin(a1)], .5, i % 4 ? P.azul : P.gold); }
    for (let k = 0; k < 4; k++) cyl(R, 0, 3 - k * .55, 3 - k * .55, k * .25, 5.2 - k * .4, 14, [P.red, P.gold, P.azul, P.lime][k]);
    for (let k = 0; k < 6; k++) beam([R - 3.1, .3 + k * .8, -3.1], [R - 3.1, .3 + k * .8, 3.1], .12, P.ink);
    box(-4, 0, -3, 4, 2.6, 3, P.white); windows(8, .4, 2, 1, { z: 3, bays: 6, seed: c.i, lit: .7 }); box(-1, 2.6, -1, 1, 4.2, 1, P.grey);
    cyl(-6, -6, 1.4, 1.4, 0, 5, 10, P.white); cyl(-6, -6, 1.5, .2, 5, 6, 10, P.zinc);
  }, 'A particle accelerator'],
  jussieu: [() => {   // Jussieu: a grid of blocks on pilotis, the Zamansky tower in the middle
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      if (!i && !j) continue;
      const x = i * 5.2, z = j * 5.2;
      for (const [px, pz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) box(x + px - .15, 0, z + pz - .15, x + px + .15, 1.4, z + pz + .15, P.grey);
      box(x - 2.2, 1.4, z - 2.2, x + 2.2, 4.4, z + 2.2, '#c8c0c8');
      for (let f = 0; f < 3; f++) win(x - 2.1, 1.7 + f, x + 2.1, 2.3 + f, z + 2.22, P.glass, ih(i, j * 3 + f, 55) < .5 ? 1 : 0);
    }
    box(-2, 0, -2, 2, 22, 2, P.slate);
    for (let y = 1; y < 22; y += 1.2) win(-1.9, y, 1.9, y + .7, 2.02, ih(y * 9, 1, 56) < .4 ? P.gold : P.glass, 1);
    box(-2.2, 22, -2.2, 2.2, 23, 2.2, P.white);
  }, 'Jussieu, Sorbonne'],
  fair: [c => {   // a fair: a big wheel, a carousel, a big top, stalls
    const cx = -6, cy = 9, R = 7, n = 16, P2 = i => [cx + R * Math.cos(i / n * TAU + .2), cy + R * Math.sin(i / n * TAU + .2), 0];
    for (let i = 0; i < n; i++) {
      const p = P2(i); beam(p, P2(i + 1), .16, P.red); beam([cx, cy, 0], p, .05, P.white);
      box(p[0] - .45, p[1] - 1.3, -.45, p[0] + .45, p[1] - .35, .45, pick(i + c.i, [P.gold, P.azul, P.mint, P.rose, P.lime]));
    }
    for (const sz of [-1.6, 1.6]) for (const sx of [-3.5, 3.5]) beam([cx + sx, 0, sz], [cx, cy, 0], .2, P.white);
    cyl(5, -4, 2.6, 2.6, 0, .5, 14, P.gold); for (let i = 0; i < 8; i++) beam([5 + 2.2 * Math.cos(i * .785), .5, -4 + 2.2 * Math.sin(i * .785)], [5 + 2.2 * Math.cos(i * .785), 2.8, -4 + 2.2 * Math.sin(i * .785)], .06, P.gold);
    stripes(5, -4, 3, 0, 2.8, 4.6, 14, P.red, P.white);
    stripes(4, 6, 4.5, 4.5, 0, 2.6, 16, P.red, P.gold); stripes(4, 6, 4.8, 0, 2.6, 6.5, 16, P.red, P.gold); cyl(4, 6, .08, .08, 6.5, 8, 4, P.ink);
    for (let i = 0; i < 5; i++) { const x = -9 + i * 2.2; box(x, 0, 7, x + 1.6, 1.2, 8.4, P.white); loft([x - .2, 6.8, x + 1.8, 8.6], [x - .2, 7.6, x + 1.8, 8.6], 1.2, 1.9, pick(i, [P.red, P.azul, P.green, P.gold])); }
  }, 'A fair'],
  port: [c => {   // a container port: gantry cranes over the basin, stacked boxes, a ship
    for (let k = 0; k < 4; k++) {
      const z = -9 + k * 5.5;
      for (const [x, dz] of [[-1.2, -1], [2, -1], [-1.2, 1], [2, 1]]) beam([x, 0, z + dz], [x, 7, z + dz], .18, k % 2 ? P.red : P.azul);
      beam([-9, 7.2, z], [5, 7.2, z], .3, k % 2 ? P.red : P.azul); box(-.8, 7.4, z - .7, 1.6, 8.6, z + .7, P.white);
    }
    for (let x = 4; x < 14; x += 2.7) for (let z = -12; z < 12; z += 1.25) {
      const hh = 1 + (ih(x * 9, z * 9, 57) * 4 | 0);
      for (let y = 0; y < hh; y++) box(x, y * 1.05, z, x + 2.5, y * 1.05 + 1, z + 1.1, pick((x * 31 + z * 7 + y * 3) | 0, [P.red, P.azul, P.gold, P.teal, P.orange, P.deep, P.rose, P.white]));
    }
    const y0 = WATER - Hgt(c.th, c.ph) + .1;
    loft([-11, -9, -6, 9], [-12, -10, -5, 10], y0 - .6, y0 + 1.6, P.ink); box(-11, y0 + 1.6, 6, -6, y0 + 4.4, 9, P.white);
    for (let z = -8; z < 5; z += 1.2) for (let y = 0; y < 2; y++) box(-10.6, y0 + 1.6 + y * 1.05, z, -6.4, y0 + 2.6 + y * 1.05, z + 1.1, pick((z * 5 + y) | 0, [P.red, P.gold, P.azul, P.mint]));
  }, 'A container port'],
  stadium: [() => {   // a stadium: blue stands round an oval, floodlights
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, b = (i + 1) / n * TAU, e = (r, y, t) => W(r * 1.4 * Math.cos(t), y, r * Math.sin(t));
      const q4 = [e(6.4, .1, a), e(6.4, .1, b), e(10.5, 4.2, b), e(10.5, 4.2, a)], m = W(0, 12, 0), ce = q4.reduce((s, p) => s.map((v, k) => v + p[k] / 4), [0, 0, 0]);
      poly(q4, i % 7 ? P.azul : P.white, 0, [m[0] - ce[0], m[1] - ce[1], m[2] - ce[2]]);
      CEN = W(0, 2, 0); poly([e(10.5, -1, a), e(10.5, -1, b), e(10.5, 4.2, b), e(10.5, 4.2, a)], P.white);
      CEN = W(0, 2, 0); poly([e(10.5, 4.2, a), e(10.5, 4.2, b), e(11.5, 5.6, b), e(11.5, 5.6, a)], P.zinc);
    }
    pad(-.05, -6, .05, 6, .05, P.white);
    for (const [x, z] of [[-15, -10], [15, -10], [-15, 10], [15, 10]]) { beam([x, 0, z], [x * .9, 10, z * .9], .2, P.grey); box(x * .9 - 1, 10, z * .9 - .3, x * .9 + 1, 11, z * .9 + .3, P.white, 1); }
  }, 'A stadium'],
  cemetery: [() => {   // Père-Lachaise: tombs in rows, chapels, cypresses
    for (let x = -12; x < 12; x += 1.3) for (let z = -12; z < 12; z += 1.6) {
      if (Math.abs(((x % 4) + 4) % 4) < .7 || Math.abs(((z % 4) + 4) % 4) < .7 || Math.hypot(x, z) > 13) continue;
      const r = ih(x * 7 | 0, z * 7 | 0, 58);
      if (r < .1) { box(x - .5, 0, z - .5, x + .5, 1.6, z + .5, P.granite); gable(x - .5, z - .5, x + .5, z + .5, 1.6, .5, P.granite, .05); }
      else if (r < .2) TREES.push([...toTP(toWorldUnit(x, z)), 'pine', x * 99 + z | 0, .7, 0, 0, 0]);
      else box(x - .35, 0, z - .2, x + .35, .5 + r * .7, z + .2, r < .6 ? P.grey : P.stone);
    }
    box(-2, 0, -2, 2, 3.4, 2, P.stone); gable(-2, -2, 2, 2, 3.4, 1.8, P.slate); cyl(0, 0, .5, 0, 5.2, 7, 6, P.slate);
  }, 'A cemetery'],
  observatory: [() => {   // an observatory: a white dome, radio dishes
    cyl(0, 0, 3.4, 3.4, 0, 3, 16, P.white); sph(0, 3, 0, 3.5, 3.5, P.white, 16, 6); box(-.6, 3.2, -3.6, .6, 6, -2.8, P.ink);
    for (const [x, z] of [[9, -4], [9, 4], [-8, 6], [-8, -6]]) { beam([x, 0, z], [x, 2.6, z], .3, P.grey); cyl(x, z, .4, 3, 2.4, 3.6, 14, P.white); cyl(x, z, .05, .05, 3.2, 5, 4, P.ink); }
  }, 'An observatory'],
  windmills: [c => {   // white round mills, their sails out (the Minho's hills have them)
    for (let k = 0; k < 6; k++) {
      const x = (ih(c.i, k, 59) - .5) * 20, z = (ih(c.i, k + 9, 59) - .5) * 20;
      cyl(x, z, 1.3, 1, 0, 4.2, 10, P.white); cyl(x, z, 1.2, 0, 4.2, 5.6, 10, P.terra); win(x - .3, 0, x + .3, 1.2, z + 1.31, P.azul);
      const hz = z + 1.4, hy = 4.6, sp = k * .4;
      for (let i = 0; i < 4; i++) {
        const a = sp + i * Math.PI / 2, t = [x + 3.6 * Math.cos(a), hy + 3.6 * Math.sin(a)], m = [x + 2.6 * Math.cos(a + .32), hy + 2.6 * Math.sin(a + .32)];
        beam([x, hy, hz], [t[0], t[1], hz], .06, P.bronze);
        ext([[x + .6 * Math.cos(a), hy + .6 * Math.sin(a)], t, m], hz - .03, hz + .03, P.white);
      }
    }
  }, 'Windmills'],
  railyard: [() => {   // a rail yard: tracks, wagons, a roundhouse
    for (let z = -7; z <= 7; z += 2) { pad(-16, z - .5, 16, z - .4, .08, P.ink); pad(-16, z + .4, 16, z + .5, .08, P.ink);
      let x = -15 + ih(z * 9, 1, 60) * 6;
      while (x < 12) { const L = 3 + ih(x * 3 | 0, z, 60) * 2; box(x, .2, z - .6, x + L, 1.5, z + .6, pick((x * 13 + z) | 0, [P.red, P.bronze, P.azul, P.deep, P.ochre, P.grey])); x += L + .4 + (ih(x | 0, z, 61) < .2 ? 4 : 0); }
    }
    for (let i = 0; i < 9; i++) { local(0, 0, 13, i / 9 * Math.PI); box(-1, 0, 4, 1, 2.6, 8, P.brick); gable(-1, 4, 1, 8, 2.6, .8, P.slate, .05); }
    local(0, 0, 0);
  }, 'A rail yard'],
  pagoda: [() => {   // Longhua's pagoda: seven octagonal storeys, flared roofs, bells
    for (let k = 0; k < 7; k++) { const r = 2.6 - k * .25, y = k * 2.1; cyl(0, 0, r, r, y, y + 1.6, 8, k % 2 ? P.red : P.ochre); cyl(0, 0, r + 1.3, r * .6, y + 1.6, y + 2.1, 8, P.slate); }
    cyl(0, 0, .15, .03, 14.7, 18, 5, P.gold);
    box(-6, 0, -9, 6, 2.2, -6, P.red); loft([-6.8, -9.6, 6.8, -5.4], [-6, -7.6, 6, -7.4], 2.2, 3.4, P.slate);
  }, 'A pagoda'],
  peak: [() => {   // a hermitage on the summit
    const h = 0;
    box(-1.3, h - 1, -2, 1.3, h + 2, 2, P.white); gable(-1.3, -2, 1.3, 2, h + 2, 1.1, P.terra); box(-.6, h + 2, 1.4, .6, h + 4.2, 2.4, P.white); cyl(0, 1.9, .5, 0, h + 4.2, h + 5.3, 6, P.terra);
  }, 'A hermitage on the summit'],
  lake: [c => {   // a jetty and a rowing boat
    const y0 = WATER - Hgt(c.th, c.ph) + .15;
    box(5, y0, -.6, 10, y0 + .3, .6, P.bronze);
    loft([-1.2, -.4, 1.2, .4], [-1.5, -.55, 1.5, .55], y0 - .1, y0 + .4, pick(c.i, [P.red, P.azul, P.gold]));
  }, 'A lake'],
  paddy: [() => {}, 'Rice paddies'],
  vines: [() => {   // the quinta over its terraces
    box(-3, -1, -2, 3, 2.2, 2, P.white); hip(-3, -2, 3, 2, 2.2, 1, P.terra); win(-2.8, .2, 2.8, .5, 2.02, P.ochre);
    for (let i = 0; i < 4; i++) win(-2.4 + i * 1.4, .7, -1.8 + i * 1.4, 1.8, 2.02, P.deep);
  }, 'A quinta in the vines'],
};
function toWorldUnit(x, z) { const p = W(x, 0, z), l = Math.hypot(...p); return p.map(v => v / l); }
function lighthouse() {   // on the north pole's hill: a striped tower and its lamp
  const v = uvec(0, Math.PI / 2 - .003), [th, ph] = toTP(v);
  frameAt(th, ph, 0); HS = 1;
  cyl(0, 0, 3, 3, -2, 1, 12, P.granite);
  for (let k = 0; k < 6; k++) cyl(0, 0, 1.4 - k * .08, 1.32 - k * .08, 1 + k * 1.6, 2.6 + k * 1.6, 12, k % 2 ? P.red : P.white);
  cyl(0, 0, 1.3, 1.3, 10.6, 11, 12, P.ink); cyl(0, 0, .8, .8, 11, 12.4, 10, P.lemon, 2); cyl(0, 0, 1, 0, 12.4, 13.6, 10, P.red);
  LOTS.push({ th, ph, label: 'The lighthouse at the top of the world', city: 'ozoir', side: 1 });
}
function pylons() {   // power lines striding over the caps, pylon to pylon
  for (let L = 0; L < 4; L++) {
    const a = uvec(ih(L, 1, 62) * TAU, (ih(L, 2, 62) < .5 ? 1 : -1) * (.6 + ih(L, 3, 62) * .4)), b = uvec(ih(L, 4, 62) * TAU, (ih(L, 5, 62) < .5 ? 1 : -1) * (.6 + ih(L, 6, 62) * .4));
    const ang = Math.acos(clamp(dot3(a, b), -1, 1)), n = Math.max(2, Math.floor(ang * RP / 9));
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, s0 = Math.sin((1 - t) * ang), s1 = Math.sin(t * ang), sn = Math.sin(ang) || 1;
      const v = [0, 1, 2].map(k => (a[k] * s0 + b[k] * s1) / sn), [th, ph] = toTP(v), c = CELLS[cellOf(v)];
      if (!offRing(th, ph, .03) || !(NAT[c.kind] || c.kind === 'paddy')) { prev = null; continue; }
      const nx = [0, 1, 2].map(k => b[k] - a[k]);
      lotFrame(th, ph, nx, Math.PI / 2); HS = 1;
      for (const [x, z] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) beam([x, -.5, z], [x * .2, 7, z * .2], .07, P.grey);
      beam([-2.4, 5.4, 0], [2.4, 5.4, 0], .08, P.grey); beam([-1.8, 6.6, 0], [1.8, 6.6, 0], .08, P.grey);
      const tips = [[-2.3, 5.3, 0], [2.3, 5.3, 0], [-1.7, 6.5, 0], [1.7, 6.5, 0]].map(p => W(...p));
      if (prev) for (let k = 0; k < 4; k++) {   // wires, sagging through a midpoint
        const m = prev[k].map((x, j) => (x + tips[k][j]) / 2), ml = Math.hypot(...m), mm = m.map(x => x / ml * (ml - 1.2));
        beam(toLocal(prev[k]), toLocal(mm), .025, P.ink); beam(toLocal(mm), toLocal(tips[k]), .025, P.ink);
      }
      prev = tips;
    }
  }
}
function balloons() {   // hot-air balloons drifting over the caps (fixed: the planet turns under them anyway)
  for (let i = 0; i < 9; i++) {
    const th = ih(i, 1, 63) * TAU, ph = (ih(i, 2, 63) < .5 ? 1 : -1) * (.5 + ih(i, 3, 63) * .8);
    frameAt(th, ph, 0, RP + 16 + ih(i, 4, 63) * 8); HS = 1;
    const c1 = pick(i, [P.red, P.gold, P.azul, P.magenta, P.lime, P.orange]), c2 = pick(i + 5, [P.white, P.navy, P.lemon, P.teal]);
    for (let k = 0; k < 8; k++) { local(0, 0, 0, k / 8 * TAU); sph(0, 3, 0, 2.2, 2.6, k % 2 ? c1 : c2, 6, 5, 0, 1.1); }   // gores, overlapping
    local(0, 0, 0); cyl(0, 0, 1.1, .5, -.2, .6, 8, c1);
    for (const [x, z] of [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]]) beam([x * 1.5, .6, z * 1.5], [x, -1.4, z], .02, P.ink);
    box(-.5, -2.1, -.5, .5, -1.4, .5, P.bronze);
  }
}
function buildWorld() {
  edges(); cellsInit();
  for (const c of CELLS) {
    if (STY[c.kind]) quarter(c);
    else if (SETS[c.kind]) setPiece(c, SETS[c.kind][0], SETS[c.kind][1]);
    const tr = c.kind === 'forest' ? [.75, ['pine', 'round', 'round']] : c.kind === 'savanna' ? [.25, ['acacia']] : c.kind === 'fields' ? [.06, ['round', 'plane']]
      : c.kind === 'peak' ? [.3, ['pine']] : c.kind === 'lake' ? [.3, ['round', 'pine']] : c.kind === 'ozoir' ? [.1, ['round']] : null;
    if (!tr) continue;
    for (let u = -32; u < 32; u += 2.1) for (let w = -32; w < 32; w += 2.1) {
      const s = SEED++, v = cellPt(c, u + (ih(s, 1, 64) - .5) * 1.6, w + (ih(s, 2, 64) - .5) * 1.6), [th, ph] = toTP(v);
      if (ih(s, 3, 64) > tr[0] || cellOf(v) !== c.i || !offRing(th, ph, .01) || capHgt(v) < .3 || capHgt(v) > 7.5) continue;
      TREES.push([th, ph, pick(s, tr[1]), s, .8 + ih(s, 4, 64) * .7, 0, 0, 0]);
    }
    if (c.kind === 'fields') for (let k = 0; k < 14; k++) {   // hay bales, and a farmhouse
      const v = cellPt(c, (ih(c.i, k, 65) - .5) * 26, (ih(c.i, k + 20, 65) - .5) * 26), [th, ph] = toTP(v);
      if (cellOf(v) !== c.i || !offRing(th, ph, .01)) continue;
      frameAt(th, ph, ih(c.i, k, 66) * TAU); HS = 1;
      if (k === 0) { box(-2, -1, -1.5, 2, 1.8, 1.5, P.cream); gable(-2, -1.5, 2, 1.5, 1.8, 1.2, P.terra); box(2.5, -1, -2, 6, 2.6, 2, P.bronze); gable(2.5, -2, 6, 2, 2.6, 1.2, P.slate); }
      else for (let j = 0; j < 3; j++) { local(j * 1.6, 0, 0, 1.57); cyl(0, 0, .55, .55, -.1, 1, 8, P.gold); local(0, 0, 0); }
    }
  }
  lighthouse(); pylons(); balloons(); filler();
}
const FILLB = [ancoraHouse, pavillon, vianaHouse, shikumen, portoHouse, oz70];
function filler() {   // whatever is left empty between the quarters gets something, at any angle
  const n = 26000, ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), v = [r * Math.sin(i * ga), y, r * Math.cos(i * ga)], [th, ph] = toTP(v);
    if (!offRing(th, ph, .02) || OCC.has(occKey(v))) continue;
    const c = CELLS[cellOf(v)];
    if (NAT[c.kind] || c.kind === 'lake' || c.kind === 'paddy' || capHgt(v) < .2) continue;
    const s = SEED++, k = ih(s, 1, 67), a = ih(s, 2, 67) * TAU;
    frameAt(th, ph, a); HS = 1.3; th_ = th; ph_ = ph;
    if (k < .5) { const b = FILLB[ih(s, 3, 67) * FILLB.length | 0], w = 2.6 + ih(s, 4, 67) * 1.4, n0 = built(); b(w, 3.4, s, 1); if (built() > n0) LOTS.push({ th, ph, label: `${LBL.get(b)}, out of place`, city: cityAt(th).id, side: 1 }); }
    else if (k < .7) for (let j = 0; j < 3; j++) TREES.push([th, ph, pick(s + j, ['round', 'pine', 'plane']), s + j, .8 + ih(s, j, 68) * .6, (ih(s, j, 69) - .5) * 3, (ih(s, j, 70) - .5) * 3, a]);
    else if (k < .82) { const cc = pick(s, [P.red, P.azul, P.lemon, P.mint, P.white, P.ink]); HS = 1; box(-.9, .15, -.4, .9, .6, .4, cc); box(-.5, .6, -.35, .5, .95, .35, cc); win(-.45, .65, .45, .9, .36, P.glass); }
    else if (k < .88) { HS = 1; box(-.7, 0, -.7, .7, 1.8, .7, P.deep); win(-.6, 1.1, .6, 1.6, .71, P.paper); loft([-.9, -.9, .9, .9], [-.2, -.2, .2, .2], 1.8, 2.4, P.deep); }   // a kiosk
    else if (k < .94) { HS = 1; box(-.6, 0, -.6, .6, 1.2, .6, P.stone); sph(0, 1.9, 0, .35, .7, pick(s, ['#4f6a58', P.gold, P.white]), 6, 3); }   // a statue
    else { HS = 1; pad(-1.6, -1.6, 1.6, 1.6, .04, '#86bc5a'); cyl(0, 0, .8, .8, 0, .4, 10, P.granite); cyl(0, 0, .65, .65, .2, .42, 10, '#7fb8e8'); }   // a square, a fountain
    HS = 1;
    for (let du = -1.5; du <= 1.5; du += 1.5) for (let dw = -1.5; dw <= 1.5; dw += 1.5) { const q2 = W(du, 0, dw), l = Math.hypot(...q2); OCC.add(occKey(q2.map(x => x / l))); }
  }
}

// ---- materials: toon light from each longitude's own sun; ink ---------------------------------------------

const NS = 48;
const U_ = { uSun: { value: Array.from({ length: NS }, () => new THREE.Vector4()) }, uFog: { value: new THREE.Color() },
  uFogR: { value: new THREE.Vector2(80, 300) }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uLW: { value: 1.6 },
  uInk: { value: new THREE.Color(P.ink) }, uSkyT: { value: new THREE.Color() }, uSkyB: { value: new THREE.Color() }, uNight: { value: 0 },
  uHov: { value: new THREE.Vector4(0, 1, 0, 0) }, uLean: { value: 0 }, uFut: { value: 0 }, uA: { value: 1 } };
const BEND = `
uniform vec4 uHov; uniform float uLean;
float hov(vec3 w) { return uHov.w * smoothstep(.9992, .99985, dot(normalize(w), uHov.xyz)); }
vec3 bend(vec3 w) {   // the hovered lot rises; with uLean everything high leans toward the viewer (Boccioni's street)
  vec3 U = normalize(w); float h = max(0., length(w) - ${RP}.);
  w += U * hov(w) * .9;
  vec3 t = cameraPosition - w; t -= U * dot(t, U); float l = length(t);
  return w + (l > 1e-3 ? t / l : vec3(0.)) * h * min(h, 12.) * .032 * uLean * smoothstep(26., 18., h);
}`;
const LIGHT = `
uniform vec4 uSun[${NS}];
uniform vec3 uFog; uniform vec2 uFogR; uniform float uT;
vec4 sunAt(vec3 U) { float u = fract(atan(U.x, U.z) / 6.2831853) * ${NS}.; int i = int(u); return mix(uSun[i], uSun[(i + 1) % ${NS}], fract(u)); }
vec3 shade(vec3 col, vec3 n, vec3 W, float g) {
  vec3 U = normalize(W);
  vec4 s = sunAt(U);
  vec3 E = normalize(vec3(U.z, 0., -U.x) + vec3(1e-5, 0., 0.));
  vec3 N = cross(U, E);
  vec3 L = U * sin(s.x) + (E * cos(s.y) - N * sin(s.y)) * cos(s.x);
  vec3 M = normalize(U * .8 + E * .35 - N * .45);
  float d = dot(n, L), dm = dot(n, M);
  float lam = d > .45 ? 1. : d > .06 ? .83 : .66;
  vec3 day = mix(vec3(1.03, 1.01, .98), vec3(1.12, .84, .68), s.w) * lam;
  vec3 night = vec3(.26, .29, .52) * (dm > .25 ? 1. : .78);
  vec3 c = col * mix(day, night, s.z);
  if (g > .5 && g < 1.5) c = mix(c, vec3(1., .8, .45), s.z * .94);
  else if (g > 1.5 && g < 2.5) c = mix(c, col * 1.3 + vec3(.3, .25, .12), s.z);
  float f = smoothstep(uFogR.x, uFogR.y, length(W - cameraPosition));
  return mix(c, uFog, f * .75);
}`;
const VERT = `${BEND}
attribute float glow;
varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vG; varying float vH;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.);
  vH = hov(w.xyz); w.xyz = bend(w.xyz);
  vW = w.xyz; vN = normalize(mat3(m) * normal); vC = color; vG = glow;
  #ifdef USE_INSTANCING_COLOR
  if (glow > 2.5) { vC = instanceColor; vG = 0.; }
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FUT = `
uniform float uFut; uniform float uA;
vec3 fut(vec3 c, vec3 n, vec3 W) {   // walls broken into planes of pure colour; the blues stay blue
  if (uFut < .01 || abs(dot(n, normalize(W))) > .6) return c;
  vec3 cell = floor(vec3(W.x * .16 + W.y * .09, W.y * .16 - W.z * .07, W.z * .16 + W.x * .06) + n * 1.3);
  float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vec3 p = h < .2 ? vec3(.95, .42, .2) : h < .38 ? vec3(.2, .62, .38) : h < .52 ? vec3(.45, .27, .62) : h < .68 ? vec3(.97, .78, .2) : h < .8 ? vec3(.88, .27, .19) : c;
  return mix(c, p, uFut * .34 * (1. - step(.08, c.b - max(c.r, c.g))));
}`;
const FRAG = `${LIGHT}${FUT}
varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vG; varying float vH;
void main() {
  vec3 n = normalize(vN), c = shade(vG < .5 ? fut(vC, n, vW) : vC, n, vW, vG);
  gl_FragColor = vec4(mix(c, c * 1.15 + vec3(.1, .07, 0.), vH), uA);
}`;
const MFRAG = `
uniform vec3 uSkyT; uniform vec3 uSkyB; uniform float uT; uniform float uNight; uniform vec3 uFog; uniform vec2 uFogR;
varying vec3 vW;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 U = normalize(vW);
  vec3 n = normalize(U + .014 * vec3(sin(vW.y * 2.1 + uT * 1.1) + sin(vW.z * 1.7 - uT * .9), sin(vW.x * 1.9 + uT * .7), sin(vW.y * 2.3 - uT * 1.3)));
  vec3 v = normalize(vW - cameraPosition), r = reflect(v, n);
  vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float e = dot(r, cu);
  vec3 sky = mix(uSkyB, uSkyT, smoothstep(-.4, .8, e));
  float c = n3(r * 3.2 + vec3(uT * .03, 0., 0.)) * .62 + n3(r * 7.3 + 3.) * .38;   // the clouds, reflected
  sky = mix(sky, mix(vec3(1.), vec3(.36, .4, .58), uNight), smoothstep(.52, .66, c) * .9);
  sky += step(.9975, h3(floor(r * 80.))) * uNight * .9;
  float fr = pow(1. - max(0., dot(-v, U)), 2.);   // the puddle's depth at the middle, the sky at the rim
  vec3 deep = mix(vec3(.14, .32, .7), vec3(.03, .06, .2), uNight);
  vec3 col = mix(mix(deep, sky, .45), sky, .3 + .7 * fr);
  float hx = dot(r, cr);   // two pale studio streaks
  col = mix(col, vec3(1.), (smoothstep(.06, 0., abs(hx - .34)) * smoothstep(-.3, .4, e) + smoothstep(.04, 0., abs(hx + .44)) * smoothstep(-.2, .5, e)) * .5 * (1. - uNight * .7));
  float th = atan(U.x, U.z), ph = asin(U.y);   // leaves afloat, drifting
  vec2 g = vec2(th * 9. + uT * .03, ph * 9.), id = floor(g), f = fract(g) - .5;
  float hh = h3(vec3(id, 3.));
  if (hh < .1) {
    float a = hh * 60. + uT * .2, ca = cos(a), sa = sin(a); vec2 q = vec2(ca * f.x - sa * f.y, sa * f.x + ca * f.y);
    float an = atan(q.y, q.x), rr = length(q);
    if (rr < .2 * (.6 + .4 * abs(cos(2.5 * an)))) col = hh < .045 ? vec3(.86, .2, .16) : hh < .075 ? vec3(.95, .5, .15) : vec3(.97, .78, .2);
  }
  gl_FragColor = vec4(mix(col, uFog, smoothstep(uFogR.x, uFogR.y, length(vW - cameraPosition)) * .4), 1.);
}`;
const OVERT = `${BEND}
attribute vec3 onor;
uniform vec2 uRes; uniform float uLW; uniform float uT;
varying vec3 vW;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.);
  w.xyz = bend(w.xyz);
  vec3 on = normalize(mat3(m) * onor);
  vec4 c = projectionMatrix * viewMatrix * w, c2 = projectionMatrix * viewMatrix * vec4(w.xyz + on * .3, 1.);
  vec2 d = c2.xy / c2.w - c.xy / c.w; float l = length(d);
  d = l > 1e-7 ? d / l : vec2(0.);
  float px = uLW * (.7 + .6 * hash(position + floor(uT * 3.))) * clamp(55. / c.w, .3, 1.15);
  c.xy += d * px * 2. / uRes * c.w;
  vW = w.xyz;
  gl_Position = c;
}`;
const OFRAG = `
uniform vec3 uInk; uniform vec3 uFog; uniform vec2 uFogR;
varying vec3 vW;
void main() { gl_FragColor = vec4(mix(uInk, uFog, smoothstep(uFogR.x, uFogR.y, length(vW - cameraPosition)) * .75), 1.); }`;
const MAT = new THREE.ShaderMaterial({ uniforms: U_, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true });
const ghostMat = a => new THREE.ShaderMaterial({ uniforms: { ...U_, uA: { value: a } }, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, transparent: true, depthWrite: false });
const MVERT = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const MATM = new THREE.ShaderMaterial({ uniforms: U_, vertexShader: MVERT, fragmentShader: MFRAG });
const MATO = new THREE.ShaderMaterial({ uniforms: U_, vertexShader: OVERT, fragmentShader: OFRAG, side: THREE.BackSide });

const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 3000), cam2 = camera.clone();

function addInked(geo, parent = scene) {   // a mesh and its ink hull
  parent.add(new THREE.Mesh(geo, MAT), new THREE.Mesh(geo, MATO));
}
function buildGround() {   // the whole sphere: the ring's ground, the caps' around it; the mirror shows only through water
  const nT = 720, nP = 360, n = (nT + 1) * (nP + 1), pos = new Float32Array(n * 3), col = new Uint8Array(n * 3);
  const idx = new Uint32Array(nT * nP * 6);
  for (let j = 0; j <= nP; j++) {
    const u = j / nP * 2 - 1, ph = (Math.PI / 2 - .002) * (.6 * u + .4 * u * u * u);
    for (let i = 0; i <= nT; i++) {
      const th = i / nT * TAU - Math.PI, e = EDGE[distOf(th)], jag = (vn1(th * 31) - .5) * .05 + (vn1(th * 97 + 9) - .5) * .02;
      const inside = ph < e.n + .015 + jag && ph > e.s - .015 - jag;
      const h = Hgt(th, ph), [U] = frame(th, ph), k = (j * (nT + 1) + i) * 3, c = inside ? groundCol(th, ph, h) : capCol(U, h);
      pos[k] = U[0] * (RP + h); pos[k + 1] = U[1] * (RP + h); pos[k + 2] = U[2] * (RP + h);
      col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2];
    }
  }
  let m = 0;
  for (let j = 0; j < nP; j++) for (let i = 0; i < nT; i++) {   // (a, b, c) runs E then N: counter-clockwise seen from outside
    const a = j * (nT + 1) + i, b = a + 1, c = a + nT + 1, d = c + 1;
    idx[m++] = a; idx[m++] = b; idx[m++] = c; idx[m++] = b; idx[m++] = d; idx[m++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, MAT));
  const mg = new THREE.SphereGeometry(RP + WATER, 160, 80);
  mg.setAttribute('onor', mg.getAttribute('normal'));
  scene.add(new THREE.Mesh(mg, MATM), new THREE.Mesh(mg, MATO));
}

// small built objects, at the origin: trees (instanced, the crown tinted per tree), boats, trains, people
function protoGeo(fn) {
  const save = TG; TG = { s: new Geo(true), f: new Geo(false) };
  O = [0, 0, 0]; X = [1, 0, 0]; Y = [0, 1, 0]; Z = [0, 0, 1]; lo = [0, 0, 0]; lc = 1; ls = 0;
  fn();
  const out = { s: TG.s.n ? TG.s.geometry() : null, f: TG.f.n ? TG.f.geometry() : null }; TG = save;
  return out;
}
const TINT = 3;   // glow code: take the instance's colour
const TREEP = {
  round: () => { cyl(0, 0, .12, .1, 0, 1.2, 5, P.bronze); sph(0, 1.9, 0, .9, .95, P.green, 7, 4, TINT); },
  plane: () => { cyl(0, 0, .14, .1, 0, 2, 5, '#c8b8a0'); sph(0, 3, 0, 1.1, 1, P.green, 7, 4, TINT); },
  pine: () => { cyl(0, 0, .1, .08, 0, .7, 5, P.bronze); cyl(0, 0, .8, 0, .6, 2.4, 6, P.deep, TINT); cyl(0, 0, .6, 0, 1.6, 3.2, 6, P.deep, TINT); },
  palm: () => { let p = [0, 0, 0]; for (let i = 1; i <= 5; i++) { const n = [Math.sin(i * .3) * .3, i * .7, 0]; beam(p, n, .1 - i * .01, P.bronze); p = n; }
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; beam(p, [p[0] + Math.cos(a) * 1.3, p[1] - .4, Math.sin(a) * 1.3], .12, P.green); } sph(p[0], p[1], 0, .25, .2, P.lime, 6, 3, TINT); },
  acacia: () => { beam([0, 0, 0], [.2, 1.6, 0], .1, P.bronze); beam([.2, 1.6, 0], [-.4, 2.2, 0], .07, P.bronze); beam([.2, 1.6, 0], [.8, 2.2, 0], .07, P.bronze); sph(.2, 2.35, 0, 1.6, .3, P.lime, 9, 2, TINT); },
};
const TREECOL = { round: [P.green, P.deep, P.lime, '#3fa060', P.mint], plane: FEST.noel ? ['#c8a040', P.ochre, '#a8783a'] : [P.green, P.lime, '#58a848'],
  pine: [P.deep, '#1f5a44', P.teal], palm: [P.lime, P.green], acacia: [P.lime, '#a8b040', P.olive] };
const col3 = (c, h) => c.setRGB(...rgb(h).map(v => v / 255));
function buildTrees() {
  const by = {}, m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (const t of TREES) (by[t[2]] ||= []).push(t);
  for (const kind in by) {
    const g = protoGeo(TREEP[kind]).s, list = by[kind];
    const mesh = new THREE.InstancedMesh(g, MAT, list.length), out = new THREE.InstancedMesh(g, MATO, list.length);
    list.forEach(([th, ph, , s, sc, x, z, side], i) => {
      if (x || z) { frameAt(th, ph, side); const p = W(x, 0, z), r = Math.hypot(...p); th = Math.atan2(p[0], p[2]); ph = Math.asin(p[1] / r); }
      frameAt(th, ph, ih(s, 8, 8) * TAU, RP + Hgt(th, ph) - .1);
      m4.set(X[0] * sc, Y[0] * sc, Z[0] * sc, O[0], X[1] * sc, Y[1] * sc, Z[1] * sc, O[1], X[2] * sc, Y[2] * sc, Z[2] * sc, O[2], 0, 0, 0, 1);
      mesh.setMatrixAt(i, m4); mesh.setColorAt(i, col3(c, pick(s, TREECOL[kind])));
    });
    out.instanceMatrix = mesh.instanceMatrix;
    mesh.frustumCulled = out.frustumCulled = false;
    scene.add(mesh, out);
  }
}

// ---- things that move ------------------------------------------------------------------------------

function movable(fn) {   // a built object as a group whose matrix the loop sets
  const g = protoGeo(fn), grp = new THREE.Group();
  if (g.s) addInked(g.s, grp);
  if (g.f) grp.add(new THREE.Mesh(g.f, MAT));
  grp.matrixAutoUpdate = false; scene.add(grp);
  return grp;
}
function placeM(obj, th, ph, a, r, s = 1) {   // put a movable at (θ, φ) and radius r, its x axis turned a from E
  frameAt(th, ph, a, r);
  obj.matrix.set(X[0] * s, Y[0] * s, Z[0] * s, O[0], X[1] * s, Y[1] * s, Z[1] * s, O[1], X[2] * s, Y[2] * s, Z[2] * s, O[2], 0, 0, 0, 1);
  obj.matrixWorldNeedsUpdate = true;
}
const BOATK = {
  fishing: s => () => { const c = pick(s, [P.red, P.azul, P.gold, P.green]); loft([-1, -.35, 1, .35], [-1.3, -.5, 1.3, .5], -.2, .35, c); box(-.9, .35, -.45, .9, .42, .45, P.white); cyl(.6, 0, .05, .05, .4, 1.5, 4, P.ink); },
  rabelo: () => () => { loft([-1.4, -.4, 1.4, .4], [-1.8, -.55, 1.8, .55], -.2, .35, P.bronze); for (let i = 0; i < 4; i++) cyl(-.9 + i * .5, 0, .2, .2, .35, .75, 6, '#8a4a2a'); box(-.05, .35, -.05, .05, 2.6, .05, P.ink); win(-.8, 1, .8, 2.4, .06, P.white); },
  mouche: () => () => { loft([-2.2, -.6, 2.2, .6], [-2.4, -.65, 2.4, .65], -.2, .3, P.white); box(-1.8, .3, -.5, 1.6, .9, .5, '#bfe0f6', 1); box(-1.9, .9, -.55, 1.7, 1, .55, P.white); },
  peniche: () => () => { box(-2.6, -.2, -.6, 2.6, .45, .6, P.ink); box(-2.5, .45, -.55, 2.5, .5, .55, P.red); box(1.4, .5, -.5, 2.4, 1.3, .5, P.white, 1); for (let i = 0; i < 4; i++) sph(-2 + i * .6, .7, 0, .25, .25, P.green, 5, 3); },
  sampan: () => () => { loft([-1.2, -.35, 1.2, .35], [-1.5, -.45, 1.5, .45], -.2, .25, P.bronze); ext(Array.from({ length: 7 }, (_, i) => [Math.cos(i / 6 * Math.PI) * .6, .25 + Math.sin(i / 6 * Math.PI) * .6]), -.4, .4, P.ink); },
  letter: () => () => { loft([-1, -.4, 1, .4], [-1.3, -.5, 1.3, .5], -.2, .3, P.white); box(-.6, .3, -.35, .6, 1.1, -.3, P.paper); win(-.5, .5, .5, .55, -.29, P.ink); cyl(.3, -.32, .12, .12, .8, .82, 6, P.red); },
};
const BOATS = [];
function makeBoats() {
  const kinds = [['ancora', 'fishing', 3], ['viana', 'fishing', 2], ['porto', 'rabelo', 4], ['paris', 'mouche', 3], ['paris', 'peniche', 3], ['shanghai', 'sampan', 3]];
  let s = 1;
  for (const [city, kind, n] of kinds) for (let i = 0; i < n; i++, s++) {
    const c = CITY[city];
    BOATS.push({ o: movable(BOATK[kind](s)), th: lerp(c.span[0], c.span[1], ih(s, 1, 4)), v: (ih(s, 2, 4) < .5 ? 1 : -1) * (.004 + ih(s, 3, 4) * .004),
      lane: RIVC + (ih(s, 4, 4) - .5) * .05, span: c.span, ph0: ih(s, 5, 4) * 9 });
  }
}
function people() {   // walkers: one instanced body (tinted by its coat), and umbrellas
  const N = 900, body = protoGeo(() => {
    box(-.09, 0, -.06, -.01, .3, .06, P.navy); box(.01, 0, -.06, .09, .3, .06, P.navy);
    loft([-.15, -.1, .15, .1], [-.12, -.08, .12, .08], .3, .68, P.red, TINT);
    sph(0, .8, 0, .11, .12, P.skin, 6, 3);
  }).s;
  const umb = protoGeo(() => { cyl(0, 0, .02, .02, .6, 1.1, 4, P.ink); cyl(0, 0, .42, 0, 1.05, 1.28, 8, P.red, TINT); }).s;
  const mb = new THREE.InstancedMesh(body, MAT, N), ob = new THREE.InstancedMesh(body, MATO, N);
  const mu = new THREE.InstancedMesh(umb, MAT, N), ou = new THREE.InstancedMesh(umb, MATO, N);
  ob.instanceMatrix = mb.instanceMatrix; ou.instanceMatrix = mu.instanceMatrix;
  for (const m of [mb, ob, mu, ou]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  const list = [], c = new THREE.Color(), DENS = { ancora: .4, viana: .6, porto: 1, air: 0, ozoir: .4, paris: 1, savanna: 0, shanghai: 1 };
  for (let i = 0; list.length < N && i < 20000; i++) {
    const th = ih(i, 1, 21) * TAU, d = distOf(th);
    if (ih(i, 2, 21) > DENS[d]) continue;
    list.push({ th, ph: pick(i, [.036, .041, -.04, -.052, -.06]) + (ih(i, 3, 21) - .5) * .004, v: (ih(i, 4, 21) < .5 ? -1 : 1) * (.006 + ih(i, 5, 21) * .006), s: i, d, cid: cityAt(th).id });
    mb.setColorAt(list.length - 1, col3(c, pick(i + 1, [P.red, P.azul, P.ochre, P.deep, P.navy, P.rose, P.gold, P.white, P.violet, P.teal])));
    mu.setColorAt(list.length - 1, col3(c, pick(i + 2, [P.red, P.azul, P.gold, P.ink, P.rose, P.mint])));
  }
  mb.count = ob.count = mu.count = ou.count = list.length;
  return { list, mb, mu, body };
}
function python() {   // Gros-Câlin, grown to hug the whole planet just above the roofs; his head comes round slowly
  const g = new THREE.Group();
  const geo = protoGeo(() => {
    const N = 260, sides = 7, span = TAU - .7, at2 = t => { const a = t * span, r = RP + 17 + 1.4 * Math.sin(a * 9); return [r * Math.sin(a), 1.6 * Math.sin(a * 7), r * Math.cos(a)]; };
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = at2(t), p2 = at2(t + .001), tg = [p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]], tl = Math.hypot(...tg) || 1;
      const T2 = tg.map(v => v / tl), s = [-T2[2], 0, T2[0]], sl = Math.hypot(...s) || 1, S = s.map(v => v / sl);
      const Uu = [S[1] * T2[2] - S[2] * T2[1], S[2] * T2[0] - S[0] * T2[2], S[0] * T2[1] - S[1] * T2[0]];
      const rr = 1.15 * (t < .04 ? .85 + t * 4 : t > .8 ? lerp(1, .15, (t - .8) / .2) : 1);
      const ring = Array.from({ length: sides }, (_, k) => { const a = k / sides * TAU, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr; return [p[0] + S[0] * ca + Uu[0] * sa, p[1] + S[1] * ca + Uu[1] * sa, p[2] + S[2] * ca + Uu[2] * sa]; });
      if (prev) { CEN = p; const col = ih(i >> 2, 3, 3) < .3 ? P.violet : P.ochre; for (let k = 0; k < sides; k++) poly([prev[k], prev[(k + 1) % sides], ring[(k + 1) % sides], ring[k]], col); }
      prev = ring;
    }
    const h = at2(0);
    sph(h[0] - .4, h[1], h[2] + .2, 1.5, 1.1, P.ochre, 8, 4, 0, 1.5);
    sph(h[0] - 1.2, h[1] + .6, h[2] - .7, .25, .25, P.ink, 5, 3); sph(h[0] - 1.2, h[1] + .6, h[2] + 1.1, .25, .25, P.ink, 5, 3);
    beam([h[0] - 1.9, h[1] - .2, h[2] + .2], [h[0] - 2.9, h[1] - .2, h[2] + .2], .06, P.red);
  });
  addInked(geo.s, g);
  g.rotation.set(.42, 0, .18);
  scene.add(g);
  return g;
}
function clouds() {   // puffs of cloud orbiting above the roofs, more of them where the city's sky is covered
  const list = [];
  for (let i = 0; i < 22; i++) {
    const o = movable(() => { const n = 3 + (ih(i, 1, 5) * 3 | 0); for (let k = 0; k < n; k++) sph((k - n / 2) * 1.8, ih(i, k, 6) * .9, (ih(i, k, 7) - .5) * 1.8, 1.8 + ih(i, k, 8) * 1.2, 1.4 + ih(i, k, 9) * .7, '#ffffff', 9, 5); });
    list.push({ o, th: ih(i, 2, 5) * TAU, ph: (ih(i, 3, 5) - .5) * 1.3, r: RP + 22 + ih(i, 4, 5) * 8, rank: ih(i, 5, 5) });
  }
  return list;
}

// particles: rain or snow around the camera, fireworks over a feast, stars; the sun (or moon) as a disc
const RAINN = 1600, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAINN * 6), RAIN = [];
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
const rainMat = new THREE.LineBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: .55 });
const rainMesh = new THREE.LineSegments(rainGeo, rainMat); rainMesh.frustumCulled = false; scene.add(rainMesh);
for (let i = 0; i < RAINN; i++) RAIN.push([(ih(i, 1, 2) - .5) * 60, ih(i, 2, 2) * 24, (ih(i, 3, 2) - .5) * 60]);
const FWN = 2400, fwGeo = new THREE.BufferGeometry(), fwPos = new Float32Array(FWN * 3), fwCol = new Float32Array(FWN * 3), FW = [];
fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3).setUsage(THREE.DynamicDrawUsage));
const fwMesh = new THREE.Points(fwGeo, new THREE.PointsMaterial({ size: .5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
fwMesh.frustumCulled = false; scene.add(fwMesh);
const starGeo = new THREE.BufferGeometry(), starP = new Float32Array(1800 * 3);
for (let i = 0; i < 1800; i++) { const u = ih(i, 1, 9) * 2 - 1, a = ih(i, 2, 9) * TAU, s = Math.sqrt(1 - u * u); starP.set([1400 * s * Math.cos(a), 1400 * u, 1400 * s * Math.sin(a)], i * 3); }
starGeo.setAttribute('position', new THREE.BufferAttribute(starP, 3));
const starMat = new THREE.PointsMaterial({ color: 0xfff6e0, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
scene.add(new THREE.Points(starGeo, starMat));
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(26, 32), new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, depthWrite: false }));
scene.add(sunDisc);

// ---- build ----------------------------------------------------------------------------------------------

const BUILD0 = performance.now();
buildTown(); buildWorld();
for (const c of CH) { if (c.s.n) addInked(c.s.geometry()); if (c.f.n) scene.add(new THREE.Mesh(c.f.geometry(), MAT)); }
buildGround(); buildTrees(); makeBoats();
const PEOPLE = people(), PY = python(), CLOUDS = clouds();
const BUILDMS = performance.now() - BUILD0;
const TRAIN = movable(() => { for (let i = 0; i < 3; i++) { const x = i * 3.1; box(x - 1.5, 0, -.5, x + 1.5, 1.3, .5, P.white); win(x - 1.4, .5, x + 1.4, 1.05, .51, P.glass, 1); win(x - 1.4, .2, x + 1.4, .35, .52, P.deep); } });
const METROT = movable(() => { for (let i = 0; i < 4; i++) { const x = i * 2.2; box(x - 1.05, 0, -.45, x + 1.05, 1, .45, '#dfe8f0'); win(x - .9, .45, x + .9, .85, .46, P.glass, 1); win(x - 1, .15, x + 1, .3, .47, P.green); } });
const PLANE = movable(() => {   // the Free French two-seater: cross of Lorraine on the fin
  loft([-1.2, -.25, 1.2, .25], [-1, -.18, 1.4, .18], 0, .5, P.paper); box(-.2, .1, -1.8, .5, .16, 1.8, P.paper); box(-.2, .7, -1.6, .5, .76, 1.6, P.paper);
  for (const z of [-1.2, 1.2]) beam([.15, .16, z], [.15, .7, z], .03, P.ink);
  box(-1.4, .4, -.04, -1, 1.1, .04, P.paper); win(-1.35, .6, -1.05, .66, .05, P.red); win(-1.24, .5, -1.16, 1, .05, P.red); win(-1.3, .85, -1.1, .9, .05, P.red);
  cyl(1.4, 0, .05, .05, .2, .3, 4, P.ink);
});
const ELE = [];   // Les Racines du ciel: the elephants of the savanna
for (let i = 0; i < 5; i++) {
  ELE.push({ o: movable(() => {
    sph(0, 1.5, 0, 1.4, 1, P.grey, 8, 4); for (const [x, z] of [[-.8, -.5], [.8, -.5], [-.8, .5], [.8, .5]]) cyl(x, z, .28, .26, 0, 1.2, 6, P.grey);
    sph(1.5, 1.9, 0, .6, .6, P.grey, 7, 3); beam([1.9, 1.8, 0], [2.3, .6, 0], .14, P.grey);
    for (const z of [-.55, .55]) sph(1.3, 2, z, .1, .45, P.grey, 5, 3, 0, .4);
  }), th: 3.7 + i * .09 + ih(i, 2, 31) * .05, ph: .1 + ih(i, 3, 31) * .12, s: .9 + ih(i, 1, 31) * .5, ph0: i });
}

// ---- Boccioni: balconies, simultaneity, dogs, lines of force, words in freedom, things adrift ------------

let futK = 1, futOn = q.get('fut') !== '0', leanOn = q.get('lean') === '1';
(function balconies() {   // the people out on their balconies, set as the town was built
  if (!BALC.length) return;
  const m = new THREE.InstancedMesh(PEOPLE.body, MAT, BALC.length), o = new THREE.InstancedMesh(PEOPLE.body, MATO, BALC.length);
  const m4 = new THREE.Matrix4(), sc = new THREE.Matrix4().makeScale(1.4, 1.4, 1.4), c = new THREE.Color();
  BALC.forEach((e, i) => { m.setMatrixAt(i, m4.set(...e).multiply(sc)); m.setColorAt(i, col3(c, pick(i + 5, [P.red, P.gold, P.white, P.rose, P.teal, P.violet, P.lime]))); });
  o.instanceMatrix = m.instanceMatrix; m.frustumCulled = o.frustumCulled = false; scene.add(m, o);
})();
// each walker trails two later selves, fainter (Balla's dog on a leash)
const GHOSTS = [.4, .18].map(a => {
  const g = new THREE.InstancedMesh(PEOPLE.body, ghostMat(a), PEOPLE.list.length);
  g.instanceColor = PEOPLE.mb.instanceColor; g.frustumCulled = false; g.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(g);
  return g;
});
const DOGS = (() => {   // one walker in six has a dog, trotting ahead
  const geo = protoGeo(() => {
    box(-.22, .12, -.06, .18, .26, .06, P.bronze, TINT); box(.12, .2, -.05, .3, .34, .05, P.bronze, TINT);
    for (const x of [-.18, .12]) for (const z of [-.04, .04]) box(x - .02, 0, z - .02, x + .02, .13, z + .02, P.ink);
    beam([-.22, .24, 0], [-.34, .38, 0], .02, P.ink);
  }).s;
  const who = PEOPLE.list.filter((_, i) => i % 6 === 3), m = new THREE.InstancedMesh(geo, MAT, who.length), o = new THREE.InstancedMesh(geo, MATO, who.length), c = new THREE.Color();
  who.forEach((w, i) => m.setColorAt(i, col3(c, pick(w.s + 3, [P.bronze, P.ink, P.white, P.ochre, P.cream]))));
  o.instanceMatrix = m.instanceMatrix;
  for (const x of [m, o]) { x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(x); }
  return { who, m };
})();
// lines of force: what moves drags fanning rays of pure colour behind it
const TRN = 18, FCOL = [P.orange, P.green, P.violet, P.gold, P.red, P.rose, P.teal].map(h => rgb(h).map(v => v / 255));
const MOVERS = [
  { o: TRAIN, w: 1.3 }, { o: METROT, w: 1.1 }, { o: PLANE, w: 1.6 }, ...BOATS.map(b => ({ o: b.o, w: .9 })),
  ...PEOPLE.list.filter((_, i) => i % 19 === 0).map(w => ({ walker: w, w: .35 })),
].map((m, i) => ({ ...m, tr: [], t: 0, c: [FCOL[i % 7], FCOL[(i + 2) % 7], FCOL[(i + 4) % 7]] }));
const FORCE = (() => {
  const nv = MOVERS.length * 3 * TRN * 2, pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), idx = [];
  for (let r = 0; r < MOVERS.length * 3; r++) for (let i = 0; i < TRN - 1; i++) { const a = (r * TRN + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('rgba', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 rgba; varying vec4 vc; void main() { vc = rgba; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uK; varying vec4 vc; void main() { gl_FragColor = vec4(vc.rgb, vc.a * uK); }' });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
  return { pos, col, g, mat, mesh };
})();
function forceLines(dt) {   // the heading comes from where the thing was a moment ago; the rays have their own length
  const { pos, col } = FORCE;
  MOVERS.forEach((m, mi) => {
    const p = m.walker ? m.walker.p : [m.o.matrix.elements[12], m.o.matrix.elements[13], m.o.matrix.elements[14]];
    if (!p) return;
    m.t += dt;
    if (!m.tr.length || Math.hypot(p[0] - m.tr[0][0], p[1] - m.tr[0][1], p[2] - m.tr[0][2]) > 8) m.tr = [p.slice()];   // a jump (a loop starting over)
    else if (m.t > .2) { m.t = 0; m.tr.unshift(p.slice()); m.tr.length = Math.min(m.tr.length, 6); }
    const o = m.tr[m.tr.length - 1], l = Math.hypot(...p) || 1;
    let t = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; const tl = Math.hypot(...t), live = tl > .02 ? 1 : 0;
    t = live ? t.map(v => v / tl) : [1, 0, 0];
    const U = p.map(v => v / l), sd = [U[1] * t[2] - U[2] * t[1], U[2] * t[0] - U[0] * t[2], U[0] * t[1] - U[1] * t[0]], len = m.w * 9;
    for (let r = 0; r < 3; r++) {
      const c = m.c[r], off = (r - 1) * m.w * .5;
      for (let i = 0; i < TRN; i++) {
        const age = i / (TRN - 1), back = age * len, hw = m.w * (.12 + age * .6);
        const lift = m.w * (.55 + (r - 1) * .3 * (1 + age * 2)), ctr = off * (1 + age * 2.2);
        const k = ((mi * 3 + r) * TRN + i) * 2;
        for (const [j, sg] of [[0, -1], [1, 1]]) {
          const v = (k + j) * 3;
          for (let e = 0; e < 3; e++) pos[v + e] = p[e] - t[e] * back + U[e] * lift + sd[e] * (ctr + sg * hw);
          const q2 = Math.hypot(pos[v], pos[v + 1], pos[v + 2]), want = l + lift;   // bent to follow the planet's curve
          for (let e = 0; e < 3; e++) pos[v + e] *= want / q2;
          col.set([c[0], c[1], c[2], live * (1 - age) * .9], (k + j) * 4);
        }
      }
    }
  });
  FORCE.g.attributes.position.needsUpdate = FORCE.g.attributes.rgba.needsUpdate = true;
  FORCE.mat.uniforms.uK.value = futK;
}
// words in freedom: the noise of a place, written large where it is made
function wordSprite(text, col) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.setTransform(1, 0, -.22, 1, 30, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 118; g.font = `italic 900 ${fs}px Impact, "Arial Black", sans-serif`;
  while (g.measureText(text).width > 440 && fs > 40) { fs -= 6; g.font = `italic 900 ${fs}px Impact, "Arial Black", sans-serif`; }
  g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = P.ink; g.strokeText(text, 256, 84);
  g.fillStyle = col; g.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(c);
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
}
const objAt = o => () => [o.matrix.elements[12], o.matrix.elements[13], o.matrix.elements[14]];
const fixedAt = (th, ph, h) => { const [U] = frame(th, ph), r = RP + Hgt(th, ph) + h; return () => U.map(u => u * r); };
const WORDS = [
  ['TA-TAM', P.red, objAt(METROT), 3], ['TA-TAM', P.gold, objAt(METROT), 3, 1.7], ['TUUUT', P.lemon, objAt(TRAIN), 3.5], ['VRRRR', P.orange, objAt(PLANE), 3],
  ['PLOUF', P.sky, objAt(BOATS[0].o), 2.5], ['FLOC', P.mint, objAt(BOATS[BOATS.length - 1].o), 2.5],
  ['VROUM', P.red, fixedAt(2.2, .06, 4), 6], ['DING DONG', P.gold, fixedAt(-.74, .3, 11), 5], ['DLING', P.lime, fixedAt(-.1, .05, 4), 5],
  ['TCHAC', P.rose, fixedAt(1.8, .1, 7), 5], ['嘀嘀', P.lemon, fixedAt(4.45, .06, 5), 6], ['OUAF', P.ochre, fixedAt(1.0, .08, 3), 4], ['HÉ !', P.pink, fixedAt(2.9, .1, 5), 5],
].map(([t, c, at, lift, ph = 0], i) => { const s = wordSprite(t, c); scene.add(s); return { s, at, lift, per: 3.2 + ih(i, 1, 51) * 2.5, ph: ph + ih(i, 2, 51) * 5, rot: (ih(i, 3, 51) - .5) * .5 }; });
function words(dist) {
  const k = clamp(dist / 45, 1, 2.4);
  for (const w of WORDS) {
    const p = ((T + w.ph) / w.per) % 1, on = p < .5 ? Math.sin(p / .5 * Math.PI) : 0;
    w.s.visible = on > .01 && futK > .05;
    if (!w.s.visible) continue;
    const a = w.at(), l = Math.hypot(...a), pop = .7 + .3 * Math.min(1, p * 8);
    w.s.position.set(...a.map(v => v / l * (l + w.lift + p * 2)));
    w.s.scale.set(4.2 * k * pop, 1.3 * k * pop, 1);
    w.s.material.opacity = Math.min(1, on * 1.6) * futK; w.s.material.rotation = w.rot + Math.sin(T * 3 + w.ph) * .05;
  }
}
// things adrift on the puddle, among the leaves
const ADRIFT = [
  () => { cyl(0, 0, .02, .02, -.1, .7, 4, P.ink); cyl(0, 0, 0, 1.1, -.5, -.1, 8, P.red, 0); },   // an umbrella, upside down
  () => { cyl(0, 0, 1, 1, -.2, 0, 10, P.bronze); cyl(0, 0, .5, .5, 0, 1.6, 8, P.deep); sph(0, 1.6, 0, .7, .5, P.deep, 8, 3); cyl(0, 0, .52, .52, 1.1, 1.4, 8, P.gold); },   // a Paris kiosk on a raft
  () => { cyl(0, 0, .8, .8, -.2, 0, 8, P.bronze); cyl(0, 0, .06, .05, 0, 2.6, 5, P.deep); box(-.25, 2.6, -.25, .25, 3, .25, P.lemon, 1); },   // a streetlamp on a raft
  () => { loft([-1, -.15, 1, .15], [-1.2, -.6, 1.2, .6], -.1, .45, P.paper); loft([-.5, 0, .5, 0], [-.05, -.02, .05, .02], .45, 1.2, P.paper); },   // a paper boat
  BOATK.fishing(7),
  () => { cyl(0, 0, .55, .55, -.1, .05, 10, P.ink); cyl(0, 0, .32, .3, .05, .55, 10, P.ink); cyl(0, 0, .33, .33, .1, .2, 10, P.red); },   // a hat
].map((fn, i) => ({ o: movable(fn), th: i * 1.05 + .3, ph: .6 + ih(i, 1, 61) * .6, v: (ih(i, 2, 61) < .5 ? -1 : 1) * (.006 + ih(i, 3, 61) * .006), a: ih(i, 4, 61) * TAU, ph0: i }));
function adrift(dt) {
  for (const d of ADRIFT) {
    d.th += d.v * dt; d.a += d.v * dt * 4;
    placeM(d.o, d.th, d.ph + Math.sin(T * .05 + d.ph0) * .08, d.a, RP + WATER + .05 + Math.sin(T * 1.1 + d.ph0) * .08, 1.3);
  }
}

// ---- camera: a tiny-planet shot set by (θ, φ, zoom, heading) ---------------------------------------------

const cam = { th: q.has('a') ? +q.get('a') : 1.05, ph: q.has('ph') ? +q.get('ph') : .05, z: q.has('z') ? +q.get('z') : 1, yaw: q.has('yaw') ? +q.get('yaw') : .5, el: q.has('el') ? +q.get('el') : 1.12 };
const PLACES = {   // the places: where they stand, and the shot that frames them
  home: { th: 1.05, ph: .07, yaw: .6, z: .2 }, kiosk: { th: 1.8, ph: .045, yaw: .7, z: .19 },
  metro: { th: 2.6, ph: .045, yaw: .7, z: .18 }, castle: { th: -.865, ph: .1, yaw: .6, z: .24 }, mail: { th: -.2, ph: .045, yaw: .7, z: .19 },
};
const NOTES = { eleph: ['Les Racines du ciel', 'Romain Gary, 1956.'] };
const V = (a, b, c) => new THREE.Vector3(a, b, c);
const distOfZ = z => z >= 0 ? lerp(7, 175, Math.pow(z, 1.7)) : Math.max(.6, 7 + z * 22);
function streetPose(c, z) {   // behind the focus along the heading, raised by the zoom
  const [U, E, N] = frame(c.th, c.ph), r = RP + Math.max(-.1, Hgt(c.th, c.ph)) + .9, dist = distOfZ(z);
  const pitch = z >= 0 ? lerp(.36, 1.48, Math.pow(smooth(0, 1, z), .85)) : lerp(.36, 1.3, -z / .3);
  const hd = [0, 1, 2].map(i => E[i] * Math.cos(c.yaw) + N[i] * Math.sin(c.yaw)), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return { pos: [0, 1, 2].map(i => U[i] * r + (U[i] * sp - hd[i] * cp) * dist), tgt: U.map(u => u * r), up: [0, 1, 2].map(i => U[i] * cp + hd[i] * sp), dist };
}
function orbitPose(c) {   // outside, a little above the equator: the ring is an ellipse, the city at th in front
  const [U] = frame(c.th, 0), D = 225 + Math.max(0, c.z - 1) * 200, ce = Math.cos(c.el), se = Math.sin(c.el);
  return { pos: U.map((u, i) => (u * ce + (i === 1 ? se : 0)) * D), tgt: [0, 3, 0], up: U.map((u, i) => -u * se + (i === 1 ? ce : 0)), dist: D - RP };
}
function shot(c, camObj) {   // returns the distance to what is looked at
  let p = streetPose(c, Math.min(c.z, .5));
  const k = smooth(.5, 1, c.z);
  if (k > 0) { const o = orbitPose(c), L = (a, b) => a.map((v, i) => lerp(v, b[i], k)); p = { pos: L(p.pos, o.pos), tgt: L(p.tgt, o.tgt), up: L(p.up, o.up), dist: lerp(p.dist, o.dist, k) }; }
  camObj.position.set(...p.pos); camObj.up.set(...p.up).normalize(); camObj.lookAt(...p.tgt);
  return p.dist;
}

let W_ = 0, H_ = 0, DPR = 1;
function resize() {
  W_ = innerWidth; H_ = innerHeight; DPR = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(DPR); renderer.setSize(W_, H_, false);
  camera.aspect = cam2.aspect = W_ / H_; camera.updateProjectionMatrix(); cam2.updateProjectionMatrix();
  U_.uRes.value.set(W_ * DPR, H_ * DPR); U_.uLW.value = 1.5 * DPR;
}

// ---- director ---------------------------------------------------------------------------------------------

let T = 0, mode = 'idle', trav = null, here = null, dawnQuote = false, simOn = q.get('sim') === '1', simK = simOn ? 1 : 0;
let dragging = null, idleT = 0, diveT0 = 0, diveHref = '', postcardNow = false, letter = null, focus = cityAt(cam.th), flash = 0;
const order = links.map(a => a.dataset.place);
function go(id, dawn = false) {
  const p = PLACES[id] || (CITY[id] && { th: CITY[id].mid, ph: .05, yaw: .55, z: .22 });
  if (!p) return;
  let to = p.th; while (to - cam.th > Math.PI) to -= TAU; while (to - cam.th < -Math.PI) to += TAU;
  const far = Math.abs(to - cam.th) > .4;
  trav = { a: { ...cam }, b: { ...cam, ...p, th: to }, t0: T, D: REDUCE ? .01 : far ? 3.4 : 1.6, far };
  mode = 'travel'; here = id; dawnQuote = dawn; card.hidden = true;
  links.forEach(l => l.toggleAttribute('aria-current', l.dataset.place === id));
}
function visit(L) {   // come down in front of a building
  let to = L.th; while (to - cam.th > Math.PI) to -= TAU; while (to - cam.th < -Math.PI) to += TAU;
  const far = Math.abs(to - cam.th) > .4;
  trav = { a: { ...cam }, b: { ...cam, th: to, ph: clamp(L.ph - L.side * .04, -1.2, 1.2), z: .13, yaw: L.side * Math.PI / 2 }, t0: T, D: REDUCE ? .01 : far ? 3 : 1.4, far };
  mode = 'travel'; here = L; card.hidden = true; links.forEach(l => l.removeAttribute('aria-current'));
}
function leave() { mode = 'idle'; card.hidden = true; here = null; links.forEach(l => l.removeAttribute('aria-current')); }
function showCard(id) {
  const h2 = card.querySelector('h2'), p = card.querySelector('p'), g = card.querySelector('.go');
  card.querySelector('blockquote')?.remove();
  card.lang = 'en';
  if (typeof id === 'object') {   // a building picked on the rim
    const c = CITY[id.city], h = hourIn(c);
    h2.textContent = id.label; g.hidden = true;
    p.textContent = `${c.name}, ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}.`;
  } else if (NOTES[id]) { card.lang = 'fr'; h2.textContent = NOTES[id][0]; p.textContent = NOTES[id][1]; g.hidden = true; }
  else if (CITY[id]) {
    const c = CITY[id], w = WX[id], h = hourIn(c);
    h2.textContent = c.name; g.hidden = true;
    p.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}, ${Math.round(w.temp)} °C, ${wxLabel(w)}.`;
  } else {
    const a = links.find(l => l.dataset.place === id);
    h2.textContent = a.dataset.title || a.textContent; p.textContent = a.dataset.note || '';
    if (id === 'home' && (dawnQuote || isDawn(hourIn(HOME)))) {   // at dawn, at home: Gary's promise
      const bq = document.createElement('blockquote'); bq.lang = 'fr';
      bq.innerHTML = 'Avec l’amour maternel, la vie vous fait à l’aube une promesse qu’elle ne tient jamais.'
        + '<cite>Romain Gary, <i>La Promesse de l’aube</i></cite>';
      card.insertBefore(bq, p);
    }
    g.hidden = false; g.href = a.href; g.textContent = a.dataset.go || 'enter →';
  }
  card.hidden = false;
}
function dive(href) {   // into the métro: down the steps of the Guimard entrance, then the page
  if (REDUCE) { location.href = href; return; }
  mode = 'dive'; diveT0 = T; diveHref = href; card.hidden = true;
}
function sendPostcard() {   // the view as a postcard with a stamp and a postmark; a boat carries the letter round the river
  const PW = 1500, PH = 1000, pc = document.createElement('canvas'); pc.width = PW; pc.height = PH;
  const g = pc.getContext('2d'), city = focus.name, d = new Date(), [top, bot] = skyOf(focus);
  g.fillStyle = P.paper; g.fillRect(0, 0, PW, PH);
  const iw = PW - 120, ihh = PH - 210, sc = Math.max(iw / cv.width, ihh / cv.height);
  g.save(); g.beginPath(); g.rect(60, 60, iw, ihh); g.clip();
  const gr = g.createLinearGradient(0, 60, 0, 60 + ihh); gr.addColorStop(0, `rgb(${top.map(Math.round)})`); gr.addColorStop(1, `rgb(${bot.map(Math.round)})`);
  g.fillStyle = gr; g.fillRect(60, 60, iw, ihh);
  g.drawImage(cv, 60 + (iw - cv.width * sc) / 2, 60 + (ihh - cv.height * sc) / 2, cv.width * sc, cv.height * sc); g.restore();
  g.lineWidth = 3; g.strokeStyle = P.ink; g.strokeRect(60, 60, iw, ihh);
  const sx = PW - 250, sy = 90;
  g.fillStyle = P.paper; g.fillRect(sx - 8, sy - 8, 176, 206);
  for (let i = 0; i < 12; i++) for (const [x, y] of [[sx - 8 + i * 16, sy - 8], [sx - 8 + i * 16, sy + 198]]) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  g.fillStyle = P.blue; g.fillRect(sx, sy, 160, 190);
  g.fillStyle = P.ochre; g.beginPath(); g.arc(sx + 80, sy + 90, 50, 0, TAU); g.fill();
  g.fillStyle = P.paper; g.font = '700 18px ui-monospace, monospace'; g.textAlign = 'center'; g.fillText('PLANÈTE', sx + 80, sy + 178);
  g.save(); g.translate(sx - 30, sy + 150); g.rotate(-.2); g.strokeStyle = 'rgba(29,27,34,.75)'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(29,27,34,.75)'; g.font = `700 ${Math.min(20, 200 / city.length)}px ui-monospace, monospace`; g.fillText(city.toUpperCase(), 0, -12);
  g.font = '600 15px ui-monospace, monospace'; g.fillText(`${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`, 0, 14);
  g.restore();
  const w = WX[focus.id];
  g.fillStyle = P.ink; g.textAlign = 'left'; g.font = 'italic 34px Georgia, serif';
  g.fillText(`${city}, ${Math.round(w.temp)} °C, ${wxLabel(w)}.`, 64, PH - 70);
  pc.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `planete-${d.toISOString().slice(0, 10)}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  flash = .6;
  if (!letter) letter = { o: movable(BOATK.letter()), th: cam.th, t0: T };
}

function travel() {   // a far trip rises out to see the planet, then comes down on the place
  const p = clamp((T - trav.t0) / trav.D, 0, 1), e = p * p * (3 - 2 * p), a = trav.a, b = trav.b;
  cam.th = lerp(a.th, b.th, e); cam.ph = lerp(a.ph, b.ph, e); cam.yaw = lerp(a.yaw, b.yaw, e);
  cam.z = lerp(a.z, b.z, e) + (trav.far ? Math.sin(Math.PI * p) * Math.max(0, .62 - Math.max(a.z, b.z) * .5) : 0);
  if (p >= 1) { mode = 'arrived'; trav = null; showCard(here); }
}
function update(dt) {
  T += dt; U_.uT.value = T;
  if (mode === 'travel') travel();
  else if (mode === 'idle' && !dragging && !REDUCE) { idleT += dt; if (idleT > 2 && cam.z > .5) cam.th += dt * .03; }
  else if (mode === 'dive') {
    const p = clamp((T - diveT0) / 2.4, 0, 1), m = PLACES.metro, k = 1 - Math.exp(-dt * 3);
    cam.th = lerp(cam.th, m.th, k); cam.ph = lerp(cam.ph, .045 - 1.1 / RP, k); cam.yaw = lerp(cam.yaw, Math.PI / 2, k);
    cam.z = lerp(cam.z, -.3, k * (.6 + p));
    fadeEl.style.opacity = smooth(.45, .95, p);
    if (p >= 1) location.href = diveHref;
  }
  simK = lerp(simK, simOn ? 1 : 0, 1 - Math.exp(-dt * 4));
  focus = cityAt(cam.th);
  const m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  futK = lerp(futK, futOn ? 1 : 0, 1 - Math.exp(-dt * 4));
  U_.uFut.value = futK; U_.uLean.value = lerp(U_.uLean.value, leanOn ? 1 : 0, 1 - Math.exp(-dt * 2.5));
  const ghosts = futK > .05;
  PEOPLE.list.forEach((w, i) => {
    w.th += w.v * dt * 1.5;
    if (distOf(w.th) !== w.d) w.v = -w.v;
    const a = w.v > 0 ? 0 : Math.PI, bob = k => RP + Hgt(w.th - w.v * k, w.ph) + Math.abs(Math.sin((T - k) * 7 + w.s)) * .05;
    frameAt(w.th, w.ph, a, bob(0));
    w.p = O;
    m4.set(X[0], Y[0], Z[0], O[0], X[1], Y[1], Z[1], O[1], X[2], Y[2], Z[2], O[2], 0, 0, 0, 1);
    PEOPLE.mb.setMatrixAt(i, m4);
    PEOPLE.mu.setMatrixAt(i, wet(WX[w.cid]) && ih(w.s, 9, 9) < .85 ? m4 : zero);
    if (ghosts) GHOSTS.forEach((g, j) => {
      const k = .45 * (j + 1); frameAt(w.th - w.v * 1.5 * k, w.ph, a, bob(k));
      g.setMatrixAt(i, m4.set(X[0], Y[0], Z[0], O[0], X[1], Y[1], Z[1], O[1], X[2], Y[2], Z[2], O[2], 0, 0, 0, 1));
    });
  });
  DOGS.who.forEach((w, i) => {
    const th = w.th + Math.sign(w.v) * .9 / RP;
    frameAt(th, w.ph + .006, w.v > 0 ? 0 : Math.PI, RP + Hgt(th, w.ph) + Math.abs(Math.sin(T * 11 + w.s)) * .04);
    DOGS.m.setMatrixAt(i, m4.set(X[0], Y[0], Z[0], O[0], X[1], Y[1], Z[1], O[1], X[2], Y[2], Z[2], O[2], 0, 0, 0, 1));
  });
  for (const g of GHOSTS) { g.count = ghosts ? PEOPLE.list.length : 0; g.instanceMatrix.needsUpdate = true; }
  for (const [g, a] of [[GHOSTS[0], .4], [GHOSTS[1], .18]]) g.material.uniforms.uA.value = a * futK;
  PEOPLE.mb.instanceMatrix.needsUpdate = PEOPLE.mu.instanceMatrix.needsUpdate = DOGS.m.instanceMatrix.needsUpdate = true;
  for (const b of BOATS) {
    b.th += b.v * dt;
    if (b.th < b.span[0] + .03 || b.th > b.span[1] - .03) b.v = -b.v;
    placeM(b.o, b.th, b.lane, b.v > 0 ? 0 : Math.PI, RP + WATER + Math.sin(T * 1.3 + b.ph0) * .05);
  }
  if (letter) { const p = (T - letter.t0) * .045; placeM(letter.o, letter.th + p, RIVC, 0, RP + WATER + Math.sin(T * 1.5) * .06); if (p > TAU) { scene.remove(letter.o); letter = null; } }
  PY.rotateY(dt * .012);
  for (const c of CLOUDS) {
    const w = WX[cityAt(c.th).id], k = smooth(c.rank - .2, c.rank + .05, clamp(w.cloud / 100 + wet(w) * .4, 0, 1.2));
    c.th += dt * .004 * (1 + w.wind / 20);
    placeM(c.o, c.th, c.ph, 0, c.r, Math.max(.001, k));
  }
  const rer = lerp(.72, 1.3, (T * .02) % 1); placeM(TRAIN, rer, RIV[0] - .012, 0, RP + Hgt(rer, RIV[0] - .012) + .05);
  const mt = lerp(1.42, 3.45, (T * .018) % 1); placeM(METROT, mt, VIA, 0, RP + Hgt(mt, VIA) + 3.35);
  const pa = T * .25; placeM(PLANE, .5 + Math.cos(pa) * .1, .14 + Math.sin(pa) * .1, pa + Math.PI / 2, RP + 9 + Math.sin(T * .7));
  adrift(dt); forceLines(dt);
  if (fling && !dragging && mode !== 'dive' && mode !== 'travel') {   // the planet keeps turning after a throw, slowing
    drag(fling.vx * dt, fling.vy * dt, fling.turn); const f = Math.exp(-dt * 2.4); fling.vx *= f; fling.vy *= f;
    if (Math.hypot(fling.vx, fling.vy) < 4) fling = null;
  }
  HOV.k = lerp(HOV.k, HOV.i >= 0 && !dragging ? 1 : 0, 1 - Math.exp(-dt * 10)); U_.uHov.value.w = HOV.k;
  for (const e of ELE) { e.th += dt * .0015; if (e.th > 4.08) e.th = 3.66; placeM(e.o, e.th, e.ph, Math.sin(T * .1 + e.ph0) * .2, RP + Hgt(e.th, e.ph) - .1, e.s); }
  feasts(dt);
}
function feasts(dt) {   // fireworks over the cities having their feast, after dark
  for (const c of CITIES) {
    if (!FIRE[c.id] || sunOf(c)[2] < .6 || Math.random() > dt * 1.4) continue;
    const th = lerp(c.span[0], c.span[1], Math.random()), ph = (Math.random() - .3) * .4, [U] = frame(th, ph), r = RP + 16 + Math.random() * 10;
    const col = rgb(pick(Math.random() * 1e6 | 0, [P.gold, P.red, P.rose, P.mint, P.white, P.lemon])).map(v => v / 255);
    for (let k = 0; k < 90; k++) {
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u), sp = 3 + Math.random() * 2;
      FW.push({ p: [U[0] * r, U[1] * r, U[2] * r], v: [s * Math.cos(a) * sp, u * sp, s * Math.sin(a) * sp], c: col, t: 0, life: 1.4 + Math.random() });
    }
  }
  while (FW.length > FWN) FW.shift();
  for (let i = FW.length - 1; i >= 0; i--) {
    const f = FW[i]; f.t += dt;
    if (f.t > f.life) { FW.splice(i, 1); continue; }
    const l = Math.hypot(...f.p);
    for (let k = 0; k < 3; k++) { f.v[k] = f.v[k] * (1 - dt * 1.2) - f.p[k] / l * dt * 2.2; f.p[k] += f.v[k] * dt; }
  }
  FW.forEach((f, i) => { const k = 1 - f.t / f.life; fwPos.set(f.p, i * 3); fwCol.set([f.c[0] * k, f.c[1] * k, f.c[2] * k], i * 3); });
  fwGeo.setDrawRange(0, FW.length); fwGeo.attributes.position.needsUpdate = fwGeo.attributes.color.needsUpdate = true;
}
function weather(dist) {   // rain or snow in a box around what the camera looks at
  const w = WX[focus.id], snow = w.kind === 'snow';
  rainMesh.visible = (wet(w) || snow) && dist < 60;
  if (!rainMesh.visible) return;
  const [U, E, N] = frame(cam.th, cam.ph), base = RP + Hgt(cam.th, cam.ph), fall = snow ? 1.5 : 18, len = snow ? .12 : .7;
  rainMat.opacity = snow ? .9 : .5; rainMat.color.set(snow ? 0xffffff : 0xcfe0ff);
  for (let i = 0; i < RAINN; i++) {
    const d = RAIN[i]; d[1] -= fall / 60; if (d[1] < 0) d[1] += 24;
    const x = d[0] + (snow ? Math.sin(T + i) * .3 : 0), y = base + d[1], z = d[2];
    const px = E[0] * x + N[0] * z + U[0] * y, py = E[1] * x + N[1] * z + U[1] * y, pz = E[2] * x + N[2] * z + U[2] * y;
    rainPos.set([px, py, pz, px - U[0] * len + E[0] * len * .2, py - U[1] * len + E[1] * len * .2, pz - U[2] * len + E[2] * len * .2], i * 6);
  }
  rainGeo.attributes.position.needsUpdate = true;
}

const SUNA = U_.uSun.value;
let hudText = '', skyKey = '', sky2Key = '';
function lightUp() {   // every longitude's sun, blended across the cities' borders
  const suns = CITIES.map(sunOf);
  for (let i = 0; i < NS; i++) {
    const w = cityWeights(i / NS * TAU), s = [0, 0, 0, 0];
    w.forEach((k, j) => { for (let m = 0; m < 4; m++) s[m] += suns[j][m] * k; });
    SUNA[i].set(...s);
  }
  return suns;
}
function setSky(el, c, key) {
  const [t, b] = skyOf(c), k = `linear-gradient(180deg, rgb(${t.map(Math.round)}) 0%, rgb(${b.map(Math.round)}) 78%)`;
  if (k !== key) el.style.background = k;
  return [k, b];
}
function render() {
  const suns = lightUp(), dist = shot(cam, camera), fi = CITIES.indexOf(focus), s = suns[fi], night = s[2];
  const [k1, bot] = setSky(skyEl, focus, skyKey); skyKey = k1;
  U_.uFog.value.setRGB(bot[0] / 255, bot[1] / 255, bot[2] / 255);
  U_.uFogR.value.set(dist * .95, dist * .95 + 90 + dist * .6);
  const [st] = skyOf(focus); U_.uSkyT.value.setRGB(st[0] / 255, st[1] / 255, st[2] / 255); U_.uSkyB.value.copy(U_.uFog.value); U_.uNight.value = night;
  starMat.opacity = night * .9;
  const [U, E, N] = frame(cam.th, cam.ph), dir = new THREE.Vector3();
  if (night > .5) dir.set(...[0, 1, 2].map(i => U[i] * .8 + E[i] * .35 - N[i] * .45));
  else dir.set(...[0, 1, 2].map(i => U[i] * Math.sin(s[0]) + (E[i] * Math.cos(s[1]) - N[i] * Math.sin(s[1])) * Math.cos(s[0])));
  sunDisc.position.copy(camera.position).addScaledVector(dir.normalize(), 1000); sunDisc.lookAt(camera.position);
  sunDisc.material.color.set(night > .5 ? 0xf4f0ff : s[3] > .3 ? 0xffb070 : 0xfff0c0); sunDisc.scale.setScalar(night > .5 ? .6 : 1);
  weather(dist); words(dist);
  if (simK < .01) { renderer.setScissorTest(false); renderer.render(scene, camera); seamEl.hidden = sky2El.hidden = true; return; }
  // elsewhere: the right part of the screen shows the other end of the life at the same instant
  const twin = focus.id === 'shanghai' ? CITY.paris : CITY.shanghai, seam = Math.round(lerp(W_, W_ * .5, simK));
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, seam, H_); renderer.render(scene, camera);
  shot({ th: twin.mid + (cam.th - focus.mid) * .3, ph: cam.ph, z: cam.z, yaw: cam.yaw }, cam2);
  const [k2, b2] = setSky(sky2El, twin, sky2Key); sky2Key = k2;
  U_.uFog.value.setRGB(b2[0] / 255, b2[1] / 255, b2[2] / 255);
  renderer.setScissor(seam, 0, W_ - seam, H_); renderer.render(scene, cam2);
  sky2El.hidden = seamEl.hidden = false; sky2El.style.clipPath = `inset(0 0 0 ${seam}px)`; seamEl.style.left = `${seam - 2}px`;
}
function hud() {
  const c = focus, w = WX[c.id], h = hourIn(c), f = festOf(c.id);
  const t = `<b>${c.name}</b> ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')} · ${Math.round(w.temp)} °C · ${wxLabel(w)}${f ? ` · ${f}` : ''}`;
  if (t !== hudText) { wxEl.innerHTML = t; hudText = t; }
}

// ---- input ------------------------------------------------------------------------------------------------

function pickAt(x, y) {   // the nearest place on screen, if it faces the camera
  let best = null, bd = 1e9;
  const test = (id, th, ph, lift) => {
    const [U] = frame(th, ph), r = RP + Hgt(th, ph) + lift, v = V(U[0] * r, U[1] * r, U[2] * r);
    if (v.clone().sub(camera.position).dot(V(...U)) > 0) return;
    v.project(camera); const d = Math.hypot((v.x + 1) / 2 * W_ - x, (1 - v.y) / 2 * H_ - y);
    if (d < bd) { bd = d; best = id; }
  };
  for (const id in PLACES) test(id, PLACES[id].th, PLACES[id].ph, 2);
  test('eleph', ELE[2].th, ELE[2].ph, 1.5);
  return bd < 60 ? best : null;
}
function groundAt(x, y) {   // (θ, φ) under the pointer, on the sphere
  const ray = new THREE.Raycaster(); ray.setFromCamera({ x: x / W_ * 2 - 1, y: 1 - y / H_ * 2 }, camera);
  const o = ray.ray.origin, d = ray.ray.direction, b = o.dot(d), disc = b * b - (o.lengthSq() - RP * RP);
  if (disc < 0) return null;
  const p = o.clone().addScaledVector(d, -b - Math.sqrt(disc));
  return [Math.atan2(p.x, p.z), Math.asin(p.y / RP)];
}
const HOV = { i: -1, k: 0, at: null };   // the building under the mouse: it rises a little
function lotAt(x, y) {   // the nearest building on screen, within 30 px, facing the camera
  const v = new THREE.Vector3(), cp = camera.position;
  let best = -1, bd = 900;
  for (let i = 0; i < LOTS.length; i++) {
    const L = LOTS[i];
    if (!L.u) { const [U] = frame(L.th, L.ph), r = RP + Hgt(L.th, L.ph) + 2; L.u = U; L.p = U.map(u => u * r); }
    if ((L.p[0] - cp.x) * L.u[0] + (L.p[1] - cp.y) * L.u[1] + (L.p[2] - cp.z) * L.u[2] > 0) continue;
    v.set(...L.p).project(camera);
    if (v.z > 1) continue;
    const dx = (v.x + 1) / 2 * W_ - x, dy = (1 - v.y) / 2 * H_ - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function hover() {   // once a frame, not per mouse event
  if (!HOV.at || dragging || PTR.size > 1) return;
  const [x, y] = HOV.at; HOV.at = null;
  const pl = pickAt(x, y), i = pl ? -1 : lotAt(x, y);
  if (i >= 0) U_.uHov.value.set(...LOTS[i].u, U_.uHov.value.w);
  HOV.i = i; cv.style.cursor = i >= 0 || pl ? 'pointer' : '';
}
function click(x, y) {
  const id = pickAt(x, y);
  if (id === 'eleph') { mode = 'arrived'; here = null; return showCard('eleph'); }
  if (id) return go(id);
  const li = lotAt(x, y);
  if (li >= 0) return visit(LOTS[li]);
  const g = groundAt(x, y);
  if (g && cam.z > .45) {   // far out: come down where the click was
    trav = { a: { ...cam }, b: { ...cam, th: cam.th + wrapA(g[0] - cam.th), ph: clamp(g[1], -1.4, 1.4), z: .24 }, t0: T, D: 1.8, far: false };
    mode = 'travel'; here = cityAt(g[0]).id; return;
  }
  if (mode === 'arrived') leave();
}
function drag(dx, dy, turn) {   // (dx, dy) px: outside, roll the planet any way, under it too; in the street, slide the ground or turn the head
  if (turn) { cam.yaw -= dx * .006; return; }
  if (cam.z > .7) { cam.th -= dx * .005; cam.el = clamp(cam.el + dy * .005, -1.5, 1.5); return; }
  const k = (distOfZ(cam.z) + 6) / H_ * .9 / RP, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), fwd = dy * k, right = -dx * k;
  cam.th += (fwd * cy + right * sy) / Math.cos(cam.ph); cam.ph = clamp(cam.ph + fwd * sy - right * cy, -1.45, 1.45);
}
function zoomBy(dz, x, y) {   // toward the point under (x, y), as a map does
  const z0 = cam.z; cam.z = clamp(cam.z + dz, 0, 1);
  if (cam.z >= z0 || x == null) return;
  const g = groundAt(x, y);
  if (!g) return;
  const k = clamp((z0 - cam.z) / Math.max(z0, .1), 0, .4) * .8;
  cam.th += wrapA(g[0] - cam.th) * k;
  if (cam.z < .8) cam.ph = clamp(cam.ph + (clamp(g[1], -.6, .6) - cam.ph) * k, -1.2, 1.2);
}
const PTR = new Map();   // pointers down: id → [x, y]
let fling = null, pinch = null;
const twoOf = () => { const [a, b] = [...PTR.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch { /* a pointer already gone */ }
  PTR.set(e.pointerId, [e.clientX, e.clientY]); fling = null; idleT = 0;
  if (PTR.size === 2) { pinch = twoOf(); dragging = null; if (mode === 'arrived') leave(); return; }
  dragging = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, vx: 0, vy: 0, turn: e.button === 2 || e.shiftKey };
});
cv.addEventListener('pointermove', e => {
  if (PTR.has(e.pointerId)) PTR.set(e.pointerId, [e.clientX, e.clientY]);
  if (!dragging && !pinch) { if (e.pointerType === 'mouse') HOV.at = [e.clientX, e.clientY]; return; }
  if (mode === 'dive') return;
  if (pinch && PTR.size === 2) {   // two fingers: pinch to zoom, twist to turn, move together to slide
    const n = twoOf();
    zoomBy((pinch.d - n.d) * .0018, n.m[0], n.m[1]);
    const da = wrapA(n.a - pinch.a);
    if (cam.z > .7) cam.th -= da; else cam.yaw -= da;
    drag(n.m[0] - pinch.m[0], n.m[1] - pinch.m[1], false);
    pinch = n; return;
  }
  if (!dragging) return;
  const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y, dt = Math.max(1, e.timeStamp - dragging.t) / 1000;
  dragging.x = e.clientX; dragging.y = e.clientY; dragging.t = e.timeStamp;
  dragging.vx = lerp(dragging.vx, dx / dt, .5); dragging.vy = lerp(dragging.vy, dy / dt, .5);
  if (!dragging.moved && Math.hypot(e.clientX - dragging.x0, e.clientY - dragging.y0) < 6) return;
  if (!dragging.moved) { dragging.moved = true; HOV.i = -1; if (mode !== 'idle') leave(); }
  drag(dx, dy, dragging.turn);
});
const up = e => {
  PTR.delete(e.pointerId);
  if (pinch) { if (PTR.size < 2) pinch = null; return; }
  const d = dragging; dragging = null;
  if (!d || mode === 'dive') return;
  if (!d.moved) { if (e.type === 'pointerup') click(e.clientX, e.clientY); return; }
  if (e.timeStamp - d.t < 80 && Math.hypot(d.vx, d.vy) > 60 && !REDUCE) fling = { vx: d.vx, vy: d.vy, turn: d.turn };   // let go while moving: it carries on
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { HOV.at = null; HOV.i = -1; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => {
  e.preventDefault(); idleT = 0;
  if (mode === 'travel' || mode === 'dive') return;
  if (mode === 'arrived') leave();
  fling = null; zoomBy(e.deltaY * (e.deltaMode === 1 ? 30 : 1) * .0009, e.clientX, e.clientY);
}, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const i = order.indexOf(here), k = e.key.toLowerCase();
  if (/^[1-9]$/.test(e.key) && order[+e.key - 1]) go(order[+e.key - 1]);
  else if (e.key === 'ArrowRight') go(order[(i + 1 + order.length) % order.length] ?? order[0]);
  else if (e.key === 'ArrowLeft') go(order[(Math.max(i, 0) - 1 + order.length) % order.length]);
  else if (e.key === 'Escape') leave();
  else if (k === 'p') postcardNow = true;
  else if (k === 's') simOn = !simOn;
  else if (k === 'b') futOn = !futOn;
  else if (k === 'l') leanOn = !leanOn;
  else return;
  e.preventDefault();
});
links.forEach(a => a.addEventListener('click', e => {
  if (here === a.dataset.place && mode === 'arrived') { if (here === 'metro') { e.preventDefault(); dive(a.href); } return; }
  e.preventDefault(); go(a.dataset.place);
}));
document.querySelector('.postcard')?.addEventListener('click', () => { postcardNow = true; });
document.querySelector('.sim')?.addEventListener('click', () => { simOn = !simOn; });
document.querySelector('.fut')?.addEventListener('click', () => { futOn = !futOn; });
document.querySelector('.lean')?.addEventListener('click', () => { leanOn = !leanOn; });
card.querySelector('.go').addEventListener('click', e => { if (here === 'metro') { e.preventDefault(); dive(e.currentTarget.href); } });
addEventListener('pageshow', e => { if (e.persisted && mode === 'dive') { mode = 'idle'; here = null; fadeEl.style.opacity = 0; cam.z = .3; } });   // back from the métro page
addEventListener('resize', resize);

resize(); loadWeather();
if (q.has('go')) setTimeout(() => go(q.get('go')), 400);
else if (isDawn(hourIn(HOME))) setTimeout(() => go('home', true), 2200);
if (q.has('dive')) setTimeout(() => dive('#'), 3500);
const FF = +q.get('ff') || 0, PERF = [];
function perf(ms) {   // ?perf: draw calls, triangles, JS time per frame (in the title, for tests)
  PERF.push(ms);
  if (PERF.length % 3 === 0) document.title = `PERF build ${BUILDMS | 0}ms calls ${renderer.info.render.calls} tris ${(renderer.info.render.triangles / 1e3) | 0}k js ${(PERF.reduce((a, b) => a + b) / PERF.length).toFixed(2)}ms n ${PERF.length}`;
}
let last = performance.now();
(function frameLoop(t) {
  const dt = clamp((t - last) / 1000, 0, .05); last = t;
  if (!document.hidden) {
    for (let i = 0; i < FF; i++) update(.05);
    const t0 = performance.now();
    hover(); update(dt); render(); hud();
    if (q.has('perf')) perf(performance.now() - t0);
    if (postcardNow) { postcardNow = false; sendPostcard(); }   // right after the render, while the canvas still holds it
    if (flash > 0) { flash = Math.max(0, flash - dt); fadeEl.style.background = '#fff'; fadeEl.style.opacity = flash; }
    else if (mode !== 'dive') { fadeEl.style.background = ''; fadeEl.style.opacity = 0; }
  }
  requestAnimationFrame(frameLoop);
})(last);
