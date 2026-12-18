// The works' pictures, live: each printed picture (shinbun/img/, tools/assets/make_shinbun.py) replaced
// by the computation it shows, run on a canvas of the same size while it is on screen. Reduced motion
// or no canvas: the printed pictures stay.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var PAPER = '#e8e2d6', RED = '#e3241b', BLACK = '#0b0b0b';

  // ---- two disk galaxies passing (Toomre & Toomre 1972): the centres under each other's softened
  // gravity (G = M = 1 each), test stars under both, kick-drift-kick; a parabolic orbit with pericentre
  // Q, from separation 8 to T_END after pericentre, then again. Frame: the centre of mass, fixed.
  function galaxies() {
    var N = 1400, SOFT = 0.1, DT = 0.006, Q = 2.4, SEP0 = 8, T_END = 7, HALF = 5.2;
    var c, cv, s, owner, t, tp;
    function start() {
      var f0 = -Math.acos(2 * Q / SEP0 - 1), r0 = 2 * Q / (1 + Math.cos(f0));
      var vm = Math.sqrt(4 / r0), vx = -Math.sin(f0), vy = 1 + Math.cos(f0), vn = Math.hypot(vx, vy);
      var rx = r0 * Math.cos(f0), ry = r0 * Math.sin(f0);
      c = [-rx / 2, -ry / 2, rx / 2, ry / 2];
      cv = [-vm * vx / vn / 2, -vm * vy / vn / 2, vm * vx / vn / 2, vm * vy / vn / 2];
      s = new Float64Array(8 * N); owner = new Uint8Array(2 * N);
      for (var i = 0; i < 2 * N; i++) {
        var g = i < N ? 0 : 1, r = Math.sqrt(0.0225 + Math.random() * (1.69 - 0.0225)), th = 2 * Math.PI * Math.random();
        var vc = r / Math.pow(r * r + SOFT * SOFT, 0.75);   // circular: v^2 = r |a|, softened point mass
        s[4 * i] = c[2 * g] + r * Math.cos(th); s[4 * i + 1] = c[2 * g + 1] + r * Math.sin(th);
        s[4 * i + 2] = cv[2 * g] - vc * Math.sin(th); s[4 * i + 3] = cv[2 * g + 1] + vc * Math.cos(th);
        owner[i] = g;
      }
      t = 0; tp = null;
    }
    function kick(h) {
      var dx = c[2] - c[0], dy = c[3] - c[1], k = h / Math.pow(dx * dx + dy * dy + SOFT * SOFT, 1.5);
      cv[0] += dx * k; cv[1] += dy * k; cv[2] -= dx * k; cv[3] -= dy * k;
      for (var i = 0; i < 2 * N; i++) {
        var o = 4 * i;
        for (var g = 0; g < 2; g++) {
          var ex = c[2 * g] - s[o], ey = c[2 * g + 1] - s[o + 1], q = h / Math.pow(ex * ex + ey * ey + SOFT * SOFT, 1.5);
          s[o + 2] += ex * q; s[o + 3] += ey * q;
        }
      }
    }
    function step() {
      kick(DT / 2);
      for (var g = 0; g < 4; g++) c[g] += cv[g] * DT;
      for (var i = 0; i < 2 * N; i++) { s[4 * i] += s[4 * i + 2] * DT; s[4 * i + 1] += s[4 * i + 3] * DT; }
      kick(DT / 2);
      t += DT;
      if (tp === null && Math.hypot(c[2] - c[0], c[3] - c[1]) < Q * 1.02) tp = t;
    }
    start();
    return {
      aspect: 1.5,
      frame: function (g, w, h) {
        for (var k = 0; k < 3; k++) step();
        if (tp !== null && t > tp + T_END) start();
        var u = Math.min(w / (2 * HALF), h / (2 * HALF / 1.5)), a = Math.PI / 2 + 0.1;   // (the pericentre's axis upright: in and out run across)
        var ca = Math.cos(a), sa = Math.sin(a);
        g.fillStyle = BLACK; g.fillRect(0, 0, w, h);
        var dot = Math.max(1, w / 300);
        for (var col = 0; col < 2; col++) {
          g.fillStyle = col ? RED : PAPER;
          for (var i = 0; i < 2 * N; i++) {
            if (owner[i] !== col) continue;
            var x = s[4 * i], y = s[4 * i + 1];
            g.fillRect(w / 2 + (ca * x - sa * y) * u - dot / 2, h / 2 - (sa * x + ca * y) * u - dot / 2, dot, dot);
          }
        }
        g.fillStyle = PAPER;
        for (var m = 0; m < 2; m++) {
          g.beginPath(); g.arc(w / 2 + (ca * c[2 * m] - sa * c[2 * m + 1]) * u, h / 2 - (sa * c[2 * m] + ca * c[2 * m + 1]) * u, 2.5 * dot, 0, 7); g.fill();
        }
      },
    };
  }

  // ---- diffusion-limited aggregation on a square lattice: walkers launched on a circle just outside the
  // cluster, jumping the free distance while far (walk-on-circles), stuck on touching it. Grown until it
  // fills its box, held, then grown again; each particle red when it sticks, cooling to paper.
  function dla() {
    var L = 241, C = 120, AGE = 400, HOLD = 2.5;
    var grid, order, n, rmax, held;
    function start() { grid = new Uint8Array(L * L); grid[C * L + C] = 1; order = [C * L + C]; n = 1; rmax = 1; held = 0; }
    function add() {
      var th = 2 * Math.PI * Math.random(), x = C + (rmax + 4) * Math.cos(th), y = C + (rmax + 4) * Math.sin(th);
      for (;;) {
        var r = Math.hypot(x - C, y - C);
        if (r > 2 * rmax + 40) { th = 2 * Math.PI * Math.random(); x = C + (rmax + 4) * Math.cos(th); y = C + (rmax + 4) * Math.sin(th); continue; }
        if (r > rmax + 3) { th = 2 * Math.PI * Math.random(); x += (r - rmax - 2) * Math.cos(th); y += (r - rmax - 2) * Math.sin(th); continue; }
        var i = Math.round(x), j = Math.round(y), p = i * L + j;
        if (grid[p - L] || grid[p + L] || grid[p - 1] || grid[p + 1]) {
          grid[p] = 1; order.push(p); n++; rmax = Math.max(rmax, Math.hypot(i - C, j - C));
          return;
        }
        var d = Math.random() * 4 | 0;
        x = i + (d === 0 ? 1 : d === 1 ? -1 : 0); y = j + (d === 2 ? 1 : d === 3 ? -1 : 0);
      }
    }
    start();
    var img = null, px = null, last = 0, tmp = null;
    return {
      aspect: 1,
      frame: function (g, w, h, now) {
        if (rmax > C - 6) { if (!held) held = now; if (now - held > HOLD * 1000) start(); }
        else { for (var m = 0; m < 30 && rmax <= C - 6; m++) add(); }   // (~30 a frame: grown in a few seconds)
        if (!img) { img = g.createImageData(L, L); px = img.data; tmp = document.createElement('canvas'); tmp.width = tmp.height = L; }
        if (n < last || last === 0) {                         // a new cluster: a clean sheet
          for (var q = 0; q < px.length; q += 4) { px[q] = px[q + 1] = px[q + 2] = 11; px[q + 3] = 255; }
          last = 0;
        }
        // the newest AGE particles fade from red to paper; the older ones are already paper
        for (var k = Math.max(0, Math.min(last, n - AGE)); k < n; k++) {
          var f = Math.min(1, (n - 1 - k) / AGE), o = 4 * order[k];
          px[o] = 227 + 5 * f; px[o + 1] = 36 + 190 * f; px[o + 2] = 27 + 187 * f;
        }
        last = n;
        tmp.getContext('2d').putImageData(img, 0, 0);
        g.fillStyle = BLACK; g.fillRect(0, 0, w, h);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, 0, 0, Math.min(w, h), Math.min(w, h));
      },
    };
  }

  // ---- a halo nucleus, 11Be (a 10Be core and one neutron in a diffuse cloud), on 208Pb: the projectile
  // on its Coulomb hyperbola (repulsive, eccentricity E; the time along it by Kepler's equation for the
  // repulsive case, t = e sinh xi + xi), the halo neutron let go at closest approach (Coulomb breakup):
  // being neutral it goes on in a straight line while the core bends away. Units: nucleon spacing 1.
  function nucleus() {
    var E = 3, A = 2, SPAN = 2.9, PERIOD = 6;            // A: semi-major axis; xi in [-SPAN, SPAN] (off the frame)
    var B = A * Math.sqrt(E * E - 1), CF = A * E, W_HALO = 0.35;
    function packed(n) {
      var R = 0.62 * Math.pow(n, 1 / 3), pts = [];
      while (pts.length < n) {
        var p = [(Math.random() * 2 - 1) * R, (Math.random() * 2 - 1) * R, (Math.random() * 2 - 1) * R];
        if (p[0] * p[0] + p[1] * p[1] + p[2] * p[2] <= R * R && pts.every(function (q) {
          return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 >= 1;
        })) pts.push(p);
        R *= 1.0004;
      }
      return pts;
    }
    function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function nucleons(n, z) {
      var k = shuffle(Array.from({ length: n }, function (_, i) { return i < z; }));
      return packed(n).map(function (p, i) { return [p[0], p[1], p[2], k[i]]; }).sort(function (a, b) { return a[2] - b[2]; });
    }
    function ball(g, x, y, r, red) {
      var gr = g.createRadialGradient(x - 0.35 * r, y - 0.35 * r, 0.05 * r, x, y, r);
      gr.addColorStop(0, red ? '#f58a80' : '#fff');
      gr.addColorStop(1, red ? '#7a130e' : '#6d6a64');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = BLACK; g.lineWidth = Math.max(0.6, r / 9); g.stroke();
    }
    var lead = nucleons(208, 82), core = nucleons(10, 4);
    // the orbit about the target at the origin: the branch x = A cosh xi + CF, y = B sinh xi, turned so
    // the incoming velocity, along (-A, B), points right; drawn with y down, so it passes above
    var turn = Math.atan2(B, A) - Math.PI, ct = Math.cos(turn), st = Math.sin(turn);
    function at(xi) { var x = A * Math.cosh(xi) + CF, y = B * Math.sinh(xi); return [ct * x - st * y, st * x + ct * y]; }
    function halo(tt) { return [3.4 * Math.cos(W_HALO * tt), 2.6 * Math.sin(1.3 * W_HALO * tt)]; }
    // the neutron let go at xi = 0 (t = 0): its place then, and its velocity, the core's d(at)/dt =
    // at'(0) / (e + 1) plus its own round the core, d(halo)/dt at 0
    var p0 = at(0), h0 = halo(0), v0 = [-st * B / (E + 1), ct * B / (E + 1) + 2.6 * 1.3 * W_HALO];
    var tSpan = E * Math.sinh(SPAN) + SPAN, sprite = null, sw = 0;
    return {
      aspect: 1.5,
      frame: function (g, w, h, now) {
        var u = w / 36, tx = w * 0.58, ty = h * 0.7;        // (px per unit; the target's place)
        var X = function (q) { return tx + q[0] * u; }, Y = function (q) { return ty + q[1] * u; };
        if (!sprite || sw !== w) {                            // the target, drawn once per size
          sprite = document.createElement('canvas'); sprite.width = w; sprite.height = h; sw = w;
          var sg = sprite.getContext('2d');
          lead.forEach(function (p) { ball(sg, tx + p[0] * u, ty - p[1] * u, 0.56 * u, p[3]); });
        }
        var tt = (2 * ((now / 1000 / PERIOD) % 1) - 1) * tSpan;
        var xi = Math.asinh(tt / E);                          // Newton on t = e sinh xi + xi
        for (var it = 0; it < 30; it++) xi -= (E * Math.sinh(xi) + xi - tt) / (E * Math.cosh(xi) + 1);
        var p = at(xi), free = tt > 0, hn = halo(tt);
        var n = free ? [p0[0] + h0[0] + v0[0] * tt, p0[1] + h0[1] + v0[1] * tt] : [p[0] + hn[0], p[1] + hn[1]];
        g.fillStyle = BLACK; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#78746c'; g.lineWidth = Math.max(1, u / 8); g.setLineDash([u / 2, u / 2]);
        g.beginPath();
        for (var k = -SPAN; k <= SPAN; k += 0.05) { var q = at(k); g.lineTo(X(q), Y(q)); }
        g.stroke(); g.setLineDash([]);
        g.drawImage(sprite, 0, 0);
        // the halo's stipple, density exp(-2r/a), fresh every frame: round the core while bound, round
        // the neutron and spreading once let go
        g.fillStyle = '#5f5c56';
        var spread = free ? 1 + 0.15 * tt : 1, cx = free ? X(n) : X(p), cy = free ? Y(n) : Y(p);
        for (var d = 0; d < 500; d++) {
          var rr = -2.2 * spread * Math.log(Math.random()) * u, a = 2 * Math.PI * Math.random();
          g.fillRect(cx + rr * Math.cos(a), cy + rr * Math.sin(a), 1.2, 1.2);
        }
        core.forEach(function (c) { ball(g, X(p) + c[0] * u, Y(p) - c[1] * u, 0.56 * u, c[3]); });
        ball(g, X(n), Y(n), 0.56 * u, false);
      },
    };
  }

  var MAKERS = { galaxies: galaxies, dla: dla, nucleus: nucleus };
  document.querySelectorAll('.work img[data-live]').forEach(function (img) {
    var make = MAKERS[img.dataset.live];
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    if (!make || !g) return;
    var sim = make(), on = false;
    cv.className = 'live'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', img.alt);
    img.after(cv); img.style.display = 'none';                    // (in its place: drawn as soon as it is on screen)
    var W = 0, H = 0, dpr = 1;
    function size() {
      dpr = Math.min(2, devicePixelRatio || 1);
      // the picture's box inside the canvas: contained, at the left, as the printed one
      var bw = cv.clientWidth, bh = cv.clientHeight, w = Math.min(bw, bh * sim.aspect);
      W = Math.round(w * dpr); H = Math.round(w / sim.aspect * dpr);
      cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr);
    }
    new ResizeObserver(size).observe(cv);
    new IntersectionObserver(function (e) { on = e[0].isIntersecting; }).observe(cv);
    (function frame(now) {
      requestAnimationFrame(frame);
      if (!on || document.hidden || !W) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = BLACK; g.fillRect(0, 0, cv.width, cv.height);
      g.translate(0, (cv.height - H) / 2);
      g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
      sim.frame(g, W, H, now);
      g.restore();
    })(0);
  });
})();
