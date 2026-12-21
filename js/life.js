'use strict';
/* ============================================================
   VIE DU DOMAINE : trajets, troupes, habitants, ouvriers,
   sentinelles sur les remparts et patrouilles hors des murs
   ============================================================ */
const LIFE = { folk: [], builders: [], guards: [], order: {}, folkT: 0 };
const U_SIZE = { knight: 1.9, archer: 1.9, cavalry: 1.6, ballista: 1.45, folk: 1.75 };
const U_SPEED = { knight: 1.2, archer: 1.2, cavalry: 2.1, ballista: .75, folk: 1.15 };
const U_SHOW = { knight: 6, cavalry: 4, archer: 6, ballista: 2 };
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
  const a_ = { obj }; a_.big = null; shadowLOD(a_, W.view.dist < 34);
  return { type, obj, path: [], moving: false, wait: Math.random() * 3, delay: 0, spd: U_SPEED[type], r: U_RAD[type] };
}
LIFE.all = () => [...G.troops, ...LIFE.folk, ...LIFE.builders, ...LIFE.guards];
/* de loin, seule la plus grosse pièce (le torse) projette une ombre */
function shadowLOD(a, near) {
  let big = null, bn = 0; a.obj.traverse(o => { if (o.isMesh && o.material.visible !== false) { o.castShadow = near; const n = o.geometry.attributes.position.count; if (n > bn) { bn = n; big = o; } } }); if (big) big.castShadow = true;
}
const groundY = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 18 ? hAt(x, z) : 0;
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

/* ---------------- troupes ---------------- */
function homeOf(type) {
  const b = G.S.blds.find(x => x.type === UNITS[type].bld && x.level >= 1) || G.S.blds.find(x => x.type === 'barracks' && x.level >= 1);
  const d = b && doorOf(b); return d || { x: 0, z: 6 };
}
const away = () => !!(G.S.patrol && !G.S.patrol.back);
function syncTroops() {
  G.troopDirty = false;
  for (const u in UNITS) {
    const want = Math.min(G.S.units[u] || 0, U_SHOW[u]); const have = G.troops.filter(t => t.type === u);
    while (have.length > want) { const t = have.pop(); killActor(t); G.troops.splice(G.troops.indexOf(t), 1); }
    while (have.length < want) {
      const h = homeOf(u), a = mkActor(u, undefined, h.x + (Math.random() - .5) * .6, h.z + (Math.random() - .5) * .6);
      addPick(a.obj, .9, 1.1, .9, 0, 0, 0, { kind: 'unit', u }); G.troops.push(a); have.push(a); a.wait = .3;
      if (away() && !G.freshTroop) { a.gone = true; a.obj.visible = false; }
    }
  }
  G.freshTroop = false; if (G.S.stance === 'rally') rally();
}
/* rangs serrés sur l'allée, entre l'hôtel de ville et la porte */
const RANK = ['knight', 'archer', 'cavalry', 'ballista'];
function rallySlots() {
  const out = []; let z = 11.9;
  for (const u of RANK) {
    const l = G.troops.filter(t => t.type === u && !t.gone); if (!l.length) continue;
    const per = u === 'ballista' || u === 'cavalry' ? 2 : 3, gap = u === 'ballista' ? 2.2 : u === 'cavalry' ? 1.6 : .98, w = u === 'ballista' ? 1.55 : u === 'cavalry' ? 1.3 : .95;
    l.forEach((t, k) => { const row = k / per | 0, n = Math.min(per, l.length - row * per), c = k % per; out.push([t, (c - (n - 1) / 2) * w, z - row * gap]); });
    z -= Math.ceil(l.length / per) * gap + .35;
  }
  return out;
}
function rally() { for (const [t, x, z] of rallySlots()) { if (t.marching) continue; t.lock = false; if (Math.hypot(t.obj.position.x - x, t.obj.position.z - z) > .15) { goTo(t, x, z, 0); t.onArrive = a => { a.lock = true; }; } else t.face = 0; } }
function setStance(s) {
  if (away()) { UI.toast('Tes troupes sont en patrouille.'); return; }
  G.S.stance = s; LIFE.order = {}; for (const t of G.troops) { t.lock = false; t.face = null; t.wait = Math.random() * 1.5; }
  if (s === 'rally') { rally(); UI.toast('Rassemblement devant l\'hôtel de ville !', 'good'); } else UI.toast('Rompez les rangs : quartier libre.', 'good'); save();
}
/* le joueur envoie un type de troupe à un endroit précis */
function sendUnits(u, x, z) {
  if (away()) { UI.toast('Tes troupes sont en patrouille.'); return; }
  const l = G.troops.filter(t => t.type === u && !t.gone); if (!l.length) return; if (l.some(t => t.marching)) { UI.toast('Ils sont encore en marche.'); return; }
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF + .4) { UI.toast('Choisis un endroit à l\'intérieur des remparts.'); return; }
  G.S.stance = 'free'; LIFE.order[u] = { x, z }; const per = Math.ceil(Math.sqrt(l.length)), w = U_RAD[u] * 2.3; let ok = 0;
  l.forEach((t, k) => { t.lock = false; const tx = x + (k % per - (per - 1) / 2) * w, tz = z + ((k / per | 0) - (per - 1) / 2) * w; const p = freeAt(tx, tz) ? [tx, tz] : [x, z]; if (goTo(t, p[0], p[1], null)) { ok++; t.wait = 25 + Math.random() * 10; } });
  if (ok) G.fx.ring(x, z, 0x8fd0ff); else UI.toast('Impossible d\'y aller.');
}
function troopThink(a, dt) {
  if (a.gone || a.outside || a.path.length || a.delay > 0) return;
  if (G.S.stance === 'rally') return;
  a.wait -= dt; if (a.wait > 0) return; a.face = null;
  const h = LIFE.order[a.type] || homeOf(a.type), R = a.type === 'cavalry' ? 6 : a.type === 'ballista' ? 2.5 : 4;
  for (let k = 0; k < 10; k++) { const x = h.x + (Math.random() - .5) * 2 * R, z = h.z + (Math.random() - .5) * 2 * R; if (freeAt(x, z) && goTo(a, x, z)) break; }
  a.wait = (a.type === 'ballista' ? 9 : 4) + Math.random() * 7;
}

/* ---------------- patrouilles hors des murs ---------------- */
const lane = (k) => ((k % 3) - 1) * .55;
function patrolOut() {
  const S = rallySlots(); S.forEach(([t], k) => {
    const wide = t.type === 'ballista' || t.type === 'cavalry' ? 0 : lane(k); t.lock = false; const inner = t.obj.position.z > WC - 1.5 ? [] : findPath(t.obj.position.x, t.obj.position.z, wide, 13.6) || [];
    t.path = [...inner, { x: wide, z: WC + 3 }, ...PATROL_WAY.map(p => ({ x: p[0] + wide, z: p[1] }))]; t.outside = false; t.delay = k * .45; t.face = null; t.marching = true;
    t.onArrive = a => { a.gone = true; a.marching = false; a.obj.visible = false; };
  });
}
function patrolIn() {
  const e = PATROL_WAY[PATROL_WAY.length - 1]; let k = 0;
  for (const t of G.troops) {
    if (!t.gone && !t.marching) continue; const x = t.type === 'ballista' || t.type === 'cavalry' ? 0 : lane(k);
    if (t.gone) { t.obj.position.set(e[0] + x, groundY(e[0], e[1]), e[1]); t.path = [...PATROL_WAY].reverse().slice(1).map(p => ({ x: p[0] + x, z: p[1] })); t.delay = k * .6; }
    else { const pz = t.obj.position.z; t.path = pz > WC ? PATROL_WAY.filter(p => p[1] < pz).reverse().map(p => ({ x: p[0] + x, z: p[1] })) : []; if (pz < WC - 1) { t.outside = false; t.marching = false; t.path = []; t.onArrive = null; k++; continue; } }
    t.path.push({ x, z: WC + 3 }, { x, z: 13 }); t.gone = false; t.marching = true; t.outside = true; t.obj.visible = true;
    t.onArrive = a => { a.outside = false; a.marching = false; a.wait = .5; if (G.S.stance === 'rally') rally(); }; k++;
  }
}

/* ---------------- habitants : ils portent les récoltes aux réserves ---------------- */
function syncFolk() {
  const n = G.S.blds.filter(b => b.level >= 1 && !B[b.type].decor).length, want = Math.min(7, 1 + Math.floor(n * .6));
  while (LIFE.folk.length > want) killActor(LIFE.folk.pop());
  while (LIFE.folk.length < want) { const d = doorOf(townhall()) || { x: 0, z: 5 }; const a = mkActor('folk', { look: LIFE.folk.length % FOLK.length }, d.x, d.z); a.wait = LIFE.folk.length * 1.2; LIFE.folk.push(a); }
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
      if (u.kind === 'bld') d = doorOf(u.obj); else d = u.kind === 'walls' ? { x: -9, z: 14.9, face: 0 } : { x: 2.4, z: 14.7, face: 0 };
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
  for (const g of LIFE.guards) killActor(g); LIFE.guards = []; const n = guardCount(), mid = W.wallTier >= 1 ? 2.2 : 0;
  // tronçons entre deux tours : [côté, début, fin]
  const seg = mid ? [[1, -13.6, -4.4], [3, 2.2, 13.6], [0, 2.2, 13.6], [2, -13.6, -2.2], [1, 4.4, 13.6], [2, 2.2, 13.6], [0, -13.6, -2.2], [3, -13.6, -2.2]] : [[1, -13.6, -4.4], [0, -13.4, 13.4], [2, -13.4, 13.4], [3, -13.4, 13.4], [1, 4.4, 13.6]];
  for (let k = 0; k < Math.min(n, seg.length); k++) {
    const a = mkActor(k % 2 ? 'archer' : 'knight', undefined, 0, 0); a.obj.scale.setScalar(1.6); a.spd = .95; a.seg = seg[k]; a.u = seg[k][1] + Math.random() * (seg[k][2] - seg[k][1]); a.dir = Math.random() < .5 ? 1 : -1; a.wait = 0; LIFE.guards.push(a);
  }
}
function guardStep(a, dt, t) {
  const [s, lo, hi] = a.seg, o = a.obj; if (a.wait > 0) a.wait -= dt; else { a.u += a.dir * a.spd * dt; if (a.u > hi || a.u < lo) { a.u = clamp(a.u, lo, hi); a.dir *= -1; a.wait = 2 + Math.random() * 4; } else if (Math.random() < dt * .04) a.wait = 3 + Math.random() * 3; }
  const [x, z] = sideXZ(s, a.u, -OUT[s] * .08); o.position.set(x, W.wallH + .05, z); const mv = a.wait <= 0;
  const out = s === 0 ? Math.PI : s === 1 ? 0 : s === 2 ? Math.PI / 2 : -Math.PI / 2, al = s < 2 ? (a.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (a.dir > 0 ? 0 : Math.PI);
  turnTo(o, mv ? al : out, dt, 6); o.userData.update(t, mv, dt); o.visible = !W.wallPop;
}

/* ---------------- boucle ---------------- */
LIFE.update = function (dt, t) {
  if (G.troopDirty) syncTroops();
  LIFE.folkT -= dt; if (LIFE.folkT <= 0) { LIFE.folkT = 2; syncFolk(); }
  for (const a of G.troops) { if (a.marching && !a.outside && a.path.length && a.obj.position.z > 12.9 && Math.abs(a.obj.position.x) < 1.6) a.outside = true; troopThink(a, dt); if (!a.gone) stepActor(a, dt, t); }
  for (const a of LIFE.folk) { folkThink(a, dt); stepActor(a, dt, t); }
  for (const a of LIFE.builders) { builderThink(a, dt); stepActor(a, dt, t); }
  for (const a of LIFE.guards) guardStep(a, dt, t);
  crowd([...G.troops, ...LIFE.folk, ...LIFE.builders], dt);
};
