// p+40Ca elastic scattering at theta = (V0, Ws, Wv): the full-order DBMM solve and the RBM emulator,
// both from the operators tools/assets/emulator_export.py writes (emulator.json). No DOM: the page
// (app.js) and tools/build/emulator_check.js (deno) share it.
// Complex arrays are interleaved (re, im) Float64Array (real ones: T, fj1, sq, uso, kdiag, F, vsc);
// matrices row-major.

function f64(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Float64Array(u8.buffer);
}

// Solve A x = b in place (n x n complex, one right-hand side): Gaussian elimination, partial pivoting.
function csolve(A, b, n) {
  for (let k = 0; k < n; k++) {
    let p = k, best = -1;
    for (let i = k; i < n; i++) {
      const re = A[2 * (i * n + k)], im = A[2 * (i * n + k) + 1], m = re * re + im * im;
      if (m > best) { best = m; p = i; }
    }
    if (p !== k) {
      for (let j = 2 * k; j < 2 * n; j++) {
        const t = A[2 * k * n + j]; A[2 * k * n + j] = A[2 * p * n + j]; A[2 * p * n + j] = t;
      }
      for (let q = 0; q < 2; q++) { const t = b[2 * k + q]; b[2 * k + q] = b[2 * p + q]; b[2 * p + q] = t; }
    }
    const pr = A[2 * (k * n + k)], pi = A[2 * (k * n + k) + 1], d = pr * pr + pi * pi;
    const ir = pr / d, ii = -pi / d;                                      // 1 / pivot
    for (let i = k + 1; i < n; i++) {
      const ar = A[2 * (i * n + k)], ai = A[2 * (i * n + k) + 1];
      if (ar === 0 && ai === 0) continue;
      const fr = ar * ir - ai * ii, fi = ar * ii + ai * ir;               // factor
      for (let j = k + 1; j < n; j++) {
        const br = A[2 * (k * n + j)], bi = A[2 * (k * n + j) + 1];
        A[2 * (i * n + j)] -= fr * br - fi * bi;
        A[2 * (i * n + j) + 1] -= fr * bi + fi * br;
      }
      b[2 * i] -= fr * b[2 * k] - fi * b[2 * k + 1];
      b[2 * i + 1] -= fr * b[2 * k + 1] + fi * b[2 * k];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let sr = b[2 * i], si = b[2 * i + 1];
    for (let j = i + 1; j < n; j++) {
      const ar = A[2 * (i * n + j)], ai = A[2 * (i * n + j) + 1];
      sr -= ar * b[2 * j] - ai * b[2 * j + 1];
      si -= ar * b[2 * j + 1] + ai * b[2 * j];
    }
    const pr = A[2 * (i * n + i)], pi = A[2 * (i * n + i) + 1], d = pr * pr + pi * pi;
    b[2 * i] = (sr * pr + si * pi) / d;
    b[2 * i + 1] = (si * pr - sr * pi) / d;
  }
  return b;
}

// S = 1 + c (v . x), v and x complex of length n: returns [re, im].
function smat(c, v, x, n) {
  let sr = 0, si = 0;
  for (let i = 0; i < n; i++) {
    sr += v[2 * i] * x[2 * i] - v[2 * i + 1] * x[2 * i + 1];
    si += v[2 * i] * x[2 * i + 1] + v[2 * i + 1] * x[2 * i];
  }
  return [1 + c[0] * sr - c[1] * si, c[0] * si + c[1] * sr];
}

export function load(data) {
  const N = data.N, n1 = N - 1;
  const T = f64(data.T), fj1 = f64(data.fj1), sq = f64(data.sq), u = f64(data.u), uso = f64(data.uso);
  const waves = data.waves.map((w) => ({
    l: w.l, j: w.j, nb: w.nb, c: w.c, sigma: w.sigma, ls: w.ls,
    Kr: f64(w.Kr), P: w.P.map(f64), Pso: f64(w.Pso), s: w.s.map(f64), s0: f64(w.s0), g: f64(w.g),
    kdiag: f64(w.kdiag), brow: f64(w.brow), F: f64(w.F), vsc: f64(w.vsc),
  }));
  const fj1c = new Float64Array(2 * N);
  for (let i = 0; i < N; i++) fj1c[2 * i] = fj1[i];
  const M = new Float64Array(2 * N * N), b = new Float64Array(2 * N);
  const nbMax = Math.max(...waves.map((w) => w.nb));
  const A = new Float64Array(2 * nbMax * nbMax), a = new Float64Array(2 * nbMax);

  // Full order: (K + V(theta)) C = b(theta) on the N-point Lagrange mesh, one partial wave at a time.
  function solver(theta) {
    const out = [];
    for (const w of waves) {
      M.fill(0); b.fill(0);
      for (let i = 0; i < n1; i++) {
        for (let jj = 0; jj < N; jj++) M[2 * (i * N + jj)] = T[i * N + jj];
        let vr = w.ls * uso[i], vi = 0;                                  // V(r_i), complex
        for (let k = 0; k < 3; k++) { vr += theta[k] * u[2 * (k * N + i)]; vi += theta[k] * u[2 * (k * N + i) + 1]; }
        M[2 * (i * N + i)] += w.kdiag[i] + vr;
        M[2 * (i * N + i) + 1] += vi;
        const s = -w.F[i] * sq[i];                                      // b_i = -(V + Vsc) F sqrt(R lam)
        b[2 * i] = (vr + w.vsc[i]) * s;
        b[2 * i + 1] = vi * s;
      }
      for (let jj = 0; jj < 2 * N; jj++) M[2 * n1 * N + jj] = w.brow[jj];
      out.push(smat(w.c, fj1c, csolve(M, b, N), N));
    }
    return out;
  }

  // Emulator: (K_r + sum_k theta_k P_k + P_so) alpha = s_0 + sum_k theta_k s_k, nb = 2..7 per wave.
  function emulator(theta) {
    const out = [];
    for (const w of waves) {
      const n = w.nb, nn = 2 * n * n;
      for (let i = 0; i < nn; i++) A[i] = w.Kr[i] + w.Pso[i] + theta[0] * w.P[0][i] + theta[1] * w.P[1][i] + theta[2] * w.P[2][i];
      for (let i = 0; i < 2 * n; i++) a[i] = w.s0[i] + theta[0] * w.s[0][i] + theta[1] * w.s[1][i] + theta[2] * w.s[2][i];
      out.push(smat(w.c, w.g, csolve(A, a, n), n));
    }
    return out;
  }

  // dsigma/dOmega over Rutherford: f = f_C + sum_l e^{2i sigma_l}((l+1)(S+ - 1) + l(S- - 1)) P_l / 2ik,
  // g = sum_l e^{2i sigma_l}(S- - S+) P_l^1 / 2ik (the DBMM S is relative to Coulomb).
  const k = data.k, eta = data.eta, L = data.lmax;
  const ang = data.angles.map((d) => d * Math.PI / 180), nA = ang.length;
  const P = [], P1 = [], fc = [], ruth = new Float64Array(nA);
  for (let t = 0; t < nA; t++) {
    const x = Math.cos(ang[t]), sn = Math.sin(ang[t]), p = [1, x], p1 = [0, -sn];
    for (let l = 1; l < L; l++) {
      p.push(((2 * l + 1) * x * p[l] - l * p[l - 1]) / (l + 1));
      p1.push(((2 * l + 1) * x * p1[l] - (l + 1) * p1[l - 1]) / l);
    }
    P.push(p); P1.push(p1);
    const s2 = Math.sin(ang[t] / 2) ** 2, ph = -eta * Math.log(s2) + 2 * data.sigma0, m = -eta / (2 * k) / s2;
    fc.push([m * Math.cos(ph), m * Math.sin(ph)]);
    ruth[t] = m * m;
  }
  const pairs = [];                                     // per l: [index of j = l+1/2, of j = l-1/2]
  waves.forEach((w, i) => { (pairs[w.l] ||= [-1, -1])[w.j > w.l ? 0 : 1] = i; });

  function ratio(S) {
    const out = new Float64Array(nA);
    const terms = pairs.map(([ip, im], l) => {
      const sp = S[ip], sm = im < 0 ? sp : S[im], e = waves[ip].sigma * 2;
      const cr = Math.cos(e) / (2 * k), ci = Math.sin(e) / (2 * k);   // e^{2i sigma}/(2k); /i below
      const fr = (l + 1) * (sp[0] - 1) + l * (sm[0] - 1), fi = (l + 1) * sp[1] + l * sm[1];
      const gr = sm[0] - sp[0], gi = sm[1] - sp[1];
      // z (cr + i ci) / i
      const mul = (zr, zi) => { const r = cr * zr - ci * zi, i = cr * zi + ci * zr; return [i, -r]; };
      return [mul(fr, fi), mul(gr, gi)];
    });
    for (let t = 0; t < nA; t++) {
      let fr = fc[t][0], fi = fc[t][1], gr = 0, gi = 0;
      for (let l = 0; l <= L; l++) {
        const [f, g] = terms[l];
        fr += f[0] * P[t][l]; fi += f[1] * P[t][l];
        gr += g[0] * P1[t][l]; gi += g[1] * P1[t][l];
      }
      out[t] = (fr * fr + fi * fi + gr * gr + gi * gi) / ruth[t];
    }
    return out;
  }

  // sigma_R = (pi/k^2) sum_l [(l+1)(1 - |S+|^2) + l(1 - |S-|^2)], in mb
  function reaction(S) {
    let s = 0;
    pairs.forEach(([ip, im], l) => {
      const a2 = (z) => z[0] * z[0] + z[1] * z[1];
      s += (l + 1) * (1 - a2(S[ip])) + (im < 0 ? 0 : l * (1 - a2(S[im])));
    });
    return 10 * Math.PI / (k * k) * s;
  }

  return { solver, emulator, ratio, reaction, angles: data.angles, waves, N };
}
