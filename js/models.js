'use strict';
/* ============================================================
   MODÈLES DES BÂTIMENTS, style maquette peinte (voir style.js)
   Chaque fonction : (g, L, t, S) — g : groupe racine centré,
   t : palier visuel (0..3), façade vers +Z.
   L'emprise ne change jamais : un niveau de plus ajoute des
   détails et de plus beaux matériaux, il ne grossit rien.
   ============================================================ */
function dsMat(name) {
  const k = name + '_ds'; if (MATS[k]) return MATS[k];
  const m = mat(name).clone(); m.side = THREE.DoubleSide; return MATS[k] = m;
}
function smoke(g, x, y, z) { (g.userData.smoke = g.userData.smoke || []).push([x, y, z]); }
const tipOf = t => t >= 3 ? C.gold : t >= 1 ? C.blue : C.woodL;
// ouvriers au travail dans un bâtiment de ressource
function crew(g, list) {
  const W_ = list.map(([x, y, z, ry], i) => { const w = buildWorker(i); w.scale.setScalar(1.25); w.position.set(x, y, z); w.rotation.y = ry; g.add(w); return w; });
  addAnim(g, (tt, dt) => { for (const w of W_) w.userData.update(tt, dt || .016); });
}
const BUILD = {};

/* ---------------- RESSOURCES ---------------- */
BUILD.quarry = (g, L, t) => {
  const k = new Kit(), R = rng(7); sbase(g, k, 3, 'dirt');
  // gros rochers bleutés taillés à la masse
  for (const [r, x, y, z, s, sy] of [[.78, .62, .25, -.72, 3, 1.35], [.62, -.42, .2, -.88, 5, 1.15], [.5, 1.08, .15, .05, 8, 1], [.42, -.98, .1, -.52, 11, 1], [.36, .25, .1, -.05, 14, .9]]) k.rock(r, ROCKB, x, y, z, s, sy);
  for (let i = 0; i < 9; i++) k.rock(.08 + R() * .1, ROCKB, -1.1 + R() * 2.2, .08, .1 + R() * 1.1, 30 + i, .8);
  // blocs taillés, de plus en plus nombreux
  const cut = t >= 2 ? C.white : C.stoneL; for (let i = 0; i < 3 + t * 2; i++) k.box(.42, .28, .32, i % 3 === 1 ? C.stone : cut, .72 + (i % 2) * .4 - (i > 3 ? .1 : 0), .06 + (i / 4 | 0) * .28, .72 + ((i / 2 | 0) % 2) * .36, { ry: (R() - .5) * .16 });
  // chèvre de levage en gros bois
  for (const s of [-1, 1]) k.beam([-1.05 + s * .32, 0, .5], [-.62, 1.75, -.05], .12, C.wood); k.beam([-1.28, 0, -.35], [-.62, 1.75, -.05], .12, C.woodD); k.log(.09, .5, C.wood, -.62, 1.72, -.05, 'x');
  k.done(g);
  const h = part(g, -.62, 1.68, -.05, q => { q.box(.035, .62, .035, C.cream, 0, -.62, 0, { b: 0 }); q.box(.36, .26, .3, cut, 0, -.88, 0); q.box(.39, .05, .33, C.woodD, 0, -.78, 0); }); addAnim(g, tt => { h.rotation.z = Math.sin(tt * 1.1) * .09; h.rotation.x = Math.sin(tt * .8) * .06; });
  crew(g, [[-.2, .05, .42, 2.5], [.62, .05, .38, -2.7]]);
  const e = new Kit(); if (t >= 1) { e.box(1.0, .1, .5, C.woodL, -.35, .82, -.35, { ry: .1 }); for (const x of [-.78, .08]) e.beam([x, 0, -.2], [x, .84, -.22], .1, C.wood); }
  if (t >= 2) mast(g, e, 1.22, 0, -1.2, 2.0); if (t >= 3) for (const x of [-1.2, 1.25]) e.barrel(x, .05, 1.15, 1, C.blue); e.done(g);
};

BUILD.sawmill = (g, L, t) => {
  const k = new Kit(); sbase(g, k, 3, 'dirt', { seed: 3 });
  for (const x of [-1.05, 1.05]) for (const z of [-1.0, .05]) k.beam([x * 1.04, 0, z], [x * .96, z < 0 ? 1.3 : 1.3, z], .17, C.woodD); for (const z of [-1.0, .05]) k.beam([-1.15, 1.28, z], [1.15, 1.28, z], .14, C.wood); for (const x of [-1.05, 1.05]) k.beam([x, 1.28, -1.1], [x, 1.28, .15], .14, C.wood);
  k.roof(1.25, 2.1, .72, 0, 1.36, -.48, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), ov: .24, cloth: t >= 2 ? C.blue : 0, clothW: .7 });
  k.box(2.0, .1, .95, C.woodL, 0, 0, -.48); for (const x of [-.75, .75]) k.box(.14, .5, .6, C.wood, x, .06, -.42);
  // grumes en tas devant et sur le côté
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r + (t ? 1 : 0); i++) k.log(.15, 1.35, C.wood, -.55, .2 + r * .25, .55 + i * .3 + r * .15, 'x'); for (let i = 0; i < 2 + t; i++) k.box(.95, .07, .26, i % 2 ? C.woodL : 0xf0c07e, .85, .06 + i * .075, .85, { ry: (i % 2 - .5) * .14, b: .012 }); k.box(.3, .3, .3, C.wood, .95, .05, .35); k.done(g);
  const lg = part(g, 0, .72, -.42, q => q.log(.17, 1.75, C.wood, 0, 0, 0, 'x')), saw = part(g, .1, .72, -.42, q => { const z = q.at(0, 0, 0, 0, 0, Math.PI / 2); z.lathe([[0, -.025], [.42, -.025], [.42, .025], [0, .025]], C.steel, 0, 0, 0, 16); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; z.box(.1, .04, .1, C.steel, Math.cos(a) * .43, -.02, Math.sin(a) * .43, { ry: -a + .78, b: 0 }); } });
  addAnim(g, tt => { saw.rotation.x = tt * 7; lg.position.x = Math.sin(tt * .7) * .16; }); crew(g, [[.62, .05, .52, Math.PI]]);
  const e = new Kit(); if (t >= 1) { e.crate(-1.2, .05, -.1, .9, .2); e.barrel(1.25, .05, .1); } if (t >= 3) mast(g, e, 1.22, 0, -1.22, 2.3); e.done(g);
};

BUILD.farm = (g, L, t) => {
  const k = new Kit(), R = rng(9); sbase(g, k, 4, 'dirt', { plain: 1, spots: [[-1, -1], [1, -1], [1, 1], [-1, .9], [1, 0]] });
  // champ bordé de grosses pierres
  const x0 = -1.72, x1 = 1.72, z0 = -.42, z1 = 1.72; k.box(x1 - x0, .13, z1 - z0, 0x8a5f3c, 0, .02, (z0 + z1) / 2); for (let i = 0; i < 6; i++) k.box(x1 - x0 - .3, .07, .2, 0x9c6c44, 0, .13, z0 + .27 + i * .33);
  if (t < 3) { for (let x = x0; x <= x1; x += .33) for (const z of [z0, z1]) k.rock(.13 + R() * .05, t >= 2 ? [C.stoneL, C.stone] : ROCKB, x, .08, z, R() * 99 | 0, .85); for (let z = z0 + .3; z < z1; z += .33) for (const x of [x0, x1]) k.rock(.13 + R() * .05, t >= 2 ? [C.stoneL, C.stone] : ROCKB, x, .08, z, R() * 99 | 0, .85); }
  else for (const z of [z0, z1]) { k.box(x1 - x0 + .3, .24, .2, C.white, 0, 0, z); for (const x of [x0, x1]) { k.box(.3, .4, .3, C.white, x, 0, z); k.ball(.13, C.gold, x, .5, z); } for (const x of [x0, x1]) k.box(.2, .24, z1 - z0, C.white, x, 0, (z0 + z1) / 2); }
  // abri à toit courbe
  for (const x of [-.95, .75]) for (const z of [-1.55, -.75]) k.beam([x, 0, z], [x, 1.12, z], .15, C.woodD); k.roof(1.0, 1.75, .62, -.1, 1.14, -1.15, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), ov: .26, cloth: t >= 2 ? C.blue : 0, clothW: .6 });
  k.bales(-.55, -1.15, .1, 3); k.barrel(.35, .05, -1.05, 1.1); k.sack(.62, .05, -.8, 1.1); k.sack(-.05, .05, -.75, 1); k.crate(1.35, .05, -.75, 1, .3); if (t >= 1) for (let i = 0; i < 5; i++) k.ball(.09, 0xf08a2c, 1.25 + (i % 3) * .1, .43 + (i / 3 | 0) * .1, -.8 + (i % 2) * .12);
  k.done(g);
  // blés hauts et drus : quatre bandes qui ondulent
  const rows = []; for (let r = 0; r < 6; r++) rows.push(part(g, 0, .17, z0 + .27 + r * .33, q => { for (let i = 0; i < 11; i++) { const x = x0 + .3 + i * (x1 - x0 - .6) / 10 + (R() - .5) * .08, h = .5 + R() * .16, zz = (R() - .5) * .1; q.lathe([[.07, 0], [.05, h * .45, 0x8fb83a]], 0x6f9f2e, x, 0, zz, 5); q.lathe([[.045, h * .38], [.105, h * .62], [.08, h * .9], [0, h * 1.18]], i % 3 ? 0xf4c33a : 0xffd85c, x, 0, zz, 5); for (const s of [-1, 1]) q.beam([x, h * .1, zz], [x + s * .13, h * .55, zz + .04], .035, 0x9cc443, .012); } }));
  addAnim(g, tt => rows.forEach((o, i) => { o.rotation.x = Math.sin(tt * 1.5 + i * .7) * .09; o.rotation.z = Math.sin(tt * 1.1 + i * .5) * .02; }));
  g.userData.fill = f => { for (const o of rows) o.scale.y += ((.38 + .62 * f) - o.scale.y) * .06; }; // les blés repoussent après chaque récolte
  const e = new Kit(); // épouvantail
  { const s = e.at(1.25, .1, .1, -.5); s.box(.08, 1.15, .08, C.woodD, 0, 0, 0); s.box(.85, .08, .08, C.wood, 0, .78, 0); s.box(.38, .42, .2, C.blue, 0, .48, 0, { t: .8 }); s.ball(.15, C.cream, 0, 1.08, 0); s.lathe([[.27, 0], [.27, .03], [.13, .05], [.05, .28], [0, .28]], C.straw, 0, 1.15, 0, 9); }
  if (t >= 2) { e.lathe([[.42, 0], [.3, 1.25], [.34, 1.3]], C.white, 1.4, 0, -1.4, 10); e.cap(.5, .6, 1.4, 1.28, -1.4, roofOf(t), { ts: .8 }); const bl = part(g, 1.4, 1.25, -.98, q => { q.ball(.09, C.woodD, 0, 0, 0); for (let i = 0; i < 4; i++) { const a = q.at(0, 0, 0, 0, 0, i * Math.PI / 2); a.box(.06, .8, .05, C.woodD, 0, 0, 0); a.box(.24, .6, .03, C.cream, .12, .18, .02, { b: 0 }); } }); addAnim(g, tt => { bl.rotation.z = tt * .8; }); }
  e.done(g);
};

BUILD.goldmine = (g, L, t) => {
  const k = new Kit(), R = rng(21), GC_ = [C.gold, 0xffd65a, 0xeaa524]; sbase(g, k, 3, 'dirt', { seed: 5 });
  for (const [r, x, y, z, s, sy] of [[.8, -.72, .25, -.78, 4, 1.3], [.82, .7, .25, -.8, 6, 1.4], [.62, 0, .95, -.98, 9, 1.05], [.45, 1.15, .1, -.02, 12, 1], [.4, -1.15, .1, -.05, 15, 1]]) k.rock(r, ROCKB, x, y, z, s, sy);
  // énormes pépites qui sortent de la roche
  for (const [r, x, y, z] of [[.26, -.95, .55, -.2], [.2, -.62, 1.05, -.25], [.3, 1.02, .75, -.22], [.18, .72, 1.25, -.35], [.2, 1.28, .3, .3], [.16, -1.25, .2, .32], [.22, .3, 1.55, -.72]]) k.rock(r, GC_, x, y, z, r * 100 | 0, 1.1);
  // entrée étayée
  k.box(.86, 1.0, .5, C.hole, 0, .02, -.6, { b: 0 }); for (const s of [-1, 1]) k.beam([s * .56, 0, -.24], [s * .46, 1.12, -.28], .2, t >= 3 ? C.white : C.wood); k.box(1.35, .22, .26, t >= 3 ? C.white : C.woodL, 0, 1.06, -.27, { ry: .03 }); k.shield(0, 1.22, -.12, 0, .62);
  for (const s of [-1, 1]) k.beam([s * .17, .1, -.5], [s * .17, .08, 1.35], .055, C.iron); for (let i = 0; i < 6; i++) k.box(.62, .05, .13, C.woodD, 0, .045, -.3 + i * .32, { ry: (R() - .5) * .1 });
  for (let i = 0; i < 2 + t * 2; i++) k.rock(.12 + R() * .06, GC_, -.95 + (i % 3) * .2, .12 + (i / 3 | 0) * .13, .95 + (i % 2) * .16, 40 + i); if (t >= 1) k.crate(1.05, .05, 1.0, 1.1, .3); if (t >= 2) k.barrel(1.2, .05, .62, 1); if (t >= 2) mast(g, k, -1.25, 0, -1.2, 2.1); k.done(g);
  const cart = part(g, 0, .08, .7, q => { q.box(.62, .36, .7, C.wood, 0, .14, 0, { t: 1.18 }); for (const y of [.18, .4]) q.box(.72, .06, .82, C.iron, 0, y, 0); for (const x of [-.3, .3]) for (const z of [-.22, .22]) q.lathe([[0, -.04], [.12, -.04], [.12, .04], [0, .04]], C.iron, x, .12, z, 9, { rz: Math.PI / 2 }); const r = rng(5); for (let i = 0; i < 9; i++) q.rock(.13 + r() * .06, GC_, (r() - .5) * .42, .54 + (i > 6 ? .12 : 0), (r() - .5) * .5, 60 + i); });
  addAnim(g, tt => { const c = (Math.sin(tt * .55) + 1) / 2; cart.position.z = .25 + c * .75; }); crew(g, [[-.72, .05, .42, 2.9]]);
};

/* ---------------- STOCKAGE ---------------- */
BUILD.warehouse = (g, L, t) => {
  const k = new Kit(); sbase(g, k, 3, 'dirt', { seed: 9 }); k.body(2.0, .95, 1.5, t >= 1 ? C.stone : C.wood, .1, 0, -.5, { posts: C.woodD, stones: t >= 1 ? 1 : 0, base: .18 }); if (!t) for (let i = 0; i < 6; i++) k.box(.05, .8, .05, C.woodD, -.7 + i * .32, .1, .27, { b: 0 });
  k.roof(1.5, 2.0, .95, .1, .95, -.5, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), wall: t >= 1 ? C.white : C.wood, cloth: t >= 2 ? C.blue : 0, clothW: .8 });
  k.door(.1, .04, .28, 0, .82, .86, C.woodL, t >= 1 ? C.stoneL : C.woodD);
  // marchandises : pierre et bois bien visibles
  for (let i = 0; i < 5; i++) k.box(.36, .25, .28, i % 2 ? C.stoneL : C.stone, -1.05 + (i % 2) * .38 + (i > 3 ? .18 : 0), .05 + (i / 2 | 0) * .25 * (i > 3 ? 1 : i > 1 ? 0 : 0) + (i > 3 ? .0 : 0), .62 + ((i / 2 | 0) % 2) * .32, { ry: .08 * (i % 3 - 1) });
  for (let r = 0; r < 2 + (t ? 1 : 0); r++) for (let i = 0; i < 3 - r; i++) k.log(.12, .8, C.wood, .95 + i * .25 + r * .12 - .2, .17 + r * .2, .95, 'z'); k.crate(-.2, .05, 1.1, 1.1, .2); k.crate(.18, .05, 1.2, .9, -.2); k.crate(-.05, .44, 1.13, .85, .5); k.barrel(-1.2, .05, -.1, 1.2);
  if (t >= 1) k.chimney(.75, 1.2, -.85, .75, .32); if (t >= 2) for (const x of [-.7, .9]) k.win(x, .35, .29, 0, .24, .36); if (t >= 3) mast(g, k, 1.24, 0, .25, 2.1); k.done(g);
};
BUILD.granary = (g, L, t) => {
  const k = new Kit(); sbase(g, k, 3, 'dirt', { seed: 2, spots: [[-1, -1], [1, -1], [1, .2]] }); const w = t >= 2 ? C.white : C.wood;
  const silo = (x, z, r, h, rh) => { k.lathe([[r * .88, 0], [r * 1.02, h * .45], [r * .94, h]], w, x, .18, z, 12); k.cyl(r * 1.05, r * 1.12, .24, C.stoneD, x, 0, z, 12); for (const q of [.28, .78]) k.lathe([[r * 1.03, 0], [r * 1.07, .02], [r * 1.07, .12], [r * 1.03, .14]], t >= 3 ? C.gold : t >= 1 ? C.blueD : C.woodD, x, .18 + h * q, z, 12); if (w === C.wood) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.box(.035, h * .96, .035, C.woodD, x + Math.cos(a) * r * .99, .18, z + Math.sin(a) * r * .99, { b: 0 }); } k.cap(r * 1.45, rh, x, h + .14, z, t >= 1 ? roofOf(t) : ROOF.straw, { seg: 10, tip: 0 }); k.cap(r * .62, rh * .52, x, h + .14 + rh * .6, z, ROOF.straw, { seg: 8, rows: 2, ts: .8 }); };
  silo(.25, -.42, .72, 1.25, 1.0); silo(1.02, .52, .36, .75, .62); if (t >= 1) silo(-.92, -.85, .32, .8, .56);
  k.door(-.05, .1, .34, -.35, .5, .82, C.woodL, C.woodD); for (const [x, z, s] of [[-.45, .72, 1.5], [-.12, .92, 1.5], [-.75, .95, 1.4], [-.42, 1.12, 1.3]]) k.sack(x, .05, z, s, C.cream); k.barrel(.35, .05, 1.1, 1.05); k.barrel(-1.15, .05, .35, 1.15); k.bales(-1.0, -.2, .2, 1 + t); k.stakes(-1.3, 1.32, -.5, 1.34, .26, tipOf(t), .09); k.stakes(.62, 1.34, 1.32, 1.3, .26, tipOf(t), .09); k.stakes(1.34, 1.25, 1.34, .9, .28, tipOf(t), .09); if (t >= 2) mast(g, k, -1.28, 0, -1.25, 2.1); k.done(g);
};
BUILD.treasury = (g, L, t) => {
  const k = new Kit(), w = t >= 2 ? C.white : C.stone; sbase(g, k, 3, 'stone', { seed: 4 }); k.box(2.45, .22, 2.3, C.stoneD, 0, 0, -.1); k.body(2.0, 1.1, 1.85, w, 0, .16, -.12, { t: .9, base: 0, stones: t < 3 ? 1 : 0 }); k.box(2.1, .2, 1.95, C.stoneL, 0, 1.22, -.12);
  if (t < 1) k.crenels(2.05, 1.9, 0, 1.4, -.12, C.stoneL, .28); else { k.lathe([[.98, 0], [1.0, .18], [.9, .52], [.62, .84], [.25, 1.02], [0, 1.06]], t >= 3 ? C.gold : t >= 2 ? C.blue : 0x8c9f5e, 0, 1.4, -.12, 14); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; k.beam([Math.cos(a) * 1.02, 1.42, -.12 + Math.sin(a) * 1.02], [Math.cos(a) * .72, 2.2, -.12 + Math.sin(a) * .72], .09, C.stoneL); k.beam([Math.cos(a) * .72, 2.2, -.12 + Math.sin(a) * .72], [0, 2.5, -.12], .08, C.stoneL); } k.ball(.16, C.gold, 0, 2.6, -.12); }
  for (const x of [-1, 1]) for (const z of [-1.05, .82]) { k.cyl(.2, .27, 1.55, C.stoneL, x * 1.02, 0, z, 9); k.cone(.27, .34, t >= 1 ? C.gold : C.stoneD, x * 1.02, 1.53, z, 9); }
  // porte ronde de coffre-fort
  const d = k.at(0, .72, .84, 0, Math.PI / 2); d.lathe([[.58, 0], [.58, .1], [.46, .16], [.46, .1, C.iron], [.3, .1, C.steel], [.28, .2, C.gold], [.12, .2, C.gold], [.1, .28, C.goldD], [0, .28, C.gold]], C.goldD, 0, 0, 0, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; d.ball(.055, C.gold, Math.cos(a) * .52, .14, Math.sin(a) * .52, 1, 6); } k.steps(1.1, 2, 0, .95, .2);
  for (const s of [-1, 1]) { const q = k.at(s * 1.02, .05, 1.18, s * -.35); q.box(.5, .24, .34, C.wood, 0, 0, 0); q.box(.52, .1, .36, C.goldD, 0, .1, 0); for (let i = 0; i < 5 + t; i++) q.ball(.085, C.gold, -.17 + (i % 4) * .115, .27 + (i / 4 | 0) * .08, (i % 2 - .5) * .13, .6, 6); q.box(.52, .1, .34, C.woodD, 0, .34, -.2, { rx: -.9 }); } k.done(g);
};

/* ---------------- MILITAIRE ---------------- */
BUILD.barracks = (g, L, t) => {
  const k = new Kit(), w = t >= 1 ? C.stone : C.wood; sbase(g, k, 4, 'dirt', { seed: 6 }); k.body(3.0, 1.0, 1.5, w, .1, 0, -.95, { posts: C.woodD, stones: t ? 1 : 0 }); k.roof(1.5, 3.0, 1.1, .1, 1.0, -.95, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), wall: t ? C.white : C.wood, cloth: C.blue, clothW: 1.05, crown: t >= 3, clothZ: -.3 });
  k.body(1.0, .95, .7, w, .55, 0, -.1, { posts: C.woodD, stones: 0 }); k.roof(1.0, .75, .7, .55, .95, -.08, 0, { cols: roofOf(t), trim: trimOf(t), wall: t ? C.white : C.wood, ov: .16 }); k.door(.55, .04, .27, 0, .55, .85); for (const x of [-1.05, -.35]) k.win(x, .38, -.18, 0, .28, .36, t ? C.stoneL : C.woodL); k.win(-1.41, .42, -.95, -Math.PI / 2, .3, .4, t ? C.stoneL : C.woodL); if (t >= 1) { k.chimney(1.15, 1.1, -1.35, .95, .36); smoke(g, 1.15, 2.2, -1.35); }
  // tentes rayées, feu de camp et râteliers
  const tent = (x, z, ry, c) => { const q = k.at(x, 0, z, ry); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) q.slab([0, .82, -.5 + i * .25], [0, .82, -.25 + i * .25], [s * .52, .02, -.25 + i * .25], [s * .52, .02, -.5 + i * .25], .04, i % 2 ? C.cream : c, [.95, .95, .4, .4]); q.poly([[-.48, .02, -.46], [.48, .02, -.46], [0, .78, -.46]], c, .4, [0, 0, -1]); q.beam([0, 0, .5], [0, .98, .5], .06, C.woodD); }; tent(-1.2, .85, .35, C.blue); if (t >= 1) tent(1.45, 1.05, -.45, C.blue);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.rock(.1, ROCKB, -.1 + Math.cos(a) * .27, .06, 1.15 + Math.sin(a) * .27, i + 1); } k.log(.06, .4, C.woodD, -.1, .12, 1.15, 'x'); flame(g, -.1, .1, 1.15, 1.5); k.rack(.75, .75, -.2, 4); k.barrel(1.6, .05, .1, 1.1); if (t >= 2) { k.shield(.2, 1.15, .32, 0, .6); k.shield(-.7, .95, -.12, 0, .7); } if (t >= 3) for (const x of [-1.75, 1.75]) k.lathe([[.1, 0], [.07, .7], [.18, .75, C.gold], [.2, .9, C.gold], [0, .9, C.goldD]], C.iron, x, 0, 1.7, 8); mast(g, k, -1.72, 0, -.3, 2.3, 1.15); k.done(g);
};
/* enclos d'entraînement : pieux pointus autour d'une cour de sable, ouverte devant */
const PEN = { x0: -1.72, x1: 1.72, z0: -.35, z1: 1.72 };
function pen(k, t, o) {
  o = o || {}; const { x0, x1, z0, z1 } = PEN, tip = tipOf(t), h = .42; k.box(x1 - x0, .05, z1 - z0, o.sand || C.sand, 0, .05, (z0 + z1) / 2, { b: .02 }); const R = rng(44); for (let i = 0; i < 12; i++) k.box(.25 + R() * .25, .02, .2 + R() * .2, i % 2 ? 0xc9a56c : 0xe6cb95, x0 + .3 + R() * (x1 - x0 - .6), .095, z0 + .3 + R() * (z1 - z0 - .6), { ry: R() * 3, b: 0 });
  const f = t >= 1 ? 'stakes' : 'fence', a = t >= 1 ? h : .5; k[f](x0, z0 + .1, x0, z1, a, tip); k[f](x1, z0 + .1, x1, z1, a, tip); k[f](x0 + .2, z1, -.62, z1, a, tip); k[f](.62, z1, x1 - .2, z1, a, tip); for (const s of [-1, 1]) { k.lathe([[.14, 0], [.12, .95], [.17, 1.0, t >= 2 ? C.gold : C.woodL], [0, 1.2, t >= 2 ? C.gold : C.woodL]], C.woodD, s * .62, 0, z1, 8); }
}
BUILD.academy = (g, L, t) => { // salle d'armes et cour des chevaliers
  const k = new Kit(), w = t >= 2 ? C.white : t ? C.stone : C.wood; sbase(g, k, 4, 'dirt', { seed: 8, spots: [[-1, -1], [1, -1], [1, .1]] }); pen(k, t); k.body(2.5, 1.05, 1.15, w, -.25, 0, -1.15, { posts: C.woodD, stones: t ? 1 : 0 }); k.roof(1.15, 2.5, .95, -.25, 1.05, -1.15, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), wall: t ? C.white : C.wood, cloth: t >= 2 ? C.blue : 0, clothZ: .45, clothW: .7 });
  k.door(-.55, .04, -.56, 0, .56, .85, C.wood, t ? C.stoneL : C.woodL); k.win(.35, .38, -.56, 0, .28, .38, t ? C.stoneL : C.woodL); k.win(-1.5, .4, -1.15, -Math.PI / 2, .28, .38, t ? C.stoneL : C.woodL);
  // grande enseigne : épées croisées sur un écu
  { const q = k.at(-.55, 1.36, -.32); for (const s of [-1, 1]) { const b = q.at(0, 0, 0, 0, 0, s * .8); b.box(.09, .95, .05, C.steel, 0, -.35, 0); b.box(.3, .07, .08, C.gold, 0, -.32, 0); } q.shield(0, 0, .06, 0, 1.0); }
  if (t >= 1) { k.body(.8, 1.75, .8, w, 1.4, 0, -1.3, { stones: 1, quoin: 0 }); k.box(.95, .16, .95, C.stoneL, 1.4, 1.72, -1.3); if (t >= 2) k.pyr(1.1, .9, 1.4, 1.86, -1.3, roofOf(t)); else k.crenels(.92, .92, 1.4, 1.86, -1.3, C.stoneL, .22); k.win(1.0, 1.05, -1.3, -Math.PI / 2, .2, .34); k.win(1.4, 1.05, -.89, 0, .2, .34); }
  k.dummy(-1.35, .1, .7); k.dummy(1.35, .15, -.7); k.rack(.85, -.5, 0, 4); if (t >= 2) mast(g, k, -1.76, 0, -.6, 2.0, 1.05); if (t >= 3) for (const x of [-1.5, 1.0]) k.shield(x * .7 - .2, .78, -.5, 0, .55); k.done(g);
};
BUILD.stable = (g, L, t) => { // écurie et manège
  const k = new Kit(); sbase(g, k, 4, 'dirt', { seed: 12, spots: [[-1, -1], [1, -1], [-1, .1]] }); pen(k, t, { sand: 0xc99f6b }); k.box(3.1, 1.0, 1.1, t >= 2 ? C.white : C.wood, 0, 0, -1.2, { t: .97 }); k.box(3.24, .2, 1.24, C.stoneD, 0, 0, -1.2);
  for (let i = 0; i < 4; i++) { const x = -1.5 + i; k.beam([x, 0, -.6], [x, 1.06, -.6], .17, C.woodD); if (i < 3) { k.box(.74, .74, .05, C.hole, x + .5, .2, -.655, { b: 0 }); k.box(.76, .42, .1, C.woodL, x + .5, .14, -.62); k.beam([x + .2, .18, -.55], [x + .8, .5, -.55], .07, C.wood); } } k.box(3.3, .14, .16, C.woodD, 0, .98, -.6);
  k.roof(1.15, 3.1, .82, 0, 1.06, -1.2, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), wall: t >= 2 ? C.white : C.wood, cloth: t >= 2 ? C.blue : 0, clothZ: -.75, clothW: .75 }); k.body(.62, .5, .6, C.wood, .55, 1.55, -1.2, { posts: C.woodD, stones: 0, base: 0 }); k.box(.3, .3, .62, C.hole, .55, 1.65, -1.2, { b: 0 }); k.roof(.62, .6, .46, .55, 2.03, -1.2, 0, { cols: roofOf(t), trim: trimOf(t), wall: C.wood, ov: .14, sag: .08 });
  { const q = k.at(-.5, 1.32, -.42); q.lathe([[.27, -.06], [.27, .06, C.gold], [.17, .06, C.gold], [.17, -.06, C.goldD]], C.gold, 0, .02, 0, 14, { rx: Math.PI / 2 }); q.box(.2, .18, .16, t >= 1 ? C.white : C.wood, 0, -.3, 0, { b: 0 }); } // fer à cheval
  k.bales(1.42, .1, 0, 3); { const q = k.at(-1.4, .06, 1.35); q.box(.5, .3, .85, C.wood, 0, 0, 0, { t: 1.12 }); q.box(.42, .02, .76, C.water, 0, .29, 0, { b: 0 }); } if (t >= 1) k.barrel(1.5, .05, 1.35, 1.1); if (t >= 2) mast(g, k, 1.76, 0, -.55, 2.1, 1.05); k.done(g);
  const hd = part(g, .5, .62, -.58, q => { q.box(.2, .44, .24, 0x9a5a34, 0, 0, 0, { rx: .4 }); q.box(.2, .2, .44, 0xa8653c, 0, .36, .26, { rx: .35, tz: .8 }); for (const s of [-1, 1]) q.cone(.05, .16, 0x9a5a34, s * .07, .52, .14, 5); q.box(.07, .4, .1, 0x3a2418, 0, .12, -.06, { rx: .4 }); }); addAnim(g, tt => { hd.rotation.x = Math.sin(tt * 1.1) * .08; hd.rotation.y = Math.sin(tt * .6) * .25; });
};
BUILD.archery = (g, L, t) => { // pas de tir : pavillon à droite, cibles à gauche
  const k = new Kit(); sbase(g, k, 4, 'lawn', { seed: 14, spots: [[-1, -1], [1, -1], [1, 1]] }); pen(k, t, { sand: 0xb9bd6a }); for (const x of [-1.3, 1.3]) for (const z of [-1.65, -.75]) { k.box(.26, .16, .26, C.stoneD, x, 0, z); k.beam([x, .1, z], [x * .97, 1.3, z], .16, C.woodD); } k.box(2.75, .12, 1.1, C.woodL, 0, .02, -1.2); k.box(2.6, .9, .1, t >= 2 ? C.white : C.wood, 0, .1, -1.68); k.roof(1.0, 2.6, .85, 0, 1.3, -1.2, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), ov: .3, wall: t >= 2 ? C.white : C.wood, cloth: t >= 2 ? C.blue : 0, clothW: .8 });
  // grand arc doré en enseigne
  { const q = k.at(0, 1.5, -.58); const P = []; for (let i = 0; i <= 8; i++) { const a = -1.15 + i / 8 * 2.3; P.push([Math.sin(a) * .75, Math.cos(a) * .62 - .38, 0]); } for (let i = 0; i < 8; i++) q.beam(P[i], P[i + 1], .1, t >= 1 ? C.gold : C.woodL); q.beam(P[0], P[8], .025, C.cream); q.beam([0, -.35, .05], [0, .42, .05], .05, C.wood); q.cone(.09, .2, C.steel, 0, .4, .05, 4); }
  for (const z of [.15, .75, 1.32]) { k.target(1.32, z, -Math.PI / 2, .84); } k.rack(.6, -1.45, 0, 5); k.barrel(-.6, .12, -1.15, 1.15); for (let i = 0; i < 6; i++) { k.beam([-.6 + (i % 3 - 1) * .06, .4, -1.15 + (i > 2 ? .06 : -.06)], [-.6 + (i % 3 - 1) * .13, .95, -1.15 + (i > 2 ? .1 : -.1)], .025, C.woodL); k.box(.07, .13, .02, C.blue, -.6 + (i % 3 - 1) * .125, .82, -1.15 + (i > 2 ? .1 : -.1), { b: 0 }); } k.bales(-1.35, .0, .1, 1 + Math.min(2, t)); if (t >= 1) k.crate(-1.4, .05, 1.42, 1, .2); if (t >= 2) mast(g, k, -1.74, 0, -.9, 2.1, 1.05); if (t >= 3) for (const x of [-1.3, 1.3]) k.ball(.13, C.gold, x, .1, -.6); k.done(g);
};
BUILD.siege = (g, L, t) => { // hangar de charpentier et aire de montage
  const k = new Kit(); sbase(g, k, 4, 'dirt', { seed: 16, spots: [[-1, -1], [1, -1]] }); pen(k, t, { sand: 0xb58c5c }); for (const x of [-1.5, 0, 1.5]) for (const z of [-1.72, -.7]) { k.box(.3, .2, .3, C.stoneD, x, 0, z); k.beam([x, .1, z], [x, 1.35, z], .19, C.woodD); } k.box(3.1, 1.15, .1, t >= 2 ? C.white : C.wood, 0, .1, -1.72); k.box(.1, 1.15, 1.0, t >= 2 ? C.white : C.wood, 1.5, .1, -1.2); k.box(3.2, .16, .18, C.wood, 0, 1.28, -.7);
  k.roof(1.15, 3.1, .92, 0, 1.36, -1.2, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), wall: t >= 2 ? C.white : C.wood, cloth: t >= 2 ? C.blue : 0, clothW: .8, clothZ: .5 }); k.wheel(1.0, .42, -.6, .38, .1); k.wheel(.72, .4, -.52, .34, -.15); k.box(1.1, .1, .5, C.woodL, -.75, .55, -1.2); for (const x of [-1.2, -.3]) k.box(.12, .5, .4, C.wood, x, .06, -1.2); k.log(.1, 1.0, C.wood, -.75, .75, -1.2, 'x');
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) k.log(.12, 1.1, C.wood, -1.4 + i * .26 + r * .13, .2 + r * .21, 1.0, 'z'); k.crate(1.4, .06, 1.35, 1.15, .2); k.barrel(1.45, .06, .1, 1.1); // grande roue dentée en enseigne
  { const q = k.at(0, 1.62, -.5, 0, Math.PI / 2); q.lathe([[.32, -.05], [.32, .06, C.goldD], [.16, .06, C.gold], [.16, -.05, C.woodD]], C.goldD, 0, 0, 0, 14); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; q.box(.14, .1, .14, C.goldD, Math.cos(a) * .35, -.05, Math.sin(a) * .35, { ry: -a }); } }
  if (t >= 1) { for (const s of [-1, 1]) k.beam([1.0 + s * .4, 0, .25], [1.0, 1.75, .1], .1, C.wood); k.beam([1.0, 0, -.35], [1.0, 1.75, .1], .1, C.woodD); k.box(.03, .6, .03, C.cream, 1.0, 1.1, .1, { b: 0 }); k.box(.16, .16, .16, C.iron, 1.0, .98, .1); } if (t >= 2) mast(g, k, -1.76, 0, -.55, 2.2, 1.05); k.done(g);
};

/* ---------------- SOUTIEN ---------------- */
BUILD.forge = (g, L, t) => {
  const k = new Kit(), w = t >= 2 ? C.white : C.stone; sbase(g, k, 3, 'stone', { seed: 18 }); k.body(1.55, .95, 1.4, w, .45, 0, -.5); k.roof(1.55, 1.4, .95, .45, .95, -.5, 0, { cols: t ? roofOf(t) : ROOF.slate, trim: trimOf(t), wall: w, cloth: t >= 2 ? C.blue : 0, clothW: .6 }); k.door(.45, .04, .22, 0, .6, .82, C.woodD);
  k.box(.75, 2.35, .75, C.stoneD, -.62, 0, -.95, { t: .62 }); k.box(.6, .16, .6, C.stoneL, -.62, 2.3, -.95); k.box(.3, .1, .3, C.hole, -.62, 2.42, -.95); smoke(g, -.62, 2.55, -.95); // foyer
  k.box(.95, .62, .75, C.stone, -.75, 0, -.35, { t: .9 }); const f = pr(new THREE.Mesh(boxG(.5, .34, .06), mat('coalGlow'))); f.position.set(-.75, .36, .03); g.add(f); flame(g, -.75, .3, .08, 1.5); for (const x of [-1.25, -.2]) k.beam([x, 0, .75], [x, 1.1, .75], .12, C.woodD); k.awning(1.35, 1.0, -.72, 1.02, 1.42, .3, 0, t >= 1 ? C.blue : C.leather, C.cream);
  k.cyl(.2, .24, .3, C.woodD, -.7, .05, .82, 8); k.box(.3, .12, .2, C.iron, -.7, .34, .82); k.box(.52, .13, .24, C.iron, -.7, .44, .82); k.cone(.1, .3, C.iron, -.97, .5, .82, 6, { rz: Math.PI / 2 }); k.barrel(.05, .05, .85, 1.1, C.iron); k.rack(.85, .75, -.1, 4); { const q = k.at(.45, 1.42, .34); q.box(.08, .46, .08, C.wood, 0, -.3, 0, { rz: -.7 }); q.box(.36, .18, .16, C.steel, -.03, .02, .02, { rz: -.7 }); } if (t >= 3) { k.shield(1.05, .7, .24, 0, .6); mast(g, k, 1.25, 0, .5, 2.0); } k.done(g); crew(g, [[-.7, .05, 1.28, Math.PI]]);
};
BUILD.infirmary = (g, L, t) => {
  const k = new Kit(), w = t >= 1 ? C.white : C.stone; sbase(g, k, 3, 'stone', { seed: 20 }); k.body(1.55, .85, 2.0, w, .05, 0, -.3); k.roof(1.55, 2.0, 1.15, .05, .85, -.3, 0, { cols: t < 1 ? ROOF.sage : roofOf(t), trim: C.stoneL, wall: w, cloth: C.blue, clothW: .85, clothZ: .1 }); k.door(.05, .04, .72, 0, .5, .78, C.blue); k.win(.05, 1.12, .72, 0, .2, .26); for (const z of [-.85, .2]) k.win(-.74, .3, z, -Math.PI / 2, .26, .34);
  for (const [x, z, r] of [[-1.05, .35, Math.PI / 2], [.95, 1.05, .1]]) { const q = k.at(x, .05, z, r); q.box(.75, .09, .3, C.wood, 0, .24, 0); for (const s of [-1, 1]) q.box(.1, .25, .26, C.woodD, s * .28, 0, 0); } const R = rng(6); for (let i = 0; i < 2 + t; i++) { const x = -1.0 + i * .5; k.box(.42, .22, .32, C.woodD, x, .05, 1.15); for (let j = 0; j < 4; j++) { k.ball(.09, C.leaf, x - .13 + j * .09, .32, 1.15 + (R() - .5) * .12, 1, 6); k.ball(.045, [C.red, 0xf6e27a, 0xd98bf0][j % 3], x - .13 + j * .09, .42, 1.15 + (R() - .5) * .1, 1, 5); } }
  if (t >= 2) mast(g, k, -1.22, 0, -1.15, 1.9, 1, 'green'); if (t >= 3) k.lathe([[.1, 0], [.06, .55], [.2, .62, C.gold], [.18, .7, C.gold], [0, .7, C.water]], C.white, 1.15, 0, .55, 9); k.done(g);
};
BUILD.market = (g, L, t) => {
  const k = new Kit(), R = rng(31); sbase(g, k, 4, 'stone', { seed: 22 }); const A = [[-1.0, -.95, C.blue, 0], [1.0, -1.0, C.teal, 1], [-1.05, .85, C.red, 2], [1.05, .8, 0xf0a92e, 3]], F = [[0xf08a2c, 0xe9c13a], [C.red, 0xd86a8a], [0x8fc04a, C.leafD], [C.cream, 0xd9a066]];
  A.forEach(([x, z, c, i]) => { const q = k.at(x, .05, z, (i % 2 ? -.12 : .1)); for (const a of [-.68, .68]) { q.beam([a, 0, -.42], [a, 1.3, -.42], .1, C.woodD); q.beam([a, 0, .42], [a, 1.0, .42], .1, C.woodD); } q.awning(1.6, 1.15, 0, 1.0, 1.36, 0, 0, c); q.box(1.35, .42, .5, C.wood, 0, 0, .12); q.box(1.42, .08, .58, C.woodL, 0, .42, .12); for (let b = 0; b < 3; b++) { q.box(.38, .12, .36, C.woodD, -.45 + b * .45, .5, .14); for (let j = 0; j < 7; j++) q.ball(.075, F[i][(b + j) % 2], -.58 + b * .45 + (j % 3) * .12, .64 + (j > 5 ? .07 : 0), .04 + (j / 3 | 0) * .1, 1, 6); } if (i % 2) q.sack(.95, 0, .35, 1.3); else q.barrel(-.95, 0, .3, 1.1); });
  k.lathe([[.5, 0], [.46, .2], [.3, .22], [.14, .3], [.1, 1.55], [.16, 1.58, t >= 2 ? C.gold : C.woodL], [0, 1.75, t >= 2 ? C.gold : C.woodL]], C.stoneL, 0, .04, 0, 10); for (const [a, y, c] of [[-.5, 1.2, C.blue], [.75, 1.0, C.woodL]]) { const q = k.at(0, y, 0, a); q.box(.62, .22, .08, c, .3, 0, 0, { b: .02 }); q.lathe([[.15, -.05], [.15, .05], [0, .05]], c, .6, .11, 0, 4, { rx: Math.PI / 2 }); } if (t >= 1) { k.crate(.2, .05, 1.35, 1, .3); k.crate(-.2, .05, 1.5, .9, -.2); } if (t >= 3) for (const s of [-1, 1]) k.lathe([[.09, 0], [.06, .7], [.14, .74, C.gold], [.12, .95, 0xffe28a], [0, 1.08, C.gold]], C.iron, s * 1.7, 0, 1.65, 7); k.done(g); if (t >= 2) banner(g, 'blue', 0, 1.5, .12, .4, .75, -.6);
};
BUILD.chapel = (g, L, t) => {
  const k = new Kit(), w = t >= 2 ? C.white : C.stone; sbase(g, k, 3, 'stone', { seed: 24 }); k.body(1.4, 1.1, 1.75, w, .15, 0, -.45); k.roof(1.4, 1.75, 1.35, .15, 1.1, -.45, 0, { cols: t ? roofOf(t) : ROOF.slate, trim: C.stoneL, wall: w, ov: .2, cloth: t >= 3 ? C.blue : 0, clothW: .6 }); for (const z of [-1.0, -.4]) { k.win(-.55, .38, z, -Math.PI / 2, .24, .5); k.box(.2, .85, .2, C.stoneL, -.6, 0, z + .3, { t: .7 }); }
  k.body(.95, 2.25, .95, w, .15, 0, .62, { t: .9 }); k.box(1.0, .15, 1.0, C.stoneL, .15, 2.2, .62); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(.17, .5, .17, C.stoneL, .15 + a * .35, 2.34, .62 + b * .35); k.pyr(1.2, 1.25, .15, 2.82, .62, t ? roofOf(t) : ROOF.slate, { tip: 0 }); k.box(.09, .5, .09, C.gold, .15, 4.0, .62); k.box(.32, .09, .09, C.gold, .15, 4.26, .62); k.door(.15, .04, 1.11, 0, .55, .95, C.blue); // rosace
  { const q = k.at(.15, 1.55, 1.09, 0, Math.PI / 2); q.lathe([[.28, 0], [.28, .08], [.19, .08], [.19, .04, C.blueL], [0, .04, C.blueL]], C.stoneL, 0, 0, 0, 12); for (let i = 0; i < 3; i++) q.box(.36, .03, .035, C.stoneL, 0, .04, 0, { ry: i * Math.PI / 3, b: 0 }); } k.steps(.85, 2, .15, 1.12, .16); if (t >= 1) { const q = k.at(-.95, 0, .75); q.box(.3, .4, .3, C.stoneL, 0, 0, 0, { t: .8 }); q.box(.16, .55, .1, C.stoneL, 0, .38, 0); q.box(.36, .12, .1, C.stoneL, 0, .62, 0); } if (t >= 2) mast(g, k, 1.22, 0, .6, 1.9); k.done(g);
  const b = part(g, .15, 2.78, .62, q => { q.lathe([[.21, -.36], [.16, -.22], [.12, -.06], [0, 0]], C.gold, 0, 0, 0, 9); q.ball(.06, C.goldD, 0, -.38, 0); }); addAnim(g, tt => { b.rotation.z = Math.sin(tt * 1.7) * .28; });
};
BUILD.well = (g, L, t) => {
  const k = new Kit(), R = rng(8); sbase(g, k, 2, 'stone', { seed: 26, spots: [[-1, -1], [1, 1]] }); for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const a = (i + r * .5) / 9 * 6.283; k.box(.36, .27, .24, pickc(R, t >= 2 ? [C.white, C.stoneL] : [C.stone, C.stoneL, C.stoneD]), Math.cos(a) * .48, .04 + r * .26, Math.sin(a) * .48, { ry: -a + Math.PI / 2 }); } k.lathe([[.4, 0], [0, .001]], C.water, 0, .4, 0, 12); for (const s of [-1, 1]) k.beam([s * .52, 0, 0], [s * .46, 1.3, 0], .13, C.woodD); k.roof(.95, .95, .55, 0, 1.24, 0, Math.PI / 2, { cols: roofOf(t), trim: trimOf(t), ov: .16, cloth: t >= 3 ? C.blue : 0, clothW: .4 }); k.log(.07, 1.05, C.wood, 0, 1.05, 0, 'x'); if (t >= 1) k.barrel(-.72, .05, .68, .95); k.done(g);
  const b = part(g, 0, .72, 0, q => { q.box(.02, .4, .02, C.cream, 0, .1, 0, { b: 0 }); q.lathe([[.08, -.12], [.12, .1], [.09, .1, C.water], [0, .08, C.water]], C.wood, 0, 0, 0, 8); }); addAnim(g, tt => { b.position.y = .72 + Math.sin(tt * .9) * .12; });
};

/* ---------------- DÉCORATION ---------------- */
BUILD.banners = g => { const k = new Kit(); k.box(.86, .12, .6, C.stoneL, 0, 0, 0); k.box(.7, .12, .44, C.stone, 0, .1, 0); for (const s of [-1, 1]) mast(g, k, s * .25, .18, 0, 1.6 + s * .12, .85); k.done(g); };
BUILD.fountain = g => {
  const k = new Kit(); sbase(g, k, 3, 'stone', { seed: 28 }); k.lathe([[1.22, 0], [1.15, .3], [1.25, .34], [1.25, .46], [1.0, .46], [1.0, .3]], C.white, 0, .04, 0, 8, { flat: 1 }); k.lathe([[1.02, 0], [0, .001]], C.water, 0, .4, 0, 12); k.lathe([[.4, 0], [.2, .25], [.17, .7], [.62, .85], [.7, 1.0], [.55, 1.0], [0, .96, C.water]], C.white, 0, .2, 0, 12); k.lathe([[.14, 0], [.1, .35], [.3, .45], [.34, .55], [.24, .55], [0, .52, C.water]], C.white, 0, 1.15, 0, 10); k.ball(.13, C.gold, 0, 1.85, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.ball(.12, C.gold, Math.cos(a) * 1.12, .6, Math.sin(a) * 1.12); } k.done(g);
  const j = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; j.push(part(g, Math.cos(a) * .62, 1.12, Math.sin(a) * .62, q => { for (let n = 0; n < 4; n++) q.ball(.06 - n * .004, 0xa9e4fa, .02 + n * .07, -.02 - n * n * .055, 0, 1.4, 6); }, -a)); } addAnim(g, tt => j.forEach((o, i) => { const s = .9 + Math.sin(tt * 6 + i * 1.7) * .14; o.scale.set(s, 1.9 - s, s); }));
};
BUILD.garden = g => {
  const k = new Kit(), R = rng(4); sbase(g, k, 3, 'lawn', { seed: 30, bush: 0 }); const hd = (w, d, x, z) => { k.box(w, .42, d, C.leafD, x, .04, z, { b: .08 }); }; hd(.28, 2.5, -1.15, 0); hd(.28, 2.5, 1.15, 0); hd(2.5, .28, 0, -1.15); hd(.8, .28, -.8, 1.15); hd(.8, .28, .8, 1.15); for (const s of [-1, 1]) { k.lathe([[.05, 0], [.05, .3], [.26, .35, C.leaf], [.2, .75, C.leaf], [0, 1.25, C.leaf]], C.wood, s * .75, 0, -.72, 8); }
  for (let i = 0; i < 26; i++) { const x = (R() - .5) * 1.7, z = -.3 + R() * 1.2; if (Math.abs(x) < .28) continue; k.beam([x, .05, z], [x, .24, z], .03, C.leafD); k.ball(.085, [0xf06a7a, 0xf8d04a, 0xffffff, 0xb77cf0][i % 4], x, .3, z, .8, 6); } for (let i = 0; i < 4; i++) k.box(.42, .05, .3, PAVE[i], 0, .045, 1.1 - i * .4, { ry: (R() - .5) * .3 }); k.lathe([[.3, 0], [.2, .12], [.12, .5], [.36, .62], [.36, .7], [0, .66, C.water]], C.white, 0, .05, -.6, 10); k.done(g);
};
BUILD.statue = g => {
  const k = new Kit(); sbase(g, k, 2, 'stone', { seed: 32, bush: 0 }); k.box(1.4, .2, 1.4, C.stoneL, 0, .05, 0); k.box(1.05, .2, 1.05, C.white, 0, .25, 0); k.box(.78, .7, .78, C.white, 0, .44, 0, { t: .88 }); k.box(.86, .12, .86, C.gold, 0, 1.12, 0); k.shield(0, .78, .36, 0, .62); k.shield(-.36, .78, 0, -Math.PI / 2, .62); k.done(g); const q = makeUnit('knight', { static: true, stone: true }); q.scale.setScalar(1.8); q.position.set(0, 1.24, 0); g.add(q);
};
