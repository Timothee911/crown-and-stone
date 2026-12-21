'use strict';
/* ============================================================
   LES 12 HÔTELS DE VILLE : un bâtiment différent à chaque niveau
   (façade principale vers +Z, emprise 5 × 5 cases)
   ============================================================ */
const HDV_NAMES = ['', 'Campement du chef', 'Grande cabane', 'Halle des anciens', 'Manoir', 'Beffroi', 'Donjon', 'Château fort', 'Château des douves', 'Palais gothique', 'Citadelle', 'Palais royal', 'Couronne du royaume'];
const HDV_TOP = [0, 3, 3.2, 4, 4.2, 6, 5.2, 5, 6.2, 6.4, 6, 5.6, 7.6];

/* ---------- textures neutres, à teinter ---------- */
TEXDEF.tile = function (ctx, w, h) { // tuiles écaille
  const R = rng(71); ctx.fillStyle = '#8d8d8d'; ctx.fillRect(0, 0, w, h); const n = 8, rh = h / n, tw = w / 8;
  for (let r = n; r >= -1; r--) for (let c = -1; c < 9; c++) {
    const x = c * tw + (r % 2 ? tw / 2 : 0), y = r * rh, k = 205 + R() * 42 | 0; ctx.fillStyle = `rgb(${k},${k},${k})`;
    ctx.beginPath(); ctx.moveTo(x + 1.5, y); ctx.lineTo(x + tw - 1.5, y); ctx.lineTo(x + tw - 1.5, y + rh * .75); ctx.quadraticCurveTo(x + tw / 2, y + rh * 1.35, x + 1.5, y + rh * .75); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,40,.5)'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x + 4, y + rh * .3, 4, rh * .4);
  }
};
TEXDEF.ashlar = function (ctx, w, h) { // pierre de taille claire
  const R = rng(83); ctx.fillStyle = '#b4b1aa'; ctx.fillRect(0, 0, w, h); const n = 6, rh = h / n;
  for (let r = 0; r < n; r++) { let x = r % 2 ? -32 : 0; while (x < w) { const k = 226 + R() * 24 | 0; ctx.fillStyle = `rgb(${k},${k - 2},${k - 7})`; ctx.fillRect(x + 1.5, r * rh + 1.5, 61, rh - 3); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x + 1.5, r * rh + 1.5, 61, 3); ctx.fillStyle = 'rgba(70,60,50,.12)'; ctx.fillRect(x + 1.5, r * rh + rh - 5, 61, 3.5); x += 64; } }
  speckle(ctx, w, h, 160, 2, .05, true, 84);
};
Object.assign(TEXMAT, { tile: { rough: .7, bump: .8 }, ashlar: { rough: .85, bump: .4 } });
Object.assign(FLAT, { lit: { color: 0xffd67a, emissive: 0xffa630, emissiveIntensity: .75, roughness: .6 }, gem: { color: 0x4fb4ff, emissive: 0x1c78e8, emissiveIntensity: .8, roughness: .15 }, dome: { color: 0xf0bd42, metalness: .55, roughness: .26, emissive: 0x6a4300, emissiveIntensity: .35 } });

/* ---------- petites briques communes ---------- */
const tileM = hex => { const k = 'tile_ds' + hex; if (!MATS[k]) { MATS[k] = mat('tile', hex).clone(); MATS[k].side = THREE.DoubleSide; } return MATS[k]; };
const ash = hex => mat('ashlar', hex === undefined ? 0xffffff : hex);
function finial(g, x, y, z, s) { s = s || 1; cy(g, .02 * s, .03 * s, .34 * s, 'dome', x, y - .06, z, 6); sp(g, .07 * s, 'dome', x, y + .12 * s, z); }
function flagOn(g, x, y, z, kind, s) {
  s = s || 1; cy(g, .022, .028, .95 * s, 'woodDark', x, y, z, 6); sp(g, .055, 'dome', x, y + .97 * s, z);
  const p = group(g, x, y + .74 * s, z), m = pr(new THREE.Mesh(new THREE.PlaneGeometry(.62 * s, .36 * s), bannerMat(kind || 'blue'))); m.position.x = .33 * s; p.add(m);
  const ph = x * 2 + z; addAnim(g, t => { p.rotation.y = -.35 + Math.sin(t * 1.5 + ph) * .3; m.rotation.x = Math.sin(t * 3 + ph) * .08; });
}
// fenêtre en arc, éclairée de l'intérieur
function litWin(g, x, y, z, w, h, ry, frame) {
  const o = group(g, x, y, z, ry || 0), f = frame || ash(0xd8cfba);
  bx(o, w + .12, h - w / 2, .07, f, 0, 0, 0); const a = cy(o, w / 2 + .06, w / 2 + .06, .07, f, 0, 0, 0, 14); a.rotation.x = Math.PI / 2; a.position.set(0, h - w / 2, 0);
  bx(o, w, h - w / 2, .05, 'lit', 0, .04, .025); const b = cy(o, w / 2, w / 2, .05, 'lit', 0, 0, 0, 14); b.rotation.x = Math.PI / 2; b.position.set(0, h - w / 2, .025);
  bx(o, .028, h - .02, .06, 'woodDark', 0, .03, .03); bx(o, w, .028, .06, 'woodDark', 0, (h - w / 2) * .6, .03); return o;
}
function slit(g, x, y, z, ry) { const o = group(g, x, y, z, ry); bx(o, .07, .36, .04, 'black', 0, 0, 0); }
// grande porte cintrée à deux vantaux
function gateDoor(g, x, y, z, w, h, frame, metal) {
  const o = group(g, x, y, z); const f = frame || ash(0xcfc4ac), r = w / 2;
  for (const s of [-1, 1]) bx(o, .2, h - r, .26, f, s * (r + .08), 0, 0);
  for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI, b = bx(o, .24, .2, .26, f, Math.cos(a) * (r + .08), h - r + Math.sin(a) * (r + .08) - .1, 0); b.rotation.z = a - Math.PI / 2; }
  bx(o, w, h - r, .1, 'wood', 0, 0, .02); const d = cy(o, r, r, .1, 'wood', 0, 0, 0, 18); d.rotation.x = Math.PI / 2; d.position.set(0, h - r, .02);
  bx(o, .03, h, .13, 'woodDark', 0, 0, .02); for (const yy of [.18, (h - r) * .75]) bx(o, w, .07, .13, metal || 'iron', 0, yy, .025); for (const s of [-1, 1]) sp(o, .045, metal || 'iron', s * .1, h * .42, .1); return o;
}
function flight(g, x, z0, w, n, rise, run, m) { for (let i = 0; i < n; i++) bx(g, w, rise * (n - i), run + .02, m || ash(0xd9d2c4), x, 0, z0 + run * (i + .5)); }
// tour ronde : talus, bandeau, couronne en encorbellement, toit conique
function rTower(g, x, z, r, h, o) {
  o = o || {}; const y = o.y || 0, st = o.st || ash(), seg = o.seg || 16;
  if (!o.noTalus) cy(g, r * 1.02, r * 1.2, Math.min(.5, h * .3), st, x, y, z, seg); cy(g, r, r * 1.03, h, st, x, y, z, seg);
  cy(g, r * 1.07, r * 1.07, .08, o.band || ash(0xc9bfa8), x, y + h * .55, z, seg);
  cy(g, r * 1.24, r * 1.0, .22, st, x, y + h - .1, z, seg); cy(g, r * 1.24, r * 1.24, .2, st, x, y + h + .12, z, seg);
  if (o.merlon) { merlonsRing(g, r * 1.14, y + h + .32, Math.max(7, Math.round(r * 15)), st, r * .3, .24, .16); cy(g, r * 1.02, r * 1.02, .02, 'wood', x, y + h + .32, z, seg); if (o.flag) flagOn(g, x, y + h + .3, z, o.flag); }
  const n = o.win === undefined ? 1 : o.win; for (let k = 0; k < n; k++) for (const a of [Math.atan2(x, z), Math.atan2(x, z) + 1.5, Math.atan2(x, z) - 1.5]) slit(g, x + Math.sin(a) * (r + .005), y + h * (.3 + k * .32), z + Math.cos(a) * (r + .005), a);
  if (o.roof) { const rh = o.rh || r * 2.6, yy = y + h + .32; cn(g, r * 1.42, rh, tileM(o.roof), x, yy, z, seg); cy(g, r * 1.45, r * 1.45, .06, o.rim || 'woodDark', x, yy - .02, z, seg); finial(g, x, yy + rh, z, o.fs || .9); }
}
function rTowerM(g, x, z, r, h, o) { const p = group(g, x, 0, z); rTower(p, 0, 0, r, h, o); return p; }
// mur crénelé entre deux points
function cWall(g, x0, z0, x1, z1, h, th, st, y) {
  const L = Math.hypot(x1 - x0, z1 - z0), o = group(g, (x0 + x1) / 2, y || 0, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)); st = st || ash();
  bx(o, L, h, th, st, 0, 0, 0); bx(o, L, .08, th + .1, ash(0xc9bfa8), 0, h - .06, 0); const n = Math.max(2, Math.round(L / .42));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) bx(o, L / n * .58, .24, .12, st, -L / 2 + (i + .5) * L / n, h, s * (th / 2 - .03));
}
// toit à deux pans : axe 'x' ou 'z'
function gable(g, w, d, h, m, x, y, z, axis, ov, wall) {
  const o = group(g, x, y, z, axis === 'x' ? Math.PI / 2 : 0), r = pr(new THREE.Mesh(roofG(w, h, d, ov === undefined ? .2 : ov), m)); o.add(r);
  for (const s of [1, -1]) { const q = pr(new THREE.Mesh(gableG(w, h), wall)); q.position.z = s * (d / 2 + .005); if (s < 0) q.rotation.y = Math.PI; o.add(q); }
  bx(o, .12, .1, d + 2 * (ov === undefined ? .2 : ov) + .04, ov < .07 ? ash(0xd8cfba) : 'woodDark', 0, h - .04, 0); return o;
}
// colombages sur une façade
function timber(g, x, y, z, w, h, ry, n) {
  const o = group(g, x, y, z, ry || 0); for (let i = 0; i <= n; i++) bx(o, .09, h, .06, 'woodDark', -w / 2 + .045 + i * (w - .09) / n, 0, 0); for (const yy of [0, h * .5, h - .09]) bx(o, w, .09, .06, 'woodDark', 0, yy, 0);
  const c = w / n; beam(o, [-w / 2 + .05, .06, 0], [-w / 2 + c, h * .5, 0], .07, 'woodDark'); beam(o, [w / 2 - .05, .06, 0], [w / 2 - c, h * .5, 0], .07, 'woodDark');
}
function clock(g, x, y, z, r, ry) {
  const o = group(g, x, y, z, ry || 0); const a = cy(o, r * 1.18, r * 1.18, .08, 'dome', 0, 0, 0, 24); a.rotation.x = Math.PI / 2; a.position.y = 0; const b = cy(o, r, r, .1, 'white', 0, 0, 0, 24); b.rotation.x = Math.PI / 2; b.position.set(0, 0, .01);
  for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283; bx(o, .025, .07, .02, 'black', Math.sin(q) * r * .8, Math.cos(q) * r * .8 - .035, .065); }
  const H = group(o, 0, 0, .075), M = group(o, 0, 0, .085); bx(H, .045, r * .5, .02, 'black', 0, 0, 0); bx(M, .03, r * .74, .02, 'black', 0, 0, 0); addAnim(g, t => { M.rotation.z = -t * .25; H.rotation.z = -t * .021 - 1; });
}
function shrub(g, x, z, r) { sp(g, r, 'leaf', x, r * .75, z, 1, .9, 1); }
function lamp(g, x, z, h) { cy(g, .035, .05, h, 'iron', x, 0, z, 6); bx(g, .16, .2, .16, 'lit', x, h, z); pyramid(g, .26, .14, 'iron', x, h + .2, z); }

const HDV = [null,
/* 1 — Campement du chef : grande tente rayée, feu de camp, palissade */
(g) => {
  pad(g, 5, 'dirt'); const st = awningMat('#2f62b4', '#f3ead2'), C = 0xe9dfc4;
  for (let i = 0; i < 17; i++) { const x = -2.25 + i * .281, h = 1.15 + (i % 3) * .1; cy(g, .13, .14, h, 'wood', x, 0, -2.2, 7); cn(g, .13, .22, 'wood', x, h, -2.2, 7); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const h = 1.05 + (i % 2) * .12; cy(g, .13, .14, h, 'wood', s * 2.25, 0, -1.9 + i * .28, 7); cn(g, .13, .22, 'wood', s * 2.25, h, -1.9 + i * .28, 7); }
  const wall = cy(g, 1.3, 1.45, 1.15, st, 0, 0, -.35, 20); wall.geometry = wall.geometry.clone(); scaleUV(wall.geometry, .8, 1);
  const rf = cn(g, 1.75, 1.35, st, 0, 1.12, -.35, 20); rf.geometry = rf.geometry.clone(); scaleUV(rf.geometry, .8, 1); cy(g, 1.76, 1.7, .16, mat('blue'), 0, 1.0, -.35, 20); cy(g, 1.78, 1.78, .04, 'dome', 0, 1.14, -.35, 20);
  flagOn(g, 0, 2.4, -.35, 'blue', 1.05);
  bx(g, .72, 1.0, .1, 'black', 0, 0, 1.02); for (const s of [-1, 1]) { const f = bx(g, .36, 1.05, .05, mat('cloth', C), s * .5, 0, 1.12); f.rotation.y = s * .5; cy(g, .04, .05, 1.25, 'woodDark', s * .72, 0, 1.22, 6); }
  beam(g, [-.78, 1.22, 1.22], [.78, 1.22, 1.22], .06, 'woodDark');
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + .4; if (Math.cos(a) > .8) continue; beam(g, [Math.sin(a) * 1.7, 1.05, -.35 + Math.cos(a) * 1.7], [Math.sin(a) * 2.05, 0, -.35 + Math.cos(a) * 1.95], .02, 'rope'); }
  tentBuild(g, -1.65, 1.3, .7, 0xdccfa8); tentBuild(g, 1.75, 1.0, -.6, 0xc9bb92);
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; sp(g, .09, 'rock', .55 + Math.cos(a) * .27, .06, 1.95 + Math.sin(a) * .27); } for (const r of [.3, 1.6]) { const l = log(g, .05, .42, 'woodDark', .55, .1, 1.95, 'x'); l.rotation.y = r; } flame(g, .55, .1, 1.95, 1.6); smoke(g, .55, .6, 1.95);
  barrel(g, -.75, .05, 1.75, 1.1); crate(g, -1.05, .05, 2.0, 1.1, .4); rack(g, 1.65, 2.05, -.4, 4);
},
/* 2 — Grande cabane : rondins, chaume, cheminée de pierre */
(g) => {
  pad(g, 5, 'dirt'); const w = 3.7, d = 2.7, z = -.45, H = 1.45; bx(g, w + .2, .28, d + .2, 'rock', 0, 0, z);
  bx(g, w - .1, H, d - .1, 'woodDark', 0, .1, z); for (let k = 0; k < 7; k++) { const y = .38 + k * .185; for (const s of [-1, 1]) { log(g, .1, w + .42, 'wood', 0, y, z + s * d / 2, 'x', 8); log(g, .1, d + .42, 'wood', s * w / 2, y + .09, z, 'z', 8); } }
  gable(g, d + .1, w, 1.45, dsMat('thatch'), 0, H + .2, z, 'x', .38, mat('wood')); for (const s of [-1, 1]) { const b = log(g, .1, w + .95, 'hay', 0, H + 1.68, z + s * .06, 'x', 8); }
  bx(g, .62, 2.6, .62, 'rock', 1.55, 0, z - 1.0); bx(g, .74, .14, .74, 'rock', 1.55, 2.6, z - 1.0); smoke(g, 1.55, 2.85, z - 1.0);
  // porche
  const pz = z + d / 2; for (const s of [-1, 1]) cy(g, .08, .09, 1.5, 'wood', s * .85, 0, pz + .85, 8); const p = pr(new THREE.Mesh(roofG(2.0, .7, 1.1, .14), dsMat('thatch'))); p.position.set(0, 1.5, pz + .45); g.add(p); beam(g, [-.95, 1.5, pz + .85], [.95, 1.5, pz + .85], .1, 'woodDark'); beam(g, [-.9, 1.52, pz + .98], [0, 2.18, pz + .98], .07, 'wood'); beam(g, [.9, 1.52, pz + .98], [0, 2.18, pz + .98], .07, 'wood');
  bx(g, 2.0, .16, 1.0, 'wood', 0, .05, pz + .45); archDoor(g, 0, .2, pz + .1, .72, 1.1); for (const x of [-1.35, 1.35]) { litWin(g, x, .62, pz + .1, .36, .55, 0, mat('woodDark')); for (const s of [-1, 1]) bx(g, .16, .5, .04, 'green', x + s * .31, .62, pz + .13); }
  for (const s of [-1, 1]) litWin(g, s * (w / 2 + .1), .62, z, .36, .55, s * Math.PI / 2, mat('woodDark'));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) log(g, .11, .8, 'wood', -2.0 + k * .23 + r * .115, .16 + r * .2, 1.75, 'z', 8); cy(g, .2, .24, .32, 'wood', 1.7, 0, 1.75, 10); const ax = bx(g, .04, .5, .04, 'woodDark', 1.72, .3, 1.75); ax.rotation.z = .5; bx(g, .2, .12, .03, 'steel', 1.52, .68, 1.75);
  flagOn(g, -1.7, 1.75, z + .1, 'blue', .9); lamp(g, 1.0, 2.1, .7);
},
/* 3 — Halle des anciens : grande nef de bois, toit raide, têtes sculptées */
(g) => {
  pad(g, 5, 'cobble'); const w = 2.5, d = 4.2, H = 1.25, z = -.2, br = tileM(0x9a6238); bx(g, w + .9, .3, d + .1, 'stone', 0, 0, z); bx(g, w, H, d, 'wood', 0, .3, z);
  gable(g, w + .1, d, 2.15, br, 0, H + .3, z, 'z', .3, mat('wood'));
  for (const s of [-1, 1]) { // bas-côtés
    bx(g, .75, .8, d - .5, 'woodDark', s * 1.62, .15, z); const r = bx(g, 1.15, .1, d - .2, br, s * 1.66, 1.12, z); r.rotation.z = -s * .55; for (let k = 0; k < 5; k++) { const zz = z - 1.6 + k * .8; bx(g, .1, .95, .1, 'wood', s * 2.02, .1, zz); if (k < 4) { const h = cy(g, .23, .23, .06, k % 2 ? 'blue' : 'red', 0, 0, 0, 16); h.rotation.z = Math.PI / 2; h.position.set(s * 2.05, .62, zz + .4); sp(g, .07, 'dome', s * 2.09, .62, zz + .4); } }
  }
  const fz = z + d / 2; for (const s of [-1, 1]) { beam(g, [s * 1.62, H + .1, fz + .36], [-s * .42, H + 3.05, fz + .36], .15, 'woodDark'); beam(g, [s * 1.62, H + .1, z - d / 2 - .36], [-s * .42, H + 3.05, z - d / 2 - .36], .15, 'woodDark'); const hd = bx(g, .3, .16, .14, 'dome', -s * .52, H + 3.02, fz + .36); hd.rotation.z = s * .5; cn(g, .06, .22, 'dome', -s * .42, H + 3.16, fz + .36, 5); }
  for (const x of [-1.05, -.6, .6, 1.05]) bx(g, .13, H, .13, 'woodDark', x, .3, fz + .04); for (const y of [H + .28, H + 1.05]) bx(g, y > H + 1 ? 1.6 : w + .1, .12, .12, 'woodDark', 0, y, fz + .06);
  gateDoor(g, 0, .3, fz + .06, .85, 1.12, mat('woodDark'), 'bronze'); litWin(g, 0, H + .5, fz + .03, .34, .46, 0, mat('woodDark')); flight(g, 0, fz + .05, 1.5, 3, .1, .16);
  const sh = pr(new THREE.Mesh(shieldGeo(), shieldMat('blue'))); sh.scale.set(1.5, 1.5, 1.2); sh.position.set(0, H + 1.5, fz + .08); g.add(sh);
  for (const s of [-1, 1]) { cy(g, .2, .09, .2, 'iron', s * 1.15, .55, 2.15, 10); cy(g, .05, .1, .55, 'iron', s * 1.15, 0, 2.15, 8); flame(g, s * 1.15, .7, 2.15, 1.7); banner(g, 'blue', s * .82, H + .15, fz + .16, .36, .85); } smoke(g, 0, 3.8, z - .6);
},
/* 4 — Manoir : rez-de-chaussée de pierre, étage à colombages, toits de tuiles rouges */
(g) => {
  pad(g, 5, 'cobble'); const rd = tileM(0xd0603c), z = -.75; bx(g, 4.2, 1.15, 2.4, 'stone', 0, 0, z); bx(g, 4.4, 1.05, 2.6, 'plaster', 0, 1.15, z);
  timber(g, 0, 1.15, z + 1.32, 4.4, 1.05, 0, 6); timber(g, 0, 1.15, z - 1.32, 4.4, 1.05, Math.PI, 6); for (const s of [-1, 1]) timber(g, s * 2.22, 1.15, z, 2.6, 1.05, s * Math.PI / 2, 4);
  gable(g, 2.6, 4.4, 1.35, rd, 0, 2.2, z, 'x', .2, mat('plaster'));
  // avant-corps
  const wz = 1.0; bx(g, 1.75, 1.15, 1.5, 'stone', -1.05, 0, wz); bx(g, 1.9, 1.05, 1.65, 'plaster', -1.05, 1.15, wz); timber(g, -1.05, 1.15, wz + .84, 1.9, 1.05, 0, 3); for (const s of [-1, 1]) timber(g, -1.05 + s * .96, 1.15, wz, 1.65, 1.05, s * Math.PI / 2, 2); gable(g, 1.9, 2.4, 1.25, rd, -1.05, 2.2, wz - .38, 'z', .2, mat('plaster'));
  beam(g, [-1.95, 2.25, wz + .84], [-1.05, 3.4, wz + .84], .08, 'woodDark'); beam(g, [-.15, 2.25, wz + .84], [-1.05, 3.4, wz + .84], .08, 'woodDark'); litWin(g, -1.05, 2.4, wz + .84, .34, .5, 0, mat('woodDark'));
  for (const x of [-1.5, -.6]) litWin(g, x, 1.38, wz + .87, .34, .58, 0, mat('woodDark')); litWin(g, -1.05, .4, wz + .77, .5, .62); for (const x of [.45, 1.15, 1.8]) litWin(g, x, 1.38, z + 1.35, .34, .58, 0, mat('woodDark'));
  gateDoor(g, .72, .05, z + 1.22, .72, 1.0); bx(g, 1.4, .1, .8, 'stone', .72, 0, z + 1.6); for (const s of [-1, 1]) cy(g, .06, .07, 1.2, 'wood', .72 + s * .55, .05, z + 1.95, 8); const pr_ = bx(g, 1.4, .08, .9, rd, .72, 1.22, z + 1.62); pr_.rotation.x = .3;
  for (const [x, zz] of [[1.5, z - .5], [-1.9, z - .3]]) { bx(g, .42, 1.3, .42, 'brick', x, 2.55, zz); bx(g, .54, .12, .54, 'stone', x, 3.85, zz); smoke(g, x, 4.05, zz); }
  for (const s of [-1, 1]) for (const zz of [-.4, .5]) litWin(g, s * 2.24, 1.38, z + zz, .34, .58, s * Math.PI / 2, mat('woodDark'));
  for (const [x, zz, r] of [[1.1, 1.75, .24], [1.6, 1.75, .28], [2.1, 1.7, .24], [2.1, 1.1, .22]]) shrub(g, x, zz, r); cy(g, .3, .34, .3, 'stone', 1.6, 0, 1.15, 12); cy(g, .24, .24, .03, 'water', 1.6, .28, 1.15, 12); lamp(g, .1, 2.2, .85); flagOn(g, -1.05, 3.5, wz + .8, 'blue', .8);
},
/* 5 — Beffroi : maison commune de brique, toits de cuivre vert, tour à horloge */
(g) => {
  pad(g, 5, 'cobble'); const cu = tileM(0x5fb39a), W = ash(0xf4ead4), z = -.5; bx(g, 4.5, .22, 3.6, W, 0, 0, z); bx(g, 4.1, 2.1, 3.0, mat('brick', 0xffd9c4), 0, .2, z);
  for (const y of [1.18, 2.24]) bx(g, 4.24, .12, 3.14, W, 0, y, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .28, 2.1, .28, W, sx * 2.0, .2, z + sz * 1.45);
  const f = z + 1.53; for (const x of [-1.6, -1.0, 1.0, 1.6]) { litWin(g, x, .38, f, .4, .72, 0, W); litWin(g, x, 1.42, f, .34, .62, 0, W); } for (const s of [-1, 1]) for (const zz of [-.95, 0, .95]) { litWin(g, s * 2.07, .38, z + zz, .4, .72, s * Math.PI / 2, W); litWin(g, s * 2.07, 1.42, z + zz, .34, .62, s * Math.PI / 2, W); }
  const h = cn(g, 1, 1.25, cu, 0, 2.36, z, 4); h.geometry = h.geometry.clone(); h.rotation.y = 0; h.geometry.rotateY(Math.PI / 4); h.scale.set(4.5 * .7071, 1, 3.4 * .7071);
  for (const x of [-1.25, 1.25]) { bx(g, .5, .55, .5, W, x, 2.5, z + 1.1); gable(g, .56, .7, .4, cu, x, 3.05, z + 1.05, 'z', .06, W); litWin(g, x, 2.6, z + 1.36, .22, .36, 0, W); }
  // tour à horloge
  const tz = 1.0; bx(g, 1.5, 3.5, 1.5, mat('brick', 0xffd9c4), 0, .1, tz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, .24, 3.5, .24, W, sx * .7, .1, tz + sz * .7); for (const y of [1.55, 2.45, 3.55]) bx(g, 1.68, .13, 1.68, W, 0, y, tz);
  bx(g, 1.3, .85, 1.3, W, 0, 3.66, tz); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); clock(g, s * .78, 3.02, tz + c * .78, .4, a); const o = group(g, s * .66, 3.76, tz + c * .66, a); bx(o, .55, .62, .04, 'black', 0, 0, 0); }
  bx(g, 1.7, .14, 1.7, W, 0, 4.5, tz); pyramid(g, 1.75, .55, cu, 0, 4.62, tz); cy(g, .3, .34, .4, W, 0, 5.05, tz, 8); cn(g, .46, 1.25, cu, 0, 5.42, tz, 8); finial(g, 0, 6.65, tz, 1.2); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cn(g, .15, .5, cu, sx * .72, 4.62, tz + sz * .72, 8); sp(g, .05, 'dome', sx * .72, 5.15, tz + sz * .72); }
  const bell = group(g, 0, 4.35, tz); cn(bell, .28, .4, 'dome', 0, -.4, 0, 12); addAnim(g, t => { bell.rotation.x = Math.sin(t * 2.4) * .25; });
  gateDoor(g, 0, .1, tz + .78, .8, 1.25, W, 'dome'); flight(g, 0, tz + .8, 1.5, 3, .07, .16); for (const s of [-1, 1]) { lamp(g, s * 1.35, 1.95, .95); banner(g, 'blue', s * .98, 2.15, tz + .3, .36, 1.0); shrub(g, s * 1.9, 1.65, .27); }
},
/* 6 — Donjon : tour massive sur sa butte rocheuse, hourds de bois */
(g) => {
  pad(g, 5, 'dirt'); const R = rng(61), D = ash(0xc3c6cc), D2 = ash(0xa9adb5); const Bk = new Blocks();
  for (const [r, h] of [[2.25, .4], [1.98, .8]]) for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283; if (Math.cos(a) > .86) continue; const m = Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), q = r / Math.pow(m, .55); Bk.add(Math.sin(a) * q * .92, 0, Math.cos(a) * q * .92, a, .62, h * (.8 + R() * .3), .5, [0x7d8796, 0x8c96a4, 0x707a89][R() * 3 | 0]); }
  Bk.build(g, flatMat('mound')); bx(g, 3.7, .85, 3.7, mat('rock', 0xc8ccd4), 0, 0, -.1);
  const z = -.15; bx(g, 2.9, .5, 2.9, D2, 0, .8, z); bx(g, 2.6, 2.6, 2.6, D, 0, .8, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bx(g, .5, 2.75, .5, D2, sx * 1.22, .8, z + sz * 1.22); }
  for (const s of [-1, 1]) { bx(g, .4, 2.0, .24, D2, s * .45, .8, z - 1.36); bx(g, .24, 2.0, .4, D2, s * 1.36, .8, z); }
  // hourds
  bx(g, 3.3, .1, 3.3, 'woodDark', 0, 3.35, z); bx(g, 3.25, .6, 3.25, 'wood', 0, 3.42, z); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const q = -1.35 + k * .54; beam(g, [q, 2.95, z + s * 1.3], [q, 3.38, z + s * 1.58], .08, 'woodDark'); beam(g, [s * 1.3, 2.95, z + q], [s * 1.58, 3.38, z + q], .08, 'woodDark'); bx(g, .22, .16, .03, 'black', q, 3.68, z + s * 1.635); bx(g, .03, .16, .22, 'black', s * 1.635, 3.68, z + q); }
  pyramid(g, 3.65, 1.0, tileM(0x5d6878), 0, 4.02, z); bx(g, .9, .5, .9, D, 0, 4.55, z); merlonsBox(g, 1.02, 1.02, 5.02, D, .36, .24, .24, .16); flagOn(g, 0, 5.05, z, 'blue', 1.15);
  gateDoor(g, 0, .82, z + 1.34, .78, 1.15, D2); for (const x of [-.75, .75]) slit(g, x, 1.45, z + 1.31, 0); for (const x of [-.6, .6]) litWin(g, x, 2.3, z + 1.31, .3, .5, 0, D2); for (const s of [-1, 1]) for (const zz of [-.6, .6]) litWin(g, s * 1.31, 2.3, z + zz, .3, .5, s * Math.PI / 2, D2);
  flight(g, 0, z + 1.42, 1.15, 7, .118, .155, D2); for (const s of [-1, 1]) { beam(g, [s * .6, 1.25, z + 1.5], [s * .6, .42, z + 2.5], .06, 'woodDark'); banner(g, 'blue', s * .98, 3.0, z + 1.6, .4, 1.2); torchPost(g, s * .95, 2.25, .75); }
},
/* 7 — Château fort : quatre tours rondes, courtines, logis au centre */
(g) => {
  pad(g, 5, 'cobble'); const S = ash(0xf2ecdf), bl = 0x3f7fd0, c = 1.78; bx(g, 4.0, .1, 4.0, 'cobble', 0, .02, 0);
  for (const [a, b, d, e] of [[-c, -c, c, -c], [-c, -c, -c, c], [c, -c, c, c]]) cWall(g, a, b, d, e, 1.35, .42, S); for (const s of [-1, 1]) cWall(g, s * c, c, s * .75, c, 1.35, .42, S);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rTowerM(g, sx * c, sz * c, .5, 2.15, { st: S, roof: bl, rh: 1.25, win: 2 });
  // logis
  bx(g, 1.9, 2.5, 1.7, S, 0, 0, -.45); bx(g, 2.04, .12, 1.84, ash(0xc9bfa8), 0, 1.45, -.45); merlonsBox(g, 2.05, 1.85, 2.5, S, .4, .26, .26, .16); gable(g, 1.5, 1.7, 1.15, tileM(bl), 0, 2.5, -.45, 'x', .05, S); rTowerM(g, .95, -1.25, .36, 3.5, { st: S, roof: bl, rh: 1.1 });
  for (const x of [-.5, .5]) litWin(g, x, 1.65, .41, .34, .6, 0); for (const s of [-1, 1]) litWin(g, s * .96, 1.65, -.45, .34, .6, s * Math.PI / 2);
  // châtelet
  for (const s of [-1, 1]) rTowerM(g, s * .72, c + .1, .34, 1.8, { st: S, merlon: true, win: 0 }); bx(g, 1.2, 1.75, .55, S, 0, 0, c); merlonsBox(g, 1.2, .62, 1.75, S, .32, .2, .22, .12); gateDoor(g, 0, .02, c + .3, .7, 1.1, ash(0xc9bfa8)); banner(g, 'blue', 0, 1.72, c + .34, .34, .5);
  flagOn(g, -.6, 3.45, -.45, 'blue', 1); for (const s of [-1, 1]) { lamp(g, s * 1.2, 2.32, .7); banner(g, 'blue', s * 1.78, 1.9, c + .56, .32, .8); }
},
/* 8 — Château des douves : grosse tour ronde sur une île, pont et cinq tourelles */
(g) => {
  const S = ash(0xe4e9f2), S2 = ash(0xbac5d8), nb = 0x2b4fa6; pad(g, 5, 'cobble'); for (const s of [-1, 1]) { bx(g, 4.9, .26, .22, S2, 0, 0, s * 2.34); bx(g, .22, .26, 4.5, S2, s * 2.34, 0, 0); }
  const wa = bx(g, 4.5, .06, 4.5, 'water', 0, .1, 0); wa.castShadow = false; cy(g, 1.95, 2.1, .55, mat('rock', 0xc8d0dc), 0, 0, -.1, 20); cy(g, 1.88, 1.92, 1.15, S, 0, .4, -.1, 20); merlonsRing(group(g, 0, 0, -.1), 1.8, 1.55, 22, S, .3, .24, .15); cy(g, 1.75, 1.75, .04, 'cobble', 0, 1.52, -.1, 20);
  for (let k = 0; k < 5; k++) { const a = Math.PI + (k - 2) * 1.12; rTowerM(g, Math.sin(a) * 1.86, -.1 + Math.cos(a) * 1.86, .36, 2.2 + (k % 2) * .35, { st: S, roof: nb, rh: 1.15, rim: 'dome', win: 1 }); }
  const kp = group(g, 0, 0, -.2); rTower(kp, 0, 0, 1.0, 3.7, { st: S, roof: nb, rh: 1.95, rim: 'dome', win: 0, seg: 20, noTalus: true, fs: 1.6 });
  for (const a of [0, 1.57, -1.57]) for (const y of [1.75, 2.75]) litWin(kp, Math.sin(a) * 1.02, y, Math.cos(a) * 1.02, .34, .62, a, S2); for (const a of [.75, -.75]) { const q = group(kp, Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1); cy(q, .28, .05, .4, S2, 0, 2.55, 0, 12); cy(q, .28, .28, .75, S, 0, 2.95, 0, 12); cn(q, .4, .75, tileM(nb), 0, 3.7, 0, 12); finial(q, 0, 4.45, 0, .7); litWin(q, Math.sin(a) * .28, 3.1, Math.cos(a) * .28, .16, .34, a, S2); }
  // pont et porte
  for (const s of [-1, 1]) rTowerM(g, s * .62, 1.62, .3, 1.75, { st: S, roof: nb, rh: .8, rim: 'dome', win: 1 }); bx(g, 1.0, 1.7, .4, S, 0, 0, 1.62); gateDoor(g, 0, .42, 1.84, .62, .98, S2, 'dome'); bx(g, .85, .1, .85, 'wood', 0, .34, 2.1); for (const s of [-1, 1]) { beam(g, [s * .4, .42, 2.48], [s * .36, 1.35, 1.86], .035, 'iron'); lamp(g, s * .75, 2.36, .6); }
  for (const [x, zz] of [[-1.9, 1.9], [1.95, 1.75], [1.7, 2.0]]) { const p = cy(g, .15, .15, .02, 'leafLight', x, .16, zz, 10); p.castShadow = false; } banner(g, 'blue', 0, 3.4, .95, .42, .55);
},
/* 9 — Palais gothique : nef élancée, deux flèches, rosace, arcs-boutants */
(g) => {
  pad(g, 5, 'cobble'); const S = ash(0xefe4cf), S2 = ash(0xd0bf9f), vi = tileM(0x6b63a8), z = -.45; bx(g, 4.4, .2, 4.4, S2, 0, 0, -.1); bx(g, 1.9, 2.5, 3.3, S, 0, .2, z); gable(g, 1.95, 3.3, 1.7, vi, 0, 2.7, z, 'z', .1, S);
  for (const s of [-1, 1]) { bx(g, .85, 1.25, 3.1, S, s * 1.3, .2, z); const r = bx(g, 1.05, .08, 3.2, vi, s * 1.3, 1.6, z); r.rotation.z = -s * .5;
    for (let k = 0; k < 4; k++) { const zz = z - 1.35 + k * .85; bx(g, .28, 2.0, .24, S2, s * 1.95, .15, zz); cn(g, .16, .5, S2, s * 1.95, 2.15, zz, 4); beam(g, [s * 1.9, 1.95, zz], [s * .98, 2.55, zz], .11, S2); if (k < 3) { litWin(g, s * .97, 1.75, zz + .42, .3, .82, s * Math.PI / 2, S2); litWin(g, s * 1.74, .5, zz + .42, .3, .7, s * Math.PI / 2, S2); } } }
  // façade et deux tours
  const f = 1.3; bx(g, 1.4, 3.1, .5, S, 0, .2, f); gable(g, 1.4, .5, .8, vi, 0, 3.3, f, 'z', .02, S); for (const s of [-1, 1]) { const x = s * 1.12; bx(g, .95, 3.3, .95, S, x, .2, f); for (const a of [-1, 1]) for (const b of [-1, 1]) { bx(g, .16, 3.5, .16, S2, x + a * .46, .2, f + b * .46); cn(g, .12, .5, S2, x + a * .46, 3.7, f + b * .46, 4); } for (const y of [1.25, 2.35, 3.45]) bx(g, 1.06, .1, 1.06, S2, x, y, f); cn(g, .62, 1.95, vi, x, 3.52, f, 8); finial(g, x, 5.45, f, 1.2); litWin(g, x, 2.5, f + .49, .34, .8, 0, S2); litWin(g, x, 1.45, f + .49, .3, .68, 0, S2); litWin(g, x + s * .49, 2.5, f, .34, .8, s * Math.PI / 2, S2); }
  const ro = group(g, 0, 2.35, f + .27); const q = cy(ro, .5, .5, .08, S2, 0, 0, 0, 24); q.rotation.x = Math.PI / 2; q.position.y = 0; const q2 = cy(ro, .41, .41, .1, 'gem', 0, 0, 0, 24); q2.rotation.x = Math.PI / 2; q2.position.y = 0; for (let k = 0; k < 6; k++) { const b = bx(ro, .035, .82, .12, 'dome', 0, -.41, 0); b.position.y = 0; b.rotation.z = k * Math.PI / 6; } const q3 = cy(ro, .12, .12, .14, 'lit', 0, 0, 0, 12); q3.rotation.x = Math.PI / 2; q3.position.y = 0;
  gateDoor(g, 0, .2, f + .28, .74, 1.25, S2, 'dome'); flight(g, 0, f + .5, 1.9, 3, .07, .15); cy(g, .3, .34, .45, S, 0, 4.2, z - .3, 8); cn(g, .36, 1.7, vi, 0, 4.6, z - .3, 8); finial(g, 0, 6.28, z - .3, 1.3); for (const s of [-1, 1]) { banner(g, 'royal', s * 1.12, 1.3, f + .56, .34, .8); lamp(g, s * 1.9, 2.2, .8); }
},
/* 10 — Citadelle : trois étages octogonaux, grand escalier, toits écarlates */
(g) => {
  pad(g, 5, 'cobble'); const S = ash(0xe9dcc6), S2 = ash(0xb7a68a), rd = 0xc23a30, o8 = g2 => { g2.rotation.y = Math.PI / 8; return g2; }; const A = o8(group(g, 0, 0, 0));
  const tier = (r, h, y, m) => { cy(A, r, r * 1.09, h, S, 0, y, 0, 8); cy(A, r * 1.05, r * 1.0, .14, S2, 0, y + h - .08, 0, 8); merlonsRing(A, r * .985, y + h + .05, m, S, .3, .26, .16); cy(A, r * .93, r * .93, .03, 'cobble', 0, y + h + .03, 0, 8); };
  tier(2.25, 1.05, 0, 26); tier(1.62, 1.15, 1.05, 18); cy(A, 1.0, 1.06, 1.75, S, 0, 2.2, 0, 8); cy(A, 1.2, 1.0, .25, S2, 0, 3.85, 0, 8); cy(A, 1.2, 1.2, .18, S, 0, 4.1, 0, 8); cn(A, 1.38, 1.55, tileM(rd), 0, 4.28, 0, 8); cy(A, 1.4, 1.4, .06, 'dome', 0, 4.25, 0, 8); finial(g, 0, 5.8, 0, 1.6);
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; rTowerM(g, Math.sin(a) * 2.08, Math.cos(a) * 2.08, .4, 1.85, { st: S, roof: rd, rh: 1.05, rim: 'dome', band: S2, win: 1 }); rTowerM(g, Math.sin(a) * 1.42, Math.cos(a) * 1.42, .28, 1.75, { y: 1.05, st: S, roof: rd, rh: .8, rim: 'dome', band: S2, win: 0 }); }
  for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) { const q = group(g, 0, 0, 0, a); litWin(q, 0, 2.75, .98, .36, .72, 0, S2); if (a) { litWin(q, 0, 1.4, 1.58, .34, .5, 0, S2); banner(q, 'crimson', 0, 1.02, 2.3, .5, .8); } }
  // escalier monumental
  for (let i = 0; i < 9; i++) bx(g, 1.15, 1.08 - i * .12, .12, S2, 0, 0, 1.5 + i * .11); for (const s of [-1, 1]) { bx(g, .2, 1.3, .5, S, s * .68, 0, 1.75); bx(g, .2, .75, .5, S, s * .68, 0, 2.2); cy(g, .13, .07, .14, 'dome', s * .68, 1.3, 1.75, 8); flame(g, s * .68, 1.42, 1.75, 1.2); banner(g, 'crimson', s * .85, 2.15, 1.58, .34, .8); } gateDoor(g, 0, 1.08, 1.52, .7, .98, S2, 'dome');
  flagOn(g, 1.42, 3.8, -1.42, 'crimson', .8); flagOn(g, -1.42, 3.8, -1.42, 'crimson', .8);
},
/* 11 — Palais royal : marbre blanc, colonnade, coupoles dorées */
(g) => {
  pad(g, 5, 'cobble'); const M = ash(0xffffff), M2 = ash(0xe8dcc4), z = -.45; for (let k = 0; k < 3; k++) bx(g, 4.8 - k * .24, .12, 4.6 - k * .24, M2, 0, k * .12, -.05); const y = .36;
  bx(g, 4.0, 1.75, 2.9, M, 0, y, z); for (const yy of [y, y + .92, y + 1.68]) bx(g, 4.14, .1, 3.04, yy > 2 ? 'dome' : M2, 0, yy, z); for (let k = 0; k < 13; k++) for (const s of [-1, 1]) { cy(g, .04, .055, .22, M2, -1.92 + k * .32, y + 1.78, z + s * 1.42, 6); if (k < 10) cy(g, .04, .055, .22, M2, s * 1.95, y + 1.78, z - 1.42 + k * .315, 6); } for (const s of [-1, 1]) { bx(g, 4.05, .06, .12, M, 0, y + 1.99, z + s * 1.42); bx(g, .12, .06, 2.95, M, s * 1.95, y + 1.99, z); }
  // coupole centrale
  bx(g, 2.0, .3, 2.0, M2, 0, y + 1.75, z); cy(g, .92, .98, .85, M, 0, y + 2.0, z, 20); cy(g, 1.05, 1.0, .1, 'dome', 0, y + 2.82, z, 20); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; litWin(g, Math.sin(a) * .95, y + 2.12, z + Math.cos(a) * .95, .24, .58, a, M2); }
  const D = (x, yy, zz, r) => { const o = sp(g, r, 'dome', x, yy, zz, 1, 1.08, 1); for (let k = 0; k < 8; k++) { const t = pr(new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, r * .025, 5, 20, Math.PI), mat('bronze'))); t.position.set(x, yy, zz); t.scale.y = 1.08; t.rotation.y = k * Math.PI / 8; g.add(t); } cy(g, r * .2, r * .24, r * .32, M, x, yy + r * 1.02, zz, 8); cn(g, r * .26, r * .5, 'dome', x, yy + r * 1.32, zz, 8); sp(g, r * .1, 'gem', x, yy + r * 1.9, zz); }; D(0, y + 2.9, z, .98);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * 1.95, zz = z + sz * 1.4; cy(g, .4, .44, 2.5, M, x, .24, zz, 14); for (const yy of [1.3, 2.6]) cy(g, .47, .45, .1, 'dome', x, yy, zz, 14); D(x, 2.72, zz, .42); litWin(g, x + sx * .41, 1.6, zz, .22, .55, sx * Math.PI / 2, M2); litWin(g, x, 1.6, zz + sz * .41, .22, .55, sz > 0 ? 0 : Math.PI, M2); }
  // portique à fronton
  const pz = 1.45; for (let k = 0; k < 6; k++) { const x = -1.2 + k * .48; cy(g, .1, .12, 1.45, M, x, y, pz, 12); bx(g, .28, .09, .28, M2, x, y + 1.42, pz); bx(g, .28, .08, .28, M2, x, y, pz); } bx(g, 2.9, .2, .95, M, 0, y + 1.5, pz - .18); bx(g, 3.0, .07, 1.0, 'dome', 0, y + 1.68, pz - .18); gable(g, 2.9, .9, .62, M2, 0, y + 1.74, pz - .18, 'z', .06, M); const md = cy(g, .19, .19, .06, 'dome', 0, 0, 0, 18); md.rotation.x = Math.PI / 2; md.position.set(0, y + 1.98, pz + .3);
  gateDoor(g, 0, y, 1.02, .76, 1.22, M2, 'dome'); for (const x of [-.78, .78, -1.5, 1.5]) litWin(g, x, y + .25, 1.01, .32, .8, 0, M2); for (const s of [-1, 1]) for (const zz of [-.7, 0, .7]) { litWin(g, s * 2.02, y + .15, z + zz, .3, .62, s * Math.PI / 2, M2); litWin(g, s * 2.02, y + 1.05, z + zz, .26, .5, s * Math.PI / 2, M2); }
  flight(g, 0, 1.95, 2.4, 3, .12, .16, M); for (const s of [-1, 1]) { cy(g, .34, .38, .28, M2, s * 1.85, .1, 1.95, 14); cy(g, .28, .28, .03, 'water', s * 1.85, .37, 1.95, 14); cy(g, .05, .07, .45, M, s * 1.85, .35, 1.95, 8); const j = sp(g, .11, 'water', s * 1.85, .9, 1.95); addAnim(g, t => { j.scale.setScalar(.85 + Math.sin(t * 5 + s) * .18); }); }
},
/* 12 — Couronne du royaume : forteresse blanche, neuf flèches bleu et or, couronne flottante */
(g) => {
  pad(g, 5, 'cobble'); const M = ash(0xffffff), M2 = ash(0xdfe4ee), bl = 0x2559c9, O = { st: M, band: 'dome', roof: bl, rim: 'dome' };
  bx(g, 4.7, .2, 4.7, M2, 0, 0, 0); bx(g, 3.9, 1.3, 3.9, M, 0, .15, -.1); bx(g, 4.04, .1, 4.04, 'dome', 0, 1.4, -.1); merlonsBox(g, 4.0, 4.0, 1.5, M, .42, .26, .26, .16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rTowerM(g, sx * 1.95, sz * 1.95 - .02, .42, 2.3, { ...O, rh: 1.45, win: 2, fs: 1.1 });
  bx(g, 2.7, 1.35, 2.7, M, 0, 1.45, -.25); bx(g, 2.82, .1, 2.82, 'dome', 0, 2.72, -.25); merlonsBox(g, 2.8, 2.8, 2.82, M, .4, .24, .24, .14); for (const sx of [-1, 1]) for (const sz of [-1, 1]) rTowerM(g, sx * 1.3, sz * 1.3 - .25, .34, 2.15, { ...O, y: 1.45, rh: 1.35, win: 1 });
  rTowerM(g, 0, -.25, .82, 2.55, { ...O, y: 2.75, rh: 2.0, win: 0, seg: 20, noTalus: true, fs: .01 }); for (const a of [0, 1.57, 3.14, -1.57]) { litWin(g, Math.sin(a) * .84, 4.05, -.25 + Math.cos(a) * .84, .34, .85, a, 'dome'); litWin(g, Math.sin(a) * .84, 2.95, -.25 + Math.cos(a) * .84, .28, .6, a, 'dome'); }
  for (const s of [-1, 1]) { for (const zz of [-.95, 0, .95]) litWin(g, s * 1.96, .5, zz - .1, .32, .65, s * Math.PI / 2, 'dome'); for (const zz of [-.5, .5]) litWin(g, s * 1.36, 1.75, zz - .25, .3, .65, s * Math.PI / 2, 'dome'); banner(g, 'royal', s * .62, 2.6, 1.2, .42, 1.0); banner(g, 'royal', s * 1.15, 1.32, 1.98, .4, .95); }
  const rz = cy(g, .34, .34, .08, 'dome', 0, 0, 0, 20); rz.rotation.x = Math.PI / 2; rz.position.set(0, 2.2, 1.12); const rg = cy(g, .26, .26, .1, 'gem', 0, 0, 0, 20); rg.rotation.x = Math.PI / 2; rg.position.set(0, 2.2, 1.13);
  bx(g, 1.4, 1.75, .55, M, 0, .15, 1.75); gable(g, 1.4, .55, .62, tileM(bl), 0, 1.9, 1.75, 'z', .06, M); gateDoor(g, 0, .2, 2.05, .8, 1.3, 'dome', 'dome'); flight(g, 0, 2.05, 1.6, 3, .07, .13, M); for (const s of [-1, 1]) lamp(g, s * 1.1, 2.35, .8);
  // couronne d'or qui tourne au-dessus de la flèche
  const cr = group(g, 0, 7.55, -.25); const ri = pr(new THREE.Mesh(new THREE.TorusGeometry(.42, .07, 8, 28), mat('dome'))); ri.rotation.x = Math.PI / 2; cr.add(ri); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; cn(cr, .08, k % 2 ? .26 : .42, 'dome', Math.sin(a) * .42, .02, Math.cos(a) * .42, 4); sp(cr, .055, k % 2 ? 'dome' : 'gem', Math.sin(a) * .42, k % 2 ? .3 : .48, Math.cos(a) * .42); } const gm = pr(new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), mat('gem'))); gm.scale.y = 1.4; cr.add(gm);
  addAnim(g, t => { cr.rotation.y = t * .6; cr.position.y = 7.6 + Math.sin(t * 1.4) * .07; });
}];
BUILD.townhall = (g, L) => HDV[Math.min(12, Math.max(1, L))](g);
