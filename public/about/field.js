/* The banner: two dyes carried by a slow two-dimensional incompressible flow (a stream function of a few
   drifting modes), spreading a little, fed back towards their sources. Semi-Lagrangian, on a coarse
   periodic grid that the browser smooths, at the screen's rate. Still for who asked for less motion. */
(function () {
  const cv = document.querySelector('.banner canvas'); if (!cv) return;
  const NX = 144; const NY = 36; cv.width = NX; cv.height = NY; const ctx = cv.getContext('2d'); const img = ctx.createImageData(NX, NY);
  const FEED = 0.012; const TAU = 2 * Math.PI;
  const BG = [44, 58, 85]; const DYE = [[86, 132, 168], [24, 34, 56]]; // (slate; a lighter and a darker one)
  const modes = [[1, 1, 5, 0.011], [2, 1, 3.2, -0.017], [3, 2, 1.8, 0.023], [1, 2, 2.4, -0.013]].map((m) => [...m, Math.random() * TAU]);
  const src = DYE.map((_, d) => Float32Array.from({ length: NX * NY }, (_, k) => { const x = (k % NX) / NX; const y = Math.floor(k / NX) / NY; return Math.max(0, Math.sin(TAU * (x * (d + 1) + 0.18 * Math.sin(TAU * y) + 0.3 * d))) ** 2; }));
  let c = src.map((s) => s.slice()); let t = 0;
  function step(dt) {
    t += dt; const next = c.map(() => new Float32Array(NX * NY));
    for (let j = 0; j < NY; j += 1) for (let i = 0; i < NX; i += 1) {
      let u = 0; let v = 0; // (u = d_y S, v = -d_x S)
      for (const [kx, ky, a, w, f] of modes) { const p = TAU * ((kx * i) / NX + (ky * j) / NY) + w * t + f; const q = a * Math.cos(p); u += (q * ky) / 8; v -= (q * kx) / 24; }
      const x = i - u * dt + 8 * NX; const y = j - v * dt + 8 * NY; const i0 = Math.floor(x); const j0 = Math.floor(y); const fx = x - i0; const fy = y - j0;
      const a0 = i0 % NX; const a1 = (i0 + 1) % NX; const b0 = (j0 % NY) * NX; const b1 = ((j0 + 1) % NY) * NX; const k = j * NX + i;
      for (let d = 0; d < 2; d += 1) { const q = c[d]; const s = (q[b0 + a0] * (1 - fx) + q[b0 + a1] * fx) * (1 - fy) + (q[b1 + a0] * (1 - fx) + q[b1 + a1] * fx) * fy; next[d][k] = s + FEED * dt * (src[d][k] - s); }
    }
    c = next;
  }
  function draw() {
    for (let k = 0; k < NX * NY; k += 1) { const a = Math.min(1, c[0][k]) * 0.75; const b = Math.min(1, c[1][k]) * 0.7; for (let i = 0; i < 3; i += 1) img.data[4 * k + i] = (BG[i] * (1 - a) + DYE[0][i] * a) * (1 - b) + DYE[1][i] * b; img.data[4 * k + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  for (let i = 0; i < 90; i += 1) step(0.5); draw();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let last = 0; (function frame(now) { requestAnimationFrame(frame); const dt = Math.min(1, 0.006 * (now - last)); last = now; if (scrollY < 300) { step(dt); draw(); } }(0));
}());
