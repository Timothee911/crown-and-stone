'use strict';
/* ============================================================
   INTERFACE : HUD, fiches, boutique, armée, fenêtres
   ============================================================ */
const UI = { shopTab: 'res', armySel: 'knight', open: null, P: null, tab: 'dom', labels: {}, bubbles: {}, mk: { from: 'stone', to: 'wood' } };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const ico = r => `<svg class="ico"><use href="#i-${r}"/></svg>`;
const RES_ICON = { stone: 'stone', wood: 'wood', wheat: 'wheat', gold: 'gold' };

function chips(cost) {
  const ks = Object.keys(cost);
  if (!ks.length) return '<span class="chips"><span class="chip free">Gratuit</span></span>';
  return '<span class="chips">' + ks.map(r => `<span class="chip ${G.S.res[r] < cost[r] ? 'bad' : ''}" data-r="${r}" data-n="${cost[r]}">${ico(r)}${fmtNum(cost[r])}</span>`).join('') + '</span>';
}
function timeChip(s) { return `<span class="time">${ico('clock')}${fmtTime(s)}</span>`; }

/* défilement au doigt ou à la souris, dans le bon sens même quand l'écran est tourné, avec un peu d'élan */
UI.dragScroll = function () {
  let d = null, raf = 0; const box = t => { for (let e = t; e && e.closest; e = e.parentElement) { if (!e.matches('.shop-row, .gal, .p-body, .lu-scroll')) continue; const x = e.scrollWidth - e.clientWidth > 2, y = e.scrollHeight - e.clientHeight > 2; if (e.matches('.shop-row, .gal') ? x : y) return e; } return null; };
  const chain = t => { const a = box(t); if (!a) return null; return { h: a.matches('.shop-row, .gal') ? a : null, v: a.matches('.shop-row, .gal') ? box(a.parentElement) : a }; };
  addEventListener('pointerdown', e => { cancelAnimationFrame(raf); if (e.button || !e.isPrimary) return; const c = chain(e.target); d = null; if (!c) return; const p = VP.pt(e.clientX, e.clientY); d = { id: e.pointerId, c, x: p.x, y: p.y, lx: p.x, ly: p.y, t: performance.now(), v: 0, el: null }; }, true);
  addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return; const p = VP.pt(e.clientX, e.clientY), mx = p.x - d.x, my = p.y - d.y;
    if (!d.el) { if (Math.hypot(mx, my) < 7) return; d.hor = Math.abs(mx) > Math.abs(my) && !!d.c.h || !d.c.v; d.el = d.hor ? d.c.h : d.c.v; if (!d.el) { d = null; return; } d.lx = p.x; d.ly = p.y; return; }
    const k = (d.hor ? d.lx - p.x : d.ly - p.y) / VP.s, n = performance.now(), dt = Math.max(4, n - d.t); d.el[d.hor ? 'scrollLeft' : 'scrollTop'] += k; d.v = d.v * .6 + k / dt * .4; d.lx = p.x; d.ly = p.y; d.t = n;
  }, true);
  const end = e => {
    if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (!q.el) return; UI._drag = performance.now(); let v = performance.now() - q.t > 70 ? 0 : clamp(q.v, -3, 3), l = performance.now();
    const go = () => { const n = performance.now(), dt = n - l; l = n; q.el[q.hor ? 'scrollLeft' : 'scrollTop'] += v * dt; v *= Math.exp(-dt / 260); if (Math.abs(v) > .03 && q.el.isConnected) raf = requestAnimationFrame(go); }; if (v) go();
  };
  addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  addEventListener('click', e => { if (performance.now() - (UI._drag || -1e9) < 250) { e.stopPropagation(); e.preventDefault(); } }, true); // glisser n'est pas toucher
  addEventListener('dragstart', e => e.preventDefault());
};
/* flèches du menu Construire : visibles seulement s'il reste des bâtiments de ce côté */
UI.shopArrows = function () {
  const r = $('#shopRow'), m = r.scrollWidth - r.clientWidth; $('.sh-ar.l').hidden = r.scrollLeft < 6; $('.sh-ar.r').hidden = r.scrollLeft > m - 6;
};
UI.init = function () {
  let dt_ = 0; const rel = ms => { clearTimeout(dt_); dt_ = setTimeout(() => { UI.down = false; }, ms); }; addEventListener('pointerdown', () => { clearTimeout(dt_); UI.down = true; }, true); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => rel(500), true); addEventListener('click', () => { clearTimeout(dt_); UI.down = false; }, true);
  UI.dragScroll(); $('#shopRow').addEventListener('scroll', UI.shopArrows); addEventListener('resize', () => setTimeout(UI.shopArrows, 400));
  for (const [c, s] of [['l', -1], ['r', 1]]) $('.sh-ar.' + c).onclick = () => { const r = $('#shopRow'); r.scrollBy({ left: s * r.clientWidth * .75, behavior: 'smooth' }); };
  $('#btnBuild').onclick = () => UI.openShop();
  $('#shopRow').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.currentTarget.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  $('#btnProfile').onclick = () => UI.openSettings();
  $('#hdvBadge').onclick = () => select({ kind: 'bld', id: townhall().id });
  $('#btnArmy').onclick = () => UI.openArmy(); $('#btnTodo').onclick = () => UI.openTodo();
  $('#plCancel').onclick = () => { endPlace(); };
  $('#plOk').onclick = () => confirmPlace();
  // délégation : fiche + fenêtre
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (el.classList.contains('dis')) return;
    if (a === 'closeModal') UI.closeModal();
    else if (a === 'closeSheet') deselect();
    else if (a === 'upgrade') { if (startUpgrade(G.sel)) UI.closeModal(); }
    else if (a === 'panel') { if (UI.open === 'shop') UI.closeShop(); if (el.dataset.k === 'res' && G.sel) deselect(); UI.openPanel(el.dataset.k); }
    else if (a === 'todoTab') { UI.todoTab = el.dataset.t; UI.renderTodo(); $('#pbody').scrollTop = 0; }
    else if (a === 'upAt') { const [k, id] = el.dataset.k.split(':'); if (startUpgrade(id ? { kind: k, id: +id } : { kind: k })) UI.pressed(el); }
    else if (a === 'goBuild') { UI.todoTab = 'build'; if (UI.open === 'todo') { UI.renderTodo(); $('#pbody').scrollTop = 0; } else { if (G.sel) { UI.open = null; $('#modal').hidden = true; deselect(); } UI.openTodo('build'); } }
    else if (a === 'ptab') { UI.tab = el.dataset.t; UI.renderSettings(); }
    else if (a === 'finish') finishNow(G.sel);
    else if (a === 'move') { const b = getEnt(G.sel).obj; deselect(); startPlace(b.type, b.id); }
    else if (a === 'collect') collect(+el.dataset.id);
    else if (a === 'train') queueUnit(+el.dataset.id, el.dataset.u, +el.dataset.n || 0);
    else if (a === 'untrain') cancelTrain(+el.dataset.id, +el.dataset.i);
    else if (a === 'bless') bless();
    else if (a === 'gate') { G.S.gateOpen = !G.S.gateOpen; save(); UI.refresh(); }
    else if (a === 'patrol') { startPatrol(+el.dataset.k); if (G.S.patrol && UI.open) UI.closeModal(); }
    else if (a === 'claim') { claimLoot(); if (UI.open === 'panel') UI.closeModal(); else if (UI.open === 'todo') UI.renderTodo(); }
    else if (a === 'mk') { UI.mk[el.dataset.k] = el.dataset.r; if (UI.mk.from === UI.mk.to) UI.mk[el.dataset.k === 'from' ? 'to' : 'from'] = RES.find(r => r !== el.dataset.r); UI.renderPanel(); }
    else if (a === 'trade') trade(UI.mk.from, UI.mk.to, G.S.res[UI.mk.from] * +el.dataset.p);
    else if (a === 'tab') { UI.shopTab = el.dataset.t; UI.renderShop(); }
    else if (a === 'place') UI.tryPlace(el.dataset.t, el);
    else if (a === 'closeShop') UI.closeShop();
    else if (a === 'unit') { UI.armySel = el.dataset.u; UI.renderArmy(); }
    else if (a === 'reset') { if (el.dataset.step === '1') { el.dataset.step = '2'; el.textContent = 'Confirmer : tout effacer'; el.classList.add('red'); } else resetGame(); }
    else if (a === 'full') { fullScreen(!document.fullscreenElement); setTimeout(() => UI.open === 'settings' && UI.renderSettings(), 500); }
    else if (a === 'login') { save(); location.href = VG_SITE + '?retour=' + encodeURIComponent(location.href) + '#connexion'; }
    else if (a === 'vgsite') { save(); location.href = VG_SITE; }
    else if (a === 'openShop') UI.openShop();
    else if (a === 'army') { if (el.dataset.u) UI.armySel = el.dataset.u; deselect(); UI.openArmy(); }
  });
};

/* ---------------- HUD ---------------- */
UI.refresh = function () {
  UI.hud();
  if (UI.open === 'shop') UI.updateShopStates();
  if (UI.open === 'army') UI.renderArmy();
  if (UI.open === 'panel') UI.renderPanel();
  if (G.sel && !UI.open) UI.renderSheet();
};
let _hudKey = '';
UI.hud = function () {
  const S = G.S; const lvl = hdvLevel();
  $('#hdvNum').textContent = lvl; if (UI.rk !== rankOf()) { UI.rk = rankOf(); $('#btnProfile').innerHTML = avatarSvg(UI.rk, ''); } const nm = HDV_NAMES[lvl]; if ($('#cityName').textContent !== nm) $('#cityName').textContent = nm;
  for (const r of RES) {
    const cap = capacity(r), v = Math.floor(S.res[r]);
    $('#b-' + r).style.width = Math.min(100, v / cap * 100) + '%';
    $('.rtile[data-r="' + r + '"]').classList.toggle('full', v >= cap);
  }
  const busy = workersBusy(); $('#wk').textContent = (WORKERS - busy) + '/' + WORKERS; $('#wk').classList.toggle('busy', busy >= WORKERS);
  const pw = cityPower(); if (pw !== UI.pw) { if (UI.pw !== undefined && pw > UI.pw) { const e = $('.cp-pw'); e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); } UI.pw = pw; $('#power').textContent = pw.toLocaleString('fr-FR'); }
  const n = Object.values(S.units).reduce((a, b) => a + b, 0); $('#btnArmy').hidden = !(n || countOf('barracks')); $('#armyN').textContent = n;
  const td = UI.todoCount(); $('#todoN').hidden = !td; $('#todoN').textContent = td;
  if (UI.open === 'todo') UI.renderTodo();
};
/* ressources qui jaillissent du bâtiment et filent en arc jusqu'au compteur */
UI.flyRes = function (r, p, n) {
  const tile = $('.rtile[data-r="' + r + '"] .ico'); if (!tile) return; const q = tile.getBoundingClientRect(), t = VP.pt(q.left + q.width / 2, q.top + q.height / 2);
  for (let k = 0; k < n; k++) {
    const e = document.createElement('div'); e.className = 'fly'; e.innerHTML = ico(r); $('#app').appendChild(e); const a = k / n * 6.283 + Math.random(), sx = p.x + Math.cos(a) * (26 + Math.random() * 26), sy = p.y - 14 + Math.sin(a) * (18 + Math.random() * 16), mx = (sx + t.x) / 2 + (Math.random() - .5) * 120, my = Math.min(sy, t.y) + 30 + Math.random() * 50, F = [{ transform: `translate(${p.x}px,${p.y}px) scale(.2)`, opacity: 0, offset: 0, easing: 'cubic-bezier(.2,1.6,.5,1)' }, { transform: `translate(${sx}px,${sy}px) scale(1.25)`, opacity: 1, offset: .32 }];
    for (let i = 1; i <= 6; i++) { const u = i / 6, w = u * u, x = (1 - w) * (1 - w) * sx + 2 * w * (1 - w) * mx + w * w * t.x, y = (1 - w) * (1 - w) * sy + 2 * w * (1 - w) * my + w * w * t.y; F.push({ transform: `translate(${x}px,${y}px) scale(${1.25 - w * .5})`, opacity: 1, offset: .4 + u * .6 }); }
    e.animate(F, { duration: 850 + k * 55, fill: 'both' }).onfinish = () => { e.remove(); UI.pulseRes(r); };
  }
};
/* le compteur monte quand les ressources arrivent */
UI.shown = {}; UI.hold = {};
UI.holdRes = (r, ms) => { UI.hold[r] = Math.max(UI.hold[r] || 0, performance.now() + ms); };
UI.countRes = function () {
  const now = performance.now(); for (const r of RES) { const v = G.S.res[r]; let s = UI.shown[r]; if (s === undefined || v < s) s = v; else if (now > (UI.hold[r] || 0)) s = v - s < 1 ? v : s + (v - s) * .14; UI.shown[r] = s; const e = $('#v-' + r), x = fmtNum(s); if (e.textContent !== x) e.textContent = x; }
};
UI.popBubble = function (id) { const e = UI.bubbles[id]; if (!e) return; delete UI.bubbles[id]; e.classList.add('pop'); e.onclick = null; setTimeout(() => e.remove(), 260); };
UI.pulseRes = function (r) { const e = $('.rtile[data-r="' + r + '"]'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); };
UI.toast = function (msg, kind) {
  for (const q of $('#toasts').children) if (q.textContent === msg) return; // déjà affiché
  const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
  const box = $('#toasts'); box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), 3100);
};
UI.floatText = function (txt, res, id) {
  const h = G.hold[id]; if (!h) return; const p = W.toScreen(h.position.x, 2.4, h.position.z);
  const d = document.createElement('div'); d.className = 'float'; d.innerHTML = ico(res) + txt; d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  $('#labels').appendChild(d); setTimeout(() => d.remove(), 1200);
};

/* ---------------- barre d'actions (élément sélectionné) ---------------- */
UI.openSheet = function (ref) { $('#sheet').hidden = false; $('#dock').classList.add('hide'); UI.renderSheet(); };
UI.closeSheet = function () { $('#sheet').hidden = true; if (!UI.open && !G.place) { $('#dock').classList.remove('hide'); } };
const arrow = ico('go');
function statRow(i, label, cur, next) { return `<div class="stat">${ico(i)}<span>${label}</span><b>${cur}</b>${next !== undefined && next !== cur ? `<em>${arrow}${next}</em>` : ''}</div>`; }
const abtn = (act, i, label, o) => { o = o || {}; return `<button class="ab ${o.c || ''}" data-act="${act}" ${o.a || ''}><span class="ab-i">${ico(i)}${o.n ? `<i>${o.n}</i>` : ''}</span><span class="ab-t" ${o.id ? `id="${o.id}"` : ''}>${label}</span></button>`; };
const pan = (k, i, label, o) => abtn('panel', i, label, { ...o, a: `data-k="${k}"` });
const upPct = u => ((1 - Math.max(0, u.end - Date.now()) / (u.total * 1000)) * 100).toFixed(1) + '%', upLeft = u => fmtLeft((u.end - Date.now()) / 1000);
const upBar = u => `<div class="progress"><span class="pg-bar" style="width:${upPct(u)}"></span><b class="pg-txt">${upLeft(u)}</b></div>`;

UI.renderSheet = function () {
  const ref = G.sel; let name, sub, bar = '', act = '';
  {
    const ent = getEnt(ref); if (!ent) { deselect(); return; } const o = ent.obj, d = ent.d, L = o.level, isB = ent.kind === 'bld', info = upInfo(ent);
    name = d.id === 'townhall' ? HDV_NAMES[L] : d.name; sub = o.up && !L ? 'En construction' : 'Niveau ' + L; if (o.up) bar = upBar(o.up);
    act = pan('info', 'info2', 'Infos');
    if (o.up) act += pan('up', 'bolt', 'Terminer', { c: 'gold' }); else if (info.reason !== 'max') act += pan('up', 'up2', 'Améliorer', { c: info.ok ? 'green' : 'slate' });
    if (L >= 1) {
      if (d.prod) act += abtn('collect', d.prod.res, fmtNum(o.stored), { a: `data-id="${o.id}" aria-label="Récolter"`, id: 'stored', c: 'gold' });
      if (d.trains) act += pan('train', 'helmet', 'Entraîner', { c: 'red', n: o.q.length || '' });
      if (d.housing) act += abtn('army', 'sword', 'Armée', { c: 'red' });
      if (d.trade) act += pan('market', 'scales', 'Échanger'); if (d.bless) act += pan('bless', 'sun', 'Bénir');
    }
    if (ent.kind === 'gate') act += pan('patrol', 'map', 'Patrouille', { n: G.S.patrol && G.S.patrol.back ? '!' : '' }) + abtn('gate', 'gate', G.S.gateOpen ? 'Fermer' : 'Ouvrir');
    if (isB && !d.fixed && !o.up) act += abtn('move', 'move', 'Déplacer');
  }
  const h = `<div class="ab-name"><b>${name}</b><span>${sub}</span></div>${bar}<div class="ab-row">${act}</div>`; if (UI._sh !== h || !$('#sheet').firstChild) { UI._sh = h; $('#sheet').innerHTML = h; }
};

/* ---------------- panneaux ---------------- */
/* liste [icône, libellé, valeur, valeur suivante] */
function statList(ent) {
  const o = ent.obj, d = ent.d, L = Math.max(1, o.level), N = L + 1, S = [], max = o.level >= (d.maxLevel || MAX_HDV);
  const add = (i, l, c, n) => S.push([i, l, c, max ? undefined : n]);
  if (ent.kind === 'walls') { add('heart', 'Solidité', fmtNum(wallHp(L)), fmtNum(wallHp(N))); add('up', 'Production', '+' + 2 * (L - 1) + ' %', '+' + 2 * L + ' %'); add('people', 'Sentinelles', guardCount(), Math.min(8, 2 + Math.floor(L * .6))); return S; }
  if (ent.kind === 'gate') { add('heart', 'Solidité', fmtNum(wallHp(L)), fmtNum(wallHp(N))); add('chest', 'Butin', '+' + 5 * (L - 1) + ' %', '+' + 5 * L + ' %'); return S; }
  if (d.id === 'townhall') { add('chest', 'Stock par ressource', fmtNum(hdvCap(L)), fmtNum(hdvCap(N))); add('castle', 'Niveau max. des bâtiments', L, N); }
  if (d.prod) { add(d.prod.res, 'Production', fmtNum(rateOf(o) * 60) + '/min', fmtNum(rateOf(o, N) * 60) + '/min'); add('chest', 'Réserve du bâtiment', fmtNum(prodCap(d, L)), fmtNum(prodCap(d, N))); }
  if (d.store) add(d.store[0], 'Capacité', '+' + fmtNum(storeCap(L)), '+' + fmtNum(storeCap(N)));
  if (d.housing) add('people', 'Places', housingCap(L), housingCap(N));
  if (d.trains) { const U = UNITS[d.trains]; add('heart', 'Vie du ' + U.name.toLowerCase(), unitStat(U, 'hp', L), unitStat(U, 'hp', N)); add('sword', 'Dégâts', unitStat(U, 'dmg', L), unitStat(U, 'dmg', N)); }
  if (d.fx) { const a = d.fx(L), b = d.fx(N); add({ forge: 'sword', infirmary: 'heart', market: 'scales', chapel: 'sun', well: 'wheat' }[d.id] || 'star', a[0], a[1], b[1]); }
  if (d.decor) add('star', 'Production', '+2 %');
  add('shield', 'Puissance', fmtNum(Math.round(d.size * 8 * Math.pow(L, 1.45))), fmtNum(Math.round(d.size * 8 * Math.pow(N, 1.45)))); return S;
}
const stage = (ent, L, cls) => `<div class="pic ${cls || ''}">${ent.kind === 'bld' ? `<img alt="" src="${W.thumb(ent.d.id, Math.max(1, L), 320)}">` : ico(ent.kind === 'walls' ? 'wall' : 'gate')}<span class="pic-lv">Niveau ${Math.max(1, L)}</span></div>`;
const needs = c => `<div class="needs">${Object.keys(c).map(r => `<div class="need ${G.S.res[r] < c[r] ? 'bad' : ''}" data-r="${r}" data-n="${c[r]}">${ico(r)}<span><b>${fmtNum(c[r])}</b><small>${fmtNum(G.S.res[r])} en stock</small></span></div>`).join('') || '<div class="need"><b>Gratuit</b></div>'}</div>`;
const PANELS = {
  info() {
    const ent = getEnt(G.sel); if (!ent) return null; const d = ent.d, L = ent.obj.level, th = d.id === 'townhall';
    const gal = th ? `<div class="sec">Les quinze hôtels de ville</div><div class="gal">${HDV_NAMES.slice(1).map((n, k) => { const i = k + 1, im = W.thumbCached('townhall', i); return `<figure class="${i === L ? 'now' : i > L ? 'far' : ''}"><span data-gal="${i}">${im ? `<img alt="" src="${im}">` : '<span class="ph"></span>'}</span><b>${i}</b><figcaption>${n}</figcaption></figure>`; }).join('')}</div>` : '';
    return { t: th ? HDV_NAMES[L] : d.name, c: 'mid', h: `<div class="two ${th ? 'th' : ''}">${stage(ent, L)}<div><p class="lead">${d.desc}</p><div class="stats">${statList(ent).map(s => statRow(s[0], s[1], s[2])).join('')}</div></div></div>${gal}` };
  },
  up() {
    const ent = getEnt(G.sel); if (!ent) return null; const o = ent.obj, d = ent.d, L = o.level, th = d.id === 'townhall', nm = th ? 'Hôtel de ville' : d.name;
    if (o.up) return { t: nm, c: 'mid', h: `<div class="two">${stage(ent, o.up.to)}<div><p class="lead">${L ? 'Passage au niveau ' + o.up.to + (th ? ' : ' + HDV_NAMES[o.up.to] : '') : 'Construction en cours'}. Tes ouvriers s'en occupent.</p>${upBar(o.up)}<div class="sec">Terminer tout de suite</div><div id="fin">${needs(finishCost(ent))}</div></div></div>`, f: `<button class="btn gold" data-act="finish">${ico('bolt')}Terminer maintenant</button>` };
    const info = upInfo(ent); if (info.reason === 'max') return PANELS.info();
    const lock = info.reason === 'hdv', miss = info.reason === 'build' ? hdvMissing() : [], mn = missingN(), u = th ? unlocksAt(L + 1) : null, un = u ? [...u.blds.map(x => [W.thumb(x.id, 1), x.name]), ...u.units.map(x => [W.unitThumb(x.id), x.name])] : [];
    const pics = ent.kind === 'bld' ? `<div class="evo">${stage(ent, L, 'old')}<span class="evo-a">${arrow}</span>${stage(ent, L + 1, 'new')}</div>` : stage(ent, L + 1, 'new');
    return { t: th ? 'Hôtel de ville : ' + HDV_NAMES[L + 1] : nm + ' : niveau ' + (L + 1), c: 'mid', h: `<div class="two up">${pics}<div><div class="stats one">${statList(ent).map(s => statRow(...s)).join('')}</div>${miss.length ? `<div class="sec">À construire d'abord</div><div class="unl">${miss.map(m => `<span><img alt="" src="${W.thumb(m.d.id, 1)}">${m.d.name} ${m.have}/${m.need}</span>`).join('')}</div>` : ''}</div></div>${un.length ? `<div class="sec">Débloque</div><div class="unl">${un.map(x => `<span><img alt="" src="${x[0]}">${x[1]}</span>`).join('')}</div>` : ''}`,
      f: lock ? `<p class="why">${ico('lock')}Il faut d'abord l'hôtel de ville au niveau ${info.next}.</p>` : miss.length ? `<p class="why">${ico('lock')}Encore ${mn} bâtiment${mn > 1 ? 's' : ''} à construire avant d'améliorer.</p><button class="btn green" data-act="goBuild">${ico('hammer')}Construire</button>` : `${needs(info.cost)}<button class="btn green ${info.ok ? '' : 'off'}" id="upBtn" data-act="upgrade"><span class="bt">Améliorer</span><small>${ico('clock')}${fmtTime(info.dur)}</small></button>` };
  },
  train() {
    const ent = getEnt(G.sel); if (!ent || !ent.d.trains) return null; const o = ent.obj, U = UNITS[ent.d.trains], L = Math.max(1, o.level), h = housing();
    return { t: ent.d.name, c: 'mid', h: `<div class="two"><div class="pic unit"><img alt="" src="${W.unitThumb(U.id, 320, 384)}"><span class="pic-lv">${U.name}</span></div><div><div class="stats">${statRow('heart', 'Vie', unitStat(U, 'hp', L))}${statRow('sword', 'Dégâts', unitStat(U, 'dmg', L))}${statRow('helmet', 'En service', G.S.units[U.id])}${statRow('hourglass', 'Durée', fmtTime(trainTime(U)))}</div>
      <div class="house">${ico('people')}<div class="progress"><span style="width:${h.cap ? Math.min(100, h.used / h.cap * 100) : 0}%"></span><b>${h.used} / ${h.cap} places</b></div></div><div class="sec">File d'entraînement</div><div class="queue" id="queue">${UI.queueHtml(o)}</div></div></div>`,
      f: `${needs(U.cost)}<button class="btn green" data-act="train" data-id="${o.id}" data-u="${U.id}"><span class="bt">Entraîner</span></button><button class="btn green x5" data-act="train" data-n="5" data-id="${o.id}" data-u="${U.id}"><span class="bt">× 5</span></button>` };
  },
  market() { const ent = getEnt(G.sel); return ent && { t: 'Marché', c: 'small', h: UI.marketHtml(ent.obj.level) }; },
  bless() { const b = G.S.bless, off = b && Date.now() < b.next; return { t: 'Chapelle', c: 'small', h: `<div class="bigico">${ico('sun')}</div><p class="lead mid" id="blTxt">${UI.blessTxt()}</p>`, f: `<button class="btn green ${off ? 'off' : ''}" data-act="bless" id="blBtn"><span class="bt">Bénir le domaine</span></button>` }; },
  patrol() { return { t: 'Patrouille', c: 'small', h: UI.patrolHtml() }; },
  res() {
    const up = allUps(), row = r => { const v = G.S.res[r], c = capacity(r), m = G.S.blds.filter(b => B[b.type].prod && B[b.type].prod.res === r && b.level >= 1 && !b.up).reduce((a, b) => a + rateOf(b) * 60, 0); return `<div class="rrow">${ico(r)}<div><div class="rr-t"><b>${RES_NAME[r]}</b><span>+${fmtNum(m)}/min</span></div><div class="progress ${v >= c ? 'full' : ''}"><span style="width:${Math.min(100, v / c * 100)}%"></span><b>${fmtNum(v)} / ${fmtNum(c)}</b></div></div></div>`; };
    return { t: 'Réserves', c: 'mid', h: `<div class="rgrid">${['wheat', 'wood', 'stone', 'gold'].map(row).join('')}</div><div class="sec">Ouvriers</div><div class="wgrid">${[0, 1].map(k => { const u = up[k], n = u && (u.kind === 'bld' ? B[u.obj.type] : SPECIAL[u.kind]).name; return `<div class="wrow">${ico('worker')}<div><b>${u ? n : 'Libre'}</b><small>${u ? 'Niveau ' + u.obj.up.to + ', encore ' + upLeft(u.obj.up) : 'Prêt pour un chantier'}</small></div></div>`; }).join('')}</div>` };
  }
};
UI.openPanel = function (k) {
  const p = PANELS[k](); if (!p) return; UI.P = k; UI.setModal(p.t, p.h, 'panel', p.f); UI.asWin(p.c === 'small' ? 'fit' : p.c); UI.fillGal();
  const n = $('.gal .now'); if (n) n.parentNode.scrollLeft = n.offsetLeft - n.parentNode.clientWidth / 2 + 50;
};
UI.renderPanel = function () { // remplace le contenu sans perdre le défilement
  const p = PANELS[UI.P](); if (!p) { UI.closeModal(); return; } const b = $('#pbody'), y = b.scrollTop, g = $('.gal'), x = g ? g.scrollLeft : 0;
  $('#panel h2').textContent = p.t; b.innerHTML = p.h; $('#pfoot').innerHTML = p.f || ''; $('#pfoot').hidden = !p.f; b.scrollTop = y; if ($('.gal')) $('.gal').scrollLeft = x; UI.fillGal();
};
UI.fillGal = function () {
  if (UI._gal) return; const step = () => { const e = $$('[data-gal]').find(x => !x.querySelector('img')); if (!e || UI.open !== 'panel') { UI._gal = 0; return; } e.innerHTML = `<img alt="" src="${W.thumb('townhall', +e.dataset.gal)}">`; UI._gal = requestAnimationFrame(step); };
  if ($('[data-gal]')) UI._gal = requestAnimationFrame(step);
};
UI.queueHtml = function (b) {
  if (!b.q.length) return '<span class="q-empty">Personne en formation pour le moment.</span>';
  const q0 = b.q[0], tot = q0.s || UNITS[q0.u].time, lf = Math.max(0, (q0.end - Date.now()) / 1000);
  return b.q.map((q, i) => `<button class="qslot ${i ? '' : 'now'}" data-act="untrain" data-id="${b.id}" data-i="${i}" aria-label="Annuler"><img alt="" src="${W.unitThumb(q.u)}">${i ? '' : `<span class="qp" style="width:${(100 - lf / tot * 100).toFixed(0)}%"></span><b>${fmtClock(lf)}</b>`}<i>${ico('x')}</i></button>`).join('');
};
UI.blessTxt = function () {
  const b = G.S.bless, n = Date.now(); if (b && n < b.end) return 'Bénédiction active encore ' + fmtLeft((b.end - n) / 1000) + ' : production +50 %.';
  if (b && n < b.next) return 'Les moines se reposent. Prochaine bénédiction dans ' + fmtLeft((b.next - n) / 1000) + '.'; return 'Les moines sont prêts : toute la production augmente de 50 % pendant quelques minutes.';
};
UI.marketHtml = function (L) {
  const k = UI.mk, rt = marketRate(L), S = G.S.res, row = (key, lab) => `<div class="mk-col"><span>${lab}</span><div>${RES.map(r => `<button class="mk-r ${k[key] === r ? 'on' : ''}" data-act="mk" data-k="${key}" data-r="${r}" aria-label="${RES_NAME[r]}">${ico(r)}</button>`).join('')}</div></div>`;
  return `<div class="mk">${row('from', 'Je donne')}${ico('swap')}${row('to', 'Je reçois')}</div><div class="offers">${[.1, .25, .5].map(p => { const n = Math.floor(S[k.from] * p); return `<button class="offer" data-act="trade" data-p="${p}"><span class="chip">${ico(k.from)}${fmtNum(n)}</span>${arrow}<span class="chip">${ico(k.to)}${fmtNum(n * rt)}</span></button>`; }).join('')}</div><p class="note">Taux de change : ${Math.round(rt * 100)} %. Améliore le marché pour y gagner.</p>`;
};
UI.patrolHtml = function () {
  const p = G.S.patrol;
  if (p && p.back) return `<p class="lead">Tes troupes sont rentrées avec du butin.</p><div class="loot">${chipsPlain(p.loot)}</div><div class="cta"><button class="btn green" data-act="claim">${ico('chest')}Prendre le butin</button></div>`;
  if (p) return `<p class="lead">Ton armée explore les environs. Elle rapportera :</p><div class="loot">${chipsPlain(p.loot)}</div><div class="progress"><span id="ptBar" style="width:${upPct(p)}"></span><b id="ptTxt">${upLeft(p)}</b></div>`;
  if (armyPower()) return `<p class="lead">Ton armée part explorer la région et rapporte des ressources. Plus elle est puissante, plus le butin est gros.</p><div class="offers">${PATROLS.map((q, k) => `<button class="offer pt" data-act="patrol" data-k="${k}"><b>${ico('hourglass')}${fmtTime(patrolTime(k))}</b>${chipsPlain(patrolLoot(k))}<span class="go">Partir</span></button>`).join('')}</div>`;
  return `<p class="lead">Entraîne des troupes pour les envoyer chercher des ressources.</p>`;
};
const chipsPlain = c => '<span class="chips">' + Object.keys(c).map(r => `<span class="chip">${ico(r)}${fmtNum(c[r])}</span>`).join('') + '</span>';
UI.tickSheet = function () {
  const now = Date.now(), pt = $('#ptBar'); if (pt && G.S.patrol) { pt.style.width = upPct(G.S.patrol); $('#ptTxt').textContent = upLeft(G.S.patrol); }
  const bt = $('#blTxt'); if (bt) { bt.textContent = UI.blessTxt(); $('#blBtn').classList.toggle('off', !!(G.S.bless && now < G.S.bless.next)); }
  if (UI.open === 'panel' && UI.P === 'res') UI.renderPanel();
  const ent = getEnt(G.sel); if (!ent) return; const o = ent.obj;
  if (o.up) { $$('.pg-bar').forEach(e => { e.style.width = upPct(o.up); }); $$('.pg-txt').forEach(e => { e.textContent = upLeft(o.up); }); const f = $('#fin'); if (f) f.innerHTML = needs(finishCost(ent)); }
  const st = $('#stored'); if (st && ent.d.prod) st.textContent = fmtNum(o.stored);
  $$('#panel .need[data-r]').forEach(c => { c.classList.toggle('bad', G.S.res[c.dataset.r] < +c.dataset.n); c.querySelector('small').textContent = fmtNum(G.S.res[c.dataset.r]) + ' en stock'; });
  const ub = $('#upBtn'); if (ub) ub.classList.toggle('off', !upInfo(ent).ok);
  const q0 = $('#queue .qslot.now'); if (q0 && o.q && o.q.length) { const q = o.q[0], lf = Math.max(0, (q.end - now) / 1000); q0.querySelector('b').textContent = fmtClock(lf); q0.querySelector('.qp').style.width = (100 - lf / (q.s || UNITS[q.u].time) * 100).toFixed(0) + '%'; }
};

/* ---------------- fenêtres ---------------- */
// fenêtre centrée devant le domaine, qui reste visible dans l'ombre des deux côtés
UI.asWin = function (c) { $('#panel').classList.add('small', 'win'); if (c) $('#panel').classList.add(c); UI.win = true; W.backTo = 1; };
UI.noWin = function () { UI.win = false; W.backTo = 0; };
UI.setModal = function (title, html, id, foot) {
  if (UI.open === 'army' && id !== 'army') UI.armyStop();
  $('#shop').hidden = true; UI.open = id; UI.noWin(); $('#modal').hidden = false; $('#panel').className = 'panel';
  $('#panel').innerHTML = `<div class="p-head"><h2>${title}</h2></div><button class="xbtn" data-act="closeModal" aria-label="Fermer">${ico('x')}</button><div class="p-body" id="pbody">${html}</div><div class="p-foot" id="pfoot" ${foot ? '' : 'hidden'}>${foot || ''}</div>`;
  $('#dock').classList.add('hide'); $('#sheet').hidden = true;
};
UI.closeModal = function () {
  if (UI.open === 'army') UI.armyStop();
  UI.open = null; UI.noWin(); $('#modal').hidden = true;
  if (G.sel && !G.place) { UI.openSheet(G.sel); } else if (!G.place) $('#dock').classList.remove('hide');
  UI.hud();
};
UI.closeAll = function () {
  if (UI.open === 'army') UI.armyStop();
  $('#shop').hidden = true;
  UI.open = null; UI.noWin(); $('#modal').hidden = true; $('#sheet').hidden = true; $('#dock').classList.remove('hide'); G.sel = null;
  clearMark();
};

/* ---------------- menu de construction (tiroir en bas de l'écran) ---------------- */
const CAT_ICON = { res: 'pick', sto: 'chest', mil: 'sword', sup: 'sun', dec: 'flag' };
function roleOf(d) {
  if (d.prod) return { i: d.prod.res, t: 'Produit ' + Math.round(prodRate(d, 1) * rankMul() * 60) + ' ' + RES_NAME[d.prod.res].toLowerCase() + '/min' };
  if (d.store) return { i: d.store[0], t: 'Stocke ' + d.store.map(r => RES_NAME[r].toLowerCase()).join(' et ') };
  if (d.housing) return { i: 'people', t: 'Loge ton armée' };
  if (d.trains) return { i: 'sword', t: 'Entraîne : ' + UNITS[d.trains].name.toLowerCase() + 's' };
  if (d.decor) return { i: 'flag', t: 'Production +2 %' };
  if (d.trade) return { i: 'gold', t: 'Troc de ressources' };
  if (d.fx) return { i: 'up', t: { forge: 'Troupes +4 %/niv.', infirmary: 'Formation −3 %/niv.', well: 'Blé +2 %/niv.', chapel: 'Production +50 %' }[d.id] };
  return { i: 'clock', t: 'Soutien' };
}
function shopState(d) {
  const lvl = hdvLevel(); const locked = lvl < d.hdv; const max = countAllowed(d, lvl), have = countOf(d.id);
  const full = !locked && have >= max; const cost = costFor(d, 1); const poor = !locked && !full && !canAfford(cost);
  return { locked, full, poor, max, have, cost, ok: !locked && !full && !poor };
}
UI.openShop = function () {
  if (G.sel) deselect();
  UI.open = 'shop'; $('#shop').hidden = false; $('#dock').classList.add('hide');
  // ouvre sur le premier onglet où il reste quelque chose à construire
  const avail = c => Object.values(B).some(d => d.cat === c && !d.fixed && shopState(d).ok);
  if (!avail(UI.shopTab)) { const c = CATS.find(c => avail(c.id)); if (c) UI.shopTab = c.id; }
  UI.renderShop(true);
};
UI.closeShop = function () {
  if (UI.open !== 'shop') return;
  UI.open = null; $('#shop').hidden = true; $('#dock').classList.remove('hide'); UI.hud();
};
UI.renderShop = function (first) {
  const row = $('#shopRow'); const keep = first ? 0 : row.scrollLeft;
  $('#shopTabs').innerHTML = CATS.map(c => {
    const n = Object.values(B).filter(d => d.cat === c.id && !d.fixed && shopState(d).ok).length;
    return `<button class="stab ${UI.shopTab === c.id ? 'on' : ''}" role="tab" aria-selected="${UI.shopTab === c.id}" data-act="tab" data-t="${c.id}">${ico(CAT_ICON[c.id])}<span>${c.name}</span>${n ? `<i>${n}</i>` : ''}</button>`;
  }).join('');
  const free = WORKERS - workersBusy();
  $('#shopWk').innerHTML = `${ico('worker')}<b class="${free ? '' : 'bad'}">${free}/${WORKERS}</b>`;
  const list = Object.values(B).filter(d => d.cat === UI.shopTab && !d.fixed).sort((a, b) => a.hdv - b.hdv || a.c - b.c);
  row.innerHTML = list.map(d => {
    const st = shopState(d), role = roleOf(d); const img = W.thumbCached(d.id, 1);
    const badge = st.locked ? '' : `<span class="bc-cnt ${st.full ? 'max' : ''}">${st.have}/${st.max}</span>`;
    const foot = st.locked ? `<span class="bc-why">${ico('lock')}Hôtel de ville niv. ${d.hdv}</span>`
      : st.full ? `<span class="bc-why">Maximum atteint</span>`
      : chips(st.cost);
    return `<button class="bcard ${st.locked ? 'locked' : ''} ${st.full ? 'full' : ''} ${st.poor ? 'poor' : ''}" data-act="place" data-t="${d.id}">
      <span class="bc-th" data-th="${d.id}">${img ? `<img alt="" src="${img}">` : '<span class="ph"></span>'}${badge}${st.locked || st.full ? '' : `<span class="bc-time">${ico('clock')}${fmtTime(durFor(d, 1))}</span>`}</span>
      <span class="bc-body"><b class="bc-name">${d.name}</b><span class="bc-role">${ico(role.i)}<span>${role.t}</span></span><span class="bc-foot">${foot}</span></span></button>`;
  }).join('');
  row.scrollLeft = keep; UI.shopArrows();
  UI.fillThumbs();
};
UI.updateShopStates = function () { UI.renderShop(false); };
UI.fillThumbs = function () {
  const els = $$('#shopRow [data-th]').filter(el => !el.querySelector('img')); let i = 0;
  const step = () => {
    if (UI.open !== 'shop') return;
    for (let k = 0; k < 2 && i < els.length; k++, i++) {
      const el = els[i]; if (!el.isConnected) continue;
      const ph = el.querySelector('.ph'); const im = new Image(); im.alt = ''; im.src = W.thumb(el.dataset.th, 1); if (ph) ph.replaceWith(im);
    }
    if (i < els.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
UI.tryPlace = function (t, el) {
  const d = B[t]; const st = shopState(d);
  const nope = msg => { UI.toast(msg); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };
  if (st.locked) return nope(d.name + " : débloqué à l'hôtel de ville niveau " + d.hdv + '.');
  if (st.full) return nope(d.name + ' : ' + st.have + '/' + st.max + ", améliore l'hôtel de ville pour en construire plus.");
  if (st.poor) {
    const miss = Object.keys(st.cost).filter(r => G.S.res[r] < st.cost[r]).map(r => fmtNum(st.cost[r] - Math.floor(G.S.res[r])) + ' ' + RES_NAME[r].toLowerCase());
    return nope('Il manque ' + miss.join(' et ') + '.');
  }
  if (workersBusy() >= WORKERS) return nope('Tes ' + WORKERS + " ouvriers sont occupés : attends la fin d'un chantier.");
  startPlace(t);
};

/* armée */
UI.openArmy = function () { if (G.sel) deselect(); if (!UI.armySel || !UNITS[UI.armySel]) UI.armySel = 'knight'; UI.renderArmy(true); };
UI.renderArmy = function (first) {
  const lvl = hdvLevel(), h = housing(), sel = UI.armySel, U = UNITS[sel], locked = lvl < U.hdv;
  const bl = G.S.blds.filter(b => b.type === U.bld && b.level >= 1), tb = unitLevel(sel), n = G.S.units[sel];
  const tabs = Object.values(UNITS).map(u => `<button class="utab ${u.id === sel ? 'on' : ''} ${lvl < u.hdv ? 'locked' : ''}" data-act="unit" data-u="${u.id}"><img alt="" src="${W.unitThumb(u.id)}"><b>${u.name}</b>${lvl < u.hdv ? ico('lock') : `<i>${G.S.units[u.id]}</i>`}</button>`).join('');
  const best = bl.slice().sort((a, b) => a.q.length - b.q.length)[0], wait = bl.reduce((a, b) => a + b.q.length, 0);
  const right = `<div class="armybar"><div class="pw">${ico('sword')}<span>Puissance</span><b>${armyPower().toLocaleString('fr-FR')}</b></div><div class="house">${ico('people')}<div class="progress"><span style="width:${h.cap ? Math.min(100, h.used / h.cap * 100) : 0}%"></span><b>${h.used} / ${h.cap} places</b></div></div></div>
    <p class="lead">${U.desc}</p>
    <div class="stats">${statRow('heart', 'Vie', unitStat(U, 'hp', tb))}${statRow('sword', 'Dégâts', unitStat(U, 'dmg', tb))}${statRow('flag', 'Portée', U.range)}${statRow('go', 'Vitesse', U.speed)}${statRow('people', 'Places', U.space)}${statRow('hourglass', 'Durée', fmtTime(trainTime(U)))}</div>
    ${locked ? `<p class="why">${ico('lock')}Débloqué à l'hôtel de ville niveau ${U.hdv}.</p>` : !best ? `<p class="why">Il faut d'abord construire : ${B[U.bld].name}.</p><div class="cta"><button class="btn green" data-act="openShop">${ico('hammer')}Construire</button></div>`
      : `<div class="cta">${chips(U.cost)}<button class="btn green" data-act="train" data-id="${best.id}" data-u="${sel}">Entraîner</button><button class="btn green x5" data-act="train" data-n="5" data-id="${best.id}" data-u="${sel}">× 5</button></div>${wait ? `<p class="note">${wait} en formation.</p>` : ''}`}`;
  if (first) UI.setModal('Armée', `<div class="army2"><div class="a-left"><div class="stage" id="stage"><div class="cap"><h3></h3><small></small></div></div><div class="utabs"></div></div><div id="armyR"></div></div><div id="armyP"></div>`, 'army'), UI.asWin('wide');
  $('#panel .utabs').innerHTML = tabs; $('#armyR').innerHTML = right; $('#armyP').innerHTML = `<div class="sec">Patrouille</div>${UI.patrolHtml()}`; $('#stage h3').textContent = U.name; $('#stage small').textContent = U.sub;
  if (first || UI.armyType !== sel) UI.armyStart(sel); // le modèle 3D n'est refait que si l'on change de troupe
};
UI.armyStart = function (type) {
  const u = makeUnit(type); const rad = { knight: .8, cavalry: 1.3, archer: .8, ballista: 1.2 }[type];
  const h = new THREE.Group(); h.add(u); UI.armyUnit = u; UI.armyType = type;
  W.previewSet(h, rad, true); W.stageSet(type);
  const P = W.preview; const st = $('#stage'); const w = 640, hh = Math.round(640 * (st.clientHeight || 330) / (st.clientWidth || 600));
  P.r.setSize(w, hh, false); P.cam.aspect = w / hh; P.cam.updateProjectionMatrix();
  P.r.live = true; P.c.style.cssText = ''; st.insertBefore(P.c, st.firstChild); UI.armyOn = true;
};
UI.armyStop = function () { UI.armyOn = false; UI.armyType = null; UI.armyUnit = null; const P = W.preview; if (P) { W.stageSet(null); P.r.live = false; } if (P && P.c.parentNode) P.c.remove(); if (P) { if (P.holder) P.sc.remove(P.holder); P.holder = null; P.r.setSize(256, 256, false); } };

/* déblocage */
UI.showUnlock = function (level) {
  const u = unlocksAt(level);
  const more = Object.values(B).filter(d => !d.fixed && d.hdv < level && (d.count || []).some(c => c[0] === level));
  let i = 0;
  const bCard = d => `<div class="lu-card bld" style="--i:${i++}"><span class="lu-new">Nouveau</span><div class="lu-pic"><img alt="" src="${W.thumb(d.id, 1)}"></div><b>${d.name}</b><small>${roleOf(d).t}</small></div>`;
  const uCard = x => `<div class="lu-card unit" style="--i:${i++}"><span class="lu-new">Nouveau</span><div class="lu-pic"><img alt="" src="${W.unitThumb(x.id)}"></div><b>${x.name}</b><small>${x.sub}</small>
    <span class="lu-stats"><span title="Points de vie">${ico('heart')}${unitStat(x, 'hp', 1)}</span><span title="Dégâts">${ico('sword')}${unitStat(x, 'dmg', 1)}</span></span></div>`;
  const sec = (t, n) => `<div class="lu-sec"><span>${t}</span><i>${n}</i></div>`;
  const html = `<div class="lu">
    <div class="lu-hero">
      <div class="lu-rays"></div><div class="lu-glow"></div>
      <img class="lu-th" alt="" src="${W.thumb('townhall', level, 480)}">
      <div class="lu-ribbon"><span>Niveau</span><b>${level}</b></div>
      <div class="lu-hname">${HDV_NAMES[level]}</div>
      <button class="btn green" data-act="closeModal">Continuer</button>
    </div>
    <div class="lu-main">
      <div class="lu-kicker">Nouvel hôtel de ville</div>
      <h2>${HDV_NAMES[level]}</h2>
      <p class="lu-sub">Tes bâtiments peuvent maintenant monter jusqu'au <b>niveau ${level}</b>.</p>
      <div class="lu-scroll">
        ${u.blds.length ? sec('Nouveaux bâtiments', u.blds.length) + `<div class="lu-row">${u.blds.map(bCard).join('')}</div>` : ''}
        ${u.units.length ? sec('Nouvelles troupes', u.units.length) + `<div class="lu-row">${u.units.map(uCard).join('')}</div>` : ''}
        ${more.length ? sec('Et aussi', more.length) + `<div class="lu-chips">${more.map(d => `<span class="lu-chip"><img alt="" src="${W.thumb(d.id, 1)}">+1 ${d.name.toLowerCase()}</span>`).join('')}</div>` : ''}
      </div>
    </div>
  </div>`;
  UI.setModal('', html, 'unlock');
  const pn = $('#panel'); pn.classList.add('lvlup'); pn.querySelector('.p-head').remove(); pn.querySelector('.xbtn').remove();
};

/* réglages */
/* compte Vortex Games, dans Profil > Paramètres */
const VG_SITE = 'https://timothee911.github.io/Vortex-Games/', escT = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
UI.account = () => { const s = accUid() && window.TimAccount.session(); return s ? { name: s.pseudo || (s.email || '').split('@')[0] || 'Mon compte', email: s.email || '', photo: /^https:\/\/[^\s"'<>]+$/.test(s.photo || '') ? s.photo : '' } : null; };
UI.accountRow = function () {
  if (!window.TimAccount) return ''; const a = UI.account();
  if (!a) return `<div class="opt acc"><i class="acc-a off">${ico('people')}</i><span><b>Pas connecté</b>Ta progression n'est pas gardée. Connecte-toi pour la retrouver partout.</span><button class="btn green" data-act="login">Se connecter</button></div>`;
  const d = document.querySelector('#tim-acc .d'), bad = d && /\b(nodb|big)\b/.test(d.className), off = d && /\berr\b/.test(d.className);
  return `<div class="opt acc"><i class="acc-a">${a.photo ? `<img src="${escT(a.photo)}" alt="">` : escT(a.name[0].toUpperCase())}</i><span><b>Connecté : ${escT(a.name)}</b>${escT(a.email)}<em class="${bad ? 'bad' : ''}">${bad ? 'Sauvegarde en ligne impossible' : off ? 'Hors ligne : partie gardée sur ce téléphone, envoyée dès que possible' : ACC.late ? 'Ta partie hors ligne arrive en ligne petit à petit' : 'Progression sauvegardée en ligne'}</em></span><button class="btn blue" data-act="vgsite">Mon compte</button></div>`;
};
/* bouton retour d'Android : ferme ce qui est ouvert. Répond false s'il n'y avait rien à fermer */
window.csRetour = () => { if (G.place) endPlace(); else if (UI.open === 'shop') UI.closeShop(); else if (UI.open) UI.closeModal(); else if (G.sel) deselect(); else return false; return true; };
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.closest('.acc-a,.prof,#profile,#prof')) { const a = UI.account(); t.replaceWith(a ? a.name[0].toUpperCase() : ''); } }, true); // photo du compte sans internet
/* plein écran : direct sur Android ; sur iPhone il faut passer par l'écran d'accueil */
const inApp = /CrownStoneApp/.test(navigator.userAgent); // l'application Android
const standalone = () => inApp || navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement;
const canFull = () => !!(document.documentElement.requestFullscreen && document.fullscreenEnabled);
function fullScreen(on) {
  if (!canFull()) return; if (!on) { document.exitFullscreen().catch(() => { }); return; }
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { })).catch(() => { });
}
UI.screenRow = function () {
  if (standalone()) return ''; if (canFull()) return `<div class="opt">${ico('go')}<span><b>Plein écran</b>Cache les barres du téléphone.</span><button class="sw ${document.fullscreenElement ? 'on' : ''}" data-act="full" role="switch" aria-checked="${!!document.fullscreenElement}" aria-label="Plein écran"><i></i></button></div>`;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? `<div class="opt">${ico('go')}<span><b>Plein écran sur iPhone</b>Dans Safari : Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite le jeu avec son icône.</span></div>` : '';
};
/* recommencer : ce que l'on gagne au prochain rang, et l'échelle des rangs */
UI.resetRow = function () {
  const r = rankOf(), N = RANKS[r + 1], ok = canReset(), m = N && fmtMul(N.m);
  const top = N ? `<div class="opt rst"><i class="rst-a">${avatarSvg(r + 1, '_n')}</i><span><b>Recommencer : rang ${N.n}</b>Ton domaine repart de zéro, mais tu gagnes pour toujours :<ul><li>Production ${m}</li><li>Chantiers ${m}</li><li>Entraînement ${m}</li><li>Patrouilles ${m}</li></ul></span><button class="btn ${ok ? 'green' : 'off'}" ${ok ? 'data-act="reset" data-step="1"' : 'disabled'}>${ok ? 'Recommencer' : 'Niveau ' + RESET_LVL + ' requis'}</button></div>`
    : `<div class="opt rst"><i class="rst-a">${avatarSvg(r, '_n')}</i><span><b>Rang Légende atteint</b>C'est le dernier rang : toutes les vitesses sont ${fmtMul(RANKS[r].m)}.</span></div>`;
  return top + `<div class="ranks">${RANKS.slice(1).map((R, i) => `<div class="${i + 1 < r ? 'got' : i + 1 === r ? 'got cur' : ''}">${avatarSvg(i + 1, '_r' + i)}<b>${R.n}</b><small>${fmtMul(R.m)}</small></div>`).join('')}</div>`;
};
UI.openSettings = function () { if (G.sel) deselect(); UI.tab = 'dom'; UI.renderSettings(true); };
UI.renderSettings = function (first) {
  const lvl = hdvLevel(); const nb = G.S.blds.filter(b => b.level >= 1).length; const tot = Object.values(G.S.units).reduce((a, b) => a + b, 0);
  const tile = (i, v, l) => `<div class="tile">${ico(i)}<b>${v}</b><small>${l}</small></div>`, T = UI.tab;
  const body = T === 'dom' ? `<div class="who"><div class="who-a">${avatarSvg(rankOf(), '_2')}</div><div><h3>${UI.account() ? escT(UI.account().name) : HDV_NAMES[lvl]}</h3><p>${UI.account() ? HDV_NAMES[lvl] + ', h' : 'H'}ôtel de ville niveau ${lvl} sur ${MAX_HDV}</p><p class="rk"><b>${rankOf()} reset${rankOf() > 1 ? 's' : ''}</b>${rankOf() ? `<b class="r${rankOf()}">Empereur ${RANKS[rankOf()].n}</b>` : ''}<b>Vitesse ${fmtMul(rankMul())}</b></p><div class="pips">${Array.from({ length: MAX_HDV }, (_, k) => `<i class="${k < lvl ? 'on' : ''}"></i>`).join('')}</div></div></div>
      <div class="tiles">${tile('shield', cityPower().toLocaleString('fr-FR'), 'Puissance')}${tile('castle', nb, 'Bâtiments')}${tile('helmet', tot, 'Troupes')}${tile('wall', 'Niv. ' + G.S.walls.level, 'Remparts')}${tile('gate', 'Niv. ' + G.S.gate.level, 'Porte')}${tile('worker', WORKERS, 'Ouvriers')}</div>`
    : T === 'help' ? `<div class="helps">${[['move', 'Se déplacer', 'Pince avec deux doigts pour zoomer, puis glisse un doigt sur le terrain.'], ['chest', 'Récolter', 'Touche le blé, le bois, la pierre ou l\'or au-dessus des bâtiments.'], ['up', 'Améliorer', 'Le bouton Améliorer, en bas à droite, montre tout ce que tu peux faire.'], ['castle', 'Hôtel de ville', 'Pour le monter, construis d\'abord tous les bâtiments qu\'il propose.'], ['helmet', 'Entraîner', 'Touche la bulle Zzz d\'un bâtiment militaire pour former des troupes.'], ['map', 'Patrouiller', 'Touche la porte pour envoyer ton armée chercher du butin.']].map(x => `<div>${ico(x[0])}<span><b>${x[1]}</b>${x[2]}</span></div>`).join('')}</div>`
    : `${UI.accountRow()}${UI.screenRow()}${UI.resetRow()}`;
  const html = `<div class="seg s3">${[['dom', 'castle', 'Domaine'], ['help', 'info', 'Aide'], ['opt', 'gear', 'Paramètres']].map(x => `<button class="${T === x[0] ? 'on' : ''}" data-act="ptab" data-t="${x[0]}">${ico(x[1])}${x[2]}</button>`).join('')}</div>${body}`;
  if (first) { UI.setModal('Profil', html, 'settings'); UI.asWin('tabs'); } else $('#pbody').innerHTML = html;
};

/* ---------------- tout ce que l'on peut faire : améliorer, construire, entraîner ---------------- */
UI.todoUps = function () { // l'hôtel de ville en tête, puis ce qui est possible tout de suite, puis le moins cher
  const L = [...G.S.blds.map(b => ({ kind: 'bld', id: b.id })), { kind: 'walls' }, { kind: 'gate' }].map(ref => { const e = getEnt(ref), i = upInfo(e); return { ref, e, i, th: e.d.id === 'townhall', sum: Object.values(i.cost).reduce((a, b) => a + b, 0) }; }).filter(x => !['busy', 'max', 'hdv'].includes(x.i.reason));
  return L.sort((a, b) => b.th - a.th || canAfford(b.i.cost) - canAfford(a.i.cost) || a.sum - b.sum);
};
UI.todoBuilds = () => Object.values(B).filter(d => !d.fixed).map(d => ({ d, st: shopState(d) })).filter(x => !x.st.locked && !x.st.full).sort((a, b) => b.st.ok - a.st.ok || a.d.hdv - b.d.hdv || a.d.c - b.d.c);
UI.todoTrain = () => Object.values(UNITS).map(U => ({ U, b: G.S.blds.filter(b => b.type === U.bld && b.level >= 1).sort((a, b) => a.q.length - b.q.length)[0] })).filter(x => x.b);
UI.todoCount = function () { return workersBusy() >= WORKERS ? 0 : UI.todoUps().filter(x => x.i.ok).length + UI.todoBuilds().filter(x => x.st.ok).length; };
UI.pressed = el => { const r = el.closest('.td'); if (r) r.classList.add('go'); };
UI.openTodo = function (tab) {
  if (G.sel) deselect(); const n = UI.todoUps().some(x => x.i.ok), c = UI.todoBuilds();
  UI.todoTab = tab || (!n && c.some(x => x.st.ok) || !UI.todoUps().length ? 'build' : 'up'); UI._td = ''; UI.renderTodo(true);
};
UI.renderTodo = function (first) {
  if (!first && (UI.open !== 'todo' || UI.down)) return; // jamais pendant un appui : le bouton changerait sous le doigt
  const T = UI.todoTab, ups = UI.todoUps(), bl = UI.todoBuilds(), tr = UI.todoTrain(), busy = workersBusy() >= WORKERS, h = housing(), run = allUps(), P = G.S.patrol;
  const pic = (t, l, i) => t ? (W.thumbCached(t, l) ? `<img alt="" src="${W.thumbCached(t, l)}">` : `<span class="ph" data-th="${t}" data-lv="${l}"></span>`) : ico(i);
  const row = (p, name, sub, cost, btn, cls) => `<div class="td ${cls || ''}"><span class="td-p">${p}</span><span class="td-n"><b>${name}</b><small>${sub}</small></span>${cost}${btn}</div>`;
  const btn = (ok, act, txt, dur) => `<button class="btn ${ok ? 'green' : 'off'}" ${act}><span class="bt">${txt}</span>${dur ? `<small>${ico('clock')}${dur}</small>` : ''}</button>`;
  const key = r => r.kind + (r.id ? ':' + r.id : '');
  let h_ = '';
  if (P && P.back) h_ += row(ico('chest'), 'Patrouille rentrée', 'Le butin t\'attend', chipsPlain(P.loot), btn(true, 'data-act="claim"', 'Prendre'));
  for (const u of run) { const e = getEnt(u.kind === 'bld' ? { kind: 'bld', id: u.id } : { kind: u.kind }); h_ += `<div class="td run" data-run="${key(u)}"><span class="td-p">${pic(u.kind === 'bld' && e.d.id, Math.max(1, e.obj.level), u.kind === 'walls' ? 'wall' : 'gate')}</span><span class="td-n"><b>${e.d.name}</b><small>${e.obj.level ? 'Passage au niveau ' + e.obj.up.to : 'En construction'}</small></span><div class="progress"><span></span><b></b></div></div>`; }
  if (T !== 'train' && busy) h_ += `<p class="td-w">${ico('worker')}Tes ${WORKERS} ouvriers sont occupés : attends la fin d'un chantier.</p>`;
  if (T === 'up') {
    h_ += ups.map(x => { const L = x.e.obj.level, t = x.ref.kind === 'bld' && x.e.d.id, p = pic(t, Math.max(1, L), x.ref.kind === 'walls' ? 'wall' : 'gate'), m = x.i.reason === 'build' ? missingN() : 0;
      return m ? row(p, x.e.d.name, `Construis d'abord ${m} bâtiment${m > 1 ? 's' : ''}`, '', `<button class="btn" data-act="goBuild"><span class="bt">Voir</span></button>`, 'th')
        : row(p, x.e.d.name, `Niveau ${L} ${ico('go')} ${x.i.next}`, chips(x.i.cost), btn(x.i.ok, `data-act="upAt" data-k="${key(x.ref)}"`, 'Améliorer', fmtTime(x.i.dur)), x.th ? 'th' : ''); }).join('');
    if (ups.length === 1 && ups[0].th && hdvLevel() < MAX_HDV) h_ += '<p class="td-e">Tout le reste est au maximum pour ce niveau d\'hôtel de ville.</p>';
    if (!ups.length) h_ += `<p class="td-e">Rien à améliorer pour l'instant. ${bl.length ? 'Regarde ce que tu peux construire.' : ''}</p>`;
  } else if (T === 'build') {
    h_ += bl.map(x => row(pic(x.d.id, 1), x.d.name, `${x.st.have}/${x.st.max} · ${roleOf(x.d).t}`, chips(x.st.cost), btn(x.st.ok && !busy, `data-act="place" data-t="${x.d.id}"`, 'Construire', fmtTime(durFor(x.d, 1))))).join('');
    if (!bl.length) h_ += `<p class="td-e">Tout est construit. ${hdvLevel() < MAX_HDV ? 'Améliore l\'hôtel de ville pour débloquer la suite.' : ''}</p>`;
  } else {
    h_ += tr.length ? `<div class="house">${ico('people')}<div class="progress"><span style="width:${h.cap ? Math.min(100, h.used / h.cap * 100) : 0}%"></span><b>${h.used} / ${h.cap} places</b></div></div>` : '';
    h_ += tr.map(x => { const ok = canAfford(x.U.cost) && h.used + x.U.space <= h.cap && x.b.q.length < QMAX, a = `data-act="train" data-id="${x.b.id}" data-u="${x.U.id}"`; return row(`<img alt="" src="${W.unitThumb(x.U.id)}">`, x.U.name, `${G.S.units[x.U.id]} en service${x.b.q.length ? ' · ' + x.b.q.length + ' en formation' : ''}`, chips(x.U.cost), btn(ok, a, 'Entraîner', fmtTime(trainTime(x.U))) + btn(ok, a + ' data-n="5"', '× 5')); }).join('');
    if (!tr.length) h_ += `<p class="td-e">Construis d'abord un bâtiment militaire, comme l'académie de chevalerie.</p>`;
  }
  const nU = busy ? 0 : ups.filter(x => x.i.ok).length, nB = busy ? 0 : bl.filter(x => x.st.ok).length;
  const html = `<div class="seg s3">${[['up', 'up', 'Améliorer', nU], ['build', 'hammer', 'Construire', nB], ['train', 'helmet', 'Entraîner', 0]].map(x => `<button class="${T === x[0] ? 'on' : ''}" data-act="todoTab" data-t="${x[0]}">${ico(x[1])}${x[2]}${x[3] ? `<i>${x[3]}</i>` : ''}</button>`).join('')}</div><div class="tds">${h_}</div>`;
  if (first) { UI.setModal('À faire', '', 'todo'); UI.asWin('tabs'); }
  if (first || UI._td !== html) { UI._td = html; $('#pbody').innerHTML = html; UI.todoThumbs(); }
  for (const e of $$('#pbody [data-run]')) { const [k, id] = e.dataset.run.split(':'), en = getEnt(id ? { kind: k, id: +id } : { kind: k }); if (en && en.obj.up) { e.querySelector('.progress > span').style.width = upPct(en.obj.up); e.querySelector('.progress > b').textContent = upLeft(en.obj.up); } }
};
UI.todoThumbs = function () { // une vignette par image pour ne jamais bloquer l'écran
  cancelAnimationFrame(UI._tt); const step = () => { const e = UI.open === 'todo' && $('#pbody .ph[data-th]'); if (!e) return; const im = new Image(); im.alt = ''; im.src = W.thumb(e.dataset.th, +e.dataset.lv); e.replaceWith(im); UI._tt = requestAnimationFrame(step); }; UI._tt = requestAnimationFrame(step);
};

/* barre de placement */
UI.showPlaceBar = function () { $('#placebar').hidden = false; $('#dock').classList.add('hide'); UI.updatePlaceBar(); };
UI.hidePlaceBar = function () { $('#placebar').hidden = true; $('#dock').classList.remove('hide'); };
UI.updatePlaceBar = function () {
  const p = G.place; if (!p) return;
  const cost = p.moving ? {} : costFor(p.d, 1);
  const hint = !p.valid ? 'Emplacement occupé' : p.moving ? 'Glisse pour déplacer' : 'Glisse pour placer';
  $('#plInfo').innerHTML = `<h4>${p.d.name}</h4>${p.moving ? `<p>${hint}</p>` : chips(cost) + `<p>${timeChip(durFor(p.d, 1))} · ${hint}</p>`}`;
  $('#plOk').classList.toggle('off', !p.valid);
};

/* ---------------- étiquettes (chrono + bulles) ---------------- */
/* position au pixel près, sans refaire la mise en page */
const _tr = window.CSS && CSS.supports && CSS.supports('translate', '1px 1px');
function txt_(el, q, t) { if (el._x === t) return; el._x = t; el.querySelector(q).textContent = t; }
function place_(el, p) {
  const v = p.vis && p.x > -120 && p.y > -120 && p.x < VP.w + 120 && p.y < VP.h + 160; if (el._v !== v) { el._v = v; el.style.display = v ? '' : 'none'; } if (!v) return;
  const t = _tr ? p.x.toFixed(1) + 'px ' + p.y.toFixed(1) + 'px' : p.x.toFixed(1) + ',' + p.y.toFixed(1); if (el._p === t) return; el._p = t;
  if (_tr) el.style.translate = t; else { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; }
}
UI.updateLabels = function () {
  UI.countRes(); { const z = ((1 - .3 * clamp((W.view.dist - 34) / (W.HOME.dist - 34), 0, 1)) * Math.max(.78, VP.s)).toFixed(2); if (z !== UI.lz) { UI.lz = z; $('#labels').style.setProperty('--z', z); } }
  const box = $('#labels'); const now = Date.now(); const seen = new Set();
  const ups = allUps();
  for (const u of ups) {
    const key = u.kind === 'bld' ? 'b' + u.id : u.kind; seen.add(key);
    let el = UI.labels[key];
    if (!el) { el = UI.labels[key] = document.createElement('div'); el.className = 'wl timer'; el.innerHTML = `<div class="tl">${ico('hammer')}<span class="tt"></span></div><div class="tb"><span></span></div>`; box.appendChild(el); }
    let x, y, z;
    if (u.kind === 'bld') { const h = G.hold[u.id]; if (!h) continue; x = h.position.x; z = h.position.z; y = (h.userData.scaf && h.userData.scaf.visible ? h.userData.scaf.userData.top : 2.6) + .5; }
    else if (u.kind === 'walls') { [x, z] = sideXZ(6, 0, 0); y = (W.wallH || 3) + 1.2; } else { x = 0; z = WC; y = 4.6; }
    const p = W.toScreen(x, y, z); place_(el, p);
    const o = u.obj; txt_(el, '.tt', fmtLeft((o.up.end - now) / 1000));
    el.querySelector('.tb > span').style.width = ((1 - (o.up.end - now) / (o.up.total * 1000)) * 100).toFixed(1) + '%';
  }
  // progression de l'entraînement au-dessus du bâtiment
  for (const b of G.S.blds) {
    if (!b.q || !b.q.length || b.up) continue; const h = G.hold[b.id], key = 'q' + b.id; if (!h || !h.visible) continue; seen.add(key); let el = UI.labels[key]; const q = b.q[0];
    if (!el) { el = UI.labels[key] = document.createElement('div'); el.className = 'wl train-l'; el.innerHTML = '<span class="tq"></span><div class="tb"><span></span></div>'; box.appendChild(el); }
    const tx = UNITS[q.u].name + (b.q.length > 1 ? ' ×' + b.q.length : ''); if (el._t !== tx) { el._t = tx; el.querySelector('.tq').innerHTML = ico('helmet') + tx; }
    const p = W.toScreen(h.position.x, 3.2, h.position.z); place_(el, p);
    el.querySelector('.tb > span').style.width = (100 - Math.max(0, (q.end - now) / 1000) / (q.s || UNITS[q.u].time) * 100).toFixed(1) + '%';
  }
  // cour d'entraînement : « prêt » quand la troupe est formée, « Zzz » quand personne ne s'entraîne
  for (const b of G.S.blds) {
    if (!B[b.type].trains || b.level < 1 || b.up || b.q.length || G.place && G.place.moving === b.id || G.sel && G.sel.id === b.id) continue; const h = G.hold[b.id]; if (!h) continue; const rd = !!b.ready, key = (rd ? 'r' : 'z') + b.id; seen.add(key); let el = UI.labels[key];
    if (!el) { el = UI.labels[key] = document.createElement('button'); el.className = rd ? 'idle ready' : 'idle'; el.setAttribute('aria-label', rd ? 'Troupe prête' : 'Au repos : entraîner'); el.innerHTML = rd ? ico('check') : '<i>Z</i><i>z</i><i>z</i>'; el.onpointerdown = ev => ev.stopPropagation(); el.onclick = ev => { ev.stopPropagation(); if (b.ready) { b.ready = 0; save(); return; } select({ kind: 'bld', id: b.id }); UI.openPanel('train'); }; box.appendChild(el); }
    const p = W.toScreen(h.position.x, 2.5, h.position.z - .6); place_(el, p);
  }
  // patrouille : compte à rebours puis coffre de butin à la porte
  const pt = G.S.patrol;
  if (pt) {
    const key = pt.back ? 'chest' : 'patrol'; seen.add(key); let el = UI.labels[key];
    if (!el) {
      el = UI.labels[key] = document.createElement(pt.back ? 'button' : 'div'); el.className = pt.back ? 'bubble chest' : 'wl train-l'; box.appendChild(el);
      if (pt.back) { el.innerHTML = ico('chest'); el.setAttribute('aria-label', 'Récupérer le butin'); el.onclick = ev => { ev.stopPropagation(); claimLoot(); }; } else el.innerHTML = `<span class="tq">${ico('map')}<span class="tt"></span></span>`;
    }
    const p = W.toScreen(0, G.S.gate.up ? 7.4 : 5.4, WC); place_(el, p); if (!pt.back) txt_(el, '.tt', 'Patrouille ' + fmtLeft((pt.end - now) / 1000));
  }
  for (const k in UI.labels) if (!seen.has(k)) { UI.labels[k].remove(); delete UI.labels[k]; }
  // bulles de récolte
  const bseen = new Set();
  for (const b of G.S.blds) {
    const d = B[b.type]; if (!d.prod || b.level < 1) continue;
    if (b.stored < readyAt(b)) continue;
    bseen.add(b.id); const h = G.hold[b.id]; if (!h) continue;
    let el = UI.bubbles[b.id];
    if (!el) { el = UI.bubbles[b.id] = document.createElement('button'); el.className = 'bubble'; el.setAttribute('aria-label', 'Récolter'); el.innerHTML = ico(d.prod.res); el.onpointerdown = ev => ev.stopPropagation(); el.onclick = ev => { ev.stopPropagation(); collectType(b.id); }; box.appendChild(el); }
    const p = W.toScreen(h.position.x, 2.7, h.position.z); if (b.up || (G.place && G.place.moving === b.id)) p.vis = false; place_(el, p);
    el.classList.toggle('full', G.S.res[d.prod.res] >= capacity(d.prod.res) - 1);
  }
  for (const k in UI.bubbles) if (!bseen.has(+k)) { UI.bubbles[k].remove(); delete UI.bubbles[k]; }
};
