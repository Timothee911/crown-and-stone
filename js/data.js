'use strict';
/* ============================================================
   DONNÉES DU JEU : bâtiments, troupes, coûts, durées, déblocages
   ============================================================ */
/* ---------- écran : toujours en paysage ----------
   Si le téléphone est tenu en portrait, toute l'application (#app) est tournée de 90°.
   VP.w / VP.h donnent la taille logique (paysage) ; VP.pt convertit un point de l'écran. */
const VP = {
  w: innerWidth, h: innerHeight, rot: false, s: 1,
  update() {
    const W0 = innerWidth, H0 = innerHeight; VP.rot = H0 > W0;
    VP.w = VP.rot ? H0 : W0; VP.h = VP.rot ? W0 : H0; VP.sw = W0;
    // l'interface est dessinée pour au moins 600 × 330 puis mise à l'échelle : même disposition sur tous les téléphones
    VP.s = Math.min(1, VP.w / 600, VP.h / 330); if (VP.w > 1000 && VP.h > 560) VP.s = Math.min(1.35, VP.w / 1000, VP.h / 560);
    const de = document.documentElement, uw = VP.w / VP.s, uh = VP.h / VP.s; de.style.setProperty('--s', VP.s.toFixed(4)); de.style.setProperty('--uh', uh.toFixed(1) + 'px');
    de.classList.toggle('rot', VP.rot); de.classList.toggle('vp-short', uh < 480); de.classList.toggle('vp-low', uh < 372); de.classList.toggle('vp-narrow', uw < 700);
    // Android : si le téléphone a déjà retiré la bande de la caméra, ne pas laisser une deuxième marge
    if (!VP.ins) { VP.ins = document.createElement('i'); VP.ins.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)'; de.appendChild(VP.ins); }
    const cs = getComputedStyle(VP.ins), ios = window.CSS && CSS.supports('-webkit-touch-callout', 'none'), it = parseFloat(cs.paddingTop) || 0, ih = Math.max(parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0);
    de.style.setProperty('--cv', !ios && it && screen.height - H0 >= it - 2 ? 0 : 1); de.style.setProperty('--ch', !ios && ih && screen.width - W0 >= ih - 2 ? 0 : 1);
    const app = document.getElementById('app');
    if (app) { app.style.width = VP.w + 'px'; app.style.height = VP.h + 'px'; app.style.transform = VP.rot ? `translateX(${W0}px) rotate(90deg)` : ''; }
  },
  pt(cx, cy) { return VP.rot ? { x: cy, y: VP.sw - cx } : { x: cx, y: cy }; }
};
const GRID = 39;            // cases 0..38, la case 19 est au centre du monde
const HALF = 19;
const MAX_HDV = 15;
const RES = ['stone', 'wood', 'wheat', 'gold'];
const RES_NAME = { stone: 'Pierre', wood: 'Bois', wheat: 'Blé', gold: 'Or' };
const RES_W = { stone: 1, wood: 0.8, wheat: 0.6, gold: 0.5 };

// Durée (secondes) pour atteindre le niveau n
const DUR = [0, 30, 120, 300, 600, 1200, 1800, 2700, 3600, 4500, 5400, 7200, 10800, 14400, 18000, 21600];

const CATS = [
  { id: 'res', name: 'Ressources' },
  { id: 'sto', name: 'Stockage' },
  { id: 'mil', name: 'Militaire' },
  { id: 'sup', name: 'Soutien' },
  { id: 'dec', name: 'Décoration' }
];

// Ressources disponibles à un niveau d'hôtel de ville donné
function availSet(h) { return RES.slice(0, Math.min(4, Math.max(1, h))); }

const B = {};
function def(d) { d.tfac = d.tfac || 1; d.maxLevel = d.maxLevel || MAX_HDV; B[d.id] = d; return d; }

def({ id: 'townhall', name: 'Hôtel de ville', cat: 'sup', size: 5, hdv: 1, c: 150, tfac: 1.4, fixed: true,
  desc: "Le cœur de ton domaine. Plus il monte, plus tu débloques de bâtiments et plus tes bâtiments peuvent évoluer." });
def({ id: 'quarry', name: 'Carrière', cat: 'res', size: 3, hdv: 1, c: 30, free: true,
  prod: { res: 'stone', rate: 1.2 }, count: [[1, 1], [3, 2], [6, 3], [9, 4], [12, 5]],
  desc: "Les tailleurs de pierre extraient des blocs de la falaise. La pierre sert à presque tout bâtir." });
def({ id: 'warehouse', name: 'Entrepôt', cat: 'sto', size: 3, hdv: 1, c: 40, store: ['stone', 'wood'], count: [[1, 1], [4, 2], [8, 3], [14, 4]],
  desc: "Augmente la quantité de pierre et de bois que tu peux garder en réserve." });
def({ id: 'barracks', name: 'Caserne', cat: 'mil', size: 4, hdv: 1, c: 90, housing: true, count: [[1, 1], [5, 2], [9, 3], [15, 4]],
  desc: "Elle loge ton armée : elle fixe le nombre de troupes que tu peux garder. Elle n'entraîne personne." });

def({ id: 'sawmill', name: 'Scierie', cat: 'res', size: 3, hdv: 2, c: 60, firstSet: ['stone'],
  prod: { res: 'wood', rate: 1.0 }, count: [[2, 1], [4, 2], [7, 3], [10, 4], [13, 5]],
  desc: "Les bûcherons abattent les arbres et la scie hydraulique les débite en planches." });
def({ id: 'academy', name: 'Académie de chevalerie', cat: 'mil', size: 4, hdv: 2, c: 100, trains: 'knight', count: [[2, 1], [8, 2]],
  desc: "On y forme les chevaliers à pied : armure de plaques, épée longue et bouclier." });
def({ id: 'stable', name: 'Écurie', cat: 'mil', size: 4, hdv: 2, c: 100, trains: 'cavalry', count: [[2, 1], [8, 2]],
  desc: "Chevaux de guerre et lances : l'écurie entraîne les cavaliers." });

def({ id: 'farm', name: 'Ferme', cat: 'res', size: 4, hdv: 3, c: 90, firstSet: ['stone', 'wood'],
  prod: { res: 'wheat', rate: 0.8 }, count: [[3, 1], [5, 2], [8, 3], [11, 4], [14, 5]],
  desc: "Champs de blé, fermette et moulin : de quoi nourrir tout le royaume." });
def({ id: 'granary', name: 'Réserve de blé', cat: 'sto', size: 3, hdv: 3, c: 80, store: ['wheat'], count: [[3, 1], [7, 2], [14, 3]],
  desc: "Un grenier fortifié qui augmente la quantité de blé que tu peux garder." });
def({ id: 'archery', name: 'Champ de tir', cat: 'mil', size: 4, hdv: 3, c: 120, trains: 'archer', count: [[3, 1], [9, 2]],
  desc: "Cibles, bottes de paille et maîtres archers : on y entraîne les archers." });

def({ id: 'goldmine', name: "Mine d'or", cat: 'res', size: 3, hdv: 4, c: 140, firstSet: ['stone', 'wood', 'wheat'],
  prod: { res: 'gold', rate: 0.6 }, count: [[4, 1], [6, 2], [9, 3], [12, 4], [15, 5]],
  desc: "Une galerie étayée de poutres, des wagonnets sur rails et du minerai qui brille." });
def({ id: 'treasury', name: 'Trésorerie', cat: 'sto', size: 3, hdv: 4, c: 130, store: ['gold'], count: [[4, 1], [8, 2], [13, 3]],
  desc: "Une chambre forte aux portes ferrées qui augmente la quantité d'or que tu peux garder." });
def({ id: 'siege', name: 'Atelier de siège', cat: 'mil', size: 4, hdv: 4, c: 160, trains: 'ballista', count: [[4, 1], [10, 2]],
  desc: "Charpentiers et forgerons y assemblent les balistes, d'énormes arbalètes sur roues." });

def({ id: 'forge', name: 'Forge', cat: 'sup', size: 3, hdv: 5, c: 200, fx: L => ['Vie et dégâts des troupes', '+' + 4 * L + ' %'],
  desc: "Le forgeron bat le fer sur son enclume. Armes et armures mieux trempées : toutes tes troupes gagnent en vie et en dégâts." });
def({ id: 'infirmary', name: 'Infirmerie', cat: 'sup', size: 3, hdv: 6, c: 220, fx: L => ['Temps d\'entraînement', '−' + 3 * L + ' %'],
  desc: "Les guérisseurs remettent vite les recrues sur pied : tes troupes s'entraînent plus rapidement." });
def({ id: 'banners', name: 'Étendards', cat: 'dec', size: 1, hdv: 6, c: 40, maxLevel: 1, count: [[6, 6]], decor: true,
  desc: "Deux mâts et des bannières aux couleurs du royaume. Chaque décoration rend le domaine plus agréable : +2 % de production." });
def({ id: 'market', name: 'Marché', cat: 'sup', size: 4, hdv: 7, c: 300, trade: true, fx: L => ['Taux de change', Math.round(marketRate(L) * 100) + ' %'],
  desc: "Étals, tonneaux et marchands venus de tout le royaume. Échange une ressource contre une autre." });
def({ id: 'chapel', name: 'Chapelle', cat: 'sup', size: 3, hdv: 8, c: 380, count: [[8, 1]], bless: true, fx: L => ['Bénédiction', '+50 % · ' + blessMin(L) + ' min'],
  desc: "Un petit sanctuaire de pierre avec son clocher. Sa bénédiction augmente toute la production pendant quelques minutes." });
def({ id: 'well', name: 'Puits', cat: 'sup', size: 2, hdv: 8, c: 150, count: [[8, 2], [11, 3]], fx: L => ['Production de blé', '+' + 2 * L + ' %'],
  desc: "Un puits de pierre, avec sa poulie et son seau. Il irrigue les champs : tes fermes produisent plus." });
def({ id: 'fountain', name: 'Fontaine', cat: 'dec', size: 3, hdv: 8, c: 200, maxLevel: 1, count: [[8, 2]], decor: true,
  desc: "Une fontaine de pierre à deux vasques. Chaque décoration rend le domaine plus agréable : +2 % de production." });
def({ id: 'garden', name: 'Jardin', cat: 'dec', size: 3, hdv: 9, c: 220, maxLevel: 1, count: [[9, 2]], decor: true,
  desc: "Haies taillées, rosiers et petits arbres. Chaque décoration rend le domaine plus agréable : +2 % de production." });
def({ id: 'statue', name: 'Statue du roi', cat: 'dec', size: 2, hdv: 10, c: 400, maxLevel: 1, count: [[10, 1], [15, 2]], decor: true,
  desc: "Un chevalier de pierre veille sur le domaine. Chaque décoration rend le domaine plus agréable : +2 % de production." });

// Pseudo-définitions pour les remparts et la porte
const SPECIAL = {
  walls: { id: 'walls', name: 'Remparts', hdv: 1, c: 60, tfac: 1.2, maxLevel: MAX_HDV,
    desc: "Les remparts qui entourent ton domaine. Plus ils sont solides, plus les habitants travaillent l'esprit tranquille : +2 % de production par niveau." },
  gate: { id: 'gate', name: 'Porte renforcée', hdv: 1, c: 50, tfac: 1.2, maxLevel: MAX_HDV,
    desc: "La porte du domaine, renforcée de bandes de fer. C'est par elle que partent les patrouilles : +5 % de butin par niveau." }
};

const UNITS = {
  knight: { id: 'knight', name: 'Chevalier', sub: 'à pied', bld: 'academy', hdv: 2, cost: { wood: 40, stone: 20 }, time: 15, space: 1,
    hp: 220, dmg: 18, range: 'Mêlée', speed: 'Moyenne',
    desc: "Armure de plaques, bouclier et épée longue. Un solide rempart humain." },
  cavalry: { id: 'cavalry', name: 'Cavalier', sub: 'chevalier monté', bld: 'stable', hdv: 2, cost: { wood: 70, stone: 40 }, time: 25, space: 2,
    hp: 300, dmg: 28, range: 'Mêlée', speed: 'Rapide',
    desc: "Un chevalier sur son destrier caparaçonné, lance couchée. Rapide pour percer." },
  archer: { id: 'archer', name: 'Archer', sub: 'arc long', bld: 'archery', hdv: 3, cost: { wood: 35, wheat: 25 }, time: 15, space: 1,
    hp: 110, dmg: 22, range: 'Longue', speed: 'Moyenne',
    desc: "Capuche, arc long et carquois bien garni. Fragile mais précis à distance." },
  ballista: { id: 'ballista', name: 'Baliste', sub: 'arbalète géante sur roues', bld: 'siege', hdv: 4,
    cost: { wood: 160, stone: 80, gold: 60 }, time: 60, space: 5,
    hp: 420, dmg: 90, range: 'Très longue', speed: 'Lente',
    desc: "Une grosse arbalète montée sur roues. Elle tire un seul gros carreau, sans artifice." }
};

/* ---------- Fonctions utilitaires ---------- */
function tierOf(L) { return Math.min(4, Math.floor((Math.max(1, L) - 1) / 3)); }
function dOf(type) { return B[type] || SPECIAL[type]; }

function countAllowed(d, hdv) {
  const list = d.count || [[d.hdv, 1]];
  let n = 0;
  for (const [h, c] of list) if (hdv >= h) n = c;
  return n;
}

function costFor(d, L) {
  if (d.free && L === 1) return {};
  const h = Math.max(d.hdv, L - 1);
  const set = (L === 1 && d.firstSet) ? d.firstSet : availSet(h);
  const mult = d.c * Math.pow(1.7, L - 1);
  const sum = set.reduce((a, r) => a + RES_W[r], 0);
  const o = {};
  set.forEach(r => { o[r] = Math.max(1, Math.round(mult * RES_W[r] / sum)); });
  return o;
}
// Coût pour passer de la ville au niveau suivant (utilise la table de l'HDV)
function hdvCost(L) { // passer de L à L+1
  const set = availSet(L);
  const mult = 150 * Math.pow(1.75, L - 1);
  const sum = set.reduce((a, r) => a + RES_W[r], 0);
  const o = {};
  set.forEach(r => { o[r] = Math.max(1, Math.round(mult * RES_W[r] / sum)); });
  return o;
}
function durFor(d, L) { return Math.max(1, Math.round((Math.round(DUR[Math.min(L, MAX_HDV)] * (d.tfac || 1))) / rankMul())); }

function prodRate(d, L) { return d.prod.rate * Math.pow(1.45, L - 1); }
function prodCap(d, L) { return prodRate(d, L) * 480; }
function hdvCap(L) { return Math.round(400 * Math.pow(1.5, L - 1)); }
function storeCap(L) { return Math.round(500 * Math.pow(1.5, L - 1)); }
function housingCap(L) { return 12 + 6 * (L - 1); }
function unitStat(u, key, L) { return Math.round(u[key] * (1 + 0.15 * (L - 1)) * (typeof G !== 'undefined' && G.S ? forgeMult() : 1)); }
function unitPower(u, L) { return Math.round(Math.sqrt(unitStat(u, 'hp', L) * unitStat(u, 'dmg', L))); }
function marketRate(L) { return .5 + .03 * (L - 1); }
function blessMin(L) { return 9 + L; }
const BLESS_WAIT = 3600;                       // une bénédiction par heure
const PATROLS = [[120, 1], [600, .9], [1800, .75]];   // [durée en secondes, rendement]
function wallHp(L) { return Math.round(800 * Math.pow(1.22, L - 1)); }

function fmtNum(n) {
  n = Math.floor(n);
  if (n >= 100000) return Math.floor(n / 1000) + 'k';
  if (n >= 10000) return (n / 1000).toFixed(1).replace('.0', '') + 'k';
  return String(n);
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h > 0) return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '');
  if (m > 0) return m + ' min' + (r && m < 5 ? ' ' + String(r).padStart(2, '0') + ' s' : '');
  return r + ' s';
}
function fmtClock(s) {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h > 0 ? h + ':' + p(m) + ':' + p(r) : m + ':' + p(r);
}
function fmtLeft(s) {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h > 0) return h + ' h ' + String(m).padStart(2, '0') + ' min';
  if (m > 0) return m + ' min ' + String(r).padStart(2, '0') + ' s';
  return r + ' s';
}
function unlocksAt(h) {
  const out = { blds: [], units: [] };
  Object.values(B).forEach(d => { if (d.hdv === h && !d.fixed) out.blds.push(d); });
  Object.values(UNITS).forEach(u => { if (u.hdv === h) out.units.push(u); });
  return out;
}
