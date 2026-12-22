'use strict';
/* ============================================================
   RANGS : recommencer à partir du niveau 10 donne un rang,
   une vitesse en plus pour tout et un portrait d'empereur
   ============================================================ */
const RESET_LVL = 10;
// nom, vitesse, bannière (haut, bas), fond du portrait (centre, bord), liseré
const RANKS = [
  { n: 'Roi', m: 1 },
  { n: 'Argent', m: 1.15, b: ['#f4f7fb', '#8490a3'], d: ['#ffffff', '#a3afc0'], l: '#f2f6fb' },
  { n: 'Or', m: 1.3, b: ['#ffe48c', '#c47d0c'], d: ['#fff3bf', '#e09c22'], l: '#fff0b0' },
  { n: 'Noir', m: 1.45, b: ['#4a4e5b', '#07080c'], d: ['#6a7082', '#101116'], l: '#e3b04b' },
  { n: 'Platine', m: 1.6, b: ['#e6fbf6', '#4f9397'], d: ['#f6fffd', '#86c3c2'], l: '#eafffb' },
  { n: 'Diamant', m: 1.75, b: ['#a4f0ff', '#0f6cc4'], d: ['#e4fcff', '#3fb4ee'], l: '#e0faff', cut: 1 },
  { n: 'Élite', m: 1.9, b: ['#ff6a5a', '#7d0a28'], d: ['#ffb08a', '#b3122f'], l: '#ffd35e', ray: '#ffd98a' },
  { n: 'Légende', m: 2, b: ['#ffbe34', '#5a1cc0'], mid: '#e2307c', d: ['#fff2a8', '#d13a98'], l: '#fff3b8', ray: '#ffffff', star: 1 }
];
const MAX_RANK = RANKS.length - 1;
const rankOf = () => Math.min(MAX_RANK, Math.max(0, G.S && G.S.resets | 0));
const rankMul = () => RANKS[rankOf()].m;
const fmtMul = m => '×' + String(m).replace('.', ',');
const canReset = () => hdvLevel() >= RESET_LVL && rankOf() < MAX_RANK;

let _king = null; // portrait d'origine, gardé pour le rang 0
function avatarSvg(r, s) {
  if (_king === null) _king = $('#btnProfile').innerHTML; if (!r) return _king.replace(/id="(\w+)"/g, `id="$1${s}"`).replace(/url\(#(\w+)\)/g, `url(#$1${s})`);
  const K = RANKS[r], P = (a, d) => [40 + Math.cos(a) * d, 38 + Math.sin(a) * d].map(v => v.toFixed(1)).join(' ');
  let deco = '', leaves = '';
  if (K.ray) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; deco += `<path d="M40 38L${P(a - .12, 32)}L${P(a + .12, 32)}z" fill="${K.ray}" opacity=".45"/>`; }
  if (K.cut) deco += '<g fill="#fff"><path d="M10 38L28 12 36 30z" opacity=".55"/><path d="M70 36L52 12 46 30z" opacity=".35"/><path d="M12 44L30 40 20 62z" opacity=".3"/><path d="M69 44L52 40 60 62z" opacity=".5"/></g>';
  for (const q of [-1, 1]) for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + q * (.32 + i * .27), x = 40 + Math.cos(a) * 31.5, y = 38 + Math.sin(a) * 31.5; leaves += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="5" ry="2.3" transform="rotate(${(a * 57.3 + 90 + q * 28).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
  const stars = K.star ? [[14, 9, 3], [66, 9, 3], [40, 84, 3.4]].map(([x, y, z]) => `<path d="M${x} ${y - z}L${x + z * .3} ${y - z * .3} ${x + z} ${y} ${x + z * .3} ${y + z * .3} ${x} ${y + z} ${x - z * .3} ${y + z * .3} ${x - z} ${y} ${x - z * .3} ${y - z * .3}z" fill="#fff"/>`).join('') : '';
  return `<svg viewBox="0 0 80 96" class="${r === MAX_RANK ? 'legend' : ''}" aria-hidden="true"><defs><linearGradient id="rb${s}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${K.b[0]}"/>${K.mid ? `<stop offset=".5" stop-color="${K.mid}"/>` : ''}<stop offset="1" stop-color="${K.b[1]}"/></linearGradient><radialGradient id="rd${s}" cx=".5" cy=".4" r=".62"><stop offset="0" stop-color="${K.d[0]}"/><stop offset="1" stop-color="${K.d[1]}"/></radialGradient><clipPath id="rc${s}"><circle cx="40" cy="38" r="27"/></clipPath></defs>
  <path d="M8 4h64v66L40 92 8 70z" fill="url(#rb${s})" stroke="#e9c46a" stroke-width="3"/><path d="M12 6h16L12 40z" fill="#fff" opacity=".35"/><path d="M14 70l26 17 26-17" fill="none" stroke="${K.l}" stroke-width="2.4"/>${stars}
  <circle cx="40" cy="38" r="30" fill="#e3b04b" stroke="#fbe7a6" stroke-width="2"/><g clip-path="url(#rc${s})"><circle cx="40" cy="38" r="28" fill="url(#rd${s})"/>${deco}
  <g stroke="#3a2314" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"><path d="M8 82C8 62 21 56 40 56s32 6 32 26z" fill="#6d2bab"/><path d="M52 57c12 3 19 10 20 25H58z" fill="#4c1a80" stroke="none"/>
  <path d="M20 60c5 7 12 10 20 10s15-3 20-10c-3-3.6-11-5-20-5s-17 1.4-20 5z" fill="#fffaf0"/><g fill="#2a2030" stroke="none"><path d="M26 61l1 3 1-3z"/><path d="M33 64l1 3 1-3z"/><path d="M45 64l1 3 1-3z"/><path d="M52 61l1 3 1-3z"/></g><circle cx="40" cy="69" r="3.4" fill="#f7c84a"/><circle cx="40" cy="69" r="1.5" fill="#d7363a" stroke="none"/>
  <ellipse cx="27.4" cy="40" rx="2.6" ry="3.6" fill="#eebb92"/><ellipse cx="52.6" cy="40" rx="2.6" ry="3.6" fill="#eebb92"/><path d="M28 37C28 26 33 22 40 22s12 4 12 15c0 12-5 19-12 19s-12-7-12-19z" fill="#f3c49c"/>
  <path d="M27.6 38c-.6-6 .4-10 2-13h20.800c1.6 3 2.6 7 2 13-.8-4-2-7-4-9H31.600c-2 2-3.2 5-4 9z" fill="#ece8e0"/><path d="M28 40c0 14 5 23 12 25 7-2 12-11 12-25-1.6 6-4.4 8-7.8 7-1.6 2.8-6.8 2.8-8.4 0-3.4 1-6.2-1-7.8-7z" fill="#ece8e0"/><path d="M36 58c2 2 6 2 8 0M34 53c1 2 2 3 3 3.600M46 53c-1 2-2 3-3 3.6" fill="none" stroke="#bdb6aa" stroke-width="1.2"/>
  <path d="M32.6 46.600c2.8-2.6 6-2.4 7.4-.8 1.4-1.6 4.6-1.8 7.4.8-2.8 1.8-5.6 1.6-7.4.8-1.8.8-4.6 1-7.4-.8z" fill="#d3cdc2"/>
  <ellipse cx="34.6" cy="39" rx="2.5" ry="1.9" fill="#fff" stroke-width="1"/><ellipse cx="45.4" cy="39" rx="2.5" ry="1.9" fill="#fff" stroke-width="1"/><g stroke="none"><circle cx="35" cy="39.1" r="1.5" fill="#5b3a86"/><circle cx="45.8" cy="39.1" r="1.5" fill="#5b3a86"/><circle cx="35.5" cy="38.5" r=".5" fill="#fff"/><circle cx="46.3" cy="38.5" r=".5" fill="#fff"/></g><path d="M31 35.200l6.6 1M49 35.200l-6.6 1" stroke="#a8a094" stroke-width="2.4"/><path d="M40.4 40q-2 3.6.4 4.2" fill="none" stroke="#c08560" stroke-width="1.2"/></g></g>
  <g fill="#f7c84a" stroke="#8a5a10" stroke-width=".8">${leaves}</g>
  <g stroke="#3a2314" stroke-width="1.3" stroke-linejoin="round"><path d="M27 24C22 12 31 7 40 7s18 5 13 17z" fill="#b3202e"/><path d="M27 24C20 12 29 5.5 40 5.500S60 12 53 24l-3.4-.6C54 14 48 9.5 40 9.500S26 14 30.4 23.400z" fill="#f7c84a"/><path d="M38 6h4v18h-4z" fill="#f7c84a"/><path d="M26 22.500q14-3.5 28 0v6q-14-3.5-28 0z" fill="#f2b430"/><circle cx="40" cy="23.8" r="2.1" fill="#2f7de1"/><circle cx="32.5" cy="24.3" r="1.4" fill="#d7363a" stroke-width=".9"/><circle cx="47.5" cy="24.3" r="1.4" fill="#d7363a" stroke-width=".9"/><circle cx="40" cy="5" r="2.3" fill="#ffe592"/><path d="M39.2-1.500h1.600v1.800h1.700v1.500h-1.700V3h-1.600V1.800h-1.700V.3h1.700z" fill="#ffe592" stroke-width=".7"/></g></svg>`;
}
