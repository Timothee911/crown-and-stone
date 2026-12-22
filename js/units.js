'use strict';
/* ============================================================
   TROUPES : chevalier, cavalier, archer, baliste
   Squelettes articulés (hanches, genoux, épaules, coudes),
   bras posés par cinématique inverse, cycles de marche et gestes.
   ============================================================ */
const STATUE_MAT = new THREE.MeshStandardMaterial({ color: lin(0xa9a79f), roughness: .85, metalness: 0 });
const U_SCALE = .4;
const _lerp = (a, b, t) => a + (b - a) * t;
const _cl = (v, a, b) => Math.min(b, Math.max(a, v));
const _ss = (a, b, x) => { const t = _cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _Y = new THREE.Vector3(0, 1, 0);
const stretch = (m, x, y, z) => { m.scale.set(x, y, z); return m; };

/* matériaux propres aux troupes */
Object.assign(FLAT, {
  bow: { color: 0x84531f, roughness: .55 }, rope: { color: 0xb59a64, roughness: 1 },
  tunicGreen: { color: 0x3f6a38, roughness: .95 }, hoodGreen: { color: 0x2f5230, roughness: .95 },
  hose: { color: 0x5a4a3a, roughness: 1 }, hoseDark: { color: 0x3a3a40, roughness: 1 },
  peasant: { color: 0xb59a6a, roughness: 1 }, straw: { color: 0xd4b45c, roughness: 1 }, brown: { color: 0x6d4a2a, roughness: .9 },
  gambesonBlue: { color: 0x2a4f8e, roughness: .95 }
});

/* ---------- cinématique inverse à deux segments ---------- */
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Vector3(), _a = new THREE.Vector3(), _z = new THREE.Vector3(), _hp = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
function ikArm(A, T, hint) {
  const L1 = .3, L2 = .28;
  _d.copy(T).sub(A.sh.position); let d = _d.length(); const dir = _d.normalize();
  d = _cl(d, .1, L1 + L2 - .004);
  const alpha = Math.acos(_cl((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  _hp.copy(hint); _hp.addScaledVector(dir, -_hp.dot(dir));
  if (_hp.lengthSq() < 1e-6) _hp.set(0, -1, 0);
  _hp.normalize();
  _u.copy(dir).multiplyScalar(Math.cos(alpha)).addScaledVector(_hp, Math.sin(alpha)).normalize();
  _e.copy(A.sh.position).addScaledVector(_u, L1);
  _f.copy(T).sub(_e).normalize();
  _a.crossVectors(_u, _f); if (_a.lengthSq() < 1e-8) _a.set(1, 0, 0); _a.normalize();
  const bend = Math.acos(_cl(_u.dot(_f), -1, 1));
  _n.copy(_u).negate(); _z.crossVectors(_a, _n);
  _m4.makeBasis(_a, _n, _z); A.sh.quaternion.setFromRotationMatrix(_m4);
  A.el.rotation.set(bend, 0, 0);
}
function dirQuat(obj, dir, localAxis) { obj.quaternion.setFromUnitVectors(localAxis || _Y, dir.clone().normalize()); }

/* ---------- squelette humain ---------- */
function buildHuman(st) {
  const root = new THREE.Group(); const J = { leg: {}, arm: {}, st };
  const hips = J.hips = group(root, 0, .95, 0);
  stretch(sp(hips, .14, st.hose, 0, -.03, 0), 1.2, .8, .85);
  for (const s of [-1, 1]) {
    const hip = group(hips, s * .095, -.04, 0); const L = { hip };
    sp(hip, .08, st.hose, 0, 0, 0);
    cy(hip, .082, .062, .42, st.hose, 0, -.42, 0, 10);
    if (st.plate) cy(hip, .094, .076, .32, 'steel', 0, -.37, 0, 10);
    const knee = L.knee = group(hip, 0, -.43, 0);
    sp(knee, .063, st.plate ? 'steel' : st.hose, 0, 0, 0);
    cy(knee, .062, .046, .41, st.hose, 0, -.41, 0, 10);
    if (st.plate) cy(knee, .072, .054, .33, 'steel', 0, -.38, 0, 10);
    const foot = L.foot = group(knee, 0, -.42, 0);
    sp(foot, .05, st.boot, 0, 0, 0);
    cy(foot, .064, .058, .17, st.boot, 0, 0, 0, 10);
    bx(foot, .1, .06, .21, st.boot, 0, -.06, .04);
    stretch(sp(foot, .052, st.boot, 0, -.035, .15), 1, .75, 1);
    if (st.plate) { stretch(sp(foot, .056, 'steel', 0, -.03, .15), 1, .6, 1.15); cy(foot, .07, .066, .05, 'gold', 0, .1, 0, 10); }
    J.leg[s] = L;
  }
  const spine = J.spine = group(hips, 0, .02, 0);
  stretch(cy(spine, .185, .14, .52, st.tunic, 0, 0, 0, 12), 1.15, 1, .74);
  stretch(cy(spine, .153, .153, .07, 'leather', 0, .02, 0, 12), 1.15, 1, .76);
  bx(spine, .07, .055, .02, 'gold', 0, .02, .116);
  if (st.plate) {
    stretch(sp(spine, .2, 'steel', 0, .36, 0), 1.0, 1.05, .76);
    stretch(cy(spine, .163, .152, .13, 'steel', 0, .1, 0, 12), 1.15, 1, .78);
    stretch(sp(spine, .06, 'gold', 0, .4, .13), 1, 1, .5);
  } else if (st.jerkin) {
    stretch(cy(spine, .2, .168, .38, st.jerkin, 0, .11, 0, 12), 1.15, 1, .8);
    stretch(sp(spine, .045, 'bronze', 0, .38, .14), 1, 1, .6);
  }
  const neck = J.neck = group(spine, 0, .54, 0);
  cy(neck, .056, .062, .09, st.plate ? 'steel' : 'skin', 0, -.02, 0, 10);
  if (st.collar) stretch(cy(neck, .1, .14, .09, st.collar, 0, -.03, 0, 12), 1, 1, 1);
  J.head = group(neck, 0, .06, 0); J.head.scale.setScalar(1.24); // tête un peu grosse, comme une figurine
  for (const s of [-1, 1]) {
    const sh = group(spine, s * .235, .45, 0); const A = { sh };
    sp(sh, .07, st.plate ? 'steel' : (st.sleeve || st.tunic), 0, 0, 0);
    if (st.plate) { stretch(sp(sh, .108, 'steel', s * .02, .035, 0), 1.05, .78, 1.05); stretch(sp(sh, .09, 'gold', s * .02, -.0, 0), 1.1, .12, 1.1); }
    cy(sh, .058, .05, .3, st.sleeve || st.tunic, 0, -.3, 0, 10);
    if (st.plate) cy(sh, .066, .056, .21, 'steel', 0, -.26, 0, 10);
    const el = A.el = group(sh, 0, -.3, 0);
    sp(el, .05, st.plate ? 'steel' : (st.sleeve || st.tunic), 0, 0, 0);
    cy(el, .05, .04, .26, st.sleeve || st.tunic, 0, -.26, 0, 10);
    if (st.plate) cy(el, .058, .047, .2, 'steel', 0, -.24, 0, 10);
    const hand = A.hand = group(el, 0, -.28, 0);
    sp(hand, .046, st.plate ? 'steel' : 'skin', 0, 0, 0);
    sh.rotation.z = s * .08;
    J.arm[s] = A;
  }
  return { root, J };
}

/* ---------- animation de marche commune ---------- */
function locomote(J, phase, k, t, ph) {
  for (const [s, off] of [[-1, 0], [1, Math.PI]]) {
    const L = J.leg[s]; const a = Math.sin(phase + off), c = Math.cos(phase + off);
    L.hip.rotation.x = -a * .58 * k + (1 - k) * (s * .02);
    L.knee.rotation.x = (Math.max(0, c) * .95 + .05) * k + .03 * (1 - k);
    L.foot.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) * .85;
    L.hip.rotation.z = s * .02;
  }
  J.hips.position.y = .95 + (Math.abs(Math.cos(phase)) * .035 - .02) * k - Math.sin(t * 1.7 + ph) * .004 * (1 - k);
  J.hips.rotation.y = -Math.sin(phase) * .11 * k;
  J.hips.rotation.z = Math.sin(t * .55 + ph) * .018 * (1 - k) + Math.sin(phase) * .03 * k;
  J.spine.rotation.y = Math.sin(phase) * .16 * k;
  J.spine.rotation.x = .04 * k + Math.sin(t * 1.7 + ph) * .006;
  J.spine.scale.y = 1 + Math.sin(t * 1.8 + ph) * .01 * (1 - k);
  J.neck.rotation.y = -J.spine.rotation.y * .6 - J.hips.rotation.y * .4;
  J.head.rotation.y = Math.sin(t * .45 + ph) * .3 * (1 - k);
  J.head.rotation.x = Math.sin(t * .31 + ph * 2) * .06;
}
function actionPhase(t, ph, period, dur) { // retourne 0..1 pendant l'action, sinon -1
  const c = (t + ph * 3) % period; return c < dur ? c / dur : -1;
}

/* ---------- accessoires ---------- */
function makeSword() {
  const g = new THREE.Group();
  stretch(cy(g, .04, .008, .66, 'steel', 0, -.78, 0, 4), 1, 1, .2);
  bx(g, .01, .5, .016, 'iron', 0, -.7, 0);
  log(g, .015, .27, 'gold', 0, -.09, 0, 'x', 8);
  sp(g, .021, 'gold', .135, -.09, 0); sp(g, .021, 'gold', -.135, -.09, 0);
  cy(g, .02, .02, .2, 'leather', 0, -.08, 0, 8).position.y = .02;
  cy(g, .022, .022, .014, 'gold', 0, .0, 0, 8); sp(g, .033, 'gold', 0, .15, 0);
  return g;
}
function shieldGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(-.2, .27); sh.lineTo(.2, .27); sh.lineTo(.2, .04); sh.quadraticCurveTo(.19, -.2, 0, -.33); sh.quadraticCurveTo(-.19, -.2, -.2, .04); sh.lineTo(-.2, .27);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .035, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 2, curveSegments: 10 });
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + .21) / .42, (uv.getY(i) + .34) / .62);
  return geo;
}
function makeShield(kind) {
  const g = new THREE.Group(); const m = pr(new THREE.Mesh(shieldGeo(), shieldMat(kind))); m.position.z = -.02; g.add(m);
  stretch(sp(g, .06, 'steel', 0, .05, .03), 1, 1, .45);
  return g;
}
function makeBow() {
  const g = new THREE.Group(); const R = {};
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -.78, -.13), new THREE.Vector3(0, 0, .34), new THREE.Vector3(0, .78, -.13));
  const limb = pr(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, .017, 7, false), mat('bow'))); g.add(limb);
  cy(g, .026, .026, .17, 'leather', 0, -.085, .11, 8);
  for (const y of [-.78, .78]) sp(g, .022, 'rope', 0, y, -.13);
  const mk = () => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, 1, 4), mat('cloth')); g.add(c); return c; };
  R.s1 = mk(); R.s2 = mk(); R.tip1 = new THREE.Vector3(0, .78, -.13); R.tip2 = new THREE.Vector3(0, -.78, -.13);
  R.setNock = (z) => { const n = new THREE.Vector3(0, 0, z); setTube(R.s1, R.tip1, n); setTube(R.s2, R.tip2, n); };
  R.setNock(-.13);
  g.userData.R = R; return g;
}
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3();
function setTube(mesh, a, b) {
  _sa.copy(b).sub(a); const len = _sa.length(); mesh.position.copy(a).addScaledVector(_sa, .5); mesh.scale.set(1, Math.max(.001, len), 1);
  mesh.quaternion.setFromUnitVectors(_Y, _sa.normalize());
}
function makeArrow(len) {
  len = len || .85; const g = new THREE.Group();
  const s = cy(g, .006, .006, len, 'wood', 0, 0, 0, 5); s.rotation.x = Math.PI / 2; s.position.set(0, 0, len / 2);
  const h = cn(g, .014, .06, 'steel', 0, 0, len + .02, 5); h.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) { const f = bx(g, .004, .035, .12, 'white', 0, 0, .06); f.rotation.z = i * Math.PI / 3; f.position.z = .08; }
  return g;
}

/* ---------- visages et casques ---------- */
function faceHead(h, skinMat) {
  stretch(sp(h, .105, skinMat || 'skin', 0, .11, 0), .92, 1.08, 1);
  stretch(sp(h, .02, skinMat || 'skin', 0, .095, .105), 1, 1.2, 1);
  for (const s of [-1, 1]) { sp(h, .013, 'black', s * .04, .125, .09); bx(h, .045, .008, .012, 'coal', s * .04, .15, .095); }
}
function greatHelm(h, plumeMat) {
  cy(h, .114, .12, .25, 'steel', 0, -.02, 0, 16);
  stretch(sp(h, .114, 'steel', 0, .23, 0), 1, .5, 1);
  cy(h, .124, .124, .02, 'gold', 0, .0, 0, 16); cy(h, .124, .124, .02, 'gold', 0, .19, 0, 16);
  bx(h, .18, .03, .05, 'black', 0, .12, .1); bx(h, .03, .15, .05, 'black', 0, .02, .105);
  for (let i = 0; i < 6; i++) sp(h, .008, 'black', .06 + (i % 2) * .03, .05 + Math.floor(i / 2) * .035, .095);
  for (let i = 0; i < 6; i++) sp(h, .008, 'black', -.06 - (i % 2) * .03, .05 + Math.floor(i / 2) * .035, .095);
  stretch(sp(h, .1, plumeMat, 0, .33, -.03), .2, .75, 1.3);
  sp(h, .025, 'gold', 0, .29, 0);
}
function hoodHead(h) {
  faceHead(h, 'skin');
  const geo = new THREE.SphereGeometry(.128, 22, 16, Math.PI / 2 + .8, Math.PI * 2 - 1.6, 0, Math.PI * .8);
  const m = pr(new THREE.Mesh(geo, dsMat('hoodGreen'))); m.position.y = .115; h.add(m);
  const tip = cn(h, .07, .24, mat('hoodGreen'), 0, .2, -.14, 10); tip.rotation.x = -1.15; tip.material = dsMat('hoodGreen');
}

/* ---------- finition ---------- */
function unitFinish(unit, opts) {
  if (opts && opts.stone) unit.traverse(o => { if (o.isMesh) o.material = STATUE_MAT; });
  unit.userData.isUnit = true;
  if (unit.userData.update) unit.userData.update(0, false, 0);
  if (opts && opts.static) unit.userData.update = null;
  return unit;
}

/* =================== CHEVALIER =================== */
function buildKnight(opts) {
  const { root, J } = buildHuman({ hose: 'hoseDark', boot: 'iron', tunic: 'steel', plate: true });
  const unit = new THREE.Group(); unit.add(root); root.scale.setScalar(U_SCALE);
  greatHelm(J.head, 'red');
  // surcot rouge à croix blanche
  const front = group(J.hips, 0, .52, .0), back = group(J.hips, 0, .52, 0);
  const tf = group(front, 0, 0, 0);
  stretch(bx(tf, .34, .98, .018, 'red', 0, -.98, .16), 1, 1, 1);
  bx(tf, .06, .56, .022, 'white', 0, -.62, .166); bx(tf, .24, .06, .022, 'white', 0, -.32, .166);
  bx(tf, .34, .03, .02, 'gold', 0, -.98, .162);
  const tb = bx(back, .34, .98, .018, 'red', 0, -.98, -.16); bx(back, .34, .03, .02, 'gold', 0, -.98, -.162);
  // cape
  const cape = group(J.spine, 0, .5, -.16); const cm = bx(cape, .4, .9, .014, 'red', 0, -.9, -.01); cape.rotation.x = .1;
  const sword = makeSword(); J.spine.add(sword);
  const shield = makeShield('red'); J.spine.add(shield);
  shield.scale.setScalar(1.15);
  const ph = Math.random() * 6; let phase = 0, k = 0, slashT = -9, nextSlash = 5 + Math.random() * 6;
  const Tg = new THREE.Vector3(-.28, .5, .36), Tw = new THREE.Vector3(-.2, .95, .0), Ts = new THREE.Vector3(-.12, .3, .5), Tl = new THREE.Vector3(), Tr = new THREE.Vector3();
  const bladeG = new THREE.Vector3(0, 1, .22).normalize(), bladeW = new THREE.Vector3(0, .5, -.9).normalize(), bladeS = new THREE.Vector3(0, -.15, 1).normalize(), bd = new THREE.Vector3();
  const hintR = new THREE.Vector3(-1, -.3, -.6), hintL = new THREE.Vector3(1, -.3, -.6);
  unit.userData.update = (t, moving, dt) => {
    k += ((moving ? 1 : 0) - k) * Math.min(1, (dt || .016) * 7); phase += (dt || 0) * 5.4 * (moving ? 1 : k);
    locomote(J, phase, k, t, ph);
    let sl = -1;
    if (!moving && t > nextSlash) { slashT = t; nextSlash = t + 9 + Math.random() * 8; }
    if (t - slashT < 1.7) sl = (t - slashT) / 1.7;
    const bob = Math.sin(phase * 2) * .015 * k;
    let w = 0, s2 = 0;
    if (sl >= 0) { w = _ss(0, .38, sl) * (1 - _ss(.72, 1, sl)); s2 = _ss(.38, .5, sl) * (1 - _ss(.62, .9, sl)); }
    Tr.copy(Tg).lerp(Tw, w).lerp(Ts, s2); Tr.y += bob + Math.sin(t * 1.8 + ph) * .008; Tr.z += Math.sin(phase) * .05 * k;
    ikArm(J.arm[-1], Tr, hintR);
    bd.copy(bladeG).lerp(bladeW, w).lerp(bladeS, s2).normalize();
    sword.position.copy(Tr); dirQuat(sword, bd, new THREE.Vector3(0, -1, 0));
    sword.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), bd);
    Tl.set(.3, .42 + bob, .4 + Math.sin(phase + 1) * .03 * k); ikArm(J.arm[1], Tl, hintL);
    shield.position.set(.33, .46 + bob, .46); shield.rotation.set(.0, .35, 0);
    const kf = Math.max(Math.sin(phase), Math.sin(phase + Math.PI)) * .5 * k;
    tf.rotation.x = -Math.max(0, -J.leg[-1].hip.rotation.x, -J.leg[1].hip.rotation.x) * .8;
    cape.rotation.x = .1 + Math.sin(t * 1.2 + ph) * .03 + k * .18 + Math.abs(Math.sin(phase)) * .05 * k;
  };
  unit.userData.act = () => { nextSlash = -1; };
  return unitFinish(unit, opts);
}

/* =================== CHEVAL =================== */
function buildHorseRig(o) {
  o = o || {};
  const coat = o.coat || 'horse'; const root = new THREE.Group(); const H = { legs: [] };
  const torso = H.torso = group(root, 0, 1.12, 0);
  stretch(sp(torso, .4, coat, 0, 0, 0), .8, .95, 1.5);
  stretch(sp(torso, .4, coat, 0, .04, .5), .85, 1.08, .9);
  stretch(sp(torso, .42, coat, 0, .02, -.5), .83, .96, .92);
  const neck = H.neck = group(torso, 0, .3, .62);
  tube(neck, [0, -.08, -.08], [0, .56, .32], .23, .12, coat, 12);
  for (let k = 0; k < 8; k++) { const t = k / 7; const m = bx(neck, .05, .1, .13, 'coal', 0, .1 + t * .5, -.13 + t * .3); m.rotation.x = .55; }
  const head = H.head = group(neck, 0, .58, .34);
  stretch(sp(head, .13, coat, 0, 0, 0), .9, 1, 1.1);
  tube(head, [0, -.02, .02], [0, -.34, .3], .115, .07, coat, 10);
  stretch(sp(head, .075, coat, 0, -.36, .33), .9, .85, 1.1);
  for (const s of [-1, 1]) {
    const ear = cn(head, .028, .1, coat, s * .065, .12, -.04, 6); ear.rotation.z = -s * .15; (H.ears = H.ears || []).push(ear);
    sp(head, .016, 'black', s * .115, .04, .08); sp(head, .013, 'black', s * .035, -.4, .4);
  }
  if (o.barding) {
    const ch = tube(head, [0, .08, .06], [0, -.3, .3], .095, .06, 'steel', 10); ch.scale.set(1.25, 1, 1.2);
    sp(head, .03, 'gold', 0, .06, .1); bx(head, .02, .1, .02, 'gold', 0, -.0, .12);
  }
  for (const [fx, front] of [[-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const hip = group(torso, fx * .2, front ? -.2 : -.14, front ? .5 : -.62); const L = { hip, front };
    const up = front ? .42 : .46, can = front ? .38 : .4;
    sp(hip, front ? .1 : .14, coat, 0, 0, 0);
    cy(hip, front ? .1 : .15, front ? .065 : .08, up, coat, 0, -up, 0, 10);
    const knee = L.knee = group(hip, 0, -up, 0); sp(knee, .068, coat, 0, 0, 0);
    cy(knee, .058, .044, can, coat, 0, -can, 0, 9);
    const fet = L.fet = group(knee, 0, -can, 0); sp(fet, .05, coat, 0, 0, 0);
    cy(fet, .046, .04, .1, coat, 0, -.1, 0, 8);
    cy(fet, .058, .066, .06, 'black', 0, -.15, 0, 8);
    H.legs.push(L);
  }
  const tail = H.tail = group(torso, 0, .3, -.88);
  tube(tail, [0, 0, 0], [0, -.2, -.14], .05, .04, 'coal', 6);
  const t2 = group(tail, 0, -.2, -.14); tube(t2, [0, 0, 0], [0, -.42, -.08], .04, .02, 'coal', 6); stretch(sp(t2, .04, 'coal', 0, -.45, -.08), 1, 1.8, 1);
  H.tail2 = t2;
  bx(torso, .3, .05, .5, 'leather', 0, .38, -.04); bx(torso, .1, .12, .05, 'leather', 0, .4, .22); bx(torso, .1, .1, .05, 'leather', 0, .4, -.3);
  if (o.barding) {
    const mk = (s) => {
      const pnl = group(torso, s * .335, .36, -.02);
      bx(pnl, .03, .72, 1.0, 'blue', 0, -.72, 0); bx(pnl, .035, .05, 1.02, 'gold', 0, -.74, 0); bx(pnl, .035, .04, 1.02, 'gold', 0, -.04, 0);
      const em = pr(new THREE.Mesh(new THREE.CircleGeometry(.2, 18), shieldMat('blue'))); em.position.set(s * .02, -.38, 0); em.rotation.y = s * Math.PI / 2; pnl.add(em);
      return pnl;
    };
    mk(1); mk(-1);
    bx(torso, .5, .55, .04, 'blue', 0, -.45, .74).rotation.x = .0; bx(torso, .5, .5, .04, 'blue', 0, -.3, -.78);
    bx(torso, .5, .05, .05, 'gold', 0, .05, .76);
    stretch(sp(torso, .14, 'blue', 0, .35, .66), 1.3, 1.1, .5);
  }
  H.base = 1.12; return H;
}
function horseGait(H, phase, k, t, ph) {
  const offs = [0, Math.PI, Math.PI, 0];
  H.legs.forEach((L, i) => {
    const a = Math.sin(phase + offs[i]), c = Math.cos(phase + offs[i]);
    L.hip.rotation.x = -a * .5 * k;
    L.knee.rotation.x = Math.max(0, c) * (L.front ? 1.1 : .75) * k + (L.front ? .0 : .12);
    L.fet.rotation.x = -L.hip.rotation.x * .3 - L.knee.rotation.x * .25;
  });
  H.torso.position.y = H.base + Math.cos(phase * 2) * .025 * k;
  H.torso.rotation.z = Math.sin(phase) * .025 * k; H.torso.rotation.x = Math.sin(phase * 2 + 1) * .02 * k + Math.sin(t * 1.5 + ph) * .006;
  H.neck.rotation.x = Math.sin(phase * 2 + 1.4) * .06 * k + Math.sin(t * .6 + ph) * .04 * (1 - k) - .04;
  H.head.rotation.x = Math.sin(t * .8 + ph) * .06 * (1 - k) + .04 * k;
  H.tail.rotation.x = .1 + Math.sin(t * 1.4 + ph) * .1 * (1 - k) + k * (.35 + Math.sin(phase * 2) * .1); H.tail.rotation.z = Math.sin(t * .9 + ph) * .18;
  H.tail2.rotation.x = Math.sin(t * 1.9 + ph) * .15; H.tail2.rotation.z = Math.sin(t * 1.3 + ph) * .2;
  if (H.ears) H.ears.forEach((e, i) => { e.rotation.x = Math.max(0, Math.sin(t * .7 + ph + i * 2.5)) > .93 ? -.6 : 0; });
}
function buildHorse(o) {
  const H = buildHorseRig(o); const unit = new THREE.Group(); const inner = H.torso.parent; inner.scale.setScalar(U_SCALE); unit.add(inner);
  const ph = Math.random() * 6; let phase = 0, k = 0;
  unit.userData.update = (t, moving, dt) => { k += ((moving ? 1 : 0) - k) * Math.min(1, (dt || .016) * 6); phase += (dt || 0) * 6.2 * k; horseGait(H, phase, k, t, ph); };
  unit.userData.update(0, false, 0); unit.userData.isUnit = true; return unit;
}

/* =================== CAVALIER =================== */
function buildCavalry(opts) {
  const unit = new THREE.Group(); const body = group(unit, 0, 0, 0); body.scale.setScalar(U_SCALE);
  const H = buildHorseRig({ coat: 'horseWhite', barding: true }); body.add(H.torso.parent);
  const { root, J } = buildHuman({ hose: 'hoseDark', boot: 'iron', tunic: 'steel', plate: true });
  root.position.set(0, .68, -.02); body.add(root);
  greatHelm(J.head, 'blue');
  const tf = group(J.hips, 0, .52, 0); bx(tf, .34, .55, .018, 'blue', 0, -.55, .16); bx(tf, .06, .34, .022, 'gold', 0, -.38, .166); bx(tf, .24, .05, .022, 'gold', 0, -.17, .166);
  bx(J.hips, .34, .5, .018, 'blue', 0, .02 - .5, -.16);
  const cape = group(J.spine, 0, .5, -.16); bx(cape, .4, .75, .014, 'blue', 0, -.75, -.01);
  const lance = new THREE.Group(); J.spine.add(lance);
  cy(lance, .026, .018, 2.4, 'wood', 0, -.8, 0, 8); cy(lance, .03, .03, .35, 'leather', 0, -.15, 0, 8);
  cn(lance, .034, .22, 'steel', 0, 1.6, 0, 8); cy(lance, .05, .05, .02, 'gold', 0, 1.58, 0, 10);
  const pn = pr(new THREE.Mesh(new THREE.PlaneGeometry(.5, .22), bannerMat('blue'))); pn.position.set(0, 1.35, .26); pn.rotation.y = Math.PI / 2; lance.add(pn);
  const shield = makeShield('blue'); J.spine.add(shield); shield.scale.setScalar(1.1);
  // jambes en selle
  for (const s of [-1, 1]) { const L = J.leg[s]; L.hip.rotation.set(-1.05, 0, s * .18); L.knee.rotation.x = 1.05; L.foot.rotation.x = -.15; }
  const ph = Math.random() * 6; let phase = 0, k = 0;
  const Tr = new THREE.Vector3(), Tl = new THREE.Vector3(), hintR = new THREE.Vector3(-1, -.4, -.5), hintL = new THREE.Vector3(1, -.4, -.5);
  unit.userData.update = (t, moving, dt) => {
    k += ((moving ? 1 : 0) - k) * Math.min(1, (dt || .016) * 6); phase += (dt || 0) * 6.2 * k;
    horseGait(H, phase, k, t, ph);
    const sway = Math.cos(phase * 2) * .025 * k;
    root.position.y = .68 + (H.torso.position.y - H.base) + sway * .2; root.rotation.x = H.torso.rotation.x * .5;
    J.spine.rotation.x = -.04 + Math.sin(t * 1.4 + ph) * .01 - k * .03; J.spine.rotation.y = Math.sin(t * .4 + ph) * .05 * (1 - k);
    J.head.rotation.y = Math.sin(t * .45 + ph) * .3 * (1 - k); J.head.rotation.x = .05;
    J.hips.position.y = .95;
    Tr.set(-.28, .42 + sway, .32); ikArm(J.arm[-1], Tr, hintR);
    lance.position.copy(Tr); lance.quaternion.setFromUnitVectors(_Y, new THREE.Vector3(0, .32, 1).normalize());
    Tl.set(.3, .4 + sway, .3); ikArm(J.arm[1], Tl, hintL);
    shield.position.set(.34, .44 + sway, .38); shield.rotation.set(0, .5, 0);
    cape.rotation.x = .1 + k * .25 + Math.sin(t * 1.3 + ph) * .03;
  };
  return unitFinish(unit, opts);
}

/* =================== ARCHER =================== */
function buildArcher(opts) {
  const { root, J } = buildHuman({ hose: 'hose', boot: 'leather', tunic: 'tunicGreen', jerkin: 'brown', collar: 'hoodGreen' });
  const unit = new THREE.Group(); unit.add(root); root.scale.setScalar(U_SCALE);
  hoodHead(J.head);
  const cape = group(J.spine, 0, .52, -.16); stretch(bx(cape, .42, .85, .014, 'hoodGreen', 0, -.85, -.01), 1, 1, 1); cape.rotation.x = .08;
  // carquois + bandoulière
  const qv = group(J.spine, .08, .3, -.19); qv.rotation.z = -.35; qv.rotation.x = -.15;
  cy(qv, .06, .05, .5, 'brown', 0, -.05, 0, 10); cy(qv, .065, .065, .03, 'bronze', 0, .44, 0, 10);
  for (let i = 0; i < 6; i++) { const x = Math.cos(i * 1.2) * .03, z = Math.sin(i * 1.2) * .03; cy(qv, .005, .005, .22, 'wood', x, .45, z, 4); const f = cn(qv, .014, .06, 'white', x, .64, z, 4); }
  const strap = bx(J.spine, .045, .75, .012, 'leather', -.0, -.0, .0); strap.position.set(-.02, .28, .14); strap.rotation.z = .65; strap.rotation.y = 0;
  stretch(sp(J.hips, .06, 'brown', .22, -.05, .06), 1, 1.2, .7);
  bx(J.hips, .04, .22, .03, 'bronze', -.24, -.2, .04).rotation.x = .1;
  const bow = makeBow(); J.spine.add(bow); const R = bow.userData.R;
  const arrow = makeArrow(.85); bow.add(arrow); arrow.visible = false;
  const flyer = makeArrow(.85); flyer.visible = false; unit.add(flyer);
  const ph = Math.random() * 6; let phase = 0, k = 0, aimT = -9, nextAim = 4 + Math.random() * 5, fly = -1;
  const Tl = new THREE.Vector3(), Tr = new THREE.Vector3(), G0 = new THREE.Vector3(.31, .04, .12), G1 = new THREE.Vector3(.8, .64, .12), R0 = new THREE.Vector3(-.3, .02, .06);
  const hintR = new THREE.Vector3(-1, -.15, -.7), hintL = new THREE.Vector3(.4, -1, -.3), wv = new THREE.Vector3();
  unit.userData.update = (t, moving, dt) => {
    dt = dt || .016; k += ((moving ? 1 : 0) - k) * Math.min(1, dt * 7); phase += dt * 5.4 * (moving ? 1 : k);
    if (!moving && t > nextAim && aimT < 0) { aimT = t; nextAim = t + 8 + Math.random() * 6; }
    let a = 0, draw = 0, rel = -1;
    const AT = 4.2; const el = t - aimT;
    if (aimT > 0 && el < AT) {
      a = _ss(0, .9, el) * (1 - _ss(3.3, 4.1, el)); draw = _ss(.7, 2.2, el) * (el < 2.9 ? 1 : 0);
      if (el >= 2.9) rel = el - 2.9;
    }
    if (moving) { aimT = -9; }
    locomote(J, phase, k, t, ph);
    J.hips.rotation.y += -.4 * a; J.spine.rotation.y += -.8 * a; J.neck.rotation.y += 1.0 * a;
    J.head.rotation.y = _lerp(J.head.rotation.y, .2, a);
    const dd = rel >= 0 ? _lerp(.7, .13, _ss(0, .08, rel)) : _lerp(.13, .7, draw);
    const g = Tl.copy(G0).lerp(G1, a); g.z += Math.sin(phase + Math.PI) * .06 * k; g.y += Math.sin(t * 1.6 + ph) * .006;
    ikArm(J.arm[1], g, hintL);
    bow.position.copy(g); bow.position.y += .04; bow.rotation.set(0, _lerp(0, Math.PI / 2, a), _lerp(.0, 0, a));
    const nockZ = _lerp(-.13, -dd, a > .5 ? 1 : 0) * (a > .05 ? 1 : 1);
    R.setNock(a > .3 ? -dd : -.13);
    // main de corde : va chercher la corde
    wv.set(G1.x - dd, G1.y + .0, G1.z); const rt = Tr.copy(R0).lerp(wv, a); rt.z += Math.sin(phase) * .06 * k; ikArm(J.arm[-1], rt, hintR);
    arrow.visible = a > .35 && rel < 0 || (a > .35 && rel >= 0 && rel < .05);
    arrow.position.set(0, 0, a > .3 ? -dd : -.13);
    if (rel >= 0 && rel < .06 && fly < 0) { fly = 0; flyer.visible = true; J.spine.updateWorldMatrix(true, false); bow.updateWorldMatrix(true, false); flyer.position.copy(unit.worldToLocal(arrow.getWorldPosition(new THREE.Vector3()))); flyer.quaternion.copy(unit.quaternion); const dirW = new THREE.Vector3(1, 0, 0).transformDirection(J.spine.matrixWorld); flyer.userData.dir = unit.worldToLocal(dirW.clone().add(unit.getWorldPosition(new THREE.Vector3()))).clone(); flyer.userData.dir.sub(unit.worldToLocal(unit.getWorldPosition(new THREE.Vector3()))); flyer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), flyer.userData.dir.clone().normalize()); }
    if (fly >= 0) { fly += dt; flyer.position.addScaledVector(flyer.userData.dir, dt * 5); if (fly > (unit.userData.fly || .9)) { flyer.visible = false; fly = -1; if (unit.userData.onHit) unit.userData.onHit(); } }
    cape.rotation.x = .08 + k * .2 + Math.sin(t * 1.3 + ph) * .03;
  };
  unit.userData.act = () => { nextAim = -1; };
  return unitFinish(unit, opts);
}

/* =================== BALISTE =================== */
function buildBallista(opts) {
  const g = new THREE.Group(); const root = group(g, 0, 0, 0); root.scale.setScalar(U_SCALE);
  const wheelAt = (x) => {
    const w = group(root, x, .55, -.05);
    const rim = pr(new THREE.Mesh(new THREE.TorusGeometry(.5, .06, 8, 26), mat('wood'))); rim.rotation.y = Math.PI / 2; w.add(rim);
    const tire = pr(new THREE.Mesh(new THREE.TorusGeometry(.53, .02, 6, 26), mat('iron'))); tire.rotation.y = Math.PI / 2; w.add(tire);
    for (let i = 0; i < 8; i++) { const sp_ = bx(w, .06, 1.0, .06, 'woodDark', 0, -.5, 0); sp_.rotation.x = i * Math.PI / 8; }
    log(w, .09, .2, 'iron', x > 0 ? .05 : -.05, 0, 0, 'x', 10);
    return w;
  };
  const wl = wheelAt(.95), wr = wheelAt(-.95);
  log(root, .05, 2.1, 'iron', 0, .55, -.05, 'x', 8);
  for (const s of [-1, 1]) { bx(root, .13, .14, 2.4, 'wood', s * .3, .6, -.05); }
  bx(root, .75, .12, .14, 'woodDark', 0, .6, .85); bx(root, .75, .12, .14, 'woodDark', 0, .6, -.55);
  beam(root, [0, .62, -1.1], [0, .06, -1.55], .12, 'woodDark'); bx(root, .4, .06, .16, 'iron', 0, 0, -1.55);
  beam(root, [0, .62, 1.0], [0, .1, 1.3], .1, 'woodDark'); bx(root, .4, .05, .14, 'woodDark', 0, .05, 1.3);
  const stock = bx(root, .2, .16, 2.4, 'wood', 0, .72, -.05);
  for (const s of [-1, 1]) bx(root, .03, .04, 2.3, 'iron', s * .06, .88, -.05);
  // montants + torsion
  for (const s of [-1, 1]) {
    bx(root, .14, .85, .2, 'woodDark', s * .5, .66, .8);
    cy(root, .13, .13, .7, 'rope', s * .5, .9, .8, 12);
    cy(root, .16, .16, .05, 'iron', s * .5, 1.55, .8, 12); cy(root, .16, .16, .05, 'iron', s * .5, .87, .8, 12);
  }
  const bowG = group(root, 0, 1.12, .8); const tips = [];
  for (const s of [-1, 1]) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * .5, 0, 0), new THREE.Vector3(s * 1.15, 0, .05), new THREE.Vector3(s * 1.45, 0, -.45));
    const l = pr(new THREE.Mesh(new THREE.TubeGeometry(c, 16, .075, 8, false), mat('wood'))); bowG.add(l);
    const band = pr(new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .1, 8), mat('iron'))); band.position.set(s * 1.0, 0, .02); band.rotation.z = Math.PI / 2; bowG.add(band);
    sp(bowG, .09, 'iron', s * 1.45, 0, -.45); tips.push(new THREE.Vector3(s * 1.45, 0, -.45));
  }
  const sA = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1, 4), mat('rope')), sB = sA.clone(); bowG.add(sA); bowG.add(sB);
  const bolt = new THREE.Group(); root.add(bolt);
  const sh = cy(bolt, .028, .028, 1.1, 'wood', 0, 0, 0, 6); sh.rotation.x = Math.PI / 2; sh.position.z = .55;
  const hd = cn(bolt, .07, .3, 'steel', 0, 0, 1.25, 6); hd.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) { const f = bx(bolt, .01, .12, .3, 'white', 0, 0, .2); f.rotation.z = i * Math.PI / 3; f.position.z = .2; }
  // treuil
  const drum = log(root, .1, .5, 'wood', 0, 1.0, -1.05, 'x', 10);
  const crank = group(root, .3, 1.0, -1.05); bx(crank, .04, .35, .04, 'iron', 0, -.0, 0); sp(crank, .05, 'woodDark', 0, .35, 0); crank.children[0].position.y = .17;
  log(root, .17, .03, 'iron', .28, 1.0, -1.05, 'x', 12);
  bx(root, .06, .3, .3, 'iron', .0, .92, -.7);
  // plaque de protection
  const pl = bx(root, .9, .6, .06, 'woodDark', 0, .85, 1.18); pl.rotation.x = -.15; bx(root, .94, .05, .08, 'iron', 0, 1.42, 1.15); bx(root, .94, .05, .08, 'iron', 0, .88, 1.2);
  const ph = Math.random() * 6; let cyc = -1, nextT = 3 + Math.random() * 4, fly = -1; const flyer = bolt.clone(); flyer.visible = false; root.add(flyer);
  const setNock = (z) => {
    const n = new THREE.Vector3(0, 0, z - 1.12 + .0); // rel. bowG (z=.8 -> repère local)
    setTube(sA, tips[0], n); setTube(sB, tips[1], n);
    bolt.position.set(0, 1.0 + .0, z + .05 + .8 * 0);
  };
  const REST = -.45, DRAWN = -1.35;
  setNock(REST + 1.2 - 1.2);
  let drawn = 0;
  g.userData.update = (t, moving, dt) => {
    dt = dt || .016;
    if (cyc < 0 && !moving && t > nextT) { cyc = 0; }
    if (cyc >= 0) {
      cyc += dt; const c = cyc;
      if (c < 3.2) drawn = _ss(0, 3.0, c); else if (c < 3.8) drawn = 1; else if (c < 3.95) { drawn = 1 - _ss(3.8, 3.95, c); }
      else drawn = 0;
      crank.rotation.x = c < 3.1 ? c * 4.5 : crank.rotation.x;
      if (c >= 3.8 && fly < 0) { fly = 0; flyer.visible = true; flyer.position.copy(bolt.position); flyer.position.z += .0; bolt.visible = false; }
      if (c > 5.2) { bolt.visible = true; cyc = -1; nextT = t + 7 + Math.random() * 6; drawn = 0; }
    }
    const nz = _lerp(REST, DRAWN, drawn) ; // distance de la corde
    setNock(nz + 0.0);
    bolt.position.set(0, 1.0, .8 + nz + .02);
    for (const s of [-1, 1]) { }
    if (fly >= 0) { fly += dt; flyer.position.z += dt * 9; if (fly > 1.0) { flyer.visible = false; fly = -1; } }
    if (!bolt.visible && cyc > 4.2) bolt.visible = true;
  };
  // paramètre : l'arc se tend quand la corde recule
  const baseUpdate = g.userData.update;
  let roll = 0; g.userData.update = (t, moving, dt) => { baseUpdate(t, moving, dt); if (moving) { roll += (dt || 0) * 1.35; wl.rotation.x = wr.rotation.x = roll; } };
  g.userData.act = () => { nextT = -1; };
  return unitFinish(g, opts);
}


/* =================== OUVRIER (chantiers) =================== */
function buildWorker(seed) {
  const { root, J } = buildHuman({ hose: 'hose', boot: 'brown', tunic: 'gambesonBlue', sleeve: 'gambesonBlue', jerkin: 'leather', collar: null });
  const unit = new THREE.Group(); unit.add(root); root.scale.setScalar(.68);
  faceHead(J.head, 'skin');
  // chapeau de paille
  cy(J.head, .17, .17, .018, 'straw', 0, .2, 0, 14); stretch(sp(J.head, .105, 'straw', 0, .21, 0), 1, .7, 1);
  cy(J.head, .108, .108, .022, 'brown', 0, .235, 0, 14);
  // tablier
  bx(J.hips, .3, .4, .02, 'cloth', 0, .1, .15);
  // marteau (tête vers -y)
  const hm = new THREE.Group(); J.spine.add(hm);
  cy(hm, .045, .045, .42, 'wood', 0, -.15, 0, 6);
  bx(hm, .15, .15, .28, 'iron', 0, -.4, 0);
  // planche tenue de l'autre main
  const board = bx(J.spine, .06, .02, .4, 'wood', 0, 0, 0);
  const ph = (seed || 0) * 2.7 + Math.random() * 3; let hitT = 0, last = 0;
  const Tr = new THREE.Vector3(), Tl = new THREE.Vector3(), hintR = new THREE.Vector3(-1, -.4, -.5), hintL = new THREE.Vector3(1, -.4, -.5);
  const up = new THREE.Vector3(0, 1, .35).normalize(), dn = new THREE.Vector3(0, -.35, 1).normalize(), bd = new THREE.Vector3(), mdir = new THREE.Vector3(0, -1, 0);
  const wp = new THREE.Vector3();
  unit.userData.update = (t, dt) => {
    const c = ((t * 1.25 + ph) % 1);              // 0..1 : levée, frappe, repos
    const lift = _ss(0, .55, c) * (1 - _ss(.6, .68, c));
    const hold = c > .6 && c < .85 ? 1 : 0;
    if (c > .66 && last < .66) { unit.userData.hit && unit.userData.hit(); }
    last = c;
    locomote(J, 0, 0, t, ph);
    J.spine.rotation.x = .12 + lift * -.08 + (1 - lift) * .06;
    J.hips.position.y = .92;
    for (const s of [-1, 1]) { J.leg[s].hip.rotation.x = -.18; J.leg[s].knee.rotation.x = .32; J.leg[s].foot.rotation.x = -.14; }
    Tr.set(-.24 + lift * .02, .22 + lift * .55, .46 - lift * .28);
    ikArm(J.arm[-1], Tr, hintR);
    bd.copy(dn).lerp(up, lift).normalize();
    hm.position.copy(Tr); hm.quaternion.setFromUnitVectors(mdir, bd);
    Tl.set(.16, .2, .52); ikArm(J.arm[1], Tl, hintL);
    board.position.set(.16, .2, .6); board.rotation.set(0, 0, 0);
    J.head.rotation.x = .22; J.head.rotation.y = Math.sin(t * .5 + ph) * .1;
  };
  unit.userData.update(0, .016);
  return unit;
}

/* =================== HABITANT / OUVRIER MOBILE =================== */
const FOLK = [
  { tunic: 'peasant', jerkin: 'brown', hose: 'hose', hat: 'straw' },
  { tunic: 'gambesonBlue', jerkin: 'leather', hose: 'hoseDark', hat: 'brown' },
  { tunic: 'tunicGreen', jerkin: 'brown', hose: 'hose', hat: 'straw' },
  { tunic: 'red', jerkin: 'leather', hose: 'hoseDark', hat: 'brown' },
  { tunic: 'cloth', jerkin: 'brown', hose: 'hoseDark', hat: 'straw' }
];
function buildFolk(opts) {
  const V = FOLK[(opts.look || 0) % FOLK.length], builder = !!opts.builder;
  const { root, J } = buildHuman({ hose: V.hose, boot: 'brown', tunic: V.tunic, sleeve: V.tunic, jerkin: V.jerkin, collar: null });
  const unit = new THREE.Group(); unit.add(root); root.scale.setScalar(U_SCALE);
  faceHead(J.head, 'skin');
  cy(J.head, .17, .17, .018, V.hat, 0, .2, 0, 14); stretch(sp(J.head, .105, V.hat, 0, .21, 0), 1, .7, 1); cy(J.head, .108, .108, .022, builder ? 'red' : 'white', 0, .235, 0, 14);
  if (builder) bx(J.hips, .3, .4, .02, 'cloth', 0, .1, .15);
  const hm = group(J.spine, 0, 0, 0); hm.visible = builder;
  if (builder) { cy(hm, .045, .045, .42, 'wood', 0, -.15, 0, 6); bx(hm, .15, .15, .28, 'iron', 0, -.4, 0); }
  // marchandises portées sur l'épaule ou dans les bras
  const load = {}; const L = (k, f) => { const g = group(J.spine, 0, .36, .3); f(g); g.visible = false; load[k] = g; };
  if (!builder) {
    L('wood', g => { for (const [x, y] of [[0, 0], [0, .13], [0, .26]]) log(g, .065, .75, 'wood', x, y, y === .13 ? .08 : 0, 'x', 8); });
    L('stone', g => { const b = bx(g, .34, .26, .26, 'stone', 0, -.04, .02); b.rotation.y = .1; });
    L('wheat', g => { stretch(cy(g, .15, .09, .5, 'hay', 0, -.12, .02, 10), 1.2, 1, 1); cy(g, .12, .12, .05, 'rope', 0, .08, .02, 10); });
    L('gold', g => { bx(g, .4, .2, .26, 'woodDark', 0, -.04, .02); bx(g, .42, .05, .28, 'gold', 0, .14, .02); for (let i = 0; i < 4; i++) sp(g, .05, 'gold', -.12 + i * .08, .2, .02 + (i % 2) * .05); });
  }
  const ph = Math.random() * 6; let phase = 0, k = 0, last = 0, w = 0;
  const Tr = new THREE.Vector3(), Tl = new THREE.Vector3(), hR = new THREE.Vector3(-1, -.4, -.5), hL = new THREE.Vector3(1, -.4, -.5);
  const up = new THREE.Vector3(0, 1, .35).normalize(), dn = new THREE.Vector3(0, -.35, 1).normalize(), rest = new THREE.Vector3(0, .5, .85).normalize(), bd = new THREE.Vector3(), md = new THREE.Vector3(0, -1, 0);
  unit.userData.setLoad = r => { unit.userData.carry = r; for (const q in load) load[q].visible = q === r; };
  unit.userData.update = (t, moving, dt) => {
    dt = dt || .016; k += ((moving ? 1 : 0) - k) * Math.min(1, dt * 7); phase += dt * 5.4 * (moving ? 1 : k);
    locomote(J, phase, k, t, ph);
    const work = unit.userData.work && !moving; w += ((work ? 1 : 0) - w) * Math.min(1, dt * 5);
    const c = (t * 1.25 + ph) % 1, lift = _ss(0, .55, c) * (1 - _ss(.6, .68, c));
    if (work && c > .66 && last <= .66 && unit.userData.hit) unit.userData.hit(); last = c;
    if (w > .02) { J.spine.rotation.x += w * (.18 - lift * .14); J.head.rotation.x += .2 * w; }
    if (unit.userData.carry) { Tr.set(-.17, .3, .36); Tl.set(.17, .3, .36); J.spine.rotation.x -= .06; }
    else { Tr.set(-.27, .06, .04 + Math.sin(phase) * .16 * k); Tl.set(.27, .06, .04 - Math.sin(phase) * .16 * k); if (builder) Tr.set(-.27, .2, .26 + Math.sin(phase) * .05 * k); }
    if (w > .02) { Tr.lerp(_a.set(-.2, .22 + lift * .55, .46 - lift * .28), w); Tl.lerp(_z.set(.18, .16, .4), w); }
    ikArm(J.arm[-1], Tr, hR); ikArm(J.arm[1], Tl, hL);
    if (builder) { bd.copy(dn).lerp(up, lift); if (w < 1) bd.lerp(rest, 1 - w); hm.position.copy(Tr); hm.quaternion.setFromUnitVectors(md, bd.normalize()); }
  };
  return unitFinish(unit, opts);
}

const _rawUnit = (type, opts) => ({ knight: buildKnight, cavalry: buildCavalry, archer: buildArcher, ballista: buildBallista, folk: buildFolk })[type](opts);
// joue tous les gestes d'une troupe pour repérer les membres mobiles
function playUnit(u, check) {
  const f = u.userData.update; if (!f) return;
  if (u.userData.setLoad) for (const r of RES) { u.userData.setLoad(r); f(0, false, .1); check(); }
  for (let t = 0; t < 26; t += .1) { u.userData.work = t > 20; f(t, false, .1); check(); }
  for (let t = 30; t < 33; t += .1) { f(t, true, .1); check(); }
}
function makeUnit(type, opts) {
  opts = opts || {};
  const u = _rawUnit(type, opts);
  bake(u, 'u:' + type + JSON.stringify(opts), () => _rawUnit(type, opts), playUnit);
  u.userData.type = type; u.userData.ph = Math.random() * 6;
  return u;
}
