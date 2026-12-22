'use strict';
/* ============================================================
   VIE DU DOMAINE : trajets, troupes, habitants, ouvriers,
   sentinelles sur les remparts et patrouilles hors des murs
   ============================================================ */
const LIFE = { folk: [], builders: [], guards: [], folkT: 0 };
const U_SIZE = { knight: 1.9, archer: 1.9, cavalry: 1.6, ballista: 1.45, folk: 1.75 };
const U_SPEED = { knight: 1.2, archer: 1.2, cavalry: 2.1, ballista: .75, folk: 1.15 };
const U_RAD = { knight: .42, archer: .42, cavalry: .75, ballista: .85, folk: .36 };

/* ---------------- grille de déplacement ---------------- */
const walkable = (i, j) => i >= 0 && j >= 0 && i < GRID && j < GRID && G.occ[j * GRID + i] <= 0; // le chemin dallé (-1) est praticable
const cellOf = (x, z) => [Math.round(x + HALF), Math.round(z + HALF)];
const freeAt = (x, z) => { const [i, j] = cellOf(x, z); return walkable(i, j); };
function nearestFree(x, z) {
  const [ci, cj] = cellOf(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)); if (walkable(ci, cj)) return [ci, cj];
  let best = null, bd = 1e9;
  for (let r = 1; r < GRID && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !walkable(ci + di, cj + dj)) continue;
    const d = Math.hypot(ci + di - HALF - x, cj + dj - HALF - z); if (d < bd) { bd = d; best = [ci + di, cj + dj]; }
  }
  return best;
}
function clearLine(ax, az, bx_, bz) { // ligne droite sans toucher un bâtiment
  const d = Math.hypot(bx_ - ax, bz - az), n = Math.ceil(d / .25); if (!n) return true;
  const px = -(bz - az) / d * .34, pz = (bx_ - ax) / d * .34;
  for (let k = 0; k <= n; k++) { const x = ax + (bx_ - ax) * k / n, z = az + (bz - az) * k / n; if (!freeAt(x + px, z + pz) || !freeAt(x - px, z - pz)) return false; }
  return true;
}
/* A* sur la grille (8 directions, sans couper les angles) puis trajet lissé */
function findPath(x, z, tx, tz) {
  const s = nearestFree(x, z), e = nearestFree(tx, tz); if (!s || !e) return null;
  const S = s[1] * GRID + s[0], E = e[1] * GRID + e[0]; const goal = freeAt(tx, tz) ? { x: tx, z: tz } : { x: e[0] - HALF, z: e[1] - HALF };
  const pts = []; if (!freeAt(x, z)) pts.push({ x: s[0] - HALF, z: s[1] - HALF });
  if (S !== E) {
    const g = new Float32Array(GRID * GRID).fill(1e9), from = new Int32Array(GRID * GRID).fill(-1), done = new Uint8Array(GRID * GRID); const open = [S]; g[S] = 0;
    const H = c => Math.hypot(c % GRID - e[0], (c / GRID | 0) - e[1]); let ok = false;
    while (open.length) {
      let bi = 0, bf = 1e9; for (let k = 0; k < open.length; k++) { const f = g[open[k]] + H(open[k]); if (f < bf) { bf = f; bi = k; } }
      const c = open.splice(bi, 1)[0]; if (c === E) { ok = true; break; } if (done[c]) continue; done[c] = 1;
      const ci = c % GRID, cj = c / GRID | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (!walkable(i, j)) continue;
        if (di && dj && (!walkable(ci + di, cj) || !walkable(ci, cj + dj))) continue;
        const n = j * GRID + i, w = g[c] + (di && dj ? 1.414 : 1) * (G.occ[n] === -1 ? .9 : 1); if (w < g[n]) { g[n] = w; from[n] = c; open.push(n); }
      }
    }
    if (!ok) return null;
    const raw = []; for (let c = E; c !== S; c = from[c]) raw.push({ x: c % GRID - HALF, z: (c / GRID | 0) - HALF }); raw.reverse(); if (raw.length) raw[raw.length - 1] = goal;
    let cur = pts.length ? pts[0] : { x, z }, k = 0;
    while (k < raw.length) { let far = k; for (let m = Math.min(raw.length - 1, k + 14); m > k; m--) if (clearLine(cur.x, cur.z, raw[m].x, raw[m].z)) { far = m; break; } pts.push(raw[far]); cur = raw[far]; k = far + 1; }
  } else pts.push(goal);
  return pts;
}

/* ---------------- acteurs ---------------- */
function mkActor(type, opts, x, z) {
  const obj = makeUnit(type, opts); obj.scale.multiplyScalar(U_SIZE[type]); obj.position.set(x, groundY(x, z), z); obj.rotation.y = Math.random() * 6.28; W.scene.add(obj);
  const a_ = { obj }; a_.big = null; shadowLOD(a_, W.view.dist < NEAR_D);
  return { type, obj, path: [], moving: false, wait: Math.random() * 3, delay: 0, spd: U_SPEED[type], r: U_RAD[type] };
}
LIFE.all = () => [...G.troops, ...LIFE.folk, ...LIFE.builders, ...LIFE.guards];
/* de loin, les personnages ont moins de détails ; leur ombre est dessinée par W.blobTick */
function shadowLOD(a, near) {
  if (!_soft) { a.obj.traverse(o => { if (!o.isMesh) return; o.castShadow = false; if (!o.userData.full) { o.userData.full = o.geometry; o.userData.far = lodGeo(o.geometry); } o.geometry = near ? o.userData.full : o.userData.far; }); return; }
  let big = null, bn = 0; a.obj.traverse(o => { if (o.isMesh && o.material.visible !== false) { if (!o.userData.full) o.userData.full = o.geometry; o.geometry = near && !_soft ? o.userData.full : lodGeo(o.userData.full); o.castShadow = _soft; const n = o.geometry.attributes.position.count; if (n > bn) { bn = n; big = o; } } }); if (big && _soft) big.castShadow = true;
}
const groundY = (x, z) => 0;
function goTo(a, x, z, face) { const p = findPath(a.obj.position.x, a.obj.position.z, x, z); if (!p) return false; a.path = p; a.goal = { x, z }; a.face = face; a.outside = false; return true; }
function killActor(a) { dropPicks(a.obj); W.scene.remove(a.obj); }
function turnTo(o, a, dt, k) { let d = a - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * Math.min(1, dt * (k || 7)); return Math.abs(d); }
function stepActor(a, dt, t) {
  const o = a.obj; a.moving = false;
  if (a.delay > 0) a.delay -= dt;
  else if (a.path.length) {
    const p = a.path[0], dx = p.x - o.position.x, dz = p.z - o.position.z, d = Math.hypot(dx, dz), dg = o.position.z - WC;
    const atGate = a.outside && Math.abs(o.position.x) < 2 && ((dz > 0 && dg < -1.2 && dg > -3) || (dz < 0 && dg > 2 && dg < 3.6));
    if (a.outside && Math.abs(dg) < 6 && Math.abs(o.position.x) < 4) W.gateAuto = 1.2;
    if (atGate && W.gateK < .75) { /* attend l'ouverture des vantaux */ }
    else if (d < .07) { a.path.shift(); if (!a.path.length && a.onArrive) { const f = a.onArrive; a.onArrive = null; f(a); } }
    else {
      const off = turnTo(o, Math.atan2(dx, dz), dt); const s = Math.min(d, a.spd * dt * (off > 1.2 ? .25 : 1));
      // poussé hors de sa ligne, il allait couper le coin d'un bâtiment : nouveau trajet
      if (!a.outside && a.goal && freeAt(o.position.x, o.position.z) && !freeAt(o.position.x + dx / d * s, o.position.z + dz / d * s) && goTo(a, a.goal.x, a.goal.z, a.face)) return;
      a.moving = true; o.position.x += dx / d * s; o.position.z += dz / d * s; o.position.y = groundY(o.position.x, o.position.z);
    }
  } else if (a.face !== undefined && a.face !== null) turnTo(o, a.face, dt, 5);
  if (o.visible && o.userData.update) o.userData.update(t, a.moving, dt);
}
function crowd(list, dt) { // chacun garde ses distances
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (a.outside || b.outside || !a.obj.visible || !b.obj.visible) continue;
    const p = a.obj.position, q = b.obj.position; let dx = q.x - p.x, dz = q.z - p.z; const m = a.r + b.r; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
    let d = Math.hypot(dx, dz); if (d >= m) continue; if (d < .01) { dx = Math.random() - .5; dz = Math.random() - .5; d = Math.hypot(dx, dz) || 1; }
    const s = Math.min(m - d, dt * 1.4) * .5; dx = dx / d * s; dz = dz / d * s;
    if (!a.lock && freeAt(p.x - dx, p.z - dz)) { p.x -= dx; p.z -= dz; } if (!b.lock && freeAt(q.x + dx, q.z + dz)) { q.x += dx; q.z += dz; }
  }
}
/* le plan des bâtiments a changé : on refait les trajets en cours */
function navChanged() {
  for (const a of [...G.troops, ...LIFE.folk, ...LIFE.builders]) {
    if (a.outside || !a.obj.visible) continue; const p = a.obj.position;
    if (a.path.length && a.goal) { const cb = a.onArrive, f = a.face; if (goTo(a, a.goal.x, a.goal.z, f)) a.onArrive = cb; else a.path = []; }
    else if (!freeAt(p.x, p.z)) { const c = nearestFree(p.x, p.z); if (c) a.path = [{ x: c[0] - HALF, z: c[1] - HALF }]; }
  }
}
/* case libre devant un bâtiment */
function doorOf(b) {
  const s = B[b.type].size, c = bPos(b.i, b.j, s); let best = null, bd = 1e9;
  for (let k = -1; k <= s; k++) for (const [i, j, w] of [[b.i + k, b.j + s, 0], [b.i + k, b.j - 1, 4], [b.i - 1, b.j + k, 2], [b.i + s, b.j + k, 2]]) {
    if (!walkable(i, j)) continue; const d = Math.hypot(i - HALF - c.x, j - HALF - c.z) + w; if (d < bd) { bd = d; best = { x: i - HALF, z: j - HALF }; }
  }
  if (best) best.face = Math.atan2(c.x - best.x, c.z - best.z); return best;
}
const pick1 = a => a[(Math.random() * a.length) | 0];

/* ---------------- entraînement ----------------
   Les soldats ne se montrent que dans leur cour, pendant qu'ils s'entraînent.
   Une fois formés ils rejoignent la caserne : rien ne traîne en ville. */
const PI2 = Math.PI / 2;
function makeDrill(b, u) {
  const h = G.hold[b.id], g = new THREE.Group(), L = []; h.add(g); const at = (x, z) => [h.position.x + x, h.position.z + z];
  const add = (type, s, x, z, ry, o) => { const a = makeUnit(type, o); a.scale.setScalar(s); a.position.set(x, .08, z); a.rotation.y = ry; g.add(a); const q = { a, x, z, ry, next: L.length * .45, ph: L.length * 1.7 }; L.push(q); return q; };
  let step;
  if (u === 'knight') { // un duel au centre, deux recrues sur les mannequins
    add('knight', 1.5, -.42, .95, PI2); add('knight', 1.5, .5, .95, -PI2); add('knight', 1.5, -.72, .28, -1.9); add('knight', 1.5, .76, .34, 1.9);
    step = (t, dt) => L.forEach((q, i) => {
      if (t > q.next) { q.next = t + 1.35 + (i % 2) * .2; q.a.userData.act(); q.hit = t + .5; }
      const k = Math.sin(t * 2.3 + (i < 2 ? 0 : q.ph)), fw = i < 2 ? k * .16 * (i ? -1 : 1) + Math.sin(t * .8) * .22 : Math.max(0, k) * .1, sd = i < 2 ? Math.cos(t * 1.1) * .14 * (i ? -1 : 1) : 0;
      q.a.position.x = q.x + Math.sin(q.ry) * fw * (i < 2 ? 1 : 1); q.a.position.z = q.z + Math.cos(q.ry) * (i < 2 ? 0 : fw) + sd; q.a.userData.update(t * 1.25, false, dt * 1.25);
      if (q.hit && t > q.hit) { q.hit = 0; const [x, z] = at(q.a.position.x + Math.sin(q.ry) * .5, q.a.position.z + Math.cos(q.ry) * .5); G.fx.spark(x, .95, z, i < 2 ? 5 : 3, i < 2 ? 0xfff0b0 : 0xf0cf70, .12); }
    });
  } else if (u === 'archer') { // trois archers tirent à la suite sur leurs cibles
    for (const z of [.15, .75, 1.32]) { const q = add('archer', 1.45, -.72, z, PI2), [x, zz] = at(1.18, z); q.a.userData.fly = .24; q.a.userData.onHit = () => G.fx.spark(x, .68, zz, 4, 0xf6d784, .1); q.next = z * .9; }
    step = (t, dt) => L.forEach(q => { if (t > q.next) { q.next = t + 2.6; q.a.userData.act(); } q.a.userData.update(t * 1.7, false, dt * 1.7); });
  } else if (u === 'cavalry') { // deux cavaliers tournent au galop dans le manège
    add('cavalry', 1.15, 0, 0, 0); add('cavalry', 1.15, 0, 0, 0); let d = 0;
    step = (t, dt) => { L.forEach((q, i) => { const w = t * 1.15 + i * Math.PI, x = Math.cos(w) * 1.0, z = .74 + Math.sin(w) * .56; q.a.position.set(x, .08 + Math.abs(Math.sin(t * 7 + i)) * .05, z); q.a.rotation.y = Math.atan2(-Math.sin(w) * 1.0, Math.cos(w) * .56); q.a.userData.update(t * 1.2, true, dt * 1.2); }); if ((d -= dt) < 0) { d = .28; const q = L[(t * 4 | 0) % 2].a.position, [x, z] = at(q.x, q.z); G.fx.spark(x, .1, z, 2, 0xd8b98a, .2); } };
  } else { // deux charpentiers assemblent la baliste
    const bl = makeUnit('ballista', { static: true }); bl.scale.setScalar(1.0); bl.position.set(.1, .08, .72); bl.rotation.y = -.75; g.add(bl); for (const [x, z, ry] of [[-.78, .95, 1.75], [.85, 1.12, -2.1], [.2, -.12, .1]]) { const w = buildWorker(L.length); w.scale.setScalar(1.3); w.position.set(x, .08, z); w.rotation.y = ry; g.add(w); L.push({ a: w }); w.userData.hit = () => { const [X, Z] = at(x + Math.sin(ry) * .45, z + Math.cos(ry) * .45); G.fx.spark(X, .65, Z, 4, 0xffd48a, .12); bl.userData.k = 1; }; }
    step = (t, dt) => { for (const q of L) q.a.userData.update(t, dt); bl.userData.k = Math.max(0, (bl.userData.k || 0) - dt * 5); bl.scale.set(1, 1 - bl.userData.k * .03, 1); };
  }
  return { g, u, step };
}
function drillUpdate(dt, t) {
  for (const b of G.S.blds) {
    if (!B[b.type].trains) continue; const h = G.hold[b.id]; if (!h) continue; const on = b.level >= 1 && !b.up && b.q.length ? b.q[0].u : null; let d = h.userData.drill;
    if (d && d.u !== on) { h.remove(d.g); d = h.userData.drill = null; } if (on && !d) d = h.userData.drill = makeDrill(b, on); if (d && h.visible) d.step(t, dt);
  }
}

/* ---------------- patrouilles : l'armée ne se voit qu'en sortant et en rentrant ---------------- */
const away = () => !!(G.S.patrol && !G.S.patrol.back), MARCH = { knight: 4, archer: 4, cavalry: 3, ballista: 1 };
const lane = (k) => ((k % 3) - 1) * .55, wideOf = (u, k) => u === 'ballista' || u === 'cavalry' ? 0 : lane(k);
function homeOf(type) { const b = G.S.blds.find(x => x.type === UNITS[type].bld && x.level >= 1) || G.S.blds.find(x => x.type === 'barracks' && x.level >= 1) || townhall(); return doorOf(b) || { x: 0, z: 6 }; }
const column = () => ['cavalry', 'knight', 'archer', 'ballista'].flatMap(u => Array(Math.min(G.S.units[u] || 0, MARCH[u])).fill(u));
function patrolOut() {
  for (const t of G.troops) killActor(t); G.troops = [];
  column().forEach((u, k) => {
    const h = homeOf(u), t = mkActor(u, undefined, h.x, h.z), w = wideOf(u, k); t.path = [...(findPath(h.x, h.z, w, HALF - 1.4) || []), { x: w, z: WC + 3 }, ...PATROL_WAY.map(p => ({ x: p[0] + w, z: p[1] }))];
    t.delay = k * .5; t.marching = true; t.onArrive = a => { a.dead = true; }; G.troops.push(t);
  });
}
function patrolIn() {
  const e = PATROL_WAY[PATROL_WAY.length - 1]; for (const t of G.troops) killActor(t); G.troops = [];
  column().forEach((u, k) => {
    const x = wideOf(u, k), t = mkActor(u, undefined, e[0] + x, e[1]); t.path = [...PATROL_WAY].reverse().slice(1).map(p => ({ x: p[0] + x, z: p[1] })); t.path.push({ x, z: WC + 3 }, { x, z: HALF - 2 });
    t.delay = k * .6; t.marching = t.outside = true; t.onArrive = a => { a.outside = false; const h = homeOf(u); if (goTo(a, h.x, h.z, null)) a.onArrive = q => { q.dead = true; }; else a.dead = true; }; G.troops.push(t);
  });
}

/* ---------------- habitants : ils portent les récoltes aux réserves ---------------- */
function syncFolk() {
  const n = G.S.blds.filter(b => b.level >= 1 && !B[b.type].decor).length, want = Math.min(7, 1 + Math.floor(n * .6));
  while (LIFE.folk.length > want) killActor(LIFE.folk.pop());
  while (LIFE.folk.length < want) { const d = doorOf(pick1(G.S.blds)) || { x: 0, z: 5 }; const a = mkActor('folk', { look: LIFE.folk.length % FOLK.length }, d.x, d.z); a.wait = LIFE.folk.length * 1.2; LIFE.folk.push(a); }
  while (LIFE.builders.length < WORKERS) {
    const a = mkActor('folk', { look: 0, builder: true }, LIFE.builders.length ? 2.4 : -2.4, 4); a.spd = 1.7; LIFE.builders.push(a);
    a.obj.userData.hit = () => { const o = a.obj; if (a.job) G.fx.spark(o.position.x + Math.sin(o.rotation.y) * .5, .45, o.position.z + Math.cos(o.rotation.y) * .5, 3, 0xffd48a, .5); };
  }
}
function folkThink(a, dt) {
  if (a.path.length) return; a.wait -= dt; if (a.wait > 0) return; const ud = a.obj.userData;
  if (ud.carry) { // vers une réserve adaptée
    const st = G.S.blds.filter(b => b.level >= 1 && B[b.type].store && B[b.type].store.includes(ud.carry)); const d = doorOf(st.length ? pick1(st) : townhall());
    if (d && goTo(a, d.x, d.z, d.face)) { a.onArrive = () => { a.wait = 1.2; ud.setLoad(null); }; return; } ud.setLoad(null);
  }
  const pr_ = G.S.blds.filter(b => b.level >= 1 && B[b.type].prod); const go = pr_.length && Math.random() < .75 ? pick1(pr_) : pick1(G.S.blds.filter(b => b.level >= 1));
  const d = doorOf(go); a.wait = 1.5 + Math.random() * 3;
  if (d && goTo(a, d.x, d.z, d.face)) a.onArrive = () => { a.wait = 2 + Math.random() * 2.5; if (B[go.type].prod && go.level >= 1) ud.setLoad(B[go.type].prod.res); };
}
function builderThink(a, dt) {
  const ups = allUps(); if (a.job && !ups.some(u => jobKey(u) === a.job)) { a.job = null; a.obj.userData.work = false; a.path = []; a.wait = 1; }
  if (!a.job) {
    const u = ups.find(u => !LIFE.builders.some(b => b.job === jobKey(u)));
    if (u) {
      a.job = jobKey(u); let d;
      if (u.kind === 'bld') d = doorOf(u.obj); else d = u.kind === 'walls' ? { x: -HALF + 4.4, z: HALF - 4.4, face: -Math.PI / 4 } : { x: 2.4, z: HALF - .3, face: 0 };
      a.obj.userData.work = false; if (d && goTo(a, d.x, d.z, d.face)) a.onArrive = () => { if (a.job) a.obj.userData.work = true; }; return;
    }
    if (a.path.length) return; a.wait -= dt; if (a.wait > 0) return; a.face = null; const h = doorOf(townhall()) || { x: 0, z: 5 };
    goTo(a, h.x + (Math.random() - .5) * 7, h.z + Math.random() * 4); a.wait = 3 + Math.random() * 6;
  } else if (!a.path.length && !a.obj.userData.work) a.obj.userData.work = true;
}
const jobKey = u => u.kind === 'bld' ? 'b' + u.id : u.kind;

/* ---------------- sentinelles sur le chemin de ronde ---------------- */
function guardCount() { return Math.min(8, 2 + Math.floor((G.S.walls.level - 1) * .6)); }
function syncGuards() {
  for (const g of LIFE.guards) killActor(g); LIFE.guards = []; const n = guardCount();
  // un tronçon entre deux tours pour chacun : [côté, début, fin], les plus visibles d'abord
  const L = WC - WCUT - 1.9, D = WCUT * .7071 - 1.9, seg = [[6, -D, D], [3, -L, L], [5, -D, D], [0, -L, L], [2, -L, L], [4, -D, D], [7, -D, D], [1, 4.2, L + .2]];
  for (let k = 0; k < Math.min(n, seg.length); k++) {
    const a = mkActor(k % 2 ? 'archer' : 'knight', undefined, 0, 0); a.obj.scale.setScalar(1.6); a.spd = .95; a.seg = seg[k]; a.u = seg[k][1] + Math.random() * (seg[k][2] - seg[k][1]); a.dir = Math.random() < .5 ? 1 : -1; a.wait = 0; LIFE.guards.push(a);
  }
}
function guardStep(a, dt, t) {
  const [s, lo, hi] = a.seg, o = a.obj; if (a.wait > 0) a.wait -= dt; else { a.u += a.dir * a.spd * dt; if (a.u > hi || a.u < lo) { a.u = clamp(a.u, lo, hi); a.dir *= -1; a.wait = 2 + Math.random() * 4; } else if (Math.random() < dt * .04) a.wait = 3 + Math.random() * 3; }
  const [x, z] = sideXZ(s, a.u, -.08), [nx, nz] = SIDE_N[s]; o.position.set(x, W.wallH + .05, z); const mv = a.wait <= 0;
  const out = sideAng(s), al = Math.atan2(nz * a.dir, -nx * a.dir);
  turnTo(o, mv ? al : out, dt, 6); o.userData.update(t, mv, dt); o.visible = !W.wallPop;
}

/* ---------------- boucle ---------------- */
LIFE.update = function (dt, t) {
  LIFE.folkT -= dt; if (LIFE.folkT <= 0) { LIFE.folkT = 2; syncFolk(); }
  for (const a of G.troops) { if (a.marching && !a.outside && a.path.length && a.obj.position.z > HALF - 2.1 && Math.abs(a.obj.position.x) < 1.6) { a.outside = true; a.marching = false; } stepActor(a, dt, t); }
  if (G.troops.some(a => a.dead)) G.troops = G.troops.filter(a => { if (a.dead) killActor(a); return !a.dead; });
  drillUpdate(dt, t);
  for (const a of LIFE.folk) { folkThink(a, dt); stepActor(a, dt, t); }
  for (const a of LIFE.builders) { builderThink(a, dt); stepActor(a, dt, t); }
  for (const a of LIFE.guards) guardStep(a, dt, t);
  crowd([...G.troops, ...LIFE.folk, ...LIFE.builders], dt);
};
