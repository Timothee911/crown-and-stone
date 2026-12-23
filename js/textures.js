'use strict';
/* ============================================================
   TEXTURES PROCÉDURALES + MATÉRIAUX (aucune image externe)
   ============================================================ */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function mkCanvas(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h); return c;
}
function speckle(ctx, w, h, n, r, alpha, dark, seed) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = dark ? Math.floor(R() * 60) : 180 + Math.floor(R() * 75);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * R()})`;
    ctx.fillRect(R() * w, R() * h, 1 + R() * r, 1 + R() * r);
  }
}
function hsl(h, s, l) { return `hsl(${h},${s}%,${l}%)`; }
function toTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

const TEXDEF = {
  stone(ctx, w, h) {
    const R = rng(11); ctx.fillStyle = '#9d9184'; ctx.fillRect(0, 0, w, h);
    const rows = 6, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -R() * 40 - (r % 2 ? 20 : 0);
      while (x < w) {
        const bw = 40 + R() * 44, l = 66 + R() * 16;
        ctx.fillStyle = hsl(30 + R() * 10, 12 + R() * 10, l);
        ctx.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x + 1.5, r * rh + 1.5, bw - 3, 3);
        ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(x + 1.5, r * rh + rh - 5, bw - 3, 3);
        x += bw;
      }
    }
    speckle(ctx, w, h, 400, 2, .12, true, 3); speckle(ctx, w, h, 300, 2, .1, false, 4);
  },
  sandstone(ctx, w, h) { // grès clair, gros blocs nets (style « jeu de stratégie »)
    const R = rng(17); ctx.fillStyle = '#c9ab8a'; ctx.fillRect(0, 0, w, h);
    const rows = 4, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -(r % 2 ? 36 : 0) - R() * 10;
      while (x < w) {
        const bw = 56 + R() * 30, l = 80 + R() * 8;
        ctx.fillStyle = hsl(28 + R() * 7, 40 + R() * 14, l);
        ctx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
        ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + 2, r * rh + 2, bw - 4, 4);
        ctx.fillStyle = 'rgba(120,80,40,.10)'; ctx.fillRect(x + 2, r * rh + rh - 8, bw - 4, 6);
        x += bw;
      }
    }
    speckle(ctx, w, h, 260, 2, .08, true, 19);
  },
  terra(ctx, w, h) { // dalles de terre cuite du chemin de ronde
    const R = rng(23); ctx.fillStyle = '#c97f58'; ctx.fillRect(0, 0, w, h);
    const n = 6, ph = h / n;
    for (let r = 0; r < n; r++) for (let x = -(r % 2) * 32; x < w; x += 64) {
      ctx.fillStyle = hsl(20 + R() * 6, 52 + R() * 8, 62 + R() * 6); ctx.fillRect(x + 2, r * ph + 2, 60, ph - 4);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x + 2, r * ph + 2, 60, 3);
    }
    speckle(ctx, w, h, 200, 2, .06, true, 24);
  },
  brick(ctx, w, h) {
    const R = rng(21); ctx.fillStyle = '#8a7b6d'; ctx.fillRect(0, 0, w, h);
    const rows = 12, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -(r % 2 ? 16 : 0);
      while (x < w) {
        ctx.fillStyle = hsl(12 + R() * 10, 38 + R() * 10, 36 + R() * 12);
        ctx.fillRect(x + 1, r * rh + 1, 30, rh - 2); x += 32;
      }
    }
    speckle(ctx, w, h, 700, 2, .2, true, 5);
  },
  plaster(ctx, w, h) {
    const R = rng(31); ctx.fillStyle = '#d8ccb2'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${120 + R() * 40},${100 + R() * 30},${70},${.03 + R() * .05})`;
      ctx.beginPath(); ctx.ellipse(R() * w, R() * h, 10 + R() * 40, 8 + R() * 30, R() * 3, 0, 7); ctx.fill();
    }
    speckle(ctx, w, h, 500, 2, .08, true, 6);
  },
  wood(ctx, w, h) {
    const R = rng(41); const n = 8, pw = w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = hsl(27 + R() * 6, 42 + R() * 8, 37 + R() * 8); ctx.fillRect(i * pw, 0, pw, h);
      for (let k = 0; k < 22; k++) {
        ctx.strokeStyle = `rgba(30,15,5,${.08 + R() * .16})`; ctx.lineWidth = .6 + R();
        const x = i * pw + R() * pw; ctx.beginPath(); ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + R() * 5 - 2.5, h * .3, x + R() * 5 - 2.5, h * .6, x + R() * 4 - 2, h); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(i * pw, 0, 2, h);
    }
  },
  woodDark(ctx, w, h) {
    TEXDEF.wood(ctx, w, h); ctx.fillStyle = 'rgba(25,12,4,.28)'; ctx.fillRect(0, 0, w, h);
  },
  roofRed(ctx, w, h) {
    const R = rng(51); ctx.fillStyle = '#3a4230'; ctx.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows, cw = 22;
    for (let r = 0; r < rows; r++) {
      for (let x = -(r % 2 ? cw / 2 : 0); x < w; x += cw) {
        ctx.fillStyle = hsl(74 + R() * 14, 17 + R() * 8, 46 + R() * 10);
        ctx.beginPath(); ctx.moveTo(x + 1, r * rh); ctx.lineTo(x + cw - 1, r * rh);
        ctx.lineTo(x + cw - 1, r * rh + rh * .7); ctx.quadraticCurveTo(x + cw / 2, r * rh + rh * 1.25, x + 1, r * rh + rh * .7); ctx.fill();
      }
    }
    speckle(ctx, w, h, 220, 2, .1, true, 7); for (let r = 0; r < 8; r++) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, r * h / 8 + 2, w, 3); }
  },
  roofSlate(ctx, w, h) {
    const R = rng(61); ctx.fillStyle = '#1c2c44'; ctx.fillRect(0, 0, w, h);
    const rows = 10, rh = h / rows, cw = 26;
    for (let r = 0; r < rows; r++) {
      for (let x = -(r % 2 ? cw / 2 : 0); x < w; x += cw) {
        ctx.fillStyle = hsl(208, 13 + R() * 7, 40 + R() * 9);
        ctx.fillRect(x + 1, r * rh + 1, cw - 2, rh - 1);
        ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x + 1, r * rh + 1, cw - 2, 3);
      }
    }
    speckle(ctx, w, h, 200, 2, .1, true, 8);
  },
  thatch(ctx, w, h) {
    const R = rng(71); ctx.fillStyle = '#9a7c3c'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) {
      ctx.strokeStyle = hsl(40 + R() * 10, 45 + R() * 15, 36 + R() * 24); ctx.lineWidth = 1 + R();
      const x = R() * w, y = R() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R() * 4 - 2, y + 10 + R() * 14); ctx.stroke();
    }
    for (let y = 0; y < h; y += 42) { ctx.fillStyle = 'rgba(40,25,5,.22)'; ctx.fillRect(0, y, w, 2); }
  },
  grass(ctx, w, h) { // prairie peinte, assortie au décor
    const R = rng(81); ctx.fillStyle = '#71853a'; ctx.fillRect(0, 0, w, h); ctx.lineCap = 'round';
    for (let i = 0; i < 60; i++) { ctx.fillStyle = R() < .5 ? 'rgba(150,164,76,.16)' : 'rgba(74,108,40,.14)'; ctx.beginPath(); ctx.ellipse(R() * w, R() * h, 14 + R() * 34, 8 + R() * 16, R() * 3, 0, 7); ctx.fill(); }
    for (let i = 0; i < 900; i++) { const x = R() * w, y = R() * h; ctx.strokeStyle = R() < .5 ? 'rgba(156,172,84,.3)' : 'rgba(68,100,36,.3)'; ctx.lineWidth = 1.4 + R(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (R() - .5) * 5, y - 4 - R() * 5); ctx.stroke(); }
  },
  lawn(ctx, w, h) { TEXDEF.grass(ctx, w, h); },
  dirt(ctx, w, h) { // terre battue claire
    const R = rng(91); ctx.fillStyle = '#c2a071'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { ctx.fillStyle = R() < .5 ? 'rgba(226,200,152,.22)' : 'rgba(132,100,62,.16)'; ctx.beginPath(); ctx.ellipse(R() * w, R() * h, 8 + R() * 28, 5 + R() * 13, R() * 3, 0, 7); ctx.fill(); }
    for (let i = 0; i < 70; i++) { const x = R() * w, y = R() * h, r = 1.5 + R() * 3; ctx.fillStyle = 'rgba(96,70,42,.35)'; ctx.beginPath(); ctx.ellipse(x + 1, y + 1.5, r, r * .7, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#d9c4a0'; ctx.beginPath(); ctx.ellipse(x, y, r, r * .7, 0, 0, 7); ctx.fill(); }
  },
  cobble(ctx, w, h) { // dalles claires irrégulières
    const R = rng(101); ctx.fillStyle = '#9b835d'; ctx.fillRect(0, 0, w, h); const n = 6, rh = h / n;
    for (let r = 0; r < n; r++) { const cut = [0, .24 + R() * .1, .5 + R() * .1, .76 + R() * .08, 1], o = (r % 2) * 28; for (let i = 0; i < 4; i++) { const x = cut[i] * w + o, bw = (cut[i + 1] - cut[i]) * w, t = 196 + R() * 36; for (const dx of [0, -w]) { ctx.fillStyle = 'rgba(74,56,32,.45)'; ctx.fillRect(x + dx + 4, r * rh + 5, bw - 5, rh - 5); ctx.fillStyle = `rgb(${t | 0},${t * .94 | 0},${t * .81 | 0})`; ctx.fillRect(x + dx + 2, r * rh + 2, bw - 5, rh - 5); ctx.fillStyle = 'rgba(255,250,230,.4)'; ctx.fillRect(x + dx + 4, r * rh + 3, bw - 10, 2.5); } } }
    speckle(ctx, w, h, 160, 2, .08, true, 11);
  },
  rock(ctx, w, h) {
    const R = rng(111); ctx.fillStyle = '#7b7770'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const l = 40 + R() * 30; ctx.fillStyle = `hsla(30,6%,${l}%,.35)`;
      ctx.beginPath(); ctx.moveTo(R() * w, R() * h);
      for (let k = 0; k < 4; k++) ctx.lineTo(R() * w, R() * h); ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = 'rgba(20,15,10,.3)'; ctx.lineWidth = 1 + R() * 2;
      ctx.beginPath(); ctx.moveTo(R() * w, R() * h); ctx.lineTo(R() * w, R() * h); ctx.stroke();
    }
    speckle(ctx, w, h, 1500, 2, .2, true, 12);
  },
  sand(ctx, w, h) { // pour les fosses, la paille...
    const R = rng(121); ctx.fillStyle = '#b9a173'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 3000, 2, .35, true, 13); speckle(ctx, w, h, 1500, 2, .3, false, 14);
  },
  field(ctx, w, h) { // champ de blé
    const R = rng(131); ctx.fillStyle = '#6b5232'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = '#8a6a3b'; ctx.fillRect(x, 0, 5, h);
      for (let y = 0; y < h; y += 6) {
        ctx.fillStyle = hsl(44 + R() * 6, 70, 52 + R() * 14); ctx.fillRect(x + 5 + R() * 4, y, 4, 5);
        ctx.fillStyle = hsl(44, 60, 40); ctx.fillRect(x + 3, y, 2, 3);
      }
    }
  }
};

const TEX = {};
function T(name) {
  if (!TEX[name]) TEX[name] = toTex(mkCanvas(256, 256, TEXDEF[name]));
  return TEX[name];
}

/* ---------- Matériaux (mis en cache) ---------- */
const MATS = {};
const TEXMAT = {
  stone: { rough: .93, bump: 1.0 }, sandstone: { rough: .92, bump: .5 }, terra: { rough: .9, bump: .3 }, brick: { rough: .9, bump: 1 }, plaster: { rough: .95, bump: .4 },
  wood: { rough: .85, bump: .8 }, woodDark: { rough: .85, bump: .8 }, roofRed: { rough: .75, bump: 1.0 },
  roofSlate: { rough: .6, bump: 1.0 }, thatch: { rough: 1, bump: 1.2 }, grass: { rough: 1, bump: .0 },
  lawn: { rough: 1, bump: 0 }, dirt: { rough: 1, bump: .3 }, cobble: { rough: .95, bump: .5 }, rock: { rough: .95, bump: 1.4 },
  sand: { rough: 1, bump: .3 }, field: { rough: 1, bump: .8 }
};
const FLAT = {
  iron: { color: 0x474b52, metalness: .65, roughness: .5 },
  steel: { color: 0xc4cad2, metalness: .75, roughness: .32 },
  gold: { color: 0xd8aa3a, metalness: .8, roughness: .32 },
  bronze: { color: 0xa5703a, metalness: .7, roughness: .4 },
  cloth: { color: 0xd8cdb0, roughness: 1 },
  red: { color: 0x9a2528, roughness: .9 },
  blue: { color: 0x274f8f, roughness: .9 },
  green: { color: 0x3c6a3a, roughness: .95 },
  white: { color: 0xeee8da, roughness: .95 },
  leather: { color: 0x5b3a22, roughness: .8 },
  glass: { color: 0x2a3a46, metalness: .3, roughness: .2 },
  leaf: { color: 0x4d7a35, roughness: 1 },
  leafLight: { color: 0x6f9a42, roughness: 1 },
  water: { color: 0x3f7f9c, roughness: .08, metalness: .1 },
  skin: { color: 0xd9a37e, roughness: .8 },
  hay: { color: 0xc4a24c, roughness: 1 },
  coal: { color: 0x1c1b1a, roughness: 1 },
  coalGlow: { color: 0xff6a1a, emissive: 0xff5a10, emissiveIntensity: 1.2, roughness: .6 },
  flame: { color: 0xffb030, emissive: 0xffa020, emissiveIntensity: 1.6, roughness: 1 },
  goldOre: { color: 0xe6bd3c, metalness: .7, roughness: .3, emissive: 0x3a2a05, emissiveIntensity: .4 },
  horse: { color: 0x5c3b22, roughness: .85 },
  horseWhite: { color: 0xe8e4dc, roughness: .85 },
  black: { color: 0x15151a, roughness: .8 },
  carpet: { color: 0x7a1d24, roughness: 1 }
};
let _env = null;
function envCube() {
  if (_env) return _env;
  const faces = [];
  const mk = (kind) => mkCanvas(64, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (kind === 'side') { g.addColorStop(0, '#6f9ed8'); g.addColorStop(.45, '#d5e4ee'); g.addColorStop(.5, '#9aa58a'); g.addColorStop(1, '#4d5a38'); }
    else if (kind === 'up') { g.addColorStop(0, '#5f92d6'); g.addColorStop(1, '#8fb6e2'); }
    else { g.addColorStop(0, '#556340'); g.addColorStop(1, '#3d4a2e'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (kind === 'side') { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(8, 6, 22, 9); ctx.fillRect(34, 14, 18, 7); }
  });
  const side = mk('side');
  _env = new THREE.CubeTexture([side, side, mk('up'), mk('down'), side, side]); _env.encoding = THREE.sRGBEncoding; _env.needsUpdate = true;
  return _env;
}
function lin(hex) { return new THREE.Color(hex).convertSRGBToLinear(); }
function mat(name, tint) {
  const key = name + (tint !== undefined ? '#' + tint : '');
  if (MATS[key]) return MATS[key];
  let m;
  if (TEXDEF[name]) {
    const o = TEXMAT[name] || {};
    m = new THREE.MeshStandardMaterial({
      map: T(name), bumpMap: o.bump ? T(name) : null, bumpScale: o.bump || 0, roughness: o.rough ?? .9, metalness: 0
    });
    if (tint !== undefined) m.color.copy(lin(tint)); else if (name === 'stone' || name === 'plaster') m.color.copy(lin(0xdcd6d0));
  } else {
    const o = Object.assign({}, FLAT[name]);
    if (tint !== undefined) o.color = tint;
    m = new THREE.MeshStandardMaterial(o);
    m.color.convertSRGBToLinear(); if (o.emissive !== undefined) m.emissive.convertSRGBToLinear();
    if (o.metalness > .3) { m.envMap = envCube(); m.envMapIntensity = 1.1; }
  }
  MATS[key] = m; return m;
}

/* ---------- Bannières et motifs peints ---------- */
const BAN = {};
function bannerTex(kind) {
  if (BAN[kind]) return BAN[kind];
  const cols = { red: ['#2357a8', '#f3eddc'], blue: ['#2357a8', '#f3eddc'], green: ['#2e5f35', '#d8aa3a'], crimson: ['#a3262b', '#f3eddc'], royal: ['#3f2f9a', '#f0c958'], violet: ['#6b3fc4', '#f0c958'] }[kind] || ['#2357a8', '#f3eddc'];
  const c = mkCanvas(128, 192, (ctx, w, h) => {
    ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 3, h);
    ctx.strokeStyle = cols[1]; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = cols[1];
    ctx.fillRect(56, 34, 16, 96); ctx.fillRect(30, 62, 68, 16);
    ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.moveTo(48, 30); ctx.lineTo(52, 20); ctx.lineTo(58, 27); ctx.lineTo(64, 16); ctx.lineTo(70, 27); ctx.lineTo(76, 20); ctx.lineTo(80, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cols[1];
    ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.moveTo(8, h - 8); ctx.lineTo(64, h - 40); ctx.lineTo(w - 8, h - 8); ctx.closePath(); ctx.fill();
  });
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; BAN[kind] = t; return t;
}
function bannerMat(kind) {
  const key = 'ban_' + kind;
  if (!MATS[key]) MATS[key] = new THREE.MeshStandardMaterial({ map: bannerTex(kind), roughness: 1, side: THREE.DoubleSide });
  return MATS[key];
}
let _target;
function targetMat() {
  if (_target) return _target;
  const c = mkCanvas(128, 128, (ctx, w, h) => {
    const cols = ['#eee8da', '#222', '#2d5f9a', '#b5252a', '#e8c13a'];
    for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.arc(64, 64, 62 - i * 12, 0, 7); ctx.fill(); }
  });
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  _target = new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); return _target;
}
function shieldMat(kind) {
  const key = 'shield_' + kind;
  if (MATS[key]) return MATS[key];
  const c = mkCanvas(128, 160, (ctx, w, h) => {
    const base = kind === 'blue' ? '#244a86' : '#8c1d24';
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8e2cf'; ctx.fillRect(54, 10, 20, h - 30); ctx.fillRect(18, 50, 92, 20);
    ctx.strokeStyle = '#d8aa3a'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
  });
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  MATS[key] = new THREE.MeshStandardMaterial({ map: t, roughness: .6, metalness: .2 }); return MATS[key];
}
