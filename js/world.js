'use strict';
/* ============================================================
   MONDE 3D : rendu, terrain, ciel, remparts, porte, caméra
   ============================================================ */
const W = {};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
W.HOME = { tx: -3.6, tz: 1.6, yaw: -.48, pitch: .86, dist: 58 }; W.MIN_DIST = 14;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (hash2(xi, zi) * (1 - u) + hash2(xi + 1, zi) * u) * (1 - v) + (hash2(xi, zi + 1) * (1 - u) + hash2(xi + 1, zi + 1) * u) * v;
}
function fbm(x, z) { return vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .28 + vnoise(x * 4.3, z * 4.3) * .17; }
function hAt(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  const edge = smooth(22, 62, d);
  let h = edge * (2 + 22 * Math.pow(fbm(x * .035 + 3, z * .035 + 7), 1.8)) + smooth(70, 120, d) * 14;
  h += (fbm(x * .3, z * .3) - .5) * .22 * smooth(18, 30, d);
  return h;
}

W.init = function (canvas) {
  const portrait = false;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  r.setSize(VP.w, VP.h, false);
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  W.renderer = r;
  const scene = W.scene = new THREE.Scene();
  scene.fog = new THREE.Fog(lin(0xc4d6e4), 80, 230);
  const cam = W.camera = new THREE.PerspectiveCamera(40, VP.w / VP.h, 1, 800);
  W.view = { ...W.HOME };

  // lumières
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x56653a, .8));
  const sun = W.sun = new THREE.DirectionalLight(0xfff0d2, 1.65);
  sun.position.set(-30, 42, 24); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -27; sc.right = 27; sc.top = 27; sc.bottom = -27; sc.near = 10; sc.far = 130;
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun); scene.add(sun.target);

  W.buildSky(); W.buildTerrain(); W.buildYard(); W.buildTrees(); W.buildClouds();
  W.pickables = []; W.wallGroup = null; W.gateGroup = null;
  W.smokeInit();
  W.updateCamera();
  W.resize();
  addEventListener('resize', W.resize); addEventListener('orientationchange', () => setTimeout(W.resize, 200));
};

W.resize = function () {
  VP.update(); const w = VP.w, h = VP.h;
  W.renderer.setSize(w, h, false);
  W.camera.aspect = w / h; W.camera.fov = 40; W.camera.updateProjectionMatrix();
};

W.buildSky = function () {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x4f86cf) }, mid: { value: new THREE.Color(0x9ec3e6) }, hor: { value: new THREE.Color(0xd6e3ea) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(hor, mid, smoothstep(0.0,0.25,h)); c = mix(c, top, smoothstep(0.2,0.8,h)); gl_FragColor = vec4(c,1.0); }'
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), mat); m.renderOrder = -10; W.scene.add(m); W.sky = m;
};

W.buildTerrain = function () {
  const N = 150, SZ = 300;
  const geo = new THREE.PlaneGeometry(SZ, SZ, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position; const col = new Float32Array(pos.count * 3);
  const c1 = lin(0x86ab4a), c2 = lin(0x6b9540), c3 = lin(0x8d8a7a), c4 = lin(0xb4b2a2), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = hAt(x, z); pos.setY(i, h);
    const n = fbm(x * .08, z * .08);
    tmp.copy(c1).lerp(c2, n);
    const e = smooth(6, 16, h); tmp.lerp(c3, e * .75); tmp.lerp(c4, smooth(15, 24, h));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 70, uv.getY(i) * 70);
  const m = new THREE.MeshStandardMaterial({ map: T('grass'), vertexColors: true, roughness: 1 });
  const t = new THREE.Mesh(geo, m); t.receiveShadow = true; W.scene.add(t); W.terrain = t;
};

W.buildYard = function () {
  const dirt = pr(new THREE.Mesh(new THREE.PlaneGeometry(35, 35), mat('dirt'))); dirt.rotation.x = -Math.PI / 2; dirt.position.y = .008;
  scaleUV(dirt.geometry, 8, 8); dirt.castShadow = false; W.scene.add(dirt);
  const lawn = pr(new THREE.Mesh(new THREE.PlaneGeometry(31.4, 31.4), mat('lawn'))); lawn.rotation.x = -Math.PI / 2; lawn.position.y = .016;
  scaleUV(lawn.geometry, 5.5, 5.5); lawn.castShadow = false; W.scene.add(lawn);
  // chemin dallé jusqu'à l'hôtel de ville
  const road = pr(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 13.6), mat('cobble'))); road.rotation.x = -Math.PI / 2; road.position.set(0, .03, 9.4);
  scaleUV(road.geometry, 1.2, 6.2); road.castShadow = false; W.scene.add(road);
};

W.buildTrees = function () {
  const R = rng(77), items = [];
  for (let i = 0; i < 2600 && items.length < 720; i++) {
    const x = (R() - .5) * 270, z = (R() - .5) * 270, d = Math.max(Math.abs(x), Math.abs(z));
    if (d < 25) continue;
    const h = hAt(x, z); if (h > 17) continue;
    if (fbm(x * .05, z * .05) < .42 && d < 40) continue;
    items.push([x, h, z, .8 + R() * 1.1, R(), R()]);
  }
  const trunk = new THREE.CylinderGeometry(.12, .2, 1.5, 6); trunk.translate(0, .75, 0);
  const c1 = new THREE.ConeGeometry(1.5, 2.2, 8); c1.translate(0, 2.3, 0);
  const c2 = new THREE.ConeGeometry(1.15, 1.9, 8); c2.translate(0, 3.4, 0);
  const c3 = new THREE.ConeGeometry(.75, 1.6, 8); c3.translate(0, 4.4, 0);
  const tm = new THREE.MeshStandardMaterial({ color: lin(0x4a3322), roughness: 1 });
  const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const inst = [[trunk, tm], [c1, fm], [c2, fm], [c3, fm]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, items.length); im.castShadow = false; im.receiveShadow = false; W.scene.add(im); return im; });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  items.forEach((it, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it[4] * 6.28); s.set(it[3], it[3] * (.9 + it[5] * .4), it[3]); p.set(it[0], it[1] - .1, it[2]);
    M.compose(p, q, s);
    col.setHSL(.27 + it[5] * .05, .45, .2 + it[4] * .09).convertSRGBToLinear();
    inst.forEach((im, k) => { im.setMatrixAt(i, M); if (k) im.setColorAt(i, col); });
  });
  inst.forEach(im => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
  // rochers
  const rg = new THREE.DodecahedronGeometry(1, 0); const rm = new THREE.MeshStandardMaterial({ map: T('rock'), roughness: 1, color: lin(0xb0aca0) });
  const rocks = []; for (let i = 0; i < 300 && rocks.length < 90; i++) {
    const x = (R() - .5) * 250, z = (R() - .5) * 250, d = Math.max(Math.abs(x), Math.abs(z)); if (d < 20) continue;
    rocks.push([x, hAt(x, z), z, .5 + R() * 1.8, R()]);
  }
  const ri = new THREE.InstancedMesh(rg, rm, rocks.length); rocks.forEach((it, i) => {
    q.setFromEuler(new THREE.Euler(it[4] * 3, it[4] * 6, 0)); s.set(it[3], it[3] * .65, it[3] * 1.1); p.set(it[0], it[1] + it[3] * .15, it[2]); M.compose(p, q, s); ri.setMatrixAt(i, M);
  }); ri.castShadow = false; W.scene.add(ri);
};

W.buildClouds = function () {
  const cv = mkCanvas(256, 128, (ctx, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = 40 + Math.random() * 176, y = 50 + Math.random() * 30, r = 20 + Math.random() * 28;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  });
  const tx = new THREE.CanvasTexture(cv); const R = rng(5); W.clouds = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false, opacity: .9 }));
    m.scale.set(120 + R() * 80, 55 + R() * 30, 1); m.position.set((R() - .5) * 600, 110 + R() * 70, (R() - .5) * 600); W.scene.add(m); W.clouds.push(m);
  }
};

/* ---------------- fumée ---------------- */
W.smokeInit = function () {
  const cv = mkCanvas(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(210,210,210,.9)'); g.addColorStop(1, 'rgba(210,210,210,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  const tx = new THREE.CanvasTexture(cv); W.smoke = [];
  for (let i = 0; i < 60; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; W.scene.add(s); W.smoke.push({ s, life: 0, max: 3, vx: 0 });
  }
  W.smokeT = 0;
};
W.smokeUpdate = function (dt, emitters) {
  W.smokeT += dt;
  if (W.smokeT > .45) {
    W.smokeT = 0;
    for (const e of emitters) {
      const p = W.smoke.find(q => q.life <= 0); if (!p) break;
      p.life = p.max = 2.6 + Math.random(); p.s.position.set(e.x + (Math.random() - .5) * .08, e.y, e.z + (Math.random() - .5) * .08); p.s.visible = true; p.vx = .12 + Math.random() * .08;
    }
  }
  for (const p of W.smoke) {
    if (p.life <= 0) continue; p.life -= dt; const k = 1 - p.life / p.max;
    p.s.position.y += dt * .45; p.s.position.x += dt * p.vx; p.s.scale.setScalar(.25 + k * .9); p.s.material.opacity = Math.max(0, (1 - k) * .55);
    if (p.life <= 0) p.s.visible = false;
  }
};

/* ---------------- Caméra ---------------- */
W.updateCamera = function () {
  const v = W.view, c = W.camera;
  // vue fixe : même angle tout le temps, dézoom max = vue d'ensemble ; on ne peut se déplacer que zoomé
  const H = W.HOME; v.yaw = H.yaw; v.pitch = H.pitch;
  v.dist = clamp(v.dist, W.MIN_DIST, H.dist);
  const r = 19 * (H.dist - v.dist) / (H.dist - W.MIN_DIST);
  v.tx = clamp(v.tx, H.tx - r, H.tx + r); v.tz = clamp(v.tz, H.tz - r, H.tz + r);
  c.position.set(v.tx + v.dist * Math.cos(v.pitch) * Math.sin(v.yaw), v.dist * Math.sin(v.pitch), v.tz + v.dist * Math.cos(v.pitch) * Math.cos(v.yaw));
  c.lookAt(v.tx, 0, v.tz);
  c.updateMatrixWorld();
};
const _ray = new THREE.Raycaster(), _v2 = new THREE.Vector2();
W.ndc = function (px, py) { return _v2.set(px / VP.w * 2 - 1, -(py / VP.h) * 2 + 1); };
W.groundAt = function (px, py) {
  _ray.setFromCamera(W.ndc(px, py), W.camera);
  const o = _ray.ray.origin, d = _ray.ray.direction;
  if (d.y >= -1e-4) return null;
  const t = -o.y / d.y; return new THREE.Vector3(o.x + d.x * t, 0, o.z + d.z * t);
};
W.pick = function (px, py) {
  _ray.setFromCamera(W.ndc(px, py), W.camera);
  const hits = _ray.intersectObjects(W.pickables, false);
  return hits.length ? hits[0].object.userData.ent : null;
};
W.toScreen = function (x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(W.camera);
  return { x: (v.x + 1) / 2 * VP.w, y: (1 - v.y) / 2 * VP.h, vis: v.z < 1 };
};
W.focus = function (x, z) { W.view.tx = x; W.view.tz = z; };
W.home = function () { Object.assign(W.view, W.HOME); W.updateCamera(); };

/* ---------------- Cases ---------------- */
function cellCenter(i, j, s) { return new THREE.Vector3(i + s / 2 - HALF - .5, 0, j + s / 2 - HALF - .5); }
// pour un bâtiment de taille s dont la 1re case est (i,j) : centre monde = i + (s-1)/2 - 15
function bPos(i, j, s) { return { x: i + (s - 1) / 2 - HALF, z: j + (s - 1) / 2 - HALF }; }

/* ============================================================
   REMPARTS ET PORTE
   ============================================================ */
/* Style « jeu de stratégie » : gros blocs de pierre gris-bleu aux arêtes arrondies,
   chemin de ronde et colonnes en terre cuite, tours carrées à panneaux bleus. */
const WALL_TIERS = [
  { H: 2.0, th: 1.5 }, { H: 2.3, th: 1.6 }, { H: 2.6, th: 1.7 }, { H: 2.9, th: 1.8 }
];
let WC = 16.35;                 // ligne médiane du rempart (le parement intérieur reste à 15,6)
const OUT = [-1, 1, 1, -1];     // sens extérieur de chaque côté
function sideXZ(side, lx, lz) {
  if (side === 0) return [lx, -WC + lz, 0]; if (side === 1) return [lx, WC + lz, 0];
  if (side === 2) return [WC + lz, lx, Math.PI / 2]; return [-WC + lz, lx, Math.PI / 2];
}
function addPick(parent, w, h, d, x, y, z, ent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(x, y + h / 2, z); m.userData.ent = ent; parent.add(m); W.pickables.push(m); return m;
}
function dropPicks(group) { if (!group) return; group.traverse(o => { const i = W.pickables.indexOf(o); if (i >= 0) W.pickables.splice(i, 1); }); }

const RK = { stone: 0x9faabb, stoneD: 0x8290a3, stoneL: 0xb3bdcb, terra: 0xd98e64, terraL: 0xeaa982, terraD: 0xb46f4c, blue: 0x2b4f9e };
let _rbg = null;
function roundBoxGeo() { // cube unité aux arêtes arrondies
  if (_rbg) return _rbg;
  const b = .13, s = new THREE.Shape();
  s.moveTo(-.5 + b, -.5 + b); s.lineTo(.5 - b, -.5 + b); s.lineTo(.5 - b, .5 - b); s.lineTo(-.5 + b, .5 - b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -(1 - 2 * b) / 2); g.computeVertexNormals(); _rbg = g; return g;
}
const _blkMat = {};
function flatMat(key, rough) { if (!_blkMat[key]) _blkMat[key] = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough || .88 }); return _blkMat[key]; }
// Lot de blocs instanciés (une seule draw call)
function Blocks() { this.l = []; }
Blocks.prototype.add = function (x, y, z, ry, sx, sy, sz, hex) { this.l.push([x, y + sy / 2, z, ry, sx, sy, sz, hex]); };
Blocks.prototype.face = function (x0, z0, dx, dz, nx, nz, len, y0, h, rowH, depth, R, cols) {
  // parement en blocs le long d'une face (départ x0,z0 ; direction dx,dz ; normale extérieure nx,nz)
  const ry = Math.atan2(-dz, dx); const rows = Math.max(1, Math.round(h / rowH)); const rh = h / rows;
  for (let k = 0; k < rows; k++) {
    let s = k % 2 ? -R() * .5 : 0;
    while (s < len - .05) {
      let L = .85 + R() * .75; const s0 = Math.max(0, s), s1 = Math.min(len, s + L); L = s1 - s0; if (L < .25) { s += .3; continue; }
      const c = s0 + L / 2; const out = -depth / 2 + .06 + (R() - .5) * .04;
      const col = k === 0 ? cols[0] : cols[1 + Math.floor(R() * (cols.length - 1))];
      this.add(x0 + dx * c + nx * out, y0 + k * rh + .02, z0 + dz * c + nz * out, ry, L - .06, rh - .05, depth, col);
      s += L + (R() < .15 ? .04 : 0);
    }
  }
};
Blocks.prototype.build = function (parent, mat) {
  if (!this.l.length) return null;
  const im = new THREE.InstancedMesh(roundBoxGeo(), mat, this.l.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  this.l.forEach((b, i) => { e.set(0, b[3], 0); q.setFromEuler(e); M.compose(new THREE.Vector3(b[0], b[1], b[2]), q, new THREE.Vector3(b[4], b[5], b[6])); im.setMatrixAt(i, M); c.set(b[7]).convertSRGBToLinear(); im.setColorAt(i, c); });
  im.castShadow = true; im.receiveShadow = true; parent.add(im); return im;
};
// Colonnes en terre cuite (fût + chapeau arrondi), instanciées
function Posts() { this.l = []; }
Posts.prototype.add = function (x, y, z, h, r) { this.l.push([x, y, z, h, r]); };
Posts.prototype.build = function (parent) {
  if (!this.l.length) return;
  const cyl = new THREE.CylinderGeometry(1, 1.06, 1, 14); cyl.translate(0, .5, 0);
  const cap = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const ring = new THREE.CylinderGeometry(1.18, 1.18, .12, 14);
  const mk = (geo, hex) => { const m = new THREE.MeshStandardMaterial({ color: lin(hex), roughness: .8 }); const im = new THREE.InstancedMesh(geo, m, this.l.length); im.castShadow = true; im.receiveShadow = true; parent.add(im); return im; };
  const a = mk(cyl, RK.terra), b = mk(cap, RK.terraL), c = mk(ring, RK.terraD), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  this.l.forEach(([x, y, z, h, r], i) => {
    M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r, h, r)); a.setMatrixAt(i, M);
    M.compose(new THREE.Vector3(x, y + h, z), q, new THREE.Vector3(r * 1.02, r * .9, r * 1.02)); b.setMatrixAt(i, M);
    M.compose(new THREE.Vector3(x, y + h - .08, z), q, new THREE.Vector3(r, 1, r)); c.setMatrixAt(i, M);
  });
};
// panneau bleu encadré d'or sur une face
function bluePanel(g, x, y, z, ry, w, h, t) {
  const p = group(g, x, y, z, ry);
  bx(p, w + .14, h + .14, .05, t >= 3 ? 'gold' : mat('wood', 0xc9a36b), 0, -.07, 0);
  const m = new THREE.Mesh(boxG(w, h, .07), new THREE.MeshStandardMaterial({ map: panelTex(), roughness: .9 })); m.position.set(0, h / 2, .02); pr(m); p.add(m);
  return p;
}
let _ptex = null;
function panelTex() {
  if (_ptex) return _ptex;
  const c = mkCanvas(64, 128, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3463bd'); gr.addColorStop(1, '#203f86'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8c56a'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f3ecd8'; ctx.beginPath(); ctx.moveTo(32, 34); ctx.lineTo(48, 42); ctx.lineTo(46, 70); ctx.quadraticCurveTo(40, 86, 32, 92); ctx.quadraticCurveTo(24, 86, 18, 70); ctx.lineTo(16, 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b4f9e'; ctx.fillRect(29, 44, 6, 38); ctx.fillRect(21, 54, 22, 6);
  });
  _ptex = new THREE.CanvasTexture(c); _ptex.encoding = THREE.sRGBEncoding; _ptex.wrapS = _ptex.wrapT = THREE.ClampToEdgeWrapping;
  return _ptex;
}
// tour carrée : fût en blocs, parapet creux, colonnes de terre cuite aux angles, panneaux bleus
function squareTower(g, B, P, x, z, S, Ht, t, R, outAng, opts) {
  opts = opts || {};
  const tw = group(g, x, 0, z);
  const core = new THREE.Mesh(roundBoxGeo(), flatMat('core')); core.scale.set(S - .2, Ht - .05, S - .2); core.position.y = (Ht - .05) / 2; core.material = new THREE.MeshStandardMaterial({ color: lin(RK.stoneD), roughness: .9 }); pr(core); tw.add(core);
  const h2 = S / 2;
  const faces = [[-h2, h2, 1, 0, 0, 1], [h2, -h2, -1, 0, 0, -1], [h2, h2, 0, -1, 1, 0], [-h2, -h2, 0, 1, -1, 0]];
  for (const [fx, fz, dx, dz, nx, nz] of faces) B.face(x + fx, z + fz, dx, dz, nx, nz, S, 0, Ht, .52, .45, R, [RK.stoneD, RK.stone, RK.stoneL, RK.stone]);
  // parapet creux en haut
  const pw = .34, ph = .62;
  for (const s of [-1, 1]) { B.add(x, Ht, z + s * (h2 - pw / 2), 0, S - .1, ph, pw, RK.stoneL); B.add(x + s * (h2 - pw / 2), Ht, z, Math.PI / 2, S - .1, ph, pw, RK.stoneL); }
  bx(tw, S - .5, .08, S - .5, 'terra', 0, Ht - .02, 0);
  cy(tw, S * .26, S * .28, .12, mat('terra', 0xe0a07a), 0, Ht + .06, 0, 18);
  // colonnes aux angles
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add(x + sx * (h2 - .02), 0, z + sz * (h2 - .02), Ht + .55, .24);
  // panneaux bleus sur les faces extérieures
  const ph2 = Math.min(1.5, Ht * .5);
  for (const [fx, fz, dx, dz, nx, nz] of faces) {
    const pan = opts.panels || [[Math.abs(x) > 1 ? Math.sign(x) : 9, 0], [0, Math.abs(z) > 1 ? Math.sign(z) : 9]];
    if (!pan.some(v => v[0] === nx && v[1] === nz)) continue;
    bluePanel(tw, nx * (h2 + .02), Ht * .28, nz * (h2 + .02), Math.atan2(nx, nz), .72, ph2, t);
  }
  if (t >= 3 || opts.flag) {
    cy(tw, .035, .035, 1.5, 'woodDark', -h2 * .45, Ht, -h2 * .45, 6); sp(tw, .07, 'gold', -h2 * .45, Ht + 1.52, -h2 * .45);
    const f = pr(new THREE.Mesh(new THREE.PlaneGeometry(.7, .42), bannerMat('blue'))); f.position.set(-h2 * .45 + .36, Ht + 1.25, -h2 * .45); tw.add(f);
    addAnim(g, (tt) => { f.rotation.y = Math.sin(tt * 2.1 + x * .7) * .35; });
  }
  if (opts.archer) { const a = makeUnit('archer', { static: true }); a.position.set(0, Ht + .02, 0); a.rotation.y = outAng; tw.add(a); }
  return tw;
}

W.buildWalls = function (level) {
  if (W.wallGroup) { dropPicks(W.wallGroup); W.scene.remove(W.wallGroup); }
  const g = new THREE.Group(); g.userData.isRoot = true; W.wallGroup = g;
  const t = tierOf(level), tw = WALL_TIERS[t], H = tw.H + ((level - 1) % 3) * .12, th = tw.th;
  WC = 15.6 + th / 2;
  const E = WC + th / 2, R = rng(1234 + t);
  const B = new Blocks(), P = new Posts();
  const segs = [[0, -E, E], [1, -E, -3.9], [1, 3.9, E], [2, -E, E], [3, -E, E]];
  const coreMat = new THREE.MeshStandardMaterial({ color: lin(RK.stoneD), roughness: .9 });
  const plaster = new THREE.MeshStandardMaterial({ color: lin(RK.terra), roughness: .95 });
  for (const [side, a, b] of segs) {
    const len = b - a, cx = (a + b) / 2, o = OUT[side]; const [wx, wz, ry] = sideXZ(side, cx, 0);
    // axe du côté et normale extérieure
    const along = side < 2 ? [1, 0] : [0, 1]; const n = side < 2 ? [0, o] : [o, 0];
    const p0 = sideXZ(side, a, 0);
    const put = m => { m.rotation.y = ry; return m; };
    put(bx(g, len, H - .1, th - .3, coreMat, wx, 0, wz));
    // parement extérieur en gros blocs
    B.face(p0[0] + n[0] * th / 2, p0[1] + n[1] * th / 2, along[0], along[1], n[0], n[1], len, 0, H, .5, .5, R, [RK.stoneD, RK.stone, RK.stoneL, RK.stone]);
    // parement intérieur enduit de terre cuite + soubassement
    const [ix, iz] = sideXZ(side, cx, -o * (th / 2 - .1)); put(bx(g, len, H - .05, .22, plaster, ix, 0, iz));
    const [bx2, bz2] = sideXZ(side, cx, -o * (th / 2 - .06)); put(bx(g, len, .42, .26, mat('terra', 0xb87a58), bx2, 0, bz2));
    // chemin de ronde
    put(bx(g, len, .1, th - .25, 'terra', wx, H - .06, wz));
    // parapet extérieur : gros blocs posés bout à bout
    let s = .1;
    while (s < len - .2) {
      const L = Math.min(len - s, 1.05 + R() * .6); const c = a + s + L / 2;
      const [px, pz] = sideXZ(side, c, o * (th / 2 - .26));
      B.add(px, H, pz, side < 2 ? 0 : Math.PI / 2, L - .1, .58 + R() * .06, .52, R() < .5 ? RK.stoneL : RK.stone);
      s += L;
    }
    // bordure intérieure basse
    const [cx3, cz3] = sideXZ(side, cx, -o * (th / 2 - .12)); put(bx(g, len, .2, .2, mat('terra', 0xe0a07a), cx3, H, cz3));
    // colonnes de terre cuite à intervalles réguliers (côté intérieur)
    for (let x = a + 3.2; x < b - 2.5; x += 6.2) { const [qx, qz] = sideXZ(side, x, -o * (th / 2 - .12)); P.add(qx, H - .05, qz, .62, .16); }
    // écus bleus sur la face extérieure
    if (t >= 1) for (let x = a + 6.5; x < b - 4; x += 10.5) {
      const [sx2, sz2] = sideXZ(side, x, o * (th / 2 + .05));
      const sh = pr(new THREE.Mesh(shieldGeo(), shieldMat('blue'))); sh.scale.set(1.5, 1.5, 1.2); sh.position.set(sx2, H * .55, sz2); sh.rotation.y = side === 0 ? Math.PI : side === 1 ? 0 : side === 2 ? Math.PI / 2 : -Math.PI / 2; g.add(sh);
    }
    // éboulis au pied du mur, côté extérieur
    for (let k = 0; k < len / 3.2; k++) {
      const x = a + R() * len, off = th / 2 + .35 + R() * 1.6, sz = .16 + R() * .3;
      const [dx, dz] = sideXZ(side, x, o * off); B.add(dx, -.02, dz, R() * 3, sz * (1 + R()), sz, sz * (.8 + R() * .6), R() < .5 ? RK.stone : RK.stoneD);
    }
  }
  // tours
  const S = 2.3 + t * .15, Ht = H + 1.0 + t * .15;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) squareTower(g, B, P, sx * WC, sz * WC, S + .3, Ht + .2, t, R, Math.atan2(sx, sz), { archer: t >= 1 });
  if (t >= 1) for (const [x, z, a] of [[0, -WC, Math.PI], [WC, 0, Math.PI / 2], [-WC, 0, -Math.PI / 2]]) squareTower(g, B, P, x, z, S, Ht, t, R, a, { archer: t >= 2 });
  // niveaux élevés : drapeaux sur les tours d'angle (géré dans squareTower via t >= 3)
  B.build(g, flatMat('blocks')); P.build(g);
  // zones de sélection
  for (const [side, a, b] of segs) {
    const [wx, wz, ry] = sideXZ(side, (a + b) / 2, 0); const len = b - a;
    addPick(g, ry ? th + .8 : len, H + 1, ry ? len : th + .8, wx, 0, wz, { kind: 'walls' });
  }
  W.scene.add(g); W.wallH = H; W.wallTier = t;
  if (W.gateGroup) W.gateGroup.position.z = WC;
  return g;
};

W.buildGate = function (level) {
  if (W.gateGroup) { dropPicks(W.gateGroup); W.scene.remove(W.gateGroup); }
  const g = new THREE.Group(); g.userData.isRoot = true; g.position.set(0, 0, WC); W.gateGroup = g;
  const t = tierOf(level), H = WALL_TIERS[t].H + ((level - 1) % 3) * .12, th = WALL_TIERS[t].th, R = rng(99 + t);
  const B = new Blocks(), P = new Posts();
  const gw = 2.6, gh = 1.9 + t * .1, S = 2.7 + t * .1, Ht = H + 1.5 + t * .2;
  // deux tours carrées encadrant le passage
  for (const s of [-1, 1]) squareTower(g, B, P, s * (gw / 2 + S / 2), .1, S, Ht, t, R, 0, { panels: [[0, 1], [s, 0]], flag: true, archer: t >= 1 });
  // arche : linteau en blocs au-dessus du passage
  B.face(-gw / 2, th / 2, 1, 0, 0, 1, gw, gh, H + .2 - gh, .5, .45, R, [RK.stoneL, RK.stone, RK.stoneL]);
  B.face(gw / 2, -th / 2, -1, 0, 0, -1, gw, gh, H + .2 - gh, .5, .45, R, [RK.stoneL, RK.stone]);
  bx(g, gw + .1, H + .2 - gh, th - .3, new THREE.MeshStandardMaterial({ color: lin(RK.stoneD), roughness: .9 }), 0, gh, 0);
  B.add(0, gh - .22, th / 2 - .1, 0, gw + .3, .3, .4, RK.stoneL);
  bx(g, gw + .2, .1, th - .2, 'terra', 0, H + .14, 0);
  for (let x = -gw / 2 + .45; x <= gw / 2 - .4; x += 1.0) B.add(x, H + .2, th / 2 - .26, 0, .9, .55, .5, RK.stoneL);
  // passage sombre + vantaux cloutés entrouverts
  bx(g, gw, gh, .2, 'coal', 0, 0, -th / 2 + .3);
  for (const s of [-1, 1]) {
    const lf = group(g, s * gw / 2, 0, th / 2 - .15); lf.rotation.y = s * .45;
    bx(lf, gw / 2 - .05, gh - .05, .14, t >= 2 ? 'woodDark' : 'wood', -s * gw / 4, 0, 0);
    for (const y of [.35, gh * .5, gh - .35]) bx(lf, gw / 2, .12, .18, t >= 3 ? 'gold' : 'iron', -s * gw / 4, y, 0);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) sp(lf, .035, t >= 3 ? 'gold' : 'iron', -s * (.22 + k * .38), .25 + j * (gh - .5) / 2, .08);
  }
  // grande bannière au-dessus de l'arche
  banner(g, 'blue', 0, H + .15, th / 2 + .12, 1.0, Math.min(1.1, H - gh + .1), 0);
  for (const s of [-1, 1]) torchPost(g, s * (gw / 2 + .25), th / 2 + .7, 1.0);
  if (t >= 2) { for (let k = 0; k < 6; k++) bx(g, .06, .7, .06, 'iron', -gw / 2 + .35 + k * (gw - .7) / 5, gh - .7, -th / 2 + .45); }
  B.build(g, flatMat('blocks')); P.build(g);
  addPick(g, gw + 2 * S, Ht, th + 1, 0, 0, 0, { kind: 'gate' });
  W.scene.add(g);
  return g;
};

/* ============================================================
   BÂTIMENTS : construction des modèles
   ============================================================ */
function buildModel(type, level) {
  const d = B[type]; const t = tierOf(level);
  const m = new THREE.Group(); m.userData.isRoot = true;
  BUILD[type](m, level, t, d.size);
  return m;
}
function scaffold(S, h) {
  const g = new THREE.Group(); const r = S * .5 + .16;
  const lv = []; for (let y = 1.2; y < h - .3; y += 1.25) lv.push(y);
  if (!lv.length) lv.push(1.2);
  const top = lv[lv.length - 1] + 1.0;
  // poteaux
  const n = Math.max(1, Math.round(S / 2.4)), xs = []; for (let k = 0; k <= n; k++) xs.push(-r + k * (2 * r) / n);
  for (const x of xs) for (const sz of [-1, 1]) { bx(g, .08, top, .08, 'woodDark', x, top / 2, sz * r); bx(g, .08, top, .08, 'woodDark', sz * r, top / 2, x); }
  // plateformes : planches + garde-corps extérieurs
  for (const y of [0.0, ...lv]) {
    for (const sz of [-1, 1]) {
      bx(g, 2 * r + .12, .05, .1, 'wood', 0, y + .02, sz * (r + .04)); bx(g, .1, .05, 2 * r + .12, 'wood', sz * (r + .04), y + .02, 0);
      if (y > 0) {
        bx(g, 2 * r + .12, .035, .035, 'wood', 0, y + .55, sz * (r + .04)); bx(g, .035, .035, 2 * r + .12, 'wood', sz * (r + .04), y + .55, 0);
        bx(g, 2 * r + .1, .03, .03, 'wood', 0, y + .28, sz * (r + .04)); bx(g, .03, .03, 2 * r + .1, 'wood', sz * (r + .04), y + .28, 0);
      }
    }
    if (y > 0) {
      const w = .42;
      for (const sz of [-1, 1]) {
        bx(g, 2 * r, .05, w, 'wood', 0, y + .01, sz * (r - w / 2 + .04)); bx(g, w, .05, 2 * r - 2 * w, 'wood', sz * (r - w / 2 + .04), y + .01, 0);
      }
    }
  }
  // croisillons
  for (let k = 0; k < lv.length; k++) {
    const y0 = k ? lv[k - 1] : 0, y1 = lv[k];
    beam(g, [-r, y0, r + .05], [r, y1, r + .05], .045, 'wood'); beam(g, [r + .05, y0, -r], [r + .05, y1, r], .045, 'wood');
    beam(g, [r, y0, -r - .05], [-r, y1, -r - .05], .045, 'wood'); beam(g, [-r - .05, y0, r], [-r - .05, y1, -r], .045, 'wood');
  }
  // échelle (face sud)
  const lx = r * .45;
  for (const sx of [-1, 1]) beam(g, [lx + sx * .13, 0, r + .22], [lx + sx * .13, lv[0] + .9, r + .08], .04, 'woodDark');
  for (let y = .15; y < lv[0] + .8; y += .2) bx(g, .3, .03, .04, 'wood', lx, y, r + .15 - y * .06);
  // bâche sur une face
  const tarp = bx(g, r * 1.3, lv[Math.min(1, lv.length - 1)] * .8, .02, 'cloth', -r * .4, lv[Math.min(1, lv.length - 1)] * .5 + .2, -r - .08);
  // poulie + seau
  const crane = group(g, r + .1, top, r * .2);
  bx(crane, .06, .06, .8, 'wood', 0, 0, .3);
  const rope = bx(crane, .015, 1, .015, 'rope', 0, -.5, .65);
  const bucket = group(crane, 0, -1.0, .65); cy(bucket, .1, .075, .14, 'wood', 0, 0, 0, 8); cy(bucket, .1, .1, .02, 'iron', 0, .07, 0, 8);
  // matériaux au pied
  for (let k = 0; k < 3; k++) bx(g, .9, .06, .2, 'wood', -r + .6, .04 + k * .06, r + .65, .1 * k);
  barrel(g, r + .5, 0, r + .5, 1.1); crate(g, r + .85, 0, r + .15, 1.2, .3); crate(g, r + .85, .3, r + .15, 1, .6);
  sack(g, -r - .4, 0, r + .5, 1);
  g.userData.top = top; g.userData.r = r; g.userData.levels = lv;
  // ouvriers
  g.userData.workers = [];
  const nw = S >= 3 ? 2 : 1;
  const spots = [[0, r - .24, lv[0]], [-r + .24, -r * .2, lv[Math.min(1, lv.length - 1)]], [r - .24, -r * .35, lv[0]]];
  for (let k = 0; k < nw + (S >= 4 ? 1 : 0); k++) {
    const [x, z, y] = spots[k % 3]; const wk = buildWorker(k); wk.position.set(x, y + .04, z);
    wk.rotation.y = Math.atan2(-x, -z);
    g.add(wk); g.userData.workers.push(wk);
    wk.userData.hit = () => { if (typeof G !== "undefined" && G.fx && g.parent) { wk.getWorldPosition(_wp); _wp.y += .5; G.fx.puff(_wp.x, _wp.y, _wp.z, 1); } };
  }
  g.userData.update = (t, dt) => {
    for (const w of g.userData.workers) w.userData.update(t, dt);
    bucket.position.y = -1.0 + Math.sin(t * .8) * .35; rope.scale.y = 1.0 - Math.sin(t * .8) * .35; rope.position.y = -rope.scale.y / 2;
  };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}
const _wp = new THREE.Vector3();
W.makeBuilding = function (type, level, building) {
  const d = B[type];
  const holder = new THREE.Group();
  const model = buildModel(type, Math.max(1, level));
  holder.add(model); holder.userData.model = model;
  holder.userData.hMax = Math.min(7, Math.max(2.2, new THREE.Box3().setFromObject(model).max.y + .5));
  holder.userData.smoke = model.userData.smoke; holder.userData.fx = model.userData.fx; holder.userData.muzzle = model.userData.muzzle;
  const PH = { townhall: 4.6, watchtower: 6, archer_tower: 4, ballista_tower: 3, trebuchet: 3.4, chapel: 4, granary: 3, treasury: 3 };
  const pk = addPick(holder, d.size * .92, PH[type] || 2.3, d.size * .92, 0, 0, 0, { kind: 'bld', id: building ? building.id : -1 });
  holder.userData.pick = pk;
  return holder;
};
W.setConstruction = function (holder, d, progress, isNew) {
  const model = holder.userData.model;
  if (!holder.userData.scaf) { holder.userData.scaf = scaffold(d.size, holder.userData.hMax || 2.6); holder.add(holder.userData.scaf); }
  holder.userData.scaf.visible = true;
  if (isNew) model.scale.y = .08 + .92 * progress; else model.scale.y = 1;
};
W.clearConstruction = function (holder) {
  if (holder.userData.scaf) holder.userData.scaf.visible = false; holder.userData.model.scale.y = 1;
};

/* ---------------- Aperçus (vignettes + troupes) ---------------- */
W.preview = null;
W.previewInit = function () {
  if (W.preview) return W.preview;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(256, 256, false); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xdbe9ff, 0x5d6a40, .95));
  const l = new THREE.DirectionalLight(0xfff0d2, 1.5); l.position.set(-6, 9, 7); l.castShadow = true; l.shadow.mapSize.set(1024, 1024);
  l.shadow.camera.left = -5; l.shadow.camera.right = 5; l.shadow.camera.top = 5; l.shadow.camera.bottom = -5; l.shadow.bias = -.0005; sc.add(l);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshStandardMaterial({ color: lin(0x5f7f3a), roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  const cam = new THREE.PerspectiveCamera(32, 1, .1, 100);
  return W.preview = { c, r, sc, cam, ground, holder: null };
};
W.previewSet = function (obj, radius, ground) {
  const P = W.previewInit();
  if (P.holder) P.sc.remove(P.holder);
  P.holder = obj; P.sc.add(obj); P.radius = radius; P.ground.visible = ground !== false; P.ground.scale.setScalar(Math.max(.4, radius / 3.2));
};
W.previewDraw = function (yaw, w, h) {
  const P = W.preview; if (!P.holder) return;
  if (w && (P.c.width !== w || P.c.height !== h)) { P.r.setSize(w, h, false); P.cam.aspect = w / h; P.cam.updateProjectionMatrix(); }
  const d = P.radius * 2.5; const a = yaw;
  P.cam.position.set(Math.sin(a) * d, d * .72, Math.cos(a) * d); P.cam.lookAt(0, P.radius * .32, 0);
  P.holder.rotation.y = 0;
  P.r.render(P.sc, P.cam);
};
const _thumbs = {};
/* portrait d'une troupe (fond transparent, cadré en pied) */
W.unitThumb = function (type, w, h) {
  w = w || 200; h = h || 240; const k = 'unit:' + type + w + 'x' + h; if (_thumbs[k]) return _thumbs[k];
  const P = W.previewInit(); const prevHolder = P.holder, prevGround = P.ground.visible;
  if (prevHolder) P.sc.remove(prevHolder);
  const u = makeUnit(type, { static: true }); const g = new THREE.Group(); g.add(u); P.sc.add(g);
  const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  P.ground.visible = false; P.r.setSize(w, h, false); P.cam.aspect = w / h; P.cam.updateProjectionMatrix();
  const fitH = Math.max(sz.y * 1.04, Math.max(sz.x, sz.z) * .9 / P.cam.aspect);
  const dist = fitH / 2 / Math.tan(THREE.MathUtils.degToRad(P.cam.fov / 2)) + Math.max(sz.x, sz.z) * .25;
  const a = .55; P.cam.position.set(c.x + Math.sin(a) * dist, c.y + dist * .2, c.z + Math.cos(a) * dist); P.cam.lookAt(c.x, c.y - sz.y * .02, c.z);
  P.r.render(P.sc, P.cam); const url = P.c.toDataURL('image/png');
  P.sc.remove(g); P.ground.visible = prevGround; if (prevHolder) P.sc.add(prevHolder);
  P.r.setSize(256, 256, false); P.cam.aspect = 1; P.cam.updateProjectionMatrix();
  return _thumbs[k] = url;
};
W.thumbCached = function (type, level) { return _thumbs[type + level] || null; };
W.thumb = function (type, level, size) {
  size = size || 160;
  const k = type + level + (size !== 160 ? '@' + size : ''); if (_thumbs[k]) return _thumbs[k];
  const P = W.previewInit(); P.r.setSize(size, size, false); P.cam.aspect = 1; P.cam.updateProjectionMatrix();
  const d = B[type]; const m = buildModel(type, level);
  const h = new THREE.Group(); h.add(m);
  W.previewSet(h, d.size * 1.05, false);
  W.previewDraw(.78, size, size);
  const url = P.c.toDataURL('image/png'); P.sc.remove(h); P.holder = null; _thumbs[k] = url;
  P.r.setSize(256, 256, false);
  return url;
};
