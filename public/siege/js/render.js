/* Siege drawn by the graphics card (WebGL2). The map is one mesh: each cell's top, the faces where it stands
   above its neighbour, the roofs' slabs with their ceilings; textured by materials.js (painted once by the card:
   colour and gloss, relief and crevices), the walls dressed for their place (banners, windows, a door, the
   sites' letters: textures.js's patterns) as overlays. Lit by the sun (a shadow map,
   soft at its edges) and by the sky and the torches (siege.js's light grid, a texture each frame); fogged
   towards the haze far off. The men, props and weapons are models.js's parts, each uploaded once, its
   material made in the shader (the same procedural woods, steels and cloths as the menus' drawings); what
   the visitor holds in a pass of its own. Smoke, fire, sparks, trails and the marks of the fight are
   billboards. Drawn at the screen's own size with four samples a pixel, then the flash, the hurt, death
   and the scope in a last pass. Loaded after models.js; siege.js makes the scene. */
(function () {
  const PREPASS = !/[?&]noprepass\b/.test(location.search);
  const SELF = document.currentScript && document.currentScript.src; // (men.bin beside this script's folder)
  const U = window.SIEGE_GLU; const m4 = U.m4; const PAL = window.HOURS_PALETTE; const TEX = window.TEXTURES; const M = window.SIEGE_MAP; const MODELS = window.SIEGE_MODELS;
  const T = 64; const DH = 160; // (a wall's dressing: 64 by 160, its foot at row 140)

  const TILE = 5; // (a material's tile: five units, materials.js)
  const MATS = window.SIEGE_MATERIALS;
  /** The materials painted by the graphics card into two arrays (colour and gloss; relief and crevices), size x size a
      layer, in four strips each (no draw long enough to stall a weak card), then mipmapped. */
  function paintMaterials(gl, size, vs) {
    const n = MATS.NAMES.length; const lv = Math.log2(size) + 1; const t0 = performance.now();
    const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, gl.RGBA8, size, size, n); return t; };
    const tex = mk(); const nrm = mk(); const hTex = U.texture(gl, size, size, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.NEAREST);
    const R = U.program(gl, vs, MATS.RELIEF_FS); const fb = gl.createFramebuffer(); const vao = gl.createVertexArray();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(vao);
    const strips = () => { gl.enable(gl.SCISSOR_TEST); for (let k = 0; k < 4; k += 1) { gl.scissor(0, (k * size) / 4, size, size / 4); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.SCISSOR_TEST); };
    for (let i = 0; i < n; i += 1) {
      const P = U.program(gl, vs, MATS.FS(i)); P.use(); gl.uniform1f(P.u.uTS, size); // (colour and gloss to the array, the height and crevices aside)
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, hTex, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); strips(); gl.deleteProgram(P.p);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, nrm, 0, i); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      R.use(); gl.uniform1f(R.u.uTS, size); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hTex); gl.uniform1i(R.u.uH, 0); strips(); gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteVertexArray(vao); gl.deleteProgram(R.p); gl.deleteTexture(hTex);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    [tex, nrm].forEach((t) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); });
    gl.finish(); window.SIEGE_RENDER.paintMs = Math.round(performance.now() - t0); // (the materials' cost, for the tests)
    return { tex, nrm };
  }
  /* A wall's dressing, painted on nothing (64 wide, 160 rows; the wall's foot at row 140, so a storey of 2.19
     units above it): a banner on its rod, a window, a door, a site's letter (its paint run). */
  const GLYPH = { A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'] };
  function dressing(what) {
    const [kind, a1, a2] = what.split(':'); const px = new Uint8Array(T * DH * 4);
    const put = (x, y, c) => { if (x < 0 || x >= T || y < 0 || y >= DH) return; const o = (y * T + x) * 4; for (let i = 0; i < 3; i += 1) px[o + i] = Math.max(0, Math.min(255, c[i])); px[o + 3] = 255; };
    if (kind === 'banner') { const tint = a2 === 'def' ? [60, 96, 200] : [186, 46, 40]; const f = TEX[a1].fn;
      for (let x = 14; x <= 50; x += 1) for (let y = 10; y < 13; y += 1) put(x, y, y === 10 ? [150, 110, 60] : [86, 58, 30]); // (the rod)
      for (let y = 13; y < 106; y += 1) for (let x = 18; x <= 46; x += 1) { if (y > 92 && Math.abs(x - 32) < (y - 92) * 1.1) continue; // (the swallowtail)
        const c = PAL.colourOf(f(x >> 1, y >> 1)); const lum = (c[0] + c[1] + c[2]) / 765; const fold = 0.82 + 0.22 * Math.sin((x - 18) * 0.55); const edge = x === 18 || x === 46 ? 0.6 : 1;
        put(x, y, tint.map((v) => (v * 0.55 + v * lum * 0.9 + (lum > 0.7 ? 60 : 0)) * fold * edge)); }
    } else if (kind === 'window') {
      for (let y = 30; y < 100; y += 1) for (let x = 18; x <= 46; x += 1) { const ar = y < 44 ? Math.hypot(x - 32, y - 44) : Math.abs(x - 32); if (ar > 14) continue;
        const frame = ar > 12 || y > 96; const g2 = PAL.colourOf(TEX.leadedGlass.fn(x >> 1, y >> 1)); put(x, y, frame ? [206, 196, 176] : g2.map((v) => v * 0.55)); }
      for (let x = 15; x <= 49; x += 1) for (let y = 98; y < 102; y += 1) put(x, y, y === 98 ? [228, 220, 200] : [150, 140, 124]); // (the sill)
    } else if (kind === 'door') {
      for (let y = 46; y < 141; y += 1) for (let x = 12; x <= 52; x += 1) { const ar = y < 66 ? Math.hypot(x - 32, y - 66) : Math.abs(x - 32); if (ar > 20) continue;
        if (ar > 18) { put(x, y, [176, 166, 148]); continue; } const plank = ((x - 14) % 7 === 0) ? 0.6 : 1; const c = PAL.colourOf(TEX.oakPlanks.fn(x >> 1, y >> 1)).map((v) => v * 0.8 * plank);
        put(x, y, (y === 82 || y === 83 || y === 120 || y === 121) ? [44, 42, 46] : c); }
      for (let a = 0; a < 6.28; a += 0.2) put(Math.round(40 + Math.cos(a) * 3), Math.round(102 + Math.sin(a) * 3), [190, 160, 70]); // (the ring)
    } else if (kind === 'slit') { // (an arrow loop: a cross of dark slots in a dressed frame, a little sill; the whole 64 x 160 is 1 x 2.5 units)
      const dark = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return 14 + (v - Math.floor(v)) * 10; };
      const inS = (x, y) => (Math.abs(x - 32) <= 3 && y >= 40 && y <= 112) || (Math.abs(y - 66) <= 3 && Math.abs(x - 32) <= 10) || Math.hypot(x - 32, y - 40) <= 3.5 || Math.hypot(x - 32, y - 112) <= 3.5;
      for (let y = 28; y < 124; y += 1) for (let x = 14; x <= 50; x += 1) { if (inS(x, y)) { const d = dark(x, y); put(x, y, [d, d * 0.95, d * 0.9]); continue; }
        let edge = false; for (let k = 1; k <= 5 && !edge; k += 1) edge = inS(x - k, y) || inS(x + k, y) || inS(x, y - k) || inS(x, y + k);
        if (edge) { const t = inS(x, y + 1) || inS(x, y + 2) || inS(x + 1, y) ? 0.62 : 0.92; put(x, y, [176 * t, 164 * t, 140 * t]); } } // (its reveal: shaded on the sun's far side)
    } else if (kind === 'flagDef' || kind === 'flagAtt') { // (a flag, the whole tile: u from the pole, a swallowtail at the fly; the defenders' white cross on blue, the attackers' gold chevron on red)
      for (let y = 0; y < DH; y += 1) for (let x = 0; x < T; x += 1) { const u = x / (T - 1); const v = y / (DH - 1); if (u > 0.78 && Math.abs(v - 0.5) < (u - 0.78) * 1.6) continue;
        const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; const w = 0.9 + (n - Math.floor(n)) * 0.12; let c;
        if (kind === 'flagDef') c = Math.abs(u - 0.32) < 0.07 || Math.abs(v - 0.5) < 0.09 ? [232, 230, 222] : [44, 70, 168];
        else c = Math.abs(v - 0.62 + Math.abs(u - 0.4) * 0.7) < 0.08 ? [226, 180, 60] : [158, 36, 30];
        put(x, y, c.map((q) => q * w * (u < 0.03 ? 0.6 : 1))); }
    } else if (kind === 'lancet') { // (the chapel's window: two pointed lights under an oculus, stained glass seen from outside (dark, deep colours), a dressed frame)
      const GL = [[120, 28, 30], [30, 46, 120], [150, 116, 30], [36, 84, 46], [90, 30, 90]];
      const inLight = (x, y, cx) => { const hw = 7; if (y > 112 || y < 26) return false; const dx = Math.abs(x - cx); if (y >= 44) return dx <= hw; const r = 13; return Math.hypot(Math.abs(x - cx) + (r - hw), y - 44) <= r && y <= 44; };
      const inO = (x, y) => Math.hypot(x - 32, y - 20) <= 6;
      for (let y = 6; y < 120; y += 1) for (let x = 6; x <= 58; x += 1) {
        const L = inLight(x, y, 24) || inLight(x, y, 40) || inO(x, y); let fr = false; if (!L) for (let k = 1; k <= 4 && !fr; k += 1) fr = inLight(x - k, y, 24) || inLight(x + k, y, 24) || inLight(x - k, y, 40) || inLight(x + k, y, 40) || inLight(x, y + k, 24) || inLight(x, y + k, 40) || inLight(x, y - k, 24) || inLight(x, y - k, 40) || inO(x + k, y) || inO(x - k, y) || inO(x, y + k) || inO(x, y - k);
        if (L) { const cx = Math.floor(x / 4); const cy = Math.floor(y / 5); const lead = x % 4 === 0 || y % 5 === 0; const c = GL[(cx * 7 + cy * 3 + ((cx * cy) % 5)) % GL.length]; const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; const w = 0.75 + (n - Math.floor(n)) * 0.35; put(x, y, lead ? [22, 22, 24] : c.map((q) => q * w)); }
        else if (fr) { const sh = inLight(x - 2, y, 24) || inLight(x - 2, y, 40) || inLight(x, y + 2, 24) || inLight(x, y + 2, 40) ? 0.62 : 1; put(x, y, [214 * sh, 202 * sh, 176 * sh]); } }
    } else if (kind === 'sign') { const gl = GLYPH[a1];
      for (let j = 0; j < 7; j += 1) for (let i = 0; i < 5; i += 1) { if (gl[j][i] !== '1') continue; for (let y = 0; y < 6; y += 1) for (let x = 0; x < 6; x += 1) { const X = 17 + i * 6 + x; const Y = 44 + j * 6 + y; const n = Math.sin(X * 12.9898 + Y * 78.233) * 43758.5453; const w = 0.88 + (n - Math.floor(n)) * 0.2; put(X, Y, [196 * w, 30 * w, 24 * w]); } }
      for (let k = 0; k < 9; k += 1) { const x = 18 + ((k * 37) % 28); for (let y = 86; y < 86 + ((k * 13) % 9); y += 1) put(x, y, [150, 24, 20]); } // (the paint ran)
    }
    return px;
  }

  /* ---- the map as one mesh: per vertex x y z, its normal, u v (a texture repeat a unit: on tops the cell's own
     x, y; on a face, along it as seen from the open side and down from the world's z), the texture's layer
     (1000 and up: a dressing), the ambient occlusion ---- */
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const AOL = [0.52, 0.68, 0.84, 1];
  function buildWorld(layerOf, dressOf) {
    const MW = M.W; const MH = M.H; const out = []; const deco = [];
    const inside = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
    const hAt = (x, y) => (inside(x, y) ? M.h0[y * MW + x] : 1e9); const rfAt = (x, y) => (inside(x, y) ? M.roof[y * MW + x] : Infinity);
    // a roof is a slab from its underside up to the walls beside it (at least 0.4 thick); a cell's solid: its ground, its slab
    const slabTop = (x, y) => slabTopOf(x, y);
    const solid = (x, y) => { if (!inside(x, y)) return [[-1, 1e9]]; const rf = rfAt(x, y); return rf < 1e9 ? [[-1, hAt(x, y)], [rf, slabTop(x, y)]] : [[-1, hAt(x, y)]]; };
    const minus = (A, B) => { let r = A.map((i) => i.slice()); B.forEach(([b0, b1]) => { const n = []; r.forEach(([a0, a1]) => { if (b1 <= a0 || b0 >= a1) { n.push([a0, a1]); return; } if (b0 > a0) n.push([a0, b0]); if (b1 < a1) n.push([b1, a1]); }); r = n; }); return r.filter(([a, b]) => b - a > 1e-4); };
    const quad = (arr, P, n, UV, layer, AO) => { // (split along the diagonal that keeps the occlusion smooth)
      (AO[0] + AO[2] < AO[1] + AO[3] ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3]).forEach((i) => arr.push(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], UV[i][0], UV[i][1], layer, AO[i]));
    };
    const CN = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) {
      const h = hAt(x, y); const L = M.LEGEND[M.MAT[y][x]]; const rf = rfAt(x, y);
      // the top: darker in the corners where the ground rises beside it
      const occl = (xx, yy) => (hAt(xx, yy) > h + 0.3 ? 1 : 0);
      const lvl = (i, j) => { const sx = i ? 1 : -1; const sy = j ? 1 : -1; const a = occl(x + sx, y); const b = occl(x, y + sy); const c = occl(x + sx, y + sy); return a && b ? 0 : 3 - (a + b + c); };
      quad(out, CN.map(([i, j]) => [x + i, y + j, h]), [0, 0, 1], CN.map(([i, j]) => [(x + i) / TILE, (y + j) / TILE]), layerOf(L.top), CN.map(([i, j]) => AOL[lvl(i, j)]));
      if (rf < 1e9) { // the ceiling under a roof, and the roof's top
        quad(out, CN.map(([i, j]) => [x + i, y + j, rf]), [0, 0, -1], CN.map(([i, j]) => [(x + i) / TILE, (y + j) / TILE]), layerOf(L.ceil || 'oakPlanks'), [0.75, 0.75, 0.75, 0.75]);
        const st = slabTop(x, y); quad(out, CN.map(([i, j]) => [x + i, y + j, st]), [0, 0, 1], CN.map(([i, j]) => [(x + i) / TILE, (y + j) / TILE]), layerOf('shingles'), [1, 1, 1, 1]);
      }
      // the faces: what of this cell's solid its neighbour's leaves bare, facing the neighbour
      const dec = M.DECOR[`${x},${y}`]; const layer = layerOf(dec ? dec.split('+')[0] : L.side);
      D4.forEach(([dx, dy]) => {
        const nx = x + dx; const ny = y + dy; if (!inside(nx, ny)) return; const bare = minus(solid(x, y), solid(nx, ny)); if (!bare.length) return;
        const n = [dx, dy, 0]; const r = [dy, -dx]; // (r: to the right of one looking at the face from the open side)
        let A; let B; if (dx === 1) { A = [x + 1, y]; B = [x + 1, y + 1]; } else if (dx === -1) { A = [x, y]; B = [x, y + 1]; } else if (dy === 1) { A = [x, y + 1]; B = [x + 1, y + 1]; } else { A = [x, y]; B = [x + 1, y]; }
        if ((B[0] - A[0]) * r[0] + (B[1] - A[1]) * r[1] < 0) [A, B] = [B, A];
        const uA = (A[0] * r[0] + A[1] * r[1]) / TILE; const uB = uA + 1 / TILE; const hn = hAt(nx, ny);
        const face = (za, zb, aoA, aoB) => quad(out, [[A[0], A[1], za], [B[0], B[1], za], [B[0], B[1], zb], [A[0], A[1], zb]], n, [[uA, -za / TILE], [uB, -za / TILE], [uB, -zb / TILE], [uA, -zb / TILE]], layer, [aoA, aoA, aoB, aoB]);
        bare.forEach(([z0, z1]) => {
          const foot = Math.abs(z0 - hn) < 1e-4; // (rising from the neighbour's floor: darker at its foot)
          if (foot && z1 - z0 > 0.32) { face(z0, z0 + 0.3, 0.6, 1); face(z0 + 0.3, z1, 1, 1); } else face(z0, z1, foot ? 0.6 : 1, 1);
          if (dec && foot && z1 - z0 > 2) { const zt = z0 + 140 / 64; const o = 0.004; const P = (q, z) => [q[0] + dx * o, q[1] + dy * o, z];
            quad(deco, [P(A, z0), P(B, z0), P(B, zt), P(A, zt)], n, [[0, 140 / DH], [1, 140 / DH], [1, 0], [0, 0]], 1000 + dressOf(dec.split('+')[1]), [1, 1, 1, 1]); }
          if (!dec && foot && z1 - z0 > 3.5 && 'WT'.includes(M.MAT[y][x]) && !(M.MAT[ny][nx] in WALLISH) && (x * (dy ? 1 : 0) + y * (dx ? 1 : 0)) % 4 === 1 && hash3(x, y, dx * 3 + dy) < 0.4) { // (an arrow slit, above the heads)
            const za = z0 + 1.55; const zb = za + DH / T; const o = 0.004; const P = (q, z) => [q[0] + dx * o, q[1] + dy * o, z];
            quad(deco, [P(A, za), P(B, za), P(B, zb), P(A, zb)], n, [[0, 1], [1, 1], [1, 0], [0, 0]], 1000 + dressOf('slit'), [1, 1, 1, 1]); }
        });
      });
    }
    castle(out, layerOf);
    return new Float32Array([...out, ...deco]);
  }
  const WALLISH = { W: 1, H: 1, T: 1, S: 1, L: 1, X: 1, Y: 1 };
  /** A roof's slab: from its underside up to the walls beside it (at least 0.4 thick); a vault's only to the curtain's
      height (not its towers'), a lean-to's thin (castle() draws its slope). */
  function slabTopOf(x, y) {
    const MW = M.W; const MH = M.H; const ins = (i, j) => i >= 0 && j >= 0 && i < MW && j < MH; const rf = M.roof[y * MW + x]; const L = M.LEGEND[M.MAT[y][x]]; let t = rf + 0.4;
    if (L.lean) return t;
    D4.forEach(([dx, dy]) => { const i = x + dx; const j = y + dy; if (!ins(i, j)) return; const h = M.h0[j * MW + i]; if (L.vault && M.MAT[j][i] === 'T') return; if (h > rf) t = Math.max(t, h); }); return t;
  }
  const hash3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };

  /* The castle's dress on the blocky map, never where anyone walks: battlements (merlons on a corbel course) on
     every wall top above lower ground, a string course on the tall faces, galleries and slate cones on the towers,
     and beyond the walls a keep and towers seen over them (outside the shadow map: always sunlit, fogged). */
  function castle(out, layerOf) {
    TOWERS.length = 0;
    const MW = M.W; const MH = M.H; const inside = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
    const hAt = (x, y) => (inside(x, y) ? M.h0[y * MW + x] : -1); const mat = (x, y) => (inside(x, y) ? M.MAT[y][x] : '');
    const ASH = layerOf('ashlar'); const RUB = layerOf('rubble'); const SLATE = layerOf('slateTiles');
    const put = (P, n, UV, L, ao) => { (ao[0] + ao[2] < ao[1] + ao[3] ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3]).forEach((i) => out.push(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], UV[i][0], UV[i][1], L, ao[i])); };
    // a box's top and four sides (its foot unseen), faces textured as the map's: tops by x, y; sides along them, down by z
    const box = (x0, y0, z0, x1, y1, z1, L, aoFoot = 1) => {
      put([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[x0 / TILE, y0 / TILE], [x1 / TILE, y0 / TILE], [x1 / TILE, y1 / TILE], [x0 / TILE, y1 / TILE]], L, [1, 1, 1, 1]);
      const side = (A, B, n) => { const r = [n[1], -n[0]]; if ((B[0] - A[0]) * r[0] + (B[1] - A[1]) * r[1] < 0) [A, B] = [B, A]; const uA = (A[0] * r[0] + A[1] * r[1]) / TILE; const uB = (B[0] * r[0] + B[1] * r[1]) / TILE;
        put([[A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1]], n, [[uA, -z0 / TILE], [uB, -z0 / TILE], [uB, -z1 / TILE], [uA, -z1 / TILE]], L, [aoFoot, aoFoot, 1, 1]); };
      side([x1, y0], [x1, y1], [1, 0, 0]); side([x0, y0], [x0, y1], [-1, 0, 0]); side([x0, y1], [x1, y1], [0, 1, 0]); side([x0, y0], [x1, y0], [0, -1, 0]);
    };
    // a battlement along an edge: from a to b (a line on the ground, z the wall's top), n outwards; merlons every 'per', 'w' wide
    const battlement = (a, b, n, z, L, per = 1, w = 0.52, out_ = 0.14) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; const inw = [-n[0], -n[1]];
      const span = (s0, s1, d0, d1, z0, z1, aoF) => { const p = (s, d) => [a[0] + t[0] * s + inw[0] * d, a[1] + t[1] * s + inw[1] * d];
        const P = [p(s0, d0), p(s1, d0), p(s1, d1), p(s0, d1)]; box(Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), z0, Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1])), z1, L, aoF); };
      span(0, len, -out_, 0.34, z - 0.26, z + 0.08, 0.55); // (the corbel course, its parapet's foot)
      const k = Math.max(1, Math.round(len / per)); const st = len / k; for (let i = 0; i < k; i += 1) { const c = (i + 0.5) * st; span(c - w / 2, c + w / 2, -out_, 0.3 - out_, z + 0.08, z + 0.62, 0.8); }
    };
    // the walls' tops: every edge of a wall cell above a cell lower by a storey's fraction
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) {
      if (mat(x, y) !== 'W') continue; const h = hAt(x, y);
      D4.forEach(([dx, dy]) => { const nx = x + dx; const ny = y + dy; if (!inside(nx, ny) || hAt(nx, ny) > h - 0.8 || mat(nx, ny) === 'T') return;
        let A; let B; if (dx === 1) { A = [x + 1, y]; B = [x + 1, y + 1]; } else if (dx === -1) { A = [x, y]; B = [x, y + 1]; } else if (dy === 1) { A = [x, y + 1]; B = [x + 1, y + 1]; } else { A = [x, y]; B = [x + 1, y]; }
        battlement(A, B, [dx, dy], h, ASH);
        const hn = hAt(nx, ny); if (!(mat(nx, ny) in WALLISH) && h - hn > 3) { const zc = hn + 2.45; const o = 0.07; // (a string course, out of reach)
          box(Math.min(A[0], B[0]) + (dx < 0 ? -o : 0) + (dx > 0 ? -0.01 : 0), Math.min(A[1], B[1]) + (dy < 0 ? -o : 0) + (dy > 0 ? -0.01 : 0), zc, Math.max(A[0], B[0]) + (dx > 0 ? o : 0) + (dx < 0 ? 0.01 : 0), Math.max(A[1], B[1]) + (dy > 0 ? o : 0) + (dy < 0 ? 0.01 : 0), zc + 0.1, ASH, 0.7); }
      });
    }
    // a tower: its gallery (corbelled out, crenellated), maybe a slate cone (eight faces) over it
    const cone = (cx, cy, z, r, hh, L) => { for (let i = 0; i < 8; i += 1) { const a0 = (i - 0.5) * Math.PI / 4; const a1 = a0 + Math.PI / 4; const am = (a0 + a1) / 2;
      const P0 = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z]; const P1 = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z]; const T0 = [cx, cy, z + hh];
      const rr = r * Math.cos(Math.PI / 8); const sl = Math.hypot(rr, hh); const n = [Math.cos(am) * hh / sl, Math.sin(am) * hh / sl, rr / sl]; const half = r * Math.sin(Math.PI / 8);
      put([P0, P1, T0, T0], n, [[-half / TILE * 4, 0], [half / TILE * 4, 0], [0, -sl / TILE * 2], [0, -sl / TILE * 2]], L, [1, 1, 1, 1]); } };
    const tower = (x0, y0, x1, y1, h, roofed, L = RUB) => { const g = 0.28;
      box(x0 - g, y0 - g, h - 0.5, x1 + g, y1 + g, h, L, 0.5);
      [[[x0 - g, y0 - g], [x1 + g, y0 - g], [0, -1]], [[x1 + g, y0 - g], [x1 + g, y1 + g], [1, 0]], [[x1 + g, y1 + g], [x0 - g, y1 + g], [0, 1]], [[x0 - g, y1 + g], [x0 - g, y0 - g], [-1, 0]]]
        .forEach(([a, b, n]) => battlement(a, b, n, h, L, 0.75, 0.42, 0));
      if (roofed) cone((x0 + x1) / 2, (y0 + y1) / 2, h + 0.1, Math.max(x1 - x0, y1 - y0) * 0.62, Math.max(x1 - x0, y1 - y0) * 1.25, SLATE);
      TOWERS.push([(x0 + x1) / 2, (y0 + y1) / 2, roofed ? h + 0.1 + Math.max(x1 - x0, y1 - y0) * 1.25 - 0.05 : h]);
    };
    const seen = new Set(); // (the map's towers: each group of T cells, its rectangle)
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) { if (mat(x, y) !== 'T' || seen.has(y * MW + x)) continue;
      let x1 = x; while (mat(x1 + 1, y) === 'T') x1 += 1; let y1 = y; while (mat(x, y1 + 1) === 'T') y1 += 1;
      for (let j = y; j <= y1; j += 1) for (let i = x; i <= x1; i += 1) seen.add(j * MW + i);
      tower(x, y, x1 + 1, y1 + 1, hAt(x, y), (x + y) % 2 === 0 || x < 3); }
    // beyond the walls (the map's OUTER): a keep, a round of lesser towers
    const keep = (x0, y0, x1, y1, h) => { box(x0, y0, 0, x1, y1, h, ASH, 0.6); const g = 0.3;
      [[[x0, y0], [x1, y0], [0, -1]], [[x1, y0], [x1, y1], [1, 0]], [[x1, y1], [x0, y1], [0, 1]], [[x0, y1], [x0, y0], [-1, 0]]].forEach(([a, b, n]) => battlement(a, b, n, h, ASH, 1.1, 0.6, g));
      [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([cx, cy]) => { box(cx - 1.1, cy - 1.1, 0, cx + 1.1, cy + 1.1, h + 2.6, RUB, 0.6); tower(cx - 1.1, cy - 1.1, cx + 1.1, cy + 1.1, h + 2.6, true); }); };
    const O = M.OUTER || {}; if (O.keep) keep(...O.keep);
    (O.towers || []).forEach(([x0, y0, x1, y1, h, cone]) => { box(x0, y0, 0, x1, y1, h, RUB, 0.6); tower(x0, y0, x1, y1, h, !!cone); });
    dress({ put, box, battlement, cone, hAt, mat, inside, layerOf, ASH, RUB, SLATE });
  }

  /* The rest of the castle's and the camp's dress (all out of reach, or thin against what it stands on): the
     country's ground, arches at the vaults' mouths, the gatehouse's portcullis and battlements, the breach's
     broken stubs, the palisade's points, the siege tower's parapet and its ladder, scaffolding, the stable's
     lean-to, a plinth at the walls' feet, the fountain's rim and spouts, flags on the towers (waving: layer 2000+). */
  function dress(K) {
    const { put, box, battlement, hAt, mat, inside, layerOf, ASH, RUB } = K; const MW = M.W; const MH = M.H;
    const PLANK = layerOf('planksUpright'); const OAK = layerOf('oakPlanks'); const SHING = layerOf('shingles'); const GRASS = layerOf('grass'); const WATER = layerOf('water');
    const rfAt = (x, y) => (inside(x, y) ? M.roof[y * MW + x] : Infinity);
    // any four corners (counter-clockwise seen from the front), textured by where they are: tops by x, y; walls along them, down by z
    const poly = (P, L, ao = [1, 1, 1, 1], flip = false) => { const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]]; const e2 = [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => (flip ? -v : v) / l);
      const r = [n[1], -n[0]]; const rl = Math.hypot(...r) || 1; const UV = P.map((q) => (Math.abs(n[2]) > 0.7 ? [q[0] / TILE, q[1] / TILE] : [(q[0] * r[0] + q[1] * r[1]) / rl / TILE, -q[2] / TILE])); put(P, n, UV, L, ao); };
    // a square beam from p0 to p1, w thick
    const beam = (p0, p1, w, L) => { const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]; const l = Math.hypot(...d); const f = d.map((v) => v / l); const ref = Math.abs(f[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let a = [f[1] * ref[2] - f[2] * ref[1], f[2] * ref[0] - f[0] * ref[2], f[0] * ref[1] - f[1] * ref[0]]; const al = Math.hypot(...a); a = a.map((v) => (v / al) * w / 2); const b = [f[1] * a[2] - f[2] * a[1], f[2] * a[0] - f[0] * a[2], f[0] * a[1] - f[1] * a[0]];
      const c = (p, sa, sb) => [p[0] + a[0] * sa + b[0] * sb, p[1] + a[1] * sa + b[1] * sb, p[2] + a[2] * sa + b[2] * sb];
      [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]].forEach(([a0, b0, a1, b1]) => poly([c(p0, a0, b0), c(p0, a1, b1), c(p1, a1, b1), c(p1, a0, b0)], L)); };
    const edge = (x, y, dx, dy) => (dx === 1 ? [[x + 1, y], [x + 1, y + 1]] : dx === -1 ? [[x, y + 1], [x, y]] : dy === 1 ? [[x + 1, y + 1], [x, y + 1]] : [[x, y], [x + 1, y]]); // (counter-clockwise seen from outside)
    // the country: one field under everything, to the haze
    poly([[-400, -400, -0.02], [450, -400, -0.02], [450, 450, -0.02], [-400, 450, -0.02]], GRASS);
    // the vaults' mouths: a segmental arch on each open side of a run of vault cells, its soffit 0.3 deep; the vault's slab crenellated where it stands free
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) {
      const L = M.LEGEND[mat(x, y)]; if (!L || !L.vault) continue; const rf = rfAt(x, y);
      D4.forEach(([dx, dy]) => { const nx = x + dx; const ny = y + dy; if (!inside(nx, ny) || rfAt(nx, ny) < 1e9 || mat(nx, ny) in WALLISH) return;
        const tx = -dy; const ty = dx; const isRun = (i, j) => inside(i, j) && M.LEGEND[mat(i, j)].vault && !(mat(i + dx, j + dy) in WALLISH) && rfAt(i + dx, j + dy) >= 1e9;
        if (isRun(x - tx, y - ty)) return; let n = 1; while (isRun(x + tx * n, y + ty * n)) n += 1; // (from the run's first cell: its width n)
        const o = [dx > 0 ? x + 1 : dx < 0 ? x : tx < 0 ? x + 1 : x, dy > 0 ? y + 1 : dy < 0 ? y : ty < 0 ? y + 1 : y]; const rise = Math.min(0.6, n / 2); const N = 14; const dep = 0.32;
        const at = (s, d, z) => [o[0] + tx * s - dx * d, o[1] + ty * s - dy * d, z]; const zc = (s) => { const u = (s / n) * 2 - 1; return rf - rise * (1 - u * u); };
        for (let i = 0; i < N; i += 1) { const s0 = (i / N) * n; const s1 = ((i + 1) / N) * n;
          poly([at(s0, -0.002, zc(s0)), at(s1, -0.002, zc(s1)), at(s1, -0.002, rf), at(s0, -0.002, rf)], ASH); // (the arch's face: outwards)
          poly([at(s0, 0, zc(s0)), at(s0, dep, zc(s0)), at(s1, dep, zc(s1)), at(s1, 0, zc(s1))], ASH, [0.8, 0.8, 0.8, 0.8]); // (its soffit: down)
          poly([at(s0, dep, zc(s0)), at(s1, dep, zc(s1)), at(s1, dep, rf), at(s0, dep, rf)], ASH, [0.7, 0.7, 0.7, 0.7], true); } // (its inner face)
        const st = slabTopOf(x, y); const a0 = at(0, 0, 0); const b0 = at(n, 0, 0); battlement([a0[0], a0[1]], [b0[0], b0[1]], [dx, dy], st, ASH);
        if (dy === 1 && rf < 2.7 && n === 3) for (let k = 0; k <= 12; k += 1) { const sx = 0.1 + (k / 12) * (n - 0.2); const top = rf; const bot = zc(sx) + 0.05; // (the gate's portcullis, raised: its oak and iron teeth under the arch)
          beam(at(sx, dep + 0.1, bot), at(sx, dep + 0.1, top), 0.06, PLANK); if (k % 4 === 0) beam(at(0.05, dep + 0.1, bot + 0.12 + k * 0.004), at(n - 0.05, dep + 0.1, bot + 0.12 + k * 0.004), 0.05, PLANK); }
      });
    }
    // the breach's stubs: broken teeth of the wall, stones fallen on its top
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) { if (mat(x, y) !== 'X') continue; const h = hAt(x, y);
      for (let k = 0; k < 5; k += 1) { const u = hash3(x, y, k); const v = hash3(y, x, k + 9); const w = 0.25 + 0.25 * hash3(x, k, y);
        box(x + u * (1 - w), y + v * (1 - w), h, x + u * (1 - w) + w, y + v * (1 - w) + w, h + 0.15 + 0.7 * hash3(k, x, y), ASH, 0.8); } }
    // the palisade's sharpened logs, and the rail behind them
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) { if (mat(x, y) !== 'L') continue; const h = hAt(x, y);
      for (let k = 0; k < 4; k += 1) { const cx = x + 0.125 + k * 0.25; const cy = y + 0.5; const r = 0.12; const tip = h + 0.28 + 0.1 * hash3(x, k, 3);
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([ax, ay], i, A) => { const [bx, by] = A[(i + 1) % 4]; poly([[cx + ax * r, cy + ay * r, h], [cx + bx * r, cy + by * r, h], [cx, cy, tip], [cx, cy, tip]], PLANK); }); }
      box(x, y - 0.12, h - 0.6, x + 1, y + 0.02, h - 0.45, OAK, 1); }
    // the siege tower: a wooden parapet on its top, a bridge let down onto the curtain, a ladder up the wall beside it
    { let x0 = 99; let x1 = -1; let y0 = 99; let h = 0; for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) if (mat(x, y) === 'Y') { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); h = hAt(x, y); }
      if (x1 > 0) { [[[x0, y0 + 1], [x1, y0 + 1], [0, 1]], [[x1, y0], [x1, y0 + 1], [1, 0]], [[x0, y0 + 1], [x0, y0], [-1, 0]]].forEach(([a, b, n]) => battlement(a, b, n, h, PLANK, 0.5, 0.3, 0.04));
        poly([[x0 + 0.3, y0, h + 0.05], [x0 + 0.3, y0 - 0.9, hAt(x0, y0 - 1) + 0.12], [x1 - 0.3, y0 - 0.9, hAt(x0, y0 - 1) + 0.12], [x1 - 0.3, y0, h + 0.05]], OAK);
        flag(x0 + 0.5, y0 + 0.5, h, h + 1.8, 'flagAtt');
        for (let k = 0; k < 4; k += 1) beam([x0 + 0.1 + k * (x1 - x0 - 0.2) / 3, y0 + 1.02, 0], [x0 + 0.1 + k * (x1 - x0 - 0.2) / 3, y0 + 1.02, h], 0.14, OAK); // (its frame's uprights, outside)
        const lx = x1 + 1.3; const ly = y0; const top = hAt(Math.floor(lx), ly - 1); [-0.22, 0.22].forEach((o) => beam([lx + o, ly + 0.95, 0], [lx + o, ly + 0.03, top + 0.4], 0.07, OAK));
        for (let z = 0.3; z < top; z += 0.32) { const f = z / (top + 0.4); beam([lx - 0.22, ly + 0.95 - 0.92 * f, z], [lx + 0.22, ly + 0.95 - 0.92 * f, z], 0.04, OAK); } } }
    // scaffolding on two long walls: poles at the face, two decks above the heads, braces
    const scaffold = (xa, xb, yf, ny, z0, z1) => { const out_ = ny * 0.4; for (let x = xa; x <= xb + 1e-6; x += 1.5) { [0.06, 0.34].forEach((d) => beam([x, yf + ny * d, z0], [x, yf + ny * d, z1], 0.07, OAK)); }
      [z0 + 2.1, z0 + 3.3].forEach((z) => { box(xa - 0.1, Math.min(yf, yf + out_), z, xb + 0.1, Math.max(yf, yf + out_), z + 0.06, OAK, 1); beam([xa, yf + out_, z + 0.5], [xb, yf + out_, z + 0.5], 0.05, OAK); });
      for (let x = xa; x + 1.5 <= xb + 1e-6; x += 1.5) beam([x, yf + out_, z0 + 2.1], [x + 1.5, yf + out_, z0 + 3.3], 0.05, OAK); };
    (M.SCAFFOLDS || []).forEach((a) => scaffold(...a));
    // the stable's lean-to: a shingled slope from the wall to its posts
    { let x0 = 99; let x1 = -1; let y0 = 99; let y1 = -1; for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) if (M.LEGEND[mat(x, y)].lean) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      if (x1 > 0) { const rf = rfAt(x0, y0); const lo = rf + 0.45; const hi = rf + 1.1; poly([[x0 - 0.25, y0 - 0.1, lo], [x0 - 0.25, y1 + 0.1, lo], [x1, y1 + 0.1, hi], [x1, y0 - 0.1, hi]], SHING, [1, 1, 1, 1], true);
        poly([[x0 - 0.25, y0 - 0.1, lo - 0.05], [x1, y0 - 0.1, hi - 0.05], [x1, y1 + 0.1, hi - 0.05], [x0 - 0.25, y1 + 0.1, lo - 0.05]], OAK, [0.7, 0.7, 0.7, 0.7], true);
        [y0 + 0.04, y1 - 0.04].forEach((y) => beam([x0 + 0.06, y, 0], [x0 + 0.06, y, lo], 0.1, OAK)); beam([x0 + 0.06, y0, rf + 0.05], [x0 + 0.06, y1, rf + 0.05], 0.12, OAK); } }
    // a plinth along the walls' feet where they meet the ground (rubble, a little proud of the face)
    for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) { if (!'WT'.includes(mat(x, y))) continue;
      D4.forEach(([dx, dy]) => { const nx = x + dx; const ny = y + dy; if (!inside(nx, ny) || mat(nx, ny) in WALLISH || 'mkY'.includes(mat(nx, ny)) || rfAt(nx, ny) < 1e9) return; const hn = hAt(nx, ny); const o = 0.045;
        const [A, B] = edge(x, y, dx, dy); box(Math.min(A[0], B[0]) - (dx < 0 ? o : 0), Math.min(A[1], B[1]) - (dy < 0 ? o : 0), hn - 0.05, Math.max(A[0], B[0]) + (dx > 0 ? o : 0), Math.max(A[1], B[1]) + (dy > 0 ? o : 0), hn + 0.42, RUB, 0.6); }); }
    // the fountain (the S cells): a rim round its water, a finial, four spouts running down to a wet ring at its foot
    { let x0 = 99; let x1 = -1; let y0 = 99; let y1 = -1; for (let y = 0; y < MH; y += 1) for (let x = 0; x < MW; x += 1) if (mat(x, y) === 'S') { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      if (x1 > 0) { const h = hAt(x0, y0); const t = 0.14; const z1 = h + 0.16; const MO = layerOf('mossyStone');
        box(x0 - 0.04, y0 - 0.04, h - 0.02, x1 + 0.04, y0 + t, z1, MO, 1); box(x0 - 0.04, y1 - t, h - 0.02, x1 + 0.04, y1 + 0.04, z1, MO, 1); box(x0 - 0.04, y0, h - 0.02, x0 + t, y1, z1, MO, 1); box(x1 - t, y0, h - 0.02, x1 + 0.04, y1, z1, MO, 1);
        const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; box(cx - 0.18, cy - 0.18, h, cx + 0.18, cy + 0.18, h + 0.75, MO, 0.7); box(cx - 0.4, cy - 0.4, h + 0.75, cx + 0.4, cy + 0.4, h + 0.85, MO, 1); box(cx - 0.1, cy - 0.1, h + 0.85, cx + 0.1, cy + 0.1, h + 1.15, MO, 1);
        [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy]) => { const ex = cx + dx * (x1 - x0) / 2; const ey = cy + dy * (y1 - y0) / 2; const tx = -dy * 0.07; const ty = dx * 0.07;
          for (let k = 0; k < 6; k += 1) { const f0 = k / 6; const f1 = (k + 1) / 6; const P = (f) => [ex + dx * (0.05 + 0.32 * Math.sqrt(f)), ey + dy * (0.05 + 0.32 * Math.sqrt(f)), h + 0.05 - h * f];
            const a = P(f0); const b = P(f1); poly([[a[0] - tx, a[1] - ty, a[2]], [a[0] + tx, a[1] + ty, a[2]], [b[0] + tx, b[1] + ty, b[2]], [b[0] - tx, b[1] - ty, b[2]]], WATER); } });
        poly([[x0 - 0.5, y0 - 0.5, 0.012], [x1 + 0.5, y0 - 0.5, 0.012], [x1 + 0.5, y1 + 0.5, 0.012], [x0 - 0.5, y1 + 0.5, 0.012]], WATER, [0.9, 0.9, 0.9, 0.9]); } }
    // flags: a pole on each tower's cone or top, its cloth waving (the defenders' blue over the castle, the attackers' red over the camp)
    function flag(x, y, z0, z1, side) { beam([x, y, z0], [x, y, z1 + 0.15], 0.06, OAK); const L = 2000 + FLAGS.indexOf(side); const w = 1.3; const hh = 0.8;
      put([[x, y, z1 - hh], [x + w, y, z1 - hh], [x + w, y, z1], [x, y, z1]], [0, -1, 0], [[0, 1], [1, 1], [1, 0], [0, 0]], L, [1, 1, 1, 1]); }
    TOWERS.forEach(([x, y, z]) => flag(x, y, z, z + 1.5, 'flagDef'));
  }
  const CROWS = M.CROWS || []; // (where crows circle: x, y, height, radius, how many)
  const FLAGS = ['flagDef', 'flagAtt']; const TOWERS = []; // (the flags' dressings: the first two layers after the walls'; the poles' feet, filled by castle())

  /** The sky's clouds: value noise in a band round the horizon (1024 x 128, wrapping round). */
  function clouds() {
    const CW = 1024; const CH = 128; const a = new Uint8Array(CW * CH); const n = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const sm = (x, y) => { const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi; const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf); const w = (i) => ((i % (CW / 16)) + CW / 16) % (CW / 16); return (n(w(xi), yi) * (1 - u) + n(w(xi + 1), yi) * u) * (1 - v) + (n(w(xi), yi + 1) * (1 - u) + n(w(xi + 1), yi + 1) * u) * v; };
    for (let y = 0; y < CH; y += 1) for (let x = 0; x < CW; x += 1) { let s = 0; let amp = 0.55; let f = 1 / 16; for (let o = 0; o < 4; o += 1) { s += sm(x * f, y * f * 2.5) * amp; amp *= 0.5; f *= 2; } a[y * CW + x] = Math.max(0, Math.min(1, (s - 0.52) * 3)) * (1 - (y / CH) * 0.3) * 255; }
    return { a, w: CW, h: CH };
  }

  /* ---- shaders ---- */
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;\n';
  const LIGHT = `
uniform sampler2D uLight; uniform vec2 uLightK; uniform sampler2DShadow uShadow; uniform mat4 uSunVP; uniform float uShadowTexel;
uniform vec3 uSun, uSunC, uHaze, uEye; uniform float uFogD;
float sunShadow(vec3 p, vec3 n) { // (nine taps of the hardware's 2 x 2 comparison: soft edges)
  vec4 s = uSunVP * vec4(p + n * 0.03, 1.0); vec3 q = s.xyz / s.w * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float r = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) r += texture(uShadow, vec3(q.xy + vec2(i, j) * uShadowTexel, q.z - 0.0005));
  return r / 9.0;
}
vec3 ambAt(vec3 p, vec3 n) { return texture(uLight, (p.xy + n.xy * 0.13) * uLightK).rgb; } // (the sky's light and the torches', at the floor in front)
vec3 fogged(vec3 c, vec3 p) { return mix(c, uHaze, clamp(distance(p, uEye) / uFogD, 0.0, 1.0) * 0.85); }
`;
  const WORLD_VS = `${HEAD}
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec2 aUV; layout(location = 3) in float aLayer; layout(location = 4) in float aAO;
uniform mat4 uVP; uniform float uTime; out vec3 vPos; out vec3 vN; out vec2 vUV; flat out float vLayer; out float vAO;
void main() { vec3 p = aPos; float L = aLayer; vec3 n = aNrm;
  if (L > 1999.5) { float u = aUV.x; float ph = uTime * 4.2 + p.x * 0.7 + p.y * 0.9; float w = sin(ph - u * 5.0) * 0.16 * u + sin(ph * 1.7 - u * 9.0) * 0.04 * u; p += aNrm * w; n = normalize(aNrm + vec3(0.0, 0.0, 0.0) - cross(aNrm, vec3(0.0, 0.0, 1.0)) * cos(ph - u * 5.0) * 0.8 * u); L -= 1000.0; } // (a flag in the wind: waves run out from the pole)
  vPos = p; vN = n; vUV = aUV; vLayer = L; vAO = aAO; gl_Position = uVP * vec4(p, 1.0); }`;
  const WORLD_FS = `${HEAD}${LIGHT}
uniform sampler2DArray uTex, uNrm, uDress; uniform mediump sampler3D uNoise3; uniform int uPre; uniform float uTime, uWaterL, uBrickL; uniform vec3 uSky;
float vn3(vec3 p) { return texture(uNoise3, p * 0.125).r; } // (the smoke's 32-cubed noise, a lattice every 4 texels: one fetch for the 8 sine hashes it replaced: about 0.4 ms a frame at 1765 x 993 on an Iris Xe) }
in vec3 vPos; in vec3 vN; in vec2 vUV; flat in float vLayer; in float vAO; out vec4 o;
void main() {
  if (uPre == 1) { if (vLayer > 999.5 && texture(uDress, vec3(vUV, vLayer - 1000.0)).a < 0.5) discard; o = vec4(0.0); return; } // (the depth pre-pass)
  vec3 N = normalize(vN); vec3 n = N; vec3 alb; float gloss = 0.0; float cav = 1.0;
  if (vLayer > 999.5) { vec4 d = texture(uDress, vec3(vUV, vLayer - 1000.0)); if (d.a < 0.5) discard; alb = d.rgb; }
  else {
    vec4 A = texture(uTex, vec3(vUV, vLayer)); alb = A.rgb; gloss = A.a; vec4 T4 = texture(uNrm, vec3(vUV, vLayer)); vec3 t = T4.xyz * 2.0 - 1.0; cav = T4.a;
    vec3 Tg = abs(N.z) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(N.y, -N.x, 0.0); vec3 Bg = abs(N.z) > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, -1.0);
    n = normalize(Tg * t.x + Bg * t.y + N * t.z);
    float near = clamp(1.0 - distance(vPos, uEye) / 9.0, 0.0, 1.0); // (up close, a finer grain than the texture's: the stone's own)
    if (near > 0.0) alb *= 1.0 + (vn3(vPos * 23.0) * 0.6 + vn3(vPos * 67.0) * 0.4 - 0.5) * 0.08 * near;
    float big = vn3(vPos * 0.37) * 0.6 + vn3(vPos * 0.11 + 7.0) * 0.4; alb *= (0.84 + 0.32 * big) * mix(vec3(1.0), vec3(1.04, 1.0, 0.94), vn3(vPos * 0.23 + 3.0)); // (wear and dirt that do not repeat with the tile)
    if (abs(N.z) < 0.5 && vLayer < 0.5) { // (old repairs in brick, in patches of the ashlar, set a little back)
      float rp = vn3(vPos * vec3(0.55, 0.55, 0.8) + 21.0) + (vn3(vPos * 4.0) - 0.5) * 0.12; if (rp > 0.73) { vec4 Bk = texture(uTex, vec3(vUV * 1.6, uBrickL)); float e = smoothstep(0.73, 0.75, rp); alb = mix(alb, Bk.rgb * 0.95, e); cav *= mix(1.0, 0.75 + 0.25 * texture(uNrm, vec3(vUV * 1.6, uBrickL)).a, e); } }
    if (N.z > 0.5 && (abs(vLayer - 5.0) < 0.5 || abs(vLayer - 6.0) < 0.5 || abs(vLayer - 13.0) < 0.5)) { // (grass and moss in the joints where few feet go)
      float gp = smoothstep(0.55, 0.7, vn3(vPos * 0.6 + 31.0)) * (1.0 - cav) * 2.2; gp = clamp(gp * (0.6 + 0.8 * vn3(vPos * 31.0)), 0.0, 1.0);
      alb = mix(alb, mix(vec3(0.16, 0.24, 0.08), vec3(0.3, 0.36, 0.14), vn3(vPos * 13.0)), gp); cav = mix(cav, 0.9, gp * 0.6); }
    if (abs(N.z) < 0.5 && vLayer < 2.5) { // (ivy up the stone in patches, thinning upwards; leaves as clumps of noise)
      float pat = vn3(vPos * vec3(0.5, 0.5, 0.16) + 11.0) + (vn3(vPos * vec3(3.0, 3.0, 0.6)) - 0.5) * 0.25 - smoothstep(0.4, 3.6, vPos.z) * 0.3; float leaf = vn3(vPos * 23.0 + 5.0) * 0.6 + vn3(vPos * 53.0) * 0.4;
      float iv = smoothstep(0.66, 0.7, pat) * smoothstep(0.42, 0.52, leaf + (pat - 0.66) * 1.2);
      if (iv > 0.0) { alb = mix(alb, mix(vec3(0.13, 0.2, 0.07), vec3(0.24, 0.32, 0.1), leaf) * (0.8 + 0.4 * vn3(vPos * 7.0)), iv); cav *= 1.0 - 0.25 * iv * (1.0 - leaf); gloss = mix(gloss, 0.3, iv); n = normalize(mix(n, N + vec3(0.0, 0.0, 0.5), iv * 0.5)); }
    }
  }
  if (abs(vLayer - uWaterL) < 0.5) { // water: ripples running, the sky in it (Fresnel), the sun's glint
    vec3 q = vPos * 3.0 + vec3(uTime * 0.35, -uTime * 0.27, uTime * 0.2); float e = 0.08; float h0 = vn3(q) + 0.5 * vn3(q * 2.3 + 5.0);
    vec2 gr = vec2(vn3(q + vec3(e, 0.0, 0.0)) + 0.5 * vn3((q + vec3(e, 0.0, 0.0)) * 2.3 + 5.0) - h0, vn3(q + vec3(0.0, e, 0.0)) + 0.5 * vn3((q + vec3(0.0, e, 0.0)) * 2.3 + 5.0) - h0) / e;
    vec3 wn = abs(N.z) > 0.5 ? normalize(vec3(-gr * 0.06, 1.0)) : normalize(N + vec3(0.0, 0.0, 0.3) * sin(vPos.z * 30.0 + uTime * 12.0)); vec3 V = normalize(uEye - vPos);
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(wn, V), 0.0), 5.0); vec3 R = reflect(-V, wn); vec3 skyc = mix(uHaze, uSky, clamp(R.z * 2.0, 0.0, 1.0));
    float sh = sunShadow(vPos, N); vec3 base = alb * ambAt(vPos, N) * 0.6; float gl = pow(max(dot(R, uSun), 0.0), 220.0) * 6.0 * sh;
    vec3 c = mix(base, skyc, fr * 0.85) + uSunC * gl;
    if (abs(N.z) < 0.5) { float st = 0.5 + 0.5 * sin(vPos.z * 38.0 + uTime * 16.0 + (vPos.x + vPos.y) * 23.0); c = (vec3(0.52, 0.6, 0.62) + 0.32 * st) * (ambAt(vPos, N) * 0.75 + uSunC * 0.9 * sh); } // (a spout: falling, frothing)
    o = vec4(fogged(c, vPos), 1.0); return; }
  vec3 amb = ambAt(vPos, N) * vAO * cav * (0.82 + 0.18 * max(n.z, 0.0) + 0.1 * N.z);
  float ndl = dot(N, uSun) > 0.0 ? max(dot(n, uSun), 0.0) : 0.0; float sh = ndl > 0.0 ? sunShadow(vPos, N) : 0.0;
  vec3 V = normalize(uEye - vPos); vec3 Hh = normalize(uSun + V); float spec = gloss * pow(max(dot(n, Hh), 0.0), mix(12.0, 90.0, gloss)) * (0.3 + 0.7 * gloss) * ndl; // (worn stone, slate, polished cobbles: a sheen)
  float fres = pow(1.0 - max(dot(n, V), 0.0), 5.0) * gloss * 0.25;
  vec3 c = alb * (amb + uSunC * 1.45 * ndl * sh * mix(1.0, cav, 0.5)) + uSunC * spec * sh * 1.2 + amb * fres;
  o = vec4(fogged(c, vPos), 1.0);
}`;
  const MODEL_VS = `${HEAD}
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in float aMat;
layout(location = 3) in vec4 iR0; layout(location = 4) in vec4 iR1; layout(location = 5) in vec4 iR2; layout(location = 6) in vec4 iX; // (per instance: the 3x4 matrix's rows, x the flash)
uniform mat4 uVP; out vec3 vObj; out vec3 vPos; out vec3 vN; flat out int vMat; flat out float vFlash;
void main() { vObj = aPos; vec4 p = vec4(aPos, 1.0); vPos = vec3(dot(iR0, p), dot(iR1, p), dot(iR2, p)); vN = transpose(mat3(iR0.xyz, iR1.xyz, iR2.xyz)) * aNrm; vMat = int(aMat + 0.5); vFlash = iX.x; gl_Position = uVP * vec4(vPos, 1.0); }`;
  // the materials of models.js, the same patterns (an integer hash like its own), each [rgb 0..255, specular, shininess, metal, emissive]
  const MATS_GLSL = () => `${MODELS.MATN.map((n, i) => `#define M_${n} ${i}`).join('\n')}
uniform vec3 uSleeve; uniform sampler2D uBlade; uniform vec2 uBladeCH[33]; uniform float uBladeL; uniform float uTime;
float hsh(int x, int y, int z) { int h = x * 374761393 + y * 668265263 + z * 1274126177; h = (h ^ int(uint(h) >> 13u)) * 1274126177; return float((h ^ int(uint(h) >> 16u)) & 1023) / 1023.0; }
int fl(float v) { return int(floor(v)); }
float tm(float v) { return v - trunc(v); } // (JavaScript's v % 1)
float sn(vec3 q, float s) { q *= s; vec3 i = floor(q); vec3 f = q - i; f = f * f * (3.0 - 2.0 * f); ivec3 c = ivec3(i); // (models.js's sn: the hash eased between lattice points)
  float a = mix(hsh(c.x, c.y, c.z), hsh(c.x + 1, c.y, c.z), f.x); float b = mix(hsh(c.x, c.y + 1, c.z), hsh(c.x + 1, c.y + 1, c.z), f.x);
  float d = mix(hsh(c.x, c.y, c.z + 1), hsh(c.x + 1, c.y, c.z + 1), f.x); float e = mix(hsh(c.x, c.y + 1, c.z + 1), hsh(c.x + 1, c.y + 1, c.z + 1), f.x);
  return mix(mix(a, b, f.y), mix(d, e, f.y), f.z); }
float flick() { return 0.8 + 0.4 * fract(sin(floor(uTime * 30.0) * 91.7) * 43758.5); }
void wood(vec3 p, vec3 base, float k, out vec3 c, out vec4 q) {
  float w = sn(vec3(p.x * 6.0, p.y * 6.0, p.z * 0.6), 9.0); // (the figure: slow, drawn out along the length)
  float ring = p.y * 240.0 * k + p.x * 70.0 + w * 9.0 + sin(p.z * 14.0 + p.y * 40.0) * 2.2;
  float g = smoothstep(0.15, 0.85, abs(fract(ring / 6.2832) * 2.0 - 1.0)); // (early and late wood in soft bands)
  float pore = 1.0 - 0.14 * smoothstep(0.7, 0.9, sn(vec3(p.x, p.y, p.z * 0.2), 700.0));
  c = base * mix(0.62, 1.08, g) * (0.86 + 0.28 * w) * pore; q = vec4(0.6, 42.0, 0.0, 0.0); // (oiled and waxed: a soft gloss)
}
void material(int id, vec3 p, out vec3 c, out vec4 q) {
  float x = p.x; float y = p.y; float z = p.z; q = vec4(0.0); c = vec3(255.0, 0.0, 255.0);
  switch (id) {
    case M_walnut: wood(p, vec3(100.0, 56.0, 34.0), 1.0, c, q); break;
    case M_oak: wood(p, vec3(160.0, 116.0, 72.0), 0.8, c, q); break;
    case M_darkwood: wood(p, vec3(74.0, 48.0, 32.0), 1.2, c, q); break;
    case M_blued: { float b = 0.9 + sn(vec3(x, y, z * 0.15), 600.0) * 0.14; c = vec3(46.0, 48.0, 56.0) * b; q = vec4(1.0, 34.0, 0.55, 0.0); break; }
    case M_steel: { float b = 0.88 + sn(vec3(x, y, z * 0.05), 2200.0) * 0.18; c = vec3(170.0, 174.0, 182.0) * b; q = vec4(1.0, 50.0, 0.8, 0.0); break; }
    case M_iron: { float pit = (0.94 + sn(p, 60.0) * 0.1) * (1.0 - 0.12 * smoothstep(0.7, 0.9, sn(p, 260.0))); c = vec3(104.0, 100.0, 96.0) * pit; q = vec4(0.7, 22.0, 0.55, 0.0); break; }
    case M_black: c = vec3(30.0, 30.0, 34.0); q = vec4(0.5, 30.0, 0.3, 0.0); break;
    case M_brass: { float b = 0.92 + sn(vec3(x, y, z * 0.3), 500.0) * 0.12; c = vec3(222.0, 170.0, 74.0) * b; q = vec4(1.0, 30.0, 1.0, 0.0); break; }
    case M_glove: { float b = 0.85 + sn(p, 500.0) * 0.2 + 0.08 * sn(p, 2400.0); c = vec3(84.0, 60.0, 42.0) * b; q = vec4(0.55, 24.0, 0.0, 0.0); break; } // (oiled leather)
    case M_olive: { float b = 0.9 + sn(p, 500.0) * 0.12; c = vec3(80.0, 88.0, 60.0) * b; q = vec4(0.3, 12.0, 0.0, 0.0); break; }
    case M_cuff: { float b = 0.86 + sn(p, 400.0) * 0.18; c = vec3(58.0, 40.0, 30.0) * b; q = vec4(0.45, 18.0, 0.0, 0.0); break; } // (darker leather)
    case M_sleeve: { float rib = 0.93 + 0.07 * smoothstep(0.2, 0.8, abs(fract((x - z) * 160.0) * 2.0 - 1.0)); float n = 0.9 + sn(p, 300.0) * 0.16; c = uSleeve * rib * n * 0.92; q = vec4(0.06, 5.0, 0.0, 0.0); break; } // (wool, finely ribbed)
    case M_mail: { float r = ((fl(x * 420.0) + fl(y * 420.0) + fl(z * 420.0)) & 1) != 0 ? 1.12 : 0.78; c = vec3(132.0, 136.0, 146.0) * r; q = vec4(0.9, 24.0, 0.6, 0.0); break; }
    case M_horn: { float s = sin(z * 90.0 + sin(y * 300.0) * 2.0) > 0.7 ? 0.7 : 1.0; c = vec3(218.0, 204.0, 168.0) * s; q = vec4(0.6, 30.0, 0.0, 0.0); break; }
    case M_cord: { float s = abs(fract(z * 120.0 + atan(y, x) / 6.283) - 0.5) < 0.12 ? 0.66 : 1.0; c = vec3(74.0, 50.0, 34.0) * s; q = vec4(0.15, 8.0, 0.0, 0.0); break; }
    case M_string: c = vec3(228.0, 218.0, 186.0); q = vec4(0.1, 6.0, 0.0, 0.0); break;
    case M_glow: c = vec3(255.0, 140.0, 40.0) * flick(); q = vec4(0.0, 1.0, 0.0, 1.0); break;
    case M_lens: c = vec3(40.0, 70.0, 120.0); q = vec4(1.4, 80.0, 0.0, 0.0); break;
    case M_glassb: c = vec3(90.0, 140.0, 210.0); q = vec4(1.2, 60.0, 0.2, 0.0); break;
    case M_glassg: c = vec3(70.0, 150.0, 90.0); q = vec4(1.2, 60.0, 0.2, 0.0); break;
    case M_clay: { float b = 0.9 + hsh(fl(x * 300.0), fl(y * 300.0), fl(z * 300.0)) * 0.15; c = vec3(176.0, 92.0, 54.0) * b; q = vec4(0.15, 8.0, 0.0, 0.0); break; }
    case M_quilt: { float st = abs(tm(y * 30.0)) < 0.1 || abs(tm(z * 30.0 + 50.0)) < 0.1 ? 0.7 : 1.0; c = vec3(214.0, 196.0, 156.0) * st; q = vec4(0.08, 6.0, 0.0, 0.0); break; }
    case M_tabardDef: { bool cr = abs(x) < 0.03 || abs(y - 0.28) < 0.03; float w = 0.92 + hsh(fl(x * 300.0), fl(y * 300.0), 1) * 0.12; c = (cr ? vec3(236.0, 236.0, 230.0) : vec3(50.0, 78.0, 176.0)) * w; q = vec4(0.1, 6.0, 0.0, 0.0); break; }
    case M_tabardAtt: { bool ch = abs(y - 0.2 - (0.12 - abs(x)) * 0.9) < 0.028; float w = 0.92 + hsh(fl(x * 300.0), fl(y * 300.0), 2) * 0.12; if (ch) { c = vec3(232.0, 190.0, 70.0) * w; q = vec4(0.4, 20.0, 0.4, 0.0); } else { c = vec3(160.0, 40.0, 34.0) * w; q = vec4(0.1, 6.0, 0.0, 0.0); } break; }
    case M_hose: { float w = 0.9 + hsh(fl(x * 500.0), fl(y * 500.0), fl(z * 500.0)) * 0.15; c = vec3(84.0, 66.0, 52.0) * w; q = vec4(0.05, 4.0, 0.0, 0.0); break; }
    case M_boot: { float w = 0.9 + hsh(fl(x * 600.0), fl(y * 600.0), fl(z * 600.0)) * 0.12; c = vec3(52.0, 38.0, 28.0) * w; q = vec4(0.4, 14.0, 0.0, 0.0); break; }
    case M_skin: c = vec3(222.0, 170.0, 132.0); q = vec4(0.2, 10.0, 0.0, 0.0); break;
    case M_staves: { float a = atan(z, x); bool seam = abs(fract(a / 6.2832 * 18.0 + 100.0) - 0.5) > 0.44; float w = 0.88 + hsh(fl(a * 3.0), fl(y * 40.0), 3) * 0.2; c = (seam ? vec3(70.0, 44.0, 26.0) : vec3(142.0, 92.0, 50.0)) * w; q = vec4(0.2, 10.0, 0.0, 0.0); break; }
    case M_straw: { float w = 0.75 + hsh(fl(x * 120.0), fl(y * 400.0), fl(z * 120.0)) * 0.4; c = vec3(222.0, 188.0, 96.0) * w; q = vec4(0.05, 4.0, 0.0, 0.0); break; }
    case M_stone: { int row = fl(y * 9.0); bool joint = tm(y * 9.0) < 0.12 || fract(atan(z, x) * 2.0 + float(row) * 0.7 + 50.0) < 0.08; float w = 0.85 + hsh(row, fl(atan(z, x) * 2.0), 4) * 0.25; c = (joint ? vec3(90.0, 86.0, 80.0) : vec3(170.0, 162.0, 150.0)) * w; q = vec4(0.1, 6.0, 0.0, 0.0); break; }
    case M_leaf: { float w = 0.6 + hsh(fl(x * 30.0), fl(y * 30.0), fl(z * 30.0)) * 0.55; c = vec3(58.0, 116.0, 46.0) * w; q = vec4(0.15, 6.0, 0.0, 0.0); break; }
    case M_bark: { float w = 0.7 + abs(sin(atan(z, x) * 7.0 + y * 3.0)) * 0.35; c = vec3(96.0, 72.0, 50.0) * w; q = vec4(0.05, 4.0, 0.0, 0.0); break; }
    case M_shingle: { float w = (((fl(z * 14.0) + fl(x * 14.0)) & 1) != 0 ? 0.85 : 1.05) * (0.9 + hsh(fl(x * 14.0), fl(z * 14.0), 5) * 0.15); c = vec3(132.0, 70.0, 50.0) * w; q = vec4(0.15, 8.0, 0.0, 0.0); break; }
    case M_keg: { bool band = abs(y - 0.06) < 0.012 || abs(y - 0.26) < 0.012; float a = atan(z, x); bool seam = abs(fract(a / 6.2832 * 14.0 + 100.0) - 0.5) > 0.44; c = band ? vec3(60.0, 60.0, 66.0) : seam ? vec3(54.0, 36.0, 22.0) : vec3(104.0, 66.0, 38.0); q = vec4(band ? 0.8 : 0.15, 18.0, band ? 0.5 : 0.0, 0.0); break; }
    case M_canvas: { float w = 0.9 + hsh(fl(x * 200.0), fl(y * 200.0), fl(z * 200.0)) * 0.1; bool st = abs(fract(atan(z, x) / 6.2832 * 16.0 + 100.0) - 0.5) < 0.25; c = (st ? vec3(168.0, 46.0, 38.0) : vec3(226.0, 214.0, 182.0)) * w * (0.9 + 0.1 * sn(p, 6.0)); q = vec4(0.08, 6.0, 0.0, 0.0); break; }
    case M_awning: { bool st = (int(floor((x + z) * 4.0 + 100.0)) & 1) != 0; c = (st ? vec3(176.0, 52.0, 40.0) : vec3(228.0, 216.0, 186.0)) * (0.9 + 0.12 * sn(p, 40.0)); q = vec4(0.08, 6.0, 0.0, 0.0); break; }
    case M_burlap: { float w = 0.85 + sn(p, 300.0) * 0.2; float weave = 0.92 + 0.08 * step(0.5, fract(x * 220.0 + z * 220.0)); c = vec3(164.0, 136.0, 96.0) * w * weave; q = vec4(0.04, 4.0, 0.0, 0.0); break; }
    case M_water: { float r = sn(vec3(x * 3.0 + uTime * 0.4, y, z * 3.0 - uTime * 0.3), 12.0); c = vec3(42.0, 66.0, 62.0) * (0.8 + 0.4 * r); q = vec4(1.6, 90.0, 0.3, 0.0); break; }
    case M_spark: c = vec3(255.0, 220.0, 120.0) * flick(); q = vec4(0.0, 1.0, 0.0, 1.0); break;
    case M_blade: { // the knife's finish (a baked picture: u along the blade, v across from the edge), its curve and width from a table
      float u = clamp((z - 0.05) / uBladeL, 0.0, 1.0); float k = u * 32.0; int i = int(floor(k)); vec2 ch = mix(uBladeCH[i], uBladeCH[min(i + 1, 32)], fract(k));
      float h = max(ch.y, 0.001); float v = clamp((y - ch.x + h) / (2.0 * h), 0.0, 1.0); c = texture(uBlade, vec2(u, v)).rgb * 255.0; q = vec4(1.3, 70.0, 0.75, 0.0); break; }
  }
}`;
  const MODEL_FS = () => `${HEAD}${LIGHT}${MATS_GLSL()}
uniform int uMode; uniform vec3 uAmbV, uKey, uKeyC, uUp, uRim;
in vec3 vObj; in vec3 vPos; in vec3 vN; flat in int vMat; flat in float vFlash; out vec4 o;
void main() { // (models.js's light: a wrapped key light, the room's light, a rim, sky and ground in the metals; in the world the sun's shadow)
  vec3 col; vec4 q; material(vMat, vObj, col, q); vec3 c;
  if (q.w > 0.5) c = col;
  else {
    vec3 n = normalize(vN); vec3 V = normalize(vPos - uEye); float nv = dot(n, V); if (nv > 0.0) { n = -n; nv = -nv; }
    float kk = 1.0; vec3 A = uAmbV;
    if (uMode == 0) { kk = 0.12 + 0.88 * sunShadow(vPos, n); A = min(ambAt(vPos, n) * 0.8, vec3(1.4)); } else kk = 0.8;
    float dif = max(0.0, dot(n, uKey) * 0.75 + 0.25) * kk; float rim = max(0.0, dot(n, uRim)) * 0.35;
    vec3 h = normalize(uKey - V); float qq = 1.0 - (1.0 - dot(n, h)) * q.y * 0.25; float sp = qq > 0.0 ? qq * qq * qq * qq * q.x * kk : 0.0;
    float rdy = dot(V - 2.0 * nv * n, uUp); float env = rdy > 0.0 ? 150.0 + 105.0 * rdy : 120.0 + 60.0 * rdy;
    vec3 L = A * (uMode == 0 ? 0.5 : 0.36) + dif * uKeyC + rim * A; float e = q.z * 0.55; float ek = env / 255.0 * e * 1.6 * min(1.0, dot(uKeyC, vec3(0.4)) + 0.25); // (the key the hour's sun or moon)
    c = col * (L * (1.0 - e) + ek + vFlash * vec3(0.6, 0.4, 0.15)) + sp * (q.z > 0.0 ? col * 1.4 : vec3(200.0));
  }
  c /= 255.0; if (uMode == 0) c = fogged(c, vPos);
  o = vec4(c, 1.0);
}`;
  const SHADOW_VS = `${HEAD}
layout(location = 0) in vec3 aPos; uniform mat4 uSunVP, uModel;
void main() { gl_Position = uSunVP * uModel * vec4(aPos, 1.0); }`;
  /* The men of siege_men.py (men.bin): two bones a vertex, each man's ten skinning matrices and his flash a row of uBones
     (31 texels: three rows a bone, then the flash), one instanced draw a side. vObj is the vertex about its first bone's
     rest origin, the frame models.js's parts painted their patterns in. */
  const SKIN_HEAD = `layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec4 aSkin;
uniform highp sampler2D uBones; uniform int uBase; uniform float uPosK;
vec4 R0, R1, R2; vec3 pos;
void skin() { int row = uBase + gl_InstanceID; int b0 = int(aSkin.x + 0.5) * 3; int b1 = int(aSkin.y + 0.5) * 3; float w = aSkin.z / 255.0;
  R0 = mix(texelFetch(uBones, ivec2(b1, row), 0), texelFetch(uBones, ivec2(b0, row), 0), w);
  R1 = mix(texelFetch(uBones, ivec2(b1 + 1, row), 0), texelFetch(uBones, ivec2(b0 + 1, row), 0), w);
  R2 = mix(texelFetch(uBones, ivec2(b1 + 2, row), 0), texelFetch(uBones, ivec2(b0 + 2, row), 0), w);
  vec4 p = vec4(aPos * uPosK, 1.0); pos = vec3(dot(R0, p), dot(R1, p), dot(R2, p)); }`;
  const SKIN_VS = `${HEAD}${SKIN_HEAD}
uniform mat4 uVP; uniform vec3 uOrig[10]; out vec3 vObj; out vec3 vPos; out vec3 vN; flat out int vMat; flat out float vFlash;
void main() { skin(); vPos = pos; vN = transpose(mat3(R0.xyz, R1.xyz, R2.xyz)) * aNrm; vObj = aPos * uPosK - uOrig[int(aSkin.x + 0.5)]; vMat = int(aSkin.w + 0.5);
  vFlash = texelFetch(uBones, ivec2(30, uBase + gl_InstanceID), 0).x; gl_Position = uVP * vec4(vPos, 1.0); }`;
  const SKIN_SHADOW_VS = `${HEAD}${SKIN_HEAD}
uniform mat4 uSunVP; void main() { skin(); gl_Position = uSunVP * vec4(pos, 1.0); }`;
  const SHADOW_I_VS = `${HEAD}
layout(location = 0) in vec3 aPos; layout(location = 3) in vec4 iR0; layout(location = 4) in vec4 iR1; layout(location = 5) in vec4 iR2; uniform mat4 uSunVP;
void main() { vec4 p = vec4(aPos, 1.0); gl_Position = uSunVP * vec4(dot(iR0, p), dot(iR1, p), dot(iR2, p), 1.0); }`;
  const SHADOW_FS = `${HEAD}void main() {}`;
  const FULL_VS = `${HEAD}
out vec2 vP; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vP = p; gl_Position = vec4(p, 0.0, 1.0); }`;
  const SKY_FS = `${HEAD}
uniform vec3 uF, uR, uU, uSun, uSky, uHaze, uSunC; uniform float uT; uniform sampler2D uClouds; in vec2 vP; out vec4 o;
float hh(float i) { return fract(sin(i * 127.1) * 43758.5453); }
float vn2(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); float b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5453); float d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5453); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float hn(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hh(mod(i, 1000.0)), hh(mod(i + 1.0, 1000.0)), f); }
void main() {
  vec3 d = normalize(uF + vP.x * uR + vP.y * uU); float e = d.z;
  vec3 base = mix(uHaze, uSky, clamp(e * 2.2, 0.0, 1.0));
  float cl = e > 0.0 ? texture(uClouds, vec2(atan(d.y, d.x) / 6.2831853, clamp(e * 1.8, 0.0, 0.98))).r * (1.0 - smoothstep(0.32, 0.54, e)) : 0.0; // (the band thins towards the zenith)
  float night = 1.0 - smoothstep(0.15, 0.4, uSky.b); vec3 st = floor(d * 420.0); // (stars, when the sky is dark: one cell in 600 lit)
  base += night * step(0.9983, fract(sin(dot(st, vec3(12.99, 78.23, 37.72))) * 43758.55)) * smoothstep(0.05, 0.3, e) * 0.8;
  vec3 c = base + (min(vec3(0.973, 0.973, 0.988), uHaze * 1.16 + uSunC * 0.1) - base) * cl * 0.9; // (clouds the haze's light: white by day, slate at night)
  float sd = max(dot(d, uSun), 0.0); c += uSunC * 0.36 * pow(sd, 48.0);
  float low = 1.0 - smoothstep(0.1, 0.6, uSun.z); c += uSunC * low * (0.55 * pow(max(dot(normalize(d.xy), normalize(uSun.xy)), 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.35, e)) + 0.3 * pow(sd, 8.0)); // (a low sun: the sky about it glows) if (sd > 0.9993) c = vec3(1.0, 0.98, 0.9);
  c = mix(c, vec3(0.86, 0.88, 0.94), night * smoothstep(0.99955, 0.9997, sd)); // (the moon)
  // the country round the castle: two ridges of hills, the far one lost in the haze, a wood on the near one
  float az = atan(d.y, d.x);
  for (int k = 0; k < 2; k++) { // (smoke beyond the hills: a village burning; it rises, leans a little with the wind, spreads and thins)
    float a0 = k == 0 ? 0.95 : 1.6; float h = e - 0.02; if (h < 0.0 || h > 0.55) continue;
    float ac = a0 + h * 0.35 + 0.015 * sin(uT * 0.2 + h * 7.0); float w = 0.012 + h * 0.22; float u = (az - ac) / w; if (abs(u) > 1.3) continue;
    vec2 q = vec2(u * 1.6, h * 16.0 - uT * 0.22 + float(k) * 9.0); float den = vn2(q) * 0.55 + vn2(q * 2.1 + 3.0) * 0.3 + vn2(q * 4.3 + 7.0) * 0.15;
    den = smoothstep(0.35, 0.75, den + 0.35 * (1.0 - u * u)) * (1.0 - smoothstep(0.75, 1.25, abs(u))) * (1.0 - smoothstep(0.25, 0.55, h));
    c = mix(c, mix(vec3(0.22, 0.2, 0.19), mix(uHaze, vec3(0.5), 0.3), smoothstep(0.0, 0.45, h)), den * 0.8); }
  float r1 = 0.03 + 0.035 * hn(az * 3.0) + 0.012 * hn(az * 11.0 + 4.0); float r2 = 0.008 + 0.03 * hn(az * 5.0 + 9.0) + 0.008 * hn(az * 23.0 + 2.0) + 0.006 * hn(az * 60.0);
  if (e < r1) c = mix(uHaze, vec3(0.52, 0.58, 0.6), 0.35);
  if (e < r2) c = mix(uHaze, vec3(0.3, 0.38, 0.26) * (0.85 + 0.3 * hn(az * 140.0)), 0.55);

  o = vec4(e < 0.0 ? uHaze : c, 1.0);
}`;
  const BB_VS = `${HEAD}
layout(location = 0) in vec3 aPos; layout(location = 1) in vec2 aUV; layout(location = 2) in vec4 aCol; layout(location = 3) in float aKind;
uniform mat4 uVP; out vec2 vUV; out vec4 vCol; flat out int vKind;
void main() { vUV = aUV; vCol = aCol; vKind = int(aKind + 0.5); gl_Position = uVP * vec4(aPos, 1.0); }`;
  // (premultiplied: an alpha of 0 adds light, so one blending serves smoke, flames and marks)
  const BB_FS = `${HEAD}
uniform float uTime; in vec2 vUV; in vec4 vCol; flat in int vKind; out vec4 o;
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vUV; float r = length(p); vec4 c = vec4(0.0);
  if (vKind == 8) { float fl = sin(uTime * 9.0 + vCol.a * 6.28); float wing = abs(p.y - (0.15 + 0.45 * fl) * abs(p.x) + 0.1 * (1.0 - abs(p.x)) * fl * 0.0) - (0.16 - 0.1 * abs(p.x)); float body = length(p * vec2(2.6, 3.4)) - 0.55;
    float k = 1.0 - smoothstep(-0.04, 0.04, min(wing, body)); k *= step(abs(p.x), 1.0); o = vec4(vCol.rgb * k, k); return; } // (a crow, far: a dark V beating)
  if (vKind == 0) { float a = vCol.a * smoothstep(1.0, 0.15, r) * (0.75 + 0.25 * vn(p * 2.5 + vCol.rg * 40.0)); c = vec4(vCol.rgb * a, a); } // (smoke, a puff)
  else if (vKind == 1) { // a flame: a tongue licking up
    float fk = vn(vec2(p.x * 3.0 + vCol.a * 7.0, p.y * 2.2 - uTime * 7.0)); float s = length(vec2(p.x * 1.7, (p.y + 0.45) * 0.85)) + max(0.0, p.y + 0.45) * 0.3 - fk * 0.38;
    float k = smoothstep(0.78, 0.22, s); vec3 col = mix(vec3(0.85, 0.22, 0.05), vec3(1.0, 0.95, 0.7), smoothstep(0.35, 0.95, k)); c = vec4(col * k * 1.3, 0.0); }
  else if (vKind == 2) { float k = smoothstep(1.0, 0.55, r); c = vec4(vCol.rgb * k, vCol.a * k); } // (a spark, a drop, a chip)
  else if (vKind == 3) { float k = (1.0 - abs(p.y)) * vCol.a; c = vec4(vCol.rgb * k, 0.0); } // (a trail)
  else if (vKind == 7) { float k = smoothstep(-1.0, 1.0, p.x) * vCol.a; c = vec4(vCol.rgb * k, k * 0.5); } // (a blade's smear: brightest at the tip)
  else if (vKind == 4) { float k = smoothstep(1.0, 0.75, r); float core = smoothstep(0.6, 0.35, r); c = vec4(0.0, 0.0, 0.0, k * (0.45 + 0.5 * core)); } // (a hole)
  else if (vKind == 5) { float nn = vn(p * 3.0 + vCol.a * 17.0); float k = smoothstep(0.92, 0.62, r + (nn - 0.5) * 0.55); c = vec4(vec3(0.4, 0.02, 0.03) * k * 0.85, k * 0.85); } // (blood)
  else if (vKind == 6) { float an = atan(p.y, p.x); float ray = 0.45 + 0.55 * abs(sin(an * 3.5 + vCol.a * 6.0)); float k = smoothstep(max(0.3, ray), 0.0, r); // (the muzzle's flash)
    vec3 col = mix(vec3(0.98, 0.55, 0.16), vec3(1.0, 1.0, 0.92), smoothstep(0.25, 0.9, k)); c = vec4(col * k * 1.4, 0.0); }
  if (c.r + c.g + c.b + c.a < 0.004) discard;
  o = c;
}`;
  // the smoke: a ray from the eye through its volume (a 3D texture) to whatever stands behind it (the depth), wisps from noise
  const SMOKE_FS = `${HEAD}precision highp sampler3D;
uniform sampler3D uSmoke, uNoise; uniform sampler2D uDepth; uniform vec3 uMin, uMax, uSize, uEye, uF, uR, uU; uniform float uNear, uFar, uTime; in vec2 vP; out vec4 o;
void main() {
  vec3 dr = uF + vP.x * uR + vP.y * uU; float k = 1.0 / length(dr); vec3 d = dr * k; // (k: the ray's share of the forward way)
  vec3 inv = 1.0 / d; vec3 a = (uMin - uEye) * inv; vec3 b = (uMax - uEye) * inv; vec3 lo = min(a, b); vec3 hi = max(a, b);
  float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)); float t1 = min(min(hi.x, hi.y), hi.z);
  float zd = texelFetch(uDepth, ivec2(gl_FragCoord.xy * 2.0), 0).r * 2.0 - 1.0; /* (drawn at half size) */ float vz = 2.0 * uNear * uFar / (uFar + uNear - zd * (uFar - uNear));
  t1 = min(t1, vz / k); if (t1 <= t0) discard;
  float t = t0 + 0.12 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); float T = 1.0; vec3 c = vec3(0.0);
  for (int i = 0; i < 140; i++) {
    if (t > t1 || T < 0.015) break; vec3 p = uEye + d * t; float den = texture(uSmoke, p / uSize).r; float st = 0.17;
    if (den > 0.002) {
      st = 0.075; float n = texture(uNoise, p * 0.45 + vec3(uTime * 0.03, 0.0, uTime * 0.05)).r * 0.6 + texture(uNoise, p * 1.4 - vec3(0.0, uTime * 0.04, 0.0)).r * 0.4;
      float dd = clamp(den * (0.3 + n * 1.35) - 0.16, 0.0, 1.0); float al = 1.0 - exp(-dd * 9.0 * st);
      float lit = 0.56 + 0.4 * clamp((p.z - uMin.z) / 2.2, 0.0, 1.0) + 0.22 * (n - 0.5);
      c += T * al * vec3(0.75, 0.76, 0.79) * lit; T *= 1.0 - al;
    }
    t += st;
  }
  o = vec4(c, 1.0 - T);
}`;
  const UP_FS = `${HEAD}uniform sampler2D uHalf; in vec2 vP; out vec4 o; void main() { o = texture(uHalf, vP * 0.5 + 0.5); }`;
  const POST_FS = `${HEAD}
uniform sampler2D uImg, uSnap; uniform float uFlash, uSnapK, uHurt, uDead, uScope; uniform vec2 uRes; in vec2 vP; out vec4 o;
void main() {
  vec2 uv = vP * 0.5 + 0.5; vec3 c = texture(uImg, uv).rgb;
  if (uSnapK > 0.0) c = mix(c, texture(uSnap, uv).rgb, uSnapK); // (blinded: the picture of that moment burnt in)
  c = mix(c, vec3(1.0), uFlash);
  if (uHurt > 0.0) { float e = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0; if (e > 0.7) { float m = uHurt * (e - 0.7) / 0.3; c = vec3(c.r + (0.82 - c.r) * m * 0.7, c.g * (1.0 - m * 0.6), c.b * (1.0 - m * 0.6)); } }
  if (uDead > 0.0) { float m = (c.r + c.g + c.b) / 3.0; c = vec3(m * 0.8, m * 0.75, m * 0.7); }
  if (uScope > 0.0) { vec2 d = (uv - 0.5) * uRes; float rr = length(d) / uRes.y; float px = uRes.y / 540.0;
    if (rr > 0.47) c = vec3(0.024, 0.024, 0.03); else if (rr > 0.455) c = vec3(0.69, 0.53, 0.22); else if (abs(d.x) < px || abs(d.y) < px) c = vec3(0.06); }
  o = vec4(c, 1.0);
}`;

  /* ---- the renderer ---- */
  /** A renderer on canvas, or null where WebGL2 is not to be had. o.keep: the picture kept after it is shown (for screenshots in the tests). */
  function create(canvas, o = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.keep });
    if (!gl) return null;
    let S = null; // (everything made on the card: made again if the context is lost and given back)
    let lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; S = null; init(); });

    function init() {
      const P = {
        world: U.program(gl, WORLD_VS, WORLD_FS), model: U.program(gl, MODEL_VS, MODEL_FS()), shadow: U.program(gl, SHADOW_VS, SHADOW_FS), shadowI: U.program(gl, SHADOW_I_VS, SHADOW_FS), skin: U.program(gl, SKIN_VS, MODEL_FS()), skinShadow: U.program(gl, SKIN_SHADOW_VS, SHADOW_FS),
        sky: U.program(gl, FULL_VS, SKY_FS), bb: U.program(gl, BB_VS, BB_FS), post: U.program(gl, FULL_VS, POST_FS), smoke: U.program(gl, FULL_VS, SMOKE_FS), up: U.program(gl, FULL_VS, UP_FS),
      };
      // the textures: each name the map uses (and the roofs' shingles), then the walls' dressings
      const names = [...new Set([...Object.values(M.LEGEND).flatMap((L) => [L.top, L.side, L.ceil || 'oakPlanks']), ...Object.values(M.DECOR).map((d) => d.split('+')[0]), 'shingles', 'oakPlanks'])];
      const lay = Object.fromEntries(names.map((n) => [n, Math.max(0, MATS.NAMES.indexOf(n))]));
      const dress = [...new Set([...FLAGS, ...Object.values(M.DECOR).map((d) => d.split('+')[1]), 'slit'])]; const dlay = Object.fromEntries(dress.map((n, i) => [n, i]));
      const { tex, nrm } = paintMaterials(gl, o.texSize || 1024, FULL_VS);
      const dressTex = U.arrayTexture(gl, T, DH, dress.map(dressing), { clamp: true, aniso: 8 });
      const verts = buildWorld((n) => lay[n] ?? 0, (n) => dlay[n] ?? 0);
      const world = U.vertexArray(gl, verts, [[0, 3], [1, 3], [2, 2], [3, 1], [4, 1]]); world.n = verts.length / 10;
      const cl = clouds(); const cloudTex = U.texture(gl, cl.w, cl.h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cl.a, gl.LINEAR, gl.REPEAT);
      // the sun's shadow map: depth only, compared in the lookup
      const SM = 2048; const shadowTex = U.texture(gl, SM, SM, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      const shadowFB = U.framebuffer(gl, [[gl.DEPTH_ATTACHMENT, shadowTex]]);
      const bladeTex = U.texture(gl, 64, 64, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
      const empty = gl.createVertexArray();
      const NZ = 32; const nz = new Uint8Array(NZ * NZ * NZ); const hz = (i, j, k) => { const v = Math.sin(((i % NZ) + NZ) % NZ * 127.1 + (((j % NZ) + NZ) % NZ) * 311.7 + (((k % NZ) + NZ) % NZ) * 74.7) * 43758.5453; return v - Math.floor(v); };
      for (let k = 0; k < NZ; k += 1) for (let j = 0; j < NZ; j += 1) for (let i = 0; i < NZ; i += 1) { let v = 0; let amp = 0.5; for (let o = 1; o <= 4; o *= 2) { const f = (x) => x * o / 4; const xi = Math.floor(f(i)); const yi = Math.floor(f(j)); const zi = Math.floor(f(k)); const fx = f(i) - xi; const fy = f(j) - yi; const fz = f(k) - zi;
        const w = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t); const s2 = (dz) => w(w(hz(xi, yi, zi + dz), hz(xi + 1, yi, zi + dz), fx), w(hz(xi, yi + 1, zi + dz), hz(xi + 1, yi + 1, zi + dz), fx), fy); v += w(s2(0), s2(1), fz) * amp; amp /= 2; } nz[(k * NZ + j) * NZ + i] = Math.min(255, v * 290); }
      const noiseTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, noiseTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, NZ, NZ, NZ, 0, gl.RED, gl.UNSIGNED_BYTE, nz); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach((w) => gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT)); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const bbBuf = U.vertexArray(gl, new Float32Array(60), [[0, 3], [1, 2], [2, 4], [3, 1]], gl.DYNAMIC_DRAW);
      // the fixed units: 0 textures, 1 relief, 2 dressings, 3 light grid, 4 shadow, 5 blade, 6 clouds, 7 picture, 8 burnt-in picture
      P.world.use(); gl.uniform1f(P.world.u.uWaterL, MATS.NAMES.indexOf('water')); gl.uniform1f(P.world.u.uBrickL, MATS.NAMES.indexOf('brickRunning')); gl.uniform1i(P.world.u.uNoise3, 10); gl.uniform1i(P.world.u.uTex, 0); gl.uniform1i(P.world.u.uNrm, 1); gl.uniform1i(P.world.u.uDress, 2); gl.uniform1i(P.world.u.uLight, 3); gl.uniform1i(P.world.u.uShadow, 4);
      [P.model, P.skin].forEach((Q) => { Q.use(); gl.uniform1i(Q.u.uLight, 3); gl.uniform1i(Q.u.uShadow, 4); gl.uniform1i(Q.u.uBlade, 5); });
      P.skin.use(); gl.uniform1i(P.skin.u.uBones, 13); P.skinShadow.use(); gl.uniform1i(P.skinShadow.u.uBones, 13); loadMen(P);
      P.sky.use(); gl.uniform1i(P.sky.u.uClouds, 6); P.post.use(); gl.uniform1i(P.post.u.uImg, 7); gl.uniform1i(P.post.u.uSnap, 8);
      P.up.use(); gl.uniform1i(P.up.u.uHalf, 12); P.smoke.use(); gl.uniform1i(P.smoke.u.uSmoke, 9); gl.uniform1i(P.smoke.u.uNoise, 10); gl.uniform1i(P.smoke.u.uDepth, 11);
      S = { P, tex, nrm, dressTex, world, cloudTex, SM, shadowTex, shadowFB, bladeTex, bladeOf: null, empty, bbBuf, noiseTex, smokeTex: null, smokePrev: null, parts: new WeakMap(), lightTex: null, lw: 0, lh: 0, W: 0, H: 0,
        samples: Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) };
    }
    /** The targets at the picture's size: four samples a pixel, the picture resolved, the copy kept when blinded. */
    function resize(W, H) {
      ['msFB', 'resFB', 'snapFB', 'depFB'].forEach((k) => S[k] && gl.deleteFramebuffer(S[k])); ['msColor', 'msDepth'].forEach((k) => S[k] && gl.deleteRenderbuffer(S[k])); ['resTex', 'snapTex', 'depTex', 'halfTex'].forEach((k) => S[k] && gl.deleteTexture(S[k])); if (S.halfFB) gl.deleteFramebuffer(S.halfFB);
      S.hw = Math.ceil(W / 2); S.hh = Math.ceil(H / 2); S.halfTex = U.texture(gl, S.hw, S.hh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR); S.halfFB = U.framebuffer(gl, [[gl.COLOR_ATTACHMENT0, S.halfTex]]);
      S.depTex = U.texture(gl, W, H, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST); S.depFB = U.framebuffer(gl, [[gl.DEPTH_ATTACHMENT, S.depTex]]);
      S.msColor = U.renderbuffer(gl, S.samples, gl.RGBA8, W, H); S.msDepth = U.renderbuffer(gl, S.samples, gl.DEPTH_COMPONENT24, W, H);
      S.msFB = U.framebuffer(gl, [[gl.COLOR_ATTACHMENT0, S.msColor], [gl.DEPTH_ATTACHMENT, S.msDepth]]);
      S.resTex = U.texture(gl, W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR); S.resFB = U.framebuffer(gl, [[gl.COLOR_ATTACHMENT0, S.resTex]]);
      S.snapTex = U.texture(gl, W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR); S.snapFB = U.framebuffer(gl, [[gl.COLOR_ATTACHMENT0, S.snapTex]]);
      S.W = W; S.H = H;
    }
    /** A part's triangles on the card, once: per vertex its position, normal, material. */
    function partVAO(part) {
      let v = S.parts.get(part); if (v) return v;
      const n = part.n * 3; const d = new Float32Array(n * 7);
      for (let i = 0; i < n; i += 1) { const o = i * 7; d[o] = part.P[i * 3]; d[o + 1] = part.P[i * 3 + 1]; d[o + 2] = part.P[i * 3 + 2]; d[o + 3] = part.N[i * 3]; d[o + 4] = part.N[i * 3 + 1]; d[o + 5] = part.N[i * 3 + 2]; d[o + 6] = part.M[Math.floor(i / 3)]; }
      v = U.vertexArray(gl, d, [[0, 3], [1, 3], [2, 1]]); v.n = n; S.parts.set(part, v);
      gl.bindVertexArray(v.vao); for (let k = 0; k < 4; k += 1) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribDivisor(3 + k, 1); } gl.bindVertexArray(null); return v;
    }
    /** men.bin (siege_men.py): a vertex array a side, the bones' texture; until it comes (or if it never does) models.js's
        own parts stand in. */
    let men = null; const MAXMEN = 64; const boneData = new Float32Array(31 * 4 * MAXMEN);
    function loadMen(P) {
      men = null; if (!SELF) return;
      fetch(new URL('../men.bin', SELF)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => {
        if (lost) return; const n = new DataView(ab).getUint32(0, true); const J = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))); const at = 4 + n;
        const remap = J.mats.map((k) => Math.max(0, MODELS.MATN.indexOf(k))); const out = { origins: new Float32Array(J.origins.flat()), posK: J.posK };
        Object.entries(J.meshes).forEach(([team, m]) => {
          const v = new Uint8Array(ab.slice(at + m.vo, at + m.vo + m.nv * 16)); for (let i = 0; i < m.nv; i += 1) v[i * 16 + 13] = remap[v[i * 16 + 13]];
          const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 6);
          gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 16, 10);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ab, at + m.io, m.ni), gl.STATIC_DRAW); gl.bindVertexArray(null);
          out[team] = { vao, ni: m.ni };
        });
        out.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, out.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 31, MAXMEN);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        [P.skin, P.skinShadow].forEach((Q) => { Q.use(); gl.uniform1f(Q.u.uPosK, out.posK); if (Q.u.uOrig) gl.uniform3fv(Q.u.uOrig, out.origins); });
        men = out;
      }).catch((e) => { men = null; console.warn("siege: men.bin", e); });
    }
    /** The men's rows: each bone's matrix times its rest origin's inverse (a translation), then the flash. */
    function packMen(recs) {
      const order = ['att', 'def']; const runs = []; let row = 0; const O = men.origins; const d = boneData;
      order.forEach((team) => { const r0 = row;
        for (let i = 0; i < recs.length && row < MAXMEN; i += 1) { const r = recs[i]; if (r.skin !== team) continue; const o = row * 124;
          for (let b = 0; b < 10; b += 1) { const m = r.bones[b]; const ox = O[b * 3]; const oy = O[b * 3 + 1]; const oz = O[b * 3 + 2];
            for (let k = 0; k < 3; k += 1) { const q = o + b * 12 + k * 4; const a = m[k * 4]; const bb = m[k * 4 + 1]; const c = m[k * 4 + 2]; d[q] = a; d[q + 1] = bb; d[q + 2] = c; d[q + 3] = m[k * 4 + 3] - (a * ox + bb * oy + c * oz); } }
          d[o + 120] = r.flash || 0; row += 1; }
        if (row > r0 && men[team]) runs.push([team, r0, row - r0]); });
      if (row) { gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, men.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 31, row, gl.RGBA, gl.FLOAT, d); }
      return runs;
    }
    function drawMen(Q, runs) { runs.forEach(([team, base, n]) => { gl.uniform1i(Q.u.uBase, base); gl.bindVertexArray(men[team].vao); gl.drawElementsInstanced(gl.TRIANGLES, men[team].ni, gl.UNSIGNED_SHORT, 0, n); }); }
    /** The knife's finish into its picture, and its curve and width into the table (when the knife changes). */
    function knifeOn(kn) {
      const v = MODELS.binV ? MODELS.binV() : 0; if (!kn || (S.bladeOf === kn && S.bladeV === v)) return; S.bladeOf = kn; S.bladeV = v; const md = { info: MODELS.knifeInfo ? MODELS.knifeInfo(kn) : MODELS.knifeModel(kn).info }; const px = new Uint8Array(64 * 64 * 4);
      for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) { const c = kn.colour(x / 63, y / 63); const o = (y * 64 + x) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255; }
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, S.bladeTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
      S.bladeCH = new Float32Array(66); for (let k = 0; k <= 32; k += 1) { S.bladeCH[k * 2] = md.info.curve(k / 32); S.bladeCH[k * 2 + 1] = md.info.half(k / 32); } S.bladeL = md.info.L;
    }

    /* the billboards of a frame: quads gathered, sorted far to near, then written out */
    const quads = [];
    function quad(c, ax, ay, col, kind, d) { quads.push({ c, ax, ay, col, kind, d }); } // (centre, half-axes, colour [r, g, b, a], kind, distance)
    function ribbon(p0, p1, w0, w1, eye, col, kind) { // (a strip from p0 to p1 turned to the eye)
      const dx = p1[0] - p0[0]; const dy = p1[1] - p0[1]; const dz = p1[2] - p0[2]; const vx = p0[0] - eye[0]; const vy = p0[1] - eye[1]; const vz = p0[2] - eye[2];
      let sx = dy * vz - dz * vy; let sy = dz * vx - dx * vz; let sz = dx * vy - dy * vx; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      quads.push({ strip: [p0, p1, w0, w1, [sx, sy, sz]], col, kind, d: Math.hypot(vx, vy, vz) });
    }
    function flushQuads(vp) {
      if (!quads.length) return; quads.sort((a, b) => b.d - a.d);
      const need = quads.length * 60; gl.bindBuffer(gl.ARRAY_BUFFER, S.bbBuf.buf);
      if (!S.bbData || S.bbData.length < need) { S.bbData = new Float32Array(need * 2); gl.bufferData(gl.ARRAY_BUFFER, S.bbData.byteLength, gl.DYNAMIC_DRAW); }
      const D = S.bbData; let o = 0;
      const vtx = (p, u, v, q) => { D[o] = p[0]; D[o + 1] = p[1]; D[o + 2] = p[2]; D[o + 3] = u; D[o + 4] = v; D[o + 5] = q.col[0]; D[o + 6] = q.col[1]; D[o + 7] = q.col[2]; D[o + 8] = q.col[3]; D[o + 9] = q.kind; o += 10; };
      quads.forEach((q) => {
        let a; let b; let c; let d;
        if (q.strip) { const [p0, p1, w0, w1, s] = q.strip; a = [p0[0] - s[0] * w0, p0[1] - s[1] * w0, p0[2] - s[2] * w0]; b = [p1[0] - s[0] * w1, p1[1] - s[1] * w1, p1[2] - s[2] * w1]; c = [p1[0] + s[0] * w1, p1[1] + s[1] * w1, p1[2] + s[2] * w1]; d = [p0[0] + s[0] * w0, p0[1] + s[1] * w0, p0[2] + s[2] * w0]; }
        else { const C = q.c; const X = q.ax; const Y = q.ay; a = [C[0] - X[0] - Y[0], C[1] - X[1] - Y[1], C[2] - X[2] - Y[2]]; b = [C[0] + X[0] - Y[0], C[1] + X[1] - Y[1], C[2] + X[2] - Y[2]]; c = [C[0] + X[0] + Y[0], C[1] + X[1] + Y[1], C[2] + X[2] + Y[2]]; d = [C[0] - X[0] + Y[0], C[1] - X[1] + Y[1], C[2] - X[2] + Y[2]]; }
        vtx(a, -1, -1, q); vtx(b, 1, -1, q); vtx(c, 1, 1, q); vtx(a, -1, -1, q); vtx(c, 1, 1, q); vtx(d, -1, 1, q);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bbBuf.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, o);
      const P = S.P.bb; P.use(); gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.bindVertexArray(S.bbBuf.vao); gl.drawArrays(gl.TRIANGLES, 0, o / 10); quads.length = 0;
    }

    const IDENT = m4.ident(); const NEAR_W = 0.03; const FAR_W = 160; // (the world's near and far)
    /** The parts recorded by models.js, gathered by part: one instanced draw per distinct part (the matrices in a buffer
        of 16 floats an instance: three rows, the flash). 666 draws a frame to 116 with nine men; 68 with men.bin's. */
    const batches = [{ buf: null, cap: 0, data: new Float32Array(0), groups: new Map(), n: 0 }, { buf: null, cap: 0, data: new Float32Array(0), groups: new Map(), n: 0 }];
    function batch(k, recs) {
      const B = batches[k]; B.groups.forEach((l) => { l.length = 0; }); B.n = recs.length;
      for (let i = 0; i < recs.length; i += 1) { const r = recs[i]; let l = B.groups.get(r.part); if (!l) B.groups.set(r.part, (l = [])); l.push(r); }
      if (B.data.length < B.n * 16) B.data = new Float32Array(Math.max(64, B.n * 2) * 16);
      const d = B.data; let o = 0;
      B.groups.forEach((l, part) => { if (!l.length) { B.groups.delete(part); return; }
        for (let i = 0; i < l.length; i += 1) { const m = l[i].m; for (let j = 0; j < 12; j += 1) d[o + j] = m[j]; d[o + 12] = l[i].flash || 0; o += 16; } });
      if (!B.buf) B.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.buf);
      if (B.cap < d.byteLength) { gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); B.cap = d.byteLength; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, o); return B;
    }
    function drawBatch(B) {
      let base = 0; gl.bindBuffer(gl.ARRAY_BUFFER, B.buf);
      B.groups.forEach((l, part) => { const v = partVAO(part); gl.bindVertexArray(v.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.buf); // (a new part's own buffer was bound making it)
        for (let k = 0; k < 4; k += 1) gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 64, base * 64 + k * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, v.n, l.length); base += l.length; });
    }
    const keyC = (s) => s.sunC.map((v, i) => Math.min(1.2, v * [1.44, 1.67, 2.26][i])); // (the afternoon's sun gives (0.95, 0.92, 0.86))
    let sunVP = null; let sunKey = '';
    function sunMatrix(sun) { // (an orthographic view along the sunlight round the whole map)
      const key = sun.join(); if (key === sunKey) return sunVP; sunKey = key;
      const F = [-sun[0], -sun[1], -sun[2]]; let R = [F[1], -F[0], 0]; const l = Math.hypot(R[0], R[1]) || 1; R = [R[0] / l, R[1] / l, 0];
      const Uu = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; const c = [M.W / 2, M.H / 2, 2]; const eye = [c[0] + sun[0] * 80, c[1] + sun[1] * 80, c[2] + sun[2] * 80];
      const V = m4.view(R, Uu, F, eye); let x0 = 1e9; let x1 = -1e9; let y0 = 1e9; let y1 = -1e9; let z0 = 1e9; let z1 = -1e9;
      [0, M.W].forEach((x) => [0, M.H].forEach((y) => [-1, 8].forEach((z) => { const px = V[0] * x + V[4] * y + V[8] * z + V[12]; const py = V[1] * x + V[5] * y + V[9] * z + V[13]; const pz = V[2] * x + V[6] * y + V[10] * z + V[14];
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); })));
      sunVP = m4.mul(m4.ortho(x0, x1, y0, y1, -z1 - 1, -z0 + 1), V); return sunVP;
    }
    const setLight = (P, s) => { gl.uniform1f(P.u.uShadowTexel, 1 / S.SM); gl.uniformMatrix4fv(P.u.uSunVP, false, sunVP); gl.uniform3fv(P.u.uSun, s.sun); gl.uniform3fv(P.u.uSunC, s.sunC); gl.uniform3fv(P.u.uHaze, s.haze); gl.uniform3fv(P.u.uEye, s.cam.eye); gl.uniform1f(P.u.uFogD, s.fogD); gl.uniform2f(P.u.uLightK, 1 / M.W, 1 / M.H); };

    /**
     * Draw a frame. s: { cam: { eye, R, U, F (unit vectors: right, up, forward), fov (horizontal) }, now, sun, sunC, sky, haze, fogD,
     * light: { data (rgb, the sky and the torches), w, h }, world: models.js's records, knife,
     * view: models.js's viewRec plus amb, or null; fx: { torches, fires, smokes, fx, decals }, post: { flash, snapK, snap, hurt, dead, scope } }
     */
    function frame(s) {
      if (lost || !S) return; const W = canvas.width; const H = canvas.height; if (!W || !H) return; if (S.W !== W || S.H !== H) resize(W, H);
      const cam = s.cam; const aspect = W / H; const fovY = 2 * Math.atan(Math.tan(cam.fov / 2) / aspect);
      const VP = m4.mul(m4.persp(fovY, aspect, NEAR_W, FAR_W), m4.view(cam.R, cam.U, cam.F, cam.eye)); sunMatrix(s.sun); knifeOn(s.knife);
      // the light grid
      if (!S.lightTex || S.lw !== s.light.w || S.lh !== s.light.h) { S.lightTex = U.texture(gl, s.light.w, s.light.h, gl.RGB16F, gl.RGB, gl.FLOAT, s.light.data, gl.LINEAR); S.lw = s.light.w; S.lh = s.light.h; }
      else { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, S.lightTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.light.w, s.light.h, gl.RGB, gl.FLOAT, s.light.data); }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
      // the sun's shadows: the map and everything standing in it
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.shadowFB); gl.viewport(0, 0, S.SM, S.SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3);
      let P = S.P.shadow; P.use(); gl.uniformMatrix4fv(P.u.uSunVP, false, sunVP); gl.uniformMatrix4fv(P.u.uModel, false, IDENT); gl.bindVertexArray(S.world.vao); gl.drawArrays(gl.TRIANGLES, 0, S.world.n);
      const recs = men ? s.world.filter((r) => !r.body && !r.skin) : s.world.filter((r) => !r.skin); const runs = men ? packMen(s.world.filter((r) => r.skin)) : [];
      const WB = batch(0, recs); P = S.P.skinShadow; if (runs.length) { P.use(); gl.uniformMatrix4fv(P.u.uSunVP, false, sunVP); drawMen(P, runs); }
      P = S.P.shadowI; P.use(); gl.uniformMatrix4fv(P.u.uSunVP, false, sunVP); drawBatch(WB); gl.disable(gl.POLYGON_OFFSET_FILL);
      // the textures in their units
      const bind = (unit, target, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); };
      bind(0, gl.TEXTURE_2D_ARRAY, S.tex); bind(1, gl.TEXTURE_2D_ARRAY, S.nrm); bind(2, gl.TEXTURE_2D_ARRAY, S.dressTex); bind(3, gl.TEXTURE_2D, S.lightTex); bind(4, gl.TEXTURE_2D, S.shadowTex); bind(5, gl.TEXTURE_2D, S.bladeTex); bind(6, gl.TEXTURE_2D, S.cloudTex);
      // the picture: the sky, the map, the things in it
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.msFB); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); P = S.P.sky; P.use();
      const tx = Math.tan(cam.fov / 2); const ty = Math.tan(fovY / 2);
      gl.uniform3fv(P.u.uF, cam.F); gl.uniform3f(P.u.uR, cam.R[0] * tx, cam.R[1] * tx, cam.R[2] * tx); gl.uniform3f(P.u.uU, cam.U[0] * ty, cam.U[1] * ty, cam.U[2] * ty); gl.uniform3fv(P.u.uSun, s.sun); gl.uniform3fv(P.u.uSky, s.sky); gl.uniform3fv(P.u.uHaze, s.haze); gl.uniform3fv(P.u.uSunC, s.sunC); gl.uniform1f(P.u.uT, s.now);
      gl.bindVertexArray(S.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      // the map: its depth first (no colour), then shaded where it is nearest only: each pixel's costly light done once (its pass 4.7 ms to 3.3 at 1765 x 993, Iris Xe)
      bind(10, gl.TEXTURE_3D, S.noiseTex); P = S.P.world; P.use(); gl.uniformMatrix4fv(P.u.uVP, false, VP); setLight(P, s); gl.uniform1f(P.u.uTime, s.now); gl.uniform3fv(P.u.uSky, s.sky); gl.bindVertexArray(S.world.vao);
      if (PREPASS) { gl.uniform1i(P.u.uPre, 1); gl.colorMask(false, false, false, false); gl.drawArrays(gl.TRIANGLES, 0, S.world.n); gl.colorMask(true, true, true, true); gl.depthMask(false); gl.depthFunc(gl.EQUAL); }
      gl.uniform1i(P.u.uPre, 0); gl.drawArrays(gl.TRIANGLES, 0, S.world.n); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      const modelSet = (Q) => { Q.use(); gl.uniformMatrix4fv(Q.u.uVP, false, VP); setLight(Q, s); gl.uniform1i(Q.u.uMode, 0); gl.uniform1f(Q.u.uTime, s.now);
        gl.uniform3fv(Q.u.uKey, s.sun); gl.uniform3fv(Q.u.uKeyC, keyC(s)); gl.uniform3f(Q.u.uUp, 0, 0, 1); gl.uniform3f(Q.u.uRim, cam.R[0] * 0.55 + cam.U[0] * 0.25 + cam.F[0] * 0.8, cam.R[1] * 0.55 + cam.U[1] * 0.25 + cam.F[1] * 0.8, cam.R[2] * 0.55 + cam.U[2] * 0.25 + cam.F[2] * 0.8);
        gl.uniform3f(Q.u.uSleeve, 52, 82, 170); if (S.bladeCH && Q.u.uBladeCH) { gl.uniform2fv(Q.u.uBladeCH, S.bladeCH); gl.uniform1f(Q.u.uBladeL, S.bladeL); } };
      if (runs.length) { modelSet(S.P.skin); drawMen(S.P.skin, runs); }
      P = S.P.model; modelSet(P);
      drawBatch(WB);
      // the marks, then smoke, fire and sparks (no depth written; marks pulled towards the eye)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      worldQuads(s, cam); P = S.P.bb; P.use(); gl.uniform1f(P.u.uTime, s.now);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -8); const marks = quads.filter((q) => q.kind === 4 || q.kind === 5); const rest = quads.filter((q) => q.kind !== 4 && q.kind !== 5);
      quads.length = 0; quads.push(...marks); flushQuads(VP); gl.disable(gl.POLYGON_OFFSET_FILL); quads.push(...rest); flushQuads(VP);
      smoke(s, cam, fovY);
      // in the hand: a pass of its own (its own nearness, its own field of view), over the world
      if (s.view) {
        gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
        const o = s.view.off || [0, 0, 0]; // (the visitor's own placing of it: right, up, forward, metres; then its own field of view, vertical)
        const VPv = m4.mul(m4.persp(s.view.fov || 1.0, aspect, 0.05, 10), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, o[0], o[1], -o[2], 1])); // (view space with z forward)
        P = S.P.model; P.use(); gl.uniformMatrix4fv(P.u.uVP, false, VPv); gl.uniform1i(P.u.uMode, 1); gl.uniform3f(P.u.uEye, 0, 0, 0);
        const k = [-0.35, 0.75, -0.55]; const kl = Math.hypot(...k); gl.uniform3f(P.u.uKey, k[0] / kl, k[1] / kl, k[2] / kl); gl.uniform3fv(P.u.uKeyC, keyC(s)); gl.uniform3f(P.u.uUp, 0, 1, 0); gl.uniform3f(P.u.uRim, 0.55, 0.25, 0.8);
        gl.uniform3fv(P.u.uAmbV, s.view.amb.map((v) => Math.min(1.5, v))); gl.uniform3fv(P.u.uSleeve, s.view.sleeve);
        drawBatch(batch(1, s.view.parts));
        gl.enable(gl.BLEND); gl.depthMask(false); viewQuads(s.view); P = S.P.bb; P.use(); gl.uniform1f(P.u.uTime, s.now); flushQuads(VPv);
      }
      gl.disable(gl.BLEND); gl.depthMask(true);
      // four samples to one; kept when blinded; then the last pass to the screen
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.msFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.resFB); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (s.post.snap) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.resFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.snapFB); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST);
      bind(7, gl.TEXTURE_2D, S.resTex); bind(8, gl.TEXTURE_2D, S.snapTex);
      P = S.P.post; P.use(); const q = s.post; gl.uniform1f(P.u.uFlash, q.flash || 0); gl.uniform1f(P.u.uSnapK, q.snapK || 0); gl.uniform1f(P.u.uHurt, q.hurt || 0); gl.uniform1f(P.u.uDead, q.dead ? 1 : 0); gl.uniform1f(P.u.uScope, q.scope ? 1 : 0); gl.uniform2f(P.u.uRes, W, H);
      gl.bindVertexArray(S.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    }
    /** The smokes' volume: its changed voxels sent up, then a ray through it for every pixel where it may show. */
    function smoke(s, cam, fovY) {
      const sm = s.smoke; const [w, h, d] = sm.dims;
      if (!S.smokeTex) { S.smokeTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_3D, S.smokeTex); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, w, h, d, 0, gl.RED, gl.UNSIGNED_BYTE, null);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach((q) => gl.texParameteri(gl.TEXTURE_3D, q, gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
      const B = sm.box; const A = S.smokePrev; S.smokePrev = B ? B.slice() : null; const U2 = B && A ? [0, 1, 2].map((i) => Math.min(A[i], B[i])).concat([3, 4, 5].map((i) => Math.max(A[i], B[i]))) : B || A;
      if (U2) { gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_3D, S.smokeTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, h);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, U2[0]); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, U2[1]); gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, U2[2]);
        gl.texSubImage3D(gl.TEXTURE_3D, 0, U2[0], U2[1], U2[2], U2[3] - U2[0] + 1, U2[4] - U2[1] + 1, U2[5] - U2[2] + 1, gl.RED, gl.UNSIGNED_BYTE, sm.grid);
        [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES].forEach((q) => gl.pixelStorei(q, 0)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
      if (!B) return;
      const W = S.W; const H = S.H; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.msFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.depFB); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.halfFB); gl.viewport(0, 0, S.hw, S.hh); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, S.noiseTex); gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, S.depTex);
      const k = w / sm.size[0]; const P = S.P.smoke; P.use(); gl.disable(gl.DEPTH_TEST);
      gl.uniform3f(P.u.uMin, B[0] / k, B[1] / k, B[2] / k); gl.uniform3f(P.u.uMax, (B[3] + 1) / k, (B[4] + 1) / k, (B[5] + 1) / k); gl.uniform3fv(P.u.uSize, sm.size); gl.uniform3fv(P.u.uEye, cam.eye);
      const tx = Math.tan(cam.fov / 2); const ty = Math.tan(fovY / 2); gl.uniform3fv(P.u.uF, cam.F); gl.uniform3f(P.u.uR, cam.R[0] * tx, cam.R[1] * tx, cam.R[2] * tx); gl.uniform3f(P.u.uU, cam.U[0] * ty, cam.U[1] * ty, cam.U[2] * ty);
      gl.uniform1f(P.u.uNear, NEAR_W); gl.uniform1f(P.u.uFar, FAR_W); gl.uniform1f(P.u.uTime, s.now); gl.bindVertexArray(S.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      // laid over the picture, enlarged
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.msFB); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, S.halfTex);
      S.P.up.use(); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    }
    const hAt = (x, y) => (x < 0 || y < 0 || x >= M.W || y >= M.H ? 9 : M.h[Math.floor(y) * M.W + Math.floor(x)]);
    /** The world's billboards: torches' flames, fires, blasts, sparks and drops, the trails of shots, the marks. */
    function worldQuads(s, cam) {
      const e = s.cam.eye; const R = cam.R; const Uu = cam.U; const now = s.now; const F = s.fx;
      const dist = (p) => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
      const face = (p, w, h, col, kind) => quad(p, [R[0] * w, R[1] * w, R[2] * w], [Uu[0] * h, Uu[1] * h, Uu[2] * h], col, kind, dist(p));
      const up = (p, w, h, col, kind) => { const l = Math.hypot(R[0], R[1]) || 1; quad(p, [R[0] / l * w, R[1] / l * w, 0], [0, 0, h], col, kind, dist(p)); }; // (standing upright: a flame)
      F.torches.forEach((t) => up([t.x, t.y, t.z + 0.07], 0.065, 0.11, [1, 1, 1, t.ph], 1));
      CROWS.forEach(([cx, cy, cz, rr, n], f) => { for (let i = 0; i < n; i += 1) { const ph = i * 2.4 + f; const w = (0.22 + 0.05 * Math.sin(i * 1.7)) * (i % 2 ? 1 : -1); const a = now * w + ph; const rad = rr * (0.7 + 0.3 * Math.sin(i * 3.1));
        const p = [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, cz + Math.sin(now * 0.4 + ph) * 0.8 + i * 0.25]; face(p, 0.16, 0.16, [0.05, 0.05, 0.06, (i * 0.37) % 1], 8); } });
      F.fires.forEach((f) => f.flames.forEach((q) => { const h = 0.17 + Math.sin(now * 9 + q[2]) * 0.05; up([q[0], q[1], f.z + h * 0.8], 0.17, h, [1, 1, 1, q[2]], 1); }));
      F.fx.forEach((f) => { const age = now - f.t;
        if (f.kind === 'blast') { const k = Math.max(0, 1 - age / 0.9); const r = (f.big ? 2.2 : 1.1) * (0.4 + age); if (k > 0) up([f.x, f.y, f.z + r * 0.5], r, r * 0.9, [1, 1, 1, f.t], 1); }
        if (f.parts) f.parts.forEach((q) => { const pz = q.z + q.vz * age - 4.9 * age * age; const qx = q.x + q.vx * age; const qy = q.y + q.vy * age; if (pz < hAt(qx, qy)) return;
          const col = f.kind === 'blood' ? [0.55, 0.04, 0.05, 1] : f.kind === 'splinter' ? [0.62, 0.45, 0.26, 1] : f.kind === 'debris' ? [0.34, 0.32, 0.3, 1] : age < 0.08 ? [1, 0.98, 0.78, 0] : [0.8, 0.7, 0.5, 0];
          const r = f.kind === 'debris' ? 0.035 : f.kind === 'spark' ? 0.018 : 0.022; face([qx, qy, pz], r, r, col, 2); });
        if (f.kind === 'trail' && age < 0.07) { const a = 1 - age / 0.07; const p0 = [f.x0, f.y0, f.z0]; const p1 = [f.x1, f.y1, f.z1]; ribbon(p0, p1, 0.0016 * dist(p0) + 0.002, 0.0016 * dist(p1) + 0.002, e, [1, 0.92, 0.62, a * 0.8], 3); }
      });
      F.decals.forEach((d) => { const n = d.n || [0, 0, 1]; const t1 = Math.abs(n[2]) > 0.5 ? [1, 0, 0] : [-n[1], n[0], 0]; const t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
        const r = d.kind === 'blood' ? 0.1 : 0.028; const p = [d.x + n[0] * 0.003, d.y + n[1] * 0.003, d.z + n[2] * 0.003];
        quad(p, t1.map((v) => v * r), t2.map((v) => v * r), [0, 0, 0, (d.x * 7.3 + d.y * 3.1) % 1], d.kind === 'blood' ? 5 : 4, dist(p)); });
    }
    /** In the hand: the muzzle's flash, the powder smoke, the knife's trail (view space: x right, y up, z forward). */
    function viewQuads(v) {
      const R = [1, 0, 0]; const Uu = [0, 1, 0]; const d = (p) => Math.hypot(...p);
      v.puffs.forEach(([x, y, z, r, a]) => quad([x, y, z], R.map((c) => c * r), Uu.map((c) => c * r), [0.77, 0.77, 0.77, Math.min(0.85, a * 1.5)], 0, d([x, y, z])));
      if (v.flash) { const p = v.flash; quad(p, [0.075, 0, 0], [0, 0.06, 0], [1, 1, 1, Math.random()], 6, 0); }
      // the blade's sweep: from frame to frame the band between its middle and its tip, a faint smear fading with age
      for (let i = 1; i < v.trail.length; i += 1) { const [t0, b0, k0] = v.trail[i - 1]; const [t1, b1, k1] = v.trail[i];
        const c = [0, 1, 2].map((j) => (t0[j] + b0[j] + t1[j] + b1[j]) / 4); const ax = [0, 1, 2].map((j) => (t0[j] - b0[j] + t1[j] - b1[j]) / 4); const ay = [0, 1, 2].map((j) => (t1[j] + b1[j] - t0[j] - b0[j]) / 4);
        quad(c, ax, ay, [0.9, 0.92, 0.95, 0.22 * (k0 + k1) / 2], 7, 0); }
    }
    /** For the tests: a frame read back (the picture resolved): the spread of its brightness, and the card's name. */
    function probe() { // (call it right after a frame: the screen's own picture is only there until it is shown)
      if (!S || !S.W) return null; const W = S.W; const H = S.H; const px = new Uint8Array(W * H * 4);
      const stats = (fb) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        let mn = 255; let mx = 0; let sum = 0; let n = 0; for (let i = 0; i < px.length; i += 4 * 97) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; mn = Math.min(mn, l); mx = Math.max(mx, l); sum += l; n += 1; } return { min: mn, max: mx, mean: Math.round(sum / n) }; };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info'); const pic = stats(S.resFB); const screen = stats(null);
      return { ...pic, screen, W, H, samples: S.samples, card: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), error: gl.getError() };
    }
    try { init(); } catch (err) { console.error(err); window.SIEGE_RENDER.error = String(err.message || err); return null; } // (the reason, for the message and the tests)
    return { frame, probe, gl };
  }

  window.SIEGE_RENDER = { create };
}());
