'use strict';
/* ============================================================
   INTERFACE : HUD, fiches, boutique, armée, fenêtres
   ============================================================ */
const UI = { shopTab: 'res', armySel: 'knight', open: null, labels: {}, bubbles: {} };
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

UI.init = function () {
  $('#btnBuild').onclick = () => UI.openShop();
  $('#shopRow').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.currentTarget.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  $('#btnProfile').onclick = () => UI.openSettings();
  $('#hdvBadge').onclick = () => { const t = townhall(); W.focus(bPos(t.i, t.j, 5).x, bPos(t.i, t.j, 5).z); select({ kind: 'bld', id: t.id }); };
  $('#plCancel').onclick = () => { endPlace(); };
  $('#plOk').onclick = () => confirmPlace();
  // délégation : fiche + fenêtre
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (a === 'closeModal') UI.closeModal();
    else if (a === 'closeSheet') deselect();
    else if (a === 'upgrade') { const ok = startUpgrade(JSON.parse(el.dataset.ref)); if (ok && UI.open === 'walls') UI.renderWalls(); }
    else if (a === 'finish') { finishNow(JSON.parse(el.dataset.ref)); if (UI.open === 'walls') UI.renderWalls(); }
    else if (a === 'move') { const ref = JSON.parse(el.dataset.ref); const b = G.S.blds.find(x => x.id === ref.id); deselect(); startPlace(b.type, b.id); }
    else if (a === 'collect') collect(+el.dataset.id);
    else if (a === 'fire') G.fx.fire(+el.dataset.id);
    else if (a === 'train') queueUnit(+el.dataset.id, el.dataset.u);
    else if (a === 'tab') { UI.shopTab = el.dataset.t; UI.renderShop(); }
    else if (a === 'place') UI.tryPlace(el.dataset.t, el);
    else if (a === 'closeShop') UI.closeShop();
    else if (a === 'unit') { UI.armySel = el.dataset.u; UI.renderArmy(); }
    else if (a === 'goWalls') { UI.closeModal(); const t = townhall(); select({ kind: el.dataset.k }); }
    else if (a === 'speed') { G.S.speed = G.S.speed === 10 ? 1 : 10; save(); UI.renderSettings(); }
    else if (a === 'reset') { if (el.dataset.step === '1') { el.dataset.step = '2'; el.textContent = 'Confirmer : tout effacer'; el.classList.add('primary'); } else resetGame(); }
    else if (a === 'openShop') UI.openShop();
    else if (a === 'army') { if (el.dataset.u) UI.armySel = el.dataset.u; deselect(); UI.openArmy(); }
  });
};

/* ---------------- HUD ---------------- */
UI.refresh = function () {
  UI.hud();
  if (UI.open === 'shop') UI.updateShopStates();
  if (UI.open === 'army') UI.renderArmy();
  if (UI.open === 'walls') UI.renderWalls();
  if (G.sel && !UI.open) UI.renderSheet();
};
let _hudKey = '';
UI.hud = function () {
  const S = G.S; const lvl = hdvLevel();
  $('#hdvNum').textContent = lvl; $('#cityBar').style.width = (lvl / MAX_HDV * 100) + '%';
  for (const r of RES) {
    const cap = capacity(r), v = Math.floor(S.res[r]);
    $('#v-' + r).textContent = fmtNum(v); $('#c-' + r).textContent = '/ ' + fmtNum(cap);
    $('#b-' + r).style.width = Math.min(100, v / cap * 100) + '%';
    $('.rtile[data-r="' + r + '"]').classList.toggle('full', v >= cap);
  }
  const busy = workersBusy(); $('#wk').textContent = (WORKERS - busy) + '/' + WORKERS; $('#wk').classList.toggle('busy', busy >= WORKERS);
  UI.objective();
};
UI.objective = function () {
  const S = G.S, lvl = hdvLevel(); const has = t => S.blds.some(b => b.type === t);
  const built = t => S.blds.some(b => b.type === t && b.level >= 1);
  let txt = '';
  if (!has('quarry')) txt = "Construis ta carrière. Elle est gratuite : touche « Construire ».";
  else if (!built('quarry')) txt = "Ta carrière est en chantier. Quelques secondes de patience.";
  else if (!has('warehouse') && S.res.stone < costFor(B.warehouse, 1).stone) txt = "Récolte la pierre : touche la bulle au-dessus de la carrière.";
  else if (!has('warehouse')) txt = "Construis un entrepôt pour stocker plus de pierre.";
  else if (!has('cannon')) txt = "Construis un canon contre le rempart pour défendre ton domaine.";
  else if (!has('barracks')) txt = "Construis une caserne pour loger ton armée.";
  else if (lvl < 2) txt = "Améliore l'hôtel de ville au niveau 2 : touche-le pour l'améliorer.";
  else {
    const todo = Object.values(B).filter(d => !d.fixed && !d.decor && d.hdv <= lvl && countOf(d.id) === 0);
    if (todo.length) txt = 'Construis : ' + todo[0].name + '.';
    else if (lvl < MAX_HDV) txt = "Améliore l'hôtel de ville au niveau " + (lvl + 1) + '.';
    else txt = "Ton domaine est au sommet. Améliore tout au niveau 12.";
  }
  const o = $('#objective'); if ($('#objText').textContent !== txt) $('#objText').textContent = txt; o.hidden = !!G.place || !!UI.open;
};
UI.toast = function (msg, kind) {
  const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
  const box = $('#toasts'); box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), 3100);
};
UI.floatText = function (txt, res, id) {
  const h = G.hold[id]; if (!h) return; const p = W.toScreen(h.position.x, 2.4, h.position.z);
  const d = document.createElement('div'); d.className = 'float'; d.innerHTML = ico(res) + txt; d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  $('#labels').appendChild(d); setTimeout(() => d.remove(), 1200);
};

/* ---------------- fiche bâtiment ---------------- */
UI.openSheet = function (ref) { $('#sheet').hidden = false; $('#dock').classList.add('hide'); UI.renderSheet(); };
UI.closeSheet = function () { $('#sheet').hidden = true; $('#dock').classList.remove('hide'); };
function statRow(label, cur, next) { return `<div class="stat"><span>${label}</span><b>${cur}${next !== undefined && next !== cur ? ` <em>→ ${next}</em>` : ''}</b></div>`; }

UI.renderSheet = function () {
  const ref = G.sel; const ent = getEnt(ref); if (!ent) { deselect(); return; }
  const o = ent.obj, d = ent.d, L = o.level, info = upInfo(ent);
  const refStr = JSON.stringify(ref).replace(/"/g, '&quot;');
  const isB = ent.kind === 'bld';
  let thumb = '';
  if (isB) thumb = `<img alt="" src="${W.thumb(d.id, Math.max(1, L))}">`; else thumb = ico(ent.kind === 'walls' ? 'wall' : 'lock');
  const lvTxt = o.up && L === 0 ? 'En construction' : 'Niveau ' + L + (o.up ? ' → ' + o.up.to : '');
  let stats = '', body = '';
  const nextOk = !info.reason || info.reason === 'workers' || info.reason === 'afford' ? L + 1 : undefined;
  const n = (v) => (nextOk && !o.up) ? v : undefined;
  if (isB && d.prod) {
    const r = d.prod.res;
    stats += statRow('Production', (prodRate(d, Math.max(1, L)) * 60).toFixed(0) + ' / min', n((prodRate(d, L + 1) * 60).toFixed(0) + ' / min'));
    stats += statRow('Réserve du bâtiment', fmtNum(prodCap(d, Math.max(1, L))), n(fmtNum(prodCap(d, L + 1))));
    if (L >= 1) body += `<div class="store"><div class="stat" style="border:0"><span>${ico(r)} ${RES_NAME[r]} à récolter</span><b id="stored">${fmtNum(o.stored)}</b></div><button class="btn primary" data-act="collect" data-id="${o.id}">Récolter</button></div>`;
  }
  if (isB && d.store) stats += statRow('Capacité', '+' + fmtNum(storeCap(Math.max(1, L))), n('+' + fmtNum(storeCap(L + 1))));
  if (isB && d.hp) {
    stats += statRow('Points de vie', fmtNum(defStat(d, 'hp', Math.max(1, L))), n(fmtNum(defStat(d, 'hp', L + 1))));
    if (d.dmg) stats += statRow('Dégâts', fmtNum(defStat(d, 'dmg', Math.max(1, L))), n(fmtNum(defStat(d, 'dmg', L + 1))));
    stats += statRow('Portée', d.range + ' cases');
  }
  if (isB && d.housing) {
    const h = housing(); stats += statRow('Logement', h.used + ' / ' + h.cap + ' places'); stats += statRow('Cette caserne', housingCap(Math.max(1, L)) + ' places', n(housingCap(L + 1) + ' places'));
  }
  if (!isB) { stats += statRow('Points de vie', fmtNum(wallHp(Math.max(1, L))), n(fmtNum(wallHp(L + 1)))); }
  if (isB && d.id === 'townhall') {
    stats += statRow('Stock par ressource', fmtNum(hdvCap(L)), n(fmtNum(hdvCap(L + 1))));
    stats += statRow('Niveau max. des bâtiments', L);
    if (L < MAX_HDV) {
      const u = unlocksAt(L + 1);
      if (u.blds.length || u.units.length) body += `<p class="sh-note" style="font-style:normal;color:#cfd5da"><b style="color:var(--brass)">Niveau ${L + 1} :</b> débloque ${[...u.blds.map(x => x.name), ...u.units.map(x => x.name)].join(', ')}.</p>`;
    }
  }
  if (isB && d.trains && L >= 1) {
    const u = UNITS[d.trains]; const lvlU = L; const bq = o.q || [];
    const hs = housing();
    body += `<div class="ucard"><div><h4>${u.name} <small>${u.sub}</small></h4><small>PV ${unitStat(u, 'hp', lvlU)} · Dégâts ${unitStat(u, 'dmg', lvlU)} · ${u.space} place${u.space > 1 ? 's' : ''} · ${timeChip(u.time).replace(/<[^>]+>/g, m => m.startsWith('<span class="time"') ? '' : m)}</small></div>
      <div class="actions" style="margin:0"><button class="btn primary" data-act="train" data-id="${o.id}" data-u="${u.id}" id="trainBtn"><span class="btn-main">Entraîner</span>${chips(u.cost)}${timeChip(u.time)}</button></div>
      ${bq.length ? `<div class="queue" id="queue">${bq.map((q, i) => `<span class="qitem ${i === 0 ? 'now' : ''}">${UNITS[q.u].name}${i === 0 ? ' · ' + fmtTime((q.end - Date.now()) / 1000) : ''}</span>`).join('')}</div>` : ''}
      <small>Armée : ${G.S.units[u.id]} ${u.name.toLowerCase()}${G.S.units[u.id] > 1 ? 's' : ''} · Logement ${hs.used}/${hs.cap}</small></div>`;
  }
  if (d.future) body += `<p class="sh-note">${d.future}</p>`;

  let act = '';
  if (o.up) {
    const prog = 1 - Math.max(0, o.up.end - Date.now()) / (o.up.total * 1000);
    const fc = finishCost(ent);
    body += `<div class="progress"><span id="pgBar" style="width:${(prog * 100).toFixed(1)}%"></span><b id="pgTxt">${fmtLeft((o.up.end - Date.now()) / 1000)}</b></div>`;
    act += `<button class="btn primary wide" data-act="finish" data-ref="${refStr}"><span class="btn-main">${ico('clock')} Terminer maintenant</span>${chips(fc)}</button>`;
  } else {
    const label = info.reason === 'max' ? 'Niveau maximum' : (d.id === 'townhall' ? "Améliorer l'hôtel de ville" : 'Améliorer au niveau ' + info.next);
    if (info.reason === 'max') act += `<div class="hint" style="color:var(--good)">Niveau maximum atteint.</div>`;
    else {
      const cost = info.cost || {}; const dur = info.dur;
      act += `<button class="btn primary wide ${info.ok ? '' : 'off'}" id="upBtn" data-act="upgrade" data-ref="${refStr}"><span class="btn-main">${ico('up')} ${label}</span>${chips(cost)}${timeChip(dur)}</button>`;
      if (info.reason === 'hdv') act += `<div class="hint">Améliore d'abord l'hôtel de ville au niveau ${info.next}.</div>`;
    }
  }
  if (isB && (d.housing || d.trains) && L >= 1) act += `<button class="btn" data-act="army" data-u="${d.trains || ''}">${ico('sword')} Armée</button>`;
  if (isB && d.fx && L >= 1 && !o.up) act += `<button class="btn" data-act="fire" data-id="${o.id}">${ico('fire')} Tir d'essai</button>`;
  if (isB && !d.fixed && !o.up) act += `<button class="btn" data-act="move" data-ref="${refStr}">${ico('move')} Déplacer</button>`;

  $('#sheet').innerHTML = `
    <div class="sh-head"><div class="sh-thumb">${thumb}</div><div><div class="sh-title">${d.name}</div><span class="lv ${o.up && L === 0 ? 'dim' : ''}">${lvTxt}</span></div><button class="xbtn" data-act="closeSheet" aria-label="Fermer">${ico('x')}</button></div>
    <p class="sh-desc">${d.desc}</p>
    ${stats ? `<div class="stats">${stats}</div>` : ''}${body}<div class="actions">${act}</div>`;
};
UI.tickSheet = function () {
  const ref = G.sel; if (!ref || $('#sheet').hidden) return; const ent = getEnt(ref); if (!ent) return; const o = ent.obj;
  if (o.up) {
    const pg = $('#pgBar'); if (pg) { pg.style.width = ((1 - Math.max(0, o.up.end - Date.now()) / (o.up.total * 1000)) * 100).toFixed(1) + '%'; $('#pgTxt').textContent = fmtLeft((o.up.end - Date.now()) / 1000); }
  }
  const st = $('#stored'); if (st) st.textContent = fmtNum(o.stored);
  $$('#sheet .chip[data-r]').forEach(c => c.classList.toggle('bad', G.S.res[c.dataset.r] < +c.dataset.n));
  const ub = $('#upBtn'); if (ub) { const info = upInfo(ent); ub.classList.toggle('off', !info.ok); }
  if (ent.kind === 'bld' && o.q && o.q.length && $('#queue')) $('#queue').innerHTML = o.q.map((q, i) => `<span class="qitem ${i === 0 ? 'now' : ''}">${UNITS[q.u].name}${i === 0 ? ' · ' + fmtTime((q.end - Date.now()) / 1000) : ''}</span>`).join('');
};

/* ---------------- fenêtres ---------------- */
UI.setModal = function (title, html, id, extraHead) {
  $('#shop').hidden = true;
  UI.open = id; const m = $('#modal'); m.hidden = false; $('#panel').classList.remove('small', 'lvlup');
  $('#panel').innerHTML = `<div class="p-head"><h2>${title}</h2><button class="xbtn" data-act="closeModal" aria-label="Fermer">${ico('x')}</button></div>${extraHead || ''}<div class="p-body" id="pbody">${html}</div>`;
  $('#dock').classList.add('hide'); $('#sheet').hidden = true; $('#objective').hidden = true;
};
UI.closeModal = function () {
  if (UI.open === 'army') UI.armyStop();
  UI.open = null; $('#modal').hidden = true;
  if (G.sel) { UI.openSheet(G.sel); } else $('#dock').classList.remove('hide');
  UI.hud();
};
UI.closeAll = function () {
  if (UI.open === 'army') UI.armyStop();
  $('#shop').hidden = true;
  UI.open = null; $('#modal').hidden = true; $('#sheet').hidden = true; $('#dock').classList.remove('hide'); G.sel = null;
  if (typeof selMesh !== 'undefined' && selMesh) { W.scene.remove(selMesh); selMesh = null; }
};

/* ---------------- menu de construction (tiroir en bas de l'écran) ---------------- */
const CAT_ICON = { res: 'pick', sto: 'chest', def: 'shield', mil: 'sword', sup: 'people', dec: 'flag' };
function roleOf(d) {
  if (d.prod) return { i: d.prod.res, t: 'Produit ' + Math.round(prodRate(d, 1) * 60) + ' ' + RES_NAME[d.prod.res].toLowerCase() + '/min' };
  if (d.store) return { i: d.store[0], t: 'Stocke ' + d.store.map(r => RES_NAME[r].toLowerCase()).join(' et ') };
  if (d.housing) return { i: 'people', t: 'Loge ton armée' };
  if (d.trains) return { i: 'sword', t: 'Entraîne : ' + UNITS[d.trains].name.toLowerCase() + 's' };
  if (d.cat === 'def') return { i: 'shield', t: (d.dmg ? 'Défense' : 'Guet') + ' · portée ' + d.range };
  if (d.decor) return { i: 'flag', t: 'Décoration' };
  return { i: 'clock', t: 'Soutien · effet à venir' };
}
function shopState(d) {
  const lvl = hdvLevel(); const locked = lvl < d.hdv; const max = countAllowed(d, lvl), have = countOf(d.id);
  const full = !locked && have >= max; const cost = costFor(d, 1); const poor = !locked && !full && !canAfford(cost);
  return { locked, full, poor, max, have, cost, ok: !locked && !full && !poor };
}
UI.openShop = function () {
  if (G.sel) deselect();
  UI.open = 'shop'; $('#shop').hidden = false; $('#dock').classList.add('hide'); $('#objective').hidden = true;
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
  $('#shopWk').innerHTML = `${ico('hammer')}<span>Ouvriers</span><b class="${free ? '' : 'bad'}">${free}/${WORKERS}</b>`;
  const list = Object.values(B).filter(d => d.cat === UI.shopTab && !d.fixed).sort((a, b) => a.hdv - b.hdv || a.c - b.c);
  row.innerHTML = list.map(d => {
    const st = shopState(d), role = roleOf(d); const img = W.thumbCached(d.id, 1);
    const badge = st.locked ? `<span class="bc-lock">${ico('lock')}HDV ${d.hdv}</span>` : `<span class="bc-cnt ${st.full ? 'max' : ''}">${st.have}/${st.max}</span>`;
    const foot = st.locked ? `<span class="bc-why">${ico('lock')}Hôtel de ville niv. ${d.hdv}</span>`
      : st.full ? `<span class="bc-why">Maximum atteint</span>`
      : `${chips(st.cost)}<span class="bc-time">${ico('clock')}${fmtTime(durFor(d, 1))}</span>`;
    return `<button class="bcard ${st.locked ? 'locked' : ''} ${st.full ? 'full' : ''} ${st.poor ? 'poor' : ''}" data-act="place" data-t="${d.id}">
      <span class="bc-th" data-th="${d.id}">${img ? `<img alt="" src="${img}">` : '<span class="ph"></span>'}${badge}</span>
      <span class="bc-body"><b class="bc-name">${d.name}</b><span class="bc-role">${ico(role.i)}<span>${role.t}</span></span><span class="bc-foot">${foot}</span></span></button>`;
  }).join('');
  row.scrollLeft = keep;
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
UI.openArmy = function () { if (G.sel) deselect(); UI.renderArmy(true); };
UI.renderArmy = function (first) {
  const lvl = hdvLevel(); const h = housing(); const sel = UI.armySel; const U = UNITS[sel];
  const locked = lvl < U.hdv; const tb = G.S.blds.filter(b => b.type === U.bld && b.level >= 1).reduce((a, b) => Math.max(a, b.level), 0);
  const tabs = Object.values(UNITS).map(u => `<button class="utab ${u.id === sel ? 'on' : ''} ${lvl < u.hdv ? 'locked' : ''}" data-act="unit" data-u="${u.id}">${u.name}<small>${lvl < u.hdv ? 'HDV ' + u.hdv : G.S.units[u.id] + ' en base'}</small></button>`).join('');
  const L = Math.max(1, tb);
  const html = `<div class="army2"><div>
    <div class="stage" id="stage"><div class="cap"><div><h3>${U.name}</h3><small>${U.sub}</small></div><div class="n">${G.S.units[sel]}</div></div></div>
    <div class="utabs">${tabs}</div></div><div>
    <div class="armybar"><div class="row"><span>${ico('people')} Logement des casernes</span><b>${h.used} / ${h.cap}</b></div><div class="progress" style="margin:0;height:10px"><span style="width:${h.cap ? Math.min(100, h.used / h.cap * 100) : 0}%"></span></div></div>
    <p class="help">${U.desc}</p>
    <div class="stats">${statRow('Points de vie', unitStat(U, 'hp', L))}${statRow('Dégâts', unitStat(U, 'dmg', L))}${statRow('Portée', U.range)}${statRow('Vitesse', U.speed)}${statRow('Places', U.space)}${statRow('Temps', fmtTime(U.time))}</div>
    <div class="sec">Coût d'entraînement</div><div>${chips(U.cost)}</div>
    <p class="sh-note">${locked ? `Débloqué à l'hôtel de ville niveau ${U.hdv}.` : tb ? `Entraîne-la dans ${B[U.bld].name} (niveau ${tb}).` : `Construis ${B[U.bld].name} pour l'entraîner.`}</p>
    ${locked ? '' : !tb ? `<div class="row-btns"><button class="btn primary" data-act="openShop">${ico('hammer')} Construire</button></div>` : ''}</div></div>`;
  if (first) UI.setModal('Armée', html, 'army'); else $('#pbody').innerHTML = html;
  UI.armyStart(sel);
};
UI.armyStart = function (type) {
  const u = makeUnit(type); const rad = { knight: .85, cavalry: 1.4, archer: .85, ballista: 1.25 }[type];
  const h = new THREE.Group(); h.add(u); UI.armyUnit = u; UI.armyType = type;
  W.previewSet(h, rad, true);
  const P = W.preview; const st = $('#stage'); const w = 640, hh = Math.round(640 * 4.6 / 6);
  P.r.setSize(w, hh, false); P.cam.aspect = w / hh; P.cam.updateProjectionMatrix();
  P.c.style.cssText = ''; st.insertBefore(P.c, st.firstChild); UI.armyOn = true;
};
UI.armyStop = function () { UI.armyOn = false; const P = W.preview; if (P && P.c.parentNode) P.c.remove(); if (P) { P.sc.remove(P.holder); P.holder = null; P.r.setSize(256, 256, false); } };

/* remparts */
UI.openWalls = function () { if (G.sel) deselect(); UI.renderWalls(true); };
UI.renderWalls = function (first) {
  const rows = [['walls', 'Remparts', 'wall'], ['gate', 'Porte renforcée', 'lock']].map(([k, name, ic]) => {
    const ent = getEnt({ kind: k }), o = ent.obj, info = upInfo(ent); const refStr = JSON.stringify({ kind: k }).replace(/"/g, '&quot;');
    let act;
    if (o.up) { const fc = finishCost(ent); act = `<div class="progress"><span style="width:${((1 - Math.max(0, o.up.end - Date.now()) / (o.up.total * 1000)) * 100).toFixed(1)}%"></span><b>${fmtLeft((o.up.end - Date.now()) / 1000)}</b></div><div class="actions"><button class="btn primary wide" data-act="finish" data-ref="${refStr}"><span class="btn-main">${ico('clock')} Terminer maintenant</span>${chips(fc)}</button></div>`; }
    else if (info.reason === 'max') act = `<div class="hint" style="color:var(--good)">Niveau maximum atteint.</div>`;
    else act = `<div class="actions"><button class="btn primary wide ${info.ok ? '' : 'off'}" data-act="upgrade" data-ref="${refStr}"><span class="btn-main">${ico('up')} Améliorer au niveau ${info.next}</span>${chips(info.cost)}${timeChip(info.dur)}</button></div>${info.reason === 'hdv' ? `<div class="hint">Améliore d'abord l'hôtel de ville au niveau ${info.next}.</div>` : ''}`;
    return `<div class="ucard" style="margin-top:0;margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center"><h4>${name}</h4><span class="lv">Niveau ${o.level}</span></div><small>${ent.d.desc}</small>${statRow('Points de vie', fmtNum(wallHp(o.level)), info.ok || info.reason === 'workers' || info.reason === 'afford' ? fmtNum(wallHp(o.level + 1)) : undefined)}${act}<button class="btn" data-act="goWalls" data-k="${k}" style="min-height:38px">Voir la fiche</button></div>`;
  }).join('');
  if (first) UI.setModal('Remparts', rows, 'walls'); else { const pb = $('#pbody'); if (pb) pb.innerHTML = rows; }
};

/* déblocage */
UI.showUnlock = function (level) {
  const u = unlocksAt(level);
  const more = Object.values(B).filter(d => !d.fixed && d.hdv < level && (d.count || []).some(c => c[0] === level));
  let i = 0;
  const bCard = d => `<div class="lu-card bld" style="--i:${i++}"><span class="lu-new">Nouveau</span><div class="lu-pic"><img alt="" src="${W.thumb(d.id, 1)}"></div><b>${d.name}</b><small>${roleOf(d).t}</small></div>`;
  const uCard = x => `<div class="lu-card unit" style="--i:${i++}"><span class="lu-new">Nouveau</span><div class="lu-pic"><img alt="" src="${W.unitThumb(x.id)}"></div><b>${x.name}</b><small>${x.sub}</small>
    <span class="lu-stats"><span title="Points de vie">❤ ${unitStat(x, 'hp', 1)}</span><span title="Dégâts">⚔ ${unitStat(x, 'dmg', 1)}</span></span></div>`;
  const sec = (t, n) => `<div class="lu-sec"><span>${t}</span><i>${n}</i></div>`;
  const html = `<div class="lu">
    <button class="xbtn lu-x" data-act="closeModal" aria-label="Fermer">${ico('x')}</button>
    <div class="lu-hero">
      <div class="lu-rays"></div><div class="lu-glow"></div>
      <img class="lu-th" alt="" src="${W.thumb('townhall', level, 320)}">
      <div class="lu-ribbon"><span>Niveau</span><b>${level}</b></div>
      <div class="lu-hname">Hôtel de ville</div>
      <button class="lu-go" data-act="closeModal">Continuer</button>
    </div>
    <div class="lu-main">
      <div class="lu-kicker">Amélioration terminée</div>
      <h2>Ta ville passe au niveau ${level}&nbsp;!</h2>
      <p class="lu-sub">Tes bâtiments peuvent maintenant monter jusqu'au <b>niveau ${level}</b>.</p>
      <div class="lu-scroll">
        ${u.blds.length ? sec('Nouveaux bâtiments', u.blds.length) + `<div class="lu-row">${u.blds.map(bCard).join('')}</div>` : ''}
        ${u.units.length ? sec('Nouvelles troupes', u.units.length) + `<div class="lu-row">${u.units.map(uCard).join('')}</div>` : ''}
        ${more.length ? sec('Et aussi', more.length) + `<div class="lu-chips">${more.map(d => `<span class="lu-chip"><img alt="" src="${W.thumb(d.id, 1)}">+1 ${d.name.toLowerCase()}</span>`).join('')}</div>` : ''}
      </div>
    </div>
  </div>`;
  UI.setModal('', html, 'unlock');
  const pn = $('#panel'); pn.classList.add('lvlup'); pn.querySelector('.p-head').remove();
};

/* réglages */
UI.openSettings = function () { if (G.sel) deselect(); UI.renderSettings(true); };
UI.renderSettings = function (first) {
  const lvl = hdvLevel(); const nb = G.S.blds.filter(b => b.level >= 1).length; const tot = Object.values(G.S.units).reduce((a, b) => a + b, 0);
  const html = `<div class="stats" style="margin-top:0">${statRow('Niveau de la ville', lvl + ' / ' + MAX_HDV)}${statRow('Bâtiments', nb)}${statRow('Remparts', 'niveau ' + G.S.walls.level)}${statRow('Porte', 'niveau ' + G.S.gate.level)}${statRow('Troupes', tot)}${statRow('Ouvriers', WORKERS)}</div>
    <div class="sec">Commandes</div><ul class="help"><li><b>Déplacer la caméra :</b> glisse un doigt sur le terrain.</li><li><b>Zoomer et tourner :</b> pince et tourne avec deux doigts (molette et clic droit sur ordinateur).</li><li><b>Récolter :</b> touche la bulle au-dessus d'un bâtiment de production.</li><li><b>Améliorer :</b> touche un bâtiment, les remparts ou la porte.</li></ul>
    <div class="sec">Options</div>
    <div class="row-btns"><button class="btn ${G.S.speed === 10 ? 'primary' : ''}" data-act="speed">${ico('clock')} Mode découverte ×10 : ${G.S.speed === 10 ? 'activé' : 'désactivé'}</button></div>
    <p class="sh-note">Le mode découverte accélère la production et les chantiers par dix, pour visiter les niveaux élevés plus vite.</p>
    <div class="row-btns"><button class="btn" data-act="reset" data-step="1">Recommencer la partie</button></div>`;
  if (first) { UI.setModal('Profil', html, 'settings'); $('#panel').classList.add('small'); } else $('#pbody').innerHTML = html;
};

/* barre de placement */
UI.showPlaceBar = function () { $('#placebar').hidden = false; $('#dock').classList.add('hide'); $('#objective').hidden = true; UI.updatePlaceBar(); };
UI.hidePlaceBar = function () { $('#placebar').hidden = true; $('#dock').classList.remove('hide'); };
UI.updatePlaceBar = function () {
  const p = G.place; if (!p) return;
  const cost = p.moving ? {} : costFor(p.d, 1);
  const hint = p.d.cat === 'def' ? 'Se pose collée au rempart' : (p.moving ? 'Glisse pour déplacer' : 'Glisse pour placer');
  $('#plInfo').innerHTML = `<h4>${p.d.name}</h4>${p.moving ? `<p>${hint}</p>` : chips(cost) + `<p>${timeChip(durFor(p.d, 1))} · ${hint}</p>`}`;
  $('#plOk').classList.toggle('off', !p.valid);
};

/* ---------------- étiquettes (chrono + bulles) ---------------- */
UI.updateLabels = function () {
  const box = $('#labels'); const now = Date.now(); const seen = new Set();
  const ups = allUps();
  for (const u of ups) {
    const key = u.kind === 'bld' ? 'b' + u.id : u.kind; seen.add(key);
    let el = UI.labels[key];
    if (!el) { el = UI.labels[key] = document.createElement('div'); el.className = 'wl timer'; el.innerHTML = `<div class="tl">${ico('hammer')}<span class="tt"></span></div><div class="tb"><span></span></div>`; box.appendChild(el); }
    let x, y, z;
    if (u.kind === 'bld') { const h = G.hold[u.id]; if (!h) continue; x = h.position.x; z = h.position.z; y = (h.userData.scaf && h.userData.scaf.visible ? h.userData.scaf.userData.top : 2.6) + .5; }
    else if (u.kind === 'walls') { x = -9; z = 16; y = (W.wallH || 3) + 1.2; } else { x = 0; z = 16; y = 5.2; }
    const p = W.toScreen(x, y, z); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.display = p.vis ? '' : 'none';
    const o = u.obj; el.querySelector('.tt').textContent = fmtLeft((o.up.end - now) / 1000);
    el.querySelector('.tb > span').style.width = ((1 - (o.up.end - now) / (o.up.total * 1000)) * 100).toFixed(1) + '%';
  }
  for (const k in UI.labels) if (!seen.has(k)) { UI.labels[k].remove(); delete UI.labels[k]; }
  // bulles de récolte
  const bseen = new Set();
  for (const b of G.S.blds) {
    const d = B[b.type]; if (!d.prod || b.level < 1) continue;
    const thr = Math.max(8, prodRate(d, b.level) * 20);
    if (b.stored < thr) continue;
    bseen.add(b.id); const h = G.hold[b.id]; if (!h) continue;
    let el = UI.bubbles[b.id];
    if (!el) { el = UI.bubbles[b.id] = document.createElement('button'); el.className = 'bubble'; el.setAttribute('aria-label', 'Récolter'); el.innerHTML = ico(d.prod.res); el.onpointerdown = ev => ev.stopPropagation(); el.onclick = ev => { ev.stopPropagation(); collect(b.id); }; box.appendChild(el); }
    const p = W.toScreen(h.position.x, 2.7, h.position.z); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.display = p.vis ? '' : 'none';
    if (b.up) el.style.display = 'none';
  }
  for (const k in UI.bubbles) if (!bseen.has(+k)) { UI.bubbles[k].remove(); delete UI.bubbles[k]; }
};
