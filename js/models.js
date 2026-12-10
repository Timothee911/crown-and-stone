'use strict';
/* ============================================================
   MODÈLES 3D DES BÂTIMENTS (procéduraux, style réaliste)
   Chaque fonction : (g, L, t, S) avec g = groupe racine centré,
   t = palier visuel (0..3), face avant = +Z
   ============================================================ */
function awningMat(c1, c2) {
  const key = 'awn' + c1 + c2;
  if (MATS[key]) return MATS[key];
  const cv = mkCanvas(128, 64, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? c2 : c1; ctx.fillRect(i * 16, 0, 16, h); }
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(0, h - 6, w, 6);
  });
  const tx = new THREE.CanvasTexture(cv); tx.encoding = THREE.sRGBEncoding;
  return MATS[key] = new THREE.MeshStandardMaterial({ map: tx, roughness: 1, side: THREE.DoubleSide });
}
function roofOnPosts(g, w, d, y, h, roofName, ov) {
  const r = pr(new THREE.Mesh(roofG(w, h, d, ov === undefined ? .2 : ov), mat(roofName)));
  r.material = dsMat(roofName); r.position.y = y; g.add(r); return r;
}
function dsMat(name) {
  const k = name + '_ds';
  if (MATS[k]) return MATS[k];
  const m = mat(name).clone(); m.side = THREE.DoubleSide; return MATS[k] = m;
}
function smoke(g, x, y, z) { (g.userData.smoke = g.userData.smoke || []).push([x, y, z]); }
function fenceRect(g, w, d, x, z, gapFront) {
  const n = Math.round(w / .5), m = Math.round(d / .5);
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
    if (s === 1 && gapFront && Math.abs(i / n - .5) < .14) continue;
    bx(g, .06, .4, .06, 'woodDark', x - w / 2 + i * w / n, 0, z + s * d / 2);
  }
  for (let i = 1; i < m; i++) for (const s of [-1, 1]) bx(g, .06, .4, .06, 'woodDark', x + s * w / 2, 0, z - d / 2 + i * d / m);
  for (const s of [-1, 1]) {
    for (const yy of [.14, .28]) {
      if (s === 1 && gapFront) { bx(g, w * .36, .04, .04, 'wood', x - w * .32, yy, z + d / 2); bx(g, w * .36, .04, .04, 'wood', x + w * .32, yy, z + d / 2); }
      else bx(g, w, .04, .04, 'wood', x, yy, z + s * d / 2);
      bx(g, .04, .04, d, 'wood', x + s * w / 2, yy, z);
    }
  }
}
function dummy(g, x, z, ry) {
  const d = group(g, x, 0, z, ry || 0);
  bx(d, .06, .7, .06, 'woodDark', 0, 0, 0); bx(d, .42, .06, .06, 'woodDark', 0, .45, 0);
  sp(d, .09, 'cloth', 0, .78, 0, 1, 1.1, 1); cy(d, .1, .12, .2, 'cloth', 0, .3, 0, 8); return d;
}
function rack(g, x, z, ry, n) {
  const r = group(g, x, 0, z, ry || 0);
  bx(r, .06, .62, .06, 'woodDark', -.4, 0, 0); bx(r, .06, .62, .06, 'woodDark', .4, 0, 0); bx(r, .9, .05, .06, 'woodDark', 0, .5, 0);
  bx(r, .9, .05, .06, 'woodDark', 0, .22, 0);
  for (let i = 0; i < (n || 5); i++) {
    const s = cy(r, .014, .014, .9, 'wood', -.3 + i * .15, .02, .04, 5); s.rotation.z = (i % 2 ? .05 : -.05);
    cn(r, .03, .1, 'steel', -.3 + i * .15 + (i % 2 ? -.02 : .02), .92, .04, 5);
  }
  return r;
}
function torchPost(g, x, z, h) {
  bx(g, .07, h || 1, .07, 'woodDark', x, 0, z); cy(g, .07, .05, .1, 'iron', x, (h || 1), z, 8); flame(g, x, (h || 1) + .08, z, .8);
}
function tentBuild(g, x, z, ry, col) {
  const t = group(g, x, 0, z, ry);
  const o = pr(new THREE.Mesh(roofG(.8, .55, .9, .05), mat('cloth', col || 0xcdbf9a))); o.material = new THREE.MeshStandardMaterial({ color: lin(col || 0xcdbf9a), roughness: 1, side: THREE.DoubleSide });
  o.position.y = 0; t.add(o);
  bx(t, .05, .6, .05, 'woodDark', 0, 0, .46); bx(t, .05, .6, .05, 'woodDark', 0, 0, -.46);
}

const BUILD = {};

/* ---------------- HÔTEL DE VILLE ---------------- */
BUILD.townhall = (g, L, t) => {
  pad(g, 5, 'cobble');
  const baseH = .9, hallH = 1.3 + t * .1;
  bx(g, 4.2, baseH, 4.2, 'stone', 0, .05, 0);
  bx(g, 4.3, .08, 4.3, 'stone', 0, baseH, 0);
  const y1 = baseH + .08;
  bx(g, 3.6, hallH, 3.6, 'plaster', 0, y1, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .14, hallH, .14, 'woodDark', sx * 1.8, y1, sz * 1.8);
  for (const yy of [y1 + .02, y1 + hallH - .12]) for (const s of [-1, 1]) {
    bx(g, 3.7, .12, .1, 'woodDark', 0, yy, s * 1.8); bx(g, .1, .12, 3.7, 'woodDark', s * 1.8, yy, 0);
  }
  for (const s of [-1, 1]) { beam(g, [-1.7, y1, 1.82 * s], [-.1, y1 + hallH, 1.82 * s], .08, 'woodDark'); beam(g, [1.7, y1, 1.82 * s], [.1, y1 + hallH, 1.82 * s], .08, 'woodDark'); }
  const ry = y1 + hallH;
  pyramid(g, 4.5, 1.5, 'roofRed', 0, ry, 0).material = dsMat('roofRed');
  // tour centrale
  const th = 1.6 + t * .35;
  bx(g, 1.5, th, 1.5, 'stone', 0, ry - .3, 0);
  merlonsBox(g, 1.64, 1.64, ry - .3 + th, 'stone', .38, .26, .3, .2);
  const ry2 = ry - .3 + th;
  bx(g, 1.1, .5, 1.1, 'plaster', 0, ry2, 0);
  pyramid(g, 1.55, 1.5 + t * .2, 'roofSlate', 0, ry2 + .5, 0).material = dsMat('roofSlate');
  const top = ry2 + .5 + 1.5 + t * .2;
  cy(g, .03, .03, .5, 'woodDark', 0, top, 0, 6); sp(g, .08, 'gold', 0, top + .5, 0);
  const fl = group(g, 0, top + .45, 0);
  const fm = pr(new THREE.Mesh(new THREE.PlaneGeometry(.55, .3), bannerMat('red'))); fm.position.x = .3; fl.add(fm);
  addAnim(g, (tt) => { fl.rotation.y = Math.sin(tt * 1.4) * .3; });
  banner(g, 'red', 0, ry2 - .2, .78, .5, 1.0);
  // fenêtres, porte
  archDoor(g, 0, .05, 2.12, .95, 1.15);
  stairs(g, 1.5, 3, 0, .05, 2.13);
  for (const x of [-1.2, 1.2]) { win(g, x, y1 + .5, 1.82, .3, .45); }
  for (const s of [-1, 1]) { win(g, s * 1.82, y1 + .5, -.4, .3, .45, Math.PI / 2); win(g, s * 1.82, y1 + .5, .5, .3, .45, Math.PI / 2); }
  for (const x of [-1.5, 1.5]) { torchPost(g, x, 2.3, .8); }
  if (t >= 1) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(g, .26, .3, 2.4 + t * .1, 'stone', sx * 2.05, .05, sz * 2.05, 12);
    cn(g, .38, .8, 'roofSlate', sx * 2.05, 2.45 + t * .1, sz * 2.05, 12).material = dsMat('roofSlate');
    if (t >= 2) cy(g, .31, .31, .06, 'gold', sx * 2.05, 1.6, sz * 2.05, 12);
  }
  if (t >= 2) { bx(g, 3.66, .1, 3.66, 'gold', 0, ry - .15, 0); }
  smoke(g, 1.2, ry + .9, -1.0); bx(g, .3, .9, .3, 'stone', 1.2, ry - .1, -1.0);
};

/* ---------------- RESSOURCES ---------------- */
function goldShine() { return MATS.goldShine || (MATS.goldShine = new THREE.MeshStandardMaterial({ color: lin(0xffc83a), metalness: .35, roughness: .28, emissive: lin(0x8a5c00), emissiveIntensity: .55 })); }
// rangées de blocs arrondis formant une falaise en gradins
function cliffRows(Bk, R, rows, C, depth) {
  for (const [z, h, x0, x1] of rows) {
    let x = x0;
    while (x < x1 - .12) {
      const w = Math.min(.48 + R() * .36, x1 - x); let y = 0;
      while (y < h - .06) { const bh = Math.min(.38 + R() * .22, h - y); Bk.add(x + w / 2, y, z + (R() - .5) * .07, (R() - .5) * .08, w - .04, bh - .035, depth, C[Math.floor(R() * C.length)]); y += bh; }
      x += w;
    }
  }
}
BUILD.quarry = (g, L, t) => {
  pad(g, 3, 'dirt');
  const R = rng(7), Bk = new Blocks();
  const C = [0x56637a, 0x616f86, 0x6b7990, 0x76849a, 0x5d6b82];
  // falaise taillée en trois gradins
  cliffRows(Bk, R, [[-1.18, 1.75, -1.46, 1.46], [-.6, 1.12, -1.46, .62], [-.03, .52, -1.46, -.3]], C, .6);
  // blocs à moitié extraits posés sur les gradins
  Bk.add(.2, 1.12, -.66, .25, .55, .32, .38, 0x8e9aad); Bk.add(-.95, .52, -.1, -.2, .5, .3, .36, 0x8e9aad); Bk.add(-.4, 1.75, -1.2, .1, .6, .3, .4, 0x8e9aad);
  // éclats au pied
  for (let i = 0; i < 7; i++) Bk.add(-1.2 + R() * 2.4, 0, .45 + R() * .25 - (i < 3 ? .2 : 0), R() * 3, .14 + R() * .12, .1 + R() * .08, .14 + R() * .1, C[i % C.length]);
  // palettes de pierres taillées (plus il monte, plus il y en a)
  const pal = (x, z, layers) => {
    bx(g, .9, .08, .72, 'wood', x, .02, z); for (const sz of [-1, 0, 1]) bx(g, .9, .06, .1, 'woodDark', x, .0, z + sz * .28);
    for (let k = 0; k < layers; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) Bk.add(x - .21 + i * .42, .1 + k * .3, z - .17 + j * .34, 0, .4, .28, .32, k % 2 ? 0x9aa6b8 : 0x8b98ac);
  };
  pal(.85, .95, 1 + Math.min(2, t)); if (t >= 1) pal(-.15, 1.05, 1 + Math.min(1, t - 1));
  Bk.build(g, flatMat('quarry'));
  // grue à roue (treadwheel)
  const cr = group(g, -1.12, 0, .78);
  for (const s of [-1, 1]) { beam(cr, [s * .1, 0, -.4], [s * .1, 1.3, 0], .08, 'woodDark'); beam(cr, [s * .1, 0, .4], [s * .1, 1.3, 0], .08, 'woodDark'); }
  bx(cr, .3, .08, .9, 'woodDark', 0, .0, 0);
  const wh = group(cr, 0, .6, 0); wh.rotation.z = Math.PI / 2;
  const ring = pr(new THREE.Mesh(new THREE.TorusGeometry(.48, .05, 8, 28), mat('wood'))); ring.rotation.y = Math.PI / 2; wh.add(ring);
  for (let i = 0; i < 6; i++) { const sp_ = bx(wh, .04, .94, .04, 'woodDark', 0, -.61, 0); sp_.position.y = 0; sp_.rotation.x = i * Math.PI / 6; }
  log(cr, .06, .5, 'woodDark', 0, .6, 0, 'x');
  addAnim(g, (tt) => { wh.rotation.x = tt * .5; });
  // flèche au-dessus de la falaise, corde et bloc levé
  beam(g, [-1.12, 1.3, .78], [-.25, 2.2, -.45], .08, 'woodDark'); beam(g, [-1.12, .9, .78], [-.7, 1.8, .2], .05, 'woodDark');
  cy(g, .012, .012, .5, 'cloth', -.25, 1.68, -.45, 4); bx(g, .4, .26, .3, mat('stone', 0x8e9aad), -.25, 1.43, -.45);
  // outils
  const pk = group(g, 1.3, 0, .3, -.5); beam(pk, [0, 0, 0], [0, .6, -.18], .035, 'wood'); bx(pk, .3, .04, .04, 'iron', 0, .6, -.18);
  if (t >= 2) { pole(g, 1.35, 0, -.2, 1.9, .06); banner(g, 'blue', 1.35, 1.8, -.2, .35, .75); }
};

BUILD.sawmill = (g, L, t) => {
  pad(g, 3, 'dirt');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(g, sx * 1.0, 0, sz * .7, 1.5, .12);
  roofOnPosts(g, 2.1, 1.5, 1.5, .7, 'thatch', .25);
  for (const s of [-1, 1]) { const gb = pr(new THREE.Mesh(gableG(2.1, .7), mat('wood'))); gb.position.set(0, 1.5, s * .75); if (s < 0) gb.rotation.y = Math.PI; g.add(gb); }
  bx(g, 1.8, .5, .45, 'wood', 0, 0, 0);
  const saw = cy(g, .3, .3, .03, 'steel', 0, .72, .0, 18); saw.rotation.x = Math.PI / 2; saw.position.y = .78;
  addAnim(g, (tt) => { saw.rotation.y = tt * 8; });
  log(g, .13, 1.6, 'wood', 0, .64, .1, 'x');
  bx(g, .05, .45, .05, 'iron', 0, .5, -.18);
  // piles de billes de bois
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) log(g, .12, 1.0, 'wood', -1.1 + r * .1 + k * .26 + r * .13 - .5, .14 + r * .21, 1.12 + (r ? 0 : 0), 'x');
  for (let k = 0; k < 4; k++) bx(g, .5, .05, 1.0, 'wood', 1.1, .05 + k * .06, -1.05 + .0, .0);
  for (let r = 0; r < 3; r++) log(g, .14, 1.3, 'wood', 1.15 + (r % 2) * .3, .14 + Math.floor(r / 2) * .26, 1.0, 'z');
  if (t >= 1) { bx(g, .6, .42, .4, 'wood', -1.25, 0, -.9); }
  if (t >= 2) banner(g, 'green', 1.0, 1.9, .78, .3, .65);
};

BUILD.farm = (g, L, t) => {
  pad(g, 4, 'lawn');
  house(g, 1.4, 1.1, .7, .65, 'plaster', 'thatch', -1.1, .0, -1.1, 0, .2);
  win(g, -1.1, .3, -.52, .22, .28); archDoor(g, -.7, 0, -.54, .3, .5);
  // moulin
  const m = group(g, 1.2, 0, -1.1);
  cy(m, .35, .55, 1.5, 'plaster', 0, 0, 0, 10); cn(m, .55, .6, 'thatch', 0, 1.5, 0, 10);
  const bl = group(m, 0, 1.35, .45);
  for (let i = 0; i < 4; i++) { const a = group(bl, 0, 0, 0, 0); a.rotation.z = i * Math.PI / 2; bx(a, .08, 1.2, .04, 'wood', 0, 0, 0); bx(a, .28, .8, .015, 'cloth', .16, .25, .03); }
  addAnim(g, (tt) => { bl.rotation.z = tt * .6; });
  // champs
  for (const [x, z, w, d] of [[-.9, .95, 1.5, 1.3], [.85, .6, 1.4, 1.8], [-.5, -.05, .001, .001]]) {
    if (w < .1) continue;
    const f = pr(new THREE.Mesh(new THREE.BoxGeometry(w, .12, d), mat('field'))); scaleUV(f.geometry, w / 1.6, d / 1.6); f.position.set(x, .08, z); f.castShadow = false; g.add(f);
  }
  const R = rng(9);
  for (const [x, z, w, d] of [[-.9, .95, 1.3, 1.1], [.85, .6, 1.2, 1.6]]) for (let i = 0; i < 38 + t * 6; i++) {
    const s = cy(g, .012, .012, .34, 'hay', x + (R() - .5) * w, .1, z + (R() - .5) * d, 4); s.rotation.z = (R() - .5) * .2;
    sp(g, .025, 'hay', s.position.x, .46, s.position.z, 1, 2.2, 1);
  }
  for (let i = 0; i < 2 + t; i++) cn(g, .28, .55, 'hay', 1.25 - i * .6, .0, 1.5, 8);
  fenceRect(g, 3.6, 3.4, 0, .45, false);
  smoke(g, -1.3, 1.55, -1.1); bx(g, .16, .5, .16, 'stone', -1.3, .95, -1.0);
};

BUILD.goldmine = (g, L, t) => {
  pad(g, 3, 'dirt');
  const R = rng(21), Bk = new Blocks();
  const C = [0x75644f, 0x85725c, 0x6a5a47, 0x917e67, 0x7c6a55];
  // colline rocheuse, ouverte au centre pour l'entrée
  cliffRows(Bk, R, [[-1.2, 1.9, -1.46, 1.46], [-.62, 1.3, -1.46, -.5], [-.62, 1.3, .5, 1.46], [-.04, .62, -1.46, -.78], [-.04, .62, .78, 1.46]], C, .6);
  Bk.add(-.7, 1.9, -1.2, .3, .8, .42, .55, 0x917e67); Bk.add(.55, 1.9, -1.15, -.25, .9, .36, .5, 0x85725c); Bk.add(-.05, 2.3, -1.18, .1, .6, .3, .42, 0x75644f);
  Bk.add(0, 1.3, -.62, 0, 1.08, .5, .62, 0x6a5a47); // linteau rocheux
  Bk.build(g, flatMat('goldmine'));
  // veines d'or incrustées
  const GM = goldShine(); const vein = (x, y, z, r) => { const n = pr(new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), GM)); n.position.set(x, y, z); n.rotation.set(R() * 3, R() * 3, 0); g.add(n); return n; };
  for (const [x, y, z] of [[-1.1, .9, -.3], [-.85, .35, .28], [1.05, 1.0, -.3], [.95, .3, .28], [-.4, 1.6, -.88], [.75, 1.55, -.88], [-1.25, 1.4, -.88], [1.25, .6, .28]]) for (let k = 0; k < 3; k++) vein(x + (R() - .5) * .22, y + (R() - .5) * .18, z, .05 + R() * .05);
  // entrée étayée
  bx(g, .9, 1.0, .5, 'black', 0, .02, -.75);
  for (const s of [-1, 1]) { pole(g, s * .47, 0, -.34, 1.08, .13); beam(g, [s * .47, .78, -.34], [s * .25, 1.06, -.34], .06, 'woodDark'); }
  bx(g, 1.18, .14, .18, 'woodDark', 0, 1.06, -.34);
  for (const s of [-1, 1]) { bx(g, .12, .16, .12, 'iron', s * .64, .78, -.28); flame(g, s * .64, .8, -.28, .35); }
  // rails et wagonnet rempli d'or
  for (const s of [-1, 1]) bx(g, .04, .04, 2.0, 'iron', s * .19, .05, .45);
  for (let i = 0; i < 7; i++) bx(g, .56, .03, .07, 'wood', 0, .035, -.5 + i * .3);
  const c = group(g, 0, 0, .95);
  bx(c, .56, .3, .62, 'woodDark', 0, .1, 0); bx(c, .6, .05, .66, 'iron', 0, .38, 0); bx(c, .6, .05, .66, 'iron', 0, .12, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = cy(c, .09, .09, .05, 'iron', sx * .29, .09, sz * .2, 10); w.rotation.z = Math.PI / 2; w.position.y = .09; }
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = R() * .2; const n = pr(new THREE.Mesh(new THREE.DodecahedronGeometry(.08 + R() * .05, 0), GM)); n.position.set(Math.cos(a) * r, .42 + (.22 - r) * .7 + R() * .05, Math.sin(a) * r * 1.2); n.rotation.set(R() * 3, R() * 3, 0); c.add(n); }
  // lingots empilés
  const bars = 3 + Math.min(3, t * 2), lay = [[-1, 3], [-1.0, 2], [-1.0, 1]];
  let k = 0; for (let r = 0; r < 3 && k < bars; r++) for (let i = 0; i < 3 - r && k < bars; i++, k++) {
    const m = pr(new THREE.Mesh(boxG(.3, .12, .16), GM)); m.position.set(-1.05 + i * .32 + r * .16, .08 + r * .12, 1.05); g.add(m);
  }
  // treuil au sommet
  if (t >= 1) { const hf = group(g, .55, 2.25, -1.05); for (const s of [-1, 1]) beam(hf, [s * .3, 0, 0], [0, .75, 0], .06, 'woodDark'); const pw = pr(new THREE.Mesh(new THREE.TorusGeometry(.18, .035, 6, 16), mat('wood'))); pw.position.y = .7; hf.add(pw); addAnim(g, (tt) => { pw.rotation.z = tt * 1.2; }); }
  // scintillements
  const sp_ = [];
  for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(.06, 0), new THREE.MeshBasicMaterial({ color: 0xfff3b0 })); o.position.set((R() - .5) * 2.4, .4 + R() * 1.3, -.3 + R() * .2); o.userData.ph = R() * 6; g.add(o); sp_.push(o); }
  addAnim(g, (tt) => { for (const o of sp_) { const k2 = Math.max(0, Math.sin(tt * 2.2 + o.userData.ph)); o.scale.setScalar(.2 + k2 * 1.1); o.rotation.y = tt * 2; } });
  if (t >= 2) { pole(g, 1.3, 0, .7, 1.8, .06); banner(g, 'blue', 1.3, 1.7, .7, .35, .75); }
};

/* ---------------- STOCKAGE ---------------- */
BUILD.warehouse = (g, L, t) => {
  pad(g, 3, 'dirt');
  house(g, 2.0, 2.2, 1.0, .8, 'wood', 'roofRed', -.1, 0, -.3, 0, .2);
  // grande porte
  bx(g, .8, .85, .05, 'woodDark', 0, 0, .83);
  bx(g, .05, .85, .06, 'iron', 0, 0, .84); beam(g, [-.38, .05, .86], [.38, .8, .86], .04, 'iron'); beam(g, [.38, .05, .86], [-.38, .8, .86], .04, 'iron');
  bx(g, .9, .06, .08, 'stone', 0, .85, .83);
  // palan
  beam(g, [0, 1.65, .8], [0, 1.65, 1.2], .07, 'woodDark'); cy(g, .008, .008, .5, 'cloth', 0, 1.15, 1.18, 4); bx(g, .22, .22, .22, 'wood', 0, .85, 1.18);
  // annexe pierre/bois
  bx(g, .7, .5, 1.2, 'stone', 1.1, 0, -.1);
  for (let k = 0; k < 4; k++) bx(g, .5, .22, .34, 'stone', -1.15, .0 + (k > 1 ? .22 : 0), .0 + (k % 2) * .4 - .5);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) log(g, .1, .9, 'wood', 1.1, .13 + r * .17, -1.0 + k * .22 + r * .1, 'x');
  barrel(g, .65, 0, 1.15); barrel(g, .95, 0, 1.0); crate(g, -.8, 0, 1.1, 1.2); crate(g, -.5, 0, 1.2, 1, .3); crate(g, -.78, .3, 1.12, .9, .5);
  if (t >= 2) banner(g, 'blue', 1.3, 1.5, .55, .3, .7);
  if (t >= 2) pole(g, 1.3, 0, .55, 1.6, .06);
};
BUILD.granary = (g, L, t) => {
  pad(g, 3, 'dirt');
  cy(g, 1.0, 1.1, .45, 'stone', 0, .05, -.1, 16);
  cy(g, .92, .92, 1.5 + t * .12, 'plaster', 0, .5, -.1, 16);
  for (const y of [.8, 1.4]) cy(g, .94, .94, .06, 'woodDark', 0, y, -.1, 16);
  cn(g, 1.35, 1.2, 'thatch', 0, 2.0 + t * .12, -.1, 16).material = dsMat('thatch');
  sp(g, .07, 'gold', 0, 3.25 + t * .12, -.1);
  archDoor(g, 0, .5, .8, .5, .85); stairs(g, .7, 2, 0, .05, .9);
  for (let i = 0; i < 4; i++) sack(g, -.9 + i * .22 + (i > 1 ? .1 : 0), 0, 1.15 + (i % 2) * .15, 1);
  const c = group(g, 1.05, 0, .95, -.3); bx(c, .8, .2, .45, 'wood', 0, .16, 0);
  for (const s of [-1, 1]) { const w = cy(c, .15, .15, .05, 'woodDark', 0, .15, s * .26, 10); w.rotation.x = Math.PI / 2; w.position.x = .22; const w2 = w.clone(); w2.position.x = -.22; c.add(w2); }
  for (let i = 0; i < 4; i++) sack(c, -.25 + i * .17, .22, 0, 1);
  if (t >= 1) for (const s of [-1, 1]) bx(g, .1, 1.6, .1, 'woodDark', s * .62, .0, .85);
  if (t >= 2) banner(g, 'green', -1.1, 1.9, .5, .3, .6);
};
BUILD.treasury = (g, L, t) => {
  pad(g, 3, 'cobble');
  bx(g, 2.2, 1.35 + t * .12, 2.0, 'stone', 0, .05, -.1);
  bx(g, 2.35, .12, 2.15, 'stone', 0, 1.4 + t * .12, -.1);
  merlonsBox(g, 2.3, 2.1, 1.52 + t * .12, 'stone', .46, .3, .3, .2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(g, .26, .3, 1.8 + t * .12, 'stone', sx * 1.1, .05, sz * .9 - .1, 12);
    cn(g, .36, .6, 'roofSlate', sx * 1.1, 1.85 + t * .12, sz * .9 - .1, 12).material = dsMat('roofSlate');
    sp(g, .05, 'gold', sx * 1.1, 2.5 + t * .12, sz * .9 - .1);
  }
  // porte du coffre
  bx(g, .9, .95, .1, 'iron', 0, .05, .93);
  for (const y of [.25, .55, .8]) bx(g, .94, .06, .12, 'steel', 0, y, .94);
  sp(g, .09, 'gold', 0, .55, 1.02); bx(g, 1.15, .1, .14, 'stone', 0, 1.0, .93);
  stairs(g, 1.3, 2, 0, .05, 1.0);
  torchPost(g, -.9, 1.25, .8); torchPost(g, .9, 1.25, .8);
  // coffres
  for (const s of [-1, 1]) { const c = group(g, s * 1.2, 0, 1.2, s * .4); bx(c, .38, .22, .24, 'wood', 0, 0, 0); bx(c, .4, .06, .26, 'gold', 0, .22, 0); }
  for (let i = 0; i < 4; i++) cy(g, .07, .07, .03, 'gold', -.4 + (i % 2) * .15, .05 + Math.floor(i / 2) * .03, 1.4, 10);
  if (t >= 2) { const d = sp(g, .6, 'gold', 0, 1.7 + t * .12, -.1, 1, .6, 1); d.scale.y = .6; }
};

/* ---------------- DÉFENSES ---------------- */
BUILD.cannon = (g, L, t) => {
  pad(g, 2, 'stone');
  cy(g, .88, .95, .55, 'stone', 0, .05, 0, 18);
  merlonsRing(g, .8, .6, 10, 'stone', .3, .26, .16);
  const c = group(g, 0, .62, 0);
  // affût
  for (const s of [-1, 1]) bx(c, .08, .22, .85, 'wood', s * .18, .12, 0);
  bx(c, .44, .1, .1, 'woodDark', 0, .18, -.3); bx(c, .44, .1, .1, 'woodDark', 0, .18, .25);
  for (const s of [-1, 1]) { const w = cy(c, .22, .22, .08, 'wood', s * .3, .0, .05, 12); w.rotation.z = Math.PI / 2; w.position.y = .22; const r = cy(c, .225, .225, .02, 'iron', s * .3, 0, .05, 12); r.rotation.z = Math.PI / 2; r.position.y = .22; sp(c, .05, 'iron', s * .35, .22, .05); }
  const len = 1.0 + t * .06;
  const bar = group(c, 0, .38, .02);
  const b = cy(bar, .1, .16, len, 'bronze', 0, 0, 0, 16); b.rotation.x = Math.PI / 2; b.position.z = len / 2 - .2;
  for (const z of [.0, len * .5 - .2, len - .3]) { const r = cy(bar, .165 - z * .02, .165 - z * .02, .05, 'gold', 0, 0, z, 16); r.rotation.x = Math.PI / 2; r.position.y = .165 * 0 + (t >= 2 ? 0 : 0); r.scale.set(1.05, 1, 1.05); }
  sp(bar, .17, 'bronze', 0, 0, -.22); const m = cy(bar, .12, .12, .05, 'coal', 0, 0, len - .15, 12); m.rotation.x = Math.PI / 2;
  bar.rotation.x = -.08;
  g.userData.muzzle = [0, 1.05, len - .1]; g.userData.fx = 'cannon';
  for (let i = 0; i < 6; i++) sp(g, .075, 'iron', -.62 + (i % 3) * .15 + (i > 2 ? .07 : 0), .68 + (i > 2 ? .13 : 0), .6 + 0);
  cy(g, .12, .12, .3, 'wood', .55, .55, -.35, 8);
  if (t >= 1) { banner(g, 'red', -.6, 1.4, -.5, .28, .6); pole(g, -.6, .55, -.5, .95, .05); }
};
BUILD.archer_tower = (g, L, t) => {
  pad(g, 2, 'stone');
  const h = 2.5 + t * .35;
  bx(g, 1.35, h, 1.35, 'stone', 0, .05, 0); bx(g, 1.5, .08, 1.5, 'stone', 0, .05, 0);
  for (const s of [-1, 1]) bx(g, .06, .35, .04, 'black', s * .3, 1.3, .68);
  archDoor(g, 0, .05, .69, .4, .7);
  // plate-forme en bois
  const y = h + .05;
  bx(g, 1.8, .14, 1.8, 'wood', 0, y, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bx(g, .08, .75, .08, 'woodDark', sx * .84, y + .14, sz * .84); }
  for (const s of [-1, 1]) { bx(g, 1.7, .5, .06, 'wood', 0, y + .14, s * .86); bx(g, .06, .5, 1.7, 'wood', s * .86, y + .14, 0); }
  // toit
  pyramid(g, 2.0, .9, 'roofRed', 0, y + .9, 0).material = dsMat('roofRed');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .08, .12, .08, 'woodDark', sx * .84, y + .78, sz * .84);
  const a = makeUnit('archer', { static: true }); a.scale.setScalar(.85); a.position.set(.2, y + .14, .3); a.rotation.y = .3; g.add(a);
  g.userData.muzzle = [.2, y + .6, .5]; g.userData.fx = 'arrow';
  if (t >= 1) banner(g, 'red', .0, y + .55, .96, .3, .65);
  if (t >= 2) { merlonsBox(g, 1.6, 1.6, h - .1 + .14, 'stone', .48, .3, .28, .2); }
};
BUILD.ballista_tower = (g, L, t) => {
  pad(g, 2, 'stone');
  const h = 1.8 + t * .25;
  cy(g, .7, .8, h, 'stone', 0, .05, 0, 14);
  cy(g, .86, .86, .14, 'stone', 0, h + .05, 0, 14);
  merlonsRing(g, .8, h + .19, 10, 'stone', .3, .3, .16);
  archDoor(g, 0, .05, .78, .36, .6);
  const b = makeUnit('ballista', { static: true }); b.scale.setScalar(.7); b.position.set(0, h + .2, 0); g.add(b);
  g.userData.muzzle = [0, h + .6, .6]; g.userData.fx = 'bolt';
  if (t >= 1) banner(g, 'blue', .0, h - .1, .78, .26, .55);
};
BUILD.bombard = (g, L, t) => {
  pad(g, 2, 'stone');
  cy(g, .88, .95, .45, 'stone', 0, .05, 0, 18);
  bx(g, 1.1, .2, 1.1, 'woodDark', 0, .5, 0);
  const b = group(g, 0, .85, -.1); b.rotation.x = -1.0;
  const barrel = cy(b, .32, .4, 1.1 + t * .05, 'iron', 0, -.2, 0, 16);
  for (const y of [-.05, .25, .5]) { const r = cy(b, .43, .43, .06, 'steel', 0, y, 0, 16); r.scale.set(1.0 - (y > .4 ? .12 : 0), 1, 1.0 - (y > .4 ? .12 : 0)); }
  cy(b, .24, .24, .05, 'coal', 0, .88 + t * .05, 0, 14);
  g.userData.muzzle = [0, 1.55, .35]; g.userData.fx = 'mortar';
  for (let i = 0; i < 6; i++) sp(g, .11, 'rock', -.6 + (i % 3) * .2, .6 + (i > 2 ? .17 : 0), .65, 1, 1, 1);
  barrel_(g, .6, .5, -.3);
  if (t >= 2) banner(g, 'red', -.7, 1.5, -.4, .26, .55);
};
function barrel_(g, x, y, z) { barrel(g, x, y, z, 1.1); }
BUILD.trebuchet = (g, L, t) => {
  pad(g, 3, 'dirt');
  bx(g, 2.0, .12, .8, 'woodDark', 0, .06, .0);
  for (const s of [-1, 1]) {
    beam(g, [s * .6, .1, -.35], [s * .1, 2.0, 0], .12, 'wood'); beam(g, [s * .6, .1, .35], [s * .1, 2.0, 0], .12, 'wood');
    bx(g, .1, .1, 1.1, 'woodDark', s * .66, .05, 0);
  }
  cy(g, .07, .07, .5, 'iron', 0, 1.9, 0, 8).rotation.z = Math.PI / 2;
  const arm = group(g, 0, 2.0, 0); arm.rotation.x = .55;
  bx(arm, .12, .12, 2.6 + t * .1, 'wood', 0, -.06, .5 + t * .05);
  const cw = bx(arm, .6, .6, .5, 'stone', 0, -.95, -.65); cw.position.y = -.65;
  for (const s of [-1, 1]) beam(arm, [s * .22, .05, -.65], [s * .2, -.3, -.65], .04, 'iron');
  sp(arm, .16, 'rock', 0, -.2, 1.85 + t * .1);
  cy(arm, .01, .01, .9, 'leather', 0, -.35, 1.85 + t * .1, 4).rotation.x = .3;
  g.userData.arm = arm; g.userData.fx = 'trebuchet'; g.userData.muzzle = [0, 3, 2.5];
  for (let i = 0; i < 4; i++) sp(g, .18, 'rock', -1.1 + (i % 2) * .4, .2 + Math.floor(i / 2) * .3, 1.1, 1, 1, 1);
  if (t >= 2) banner(g, 'red', 1.3, 1.6, 1.0, .3, .6), pole(g, 1.3, 0, 1.0, 1.7, .06);
};
BUILD.oil = (g, L, t) => {
  pad(g, 2, 'stone');
  cy(g, .85, .9, .35, 'stone', 0, .05, 0, 14);
  const ring = cy(g, .5, .5, .16, 'coal', 0, .4, 0, 12);
  for (let i = 0; i < 5; i++) { const a = i * 1.25; sp(g, .08, 'coalGlow', Math.cos(a) * .22, .5, Math.sin(a) * .22); }
  for (let i = 0; i < 3; i++) { const a = i * 2.09; beam(g, [Math.cos(a) * .55, .4, Math.sin(a) * .55], [0, 1.25, 0], .06, 'iron'); }
  const c = cy(g, .42, .3, .46, 'iron', 0, .65, 0, 16); sp(g, .44, 'iron', 0, 1.1, 0, 1, .12, 1);
  cy(g, .4, .4, .02, 'black', 0, 1.1, 0, 16);
  for (let k = 0; k < 3; k++) { const ring2 = cy(g, .44 - k * .02, .44 - k * .02, .04, 'steel', 0, .78 + k * .1, 0, 16); }
  flame(g, 0, .45, .0, .9);
  barrel(g, .72, .3, .3, 1.1); barrel(g, .55, .3, .65, 1.1);
  bx(g, .03, .55, .03, 'woodDark', -.62, .38, .28).rotation.z = .4;
  if (t >= 2) torchPost(g, -.65, -.45, .9);
};
BUILD.spikes = (g, L, t) => {
  pad(g, 2, 'dirt');
  bx(g, 1.7, .04, 1.7, 'black', 0, .03, 0);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const c = cn(g, .045, .5 + ((i * 7 + j * 3) % 3) * .04, 'wood', -.65 + i * .26, .05, -.65 + j * .26, 5);
    c.rotation.z = ((i + j) % 3 - 1) * .08; c.material = mat('wood');
  }
  for (let i = 0; i < 3 + t; i++) { const p = bx(g, 1.6, .06, .26, 'wood', .0, .62, .5 - i * .28 + .15); p.rotation.z = (i % 2 ? .04 : -.04); p.position.y = .65; }
  for (const sx of [-1, 1]) bx(g, .08, .6, 1.7, 'woodDark', sx * .85, .0, 0);
};
BUILD.watchtower = (g, L, t) => {
  pad(g, 2, 'stone');
  const hs = [1.5, 1.4 + t * .15, 1.4 + t * .15];
  let y = .05; const ws = [1.25, 1.05, .9];
  hs.forEach((h, i) => { bx(g, ws[i], h, ws[i], 'stone', 0, y, 0); bx(g, ws[i] + .1, .06, ws[i] + .1, 'stone', 0, y + h - .03, 0); y += h; });
  for (let i = 0; i < 3; i++) bx(g, .05, .3, .03, 'black', 0, .6 + i * 1.5, ws[i] / 2 + .02);
  archDoor(g, 0, .05, .64, .36, .65);
  bx(g, 1.5, .12, 1.5, 'wood', 0, y, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .08, .5, .08, 'woodDark', sx * .68, y + .12, sz * .68);
  for (const s of [-1, 1]) { bx(g, 1.4, .08, .05, 'woodDark', 0, y + .45, s * .68); bx(g, .05, .08, 1.4, 'woodDark', s * .68, y + .45, 0); }
  cy(g, .26, .15, .22, 'iron', 0, y + .12, 0, 10);
  const fl = flame(g, 0, y + .35, 0, 1.7);
  banner(g, 'red', .6, y + .6, .0, .22, .5, Math.PI / 2);
  pole(g, .6, y + .12, 0, .62, .04);
  if (t >= 2) torchPost(g, -.65, .68, .6);
};

/* ---------------- MILITAIRE ---------------- */
BUILD.barracks = (g, L, t) => {
  pad(g, 4, 'dirt');
  house(g, 3.4, 1.7, 1.1, 1.0, 'stone', 'roofRed', 0, 0, -1.0, 0, .22);
  archDoor(g, 0, 0, -.14, .7, 1.0);
  for (const x of [-1.2, 1.2]) win(g, x, .55, -.14, .3, .35);
  bx(g, .35, 1.5, .35, 'stone', 1.2, .9, -1.55); smoke(g, 1.2, 2.55, -1.55);
  for (const x of [-1.2, 1.2]) cy(g, .03, .03, .9, 'woodDark', x, 1.5, -.1, 5);
  banner(g, 'red', -1.7, 2.4, -.9, .5, 1.1); pole(g, -1.7, 0, -.9, 2.5, .08);
  rack(g, -1.2, .7, 0, 5); rack(g, 0.0, 1.0, .2, 4); dummy(g, 1.2, .9, .5); dummy(g, 1.6, 1.4, -.4);
  tentBuild(g, -1.6, 1.4, .4); tentBuild(g, 1.5, -.2, -.2, 0xb8a98a);
  for (let i = 0; i < 3; i++) sp(g, .1, 'steel', .4 + i * .12, .1, 1.4, 1, .6, 1);
  if (t >= 1) { cy(g, .38, .42, 2.2, 'stone', 1.7, .05, -1.7, 12); cn(g, .5, .8, 'roofSlate', 1.7, 2.25, -1.7, 12).material = dsMat('roofSlate'); }
  if (t >= 2) torchPost(g, .6, 1.5, 1.0);
};
/* ---------- briques communes des bâtiments d'entraînement ---------- */
// Corps de bâtiment, faîtage le long de X (pignons à gauche/droite), façade vers +Z.
// Socle en pierre, murs (enduit ou planches), colombages sur la façade, toit posé sur les murs.
function hallX(g, o) {
  const { x, z, len, dep, wallH, roofH } = o; const ov = o.ov ?? .22, baseH = o.baseH ?? .42;
  const grp = group(g, x, 0, z, Math.PI / 2);
  house(grp, dep, len, wallH, roofH, o.wall || 'plaster', o.roof || 'roofSlate', 0, 0, 0, 0, ov);
  bx(g, len + .08, baseH, dep + .08, 'stone', x, 0, z);
  const fz = z + dep / 2 + .025, bz = z - dep / 2 - .025;
  if (o.timber !== false) {
    const n = Math.max(2, Math.round(len / .85));
    for (let i = 0; i <= n; i++) { const px = x - len / 2 + .04 + i * (len - .08) / n; bx(g, .08, wallH - baseH, .05, 'woodDark', px, baseH, fz); bx(g, .08, wallH - baseH, .05, 'woodDark', px, baseH, bz); }
    for (const yy of [baseH, wallH - .1]) { bx(g, len, .08, .05, 'woodDark', x, yy, fz); bx(g, len, .08, .05, 'woodDark', x, yy, bz); }
  }
  // poutre de rive sous le toit (le toit repose dessus)
  for (const s of [-1, 1]) bx(g, len + .1, .1, .12, 'woodDark', x, wallH - .06, z + s * (dep / 2 + .02));
  return { fz, top: wallH + roofH, ridgeY: wallH + roofH };
}
function footPost(g, x, z, h, th) { bx(g, (th || .12) + .12, .12, (th || .12) + .12, 'stone', x, 0, z); return bx(g, th || .12, h - .12, th || .12, 'woodDark', x, .12, z); }
// petit lanterneau posé à cheval sur le faîtage
function cupola(g, x, ridgeY, z, s) {
  s = s || 1; bx(g, .5 * s, .55 * s, .5 * s, 'plaster', x, ridgeY - .3 * s, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .06 * s, .5 * s, .06 * s, 'woodDark', x + sx * .23 * s, ridgeY - .28 * s, z + sz * .23 * s);
  bx(g, .26 * s, .2 * s, .52 * s, 'black', x, ridgeY + .02 * s, z);
  pyramid(g, .72 * s, .42 * s, dsMat('roofSlate'), x, ridgeY + .25 * s, z);
  cy(g, .012, .012, .35 * s, 'iron', x, ridgeY + .67 * s, z, 4);
}
// mannequin d'entraînement planté dans le sol
function dummy2(g, x, z, ry) {
  const d = group(g, x, 0, z, ry || 0);
  bx(d, .07, 1.05, .07, 'woodDark', 0, 0, 0); bx(d, .62, .06, .06, 'woodDark', 0, .76, 0);
  cy(d, .12, .15, .42, 'hay', 0, .44, 0, 10); cy(d, .155, .155, .05, 'leather', 0, .55, 0, 10);
  sp(d, .11, 'hay', 0, 1.0, 0, 1, 1.1, 1); cy(d, .12, .11, .08, 'iron', 0, 1.04, 0, 10);
  const sh = cy(d, .17, .17, .04, 'wood', -.3, .62, .03, 12); sh.rotation.z = Math.PI / 2; sh.position.y = .7; sh.rotation.y = 0;
  return d;
}
// cible de tir sur chevalet, face vers +Z locale
function target2(g, x, z, ry, arrows) {
  const tg = group(g, x, 0, z, ry || 0);
  beam(tg, [-.32, 0, .1], [-.1, 1.12, -.02], .055, 'woodDark'); beam(tg, [.32, 0, .1], [.1, 1.12, -.02], .055, 'woodDark'); beam(tg, [0, 0, -.5], [0, 1.08, -.06], .055, 'woodDark');
  bx(tg, .78, .05, .06, 'woodDark', 0, .28, .07);
  const disc = group(tg, 0, .71, .1); disc.rotation.x = -.16;
  const boss = cy(disc, .41, .41, .15, 'hay', 0, 0, 0, 22); boss.rotation.x = Math.PI / 2; boss.position.set(0, 0, 0);
  const face = new THREE.Mesh(new THREE.CircleGeometry(.39, 32), targetMat()); face.position.z = .077; face.receiveShadow = true; disc.add(face);
  const R = rng(Math.round((x + 9) * 37 + z * 11));
  for (let i = 0; i < (arrows ?? 3); i++) {
    const a = R() * 6.28, r = R() * .22; const ar = group(disc, Math.cos(a) * r, Math.sin(a) * r, .08); ar.rotation.set((R() - .5) * .3, (R() - .5) * .3, 0);
    const sh = cy(ar, .012, .012, .32, 'wood', 0, 0, 0, 4); sh.rotation.x = Math.PI / 2; sh.position.z = .16;
    const f = bx(ar, .07, .002, .08, 'white', 0, 0, .29); f.position.y = 0;
  }
  return tg;
}
function wheel(g, x, y, z, r, ry, lean) {
  const w = group(g, x, y, z, ry || 0); w.rotation.x = lean || 0;
  const rim = pr(new THREE.Mesh(new THREE.TorusGeometry(r, .05, 6, 18), mat('woodDark'))); w.add(rim);
  const rim2 = pr(new THREE.Mesh(new THREE.TorusGeometry(r + .02, .022, 4, 18), mat('iron'))); w.add(rim2);
  for (let i = 0; i < 4; i++) { const s = bx(w, .04, r * 2, .04, 'wood', 0, -r, 0); s.position.y = 0; s.rotation.z = i * Math.PI / 4; }
  const hub = cy(w, .08, .08, .12, 'woodDark', 0, -.06, 0, 8); hub.rotation.x = Math.PI / 2; hub.position.set(0, 0, 0);
  return w;
}

BUILD.academy = (g, L, t) => {
  pad(g, 4, 'dirt');
  // grand hall d'armes au fond
  const H = hallX(g, { x: -.15, z: -1.1, len: 3.2, dep: 1.5, wallH: 1.55, roofH: 1.05 });
  archDoor(g, -.15, 0, H.fz + .01, .72, 1.12);
  bx(g, .95, .12, .3, 'stone', -.15, 0, H.fz + .14);
  for (const x of [-1.15, .85]) win(g, x, .72, H.fz + .01, .34, .42);
  // blason : écu bleu et deux épées croisées fixés au mur au-dessus de la porte
  const crest = group(g, -.15, 1.38, H.fz + .03);
  for (const s of [-1, 1]) { const sw = group(crest, 0, 0, .02); sw.rotation.z = s * .62; bx(sw, .045, .62, .02, 'steel', 0, -.2, 0); bx(sw, .2, .04, .04, 'gold', 0, -.24, 0); bx(sw, .04, .14, .04, 'leather', 0, -.38, 0); }
  const sh = pr(new THREE.Mesh(new THREE.CircleGeometry(.17, 20), shieldMat('blue'))); sh.position.z = .05; crest.add(sh);
  // tour d'angle (niv. 2+)
  if (t >= 1) {
    const th = 2.3 + (t >= 2 ? .4 : 0);
    bx(g, .9, th, .9, 'stone', 1.5, 0, -1.45); bx(g, 1.0, .12, 1.0, 'stone', 1.5, th, -1.45);
    pyramid(g, 1.18, .9, dsMat('roofSlate'), 1.5, th + .12, -1.45);
    win(g, 1.5, th - .75, -.99, .2, .34);
    if (t >= 3) { pole(g, 1.5, th + .9, -1.45, .7, .04); banner(g, 'blue', 1.53, th + 1.55, -1.45, .3, .4, Math.PI / 2); }
  }
  // cour d'entraînement en sable avec lices
  const yard = pr(new THREE.Mesh(new THREE.BoxGeometry(3.4, .04, 1.75), mat('sand'))); yard.position.set(0, .05, .9); yard.castShadow = false; g.add(yard);
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const px = -1.7 + i * 3.4 / 6; if (s > 0 && i === 3) continue; bx(g, .07, .5, .07, 'woodDark', px, 0, .9 + s * .9); }
  for (const s of [-1, 1]) { bx(g, 1.55, .05, .05, 'wood', s > 0 ? -.98 : -.85, .4, 1.8); }
  bx(g, 1.55, .05, .05, 'wood', .98, .4, 1.8); bx(g, 3.4, .05, .05, 'wood', 0, .4, 0);
  for (const s of [-1, 1]) bx(g, .05, .05, 1.8, 'wood', s * 1.7, .4, .9);
  dummy2(g, -1.05, .95, .4); if (t >= 2) dummy2(g, 1.15, 1.2, -.3);
  const k = makeUnit('knight', { static: true }); k.scale.setScalar(.95); k.position.set(-.45, .07, 1.15); k.rotation.y = -1.9; g.add(k);
  rack(g, .75, H.fz + .08, 0, 5);
  // bannières accrochées en façade
  for (const x of [-1.75, 1.25]) { bx(g, .05, .05, .3, 'iron', x, 1.42, H.fz + .15); banner(g, 'blue', x, 1.42, H.fz + .3, .32, .7); }
  if (t >= 2) { torchPost(g, -1.6, 1.6, .95); torchPost(g, 1.6, 1.6, .95); }
  if (t >= 3) bx(g, 3.5, .05, .06, 'gold', -.15, 1.55 + 1.05 - .02, -1.1);
};

BUILD.stable = (g, L, t) => {
  pad(g, 4, 'dirt');
  // écurie en planches sur socle de pierre
  const H = hallX(g, { x: 0, z: -1.15, len: 3.5, dep: 1.4, wallH: 1.3, roofH: .95, wall: 'wood', baseH: .25, timber: false });
  for (const x of [-1.73, -.58, .58, 1.73]) bx(g, .1, 1.05, .08, 'woodDark', x, .25, H.fz + .02);
  // trois box avec portes coupées (bas fermé, haut ouvert)
  for (const x of [-1.15, 0, 1.15]) {
    bx(g, .78, .95, .04, 'black', x, .25, H.fz + .005);
    bx(g, .74, .55, .06, 'woodDark', x, .25, H.fz + .03); beam(g, [x - .34, .27, H.fz + .07], [x + .34, .76, H.fz + .07], .05, 'wood');
    bx(g, .9, .08, .1, 'woodDark', x, 1.2, H.fz + .04);
  }
  // tête de cheval qui regarde par le box du milieu
  { const hh = group(g, 0, .9, H.fz + .05); const nk = bx(hh, .16, .3, .2, 'horse', 0, -.1, .02); nk.rotation.x = .5; const hd = bx(hh, .14, .14, .36, 'horse', 0, .14, .2); hd.rotation.x = .35; bx(hh, .04, .1, .04, 'horse', -.05, .24, .06); bx(hh, .04, .1, .04, 'horse', .05, .24, .06); }
  if (t >= 2) cupola(g, 0, H.ridgeY, -1.15, .9);
  // foin empilé contre le pignon
  haybale(g, 2.0 - .3, 0, -.15, Math.PI / 2); haybale(g, 2.0 - .3, .3, -.15, Math.PI / 2); haybale(g, 2.0 - .3, 0, .25, Math.PI / 2);
  // paddock : poteaux + deux lisses, portail ouvert
  const px0 = -1.75, px1 = 1.75, pz0 = -.25, pz1 = 1.8;
  for (let i = 0; i <= 7; i++) { const x = px0 + i * (px1 - px0) / 7; bx(g, .08, .62, .08, 'woodDark', x, 0, pz1); }
  for (let i = 1; i <= 3; i++) { const z = pz0 + i * (pz1 - pz0) / 4; bx(g, .08, .62, .08, 'woodDark', px0, 0, z); bx(g, .08, .62, .08, 'woodDark', px1, 0, z); }
  for (const yy of [.25, .5]) { bx(g, 1.5, .05, .05, 'wood', -1.0, yy, pz1); bx(g, 1.5, .05, .05, 'wood', 1.0, yy, pz1); for (const x of [px0, px1]) bx(g, .05, .05, pz1 - pz0, 'wood', x, yy, (pz0 + pz1) / 2); }
  const h1 = buildHorse({ coat: 'horse' }); h1.scale.setScalar(1.0); h1.position.set(-.8, 0, .75); h1.rotation.y = .9; g.add(h1);
  const h2 = buildHorse({ coat: 'horseWhite' }); h2.scale.setScalar(1.0); h2.position.set(.75, 0, 1.0); h2.rotation.y = -1.3; g.add(h2);
  if (t >= 1) { const h3 = buildHorse({ coat: 'horse' }); h3.scale.setScalar(.95); h3.position.set(-.1, 0, 1.35); h3.rotation.y = 2.6; g.add(h3); }
  // abreuvoir posé au sol contre la clôture
  bx(g, .9, .28, .3, 'wood', -1.15, 0, 1.55); bx(g, .82, .03, .22, 'water', -1.15, .24, 1.55);
  // râtelier à foin
  bx(g, .1, .7, .1, 'woodDark', 1.25, 0, .05); bx(g, .1, .7, .1, 'woodDark', 1.65, 0, .05); bx(g, .5, .32, .28, 'hay', 1.45, .38, .05);
  if (t >= 1) { const sd = group(g, -1.55, 0, -.2); bx(sd, .5, .06, .08, 'woodDark', 0, .5, 0); bx(sd, .06, .5, .06, 'woodDark', -.22, 0, 0); bx(sd, .06, .5, .06, 'woodDark', .22, 0, 0); bx(sd, .34, .16, .3, 'leather', 0, .52, 0); }
  if (t >= 3) { bx(g, .05, .05, 3.6, 'gold', 0, H.ridgeY - .01, -1.15).rotation.y = Math.PI / 2; }
  if (t >= 2) { pole(g, 1.88, 0, 1.88, 2.0, .07); banner(g, 'blue', 1.88, 1.95, 1.92, .34, .75); }
};

BUILD.archery = (g, L, t) => {
  pad(g, 4, 'lawn');
  // abri de tir à droite : poteaux sur dés de pierre, toit en appentis qui repose sur les poteaux
  const sx = 1.35, d0 = -1.6, d1 = 1.2;              // abri le long de Z
  const hB = 1.25, hF = 1.7;                           // côté cibles (x-) plus haut : on voit sous le toit
  for (const z of [d0, (d0 + d1) / 2, d1]) { footPost(g, sx + .45, z, hB); footPost(g, sx - .45, z, hF); }
  for (const xx of [sx + .45, sx - .45]) bx(g, .12, .12, d1 - d0 + .12, 'woodDark', xx, (xx > sx ? hB : hF) - .12, (d0 + d1) / 2);
  const span = .9, rise = hB - hF, ang = Math.atan2(rise, span), lenS = Math.hypot(span, rise) + .34;
  const rf = group(g, sx, (hB + hF) / 2 + .04, (d0 + d1) / 2); rf.rotation.z = ang;
  const slab = pr(new THREE.Mesh(new THREE.BoxGeometry(lenS, .07, d1 - d0 + .5), dsMat(t >= 1 ? 'roofSlate' : 'thatch'))); scaleUV(slab.geometry, lenS / 1.5, 2); rf.add(slab);
  bx(g, .05, .05, d1 - d0, 'wood', sx + .45, .75, (d0 + d1) / 2); // garde-corps arrière
  // établi avec arcs et carquois
  bx(g, .32, .06, 1.2, 'wood', sx + .25, .55, -.2); for (const z of [-.7, .3]) bx(g, .06, .55, .06, 'woodDark', sx + .25, 0, z);
  for (let i = 0; i < 3; i++) { const bw = pr(new THREE.Mesh(new THREE.TorusGeometry(.32, .018, 4, 12, Math.PI * .9), mat('wood'))); bw.position.set(sx + .44, .95, -.6 + i * .35); bw.rotation.y = Math.PI / 2; bw.rotation.z = -Math.PI / 2 + .15; g.add(bw); }
  barrel(g, sx + .1, 0, .8); for (let i = 0; i < 6; i++) { const a = cy(g, .01, .01, .4, 'wood', sx + .1 + (i % 3 - 1) * .05, .3, .8 + (i > 2 ? .05 : -.05), 4); a.rotation.z = (i % 3 - 1) * .12; }
  // allées de tir vers la gauche : cibles face à l'abri (vers +X)
  const lanes = t >= 1 ? [-1.1, 0, 1.1] : [-.6, .6];
  for (const z of lanes) {
    const ln = pr(new THREE.Mesh(new THREE.BoxGeometry(2.4, .03, .55), mat('dirt'))); ln.position.set(-.35, .05, z); ln.castShadow = false; g.add(ln);
    target2(g, -1.45, z, Math.PI / 2, 3);
    haybale(g, -1.85, 0, z, Math.PI / 2); haybale(g, -1.85, .3, z, Math.PI / 2);
  }
  // archers sur la ligne de tir
  const na = t >= 2 ? 3 : 1;
  for (let i = 0; i < na; i++) { const a = makeUnit('archer', { static: true }); a.scale.setScalar(.85); a.position.set(.3, 0, lanes[i % lanes.length] + .12); a.rotation.y = -Math.PI / 2; g.add(a); }
  // ligne de tir : petite barrière
  for (const z of [-1.6, -.55, .55, 1.6]) bx(g, .06, .4, .06, 'woodDark', .62, 0, z);
  bx(g, .04, .04, 3.2, 'wood', .62, .33, 0);
  fenceRect(g, 3.9, 3.9, 0, 0, true);
  if (t >= 2) { pole(g, -1.85, 0, -1.85, 2.0, .07); banner(g, 'blue', -1.85, 1.95, -1.81, .34, .75); }
  if (t >= 3) { torchPost(g, .9, 1.85, 1.0); torchPost(g, .9, -1.85, 1.0); }
};

BUILD.siege = (g, L, t) => {
  pad(g, 4, 'dirt');
  // grand atelier ouvert devant : charpente sur dés de pierre, murs de planches au fond et sur les côtés
  const x0 = -1.75, x1 = 1.75, z0 = -1.75, z1 = .05, H = 1.75, rH = 1.0;
  const xs = [x0, 0, x1];
  for (const x of xs) { footPost(g, x, z0, H, .16); footPost(g, x, z1, H, .16); }
  for (const z of [z0, z1]) bx(g, x1 - x0 + .16, .16, .16, 'woodDark', 0, H - .16, z);
  for (const x of xs) bx(g, .14, .14, z1 - z0, 'woodDark', x, H - .3, (z0 + z1) / 2);
  bx(g, x1 - x0, H - .25, .07, 'wood', 0, .12, z0 + .02);
  bx(g, .07, H - .25, z1 - z0, 'wood', x0, .12, (z0 + z1) / 2);
  const rg = group(g, 0, H, (z0 + z1) / 2, Math.PI / 2);
  const roof = pr(new THREE.Mesh(roofG(z1 - z0 + .16, rH, x1 - x0 + .16, .25), dsMat('roofSlate'))); rg.add(roof);
  for (const s of [-1, 1]) { const gb = pr(new THREE.Mesh(gableG(z1 - z0 + .16, rH), mat('wood'))); gb.position.set(0, 0, s * (x1 - x0 + .16) / 2); if (s < 0) gb.rotation.y = Math.PI; rg.add(gb); }
  // poinçons et entrait visibles en façade
  bx(g, .1, rH * .8, .1, 'woodDark', 0, H, z1);
  // sol de planches dans l'atelier
  const fl = pr(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, .05, z1 - z0), mat('wood'))); fl.position.set(0, .06, (z0 + z1) / 2); fl.castShadow = false; g.add(fl);
  // baliste en construction
  const bl = makeUnit('ballista', { static: true }); bl.scale.setScalar(.9); bl.position.set(.2, 0, 1.0); bl.rotation.y = .6; g.add(bl);
  // roues de rechange posées contre le mur du fond
  wheel(g, 1.0, .36, z0 + .2, .34, 0, -.12); wheel(g, 1.25, .36, z0 + .28, .34, 0, -.12);
  // tas de poutres sur deux traverses
  for (const z of [.55, 1.35]) bx(g, .14, .1, .14, 'woodDark', -1.25, 0, z).scale.x = 8;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) log(g, .1, 1.3, 'wood', -1.25 + .0, .2 + r * .17, .95 + (k - (2 - r) / 2) * .21, 'z');
  // établi + outils
  bx(g, .9, .07, .45, 'wood', -.6, .62, -.9); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .07, .62, .07, 'woodDark', -.6 + sx * .38, 0, -.9 + sz * .17);
  bx(g, .3, .05, .05, 'iron', -.8, .69, -.95); bx(g, .06, .06, .25, 'wood', -.4, .69, -.85); log(g, .08, 1.1, 'wood', -.6, .76, -.9, 'x'); crate(g, 1.45, 0, 1.25, 1.2); crate(g, 1.45, .36, 1.25, .9, .4);
  barrel(g, 1.55, 0, .55, 1.1);
  // chèvre de levage (niv. 3+) au-dessus du devant de l'atelier
  if (t >= 2) {
    const cx = .2, cz = 1.0;
    for (const s of [-1, 1]) { beam(g, [cx + s * .55, 0, cz + .3], [cx, 2.0, cz], .09, 'woodDark'); beam(g, [cx + s * .55, 0, cz - .3], [cx, 2.0, cz], .09, 'woodDark'); }
    cy(g, .008, .008, .55, 'cloth', cx, 1.45, cz, 4); log(g, .08, .8, 'wood', cx, 1.4, cz, 'x');
  }
  if (t >= 1) { pole(g, 1.88, 0, 1.85, 2.1, .07); banner(g, 'blue', 1.88, 2.05, 1.89, .34, .75); }
  if (t >= 3) for (const x of xs) bx(g, .2, .2, .03, 'iron', x, H - .45, z1 + .1);
};

/* ---------------- SOUTIEN ---------------- */
BUILD.forge = (g, L, t) => {
  pad(g, 3, 'dirt');
  house(g, 1.8, 1.5, 1.0, .75, 'stone', 'roofSlate', .45, 0, -.7, 0, .2);
  archDoor(g, .45, 0, .08, .5, .8);
  bx(g, .4, 2.0, .4, 'stone', 1.1, .0, -1.1); smoke(g, 1.1, 2.1, -1.1);
  bx(g, .5, .05, .5, 'stone', 1.1, 2.0, -1.1);
  // auvent + enclume
  for (const sx of [-1, 1]) pole(g, -1.2 + sx * .3, 0, .6, 1.0, .08);
  const aw = pr(new THREE.Mesh(roofG(.9, .35, .95, .12), dsMat('thatch'))); aw.position.set(-1.2, 1.0, .6); g.add(aw);
  bx(g, .26, .3, .22, 'woodDark', -1.2, 0, .6); bx(g, .46, .1, .17, 'iron', -1.2, .3, .6); cn(g, .06, .16, 'iron', -.95, .33, .6, 5).rotation.z = -Math.PI / 2;
  bx(g, .5, .35, .4, 'stone', -1.2, 0, -.2); bx(g, .4, .06, .3, 'coalGlow', -1.2, .35, -.2);
  rack(g, -.4, 1.15, 0, 4);
  bx(g, .6, .22, .3, 'wood', .7, 0, 1.0); bx(g, .52, .04, .22, 'water', .7, .22, 1.0);
  sp(g, .1, 'steel', -.2, .12, 1.0); barrel(g, 1.3, 0, .5);
  for (let i = 0; i < 3; i++) sp(g, .07, 'coal', 1.0 + i * .1, .08, -.1);
  if (t >= 2) banner(g, 'red', 1.3, 2.2, .3, .3, .65), pole(g, 1.3, 0, .3, 2.3, .06);
};
BUILD.infirmary = (g, L, t) => {
  pad(g, 3, 'lawn');
  house(g, 1.9, 1.7, .9, .8, 'plaster', 'roofRed', 0, 0, -.5, 0, .2);
  archDoor(g, 0, 0, .38, .45, .75);
  for (const x of [-.6, .6]) win(g, x, .5, .38, .26, .3);
  const cr = group(g, 0, 1.05, .39);
  const bg = pr(new THREE.Mesh(new THREE.CircleGeometry(.25, 20), mat('white'))); cr.add(bg);
  bx(cr, .08, .3, .01, 'red', 0, -.15, .01); bx(cr, .3, .08, .01, 'red', 0, -.04, .01);
  for (const [x, z] of [[-.9, .95], [-.3, 1.1], [.3, 1.1], [.9, .95]]) {
    bx(g, .45, .16, .3, 'woodDark', x, 0, z);
    const R = rng(Math.floor(x * 10 + 30)); for (let i = 0; i < 5; i++) sp(g, .06, i % 2 ? 'leafLight' : 'leaf', x - .15 + i * .075, .26, z + (R() - .5) * .1, 1, 1.1, 1);
    sp(g, .035, 'red', x + .05, .32, z, 1, 1, 1);
  }
  const aw = pr(new THREE.Mesh(roofG(.8, .2, .8, .05), awningMat('#f1ece0', '#a8252b'))); aw.position.set(1.2, 1.0, -.3); g.add(aw);
  for (const s of [-1, 1]) pole(g, 1.2 + s * .38, 0, -.3 + .38, 1.0, .05), pole(g, 1.2 + s * .38, 0, -.3 - .38, 1.0, .05);
  bx(g, .6, .15, .3, 'cloth', 1.2, .2, -.3); bx(g, .6, .2, .04, 'wood', 1.2, 0, -.3 + .15);
  if (t >= 2) banner(g, 'green', -1.3, 1.9, -.5, .3, .65), pole(g, -1.3, 0, -.5, 2.0, .06);
};
BUILD.market = (g, L, t) => {
  pad(g, 4, 'cobble');
  const stalls = [[-1.1, -.9, 'red'], [1.1, -.9, 'blue'], [-1.1, 1.0, 'green'], [1.1, 1.0, 'gold']];
  const cols = { red: ['#a8252b', '#eee8da'], blue: ['#2a5aa0', '#eee8da'], green: ['#3d7a3d', '#eee8da'], gold: ['#c99a2a', '#eee8da'] };
  stalls.forEach(([x, z, c], i) => {
    const s = group(g, x, 0, z, i < 2 ? 0 : Math.PI);
    for (const sx of [-1, 1]) { pole(s, sx * .62, 0, .4, 1.1, .06); pole(s, sx * .62, 0, -.4, 1.35, .06); }
    const aw = pr(new THREE.Mesh(roofG(1.4, .0001, .9, .0), awningMat(cols[c][0], cols[c][1])));
    aw.geometry = new THREE.PlaneGeometry(1.45, .98); aw.rotation.x = -Math.PI / 2 + .25; aw.position.set(0, 1.2, 0); aw.castShadow = true; s.add(aw);
    bx(s, 1.2, .5, .4, 'wood', 0, 0, .0);
    const R = rng(i * 7 + 3);
    for (let k = 0; k < 7; k++) sp(s, .07, mat('cloth', [0xc13a2c, 0xe0a82e, 0x5b9a3a, 0xd9742b][(k + i) % 4]), -.5 + k * .17, .56, -.05 + (R() - .5) * .12);
    barrel(s, -.8, 0, .55); crate(s, .78, 0, .5, 1.1);
    if (i % 2) { sack(s, .75, 0, -.55, 1); sack(s, .55, 0, -.65, 1); }
  });
  cy(g, .35, .4, .3, 'stone', 0, .05, 0, 10); cy(g, .05, .05, 1.0, 'woodDark', 0, .3, 0, 6);
  bx(g, .5, .22, .04, 'wood', 0, 1.1, 0); sp(g, .06, 'gold', 0, 1.4, 0);
  if (t >= 2) banner(g, 'red', 0, 1.35, .1, .3, .6);
};
BUILD.chapel = (g, L, t) => {
  pad(g, 3, 'lawn');
  house(g, 1.6, 2.3, 1.3 + t * .08, 1.0, 'stone', 'roofSlate', 0, 0, -.35, 0, .16);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { bx(g, .1, .55, .26, 'glass', s * .8, .5, -.9 + i * .7); bx(g, .12, .08, .3, 'stone', s * .8, 1.05, -.9 + i * .7); }
  // clocher
  const th = 2.1 + t * .25;
  bx(g, 1.0, th, 1.0, 'stone', 0, .0, .95); bx(g, 1.1, .08, 1.1, 'stone', 0, th - .04, .95);
  for (const [dx, dz, ry] of [[0, .46, 0], [0, -.46, 0], [.46, 0, 1], [-.46, 0, 1]]) { const o = bx(g, .3, .55, .04, 'black', dx, th - .7, .95 + dz); if (ry) { o.rotation.y = Math.PI / 2; o.position.set(dx, th - .42, .95); } }
  pyramid(g, 1.25, 1.5 + t * .2, 'roofSlate', 0, th + .02, .95).material = dsMat('roofSlate');
  const tp = th + 1.52 + t * .2;
  bx(g, .05, .4, .05, 'gold', 0, tp, .95); bx(g, .22, .05, .05, 'gold', 0, tp + .24, .95);
  sp(g, .1, 'gold', 0, th - .45, .95, 1, 1.2, 1);
  archDoor(g, 0, 0, 1.46, .55, .9);
  const rw = group(g, 0, 1.45, 1.47); const d = cy(rw, .17, .17, .04, 'glass', 0, 0, 0, 16); d.rotation.x = Math.PI / 2; d.position.set(0, .0, 0); const rg = cy(rw, .21, .21, .03, 'stone', 0, 0, -.005, 16); rg.rotation.x = Math.PI / 2; rg.position.z = -.01; rw.position.y = 1.4;
  for (const s of [-1, 1]) torchPost(g, s * .6, 1.55, .7);
  if (t >= 2) banner(g, 'blue', 1.25, 1.7, -.5, .3, .65), pole(g, 1.25, 0, -.5, 1.8, .06);
};
BUILD.well = (g, L, t) => {
  pad(g, 2, 'cobble');
  cy(g, .55, .6, .65, 'stone', 0, .05, 0, 14); cy(g, .45, .45, .02, 'water', 0, .5, 0, 14);
  for (const s of [-1, 1]) bx(g, .09, 1.35, .09, 'woodDark', s * .55, .05, 0);
  const rf = pr(new THREE.Mesh(roofG(1.5, .55, 1.2, .1), dsMat('roofRed'))); rf.position.set(0, 1.35, 0); rf.rotation.y = Math.PI / 2; g.add(rf);
  const cr = log(g, .06, 1.15, 'wood', 0, 1.05, 0, 'x'); cy(g, .008, .008, .5, 'cloth', .0, .55, 0, 4);
  cy(g, .08, .07, .13, 'wood', 0, .42, 0, 8); bx(g, .06, .06, .18, 'iron', .62, 1.0, 0);
  barrel(g, .8, .05, .5);
};

/* ---------------- DÉCORATION ---------------- */
BUILD.banners = (g, L, t) => {
  pad(g, 1, 'cobble');
  for (const [s, c] of [[-1, 'red'], [1, 'blue']]) { pole(g, s * .28, .05, 0, 1.7, .06); banner(g, c, s * .28, 1.7, .0, .3, .75, 0); sp(g, .05, 'gold', s * .28, 1.78, 0); }
  bx(g, .6, .05, .05, 'woodDark', 0, 1.62, 0);
};
BUILD.fountain = (g, L, t) => {
  pad(g, 3, 'cobble');
  cy(g, 1.25, 1.3, .38, 'stone', 0, .05, 0, 8);
  cy(g, 1.1, 1.1, .02, 'water', 0, .4, 0, 8);
  cy(g, .25, .35, .7, 'stone', 0, .05, 0, 10);
  cy(g, .65, .5, .14, 'stone', 0, .75, 0, 12); cy(g, .55, .55, .02, 'water', 0, .88, 0, 12);
  cy(g, .12, .16, .45, 'stone', 0, .88, 0, 8); sp(g, .1, 'gold', 0, 1.4, 0);
  const jet = cy(g, .02, .02, .5, 'water', 0, .9, 0, 6);
  addAnim(g, (tt) => { jet.scale.y = .8 + Math.sin(tt * 3) * .15; jet.position.y = .9 + jet.scale.y * .25; });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; sp(g, .06, 'gold', Math.cos(a) * 1.0, .5, Math.sin(a) * 1.0); }
};
BUILD.garden = (g, L, t) => {
  pad(g, 3, 'lawn');
  const leaf = mat('leaf', 0x3e6a2e);
  for (const [x, z, w, d] of [[-1.1, 0, .22, 2.4], [1.1, 0, .22, 2.4], [0, -1.1, 2.4, .22], [0, 1.1, 2.4, .22]]) {
    if (z === 1.1) { bx(g, .85, .5, .22, leaf, -.78, 0, 1.1); bx(g, .85, .5, .22, leaf, .78, 0, 1.1); } else bx(g, w, .5, d, leaf, x, 0, z);
  }
  const R = rng(4);
  for (let i = 0; i < 18; i++) sp(g, .06, mat('cloth', [0xd9534f, 0xe8c13a, 0xe9e2f0, 0xc77dd6][i % 4]), (R() - .5) * 1.7, .12, (R() - .5) * 1.7);
  cy(g, .07, .09, .6, 'wood', 0, .05, 0, 8); sp(g, .5, 'leafLight', 0, 1.0, 0, 1, 1.1, 1); sp(g, .35, 'leaf', .2, 1.3, .05);
  bx(g, .5, .08, .18, 'wood', -.6, .2, -.4); bx(g, .06, .2, .16, 'woodDark', -.8, 0, -.4); bx(g, .06, .2, .16, 'woodDark', -.4, 0, -.4);
};
BUILD.statue = (g, L, t) => {
  pad(g, 2, 'cobble');
  bx(g, 1.3, .2, 1.3, 'stone', 0, .05, 0); bx(g, 1.0, .25, 1.0, 'stone', 0, .25, 0); bx(g, .7, .7, .7, 'stone', 0, .5, 0);
  bx(g, .8, .06, .8, 'gold', 0, 1.2, 0).scale.set(1, 1, 1);
  const k = makeUnit('knight', { static: true, stone: true }); k.scale.setScalar(1.6); k.position.set(0, 1.26, 0); g.add(k);
  bx(g, .5, .08, .02, 'gold', 0, .75, .37);
};
