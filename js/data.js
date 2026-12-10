'use strict';
/* ============================================================
   DONNÉES DU JEU : bâtiments, troupes, coûts, durées, déblocages
   ============================================================ */
/* ---------- écran : toujours en paysage ----------
   Si le téléphone est tenu en portrait, toute l'application (#app) est tournée de 90°.
   VP.w / VP.h donnent la taille logique (paysage) ; VP.pt convertit un point de l'écran. */
const VP = {
  w: innerWidth, h: innerHeight, rot: false,
  update() {
    const W0 = innerWidth, H0 = innerHeight; VP.rot = H0 > W0;
    VP.w = VP.rot ? H0 : W0; VP.h = VP.rot ? W0 : H0; VP.sw = W0;
    const de = document.documentElement; de.classList.toggle('rot', VP.rot); de.classList.toggle('vp-short', VP.h < 430); de.classList.toggle('vp-narrow', VP.w < 700); de.classList.toggle('vp-tiny', VP.w < 560);
    const app = document.getElementById('app');
    if (app) { app.style.width = VP.w + 'px'; app.style.height = VP.h + 'px'; app.style.transform = VP.rot ? `translateX(${W0}px) rotate(90deg)` : ''; }
  },
  pt(cx, cy) { return VP.rot ? { x: cy, y: VP.sw - cx } : { x: cx, y: cy }; }
};
const GRID = 31;            // cases 0..30, la case 15 est au centre du monde
const HALF = 15;
const MAX_HDV = 12;
const RES = ['stone', 'wood', 'wheat', 'gold'];
const RES_NAME = { stone: 'Pierre', wood: 'Bois', wheat: 'Blé', gold: 'Or' };
const RES_W = { stone: 1, wood: 0.8, wheat: 0.6, gold: 0.5 };

// Durée (secondes) pour atteindre le niveau n
const DUR = [0, 30, 120, 300, 600, 1200, 1800, 2700, 3600, 4500, 5400, 7200, 10800];

const CATS = [
  { id: 'res', name: 'Ressources' },
  { id: 'sto', name: 'Stockage' },
  { id: 'def', name: 'Défense' },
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
def({ id: 'warehouse', name: 'Entrepôt', cat: 'sto', size: 3, hdv: 1, c: 40, store: ['stone', 'wood'], count: [[1, 1], [4, 2], [8, 3]],
  desc: "Augmente la quantité de pierre et de bois que tu peux garder en réserve." });
def({ id: 'cannon', name: 'Canon', cat: 'def', size: 2, hdv: 1, c: 70, dmg: 45, range: 9, hp: 400,
  count: [[1, 1], [3, 2], [5, 3], [7, 4], [9, 5], [11, 6]],
  desc: "Un canon de bronze sur son affût. Il tire de lourds boulets de fer sur les assaillants." });
def({ id: 'barracks', name: 'Caserne', cat: 'mil', size: 4, hdv: 1, c: 90, housing: true, count: [[1, 1], [5, 2], [9, 3]],
  desc: "Elle loge ton armée : elle fixe le nombre de troupes que tu peux garder. Elle n'entraîne personne." });

def({ id: 'sawmill', name: 'Scierie', cat: 'res', size: 3, hdv: 2, c: 60, firstSet: ['stone'],
  prod: { res: 'wood', rate: 1.0 }, count: [[2, 1], [4, 2], [7, 3], [10, 4]],
  desc: "Les bûcherons abattent les arbres et la scie hydraulique les débite en planches." });
def({ id: 'archer_tower', name: "Tour d'archers", cat: 'def', size: 2, hdv: 2, c: 80, dmg: 22, range: 11, hp: 320,
  count: [[2, 1], [4, 2], [6, 3], [8, 4], [10, 5], [12, 6]],
  desc: "Une tour de pierre où veillent des archers. Tir rapide et longue portée." });
def({ id: 'academy', name: 'Académie de chevalerie', cat: 'mil', size: 4, hdv: 2, c: 100, trains: 'knight', count: [[2, 1], [8, 2]],
  desc: "On y forme les chevaliers à pied : armure de plaques, épée longue et bouclier." });
def({ id: 'stable', name: 'Écurie', cat: 'mil', size: 4, hdv: 2, c: 100, trains: 'cavalry', count: [[2, 1], [8, 2]],
  desc: "Chevaux de guerre et lances : l'écurie entraîne les cavaliers." });

def({ id: 'farm', name: 'Ferme', cat: 'res', size: 4, hdv: 3, c: 90, firstSet: ['stone', 'wood'],
  prod: { res: 'wheat', rate: 0.8 }, count: [[3, 1], [5, 2], [8, 3], [11, 4]],
  desc: "Champs de blé, fermette et moulin : de quoi nourrir tout le royaume." });
def({ id: 'granary', name: 'Réserve de blé', cat: 'sto', size: 3, hdv: 3, c: 80, store: ['wheat'], count: [[3, 1], [7, 2]],
  desc: "Un grenier fortifié qui augmente la quantité de blé que tu peux garder." });
def({ id: 'archery', name: 'Champ de tir', cat: 'mil', size: 4, hdv: 3, c: 120, trains: 'archer', count: [[3, 1], [9, 2]],
  desc: "Cibles, bottes de paille et maîtres archers : on y entraîne les archers." });

def({ id: 'goldmine', name: "Mine d'or", cat: 'res', size: 3, hdv: 4, c: 140, firstSet: ['stone', 'wood', 'wheat'],
  prod: { res: 'gold', rate: 0.6 }, count: [[4, 1], [6, 2], [9, 3], [12, 4]],
  desc: "Une galerie étayée de poutres, des wagonnets sur rails et du minerai qui brille." });
def({ id: 'treasury', name: 'Trésorerie', cat: 'sto', size: 3, hdv: 4, c: 130, store: ['gold'], count: [[4, 1], [8, 2]],
  desc: "Une chambre forte aux portes ferrées qui augmente la quantité d'or que tu peux garder." });
def({ id: 'siege', name: 'Atelier de siège', cat: 'mil', size: 4, hdv: 4, c: 160, trains: 'ballista', count: [[4, 1], [10, 2]],
  desc: "Charpentiers et forgerons y assemblent les balistes, d'énormes arbalètes sur roues." });

def({ id: 'watchtower', name: 'Tour de guet', cat: 'def', size: 2, hdv: 5, c: 150, range: 16, hp: 300, count: [[5, 1], [8, 2], [11, 3]],
  desc: "Haute et mince, elle porte un feu de guet visible de très loin. Elle étend ta vision." });
def({ id: 'forge', name: 'Forge', cat: 'sup', size: 3, hdv: 5, c: 200, future: "L'amélioration des armes et armures arrivera dans une prochaine version.",
  desc: "Le forgeron bat le fer sur son enclume. Son atelier servira à améliorer l'équipement des troupes." });
def({ id: 'infirmary', name: 'Infirmerie', cat: 'sup', size: 3, hdv: 6, c: 220, future: "Les soins arriveront avec le mode combat.",
  desc: "Les guérisseurs y soigneront les blessés après les batailles." });
def({ id: 'ballista_tower', name: 'Baliste de défense', cat: 'def', size: 2, hdv: 6, c: 260, dmg: 85, range: 13, hp: 380,
  count: [[6, 1], [8, 2], [10, 3], [12, 4]],
  desc: "La même grosse arbalète que ton unité de siège, mais montée en haut d'une tour de pierre." });
def({ id: 'banners', name: 'Étendards', cat: 'dec', size: 1, hdv: 6, c: 40, maxLevel: 1, count: [[6, 6]], decor: true,
  desc: "Deux mâts et des bannières aux couleurs du royaume." });
def({ id: 'market', name: 'Marché', cat: 'sup', size: 4, hdv: 7, c: 300, future: "Les échanges de ressources arriveront dans une prochaine version.",
  desc: "Étals, tonneaux et marchands venus de tout le royaume." });
def({ id: 'bombard', name: 'Bombarde', cat: 'def', size: 2, hdv: 7, c: 320, dmg: 120, range: 14, hp: 360,
  count: [[7, 1], [9, 2], [11, 3]],
  desc: "Un énorme mortier de fer qui lance ses pierres en cloche et fait des dégâts de zone." });
def({ id: 'chapel', name: 'Chapelle', cat: 'sup', size: 3, hdv: 8, c: 380, count: [[8, 1]], future: "Les bénédictions arriveront dans une prochaine version.",
  desc: "Un petit sanctuaire de pierre avec son clocher, pour la paix de tes habitants." });
def({ id: 'well', name: 'Puits', cat: 'sup', size: 2, hdv: 8, c: 150, count: [[8, 2], [11, 3]], future: "Simple ornement utile pour l'instant.",
  desc: "Un puits de pierre, avec sa poulie et son seau." });
def({ id: 'fountain', name: 'Fontaine', cat: 'dec', size: 3, hdv: 8, c: 200, maxLevel: 1, count: [[8, 2]], decor: true,
  desc: "Une fontaine de pierre à deux vasques." });
def({ id: 'trebuchet', name: 'Trébuchet', cat: 'def', size: 3, hdv: 9, c: 520, dmg: 200, range: 20, hp: 450,
  count: [[9, 1], [12, 2]],
  desc: "Un immense contrepoids et un bras de levier qui projette des blocs de pierre très loin. Lent mais terrible." });
def({ id: 'garden', name: 'Jardin', cat: 'dec', size: 3, hdv: 9, c: 220, maxLevel: 1, count: [[9, 2]], decor: true,
  desc: "Haies taillées, rosiers et petits arbres." });
def({ id: 'oil', name: 'Huile bouillante', cat: 'def', size: 2, hdv: 10, c: 450, dmg: 150, range: 5, hp: 350,
  count: [[10, 1], [12, 2]],
  desc: "Un chaudron d'huile sur son foyer, prêt à être versé sur ceux qui s'approchent des murs." });
def({ id: 'statue', name: 'Statue du roi', cat: 'dec', size: 2, hdv: 10, c: 400, maxLevel: 1, count: [[10, 1]], decor: true,
  desc: "Un chevalier de pierre veille sur le domaine." });
def({ id: 'spikes', name: 'Pièges à pieux', cat: 'def', size: 2, hdv: 11, c: 400, dmg: 110, range: 2, hp: 200,
  count: [[11, 3], [12, 5]],
  desc: "Une fosse hérissée de pieux, à moitié cachée sous des planches." });

// Pseudo-définitions pour les remparts et la porte
const SPECIAL = {
  walls: { id: 'walls', name: 'Remparts', hdv: 1, c: 60, tfac: 1.2, maxLevel: MAX_HDV,
    desc: "Les remparts qui entourent ton domaine. Ils changent de matériau en montant de niveau." },
  gate: { id: 'gate', name: 'Porte renforcée', hdv: 1, c: 50, tfac: 1.2, maxLevel: MAX_HDV,
    desc: "La porte du domaine, renforcée de bandes de fer. Elle gagne herse et acier en montant de niveau." }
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
function tierOf(L) { return Math.min(3, Math.floor((Math.max(1, L) - 1) / 3)); }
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
function durFor(d, L) { return Math.round(DUR[Math.min(L, MAX_HDV)] * (d.tfac || 1)); }

function prodRate(d, L) { return d.prod.rate * Math.pow(1.45, L - 1); }
function prodCap(d, L) { return prodRate(d, L) * 480; }
function hdvCap(L) { return Math.round(400 * Math.pow(1.5, L - 1)); }
function storeCap(L) { return Math.round(500 * Math.pow(1.5, L - 1)); }
function housingCap(L) { return 12 + 6 * (L - 1); }
function defStat(d, key, L) {
  const k = { dmg: 1.18, hp: 1.2 }[key] || 1;
  return Math.round(d[key] * Math.pow(k, L - 1));
}
function unitStat(u, key, L) { return Math.round(u[key] * (1 + 0.15 * (L - 1))); }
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
