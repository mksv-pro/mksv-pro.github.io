/* 3615 MKSV, the service itself: a 40 x 25 character videotex screen drawn on a 320 x 250 canvas (row 0
   the status line), its pages sent as a modem would at 1200 baud (120 characters a second; a click on the
   screen, or reduced motion, shows the page at once). Text in 8 x 10 cells, mosaics in 2 x 3 blocks a
   cell, eight grey levels (the colours of the norm on a monochrome tube). Run by the Minitel standing in the station (metro/), which brings its keys and calls key(). The record comes from the page's digest (tools/build/build.py). */
export function connect(opts) {
  const D = opts.digest;
  const cv = opts.canvas; const g = cv.getContext('2d');
  const mirror = opts.mirror; const spot = opts.onSpot || (() => {});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLS = 40, ROWS = 25, CW = 8, CH = 10, BAUD = 120; // (characters a second)
  const GREY = ['#050605', '#3a3d3b', '#555956', '#6f7470', '#8b908c', '#a8ada9', '#c8ccc8', '#eef1ec'];
  const FONT = '"Departure Mono", ui-monospace, monospace';
  cv.width = COLS * CW; cv.height = ROWS * CH;
  const input = { on: false, r: -1, c: 13, v: '' }; // (the field the digits go to, on pages that have one)

  // ---- the screen: what is shown, and what is still coming down the line ------------------------
  const blank = () => ({ ch: ' ', fg: 7, bg: 0, dh: false, mos: 0, inv: false });
  let shown = []; let queue = []; let sent = 0; let t0 = 0;
  const cells = () => Array.from({ length: COLS * ROWS }, blank);

  /** A page: an array of cell writes, in the order they are sent. */
  function Page() { this.w = []; }
  Page.prototype.text = function (r, c, s, o) {
    o = o || {};
    [...s].forEach((ch, i) => { if (c + i < COLS) this.w.push({ r, c: c + i, ch, fg: o.fg ?? 7, bg: o.bg ?? 0, dh: !!o.dh, inv: !!o.inv }); });
    return this;
  };
  Page.prototype.mosaic = function (r, c, bits, fg, bg) { this.w.push({ r, c, ch: ' ', mos: bits, fg, bg: bg ?? 0 }); return this; };
  Page.prototype.fill = function (r, c0, c1, bg) { for (let c = c0; c <= c1; c++) this.w.push({ r, c, ch: ' ', bg }); return this; };
  /** Text wrapped to width w from (r, c): the rows used. */
  Page.prototype.wrap = function (r, c, s, w, o) {
    const lines = wrapText(s, w);
    lines.forEach((ln, i) => this.text(r + i, c, ln, o));
    return lines.length;
  };
  function wrapText(s, w) {
    const out = []; let line = '';
    for (const word of s.split(/\s+/)) {
      if (!word) continue;
      if ((line + ' ' + word).trim().length > w) { if (line) out.push(line); line = word; while (line.length > w) { out.push(line.slice(0, w)); line = line.slice(w); } }
      else line = (line + ' ' + word).trim();
    }
    if (line) out.push(line);
    return out;
  }

  // ---- drawing ---------------------------------------------------------------------------------
  function drawCell(i) {
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH, c = shown[i];
    const fg = GREY[c.inv ? c.bg : c.fg], bg = GREY[c.inv ? c.fg : c.bg];
    g.fillStyle = bg; g.fillRect(x, y, CW, CH);
    if (c.mos) { // 2 x 3 blocks: bit 0 top left, 1 top right, 2 middle left ... 5 bottom right
      g.fillStyle = fg;
      for (let b = 0; b < 6; b++) if (c.mos & (1 << b)) g.fillRect(x + (b % 2) * 4, y + [0, 3, 7][b >> 1], 4, [3, 4, 3][b >> 1]);
      return;
    }
    if (c.ch === ' ' || c.skip) return;
    g.fillStyle = fg;
    if (c.dh) { g.save(); g.translate(x, y - CH); g.scale(1, 2); g.fillText(c.ch, 0, 9); g.restore(); }
    else g.fillText(c.ch, x, y + 9);
  }
  function redraw() {
    g.font = `11px ${FONT}`; g.textBaseline = 'alphabetic';
    for (let i = 0; i < shown.length; i++) drawCell(i);
    for (let i = 0; i < shown.length; i++) if (shown[i].dh) drawCell(i); // (over the row above)
    cursor();
  }
  let blink = true;
  function cursor() {
    if (!input.on || queue.length > sent) return;
    const x = (input.c + input.v.length) * CW, y = input.r * CH;
    if (blink) { g.fillStyle = GREY[7]; g.fillRect(x, y + 8, CW - 1, 2); }
  }
  function apply(wr) {
    const i = wr.r * COLS + wr.c, c = shown[i];
    c.ch = wr.ch; c.fg = wr.fg ?? 7; c.bg = wr.bg ?? 0; c.dh = !!wr.dh; c.inv = !!wr.inv; c.mos = wr.mos || 0;
    if (c.dh && wr.r > 0) { const up = shown[i - COLS]; up.ch = ' '; up.mos = 0; up.bg = c.bg; }
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (sent < queue.length) {
      const due = reduce ? queue.length : Math.min(queue.length, Math.floor((now - t0) / 1000 * BAUD));
      if (due > sent) { for (; sent < due; sent++) apply(queue[sent]); redraw(); }
    } else if (Math.floor(now / 530) % 2 !== (blink ? 0 : 1)) { blink = !blink; redraw(); }
  }
  /** Send a page: the screen cleared (as the norm's 0x0C), then its writes at the line's speed. */
  function send(p, keepStatus) {
    const status = shown.slice(0, COLS);
    shown = cells(); if (keepStatus) status.forEach((c, i) => { shown[i] = c; });
    queue = p.w; sent = 0; t0 = performance.now(); redraw();
    if (mirror) mirror.textContent = plainOf(p);
  }
  /** The page's text, for screen readers (the canvas is an image to them). */
  function plainOf(p) {
    const rows = Array.from({ length: ROWS }, () => Array(COLS).fill(' '));
    p.w.forEach((w) => { if (!w.mos) rows[w.r][w.c] = w.ch; });
    return rows.map((r) => r.join('').trimEnd()).filter(Boolean).join('\n');
  }

  // ---- the pages ---------------------------------------------------------------------------------
  // a 3 x 5 font for the banner, drawn in mosaic blocks
  const BIG = { M: '101111111101101', I: '111010010010111', K: '101110100110101', E: '111100110100111', S: '011100010001110', L: '100100100100111', V: '101101101101010', A: '010101111101101', ' ': '000000000000000', 3: '111001011001111', 6: '011100111101111', 1: '010110010010111', 5: '111100110001110' };
  function banner(p, r, s, fg) { // 2 x 2 mosaic pixels a font pixel
    const px = []; [...s].forEach((ch, k) => { const f = BIG[ch] || BIG[' ']; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (f[y * 3 + x] === '1') px.push([k * 4 + x, y]); });
    const W = s.length * 4 - 1, c0 = Math.floor((COLS - W) / 2), on = new Set();
    px.forEach(([x, y]) => { for (let dy = 0; dy < 2; dy++) { on.add(`${x}|${2 * y + dy}`); } });
    for (let cr = 0; cr < Math.ceil(10 / 3); cr++) {
      for (let cc = 0; cc < W; cc++) {
        let bits = 0;
        for (let b = 0; b < 6; b++) { const sx = cc * 2 + (b % 2), sy = cr * 3 + (b >> 1); if (on.has(`${sx >> 1}|${sy}`)) bits |= 1 << b; }
        if (bits) p.mosaic(r + cr, c0 + cc, bits, fg, 1);
      }
    }
  }
  const ym = (d) => { const [y, m] = d.split('-'); return m ? `${m}/${y}` : y; };
  function head(p, title, n, of) {
    p.fill(1, 0, 39, 1).fill(2, 0, 39, 1).fill(3, 0, 39, 1);
    p.text(3, 2, title.toUpperCase(), { fg: 7, bg: 1, dh: true });
    if (of > 1) p.text(2, 39 - `${n}/${of}`.length, `${n}/${of}`, { fg: 5, bg: 1 });
    for (let c = 0; c < COLS; c++) p.mosaic(4, c, 0b000011, 4); // (a rule under the head)
  }
  function foot(p, more, back) {
    for (let c = 0; c < COLS; c++) p.mosaic(22, c, 0b110000, 3);
    const keys = [['SOMMAIRE', 'menu']].concat(back ? [['RETOUR', 'back']] : [], more ? [['SUITE', 'next']] : []);
    let c = 1;
    keys.forEach(([k, what]) => { p.text(23, c, ` ${k} `, { inv: true, fg: 7, bg: 0 }); c += k.length + 3; p.text(23, c, what, { fg: 5 }); c += what.length + 2; });
  }
  function choice(p, r) {
    p.text(r, 1, 'Your choice', { fg: 6 }).text(r, 13, '..', { fg: 4 }).text(r, 17, 'then', { fg: 5 }).text(r, 22, ' ENVOI ', { inv: true });
    p.inputRow = r;
  }

  const MENU = [
    ['Who', 'who', 'edu'], ['What I am looking for', 'seeking', 'seeking interests'],
    ['Experience', 'experience', 'exp'], ['Work', 'work', 'work'], ['Contact', 'contact', 'contact'],
  ];
  function sommaire() {
    const p = new Page();
    for (let r = 1; r <= 4; r++) p.fill(r, 0, 39, 1);
    banner(p, 1, 'MIKE SILVA', 7);
    p.text(6, 20 - Math.ceil(`${D.role} - ${D.place}`.length / 2), `${D.role} - ${D.place}`, { fg: 6 });
    if (D.seeking) {
      const s = D.seeking.posts.map((q) => `${q.kind.replace('M2 research internship', 'M2 internship')} ${ym(q.from)}`).join(', then ');
      p.text(8, 2, ' SEEKING ', { inv: true, fg: 6 }).wrap(8, 12, s, 27, { fg: 7 });
    }
    for (let c = 2; c < 38; c++) p.mosaic(10, c, 0b001100, 3);
    MENU.forEach(([label], k) => {
      p.text(12 + 2 * k, 6, ` ${k + 1} `, { inv: true, fg: 7 }).text(12 + 2 * k, 11, label, { fg: 7 });
      p.text(12 + 2 * k, 11 + label.length + 1, '.'.repeat(Math.max(0, 26 - label.length)), { fg: 2 });
    });
    choice(p, 23);
    return p;
  }
  /** A section as pages: blocks of rows, as many as fit between the head and the foot (rows 6 to 21). */
  function paged(title, blocks) {
    const pages = []; let cur = []; let used = 0;
    blocks.forEach((b) => { if (used && used + b.rows.length > 14) { pages.push(cur); cur = []; used = 0; } cur.push(b); used += b.rows.length + 1; });
    if (cur.length) pages.push(cur);
    return pages.map((bs, k) => {
      const p = new Page(); head(p, title, k + 1, pages.length); let r = 6;
      bs.forEach((b) => { b.rows.forEach(([c, s, o]) => { p.text(r, c, s, o); r += 1; }); r += 1; });
      const links = bs.flatMap((b) => b.links || []);
      if (links.length) choice(p, 20);
      foot(p, k < pages.length - 1, k > 0);
      return { page: p, keys: bs.map((b) => b.key).filter(Boolean).join(' '), links };
    });
  }
  const rowsOf = (s, w, o, c) => wrapText(s, w).map((ln) => [c ?? 2, ln, o]);
  let linkNo = 0;
  function linked(b, links) { b.links = links.map((l) => ({ ...l, n: ++linkNo })); b.rows.push(...b.links.map((l) => [4, `${l.n}  ${l.label}`, { fg: 6 }])); return b; }

  function sections() {
    const S = {};
    linkNo = 0;
    S.who = paged('Who', [
      { key: 'edu', rows: [[2, D.name, { fg: 7 }], [2, `${D.role}, ${D.place}`, { fg: 5 }]] },
      { key: 'edu', rows: [[2, 'NOW', { fg: 4 }], ...D.education.filter((e) => e.now).flatMap((e) => [[2, e.degree, { fg: 7 }], [4, e.school, { fg: 5 }]])] },
      { key: 'edu', rows: [[2, 'BEFORE', { fg: 4 }], ...D.education.filter((e) => !e.now).flatMap((e) => [...rowsOf(e.degree, 36, { fg: 7 }), [4, `${e.school}, ${e.dates}`, { fg: 5 }]])] },
    ]);
    linkNo = 0;
    S.seeking = paged('Looking for', [
      { key: 'seeking', rows: D.seeking ? [...D.seeking.posts.map((q) => [2, `${q.kind}, from ${ym(q.from)}`, { fg: 7 }]), ...rowsOf(`in ${D.seeking.domain}`, 36, { fg: 5 })] : [] },
      { key: 'interests', rows: [[2, 'INTERESTS', { fg: 4 }], ...D.interests.map((x) => [2, `- ${x}`, { fg: 7 }])] },
    ]);
    linkNo = 0;
    S.experience = paged('Experience', D.experience.map((e) => ({
      key: e.key, rows: [[2, e.org.toUpperCase(), { fg: 7 }], [2, `${e.role}, ${e.span}`, { fg: 5 }], ...(e.with ? [[2, `with ${e.with}`, { fg: 5 }]] : []), ...rowsOf(e.text, 36, { fg: 6 })],
    })));
    linkNo = 0;
    S.work = paged('Work', D.work.map((w) => linked({
      key: w.key, rows: [...rowsOf(w.title.toUpperCase(), 36, { fg: 7 }), [2, `${w.role}, ${w.date}`, { fg: 5 }], ...rowsOf(w.text, 36, { fg: 6 })],
    }, w.links.concat(w.demo ? [{ label: 'demo', href: '../emulator/' }] : []))));
    linkNo = 0;
    S.contact = paged('Contact', [linked({ key: 'contact', rows: [] }, D.contact.map((c) => ({ label: c.text, href: c.href })))]);
    return S;
  }
  const S = sections();
  // (for screen readers, which cannot type into the picture: every link of the service, as links)
  if (opts.mirrorLinks) {
    opts.mirrorLinks.innerHTML = Object.values(S).flat().flatMap((pg) => pg.links)
      .map((l) => `<li><a href="${l.href}">${l.label}</a></li>`).join('');
  }

  // ---- navigation: the terminal's keys --------------------------------------------------------------
  let at = { sec: null, k: 0 };
  function show(sec, k, now) {
    at = { sec, k };
    input.v = '';
    if (!sec) { const p = sommaire(); send(p, true); input.on = true; input.r = p.inputRow; spot(''); return; }
    const pg = S[sec][k];
    send(pg.page, true); input.on = pg.links.length > 0; input.r = pg.page.inputRow ?? -1;
    spot(pg.keys);
    if (now) { sent = queue.length; queue.forEach(apply); redraw(); }
  }
  function key(name) {
    if (name === 'SOMMAIRE') return show(null, 0);
    if (name === 'SUITE' && at.sec && at.k < S[at.sec].length - 1) return show(at.sec, at.k + 1);
    if (name === 'RETOUR' && at.sec && at.k > 0) return show(at.sec, at.k - 1);
    if (name === 'REPETITION') return show(at.sec, at.k);
    if (name === 'ANNULATION' || name === 'CORRECTION') { input.v = name === 'ANNULATION' ? '' : input.v.slice(0, -1); echo(); return; }
    if (name === 'ENVOI') {
      const n = parseInt(input.v, 10); input.v = ''; echo();
      if (!at.sec) { const m = MENU[n - 1]; if (m) show(m[1], 0); return; }
      const l = S[at.sec][at.k].links.find((x) => x.n === n);
      if (l) { if (/^(mailto:|\.\.\/)/.test(l.href)) location.href = l.href; else open(l.href, '_blank', 'noopener'); }
      return;
    }
    if (name === 'GUIDE') return show('contact', 0);
    if (/^\d$/.test(name) && input.on && input.v.length < 2) { input.v += name; echo(); }
  }
  function echo() { // (the digits typed, in the input field, at once: the terminal's local echo)
    if (!input.on || input.r < 0) return;
    for (let i = 0; i < 2; i++) { const c = shown[input.r * COLS + input.c + i]; c.ch = input.v[i] || '.'; c.fg = input.v[i] ? 7 : 4; c.inv = false; c.mos = 0; }
    redraw();
  }
  cv.addEventListener('click', () => { for (; sent < queue.length; sent++) apply(queue[sent]); redraw(); }); // (the page at once)

  // ---- connecting --------------------------------------------------------------------------------
  function status(connected) {
    shown.slice(0, COLS).forEach((c) => Object.assign(c, blank()));
    const s = connected ? '3615 MKSV' : 'Connexion...';
    [...s].forEach((ch, i) => Object.assign(shown[i + 1], { ch, fg: 5 }));
    Object.assign(shown[COLS - 1], { ch: connected ? 'C' : 'F', fg: 7, inv: true, bg: 0 });
    redraw();
  }
  const wanted = opts.wanted || '';
  function arrive() { // (from another version: its entry's page, at once)
    const ks = wanted.split(' ').filter(Boolean);
    for (const sec of Object.keys(S)) {
      const k = S[sec].findIndex((pg) => ks.some((x) => pg.keys.split(' ').includes(x)));
      if (k >= 0) { show(sec, k, true); return true; }
    }
    return false;
  }
  (document.fonts ? document.fonts.load(`11px ${FONT}`) : Promise.resolve()).then(() => {
    shown = cells(); status(false); requestAnimationFrame(tick);
    setTimeout(() => { status(true); if (!arrive()) show(null, 0); }, reduce || wanted ? 0 : 900);
  });
  return { key };
}
