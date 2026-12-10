'use strict';
/* ============================================================
   LOGIQUE DU JEU : état, économie, chantiers, entraînement
   ============================================================ */
const SAVE_KEY = 'rempart-save-v1';
const G = {
  S: null, hold: {}, occ: new Int32Array(GRID * GRID), sel: null, mode: 'idle', place: null,
  troops: [], proj: [], emit: [], lastTick: Date.now(), t: 0, dirty: false
};

function newState() {
  return {
    v: 1, res: { stone: 0, wood: 0, wheat: 0, gold: 0 }, nextId: 2,
    blds: [{ id: 1, type: 'townhall', i: 13, j: 13, level: 1, up: null, stored: 0, q: [] }],
    walls: { level: 1, up: null }, gate: { level: 1, up: null },
    units: { knight: 0, cavalry: 0, archer: 0, ballista: 0 }, saved: Date.now(), best: 1
  };
}

/* ---------------- accès aux entités ---------------- */
function getEnt(ref) {
  if (!ref) return null;
  if (ref.kind === 'bld') { const b = G.S.blds.find(x => x.id === ref.id); return b ? { kind: 'bld', obj: b, d: B[b.type], ref } : null; }
  if (ref.kind === 'walls') return { kind: 'walls', obj: G.S.walls, d: SPECIAL.walls, ref };
  if (ref.kind === 'gate') return { kind: 'gate', obj: G.S.gate, d: SPECIAL.gate, ref };
  return null;
}
function hdvLevel() { return G.S.blds.find(b => b.type === 'townhall').level; }
function townhall() { return G.S.blds.find(b => b.type === 'townhall'); }
function allUps() {
  const out = [];
  G.S.blds.forEach(b => { if (b.up) out.push({ kind: 'bld', id: b.id, obj: b }); });
  if (G.S.walls.up) out.push({ kind: 'walls', obj: G.S.walls }); if (G.S.gate.up) out.push({ kind: 'gate', obj: G.S.gate });
  return out;
}
function workersBusy() { return allUps().length; }
const WORKERS = 2;
function countOf(type) { return G.S.blds.filter(b => b.type === type).length; }
function maxLevelFor(ent) {
  if (ent.d.id === 'townhall') return MAX_HDV;
  return Math.min(hdvLevel(), ent.d.maxLevel || MAX_HDV);
}

/* ---------------- ressources ---------------- */
function capacity(res) {
  let c = hdvCap(hdvLevel());
  for (const b of G.S.blds) {
    const d = B[b.type]; if (b.level >= 1 && d.store && d.store.includes(res)) c += storeCap(b.level);
  }
  return c;
}
function canAfford(cost) { return Object.keys(cost).every(r => G.S.res[r] >= cost[r]); }
function pay(cost) { for (const r in cost) G.S.res[r] -= cost[r]; }
function housing() {
  let cap = 0; for (const b of G.S.blds) if (b.type === 'barracks' && b.level >= 1) cap += housingCap(b.level);
  let used = 0; for (const u in G.S.units) used += G.S.units[u] * UNITS[u].space;
  for (const b of G.S.blds) for (const q of b.q || []) used += UNITS[q.u].space;
  return { cap, used };
}

/* ---------------- grille ---------------- */
function rebuildOcc() {
  G.occ.fill(0);
  for (let j = 18; j < GRID; j++) for (let i = 14; i <= 16; i++) G.occ[j * GRID + i] = -1;
  for (const b of G.S.blds) { const s = B[b.type].size; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) G.occ[(b.j + y) * GRID + b.i + x] = b.id; }
}
/* les défenses se posent toujours collées au rempart (bord de la grille) */
const isDef = d => d.cat === 'def';
function onWall(d, i, j) { return i === 0 || j === 0 || i + d.size === GRID || j + d.size === GRID; }
function snapWall(d, i, j) {
  const e = [[i, 0], [GRID - d.size - i, 1], [j, 2], [GRID - d.size - j, 3]].sort((a, b) => a[0] - b[0])[0][1];
  if (e === 0) i = 0; else if (e === 1) i = GRID - d.size; else if (e === 2) j = 0; else j = GRID - d.size;
  return [i, j];
}
function wallYaw(d, i, j) { // la défense regarde vers l'extérieur
  if (j + d.size === GRID) return 0; if (j === 0) return Math.PI;
  if (i === 0) return -Math.PI / 2; if (i + d.size === GRID) return Math.PI / 2; return 0;
}
function canPlace(d, i, j, ignoreId) {
  if (i < 0 || j < 0 || i + d.size > GRID || j + d.size > GRID) return false;
  if (isDef(d) && !onWall(d, i, j)) return false;
  for (let y = 0; y < d.size; y++) for (let x = 0; x < d.size; x++) { const o = G.occ[(j + y) * GRID + i + x]; if (o && o !== ignoreId) return false; }
  return true;
}
function findFree(d, ci, cj) {
  if (isDef(d)) {
    const c = []; const m = GRID - d.size;
    for (let k = 0; k <= m; k++) c.push([k, 0], [k, m], [0, k], [m, k]);
    c.sort((a, b) => Math.hypot(a[0] - ci, a[1] - cj) - Math.hypot(b[0] - ci, b[1] - cj));
    for (const [i, j] of c) if (canPlace(d, i, j, G.place && G.place.moving)) return [i, j];
    return snapWall(d, ci, cj);
  }
  for (let r = 0; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    if (canPlace(d, ci + di, cj + dj, G.place && G.place.moving)) return [ci + di, cj + dj];
  }
  return [ci, cj];
}

/* ---------------- visuels des bâtiments ---------------- */
function placeHolder(h, b) { const d = B[b.type]; const p = bPos(b.i, b.j, d.size); h.position.set(p.x, 0, p.z); h.rotation.y = 0;
  if (isDef(d) && onWall(d, b.i, b.j)) { const a = h.rotation.y = wallYaw(d, b.i, b.j); h.position.x += Math.sin(a) * .3; h.position.z += Math.cos(a) * .3; } }
function spawnVisual(b) {
  const h = W.makeBuilding(b.type, b.level, { id: b.id });
  placeHolder(h, b); W.scene.add(h); G.hold[b.id] = h; refreshVisualState(b); return h;
}
function rebuildVisual(b) {
  const old = G.hold[b.id]; if (old) { dropPicks(old); W.scene.remove(old); }
  spawnVisual(b);
}
function refreshVisualState(b) {
  const h = G.hold[b.id]; if (!h) return;
  const d = B[b.type];
  if (b.up) W.setConstruction(h, d, 1 - Math.max(0, b.up.end - Date.now()) / (b.up.total * 1000), b.level === 0);
  else W.clearConstruction(h);
  h.userData.model.visible = true;
}
function collectEmitters() {
  G.emit = [];
  for (const b of G.S.blds) {
    const h = G.hold[b.id]; if (!h || !h.userData.smoke || b.level < 1) continue;
    for (const s of h.userData.smoke) G.emit.push({ x: h.position.x + s[0], y: s[1], z: h.position.z + s[2] });
  }
}

/* ---------------- construire / améliorer ---------------- */
function upInfo(ent) {
  const L = ent.obj.level, next = L + 1;
  const info = { next, cost: {}, dur: 0, ok: false, reason: '' };
  if (ent.obj.up) { info.reason = 'busy'; return info; }
  if (L >= (ent.d.maxLevel || MAX_HDV) || (ent.d.id === 'townhall' && L >= MAX_HDV)) { info.reason = 'max'; return info; }
  if (ent.d.id !== 'townhall' && next > hdvLevel()) { info.reason = 'hdv'; return info; }
  info.cost = ent.d.id === 'townhall' ? hdvCost(L) : costFor(ent.d, next);
  info.dur = durFor(ent.d, next);
  if (workersBusy() >= WORKERS) { info.reason = 'workers'; return info; }
  if (!canAfford(info.cost)) { info.reason = 'afford'; return info; }
  info.ok = true; return info;
}
function startUpgrade(ref) {
  const ent = getEnt(ref); if (!ent) return false;
  const info = upInfo(ent);
  if (!info.ok) { UI.toast(upReasonText(info, ent)); return false; }
  pay(info.cost);
  ent.obj.up = { to: info.next, start: Date.now(), end: Date.now() + info.dur * 1000, total: info.dur, cost: info.cost };
  if (ent.kind === 'bld') refreshVisualState(ent.obj);
  save(); UI.refresh(); return true;
}
function upReasonText(info, ent) {
  switch (info.reason) {
    case 'workers': return 'Tes 2 ouvriers sont déjà occupés.';
    case 'afford': return 'Pas assez de ressources.';
    case 'hdv': return "Améliore d'abord l'hôtel de ville au niveau " + info.next + '.';
    case 'max': return 'Niveau maximum atteint.';
    default: return '';
  }
}
function startBuild(type, i, j) {
  const d = B[type];
  if (hdvLevel() < d.hdv) { UI.toast("Débloqué à l'hôtel de ville niveau " + d.hdv + '.'); return false; }
  if (countOf(type) >= countAllowed(d, hdvLevel())) { UI.toast('Nombre maximum atteint pour ce niveau.'); return false; }
  const cost = costFor(d, 1);
  if (workersBusy() >= WORKERS) { UI.toast('Tes 2 ouvriers sont déjà occupés.'); return false; }
  if (!canAfford(cost)) { UI.toast('Pas assez de ressources.'); return false; }
  if (!canPlace(d, i, j)) { UI.toast(isDef(d) && !onWall(d, i, j) ? 'Les défenses se posent collées au rempart.' : 'Emplacement occupé.'); return false; }
  pay(cost);
  const dur = durFor(d, 1);
  const b = { id: G.S.nextId++, type, i, j, level: 0, up: { to: 1, start: Date.now(), end: Date.now() + dur * 1000, total: dur, cost }, stored: 0, q: [] };
  G.S.blds.push(b); rebuildOcc(); spawnVisual(b); save(); UI.refresh();
  return b;
}
function finishCost(ent) {
  const up = ent.obj.up; if (!up) return {};
  const frac = Math.max(0, up.end - Date.now()) / 1000 / up.total;
  const base = Object.keys(up.cost).length ? up.cost : { stone: 60 };
  const o = {}; for (const r in base) o[r] = Math.max(1, Math.ceil(base[r] * 2.5 * frac)); return o;
}
function finishNow(ref) {
  const ent = getEnt(ref); if (!ent || !ent.obj.up) return;
  const c = finishCost(ent); if (!canAfford(c)) { UI.toast('Pas assez de ressources pour terminer maintenant.'); return; }
  pay(c); ent.obj.up.end = Date.now(); tick(0); save(); UI.refresh();
}
function completeUp(ent) {
  const o = ent.obj, up = o.up; o.level = up.to; o.up = null;
  if (ent.kind === 'bld') {
    const b = o; rebuildVisual(b); rebuildOcc(); collectEmitters();
    G.fx && G.fx.puff(G.hold[b.id].position.x, 1.2, G.hold[b.id].position.z, 7);
    if (b.type === 'townhall') onHdvUp(b.level);
    UI.toast(B[b.type].name + ' : niveau ' + b.level + ' terminé !', 'good');
  } else {
    if (ent.kind === 'walls') W.buildWalls(o.level); else W.buildGate(o.level);
    UI.toast((ent.kind === 'walls' ? 'Remparts' : 'Porte renforcée') + ' : niveau ' + o.level + ' terminé !', 'good');
  }
  if (ent.kind === 'bld' && (ent.obj.type === 'townhall')) { /* refonte des murs inutile */ }
  UI.refresh(); save();
}
function onHdvUp(level) {
  G.S.best = Math.max(G.S.best, level);
  UI.showUnlock(level);
}

/* ---------------- entraînement ---------------- */
function queueUnit(bid, u) {
  const b = G.S.blds.find(x => x.id === bid); const d = B[b.type]; const U = UNITS[u];
  if (!b || b.level < 1 || b.up && b.level === 0) return;
  const h = housing();
  if (h.cap === 0) { UI.toast("Construis une caserne pour loger tes troupes."); return; }
  if (h.used + U.space > h.cap) { UI.toast("Plus de place dans les casernes."); return; }
  if (b.q.length >= 5) { UI.toast("File d'entraînement pleine (5 maximum)."); return; }
  if (!canAfford(U.cost)) { UI.toast('Pas assez de ressources.'); return; }
  pay(U.cost); const now = Date.now();
  b.q.push({ u, end: b.q.length ? null : now + U.time * 1000 });
  save(); UI.refresh();
}
function tickQueues(now) {
  for (const b of G.S.blds) {
    while (b.q && b.q.length && b.q[0].end && now >= b.q[0].end) {
      const q = b.q.shift(); G.S.units[q.u]++; G.troopDirty = true;
      if (b.q.length) b.q[0].end = q.end + UNITS[b.q[0].u].time * 1000;
      UI.toast(UNITS[q.u].name + ' entraîné.', 'good');
      UI.refresh();
    }
  }
}

/* ---------------- boucle d'état ---------------- */
function tick(dt) {
  const now = Date.now();
  for (const ref of allUps()) {
    const ent = getEnt(ref.kind === 'bld' ? { kind: 'bld', id: ref.id } : { kind: ref.kind });
    if (ent.obj.up && now >= ent.obj.up.end) completeUp(ent);
    else if (ent.kind === 'bld') refreshVisualState(ent.obj);
  }
  for (const b of G.S.blds) {
    const d = B[b.type];
    if (d.prod && b.level >= 1) b.stored = Math.min(prodCap(d, b.level), b.stored + prodRate(d, b.level) * dt);
  }
  tickQueues(now);
}
function collect(id) {
  const b = G.S.blds.find(x => x.id === id); if (!b) return;
  const d = B[b.type]; if (!d.prod) return;
  const r = d.prod.res; const room = capacity(r) - G.S.res[r];
  const n = Math.floor(Math.min(b.stored, Math.max(0, room)));
  if (n <= 0) { UI.toast(room <= 0 ? 'Stock plein : améliore ton stockage.' : 'Rien à récolter.'); return; }
  b.stored -= n; G.S.res[r] += n; UI.floatText('+' + n, r, id); UI.refresh(); G.dirty = true;
}

/* ---------------- sauvegarde ---------------- */
function save() {
  G.S.saved = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.S)); } catch (e) { }
}
function loadSave(data) {
  try {
    const raw = data && data.v ? data : JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && raw.v === 1 && raw.blds && raw.blds.some(b => b.type === 'townhall')) { raw.blds = raw.blds.filter(b => B[b.type]); return raw; }
  } catch (e) { }
  return null;
}
function resetGame() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
  location.reload();
}

/* ---------------- placement ---------------- */
let gridLines = null;
function ensureGrid() {
  if (gridLines) return gridLines;
  const P = [];
  for (let k = 0; k <= GRID; k++) {
    const v = k - HALF - .5;
    P.push(-HALF - .5, .05, v, HALF + .5, .05, v, v, .05, -HALF - .5, v, .05, HALF + .5);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  gridLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22 }));
  gridLines.visible = false; W.scene.add(gridLines); return gridLines;
}
function startPlace(type, movingId) {
  UI.closeAll();
  const d = B[type]; const mv = movingId ? G.S.blds.find(b => b.id === movingId) : null;
  const ghost = W.makeBuilding(type, mv ? Math.max(1, mv.level) : 1, null); dropPicks(ghost);
  ghost.userData.model.traverse(o => { if (o.isMesh && o.material && !o.userData.keep) { o.castShadow = false; } });
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(d.size, d.size), new THREE.MeshBasicMaterial({ color: 0x57d36b, transparent: true, opacity: .5, depthWrite: false }));
  tile.rotation.x = -Math.PI / 2; tile.position.y = .06; ghost.add(tile);
  W.scene.add(ghost); ensureGrid().visible = true;
  const c = W.groundAt(VP.w / 2, VP.h * .5) || new THREE.Vector3(0, 0, 4);
  const ci = Math.round(c.x + HALF - (d.size - 1) / 2), cj = Math.round(c.z + HALF - (d.size - 1) / 2);
  const start = mv ? [mv.i, mv.j] : findFree(d, clamp(ci, 0, GRID - d.size), clamp(cj, 0, GRID - d.size));
  G.place = { type, d, ghost, tile, i: start[0], j: start[1], moving: movingId || 0, valid: true };
  G.mode = 'place'; updateGhost(); UI.showPlaceBar();
}
function updateGhost() {
  const p = G.place; if (!p) return;
  const pos = bPos(p.i, p.j, p.d.size); p.ghost.position.set(pos.x, 0, pos.z);
  p.ghost.rotation.y = isDef(p.d) ? wallYaw(p.d, p.i, p.j) : 0;
  if (isDef(p.d)) { p.ghost.position.x += Math.sin(p.ghost.rotation.y) * .3; p.ghost.position.z += Math.cos(p.ghost.rotation.y) * .3; }
  p.tile.position.z = isDef(p.d) ? -.3 : 0;
  p.valid = canPlace(p.d, p.i, p.j, p.moving);
  p.tile.material.color.setHex(p.valid ? 0x57d36b : 0xe0453a);
  UI.updatePlaceBar();
}
function moveGhostTo(px, py) {
  const p = G.place; if (!p) return;
  const g = W.groundAt(px, py); if (!g) return;
  let i = clamp(Math.round(g.x + HALF - (p.d.size - 1) / 2), 0, GRID - p.d.size), j = clamp(Math.round(g.z + HALF - (p.d.size - 1) / 2), 0, GRID - p.d.size);
  if (isDef(p.d)) [i, j] = snapWall(p.d, i, j);
  if (i !== p.i || j !== p.j) { p.i = i; p.j = j; updateGhost(); }
}
function endPlace() {
  const p = G.place; if (!p) return;
  W.scene.remove(p.ghost); gridLines.visible = false; G.place = null; G.mode = 'idle'; UI.hidePlaceBar();
}
function confirmPlace() {
  const p = G.place; if (!p) return;
  if (!p.valid) { UI.toast(isDef(p.d) && !onWall(p.d, p.i, p.j) ? 'Les défenses se posent collées au rempart.' : p.moving ? 'Emplacement occupé.' : 'Emplacement occupé : déplace le bâtiment.'); return; }
  if (p.moving) {
    const b = G.S.blds.find(x => x.id === p.moving); b.i = p.i; b.j = p.j; rebuildOcc(); placeHolder(G.hold[b.id], b); collectEmitters();
    endPlace(); save(); UI.refresh(); select({ kind: 'bld', id: b.id }); return;
  }
  const b = startBuild(p.type, p.i, p.j);
  if (b) { endPlace(); select({ kind: 'bld', id: b.id }); }
}

/* ---------------- sélection ---------------- */
let selMesh = null;
function select(ref) {
  G.sel = ref;
  if (selMesh) { W.scene.remove(selMesh); selMesh = null; }
  if (ref && ref.kind === 'bld') {
    const b = G.S.blds.find(x => x.id === ref.id); if (!b) return; const s = B[b.type].size, p = bPos(b.i, b.j, s);
    const g = new THREE.Group();
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(s + .3, s + .3), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: .28, depthWrite: false })); pl.rotation.x = -Math.PI / 2; pl.position.y = .07; g.add(pl);
    const h = (s + .3) / 2, pts = [new THREE.Vector3(-h, .08, -h), new THREE.Vector3(h, .08, -h), new THREE.Vector3(h, .08, h), new THREE.Vector3(-h, .08, h)];
    g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffe08a })));
    g.position.set(p.x, 0, p.z); W.scene.add(g); selMesh = g;
  }
  UI.openSheet(ref);
}
function deselect() { G.sel = null; if (selMesh) { W.scene.remove(selMesh); selMesh = null; } UI.closeSheet(); }

/* ---------------- troupes dans la base ---------------- */
function homePoint() {
  const b = G.S.blds.find(x => x.type === 'barracks' && x.level >= 1);
  if (b) { const p = bPos(b.i, b.j, 4); return { x: p.x, z: p.z + 2.9 }; }
  return { x: 0, z: 6 };
}
function cellFree(x, z) {
  const i = Math.round(x + HALF), j = Math.round(z + HALF);
  if (i < 1 || j < 1 || i > GRID - 2 || j > GRID - 2) return false;
  return G.occ[j * GRID + i] === 0;
}
function syncTroops() {
  G.troopDirty = false;
  const want = {}; for (const u in G.S.units) want[u] = Math.min(G.S.units[u], 5);
  for (const u in want) {
    let have = G.troops.filter(t => t.type === u);
    while (have.length > want[u]) { const t = have.pop(); W.scene.remove(t.obj); G.troops.splice(G.troops.indexOf(t), 1); }
    while (have.length < want[u]) {
      const obj = makeUnit(u); const hp = homePoint();
      let x = hp.x, z = hp.z, tries = 0;
      do { x = hp.x + (Math.random() - .5) * 6; z = hp.z + (Math.random() - .5) * 3; tries++; } while (!cellFree(x, z) && tries < 20);
      obj.position.set(x, 0, z); obj.scale.multiplyScalar(u === 'ballista' ? 1.1 : 1.15);
      W.scene.add(obj); const t = { type: u, obj, tx: x, tz: z, wait: Math.random() * 3, moving: false }; G.troops.push(t); have.push(t);
    }
  }
}
function updateTroops(dt, t) {
  for (const tr of G.troops) {
    const o = tr.obj; const speed = tr.type === 'cavalry' ? 1.1 : tr.type === 'ballista' ? .35 : .55;
    const dx = tr.tx - o.position.x, dz = tr.tz - o.position.z, d = Math.hypot(dx, dz);
    if (d > .06 && tr.type !== 'ballista' || (tr.type === 'ballista' && d > .1)) {
      tr.moving = true; const s = Math.min(d, speed * dt);
      o.position.x += dx / d * s; o.position.z += dz / d * s;
      const a = Math.atan2(dx, dz); let da = a - o.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); o.rotation.y += da * Math.min(1, dt * 6);
    } else {
      tr.moving = false; tr.wait -= dt;
      if (tr.wait <= 0) {
        const hp = homePoint(); let nx, nz, k = 0;
        do { nx = hp.x + (Math.random() - .5) * 7; nz = hp.z + (Math.random() - .5) * 4; k++; } while (!cellFree(nx, nz) && k < 12);
        if (k < 12) { tr.tx = nx; tr.tz = nz; } tr.wait = 2 + Math.random() * 5;
      }
    }
    if (o.userData.update) o.userData.update(t, tr.moving, dt);
  }
}

/* ---------------- effets : tirs d'essai, poussière ---------------- */
G.fx = {
  puff(x, y, z, n) {
    for (let k = 0; k < n; k++) {
      const p = W.smoke.find(q => q.life <= 0); if (!p) return;
      p.life = p.max = 1.6 + Math.random() * .8; p.s.position.set(x + (Math.random() - .5) * 1.4, y + Math.random() * .4, z + (Math.random() - .5) * 1.4); p.s.visible = true; p.vx = (Math.random() - .5) * .3;
    }
  },
  fire(id) {
    const h = G.hold[id]; if (!h || !h.userData.fx) { UI.toast('Cette défense ne peut pas tirer.'); return; }
    const m = h.userData.muzzle; const fx = h.userData.fx;
    const mo = new THREE.Vector3(m[0], m[1], m[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.rotation.y);
    const start = new THREE.Vector3(h.position.x + mo.x, mo.y, h.position.z + mo.z);
    const out = h.rotation.y || Math.abs(h.position.x) > 13 || Math.abs(h.position.z) > 13 ? new THREE.Vector3(Math.sin(h.rotation.y), 0, Math.cos(h.rotation.y)) : new THREE.Vector3(h.position.x, 0, h.position.z).normalize(); if (out.lengthSq() < .01) out.set(0, 0, 1);
    const range = { cannon: 11, arrow: 9, bolt: 12, mortar: 8, trebuchet: 17 }[fx];
    const end = start.clone().addScaledVector(out, range); end.y = .2;
    let mesh;
    if (fx === 'arrow') { mesh = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .5, 5), mat('wood')); mesh.add(Object.assign(new THREE.Mesh(new THREE.ConeGeometry(.04, .12, 5), mat('steel')), { position: new THREE.Vector3(0, .3, 0) })); }
    else if (fx === 'bolt') { mesh = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.0, 6), mat('wood')); mesh.add(Object.assign(new THREE.Mesh(new THREE.ConeGeometry(.07, .22, 6), mat('steel')), { position: new THREE.Vector3(0, .6, 0) })); }
    else mesh = new THREE.Mesh(new THREE.SphereGeometry(fx === 'trebuchet' ? .35 : fx === 'mortar' ? .3 : .17, 12, 10), fx === 'cannon' ? mat('iron') : mat('rock'));
    mesh.castShadow = true; W.scene.add(mesh);
    const dur = { cannon: .9, arrow: 1.0, bolt: 1.0, mortar: 1.6, trebuchet: 2.2 }[fx];
    const arc = { cannon: 1.0, arrow: 2.0, bolt: 1.2, mortar: 9, trebuchet: 12 }[fx];
    G.proj.push({ mesh, start, end, t: 0, dur, arc, fx });
    G.fx.puff(start.x, start.y, start.z, fx === 'cannon' || fx === 'mortar' ? 8 : 2);
    if (h.userData.model.userData.arm) { const arm = h.userData.model.userData.arm; arm.rotation.x = .55; }
  },
  update(dt) {
    for (let i = G.proj.length - 1; i >= 0; i--) {
      const p = G.proj[i]; p.t += dt / p.dur; const k = Math.min(1, p.t);
      p.mesh.position.lerpVectors(p.start, p.end, k); p.mesh.position.y += Math.sin(k * Math.PI) * p.arc;
      const nxt = k + .02; const nx = new THREE.Vector3().lerpVectors(p.start, p.end, Math.min(1, nxt)); nx.y += Math.sin(Math.min(1, nxt) * Math.PI) * p.arc;
      const dir = nx.sub(p.mesh.position); if (dir.lengthSq() > 1e-6 && (p.fx === 'arrow' || p.fx === 'bolt')) p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      if (p.t >= 1) { W.scene.remove(p.mesh); G.fx.puff(p.end.x, .3, p.end.z, 6); G.proj.splice(i, 1); }
    }
  }
};
