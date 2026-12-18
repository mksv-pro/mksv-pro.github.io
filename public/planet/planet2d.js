// The little planet (planet/): a globe turning under a walker dressed by the real weather, a radial
// town on its rim made of the cities of a life (the Minho coast and Porto, Ozoir, Paris, Shanghai), the
// site's versions as places on it, a camera on springs, and Boccioni's futurist colours.
// World: globe radius R, centre at the origin, y down. A rim point at angle a (clockwise from the
// top) is at (r sin a, -r cos a) in the globe frame, which the canvas turns by `rot`.
// Buildings are drawn in a local frame (x along the street, y up negative) and bent onto the rim by
// tp(): their verticals all run through the centre, the page's one vanishing point.
// Test hooks: ?t= ?w=rain|snow|storm|fog|clear ?wind= (every city), ?porto=rain (one city), ?h=Paris hour,
// ?go=<place>, ?f=0 (the ink-and-blue palette), ?ins=1 (inside the planet), ?clock=1, ?ff=n (n extra
// simulation steps a frame: fast-forward, for headless screenshots), ?a=<angle> (start facing that rim angle),
// ?sim=1 (simultaneity), ?date=YYYY-MM-DD (the feasts of that day).

const cv = document.querySelector('canvas.world'), CTX = cv.getContext('2d');
let ctx = CTX;   // swapped for a Rec while a cached drawing is recorded
const card = document.querySelector('.card'), wxEl = document.querySelector('.wx');
const links = [...document.querySelectorAll('nav.places a')];
const q = new URLSearchParams(location.search);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = 1000, TAU = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const tri = x => 1 - Math.abs(((x % 2) + 2) % 2 - 1);            // 0..1..0, period 2
const wrapA = a => ((a % TAU) + TAU + Math.PI) % TAU - Math.PI;  // to [-π, π)
const ih = (a, b, c) => {  // integer hash -> [0,1)
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---- palette: the ink-and-blue base, slid toward Boccioni's ochres/violets by `fu` ---------------

const hexA = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixA = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
const css = A => `rgb(${A[0] | 0},${A[1] | 0},${A[2] | 0})`;
const BASE = { ink: '#1d1b22', blue: '#2347b8', deep: '#1b3796', cream: '#f3ead6', red: '#c8402e',
  paper: '#fbf9f4', skin: '#f1c9a5', pants: '#3b3843', gold: '#f2c14e', grey: '#d9d3c7', stone: '#ece2cc',
  zinc: '#8e9aae', ochre: '#e6b46e', rose: '#e9a48c', green: '#4f7d62', sand: '#eddcb4', grass: '#c9b26a' };
const FUT = { ink: '#2a1830', blue: '#2c6e58', deep: '#4a2f7a', cream: '#f0c070', red: '#e8572a',
  paper: '#f6dcb4', skin: '#f0b48a', pants: '#4a2f5e', gold: '#f8c630', grey: '#c99ac0', stone: '#eaa760',
  zinc: '#7a4f9a', ochre: '#f28a3a', rose: '#e2508a', green: '#2f8f5a', sand: '#f2b860', grass: '#d99a3a' };
const BA = {}, FA = {};
for (const k in BASE) { BA[k] = hexA(BASE[k]); FA[k] = hexA(FUT[k]); }
const P = {}, PA = {}, PB = {}, PF = {};   // live palette; the back ring's and the skyline's, faded into the sky
function palette(fu, skyA) {
  for (const k in BA) {
    PA[k] = mixA(BA[k], FA[k], fu); P[k] = css(PA[k]);
    PB[k] = css(mixA(PA[k], skyA, .4)); PF[k] = css(mixA(PA[k], skyA, .62));
  }
}
palette(0, hexA('#fbf9f4'));

// ---- globe texture: 3D value-noise fbm on the sphere, baked once ---------------------------------

function vn(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const c = (i, j, k) => ih(X + i, Y + j, Z + k);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
              lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function fbm(x, y, z) {
  let s = 0, a = .5, f = 1;
  for (let o = 0; o < 5; o++) { s += a * vn(x * f, y * f, z * f); a *= .5; f *= 2.03; }
  return s / .96875;
}
function makeGlobe(S) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data, r = S / 2;
  const land = [35, 71, 184], deep = [27, 55, 152], sea = [243, 234, 214], ice = [252, 251, 248];
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = (px + .5 - r) / r, y = (py + .5 - r) / r, rr = x * x + y * y;
    if (rr > 1) continue;
    const z = Math.sqrt(1 - rr), y2 = y * .94 - z * .34, z2 = y * .34 + z * .94;  // axis tilted 20°
    const n = fbm(x * 1.7 + 3.1, y2 * 1.7 + 7.7, z2 * 1.7 + 1.3) + (ih(px, py, 9) - .5) * .03;
    let col = n > .62 ? deep : n > .53 ? land : sea;
    if (n > .47 && fbm(x * 3 + 11, y2 * 3, z2 * 3 + 5) > .68) col = ice;
    const k = .9 + .1 * z, i = (py * S + px) * 4;
    d[i] = col[0] * k; d[i + 1] = col[1] * k; d[i + 2] = col[2] * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
const GLOBE = makeGlobe(1200), GLOBE_F = document.createElement('canvas');
{   // the futurist globe, tinted once (a 'color' blend over the disc each frame cost ~2 ms of GPU)
  GLOBE_F.width = GLOBE_F.height = 1200; const g = GLOBE_F.getContext('2d');
  g.drawImage(GLOBE, 0, 0); g.globalCompositeOperation = 'color'; g.globalAlpha = .55; g.fillStyle = '#c0602e'; g.fillRect(0, 0, 1200, 1200);
  g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(GLOBE, 0, 0);
}

// ---- the cities on the rim: each its own clock, sun and weather -------------------------------------

// span: rim angles (rad, clockwise from the top); geo: lat, lon (deg); tz: IANA zone; t: mean temp by month
const CITIES = [
  { id: 'ancora', name: 'Vila Praia de Âncora', span: [-1.5, -.95], geo: [41.81, -8.86], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'viana', name: 'Viana do Castelo', span: [-.95, -.45], geo: [41.69, -8.83], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'porto', name: 'Porto', span: [-.45, .35], geo: [41.15, -8.61], tz: 'Europe/Lisbon', t: 'pt' },
  { id: 'ozoir', name: 'Ozoir-la-Ferrière', span: [.68, 1.35], geo: [48.76, 2.67], tz: 'Europe/Paris', t: 'fr' },
  { id: 'paris', name: 'Paris', span: [1.35, 3.6], geo: [48.86, 2.35], tz: 'Europe/Paris', t: 'fr' },
  { id: 'shanghai', name: 'Shanghai', span: [4.15, 4.783], geo: [31.23, 121.47], tz: 'Asia/Shanghai', t: 'cn' },
];
const CITY = Object.fromEntries(CITIES.map(c => [c.id, c]));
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
  c.SR = noon - len / 2; c.SS = noon + len / 2; c.len = len;
}
let hOverride = q.has('h') ? +q.get('h') : null;   // ?h= is Paris time
const hourIn = c => ((hOverride != null ? hOverride - CITY.paris.off : Date.now() / 36e5 % 24) + c.off + 48) % 24;
const HOME = CITY.ozoir, isDawn = h => h > HOME.SR - 1 && h < HOME.SR + 1;
const moonPhase = (((Date.now() / 864e5 - 10962.76) / 29.530588) % 1 + 1) % 1;  // 0 new, .5 full

function sky(h, c) {  // [top, bottom, night 0..1], colours as arrays
  const { SR, SS } = c;
  const K = [[SR - 1.6, '#151b36', '#2b3462', 1], [SR - .3, '#e8a99a', '#f8dcc0', .2],
    [SR + 1.1, '#eef1f4', '#fbf9f4', 0], [SS - 1, '#eef1f4', '#fbf9f4', 0], [SS + .3, '#e9a185', '#f5d3b4', .25],
    [SS + 1.6, '#151b36', '#2b3462', 1]];
  if (h <= K[0][0] || h >= K[5][0]) return [hexA(K[0][1]), hexA(K[0][2]), 1];
  let i = 0; while (h > K[i + 1][0]) i++;
  const t = (h - K[i][0]) / (K[i + 1][0] - K[i][0]);
  return [mixA(hexA(K[i][1]), hexA(K[i + 1][1]), t), mixA(hexA(K[i][2]), hexA(K[i + 1][2]), t), lerp(K[i][3], K[i + 1][3], t)];
}

// ---- the calendar: each city's feasts, by the real date (?date=YYYY-MM-DD to see another) ---------------

const TODAY = q.has('date') ? new Date(q.get('date') + 'T12:00') : new Date();
const CNY = { 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23] };  // Chinese New Year
function between(m0, d0, m1, d1) {
  const v = (TODAY.getMonth() + 1) * 100 + TODAY.getDate(), a = m0 * 100 + d0, b = m1 * 100 + d1;
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}
const FEST = {
  joao: between(6, 18, 6, 25),       // São João, Porto: paper balloons, flags, fireworks at midnight
  agonia: between(8, 14, 8, 24),     // the Romaria d'Agonia, Viana: flower carpets, dancers, fireworks
  quatorze: between(7, 13, 7, 14),   // the 14th of July, Paris
  noel: between(12, 1, 1, 6),        // Christmas lights in Paris, a tree in Ozoir
  reveillon: between(12, 31, 1, 1),  // fireworks everywhere
  cny: (() => { const c = CNY[TODAY.getFullYear()]; if (!c) return false; const d = (TODAY - new Date(TODAY.getFullYear(), c[0] - 1, c[1])) / 864e5; return d > -2 && d < 16; })(),
};
const festOf = id => ({ porto: FEST.joao && 'São João', viana: FEST.agonia && 'Agonia', paris: (FEST.quatorze && '14 juillet') || (FEST.noel && 'Noël'),
  ozoir: FEST.noel && 'Noël', shanghai: FEST.cny && 'Chinese New Year' })[id] || (FEST.reveillon && 'Réveillon') || '';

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
  seedSky(); hudText = '';
}
const wet = w => w.kind === 'rain' || w.kind === 'storm' ? 1 : 0;
const wxLabel = w => ({ clear: w.cloud > 60 ? 'cloudy' : 'clear', rain: 'rain', snow: 'snow', storm: 'storm', fog: 'fog' })[w.kind] || w.kind;

// how much each city owns rim angle a: 1 inside its span, fading over ~.12 rad beyond (the gaps between
// cities, the airfield and the savanna, borrow from their neighbours)
function cityWeights(a) {
  const w = CITIES.map(c => { const d = Math.max(0, wrapA(c.span[0] - a), wrapA(a - c.span[1])); return Math.exp(-((d / .12) ** 2)); });
  const s = w.reduce((x, y) => x + y, 0) || 1;
  return w.map(x => x / s);
}
function localWx(a) {  // the weather where angle a is, blended across the borders
  const w = cityWeights(a), top = CITIES[w.indexOf(Math.max(...w))], o = { w, city: top, kind: WX[top.id].kind, dir: WX[top.id].dir,
    temp: 0, wind: 0, rain: 0, snow: 0, fog: 0, storm: 0 };
  CITIES.forEach((c, i) => {
    const x = WX[c.id], k = w[i];
    o.temp += x.temp * k; o.wind += x.wind * k; o.rain += wet(x) * k;
    o.snow += (x.kind === 'snow') * k; o.fog += (x.kind === 'fog') * k; o.storm += (x.kind === 'storm') * k;
  });
  return o;
}
function outfit(w, v = 0) {  // v: a passer-by's seed, for some variety
  const t = w.temp + (v ? (ih(v, 1, 1) - .5) * 6 : 0), rainy = w.rain > .5;
  const coats = [P.blue, P.red, P.green, P.ochre, P.pants];
  return { coat: v ? coats[ih(v, 2, 1) * 5 | 0] : t < 15 ? P.blue : t < 25 ? P.paper : P.cream,
    long: t < 5, scarf: t < 5, breath: t < 5 && !v,
    hat: t < 10 ? 'beanie' : t > 24 ? 'cap' : (v && ih(v, 3, 1) < .2 ? 'cap' : null),
    hatCol: v ? [P.red, P.blue, P.ochre][ih(v, 4, 1) * 3 | 0] : P.red,
    glasses: t > 24 && !rainy, umbrella: rainy && (!v || ih(v, 5, 1) < .85), ice: t > 27 && !rainy && (!v || ih(v, 6, 1) < .3) };
}

// ---- camera: springs toward a target set by the director ------------------------------------------

let W = 0, H = 0, DPR = 1;
const VIG = document.createElement('div');   // the vignette: a CSS layer over the canvas, composited for free
VIG.className = 'vig'; cv.after(VIG);
let vigA = -1;
const home = { x: 0, y: -R, z: 1 };
const cam = { x: 0, y: 0, z: .3, roll: 0, vx: 0, vy: 0, vz: 0, vr: 0 };
const tgt = { x: 0, y: 0, z: 1, roll: 0 };
const outZ = () => Math.min(W, H) * .3 / R, insideZ = () => Math.min(W, H) * .47 / R;
const closeZ = () => home.z * 1.7, closeY = -R - 80;
let fine = 1, slow = 0; const late = [];   // the drawing's share of the screen's pixels, given up for sixty frames a second
function pace(dt) {
  if (zoomStill < 8 || dt <= 0 || late.push(dt) < 40) return;
  const m = late.sort((a, b) => a - b).slice(0, 36).reduce((a, b) => a + b) / 36; late.length = 0;
  slow = m > .018 ? slow + 1 : 0;
  if (slow > 1 && fine > .7) { slow = 0; fine = Math.max(.7, fine * .85); resize(); }
}
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.8e6 / (W * H))) * fine;   // at most ~2.8 Mpx drawn: big and dense screens are scaled up
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  VIG.style.background = `radial-gradient(circle, rgba(29,27,34,0) ${Math.min(W, H) * .35}px, rgba(29,27,34,1) ${Math.max(W, H) * .75}px)`;
  home.z = Math.max(W * .62, H * .55) / R; home.y = -R - .1 * H / home.z;
}
function spring(k, dt, stiff, damp = .85) {
  const v = 'v' + (k === 'roll' ? 'r' : k);
  cam[v] += (stiff * (tgt[k] - cam[k]) - 2 * Math.sqrt(stiff) * damp * cam[v]) * dt;
  cam[k] += cam[v] * dt;
}
const shk = { x: 0, y: 0 };
let S_ = 1;  // world -> CSS px scale of the layer being drawn
const lz = f => home.z * Math.pow(cam.z / home.z, f);
function layer(f) {  // parallax: f=0 pinned to the home view, f=1 the camera, f>1 foreground
  const lx = lerp(home.x, cam.x, f), ly = lerp(home.y, cam.y, f), z = lz(f);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.translate(W / 2 + shk.x, H / 2 + shk.y); ctx.rotate(cam.roll * f); ctx.scale(z, z); ctx.translate(-lx, -ly);
  S_ = z;
}
function w2s(x, y, f = 1) {
  const lx = lerp(home.x, cam.x, f), ly = lerp(home.y, cam.y, f), z = lz(f);
  const dx = (x - lx) * z, dy = (y - ly) * z, c = Math.cos(cam.roll * f), s = Math.sin(cam.roll * f);
  return [W / 2 + dx * c - dy * s, H / 2 + dx * s + dy * c];
}
let rot = q.has('a') ? -q.get('a') : .15, insDir = 1;
const gw2s = (a, h = 0) => { const r = R + h * insDir; return w2s(r * Math.sin(a + rot), -r * Math.cos(a + rot)); };
const onScreen = (p, m = 80) => p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;

// ---- ink: every shape is densified, jittered (re-seeded 3×/s: the "boiling" line) and, when a warp
// is set, bent onto the rim. M is a small local affine stack used inside warped drawings. ---------

let sid = 0, boil = 0, WP = null;   // WP: {a, dir}, the rim angle a local drawing is bent onto
const M = [1, 0, 0, 1, 0, 0], MS = [];
const mPush = () => MS.push(M.slice());
const mPop = () => { const m = MS.pop(); for (let i = 0; i < 6; i++) M[i] = m[i]; };
const mT = (x, y) => { M[4] += M[0] * x + M[2] * y; M[5] += M[1] * x + M[3] * y; };
const mR = a => {
  const c = Math.cos(a), s = Math.sin(a), [a0, b0, c0, d0] = M;
  M[0] = a0 * c + c0 * s; M[1] = b0 * c + d0 * s; M[2] = -a0 * s + c0 * c; M[3] = -b0 * s + d0 * c;
};
const PT = [0, 0]; let PTH = 0;
function tp(x, y, jx = 0, jy = 0) {
  let X = M[0] * x + M[2] * y + M[4] + jx, Y = M[1] * x + M[3] * y + M[5] + jy;
  if (WP) {  // local (X along the ground, -Y up) -> polar: verticals through the centre
    const h = -Y, th = WP.a + X / R, r = R + h * WP.dir;
    PTH = th; X = r * Math.sin(th); Y = -r * Math.cos(th);
  }
  PT[0] = X; PT[1] = Y; return PT;
}
function warp(a) { WP = { a, dir: insDir }; }
function shape(pts, fill, o = {}) {
  const close = o.close !== false, stroke = o.stroke === undefined ? P.ink : o.stroke, lw = o.lw || 2.2;
  const step = 14 / S_, n = close ? pts.length : pts.length - 1, J = (o.j ?? 1.8) / S_;
  let first = true;
  const put = (x, y) => {
    sid++;
    tp(x, y, (ih(sid, boil, 1) - .5) * J, (ih(sid, boil, 2) - .5) * J);
    if (first) { ctx.moveTo(PT[0], PT[1]); first = false; } else ctx.lineTo(PT[0], PT[1]);
  };
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const A = pts[i], B = pts[(i + 1) % pts.length];
    const k = Math.max(1, Math.min(200, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / step)));
    for (let j = 0; j < k; j++) put(lerp(A[0], B[0], j / k), lerp(A[1], B[1], j / k));
  }
  if (!close) put(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  else ctx.closePath();
  if (fill && close) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw / S_; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = stroke; ctx.stroke(); }
}
const ell = (x, y, rx, ry, n = 16, a0 = 0, a1 = TAU) =>
  Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (a1 - a0 === TAU ? n : n - 1)); return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; });
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const line = (pts, lw = 2.2, col = P.ink) => shape(pts, null, { close: false, lw, stroke: col });
// fast, un-jittered pieces for batching many small parts into one path
function quad(x, y, w, h) {
  tp(x, y); ctx.moveTo(PT[0], PT[1]); tp(x + w, y); ctx.lineTo(PT[0], PT[1]);
  tp(x + w, y + h); ctx.lineTo(PT[0], PT[1]); tp(x, y + h); ctx.lineTo(PT[0], PT[1]); ctx.closePath();
}
function seg(x1, y1, x2, y2) { tp(x1, y1); ctx.moveTo(PT[0], PT[1]); tp(x2, y2); ctx.lineTo(PT[0], PT[1]); }
function dot(x, y, r) { tp(x, y); ctx.moveTo(PT[0] + r, PT[1]); ctx.arc(PT[0], PT[1], r, 0, TAU); }
function label(t, x, y, size = 9, col = P.ink, font = '600 {}px ui-monospace, Menlo, monospace') {
  if (ctx !== CTX) return live(() => label(t, x, y, size, col, font));
  tp(x, y); const X = PT[0], Y = PT[1];
  ctx.save(); ctx.translate(X, Y); if (WP) ctx.rotate(PTH + (WP.dir < 0 ? Math.PI : 0));
  ctx.fillStyle = col; ctx.font = font.replace('{}', size); ctx.textAlign = 'center'; ctx.fillText(t, 0, 0);
  ctx.restore();
}

// ---- path cache: a drawing's ink only changes when the line boils (3×/s), so it is recorded once as
// Path2Ds and replayed; what moves in it goes through live(). ------------------------------------------

class Rec {   // the slice of the 2D context the rim code uses, recording into Path2Ds
  constructor() { this.ops = []; this.p = new Path2D(); this.fillStyle = this.strokeStyle = '#000'; this.lineWidth = 1; this.globalAlpha = 1;
    this.b = [1e9, 1e9, -1e9, -1e9]; this.lw = 0; this.live = false; }   // b: bounds (world), lw: widest stroke; live: has animated parts
  bb(x, y, r = 0) { const b = this.b; if (x - r < b[0]) b[0] = x - r; if (y - r < b[1]) b[1] = y - r; if (x + r > b[2]) b[2] = x + r; if (y + r > b[3]) b[3] = y + r; }
  beginPath() { this.p = new Path2D(); }
  moveTo(x, y) { this.p.moveTo(x, y); this.bb(x, y); }
  lineTo(x, y) { this.p.lineTo(x, y); this.bb(x, y); }
  closePath() { this.p.closePath(); }
  arc(x, y, r, a0, a1) { this.p.arc(x, y, r, a0, a1); this.bb(x, y, r); }
  fill() { this.ops.push({ k: 0, p: this.p, s: this.fillStyle, a: this.globalAlpha }); }
  stroke() { this.ops.push({ k: 1, p: this.p, s: this.strokeStyle, w: this.lineWidth * S_, a: this.globalAlpha }); this.lw = Math.max(this.lw, this.lineWidth); }
}
function live(f) {   // something animated inside a cached drawing: kept as a call, made every frame
  if (ctx === CTX) f(); else { ctx.ops.push({ k: 2, f, wp: WP, m: M.slice() }); ctx.live = true; }
}
function replay(ops, C = CTX, only = -1) {   // only: 2 draws just the animated parts, 0 just the still ones
  C.lineJoin = C.lineCap = 'round';
  for (const o of ops) {
    if (only >= 0 && (o.k === 2) !== (only === 2)) continue;
    if (o.k === 0) { C.globalAlpha = o.a; C.fillStyle = o.s; C.fill(o.p); }
    else if (o.k === 1) { C.globalAlpha = o.a; C.lineWidth = o.w / S_; C.strokeStyle = o.s; C.stroke(o.p); }
    else { CTX.globalAlpha = 1; WP = o.wp; for (let i = 0; i < 6; i++) M[i] = o.m[i]; o.f(); M[0] = M[3] = 1; M[1] = M[2] = M[4] = M[5] = 0; }
  }
  C.globalAlpha = 1;
}
// While the zoom holds still, a cached drawing is rasterised once per refresh into its own small canvas (a sprite)
// and stamped each frame: 3 rasters a second instead of 60 replays. While zooming, or with animated parts, replay.
let zoomStill = 0, lastZ = 0;
function sprite(o, rec) {
  const b = rec.b, pad = rec.lw + 3 / S_, k = S_ * DPR, x0 = b[0] - pad, y0 = b[1] - pad;
  const pw = Math.ceil((b[2] - b[0] + 2 * pad) * k), ph = Math.ceil((b[3] - b[1] + 2 * pad) * k);
  if (!(pw > 0 && ph > 0) || pw > 4096 || ph > 4096 || pw * ph > 6e6) return null;
  const c = o.spc[VIEW] ||= document.createElement('canvas');
  if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; } else c.getContext('2d').clearRect(0, 0, pw, ph);
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  replay(rec.ops, g, 0);
  return { c, x: x0, y: y0, w: pw / k, h: ph / k, s: S_ };
}
let SIG = '', VIEW = 0;   // what invalidates every cache (detail, palette, inside-out, night); which view is drawn
function cached(o, draw, rate = 3) {   // o keeps a record per view; refreshes are staggered across objects
  const gen = Math.floor(T * rate + ih(o.seed | 0, 7, 7)), key = SIG + gen;
  if (!o.ck) { o.ck = []; o.rec = []; o.sp = []; o.spc = []; }
  if (o.ck[VIEW] !== key) {
    const sb = boil, ss = sid, rec = new Rec();
    ctx = rec; boil = REDUCE ? 0 : gen; sid = (o.seed | 0) * 7919;
    draw();
    ctx = CTX; boil = sb; sid = ss; o.ck[VIEW] = key; o.rec[VIEW] = rec; o.sp[VIEW] = null;
  }
  const rec = o.rec[VIEW];
  if (zoomStill < 8) { if (PROF) PROF.set('#replay', (PROF.get('#replay') || 0) + 1); return replay(rec.ops); }
  let sp = o.sp[VIEW];
  if (!sp || Math.abs(sp.s / S_ - 1) > .02) { sp = o.sp[VIEW] = sprite(o, rec); if (PROF) PROF.set('#raster', (PROF.get('#raster') || 0) + 1); }
  if (!sp) return replay(rec.ops);
  CTX.drawImage(sp.c, sp.x, sp.y, sp.w, sp.h);
  if (PROF) PROF.set('#sprite', (PROF.get('#sprite') || 0) + 1);
  if (rec.live) replay(rec.ops, CTX, 2);   // the animated parts, over it
}

// ---- people: feet at the origin, facing +x (drawn with ctx transforms, not warped) ---------------

let T = 0;
function person(o) {
  const f = o.fit, s = o.walk ? Math.sin(o.ph) : 0;
  const bob = o.walk ? Math.abs(Math.cos(o.ph)) * 2.5 : Math.sin(T * 1.7 + (o.seed || 0)) * .7;
  ctx.save(); if (o.flip) ctx.scale(-1, 1);
  for (const sg of [-1, 1]) {
    ctx.save(); ctx.translate(sg * 4, -36); ctx.rotate(s * .5 * sg);
    shape(box(-4.5, 0, 9, 33), P.pants); shape(ell(3, 35, 7, 3.4, 10), P.ink);
    ctx.restore();
  }
  const arm = (side, up) => {
    ctx.save(); ctx.translate(side * 2, -68 - bob); ctx.rotate(up ? -2.2 : -s * .6 * side);
    shape(box(-3.5, 0, 7, 26), f.coat); shape(ell(0, 28, 3.6, 3.6, 8), P.skin);
    if (up === 'ice') { shape([[-4, 30], [4, 30], [0, 42]], P.gold); shape(ell(0, 27, 5, 5, 10), P.cream); }
    ctx.restore();
  };
  arm(-1);
  const bottom = f.long ? -24 : -34;
  shape([[-11, -72 - bob], [11, -72 - bob], [13, bottom], [-13, bottom]], f.coat);
  line([[3, -66 - bob], [3, bottom + 2]], 1.4);
  if (o.bag) {
    shape(box(-19, -62 - bob, 9, 16), P.cream);
    ctx.fillStyle = P.ink; ctx.font = '600 4px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillText('É.A.', -14.5, -51 - bob);
  }
  if (f.scarf) { shape(box(-11, -76 - bob, 22, 7), P.red); shape(box(-9, -72 - bob, 6, 16), P.red); }
  shape(ell(1, -84 - bob, 10.5, 11.5, 14), P.skin);
  ctx.fillStyle = P.ink; ctx.fillRect(6, -88 - bob, 2, 2.4);
  shape([[-11, -84 - bob], [-9, -94 - bob], [0, -97 - bob], [10, -92 - bob], [3, -90 - bob], [-5, -86 - bob], [-8, -78 - bob]], P.ink, { lw: 1 });
  if (f.hat === 'beanie') {
    shape([...ell(0, -91 - bob, 12, 10, 10, Math.PI, TAU), [12, -89 - bob], [-12, -89 - bob]], f.hatCol);
    shape(ell(0, -103 - bob, 3.5, 3.5, 8), f.hatCol);
  } else if (f.hat === 'cap') {
    shape([...ell(0, -91 - bob, 11, 8, 10, Math.PI, TAU), [11, -90 - bob], [-11, -90 - bob]], f.hatCol === P.red ? P.blue : f.hatCol);
    shape(box(6, -92 - bob, 11, 3), f.hatCol === P.red ? P.blue : f.hatCol);
  }
  if (f.glasses) { line([[0, -87 - bob], [11, -87 - bob]], 1.4); shape(ell(8, -86 - bob, 3.2, 2.4, 8), P.ink, { lw: 1 }); }
  if (f.breath && Math.sin(T * 1.3) > .4) {
    const k = (Math.sin(T * 1.3) - .4) / .6;
    ctx.save(); ctx.globalAlpha *= 1 - k; shape(ell(16 + k * 12, -84 - bob - k * 4, 3 + k * 4, 2 + k * 3, 10), P.paper, { lw: 1 }); ctx.restore();
  }
  if (f.umbrella) {
    line([[9, -62 - bob], [9, -130 - bob]], 2);
    shape([...ell(9, -128 - bob, 34, 18, 14, Math.PI, TAU), [43, -128 - bob]], o.umb || P.red);
    for (const x of [-12, 9, 30]) line([[9, -146 - bob], [x, -128 - bob]], 1);
    ctx.save(); ctx.translate(2, -68 - bob); ctx.rotate(-2.6); shape(box(-3.5, 0, 7, 20), f.coat); ctx.restore();
  } else arm(1, f.ice ? 'ice' : null);
  ctx.restore();
}

// A passer-by's pose changes 7 times a second: drawn then, into its own small canvas, and stamped in between
// (some 13 strokes each: most of a frame's ink otherwise). c keeps it; scale: the caller's, over the layer's.
const POSE = [-52, -162, 104, 172];   // (x, y, width, height around the feet: the umbrella up, the legs apart)
function stamped(c, o, scale) {
  const key = SIG + '|' + o.ph + '|' + boil + '|' + JSON.stringify(o.fit) + o.umb, k = S_ * DPR * scale;
  if (c.pk !== key || Math.abs(c.ps / k - 1) > .02) {
    c.pk = key; c.ps = k; c.pc ||= document.createElement('canvas');
    const w = Math.ceil(POSE[2] * k), h = Math.ceil(POSE[3] * k), g = c.pc.getContext('2d'), was = ctx, sd = sid;
    if (c.pc.width !== w || c.pc.height !== h) { c.pc.width = w; c.pc.height = h; } else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
    g.setTransform(k, 0, 0, k, -POSE[0] * k, -POSE[1] * k); ctx = g; sid = c.seed * 7919;
    person(o); ctx = was; sid = sd;
  }
  ctx.drawImage(c.pc, POSE[0], POSE[1], c.pc.width / k, c.pc.height / k);
}

// ---- the rim: districts, generated buildings, places ------------------------------------------------

const DIST = [[-1.5, -.95, 'ancora'], [-.95, -.45, 'viana'], [-.45, .35, 'porto'], [.35, .68, 'air'],
  [.68, 1.35, 'ozoir'], [1.35, 3.6, 'paris'], [3.6, 4.15, 'savanna'], [4.15, 4.783, 'shanghai']];
const BEACH = [-1.46, -1.06], LIMA = [-.74, -.6], DOURO = [.02, .2], AIR = [.38, .63];
const PLACES = { home: 1.05, kiosk: 1.8, metro: 2.6, castle: -.865, mail: -.2 };
const FOOT = { home: 78, kiosk: 52, metro: 58, castle: 116, mail: 26 };  // half-widths kept clear
const SPECIAL = { ajar: 3.0, calin: 3.35 };
const SAV = [3.6, 4.15], VIA = [1.45, 3.5], VH = 205, SEINE = [2.12, 2.3];   // the Seine under the viaduct: Bir-Hakeim
const LM = { carmo: [.28, 54], eglise: [.8, 44], mairie: [1.28, 42], yu: [4.34, 106] };   // landmarks: angle, half-width kept clear
const LMO = Object.fromEntries(Object.keys(LM).map((k, i) => [k, { seed: 900 + i }]));
const STYLE = {   // lot width [min, spread], floors [min, spread], floor height, façades
  paris: { w: [58, 40], f: [5, 2], fh: 17, faces: ['stone', 'stone', 'stone', 'stone', 'cream'] },
  porto: { w: [24, 14], f: [3, 4], fh: 16, faces: ['ochre', 'rose', 'sand', 'cream', 'azul', 'green', 'blue', 'azul'] },
  gaia: { w: [96, 40], f: [2, 1], fh: 18, faces: ['paper', 'cream', 'sand'] },
  viana: { w: [38, 18], f: [2, 2], fh: 17, faces: ['paper', 'granite', 'paper', 'azul', 'granite'] },
  ancora: { w: [40, 20], f: [1, 2], fh: 16, faces: ['paper'] },
  ozoir: { w: [44, 12], f: [1, 2], fh: 18, faces: ['sand', 'cream', 'stone', 'paper'] },
  shanghai: { w: [46, 16], f: [2, 1], fh: 18, faces: ['grey'] },
  deco: { w: [46, 14], f: [5, 2], fh: 17, faces: ['stone', 'sand'] },
  bund: { w: [70, 24], f: [5, 3], fh: 18, faces: ['stone', 'cream', 'sand'] },
};
const gaps = [];
function makeBuilding(seed, style, ring, a, w) {
  const r = k => ih(seed, k, 77), S = STYLE[style];
  return { a, w, ring, style, seed, fh: S.fh, cols: Math.max(2, Math.round(w / 21)),
    floors: S.f[0] + (r(1) * (S.f[1] + 1) | 0) + (ring && style !== 'bund' ? (style === 'ozoir' ? 0 : 2) : 0),
    face: S.faces[r(2) * S.faces.length | 0], roof: style === 'paris' ? 'zinc' : (r(3) < .8 ? 'tile' : 'flat'),
    shop: r(4) < ({ paris: .75, porto: .35, shanghai: .3 }[style] || 0) ? ['red', 'blue', 'green', 'pants'][r(5) * 4 | 0] : null,
    sign: style === 'paris' && r(6) < .35 ? ['CAFÉ', 'TABAC', 'BOULANGERIE', 'PHARMACIE', 'LIBRAIRIE', 'BISTROT'][r(7) * 6 | 0] : null,
    chim: style === 'paris' ? 1 + (r(8) * 3 | 0) : (r(8) < .4 ? 1 : 0), awn: r(9) < .55,
    laundry: (style === 'porto' || style === 'shanghai') && r(10) < .55, shutter: ['green', 'blue', 'gold'][r(11) * 3 | 0],
    garage: r(12) < .4, dome: r(13), special: null };
}
const inSpan = (a, s, m = 0) => wrapA(a - s[0]) > -m && wrapA(s[1] - a) > -m;
function genRing(ring) {
  let seed = ring * 1000 + 1;
  const out = [];
  for (const [a0, a1, kind] of DIST) {
    if (!STYLE[kind]) continue;
    if (ring === 1 && kind === 'ozoir') {   // behind the houses, the forest
      for (let x = a0 * R; x < a1 * R; x += 24 + ih(seed, 2, 2) * 16) out.push({ a: x / R, kind: 'tree', ring, seed: seed++, w: 30, h: 90 + ih(seed, 3, 3) * 60 });
      continue;
    }
    const style0 = ring === 1 && kind === 'shanghai' ? 'bund' : ring === 1 && kind === 'porto' ? 'gaia' : kind;
    let x = a0 * R + 10, run = 0;
    const end = a1 * R - 10, every = style0 === 'ozoir' ? 1 : 3;
    while (x < end) {
      const style = style0 === 'shanghai' && ih(seed, 14, 3) < .3 ? 'deco' : style0, S = STYLE[style];
      const w = S.w[0] + ih(seed, ring, 3) * S.w[1];
      seed++;
      if (x + w > end) break;
      const mid = (x + w / 2) / R, half = w / 2 / R;
      if (ring === 0) {
        if (Object.keys(FOOT).some(k => Math.abs(wrapA(mid - PLACES[k])) * R < FOOT[k] + w / 2 + 6)
          || Object.values(LM).some(([la, lw]) => Math.abs(wrapA(mid - la)) * R < lw + w / 2 + 6)
          || [BEACH, LIMA, DOURO, SEINE].some(s => inSpan(mid, s, half + .03))) { x += 12; continue; }
        if (run >= every + (every > 1 ? ih(seed, 9, 9) * 3 | 0 : 0)) {
          const gw = style === 'ozoir' ? 22 : 30;
          gaps.push({ a: (x + gw / 2) / R, style, seed, pig: gaps.length % 2 ? null : { t: -1, cool: 0 } }); x += gw; run = 0; continue;
        }
      }
      out.push(makeBuilding(seed, style, ring, mid, w));
      x += w + (ring ? 3 : 0); run++;
    }
  }
  return out;
}
const front = genRing(0), back = genRing(1), SKYREC = { seed: 3 };
const nearest = (list, a) => list.reduce((b, c) => Math.abs(wrapA(c.a - a)) < Math.abs(wrapA(b.a - a)) ? c : b);
for (const k in SPECIAL) { const b = nearest(front, SPECIAL[k]); b.special = k; b.floors = Math.max(b.floors, 5); b.shop = null; SPECIAL[k] = b.a; }
{ const b = nearest(back.filter(b => b.style === 'bund'), 4.45); b.special = 'clock'; b.floors = 6; }
{ const g = gaps.find(g => g.style === 'ozoir'); if (g) g.special = 'rond'; }   // Ozoir's roundabout, with its sculpture

let night = 0, litShare = 0, lod = 2, rotSpeed = 0, smokey = false;
const windX = w => -Math.sin((w.dir || 0) * Math.PI / 180);   // the wind's push along the rim (east = +x)
const isLit = (b, i) => night > .15 && ih(b.seed * 13 + i, (T / 11 + ih(b.seed, i, 4) * 11) | 0, 5) < litShare;
const hot = [];   // clickable things drawn this frame: {id, x, y, r} in CSS px
const faceOf = (b, pal) => pal[b.face === 'azul' ? 'paper' : b.face === 'granite' ? 'grey' : b.face];

function windowsOf(b, top, ww) {
  const wins = [];
  for (let f = 0; f < b.floors; f++) for (let c = 0; c < b.cols; c++) {
    const i = f * 31 + c;
    wins.push([-b.w / 2 + (c + .5) * b.w / b.cols - ww / 2, top + f * b.fh + 4, isLit(b, i), i, f]);
  }
  return wins;
}
function fillWins(wins, ww, wh, glass, pal) {   // one path for the dark ones, one for the lit
  for (const on of [false, true]) {
    ctx.beginPath();
    for (const w of wins) if (w[2] === on) quad(w[0], w[1], ww, wh);
    ctx.fillStyle = on ? pal.gold : glass; ctx.fill();
  }
}
function drawBuilding(b, pal, L) {
  warp(b.a);
  if (b.kind === 'tree') return forestTree(b, pal);
  if (b.style === 'ozoir') return pavillon(b, pal, L);
  if (b.style === 'shanghai') return shikumen(b, pal, L);
  if (b.style === 'bund') return bund(b, pal, L);
  if (b.style === 'gaia') return gaia(b, pal, L);
  if (b.style === 'deco') return deco(b, pal, L);
  const W2 = b.w / 2, paris = b.style === 'paris', g = b.fh * (paris ? 1.45 : 1.3), top = -(g + b.floors * b.fh);
  const lw = b.ring ? 1.3 : 2, st = b.ring ? pal.ink : P.ink;
  shape(box(-W2, top, b.w, -top), faceOf(b, pal), { lw, stroke: st });
  if (paris) {
    shape([[-W2, top], [-W2 + 7, top - 20], [W2 - 7, top - 20], [W2, top]], pal.zinc, { lw, stroke: st });
    if (L >= 1) for (let i = 0, n = Math.max(1, b.cols - 1); i < n; i++) {
      const x = -W2 + (i + 1) * b.w / (n + 1);
      shape([[x - 5, top], [x - 5, top - 10], [x, top - 15], [x + 5, top - 10], [x + 5, top]], pal.stone, { lw: 1.1, stroke: st, j: 1 });
    }
    for (let c = 0; c < b.chim; c++) {
      const x = -W2 + 10 + (c + .5) * (b.w - 20) / b.chim;
      shape(box(x - 4, top - 33, 8, 14), pal.ochre, { lw: 1.2, stroke: st });
      if (!b.ring && L >= 1 && ih(b.seed, c, 12) < .3) live(() => smokey && smoke(x, top - 36, b.seed + c));
    }
  } else if (b.roof === 'tile') shape([[-W2 - 4, top], [0, top - (b.style === 'porto' ? 12 : 16)], [W2 + 4, top]], pal.red, { lw, stroke: st });
  else { ctx.beginPath(); seg(-W2, top - 7, W2, top - 7); for (let x = -W2; x <= W2; x += 5) seg(x, top, x, top - 7); ctx.lineWidth = 1 / S_; ctx.strokeStyle = st; ctx.stroke(); }
  if (L < 1) return;
  if (paris) {   // Haussmann: the cornice under the roof, the balcony ledge, a rusticated ground floor
    shape(box(-W2 - 3, top - 4, b.w + 6, 5), pal.stone, { lw: 1.2, stroke: st });
    ctx.beginPath(); quad(-W2 - 2, -g - 3, b.w + 4, 3); ctx.fillStyle = pal.grey; ctx.fill();
    if (L >= 2 && !b.shop) { ctx.beginPath(); for (let y = -6; y > -g; y -= 6) seg(-W2, y, W2, y); ctx.lineWidth = .8 / S_; ctx.strokeStyle = st; ctx.stroke(); }
  }
  const minho = b.style === 'viana' || b.style === 'ancora';
  if (minho) {   // the Minho: granite quoins at the corners, granite round every window
    ctx.beginPath();
    for (let y = 0, k = 0; y > top + 8; y -= 9, k++) { const qw = k % 2 ? 6 : 10; quad(-W2, y - 8, qw, 8); quad(W2 - qw, y - 8, qw, 8); }
    ctx.fillStyle = pal.grey; ctx.fill(); ctx.lineWidth = .8 / S_; ctx.strokeStyle = st; ctx.stroke();
    if (b.face === 'granite' && L >= 2) { ctx.beginPath(); for (let y = -9; y > top; y -= 9) seg(-W2, y, W2, y); ctx.lineWidth = .7 / S_; ctx.strokeStyle = pal.zinc; ctx.stroke(); }
  }
  if (b.face === 'azul' && L >= 2) {   // a façade in azulejos: a fine blue lattice
    ctx.beginPath();
    for (let x = -W2 + 4; x < W2; x += 4) seg(x, top + 1, x, -g);
    for (let y = top + 4; y < -g; y += 4) seg(-W2, y, W2, y);
    ctx.lineWidth = .8 / S_; ctx.strokeStyle = b.ring ? pal.blue : P.blue; ctx.stroke();
  }
  if (b.style === 'ancora') { ctx.beginPath(); quad(-W2, -8, b.w, 8); ctx.fillStyle = pal[b.shutter]; ctx.fill(); }
  const ww = Math.min(10, b.w / b.cols * .5), wh = b.fh - 7, wins = windowsOf(b, top, ww);
  if (minho) { ctx.beginPath(); for (const w of wins) quad(w[0] - 2.5, w[1] - 2.5, ww + 5, wh + 5); ctx.fillStyle = pal.grey; ctx.fill(); }
  fillWins(wins, ww, wh, paris ? pal.deep : pal.ink, pal);
  if (b.shop) {
    ctx.beginPath(); quad(-W2 + 2, -g + 2, b.w - 4, g - 2); ctx.fillStyle = pal[b.shop]; ctx.fill();
    if (L >= 2 && !b.ring) {
      ctx.beginPath(); quad(-W2 + 6, -g + 7, b.w * .55, g - 9); ctx.fillStyle = night > .3 ? P.gold : P.cream; ctx.fill();
      ctx.beginPath(); quad(W2 - 16, -g + 6, 9, g - 6); ctx.fillStyle = P.ink; ctx.fill();
      if (b.awn) for (let i = 0, n = 8; i < n; i++) {
        ctx.beginPath(); quad(-W2 - 2 + i * (b.w + 4) / n, -g - 1, (b.w + 4) / n, 8); ctx.fillStyle = i % 2 ? P.paper : pal[b.shop]; ctx.fill();
      }
      if (b.sign) label(b.sign, 0, -g - 4, 6, P.ink);
      if (b.sign === 'TABAC') shape([[W2 - 4, -g - 18], [W2, -g - 12], [W2 - 4, -g - 6], [W2 - 8, -g - 12]], P.red, { lw: 1 });
    }
  } else { ctx.beginPath(); quad(-5, -g + 4, 10, g - 4); ctx.fillStyle = pal.ink; ctx.fill(); }
  if (L < 2 || b.ring) return;
  ctx.beginPath();   // balconies: Paris's on the 2nd and 5th floors, Porto's one per window
  if (paris) for (const k of [2, 5]) if (k <= b.floors) {
    const y = -g - (k - 1) * b.fh;
    seg(-W2, y, W2, y); seg(-W2, y - 6, W2, y - 6);
    for (let x = -W2 + 2; x < W2; x += 3.5) seg(x, y, x, y - 6);
  }
  if (b.style === 'porto') for (const [x, y, , , f] of wins) if (f < b.floors - 1) {
    seg(x - 2, y + wh + 1, x + ww + 2, y + wh + 1); seg(x - 2, y + wh - 4, x + ww + 2, y + wh - 4);
    for (let k = 0; k <= 3; k++) seg(x - 2 + k * (ww + 4) / 3, y + wh + 1, x - 2 + k * (ww + 4) / 3, y + wh - 4);
  }
  ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  if (!paris) {
    ctx.beginPath();
    for (const w of wins) {
      if (ih(b.seed, w[3], 30) < .25) quad(w[0], w[1], ww, wh);
      else { quad(w[0] - 4, w[1], 3.5, wh); quad(w[0] + ww + .5, w[1], 3.5, wh); }
    }
    ctx.fillStyle = pal[b.shutter]; ctx.fill();
  }
  windowLife(b, wins, ww, wh);
  if (b.laundry) live(() => laundry(b, top + b.fh * 1.5, W2));
  if (b.special === 'ajar') live(() => ajarWindow(top + 4, b));
  if (b.special === 'calin') live(() => calinWindow(-g - b.fh * 2 + 2, b));
}
function windowLife(b, wins, ww, wh) {   // cats, geraniums, a curtain, someone watering
  for (const [x, y, , i] of wins) {
    const v = ih(b.seed, i, 21);
    if (v < .05) { ctx.beginPath(); quad(x, y, ww * .5, wh); ctx.fillStyle = P.paper; ctx.fill(); }
    else if (v < .085) { ctx.beginPath(); dot(x + ww / 2, y + wh - 1, 4.5); ctx.fillStyle = P.green; ctx.fill(); }
    else if (v < .1) {
      shape(ell(x + ww / 2, y + wh - 3, 4.5, 3, 8), P.ink, { lw: .8 });
      live(() => line([[x + ww / 2 + 4, y + wh - 2], [x + ww / 2 + 7 + Math.sin(T * 3 + i) * 2, y + wh + 5]], 1.3));
    } else if (v < .11) {
      ctx.beginPath(); dot(x + ww / 2, y + 4, 2.6); ctx.fillStyle = P.skin; ctx.fill();
      live(() => { ctx.beginPath(); for (let k = 0; k < 3; k++) dot(x + ww + 2, y + wh + ((T * 30 + k * 6) % 18), .9); ctx.fillStyle = P.blue; ctx.fill(); });
      ctx.beginPath(); dot(x + ww / 2, y + wh + 1, 3.5); ctx.fillStyle = P.red; ctx.fill();
    }
  }
}
function laundry(b, y, W2) {   // the Ribeira's (and the lilong's) washing, taking the wind
  const wind = LW.wind, cols = [P.red, P.paper, P.blue, P.gold];
  line([[-W2 + 2, y], [0, y + 4], [W2 - 2, y]], 1);
  for (let i = 0; i < 3; i++) {
    const x = -W2 + 8 + i * (b.w - 16) / 2.6, fl = Math.sin(T * (2 + wind / 8) + i + b.seed) * Math.min(6, wind * .15);
    shape([[x - 4, y + 2], [x + 4, y + 2], [x + 4 + fl, y + 13], [x - 4 + fl, y + 13]], cols[(i + b.seed) % 4], { lw: 1, j: 1 });
  }
}
function pavillon(b, pal, L) {   // Ozoir: a house in its garden, a hedge, a tree
  const W2 = b.w / 2, x0 = -W2 + 4, x1 = W2 - 14, h = b.floors * b.fh + 6, mid = (x0 + x1) / 2;
  shape(box(x0, -h, x1 - x0, h), faceOf(b, pal), { lw: 1.8 });
  shape([[x0 - 5, -h], [mid, -h - 30], [x1 + 5, -h]], pal.red, { lw: 1.8 });
  if (b.chim) { shape(box(mid + 8, -h - 26, 7, 14), pal.ochre, { lw: 1.2 }); if (L >= 1) live(() => smokey && smoke(mid + 11, -h - 28, b.seed)); }
  if (L >= 1) {
    ctx.beginPath();
    for (let f = 0; f < b.floors; f++) for (const x of [x0 + 7, x1 - 15]) quad(x, -h + 6 + f * b.fh, 8, b.fh - 8);
    ctx.fillStyle = night > .3 && ih(b.seed, 1, 1) < litShare * 1.4 ? pal.gold : pal.deep; ctx.fill();
    ctx.beginPath();
    for (let f = 0; f < b.floors; f++) for (const x of [x0 + 7, x1 - 15]) { quad(x - 4, -h + 6 + f * b.fh, 3.5, b.fh - 8); quad(x + 8.5, -h + 6 + f * b.fh, 3.5, b.fh - 8); }
    ctx.fillStyle = pal[b.shutter]; ctx.fill();
    ctx.beginPath(); quad(mid - 4, -16, 8, 16); ctx.fillStyle = pal.red; ctx.fill();
    if (b.garage) { ctx.beginPath(); quad(x1 - 2, -14, 12, 14); ctx.fillStyle = pal.zinc; ctx.fill(); }
  }
  shape([[x1 + 1, 0], [x1 + 1, -14], [W2, -15], [W2, 0]], pal.green, { lw: 1.3 });
  if (L >= 2) {
    ctx.beginPath(); for (let x = x0 - 6; x < x0; x += 3) seg(x, 0, x, -9); seg(x0 - 7, -6, x0, -6); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  }
}
function forestTree(b, pal) {   // the forest behind Ozoir: oaks and pines
  const h = b.h, st = { lw: 1.3, stroke: pal.ink };
  line([[0, 0], [0, -h * .45]], 3, pal.ink);
  if (ih(b.seed, 1, 1) < .4) shape([[-20, -h * .3], [0, -h], [20, -h * .3]], pal.green, st);
  else shape(ell(0, -h * .65, 24, h * .36, 14), pal.green, st);
}
function shikumen(b, pal, L) {   // Shanghai's lane houses: grey brick, a stone gate, a black door, a lantern
  const W2 = b.w / 2, top = -(b.floors * b.fh + 8);
  shape(box(-W2, top, b.w, -top), pal.grey, { lw: 1.8 });
  shape([[-W2 - 4, top], [-W2 + 4, top - 12], [W2 - 4, top - 12], [W2 + 4, top]], pal.pants, { lw: 1.8 });
  if (L >= 1) {
    shape([[-12, 0], [-12, -32], ...ell(0, -32, 14, 9, 8, Math.PI, TAU), [12, -32], [12, 0]], pal.stone, { lw: 1.4 });
    ctx.beginPath(); quad(-7, -27, 14, 27); ctx.fillStyle = pal.ink; ctx.fill();
    const ww = 9, wins = [];
    for (let f = 1; f < b.floors; f++) for (const x of [-W2 + 6, W2 - 15]) wins.push([x, top + 6 + (f - 1) * b.fh, isLit(b, f * 7 + x), 0, f]);
    fillWins(wins, ww, b.fh - 8, pal.ink, pal);
  }
  if (L >= 2) {
    ctx.beginPath(); for (let y = top + 4; y < 0; y += 5) seg(-W2, y, W2, y); ctx.lineWidth = .6 / S_; ctx.strokeStyle = pal.zinc; ctx.stroke();
    line([[W2 - 6, top - 2], [W2 - 6, top + 8]], 1);
    shape(ell(W2 - 6, top + 15, 6, 8, 10), P.red, { lw: 1.2 }); line([[W2 - 6, top + 23], [W2 - 6, top + 29]], 1.4, P.gold);
    if (b.laundry) live(() => laundry(b, top + 4, W2));
    if (b.shop && !b.ring) neon(-W2 + 2, top + 8, 4, b.seed);
  }
}
function bund(b, pal, L) {   // the Bund, behind: stone banks, one with a clock tower, some with domes
  const W2 = b.w / 2, top = -(b.floors * b.fh + 10), st = { lw: 1.3, stroke: pal.ink };
  shape(box(-W2, top, b.w, -top), pal[b.face], st);
  shape(box(-W2 - 3, top - 6, b.w + 6, 6), pal[b.face], st);
  if (b.special === 'clock') {
    shape(box(-14, top - 70, 28, 64), pal[b.face], st); shape(ell(0, top - 46, 9, 9, 12), pal.paper, st);
    shape([[-16, top - 70], [0, top - 96], [16, top - 70]], pal.zinc, st);
  } else if (b.dome < .3) shape([...ell(0, top - 6, 20, 26, 12, Math.PI, TAU), [20, top - 6]], pal.zinc, st);
  if (L < 1) return;
  const ww = 6, wins = windowsOf(b, top, ww);
  fillWins(wins, ww, b.fh - 8, pal.deep, pal);
  ctx.beginPath(); for (let c = 1; c < b.cols; c++) { const x = -W2 + c * b.w / b.cols; seg(x, top + b.fh, x, -b.fh); } ctx.lineWidth = 1.4 / S_; ctx.strokeStyle = pal.ink; ctx.stroke();
}
function smoke(x, y, seed) {   // stateless puffs, pushed by the wind
  const dx = windX(LW) * clamp(LW.wind / 20, .2, 1.6);
  for (let i = 0; i < 4; i++) {
    const age = (T * .3 + i / 4 + ih(seed, i, 8)) % 1;
    ctx.save(); ctx.globalAlpha = (1 - age) * .4;
    shape(ell(x + dx * age * 70, y - age * 60, 3 + age * 9, 2.5 + age * 7, 10), P.grey, { lw: 1, j: 1.4 });
    ctx.restore();
  }
}
function ajarWindow(y, b) {   // Émile Ajar at his typewriter
  shape(box(-15, y, 30, 22), P.gold, { lw: 1.4 });
  ctx.beginPath(); dot(-3, y + 8, 3.2); ctx.fillStyle = P.skin; ctx.fill();
  shape(box(-10, y + 15, 16, 6), P.ink, { lw: .8 });
  const k = Math.sin(T * 22) > 0 ? 1 : -1;
  line([[-3, y + 12], [-6 + k, y + 15]], 1.4); line([[-1, y + 12], [2 - k, y + 15]], 1.4);
  const p = gw2s(b.a, -y); hot.push({ id: 'ajar', x: p[0], y: p[1], r: 40 });
  if (Math.random() < .012) sayAt('TAC', b.a, -y + 30);
}
function calinWindow(y, b) {   // Gros-Câlin: the python, coiled in a Paris flat, looking out
  shape(box(-16, y, 32, 22), P.cream, { lw: 1.4 });
  const sp = [];
  for (let i = 0; i < 40; i++) { const a = i * .45, r = 1 + i * .2; sp.push([-2 + Math.cos(a) * r * 1.4, y + 13 + Math.sin(a) * r]); }
  line(sp, 6, P.ink); line(sp, 4, P.ochre);
  const hx = 16 + Math.sin(T * .8) * 7, hy = y + 8 + Math.sin(T * 1.3) * 2;
  line([[6, y + 12], [hx - 4, hy]], 6, P.ink); line([[6, y + 12], [hx - 4, hy]], 4, P.ochre);
  shape(ell(hx, hy, 6, 4, 10), P.ochre, { lw: 1.2 });
  if (Math.sin(T * 5) > .6) line([[hx + 6, hy], [hx + 11, hy - 1.5]], 1, P.red);
  const p = gw2s(b.a, -y); hot.push({ id: 'calin', x: p[0], y: p[1], r: 40 });
}

function gaia(b, pal, L) {   // across the Douro, the port lodges: long, low, tiled in saw-teeth, names on the roofs
  const W2 = b.w / 2, h = b.floors * b.fh, st = { lw: 1.3, stroke: pal.ink }, n = Math.max(2, Math.round(b.w / 38)), rw = b.w / n, rf = [];
  shape(box(-W2, -h, b.w, h), faceOf(b, pal), st);
  for (let i = 0; i < n; i++) rf.push([-W2 + i * rw, -h], [-W2 + (i + .5) * rw, -h - 15]);
  shape([...rf, [W2, -h]], pal.red, st);
  if (L < 1) return;
  ctx.beginPath(); for (let i = 0; i < n; i++) quad(-W2 + (i + .5) * rw - 6, -22, 12, 22); ctx.fillStyle = pal.deep; ctx.fill();
  if (ih(b.seed, 3, 3) < .6) {   // a painted board on the roof
    const t = ['CAVES', 'VINHO DO PORTO', 'ARMAZÉM', 'PORTO', 'CAVES DO DOURO'][ih(b.seed, 4, 4) * 5 | 0], bw = t.length * 7 + 12;
    shape(box(-bw / 2, -h - 44, bw, 16), pal.paper, st); line([[-bw / 3, -h - 28], [-bw / 3, -h - 10]], 1, pal.ink); line([[bw / 3, -h - 28], [bw / 3, -h - 10]], 1, pal.ink);
    label(t, 0, -h - 32, 9, pal.ink);
  }
}
function neon(x, y, n, seed) {   // a vertical sign, Nanjing Road style: lit after dark
  if (night > .3) { ctx.beginPath(); quad(x - 4, y - 4, 16, n * 13 + 8); ctx.globalAlpha = .35 * night; ctx.fillStyle = P.rose; ctx.fill(); ctx.globalAlpha = 1; }
  shape(box(x, y, 8, n * 13), night > .3 ? P.rose : P.red, { lw: 1.1 });
  ctx.beginPath();
  for (let k = 0; k < n; k++) {   // glyph-like strokes, one character a cell
    const cy = y + 3 + k * 13;
    seg(x + 1.5, cy + 3, x + 6.5, cy + 3);
    if (ih(seed, k, 1) < .6) seg(x + 4, cy, x + 4, cy + 8);
    if (ih(seed, k, 2) < .5) seg(x + 1.5, cy + 7, x + 6.5, cy + 6);
    if (ih(seed, k, 3) < .4) seg(x + 2, cy + 1, x + 6, cy + 8);
  }
  ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = night > .3 ? P.paper : P.gold; ctx.stroke();
}
function deco(b, pal, L) {   // Shanghai, 1930s: setbacks, vertical piers, a flagpole, a neon sign down the side
  const W2 = b.w / 2, top = -(b.floors * b.fh + 10), st = { lw: b.ring ? 1.3 : 2, stroke: b.ring ? pal.ink : P.ink };
  shape(box(-W2, top, b.w, -top), faceOf(b, pal), st);
  shape(box(-W2 + 7, top - 18, b.w - 14, 18), faceOf(b, pal), st);
  shape(box(-W2 + 14, top - 32, b.w - 28, 14), faceOf(b, pal), st);
  line([[0, top - 32], [0, top - 58]], 1.4); shape([[0, top - 58], [12, top - 54], [0, top - 50]], P.red, { lw: 1 });
  if (L < 1) return;
  fillWins(windowsOf(b, top + 4, 6), 6, b.fh - 7, pal.deep, pal);
  ctx.beginPath(); for (let c = 0; c <= b.cols; c++) { const x = -W2 + c * b.w / b.cols; seg(x, top, x, -14); } ctx.lineWidth = 1.6 / S_; ctx.strokeStyle = st.stroke; ctx.stroke();
  ctx.beginPath(); quad(-W2, -14, b.w, 14); ctx.fillStyle = pal.ink; ctx.fill();
  if (L >= 2 && !b.ring && ih(b.seed, 5, 5) < .7) neon(W2 + 3, top + 14, 5, b.seed);
}
function espigueiro() {   // a Minho granary: a slatted granite box on mushroom legs, a cross at one end
  for (const x of [-13, 13]) { shape(box(x - 2.5, -22, 5, 22), P.grey, { lw: 1.1 }); shape(ell(x, -23, 6, 2.4, 8), P.grey, { lw: 1 }); }
  shape(box(-21, -44, 42, 20), P.grey, { lw: 1.4 });
  ctx.beginPath(); for (let x = -18; x < 20; x += 3.5) seg(x, -42, x, -26); ctx.lineWidth = .9 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  shape([[-24, -44], [0, -54], [24, -44]], P.red, { lw: 1.3 });
  line([[-21, -48], [-21, -64]], 1.8); line([[-26, -58], [-16, -58]], 1.8);
  shape(ell(21, -51, 2.6, 4.5, 8), P.grey, { lw: 1 });
}
function palm() {   // the Atlantic front's palm
  const tr = [[0, 0], [3, -30], [7, -58], [9, -80]];
  line(tr, 5); line(tr, 3, P.pants);
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k - 2.5) * .6, ex = 9 + Math.cos(a) * 36, ey = -80 + Math.sin(a) * 12 + Math.abs(k - 2.5) * 7;
    const mx = (9 + ex) / 2, my = (-80 + ey) / 2 - 8;
    shape([[9, -80], [mx, my - 3], [ex, ey], [mx, my + 4]], P.green, { lw: 1.2 });
  }
}
function morris() {   // a colonne Morris: posters under a little dome
  shape(box(-9, -64, 18, 58), P.green, { lw: 1.4 });
  ctx.beginPath(); quad(-7, -56, 14, 16); ctx.fillStyle = P.gold; ctx.fill();
  ctx.beginPath(); quad(-7, -38, 14, 14); ctx.fillStyle = P.red; ctx.fill();
  ctx.beginPath(); quad(-7, -22, 14, 12); ctx.fillStyle = P.paper; ctx.fill();
  shape([...ell(0, -64, 11, 12, 10, Math.PI, TAU)], P.green, { lw: 1.3 }); shape(box(-11, -6, 22, 6), P.green, { lw: 1.2 });
  line([[0, -76], [0, -82]], 1.6);
}
function wallace() {   // a fontaine Wallace: four caryatids carrying a dome
  shape(box(-9, -8, 18, 8), P.green, { lw: 1.2 });
  ctx.beginPath(); for (const x of [-6, -1.5, 3]) quad(x, -34, 3, 26); ctx.fillStyle = P.green; ctx.fill(); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  shape([...ell(0, -34, 10, 9, 10, Math.PI, TAU)], P.green, { lw: 1.3 }); line([[0, -43], [0, -48]], 1.6);
  live(() => line([[0, -30], [Math.sin(T * 9) * .6, -9]], 1, P.blue));
}
function terrasse(seed) {   // café tables on the pavement, rattan chairs, the slate
  for (const x of [-16, 10]) {
    shape(ell(x, -24, 9, 2.5, 10), P.paper, { lw: 1.1 }); line([[x, -22], [x, 0]], 1.4);
    line([[x - 13, 0], [x - 12, -14], [x - 6, -14], [x - 6, 0]], 1.4, P.ochre); line([[x - 13, -14], [x - 14, -26]], 1.4, P.ochre);
  }
  shape([[22, 0], [26, -28], [30, 0]], P.ink, { lw: 1.2 });
  if (ih(seed, 2, 2) < .5) { ctx.beginPath(); dot(-16, -28, 2.2); dot(10, -28, 2.2); ctx.fillStyle = P.cream; ctx.fill(); }
}
function rondpoint() {   // a French roundabout: a mound of grass, flowers, a municipal sculpture (a tree at Christmas)
  shape([...ell(0, 0, 30, 12, 12, Math.PI, TAU)], P.grass, { lw: 1.4 });
  if (FEST.noel) {
    line([[0, -6], [0, -16]], 3, P.pants);
    for (const [y, w] of [[-16, 22], [-36, 17], [-54, 12]]) shape([[-w, y], [0, y - 26], [w, y]], P.green, { lw: 1.3 });
    shape([[0, -86], [3, -80], [9, -80], [4, -76], [6, -70], [0, -74], [-6, -70], [-4, -76], [-9, -80], [-3, -80]], P.gold, { lw: 1 });
    live(() => { ctx.beginPath(); for (let k = 0; k < 12; k++) if (Math.sin(T * 3 + k * 2.1) > -.3) dot(Math.sin(k * 2.4) * (4 + k * 1.4), -20 - k * 4.4, 1.8); ctx.fillStyle = BASE.gold; ctx.fill(); });
    return;
  }
  ctx.beginPath(); for (let k = 0; k < 9; k++) dot(-24 + k * 6, -4 - 4 * Math.sin(k), 2); ctx.fillStyle = P.red; ctx.fill();
  line([[-14, -8], [-8, -50], [6, -64], [14, -40]], 4, P.ink); line([[-14, -8], [-8, -50], [6, -64], [14, -40]], 2, P.red);
  shape(ell(14, -40, 6, 6, 10), P.gold, { lw: 1.2 });
}
const LMD = {   // landmarks, bent onto the rim like the places
  carmo() {   // the Igreja do Carmo, Porto: a granite baroque front; its side wall all azulejos
    shape(box(-8, -128, 64, 128), P.paper, { lw: 1.8 });
    ctx.beginPath(); for (let x = -2; x < 56; x += 6) seg(x, -124, x, -2); for (let y = -122; y < -2; y += 6) seg(-8, y, 56, y);
    ctx.lineWidth = .6 / S_; ctx.strokeStyle = P.blue; ctx.stroke();
    for (const [x, y, k] of [[8, -10, 1], [30, -12, 1.15], [46, -66, .8], [12, -70, .9]]) {   // the panel's scene, in blue
      shape(ell(x, y - 30 * k, 5 * k, 6 * k, 8), P.blue, { lw: .8, stroke: P.deep });
      shape([[x - 10 * k, y], [x - 5 * k, y - 23 * k], [x + 5 * k, y - 23 * k], [x + 11 * k, y]], P.blue, { lw: .8, stroke: P.deep });
    }
    line([[-4, -96], [16, -104], [34, -98], [52, -106]], 2, P.blue);
    shape(box(-10, -134, 68, 6), P.stone, { lw: 1.4 });
    shape(box(-60, -150, 52, 150), P.stone);
    shape([[-64, -150], [-64, -158], [-52, -162], [-46, -176], [-34, -188], [-22, -176], [-16, -162], [-4, -158], [-4, -150]], P.stone);
    shape(ell(-34, -152, 6, 6, 10), P.paper, { lw: 1.2 });
    line([[-34, -188], [-34, -210]], 2); line([[-41, -201], [-27, -201]], 2);
    shape([[-45, 0], [-45, -40], ...ell(-34, -40, 11, 10, 8, Math.PI, TAU), [-23, -40], [-23, 0]], P.ink, { lw: 1.4 });
    for (const x of [-54, -22]) shape([[x, -84], [x, -108], [x + 4, -114], [x + 8, -108], [x + 8, -84]], P.deep, { lw: 1.1 });
    ctx.beginPath(); for (const x of [-58, -12]) quad(x, -150, 4, 150); ctx.fillStyle = P.grey; ctx.fill();
  },
  eglise() {   // Ozoir's church: the nave, the bell tower and its slate spire, the cockerel on top
    shape(box(-46, -66, 64, 66), P.stone); shape([[-50, -66], [-14, -94], [22, -66]], P.zinc);
    for (const x of [-38, -20]) shape([[x, -18], [x, -42], [x + 5, -50], [x + 10, -42], [x + 10, -18]], P.deep, { lw: 1.1 });
    shape(box(18, -124, 30, 124), P.stone); shape([[14, -124], [33, -204], [52, -124]], P.zinc);
    shape(ell(33, -104, 8, 8, 12), P.paper, { lw: 1.2 });
    line([[33, -104], [33, -110]], 1.2); line([[33, -104], [37, -102]], 1.2);
    shape([[22, 0], [22, -30], ...ell(33, -30, 11, 11, 8, Math.PI, TAU), [44, -30], [44, 0]], P.ink, { lw: 1.4 });
    line([[33, -204], [33, -214]], 1.4);
    shape([[28, -216], [36, -220], [40, -214], [36, -212], [32, -214]], P.gold, { lw: 1 });
  },
  mairie() {   // the mairie: a slate roof, a clock under a pediment, the tricolour over the door
    shape(box(-44, -80, 88, 80), P.stone); shape([[-48, -80], [-36, -98], [36, -98], [48, -80]], P.zinc);
    shape(box(-13, -114, 26, 34), P.stone, { lw: 1.4 }); shape([[-16, -114], [0, -128], [16, -114]], P.zinc, { lw: 1.4 });
    shape(ell(0, -99, 7, 7, 10), P.paper, { lw: 1.2 });
    ctx.beginPath(); for (const x of [-36, -22, 14, 28]) for (const y of [-70, -40]) quad(x, y, 8, 20); ctx.fillStyle = night > .3 ? P.gold : P.deep; ctx.fill();
    shape([[-8, 0], [-8, -26], ...ell(0, -26, 8, 8, 8, Math.PI, TAU), [8, -26], [8, 0]], P.ink, { lw: 1.3 });
    label('MAIRIE', 0, -60, 7);
    line([[0, -50], [20, -72]], 1.4);
    live(() => {   // the flag, in the real wind
      const w = Math.sin(T * 3) * 2.5;
      for (const [k, c] of [[0, BASE.blue], [1, BASE.paper], [2, BASE.red]]) {
        ctx.beginPath(); tp(20 + k * 6, -72 + k * .6 * w); ctx.moveTo(PT[0], PT[1]); tp(26 + k * 6, -72 + (k + 1) * .6 * w); ctx.lineTo(PT[0], PT[1]);
        tp(26 + k * 6, -60 + (k + 1) * .6 * w); ctx.lineTo(PT[0], PT[1]); tp(20 + k * 6, -60 + k * .6 * w); ctx.lineTo(PT[0], PT[1]); ctx.closePath();
        ctx.fillStyle = c; ctx.fill();
      }
    });
  },
  yu() {   // Yu Garden: the teahouse on its pond, reached by the zigzag bridge
    shape([[-106, 0], [-106, -9], [106, -9], [106, 0]], P.blue, { lw: 1.4 });
    const zz = [[-106, -14], [-88, -24], [-74, -15], [-58, -26], [-44, -16], [-32, -27]];
    line(zz, 2.4); line(zz.map(([x, y]) => [x, y - 9]), 1.4);
    ctx.beginPath(); for (const [x, y] of zz) seg(x, y, x, y - 9); ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    ctx.beginPath(); for (const x of [-26, -10, 8, 24]) quad(x, -48, 3.5, 40); ctx.fillStyle = P.red; ctx.fill(); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    shape(box(-30, -50, 60, 10), P.red, { lw: 1.4 });
    shape([[-56, -52], [-46, -58], [-34, -61], [34, -61], [46, -58], [56, -52], [52, -63], [36, -70], [-36, -70], [-52, -63]], P.zinc);
    shape(box(-22, -92, 44, 22), P.red, { lw: 1.4 });
    ctx.beginPath(); for (let x = -18; x < 20; x += 6) seg(x, -90, x, -72); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.paper; ctx.stroke();
    shape([[-50, -92], [-40, -98], [-27, -101], [27, -101], [40, -98], [50, -92], [44, -105], [16, -120], [-16, -120], [-44, -105]], P.zinc);
    line([[0, -120], [0, -132]], 1.6); shape(ell(0, -134, 3.5, 3.5, 8), P.gold, { lw: 1 });
    for (const x of [-50, 50]) { line([[x, -52], [x, -46]], 1); shape(ell(x, -40, 4.5, 6, 8), P.red, { lw: 1 }); }
    ctx.beginPath(); for (let x = -96; x < 100; x += 26) seg(x, -4, x + 12, -4); ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = P.cream; ctx.stroke();
  },
};

function drawGap(gp, L) {   // the street between two blocks: its tree and its lamp, after the town
  if (L < 1) return;
  warp(gp.a);
  if (gp.style === 'shanghai') {   // a plane tree of the old concession, a string of lanterns
    shape(box(-8, -44, 5, 44), P.pants, { lw: 1.2 }); shape(ell(-5, -62, 17, 18, 12), P.green, { lw: 1.6 });
    line([[6, 0], [6, -60]], 1.6);
    for (const y of [-58, -44]) shape(ell(10, y, 4.5, 6, 8), P.red, { lw: 1 });
    if (ih(gp.seed, 5, 5) < .5) {   // a bicycle against the tree
      shape(ell(-20, -8, 8, 8, 12), null, { lw: 1.3 }); shape(ell(4, -8, 8, 8, 12), null, { lw: 1.3 });
      line([[-20, -8], [-12, -20], [0, -20], [4, -8], [-8, -8], [-12, -20]], 1.4, P.blue); line([[0, -20], [-2, -26], [3, -27]], 1.3);
    }
    return;
  }
  if (gp.special === 'rond') return rondpoint();
  if (gp.style === 'ozoir') { line([[0, 0], [0, -64]], 1.8); shape(box(-3, -72, 6, 9), night > .3 ? P.gold : P.paper, { lw: 1.2 }); return; }
  const k = ih(gp.seed, 4, 4);
  if (gp.style === 'paris' && k < .65) return [morris, wallace, terrasse][k * 4.62 | 0](gp.seed);
  if ((gp.style === 'ancora' || gp.style === 'viana') && k < .45) return espigueiro();
  if (gp.style === 'ancora' && k < .8) return palm();
  shape(box(-9, -40, 5, 40), P.pants, { lw: 1.2 });
  shape(ell(-6, -58, 15, 19, 12), P.green, { lw: 1.6 });
  if (gp.style !== 'paris') {   // an orange tree, in Portugal
    ctx.beginPath(); for (let k = 0; k < 5; k++) dot(-6 + (ih(gp.seed, k, 1) - .5) * 20, -58 + (ih(gp.seed, k, 2) - .5) * 24, 2.4); ctx.fillStyle = P.ochre; ctx.fill();
  }
  line([[8, 0], [8, -72]], 2);
  shape(box(4, -84, 8, 12), night > .3 ? P.gold : P.paper, { lw: 1.4 });
}

// the places themselves, each bent onto the rim at its angle
const D = {
  home(walker) {   // Ozoir: the house, its garden; the mother waves from upstairs when he passes
    shape([[-84, 0], [-84, -16], [-64, -18], [-64, 0]], P.green, { lw: 1.4 });
    shape(box(66, -38, 5, 38), P.pants, { lw: 1.2 }); shape(ell(68, -58, 18, 22, 14), P.green);
    shape(box(-58, -76, 116, 76), P.sand);
    shape([[-66, -76], [0, -124], [66, -76]], P.red);
    shape(box(24, -112, 10, 24), P.ochre, { lw: 1.4 });
    if (smokey) smoke(29, -116, 7);
    const win = night > .3 ? P.gold : P.deep;
    for (const x of [-46, 26]) {
      shape(box(x, -40, 20, 22), win, { lw: 1.4 });
      ctx.beginPath(); quad(x - 6, -40, 5, 22); quad(x + 21, -40, 5, 22); ctx.fillStyle = P.green; ctx.fill();
    }
    shape(box(-9, -36, 18, 36), P.red);
    shape(box(-13, -70, 26, 26), win, { lw: 1.4 });
    line([[-22, -46], [22, -46]], 2);
    ctx.beginPath(); for (let x = -21; x <= 21; x += 6) seg(x, -46, x, -54); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    mPush(); mT(0, -64);
    shape(ell(0, 0, 5, 5.5, 10), P.skin); shape(box(-6, 5, 12, 12), P.red);
    mPush(); mT(5, 8); mR(-2.4 + (walker ? Math.sin(T * 7) * .5 : 0)); shape(box(-1.8, 0, 3.6, 12), P.red); mPop();
    mPop();
  },
  kiosk() {
    shape(box(-36, -96, 72, 96), P.blue);
    shape([...ell(0, -96, 44, 30, 14, Math.PI, TAU), [44, -96]], P.red);
    line([[0, -126], [0, -140]], 2); shape(ell(0, -142, 4, 4, 8), P.gold);
    for (const [x, y] of [[-28, -84], [2, -84], [-28, -50], [2, -50]]) {
      shape(box(x, y, 26, 30), P.cream, { lw: 1.4 });
      line([[x + 4, y + 8], [x + 22, y + 8]], 1); line([[x + 4, y + 15], [x + 18, y + 15]], 1);
    }
    shape(box(-40, -12, 80, 12), P.paper); label('JOURNAUX', 0, -3, 8);
  },
  metro() {  // a Guimard entrance
    shape(box(-40, -20, 80, 20), P.ink);
    for (const s of [-1, 1]) {
      line([[s * 44, 0], [s * 46, -70], [s * 40, -112], [s * 24, -126]], 4);
      shape(ell(s * 20, -128, 7, 10, 10), night > .3 ? P.gold : P.red);
    }
    line([[-44, -86], [44, -86]], 3);
    shape(box(-38, -104, 76, 15), P.cream, { lw: 1.6 }); label('MÉTROPOLITAIN', 0, -93, 7);
  },
  castle() {   // Viana's fort, Santiago da Barra, at the Lima's mouth: a low bastioned wall, sentry boxes, the keep
    const merl = (x0, x1, y, h, w = 10) => { const p = [[x0, y]]; for (let x = x0; x < x1 - 1; x += 2 * w) p.push([x, y - h], [Math.min(x + w, x1), y - h], [Math.min(x + w, x1), y]); p.push([x1, y]); return p; };
    shape(box(-38, -152, 52, 100), P.stone);   // the keep, behind
    shape([...merl(-42, 18, -152, 10, 7), [18, -144], [-42, -144]], P.stone, { lw: 1.6 });
    ctx.beginPath(); for (const y of [-130, -104]) quad(-14, y, 4, 13); ctx.fillStyle = night > .3 ? P.gold : P.ink; ctx.fill();
    line([[-12, -162], [-12, -196]], 2);
    live(() => { const w = Math.sin(T * 3.2) * 2; shape([[-12, -196], [4, -194 + w], [4, -182 + w], [-12, -184]], P.green, { lw: 1 }); shape([[4, -194 + w], [20, -192 + w * 1.6], [20, -180 + w * 1.6], [4, -182 + w]], P.red, { lw: 1 }); });
    shape([[-116, 0], [-106, -64], [106, -64], [116, 0]], P.stone);   // the curtain wall, with its talus
    ctx.beginPath(); for (let y = -11; y > -64; y -= 11) { const d = 10 * -y / 64; seg(-116 + d, y, 116 - d, y); }
    ctx.lineWidth = .8 / S_; ctx.strokeStyle = P.zinc; ctx.stroke();
    shape(box(-110, -69, 220, 5), P.stone, { lw: 1.4 });
    shape([...merl(-104, 104, -69, 12, 12), [104, -69]], P.stone, { lw: 1.6 });
    for (const sg of [-1, 1]) {   // a guarita on each bastion's point
      const x = sg * 110;
      shape([[x - 8, -69], [x + 8, -69], [x, -58]], P.stone, { lw: 1.3 });
      shape(box(x - 7, -94, 14, 25), P.stone, { lw: 1.4 }); shape([...ell(x, -94, 8.5, 10, 10, Math.PI, TAU)], P.stone, { lw: 1.4 });
      line([[x, -104], [x, -110]], 1.4); ctx.beginPath(); quad(x - 1.2, -88, 2.4, 10); ctx.fillStyle = P.ink; ctx.fill();
    }
    shape([[-13, 0], [-13, -28], ...ell(0, -28, 13, 13, 8, Math.PI, TAU), [13, -28], [13, 0]], P.ink);
    shape([[-8, -46], [8, -46], [8, -56], [0, -60], [-8, -56]], P.paper, { lw: 1.2 });
    line([[0, -58], [0, -48]], 1.2, P.red); line([[-5, -53], [5, -53]], 1.2, P.red);
  },
  mail() {   // a red Portuguese pillar box, in Porto
    shape(box(-14, -70, 28, 70), P.red); shape([...ell(0, -70, 14, 9, 10, Math.PI, TAU), [14, -70]], P.red);
    ctx.beginPath(); quad(-9, -58, 18, 3.5); ctx.fillStyle = P.ink; ctx.fill();
    label('CORREIO', 0, -32, 5, P.paper);
    const k = (T * .4) % 1;
    if (k < .5) shape(box(-7, -64 - k * 10, 14, 9), P.paper, { lw: 1.2 });
  },
};

function water([a0, a1], L) {   // a strip of sea or river, its waves going
  const x0 = a0 * R, x1 = a1 * R, top = [];
  for (let x = x0; x <= x1; x += 18) top.push([x, -16 - Math.sin(x * .05 + T * 1.5) * 3]);
  top.push([x1, -16 - Math.sin(x1 * .05 + T * 1.5) * 3]);
  shape([[x0, 4], ...top, [x1, 4]], P.blue);
  if (L < 1) return;
  ctx.beginPath();
  for (let x = x0 + 20; x < x1 - 20; x += 46) seg(x + Math.sin(T + x) * 4, -8, x + 14 + Math.sin(T + x) * 4, -10);
  ctx.lineWidth = 1.6 / S_; ctx.strokeStyle = P.cream; ctx.stroke();
}
function drawAncora(L) {   // Vila Praia de Âncora: the Atlantic, the beach, the fishing boats, the little fort
  warp(0);
  water([BEACH[0], BEACH[0] + .18], L);
  ctx.beginPath(); quad(BEACH[0] * R + 180, -6, (BEACH[1] - BEACH[0]) * R - 180, 6); ctx.fillStyle = P.sand; ctx.fill();
  const cols = [P.red, P.blue, P.gold, P.green];
  for (let i = 0; i < 4; i++) {   // boats pulled up on the sand, painted
    const x = BEACH[0] * R + 205 + i * 46;
    shape([[x - 20, -4], [x + 20, -4], [x + 26, -18], [x - 24, -16]], cols[i], { lw: 1.6 });
    line([[x - 22, -11], [x + 23, -11]], 1.2, P.paper);
    if (L >= 2) { ctx.beginPath(); dot(x + 18, -14, 1.6); ctx.fillStyle = P.ink; ctx.fill(); }
  }
  const fx = BEACH[1] * R - 16;   // the Forte da Lagarteira
  shape(box(fx - 34, -36, 50, 36), P.stone);
  ctx.beginPath(); for (let x = fx - 34; x < fx + 16; x += 8) quad(x, -42, 5, 6); ctx.fillStyle = P.stone; ctx.fill(); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  shape(box(fx + 8, -56, 12, 20), P.stone, { lw: 1.4 }); shape([...ell(fx + 14, -56, 7, 8, 8, Math.PI, TAU), [fx + 21, -56]], P.stone, { lw: 1.2 });
  if (L >= 2) label('ÂNCORA', BEACH[0] * R + 90, -34, 10, P.paper);
}
function drawRivers(L) {   // the Lima under Viana's iron bridge, the Douro under Porto's
  warp(0);
  water(LIMA, L); water(DOURO, L);
  {   // the Ponte Eiffel at Viana: two decks on a truss, stone piers
    const x0 = LIMA[0] * R - 24, x1 = LIMA[1] * R + 24;
    ctx.beginPath(); for (let x = x0 + 10; x < x1; x += 52) quad(x, -54, 10, 54); ctx.fillStyle = P.stone; ctx.fill(); ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    shape(box(x0, -80, x1 - x0, 7), P.zinc, { lw: 1.4 }); shape(box(x0, -60, x1 - x0, 6), P.zinc, { lw: 1.4 });
    ctx.beginPath(); for (let x = x0, k = 0; x < x1 - 9; x += 9, k++) seg(x, k % 2 ? -73 : -60, x + 9, k % 2 ? -60 : -73);
    ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  }
  {   // the Dom Luís I: an iron arch, a deck high up and one low down
    const x0 = DOURO[0] * R, x1 = DOURO[1] * R, mid = (x0 + x1) / 2, half = (x1 - x0) / 2;
    const arch = Array.from({ length: 21 }, (_, i) => { const x = x0 + i * (x1 - x0) / 20, u = (x - mid) / half; return [x, -12 - 160 * (1 - u * u)]; });
    for (const x of [x0 - 30, x1 + 18]) shape(box(x, -180, 12, 180), P.stone, { lw: 1.4 });
    line(arch, 8, P.ink); line(arch, 5, P.zinc);
    ctx.beginPath();
    for (const [x, y] of arch.slice(1, -1)) { if (y > -172) seg(x, y, x, -172); if (y < -56) seg(x, y, x, -56); }
    ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    shape(box(x0 - 30, -180, x1 - x0 + 60, 8), P.zinc, { lw: 1.4 });
    shape(box(x0 - 24, -56, x1 - x0 + 48, 6), P.zinc, { lw: 1.4 });
    for (let k = 0; k < 2; k++) {   // rabelos with their barrels of port
      const bx = lerp(x0 + 28, x1 - 28, tri(T / 40 + k)), by = Math.sin(T * 1.6 + k) * 1.5;
      shape([[bx - 22, -10 + by], [bx + 22, -10 + by], [bx + 17, 0 + by], [bx - 18, 0 + by]], P.ochre, { lw: 1.4 });
      ctx.beginPath(); for (let i = -1; i <= 1; i++) dot(bx + i * 8, -14 + by, 3.4); ctx.fillStyle = P.pants; ctx.fill();
      line([[bx - 4, -10 + by], [bx - 4, -44 + by]], 1.4); shape(box(bx - 4, -42 + by, 18, 22), P.paper, { lw: 1.2 });
    }
  }
}
function drawAirfield(L) {   // a grass strip, a hangar for the Lorraine group, a windsock on the real wind
  warp(0);
  ctx.beginPath(); quad(AIR[0] * R, -5, (AIR[1] - AIR[0]) * R, 5); ctx.fillStyle = P.pants; ctx.fill();
  if (L >= 1) { ctx.beginPath(); for (let x = AIR[0] * R + 10; x < AIR[1] * R; x += 22) quad(x, -3, 10, 1.4); ctx.fillStyle = P.paper; ctx.fill(); }
  const hx = (AIR[0] + .06) * R;
  shape([[hx - 54, 0], ...ell(hx, 0, 54, 48, 14, Math.PI, TAU), [hx + 54, 0]], P.zinc);
  shape(box(hx - 22, -30, 44, 30), P.ink, { lw: 1.2 });
  if (L >= 2) label('GROUPE LORRAINE', hx, -38, 6);
  const tx = (AIR[1] + .015) * R;
  shape(box(tx - 6, -80, 12, 80), P.stone); shape(box(tx - 13, -100, 26, 20), night > .3 ? P.gold : P.blue);
  shape([[tx - 15, -100], [tx, -108], [tx + 15, -100]], P.red, { lw: 1.4 });
  const sx = (AIR[1] - .04) * R, w = localWx(AIR[1]), dir = windX(w) >= 0 ? 1 : -1;
  line([[sx, 0], [sx, -72]], 2);
  const ang = lerp(1.35, .08, clamp(w.wind / 28, 0, 1)) + Math.sin(T * 3) * .06, ux = Math.cos(ang) * dir, uy = Math.sin(ang);
  for (let i = 0; i < 5; i++) {
    const a0 = i * 8, a1 = a0 + 8, h0 = 5 - i * .6, h1 = 5 - (i + 1) * .6;
    const p = (s, h) => [sx + ux * s - uy * h, -70 + uy * s + ux * h];
    shape([p(a0, -h0), p(a1, -h1), p(a1, h1), p(a0, h0)], i % 2 ? P.paper : P.red, { lw: 1, j: .8 });
  }
}
function acacia(x, s, pal, st) {
  line([[x, 0], [x + 3 * s, -30 * s], [x - 2 * s, -55 * s], [x + 4 * s, -70 * s]], 3.5, st);
  shape([...ell(x + 4 * s, -72 * s, 46 * s, 14 * s, 14, Math.PI, TAU), [x + 50 * s, -70 * s], [x - 42 * s, -70 * s]], pal.green, { lw: 1.6, stroke: st });
}
const savX = f => (SAV[0] + f * (SAV[1] - SAV[0])) * R;
function drawSavanna(ring, L) {   // the elephants' country, for Les Racines du ciel
  warp(0);
  if (ring === 1) { for (const [f, s] of [[.08, 1.4], [.36, 1.1], [.7, 1.5], [.94, 1]]) acacia(savX(f), s, PB, PB.ink); return; }
  if (L >= 1) {
    ctx.beginPath();
    for (let x = savX(0); x < savX(1); x += 9) { const h = 5 + ih(x | 0, 3, 3) * 6; seg(x, 0, x - 2, -h); seg(x, 0, x + 3, -h * .8); }
    ctx.lineWidth = 1.4 / S_; ctx.strokeStyle = P.grass; ctx.stroke();
  }
  for (const [f, s] of [[.18, 1.1], [.58, 1.3], [.88, .9]]) acacia(savX(f), s, P, P.ink);
}
function drawSkyline(pal) {   // the far ring: rooflines, hills, the landmarks, cut out of paper
  const st = { lw: 1.2, stroke: pal.ink };
  warp(0);
  const env = (x, x0, x1, d) => smooth(0, 1, Math.min((x - x0) / d, (x1 - x) / d));   // a range dies down at its ends
  const roofs = (a0, a1, base, var_, col, k) => {
    const r = [];
    for (let x = a0 * R, i = 0; x < a1 * R; x += 26, i++) {
      const e = env(x + 13, a0 * R, a1 * R, 160), h = (base + var_ * ih(i, k, 5)) * e;
      r.push([x, -h], [x + 26, -h]); if (e > .6 && ih(i, k + 1, 5) < .3) r.push([x + 26, -h - 12], [x + 30, -h - 12], [x + 30, -h]);
    }
    shape([[a0 * R, 0], ...r, [a1 * R, 0]], col, st);
  };
  const hill = x => lerp(150 + 50 * Math.sin(x * .004) + 40 * vn(x * .01, 1, 1), 330, Math.exp(-(((x / R + .8) / .15) ** 4)));   // flat-topped at Santa Luzia
  const hills = [];
  for (let x = -1.55 * R; x <= .4 * R; x += 30) hills.push([x, -hill(x) * env(x, -1.55 * R, .4 * R, 260)]);
  shape([[-1.55 * R, 0], ...hills, [.4 * R, 0]], pal.green, st);
  roofs(-.45, .35, 90, 80, pal.rose, 7);
  roofs(1.35, 3.6, 120, 70, pal.zinc, 5);
  roofs(4.15, 4.783, 70, 50, pal.grey, 9);
  warp(-.8); mPush(); mT(0, -hill(-.8 * R) + 10);   // Santa Luzia on its hill over Viana: neo-Byzantine, one great dome
  shape([...ell(0, 0, 86, 16, 14, Math.PI, TAU)], pal.green, st);
  for (const x of [-74, 62]) shape(ell(x, -14, 12, 16, 10), pal.green, st);
  shape(box(-50, -56, 100, 56), pal.paper, st);
  for (const x of [-60, 42]) { shape(box(x, -92, 18, 92), pal.paper, st); shape([...ell(x + 9, -92, 10, 15, 10, Math.PI, TAU)], pal.paper, st); }
  shape(ell(0, -32, 13, 13, 14), pal.blue, st);
  shape(box(-26, -96, 52, 40), pal.paper, st);
  shape([...ell(0, -96, 32, 46, 16, Math.PI, TAU)], pal.paper, st);
  shape(box(-5, -152, 10, 12), pal.paper, st); line([[0, -152], [0, -168]], 1.4, pal.ink); line([[-6, -162], [6, -162]], 1.4, pal.ink);
  mPop();
  {   // the funicular, down the hill to the town
    warp(0);
    const fx0 = -.8 * R + 92, fx1 = -.8 * R + 300, tr = [];
    for (let k = 0; k <= 14; k++) { const x = lerp(fx0, fx1, k / 14); tr.push([x, -hill(x) + 8 + k * 5]); }
    line(tr, 2.4, pal.ink);
    live(() => {
      const u = tri(T / 30) * 14, k = Math.min(13, u | 0), f = u - k, [xa, ya] = tr[k], [xb, yb] = tr[k + 1], x = lerp(xa, xb, f), y = lerp(ya, yb, f);
      shape([[x - 10, y - 1], [x + 10, y + 3], [x + 10, y - 11], [x - 10, y - 15]], pal.red, { lw: 1.2, stroke: pal.ink });
    });
  }
  warp(.12);   // the Torre dos Clérigos
  shape(box(-12, -250, 24, 250), pal.stone, st); shape(box(-15, -290, 30, 40), pal.stone, st);
  shape([...ell(0, -290, 15, 20, 10, Math.PI, TAU)], pal.stone, st); line([[0, -310], [0, -330]], 1.6, pal.ink);
  warp(2.2);   // the Eiffel tower
  shape([[-62, 0], [-40, -60], [-20, -170], [-9, -300], [-4, -400], [0, -445], [4, -400], [9, -300], [20, -170], [40, -60], [62, 0], [38, 0], ...ell(0, 0, 38, 42, 10, 0, -Math.PI), [-62, 0]], pal.ochre, st);
  ctx.beginPath(); seg(-44, -60, 44, -60); seg(-24, -170, 24, -170); seg(-10, -300, 10, -300); ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = pal.ink; ctx.stroke();
  warp(2.85);  // the Sacré-Cœur
  shape(box(-70, -120, 140, 120), pal.paper, st);
  shape(box(76, -230, 22, 230), pal.paper, st); shape([...ell(87, -230, 11, 20, 10, Math.PI, TAU)], pal.paper, st);
  for (const x of [-48, 48]) shape([...ell(x, -120, 16, 26, 10, Math.PI, TAU)], pal.paper, st);
  shape(box(-26, -160, 52, 40), pal.paper, st); shape([...ell(0, -160, 28, 62, 14, Math.PI, TAU)], pal.paper, st);
  shape(box(-4, -236, 8, 16), pal.paper, st);
  warp(1.62);  // the Panthéon
  shape(box(-60, -90, 120, 90), pal.stone, st); shape([[-64, -90], [0, -118], [64, -90]], pal.stone, st);
  shape(box(-28, -160, 56, 50), pal.stone, st); shape([...ell(0, -160, 32, 48, 14, Math.PI, TAU)], pal.stone, st);
  shape(box(-5, -222, 10, 16), pal.stone, st);
  warp(3.3);   // Notre-Dame
  shape(box(20, -130, 130, 130), pal.stone, st); line([[118, -130], [118, -300]], 2, pal.ink);
  shape(box(-60, -200, 40, 200), pal.stone, st); shape(box(20, -200, 40, 200), pal.stone, st); shape(box(-20, -150, 40, 150), pal.stone, st);
  shape(ell(0, -110, 12, 12, 12), pal.blue, st);
  warp(3.88);  // a mountain over the savanna
  shape([[-260, 0], [-90, -260], [-40, -290], [30, -285], [110, -240], [280, 0]], pal.blue, st);
  shape([[-90, -260], [-40, -290], [30, -285], [110, -240], [60, -230], [20, -250], [-20, -235], [-60, -250]], pal.paper, st);
  warp(4.36);  // Pudong: the Oriental Pearl…
  for (const x of [-38, 38]) line([[x, 0], [x * .2, -200]], 5, pal.ink);
  shape(box(-5, -470, 10, 470), pal.grey, st);
  shape(ell(0, -215, 34, 34, 18), pal.rose, st); shape(ell(0, -360, 20, 20, 14), pal.rose, st); shape(ell(0, -430, 9, 9, 10), pal.rose, st);
  warp(4.48);  // …the Jin Mao…
  const jm = []; for (let k = 0; k <= 8; k++) { const w = 26 - k * 2.6, y = -k * 48; jm.push([-w, y], [-w, y - 40]); }
  shape([...jm, [0, -470], ...jm.map(([x, y]) => [-x, y]).reverse()], pal.stone, st);
  warp(4.57);  // …the World Financial Center and its hole…
  shape([[-30, 0], [-26, -400], [-6, -500], [6, -500], [26, -400], [30, 0]], pal.zinc, st);
  shape([[-12, -440], [12, -440], [9, -468], [-9, -468]], pal.paper, st);
  warp(4.66);  // …and the Shanghai Tower, twisting up
  const tw = [[-38, 0]]; for (let k = 1; k <= 12; k++) tw.push([-38 + k * 2 + Math.sin(k * .7) * 3, -k * 52]);
  shape([...tw, [0, -640], ...tw.map(([x, y]) => [-x - 6 + 6 * Math.sin(y * .01), y]).reverse()], pal.blue, st);
  ctx.beginPath(); for (let k = 0; k < 12; k++) seg(-30 + k * 1.5, -k * 52, 30 - k * 2, -(k + 1) * 52); ctx.lineWidth = 1 / S_; ctx.strokeStyle = pal.ink; ctx.stroke();
}
function drawViaduct(L) {   // the overhead métro (lines 2 and 6) on iron arches; returns the train's middle
  warp(0);
  const x0 = VIA[0] * R, x1 = VIA[1] * R;
  if (L >= 1) {
    ctx.beginPath(); for (let x = x0 + 20; x < x1; x += 140) quad(x - 3.5, -VH, 7, VH); ctx.fillStyle = P.zinc; ctx.fill(); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
    ctx.beginPath();
    for (let x = x0 + 25; x < x1 - 140; x += 140) for (let i = 0; i <= 10; i++) {
      tp(x + i * 13, -VH + 4 + Math.sin(Math.PI * i / 10) * 28); i ? ctx.lineTo(PT[0], PT[1]) : ctx.moveTo(PT[0], PT[1]);
    }
    ctx.lineWidth = 1.6 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  }
  shape(box(x0, -VH - 10, x1 - x0, 12), P.zinc, { lw: 1.6 });
  const s = tri(T / 36), xh = lerp(x0 + 10, x1 - 290, s);
  for (let c = 0; c < 4; c++) {
    const cx = xh + c * 70;
    shape(box(cx, -VH - 42, 66, 32), P.paper, { lw: 1.6 });
    ctx.beginPath(); quad(cx, -VH - 24, 66, 5); ctx.fillStyle = P.blue; ctx.fill();
    ctx.beginPath(); for (let i = 0; i < 5; i++) quad(cx + 5 + i * 12.5, -VH - 38, 8, 10); ctx.fillStyle = night > .3 ? P.gold : P.deep; ctx.fill();
  }
  return xh + 140;
}
function drawRER(L) {   // the RER E crossing Ozoir, seen between the houses: double-deck, the line's letter
  if (L < 1) return;
  warp(0);
  const a0 = DIST[4][0] * R + 10, a1 = DIST[4][1] * R - 10;
  line([[a0, -2], [a1, -2]], 1.4);
  const x = lerp(a0, a1 - 310, tri(T / 44));
  for (let c = 0; c < 3; c++) {
    const cx = x + c * 104;
    shape(box(cx, -48, 100, 46), P.paper, { lw: 1.6 });
    ctx.beginPath(); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) quad(cx + 6 + i * 15.5, -42 + r * 18, 10, 11); ctx.fillStyle = night > .3 ? P.gold : P.deep; ctx.fill();
    ctx.beginPath(); quad(cx, -8, 100, 3); ctx.fillStyle = P.red; ctx.fill();
  }
  shape(ell(x + 14, -55, 6, 6, 10), P.rose, { lw: 1.2 }); label('E', x + 14, -52.5, 7, P.paper);
}

function drawSeine(L) {   // the Seine under the viaduct (Bir-Hakeim): a bateau-mouche, a stone bridge, bouquinistes
  warp(0);
  water(SEINE, L);
  const x0 = SEINE[0] * R, x1 = SEINE[1] * R, bx = lerp(x0 + 16, x1 - 130, tri(T / 38));
  shape([[bx, -6], [bx + 116, -6], [bx + 128, -18], [bx - 6, -18]], P.paper, { lw: 1.6 });
  shape(box(bx + 8, -34, 96, 16), P.deep, { lw: 1.4 }); shape(box(bx + 6, -37, 100, 4), P.paper, { lw: 1.2 });
  if (L >= 1) { ctx.beginPath(); for (let i = 0; i < 7; i++) dot(bx + 16 + i * 13, -26, 2.2); ctx.fillStyle = P.skin; ctx.fill(); }
  ctx.beginPath(); for (const f of [.3, .7]) quad(lerp(x0, x1, f) - 9, -62, 18, 62); ctx.fillStyle = P.stone; ctx.fill(); ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  shape(box(x0 - 14, -72, x1 - x0 + 28, 10), P.stone, { lw: 1.6 });
  if (L >= 2) { ctx.beginPath(); for (let x = x0 - 10; x < x1 + 12; x += 6) seg(x, -72, x, -80); seg(x0 - 14, -80, x1 + 14, -80); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke(); }
  for (const qx of [x0 - 30, x1 + 6]) {   // a bouquiniste's green box, lid up, prints pegged inside
    shape(box(qx, -26, 24, 12), P.green, { lw: 1.3 }); shape([[qx, -26], [qx + 3, -42], [qx + 27, -42], [qx + 24, -26]], P.green, { lw: 1.3 });
    if (L >= 1) { ctx.beginPath(); quad(qx + 6, -39, 6, 9); quad(qx + 15, -39, 6, 9); ctx.fillStyle = P.paper; ctx.fill(); }
  }
}
function oxcart(flip) {   // a sargaceiro's cart of seaweed, drawn by a Minho ox under its painted yoke
  ctx.save(); if (flip) ctx.scale(-1, 1);
  const st = Math.sin(T * 3);
  shape([...ell(-46, -30, 30, 22, 12, Math.PI, TAU)], P.green, { lw: 1.4 });
  shape([[-76, -22], [-16, -22], [-14, -31], [-78, -31]], P.ochre, { lw: 1.4 });
  shape(ell(-46, -12, 12, 12, 12), P.pants, { lw: 1.4 }); line([[-58, -12], [-34, -12]], 1.2); line([[-46, -24], [-46, 0]], 1.2);
  line([[-16, -27], [40, -48]], 2);
  for (const [x, k] of [[14, 1], [22, -1], [38, 1], [46, -1]]) line([[x, -34], [x + st * 3 * k, -1]], 3.2, P.pants);
  shape(ell(30, -42, 22, 13, 14), P.ochre, { lw: 1.6 });
  shape(ell(55, -46, 9, 7, 10), P.ochre, { lw: 1.4 });
  for (const sg of [-1, 1]) line([[54, -52], [54 + sg * 9, -64], [54 + sg * 6, -78], [54 + sg * 1, -82]], 2.4, P.paper);
  shape(box(46, -68, 16, 15), P.red, { lw: 1.3 });
  ctx.beginPath(); for (let k = 0; k < 4; k++) dot(49 + (k % 2) * 9, -64 + (k >> 1) * 7, 1.6); ctx.fillStyle = P.gold; ctx.fill();
  ctx.translate(80, 0); ctx.scale(.95, .95);
  person({ fit: { coat: P.grass, long: true, scarf: false, hat: 'cap', hatCol: P.grass, glasses: false, umbrella: false, ice: false }, ph: T * 3, walk: true, seed: 5 });
  ctx.restore();
}
function vianesa() {   // the traje à vianesa: red skirt, black embroidered apron, red headscarf, gold hearts
  const sw = Math.sin(T * 4) * 5, up = Math.sin(T * 4 + 1) * 6;
  line([[-3, -10], [-4, 0]], 2.4, P.ink); line([[3, -10], [4, 0]], 2.4, P.ink);
  shape([[-8, -46], [8, -46], [17 + sw, -8], [-17 + sw, -8]], P.red, { lw: 1.6 });
  line([[-16 + sw, -14], [16 + sw, -14]], 2.2, P.gold);
  shape([[-5, -44], [5, -44], [7 + sw * .6, -13], [-7 + sw * .6, -13]], P.ink, { lw: 1 });
  ctx.beginPath(); for (let k = 0; k < 6; k++) dot((k % 2 ? 2 : -2) + sw * k / 12, -38 + k * 4.6, 1.2); ctx.fillStyle = P.rose; ctx.fill();
  shape(box(-7, -64, 14, 19), P.ink, { lw: 1.2 });
  line([[-6, -60], [-15, -74 + up]], 3, P.paper); line([[6, -60], [15, -74 - up]], 3, P.paper);
  ctx.beginPath(); dot(-15, -75 + up, 2.4); dot(15, -75 - up, 2.4); ctx.fillStyle = P.skin; ctx.fill();
  shape(ell(0, -71, 5.5, 6.5, 10), P.skin, { lw: 1.2 });
  shape([[-7, -72], [-5, -79], [0, -81], [5, -79], [7, -72], [9, -66], [-9, -66]], P.red, { lw: 1.1 });
  ctx.beginPath(); dot(-3, -62, 2); dot(3, -62, 2); dot(0, -58, 2.4); ctx.fillStyle = P.gold; ctx.fill();
}
function taichi(k) {   // two old people doing tai chi in the morning, very slowly
  const a = Math.sin(T * .7 + k) * .7;
  line([[-6, -34], [-10, 0]], 3.4, P.pants); line([[6, -34], [10, 0]], 3.4, P.pants);
  shape(box(-7, -64, 14, 32), P.paper, { lw: 1.4 });
  const arm = s => { const x1 = s * 10 + Math.cos(a) * 14 * s, y1 = -58 - Math.sin(a + s) * 10; line([[s * 5, -60], [x1, y1], [x1 + 10 * Math.cos(a), y1 - 4]], 3, P.paper); };
  arm(1); arm(-1);
  shape(ell(0, -72, 6, 7, 10), P.skin, { lw: 1.2 }); shape([...ell(0, -74, 6.5, 5, 8, Math.PI, TAU)], P.grey, { lw: 1 });
}
function deer() {   // at the forest's edge, behind Ozoir
  const look = Math.sin(T * .5) > .3 ? -6 : 0;
  shape(ell(0, -34, 18, 9, 12), P.ochre, { lw: 1.4 });
  for (const x of [-12, -6, 8, 13]) line([[x, -28], [x, 0]], 2, P.ochre);
  line([[14, -38], [20, -54 + look]], 4, P.ochre); shape(ell(24, -56 + look, 6, 4, 8), P.ochre, { lw: 1.2 });
  line([[20, -60 + look], [16, -74 + look], [12, -80 + look]], 1.3); line([[16, -74 + look], [22, -80 + look]], 1.3);
  shape(ell(-17, -38, 3, 3, 6), P.paper, { lw: .8 });
}

function drawGround() {   // seen from above, inside the disc: pavements, the streets running to the centre
  const band = (a0, a1, r0, r1, col, al = 1) => {
    ctx.beginPath(); ctx.arc(0, 0, r1, a0 - Math.PI / 2, a1 - Math.PI / 2); ctx.arc(0, 0, r0, a1 - Math.PI / 2, a0 - Math.PI / 2, true);
    ctx.globalAlpha = al; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1;
  };
  for (const [a0, a1, k] of DIST) band(a0, a1, R - 34, R, { ancora: P.sand, air: P.grass, ozoir: P.grass, savanna: P.grass }[k] || P.grey, .7);
  for (const s of [LIMA, DOURO]) band(s[0], s[1], R - 34, R, P.blue, .8);
  ctx.lineWidth = 1.2 / S_; ctx.strokeStyle = P.ink;
  for (const [r0, r1, al] of [[R, R * .85, .35], [R * .85, R * .7, .2], [R * .7, R * .55, .08]]) {
    ctx.globalAlpha = al; ctx.beginPath();
    for (const gp of gaps) for (const o of [-9, 9]) { const a = gp.a + o / R; ctx.moveTo(r0 * Math.sin(a), -r0 * Math.cos(a)); ctx.lineTo(r1 * Math.sin(a), -r1 * Math.cos(a)); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (lod >= 2) {   // zebra crossings where the streets meet the rim
    ctx.beginPath();
    for (const gp of gaps) for (let k = 0; k < 4; k++) {
      const r = R - 8 - k * 6, a0 = gp.a - 8 / R, a1 = gp.a + 8 / R;
      ctx.moveTo(r * Math.sin(a0), -r * Math.cos(a0)); ctx.lineTo(r * Math.sin(a1), -r * Math.cos(a1));
    }
    ctx.lineWidth = 3 / S_; ctx.strokeStyle = P.paper; ctx.stroke();
  }
  if (lod >= 1) {   // each city's name, written along the pavement
    ctx.fillStyle = P.ink; ctx.globalAlpha = .55; ctx.textAlign = 'center';
    ctx.font = `700 ${11 / S_ * .8}px ui-monospace, Menlo, monospace`;
    for (const c of CITIES) {
      const a = (c.span[0] + c.span[1]) / 2;
      ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 52); if (insDir < 0) ctx.rotate(Math.PI); ctx.fillText(c.name.toUpperCase(), 0, 0); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

// ---- life: passers-by, animals, vehicles, the sky's traffic -----------------------------------------

const crowd = Array.from({ length: 26 }, (_, i) => ({ a: ih(i, 1, 9) * TAU, v: (ih(i, 2, 9) < .5 ? -1 : 1) * (.004 + ih(i, 3, 9) * .008),
  s: .72 + ih(i, 4, 9) * .16, seed: i + 11 }));
let herdA = 4.1, herdDir = 1, ajarA = 2.8, tramDir = 1;
const phaseOf = (x, p) => Math.sign(tri(x / p + .001) - tri(x / p)) || 1;

function elephant(s, ph) {   // Petit-Prince plain: a grey bulk, a trunk that swings
  ctx.save(); ctx.scale(s, s);
  const sw = Math.sin(ph);
  [[-24, 1], [-11, -1], [12, -1], [25, 1]].forEach(([x, k]) => {
    ctx.save(); ctx.translate(x, -30); ctx.rotate(sw * .25 * k); shape(box(-5.5, 0, 11, 30), P.grey, { lw: 1.6 }); ctx.restore();
  });
  shape(ell(0, -46, 38, 24, 16), P.grey);
  line([[-37, -50], [-44, -36 + sw * 3]], 1.6);
  shape(ell(36, -52, 17, 17, 14), P.grey);
  shape(ell(27, -52, 11, 15, 12), P.grey, { lw: 1.6 });
  const tr = [[48, -50], [56, -38], [58 + sw * 3, -22], [54 + sw * 5, -8]];
  line(tr, 7); line(tr, 4.4, P.grey);
  line([[44, -42], [53, -37]], 2.4, P.paper);
  ctx.fillStyle = P.ink; ctx.fillRect(40, -58, 2.4, 2.4);
  ctx.restore();
}
function pigeon(fly) {
  shape(ell(0, -4, 5.5, 3.4, 10), P.grey, { lw: 1.1, j: .8 });
  ctx.beginPath(); ctx.arc(4.5, -8, 2.3, 0, TAU); ctx.fillStyle = P.grey; ctx.fill(); ctx.lineWidth = 1 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  if (fly) { const f = Math.sin(T * 30) * 6; line([[-2, -5], [-6, -10 - f]], 1.2); line([[1, -5], [-1, -11 - f]], 1.2); }
}
function scooter(flip) {
  ctx.save(); if (flip) ctx.scale(-1, 1);
  for (const x of [-12, 12]) shape(ell(x, -5, 5, 5, 10), P.ink, { lw: 1 });
  shape([[-16, -8], [8, -8], [14, -22], [18, -22], [15, -8], [-16, -14]], P.rose, { lw: 1.4 });
  shape(box(-12, -36, 9, 22), P.blue, { lw: 1.2 }); shape(ell(-6, -42, 6, 6, 10), P.red, { lw: 1.2 });
  line([[-4, -28], [14, -24]], 1.6);
  ctx.restore();
}
function plane() {   // the Free French two-seater: cross of Lorraine on the fin
  shape(ell(0, 0, 48, 9, 16), P.cream);
  shape(box(-16, -24, 34, 5), P.cream); shape(box(-12, 8, 30, 5), P.cream);
  line([[-8, -19], [-6, 8]], 1.4); line([[12, -19], [14, 8]], 1.4);
  shape([[-40, -3], [-56, -22], [-47, -3]], P.cream);
  line([[-50, -19], [-50, -8]], 1.2); line([[-53, -16], [-47, -16]], 1.2); line([[-54, -13], [-46, -13]], 1.2);
  shape(ell(-2, -11, 4, 4, 8), P.ink, { lw: 1 }); shape(ell(14, -11, 4, 4, 8), P.ink, { lw: 1 });
  line([[4, 13], [2, 20]], 1.4); shape(ell(2, 21, 3.4, 3.4, 8), P.ink, { lw: 1 });
  ctx.save(); ctx.globalAlpha *= .5; shape(ell(50, 0, 3, 13 * Math.abs(Math.sin(T * 40)) + 3, 10), P.grey, { lw: 1 }); ctx.restore();
}
// the plane's day: taxi back, take off from the strip, one turn of the planet, land
function planeState() {
  const u = ((T - 4) % 95 + 95) % 95, [r0, r1] = AIR, c0 = r1 + .63, c1 = TAU + r0 - .5;
  if (u < 8) return { a: lerp(r1 - .02, r0 + .02, ease(u / 8)), h: 8, p: 0, flip: true, air: false, u };
  if (u < 14) { const p = (u - 8) / 6; return { a: r0 + .02 + (r1 - r0 - .04) * p * p, h: 8 + Math.max(0, p - .7) / .3 * 40, p: -Math.max(0, p - .7) * .5, air: p > .7, u }; }
  if (u < 22) { const p = (u - 14) / 8; return { a: r1 - .02 + .65 * p, h: 48 + 430 * ease(p), p: -.18 * (1 - p), air: true, u }; }
  if (u < 80) { const p = (u - 22) / 58; return { a: c0 + (c1 - c0) * p, h: 478 + Math.sin(T) * 14, p: Math.sin(T * .9) * .05, air: true, u }; }
  if (u < 88) { const p = (u - 80) / 8; return { a: c1 + .5 * p, h: 478 - 470 * ease(p), p: .08, air: true, u }; }
  const p = (u - 88) / 7; return { a: r0 + (r1 - .02 - r0) * (1 - (1 - p) * (1 - p)), h: 8, p: 0, air: false, u };
}
function speedLines(x0, dirX, ys, len, lw = 1.6) {   // Boccioni's lines of force, trailing
  if (len < 4 || REDUCE) return;
  ctx.save(); ctx.globalAlpha *= .7;
  for (const y of ys) line([[x0, y], [x0 - dirX * len * (.6 + .4 * ih(y | 0, boil, 3)), y]], lw);
  ctx.restore();
}

// ---- weather in the air, words in the air, stars, starlings ---------------------------------------

let clouds = [], drops = [], flakes = [];
function seedSky() {
  const n = WX.paris.cloud > 60 || WX.paris.kind !== 'clear' ? 11 : 6;
  clouds = Array.from({ length: n }, (_, i) => ({ x: (ih(i, 1, 4) - .5) * 5200, y: -R - 260 - ih(i, 2, 4) * 520,
    s: .7 + ih(i, 3, 4) * 1.1, f: i % 4 === 0 ? 1.25 : .55 }));
  drops = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), s: .5 + Math.random() }));
  flakes = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), s: .5 + Math.random() }));
}
const stars = Array.from({ length: 90 }, (_, i) => [ih(i, 7, 1), ih(i, 7, 2) * .7, ih(i, 7, 3)]);
function cloud(s) {
  const pts = [];
  for (let i = 0; i <= 28; i++) { const a = Math.PI * i / 28; pts.push([Math.cos(a) * 60 * s, -Math.sin(a) * 24 * s * (1 + .6 * Math.abs(Math.sin(3 * a)))]); }
  shape(pts, 'rgba(251,249,244,.92)');
}
const WORDS = [];
function sayW(text, x, y) {   // a futurist word in the air ("parole in libertà"), where a sound is
  if (REDUCE || WORDS.length > 6 || !onScreen(w2s(x, y), -20)) return;
  const seed = Math.random() * 1e4 | 0, red = Math.random() < .45, g = [];
  let gx = 0;
  for (let k = 0; k < text.length; k++) {   // laid out once at 19 px; drawn scaled
    const font = `900 ${Math.round(19 * (.75 + .6 * ih(seed, k, 1)))}px "Arial Black", Impact, sans-serif`;
    CTX.font = font; g.push({ ch: text[k], font, x: gx, y: (ih(seed, k, 2) - .5) * 9.5, col: red && k % 2 });
    gx += CTX.measureText(text[k]).width * .92;
  }
  for (const c of g) c.x -= gx / 2;
  WORDS.push({ x, y, t0: T, r: (Math.random() - .5) * .5, g });
}
function sayAt(text, a, h) { const r = R + h * insDir, aa = a + rot; sayW(text, r * Math.sin(aa), -r * Math.cos(aa)); }
function drawWords() {
  for (let i = WORDS.length - 1; i >= 0; i--) {
    const w = WORDS[i], age = T - w.t0;
    if (age > 1.6) { WORDS.splice(i, 1); continue; }
    ctx.save(); ctx.translate(w.x, w.y - age * 30 / S_); ctx.rotate(w.r);
    const pop = (1 + .5 * Math.exp(-age * 9)) / S_;
    ctx.scale(pop, pop); ctx.globalAlpha = age > 1 ? 1 - (age - 1) / .6 : 1; ctx.textAlign = 'left';
    for (const c of w.g) { ctx.font = c.font; ctx.fillStyle = c.col ? P.red : P.ink; ctx.fillText(c.ch, c.x, c.y); }
    ctx.restore();
  }
}
const shooting = [], sparks = [];
let nextShoot = 5;
const birds = Array.from({ length: 140 }, (_, i) => ({ x: (ih(i, 1, 8) - .5) * 300, y: -R - 480 + (ih(i, 2, 8) - .5) * 160, vx: (ih(i, 3, 8) - .5) * 60, vy: 0 }));
function flock(dt, on) {   // starlings at dusk: three rules, all pairs (140² is cheap)
  if (!on) return;
  const cx = 320 * Math.sin(T * .19), cy = -R - 470 + 90 * Math.sin(T * .31);
  for (const b of birds) {
    let ax = (cx - b.x) * .25, ay = (cy - b.y) * .25, n = 0, vx = 0, vy = 0;
    for (const o of birds) {
      if (o === b) continue;
      const dx = o.x - b.x, dy = o.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 < 3600) { vx += o.vx; vy += o.vy; n++; if (d2 < 196) { ax -= dx * 4; ay -= dy * 4; } }
    }
    if (n) { ax += (vx / n - b.vx) * 1.2; ay += (vy / n - b.vy) * 1.2; }
    b.vx += ax * dt; b.vy += ay * dt;
    const sp = Math.hypot(b.vx, b.vy), mx_ = 160;
    if (sp > mx_) { b.vx *= mx_ / sp; b.vy *= mx_ / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
  }
}

// ---- the feasts on the rim: garlands, paper balloons, fireworks, the dragon --------------------------

function garland(a0, a1, h, kind) {   // strings hung along the façades, sagging between the posts
  const cols = kind === 'tricolore' ? [BASE.blue, BASE.paper, BASE.red] : [BASE.red, BASE.gold, BASE.green, BASE.blue, BASE.rose];
  for (let x = a0 * R; x < a1 * R - 20; x += 84) {
    const xb = Math.min(x + 84, a1 * R);
    if (!visible((x + xb) / 2 / R, h)) continue;
    warp(0);
    const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([lerp(x, xb, u), -h + 16 * 4 * u * (1 - u)]); }
    line(pts, 1, P.ink);
    if (kind === 'lights') {
      ctx.beginPath(); pts.forEach(([px, py], k) => { if (Math.sin(T * 2.5 + k * 1.7 + x) > -.4) dot(px, py + 3, 2.2); });
      ctx.fillStyle = BASE.gold; ctx.fill();
      if (night > .3) { ctx.globalAlpha = .25 * night; ctx.beginPath(); for (const [px, py] of pts) dot(px, py + 3, 6); ctx.fill(); ctx.globalAlpha = 1; }
    } else if (kind === 'lanterns') {
      for (const k of [2, 6]) { const [px, py] = pts[k]; shape(ell(px, py + 10, 6, 8, 10), BASE.red, { lw: 1 }); line([[px, py + 18], [px, py + 24]], 1.4, BASE.gold); }
    } else for (let k = 0; k < 8; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
      shape([[ax + 1, ay], [bx - 1, by], [(ax + bx) / 2, (ay + by) / 2 + 13]], cols[k % cols.length], { lw: .9 });
    }
  }
}
const BURSTS = [], BALLOONS = [];
const FIREWORKS = () => [[FEST.agonia || FEST.reveillon, -.7, .16], [FEST.quatorze || FEST.reveillon, 2.2, .14],
  [FEST.joao || FEST.reveillon, -.15, .2], [FEST.cny || FEST.reveillon, 4.45, .2], [FEST.reveillon, 1.05, .1]];
function feasts(dt) {   // spawning; drawing is in drawFeasts
  for (const [on, a, sp] of FIREWORKS()) {
    if (!on || Math.random() > dt * 1.4 || !visible(a, 500)) continue;
    const c = localWx(a).city;
    if (sky(hourIn(c), c)[2] < .5) continue;
    BURSTS.push({ a: a + (Math.random() - .5) * 2 * sp, h: 360 + Math.random() * 260, t0: T, n: 16 + (Math.random() * 14 | 0),
      col: ['gold', 'red', 'rose', 'gold', 'green'][Math.random() * 5 | 0], v: 60 + Math.random() * 50 });
    if (Math.random() < .25) sayAt(c.id === 'shanghai' ? 'PENG' : 'BOUM', a, 560);
  }
  for (let i = BURSTS.length - 1; i >= 0; i--) if (T - BURSTS[i].t0 > 2.4) BURSTS.splice(i, 1);
  if (FEST.joao && Math.random() < dt * .7) BALLOONS.push({ a: lerp(-.42, .3, Math.random()), h: 70, s: .8 + Math.random() * .5, seed: Math.random() * 99 | 0 });
  for (let i = BALLOONS.length - 1; i >= 0; i--) { const b = BALLOONS[i]; b.h += 16 * dt; b.a += windX(LW) * LW.wind * 2e-5 * dt; if (b.h > 1100) BALLOONS.splice(i, 1); }
}
function drawFeasts() {   // in the turning frame
  for (const b of BALLOONS) {   // São João's paper balloons, a flame inside each
    if (!visible(b.a, b.h)) continue;
    ctx.save(); ctx.rotate(b.a); ctx.translate(Math.sin(T * .7 + b.seed) * 8, -R - b.h * insDir); ctx.scale(b.s, b.s * insDir);
    ctx.globalAlpha = .25 + .35 * night; ctx.fillStyle = BASE.gold; ctx.beginPath(); ctx.arc(0, -14, 22, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    shape([[-9, 0], [-13, -20], [-8, -30], [8, -30], [13, -20], [9, 0]], b.seed % 2 ? BASE.rose : BASE.gold, { lw: 1.2 });
    ctx.fillStyle = BASE.paper; ctx.beginPath(); ctx.arc(0, -4, 2.6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  for (const b of BURSTS) {
    if (!visible(b.a, b.h)) continue;
    const age = T - b.t0;
    ctx.save(); ctx.rotate(b.a); ctx.translate(0, -R - b.h * insDir); ctx.scale(1, insDir);
    ctx.lineCap = 'round';
    if (age < .6) { ctx.strokeStyle = BASE.gold; ctx.lineWidth = 2 / S_; ctx.beginPath(); ctx.moveTo(0, b.h * (1 - age / .6) + 20); ctx.lineTo(0, b.h * (1 - age / .6)); ctx.stroke(); }
    else {
      const t = age - .6, r = b.v * (1 - Math.exp(-t * 2.6)) * 1.5, g = 22 * t * t;
      const al = clamp(1 - t / 1.8, 0, 1);
      ctx.strokeStyle = BASE[b.col]; ctx.beginPath();
      for (let i = 0; i < b.n; i++) { const th = i / b.n * TAU, c = Math.cos(th), s_ = Math.sin(th); ctx.moveTo(c * r * .6, s_ * r * .6 + g); ctx.lineTo(c * r, s_ * r + g); }
      ctx.globalAlpha = al * .3; ctx.lineWidth = 9 / S_; ctx.stroke();   // the glow, then the spark
      ctx.globalAlpha = al; ctx.lineWidth = 3 / S_; ctx.stroke();
      if (t < .25) { ctx.globalAlpha = 1 - t / .25; ctx.fillStyle = BASE.paper; ctx.beginPath(); ctx.arc(0, g, 14 / S_ + r * .2, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
function dragon() {   // the dragon dance, Chinese New Year in Shanghai: thirteen bearers, the body rolling over them
  const head = lerp(4.2, 4.72, tri(T / 52)), dir = phaseOf(T, 52);
  for (let i = 13; i >= 0; i--) {
    const a = head - dir * i * 17 / R;
    if (!visible(a, 90)) continue;
    const y = 54 + Math.sin(T * 4 - i * .6) * 15, st = Math.sin(T * 8 + i);
    ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 2); ctx.scale(dir, insDir);
    line([[-4, 0], [0, -24], [4 + st * 2, 0]], 2.6, P.pants); shape(box(-4, -44, 8, 21), BASE.paper, { lw: 1.2 });
    line([[0, -40], [0, -y]], 1.6);
    if (i === 0) {
      shape([[-12, -y - 12], [10, -y - 16], [26, -y - 6], [22, -y + 4], [4, -y + 8], [-12, -y + 6]], BASE.red, { lw: 1.6 });
      shape([[4, -y + 4], [24, -y + 2], [20, -y + 10], [2, -y + 12]], BASE.gold, { lw: 1.2 });
      line([[-6, -y - 12], [-14, -y - 26]], 2.2, BASE.gold); line([[0, -y - 14], [-4, -y - 30]], 2.2, BASE.gold);
      shape(ell(10, -y - 7, 3.5, 3.5, 8), BASE.paper, { lw: 1 });
      line([[24, -y], [36, -y + 6 + Math.sin(T * 6) * 3]], 1.2, BASE.gold); line([[22, -y + 3], [32, -y + 14]], 1.2, BASE.gold);
    } else {
      shape(ell(0, -y, 12, 12, 12), i % 2 ? BASE.red : BASE.gold, { lw: 1.4 });
      line([[-10, -y + 9], [-6, -y + 15], [0, -y + 10], [6, -y + 15], [10, -y + 9]], 1.2, BASE.gold);
    }
    ctx.restore();
  }
}

// ---- the river of a life: under the pavements all the way round, surfacing at the Lima, the Douro,
// the Seine and the Huangpu; boats go round it, one of them with the postcard ----------------------

const RIV = R - 66, SURF = [[-1.46, -1.4], [-.74, -.6], [.02, .2], [2.12, 2.3], [4.5, 4.55]];
const BOATS = [0, 1, 2, 3, 4, 5, 6].map(i => ({ a0: i * TAU / 7 + .3, v: (i % 2 ? 1 : -1) * (.012 + ih(i, 1, 41) * .01), seed: i }));
function drawRiver() {
  ctx.fillStyle = P.blue;
  for (const [a0, a1] of SURF) {   // where it comes up to meet the town's water
    ctx.beginPath(); ctx.arc(0, 0, R, a0 - Math.PI / 2, a1 - Math.PI / 2); ctx.arc(0, 0, RIV, a1 - Math.PI / 2, a0 - Math.PI / 2, true); ctx.fill();
  }
  ctx.lineWidth = 22; ctx.strokeStyle = P.blue; ctx.beginPath(); ctx.arc(0, 0, RIV, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1.6 / S_; ctx.strokeStyle = P.ink;
  for (const r of [RIV - 11, RIV + 11]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
  ctx.beginPath();   // the current
  for (let k = 0; k < 220; k++) {
    const a = k / 220 * TAU + T * .006 + (k % 3) * .003, r = RIV + (k % 3 - 1) * 5;
    if (!visible(a, -60)) continue;
    ctx.moveTo(r * Math.sin(a), -r * Math.cos(a)); ctx.lineTo(r * Math.sin(a + .008), -r * Math.cos(a + .008));
  }
  ctx.lineWidth = 1.4 / S_; ctx.strokeStyle = P.cream; ctx.stroke();
  for (let i = BOATS.length - 1; i >= 0; i--) {
    const b = BOATS[i], a = b.a0 + T * b.v;
    if (b.letter && T - b.t0 > TAU / Math.abs(b.v)) { BOATS.splice(i, 1); continue; }
    if (!visible(a, -60)) continue;
    const c = CITIES.find(c => inSpan(a, c.span))?.id;
    ctx.save(); ctx.rotate(a); ctx.translate(0, -RIV); if (b.v < 0) ctx.scale(-1, 1);
    line([[-15, -3], [-32, -7]], 1.2, P.cream); line([[-15, 3], [-32, 7]], 1.2, P.cream);
    const hull = c === 'porto' ? P.ochre : c === 'paris' ? P.pants : c === 'shanghai' ? P.red : b.letter ? P.paper : P.green;
    shape([[-15, 0], [-11, -5], [10, -5], [17, 0], [10, 5], [-11, 5]], hull, { lw: 1.2 });
    if (b.letter) { shape(box(-6, -3.5, 12, 7), P.paper, { lw: 1 }); line([[-6, -3.5], [0, 0], [6, -3.5]], .8); ctx.fillStyle = P.red; ctx.beginPath(); ctx.arc(0, 1, 1.4, 0, TAU); ctx.fill(); }
    else if (c === 'porto') { ctx.beginPath(); for (const x of [-6, 0, 6]) dot(x, 0, 2.2); ctx.fillStyle = P.pants; ctx.fill(); line([[-2, -7], [-2, 7]], 2, P.paper); }
    else if (c === 'shanghai') shape([...ell(-1, 0, 7, 4.5, 10)], P.zinc, { lw: 1 });
    else shape(box(-6, -3, 12, 6), P.paper, { lw: 1 });
    ctx.restore();
  }
}
function carpets() {   // the Agonia's flower carpets, laid on Viana's streets
  const cols = [P.red, P.gold, P.blue, P.paper, P.green];
  for (let c = 0; c < 5; c++) {
    ctx.beginPath();
    for (let i = 0, x = -940; x < -470; x += 7, i++) for (let r = 0; r < 3; r++) {
      if ((i + r * 2 + (i >> 3)) % 5 !== c) continue;
      const a = x / R, rr = R - 9 - r * 8, X = rr * Math.sin(a), Y = -rr * Math.cos(a);
      ctx.moveTo(X + 3.2, Y); ctx.arc(X, Y, 3.2, 0, TAU);
    }
    ctx.fillStyle = cols[c]; ctx.fill();
  }
}

// ---- the dive: through the métro's mouth into the planet, where the lines run ---------------------

const METRO = [['#ffcd00', '1'], ['#003ca6', '2'], ['#cf009e', '4'], ['#6eca97', '6'], ['#b6bd00', '9'], ['#704b1c', '11'], ['#007852', '12'], ['#62259d', '14']]
  .map(([c, n], i) => {   // octilinear, like the map on the platform wall
    const th = i * Math.PI / 8 + .2, p0 = [-610 * Math.cos(th), -610 * Math.sin(th)], p3 = [-p0[0], -p0[1]];
    const j = (k, s) => (ih(i, k, 31) - .5) * s, p1 = [p0[0] * .35 + j(1, 320), p0[1] * .35 + j(2, 320)], p2 = [p3[0] * .35 + j(3, 320), p3[1] * .35 + j(4, 320)];
    const pts = [p0], oct = (A, B) => {
      const dx = B[0] - A[0], dy = B[1] - A[1];
      pts.push(Math.abs(dx) > Math.abs(dy) ? [B[0] - Math.sign(dx) * Math.abs(dy), A[1]] : [A[0], B[1] - Math.sign(dy) * Math.abs(dx)], B);
    };
    oct(p0, p1); oct(p1, p2); oct(p2, p3);
    const len = [0]; for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    return { c, n, pts, len };
  });
const STATIONS = ['BELLEVILLE', 'BARBÈS', 'PIGALLE', 'BIR-HAKEIM', 'NATION', 'RÉPUBLIQUE', 'CHÂTELET', 'GARE DU NORD'];
const along = (L, d) => { let k = 1; while (k < L.len.length - 1 && L.len[k] < d) k++; const f = (d - L.len[k - 1]) / (L.len[k] - L.len[k - 1] || 1); return [lerp(L.pts[k - 1][0], L.pts[k][0], f), lerp(L.pts[k - 1][1], L.pts[k][1], f)]; };
function underground(k) {
  ctx.save(); ctx.globalAlpha = k;
  for (const [r, c] of [[R - 28, P.sand], [R - 84, P.ochre], [R - 160, P.stone], [R - 250, P.deep]]) {   // sand, clay, the catacombs' limestone, the dark
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = c; ctx.fill();
    shape(ell(0, 0, r, r, 120), null, { lw: 1.3 });
  }
  ctx.beginPath();   // the quarries' galleries
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r = R - 205, X = r * Math.sin(a), Y = -r * Math.cos(a); ctx.moveTo(X + 9, Y); ctx.arc(X, Y, 9, 0, Math.PI, true); }
  ctx.fillStyle = P.ink; ctx.fill();
  for (const L of METRO) { line(L.pts, 15, P.ink); line(L.pts, 10, L.c); }
  ctx.beginPath(); for (const L of METRO) for (const [x, y] of L.pts) dot(x, y, 8);
  ctx.fillStyle = BASE.paper; ctx.fill(); ctx.lineWidth = 2.4 / S_; ctx.strokeStyle = BASE.ink; ctx.stroke();
  METRO.forEach((L, i) => {
    const [tx, ty] = along(L, (T * 90 + i * 300) % L.len[L.len.length - 1]);
    shape(box(tx - 12, ty - 6, 24, 12), BASE.paper, { lw: 2 });
    shape(ell(L.pts[0][0], L.pts[0][1], 26, 26, 16), L.c, { lw: 2 });
    label(L.n, L.pts[0][0], L.pts[0][1] + 8, 22, i === 0 || i === 4 ? BASE.ink : BASE.paper, '800 {}px ui-sans-serif, Helvetica, sans-serif');
    label(STATIONS[i], L.pts[2][0], L.pts[2][1] - 20, 26, BASE.paper, '800 {}px ui-monospace, Menlo, monospace');
  });
  const [bx, by] = METRO[0].pts[2];   // at Belleville, Madame Rosa and Momo, waiting
  ctx.save(); ctx.translate(bx + 40, by + 40); ctx.scale(1.4, 1.4);
  shape(ell(0, -22, 13, 20, 14), P.red, { lw: 1.4 }); shape(ell(0, -48, 7, 8, 10), P.skin, { lw: 1.2 });
  shape(box(16, -28, 9, 28), P.blue, { lw: 1.2 }); shape(ell(20, -34, 5, 6, 10), P.skin, { lw: 1.1 });
  ctx.restore();
  ctx.restore();
}

// ---- simultaneity: the same instant in a far city, cut in on a slant (Boccioni, Visioni simultanee) --

let simOn = q.get('sim') === '1', simK = 0;
function twin() {
  const far = LW.city.id === 'shanghai' ? 'paris' : 'shanghai', c = CITY[far], a2 = far === 'paris' ? 2.2 : 4.45;
  const keep = [rot, LW, night, litShare, smokey, dusk, sunAt, trainX], hk = hot.slice();
  rot = -a2; LW = localWx(a2);
  const hr = hourIn(c), sk = sky(hr, c);
  night = sk[2]; litShare = night * (hr > 1 && hr < 5.5 ? .12 : .55); smokey = LW.temp < 14 || night > .4; dusk = Math.exp(-(((hr - c.SS - .2) / .7) ** 2));
  const off = (1 - ease(simK)) * W * .8, xt = W * .6 + off, xb = W * .4 + off;
  CTX.save(); CTX.setTransform(DPR, 0, 0, DPR, 0, 0);
  CTX.beginPath(); CTX.moveTo(xt, 0); CTX.lineTo(W + 2, 0); CTX.lineTo(W + 2, H); CTX.lineTo(xb, H); CTX.closePath(); CTX.clip();
  VIEW = 1; draw(sk, hr); VIEW = 0;
  const w = WX[far], dark = night > .5;
  CTX.restore();
  [rot, LW, night, litShare, smokey, dusk, sunAt, trainX] = keep; hot.length = 0; hot.push(...hk);
  CTX.setTransform(DPR, 0, 0, DPR, 0, 0); CTX.lineCap = 'round';
  CTX.strokeStyle = BASE.ink; CTX.lineWidth = 6; CTX.beginPath(); CTX.moveTo(xt, 0); CTX.lineTo(xb, H); CTX.stroke();
  CTX.strokeStyle = BASE.paper; CTX.lineWidth = 1.6; CTX.stroke();
  for (let k = 0; k < 9; k++) {   // lines of force, across the cut
    const t = (k + .5) / 9, x = lerp(xt, xb, t), y = t * H, l = 40 + 50 * Math.abs(Math.sin(T * 1.7 + k * 1.3)), d = k % 2 ? 1 : -1;
    CTX.strokeStyle = k % 3 ? BASE.ink : P.red; CTX.lineWidth = 2.4; CTX.beginPath(); CTX.moveTo(x - d * l * .2, y - 6); CTX.lineTo(x + d * l, y + 10 * d); CTX.stroke();
  }
  const h = hourIn(c), txt = `${c.name} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')} · ${Math.round(w.temp)} °C · ${wxLabel(w)}`;
  CTX.globalAlpha = simK; CTX.font = '700 13px ui-monospace, Menlo, monospace'; CTX.textAlign = 'right';
  CTX.fillStyle = dark ? BASE.paper : BASE.ink; CTX.fillText(txt, W - 16 + off, 58); CTX.globalAlpha = 1;
}

// ---- postcard: the frame as it is, with a stamp and the day's postmark ----------------------------

function postcard() {
  const PW = 1500, PH = 1000, pc = document.createElement('canvas'); pc.width = PW; pc.height = PH;
  const g = pc.getContext('2d'), city = LW.city.name.toUpperCase(), d = new Date();
  g.fillStyle = BASE.paper; g.fillRect(0, 0, PW, PH);
  const iw = PW - 120, ihh = PH - 210, sc = Math.max(iw / cv.width, ihh / cv.height);
  g.save(); g.beginPath(); g.rect(60, 60, iw, ihh); g.clip();
  g.drawImage(cv, 60 + (iw - cv.width * sc) / 2, 60 + (ihh - cv.height * sc) / 2, cv.width * sc, cv.height * sc); g.restore();
  g.lineWidth = 3; g.strokeStyle = BASE.ink; g.strokeRect(60, 60, iw, ihh);
  // the stamp: perforated, a small planet on it
  const sx = PW - 250, sy = 90;
  g.fillStyle = BASE.paper; g.fillRect(sx - 8, sy - 8, 176, 206);
  g.fillStyle = BASE.paper; for (let i = 0; i < 12; i++) for (const [x, y] of [[sx - 8 + i * 16, sy - 8], [sx - 8 + i * 16, sy + 198]]) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  g.fillStyle = BASE.blue; g.fillRect(sx, sy, 160, 190);
  g.save(); g.beginPath(); g.arc(sx + 80, sy + 90, 56, 0, TAU); g.clip(); g.drawImage(GLOBE, sx + 24, sy + 34, 112, 112); g.restore();
  g.fillStyle = BASE.paper; g.font = '700 18px ui-monospace, monospace'; g.textAlign = 'center'; g.fillText('PLANÈTE', sx + 80, sy + 178);
  // the postmark
  g.save(); g.translate(sx - 30, sy + 150); g.rotate(-.2); g.strokeStyle = 'rgba(29,27,34,.75)'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(29,27,34,.75)'; g.font = `700 ${Math.min(20, 200 / city.length)}px ui-monospace, monospace`; g.fillText(city, 0, -12);
  g.font = '600 15px ui-monospace, monospace'; g.fillText(`${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`, 0, 14);
  for (let k = 0; k < 4; k++) { g.beginPath(); for (let x = 80; x < 330; x += 4) g.lineTo(x, -24 + k * 16 + Math.sin(x * .08) * 5); g.stroke(); }
  g.restore();
  const w = WX[LW.city.id];
  g.fillStyle = BASE.ink; g.textAlign = 'left'; g.font = 'italic 34px Georgia, serif';
  g.fillText(`${LW.city.name}, ${Math.round(w.temp)} °C, ${wxLabel(w)}.`, 64, PH - 70);
  pc.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `planete-${d.toISOString().slice(0, 10)}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  flash = .7; pulse = 2;
  BOATS.push({ a0: -rot - T * .03, v: .03, letter: true, t0: T, seed: 99 }); sayAt('PLOUF', -rot, 40);
}

// ---- director ---------------------------------------------------------------------------------------

let mode = 'idle', trav = null, here = null, face = 1, ph = 0, letterbox = 0, pulse = 0, flash = 0, nextBolt = 6;
let mx = 0, my = 0, userZ = 1, dragging = null, dawnQuote = false, rotV = 0, wheelOut = 0, arrivedAt = 0;
let ins = q.get('ins') === '1' ? 1 : 0, insT = ins, fu = q.get('f') === '0' ? 0 : 1, fuT = fu;   // futurist colours by default
let clockOn = q.get('clock') === '1', clockAmt = 0, balc = 0, balcT = 0, dusk = 0;
let diveT0 = 0, diveHref = '', diveK = 0;
let LW = localWx(-rot), hudText = '', sunAt = null, trainX = 0;
const order = links.map(a => a.dataset.place);
// the specials stop a little short, so the walker does not stand in front of the window
const angleOf = id => id in PLACES ? PLACES[id] : id in SPECIAL ? SPECIAL[id] - .075 : id === 'eleph' ? herdA - .12
  : id in CITY ? (CITY[id].span[0] + CITY[id].span[1]) / 2 : null;

function dive(href) {   // into the métro: down the steps, through the crust, to the lines; then the page
  if (REDUCE) { location.href = href; return; }
  mode = 'dive'; diveT0 = T; diveHref = href; card.hidden = true; pulse = 2; sayAt('TA-TAM', PLACES.metro, 140);
}
function go(id, dawn = false) {
  const a = angleOf(id);
  if (a == null) return;
  clockOn = false; insT = 0;
  let to = -a;
  while (to - rot > Math.PI) to -= TAU;
  while (to - rot < -Math.PI) to += TAU;
  const far = !REDUCE && Math.abs(to - rot) > .3;
  trav = { from: rot, to, t0: T, D: far ? 2.8 : 1.1, far, id };
  mode = 'travel'; here = id; dawnQuote = dawn; rotV = 0; userZ = 1; balcT = 0;
  card.hidden = true;
  links.forEach(l => l.toggleAttribute('aria-current', l.dataset.place === id));
}
function leave() {
  mode = 'idle'; card.hidden = true; here = null; balcT = 0;
  links.forEach(l => l.removeAttribute('aria-current'));
}
const NOTES = {
  ajar: ['Émile Ajar', 'Gros-Câlin (1974), La Vie devant soi (1975), Pseudo (1976), L’Angoisse du roi Salomon (1979).'],
  calin: ['Gros-Câlin', 'Émile Ajar, 1974.'],
  eleph: ['Les Racines du ciel', 'Romain Gary, 1956.'],
};
function showCard(id) {
  const h2 = card.querySelector('h2'), p = card.querySelector('p'), g = card.querySelector('.go');
  card.querySelector('blockquote')?.remove();
  card.lang = 'en';
  if (NOTES[id]) {
    card.lang = 'fr'; h2.textContent = NOTES[id][0]; p.textContent = NOTES[id][1]; g.hidden = true;
  } else if (CITY[id]) {   // a city with no page: its hour and its weather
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

function update(dt) {
  T += dt;
  boil = REDUCE ? 0 : Math.floor(T * 3);
  LW = localWx(-rot);
  const C = LW.city, hour = hourIn(C), sk = [[0, 0, 0], [0, 0, 0], 0];
  let ks = 0;
  CITIES.forEach((c, i) => {   // the sky of the city at the top, blended across the borders
    const k = LW.w[i]; if (k < .005) return;
    const s = sky(hourIn(c), c); ks += k;
    for (let j = 0; j < 3; j++) { sk[0][j] += s[0][j] * k; sk[1][j] += s[1][j] * k; }
    sk[2] += s[2] * k;
  });
  for (let j = 0; j < 3; j++) { sk[0][j] /= ks; sk[1][j] /= ks; }
  night = sk[2] /= ks;
  litShare = night * (hour > 1 && hour < 5.5 ? .12 : .55);
  smokey = LW.temp < 14 || night > .4;
  dusk = Math.exp(-(((hour - C.SS - .2) / .7) ** 2));
  fu += ((Math.max(fuT, dusk * .85)) - fu) * (1 - Math.exp(-dt * 1.5));
  ins += (insT - ins) * (1 - Math.exp(-dt * (REDUCE ? 20 : 1.6)));
  insDir = 1 - 2 * ins;
  clockAmt += ((clockOn ? 1 : 0) - clockAmt) * (1 - Math.exp(-dt * 2));
  const prevRot = rot;
  let walking = true, runMul = 1;

  if (mode === 'travel') {
    const p = clamp((T - trav.t0) / trav.D, 0, 1), dir = Math.sign(trav.to - trav.from) || 1;
    rot = lerp(trav.from, trav.to, ease(p)); face = dir > 0 ? -1 : 1;
    const out = trav.far ? Math.sin(Math.PI * clamp((p - .02) / .85, 0, 1)) : 0;
    const bz = p < .5 ? home.z : closeZ(), by = p < .5 ? home.y : closeY;
    tgt.z = Math.exp(lerp(Math.log(bz), Math.log(outZ()), out)); tgt.y = lerp(by, 0, out); tgt.x = 0;
    tgt.roll = REDUCE ? 0 : -dir * .07 * Math.sin(Math.PI * p);
    runMul = 2.6;
    if (p >= 1) { mode = 'arrived'; arrivedAt = T; pulse = 2.5; showCard(trav.id); }
  } else if (mode === 'dive') {
    const p = (T - diveT0) / 3.8;
    walking = false; tgt.x = 0; tgt.roll = 0;
    if (p < .3) { tgt.z = closeZ() * 2.4; tgt.y = -R + 30; } else { tgt.z = insideZ() * .95; tgt.y = 0; }
    diveK = smooth(.22, .55, p);
    if (p >= 1 && diveHref) { location.href = diveHref; diveHref = ''; }
  } else if (mode === 'arrived') {
    walking = false;
    if (here === 'home' && T - arrivedAt > 1.2 && !REDUCE) balcT = 1;
    tgt.z = closeZ(); tgt.y = closeY; tgt.x = mx * 20 / tgt.z; tgt.roll = 0;
    if (balc > .01) {   // behind the mother on her balcony, the street below (Boccioni's Visioni simultanee)
      tgt.x = lerp(tgt.x, 8, balc); tgt.y = lerp(tgt.y, -R - 40, balc);
      tgt.z = lerp(tgt.z, closeZ() * 1.5, balc); tgt.roll = .2 * balc;
    }
  } else {
    if (clockOn) {   // the planet as a clock: home at the top at sunrise, a turn a day
      let to = -(PLACES.home + (hourIn(HOME) - HOME.SR) / 24 * TAU);
      while (to - rot > Math.PI) to -= TAU;
      while (to - rot < -Math.PI) to += TAU;
      rot += (to - rot) * (1 - Math.exp(-dt * 1.4)); walking = Math.abs(to - rot) > .02;
    } else if (!dragging) { rotV *= Math.pow(.25, dt); rot += rotV * dt - .018 * dt; }
    const v = dragging ? dragging.v : rotV - .018;
    if (!clockOn && Math.abs(v) > .004) face = v < 0 ? 1 : -1;
    runMul = clamp(Math.abs(v) / .018, 1, 3);
    const zIn = userZ >= 1 ? (userZ - 1) / .8 : 0, zOut = userZ < 1 ? (1 - userZ) / .65 : 0;
    tgt.z = home.z * userZ * (clockOn ? .85 : 1);
    tgt.y = home.y + (closeY - home.y) * zIn + (0 - home.y) * zOut;
    const gust = LW.wind > 20 && !REDUCE ? Math.pow(Math.max(0, Math.sin(T * .45)), 8) * LW.wind * .8 : 0;
    let follow = 0;
    const pl = planeState();
    if (pl.air) { const s = gw2s(pl.a, pl.h); if (onScreen(s, 0)) follow = clamp((s[0] - W / 2) / cam.z * .25, -180, 180); }
    tgt.x = mx * 30 / tgt.z + gust + follow;
    tgt.y += my * 18 / tgt.z;
    tgt.roll = REDUCE ? 0 : clamp(-rotV * .6, -.08, .08) + mx * .01;
  }
  if (ins > .02) { tgt.z = lerp(tgt.z, insideZ(), ins); tgt.y = lerp(tgt.y, 0, ins); tgt.x = lerp(tgt.x, 0, ins); }
  if (mode !== 'arrived') balcT = 0;
  if (mode !== 'dive') diveK *= Math.pow(.02, dt);
  simK += ((simOn ? 1 : 0) - simK) * (1 - Math.exp(-dt * 3));
  feasts(dt);
  balc += (balcT - balc) * (1 - Math.exp(-dt * 2.2));
  rotSpeed = lerp(rotSpeed, (rot - prevRot) / Math.max(dt, 1e-3), 1 - Math.exp(-dt * 6));
  ph += dt * 8 * (walking ? runMul : 0);
  letterbox = lerp(letterbox, mode === 'travel' && trav.far ? 1 : 0, 1 - Math.pow(.02, dt));
  ajarA += .03 * dt;

  const stiff = mode === 'travel' ? 14 : 9;
  for (const k of ['x', 'y', 'z']) spring(k, dt, stiff);
  spring('roll', dt, 10, .6);

  // the town's own rhythm
  for (const c of crowd) c.a += c.v * dt;
  herdA = lerp(SAV[0] + .06, SAV[1] - .14, tri(T / 110)); herdDir = phaseOf(T, 110);
  const td = phaseOf(T, 40);
  if (td !== tramDir) { tramDir = td; sayAt('DING DING', lerp(-.44, -.11, tri(T / 40)) + .045, 70); }
  if (Math.random() < dt / 3) sayAt('TA-TAM', trainX / R, VH + 50);
  for (const gp of gaps) {
    const p = gp.pig;
    if (p && p.t < 0 && T > p.cool && Math.abs(wrapA(gp.a + rot)) < .03) { p.t = T; sayAt('FRRT', gp.a, 70); }
    if (p && p.t >= 0 && T - p.t > 6) { p.t = -1; p.cool = T + 12; }
  }
  const pl = planeState();
  if (pl.u > 8 && pl.u - dt <= 8) sayAt('VRRROUM', pl.a, 60);
  if (Math.random() < dt / 9) sayAt('VROUM', lerp(4.18, 4.75, tri(T / 30)), 50);

  // weather in motion
  for (const c of clouds) { c.x += (6 + LW.wind * 1.4) * dt * c.f; if (c.x > 2700) c.x -= 5400; }
  const slant = LW.wind / 400;
  for (const d of drops) { d.y += .9 * d.s * dt; d.x += slant * dt * d.s; if (d.y > 1) { d.y -= 1.05; d.x = Math.random(); } if (d.x > 1) d.x -= 1; if (d.x < 0) d.x += 1; }
  for (const d of flakes) { d.y += .12 * d.s * dt; d.x += (slant + Math.sin(T + d.s * 9) * .01) * dt; if (d.y > 1) { d.y -= 1.05; d.x = Math.random(); } if (d.x > 1) d.x -= 1; if (d.x < 0) d.x += 1; }
  if (LW.storm > .5 && T > nextBolt) { flash = 1; pulse = 6; nextBolt = T + 8 + Math.random() * 14; sayW('BRAOUM', cam.x, cam.y - 200 / cam.z); }
  flash = Math.max(0, flash - dt * 2.5); pulse *= Math.pow(.05, dt);
  const amp = REDUCE ? 0 : pulse + LW.storm + Math.max(0, LW.wind - 25) * .05;
  shk.x = amp * (Math.sin(T * 23.1) * .6 + Math.sin(T * 37.7 + 1) * .4);
  shk.y = amp * (Math.sin(T * 19.3 + 2) * .6 + Math.sin(T * 31.9) * .4);
  if (night > .6 && T > nextShoot) { shooting.push({ x: Math.random() * W * .8 + W * .1, y: Math.random() * H * .3, t0: T, vx: (Math.random() < .5 ? -1 : 1) * 520, vy: 180 }); nextShoot = T + 4 + Math.random() * 8; }
  for (let i = shooting.length - 1; i >= 0; i--) if (T - shooting[i].t0 > 1) shooting.splice(i, 1);
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 200 * dt; if (T - s.t0 > 1.2) sparks.splice(i, 1); }
  flock(dt, dusk > .2);
  lod = cam.z < .4 ? 0 : cam.z < .75 ? 1 : 2;

  const w = WX[C.id], hm = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 60)).padStart(2, '0')}`;
  const fe = festOf(C.id), txt = `${C.name} · ${hm} · ${Math.round(w.temp)} °C · ${wxLabel(w)}${w.wind > 30 ? ' · wind' : ''}${fe ? ' · ' + fe : ''}`;
  if (txt !== hudText) { hudText = txt; wxEl.textContent = txt; }
  return [sk, hour];
}

// ---- frame --------------------------------------------------------------------------------------------

const visible = (a, h = 80) => onScreen(gw2s(a, h), 200 * cam.z + 40);

function haze(h, a) {   // aerial perspective: the sky's own colour, thick at the ground, thinning upward
  const k = a * (1 - 2 * ins); if (k <= .01) return;
  const c = `${SKYB[0] | 0},${SKYB[1] | 0},${SKYB[2] | 0}`, g = ctx.createRadialGradient(0, 0, R, 0, 0, R + h);
  g.addColorStop(0, `rgba(${c},${k})`); g.addColorStop(.45, `rgba(${c},${k * .35})`); g.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R + h, 0, TAU); ctx.arc(0, 0, R, 0, TAU, true); ctx.fill();
}
let SKYB = [0, 0, 0];
const PROF = q.has('perf') ? new Map() : null;   // ?perf: ms per frame by part of the drawing, in the title (for tests)
let pT0 = 0, pN = 0;
const pt = PROF ? k => { const t = performance.now(); PROF.set(k, (PROF.get(k) || 0) + t - pT0); pT0 = t; } : () => {};
function draw(sk, hour) {
  pT0 = performance.now();
  sid = 0; hot.length = 0;
  SIG = `${lod}|${Math.round(fu * 24)}|${Math.round(ins * 40)}|${Math.round(night * 16)}|${Math.round(litShare * 16)}|`;   // zoom is left out: replay rescales the line widths
  const C = LW.city, skyTop = mixA(sk[0], hexA('#5b3a7e'), fu * .55), skyBot = mixA(sk[1], hexA('#f3a15c'), fu * .45);
  SKYB = skyBot;
  palette(fu, skyBot);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(skyTop)); g.addColorStop(1, css(skyBot));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (night > .05) for (const [x, y, k] of stars) {
    ctx.globalAlpha = night * (.4 + .6 * Math.abs(Math.sin(T * (1 + k) + k * 9)));
    ctx.fillStyle = BASE.paper; ctx.fillRect(x * W, y * H, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  for (const s of shooting) {   // a wish, if you catch one
    const age = T - s.t0, x = s.x + s.vx * age, y = s.y + s.vy * age;
    const gr = ctx.createLinearGradient(x, y, x - s.vx * .25, y - s.vy * .25);
    gr.addColorStop(0, 'rgba(255,250,230,.95)'); gr.addColorStop(1, 'rgba(255,250,230,0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx * .25, y - s.vy * .25); ctx.stroke();
    hot.push({ id: 'star', x, y, r: 40, s });
  }

  pt('sky');
  layer(.3);   // the sun rises from behind the planet; the moon at night
  const day = (hour - C.SR) / (C.SS - C.SR);
  if (day > -.08 && day < 1.08) {
    const e = Math.sin(Math.PI * clamp(day, 0, 1));
    sunAt = [-1100 + 2200 * day, -R + 140 - e * 640 + (day < 0 || day > 1 ? 60 : 0)];
    shape(ell(sunAt[0], sunAt[1], 54, 54, 22), day < .15 || day > .85 ? '#f4a86a' : P.gold);
  } else {
    sunAt = null;
    const k = ((hour - C.SS + 24) % 24) / (24 - C.len), mxp = -900 + 1800 * k, myp = -R - 200 - Math.sin(Math.PI * k) * 500;
    shape(ell(mxp, myp, 40, 40, 20), P.cream);
    const d = 80 * (1 - Math.abs(moonPhase - .5) * 2);   // a sky-coloured disc slides over it
    ctx.fillStyle = css(skyTop); ctx.beginPath(); ctx.arc(mxp + (moonPhase < .5 ? -d : d), myp, 41, 0, TAU);
    if (d < 78) ctx.fill();
  }
  for (const c of clouds) if (c.f < 1) { layer(c.f); ctx.save(); ctx.translate(c.x, c.y); cloud(c.s); ctx.restore(); }

  pt('sun+clouds');
  layer(1);
  const far = smooth(home.z * .75, home.z * .45, cam.z) * (1 - ins);
  if (far > .01) {   // seen from afar: the moon's orbit, a satellite blinking
    ctx.save(); ctx.globalAlpha = far;
    const ma = T * .01, mxw = 1.85 * R * Math.sin(ma), myw = -1.85 * R * Math.cos(ma);
    shape(ell(mxw, myw, 70, 70, 22), P.cream);
    ctx.fillStyle = 'rgba(29,27,34,.35)'; ctx.beginPath(); ctx.arc(mxw + 20, myw, 66, -Math.PI / 2, Math.PI / 2); ctx.fill();
    const sa = T * .15; ctx.translate(1.3 * R * Math.sin(sa), -1.3 * R * Math.cos(sa)); ctx.rotate(sa);
    shape(box(-8, -8, 16, 16), P.grey, { lw: 1.4 }); shape(box(-40, -4, 28, 8), P.blue, { lw: 1.2 }); shape(box(12, -4, 28, 8), P.blue, { lw: 1.2 });
    if (Math.sin(T * 6) > .8) { ctx.fillStyle = P.red; ctx.beginPath(); ctx.arc(0, -12, 4, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  ctx.save(); ctx.rotate(rot);
  if (fu < .99) ctx.drawImage(GLOBE, -R, -R, 2 * R, 2 * R);
  if (fu > .01) { ctx.globalAlpha = fu; ctx.drawImage(GLOBE_F, -R, -R, 2 * R, 2 * R); ctx.globalAlpha = 1; }
  if (night > 0) { ctx.fillStyle = `rgba(16,20,52,${.45 * night})`; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); }
  pt('far');
  drawGround(); pt('ground');
  drawRiver(); pt('river');
  if (FEST.agonia && lod >= 1) carpets();
  if (clockAmt > .01) {   // a dial on the pavement: the hour at the top
    ctx.save(); ctx.globalAlpha = clockAmt; ctx.strokeStyle = P.ink; ctx.fillStyle = P.ink; ctx.lineWidth = 2 / S_;
    ctx.font = `700 ${16 / S_ * .9}px ui-monospace, monospace`; ctx.textAlign = 'center';
    for (let hh = 0; hh < 24; hh++) {
      const a = PLACES.home + (hh - HOME.SR) / 24 * TAU, r0 = R - 40, r1 = R - (hh % 3 ? 50 : 60);
      ctx.beginPath(); ctx.moveTo(r0 * Math.sin(a), -r0 * Math.cos(a)); ctx.lineTo(r1 * Math.sin(a), -r1 * Math.cos(a)); ctx.stroke();
      if (hh % 3 === 0) { ctx.save(); ctx.translate((R - 80) * Math.sin(a), -(R - 80) * Math.cos(a)); ctx.rotate(a); ctx.fillText(String(hh), 0, 6); ctx.restore(); }
    }
    ctx.restore();
  }
  shape(ell(0, 0, R, R, 160), null, { lw: 2.6 });
  if (LW.snow > .5) { ctx.lineWidth = 9; ctx.strokeStyle = P.paper; ctx.beginPath(); ctx.arc(0, 0, R + 3 * insDir, 0, TAU); ctx.stroke(); }
  if (ins > .01) {   // inside: the disc becomes the sky the town looks into
    ctx.save(); ctx.globalAlpha = ins;
    const ig = ctx.createRadialGradient(0, 0, 0, 0, 0, R); ig.addColorStop(0, css(skyBot)); ig.addColorStop(1, css(skyTop));
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, R - 2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  if (diveK > .01) underground(diveK);
  pt('globe-rest');

  const lagB = rotSpeed * .06, lagF = rotSpeed * .14;   // the far rings lag while the planet turns
  ctx.save(); ctx.rotate(rot - lagF);
  if (ins < .5) drawPython(1 - ins * 2);
  pt('python');
  cached(SKYREC, () => drawSkyline(PF), 1); WP = null;
  ctx.restore(); pt('skyline');
  haze(300, .75); pt('haze');
  ctx.save(); ctx.rotate(rot - lagB);
  for (const b of back) if (visible(b.a - lagB, 120)) cached(b, () => drawBuilding(b, PB, Math.min(lod, 1)), 1.5);   // far and faded: its line boils slower
  if (visible(SAV[0] + .15 - lagB, 60) || visible(SAV[1] - .15 - lagB, 60)) drawSavanna(1, lod);
  WP = null; ctx.restore(); pt('back');
  haze(130, .45); pt('haze');

  ctx.save(); ctx.rotate(rot);
  trainX = drawViaduct(lod);
  const trainDir = phaseOf(T, 36);
  speedLines(trainX + trainDir * 140 - trainDir * 4, trainDir, [-VH - 20, -VH - 32], 120, 1.4);
  if ([.85, 1.05, 1.25].some(a => visible(a, 40))) drawRER(lod);
  if (lod >= 1 && [-.4, -.25, -.1].some(a => visible(a, 74))) { warp(0); line([[-.45 * R, -74], [-.03 * R, -74]], 1); }
  if ([-1.42, -1.26, -1.1].some(a => visible(a, 40))) drawAncora(lod);
  if ([-.74, -.6, .02, .11, .2].some(a => visible(a, 100))) drawRivers(lod);
  if ([2.12, 2.21, 2.3].some(a => visible(a, 90))) drawSeine(lod);
  if (visible(AIR[0], 40) || visible(AIR[1], 40)) drawAirfield(lod);
  if ([.1, .5, .9].some(f => visible(SAV[0] + f * (SAV[1] - SAV[0]), 40))) drawSavanna(0, lod);
  pt('rim-things');
  for (const b of front) if (visible(b.a, 90)) cached(b, () => drawBuilding(b, P, lod));
  pt('front');
  for (const gp of gaps) if (visible(gp.a, 50)) cached(gp, () => drawGap(gp, lod));
  pt('gaps');
  for (const id in D) {
    const a = PLACES[id];
    if (!visible(a, 90)) continue;
    warp(a); D[id](Math.abs(wrapA(a + rot)) < .2);
  }
  pt('places');
  for (const id in LM) if (visible(LM[id][0], 120)) cached(LMO[id], () => { warp(LM[id][0]); LMD[id](); });
  pt('landmarks');
  if (FEST.joao) { garland(-.44, -.03, 88, 'flags'); garland(.21, .34, 88, 'flags'); }
  if (FEST.agonia) garland(-.94, -.75, 80, 'flags');
  if (FEST.quatorze) garland(1.4, 3.55, 104, 'tricolore');
  if (FEST.noel) { garland(1.4, 3.55, 104, 'lights'); garland(.7, 1.34, 70, 'lights'); }
  if (FEST.cny) garland(4.17, 4.77, 72, 'lanterns');
  {   // a Porto tram, the old kind, along the Ribeira
    const ta = lerp(-.44, -.11, tri(T / 40));
    if (visible(ta + .045, 40)) {
      warp(ta);
      shape([[0, 0], [0, -40], [4, -46], [86, -46], [90, -40], [90, 0]], P.ochre, { lw: 1.6 });
      ctx.beginPath(); for (let i = 0; i < 5; i++) quad(8 + i * 16, -36, 11, 13); ctx.fillStyle = night > .3 ? P.gold : P.deep; ctx.fill();
      ctx.beginPath(); quad(0, -16, 90, 4); ctx.fillStyle = P.cream; ctx.fill();
      line([[45, -46], [58, -74]], 1.2);
      speedLines(tramDir > 0 ? -4 : 94, tramDir, [-10, -26], 60, 1.2);
    }
  }
  WP = null;
  // the non-warped crowd: pigeons, passers-by, elephants, scooters, the kite, Ajar, the sky's traffic
  for (const gp of gaps) {
    const p = gp.pig;
    if (!p || !visible(gp.a, 20)) continue;
    [-10, -2, 7].forEach((o, i) => {
      ctx.save(); ctx.rotate(gp.a + o / R); ctx.translate(0, -R + 1); ctx.scale(1.3, 1.3 * insDir);
      if (p.t >= 0) { const age = T - p.t; ctx.translate((o + 8) * age * 2.5 * (1 - age / 6), -170 * Math.sin(Math.PI * age / 6) - i * 8 * Math.sin(Math.PI * age / 6)); pigeon(true); }
      else { ctx.translate(0, Math.max(0, Math.sin(T * 4 + i * 2)) * -2); pigeon(false); }
      ctx.restore();
    });
  }
  pt('garlands+tram+pigeons');
  const umbs = [P.red, P.blue, P.gold, P.pants];
  for (const c of crowd) {
    if (!visible(c.a, 50)) continue;
    ctx.save(); ctx.rotate(c.a); ctx.translate(0, -R + 2); ctx.scale(c.s, c.s * insDir);
    stamped(c, { fit: outfit(localWx(c.a), c.seed), ph: Math.floor((T + c.seed) * 7) % 8 * (TAU / 8), walk: true, flip: c.v < 0, seed: c.seed, umb: umbs[c.seed % 4] }, c.s);
    ctx.restore();
  }
  pt('crowd');
  if (visible(herdA, 60)) {
    [[0, 1], [-80, .95], [-140, .6]].forEach(([o, s], i) => {
      ctx.save(); ctx.rotate(herdA + o * herdDir / R); ctx.translate(0, -R + 2); ctx.scale(herdDir, insDir);
      elephant(s, T * 2.2 + i); ctx.restore();
    });
    const p = gw2s(herdA, 40); hot.push({ id: 'eleph', x: p[0], y: p[1], r: 60 * cam.z / home.z });
  }
  for (let k = 0; k < 2; k++) {
    const va = lerp(4.18, 4.75, tri((T + k * 23) / 30)), vd = phaseOf(T + k * 23, 30);
    if (!visible(va, 30)) continue;
    ctx.save(); ctx.rotate(va); ctx.translate(0, -R + 2); ctx.scale(1, insDir); scooter(vd < 0); speedLines(-vd * 18, vd, [-12, -26], 50, 1.2); ctx.restore();
  }
  const onRim = (a, f) => { if (!visible(a, 90)) return; ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 2); ctx.scale(1, insDir); f(); ctx.restore(); };
  onRim(lerp(-1.42, -1.17, tri(T / 80)), () => oxcart(phaseOf(T, 80) < 0));
  onRim(-.52, vianesa);
  onRim(4.47, () => taichi(0)); onRim(4.49, () => { ctx.scale(-1, 1); taichi(2); });
  onRim(.7, deer);
  for (let k = 0; k < 4; k++) {   // Porto's gulls, wheeling over the Douro
    const ga = .11 + .09 * Math.sin(T * .13 + k * 1.7), gh = 220 + 60 * Math.sin(T * .21 + k);
    if (!visible(ga, gh)) continue;
    ctx.save(); ctx.rotate(ga); ctx.translate(0, -R - gh * insDir); ctx.scale(1, insDir);
    const f = Math.sin(T * 5 + k * 2) * 6; line([[-15, -4 + f], [-6, -5], [0, 0], [6, -5], [15, -4 + f]], 1.8);
    ctx.restore();
  }
  drawFeasts();
  if (FEST.cny) dragon();
  if (FEST.agonia) { onRim(-.92, vianesa); onRim(-.48, () => { ctx.scale(-1, 1); vianesa(); }); }
  if (visible(-1.3, 120)) {   // a child flying a kite on the beach at Âncora
    const w = localWx(-1.3), wx_ = windX(w) >= 0 ? 1 : -1;
    ctx.save(); ctx.rotate(-1.3); ctx.translate(0, -R + 2); ctx.scale(1, insDir);
    const kx = wx_ * (90 + Math.sin(T * .7) * 15), ky = -250 + Math.sin(T * 1.1) * 12;
    line([[5, -40], [kx * .5, ky * .55 + 20], [kx, ky]], 1, P.ink);
    shape([[kx, ky - 22], [kx + 14, ky], [kx, ky + 24], [kx - 14, ky]], P.red, { lw: 1.4 });
    line([[kx, ky - 22], [kx, ky + 24]], 1); line([[kx - 14, ky], [kx + 14, ky]], 1);
    const tail = []; for (let i = 0; i < 8; i++) tail.push([kx - wx_ * i * 6, ky + 24 + i * 8 + Math.sin(T * 4 + i) * 4]);
    line(tail, 1);
    ctx.scale(.55, .55); person({ fit: outfit(w, 3), ph: 0, walk: false, flip: wx_ < 0, seed: 3 });
    ctx.restore();
  }
  if (visible(ajarA, 60)) {   // Ajar: the double, on his own round
    ctx.save(); ctx.rotate(ajarA); ctx.translate(0, -R + 2); ctx.scale(1, insDir);
    person({ fit: { ...outfit(LW), coat: P.red, scarf: false, umbrella: false, ice: false, glasses: false, hat: 'beanie', hatCol: P.blue }, ph: T * 7, walk: true, bag: true });
    ctx.restore();
  }
  const pl = planeState();
  if (visible(pl.a, pl.h)) {
    ctx.save(); ctx.rotate(pl.a); ctx.translate(0, -R - pl.h * insDir); ctx.rotate(pl.p * insDir); ctx.scale(pl.flip ? -1 : 1, insDir);
    if (pl.air) speedLines(-58, 1, [-14, -2, 10], 120);
    plane(); ctx.restore();
  }
  {   // a balloon, and an airship going the other way round
    const ba = 1.6 + T * .006, da = 2 - T * .009;
    if (visible(ba, 600)) {
      ctx.save(); ctx.rotate(ba); ctx.translate(0, -R - (560 + Math.sin(T * .4) * 30) * insDir); ctx.scale(1, insDir);
      shape(ell(0, -60, 42, 52, 18), P.red); shape(ell(0, -60, 22, 52, 14), P.cream, { lw: 1.4 }); shape(ell(0, -60, 7, 52, 10), P.red, { lw: 1.2 });
      line([[-30, -26], [-9, 4]], 1); line([[30, -26], [9, 4]], 1); shape(box(-10, 4, 20, 14), P.ochre, { lw: 1.4 });
      ctx.restore();
    }
    if (visible(da, 800)) {
      ctx.save(); ctx.rotate(da); ctx.translate(0, -R - 780 * insDir); ctx.scale(-1, insDir);
      shape(ell(0, 0, 110, 26, 22), P.grey); line([[-100, 0], [100, 0]], 1);
      shape([[-96, -6], [-124, -26], [-112, 0]], P.grey, { lw: 1.4 }); shape([[-96, 6], [-124, 26], [-112, 0]], P.grey, { lw: 1.4 });
      shape(box(-16, 24, 32, 9), P.ochre, { lw: 1.2 });
      ctx.restore();
    }
  }
  ctx.restore();

  pt('critters+sky-traffic');
  // the walker, always at the top; ghosts and lines of force when he runs
  const spd = Math.abs(rotSpeed), fit = outfit(LW);
  ctx.save(); ctx.translate(0, -R + 2); ctx.scale(1, insDir);
  if (spd > .25 && !REDUCE) for (let i = 4; i >= 1; i--) {
    ctx.save(); ctx.globalAlpha = .32 * (1 - i / 5); ctx.translate(-face * i * Math.min(34, spd * 14), 0);
    person({ fit, ph: Math.floor(ph - i * 2) * (TAU / 8), walk: true, flip: face < 0 }); ctx.restore();
  }
  if (spd > .1) speedLines(-face * 16, face, [-22, -44, -66, -86], Math.min(220, spd * 90));
  person({ fit, ph: Math.floor(ph) * (TAU / 8), walk: mode !== 'arrived' && !(clockOn && clockAmt > .9), flip: face < 0 });
  ctx.restore();

  if (ins > .01) {   // inside: what is beyond the crust is earth
    ctx.save(); ctx.globalAlpha = ins; ctx.fillStyle = P.deep;
    ctx.beginPath(); ctx.rect(cam.x - 4 * W / cam.z, cam.y - 4 * H / cam.z, 8 * W / cam.z, 8 * H / cam.z); ctx.arc(0, 0, R + 4, 0, TAU, true); ctx.fill();
    ctx.restore();
  }
  if (dusk > .2 && ins < .5) {
    ctx.beginPath();
    for (const b of birds) { const a = Math.atan2(b.vy, b.vx), c = Math.cos(a), s = Math.sin(a), f = Math.sin(T * 20 + b.x) * 2;
      ctx.moveTo(b.x - c * 4 - s * (3 + f), b.y - s * 4 + c * (3 + f)); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x - c * 4 + s * (3 + f), b.y - s * 4 - c * (3 + f)); }
    ctx.lineWidth = 1.3 / S_; ctx.strokeStyle = P.ink; ctx.stroke();
  }
  if (!VIEW) drawWords();
  for (const c of clouds) if (c.f >= 1) { layer(c.f); ctx.save(); ctx.translate(c.x, c.y + 380); cloud(c.s * 1.4); ctx.restore(); }

  pt('walker+words');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const nRain = Math.round(drops.length * LW.rain), nSnow = Math.round(flakes.length * LW.snow);
  if (nSnow) { ctx.fillStyle = BASE.paper; ctx.strokeStyle = 'rgba(29,27,34,.35)'; ctx.lineWidth = .8;
    for (let i = 0; i < nSnow; i++) { const d = flakes[i]; ctx.beginPath(); ctx.arc(d.x * W, d.y * H, 2 * d.s, 0, TAU); ctx.fill(); ctx.stroke(); } }
  if (nRain) { ctx.strokeStyle = 'rgba(35,71,184,.45)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < nRain; i++) { const d = drops[i], x = d.x * W, y = d.y * H; ctx.moveTo(x, y); ctx.lineTo(x - LW.wind * .15, y + 14 * d.s); } ctx.stroke(); }
  if (LW.fog > .01) { ctx.fillStyle = `rgba(251,249,244,${.45 * LW.fog})`; ctx.fillRect(0, 0, W, H); }
  if (night > 0) { ctx.fillStyle = `rgba(16,20,52,${.18 * night})`; ctx.fillRect(0, 0, W, H); }
  if (balc > .01) balcony(balc);
  if (!VIEW) { const a = Math.round(clamp(.1 + (cam.z / home.z - 1) * .25, 0, .35) * 100) / 100; if (a !== vigA) VIG.style.opacity = vigA = a; }
  if (letterbox > .01) { ctx.fillStyle = BASE.ink; const b = letterbox * H * .07; ctx.fillRect(0, 0, W, b); ctx.fillRect(0, H - b, W, b); }
  for (const s of sparks) { ctx.globalAlpha = 1 - (T - s.t0) / 1.2; ctx.fillStyle = BASE.gold; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); }
  ctx.globalAlpha = 1;
  if (clockAmt > .05) {
    const p = w2s(0, -R - 175 * insDir), hc = hourIn(HOME), hh = Math.floor(hc), mm = Math.floor(hc % 1 * 60);
    ctx.globalAlpha = clockAmt; ctx.fillStyle = P.ink; ctx.font = '700 28px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, p[0], p[1]); ctx.globalAlpha = 1;
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * .8})`; ctx.fillRect(0, 0, W, H); }
}

function drawPython(alpha) {   // Gros-Câlin, grown to hug the whole planet just above the roofs; his head comes round slowly
  ctx.save(); ctx.globalAlpha = alpha;
  const head = T * .025 + 1, N = 320, span = TAU - .6;
  const at = i => { const a = head - i / N * span, r = R + 330 + 22 * Math.sin(a * 11 + T * 1.2); return [r * Math.sin(a), -r * Math.cos(a), a]; };
  const lag = rotSpeed * .14, seen = Array.from({ length: N + 2 }, (_, i) => visible(head - (i - 1) / N * span - lag, 330) || visible(head - (i + 1) / N * span - lag, 330));   // (what is out of the view is not inked)
  const body = (i0, i1, w, col) => { let on = false; ctx.beginPath(); for (let i = i0; i <= i1; i++) { if (!seen[i]) { on = false; continue; } const p = at(i); !on ? (on = true, ctx.moveTo(p[0], p[1])) : ctx.lineTo(p[0], p[1]); } ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.stroke(); };
  body(0, N - 40, 30, P.ink); body(0, N - 40, 23, P.ochre);
  for (let k = 0; k < 8; k++) { const i0 = N - 40 + k * 5; if (!seen[i0] && !seen[i0 + 5]) continue; body(i0, i0 + 5, 28 - k * 3.2, P.ink); body(i0, i0 + 5, Math.max(1, 21 - k * 3), P.ochre); }
  ctx.beginPath(); for (let i = 6; i < N - 30; i += 7) { const p = at(i); ctx.moveTo(p[0] + 5, p[1]); ctx.arc(p[0], p[1], 5 + ih(i, 1, 1) * 3, 0, TAU); }
  ctx.fillStyle = P.pants; ctx.fill();
  const [hx, hy, ha] = at(0);
  ctx.translate(hx, hy); ctx.rotate(ha);
  shape(ell(16, 0, 24, 15, 14), P.ochre);
  ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(26, -6, 3, 0, TAU); ctx.fill();
  if (Math.sin(T * 5) > .5) { line([[40, 0], [52, 0]], 1.6, P.red); line([[52, 0], [57, -4]], 1.4, P.red); line([[52, 0], [57, 4]], 1.4, P.red); }
  ctx.restore();
}
function balcony(k) {   // Boccioni's woman on her balcony, from behind, the street below her
  ctx.save(); ctx.globalAlpha = k;
  const sc = H / 800; ctx.translate(W * .18, H + (1 - k) * 200); ctx.scale(sc, sc); S_ = sc;
  shape([[-80, 10], [-58, -250], [-30, -268], [30, -268], [58, -250], [86, 10]], P.red, { lw: 3 });
  shape([[-58, -250], [-74, -200], [-60, -150], [-44, -152], [-54, -204], [-40, -240]], P.skin, { lw: 2.4 });
  shape([[58, -250], [76, -200], [64, -150], [48, -152], [56, -204], [40, -240]], P.skin, { lw: 2.4 });
  shape(ell(0, -305, 38, 44, 18), P.ink, { lw: 2 }); shape(ell(4, -350, 18, 15, 12), P.ink, { lw: 2 });
  const span = W / sc;
  ctx.fillStyle = P.ink; ctx.fillRect(-W * .18 / sc - 10, -152, span + 20, 9);
  ctx.beginPath(); for (let x = -W * .18 / sc; x < span; x += 26) { ctx.moveTo(x, -143); ctx.lineTo(x, 20); } ctx.lineWidth = 4; ctx.strokeStyle = P.ink; ctx.stroke();
  ctx.restore();
}
// ---- input ----------------------------------------------------------------------------------------------

function placeAt(x, y) {
  let best = null, bd = 1e9;
  for (const id in PLACES) {
    const [sx, sy] = gw2s(PLACES[id], 70), d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = id; }
  }
  return bd < Math.max(50, 110 * cam.z) ? best : null;
}
function click(x, y) {
  for (const h of hot) if (Math.hypot(h.x - x, h.y - y) < h.r) {
    if (h.id === 'star') {
      for (let i = 0; i < 14; i++) sparks.push({ x: h.x, y: h.y, vx: Math.cos(i) * 120 * (.5 + ih(i, 2, 3)), vy: Math.sin(i * 2.3) * 120 - 60, t0: T });
      shooting.splice(shooting.indexOf(h.s), 1); pulse = 1.5; return;
    }
    if (h.id === 'eleph') sayAt('PRRRT', herdA, 120);
    return go(h.id);
  }
  const id = placeAt(x, y);
  if (id) return go(id);
  if (sunAt) {
    const [sx, sy] = w2s(sunAt[0], sunAt[1], .3);
    if (Math.hypot(sx - x, sy - y) < 70 * lz(.3) / home.z) { hOverride = HOME.SR + .1; return go('home', true); }
  }
  if (mode === 'arrived') leave();
}
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  dragging = { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), v: 0 };
});
cv.addEventListener('pointermove', e => {
  mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1;
  if (!dragging) return;
  const dx = e.clientX - dragging.x, t = performance.now();
  if (Math.abs(e.clientX - dragging.x0) > 6) { if (mode !== 'idle') leave(); clockOn = false; }
  if (mode === 'idle') {
    const dr = dx / (R * cam.z) * insDir; rot += dr;
    dragging.v = lerp(dragging.v, dr / Math.max(.008, (t - dragging.t) / 1000), .5);
  }
  dragging.x = e.clientX; dragging.t = t;
});
cv.addEventListener('pointerup', e => {
  const d = dragging; dragging = null;
  if (!d) return;
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) { rotV = clamp(d.v, -1.5, 1.5) + .018; return; }
  click(e.clientX, e.clientY);
});
cv.addEventListener('wheel', e => {   // past the widest view, keep going: through the crust, inside
  e.preventDefault();
  if (mode !== 'idle') leave();
  clockOn = false;
  if (insT === 1) { if (e.deltaY < 0) { wheelOut -= -e.deltaY; if (wheelOut < -300) { insT = 0; wheelOut = 0; userZ = .4; } } return; }
  userZ = clamp(userZ * Math.exp(-e.deltaY * .0012), .35, 1.8);
  if (userZ <= .35 && e.deltaY > 0) { wheelOut += e.deltaY; if (wheelOut > 500) { insT = 1; wheelOut = 0; } } else wheelOut = 0;
}, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const i = order.indexOf(here), k = e.key.toLowerCase();
  if (/^[1-9]$/.test(e.key) && order[+e.key - 1]) go(order[+e.key - 1]);
  else if (e.key === 'ArrowRight') go(order[(i + 1 + order.length) % order.length] ?? order[0]);
  else if (e.key === 'ArrowLeft') go(order[(Math.max(i, 0) - 1 + order.length) % order.length]);
  else if (e.key === 'Escape') { leave(); clockOn = false; insT = 0; }
  else if (k === 'f') fuT = fuT ? 0 : 1;
  else if (k === 'i') { leave(); insT = insT ? 0 : 1; }
  else if (k === 'c') { leave(); clockOn = !clockOn; insT = 0; }
  else if (k === 'p') postcard();
  else if (k === 's') simOn = !simOn;
  else return;
  e.preventDefault();
});
links.forEach(a => a.addEventListener('click', e => {
  if (here === a.dataset.place && mode === 'arrived') {   // a second click follows the link (the métro's, down the steps)
    if (here === 'metro') { e.preventDefault(); dive(a.href); }
    return;
  }
  e.preventDefault(); go(a.dataset.place);
}));
document.querySelector('.postcard')?.addEventListener('click', postcard);
card.querySelector('.go').addEventListener('click', e => { if (here === 'metro') { e.preventDefault(); dive(e.currentTarget.href); } });
addEventListener('pageshow', e => { if (e.persisted && mode === 'dive') { mode = 'idle'; here = null; } });   // back from the métro page
document.querySelector('.sim')?.addEventListener('click', () => { simOn = !simOn; });
addEventListener('resize', resize);

resize();
cam.z = outZ(); cam.y = 0;   // the opening shot: the whole planet, then the dive
seedSky(); loadWeather();
if (q.has('go')) setTimeout(() => go(q.get('go')), 600);
if (q.has('dive')) setTimeout(() => dive('#'), 4000);
else if (isDawn(hourIn(HOME))) setTimeout(() => go('home', true), 2200);
const FF = +q.get('ff') || 0;
let last = performance.now();
(function frame(t) {
  const dt = clamp((t - last) / 1000, 0, .05); last = t;
  if (!document.hidden) {
    for (let i = 0; i < FF; i++) update(.05);
    const tu = performance.now(), [sk, hour] = update(dt);
    pace(dt); zoomStill = Math.abs(cam.z - lastZ) < cam.z * 4e-4 ? zoomStill + 1 : 0; lastZ = cam.z;
    if (PROF) PROF.set('update', (PROF.get('update') || 0) + performance.now() - tu);
    draw(sk, hour);
    if (PROF) { pt('overlays'); if (++pN === 60) { let tot = 0; for (const [k, v] of PROF) if (k[0] !== '#') tot += v; document.title = `PERF ${(tot / pN).toFixed(1)}ms: ` + [...PROF].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / pN).toFixed(1)}`).join(' · '); PROF.clear(); pN = 0; } }
    if (simK > .01) twin();
    document.body.classList.toggle('sim', simK > .5);
    document.body.classList.toggle('dark', night > .5 || ins > .5);
  }
  requestAnimationFrame(frame);
})(last);
