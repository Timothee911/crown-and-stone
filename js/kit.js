'use strict';
/* ============================================================
   BOÎTE À OUTILS 3D : primitives avec UV à l'échelle du monde
   ============================================================ */
const GEO = {};
const TS = 2.2; // taille monde d'une tuile de texture

function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}
function boxG(w, h, d) {
  const k = 'b' + w + '_' + h + '_' + d;
  if (GEO[k]) return GEO[k];
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; uv.setXY(i, uv.getX(i) * faces[f][0] / TS, uv.getY(i) * faces[f][1] / TS);
  }
  return GEO[k] = g;
}
function cylG(rt, rb, h, seg) {
  const k = 'c' + rt + '_' + rb + '_' + h + '_' + seg;
  if (GEO[k]) return GEO[k];
  const g = new THREE.CylinderGeometry(rt, rb, h, seg || 14);
  scaleUV(g, (Math.max(rt, rb) * 6.283) / TS, h / TS);
  return GEO[k] = g;
}
function coneG(r, h, seg) {
  const k = 'k' + r + '_' + h + '_' + seg;
  if (GEO[k]) return GEO[k];
  const g = new THREE.ConeGeometry(r, h, seg || 14);
  scaleUV(g, (r * 6.283) / TS, Math.hypot(r, h) / TS);
  return GEO[k] = g;
}
function sphG(r, ws, hs) {
  const k = 's' + r + '_' + ws + '_' + hs;
  return GEO[k] || (GEO[k] = new THREE.SphereGeometry(r, ws || 14, hs || 10));
}
function pr(m) { m.castShadow = true; m.receiveShadow = true; return m; }

function bx(p, w, h, d, m, x, y, z, ry) {
  const o = pr(new THREE.Mesh(boxG(w, h, d), typeof m === 'string' ? mat(m) : m));
  o.position.set(x || 0, (y || 0) + h / 2, z || 0); if (ry) o.rotation.y = ry; p.add(o); return o;
}
function cy(p, rt, rb, h, m, x, y, z, seg) {
  const o = pr(new THREE.Mesh(cylG(rt, rb, h, seg), typeof m === 'string' ? mat(m) : m));
  o.position.set(x || 0, (y || 0) + h / 2, z || 0); p.add(o); return o;
}
function cn(p, r, h, m, x, y, z, seg) {
  const o = pr(new THREE.Mesh(coneG(r, h, seg), typeof m === 'string' ? mat(m) : m));
  o.position.set(x || 0, (y || 0) + h / 2, z || 0); p.add(o); return o;
}
function sp(p, r, m, x, y, z, sx, sy, sz) {
  const o = pr(new THREE.Mesh(sphG(r), typeof m === 'string' ? mat(m) : m));
  o.position.set(x || 0, y || 0, z || 0); if (sx) o.scale.set(sx, sy || sx, sz || sx); p.add(o); return o;
}
// cylindre couché le long de X (rot=z) ou Z (rot=x)
function log(p, r, len, m, x, y, z, axis, seg) {
  const o = pr(new THREE.Mesh(cylG(r, r, len, seg || 10), typeof m === 'string' ? mat(m) : m));
  o.position.set(x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2; else if (axis === 'z') o.rotation.x = Math.PI / 2;
  p.add(o); return o;
}
// poutre entre deux points
function beam(p, a, b, th, m) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const o = pr(new THREE.Mesh(boxG(th, len, th), typeof m === 'string' ? mat(m) : m));
  o.position.copy(va).add(vb).multiplyScalar(.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  p.add(o); return o;
}
function group(p, x, y, z, ry) {
  const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (ry) g.rotation.y = ry; p.add(g); return g;
}

/* Toit à deux pans (faîtage le long de Z). w = largeur X, d = longueur Z */
function roofG(w, h, d, ov) {
  const k = 'r' + w + '_' + h + '_' + d + '_' + ov;
  if (GEO[k]) return GEO[k];
  const hw = w / 2 + ov, hd = d / 2 + ov, sl = Math.hypot(hw, h);
  const P = [];
  const uv = [];
  const quad = (a, b, c, e, u, v) => { P.push(...a, ...b, ...c, ...a, ...c, ...e); uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v); };
  // pan gauche (x<0) et droit
  quad([-hw, 0, -hd], [-hw, 0, hd], [0, h, hd], [0, h, -hd], (hd * 2) / TS, sl / TS);
  quad([hw, 0, hd], [hw, 0, -hd], [0, h, -hd], [0, h, hd], (hd * 2) / TS, sl / TS);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return GEO[k] = g;
}
function gableG(w, h) {
  const k = 'g' + w + '_' + h;
  if (GEO[k]) return GEO[k];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, w / TS, 0, w / 2 / TS, h / TS], 2));
  g.computeVertexNormals();
  return GEO[k] = g;
}
/* Maison complète : murs + toit + pignons. Retourne le groupe. y0 = base des murs */
function house(p, w, d, wallH, roofH, wallMat, roofMat, x, y, z, ry, ov) {
  const g = group(p, x, y, z, ry);
  ov = ov === undefined ? .18 : ov;
  bx(g, w, wallH, d, wallMat, 0, 0, 0);
  const r = pr(new THREE.Mesh(roofG(w, roofH, d, ov), typeof roofMat === 'string' ? dsMat(roofMat) : roofMat));
  r.position.y = wallH; g.add(r);
  for (const s of [1, -1]) {
    const gb = pr(new THREE.Mesh(gableG(w, roofH), typeof wallMat === 'string' ? mat(wallMat) : wallMat));
    gb.position.set(0, wallH, s * d / 2 + s * .005); if (s < 0) gb.rotation.y = Math.PI; g.add(gb);
  }
  return g;
}
// Pyramide (toit de tour carrée) ou cône
function pyramid(p, w, h, m, x, y, z, rot) {
  const o = pr(new THREE.Mesh(coneG(w * .7071, h, 4), typeof m === 'string' ? mat(m) : m));
  o.rotation.y = Math.PI / 4 + (rot || 0); o.position.set(x || 0, (y || 0) + h / 2, z || 0); p.add(o); return o;
}

/* Créneaux */
function merlonsRing(p, r, y, n, m, w, h, d) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const o = bx(p, w, h, d, m, Math.cos(a) * r, y, Math.sin(a) * r); o.rotation.y = -a + Math.PI / 2;
  }
}
function merlonsBox(p, w, d, y, m, step, mw, mh, md) {
  step = step || 0.7; mw = mw || .4; mh = mh || .38; md = md || .22;
  for (let x = -w / 2 + mw / 2; x <= w / 2 - mw / 2 + .01; x += step) {
    bx(p, mw, mh, md, m, x, y, -d / 2 + md / 2); bx(p, mw, mh, md, m, x, y, d / 2 - md / 2);
  }
  for (let z = -d / 2 + step; z <= d / 2 - step + .01; z += step) {
    bx(p, md, mh, mw, m, -w / 2 + md / 2, y, z); bx(p, md, mh, mw, m, w / 2 - md / 2, y, z);
  }
}

/* Animations : chaque groupe peut porter userData.anim = [fn(t,dt)] */
function addAnim(g, fn) { (g.userData.anim = g.userData.anim || []).push(fn); }

/* Bannière qui flotte */
function banner(p, kind, x, y, z, w, h, ry) {
  const pivot = group(p, x, y, z, ry || 0);
  const m = pr(new THREE.Mesh(new THREE.PlaneGeometry(w, h), bannerMat(kind)));
  m.position.y = -h / 2; m.castShadow = false; pivot.add(m);
  const ph = Math.random() * 6;
  addAnim(p.userData && p.userData.isRoot ? p : (function up(o) { while (o.parent && !o.userData.isRoot) o = o.parent; return o; })(pivot),
    (t) => { m.rotation.y = Math.sin(t * 2 + ph) * .18; m.rotation.x = Math.sin(t * 1.6 + ph) * .05; });
  return pivot;
}
function pole(p, x, y, z, h, th) { return bx(p, th || .06, h, th || .06, 'woodDark', x, y, z); }

/* Tonneau, caisse, sac, botte de foin */
function barrel(p, x, y, z, s) {
  s = s || 1;
  const o = cy(p, .17 * s, .17 * s, .36 * s, 'wood', x, y, z, 10);
  o.scale.set(1, 1, 1);
  cy(p, .18 * s, .18 * s, .035 * s, 'iron', x, y + .07 * s, z, 10); cy(p, .18 * s, .18 * s, .035 * s, 'iron', x, y + .25 * s, z, 10);
  return o;
}
function crate(p, x, y, z, s, ry) { const o = bx(p, .32 * s, .3 * s, .32 * s, 'wood', x, y, z, ry); return o; }
function sack(p, x, y, z, s, col) { const o = sp(p, .15 * (s || 1), mat('cloth', col), x, y + .12 * (s || 1), z, 1, .8, .9); return o; }
function haybale(p, x, y, z, ry) { const o = bx(p, .5, .3, .34, 'hay', x, y, z, ry); return o; }
function stairs(p, w, steps, x, y, z, m) {
  for (let i = 0; i < steps; i++) bx(p, w, .09, .22, m || 'stone', x, y + i * .09, z + (steps - i) * .22 - .22);
}
function archDoor(p, x, y, z, w, h, ry) { // porte voûtée en bois
  const g = group(p, x, y, z, ry || 0);
  bx(g, w, h - w / 2, .06, 'wood', 0, 0, 0);
  const t = cy(g, w / 2, w / 2, .06, 'wood', 0, h - w / 2, 0, 14); t.rotation.x = Math.PI / 2; t.scale.set(1, 1, 1);
  t.position.y = h - w / 2; t.geometry = t.geometry; // demi-cercle approx (cylindre couché)
  bx(g, .05, h, .08, 'iron', -w / 4, 0, .01); bx(g, .05, h, .08, 'iron', w / 4, 0, .01);
  bx(g, w + .14, .08, .1, 'stone', 0, h - w / 2 + w / 2 - .02, .0);
  sp(g, .035, 'iron', w * .36, h * .45, .06);
  return g;
}
function win(p, x, y, z, w, h, ry) {
  const g = group(p, x, y, z, ry || 0);
  bx(g, w + .08, h + .08, .05, 'woodDark', 0, 0, 0); bx(g, w, h, .06, 'glass', 0, .04, .0);
  bx(g, .025, h, .07, 'woodDark', 0, .04, 0); bx(g, w, .025, .07, 'woodDark', 0, h / 2 + .04, 0);
  return g;
}
const _padGeo = {}, _tufts = [], _leafM = {};
const leafMat = hex => _leafM[hex] || (_leafM[hex] = new THREE.MeshStandardMaterial({ color: lin(hex), roughness: 1, side: THREE.DoubleSide }));
function tuftGeo(v) { // petit buisson : feuilles pointues disposées en dôme
  if (_tufts[v]) return _tufts[v]; const R = rng(400 + v), P = [], N = [], U = [], q = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 46; i++) { const y = i / 46, a = i * 2.4 + R() * .5, c = Math.sqrt(1 - y * y); q.set(Math.cos(a) * c, y * .95, Math.sin(a) * c); t1.crossVectors(up, q).normalize(); t2.crossVectors(q, t1).normalize().multiplyScalar(.6).addScaledVector(q, .55).normalize(); const w = .2 + R() * .1, l = .5 + R() * .25, p = k => [q.x * .78 + t1.x * k[0] * w + t2.x * k[1] * l, q.y * .78 + t2.y * k[1] * l + .08, q.z * .78 + t1.z * k[0] * w + t2.z * k[1] * l], Q = [[0, -.4], [1, .1], [0, .7], [-1, .1]].map(p), n = [q.x * .6 + (R() - .5) * .5, q.y * .8 + .35, q.z * .6 + (R() - .5) * .5]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...Q[k]); N.push(...n); U.push(0, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.normalizeNormals(); return _tufts[v] = g;
}
function pad(g, S, kind) { // socle au contour irrégulier, bordé de dalles et de buissons
  const m = kind || 'dirt', key = S + m, R = rng(S * 97 + m.length * 13), H = S * .49;
  if (!_padGeo[key]) { const R = rng(S * 53 + m.length);
    const s = new THREE.Shape(), n = Math.max(3, S * 2), pts = []; for (let f = 0; f < 4; f++) for (let i = 0; i < n; i++) { const u = -1 + 2 * i / n, k = H * (i ? .93 + R() * .1 : .9), v = u * H * .97; pts.push([[v, -k], [k, v], [-v, k], [-k, -v]][f]); }
    pts.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1])); const q = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }); q.rotateX(-Math.PI / 2); const uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.2, uv.getY(i) / 2.2); _padGeo[key] = q;
  }
  const o = pr(new THREE.Mesh(_padGeo[key], mat(m))); o.castShadow = false; g.add(o); if (S < 2) return o;
  for (let f = 0; f < 4; f++) for (let u = -H + .25; u < H - .2;) { const w = .3 + R() * .38, k = H - .02 + (R() - .5) * .16, c = u + w / 2; u += w + .04; if (R() < .22) continue; const p = f < 2 ? [c, f ? k : -k] : [f > 2 ? k : -k, c]; bx(g, f < 2 ? w : .26 + R() * .1, .07 + R() * .05, f < 2 ? .26 + R() * .1 : w, mat('rock', [0xe6ddd0, 0xcfc9c4, 0xf2e6d2][R() * 3 | 0]), p[0], 0, p[1], (R() - .5) * .25); }
  const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, .15], [1, -.2], [.1, -1]]; for (const [x, z] of spots) { if (R() < .2) continue; const n = 2 + (R() * 2 | 0); for (let i = 0; i < n; i++) { const r = .2 + R() * .13, b = pr(new THREE.Mesh(tuftGeo(R() * 3 | 0), leafMat([0x587f33, 0x47702e, 0x6f9440][R() * 3 | 0]))); b.position.set(x * H + (R() - .5) * .6, .02, z * H + (R() - .5) * .6); b.scale.setScalar(r); b.rotation.y = R() * 6; g.add(b); } }
  return o;
}
function rockPile(p, n, rad, x, z, seed, m, h) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const r = .18 + R() * .3;
    const o = pr(new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat(m || 'rock')));
    o.position.set(x + (R() - .5) * rad, r * .5 + (h ? R() * h : 0), z + (R() - .5) * rad);
    o.rotation.set(R() * 3, R() * 3, R() * 3); o.scale.set(1, .75 + R() * .4, 1); p.add(o);
  }
}
function flame(p, x, y, z, s) {
  const o = new THREE.Mesh(coneG(.09 * s, .3 * s, 7), mat('flame')); o.position.set(x, y + .15 * s, z); p.add(o);
  const ph = Math.random() * 9;
  const root = (function up(q) { while (q.parent && !q.userData.isRoot) q = q.parent; return q; })(p);
  addAnim(root, (t) => { const k = 1 + Math.sin(t * 14 + ph) * .18 + Math.sin(t * 23 + ph) * .1; o.scale.set(k, 1.1 - (k - 1) * .8, k); });
  return o;
}

// tube conique entre deux points (r1 au départ a, r2 à l'arrivée b)
function tube(p, a, b, r1, r2, m, seg) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const o = pr(new THREE.Mesh(cylG(r2, r1, len, seg || 8), typeof m === 'string' ? mat(m) : m));
  o.position.copy(va).add(vb).multiplyScalar(.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  p.add(o); return o;
}

/* ============================================================
   OPTIMISATION : fusion automatique des pièces fixes
   Un modèle est fait de centaines de petites pièces. On joue ses animations « à vide » sur un
   exemplaire d'essai pour repérer ce qui bouge, puis on fusionne tout le reste par matière.
   Le résultat est partagé entre tous les exemplaires identiques.
   ============================================================ */
const _bakes = {};
/* matière mate : même rendu, calcul de lumière bien plus léger (le moteur de secours garde l'ancienne) */
function dullMat(o) { if (_soft) return new THREE.MeshStandardMaterial(o); const q = { ...o }; delete q.roughness; delete q.metalness; return new THREE.MeshLambertMaterial(q); }
/* couleurs unies : peintes dans la géométrie, donc une seule matière pour toutes */
const _tint = {};
function tintMat(m) {
  if (_soft || !m.isMeshStandardMaterial && !m.isMeshLambertMaterial || m.map || m.envMap || m.bumpMap || m.transparent || m.vertexColors || m.metalness > .3 || m.userData.own || m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0) return null;
  return _tint[m.side] || (_tint[m.side] = dullMat({ vertexColors: true, side: m.side }));
}
function _nodes(root) { const l = []; root.traverse(o => l.push(o)); return l; }
function _findMoving(root, play) {
  const N = _nodes(root), snap = N.map(o => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible }));
  const mv = N.map(o => !o.visible || !!o.userData.dyn);
  const check = () => { for (let i = 1; i < N.length; i++) { if (mv[i]) continue; const o = N[i], s = snap[i]; if (o.visible !== s.v || o.position.distanceToSquared(s.p) > 1e-9 || Math.abs(o.quaternion.dot(s.q)) < 1 - 1e-7 || o.scale.distanceToSquared(s.s) > 1e-9) mv[i] = true; } };
  play(root, check); return mv;
}
function _mergeMeshes(items, tint) { // items : [{mesh, m: Matrix4 relative à l'ancre}]
  let n = 0; const src = items.map(({ mesh, m }) => { const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry; n += g.attributes.position.count; return { g, m, c: tint && mesh.material.color }; });
  const P = new Float32Array(n * 3), NO = new Float32Array(n * 3), U = new Float32Array(n * 2), CO = tint && new Float32Array(n * 3); let o = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { g, m, c } of src) {
    const p = g.attributes.position, no = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); P[(o + i) * 3] = v.x; P[(o + i) * 3 + 1] = v.y; P[(o + i) * 3 + 2] = v.z;
      v.fromBufferAttribute(no, i).applyMatrix3(nm).normalize(); NO[(o + i) * 3] = v.x; NO[(o + i) * 3 + 1] = v.y; NO[(o + i) * 3 + 2] = v.z;
      if (CO) { CO[(o + i) * 3] = c.r; CO[(o + i) * 3 + 1] = c.g; CO[(o + i) * 3 + 2] = c.b; }
      if (u) { U[(o + i) * 2] = u.getX(i); U[(o + i) * 2 + 1] = u.getY(i); }
    }
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(NO, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (CO) out.setAttribute('color', new THREE.BufferAttribute(CO, 3));
  return out;
}
/* key : clé de partage (null = pas de partage) ; trial() : exemplaire d'essai ; play(root, check) : joue les animations */
function bake(root, key, trial, play) {
  let R = key && _bakes[key]; const N = _nodes(root);
  if (!R) {
    const tr = trial ? trial() : root; const mv = _findMoving(tr, play);
    if (mv.length !== N.length) return root;            // modèles différents : on ne touche à rien
    const idx = new Map(N.map((o, i) => [o, i])), groups = new Map(), drop = [];
    N.forEach((o, i) => {
      if (!i || mv[i] || !o.isMesh || o.isInstancedMesh || o.children.length || Array.isArray(o.material) || o.material.vertexColors || o.material.visible === false || !o.geometry.attributes.normal) return;
      const m = new THREE.Matrix4(); let a = o; do { a.updateMatrix(); m.premultiply(a.matrix); a = a.parent; } while (a !== root && !mv[idx.get(a)]);
      if (m.determinant() <= 0) return;
      const ai = idx.get(a), tm = tintMat(o.material), k = ai + '|' + (tm || o.material).uuid + '|' + o.castShadow + o.receiveShadow;
      if (!groups.has(k)) groups.set(k, { a: ai, mat: tm || o.material, tint: !!tm, cs: o.castShadow, rs: o.receiveShadow, ro: o.renderOrder, items: [] });
      groups.get(k).items.push({ mesh: o, m }); drop.push(i);
    });
    R = { n: N.length, mv, drop, parts: [...groups.values()].map(g => ({ a: g.a, mat: g.mat, cs: g.cs, rs: g.rs, ro: g.ro, geo: _mergeMeshes(g.items, g.tint) })) };
    if (key) _bakes[key] = R;
  } else if (R.n !== N.length) return root;
  for (const i of R.drop) N[i].parent.remove(N[i]);
  for (const p of R.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = p.cs; m.receiveShadow = p.rs; m.renderOrder = p.ro; m.userData.still = !p.a; N[p.a].add(m); }
  // groupes vides devenus inutiles
  for (let i = N.length - 1; i > 0; i--) { const o = N[i]; if (!R.mv[i] && !o.isMesh && !o.isSprite && !o.children.length && o.parent) o.parent.remove(o); }
  return root;
}
// anim(t, dt) d'un modèle de bâtiment
const playAnims = (root, check) => { const A = root.userData.anim; if (!A) return; for (let t = .1; t < 24; t += .3) { for (const f of A) f(t, .1); check(); } };
