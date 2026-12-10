'use strict';
/* ============================================================
   ENTRÉES TACTILES, BOUCLE PRINCIPALE, DÉMARRAGE
   ============================================================ */
function setupInput(cv) {
  const ptr = new Map(); let moved = false, t0 = 0, dragGhost = false, gest = null, rot = false;
  const pt = e => VP.pt(e.clientX, e.clientY);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); const p = pt(e); p.sx = p.x; p.sy = p.y; p.px = p.x; p.py = p.y; ptr.set(e.pointerId, p);
    if (ptr.size === 1) {
      moved = false; t0 = performance.now(); rot = e.button === 2 || e.ctrlKey; dragGhost = false;
      if (G.mode === 'place') {
        const g = W.groundAt(p.x, p.y), pl = G.place;
        if (g && pl) { const cx = pl.i + pl.d.size / 2 - HALF - .5, cz = pl.j + pl.d.size / 2 - HALF - .5; if (Math.abs(g.x - cx) < pl.d.size / 2 + 1.2 && Math.abs(g.z - cz) < pl.d.size / 2 + 1.2) dragGhost = true; }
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
      if (G.mode === 'place' && dragGhost) { moveGhostTo(p.x, p.y); return; }
      const g0 = W.groundAt(p.px, p.py), g1 = W.groundAt(p.x, p.y);
      if (g0 && g1) { V.tx += g0.x - g1.x; V.tz += g0.z - g1.z; W.updateCamera(); }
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
    if (ptr.size === 0 && !moved && performance.now() - t0 < 700) onTap(p.x, p.y);
    if (ptr.size === 1) { const r = [...ptr.values()][0]; r.sx = r.x; r.sy = r.y; moved = true; }
    gest = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); W.view.dist *= Math.exp(e.deltaY * .0013); W.updateCamera(); }, { passive: false });
}
function onTap(x, y) {
  if (UI.open === 'shop') { UI.closeShop(); return; }
  if (G.mode === 'place') { moveGhostTo(x, y); return; }
  const ent = W.pick(x, y);
  if (ent) select(ent.kind === 'bld' ? { kind: 'bld', id: ent.id } : { kind: ent.kind }); else deselect();
}

function step(dt) {
  const sp = G.S.speed || 1;
  if (sp > 1) {
    const extra = (sp - 1) * dt * 1000;
    allUps().forEach(u => { u.obj.up.end -= extra; });
    G.S.blds.forEach(b => { if (b.q && b.q.length && b.q[0].end) b.q[0].end -= extra; });
  }
  tick(dt * sp);
}

let _last = performance.now(), _clock = 0, _acc = 0, _save = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (ts - _last) / 1000); _last = ts; _clock += dt; _acc += dt; _save += dt;
  step(dt);
  if (G.troopDirty) syncTroops();
  updateTroops(dt, _clock); G.fx.update(dt);
  for (const id in G.hold) { const m = G.hold[id].userData.model; if (m.userData.anim) for (const f of m.userData.anim) f(_clock, dt); }
  for (const id in G.hold) { const sc = G.hold[id].userData.scaf; if (sc && sc.visible) sc.userData.update(_clock, dt); }
  for (const g of [W.wallGroup, W.gateGroup]) if (g && g.userData.anim) for (const f of g.userData.anim) f(_clock, dt);
  if (G.place) { const k = 1 + Math.sin(_clock * 5) * .02; G.place.tile.scale.set(k, k, 1); }
  W.smokeUpdate(dt, G.emit);
  for (const c of W.clouds) { c.position.x += dt * 1.2; if (c.position.x > 320) c.position.x = -320; }
  W.updateCamera();
  if (UI.armyOn && UI.armyUnit) { UI.armyUnit.userData.update && UI.armyUnit.userData.update(_clock, UI.armyWalk, dt); W.previewDraw(_clock * .55 + .6); }
  W.renderer.render(W.scene, W.camera);
  UI.updateLabels();
  if (_acc > .25) { _acc = 0; UI.hud(); UI.tickSheet(); if (UI.open === 'walls') UI.renderWalls(); }
  if (_save > 6) { _save = 0; save(); }
}

function start(data) {
  const sv = loadSave(data); G.loaded = !!sv; G.S = sv || newState();
  G.S.speed = G.S.speed || 1;
  VP.update(); const cv = $('#c'); W.init(cv);
  rebuildOcc(); W.buildWalls(G.S.walls.level); W.buildGate(G.S.gate.level);
  for (const b of G.S.blds) spawnVisual(b);
  collectEmitters(); UI.init(); setupInput(cv);
  const off = Math.min(8 * 3600, Math.max(0, (Date.now() - G.S.saved) / 1000));
  G.lastTick = Date.now(); tick(off);
  syncTroops(); UI.hud();
  const t = townhall(); W.home();
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(G.S)));
  requestAnimationFrame(frame);
  if (!G.loaded) UI.toast('Bienvenue dans ton domaine fortifié.', 'good');
  document.body.dataset.ready = '1';
}
window.addEventListener('error', e => { console.error('ERR', e.message, e.filename + ':' + e.lineno); });
const boot = () => { try { start(window.claude && window.claude.hot && window.claude.hot.data || {}); } catch (e) { console.error('BOOT', e && e.stack || e); } };
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready((d) => { try { start(d || {}); } catch (e) { console.error('BOOT', e && e.stack || e); } }); else boot();
