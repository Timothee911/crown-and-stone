'use strict';
/* ============================================================
   LOGIQUE DU JEU : état, économie, chantiers, entraînement
   ============================================================ */
const SAVE_KEY = 'rempart-save-v1';
const G = {
  S: null, hold: {}, occ: new Int32Array(GRID * GRID), sel: null, mode: 'idle', place: null,
  troops: [], emit: [], lastTick: Date.now()
};

function newState() {
  return {
    v: 1, res: { stone: 0, wood: 0, wheat: 0, gold: 0 }, nextId: 2,
    blds: [{ id: 1, type: 'townhall', i: HALF - 2, j: HALF - 2, level: 1, up: null, stored: 0, q: [] }],
    walls: { level: 1, up: null }, gate: { level: 1, up: null },
    units: { knight: 0, cavalry: 0, archer: 0, ballista: 0 }, saved: Date.now(), best: 1, stance: 'free', patrol: null, bless: null, gateOpen: false, resets: 0, grid: GRID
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

/* ---------------- effets des bâtiments ---------------- */
const lvlSum = t => G.S.blds.reduce((a, b) => a + (b.type === t ? b.level : 0), 0);
const decorN = () => G.S.blds.filter(b => B[b.type].decor && b.level >= 1).length;
const forgeMult = () => 1 + .04 * lvlSum('forge');
const trainTime = U => Math.max(2, Math.round(U.time * (1 - Math.min(.5, .03 * lvlSum('infirmary'))) / rankMul()));
const patrolTime = k => Math.round(PATROLS[k][0] / rankMul());
const blessOn = () => !!(G.S.bless && G.S.bless.end > Date.now());
function prodMult(res) { return (1 + .02 * (G.S.walls.level - 1) + .02 * decorN() + (res === 'wheat' ? .02 * lvlSum('well') : 0)) * (blessOn() ? 1.5 : 1) * rankMul(); }
function rateOf(b, L) { const d = B[b.type]; return prodRate(d, L || Math.max(1, b.level)) * prodMult(d.prod.res); }
function unitLevel(u) { return G.S.blds.reduce((a, b) => b.type === UNITS[u].bld ? Math.max(a, b.level) : a, 1); }
function armyPower() { let p = 0; for (const u in G.S.units) p += G.S.units[u] * unitPower(UNITS[u], unitLevel(u)); return p; }
function cityPower() {
  let p = armyPower(); for (const b of G.S.blds) p += Math.round(B[b.type].size * 8 * Math.pow(b.level, 1.45));
  return p + Math.round(60 * Math.pow(G.S.walls.level, 1.45) + 40 * Math.pow(G.S.gate.level, 1.45));
}
function readyStores() { return G.S.blds.filter(b => { const d = B[b.type]; return d.prod && b.level >= 1 && !b.up && b.stored >= readyAt(b); }); }
const readyAt = b => Math.max(8, prodRate(B[b.type], b.level) * 20);
/* marché */
function trade(from, to, n) {
  const m = G.S.blds.filter(b => b.type === 'market' && b.level >= 1).reduce((a, b) => Math.max(a, b.level), 0); if (!m || from === to) return;
  n = Math.min(Math.floor(n), Math.floor(G.S.res[from])); const got = Math.min(Math.floor(n * marketRate(m)), Math.floor(capacity(to) - G.S.res[to]));
  if (n < 2) { UI.toast('Pas assez de ' + RES_NAME[from].toLowerCase() + '.'); return; } if (got < 1) { UI.toast('Stock de ' + RES_NAME[to].toLowerCase() + ' plein.'); return; }
  const pay_ = Math.min(n, Math.ceil(got / marketRate(m))); G.S.res[from] -= pay_; G.S.res[to] += got;
  UI.toast(fmtNum(pay_) + ' ' + RES_NAME[from].toLowerCase() + ' → ' + fmtNum(got) + ' ' + RES_NAME[to].toLowerCase(), 'good'); UI.pulseRes(to); save(); UI.refresh();
}
/* chapelle */
function bless() {
  const c = G.S.blds.find(b => b.type === 'chapel' && b.level >= 1), now = Date.now(); if (!c || G.S.bless && now < G.S.bless.next) return;
  G.S.bless = { end: now + blessMin(c.level) * 60000, next: now + BLESS_WAIT * 1000 }; const h = G.hold[c.id].position; G.fx.spark(h.x, 3.4, h.z, 40, 0xffe9a0, 1.4); G.fx.ring(h.x, h.z, 0xffe08a);
  UI.toast('Bénédiction : toute la production augmente de 50 % !', 'good'); save(); UI.refresh();
}
/* patrouilles : l'armée sort par la porte et rapporte du butin */
function patrolLoot(k) {
  const [s, eff] = PATROLS[k], set = availSet(hdvLevel()), tot = armyPower() * .055 * (s / 60) * eff * (1 + .05 * (G.S.gate.level - 1)), sum = set.reduce((a, r) => a + RES_W[r], 0), o = {};
  set.forEach(r => { o[r] = Math.max(1, Math.round(tot * RES_W[r] / sum)); }); return o;
}
function startPatrol(k) {
  const n = Object.values(G.S.units).reduce((a, b) => a + b, 0); if (!n) { UI.toast('Entraîne d\'abord des troupes.'); return; }
  if (G.S.patrol) { UI.toast(G.S.patrol.back ? 'Récupère d\'abord le butin à la porte.' : 'Une patrouille est déjà partie.'); return; }
  const s = patrolTime(k), now = Date.now(); patrolOut();
  G.S.patrol = { start: now, end: now + s * 1000, total: s, loot: patrolLoot(k), back: false }; UI.toast('La patrouille se met en marche.', 'good'); save(); UI.refresh();
}
function patrolReturn() {
  G.S.patrol.back = true; patrolIn(); UI.toast('Ta patrouille est de retour avec du butin !', 'good'); save(); UI.refresh();
}
function claimLoot() {
  const p = G.S.patrol; if (!p || !p.back) return; let got = false, left = false;
  for (const r in p.loot) { const n = Math.floor(Math.min(p.loot[r], Math.max(0, capacity(r) - G.S.res[r]))); if (n > 0) { G.S.res[r] += n; p.loot[r] -= n; got = true; UI.flyRes(r, W.toScreen(0, 3, WC), 5); } if (p.loot[r] > 0) left = true; else delete p.loot[r]; }
  if (left) UI.toast(got ? 'Stock plein : le reste du butin t\'attend à la porte.' : 'Stock plein : libère de la place pour le butin.'); else { G.S.patrol = null; UI.toast('Butin rangé dans tes réserves.', 'good'); }
  save(); UI.refresh();
}

/* ---------------- grille ---------------- */
function rebuildOcc() {
  G.occ.fill(0); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) if (Math.abs(i - HALF) + Math.abs(j - HALF) > CUT) G.occ[j * GRID + i] = CUT_ID; // pans coupés
  for (let j = HALF + 3; j < GRID; j++) for (let i = HALF - 1; i <= HALF + 1; i++) G.occ[j * GRID + i] = -1;
  for (const b of G.S.blds) { const s = B[b.type].size; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) G.occ[(b.j + y) * GRID + b.i + x] = b.id; }
  if (LIFE.folk) navChanged();
}
// anciennes parties : les bâtiments restés dans un angle coupé (ou superposés) sont déplacés au plus près
const CUT = 2 * HALF - 7, CUT_ID = 1e9;
function settle() {
  const all = G.S.blds, ok = all.filter(b => b.type === 'townhall'); let moved = 0;
  for (const b of all) if (b.type !== 'townhall') { G.S.blds = ok; rebuildOcc(); const d = B[b.type]; if (!canPlace(d, b.i, b.j)) { const [i, j] = findFree(d, clamp(b.i, 0, GRID - d.size), clamp(b.j, 0, GRID - d.size)); if (canPlace(d, i, j)) { b.i = i; b.j = j; moved++; } } ok.push(b); }
  G.S.blds = ok; rebuildOcc(); return moved;
}
function canPlace(d, i, j, ignoreId) {
  if (i < 0 || j < 0 || i + d.size > GRID || j + d.size > GRID) return false;
  for (let y = 0; y < d.size; y++) for (let x = 0; x < d.size; x++) { const o = G.occ[(j + y) * GRID + i + x]; if (o && o !== ignoreId) return false; }
  return true;
}
function findFree(d, ci, cj) {
  for (let r = 0; r < GRID; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    if (canPlace(d, ci + di, cj + dj, G.place && G.place.moving)) return [ci + di, cj + dj];
  }
  return [ci, cj];
}

/* ---------------- visuels des bâtiments ---------------- */
function placeHolder(h, b) { const d = B[b.type]; const p = bPos(b.i, b.j, d.size); h.position.set(p.x, 0, p.z); h.rotation.y = 0; }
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
  if (ent.d.id === 'townhall' && hdvMissing().length) { info.reason = 'build'; return info; }
  if (workersBusy() >= WORKERS) { info.reason = 'workers'; return info; }
  if (!canAfford(info.cost)) { info.reason = 'afford'; return info; }
  info.ok = true; return info;
}
/* l'hôtel de ville ne monte que si tout ce qu'il propose à son niveau est construit (le niveau des bâtiments ne compte pas) */
function hdvMissing() {
  const L = hdvLevel(), out = [];
  for (const d of Object.values(B)) { if (d.fixed) continue; const need = countAllowed(d, L), have = G.S.blds.filter(b => b.type === d.id && b.level >= 1).length; if (have < need) out.push({ d, have, need }); }
  return out;
}
const missingN = () => hdvMissing().reduce((a, m) => a + m.need - m.have, 0);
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
    case 'build': return 'Construis d\'abord : ' + hdvMissing().map(m => m.d.name + (m.need > 1 ? ' (' + m.have + '/' + m.need + ')' : '')).slice(0, 3).join(', ') + (hdvMissing().length > 3 ? '…' : '.');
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
  if (!canPlace(d, i, j)) { UI.toast('Emplacement occupé.'); return false; }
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
    const h = G.hold[b.id], s = B[b.type].size; h.userData.pop = 1; G.fx.puff(h.position.x, .6, h.position.z, 7); G.fx.spark(h.position.x, 1.4, h.position.z, 14 + s * 6, 0xffd75e, s * .32); G.fx.ring(h.position.x, h.position.z, 0xffe08a, s * .8);
    if (G.sel && G.sel.kind === 'bld' && G.sel.id === b.id) markSel(G.sel);
    if (b.type === 'townhall') onHdvUp(b.level);
    UI.toast(B[b.type].name + ' : niveau ' + b.level + ' terminé !', 'good');
  } else {
    if (ent.kind === 'walls') { W.buildWalls(o.level); W.buildGate(G.S.gate.level); W.wallPop = { t: 0, all: true }; } else { W.buildGate(o.level); W.wallPop = { t: 0, all: false }; }
    W.setWallWork(ent.kind, false);
    UI.toast((ent.kind === 'walls' ? 'Remparts' : 'Porte renforcée') + ' : niveau ' + o.level + ' terminé !', 'good');
  }
  UI.refresh(); save();
}
function onHdvUp(level) {
  G.S.best = Math.max(G.S.best, level);
  UI.showUnlock(level);
}

/* ---------------- entraînement ---------------- */
const QMAX = 10;
function queueUnit(bid, u, count) {
  const b = G.S.blds.find(x => x.id === bid), U = UNITS[u]; if (!b || b.level < 1) return;
  let n = 0, why = '';
  for (let k = 0; k < (count || 1); k++) {
    const h = housing();
    if (h.cap === 0) { why = 'Construis une caserne pour loger tes troupes.'; break; }
    if (h.used + U.space > h.cap) { why = 'Plus de place dans les casernes.'; break; }
    if (b.q.length >= QMAX) { why = "File d'entraînement pleine (" + QMAX + ' maximum).'; break; }
    if (!canAfford(U.cost)) { why = 'Pas assez de ressources.'; break; }
    const s = trainTime(U); pay(U.cost); b.q.push({ u, s, end: b.q.length ? null : Date.now() + s * 1000 }); n++;
  }
  if (!n || why && !count) UI.toast(why); else if (why) UI.toast(n + ' en formation. ' + why);
  if (n) { const h = G.hold[b.id]; if (h) h.userData.pulse = 1; save(); UI.refresh(); }
}
function cancelTrain(bid, i) { // annule et rembourse
  const b = G.S.blds.find(x => x.id === bid); if (!b || !b.q[i]) return; const q = b.q.splice(i, 1)[0], c = UNITS[q.u].cost;
  for (const r in c) G.S.res[r] = Math.min(Math.max(capacity(r), G.S.res[r]), G.S.res[r] + c[r]);
  if (i === 0 && b.q.length) b.q[0].end = Date.now() + (b.q[0].s || UNITS[b.q[0].u].time) * 1000; save(); UI.refresh();
}
function tickQueues(now) {
  for (const b of G.S.blds) {
    let done = 0, u0 = '';
    while (b.q && b.q.length && b.q[0].end && now >= b.q[0].end) {
      const q = b.q.shift(); G.S.units[q.u]++; b.ready = (b.ready || 0) + 1; done++; u0 = q.u;
      if (b.q.length) b.q[0].end = q.end + (b.q[0].s || UNITS[b.q[0].u].time) * 1000;
    }
    if (done) { const d = doorOf(b); if (d) G.fx.spark(d.x, .8, d.z, 10, 0x9fd0ff, .4); if (!b.q.length) UI.toast(({ knight: 'Chevaliers prêts.', cavalry: 'Cavaliers prêts.', archer: 'Archers prêts.', ballista: 'Balistes prêtes.' })[UNITS[u0].id], 'good'); UI.refresh(); }
  }
}

/* ---------------- boucle d'état ---------------- */
function tick(dt) { // dt : secondes de jeu écoulées (peut être long après une absence)
  const now = Date.now();
  // production : si un chantier s'est terminé pendant l'absence, chaque période compte à son propre niveau
  for (const b of G.S.blds) {
    const d = B[b.type]; if (!d.prod) continue; let s2 = dt;
    if (b.up && b.up.end < now) { s2 = Math.min(dt, (now - b.up.end) / 1000); produce(b, d, b.level, dt - s2); produce(b, d, b.up.to, s2); } else produce(b, d, b.level, dt);
  }
  for (const ref of allUps()) {
    const ent = getEnt(ref.kind === 'bld' ? { kind: 'bld', id: ref.id } : { kind: ref.kind });
    if (ent.obj.up && now >= ent.obj.up.end) completeUp(ent);
    else if (ent.kind === 'bld') refreshVisualState(ent.obj); else W.setWallWork(ent.kind, true);
  }
  tickQueues(now);
  if (G.S.patrol && !G.S.patrol.back && now >= G.S.patrol.end) patrolReturn();
}
function produce(b, d, L, s) { if (L < 1 || s <= 0) return; const cap = prodCap(d, L); if (b.stored < cap) b.stored = Math.min(cap, b.stored + prodRate(d, L) * prodMult(d.prod.res) * s); }
const HARVEST = { stone: 0xaebbd6, wood: 0xd9954e, wheat: 0xf7d154, gold: 0xffd75e };
function collect(id, quiet, late) {
  const b = G.S.blds.find(x => x.id === id); if (!b) return 0;
  const d = B[b.type]; if (!d.prod) return 0;
  const r = d.prod.res, room = capacity(r) - G.S.res[r], n = Math.floor(Math.min(b.stored, Math.max(0, room)));
  if (n <= 0) { if (!quiet) UI.toast(room < 1 ? 'Stock plein : améliore ton stockage.' : 'Rien à récolter.'); return 0; }
  b.stored -= n; G.S.res[r] += n; UI.popBubble(id); UI.holdRes(r, (late || 0) + 620);
  setTimeout(() => { // éclat sur le bâtiment, puis les ressources filent vers le compteur
    const h = G.hold[id]; if (!h) return; h.userData.pulse = 1; UI.floatText('+' + fmtNum(n), r, id); UI.flyRes(r, W.toScreen(h.position.x, 2, h.position.z), Math.min(9, 4 + Math.round(Math.log2(n + 1) / 2))); G.fx.spark(h.position.x, .9, h.position.z, 14, HARVEST[r], d.size * .3); G.fx.ring(h.position.x, h.position.z, HARVEST[r], d.size * .55);
  }, late || 0);
  if (!quiet) { UI.refresh(); save(); } return n;
}
// un seul toucher récolte tous les bâtiments de la même ressource, l'un après l'autre
function collectType(id) {
  const b = G.S.blds.find(x => x.id === id), r = B[b.type].prod.res, l = readyStores().filter(x => B[x.type].prod.res === r && x.id !== id); let n = collect(id, true) ? 1 : 0, k = 1;
  if (!n) { UI.toast('Stock plein : améliore ton stockage.'); return 0; } for (const x of l) if (collect(x.id, true, k * 130)) { n++; k++; } UI.refresh(); save(); return n;
}

/* ---------------- sauvegarde ---------------- */
/* Compte Vortex Games : la partie en ligne arrive après le démarrage du jeu.
   On n'écrit rien tant qu'elle n'est pas arrivée, et jamais par-dessus une partie écrite par quelqu'un d'autre. */
const ACC = { uid: null, raw: null, frozen: false, synced: false, checked: false };
const accUid = () => { try { const s = window.TimAccount && window.TimAccount.session(); return s && s.uid || null; } catch (e) { return null; } };
const bakKey = u => 'rempart-secours-' + (u || 'local');
const progress = S => (S.blds.find(b => b.type === 'townhall').level | 0) * 1000 + S.blds.reduce((a, b) => a + (b.level | 0), 0) + (S.walls && S.walls.level | 0) + (S.gate && S.gate.level | 0);
function readBak() { try { const S = JSON.parse(localStorage.getItem(bakKey(ACC.uid)) || 'null'); return S && S.blds && S.blds.some(b => b.type === 'townhall') ? S : null; } catch (e) { return null; } }
// a est-elle plus avancée que b ? « era » augmente quand le joueur recommence exprès : on ne ressuscite pas une partie effacée
const ahead = (a, b) => { const e = (a.era | 0) - (b.era | 0); if (e) return e > 0; const p = progress(a) - progress(b); return p ? p > 0 : (a.saved || 0) > (b.saved || 0); };
function accReload() { // la vraie partie est dans le stockage : on la recharge au lieu de l'écraser
  if (ACC.frozen) return; ACC.frozen = true; let last = 0; try { last = +sessionStorage.getItem('rempart-reload') || 0; } catch (e) { }
  setTimeout(() => { try { sessionStorage.setItem('rempart-reload', String(Date.now())); } catch (e) { } location.reload(); }, Math.max(0, Math.min(15000, last + 15000 - Date.now())));
}
function canSave() {
  if (_resetting || ACC.frozen) return false; const u = accUid(); if (u !== ACC.uid) { accReload(); return false; } // connexion ou déconnexion en cours de partie
  if (!u) return true;
  if (!ACC.synced) { const e = document.querySelector('#tim-acc .d'); ACC.synced = !!e && /\b(ok|err|nodb|big)\b/.test(e.className); if (!ACC.synced) return false; ACC.offStart = /\berr\b/.test(e.className); }
  if (localStorage.getItem(SAVE_KEY) !== ACC.raw) { accReload(); return false; }
  if (!ACC.checked) { // la copie de cet appareil est plus avancée : on la reprend sans rien demander
    ACC.checked = true; const k = readBak(); if (k && ahead(k, G.S)) { ACC.frozen = true; localStorage.setItem(SAVE_KEY, localStorage.getItem(bakKey(u))); location.reload(); return false; }
  }
  return true;
}
/* connecté : écran d'attente jusqu'à l'arrivée de la partie, et aucune question posée */
function accStart() {
  if (!accUid()) { if (window.TimAccount) setInterval(() => { if (accUid()) canSave(); }, 500); return; }
  accWatch();
  const v = document.createElement('div'); v.id = 'accWait'; document.body.appendChild(v); const t0 = Date.now();
  const cloud = () => { const b = document.querySelector('[data-c="cloud"]'); if (b) b.click(); }; new MutationObserver(cloud).observe(document.body, { childList: true }); cloud();
  const t = setInterval(() => { const ok = canSave(); if (ok || !ACC.frozen && Date.now() - t0 > 12000) { v.remove(); clearInterval(t); } }, 100);
}
/* le serveur refait les comptes de chaque partie envoyée. S'il la refuse vraiment, on reprend la dernière partie valide.
   Après du jeu sans internet, il lui faut autant de temps pour tout accepter : d'ici là on garde la partie du téléphone */
const offKey = () => 'rempart-horsligne-' + ACC.uid; // d : début de la coupure, u : jusqu'à quand on laisse le serveur rattraper
function offRead() { try { return JSON.parse(localStorage.getItem(offKey())) || {}; } catch (e) { return {}; } }
function offWrite(o) { try { localStorage.setItem(offKey(), JSON.stringify(o)); } catch (e) { } }
const calm = () => !UI.open && !G.place && !G.sel && !document.hidden;
function accWatch() {
  const key = 'rempart-reprise', back = 'rempart-retour-reseau'; let busy = false, gone = false;
  const look = async () => {
    if (busy || gone || document.hidden || ACC.frozen || _resetting || !ACC.uid || accUid() !== ACC.uid || !window.TimAccount.rpc) return; let r = null; busy = true; try { r = await window.TimAccount.rpc('cs_etat'); } catch (e) { } busy = false;
    const o = offRead(), now = Date.now(); if (!r || r.status >= 500) { if (!o.d) offWrite({ d: now, u: o.u || 0 }); return; }
    if (o.d) { o.u = Math.max(o.u || 0, now + 2 * clamp(now - o.d, 0, 6048e5) + 288e5); offWrite({ u: o.u }); }
    // lancé sans internet : on recharge une fois, au calme, pour renvoyer la partie
    if (ACC.offStart && now - (+sessionStorage.getItem(back) || 0) > 6e5) { if (!calm()) { setTimeout(look, 4000); return; } save(); if (ACC.frozen) return; sessionStorage.setItem(back, String(now)); ACC.frozen = true; location.reload(); return; }
    if (r.status === 404) { if (!ACC.offStart) gone = true; return; } const j = r.ok && r.j; ACC.late = !!(j && j.refus && now < (o.u || 0));
    if (!j || !(j.refus >= 3) || now < (o.u || 0) || j.manque !== null && j.manque !== undefined && j.manque < 3600) return; // petit écart (réseau coupé) : ça se rattrape tout seul
    try {
      if (now - (+localStorage.getItem(key) || 0) < 6e5 || ACC.frozen || accUid() !== ACC.uid) return; const raw = j.partie || JSON.stringify(newState()); if (!JSON.parse(raw).blds) return;
      ACC.frozen = true; localStorage.setItem(key, String(now)); localStorage.setItem('rempart-refus-' + ACC.uid, JSON.stringify(G.S)); localStorage.setItem(bakKey(ACC.uid), raw); localStorage.setItem(SAVE_KEY, raw); location.reload();
    } catch (e) { }
  };
  setInterval(look, 30000); addEventListener('online', () => setTimeout(look, 1500));
}
function save() {
  if (!canSave()) return;
  G.S.saved = Date.now(); const raw = JSON.stringify(G.S);
  try { localStorage.setItem(SAVE_KEY, raw); ACC.raw = raw; } catch (e) { }
  if (!ACC.uid) return; // la copie de secours est liée au compte
  try { const p = progress(G.S) + (G.S.era | 0) * 1e6; if (ACC.best === undefined) { const k = readBak(); ACC.best = k ? progress(k) + (k.era | 0) * 1e6 : 0; } if (p >= ACC.best) { localStorage.setItem(bakKey(ACC.uid), raw); ACC.best = p; } } catch (e) { }
}
function loadSave(data) {
  ACC.uid = accUid(); try { ACC.raw = localStorage.getItem(SAVE_KEY); const n = sessionStorage.getItem(RESET_KEY); if (n) { sessionStorage.removeItem(RESET_KEY); if (!ACC.uid) ACC.raw = n; } } catch (e) { }
  try {
    const raw = data && data.v ? data : JSON.parse(ACC.raw || 'null');
    if (raw && raw.v === 1 && raw.blds && raw.blds.some(b => b.type === 'townhall')) return cleanSave(raw);
  } catch (e) { }
  return null;
}
function cleanSave(S) { // répare les anciennes parties : champs absents, bâtiments retirés, valeurs invalides
  // l'enceinte s'est agrandie : on écarte les bâtiments en gardant leur disposition
  if ((S.grid || 31) !== GRID) { const h = ((S.grid || 31) - 1) / 2, f = (HALF - 1.5) / (h - 1.5); for (const b of S.blds) if (B[b.type]) { const s = (B[b.type].size - 1) / 2; b.i = clamp(Math.round((b.i + s - h) * f + HALF - s), 0, GRID - 2 * s - 1); b.j = clamp(Math.round((b.j + s - h) * f + HALF - s), 0, GRID - 2 * s - 1); } S.grid = GRID; }
  const N = newState(); for (const k in N) if (S[k] === undefined) S[k] = N[k];
  S.blds = S.blds.filter(b => B[b.type]); let id = 1;
  for (const b of S.blds) { b.stored = +b.stored || 0; b.q = (b.q || []).filter(q => UNITS[q.u]); b.up = b.up || null; b.level = Math.min(b.level, B[b.type].maxLevel); id = Math.max(id, b.id); if (b.q.length && !b.q[0].end) b.q[0].end = Date.now() + UNITS[b.q[0].u].time * 1000; }
  delete S.speed; S.resets = clamp(S.resets | 0, 0, MAX_RANK);
  S.nextId = Math.max(S.nextId || 0, id + 1);
  for (const r of RES) S.res[r] = Math.max(0, +S.res[r] || 0); for (const u in UNITS) S.units[u] = Math.max(0, S.units[u] | 0);
  return S;
}
let _resetting = false;
const RESET_KEY = 'rempart-nouvelle'; // invité : le rang passe à la partie suivante, rien d'autre n'est gardé
function resetGame() { // recommencer : tout repart de zéro, avec un rang de plus
  if (!canReset() || !canSave()) return;
  const N = newState(); N.resets = rankOf() + 1; N.era = (G.S.era | 0) + 1; N.saved = Date.now(); const raw = JSON.stringify(N); _resetting = true;
  try { if (window.TimAccount && !ACC.uid) sessionStorage.setItem(RESET_KEY, raw); else { localStorage.setItem(SAVE_KEY, raw); if (ACC.uid) localStorage.setItem(bakKey(ACC.uid), raw); } } catch (e) { }
  location.reload();
}

/* ---------------- placement ---------------- */
let gridLines = null;
function ensureGrid() {
  if (gridLines) return gridLines;
  const P = [];
  for (let k = 0; k <= GRID; k++) {
    const v = k - HALF - .5;
    const e = Math.min(HALF + .5, CUT + 1 - Math.abs(v)); P.push(-e, .05, v, e, .05, v, v, .05, -e, v, .05, e);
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
  W.scene.add(ghost); ensureGrid().visible = true; if (mv) G.hold[mv.id].visible = false;
  const c = W.groundAt(VP.w / 2, VP.h * .5) || new THREE.Vector3(0, 0, 4);
  const ci = Math.round(c.x + HALF - (d.size - 1) / 2), cj = Math.round(c.z + HALF - (d.size - 1) / 2);
  const start = mv ? [mv.i, mv.j] : findFree(d, clamp(ci, 0, GRID - d.size), clamp(cj, 0, GRID - d.size));
  G.place = { type, d, ghost, tile, i: start[0], j: start[1], moving: movingId || 0, valid: true };
  G.mode = 'place'; updateGhost(); UI.showPlaceBar();
}
function updateGhost() {
  const p = G.place; if (!p) return;
  const pos = bPos(p.i, p.j, p.d.size); p.ghost.position.set(pos.x, 0, pos.z);
  p.valid = canPlace(p.d, p.i, p.j, p.moving);
  p.tile.material.color.setHex(p.valid ? 0x57d36b : 0xe0453a);
  UI.updatePlaceBar();
}
function moveGhostTo(px, py, off) {
  const p = G.place; if (!p) return;
  const g = W.groundAt(px, py); if (!g) return; if (off) { g.x -= off.x; g.z -= off.z; }
  let i = clamp(Math.round(g.x + HALF - (p.d.size - 1) / 2), 0, GRID - p.d.size), j = clamp(Math.round(g.z + HALF - (p.d.size - 1) / 2), 0, GRID - p.d.size);
  if (i !== p.i || j !== p.j) { p.i = i; p.j = j; updateGhost(); }
}
function endPlace() {
  const p = G.place; if (!p) return;
  W.scene.remove(p.ghost); gridLines.visible = false; if (p.moving && G.hold[p.moving]) G.hold[p.moving].visible = true; G.place = null; G.mode = 'idle'; UI.hidePlaceBar();
}
function confirmPlace() {
  const p = G.place; if (!p) return;
  if (!p.valid) { UI.toast(p.moving ? 'Emplacement occupé.' : 'Emplacement occupé : déplace le bâtiment.'); return; }
  if (p.moving) {
    const b = G.S.blds.find(x => x.id === p.moving); b.i = p.i; b.j = p.j; rebuildOcc(); placeHolder(G.hold[b.id], b); collectEmitters(); G.hold[b.id].userData.pop = 1; G.fx.puff(G.hold[b.id].position.x, .3, G.hold[b.id].position.z, 6);
    endPlace(); save(); UI.refresh(); select({ kind: 'bld', id: b.id }); return;
  }
  const b = startBuild(p.type, p.i, p.j);
  if (b) { endPlace(); UI.hud(); if (G.hold[b.id]) G.hold[b.id].userData.pulse = 1; } // la barre principale revient : on peut enchaîner
}

/* ---------------- sélection ---------------- */
let selMesh = null;
function clearMark() { if (selMesh) { W.scene.remove(selMesh); selMesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); selMesh = null; } }
function markSel(ref) {
  clearMark(); if (!ref || ref.kind !== 'bld') return;
  const b = G.S.blds.find(x => x.id === ref.id); if (!b) return; const s = B[b.type].size, p = bPos(b.i, b.j, s), h = (s + .24) / 2, g = new THREE.Group();
  const col = 0xffe08a, M = (o) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(2 * h, 2 * h), M(.16)); pl.rotation.x = -Math.PI / 2; pl.position.y = .07; g.add(pl);
  const cm = M(1), l = Math.min(1, s * .32); // quatre équerres dorées
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(l, .07, .12), cm); a.position.set(sx * (h - l / 2), .1, sz * h); const c = new THREE.Mesh(new THREE.BoxGeometry(.12, .07, l), cm); c.position.set(sx * h, .1, sz * (h - l / 2)); g.add(a, c); }
  g.position.set(p.x, 0, p.z); W.scene.add(g); selMesh = g;
}
function select(ref) {
  if (G.sel && G.sel.kind === ref.kind && G.sel.id === ref.id && G.sel.u === ref.u && !$('#sheet').hidden) return;
  G.sel = ref; markSel(ref); { const e = getEnt(ref); if (e && e.obj.ready) e.obj.ready = 0; } if (ref.kind === 'bld' && G.hold[ref.id]) G.hold[ref.id].userData.pulse = 1;
  UI.openSheet(ref);
}
function deselect() { G.sel = null; clearMark(); UI.closeSheet(); }

/* ---------------- effets : poussière, étincelles, anneaux ---------------- */
const _fxM = new THREE.Matrix4(), _fxQ = new THREE.Quaternion(), _fxS = new THREE.Vector3(), _fxP = new THREE.Vector3(), _fxE = new THREE.Euler();
G.fx = {
  N: 160, P: [], im: null, k: 0, rings: [],
  puff(x, y, z, n) {
    for (let k = 0; k < n; k++) {
      const p = W.smoke.find(q => q.life <= 0); if (!p) return;
      p.life = p.max = 1.6 + Math.random() * .8; p.s.position.set(x + (Math.random() - .5) * 1.4, y + Math.random() * .4, z + (Math.random() - .5) * 1.4); p.s.visible = true; p.vx = (Math.random() - .5) * .3;
    }
  },
  init() {
    const im = this.im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.N); im.frustumCulled = false;
    _fxM.makeScale(0, 0, 0); for (let i = 0; i < this.N; i++) { this.P.push({ life: 0 }); im.setMatrixAt(i, _fxM); im.setColorAt(i, new THREE.Color(1, 1, 1)); } W.scene.add(im);
  },
  spark(x, y, z, n, hex, rad) {
    if (!this.im) return; const c = lin(hex);
    for (let j = 0; j < n; j++) {
      const i = this.k = (this.k + 1) % this.N, p = this.P[i], a = Math.random() * 6.28, r = Math.random() * (rad || .5);
      Object.assign(p, { life: 1, d: .8 + Math.random() * .7, x: x + Math.cos(a) * r, y: y + Math.random() * .4, z: z + Math.sin(a) * r, vx: Math.cos(a) * (.6 + Math.random() * 1.6), vy: 2.4 + Math.random() * 2.6, vz: Math.sin(a) * (.6 + Math.random() * 1.6), s: .6 + Math.random() * .9 }); this.im.setColorAt(i, c);
    }
    this.im.instanceColor.needsUpdate = true;
  },
  ring(x, z, hex, r) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 40), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, .12, z); W.scene.add(m); this.rings.push({ m, t: 0, r: r || 1.1 });
  },
  update(dt) {
    let live = false;
    for (let i = 0; i < this.N; i++) {
      const p = this.P[i]; if (p.life <= 0) continue; live = true; p.life -= dt / p.d; p.vy -= 7.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .06) { p.y = .06; p.vy *= -.3; p.vx *= .6; p.vz *= .6; }
      const s = Math.max(0, Math.min(1, p.life * 2)) * p.s; _fxQ.setFromEuler(_fxE.set(p.life * 9, p.life * 7, 0)); this.im.setMatrixAt(i, _fxM.compose(_fxP.set(p.x, p.y, p.z), _fxQ, _fxS.setScalar(s)));
    }
    if (live) this.im.instanceMatrix.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) { const q = this.rings[i]; q.t += dt * 1.7; const e = 1 - Math.pow(1 - Math.min(1, q.t), 3); q.m.scale.setScalar(q.r * (.4 + e * 1.1)); q.m.material.opacity = .9 * (1 - q.t); if (q.t >= 1) { W.scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); this.rings.splice(i, 1); } }
  }
};
/* petites réactions élastiques des bâtiments et des remparts */
function bounceUpdate(dt) {
  for (const id in G.hold) {
    const h = G.hold[id], u = h.userData;
    if (u.pop > 0) { u.pop = Math.max(0, u.pop - dt * 1.5); const k = 1 - u.pop, e = 1 + Math.exp(-6 * k) * Math.cos(k * 14) * -.32; h.scale.set(2 - e, e, 2 - e); if (!u.pop) h.scale.set(1, 1, 1); }
    else if (u.pulse > 0) { u.pulse = Math.max(0, u.pulse - dt * 2.6); const e = Math.sin(u.pulse * Math.PI * 2) * .055 * u.pulse; h.scale.set(1 - e, 1 + e * 1.4, 1 - e); if (!u.pulse) h.scale.set(1, 1, 1); }
  }
  const w = W.wallPop;
  if (w) { // les murs montent du sol, en soulevant la poussière
    const t0 = w.t; w.t += dt / 1.5; const k = Math.min(1, w.t), e = 1 - Math.exp(-5 * k) * Math.cos(k * 9) * (1 - k); const s = .35 + .65 * e;
    if (w.all) W.wallGroup.scale.y = s; W.gateGroup.scale.y = s;
    if (Math.floor(t0 * 10) !== Math.floor(w.t * 10) && k < .7) { if (w.all) for (let q = 0; q < 3; q++) { const [x, z] = sideXZ((Math.random() * 8) | 0, (Math.random() - .5) * 12, 0); G.fx.puff(x, .4, z, 2); G.fx.spark(x, W.wallH, z, 5, 0xffd75e, .8); } else { G.fx.puff(0, .5, WC + 1.5, 3); G.fx.spark(0, 3, WC + 1, 8, 0xffd75e, 2); } }
    if (k >= 1) { W.wallGroup.scale.y = W.gateGroup.scale.y = 1; W.wallPop = null; }
  }
}
