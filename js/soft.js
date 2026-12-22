'use strict';
/* ============================================================
   MOTEUR DE SECOURS : dessine la scène avec le processeur seul,
   pour les navigateurs qui refusent la 3D (WebGL).
   Le décor fixe est calculé une fois, par carreaux ; seuls les
   personnages et les pièces mobiles sont redessinés ensuite.
   ============================================================ */
const _LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; _LIN[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
const _SRGB = new Uint8ClampedArray(4097); for (let i = 0; i <= 4096; i++) { const c = i / 4096; _SRGB[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }
const _TM = new Float32Array(3), VS = 10, TILE = 128; // sommet : x, y, 1/w, ciel, soleil, u, v, ombre x y z
function toneMap(r, g, b) { // même rendu des couleurs que la version 3D (ACES)
  const k = 1.05 / .6; r *= k; g *= k; b *= k;
  let R = .59719 * r + .35458 * g + .04823 * b, G = .076 * r + .90834 * g + .01566 * b, B = .0284 * r + .13383 * g + .83777 * b;
  R = (R * (R + .0245786) - .000090537) / (R * (.983729 * R + .432951) + .238081); G = (G * (G + .0245786) - .000090537) / (G * (.983729 * G + .432951) + .238081); B = (B * (B + .0245786) - .000090537) / (B * (.983729 * B + .432951) + .238081);
  r = 1.60475 * R - .53108 * G - .07367 * B; g = -.10208 * R + 1.10813 * G - .00605 * B; b = -.00327 * R - .07276 * G + 1.07602 * B;
  _TM[0] = _SRGB[r <= 0 ? 0 : r >= 1 ? 4096 : r * 4096 | 0]; _TM[1] = _SRGB[g <= 0 ? 0 : g >= 1 ? 4096 : g * 4096 | 0]; _TM[2] = _SRGB[b <= 0 ? 0 : b >= 1 ? 4096 : b * 4096 | 0];
}

/* ---------- géométries et textures mises à plat ---------- */
const _sg = new WeakMap(), _st = new WeakMap();
function softGeo(mesh, lod) {
  const g = lod ? lodGeo(mesh.geometry) : mesh.geometry, inst = mesh.isInstancedMesh; let c = _sg.get(inst ? mesh : g); const ver = g.attributes.position.version + (inst ? mesh.instanceMatrix.version * 1e4 : 0);
  if (c && c.ver === ver) return c;
  const P = g.attributes.position.array, N = g.attributes.normal && g.attributes.normal.array, U = g.attributes.uv && g.attributes.uv.array, ix = g.index && g.index.array, n = ix ? ix.length : g.attributes.position.count, dr = g.drawRange, cnt = Math.min(n, dr.count);
  const m = inst ? mesh.count : 1, L = cnt * m, p = new Float32Array(L * 3), q = new Float32Array(L * 3), u = new Float32Array(L * 2), tc = inst && mesh.instanceColor ? new Float32Array(L) : null; let o = 0;
  for (let k = 0; k < m; k++) {
    const e = inst ? mesh.instanceMatrix.array.subarray(k * 16, k * 16 + 16) : null;
    for (let i = 0; i < cnt; i++, o++) {
      const a = ix ? ix[i + dr.start] : i + dr.start; let x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2], nx = N ? N[a * 3] : 0, ny = N ? N[a * 3 + 1] : 1, nz = N ? N[a * 3 + 2] : 0;
      if (e) { const X = x, Y = y, Z = z; x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14]; const s0 = 1 / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1), s1 = 1 / (e[4] * e[4] + e[5] * e[5] + e[6] * e[6] || 1), s2 = 1 / (e[8] * e[8] + e[9] * e[9] + e[10] * e[10] || 1); const A = nx * s0, B_ = ny * s1, D = nz * s2; nx = e[0] * A + e[4] * B_ + e[8] * D; ny = e[1] * A + e[5] * B_ + e[9] * D; nz = e[2] * A + e[6] * B_ + e[10] * D; }
      p[o * 3] = x; p[o * 3 + 1] = y; p[o * 3 + 2] = z; q[o * 3] = nx; q[o * 3 + 1] = ny; q[o * 3 + 2] = nz; if (U) { u[o * 2] = U[a * 2]; u[o * 2 + 1] = U[a * 2 + 1]; }
      if (tc) tc[o] = mesh.instanceColor.array[k * 3 + o % 3]; // les trois sommets portent r, v, b
    }
  }
  c = { ver, p, n: q, u, tc, cnt: L, big: false }; let bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < L * 3; i += 3) for (let a = 0; a < 3; a++) { const v = p[i + a]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } c.bb = bb;
  if (L < 90 && Math.max(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) > 12) { // grand sol : découpé finement pour garder une perspective juste
    c.big = true; let T = []; for (let i = 0; i < L; i += 3) T.push([0, 1, 2].map(k => [p[(i + k) * 3], p[(i + k) * 3 + 1], p[(i + k) * 3 + 2], u[(i + k) * 2], u[(i + k) * 2 + 1]]));
    const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), out = [];
    while (T.length) { const [a, b, d] = T.pop(), l = [len(a, b), len(b, d), len(d, a)], m_ = Math.max(...l); if (m_ < 11) { out.push(a, b, d); continue; } if (l[0] === m_) { const h = mid(a, b); T.push([a, h, d], [h, b, d]); } else if (l[1] === m_) { const h = mid(b, d); T.push([a, b, h], [a, h, d]); } else { const h = mid(d, a); T.push([a, b, h], [h, b, d]); } }
    const nn = [q[0], q[1], q[2]]; c.cnt = out.length; c.p = new Float32Array(out.flatMap(v => [v[0], v[1], v[2]])); c.n = new Float32Array(out.flatMap(() => nn)); c.u = new Float32Array(out.flatMap(v => [v[3], v[4]]));
  }
  _sg.set(inst ? mesh : g, c); return c;
}
function softTex(t) {
  const im = t.image; if (!im || !im.width || im.complete === false) return null; let c = _st.get(t); if (c && c.ver === t.version) return c;
  let cv = im; if (!im.getContext) { cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0); }
  c = { ver: t.version, w: cv.width, h: cv.height, d: cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data }; _st.set(t, c); return c;
}

function SoftRenderer(o) {
  this.domElement = o.canvas; this.alpha = !!o.alpha; this.ctx = this.domElement.getContext('2d', { alpha: this.alpha }); this.shadowMap = {}; this.soft = true; this.live = !this.alpha; this.progressive = !this.alpha;
  this.info = { render: { calls: 0, triangles: 0 }, memory: {}, programs: [] }; this.recs = new Map(); this.cam = new Float64Array(16); this.stable = 0; this.t = 0; this.cost = 0; this.SM = 0;
  this.B = { col: new Float32Array(TILE * TILE * 16), dep: new Float32Array(TILE * TILE * 4), mask: new Uint8Array(TILE * TILE * 4) }; this.setSize(o.canvas.width, o.canvas.height);
}
SoftRenderer.prototype = {
  setPixelRatio() { }, getContext() { return this.ctx; }, dispose() { },
  setSize(w, h) {
    const k = this.alpha ? 1 : Math.min(1, Math.sqrt(1.25e6 / (w * h))); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); if (w === this.w && h === this.h) { this.recs.clear(); this.reset = true; return; }
    this.w = w; this.h = h; this.domElement.width = w; this.domElement.height = h; this.stat = new ImageData(w, h); this.frame = new ImageData(w, h); this.dep = new Float32Array(w * h); this.tw = Math.ceil(w / TILE); this.th = Math.ceil(h / TILE); this.dirty = new Uint8Array(this.tw * this.th).fill(1); this.recs.clear(); this.reset = true; this.rects = []; this.home = null;
  },
  /* couleurs d'un matériau */
  matOf(m) {
    const t = m.map ? softTex(m.map) : null, e = m.emissive, lit = m.isMeshStandardMaterial; const k = m.envMap ? .92 : 1;
    return { r: m.color.r * k, g: m.color.g * k, b: m.color.b * k, er: e ? e.r : 0, eg: e ? e.g : 0, eb: e ? e.b : 0, t, rx: m.map ? m.map.repeat.x : 1, ry: m.map ? m.map.repeat.y : 1, lit, side: m.side, op: m.transparent ? m.opacity : 1, sh: !!m.isShadowMaterial, tr: m.transparent || m.isShadowMaterial, ver: m.map ? m.map.version : 0 };
  },
  lights(sc) {
    const L = { sky: [0, 0, 0], gr: [0, 0, 0], c: [0, 0, 0], d: [0, 1, 0], li: null };
    sc.traverse(o => { if (o.isHemisphereLight) { L.sky = [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity]; L.gr = [o.groundColor.r * o.intensity, o.groundColor.g * o.intensity, o.groundColor.b * o.intensity]; } else if (o.isDirectionalLight) { L.li = o; L.c = [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity]; } });
    if (L.li) {
      const l = L.li, a = new THREE.Vector3().setFromMatrixPosition(l.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(l.target.matrixWorld), d = a.clone().sub(b).normalize(); L.d = [d.x, d.y, d.z];
      const c = l.shadow.camera, M = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).setPosition(a).invert(), S = this.SM = this.alpha ? 768 : 2048, e = M.elements, kx = S / (c.right - c.left), ky = S / (c.top - c.bottom);
      L.m = [e[0] * kx, e[4] * kx, e[8] * kx, (e[12] - c.left) * kx, e[1] * ky, e[5] * ky, e[9] * ky, (e[13] - c.bottom) * ky, e[2], e[6], e[10], e[14]]; L.key = L.m.concat(L.c, L.sky).map(v => v.toFixed(3)).join(); L.bias = 1.6 / kx + .02;
    }
    return L;
  },
  /* sommets d'un objet : écran, éclairage, ombre */
  project(r, mw, cast) {
    const g = r.g, n = g.cnt, V = r.V && r.V.length === n * VS ? r.V : (r.V = new Float32Array(n * VS)), e = mw, p = g.p, q = g.n, u = g.u, v = this.vp, hw = this.w / 2, hh = this.h / 2, d = this.L.d, S = this.L.m;
    const flip = r.m.side === 1 ? -1 : 1; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0, o = 0; i < n; i++, o += VS) {
      const a = p[i * 3], b = p[i * 3 + 1], c = p[i * 3 + 2]; let x = e[0] * a + e[4] * b + e[8] * c + e[12], y = e[1] * a + e[5] * b + e[9] * c + e[13], z = e[2] * a + e[6] * b + e[10] * c + e[14];
      if (cast) { const t = (y - .03) / d[1]; x -= d[0] * t; z -= d[2] * t; y = .03; }
      const w = v[3] * x + v[7] * y + v[11] * z + v[15]; if (w < .2) { V[o + 2] = 0; continue; } const iw = 1 / w;
      const X = V[o] = ((v[0] * x + v[4] * y + v[8] * z + v[12]) * iw + 1) * hw, Y = V[o + 1] = (1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) * iw) * hh; V[o + 2] = iw; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      if (cast) continue;
      const na = q[i * 3], nb = q[i * 3 + 1], nc = q[i * 3 + 2]; let nx = e[0] * na + e[4] * nb + e[8] * nc, ny = e[1] * na + e[5] * nb + e[9] * nc, nz = e[2] * na + e[6] * nb + e[10] * nc; const l = flip / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
      V[o + 3] = ny * .5 + .5; V[o + 4] = nx * d[0] + ny * d[1] + nz * d[2]; V[o + 5] = u[i * 2] * r.m.rx; V[o + 6] = u[i * 2 + 1] * r.m.ry;
      if (S) { V[o + 7] = S[0] * x + S[1] * y + S[2] * z + S[3]; V[o + 8] = S[4] * x + S[5] * y + S[6] * z + S[7]; V[o + 9] = S[8] * x + S[9] * y + S[10] * z + S[11]; }
    }
    r.box = [x0, y0, x1, y1]; r.bins = null; return r;
  },
  /* carte d'ombre du décor fixe, vue depuis le soleil */
  shadows() {
    const S = this.SM, Z = this.smap && this.smap.length === S * S ? this.smap : (this.smap = new Float32Array(S * S)); Z.fill(-1e9);
    for (const r of this.recs.values()) {
      if (r.dyn || !r.cast || !r.V || r.m.tr) continue; const V = r.V, n = r.g.cnt * VS;
      for (let o = 0; o < n; o += 3 * VS) {
        const ax = V[o + 7], ay = V[o + 8], az = V[o + 9], bx = V[o + VS + 7], by = V[o + VS + 8], bz = V[o + VS + 9], cx = V[o + 2 * VS + 7], cy = V[o + 2 * VS + 8], cz = V[o + 2 * VS + 9]; const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (ar > -1e-4 && ar < 1e-4) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(S - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(S - 1, Math.floor(Math.max(ay, by, cy) - .5)), ia = 1 / ar;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5 - ax, py = y + .5 - ay, b = (px * (cy - ay) - (cx - ax) * py) * ia, c = ((bx - ax) * py - px * (by - ay)) * ia; if (b < 0 || c < 0 || b + c > 1) continue; const z = az + b * (bz - az) + c * (cz - az); if (z > Z[y * S + x]) Z[y * S + x] = z; }
      }
    }
  },
  /* range une fois pour toutes les triangles visibles d'un objet fixe par carreau */
  bin(r) {
    const V = r.V, n = r.g.cnt * VS, ds = r.m.side === 2, bs = r.m.side === 1, B = r.bins = {}, W = this.w, H = this.h, tw = this.tw;
    for (let o = 0; o < n; o += 3 * VS) {
      const p = o + VS, q = p + VS; if (V[o + 2] === 0 || V[p + 2] === 0 || V[q + 2] === 0) continue; const ax = V[o], ay = V[o + 1], bx = V[p], by = V[p + 1], cx = V[q], cy = V[q + 1], ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (ar === 0 || !ds && ar > 0 !== bs) continue;
      const mx = Math.min(ax, bx, cx), Mx = Math.max(ax, bx, cx), my = Math.min(ay, by, cy), My = Math.max(ay, by, cy); if (Mx < 0 || My < 0 || mx > W || my > H || Math.ceil(mx * 2 - .5) > Math.floor(Mx * 2 - .5) || Math.ceil(my * 2 - .5) > Math.floor(My * 2 - .5)) continue;
      const x1 = Math.min(W - 1, Mx) / TILE | 0, y1 = Math.min(H - 1, My) / TILE | 0; for (let y = Math.max(0, my) / TILE | 0; y <= y1; y++) for (let x = Math.max(0, mx) / TILE | 0; x <= x1; x++) { const k = y * tw + x; (B[k] || (B[k] = [])).push(o); }
    }
  },
  /* remplit les triangles d'un objet dans le morceau d'image T (2 × 2 points par pixel) */
  raster(r, T, mask, list) {
    const V = r.V, n = r.g.cnt * VS, m = r.m, ds = m.side === 2, bs = m.side === 1, tc = r.g.tc, tx = m.t, td = tx && tx.d, tw = tx ? tx.w : 0, th = tx ? tx.h : 0, col = T.col, dep = T.dep, W_ = T.w, H_ = T.h, L = this.L, Z = this.smap, S = this.SM, bias = L.bias || 0, persp = r.g.big, op = m.op, tr = m.tr && !mask;
    const s0 = L.sky[0], s1 = L.sky[1], s2 = L.sky[2], g0 = L.gr[0], g1 = L.gr[1], g2 = L.gr[2], l0 = L.c[0], l1 = L.c[1], l2 = L.c[2], ss = T.s || 2, ox = T.x * ss, oy = T.y * ss, sh = r.recv && Z, N = list ? list.length : n / (3 * VS); let tri = 0;
    for (let ii = 0; ii < N; ii++) {
      const o = list ? list[ii] : ii * 3 * VS;
      const p = o + VS, q = p + VS, qa = V[o + 2], qb = V[p + 2], qc = V[q + 2]; if (qa === 0 || qb === 0 || qc === 0) continue;
      const ax = V[o] * ss - ox, ay = V[o + 1] * ss - oy, bx = V[p] * ss - ox, by = V[p + 1] * ss - oy, cx = V[q] * ss - ox, cy = V[q + 1] * ss - oy;
      const mx = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx, Mx = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx; if (Mx < 0 || mx > W_) continue; const my = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy, My = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy; if (My < 0 || my > H_) continue;
      const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (ar === 0) continue; const back = ar > 0; if (!ds && !mask && back !== bs) continue; tri++;
      const ia = 1 / ar, y0 = my < .5 ? 0 : Math.ceil(my - .5), y1 = My > H_ - .5 ? H_ - 1 : Math.floor(My - .5);
      let cr = m.r, cg = m.g, cb = m.b; if (tc) { const k = o / VS; cr *= tc[k]; cg *= tc[k + 1]; cb *= tc[k + 2]; }
      const pa = persp ? qa : 1, pb = persp ? qb : 1, pc = persp ? qc : 1, B1x = (cy - ay) * ia, B1y = -(cx - ax) * ia, C1x = -(by - ay) * ia, C1y = (bx - ax) * ia;
      const dqx = (qb - qa) * B1x + (qc - qa) * C1x, dqy = (qb - qa) * B1y + (qc - qa) * C1y; const fs = ds && back ? -1 : 1;
      for (let y = y0; y <= y1; y++) {
        const Y = y + .5; let X0 = mx, X1 = Mx; // bornes exactes de la ligne
        { const e = (a, b, c, d) => { if (b === d) return; const lo = b < d ? b : d, hi = b < d ? d : b; if (Y < lo || Y > hi) return; const x = a + (Y - b) / (d - b) * (c - a); if (x < A) A = x; if (x > B_) B_ = x; }; let A = 1e9, B_ = -1e9; e(ax, ay, bx, by); e(bx, by, cx, cy); e(cx, cy, ax, ay); X0 = A; X1 = B_; }
        let x = X0 < .5 ? 0 : Math.ceil(X0 - .5); const xe = X1 > W_ - .5 ? W_ - 1 : Math.ceil(X1 - .5) - 1; if (x > xe) continue; let k = y * W_ + x, Q = qa + (x + .5 - ax) * dqx + (Y - ay) * dqy;
        for (; x <= xe; x++, k++, Q += dqx) {
          if (Q < dep[k]) continue; if (mask) { mask[k] = 1; continue; }
          const px = x + .5 - ax, py = Y - ay; let b = px * B1x + py * B1y, c = px * C1x + py * C1y, a = 1 - b - c; if (persp) { const iq = 1 / Q; a *= qa * iq; b *= qb * iq; c *= qc * iq; }
          let R = cr, G_ = cg, B = cb, al = op;
          if (td) {
            let u = a * V[o + 5] + b * V[p + 5] + c * V[q + 5], v = a * V[o + 6] + b * V[p + 6] + c * V[q + 6]; u = (u - Math.floor(u)) * tw; v = (1 - (v - Math.floor(v))) * th;
            if (persp) { u -= .5; v -= .5; let i = Math.floor(u), j = Math.floor(v); const fu = u - i, fv = v - j; i = (i + tw) % tw; j = (j + th) % th; const i2 = (i + 1) % tw, j2 = (j + 1) % th, w0 = (1 - fu) * (1 - fv), w1 = fu * (1 - fv), w2 = (1 - fu) * fv, w3 = fu * fv, A = (j * tw + i) * 4, B2 = (j * tw + i2) * 4, C2 = (j2 * tw + i) * 4, D2 = (j2 * tw + i2) * 4; R *= _LIN[td[A] * w0 + td[B2] * w1 + td[C2] * w2 + td[D2] * w3 | 0]; G_ *= _LIN[td[A + 1] * w0 + td[B2 + 1] * w1 + td[C2 + 1] * w2 + td[D2 + 1] * w3 | 0]; B *= _LIN[td[A + 2] * w0 + td[B2 + 2] * w1 + td[C2 + 2] * w2 + td[D2 + 2] * w3 | 0]; }
            else { const i = u >= tw ? tw - 1 : u | 0, j = v >= th ? th - 1 : v | 0, A = (j * tw + i) * 4; R *= _LIN[td[A]]; G_ *= _LIN[td[A + 1]]; B *= _LIN[td[A + 2]]; if (tr) al *= td[A + 3] / 255; }
          }
          let li = 1;
          if (sh) { // ombre portée, bord adouci par les quatre points du pixel
            const X = a * V[o + 7] + b * V[p + 7] + c * V[q + 7] + (x & 1 ? .8 : -.8), Y_ = a * V[o + 8] + b * V[p + 8] + c * V[q + 8] + (y & 1 ? .8 : -.8); if (X >= 0 && Y_ >= 0 && X < S && Y_ < S && Z[(Y_ | 0) * S + (X | 0)] > a * V[o + 9] + b * V[p + 9] + c * V[q + 9] + bias) li = 0;
          }
          if (m.sh) { if (li) continue; al = op; }
          else if (m.lit) { let nl = (a * V[o + 4] + b * V[p + 4] + c * V[q + 4]) * fs, h = a * V[o + 3] + b * V[p + 3] + c * V[q + 3]; if (fs < 0) h = 1 - h; nl = nl > 0 ? nl * li : 0; R = R * (g0 + (s0 - g0) * h + l0 * nl) + m.er; G_ = G_ * (g1 + (s1 - g1) * h + l1 * nl) + m.eg; B = B * (g2 + (s2 - g2) * h + l2 * nl) + m.eb; }
          const i = k * 4; if (tr) { const f = 1 - al; col[i] = col[i] * f + R * al; col[i + 1] = col[i + 1] * f + G_ * al; col[i + 2] = col[i + 2] * f + B * al; col[i + 3] = col[i + 3] * f + al; }
          else { col[i] = R; col[i + 1] = G_; col[i + 2] = B; col[i + 3] = 1; dep[k] = Q; }
        }
      }
    }
    this.info.render.triangles += tri;
  },
  /* points et traits simples : étincelles, fumée, quadrillage */
  sprite(o, T) {
    const v = this.vp, e = o.matrixWorld.elements, x = e[12], y = e[13], z = e[14], w = v[3] * x + v[7] * y + v[11] * z + v[15]; if (w < .2) return; const cx = ((v[0] * x + v[4] * y + v[8] * z + v[12]) / w + 1) * this.w - T.x * 2, cy = (1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / w) * this.h - T.y * 2, r = Math.hypot(e[0], e[1], e[2]) * .5 * this.py * this.h / w, q = 1 / w, op = o.material.opacity;
    for (let j = Math.max(0, cy - r | 0); j < Math.min(T.h, cy + r); j++) for (let i = Math.max(0, cx - r | 0); i < Math.min(T.w, cx + r); i++) { const d = Math.hypot(i - cx, j - cy) / r, k = j * T.w + i; if (d >= 1 || q < T.dep[k]) continue; const a = (1 - d) * op * .85, f = 1 - a, c = k * 4; T.col[c] = T.col[c] * f + .62 * a; T.col[c + 1] = T.col[c + 1] * f + .62 * a; T.col[c + 2] = T.col[c + 2] * f + .62 * a; T.col[c + 3] = T.col[c + 3] * f + a; }
  },
  sparks(im, T) {
    const M = im.instanceMatrix.array, C = im.instanceColor.array, v = this.vp;
    for (let k = 0; k < im.count; k++) { const s = Math.hypot(M[k * 16], M[k * 16 + 1], M[k * 16 + 2]); if (s < .01) continue; const x = M[k * 16 + 12], y = M[k * 16 + 13], z = M[k * 16 + 14], w = v[3] * x + v[7] * y + v[11] * z + v[15], cx = ((v[0] * x + v[4] * y + v[8] * z + v[12]) / w + 1) * this.w - T.x * 2, cy = (1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / w) * this.h - T.y * 2, r = Math.max(1, s * .09 * this.py * this.h / w), q = 1 / w; for (let j = Math.max(0, cy - r | 0); j < Math.min(T.h, cy + r); j++) for (let i = Math.max(0, cx - r | 0); i < Math.min(T.w, cx + r); i++) { const p = j * T.w + i; if (q < T.dep[p]) continue; const c = p * 4; T.col[c] = C[k * 3]; T.col[c + 1] = C[k * 3 + 1]; T.col[c + 2] = C[k * 3 + 2]; T.col[c + 3] = 1; } }
  },
  lines(r, T) {
    const V = r.V, m = r.m, s = T.s || 2; for (let o = 0; o < r.g.cnt * VS; o += 2 * VS) { const a = (V[o] - T.x) * s, b = (V[o + 1] - T.y) * s, c = (V[o + VS] - T.x) * s, d = (V[o + VS + 1] - T.y) * s, qa = V[o + 2], qb = V[o + VS + 2]; if (!qa || !qb) continue; const n = Math.ceil(Math.max(Math.abs(c - a), Math.abs(d - b))); for (let i = 0; i < n; i++) { const t = i / n, x = a + (c - a) * t | 0, y = b + (d - b) * t | 0; if (x < 0 || y < 0 || x >= T.w || y >= T.h) continue; const k = y * T.w + x; if (qa + (qb - qa) * t < T.dep[k]) continue; const z = k * 4, f = 1 - m.op; T.col[z] = T.col[z] * f + m.r * m.op; T.col[z + 1] = T.col[z + 1] * f + m.g * m.op; T.col[z + 2] = T.col[z + 2] * f + m.b * m.op; } }
  },
  hit: (b, x, y, w, h) => b && b[2] >= x && b[0] <= x + w && b[3] >= y && b[1] <= y + h,
  /* un carreau du décor fixe */
  tile(i, s) {
    const x = (i % this.tw) * TILE, y = (i / this.tw | 0) * TILE, w = Math.min(TILE, this.w - x), h = Math.min(TILE, this.h - y), T = { s, x, y, w: w * s, h: h * s, col: this.B.col, dep: this.B.dep }; T.col.fill(0, 0, w * h * s * s * 4); T.dep.fill(0, 0, w * h * s * s); const late = [];
    for (const r of this.recs.values()) { if (r.dyn || !this.hit(r.box, x, y, w, h)) continue; if (r.line) { late.push(r); continue; } if (!r.bins) this.bin(r); const l = r.bins[i]; if (!l) continue; if (r.m.tr) late.push(r); else this.raster(r, T, null, l); } for (const r of late) r.line ? this.lines(r, T) : this.raster(r, T, null, r.bins[i]);
    const D = this.stat.data, F = this.fog, W2 = w * s, C = T.col, h2 = s - 1;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const k = (b * s * W2 + a * s), A = k * 4, B = A + 4 * h2, E = A + W2 * 4 * h2, G_ = E + 4 * h2, al = C[A + 3] + C[B + 3] + C[E + 3] + C[G_ + 3], p = (y + b) * this.w + x + a, o = p * 4; this.dep[p] = Math.max(T.dep[k], T.dep[k + h2], T.dep[k + W2 * h2], T.dep[k + (W2 + 1) * h2]);
      if (al < .004) { D[o] = D[o + 1] = D[o + 2] = D[o + 3] = 0; if (!this.alpha) { D[o] = 176; D[o + 1] = 160; D[o + 2] = 96; D[o + 3] = 255; } continue; } const ia = 1 / al; toneMap((C[A] + C[B] + C[E] + C[G_]) * ia, (C[A + 1] + C[B + 1] + C[E + 1] + C[G_ + 1]) * ia, (C[A + 2] + C[B + 2] + C[E + 2] + C[G_ + 2]) * ia);
      let r = _TM[0], g = _TM[1], u = _TM[2]; if (F) { const q = this.dep[p], f = q ? (1 / q - F.near) / (F.far - F.near) : 0; if (f > 0) { const e = f > 1 ? 1 : f; r += (F.color.r * 255 - r) * e; g += (F.color.g * 255 - g) * e; u += (F.color.b * 255 - u) * e; } }
      D[o] = r; D[o + 1] = g; D[o + 2] = u; D[o + 3] = al * 63.75;
    }
    const f = this.frame.data, st = this.stat.data; for (let b = 0; b < h; b++) { const s = ((y + b) * this.w + x) * 4; f.set(st.subarray(s, s + w * 4), s); } this.dirty[i] = s === 1 ? 2 : 0; return [x, y, w, h];
  },
  /* pièces mobiles dans un rectangle, par-dessus le décor */
  patch(R, list) {
    const [x, y, w, h] = R, n = w * h * 4, B = this.D && this.D.dep.length >= n ? this.D : (this.D = { col: new Float32Array(n * 4), dep: new Float32Array(n), mask: new Uint8Array(n) }), W2 = w * 2, T = { x, y, w: W2, h: h * 2, col: B.col, dep: B.dep }; B.col.fill(0, 0, n * 4); B.mask.fill(0, 0, n);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const q = this.dep[(y + b) * this.w + x + a] * .9995, k = b * 2 * W2 + a * 2; B.dep[k] = B.dep[k + 1] = B.dep[k + W2] = B.dep[k + W2 + 1] = q; }
    let sh = false; for (const r of list) if (r.S && this.hit(r.S.box, x, y, w, h)) { sh = true; this.raster(r.S, T, B.mask); }
    if (this.progressive) for (const g of this.feet) { // petite ombre ronde sous les pieds
      const [fx, fy, rx, ry, fq] = g, X = (fx - x) * 2, Y = (fy - y) * 2; if (X + rx < 0 || Y + ry < 0 || X - rx > W2 || Y - ry > T.h) continue; sh = true;
      for (let j = Math.max(0, Y - ry | 0); j < Math.min(T.h, Y + ry); j++) for (let i = Math.max(0, X - rx | 0); i < Math.min(W2, X + rx); i++) { const u = (i - X) / rx, v = (j - Y) / ry; if (u * u + v * v < 1 && fq * 1.004 > B.dep[j * W2 + i]) B.mask[j * W2 + i] = 1; }
    }
    const late = []; for (const r of list) { if (r.sp || r.im) late.push(r); else if (this.hit(r.box, x, y, w, h)) { if (r.m.tr) late.push(r); else this.raster(r, T); } } for (const r of late) r.sp ? this.sprite(r.o, T) : r.im ? this.sparks(r.o, T) : this.raster(r, T);
    const C = B.col, D = this.stat.data, F = this.frame.data;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const k = b * 2 * W2 + a * 2, A = k * 4, E = A + W2 * 4, al = (C[A + 3] + C[A + 7] + C[E + 3] + C[E + 7]) / 4, o = ((y + b) * this.w + x + a) * 4, ms = sh ? (B.mask[k] + B.mask[k + 1] + B.mask[k + W2] + B.mask[k + W2 + 1]) * .085 : 0; if (al < .004 && !ms) continue; let r = D[o] * (1 - ms), g = D[o + 1] * (1 - ms), u = D[o + 2] * (1 - ms * .8);
      if (al >= .004) { const ia = .25 / al; toneMap((C[A] + C[A + 4] + C[E] + C[E + 4]) * ia, (C[A + 1] + C[A + 5] + C[E + 1] + C[E + 5]) * ia, (C[A + 2] + C[A + 6] + C[E + 2] + C[E + 6]) * ia); const f = 1 - al; r = r * f + _TM[0] * al; g = g * f + _TM[1] * al; u = u * f + _TM[2] * al; if (D[o + 3] < 255) F[o + 3] = Math.max(D[o + 3], al * 255); }
      F[o] = r; F[o + 1] = g; F[o + 2] = u;
    }
  },
  restore(R) { const [x, y, w, h] = R, S = this.stat.data, F = this.frame.data; for (let b = 0; b < h; b++) { const s = ((y + b) * this.w + x) * 4; F.set(S.subarray(s, s + w * 4), s); } },
  clip(b, m) { const x = Math.max(0, Math.floor(b[0] - m)), y = Math.max(0, Math.floor(b[1] - m)), X = Math.min(this.w, Math.ceil(b[2] + m)), Y = Math.min(this.h, Math.ceil(b[3] + m)); return X > x && Y > y ? [x, y, X - x, Y - y] : null; },
  touch(b) { if (!b) return; const x0 = Math.max(0, Math.floor((b[0] - 3) / TILE)), x1 = Math.min(this.tw - 1, Math.floor((b[2] + 3) / TILE)), y0 = Math.max(0, Math.floor((b[1] - 3) / TILE)), y1 = Math.min(this.th - 1, Math.floor((b[3] + 3) / TILE)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.dirty[y * this.tw + x] = 1; },
  /* pendant un déplacement : on glisse la dernière image, l'image nette suit dès l'arrêt */
  slide(cam) {
    const c = this.ctx, put = s => { const p = this.pv, a = new THREE.Vector3(), g = s.g; const k = s.f / 1, A = p.set(g[0], 0, g[1], 1).applyMatrix4(this.VP4), x = (A.x / A.w + 1) * this.w / 2, y = (1 - A.y / A.w) * this.h / 2, z = s.d / A.w; c.drawImage(s.cv, x - s.x * z, y - s.y * z, this.w * z, this.h * z); };
    c.imageSmoothingQuality = 'low'; if (this.home) put(this.home); if (this.snap) put(this.snap);
  },
  keep(old) { // photo de l'image courante et du point de sol visé
    const s = old || { cv: document.createElement('canvas') }; if (s.cv.width !== this.w || s.cv.height !== this.h) { s.cv.width = this.w; s.cv.height = this.h; } s.cv.getContext('2d').drawImage(this.domElement, 0, 0); const I = this.IV4, a = new THREE.Vector4(0, 0, -1, 1).applyMatrix4(I), b = new THREE.Vector4(0, 0, 1, 1).applyMatrix4(I); a.multiplyScalar(1 / a.w); b.multiplyScalar(1 / b.w); const t = a.y / (a.y - b.y), gx = a.x + (b.x - a.x) * t, gz = a.z + (b.z - a.z) * t, q = new THREE.Vector4(gx, 0, gz, 1).applyMatrix4(this.VS4); s.g = [gx, gz]; s.x = this.w / 2; s.y = this.h / 2; s.d = q.w; return s;
  },
  render(sc, cam) {
    const t0 = performance.now(); if (this.progressive && t0 - this.t < Math.max(40, this.cost * 1.8) && !this.busy && !this.refine) return; this.t = t0; this.pv = this.pv || new THREE.Vector4();
    sc.updateMatrixWorld(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const VPm = this.VP4 = (this.VP4 || new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), v = VPm.elements; let moved = this.reset;
    for (let i = 0; i < 16; i++) if (Math.abs(v[i] - this.cam[i]) > 1e-5 * (1 + Math.abs(v[i]))) moved = true;
    if (moved && this.progressive && !this.reset && this.ok) { // la caméra bouge encore
      let still = !!this.last; if (still) for (let i = 0; i < 16; i++) if (Math.abs(v[i] - this.last[i]) > 2e-4 * (1 + Math.abs(v[i]))) still = false; this.last = v.slice(); if (!this.sliding) { this.sliding = true; if (this.ok) this.snap = this.keep(this.snap); } this.slide(cam); this.busy = true; if (!still) return;
    }
    this.sliding = false; this.vp = v; this.py = cam.projectionMatrix.elements[5]; this.fog = sc.fog; const L = this.lights(sc), lk = !this.L || this.L.key !== L.key; this.L = L; this.dirtyN = this.dirty.some(d => d); const seen = new Set(), dyn = []; let shad = lk || moved && !this.smap;
    if (moved) { this.cam.set(v); this.VS4 = VPm.clone(); this.IV4 = VPm.clone().invert(); this.dirty.fill(1); this.rects = []; } if (lk) this.dirty.fill(1);
    const visit = (o, act, grp) => {
      if (!o.visible) return; if (this.live && o.userData.type && o.userData.update && !act) { act = true; grp = o; }
      const m = o.material; if (m && m.visible !== false && !m.isShaderMaterial && (o.isMesh || o.isSprite || o.isLine)) {
        if (o.isSprite) { if (m.opacity > .01) dyn.push({ sp: 1, o, box: this.dot(o) }); }
        else if (o.isInstancedMesh && m.isMeshBasicMaterial) { const b = this.cloud(o); if (b) dyn.push({ im: 1, o, box: b }); }
        else {
          const e = o.matrixWorld.elements; let r = this.recs.get(o), ch = false; const g = softGeo(o, this.progressive && (act || r && r.dyn) && !o.isInstancedMesh); if (!r) { r = { o, mw: new Float32Array(16), mv: 0, dyn: act || !!(this.live && m.transparent && !m.depthWrite), cast: o.castShadow, recv: o.receiveShadow, line: !!o.isLineSegments, act, grp: act ? grp : o.parent }; this.recs.set(o, r); ch = true; } seen.add(o);
          if (r.g !== g) { r.g = g; ch = true; } const q = r.mw; let mv = false; for (let i = 0; i < 16; i++) if (Math.abs(q[i] - e[i]) > 1e-4) { mv = true; break; } if (mv) { q.set(e); if (r.m && this.live && !r.dyn && ++r.mv >= 2) { r.dyn = true; this.touch(r.box); shad = shad || r.cast; } ch = true; }
          if (!r.m || r.mt !== m || r.dyn || m.map && (r.m.ver !== m.map.version || !r.m.t) || m.color.r + m.opacity !== r.mk || m.emissive && Math.abs(m.emissive.g - r.m.eg) > .01) { const f = !r.m || r.mt !== m || r.m.er; r.mt = m; r.mk = m.color.r + m.opacity; r.m = this.matOf(m); if (!r.dyn) ch = true; }
          if (r.dyn && this.progressive && (moved || this.dirtyN)) { r.mw.fill(0); }
          else if (r.dyn) { this.project(r, e); if (act && o.castShadow && this.L.m && !this.progressive) { r.S = r.S || { m: r.m }; r.S.g = g; r.S.m = r.m; this.project(r.S, e, true); } else r.S = null; if (r.box[2] >= 0 && r.box[0] <= this.w && r.box[3] >= 0 && r.box[1] <= this.h) dyn.push(r); }
          else if (ch || moved || lk) { if (!moved) this.touch(this.reach(r)); this.project(r, e); if (!moved) this.touch(this.reach(r)); if (ch && r.cast) shad = true; }
        }
      }
      for (const c of o.children) visit(c, act, grp);
    };
    visit(sc, false); if (this.recs.size !== seen.size) for (const [o, r] of this.recs) if (!seen.has(o)) { if (!r.dyn) { this.touch(this.reach(r)); if (r.cast) shad = true; } this.recs.delete(o); }
    if (shad && L.m) this.shadows();
    // carreaux à refaire, du centre vers les bords : d'abord une passe rapide, puis l'image fine
    const cx = this.w / 2, cy = this.h / 2, t1 = performance.now(), dist = i => Math.hypot((i % this.tw + .5) * TILE - cx, ((i / this.tw | 0) + .5) * TILE - cy) + (this.dirty[i] === 2 ? 1e5 : 0); let todo = []; this.dirty.forEach((d, i) => { if (d) todo.push(i); }); todo.sort((a, b) => dist(a) - dist(b)); const many = todo.length > 14; let k = 0;
    for (const i of todo) { const fine = !this.progressive || !many || this.dirty[i] === 2; if (k && this.dirty[i] === 2 && many && this.dirty[todo[0]] === 1) break; const [x, y, w, h] = this.tile(i, fine ? 2 : 1); this.ctx.putImageData(this.frame, 0, 0, x, y, w, h); k++; if (this.progressive && performance.now() - t1 > 60) break; }
    const coarse = this.dirty.includes(1), fine = this.dirty.includes(2); this.busy = this.progressive && (coarse || k > 0 && !fine); this.refine = fine; this.reset = false; this.info.render.calls = this.recs.size; if (coarse || k && this.progressive) { if (!coarse) this.ok = true; return; } this.ok = true;
    // pièces mobiles : rectangles regroupés
    let R = []; const by = new Map(); for (const r of dyn) { // un seul rectangle par personnage ou par bâtiment
      let g = by.get(r.grp || r); if (!g) by.set(r.grp || r, g = [1e9, 1e9, -1e9, -1e9]); for (const b of [r.box, r.S && r.S.box]) if (b) { g[0] = Math.min(g[0], b[0]); g[1] = Math.min(g[1], b[1]); g[2] = Math.max(g[2], b[2]); g[3] = Math.max(g[3], b[3]); }
    } for (const [k, b] of by) { if (k.userData && k.userData.type) b[3] += (b[3] - b[1]) * .16; const c = this.clip(b, 2); if (c) R.push(c); }
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < R.length && !ch; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (a[0] <= b[0] + b[2] && b[0] <= a[0] + a[2] && a[1] <= b[1] + b[3] && b[1] <= a[1] + a[3]) { const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); R[i] = [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]; R.splice(j, 1); ch = true; break; } } }
    this.feet = []; const vm = this.vp; for (const g of by.keys()) if (g.userData && g.userData.type) {
      const e = g.matrixWorld.elements, sc_ = Math.hypot(e[0], e[1], e[2]), w = vm[3] * e[12] + vm[7] * e[13] + vm[11] * e[14] + vm[15], X = ((vm[0] * e[12] + vm[4] * e[13] + vm[8] * e[14] + vm[12]) / w + 1) * this.w / 2, Y = (1 - (vm[1] * e[12] + vm[5] * e[13] + vm[9] * e[14] + vm[13]) / w) * this.h / 2, r = sc_ * (g.userData.type === 'cavalry' ? .3 : g.userData.type === 'ballista' ? .42 : .17) * this.py * this.h / w; this.feet.push([X - r * .15, Y, r, r * .62, 1 / w]);
    }
    for (const r of this.rects) this.restore(r); for (const r of R) { this.restore(r); this.patch(r, dyn); } for (const r of this.rects.concat(R)) this.ctx.putImageData(this.frame, 0, 0, r[0], r[1], r[2], r[3]); this.rects = R;
    if (this.progressive && !this.home) this.home = this.keep(); this.cost = this.cost * .7 + (performance.now() - t0) * .3;
  },
  /* étendue à l'écran d'un objet et de son ombre */
  reach(r) { if (!r.box) return null; const b = r.box; if (!r.cast) return b; const h = b[3] - b[1]; return [b[0] - h * 1.4, b[1] - h * .6, b[2] + h * .6, b[3] + h * .6]; },
  dot(o) { const e = o.matrixWorld.elements, v = this.vp, w = v[3] * e[12] + v[7] * e[13] + v[11] * e[14] + v[15], x = ((v[0] * e[12] + v[4] * e[13] + v[8] * e[14] + v[12]) / w + 1) * this.w / 2, y = (1 - (v[1] * e[12] + v[5] * e[13] + v[9] * e[14] + v[13]) / w) * this.h / 2, r = Math.hypot(e[0], e[1], e[2]) * .25 * this.py * this.h / w + 1; return [x - r, y - r, x + r, y + r]; },
  cloud(o) { const M = o.instanceMatrix.array, v = this.vp; let b = null; for (let k = 0; k < o.count; k++) { const i = k * 16; if (Math.hypot(M[i], M[i + 1], M[i + 2]) < .01) continue; const x = M[i + 12], y = M[i + 13], z = M[i + 14], w = v[3] * x + v[7] * y + v[11] * z + v[15], X = ((v[0] * x + v[4] * y + v[8] * z + v[12]) / w + 1) * this.w / 2, Y = (1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / w) * this.h / 2; b = b || [1e9, 1e9, -1e9, -1e9]; b[0] = Math.min(b[0], X - 4); b[1] = Math.min(b[1], Y - 4); b[2] = Math.max(b[2], X + 4); b[3] = Math.max(b[3], Y + 4); } return b; }
};

/* ---------- personnages allégés : vus de loin, 12 000 triangles ne servent à rien ---------- */
const _lod = new WeakMap();
function lodGeo(g) {
  if (_lod.has(g)) return _lod.get(g); const n = g.index ? g.index.count : g.attributes.position.count; if (n < 150 || !g.attributes.normal) { _lod.set(g, g); return g; }
  const s = g.index ? g.toNonIndexed() : g, P = s.attributes.position.array, N = s.attributes.normal.array, U = s.attributes.uv && s.attributes.uv.array, K_ = s.attributes.color && s.attributes.color.array, v = [], bb = new THREE.Box3().setFromBufferAttribute(s.attributes.position), z = bb.getSize(new THREE.Vector3()), dims = [z.x, z.y, z.z].map(d => Math.max(d / Math.max(2, Math.min(9, Math.round(d / .05))), 1e-4)), M = new Map(), id = new Int32Array(n), mn = [bb.min.x, bb.min.y, bb.min.z], C = [];
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(a => Math.round((P[i * 3 + a] - mn[a]) / dims[a])).join(); let c = M.get(k); if (c === undefined) { c = C.length; M.set(k, c); C.push([0, 0, 0, 0]); } id[i] = c; const q = C[c]; q[0] += P[i * 3]; q[1] += P[i * 3 + 1]; q[2] += P[i * 3 + 2]; q[3]++; }
  const p = [], q = [], u = [], seen = new Set(); for (let i = 0; i < n; i += 3) { const a = id[i], b = id[i + 1], c = id[i + 2]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join() + (N[i * 3] > 0) + (N[i * 3 + 1] > 0) + (N[i * 3 + 2] > 0); if (seen.has(key)) continue; seen.add(key); for (let k = 0; k < 3; k++) { const e = C[id[i + k]]; p.push(e[0] / e[3], e[1] / e[3], e[2] / e[3]); q.push(N[(i + k) * 3], N[(i + k) * 3 + 1], N[(i + k) * 3 + 2]); if (U) u.push(U[(i + k) * 2], U[(i + k) * 2 + 1]); if (K_) v.push(K_[(i + k) * 3], K_[(i + k) * 3 + 1], K_[(i + k) * 3 + 2]); } }
  let r = g; if (p.length / 9 > 10 && p.length / 3 < n * .8) { r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); if (U) r.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (K_) r.setAttribute('color', new THREE.Float32BufferAttribute(v, 3)); }
  _lod.set(g, r); return r;
}
