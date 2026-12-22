'use strict';
/* ============================================================
   ENTRÉES TACTILES, BOUCLE PRINCIPALE, DÉMARRAGE
   ============================================================ */
function setupInput(cv) {
  const ptr = new Map(); let moved = false, t0 = 0, dragGhost = false, gest = null, off = null, lt = 0;
  const pt = e => VP.pt(e.clientX, e.clientY);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch (_) { } W.goal = null; W.vel.x = W.vel.z = 0; const p = pt(e); p.sx = p.x; p.sy = p.y; p.px = p.x; p.py = p.y; ptr.set(e.pointerId, p);
    if (ptr.size === 1) {
      moved = false; t0 = performance.now(); dragGhost = false; lt = t0;
      if (G.mode === 'place') {
        const g = W.groundAt(p.x, p.y), pl = G.place;
        if (g && pl) { const cx = pl.i + pl.d.size / 2 - HALF - .5, cz = pl.j + pl.d.size / 2 - HALF - .5; if (Math.abs(g.x - cx) < pl.d.size / 2 + 1.2 && Math.abs(g.z - cz) < pl.d.size / 2 + 1.2) { dragGhost = true; off = { x: g.x - cx, z: g.z - cz }; } }
      }
    } else if (ptr.size === 2) {
      moved = true; const [a, b] = [...ptr.values()];
      gest = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    p.px = p.x; p.py = p.y; const q = pt(e); p.x = q.x; p.y = q.y;
    const V = W.view;
    if (ptr.size === 1) {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8) moved = true;
      if (!moved) return;
      if (G.mode === 'place' && dragGhost) { moveGhostTo(p.x, p.y, off); return; }
      const g0 = W.groundAt(p.px, p.py), g1 = W.groundAt(p.x, p.y);
      if (g0 && g1) { const mx = g0.x - g1.x, mz = g0.z - g1.z, n = performance.now(), h = Math.max(.008, (n - lt) / 1000); lt = n; V.tx += mx; V.tz += mz; W.vel.x = W.vel.x * .5 + mx / h * .5; W.vel.z = W.vel.z * .5 + mz / h * .5; W.updateCamera(); W.dragging = true; }
    } else if (ptr.size === 2 && gest) {
      const [a, b] = [...ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      V.dist *= gest.d / Math.max(10, d);
      const g0 = W.groundAt(gest.mx, gest.my); W.updateCamera(); const g1 = W.groundAt(mx, my);
      if (g0 && g1) { V.tx += g0.x - g1.x; V.tz += g0.z - g1.z; }
      gest = { d, a: an, mx, my }; W.updateCamera();
    }
  });
  const up = e => {
    const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId);
    if (ptr.size === 0) { W.dragging = false; if (performance.now() - lt > 60 || gest) W.vel.x = W.vel.z = 0; const s = Math.hypot(W.vel.x, W.vel.z); if (s > 45) { W.vel.x *= 45 / s; W.vel.z *= 45 / s; } }
    if (e.type !== 'pointercancel' && ptr.size === 0 && !moved && performance.now() - t0 < 700) onTap(p.x, p.y);
    if (ptr.size === 1) { const r = [...ptr.values()][0]; r.sx = r.x; r.sy = r.y; moved = true; }
    gest = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { // zoom doux vers le pointeur
    e.preventDefault(); const q = pt(e), V = W.view, g0 = W.goal || V, d1 = clamp((W.goal ? W.goal.dist : V.dist) * Math.exp(clamp(e.deltaY, -240, 240) * .0016), W.MIN_DIST, W.HOME.dist);
    const at = W.groundAt(q.x, q.y); const k = 1 - d1 / V.dist; W.vel.x = W.vel.z = 0; W.goal = { dist: d1, tx: at ? V.tx + (at.x - V.tx) * k : g0.tx, tz: at ? V.tz + (at.z - V.tz) * k : g0.tz };
    const r = PANR * (W.HOME.dist - d1) / (W.HOME.dist - W.MIN_DIST); W.goal.tx = clamp(W.goal.tx, W.HOME.tx - r, W.HOME.tx + r); W.goal.tz = clamp(W.goal.tz, W.HOME.tz - r, W.HOME.tz + r);
  }, { passive: false });
}
function onTap(x, y) {
  if (UI.open === 'shop') { UI.closeShop(); return; }
  if (G.mode === 'place') { moveGhostTo(x, y); return; }
  const ent = W.pick(x, y);
  if (!ent) { deselect(); return; }
  if (ent.kind === 'bld') { const b = G.S.blds.find(q => q.id === ent.id); if (b && B[b.type].prod && !b.up && b.level >= 1 && b.stored >= readyAt(b) && collectType(b.id) > 0) return; }
  select(ent.kind === 'bld' ? { kind: 'bld', id: ent.id } : { kind: ent.kind });
}

/* avance le jeu de dt secondes réelles ; l'horloge réelle fait foi, même onglet masqué */
function step(dt) {
  tick(Math.min(dt, 8 * 3600));
}

const NEAR_D = 29; let _near = false, _skip = 0, _slow = 0, _fast = 0, _pr = 0, _cap = 0;
/* l'image s'allège toute seule si l'appareil peine, et redevient fine s'il tient bien */
function pace(dt) {
  if (_soft) return; const r = W.renderer; if (!_pr) { _pr = _cap = r.getPixelRatio(); } if (_clock < 6 || document.hidden || dt >= .1) return;
  if (dt > .03) { _slow += dt; _fast = 0; } else { _slow = Math.max(0, _slow - dt * .5); _fast += dt; }
  if (W.dragging || W.goal || W.back !== W.backTo) return; // jamais pendant un déplacement : l'image sauterait
  const p = r.getPixelRatio(), low = Math.min(_pr, 1), set = v => { r.setPixelRatio(v); r.setSize(VP.w, VP.h, false); W.redraw = true; _slow = _fast = 0; };
  if (_slow > 2 && p > low + .01) { _cap = Math.max(low, p * .85); set(_cap); } else if (_fast > 25 && p < _pr - .01 && !W.paced) { W.paced = true; set(Math.min(_pr, p / .85)); }
}
let _last = performance.now(), _clock = 0, _acc = 0, _save = 0;
function glow(key, on) { const m = flatMat(key); const k = on ? .16 + Math.sin(_clock * 4) * .07 : 0; m.emissive.setRGB(k * 1.2, k, k * .35); }
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, Math.max(0, (ts - _last) / 1000)); _last = ts; _clock += dt; _acc += dt; _save += dt;
  const now = Date.now(); step(Math.max(0, (now - G.lastTick) / 1000)); G.lastTick = now;
  LIFE.update(dt, _clock); G.fx.update(dt); if (_soft) { for (const id in G.hold) { const u = G.hold[id].userData; u.pop = u.pulse = 0; } if (W.wallPop) W.wallPop.t = 1; } bounceUpdate(dt); W.gateUpdate(dt);
  for (const id in G.hold) { const u = G.hold[id].userData; if (u.model.userData.anim) for (const f of u.model.userData.anim) f(_clock, dt); if (u.model.userData.fill) { const b = G.S.blds.find(x => x.id === +id); if (b) u.model.userData.fill(Math.min(1, b.stored / readyAt(b))); } if (u.scaf && u.scaf.visible) u.scaf.userData.update(_clock, dt); }
  for (const g of [W.wallGroup, W.gateGroup]) if (g && g.userData.anim) for (const f of g.userData.anim) f(_clock, dt);
  for (const k in W.wallWork) if (W.wallWork[k].visible) W.wallWork[k].userData.update(_clock, dt);
  if (G.place) { const k = 1 + Math.sin(_clock * 5) * .02; G.place.tile.scale.set(k, k, 1); }
  if (selMesh) { const k = 1 + Math.sin(_clock * 4.5) * .025; selMesh.scale.set(k, 1, k); }
  const sk = G.sel && G.sel.kind; glow('wallblk', sk === 'walls'); glow('gateblk', sk === 'gate');
  W.smokeUpdate(dt, G.emit);
  if (W.dragging) W.updateCamera(); else W.camStep(dt);
  if (UI.armyOn && UI.armyUnit) { UI.armyUnit.userData.update && UI.armyUnit.userData.update(_clock, UI.armyWalk, dt); W.previewDraw(_clock * .55 + .6); }
  // ombres : une image sur deux suffit ; de loin, les petits personnages ont une ombre simplifiée
  const near = W.view.dist < NEAR_D; if (near !== _near) { _near = near; for (const a of LIFE.all()) shadowLOD(a, near); }
  pace(dt); W.blobTick(LIFE.all());
  if (_soft) W.renderer.render(W.scene, W.camera);
  else if (!UI.win || W.redraw || W.back !== W.backTo || !(++_skip % (UI.armyOn ? 3 : 2))) { W.redraw = false; // changer la taille efface l'image : on redessine tout de suite
    const sh = W.renderer.shadowMap.needsUpdate = W.shadowTick(); if (sh) W.fullOn(); W.renderer.render(W.scene, W.camera); if (sh) W.fullOff(); }
  UI.updateLabels();
  if (_acc > .25) { _acc = 0; UI.hud(); UI.tickSheet(); }
  if (_save > 6) { _save = 0; save(); }
}

function start(data) {
  const sv = loadSave(data); G.loaded = !!sv; G.S = sv || newState();
  VP.update(); const cv = $('#c'); W.init(cv); G.fx.init(); W.renderer.shadowMap.autoUpdate = false; W.renderer.shadowMap.needsUpdate = true;
  rebuildOcc(); settle(); W.buildWalls(G.S.walls.level); W.buildGate(G.S.gate.level);
  for (const b of G.S.blds) spawnVisual(b);
  collectEmitters(); UI.init(); setupInput(cv);
  syncFolk();
  const off = Math.max(0, (Date.now() - G.S.saved) / 1000); G.lastTick = Date.now(); step(off);
  UI.hud(); W.home();
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(G.S)));
  requestAnimationFrame(frame);
  accStart();
  document.documentElement.style.setProperty('--grass', `url(${W.grassUrl()})`);
  if (matchMedia('(pointer: coarse)').matches && !standalone() && canFull()) addEventListener('pointerup', () => fullScreen(true), { once: true }); // téléphone : tout l'écran dès le premier toucher
  document.body.dataset.ready = '1';
}
window.addEventListener('error', e => { console.error('ERR', e.message, e.filename + ':' + e.lineno); });
/* si le jeu ne peut pas démarrer, on le dit au lieu de laisser un écran vide */
function fatal(kind, e) {
  console.error('BOOT', e && e.stack || e || kind); if ($('#fatal')) return; const v = document.createElement('div'); v.id = 'fatal';
  v.innerHTML = `<div><h2>${kind === 'gl' ? 'La 3D est bloquée' : "Le jeu n'a pas pu démarrer"}</h2><p>${kind === 'gl' ? "Dans Chrome : Paramètres, Système, active « Utiliser l'accélération graphique si disponible », puis relance Chrome." : 'Vérifie ta connexion, puis réessaie.'}</p><button class="btn green">Réessayer</button></div>`;
  v.querySelector('button').onclick = () => location.reload(); $('#app').appendChild(v);
}
function boot(data) {
  if (!window.THREE) return fatal('lib');
  try { W.renderer = makeRenderer($('#c'), {}); } catch (e) { return fatal('gl', e); }
  // la carte graphique lâche en pleine partie : on repart avec le moteur de secours, la partie est gardée
  $('#c').addEventListener('webglcontextlost', () => { try { save(); if (!accUid()) { G.S.saved = Date.now(); sessionStorage.setItem(RESET_KEY, JSON.stringify(G.S)); } sessionStorage.setItem(softKey, '1'); } catch (e) { } setTimeout(() => location.reload(), 400); });
  try { start(data || {}); } catch (e) { fatal('err', e); }
}
{ const hot = window.claude && window.claude.hot; if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data); }
