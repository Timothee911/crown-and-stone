'use strict';
/* ============================================================
   INTERFACE : HUD, fiches, boutique, armée, fenêtres
   ============================================================ */
const UI = { shopTab: 'res', armySel: 'knight', open: null, labels: {}, bubbles: {}, mk: { from: 'stone', to: 'wood' } };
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
  $('#btnArmy').onclick = () => UI.openArmy(); $('#btnCollect').onclick = () => collectAll();
  $('#plCancel').onclick = () => { endPlace(); };
  $('#plOk').onclick = () => confirmPlace();
  // délégation : fiche + fenêtre
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (el.classList.contains('dis')) return;
    if (a === 'closeModal') UI.closeModal();
    else if (a === 'closeSheet') deselect();
    else if (a === 'upgrade') startUpgrade(JSON.parse(el.dataset.ref));
    else if (a === 'finish') finishNow(JSON.parse(el.dataset.ref));
    else if (a === 'move') { const ref = JSON.parse(el.dataset.ref); const b = G.S.blds.find(x => x.id === ref.id); deselect(); startPlace(b.type, b.id); }
    else if (a === 'collect') collect(+el.dataset.id);
    else if (a === 'train') queueUnit(+el.dataset.id, el.dataset.u, +el.dataset.n || 0);
    else if (a === 'untrain') cancelTrain(+el.dataset.id, +el.dataset.i);
    else if (a === 'bless') bless();
    else if (a === 'gate') { G.S.gateOpen = !G.S.gateOpen; save(); UI.refresh(); }
    else if (a === 'patrol') { startPatrol(+el.dataset.k); if (G.S.patrol && UI.open === 'army') UI.closeModal(); }
    else if (a === 'claim') claimLoot();
    else if (a === 'stance') { setStance(el.dataset.s); UI.refresh(); }
    else if (a === 'salute') { for (const t of G.troops) if (t.type === el.dataset.u && t.obj.userData.act) t.obj.userData.act(); }
    else if (a === 'mk') { UI.mk[el.dataset.k] = el.dataset.r; if (UI.mk.from === UI.mk.to) UI.mk[el.dataset.k === 'from' ? 'to' : 'from'] = RES.find(r => r !== el.dataset.r); UI.renderSheet(); }
    else if (a === 'trade') trade(UI.mk.from, UI.mk.to, G.S.res[UI.mk.from] * +el.dataset.p);
    else if (a === 'tab') { UI.shopTab = el.dataset.t; UI.renderShop(); }
    else if (a === 'place') UI.tryPlace(el.dataset.t, el);
    else if (a === 'closeShop') UI.closeShop();
    else if (a === 'unit') { UI.armySel = el.dataset.u; UI.renderArmy(); }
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
  const pw = cityPower(); if (pw !== UI.pw) { if (UI.pw !== undefined && pw > UI.pw) { const e = $('.cp-pw'); e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); } UI.pw = pw; $('#power').textContent = pw.toLocaleString('fr-FR'); }
  const n = Object.values(S.units).reduce((a, b) => a + b, 0); $('#btnArmy').hidden = !(n || countOf('barracks')); $('#armyN').textContent = n;
  const rd = readyStores().length; $('#btnCollect').hidden = rd < 2; $('#colN').textContent = rd;
  UI.objective();
};
/* ressources qui volent jusqu'au compteur */
UI.flyRes = function (r, p, n) {
  const tile = $('.rtile[data-r="' + r + '"] .ico'); if (!tile) return; const q = tile.getBoundingClientRect(), t = VP.pt(q.left + q.width / 2, q.top + q.height / 2);
  for (let k = 0; k < n; k++) {
    const e = document.createElement('div'); e.className = 'fly'; e.innerHTML = ico(r); $('#ui').appendChild(e);
    const sx = p.x + (Math.random() - .5) * 60, sy = p.y + (Math.random() - .5) * 40, a = e.animate([{ transform: `translate(${p.x}px,${p.y}px) scale(.3)`, opacity: 0 }, { transform: `translate(${sx}px,${sy}px) scale(1)`, opacity: 1, offset: .3, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: `translate(${t.x}px,${t.y}px) scale(.7)`, opacity: 1 }], { duration: 750 + k * 70, fill: 'both' });
    a.onfinish = () => { e.remove(); if (!k) UI.pulseRes(r); };
  }
};
UI.pulseRes = function (r) { const e = $('.rtile[data-r="' + r + '"]'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); };
UI.objective = function () {
  const S = G.S, lvl = hdvLevel(); const has = t => S.blds.some(b => b.type === t);
  const built = t => S.blds.some(b => b.type === t && b.level >= 1);
  let txt = '';
  if (S.patrol && S.patrol.back) txt = 'Ta patrouille est rentrée : touche le coffre à la porte.';
  else if (!has('quarry')) txt = "Construis ta carrière. Elle est gratuite : touche « Construire ».";
  else if (!built('quarry')) txt = "Ta carrière est en chantier. Quelques secondes de patience.";
  else if (!has('warehouse') && S.res.stone < costFor(B.warehouse, 1).stone) txt = "Récolte la pierre : touche la bulle au-dessus de la carrière.";
  else if (!has('warehouse')) txt = "Construis un entrepôt pour stocker plus de pierre.";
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
UI.openSheet = function (ref) { $('#sheet').hidden = false; $('#dock').classList.add('hide'); UI.renderSheet(); $('#sheet').scrollTop = 0; $('#toasts').classList.add('left'); };
UI.closeSheet = function () { $('#sheet').hidden = true; $('#toasts').classList.remove('left'); if (!UI.open && !G.place) $('#dock').classList.remove('hide'); };
function statRow(label, cur, next) { return `<div class="stat"><span>${label}</span><b>${cur}${next !== undefined && next !== cur ? ` <em>→ ${next}</em>` : ''}</b></div>`; }

UI.renderSheet = function () {
  const ref = G.sel; if (ref && ref.kind === 'unit') { UI.renderUnitSheet(ref.u); return; }
  const ent = getEnt(ref); if (!ent) { deselect(); return; }
  const keepY = $('#sheet').scrollTop;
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
    stats += statRow('Production', fmtNum(rateOf(o) * 60) + ' / min', n(fmtNum(rateOf(o, L + 1) * 60) + ' / min'));
    const bo = Math.round((prodMult(r) - 1) * 100); if (bo) stats += statRow('Bonus du domaine', '+' + bo + ' %');
    stats += statRow('Réserve du bâtiment', fmtNum(prodCap(d, Math.max(1, L))), n(fmtNum(prodCap(d, L + 1))));
    if (L >= 1) body += `<div class="store"><div class="stat" style="border:0"><span>${ico(r)} ${RES_NAME[r]} à récolter</span><b id="stored">${fmtNum(o.stored)}</b></div><button class="btn primary" data-act="collect" data-id="${o.id}">Récolter</button></div>`;
  }
  if (isB && d.store) stats += statRow('Capacité', '+' + fmtNum(storeCap(Math.max(1, L))), n('+' + fmtNum(storeCap(L + 1))));
  if (isB && d.housing) {
    const h = housing(); stats += statRow('Logement', h.used + ' / ' + h.cap + ' places'); stats += statRow('Cette caserne', housingCap(Math.max(1, L)) + ' places', n(housingCap(L + 1) + ' places'));
  }
  if (isB && d.fx) { const [k, v] = d.fx(Math.max(1, L)); stats += statRow(k, v, n(d.fx(L + 1)[1])); }
  if (isB && d.decor) stats += statRow('Production', '+2 %');
  if (ent.kind === 'walls') { stats += statRow('Production', '+' + 2 * (L - 1) + ' %', n('+' + 2 * L + ' %')); stats += statRow('Sentinelles', guardCount(), n(Math.min(8, 2 + Math.floor(L * .6)))); }
  if (ent.kind === 'gate') { stats += statRow('Butin', '+' + 5 * (L - 1) + ' %', n('+' + 5 * L + ' %')); body += UI.patrolHtml(); }
  if (isB && d.trade && L >= 1) body += UI.marketHtml(L);
  if (isB && d.bless && L >= 1) {
    const nw = Date.now(), bl = G.S.bless; body += `<div class="ucard"><h4>Bénédiction</h4><small id="blTxt">${UI.blessTxt()}</small><button class="btn primary ${bl && nw < bl.next ? 'off' : ''}" data-act="bless" id="blBtn">Bénir le domaine</button></div>`;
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
    const U = UNITS[d.trains]; const hs = housing(), tm = trainTime(U);
    body += `<div class="ucard train"><img class="tr-pic" alt="" src="${W.unitThumb(U.id)}"><div class="tr-in"><h4>${U.name} <small>${U.sub}</small></h4>
      <div class="tr-st"><span>❤ ${unitStat(U, 'hp', L)}</span><span>⚔ ${unitStat(U, 'dmg', L)}</span><span>${ico('people')} ${U.space}</span><span>${ico('clock')} ${fmtTime(tm)}</span></div><div>${chips(U.cost)}</div></div>
      <div class="tr-btns"><button class="btn primary" data-act="train" data-id="${o.id}" data-u="${U.id}" id="trainBtn">Entraîner</button><button class="btn primary" data-act="train" data-n="5" data-id="${o.id}" data-u="${U.id}">× 5</button></div>
      <div class="queue" id="queue">${UI.queueHtml(o)}</div>
      <small class="tr-ft">En service : <b>${G.S.units[U.id]}</b> · Logement <b>${hs.used}/${hs.cap}</b></small></div>`;
  }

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
  if (ent.kind === 'gate') act += `<button class="btn" data-act="gate">${ico('lock')} ${G.S.gateOpen ? 'Fermer la porte' : 'Ouvrir la porte'}</button>`;
  if (isB && !d.fixed && !o.up) act += `<button class="btn" data-act="move" data-ref="${refStr}">${ico('move')} Déplacer</button>`;

  $('#sheet').innerHTML = `
    <div class="sh-head"><div class="sh-thumb">${thumb}</div><div><div class="sh-title">${d.name}</div><span class="lv ${o.up && L === 0 ? 'dim' : ''}">${lvTxt}</span></div><button class="xbtn" data-act="closeSheet" aria-label="Fermer">${ico('x')}</button></div>
    <p class="sh-desc">${d.desc}</p>
    ${stats ? `<div class="stats">${stats}</div>` : ''}${body}<div class="actions">${act}</div>`;
  $('#sheet').scrollTop = keepY;
};
UI.queueHtml = function (b) {
  if (!b.q.length) return '<span class="q-empty">File d\'entraînement vide</span>';
  const q0 = b.q[0], tot = q0.s || UNITS[q0.u].time, lf = Math.max(0, (q0.end - Date.now()) / 1000);
  return b.q.map((q, i) => `<button class="qslot ${i ? '' : 'now'}" data-act="untrain" data-id="${b.id}" data-i="${i}" aria-label="Annuler"><img alt="" src="${W.unitThumb(q.u)}">${i ? '' : `<span class="qp" style="width:${(100 - lf / tot * 100).toFixed(0)}%"></span><b>${fmtClock(lf)}</b>`}<i>×</i></button>`).join('');
};
UI.blessTxt = function () {
  const b = G.S.bless, n = Date.now(); if (b && n < b.end) return 'Active encore ' + fmtLeft((b.end - n) / 1000) + ' : production +50 %.';
  if (b && n < b.next) return 'Les moines se reposent : disponible dans ' + fmtLeft((b.next - n) / 1000) + '.'; return 'Prête. Toute la production +50 % pendant quelques minutes.';
};
UI.marketHtml = function (L) {
  const k = UI.mk, rt = marketRate(L), S = G.S.res, row = (key, lab) => `<div class="mk-row"><span>${lab}</span>${RES.map(r => `<button class="mk-r ${k[key] === r ? 'on' : ''}" data-act="mk" data-k="${key}" data-r="${r}" aria-label="${RES_NAME[r]}">${ico(r)}</button>`).join('')}</div>`;
  return `<div class="ucard"><h4>Échanger</h4>${row('from', 'Je donne')}${row('to', 'Je reçois')}<div class="mk-go">${[.1, .25, .5].map(p => { const n = Math.floor(S[k.from] * p); return `<button class="btn primary" data-act="trade" data-p="${p}"><span class="chips"><span class="chip">${fmtNum(n)}${ico(k.from)}</span></span><span class="chip">→ ${fmtNum(n * rt)}${ico(k.to)}</span></button>`; }).join('')}</div></div>`;
};
UI.patrolHtml = function () {
  const p = G.S.patrol; let h = '<div class="ucard"><h4>Patrouille</h4>';
  if (p && p.back) h += `<small>Tes troupes sont rentrées avec du butin.</small><div>${chipsPlain(p.loot)}</div><button class="btn primary" data-act="claim">${ico('chest')} Récupérer le butin</button>`;
  else if (p) h += `<small>L'armée explore les environs.</small><div>${chipsPlain(p.loot)}</div><div class="progress" style="margin:0"><span id="ptBar" style="width:${((1 - Math.max(0, p.end - Date.now()) / (p.total * 1000)) * 100).toFixed(1)}%"></span><b id="ptTxt">${fmtLeft((p.end - Date.now()) / 1000)}</b></div>`;
  else if (armyPower()) h += `<small>Ton armée sort par la porte, explore la région et rapporte des ressources. Plus elle est puissante, plus le butin est gros.</small><div class="pt-go">${PATROLS.map((q, k) => `<button class="btn" data-act="patrol" data-k="${k}"><b>${fmtTime(q[0])}</b>${chipsPlain(patrolLoot(k))}</button>`).join('')}</div>`;
  else h += '<small>Entraîne des troupes pour envoyer une patrouille chercher des ressources.</small>';
  return h + '</div>';
};
const chipsPlain = c => '<span class="chips">' + Object.keys(c).map(r => `<span class="chip">${ico(r)}${fmtNum(c[r])}</span>`).join('') + '</span>';
/* fiche d'une troupe touchée dans la base */
UI.renderUnitSheet = function (u) {
  const U = UNITS[u], L = unitLevel(u), n = G.S.units[u]; if (!n) { deselect(); return; } const r = G.S.stance === 'rally';
  $('#sheet').innerHTML = `<div class="sh-head"><div class="sh-thumb unit"><img alt="" src="${W.unitThumb(u)}"></div><div><div class="sh-title">${U.name}</div><span class="lv">Niveau ${L}</span></div><button class="xbtn" data-act="closeSheet" aria-label="Fermer">${ico('x')}</button></div>
    <p class="sh-desc">${U.desc}</p>
    <div class="stats">${statRow('Vie', unitStat(U, 'hp', L))}${statRow('Dégâts', unitStat(U, 'dmg', L))}${statRow('Portée', U.range)}${statRow('Vitesse', U.speed)}${statRow('En service', n)}${statRow('Puissance', fmtNum(n * unitPower(U, L)))}</div>
    <div class="tip">${ico('move')}<span>Touche le sol à l'intérieur des remparts pour les y envoyer.</span></div>
    <div class="actions"><button class="btn primary" data-act="salute" data-u="${u}">${ico('sword')} Exercice</button><button class="btn" data-act="stance" data-s="${r ? 'free' : 'rally'}">${ico('people')} ${r ? 'Rompre les rangs' : 'Rassembler'}</button><button class="btn" data-act="army" data-u="${u}">Armée</button></div>`;
};
UI.tickSheet = function () {
  const pt = $('#ptBar'); if (pt && G.S.patrol) { const p = G.S.patrol; pt.style.width = ((1 - Math.max(0, p.end - Date.now()) / (p.total * 1000)) * 100).toFixed(1) + '%'; $('#ptTxt').textContent = fmtLeft((p.end - Date.now()) / 1000); }
  const bt = $('#blTxt'); if (bt) { bt.textContent = UI.blessTxt(); $('#blBtn').classList.toggle('off', !!(G.S.bless && Date.now() < G.S.bless.next)); }
  const ref = G.sel; if (!ref || $('#sheet').hidden) return; const ent = getEnt(ref); if (!ent) return; const o = ent.obj;
  if (o.up) {
    const pg = $('#pgBar'); if (pg) { pg.style.width = ((1 - Math.max(0, o.up.end - Date.now()) / (o.up.total * 1000)) * 100).toFixed(1) + '%'; $('#pgTxt').textContent = fmtLeft((o.up.end - Date.now()) / 1000); }
  }
  const st = $('#stored'); if (st) st.textContent = fmtNum(o.stored);
  $$('#sheet .chip[data-r]').forEach(c => c.classList.toggle('bad', G.S.res[c.dataset.r] < +c.dataset.n));
  const ub = $('#upBtn'); if (ub) { const info = upInfo(ent); ub.classList.toggle('off', !info.ok); }
  const q0 = $('#queue .qslot.now'); if (q0 && o.q && o.q.length) { const q = o.q[0], lf = Math.max(0, (q.end - Date.now()) / 1000); q0.querySelector('b').textContent = fmtClock(lf); q0.querySelector('.qp').style.width = (100 - lf / (q.s || UNITS[q.u].time) * 100).toFixed(0) + '%'; }
};

/* ---------------- fenêtres ---------------- */
UI.setModal = function (title, html, id, extraHead) {
  if (UI.open === 'army' && id !== 'army') UI.armyStop();
  $('#shop').hidden = true;
  UI.open = id; const m = $('#modal'); m.hidden = false; $('#panel').classList.remove('small', 'lvlup');
  $('#panel').innerHTML = `<div class="p-head"><h2>${title}</h2><button class="xbtn" data-act="closeModal" aria-label="Fermer">${ico('x')}</button></div>${extraHead || ''}<div class="p-body" id="pbody">${html}</div>`;
  $('#dock').classList.add('hide'); $('#sheet').hidden = true; $('#toasts').classList.remove('left'); $('#objective').hidden = true;
};
UI.closeModal = function () {
  if (UI.open === 'army') UI.armyStop();
  UI.open = null; $('#modal').hidden = true;
  if (G.sel && !G.place) { UI.openSheet(G.sel); } else if (!G.place) $('#dock').classList.remove('hide');
  UI.hud();
};
UI.closeAll = function () {
  if (UI.open === 'army') UI.armyStop();
  $('#shop').hidden = true;
  UI.open = null; $('#modal').hidden = true; $('#sheet').hidden = true; $('#toasts').classList.remove('left'); $('#dock').classList.remove('hide'); G.sel = null;
  clearMark();
};

/* ---------------- menu de construction (tiroir en bas de l'écran) ---------------- */
const CAT_ICON = { res: 'pick', sto: 'chest', mil: 'sword', sup: 'people', dec: 'flag' };
function roleOf(d) {
  if (d.prod) return { i: d.prod.res, t: 'Produit ' + Math.round(prodRate(d, 1) * 60) + ' ' + RES_NAME[d.prod.res].toLowerCase() + '/min' };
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
UI.openArmy = function () { if (G.sel) deselect(); if (!UI.armySel || !UNITS[UI.armySel]) UI.armySel = 'knight'; UI.renderArmy(true); };
UI.renderArmy = function (first) {
  const lvl = hdvLevel(), h = housing(), sel = UI.armySel, U = UNITS[sel], locked = lvl < U.hdv;
  const bl = G.S.blds.filter(b => b.type === U.bld && b.level >= 1), tb = unitLevel(sel), n = G.S.units[sel], r = G.S.stance === 'rally';
  const tabs = Object.values(UNITS).map(u => `<button class="utab ${u.id === sel ? 'on' : ''} ${lvl < u.hdv ? 'locked' : ''}" data-act="unit" data-u="${u.id}">${u.name}<small>${lvl < u.hdv ? 'HDV ' + u.hdv : G.S.units[u.id] + ' en service'}</small></button>`).join('');
  const best = bl.slice().sort((a, b) => a.q.length - b.q.length)[0], wait = bl.reduce((a, b) => a + b.q.length, 0);
  const right = `<div class="armybar"><div class="row"><span>${ico('sword')} Puissance de l'armée</span><b class="pw">${armyPower().toLocaleString('fr-FR')}</b></div><div class="row"><span>${ico('people')} Logement des casernes</span><b>${h.used} / ${h.cap}</b></div><div class="progress" style="margin:0;height:10px"><span style="width:${h.cap ? Math.min(100, h.used / h.cap * 100) : 0}%"></span></div></div>
    <p class="help">${U.desc}</p>
    <div class="stats">${statRow('Vie', unitStat(U, 'hp', tb))}${statRow('Dégâts', unitStat(U, 'dmg', tb))}${statRow('Portée', U.range)}${statRow('Vitesse', U.speed)}${statRow('Places', U.space)}${statRow('Temps', fmtTime(trainTime(U)))}</div>
    ${locked ? `<p class="sh-note">Débloqué à l'hôtel de ville niveau ${U.hdv}.</p>` : !best ? `<p class="sh-note">Construis : ${B[U.bld].name}, pour l'entraîner.</p><div class="row-btns"><button class="btn primary" data-act="openShop">${ico('hammer')} Construire</button></div>`
      : `<div class="tr-btns"><button class="btn primary" data-act="train" data-id="${best.id}" data-u="${sel}">Entraîner ${chips(U.cost)}</button><button class="btn primary" data-act="train" data-n="5" data-id="${best.id}" data-u="${sel}">× 5</button></div>${wait ? `<p class="sh-note">${wait} en formation.</p>` : ''}`}
    <div class="sec">Ordres</div><div class="seg"><button class="${r ? '' : 'on'}" data-act="stance" data-s="free">Quartier libre</button><button class="${r ? 'on' : ''}" data-act="stance" data-s="rally">En rangs</button></div>
    ${UI.patrolHtml()}`;
  if (first) UI.setModal('Armée', `<div class="army2"><div><div class="stage" id="stage"><div class="cap"><div><h3></h3><small></small></div><div class="n"></div></div></div><div class="utabs"></div></div><div id="armyR"></div></div>`, 'army');
  $('#panel .utabs').innerHTML = tabs; $('#armyR').innerHTML = right; $('#stage h3').textContent = U.name; $('#stage small').textContent = U.sub; $('#stage .n').textContent = n;
  if (first || UI.armyType !== sel) UI.armyStart(sel); // le modèle 3D n'est refait que si l'on change de troupe
};
UI.armyStart = function (type) {
  const u = makeUnit(type); const rad = { knight: .85, cavalry: 1.4, archer: .85, ballista: 1.25 }[type];
  const h = new THREE.Group(); h.add(u); UI.armyUnit = u; UI.armyType = type;
  W.previewSet(h, rad, true); W.preview.ground.scale.setScalar(rad * .2);
  const P = W.preview; const st = $('#stage'); const w = 640, hh = Math.round(640 * 4.6 / 6);
  P.r.setSize(w, hh, false); P.cam.aspect = w / hh; P.cam.updateProjectionMatrix();
  P.c.style.cssText = ''; st.insertBefore(P.c, st.firstChild); UI.armyOn = true;
};
UI.armyStop = function () { UI.armyOn = false; UI.armyType = null; UI.armyUnit = null; const P = W.preview; if (P && P.c.parentNode) P.c.remove(); if (P) { if (P.holder) P.sc.remove(P.holder); P.holder = null; P.r.setSize(256, 256, false); } };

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
  const html = `<div class="stats" style="margin-top:0">${statRow('Niveau de la ville', lvl + ' / ' + MAX_HDV)}${statRow('Bâtiments', nb)}${statRow('Remparts', 'niveau ' + G.S.walls.level)}${statRow('Porte', 'niveau ' + G.S.gate.level)}${statRow('Troupes', tot)}${statRow('Puissance', cityPower().toLocaleString('fr-FR'))}${statRow('Ouvriers', WORKERS)}</div>
    <div class="sec">Commandes</div><ul class="help"><li><b>Zoomer :</b> pince avec deux doigts (molette sur ordinateur).</li><li><b>Se déplacer :</b> une fois zoomé, glisse un doigt sur le terrain.</li><li><b>Récolter :</b> touche la bulle, le bâtiment, ou le bouton coffre pour tout prendre.</li><li><b>Améliorer :</b> touche un bâtiment, les remparts ou la porte.</li><li><b>Commander :</b> touche une troupe, puis le sol, pour l'y envoyer.</li></ul>
    <div class="sec">Options</div>
    <div class="row-btns"><button class="btn ${G.S.speed === 10 ? 'primary' : ''}" data-act="speed">${ico('clock')} Mode découverte ×10 : ${G.S.speed === 10 ? 'activé' : 'désactivé'}</button></div>
    <p class="sh-note">Le mode découverte accélère la production et les chantiers par dix, pour visiter les niveaux élevés plus vite.</p>
    <div class="row-btns"><button class="btn" data-act="reset" data-step="1">Recommencer la partie</button></div>`;
  if (first) { UI.setModal('Profil', html, 'settings'); $('#panel').classList.add('small'); } else $('#pbody').innerHTML = html;
};

/* barre de placement */
UI.showPlaceBar = function () { $('#placebar').hidden = false; $('#dock').classList.add('hide'); $('#objective').hidden = true; UI.updatePlaceBar(); };
UI.hidePlaceBar = function () { $('#placebar').hidden = true; $('#dock').classList.remove('hide'); UI.objective(); };
UI.updatePlaceBar = function () {
  const p = G.place; if (!p) return;
  const cost = p.moving ? {} : costFor(p.d, 1);
  const hint = !p.valid ? 'Emplacement occupé' : p.moving ? 'Glisse pour déplacer' : 'Glisse pour placer';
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
  // progression de l'entraînement au-dessus du bâtiment
  for (const b of G.S.blds) {
    if (!b.q || !b.q.length || b.up) continue; const h = G.hold[b.id], key = 'q' + b.id; if (!h || !h.visible) continue; seen.add(key); let el = UI.labels[key]; const q = b.q[0];
    if (!el) { el = UI.labels[key] = document.createElement('div'); el.className = 'wl train-l'; el.innerHTML = '<span class="tq"></span><div class="tb"><span></span></div>'; box.appendChild(el); }
    const tx = UNITS[q.u].name + (b.q.length > 1 ? ' ×' + b.q.length : ''); if (el._t !== tx) { el._t = tx; el.querySelector('.tq').innerHTML = ico('sword') + tx; }
    const p = W.toScreen(h.position.x, 3.2, h.position.z); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.display = p.vis ? '' : 'none';
    el.querySelector('.tb > span').style.width = (100 - Math.max(0, (q.end - now) / 1000) / (q.s || UNITS[q.u].time) * 100).toFixed(1) + '%';
  }
  // patrouille : compte à rebours puis coffre de butin à la porte
  const pt = G.S.patrol;
  if (pt) {
    const key = pt.back ? 'chest' : 'patrol'; seen.add(key); let el = UI.labels[key];
    if (!el) {
      el = UI.labels[key] = document.createElement(pt.back ? 'button' : 'div'); el.className = pt.back ? 'bubble chest' : 'wl train-l'; box.appendChild(el);
      if (pt.back) { el.innerHTML = ico('chest'); el.setAttribute('aria-label', 'Récupérer le butin'); el.onclick = ev => { ev.stopPropagation(); claimLoot(); }; } else el.innerHTML = `<span class="tq">${ico('flag')}<span class="tt"></span></span>`;
    }
    const p = W.toScreen(0, G.S.gate.up ? 7.4 : 5.4, WC); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; if (!pt.back) el.querySelector('.tt').textContent = 'Patrouille ' + fmtLeft((pt.end - now) / 1000);
  }
  for (const k in UI.labels) if (!seen.has(k)) { UI.labels[k].remove(); delete UI.labels[k]; }
  // bulles de récolte
  const bseen = new Set();
  for (const b of G.S.blds) {
    const d = B[b.type]; if (!d.prod || b.level < 1) continue;
    if (b.stored < readyAt(b)) continue;
    bseen.add(b.id); const h = G.hold[b.id]; if (!h) continue;
    let el = UI.bubbles[b.id];
    if (!el) { el = UI.bubbles[b.id] = document.createElement('button'); el.className = 'bubble'; el.setAttribute('aria-label', 'Récolter'); el.innerHTML = ico(d.prod.res); el.onpointerdown = ev => ev.stopPropagation(); el.onclick = ev => { ev.stopPropagation(); collect(b.id); }; box.appendChild(el); }
    const p = W.toScreen(h.position.x, 2.7, h.position.z); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.display = p.vis ? '' : 'none';
    if (b.up || (G.place && G.place.moving === b.id)) el.style.display = 'none'; el.classList.toggle('full', G.S.res[d.prod.res] >= capacity(d.prod.res) - 1);
  }
  for (const k in UI.bubbles) if (!bseen.has(+k)) { UI.bubbles[k].remove(); delete UI.bubbles[k]; }
};
