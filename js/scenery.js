'use strict';
/* ============================================================
   DÉCOR : prairie peinte, rivière et cascade, falaises, bosquets
   Repère pratique : r = vers la droite de l'écran, u = vers le haut
   ============================================================ */
const RU = (r, u) => [r * .887 + u * .462, r * .462 - u * .887];
const WATER_Y = -.3, GSZ = 190;
// itinéraire des patrouilles : de la porte jusqu'à la lisière (rien dessus)
const PATROL_WAY = [[0, 20], [4, 24.5], [12, 27.5], [21, 28.5], [30, 27], [37, 22]];
// lieux à garder dégagés, vus depuis la caméra : [r, u, demi-largeur, bas, haut]
const CLEAR = [[31.5, 6, 6.5, 9, 6], [21, -21.5, 4.5, 3.5, 3], [-27, -19.5, 5, 5, 3]];
const clear = (x, z) => { const r = x * .887 + z * .462, u = x * .462 - z * .887; return CLEAR.some(c => Math.abs(r - c[0]) < c[2] && u - c[1] > -c[3] && u - c[1] < c[4]); };
function nearWay(x, z, m) {
  for (let i = 1; i < PATROL_WAY.length; i++) { const [ax, az] = PATROL_WAY[i - 1], [ex, ez] = PATROL_WAY[i], dx = ex - ax, dz = ez - az; const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - ax - dx * k, z - az - dz * k) < m) return true; }
  return false;
}
/* rivière : elle naît au pied de la cascade et descend à gauche de l'écran */
const FALL = RU(-38, 2.5);
const RIVER = (() => {
  const c = new THREE.CatmullRomCurve3([[-37.5, -2.5], [-34, -8.5], [-31.5, -14], [-25.5, -19], [-22.5, -26], [-15, -32], [-12, -42], [-16, -56]].map(p => { const [x, z] = RU(p[0], p[1]); return new THREE.Vector3(x, 0, z); }));
  const pts = c.getSpacedPoints(90), out = []; let s = 0;
  pts.forEach((p, i) => { if (i) s += p.distanceTo(pts[i - 1]); out.push({ x: p.x, z: p.z, s, w: 2.1 + 2.3 * (1 - smooth(1, 7, s)) + Math.sin(s * .5) * .25 }); }); return out;
})();
// distance signée à la rive (négative dans l'eau) et abscisse le long du cours
const _rv = { d: 0, s: 0 };
function riverAt(x, z) {
  if (x > -12) { _rv.d = 30; return _rv; } let b = 1e9, s = 0;
  for (const p of RIVER) { const d = Math.hypot(x - p.x, z - p.z) - p.w; if (d < b) { b = d; s = p.s; } } _rv.d = b; _rv.s = s; return _rv;
}
function hAt(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  let h = smooth(24, 70, d) * (1 + 11 * Math.pow(fbm(x * .035 + 3, z * .035 + 7), 1.7)) + (fbm(x * .22, z * .22) - .5) * .35 * smooth(19, 30, d);
  if (d < 17.4) h -= .25 * (1 - smooth(16.6, 17.4, d));
  const q = riverAt(x, z).d; if (q < 9) h = h * smooth(1.2, 9, q) - .36 * (1 - smooth(-.1, 2, q)) - .8 * (1 - smooth(-2, 0, q));
  return h;
}
const woods = (x, z) => fbm(x * .052 + 11, z * .052 + 5);

/* ---------- textures peintes ---------- */
const softTex = (() => { let t; return () => t || (t = mkCanvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); })); })();
function noiseTex() { // bruit doux répétable (reflets de l'eau, ombres de nuages)
  const n = 128, cv = mkCanvas(n, n, (c) => {
    const im = c.createImageData(n, n), R = rng(9), g = [4, 8, 16, 32].map(k => Array.from({ length: k * k }, () => R()));
    const v = (k, G, x, y) => { const fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, r) => G[(r % k) * k + p % k]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = v(4, g[0], x, y) * .5 + v(8, g[1], x, y) * .28 + v(16, g[2], x, y) * .14 + v(32, g[3], x, y) * .08, o = (y * n + x) * 4; im.data[o] = a * 255; im.data[o + 1] = v(16, g[2], x, y) * 255; im.data[o + 2] = v(32, g[3], x, y) * 255; im.data[o + 3] = 255; }
    c.putImageData(im, 0, 0);
  });
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function detailTex() { // coups de pinceau fins, neutres (gris moyen = aucun effet)
  const t = new THREE.CanvasTexture(mkCanvas(512, 512, (c, w, h) => {
    const R = rng(17); c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); c.lineCap = 'round';
    for (let i = 0; i < 5200; i++) { const x = R() * w, y = R() * h, l = 5 + R() * 11, a = -1.57 + (R() - .5) * 1.1, up = R() < .5; c.strokeStyle = up ? `rgba(176,176,160,${.12 + R() * .3})` : `rgba(74,78,74,${.1 + R() * .24})`; c.lineWidth = 1.5 + R() * 2.4; for (const ox of [0, w, -w]) for (const oy of [0, h]) { if (ox && x > 16 && x < w - 16 || oy && y > 16) continue; c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + Math.cos(a) * l * .3, y + oy + Math.sin(a) * l * .6, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke(); } }
  })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function cutTex(cv, fill) { // image détourée sans liseré sombre
  const w = cv.width, h = cv.height, s = cv.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = s[i + 3] / 255; for (let k = 0; k < 3; k++) d[o + k] = s[i + k] * a + fill[k] * (1 - a); d[o + 3] = s[i + 3]; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function leafTex() { // touffe de feuilles
  const t = cutTex(mkCanvas(256, 256, (c) => {
    const R = rng(29); const L = []; for (let i = 0; i < 150; i++) { const a = R() * 6.283, r = Math.pow(R(), .6) * 96; L.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r, r, a]); } L.sort((p, q) => q[1] - p[1] + (R() - .5) * 90);
    for (const [x, y, r, a] of L) { const k = 150 + R() * 75 + (128 - y) * .28 | 0; c.save(); c.translate(x, y); c.rotate(a + (R() - .5) * 1.4); c.fillStyle = `rgb(${k},${k},${k * .94 | 0})`; c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(0, -12, 18, 0); c.quadraticCurveTo(0, 12, -15, 0); c.fill(); c.restore(); }
  }), [168, 168, 156]); return t;
}
function needleTex() { // jupe de sapin au bord effrangé
  const t = cutTex(mkCanvas(512, 128, (c, w, h) => {
    const R = rng(37); for (let i = 0; i < 620; i++) { const x = R() * w, y = R() * h * .72 - 6, l = 24 + R() * 26, k = 135 + R() * 95 - y * .2 | 0; c.fillStyle = `rgb(${k},${k},${k})`; for (const o of [0, w, -w]) { c.beginPath(); c.moveTo(x + o - 7, y); c.lineTo(x + o + 7, y); c.lineTo(x + o + (R() - .5) * 9, y + l); c.fill(); } }
  }), [160, 160, 160]); t.wrapS = THREE.RepeatWrapping; return t;
}
function bladeTex() {
  const t = cutTex(mkCanvas(128, 128, (c) => {
    const R = rng(43); for (let i = 0; i < 22; i++) { const x = 34 + R() * 60, l = 55 + R() * 62, b = (x - 64) * .7 + (R() - .5) * 26, k = 165 + R() * 85 | 0; c.fillStyle = `rgb(${k},${k},${k * .9 | 0})`; c.beginPath(); c.moveTo(x - 4, 128); c.quadraticCurveTo(x + b * .3 - 4, 128 - l * .6, x + b, 128 - l); c.quadraticCurveTo(x + b * .3 + 5, 128 - l * .5, x + 5, 128); c.fill(); }
  }), [205, 205, 185]); return t;
}

/* ---------- matériaux du décor : ombres de nuages, balancement, détail ---------- */
const SCU = { uT: { value: 0 }, uN: { value: null }, uD: { value: null } };
function scenic(m, o) {
  o = o || {}; if (o.leaf) { m.alphaToCoverage = true; m.extensions = { derivatives: true }; } m.onBeforeCompile = s => {
    Object.assign(s.uniforms, SCU);
    s.vertexShader = 'varying vec3 vWp; varying vec3 vNw; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.);
      #endif
      ${o.sway ? `float sw = ${o.sway.toFixed(3)} * max(0., position.y); transformed.x += sin(uT * 1.3 + ip.x * .35 + position.y) * sw; transformed.z += cos(uT * 1.05 + ip.z * .4) * sw * .7;` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vWp = (modelMatrix * wq).xyz; vNw = normal;`);
    let f = 'varying vec3 vWp; varying vec3 vNw; uniform float uT; uniform sampler2D uN; uniform sampler2D uD;\n' + s.fragmentShader;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>
      ${o.detail ? 'diffuseColor.rgb *= mix(1., texture2D(uD, vWp.xz * .13).r * 1.99, .75);' : ''}
      float cl = texture2D(uN, vWp.xz * .0085 + vec2(uT * .0032, uT * -.0018)).r;
      diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .73, .84), smoothstep(.52, .66, cl));`);
    if (o.leaf) f = f.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;');
    if (o.leaf) f = f.replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp((diffuseColor.a - .36) / max(fwidth(diffuseColor.a), .001) + .5, 0., 1.); if (diffuseColor.a < .04) discard;');
    if (o.rock) f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { float up = smoothstep(.55, .8, vNw.y); vec2 q = vec2(vWp.x * .8 + vWp.z * .6, vWp.y);
        float a1 = texture2D(uN, q * vec2(.05, .34)).g, a2 = texture2D(uN, q * vec2(.42, .1) + .37).b, a3 = texture2D(uD, vWp.xz * .13).r;
        vec3 rk = diffuseColor.rgb * (.74 + a1 * .34 + a2 * .22); rk *= 1. - .16 * smoothstep(.5, .75, a1);
        diffuseColor.rgb = mix(rk, diffuseColor.rgb * mix(1., a3 * 1.99, .75), up); }`);
    s.fragmentShader = f;
  }; m.customProgramCacheKey = () => 'sc' + JSON.stringify(o); return m;
}

/* ---------- peinture du sol ---------- */
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const GC = { light: [146, 156, 66], mid: [104, 134, 52], deep: [64, 100, 42], earth: [182, 146, 88], sand: [204, 176, 118], wet: [128, 108, 70] };
function grassCol(x, z) { let c = mixc(GC.light, GC.mid, smooth(.32, .62, fbm(x * .07, z * .07))); return mixc(c, GC.earth, smooth(.62, .8, fbm(x * .11 + 31, z * .11 + 17)) * .4); }
function paintNoise(S, n, fn) { return mkCanvas(n, n, c => { const im = c.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = fn((i + .5) / n * S - S / 2, (j + .5) / n * S - S / 2), o = (j * n + i) * 4; im.data[o] = k[0]; im.data[o + 1] = k[1]; im.data[o + 2] = k[2]; im.data[o + 3] = 255; } c.putImageData(im, 0, 0); }); }
const paintTex = cv => { const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
function dabs(c, R, w, n, r0, r1, al) { // larges coups de pinceau, bords fondus
  const sp = ['rgb(214,212,104)', 'rgb(56,92,34)'].map(col => mkCanvas(128, 128, q => { q.drawImage(softTex(), 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, 128, 128); }));
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * w, r = (r0 + R() * (r1 - r0)) * 1.35, up = R() < .52; c.save(); c.translate(x, y); c.rotate(-.5 + (R() - .5) * .9); c.scale(1, .34 + R() * .25); c.globalAlpha = Math.min(1, al * 1.7 * (.4 + R())); c.drawImage(sp[up ? 0 : 1], -r, -r, r * 2, r * 2); c.restore(); }
}
function flagstones(c, k, S, seed, inside) { // dallage irrégulier ; k = pixels par unité
  const R = rng(seed), q = .62; for (let j = 0, z = -S / 2; z < S / 2; j++, z += q) for (let x = -S / 2 + (j % 2) * .4; x < S / 2;) {
    const w = .55 + R() * .5, e = inside(x + w / 2, z + q / 2); const a = R(), b = R(), d = R(); if (e > 0 && (e > .35 || a < .72)) {
      const t = 196 + b * 34, px = (x + S / 2) * k + 1.5, pz = (z + S / 2) * k + 1.5, pw = w * k - 3, ph = q * k - 3, rr = 5; const path = (dx, dy, g) => { c.beginPath(); c.moveTo(px + rr + dx, pz + dy); c.lineTo(px + pw - rr * d + dx, pz + dy + g); c.quadraticCurveTo(px + pw + dx, pz + dy, px + pw + dx, pz + rr + dy); c.lineTo(px + pw + dx, pz + ph - rr + dy); c.quadraticCurveTo(px + pw + dx, pz + ph + dy, px + pw - rr + dx, pz + ph + dy); c.lineTo(px + rr + dx, pz + ph + dy - g); c.quadraticCurveTo(px + dx, pz + ph + dy, px + dx, pz + ph - rr + dy); c.lineTo(px + dx, pz + rr + dy); c.quadraticCurveTo(px + dx, pz + dy, px + rr + dx, pz + dy); c.fill(); };
      c.fillStyle = 'rgba(92,72,44,.6)'; path(2, 2.5, 0); c.fillStyle = `rgb(${t | 0},${t * .94 | 0},${t * .8 | 0})`; path(0, 0, 1.5); c.fillStyle = 'rgba(255,250,228,.35)'; c.fillRect(px + 4, pz + 2, pw - 9, 2);
    } x += w;
  }
}
W.buildYard = function () {
  const S = 35, n = 1536, k = n / S; // avenue de la porte et place autour de l'hôtel de ville
  const zone = (x, z) => { const pl = 4.3 - (Math.pow(Math.pow(Math.abs(x), 4) + Math.pow(Math.abs(z), 4), .25)), av = z > 0 ? 1.45 - Math.abs(x) : -1; return Math.max(pl, av); };
  const cv = mkCanvas(n, n, c => {
    c.imageSmoothingQuality = 'high'; c.drawImage(paintNoise(S, 200, (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)), e = zone(x, z) + (fbm(x * .8, z * .8) - .5) * 1.6; let g = grassCol(x, z); g = mixc(g, GC.earth, smooth(14.2, 16.2, d + (fbm(x * .5 + 9, z * .5) - .5) * 2.4) * .85); return mixc(g, GC.earth, smooth(-1.1, .2, e)); }), 0, 0, n, n);
    dabs(c, rng(3), n, 1500, 8, 34, .085); flagstones(c, k, S, 6, zone);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(S, S), scenic(new THREE.MeshStandardMaterial({ map: paintTex(cv), roughness: 1 }), { detail: 1 })); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.receiveShadow = true; W.scene.add(m);
};

/* ---------- géométries ---------- */
function stripUV(g) { const n = g.index ? g.toNonIndexed() : g; return n; }
function mergeUV(list) { // positions, normales, couleurs et uv
  const L = list.map(stripUV), n = L.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3).fill(1), U = new Float32Array(n * 2); let o = 0;
  for (const g of L) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.color) C.set(g.attributes.color.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(P, 3)); b.setAttribute('normal', new THREE.BufferAttribute(N, 3)); b.setAttribute('color', new THREE.BufferAttribute(C, 3)); b.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return b;
}
// houppier : cartes de feuilles posées sur des boules, normales « gonflées » pour un éclairage doux
function crown(seed, clumps, per, bot, top) {
  const R = rng(seed), L = [], a = lin(bot), b = lin(top), t = new THREE.Color(); let y0 = 1e9, y1 = -1e9, cy_ = 0; for (const [, y, , r] of clumps) { y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); cy_ += y / clumps.length; }
  const e = new THREE.Euler(), N = new THREE.Vector3();
  for (const [x, y, z, r] of clumps) for (let i = 0; i < per; i++) {
    const v = 1 - 2 * (i + .5) / per, p = i * 2.39996 + seed, q = Math.sqrt(1 - v * v), dx = Math.cos(p) * q, dz = Math.sin(p) * q, g = new THREE.PlaneGeometry(r * 1.5, r * 1.5);
    e.set(-Math.asin(clamp(v, -1, 1)) * .8 + (R() - .5) * .8, Math.atan2(dx, dz) + (R() - .5) * .8, (R() - .5) * 3, 'YXZ'); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e)); const px = x + dx * r * .72, py = y + v * r * .66, pz = z + dz * r * .72; g.translate(px, py, pz);
    const P = g.attributes.position, Q = g.attributes.normal, C = new Float32Array(12), kd = .82 + R() * .3; for (let j = 0; j < 4; j++) { N.set(P.getX(j) - x * .5, (P.getY(j) - cy_) * 1.1 + .35, P.getZ(j) - z * .5).normalize(); Q.setXYZ(j, N.x, N.y, N.z); const h = clamp((P.getY(j) - y0) / (y1 - y0), 0, 1); t.copy(a).lerp(b, h * h * (3 - 2 * h)).multiplyScalar(kd); C[j * 3] = t.r; C[j * 3 + 1] = t.g; C[j * 3 + 2] = t.b; }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); L.push(g);
  } return L;
}
// falaise : strates anguleuses, calotte d'herbe qui déborde du bord
function crag(seed, rad, h, taper) {
  const R = rng(seed), n = 13, K = 7, ring = [], P = [], C = [], N = [], j = Array.from({ length: n }, (_, i) => .84 + (i % 3 === 0 ? .2 : 0) + R() * .2); let y = -1.5;
  for (let k = 0; k <= K; k++) { const f = k / K, st = k % 2 ? .95 : 1.04; ring.push(j.map((q, i) => { const a = (i + R() * .25) / n * 6.283, r = rad * q * (1 - f * taper) * st * (.95 + R() * .1); return [Math.cos(a) * r, y + (k && k < K ? (R() - .5) * h * .08 : 0), Math.sin(a) * r]; })); if (k < K) y += (h + 1.5) / K * (k % 2 ? 1.35 : .7); }
  const top = y, t = new THREE.Color(), lo = lin(0x6e5c4a), hi = lin(0xc4ac86), g0 = lin(0x5c8030), g1 = lin(0x8fa845), T = [];
  const tri = (a, b, c, ca, cb, cc) => T.push([a, b, c, ca, cb, cc]);
  const shade = (k, i) => t.clone().copy(lo).lerp(hi, clamp(k / K * .85 + ((i * 7 + k * 3) % 5) * .05, 0, 1));
  for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { const e = (i + 1) % n, a = ring[k][i], b = ring[k][e], c = ring[k + 1][i], d = ring[k + 1][e], kd = .9 + R() * .2, x = shade(k, i).multiplyScalar(kd), z = shade(k + 1, i).multiplyScalar(kd); tri(a, c, b, x, z, x); tri(b, c, d, x, z, z); }
  // herbe : frange tombante, bourrelet, sommet bombé
  const L = ring[K], rim = (m, dy, jag) => L.map((p, i) => [p[0] * m, top + dy - (jag ? jag[i] : 0), p[2] * m]), jag = L.map(() => R() * h * .09), r0 = rim(1.07, -h * .045, jag), r1 = rim(1.05, .05), r2 = rim(.8, h * .035 + .06), r3 = [0, top + h * .055 + .06, 0], ga = g0.clone().multiplyScalar(.7);
  for (let i = 0; i < n; i++) { const e = (i + 1) % n; tri(r0[i], r1[i], r0[e], ga, g0, ga); tri(r0[e], r1[i], r1[e], ga, g0, g0); tri(r1[i], r2[i], r1[e], g0, g1, g0); tri(r1[e], r2[i], r2[e], g0, g1, g1); tri(r2[i], r3, r2[e], g1, g1, g1); }
  const key = p => (p[0] * 50 | 0) + '_' + (p[1] * 50 | 0) + '_' + (p[2] * 50 | 0), M = {}, u = new THREE.Vector3(), v = new THREE.Vector3(), F = [];
  T.forEach(q => { u.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]); v.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]); const f = u.clone().cross(v); F.push(f); for (let i = 0; i < 3; i++) { const k = key(q[i]); (M[k] = M[k] || new THREE.Vector3()).add(f); } });
  T.forEach((q, m) => { const grass = m >= K * n * 2, f = F[m].clone().normalize(); for (let i = 0; i < 3; i++) { P.push(...q[i]); C.push(q[3 + i].r, q[3 + i].g, q[3 + i].b); u.copy(M[key(q[i])]).normalize().lerp(f, grass ? 0 : .6).normalize(); if (grass) { u.y += 1.1; u.normalize(); } N.push(u.x, u.y, u.z); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.userData.top = top; return g;
}
function plant(geo, m, items, cast) { if (!items.length) return null; const im = instGroup(geo, m, items, cast); im.frustumCulled = false; return im; }

W.buildTerrain = function () {
  SCU.uN.value = noiseTex(); SCU.uD.value = detailTex(); const N = 190;
  const g = new THREE.PlaneGeometry(GSZ, GSZ, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, hAt(x, z)); uv.setXY(i, x / GSZ + .5, .5 - z / GSZ); } g.computeVertexNormals();
  W.groundMat = scenic(new THREE.MeshStandardMaterial({ roughness: 1 }), { detail: 1 }); const t = new THREE.Mesh(g, W.groundMat); t.receiveShadow = true; W.scene.add(t); W.terrain = t;
};

W.buildTrees = function () {
  const R = rng(77), shade = []; // ombres peintes : [x, z, rayon, hauteur, force]
  const H = W.HOME, vc = new THREE.PerspectiveCamera(40, 2.5, 1, 800); vc.position.set(H.tx + H.dist * Math.cos(H.pitch) * Math.sin(H.yaw), H.dist * Math.sin(H.pitch), H.tz + H.dist * Math.cos(H.pitch) * Math.cos(H.yaw)); vc.lookAt(H.tx, 0, H.tz); vc.updateMatrixWorld(); vc.updateProjectionMatrix();
  const _pv = new THREE.Vector3(), seen = (x, y, z, m) => { _pv.set(x, y, z).project(vc); m = m || 1.14; return _pv.z < 1 && Math.abs(_pv.x) < m && Math.abs(_pv.y) < m; };
  const dB = (x, z) => Math.max(Math.abs(x), Math.abs(z));

  /* falaises et crêtes */
  const CG = [crag(5, 3.2, 7, .3), crag(8, 3.6, 5.2, .24), crag(13, 2.6, 9.5, .42)], CR = [[], [], []], perch = [];
  const rockAt = (r, u, v, s, sy) => { const [x, z] = RU(r, u); if (dB(x, z) < 22 || nearWay(x, z, 5) ) return; const y = hAt(x, z) - .3; CR[v].push({ x, y, z, s, sy: sy || 1, r: R() * 6.28, c: [0xffffff, 0xf4ece0, 0xeae6e2][R() * 3 | 0] }); shade.push([x, z, 3.3 * s, 6 * s, .55]); perch.push([x, y + CG[v].userData.top * s * (sy || 1), z, s]); };
  [[-41.5, 4.5, 0, 1.05], [-34.8, 4.8, 1, 1.05], [-38, 7.2, 0, 1.12], [-44.5, 8.5, 2, 1.1], [-32, 9.5, 0, .9], [-39, 13, 2, 1.15], [-46, 1.5, 1, .8], [-31, 3.4, 1, .55], [-49, 14, 0, 1.3], [-35, 17, 1, 1.1]].forEach(q => rockAt(...q));
  for (let i = 0; i < 15; i++) rockAt(-60 + i * 8.6 + (R() - .5) * 4, 47 + Math.sin(i * 1.3) * 4 + R() * 3, [0, 2, 0, 1][i % 4], 1.2 + R() * .7);
  for (let i = 0; i < 9; i++) rockAt(47 + Math.sin(i * 1.7) * 3.5 + i * .9, 6 + i * 4.6 + R() * 2, [0, 1, 2][i % 3], .9 + R() * .55);
  [[31, 24, 1, .6], [33.5, 26, 0, .75], [36.5, 24.5, 1, .55], [27, -23, 1, .5], [29.5, -24.5, 0, .55]].forEach(q => rockAt(...q));
  const cm = scenic(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { rock: 1 }); CG.forEach((g, i) => plant(g, cm, CR[i], false));
  const nearCrag = (x, z, m) => CR.some(l => l.some(c => Math.hypot(x - c.x, z - c.z) < 3.3 * c.s + m));

  /* arbres */
  const lt = leafTex(), nt = needleTex(), bark = (r0, r1, h) => tint(new THREE.CylinderGeometry(r0, r1, h, 6).translate(0, h / 2, 0), 0x4a3524, 0x86684a, 0, h);
  const core = (x, y, z, r) => tint(blob(r * .74, x, y, z, 3), 0x24391c, 0x466428, y - r, y + r);
  const shapes = [
    [[0, 2.7, 0, 1.25], [.95, 2.2, .3, .9], [-.85, 2.25, -.35, .92], [.1, 3.5, -.1, .85], [-.25, 2.1, .85, .8]],
    [[0, 2.5, 0, 1.15], [.8, 2.75, -.4, .85], [-.8, 2.0, .3, .85], [-.25, 3.3, .1, .8]],
    [[0, 3.1, 0, 1.05], [.55, 2.3, .45, .85], [-.6, 2.4, -.3, .85], [0, 4.0, 0, .7]]];
  const OAK = shapes.map((s, i) => [crown(11 + i * 7, s, 15, 0x2f5726, 0x9dbb4a), s]), leafM = scenic(new THREE.MeshStandardMaterial({ map: lt, vertexColors: true, roughness: 1, alphaTest: .42, side: THREE.DoubleSide }), { leaf: 1, sway: .012 }), woodM = scenic(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { sway: .012 });
  const skirt = [0, 1, 2, 3, 4].map(i => { const r = 1.25 - i * .22, g = new THREE.ConeGeometry(r, 1.35, 11, 1, true); g.translate(0, 1.35 + i * .62, 0); return tint(g, 0x2c5a3a, 0x86b062, .6 + i * .5, 2.6 + i * .62); }), PINE = mergeUV(skirt), pineM = scenic(new THREE.MeshStandardMaterial({ map: nt, vertexColors: true, roughness: 1, alphaTest: .4, side: THREE.DoubleSide }), { leaf: 1, sway: .009 });
  const pineIn = mergeGeos([bark(.1, .19, 1.2), tint(new THREE.ConeGeometry(.78, 3.6, 8).translate(0, 2.65, 0), 0x1d3d28, 0x44703f, 1, 4.4)]);
  const BUSH = crown(61, [[0, .42, 0, .58], [.5, .3, .15, .42], [-.45, .3, -.1, .42]], 9, 0x3a6428, 0x9ab84a), bushIn = mergeGeos([core(0, .4, 0, .55), core(.45, .28, .12, .4), core(-.42, .28, -.1, .4)]);
  const T1 = [[], [], []], PI = [], BU = [], TU = [], FL = [], RO = [];
  const greens = [0xffffff, 0xf3f6dc, 0xe2ecc8, 0xfff3cf, 0xd3e2bb], gold = [0xffd98c, 0xffc873, 0xf6b36a];
  const all = [], ok = (x, z, m) => { for (const t of all) if (Math.abs(t[0] - x) < m && Math.abs(t[1] - z) < m && Math.hypot(t[0] - x, t[1] - z) < m) return false; return true; };
  const tree = (x, z, s, pine, y) => { const it = { x, y: y === undefined ? hAt(x, z) - .08 : y, z, s, r: R() * 6.28, sy: .92 + R() * .2, c: greens[R() * greens.length | 0] }; if (pine) { it.s *= 1.12; PI.push(it); } else { if (R() < .07) it.c = gold[R() * 3 | 0]; T1[R() * 3 | 0].push(it); } if (y === undefined) { all.push([x, z]); shade.push([x, z, (pine ? 1.25 : 1.6) * s, (pine ? 4.4 : 3.6) * s, .78]); } };
  for (let i = 0; i < 16000 && all.length < 620; i++) {
    const x = (R() - .5) * 176, z = (R() - .5) * 176, d = dB(x, z); if (d < 22.5) continue; const h = hAt(x, z); if (!(seen(x, h, z) || seen(x, h + 4, z)) || riverAt(x, z).d < 1.6 || nearWay(x, z, 2.6) || clear(x, z)) continue;
    const w = woods(x, z), dens = smooth(.5, .57, w) + smooth(44, 72, d) * .4 + .012; if (R() > dens) continue; const s = .9 + R() * .65; if (!ok(x, z, 1.35 + s * .55) || nearCrag(x, z, .4)) continue;
    tree(x, z, s, fbm(x * .04 + 50, z * .04) + (R() - .5) * .22 > .5);
  }
  for (const [r, u, n, pi] of [[-20.5, -9, 4, 0], [-25, 13.5, 4, 1], [27, 17, 4, 0], [30, -7, 5, 0], [26.5, -13, 3, 1], [-13, -23, 4, 0], [34, -14, 4, 0], [-19, 19, 4, 1], [-31.5, -25, 4, 1]]) for (let k = 0, t = 0; k < n && t < 40; t++) { const [cx, cz] = RU(r, u), x = cx + (R() - .5) * 5, z = cz + (R() - .5) * 5, s = .75 + R() * .55; if (dB(x, z) < 21 || riverAt(x, z).d < 1 || nearWay(x, z, 2.4) || clear(x, z) || nearCrag(x, z, .3) || !ok(x, z, 1.3 + s * .5)) continue; tree(x, z, s, pi && R() < .7); k++; }
  for (const [x, y, z, s] of perch) if (R() < .75) { const n = 1 + (R() * 2.4 | 0); for (let k = 0; k < n; k++) tree(x + (R() - .5) * 2.4 * s, z + (R() - .5) * 2.4 * s, .6 + R() * .4, R() < .8, y - .15); }
  T1.forEach((l, v) => { const [c, s] = OAK[v]; plant(mergeUV(c), leafM, l, false); plant(mergeGeos([bark(.13, .27, 2.2), ...s.map(q => core(...q))]), woodM, l, false); });
  plant(PINE, pineM, PI, false); plant(pineIn, woodM, PI, false);

  /* sous-bois, herbes hautes, fleurs */
  for (let i = 0; i < 5200; i++) {
    const x = (R() - .5) * 116, z = (R() - .5) * 116, d = dB(x, z); if (d < 19.2 || !seen(x, 0, z, 1.05)) continue; const q = riverAt(x, z).d; if (q < .5 || nearCrag(x, z, .2)) continue; const w = woods(x, z), k = R();
    if (k < .035 + smooth(.44, .52, w) * .07) { if (nearWay(x, z, 1.8)) continue; const s = .75 + R() * .7; BU.push({ x, y: hAt(x, z) - .06, z, s, r: R() * 6.28, c: greens[R() * 5 | 0] }); shade.push([x, z, .85 * s, .7 * s, .5]); }
    else if (k < .75 && fbm(x * .2, z * .2) > .53) TU.push({ x, y: hAt(x, z) - .03, z, s: .4 + R() * .42, r: R() * 6.28, c: [0xc9cc62, 0xb0c04e, 0x9ab444][R() * 3 | 0] });
  }
  for (let i = 0; i < 230; i++) { const p = RIVER[4 + R() * 80 | 0], a = R() * 6.28, x = p.x + Math.cos(a) * (p.w + .3 + R() * .5), z = p.z + Math.sin(a) * (p.w + .3 + R() * .5), q = riverAt(x, z).d; if (q < .05 || q > 1.1) continue; TU.push({ x, y: hAt(x, z) - .05, z, s: .9 + R() * .6, sy: 1.5, r: a, c: [0xa6bc56, 0x86a848][R() * 2 | 0] }); }
  const FC = [0xfffbe8, 0xffe27a, 0xf2a9b8, 0xc9b8f0, 0xffffff, 0xf08a6a];
  for (let p = 0; p < 64; p++) { let x, z, t = 0; do { x = (R() - .5) * 104; z = (R() - .5) * 104; } while ((dB(x, z) < 20 || riverAt(x, z).d < 1.2 || woods(x, z) > .5) && t++ < 40); const c = FC[R() * FC.length | 0], n = 9 + R() * 14 | 0; for (let k = 0; k < n; k++) { const a = R() * 6.28, r = Math.sqrt(R()) * 1.7, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (dB(X, Z) > 19) FL.push({ x: X, y: hAt(X, Z) - .02, z: Z, s: .75 + R() * .5, r: a, c }); } }
  const tg = mergeUV([0, 1.05, 2.1].map(a => { const g = new THREE.PlaneGeometry(1, .8).translate(0, .4, 0).rotateY(a), n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return tint(g, 0xb4bc92, 0xffffff, 0, .7); }));
  plant(tg, scenic(new THREE.MeshStandardMaterial({ map: bladeTex(), vertexColors: true, roughness: 1, alphaTest: .4, side: THREE.DoubleSide }), { leaf: 1, sway: .06 }), TU, false);
  { const [x0, z0] = RU(31.5, 6); for (const [a, s] of [[.4, .8], [.75, .6], [2.3, .9], [3.6, .7], [4.6, .95], [5.0, .6]]) { const x = x0 + Math.cos(a) * 4.5, z = z0 + Math.sin(a) * 4.5; BU.push({ x, y: hAt(x, z) - .06, z, s, r: a, c: greens[1] }); shade.push([x, z, .85 * s, .7 * s, .5]); } }
  plant(mergeUV(BUSH), leafM, BU, false); plant(bushIn, woodM, BU, false);
  plant(mergeGeos([tint(new THREE.CylinderGeometry(.012, .012, .22, 3, 1, true).translate(0, .11, 0), 0x5d7a33, 0x8aa344, 0, .2), new THREE.IcosahedronGeometry(.1, 0).scale(1, .6, 1).translate(0, .25, 0)]), scenic(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })), FL, false);

  /* rochers moussus, galets de la rive */
  const rk = mergeGeos([tint(blob(.7, 0, .2, 0, 21, .72), 0x5f5344, 0x9d8e74, -.2, .8), tint(blob(.4, .62, .08, .25, 5, .7), 0x5a4e40, 0x93846a, -.2, .5)]); for (let i = 0; i < 520 && RO.length < 95; i++) {
    let x, z; if (i % 2) { x = (R() - .5) * 120; z = (R() - .5) * 120; } else { const p = RIVER[2 + R() * 84 | 0], a = R() * 6.28, r = p.w + (R() - .55) * 1.6; x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r; }
    if (dB(x, z) < 20.5 || nearWay(x, z, 2) || clear(x, z) && riverAt(x, z).d > 1.5 || !seen(x, 0, z)) continue; const q = riverAt(x, z).d; if (q < -1.1 || nearCrag(x, z, .2)) continue; const s = q < 1.5 ? .35 + R() * .5 : R() < .75 ? .4 + R() * .5 : 1 + R() * .9; RO.push({ x, y: Math.max(hAt(x, z), -.75) - .05, z, s, sy: .75 + R() * .5, r: R() * 6.28, c: [0xffffff, 0xe9e8e6, 0xf6eddf][R() * 3 | 0] }); if (q > .4) shade.push([x, z, .85 * s, .6 * s, .6]);
  }
  plant(rk, woodM, RO, true);
  W.buildWater(R, cm); W.buildLandmarks(shade);

  /* sol : couleurs, sous-bois sombre, rives sableuses, ombres peintes */
  const n = 2048, k = n / GSZ, cv = mkCanvas(n, n, c => {
    c.imageSmoothingQuality = 'high'; c.drawImage(paintNoise(GSZ, 380, (x, z) => { let g = grassCol(x, z); const w = woods(x, z), d = dB(x, z); g = mixc(g, GC.deep, clamp(smooth(.47, .58, w) + smooth(50, 80, d) * .5, 0, 1) * .8); if (nearWay(x, z, 2.2)) g = mixc(g, GC.light, .35); const q = riverAt(x, z).d; if (q < 4) { g = mixc(g, GC.sand, 1 - smooth(.7, 2.3, q + (fbm(x * .6, z * .6) - .5) * 1.8)); g = mixc(g, GC.wet, 1 - smooth(-.3, .55, q)); } return mixc(g, GC.earth, (1 - smooth(17.6, 20.2, d + (fbm(x * .45, z * .45) - .5) * 2.6)) * .8); }), 0, 0, n, n);
    dabs(c, rng(5), n, 5200, 4, 20, .1);
    const s = document.createElement('canvas'); s.width = s.height = 128; const q = s.getContext('2d'); q.drawImage(softTex(), 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#22361a'; q.fillRect(0, 0, 128, 128);
    for (const [x, z, r, h, a] of shade) { c.save(); c.translate((x + GSZ / 2 + h * .3) * k, (z + GSZ / 2 - h * .24) * k); c.rotate(-.674); const L = (r + h * .36) * k * 1.25, l = r * k * 1.25; c.globalAlpha = a; c.drawImage(s, -L, -l, L * 2, l * 2); c.restore(); }
  });
  W.groundMat.map = paintTex(cv); W.groundMat.needsUpdate = true;
};

/* ---------- eau : rivière, bassin et cascade ---------- */
W.buildWater = function (R, cm) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of RIVER) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const st = .55, nx = Math.ceil((x1 - x0 + 12) / st), nz = Math.ceil((z1 - z0 + 12) / st), P = [], D = [], I = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 - 6 + i * st, z = z0 - 6 + j * st, q = riverAt(x, z); if (q.d < 1.2) { id[j * (nx + 1) + i] = D.length / 2; P.push(x, WATER_Y, z); D.push(q.d, q.s); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id[j * (nx + 1) + i], b = id[j * (nx + 1) + i + 1], c = id[(j + 1) * (nx + 1) + i], d = id[(j + 1) * (nx + 1) + i + 1]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ds', new THREE.Float32BufferAttribute(D, 2)); g.setIndex(I);
  const vs = 'attribute vec2 ds; varying vec2 vD; varying vec3 vW; void main(){ vD = ds; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const [ux, uz] = RU(-38, .9), m = new THREE.ShaderMaterial({ uniforms: Object.assign({ uF: { value: new THREE.Vector2(ux, uz) } }, SCU), transparent: true, depthWrite: false, vertexShader: vs, fragmentShader: `uniform float uT; uniform vec2 uF; uniform sampler2D uN; varying vec2 vD; varying vec3 vW; void main(){
    float fl = uT * .055; vec4 a = texture2D(uN, vec2(vD.x * .11, vD.y * .035 - fl)); vec4 b = texture2D(uN, vW.xz * .07 + vec2(uT * .011, -uT * .008));
    float n = a.g * .6 + b.g * .4, d = vD.x + (n - .5) * .55;
    vec3 c = mix(vec3(.30,.58,.52), vec3(.055,.27,.36), smoothstep(.1, -2.2, d)); c = mix(c, vec3(.10,.38,.45), (b.r - .4) * .9);
    float ln = 1. - smoothstep(.0, .035, abs(a.g * .55 + b.g * .45 - .5)); c += ln * smoothstep(-.1, -.9, d) * vec3(.07,.12,.12);
    float gl = smoothstep(.62, .74, a.b * .5 + b.b * .5); c += gl * .13;
    float ed = 1. - smoothstep(.0, .11, abs(d + .30 + sin(uT * .8 + vD.y * .6) * .06)); float fo = max(smoothstep(-.22, -.04, d) * .75, ed * .5);
    float rr = length(vW.xz - uF.xy), rg = sin(rr * 5.2 - uT * 4.2 + n * 5.); fo = max(fo, smoothstep(2.4, .5, rr + (n - .5) * 2.6)); fo = max(fo, smoothstep(.55, .95, rg) * smoothstep(4.6, 1.6, rr) * .42);
    c = mix(c, vec3(.84,.93,.91), fo * .85);
    gl_FragColor = vec4(c, smoothstep(.16, -.1, d) * .95);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }` }); const w = new THREE.Mesh(g, m); W.scene.add(w); W.water = w;
  // cascade : nappe qui bascule de la falaise jusqu'au bassin
  const f = new THREE.PlaneGeometry(3.3, 1, 8, 14), q = f.attributes.position, uv = f.attributes.uv; const top = 6.7;
  for (let i = 0; i < q.count; i++) { const t = 1 - uv.getY(i), a = q.getX(i), y = t < .18 ? top - t * t * 6 : top - .2 - (t - .18) / .82 * (top - .2 - WATER_Y), out = t < .18 ? t / .18 * 2.2 : 2.2 + Math.sqrt((t - .18) / .82) * 1.5; q.setXYZ(i, a * (.8 + t * .35), y, out + Math.cos(a * 1.1) * .25); }
  const fm = new THREE.ShaderMaterial({ uniforms: SCU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float uT; uniform sampler2D uN; varying vec2 vU; void main(){
    float y = 1. - vU.y; float a = texture2D(uN, vec2(vU.x * 1.1, y * .22 - uT * .22)).g, b = texture2D(uN, vec2(vU.x * 1.7 + .3, y * .3 - uT * .34)).b; float s = a * .6 + b * .4;
    vec3 c = mix(vec3(.16,.44,.52), vec3(.88,.95,.94), smoothstep(.34, .62, s + y * .16)); float e = smoothstep(0., .13, vU.x + (a - .5) * .14) * smoothstep(1., .87, vU.x + (b - .5) * .14);
    gl_FragColor = vec4(c, e * .96 * smoothstep(1., .93, y));
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }` });
  const fall = new THREE.Mesh(f, fm); const [fx, fz] = RU(-38, 4.6); fall.position.set(fx, 0, fz); fall.rotation.y = -.48; W.scene.add(fall);
  // embruns
  const mt = new THREE.CanvasTexture(softTex()); W.mist = []; for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, color: 0xf2f8f6, transparent: true, opacity: 0, depthWrite: false })); const [x, z] = RU(-38 + (i - 3) * .5, .7); s.userData = { x, z, p: i / 7 }; W.scene.add(s); W.mist.push(s); }
};

/* ---------- petits lieux : ruines, ponton et barque, bois coupé ---------- */
W.buildLandmarks = function (shade) {
  const L = [], R = rng(91), B = (w, h, d, x, y, z, ry, a, b, rz) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.rotateY(ry || 0); g.translate(x, y, z); L.push(tint(g, a, b, y - h / 2 - .3, y + h / 2)); }, C = (r0, r1, h, x, y, z, a, b, n) => { const g = new THREE.CylinderGeometry(r0, r1, h, n || 10); g.translate(x, y + h / 2, z); L.push(tint(g, a, b, y - .2, y + h)); };
  const S0 = 0x7d6f58, S1 = 0xb9aa88, W0 = 0x5b4027, W1 = 0xa77d4e;
  // vieux temple en ruine, à droite
  const [rx, rz] = RU(31.5, 6), ry = hAt(rx, rz); C(4.1, 4.3, .5, rx, ry - .2, rz, S0, S1, 14); C(3.5, 3.7, .3, rx, ry + .3, rz, S0, S1, 14); shade.push([rx, rz, 4.4, 1.5, .5]);
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = i * .82 + (j & 1) * .3, z = j * .8; if (Math.hypot(x, z) > 3.15 || R() < .1) continue; const v = [0xa99a78, 0xb7a884, 0x9c906f, 0x8f9560][R() * 4 | 0], g = new THREE.BoxGeometry(.74, .1, .72).translate(rx + x, ry + .58 + R() * .03, rz + z); L.push(tint(g, 0x5f5442, v, ry + .5, ry + .62)); }
  const hs = [3.2, 3.2, 1.4, 3.2, .8, 2.3, 3.2, 3.2]; hs.forEach((h, i) => { const a = i / 8 * 6.283 + .3, x = rx + Math.cos(a) * 2.9, z = rz + Math.sin(a) * 2.9; B(.75, .2, .75, x, ry + .7, z, a, S0, S1); C(.25, .29, h, x, ry + .8, z, S0, S1, 10); if (h > 3) B(.7, .2, .7, x, ry + .9 + h, z, a, S0, S1); });
  for (const i of [0, 6]) { const a = (i + .5) / 8 * 6.283 + .3; B(2.7, .42, .55, rx + Math.cos(a) * 2.7, ry + 4.2, rz + Math.sin(a) * 2.7, -a + Math.PI / 2, S0, S1); }
  for (let i = 0; i < 7; i++) { const a = R() * 6.28, r = 3.8 + R() * 2.4; B(.5 + R() * .5, .4, .45, rx + Math.cos(a) * r, hAt(rx + Math.cos(a) * r, rz + Math.sin(a) * r) + .12, rz + Math.sin(a) * r, R() * 3, S0, S1, (R() - .5) * .6); }
  { const g = new THREE.CylinderGeometry(.27, .27, 2.1, 10); g.rotateZ(1.5); g.rotateY(.7); g.translate(rx - 2.2, ry + .5, rz + 4.6); L.push(tint(g, S0, S1, ry, ry + .8)); }
  // ponton et barque sur la rivière
  const p = RIVER[33], p2 = RIVER[35], a = Math.atan2(p2.x - p.x, p2.z - p.z), nx = Math.cos(a), nz = -Math.sin(a), s = nx > 0 ? 1 : -1;
  for (let i = 0; i < 9; i++) { const d = p.w + 1.2 - i * .33; B(.29, .09, 1.15, p.x + nx * s * d, .12, p.z + nz * s * d, a, W0, W1); } for (const i of [0, 1, 2]) for (const t of [-1, 1]) { const d = p.w + .9 - i * 1.1; C(.07, .08, 1.35, p.x + nx * s * d + Math.sin(a) * .55 * t, -.9, p.z + nz * s * d + Math.cos(a) * .55 * t, W0, W1, 6); }
  const bg = [], hull = new THREE.SphereGeometry(1, 12, 5, 0, 6.283, 1.57, 1.57).scale(.62, .5, 1.45); bg.push(tint(hull, 0x6a4527, 0xb98a55, -.5, 0)); for (const z of [-.5, .35]) bg.push(tint(new THREE.BoxGeometry(1.05, .06, .24).translate(0, -.08, z), W0, 0xc79b63, -.1, 0)); { const rim = new THREE.TorusGeometry(1, .05, 5, 20).rotateX(Math.PI / 2).scale(.62, 1, 1.45); bg.push(tint(rim, W0, 0xd2a86e, -.05, .05)); const oar = new THREE.CylinderGeometry(.03, .03, 1.9, 5).rotateX(1.45).translate(.2, .06, .1); bg.push(tint(oar, W0, W1, 0, .2)); }
  const bm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }); W.boat = new THREE.Mesh(mergeGeos(bg), bm); W.boat.position.set(p.x - nx * s * .2 + Math.sin(a) * 1.7, WATER_Y + .3, p.z - nz * s * .2 + Math.cos(a) * 1.7); W.boat.userData.a = a + .15; W.scene.add(W.boat);
  // coupe de bois en bas à droite
  const [lx, lz] = RU(21, -21.5), ly = hAt(lx, lz); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const put = g => g.rotateY(-.95).translate(lx + (i * .56 + r * .28 - .8) * Math.cos(.95), ly + .26 + r * .46, lz + (i * .56 + r * .28 - .8) * Math.sin(.95)), h = 2 + R() * .3; L.push(tint(put(new THREE.CylinderGeometry(.27, .27, h, 9, 1, true).rotateX(Math.PI / 2)), 0x4a3422, 0x8c6540, ly, ly + 1.4)); for (const e of [1, -1]) { const cap = put(new THREE.CircleGeometry(.27, 9).rotateY(e > 0 ? 0 : Math.PI).translate(0, 0, h / 2 * e)), dot = put(new THREE.CircleGeometry(.13, 7).rotateY(e > 0 ? 0 : Math.PI).translate(0, 0, (h / 2 + .01) * e)); L.push(tint(cap, 0xd8b27c, 0xd8b27c, 0, 1), tint(dot, 0xb08550, 0xb08550, 0, 1)); } } for (const [x, z] of [[-2.2, 1], [-1.6, -1.6], [2.4, -1.2]]) C(.26, .34, .4, lx + x, hAt(lx + x, lz + z) - .05, lz + z, W0, 0xd8b27c, 9); shade.push([lx, lz + .6, 1.7, 1, .55]);
  const m = new THREE.Mesh(mergeGeos(L), scenic(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, flatShading: true }))); m.castShadow = m.receiveShadow = true; W.scene.add(m);
};

/* ---------- ciel vivant : oiseaux ---------- */
W.buildClouds = function () {
  W.birds = []; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .1, 0, 0, -.12, .42, .03, -.1], 3)); g.computeVertexNormals(); const m = new THREE.MeshBasicMaterial({ color: lin(0xfaf6ea), side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) { const b = new THREE.Group(), l = new THREE.Mesh(g, m), r = new THREE.Mesh(g, m); l.scale.x = -1; b.add(l, r); b.userData = { l, r, i }; W.scene.add(b); W.birds.push(b); }
};
W.sceneUpdate = function (dt, t) {
  SCU.uT.value = t;
  for (const s of W.mist) { const u = s.userData, k = (t * .28 + u.p) % 1; s.position.set(u.x, WATER_Y + .3 + k * 1.7, u.z); s.scale.setScalar(1.3 + k * 2.4); s.material.opacity = Math.sin(k * Math.PI) * .42; }
  if (W.boat) { W.boat.rotation.set(Math.sin(t * .9) * .03, W.boat.userData.a + Math.sin(t * .4) * .06, Math.sin(t * 1.2) * .045); W.boat.position.y = WATER_Y + .3 + Math.sin(t * 1.1) * .03; }
  for (const b of W.birds) { const { l, r, i } = b.userData, a = t * .085 + (i > 3 ? 2.6 : 0), k = i % 4, R = 27 + (i > 3 ? 5 : 0); b.position.set(Math.cos(a - k * .055) * R - 6 + (k % 2) * 1.3, 13 + Math.sin(t * .3 + i) * .7, Math.sin(a - k * .055) * R * .9); b.rotation.y = -a; const f = Math.sin(t * 7 + i * 1.7) * .55 * smooth(-.3, .5, Math.sin(t * .6 + i)) + .12; r.rotation.z = f; l.rotation.z = -f; }
};
