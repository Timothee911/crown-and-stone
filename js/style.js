'use strict';
/* ============================================================
   STYLE « MAQUETTE PEINTE » : volumes épais, arêtes claires,
   toits courbes en grosses planches, couleurs franches.
   Toutes les teintes vivent dans une seule petite texture : un
   bâtiment entier ne coûte donc qu'un seul appel de dessin.
   ============================================================ */
const C = {
  stone: 0xa9a5b6, stoneD: 0x817e98, stoneL: 0xd3ced8, white: 0xeee6d8, wood: 0xb8713c, woodD: 0x7e492a, woodL: 0xe0a964, dirt: 0xa5835c, sand: 0xd9b980,
  blue: 0x2b62d4, blueD: 0x1d459c, blueL: 0x6aa0f2, gold: 0xf8bd36, goldD: 0xc98a1c, red: 0xd9483a, cream: 0xf6ead0, hole: 0x2b2742, iron: 0x5b617a, steel: 0xb9c4d8, straw: 0xeec05c, water: 0x4fb3e0,
  leaf: 0x7fae3c, leafD: 0x5b8c2f, leather: 0x8f5634, teal: 0x4fa7a0
};
const ROOF = {
  plank: [0xb98a55, 0xa97a48, 0xc79a63, 0x9a6d3f], sage: [0x9dae6c, 0x8c9f5e, 0xadbc7e, 0x7f9257], straw: [0xedbf5b, 0xdfab49, 0xf5d07c, 0xd29d3d],
  blue: [0x4d7fd6, 0x3f6fc6, 0x6293e4, 0x3863b4], slate: [0x73809f, 0x65728f, 0x8390ae, 0x5a6683], red: [0xcf6a48, 0xbd5b3b, 0xdd7d59, 0xaf5135], royal: [0x3558c4, 0x2b4bb0, 0x4469d6, 0x243f9a],
  crimson: [0xc93a48, 0xb52e3e, 0xdd5561, 0x982334], sun: [0xf4b833, 0xe3a224, 0xffcf5c, 0xc98718], violet: [0x7d52d6, 0x6b42c0, 0x936de6, 0x5634a4]
};
const PAVE = [0xa09aa8, 0x8f8a99, 0xb0aab4, 0x988f96], ROCKB = [0x62729a, 0x7081aa, 0x8494bb, 0x546388];
const roofOf = t => [ROOF.plank, ROOF.sage, ROOF.sage, ROOF.blue, ROOF.royal][t], trimOf = t => [C.woodL, C.woodL, C.stoneL, C.gold, C.gold][t];

/* ---------- palette : une case de 32 px par teinte, dégradée du pied (sombre) à l'arête (claire) ---------- */
const PAL = { n: 0, map: new Map(), cv: null, tex: null, mat: null };
function palInit() {
  PAL.cv = document.createElement('canvas'); PAL.cv.width = PAL.cv.height = 1024; PAL.cx = PAL.cv.getContext('2d');
  const t = PAL.tex = new THREE.CanvasTexture(PAL.cv); t.encoding = THREE.sRGBEncoding; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  PAL.mat = dullMat({ map: t, roughness: .86 });
}
function tone(hex) {
  let i = PAL.map.get(hex); if (i !== undefined) return i; if (!PAL.cv) palInit(); i = PAL.n++; PAL.map.set(hex, i);
  let r = hex >> 16, g = hex >> 8 & 255, b = hex & 255; const l0 = r * .3 + g * .59 + b * .11, q = v => Math.max(0, Math.min(255, (l0 + (v - l0) * 1.22) * .86)); r = q(r); g = q(g); b = q(b); const x = i % 32 * 32, y = (i / 32 | 0) * 32, gr = PAL.cx.createLinearGradient(0, y + 2, 0, y + 30), c = (k, w) => `rgb(${[r * k + w, g * k + w, b * k + w * 1.1].map(v => Math.max(0, Math.min(255, v | 0)))})`;
  gr.addColorStop(0, c(1.12, 26)); gr.addColorStop(.1, c(1.06, 10)); gr.addColorStop(.22, c(1, 0)); gr.addColorStop(.6, c(.9, 0)); gr.addColorStop(1, `rgb(${r * .62 | 0},${g * .6 | 0},${Math.min(255, b * .74 + 8) | 0})`);
  PAL.cx.fillStyle = gr; PAL.cx.fillRect(x, y, 32, 32); PAL.tex.needsUpdate = true; return i;
}
const pickc = (R, a) => a[R() * a.length | 0];

/* ---------- Kit : accumule des formes dans une seule géométrie ---------- */
function Kit(src) { if (src) { this.d = src.d; } else this.d = { P: [], N: [], U: [] }; this.M = new THREE.Matrix4(); }
const _kq = new THREE.Quaternion(), _ke = new THREE.Euler(), _kp = new THREE.Vector3(), _ks = new THREE.Vector3(), _km = new THREE.Matrix4(), _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _k3 = new THREE.Vector3();
Kit.prototype.at = function (x, y, z, ry, rx, rz, s) { const k = new Kit(this); k.M.copy(this.M).multiply(_km.compose(_kp.set(x || 0, y || 0, z || 0), _kq.setFromEuler(_ke.set(rx || 0, ry || 0, rz || 0, 'YXZ')), _ks.setScalar(s || 1))); return k; };
Kit.prototype.v = function (p, n, c, t) { // sommet : position, normale (repère local), teinte, hauteur dans le dégradé
  const d = this.d; _k1.set(p[0], p[1], p[2]).applyMatrix4(this.M); _k2.set(n[0], n[1], n[2]).transformDirection(this.M); d.P.push(_k1.x, _k1.y, _k1.z); d.N.push(_k2.x, _k2.y, _k2.z);
  const i = tone(c); d.U.push((i % 32 * 32 + 16) / 1024, 1 - ((i / 32 | 0) * 32 + 2 + (1 - t) * 28) / 1024);
};
const nrm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
// polygone convexe ; out = direction extérieure (corrige l'orientation) ; ts = position dans le dégradé par sommet
Kit.prototype.poly = function (pts, c, ts, out) {
  let n = nrm(pts[0], pts[1], pts[2]), P = pts, T = Array.isArray(ts) ? ts : pts.map(() => ts); if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { P = [...pts].reverse(); T = [...T].reverse(); n = n.map(v => -v); }
  for (let i = 1; i < P.length - 1; i++) { this.v(P[0], n, c, T[0]); this.v(P[i], n, c, T[i]); this.v(P[i + 1], n, c, T[i + 1]); }
};
/* bloc à arêtes adoucies. o : ry, rx, rz, t (resserrement du haut), b (chanfrein), tz (resserrement en z) */
Kit.prototype.box = function (w, h, d, c, x, y, z, o) {
  o = o || {}; const k = this.at(x, y, z, o.ry, o.rx, o.rz), m = Math.min(w, h, d), b = o.b !== undefined ? o.b : m > .09 ? Math.min(.055, m * .2) : 0, hx = w / 2, hz = d / 2, tp = o.t === undefined ? 1 : o.t, tz = o.tz === undefined ? tp : o.tz;
  const pt = (ax, sx, sy, sz) => { const Y = sy > 0 ? h - (ax === 1 ? 0 : b) : (ax === 1 ? 0 : b), q = Y / h; return [sx * (hx - (ax === 0 ? 0 : b)) * (1 + (tp - 1) * q), Y, sz * (hz - (ax === 2 ? 0 : b)) * (1 + (tz - 1) * q)]; };
  const S = [-1, 1], sh = p => .04 + .72 * p[1] / h;
  for (const s of S) {
    const X = [pt(0, s, -1, -1), pt(0, s, 1, -1), pt(0, s, 1, 1), pt(0, s, -1, 1)], Z = [pt(2, -1, -1, s), pt(2, 1, -1, s), pt(2, 1, 1, s), pt(2, -1, 1, s)], Y = [pt(1, -1, s, -1), pt(1, 1, s, -1), pt(1, 1, s, 1), pt(1, -1, s, 1)];
    k.poly(X, c, X.map(sh), [s, 0, 0]); k.poly(Z, c, Z.map(sh), [0, 0, s]); if (s > 0 || y > .02 || o.bot) k.poly(Y, c, s > 0 ? .84 : .1, [0, s, 0]);
  }
  if (!b) return this;
  for (const a of S) for (const e of S) {
    if (a > 0) { k.poly([pt(1, -1, a, e), pt(1, 1, a, e), pt(2, 1, a, e), pt(2, -1, a, e)], c, 1, [0, a, e]); k.poly([pt(1, e, a, -1), pt(1, e, a, 1), pt(0, e, a, 1), pt(0, e, a, -1)], c, 1, [e, a, 0]); }
    k.poly([pt(0, a, -1, e), pt(0, a, 1, e), pt(2, a, 1, e), pt(2, a, -1, e)], c, [.3, .97, .97, .3], [a, 0, e]);
    k.poly([pt(0, a, 1, e), pt(1, a, 1, e), pt(2, a, 1, e)], c, 1, [a, 1, e]);
  }
  return this;
};
/* forme de révolution : profil [[rayon, y, teinte?], …] du bas vers le haut */
Kit.prototype.lathe = function (prof, c, x, y, z, seg, o) {
  o = o || {}; const k = this.at(x, y, z, o.ry, o.rx, o.rz); seg = seg || 10; const y0 = prof[0][1], y1 = prof[prof.length - 1][1], T = v => .06 + .82 * (v - y0) / (y1 - y0 || 1);
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, a] = prof[i], [r1, b] = prof[i + 1], cc = prof[i + 1][2] || c, l = Math.hypot(b - a, r0 - r1) || 1, ny = (r0 - r1) / l, nh = (b - a) / l; const e0 = prof[i + 1][2] ? .15 : T(a), e1 = prof[i + 1][2] ? .85 : T(b);
    for (let s = 0; s < seg; s++) {
      const p = s / seg * 6.2832, q = (s + 1) / seg * 6.2832, mid = (p + q) / 2, cp = Math.cos(p), sp_ = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q); const A = [cp * r0, a, sp_ * r0], B = [cq * r0, a, sq * r0], D = [cq * r1, b, sq * r1], E = [cp * r1, b, sp_ * r1];
      const np = o.flat ? [Math.cos(mid) * nh, ny, Math.sin(mid) * nh] : [cp * nh, ny, sp_ * nh], nq = o.flat ? np : [cq * nh, ny, sq * nh];
      if (r1 > 1e-4) { k.v(A, np, cc, e0); k.v(E, np, cc, e1); k.v(D, nq, cc, e1); } if (r0 > 1e-4) { k.v(A, np, cc, e0); k.v(D, nq, cc, e1); k.v(B, nq, cc, e0); }
    }
  }
  return this;
};
Kit.prototype.cyl = function (rt, rb, h, c, x, y, z, seg, o) { const b = Math.min(.04, rt * .25); return this.lathe([[rb, 0], [rt, h - b], [rt - b, h, 0], [0, h]], c, x, y, z, seg, o); };
Kit.prototype.cone = function (r, h, c, x, y, z, seg, o) { return this.lathe([[0, 0], [r, 0], [r * .45, h * .45], [0, h]], c, x, y, z, seg, o); };
Kit.prototype.ball = function (r, c, x, y, z, sy, seg) { sy = sy || 1; const p = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI; p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); } return this.lathe(p, c, x, y, z, seg || 9); };
Kit.prototype.beam = function (a, b, th, c, tb) { // poutre entre deux points
  _k1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _k1.length(); _kq.setFromUnitVectors(_k2.set(0, 1, 0), _k1.normalize()); const k = new Kit(this); k.M.copy(this.M).multiply(_km.compose(_kp.set(a[0], a[1], a[2]), _kq, _ks.setScalar(1))); k.box(th, L, tb || th, c, 0, 0, 0, { bot: 1 }); return this;
};
Kit.prototype.log = function (r, L, c, x, y, z, axis, end) { // rondin couché, bouts clairs
  const k = axis === 'x' ? this.at(x - L / 2, y, z, 0, 0, -Math.PI / 2) : this.at(x, y, z - L / 2, 0, Math.PI / 2); const e = end || C.woodL; k.lathe([[0, 0], [r * .8, 0, e], [r, .02, c], [r, L - .02, c], [r * .8, L, e], [0, L, e]], c, 0, 0, 0, 8); return this;
};
Kit.prototype.rock = function (r, c, x, y, z, seed, sy) { // caillou à facettes
  const R = rng(seed || 1), g = _rockG || (_rockG = new THREE.IcosahedronGeometry(1, 1)), p = g.attributes.position, m = new Map(), k = this.at(x, y, z, R() * 6), key = i => p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2);
  const P = i => { const q = key(i); if (!m.has(q)) m.set(q, .78 + R() * .34); const s = m.get(q) * r; return [p.getX(i) * s, Math.max(-.25 * r, p.getY(i) * s) * (sy || 1), p.getZ(i) * s]; };
  for (let i = 0; i < p.count; i += 3) { const a = P(i), b = P(i + 1), d = P(i + 2), n = nrm(a, b, d), cc = Array.isArray(c) ? pickc(R, c) : c; k.poly([a, b, d], cc, .3 + .62 * Math.max(0, n[1])); } return this;
};
let _rockG = null;
Kit.prototype.slab = function (a, b, c_, d, th, c, T) { // quadrilatère épais : dessus + tranches
  const n = nrm(a, b, c_), f = n[1] < 0 ? -1 : 1, lo = p => [p[0] - n[0] * th * f, p[1] - n[1] * th * f, p[2] - n[2] * th * f], q = [a, b, c_, d], L = q.map(lo), m = [0, 1, 2].map(i => (a[i] + c_[i]) / 2); this.poly(q, c, T || [.78, .78, .62, .62], [n[0] * f, n[1] * f, n[2] * f]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, e = [(q[i][0] + q[j][0]) / 2 - m[0], (q[i][1] + q[j][1]) / 2 - m[1], (q[i][2] + q[j][2]) / 2 - m[2]]; this.poly([q[i], q[j], L[j], L[i]], c, [.98, .98, .5, .5], e); } return this;
};
Kit.prototype.done = function (g, m) { // termine : un seul maillage
  const d = this.d; if (!d.P.length) return null; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(d.P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(d.N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(d.U, 2)); const o = pr(new THREE.Mesh(q, m || PAL.mat)); g.add(o); return o;
};
/* pièce mobile : un groupe avec son propre maillage */
function part(g, x, y, z, fn, ry) { const o = group(g, x, y, z, ry || 0), k = new Kit(); fn(k); k.done(o); return o; }

/* ---------- toit courbe à deux pans, faîtage le long de z ----------
   o : ov débord, sag relevé des bouts, cols teintes, trim rives, wall teinte des pignons, cloth tissu posé dessus */
Kit.prototype.roof = function (w, d, h, x, y, z, ry, o) {
  o = o || {}; const k = this.at(x, y, z, ry), ov = o.ov === undefined ? .26 : o.ov, L = d + 2 * ov, W2 = w / 2 + ov, sw = (w / 2) / W2, pw = o.pow || 1.35, e = Math.pow(1 - sw, pw), sag = o.sag === undefined ? .16 : o.sag, cols = o.cols || ROOF.sage, trim = o.trim || C.woodL, R = rng(Math.round(w * 97 + d * 31 + h * 11 + (x + 9) * 7 + (z + 9) * 5));
  const F = (s, zz, side, up) => { const q = 2 * zz / L, l = Math.min(1, s), Y = h * (Math.pow(1 - l, pw) - e) / (1 - e) + sag * q * q * (1 - s * .55), dy = -h * pw * Math.pow(Math.max(.02, 1 - l), pw - 1) / (1 - e), nl = Math.hypot(dy, W2); return [side * (s * W2 + (up || 0) * -dy / nl), Y + (up || 0) * W2 / nl, zz]; };
  const n = o.rows || Math.max(3, Math.round(Math.hypot(W2, h) / .36));
  for (const sd of [-1, 1]) {
    for (let r = 0; r < n; r++) { let a = -L / 2; const s0 = Math.max(0, r / n - .03), s1 = (r + 1) / n; while (a < L / 2 - .01) { let pwid = (o.plank || .34) * (.75 + R() * .7); if (L / 2 - a - pwid < .16) pwid = L / 2 - a; const b = a + pwid, g = .012, j = R() * .035, lo = s1 + (r === n - 1 ? R() * .035 : .015); k.slab(F(s0, a + g, sd, .05), F(s0, b - g, sd, .05), F(lo, b - g, sd, .085 + j), F(lo, a + g, sd, .085 + j), .075, pickc(R, cols)); a = b; } }
    for (let r = 0; r < 4; r++) for (const [a, b] of [[-L / 2, 0], [0, L / 2]]) k.poly([F(r / 4, a, sd), F(r / 4, b, sd), F((r + 1) / 4, b, sd), F((r + 1) / 4, a, sd)], cols[3], .1, [0, 1, 0]);
    for (const q of [-1, 1]) for (let r = 0; r < 4; r++) { const zz = q * L / 2, i = zz - q * .13, u = zz + q * .05; k.slab(F(r / 4, i, sd, .15), F(r / 4, u, sd, .15), F((r + 1) / 4 + (r === 3 ? .05 : 0), u, sd, .15), F((r + 1) / 4 + (r === 3 ? .05 : 0), i, sd, .15), .2, trim, .9); }
  }
  const nc = Math.max(3, Math.round(L / .5)); for (let i = 0; i < nc; i++) { const a = -L / 2 + i * L / nc, b = a + L / nc, A = F(0, a, 1), B_ = F(0, b, 1); k.beam([0, A[1] + .1, a - (i ? 0 : .07)], [0, B_[1] + .1, b + (i === nc - 1 ? .07 : 0)], .17, o.cap || trim, .15); }
  if (o.wall) for (const q of [-1, 1]) { const zz = q * d / 2, P = [[-w / 2, 0, zz]]; for (let i = 3; i >= 0; i--) P.push(F(sw * i / 4, zz, -1)); for (let i = 1; i <= 3; i++) P.push(F(sw * i / 4, zz, 1)); P.push([w / 2, 0, zz]); k.poly(P, o.wall, P.map(p => .3 + .4 * p[1] / h), [0, 0, q]); }
  if (o.cloth) { // grand tissu jeté sur le faîtage, bordé de clair, avec une croix ou une couronne
    const cw = o.clothW || .95, zc = o.clothZ || 0, bot = .74; for (const sd of [-1, 1]) {
      for (let r = 0; r < 3; r++) { const s0 = bot * r / 3, s1 = bot * (r + 1) / 3; k.slab(F(s0, zc - cw / 2, sd, .17), F(s0, zc + cw / 2, sd, .17), F(s1, zc + cw / 2, sd, .17), F(s1, zc - cw / 2, sd, .17), .05, o.cloth, .8); for (const q of [-1, 1]) k.slab(F(s0, zc + q * cw / 2 - .035, sd, .19), F(s0, zc + q * cw / 2 + .035, sd, .19), F(s1, zc + q * cw / 2 + .035, sd, .19), F(s1, zc + q * cw / 2 - .035, sd, .19), .04, o.hem || C.cream, .95); }
      k.slab(F(bot, zc - cw / 2, sd, .17), F(bot, zc + cw / 2, sd, .17), F(bot + .14, zc + .02, sd, .17), F(bot + .14, zc - .02, sd, .17), .05, o.cloth, .7);
      const E = o.hem || C.cream; if (o.crown) { k.slab(F(.5, zc - .24, sd, .2), F(.5, zc + .24, sd, .2), F(.58, zc + .22, sd, .2), F(.58, zc - .22, sd, .2), .03, C.gold, .95); for (const q of [-.17, 0, .17]) k.slab(F(.32, zc + q - .015, sd, .2), F(.32, zc + q + .015, sd, .2), F(.5, zc + q + .085, sd, .2), F(.5, zc + q - .085, sd, .2), .03, C.gold, .95); }
      else { k.slab(F(.26, zc - .065, sd, .2), F(.26, zc + .065, sd, .2), F(.62, zc + .065, sd, .2), F(.62, zc - .065, sd, .2), .03, E, .95); k.slab(F(.36, zc - .22, sd, .2), F(.36, zc + .22, sd, .2), F(.46, zc + .22, sd, .2), F(.46, zc - .22, sd, .2), .03, E, .95); }
    }
  }
  return F;
};
/* toit rond ou carré en écailles, un peu cloche (seg = 4 : pyramide) */
Kit.prototype.cap = function (r, h, x, y, z, cols, o) {
  o = o || {}; const seg = o.seg || 9, k = this.at(x, y, z, o.ry || 0), R = rng(Math.round(r * 77 + h * 13 + (x + 9) * 3)), n = o.rows || Math.max(3, Math.round(h / .34)), P = (s, a, u) => { const rr = r * (Math.pow(s, 1.25) * .82 + s * .18) + (u || 0), Y = h * (1 - s) + (u || 0) * .4; return [Math.cos(a) * rr, Y, Math.sin(a) * rr]; };
  const m = o.per || (seg === 4 ? 3 : 1); for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) { const a0 = s / seg * 6.2832 + (o.a0 || 0), a1 = (s + 1) / seg * 6.2832 + (o.a0 || 0), A = P(Math.max(0, i / n - .02), a0, .02), B_ = P(Math.max(0, i / n - .02), a1, .02), D = P((i + 1) / n + .02, a1, .055), E = P((i + 1) / n + .02, a0, .055), lp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; for (let j = 0; j < m; j++) k.slab(lp(A, B_, j / m), lp(A, B_, (j + 1) / m), lp(E, D, (j + 1) / m - .012), lp(E, D, j / m + .012), .06, pickc(R, cols), [.86, .86, .6, .6]); }
  k.poly(Array.from({ length: seg }, (_, s) => P(1, s / seg * 6.2832 + (o.a0 || 0))), cols[3], .05, [0, -1, 0]);
  if (o.tip !== 0) { k.ball(.1 * (o.ts || 1), o.tip || C.gold, 0, h + .06, 0); k.cone(.05 * (o.ts || 1), .26 * (o.ts || 1), o.tip || C.gold, 0, h + .12, 0, 6); } return this;
};
Kit.prototype.pyr = function (w, h, x, y, z, cols, o) { return this.cap(w * .7071, h, x, y, z, cols, { seg: 4, a0: Math.PI / 4, ...(o || {}) }); };

/* ---------- morceaux récurrents ---------- */
// corps de maison légèrement évasé au pied, chaînage d'angle, pierres saillantes
Kit.prototype.body = function (w, h, d, c, x, y, z, o) {
  o = o || {}; const R = rng(Math.round(w * 71 + d * 37 + h * 19 + (x + 9) * 5)), k = this.at(x, y, z, o.ry); k.box(w, h, d, c, 0, 0, 0, { t: o.t || .95, b: .05 }); const L = o.acc || C.stoneL;
  if (o.base !== 0) k.box(w + .14, o.base || .2, d + .14, o.bc || C.stoneD, 0, 0, 0);
  if (o.posts) for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([a * (w / 2), 0, b * (d / 2)], [a * w * .475, h, b * d * .475], .17, o.posts);
  else if (o.quoin !== 0) for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0, q = .2; q < h - .1; i++, q += .23) { const f = 1 - .05 * q / h, s = i % 2 ? .3 : .2; k.box(s, .2, i % 2 ? .2 : .3, L, a * (w / 2 * f - s / 2 + .035), q, b * (d / 2 * f - (i % 2 ? .1 : .15) + .035)); }
  if (o.stones !== 0) { const n = Math.round((w + d) * h * 1.1); for (let i = 0; i < n; i++) { const f = R() * 4 | 0, q = .25 + R() * (h - .5), s = .18 + R() * .18, cc = [C.stoneL, C.stoneD, c][R() * 3 | 0], ff = 1 - .05 * q / h; if (f < 2) k.box(s, .13, .08, cc, (R() - .5) * (w - .7), q, (f ? 1 : -1) * d / 2 * ff); else k.box(.08, .13, s, cc, (f > 2 ? 1 : -1) * w / 2 * ff, q, (R() - .5) * (d - .7)); } }
  return this;
};
Kit.prototype.win = function (x, y, z, ry, w, h, c) { const k = this.at(x, y, z, ry); w = w || .3; h = h || .42; k.box(w + .14, .09, .14, c || C.stoneL, 0, -.07, .02); k.box(w + .1, h + .06, .06, c || C.stoneL, 0, 0, .01); k.box(w, h * .72, .05, C.hole, 0, .03, .035, { b: 0 }); k.lathe([[w / 2, 0], [w / 2, .05], [0, .05]], C.hole, 0, .03 + h * .7, .01, 10, { rx: Math.PI / 2 }); k.box(.05, h, .06, c || C.stoneL, 0, .02, .045, { b: 0 }); return this; };
Kit.prototype.door = function (x, y, z, ry, w, h, c, f) { // porte cintrée, encadrement de grosses pierres
  const k = this.at(x, y, z, ry), r = w / 2; f = f || C.stoneL; for (const s of [-1, 1]) { k.box(.17, (h - r) / 2, .18, f, s * (r + .06), 0, 0); k.box(.2, (h - r) / 2, .2, f, s * (r + .06), (h - r) / 2, 0); } for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * Math.PI; k.box(.2, .17, .2, f, Math.cos(a) * (r + .01), h - r + Math.sin(a) * (r + .01) - .02, 0, { rz: a - Math.PI / 2 }); }
  k.box(w, h - r, .08, c || C.wood, 0, 0, .0, { b: 0 }); k.lathe([[0, 0], [r, 0], [r, .08], [0, .08]], c || C.wood, 0, h - r, -.04, 12, { rx: Math.PI / 2 }); k.box(.03, h - .05, .03, C.woodD, 0, 0, .045, { b: 0 }); for (const q of [.16, .58]) k.box(w * .94, .07, .03, C.iron, 0, h * q, .05, { b: 0 }); k.ball(.045, C.gold, r * .3, h * .4, .08); return this;
};
Kit.prototype.stakes = function (x0, z0, x1, z1, h, tip, r) { const L = Math.hypot(x1 - x0, z1 - z0); r = r || .1; const n = Math.max(1, Math.round(L / (r * 2.25))), R = rng(Math.round((x0 + z1 + 9) * 31)); for (let i = 0; i <= n; i++) { const q = h * (.9 + R() * .22); this.lathe([[r * 1.08, 0], [r, q], [r, q + .001, tip || C.woodL], [0, q + r * 1.7, tip || C.woodL]], C.wood, x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n, 7); } return this; };
Kit.prototype.fence = function (x0, z0, x1, z1, h, tip) { // gros poteaux et deux lisses
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / .72)); h = h || .55; for (let i = 0; i <= n; i++) this.lathe([[.085, 0], [.08, h], [.08, h + .001, tip || C.woodL], [0, h + .13, tip || C.woodL]], C.woodD, x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n, 7); for (const q of [.4, .78]) this.beam([x0, h * q, z0], [x1, h * q + .02, z1], .075, C.wood); return this;
};
Kit.prototype.barrel = function (x, y, z, s, c) { s = s || 1; return this.lathe([[0, 0], [.15 * s, 0], [.19 * s, .1 * s, C.woodD], [.2 * s, .16 * s, C.iron], [.2 * s, .28 * s, c || C.wood], [.19 * s, .34 * s, C.iron], [.155 * s, .44 * s, C.woodD], [.13 * s, .44 * s, C.woodL], [0, .41 * s, C.woodL]], C.wood, x, y, z, 9); };
Kit.prototype.crate = function (x, y, z, s, ry) { s = (s || 1) * .36; const k = this.at(x, y, z, ry); k.box(s, s, s, C.woodL, 0, 0, 0); for (const a of [-1, 1]) { k.box(s * 1.1, s * .2, s * 1.1, C.wood, 0, a < 0 ? 0 : s * .84, 0); } return this; };
Kit.prototype.sack = function (x, y, z, s, c) { s = s || 1; return this.lathe([[0, 0], [.17 * s, .02], [.19 * s, .13 * s], [.1 * s, .27 * s], [.06 * s, .3 * s], [.1 * s, .37 * s], [0, .35 * s]], c || C.cream, x, y, z, 8); };
Kit.prototype.shield = function (x, y, z, ry, s, c, e) { const k = this.at(x, y, z, ry, 0, 0, s || 1), S = [[-.2, .24], [.2, .24], [.19, 0], [0, -.27], [-.19, 0]]; for (const [f, zz, cc] of [[1.22, 0, e || C.gold], [1, .035, c || C.blue]]) { const P = S.map(p => [p[0] * f, p[1] * f, zz + .04]); k.poly(P, cc, P.map(p => .6 + p[1]), [0, 0, 1]); P.forEach((p, i) => { const q = P[(i + 1) % 5]; k.poly([p, q, [q[0], q[1], zz - .02], [p[0], p[1], zz - .02]], cc, .4, [p[0] + q[0], p[1] + q[1], 0]); }); } k.box(.07, .3, .03, C.cream, 0, -.13, .07, { b: 0 }); k.box(.24, .07, .03, C.cream, 0, .02, .07, { b: 0 }); return this; };
// petit étendard plaqué au mur, bas en pointe
Kit.prototype.drape = function (x, y, z, ry, w, h, gold) { const k = this.at(x, y, z, ry), e = gold ? C.gold : C.cream; k.box(w + .16, .08, .12, gold ? C.gold : C.woodL, 0, h - .02, .03); for (const [f, q, c] of [[1, .05, e], [.76, .08, C.blue]]) { const a = w / 2 * f, m = (1 - f) * w / 2; k.poly([[-a, h - m, q], [a, h - m, q], [a, .16 + m * .6, q], [0, m * 1.5, q], [-a, .16 + m * .6, q]], c, [.9, .9, .5, .4, .5], [0, 0, 1]); } k.box(w * .13, h * .42, .02, e, 0, h * .34, .08, { b: 0 }); k.box(w * .42, h * .1, .02, e, 0, h * .54, .08, { b: 0 }); return this; };
Kit.prototype.rack = function (x, z, ry, n) { const k = this.at(x, 0, z, ry); n = n || 4; for (const s of [-1, 1]) k.box(.1, .62, .1, C.woodD, s * n * .1, 0, 0); k.box(n * .2 + .16, .08, .1, C.wood, 0, .46, 0); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .19; k.beam([a, 0, .14], [a, .95, .02], .05, C.woodL); k.lathe([[.07, 0], [.04, .1], [0, .26]], C.steel, a, .93, .02, 4); } return this; };
Kit.prototype.dummy = function (x, z, ry) { const k = this.at(x, 0, z, ry); k.box(.1, 1.0, .1, C.woodD, 0, 0, 0); k.box(.7, .09, .09, C.wood, 0, .66, 0); k.lathe([[.1, 0], [.19, .12], [.19, .34], [.1, .46]], C.straw, 0, .36, 0, 8); k.ball(.15, C.straw, 0, .96, 0); k.lathe([[.17, 0], [.15, .1], [0, .2]], C.iron, 0, .98, 0, 8); k.shield(-.3, .62, .06, 0, .7, C.red); return this; };
Kit.prototype.target = function (x, z, ry, s) { const k = this.at(x, 0, z, ry, 0, 0, s || 1); for (const a of [-1, 1]) k.beam([a * .3, 0, .06], [a * .07, 1.16, -.06], .08, C.woodD); k.beam([0, 0, -.45], [0, 1.0, -.08], .08, C.woodD); const q = k.at(0, .74, .02, 0, Math.PI / 2 - .12); q.lathe([[.45, 0], [.45, .14], [.34, .141], [.34, .15, C.cream], [.33, .155, C.cream]], C.straw, 0, 0, 0, 14); q.lathe([[.44, 0], [.33, .001, C.cream], [.22, .002, C.blue], [.11, .003, C.cream], [0, .004, C.red]], C.blue, 0, .15, 0, 14); q.lathe([[.44, 0], [.33, .001, C.blue]], C.blue, 0, .149, 0, 14); return this; };
Kit.prototype.bales = function (x, z, ry, n) { const k = this.at(x, 0, z, ry); for (let i = 0; i < (n || 1); i++) { const y = i > 1 ? .32 : 0, a = i > 1 ? 0 : (i ? .3 : -.3) * (n > 1 ? 1 : 0); k.box(.56, .32, .4, C.straw, a, y, 0); for (const s of [-1, 1]) k.box(.05, .34, .42, C.goldD, a + s * .15, y, 0, { b: 0 }); } return this; };
Kit.prototype.wheel = function (x, y, z, r, ry) { const k = this.at(x, y, z, ry, Math.PI / 2); k.lathe([[r * .78, -.05], [r, -.05, C.woodD], [r, .05, C.wood], [r * .78, .05, C.woodL], [r * .78, -.05, C.woodD]], C.wood, 0, 0, 0, 14); for (let i = 0; i < 3; i++) k.box(r * 1.6, .05, .07, C.woodL, 0, -.025, 0, { ry: i * Math.PI / 3, b: 0 }); k.lathe([[0, -.08], [.09, -.08], [.09, .08], [0, .1]], C.iron, 0, 0, 0, 8); return this; };
Kit.prototype.steps = function (w, n, x, z, h, c) { for (let i = 0; i < n; i++) this.box(w + (n - i - 1) * .1, h * (n - i) / n, .19, c || C.stoneL, x, 0, z + .19 * i + .09); return this; };
Kit.prototype.crenels = function (w, d, x, y, z, c, s) { s = s || .26; const m = (L, f) => { const n = Math.max(2, Math.round(L / (s * 1.8))); for (let i = 0; i < n; i++) f(-L / 2 + s / 2 + i * (L - s) / (n - 1)); }; m(w, a => { for (const q of [-1, 1]) this.box(s, s, .18, c || C.stoneL, x + a, y, z + q * (d / 2 - .09)); }); m(d, a => { if (Math.abs(a) < d / 2 - s) for (const q of [-1, 1]) this.box(.18, s, s, c || C.stoneL, x + q * (w / 2 - .09), y, z + a); }); return this; };
Kit.prototype.chimney = function (x, y, z, h, s) { s = s || .4; this.box(s, h, s, C.stone, x, y, z, { t: .88 }); this.box(s * 1.18, .15, s * 1.18, C.stoneL, x, y + h - .02, z); this.box(s * .55, .1, s * .55, C.hole, x, y + h + .08, z); return this; };
Kit.prototype.awning = function (w, d, x, y0, y1, z, ry, a, b) { // toile rayée tendue, un peu creusée
  const k = this.at(x, 0, z, ry), n = Math.max(4, Math.round(w / .28)), f = t => y1 + (y0 - y1) * t - Math.sin(t * Math.PI) * .09; for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n, x1 = x0 + w / n, c = i % 2 ? b || C.cream : a; for (let r = 0; r < 3; r++) k.slab([x0, f(r / 3), -d / 2 + d * r / 3], [x1, f(r / 3), -d / 2 + d * r / 3], [x1, f((r + 1) / 3), -d / 2 + d * (r + 1) / 3], [x0, f((r + 1) / 3), -d / 2 + d * (r + 1) / 3], .05, c, .82); k.poly([[x0, y0, d / 2], [x1, y0, d / 2], [x1 - .03, y0 - .17, d / 2 + .02], [(x0 + x1) / 2, y0 - .22, d / 2 + .02], [x0 + .03, y0 - .17, d / 2 + .02]], c, .7, [0, 0, 1]); } return this;
};
/* socle : terre au contour irrégulier, grandes dalles de travers, buissons touffus aux coins */
let _lux = false; // bâtiments de niveau 13 et plus : bordure dorée et bornes à cristal
function sbase(g, k, S, kind, o) {
  o = o || {}; const R = rng(S * 131 + (o.seed || 7)), H = S * .47, n = S * 3, P = [], c = { dirt: 0xa98a62, sand: C.sand, lawn: 0x86a645, stone: PAVE[1] }[kind] || C.dirt;
  for (let f = 0; f < 4; f++) for (let i = 0; i < n; i++) { const u = -1 + 2 * i / n, q = H * (i ? .92 + R() * .1 : .86), v = u * H * .95; P.push([[v, -q], [q, v], [-v, q], [-q, -v]][f]); }
  const T = P.map(p => [p[0], .06, p[1]]); for (let i = 0; i < T.length; i++) { const a = T[i], b = T[(i + 1) % T.length]; k.poly([[0, .06, 0], a, b], c, [.7, .55, .55], [0, 1, 0]); k.poly([a, b, [b[0] * 1.02, 0, b[2] * 1.02], [a[0] * 1.02, 0, a[2] * 1.02]], c, .3, [a[0] + b[0], 0, a[2] + b[2]]); }
  const cell = .56, m = Math.floor(2 * H / cell); if (kind !== 'lawn' && !o.plain) for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const x = -H + (i + .5) * 2 * H / m, z = -H + (j + .5) * 2 * H / m, ed = Math.max(Math.abs(x), Math.abs(z)) > H - .45; if (R() < (kind === 'stone' ? .06 : ed ? .35 : .55)) continue; k.box(cell * (.8 + R() * .2), .05 + R() * .035, cell * (.8 + R() * .2), pickc(R, PAVE), x + (R() - .5) * .08, .045, z + (R() - .5) * .08, { ry: (R() - .5) * .35, b: .02 }); }
  if (_lux) { const e = H * .97; for (const s of [-1, 1]) { k.box(2 * e, .1, .09, C.gold, 0, .02, s * e, { b: .02 }); k.box(.09, .1, 2 * e, C.gold, s * e, .02, 0, { b: .02 }); for (const u of [-1, 1]) { k.lathe([[.15, 0], [.13, .1], [.09, .14], [.08, .4], [.14, .44, C.gold], [.14, .5, C.gold], [0, .52, C.gold]], C.white, s * e, .02, u * e, 8); k.lathe([[0, 0], [.09, .12], [.05, .24], [0, .32]], 0x9d7bff, s * e, .5, u * e, 6, { flat: 1 }); } } }
  if (S < 2 || o.bush === 0) return; for (const [x, z] of o.spots || [[-1, -1], [1, -1], [1, .1], [-1, 1], [1, 1], [0, -1.02], [-1.02, -.2]]) { if (R() < .16) continue; const q = 2 + (R() * 2 | 0); for (let i = 0; i < q; i++) bush(g, x * H + (R() - .5) * .5, z * H + (R() - .5) * .5, .2 + R() * .16, R); }
}
function bush(g, x, z, r, R) { const b = pr(new THREE.Mesh(tuftGeo(R() * 3 | 0), leafMat([0x5f9a26, 0x4a8420, 0x76ab34][R() * 3 | 0]))); b.position.set(x, .02, z); b.scale.setScalar(r); b.rotation.y = R() * 6; g.add(b); }
// tissu qui flotte au bout d'un mât
function mast(g, k, x, y, z, h, s, kind) { k.lathe([[.055, 0], [.045, h], [.07, h + .001, C.gold], [.09, h + .07, C.gold], [0, h + .18, C.gold]], C.woodD, x, y, z, 7); banner(g, kind || 'blue', x, y + h - .04, z + .06, .42 * (s || 1), .8 * (s || 1), -.6); }
