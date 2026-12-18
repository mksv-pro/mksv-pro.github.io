// The emulator page: three sliders -> solver and emulator, the cross section and their difference
// drawn as SVG, both timed here. Physics and numerics in model.js.
const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const src = document.querySelector("main").dataset;   // (versioned URLs: the service worker serves cache first)
const [{ load }, data] = await Promise.all([import(src.model), fetch(src.data).then((r) => r.json())]);
const m = load(data);
const { names, center, bounds } = data.theta;
const nbs = m.waves.map((w) => w.nb);
$("n-train").textContent = data.n_train;
$("nb").textContent = `${Math.min(...nbs)}–${Math.max(...nbs)}`;
$("n-waves").textContent = m.waves.length;

// ---- plots: x = angle (deg), y = log10 -------------------------------------------------------
// (the viewBox is the drawn width in px, so the 11 px labels stay 11 px on a phone: redrawn on resize)
const PAD = { l: 52, r: 12, t: 10, b: 34 };
function axes(svg, H, ylo, yhi, label, ticks) {
  const W = Math.max(300, svg.parentElement.clientWidth);
  H = Math.round(H * Math.min(1, 0.4 + 0.6 * W / 640));
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const X = (a) => PAD.l + (a / 180) * (W - PAD.l - PAD.r);
  const Y = (v) => PAD.t + (yhi - Math.log10(v)) / (yhi - ylo) * (H - PAD.t - PAD.b);
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    svg.appendChild(e);
    return e;
  };
  for (let a = 0; a <= 180; a += W < 450 ? 60 : 30) {
    el("line", { x1: X(a), x2: X(a), y1: PAD.t, y2: H - PAD.b, class: "grid" });
    el("text", { x: X(a), y: H - PAD.b + 16, class: "tick", "text-anchor": "middle" }, `${a}°`);
  }
  for (const p of ticks) {
    el("line", { x1: PAD.l, x2: W - PAD.r, y1: Y(10 ** p), y2: Y(10 ** p), class: "grid" });
    el("text", { x: PAD.l - 6, y: Y(10 ** p) + 4, class: "tick", "text-anchor": "end" }, p === 0 ? "1" : `10${sup(p)}`);
  }
  el("text", { x: W - PAD.r, y: H - 4, class: "label", "text-anchor": "end" }, "θ (c.m.)");
  el("text", { x: 12, y: PAD.t + 4, class: "label", transform: `rotate(-90 12 ${PAD.t + 4})`, "text-anchor": "end" }).innerHTML = label;
  const path = (cls) => el("path", { class: cls });
  const d = (ys) => {
    let s = "";
    ys.forEach((v, i) => {
      const y = Math.min(Math.max(Y(Math.max(v, 1e-30)), PAD.t), H - PAD.b);
      s += `${i ? "L" : "M"}${X(m.angles[i]).toFixed(1)},${y.toFixed(1)}`;
    });
    return s;
  };
  return { path, d };
}
const sup = (p) => String(p).replace(/-/g, "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]);

let top, low, ref, sol, emu, err;
const refRatio = m.ratio(m.solver(center));
function build() {
  top = axes($("xs"), 330, -3, 2, 'σ / σ<tspan baseline-shift="sub" font-size="8">Ruth</tspan>', [-3, -2, -1, 0, 1, 2]);
  ref = top.path("ref"); sol = top.path("sol"); emu = top.path("emu");
  low = axes($("err"), 150, -9, -1, "relative error", [-9, -7, -5, -3, -1]);
  err = low.path("errl");
  ref.setAttribute("d", top.d(refRatio));
}
build();
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; build(); schedule(); } });

// ---- sliders --------------------------------------------------------------------------------
const theta = center.slice();
const LABEL = { V0: "V<sub>0</sub>, real volume", Ws: "W<sub>s</sub>, imaginary surface", Wv: "W<sub>v</sub>, imaginary volume" };
names.forEach((n, i) => {
  const [lo, hi] = bounds[i];
  $("sliders").insertAdjacentHTML("beforeend",
    `<label><span>${LABEL[n]}</span><output id="o${i}"></output>
     <input type="range" id="s${i}" min="${lo}" max="${hi}" step="any" value="${center[i]}"></label>`);
  $(`s${i}`).addEventListener("input", (e) => { theta[i] = +e.target.value; schedule(); });
});
$("reset").addEventListener("click", () => {
  names.forEach((_, i) => { theta[i] = center[i]; $(`s${i}`).value = center[i]; });
  schedule();
});

// ---- compute, time, draw ------------------------------------------------------------------
const fmt = (ms) => ms >= 1 ? `${ms.toFixed(1)} ms` : `${(ms * 1000).toFixed(0)} µs`;
let tSol = null, tEmu = null, pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; update(); });
}
function update() {
  names.forEach((_, i) => { $(`o${i}`).textContent = `${theta[i].toFixed(2)} MeV`; });
  let t0 = performance.now();
  const Ss = m.solver(theta);
  const ts = performance.now() - t0;
  t0 = performance.now();
  let n = 0, Se;
  do { Se = m.emulator(theta); n++; } while (performance.now() - t0 < 3);  // (timer resolution)
  const te = (performance.now() - t0) / n;
  // smoothed: one solve is a noisy measurement
  tSol = tSol == null ? ts : 0.8 * tSol + 0.2 * ts;
  tEmu = tEmu == null ? te : 0.8 * tEmu + 0.2 * te;

  const rs = m.ratio(Ss), re = m.ratio(Se), rel = re.map((v, i) => Math.abs(v / rs[i] - 1));
  sol.setAttribute("d", top.d(rs));
  emu.setAttribute("d", top.d(re));
  err.setAttribute("d", low.d(rel));
  $("t-sol").textContent = fmt(tSol);
  $("t-emu").textContent = fmt(tEmu);
  $("speedup").textContent = `${Math.round(tSol / tEmu)}×`;
  $("maxerr").textContent = Math.max(...rel).toExponential(1).replace("e", " × 10^").replace(/\^(.*)$/, (_, p) => sup(+p));
  $("sr-sol").textContent = `${m.reaction(Ss).toFixed(1)} mb`;
  $("sr-emu").textContent = `${m.reaction(Se).toFixed(1)} mb`;
}
document.body.classList.add("ready");
update();
