'use strict';
/* ============================================================
   MONDE 3D : rendu, terrain, ciel, remparts, porte, caméra
   ============================================================ */
const W = {};
const PANR = HALF + 4; // déplacement maximal de la vue quand on zoome
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
W.HOME = { tx: -.9, tz: .1, yaw: -.76, pitch: .74, dist: 68 }; W.MIN_DIST = 20; // longue focale : peu de perspective
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (hash2(xi, zi) * (1 - u) + hash2(xi + 1, zi) * u) * (1 - v) + (hash2(xi, zi + 1) * (1 - u) + hash2(xi + 1, zi + 1) * u) * v;
}
function fbm(x, z) { return vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .28 + vnoise(x * 4.3, z * 4.3) * .17; }
/* 3D du navigateur, du réglage le plus beau au plus simple ; si tout est refusé, moteur de secours */
const softKey = 'crown-sans-3d';
let _soft = /[?&]sans3d\b/.test(location.search); try { _soft = _soft || sessionStorage.getItem(softKey) === '1'; } catch (e) { }
function makeRenderer(canvas, o) {
  if (!_soft) { for (const q of [{ antialias: true }, {}, { powerPreference: 'low-power' }]) { try { return new THREE.WebGLRenderer({ canvas, ...o, ...q }); } catch (e) { } } _soft = true; }
  if (canvas.getContext('2d') === null) { const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; }
  return new SoftRenderer({ canvas, ...o });
}
/* contour d'ombre doux en 4 à 9 lectures au lieu de 16 */
{ const k = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[k], a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
  if (a > 0 && b > a) THREE.ShaderChunk[k] = s.slice(0, a) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      vec2 tx = vec2( 1.0 ) / shadowMapSize; vec2 q = shadowCoord.xy * shadowMapSize; vec2 f = fract( q ); vec2 c = ( floor( q ) + 0.5 ) * tx; float z = shadowCoord.z; vec2 g = 1.0 - f;
      float s0 = texture2DCompare( shadowMap, c - tx, z ), s1 = texture2DCompare( shadowMap, c + vec2( tx.x, -tx.y ), z ), s2 = texture2DCompare( shadowMap, c + vec2( -tx.x, tx.y ), z ), s3 = texture2DCompare( shadowMap, c + tx, z );
      shadow = ( s0 + s1 + s2 + s3 ) * 0.25; // quatre coins identiques : en plein soleil ou en pleine ombre, inutile d'aller plus loin
      if ( shadow > 0.1 && shadow < 0.9 ) shadow = ( g.y * ( g.x * s0 + texture2DCompare( shadowMap, c + vec2( 0.0, -tx.y ), z ) + f.x * s1 )
        + g.x * texture2DCompare( shadowMap, c + vec2( -tx.x, 0.0 ), z ) + texture2DCompare( shadowMap, c, z ) + f.x * texture2DCompare( shadowMap, c + vec2( tx.x, 0.0 ), z )
        + f.y * ( g.x * s2 + texture2DCompare( shadowMap, c + vec2( 0.0, tx.y ), z ) + f.x * s3 ) ) * 0.25;
    ` + s.slice(b); }
/* les bâtiments et les murs ne bougent pas : leurs ombres ne sont recalculées que si quelque chose a changé */
let _shSig = null, _shDirty = true, _shN = 0;
W.shadowTick = function () {
  let s = 7; const add = v => { s = (s * 31 + v) % 1000000007; };
  for (const g of [W.wallGroup, W.gateGroup]) if (g) { add(g.id); add(Math.round(g.scale.y * 300)); } add(Math.round(W.gateK * 60));
  for (const k in W.wallWork) add(W.wallWork[k].visible ? 3 : 1);
  for (const id in G.hold) { const h = G.hold[id], u = h.userData; add(u.model.id); add(Math.round(h.position.x * 8 + h.position.z * 900)); add(Math.round(h.scale.y * 300)); add(Math.round(u.model.scale.y * 60)); add((h.visible ? 1 : 0) + (u.scaf && u.scaf.visible ? 2 : 0)); }
  if (s !== _shSig) { _shSig = s; _shDirty = true; } _shN++;
  if (_shDirty && _shN % 2) { _shDirty = false; return true; } return false;
};
/* l'angle de vue ne change jamais : l'arrière et le dessous des murs et des bâtiments ne sont jamais visibles.
   On les garde pour calculer les ombres, puis on dessine une version allégée. */
const _lite = new WeakMap(); let _still = [], _cams = null; const _seen = new Map();
function camSet() { // toutes les positions possibles de la caméra (zoom et déplacement), avec un peu de marge
  if (_cams && _cams.h === W.HOME.dist && _cams.a === W.camera.aspect) return _cams; const H = W.HOME, L = [], cp = Math.cos(H.pitch), o = [cp * Math.sin(H.yaw), Math.sin(H.pitch), cp * Math.cos(H.yaw)];
  for (const d of [W.MIN_DIST, 25, 31, 38, 46, 56, H.dist]) { const r = PANR * (H.dist - d) / (H.dist - W.MIN_DIST) + .6, n = Math.max(1, Math.ceil(r / 3)); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) L.push(H.tx + r * a / n + o[0] * d, o[1] * d, H.tz + r * b / n + o[2] * d); }
  const f = new THREE.Vector3(-o[0], -o[1], -o[2]), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f), t = Math.tan(14 * Math.PI / 180);
  _seen.clear(); return _cams = { L, f, r, u, tv: t, th: t * W.camera.aspect, h: H.dist, a: W.camera.aspect };
}
function canSee(x, y, z, nx, ny, nz) {
  const C_ = camSet(), L = C_.L, f = C_.f, r = C_.r, u = C_.u;
  for (let i = 0; i < L.length; i += 3) {
    const a = x - L[i], b = y - L[i + 1], c = z - L[i + 2]; if (a * nx + b * ny + c * nz > 1.6) continue; // vue de dos (marge : la taille d'une case)
    const d = a * f.x + b * f.y + c * f.z; if (Math.abs(a * r.x + b * r.y + c * r.z) < d * C_.th + 2.2 && Math.abs(a * u.x + b * u.y + c * u.z) < d * C_.tv + 2.2) return true;
  }
  return false;
}
function liteGeo(m) {
  const g = m.geometry, e = m.matrixWorld.elements, key = [0, 2, 5, 8, 10, 12, 13, 14].map(i => e[i].toFixed(2)).join() + W.HOME.dist + '|' + W.camera.aspect; let c = _lite.get(g); if (!c) _lite.set(g, c = new Map()); if (c.has(key)) return c.get(key);
  camSet(); const p = g.attributes.position, n = p.count, P = p.array, keep = []; if (c.size > 5) { for (const q of c.values()) if (q !== g) q.dispose(); c.clear(); }
  for (let i = 0; i < n; i += 3) {
    const j = i * 3, x0 = P[j], y0 = P[j + 1], z0 = P[j + 2], ax = P[j + 3] - x0, ay = P[j + 4] - y0, az = P[j + 5] - z0, bx = P[j + 6] - x0, by = P[j + 7] - y0, bz = P[j + 8] - z0;
    const qx = ay * bz - az * by, qy = az * bx - ax * bz, qz = ax * by - ay * bx; let nx = e[0] * qx + e[8] * qz, ny = qy, nz = e[2] * qx + e[10] * qz; const l = Math.hypot(nx, ny, nz); if (!l) continue; nx = Math.round(nx / l * 6); ny = Math.round(ny / l * 6); nz = Math.round(nz / l * 6);
    const cx = x0 + (ax + bx) / 3, cy = y0 + (ay + by) / 3, cz = z0 + (az + bz) / 3, X = Math.round((e[0] * cx + e[8] * cz + e[12]) / 2), Y = Math.round((e[5] * cy + e[13]) / 2), Z = Math.round((e[2] * cx + e[10] * cz + e[14]) / 2);
    const k = ((((X + 40) * 90 + Z + 40) * 12 + Y + 2) * 13 + nx + 6) * 169 + (ny + 6) * 13 + nz + 6; let v = _seen.get(k); if (v === undefined) { const q = Math.hypot(nx, ny, nz) || 1; _seen.set(k, v = canSee(X * 2, Y * 2, Z * 2, nx / q, ny / q, nz / q)); }
    if (v) keep.push(i);
  }
  let out = g; if (keep.length * 3 < n * .92) { out = new THREE.BufferGeometry(); for (const k in g.attributes) { const s = g.attributes[k], z = s.itemSize, A = new s.array.constructor(keep.length * 3 * z); keep.forEach((i, q) => A.set(s.array.subarray(i * z, (i + 3) * z), q * 3 * z)); out.setAttribute(k, new THREE.BufferAttribute(A, z, s.normalized)); } if (!g.boundingSphere) g.computeBoundingSphere(); out.boundingSphere = g.boundingSphere; }
  c.set(key, out); return out;
}
W.fullOn = function () {
  for (const s of _still) s.m.geometry = s.full; _still = []; const see = r => r && r.traverse(m => { if (m.isMesh && m.userData.still && !m.isInstancedMesh && !m.geometry.index && m.material.side === THREE.FrontSide) _still.push({ m, full: m.geometry }); });
  see(W.wallGroup); see(W.gateGroup); for (const id in G.hold) see(G.hold[id].userData.model);
};
W.fullOff = function () { for (const s of _still) s.m.geometry = liteGeo(s.m); };
/* ombre des personnages : une tache douce couchée dans le sens du soleil, toutes dessinées d'un coup */
W.blobs = null; const _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bs = new THREE.Vector3(), _bq = new THREE.Quaternion(), _bh = {};
W.blobTick = function (list) {
  if (_soft) return; let B_ = W.blobs;
  if (!B_) {
    const cv = mkCanvas(64, 128, c => { // jambes, buste, tête : seul le flou est dessiné
      c.shadowColor = '#fff'; c.shadowBlur = 7; c.shadowOffsetX = 200; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-179, 56); c.lineTo(-157, 56); c.lineTo(-163, 106); c.lineTo(-173, 106); c.fill();
      c.beginPath(); c.ellipse(-168, 47, 15, 23, 0, 0, 7); c.fill(); c.beginPath(); c.arc(-168, 19, 9.5, 0, 7); c.fill();
    });
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, -.5 + .2);
    B_ = W.blobs = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0x000000, transparent: true, opacity: .33, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 64);
    B_.frustumCulled = false; B_.renderOrder = 1; _bq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(33, 24)); W.scene.add(B_);
  }
  let n = 0;
  for (const a of list) {
    const o = a.obj; if (!o.visible || n > 63) continue; let d = _bh[a.type];
    if (!d) { const b = new THREE.Box3().setFromObject(o); d = _bh[a.type] = { h: Math.min(b.max.y - b.min.y, 2.6), w: { cavalry: 2.1, ballista: 2.6 }[a.type] || 1 }; }
    const up = o.position.y > .3; _bs.set(d.w, 1, up ? d.h * .7 : d.h * 1.28); _bp.set(o.position.x, o.position.y + .03, o.position.z); B_.setMatrixAt(n++, _bm.compose(_bp, _bq, _bs));
  }
  B_.count = n; B_.instanceMatrix.needsUpdate = true;
};
W.init = function (canvas) {
  const portrait = false;
  const r = W.renderer || makeRenderer(canvas, {});
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  r.setSize(VP.w, VP.h, false);
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  W.renderer = r;
  const scene = W.scene = new THREE.Scene();
  scene.fog = new THREE.Fog(lin(0xd8c98c), 95, 240);
  const cam = W.camera = new THREE.PerspectiveCamera(28, VP.w / VP.h, 1, 800);
  W.view = { ...W.HOME };

  // lumières
  scene.add(new THREE.HemisphereLight(0xc4d0f4, 0x9a8460, .95));
  const sun = W.sun = new THREE.DirectionalLight(0xffe2b4, 1.55);
  sun.position.set(33, 40, 24); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -33; sc.right = 33; sc.top = 32; sc.bottom = -32; sc.near = 5; sc.far = 140;
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun); scene.add(sun.target);

  W.buildSky(); W.buildTerrain(); W.buildYard();
  W.pickables = []; W.wallGroup = null; W.gateGroup = null;
  W.smokeInit();
  W.updateCamera();
  W.resize();
  const later = () => { W.resize(); for (const t of [120, 350, 800]) setTimeout(W.resize, t); }; // les téléphones annoncent leur taille en plusieurs fois
  addEventListener('resize', later); addEventListener('orientationchange', later); document.addEventListener('fullscreenchange', later); if (window.visualViewport) visualViewport.addEventListener('resize', later);
};

W.resize = function () {
  VP.update(); const w = VP.w, h = VP.h; if (W._w === w && W._h === h) return; W._w = w; W._h = h; const home = W.view && W.view.dist >= W.HOME.dist - .5;
  W.renderer.setSize(w, h, false); W.redraw = true;
  W.camera.aspect = w / h; W.camera.fov = 28; W.camera.updateProjectionMatrix();
  W.HOME.dist = 68 * Math.max(1, 1.62 / W.camera.aspect); // écrans plus carrés : on recule pour voir toute l'enceinte
  if (W.view && (home || W.view.dist > W.HOME.dist)) { W.view.dist = W.HOME.dist; W.updateCamera && W.updateCamera(); }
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

/* ---------------- Végétation autour du domaine ---------------- */
// fusionne des géométries (positions + normales + couleurs) en une seule
function mergeGeos(list) {
  let n = 0; const parts = list.map(g => { const ng = g.index ? g.toNonIndexed() : g; n += ng.attributes.position.count; return ng; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of parts) {
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) C.set(g.attributes.color.array, o * 3); else C.fill(1, o * 3, (o + g.attributes.position.count) * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
// couleur par sommet : dégradé vertical (dessous sombre, dessus éclairé)
function tint(geo, bot, top, y0, y1) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), a = lin(bot), b = lin(top), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const k = clamp((p.getY(i) - y0) / (y1 - y0), 0, 1); t.copy(a).lerp(b, k * k * (3 - 2 * k)); c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
// boule de feuillage un peu bosselée
function blob(r, x, y, z, seed, sy) {
  const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; const R = rng(seed);
  const jit = []; for (let i = 0; i < 12; i++) jit.push(R());
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i); const k = 1 + (Math.sin(vx * 3.1 + jit[0] * 6) * Math.sin(vz * 2.7 + jit[1] * 6) + Math.sin(vy * 3.7 + jit[2] * 6)) * .045;
    p.setXYZ(i, vx * k, vy * k * (sy || .9), vz * k);
  }
  g.computeVertexNormals(); g.translate(x, y, z); return g;
}
function instGroup(geo, mat, items, cast) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  items.forEach((it, i) => { q.setFromAxisAngle(up, it.r); s.set(it.s, it.s * (it.sy || 1), it.s); p.set(it.x, it.y, it.z); M.compose(p, q, s); im.setMatrixAt(i, M); col.setHex(it.c).convertSRGBToLinear(); im.setColorAt(i, col); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = !!cast; im.receiveShadow = true; W.scene.add(im); return im;
}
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
  const r = PANR * (H.dist - v.dist) / (H.dist - W.MIN_DIST);
  v.tx = clamp(v.tx, H.tx - r, H.tx + r); v.tz = clamp(v.tz, H.tz - r, H.tz + r);
  let x = v.tx, z = v.tz, d = v.dist; // fenêtre ouverte : tout le domaine, un peu plus gros, pour que les remparts dépassent des deux côtés
  if (W.back > 0) { const k = W.back * W.back * (3 - 2 * W.back), D = H.dist / clamp(.61 * c.aspect, 1, 1.4); x += (H.tx + .5 - x) * k; z += (H.tz + .4 - z) * k; d += (D - d) * k; }
  c.position.set(x + d * Math.cos(v.pitch) * Math.sin(v.yaw), d * Math.sin(v.pitch), z + d * Math.cos(v.pitch) * Math.cos(v.yaw));
  c.lookAt(x, 0, z);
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
  let first = null; // un personnage ou un bâtiment vu derrière la porte ou le mur passe avant eux
  for (const h of hits) { const e = h.object.userData.ent; let o = h.object, v = true; while (o) { if (!o.visible) { v = false; break; } o = o.parent; } if (!v) continue; if (!first) first = e; if (e.kind === 'unit' && (first === e || first.kind === 'gate' || first.kind === 'walls')) return e; }
  return first;
};
W.toScreen = function (x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(W.camera);
  return { x: (v.x + 1) / 2 * VP.w, y: (1 - v.y) / 2 * VP.h, vis: v.z < 1 };
};
/* mouvement doux de la caméra : W.goal = {tx, tz, dist} ; élan après un glissement : W.vel */
W.goal = null; W.vel = { x: 0, z: 0 }; W.back = 0; W.backTo = 0;
W.focus = function (x, z, dist) { W.vel.x = W.vel.z = 0; const d = dist || W.view.dist, r = PANR * (W.HOME.dist - d) / (W.HOME.dist - W.MIN_DIST); W.goal = { tx: clamp(x, W.HOME.tx - r, W.HOME.tx + r), tz: clamp(z, W.HOME.tz - r, W.HOME.tz + r), dist: d }; };
W.camStep = function (dt) {
  const v = W.view, g = W.goal; if (W.back !== W.backTo) W.back = W.backTo > W.back ? Math.min(1, W.back + dt * 3.6) : Math.max(0, W.back - dt * 3.6);
  if (g) {
    const k = 1 - Math.exp(-dt * 9); v.tx += (g.tx - v.tx) * k; v.tz += (g.tz - v.tz) * k; v.dist += (g.dist - v.dist) * k;
    if (Math.abs(g.dist - v.dist) < .05 && Math.hypot(g.tx - v.tx, g.tz - v.tz) < .03) W.goal = null;
  } else if (Math.hypot(W.vel.x, W.vel.z) > .05) { v.tx += W.vel.x * dt; v.tz += W.vel.z * dt; const f = Math.exp(-dt * 5); W.vel.x *= f; W.vel.z *= f; }
  W.updateCamera();
};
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
/* même gabarit à tous les niveaux : améliorer enrichit, sans jamais grossir */
const WALL_H = 1.9, WALL_TH = 1.35, GATE_W = 2.5, GATE_S = 1.75;
const WC = HALF + .6 + WALL_TH / 2, WCUT = 8.3 + WALL_TH * .293;     // ligne médiane des grands côtés ; coupe des angles (enceinte octogonale)
/* huit côtés : 0 nord, 1 sud (porte), 2 est, 3 ouest, puis les pans coupés 4 NE, 5 SE, 6 SO, 7 NO */
const SIDE_N = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, z]) => { const l = Math.hypot(x, z); return [x / l, z / l]; });
const sideHalf = s => s < 4 ? WC - WCUT : WCUT * .7071;             // demi-longueur
const sideAng = s => Math.atan2(SIDE_N[s][0], SIDE_N[s][1]);         // orientation vers l'extérieur
function sideXZ(s, u, off) { // u le long du côté, off vers l'extérieur
  const [nx, nz] = SIDE_N[s], d = (s < 4 ? WC : (2 * WC - WCUT) * .7071) + (off || 0); return [nx * d + nz * u, nz * d - nx * u];
}
const inYard = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < HALF + .5 && Math.abs(x) + Math.abs(z) < 2 * HALF - 5.2;
function addPick(parent, w, h, d, x, y, z, ent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(x, y + h / 2, z); m.userData.ent = ent; parent.add(m); W.pickables.push(m); return m;
}
function dropPicks(group) { if (!group) return; group.traverse(o => { const i = W.pickables.indexOf(o); if (i >= 0) W.pickables.splice(i, 1); }); }

const RK = { stone: 0x848da0, stoneD: 0x66738f, stoneL: 0xa09fa2, stoneB: 0x4c5a80, terra: 0xb98257, terraL: 0xd09c70, terraD: 0x8f5c40, mud: 0x8d6d5a, mudL: 0x9c7a64, mudD: 0x735748, blue: 0x2b4f9e };
let _rbg = null;
function roundBoxGeo() { // cube unité aux arêtes arrondies
  if (_rbg) return _rbg;
  const b = .13, s = new THREE.Shape();
  s.moveTo(-.5 + b, -.5 + b); s.lineTo(.5 - b, -.5 + b); s.lineTo(.5 - b, .5 - b); s.lineTo(-.5 + b, .5 - b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -(1 - 2 * b) / 2); g.computeVertexNormals(); _rbg = g; return g;
}
const _blkMat = {};
function flatMat(key, rough) { if (!_blkMat[key]) (_blkMat[key] = dullMat({ color: 0xffffff, roughness: rough || .88 })).userData.own = true; return _blkMat[key]; }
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
  if (!_soft) { // tous les blocs dans une seule géométrie colorée
    const s = roundBoxGeo().index ? roundBoxGeo().toNonIndexed() : roundBoxGeo(), P = s.attributes.position.array, N = s.attributes.normal.array, n = P.length / 3, T = n * this.l.length, p = new Float32Array(T * 3), q = new Float32Array(T * 3), k = new Float32Array(T * 3), c = new THREE.Color(); let o = 0;
    for (const [x, y, z, ry, sx, sy, sz, hex] of this.l) { const C_ = Math.cos(ry), S_ = Math.sin(ry); c.set(hex).convertSRGBToLinear(); for (let i = 0; i < n; i++, o += 3) { const a = P[i * 3] * sx, b = P[i * 3 + 2] * sz; p[o] = x + a * C_ + b * S_; p[o + 1] = y + P[i * 3 + 1] * sy; p[o + 2] = z - a * S_ + b * C_; let u = N[i * 3] / sx, v = N[i * 3 + 1] / sy, w = N[i * 3 + 2] / sz; const l = Math.hypot(u, v, w) || 1; u /= l; v /= l; w /= l; q[o] = u * C_ + w * S_; q[o + 1] = v; q[o + 2] = -u * S_ + w * C_; k[o] = c.r; k[o + 1] = c.g; k[o + 2] = c.b; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); mat.vertexColors = true; const m = pr(new THREE.Mesh(g, mat)); m.userData.still = true; parent.add(m); return m;
  }
  const im = new THREE.InstancedMesh(roundBoxGeo(), mat, this.l.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  this.l.forEach((b, i) => { e.set(0, b[3], 0); q.setFromEuler(e); M.compose(new THREE.Vector3(b[0], b[1], b[2]), q, new THREE.Vector3(b[4], b[5], b[6])); im.setMatrixAt(i, M); c.set(b[7]).convertSRGBToLinear(); im.setColorAt(i, c); });
  im.castShadow = true; im.receiveShadow = true; parent.add(im); return im;
};
/* ce que chaque niveau apporte aux remparts et à la porte (tout se cumule) */
const WALL_LOOK = L => ({
  cut: L >= 4, white: L >= 7, royal: L >= 10,                       // moellons bruts, pierre taillée, pierre claire, liserés d'or
  cloth: L >= 2, posts: L >= 3, roofs: L >= 5, archer: L >= 6, shields: L >= 8, lamps: L >= 9, gold: L >= 10, gems: L >= 11, crown: L >= 12,
  rich: L >= 13, inlay: L >= 14, star: L >= 15                      // merlons coiffés d'or, frise bleue et or, toits violets et cristaux
});
const wallCols = q => q.white ? [0x9a98b4, 0xc6c3d2, 0xdad6de, 0xb9b6c9] : q.cut ? [0x6e7796, 0x949cb6, 0xaab0c4, 0x8790ac] : [0x66677f, 0x868599, 0x9a9594, 0x7b7a90];
const wallRoof = q => q.star ? ROOF.violet : q.rich ? ROOF.royal : q.royal ? ROOF.blue : q.white ? ROOF.slate : ROOF.sage;
// cristal taillé : deux pointes à facettes et reflets clairs
const gem = (k, s, x, y, z) => { k.lathe([[0, 0], [.4 * s, .55 * s], [.44 * s, .7 * s, 0xf0e4ff], [.24 * s, 1.1 * s], [0, 1.45 * s]], 0xa678ff, x, y, z, 6, { flat: 1 }); };
/* petite tour carrée posée sur le mur ; les ornements dépendent du niveau */
function smallTower(g, B, K, x, z, S, Ht, q, R, ry, o) {
  o = o || {}; const cols = wallCols(q), c = Math.cos(ry), n = Math.sin(ry), nb = B.l.length, k = K.at(x, 0, z, ry), h2 = S / 2;
  k.box(S - .16, Ht, S - .16, cols[0], 0, 0, 0);
  for (const [fx, fz, dx, dz, nx, nz] of [[-h2, h2, 1, 0, 0, 1], [h2, -h2, -1, 0, 0, -1], [h2, h2, 0, -1, 1, 0], [-h2, -h2, 0, 1, -1, 0]]) B.face(fx, fz, dx, dz, nx, nz, S, 0, Ht, .5, .34, R, cols);
  for (let i = nb; i < B.l.length; i++) { const l = B.l[i], a = l[0], b = l[2]; l[0] = x + a * c + b * n; l[2] = z - a * n + b * c; l[3] += ry; }
  const ledge = q.white ? C.white : q.cut ? C.stoneL : C.stone, y = Ht; k.box(S + .2, .2, S + .2, ledge, 0, y - .06, 0); k.box(S - .3, .06, S - .3, q.cut ? 0xd79a6c : 0xa58562, 0, y + .12, 0);
  if (q.gold) k.box(S + .24, .07, S + .24, C.gold, 0, y - .14, 0);
  if (q.roofs && !o.open) { for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(.14, .54, .14, C.woodD, a * (h2 - .16), y + .1, b * (h2 - .16)); k.pyr(S * 1.06, .74, 0, y + .62, 0, wallRoof(q), { tip: q.gold ? C.gold : C.woodL }); k.box(S * .9, .22, .08, q.gold ? C.gold : C.wood, 0, y + .12, h2 - .1); k.box(S * .9, .22, .08, q.gold ? C.gold : C.wood, 0, y + .12, -h2 + .1); }
  else k.crenels(S + .16, S + .16, 0, y + .13, 0, ledge, .3);
  if (q.posts) for (const a of [-1, 1]) for (const b of [-1, 1]) k.lathe([[.13, 0], [.12, y - .1], [.17, y - .06, q.gold ? C.gold : C.woodL], [.17, y + .04, q.gold ? C.gold : C.woodL], [0, y + .06]], q.white ? 0xb97a56 : C.wood, a * (h2 + .01), 0, b * (h2 + .01), 8);
  if (q.cloth) for (const a of [0, Math.PI / 2, -Math.PI / 2]) { const e = k.at(0, 0, 0, a); e.drape(0, Ht * .32, h2 + .02, 0, .56, 1.05, q.gold); }
  if (q.rich) { const e = S * .53; if (q.roofs && !o.open) for (const a of [-1, 1]) for (const b of [-1, 1]) { k.beam([a * e, y + .66, b * e], [a * e * .45, y + 1.04, b * e * .45], .08, C.gold); k.beam([a * e * .45, y + 1.04, b * e * .45], [0, y + 1.42, 0], .08, C.gold); k.ball(.09, C.gold, a * e, y + .62, b * e, 1, 7); } }
  if (q.inlay) for (const a of [0, 1, 2, 3]) { const e = k.at(0, 0, 0, a * Math.PI / 2); e.box(S - .1, .2, .06, C.blue, 0, Ht * .84, h2 + .02, { b: 0 }); e.box(S - .06, .05, .08, C.gold, 0, Ht * .84 - .05, h2 + .02, { b: 0 }); e.box(S - .06, .05, .08, C.gold, 0, Ht * .84 + .2, h2 + .02, { b: 0 }); }
  if (q.star) gem(k, .42, 0, y + 1.78, 0);
  if (q.crown) { const f = k.at(0, y + 1.62, 0); f.lathe([[.17, 0], [.2, .16], [.13, .16]], C.gold, 0, 0, 0, 8); for (let i = 0; i < 5; i++) f.ball(.05, C.gold, Math.cos(i * 1.257) * .19, .22, Math.sin(i * 1.257) * .19, 1.3, 5); }
}

W.buildWalls = function (level) {
  if (W.wallGroup) { dropPicks(W.wallGroup); W.scene.remove(W.wallGroup); }
  const g = new THREE.Group(); g.userData.isRoot = true; W.wallGroup = g; const q = WALL_LOOK(level), H = WALL_H, th = WALL_TH, R = rng(1234 + (q.cut ? 1 : 0)), B = new Blocks(), K = new Kit(), cols = wallCols(q);
  const walk = q.white ? [0xe6b48c, 0xdca47a, 0xedc29c] : q.cut ? [0xd99a6c, 0xcc8c5e, 0xe2a97c] : [0xb98a5a, 0xa97a4c, 0xc69868], par = q.white ? [C.white, 0xe2dcd6, 0xf4efe6] : q.cut ? [0xb9bccd, 0xc8cad7, 0xacb0c4] : [0x9d98a6, 0x8d8998, 0xa8a29f], inn = q.white ? [0xb0a2a4, 0xa3969a] : q.cut ? [0xa08c84, 0x94807a] : [0x936c50, 0x876148];
  const gap = GATE_W / 2 + GATE_S, segs = []; for (let s = 0; s < 8; s++) { const h = sideHalf(s); if (s === 1) segs.push([1, -h, -gap], [1, gap, h]); else segs.push([s, -h, h]); }
  for (const [side, a, b] of segs) {
    const len = b - a, cx = (a + b) / 2, ry = sideAng(side), [nx, nz] = SIDE_N[side], at = (u, off) => sideXZ(side, u, off), pc = (u, off, w, h, d, c, y, o) => { const [x, z] = at(u, off); K.box(w, h, d, c, x, y, z, { ry, ...(o || {}) }); };
    pc(cx, 0, len, H - .08, th - .3, cols[0], 0);
    const p0 = at(a, th / 2); B.face(p0[0], p0[1], nz, -nx, nx, nz, len, 0, H, q.cut ? .62 : .5, .42, R, cols);
    // face intérieure en grands panneaux, chemin de ronde en dalles chaudes
    for (let s = a; s < b - .3;) { const L = Math.min(b - s, 2.0 + R() * .8); pc(s + L / 2, -(th / 2 - .14), L - .05, H - .1, .22, pickc(R, inn), 0); s += L; }
    pc(cx, -(th / 2 - .1), len, .3, .34, q.white ? C.stoneL : C.stoneD, 0);
    for (let s = a; s < b - .1;) { const L = Math.min(b - s, .72 + R() * .3); pc(s + L / 2, -.06, L - .035, .1, th - .32, pickc(R, walk), H - .06, { b: .02 }); s += L; }
    // parapet extérieur : régulier dès que la pierre est taillée
    for (let s = a + .1, i = 0; s < b - .2; i++) { const L = Math.min(b - s, q.cut ? .95 : .7 + R() * .8); pc(s + L / 2, th / 2 - .2, L - (q.cut ? .2 : .1), q.cut ? .5 : .34 + R() * .2, .36, pickc(R, par), H, q.cut ? {} : { ry: ry + (R() - .5) * .07 }); if (q.rich) pc(s + L / 2, th / 2 - .2, L - .14, .09, .42, C.gold, H + .48, { b: .02 }); s += L; }
    pc(cx, th / 2 - .16, len, .16, .42, par[0], H - .08); pc(cx, -(th / 2 - .1), len, .2, .2, q.white ? C.stoneL : C.wood, H - .04);
    if (q.gold) pc(cx, th / 2 + .02, len, .09, .1, C.gold, H - .2);
    const N = Math.max(1, Math.round(len / 4.6)); // rythme régulier : poteaux, étendards, écus, lanternes
    for (let i = 1; i < N; i++) { const u = a + len * i / N, [x, z] = at(u, -(th / 2 - .02)); if (q.posts) K.lathe([[.17, 0], [.15, H + .3], [.19, H + .32, q.gold ? C.gold : C.woodL], [0, H + .52, q.gold ? C.gold : C.woodL]], C.wood, x, 0, z, 8); if (q.shields) { const [x2, z2] = at(u, th / 2 + .03); K.shield(x2, H * .56, z2, ry, 1.1); } if (q.lamps) { const [x3, z3] = at(u, th / 2 - .2); K.lathe([[.06, 0], [.05, .3], [.15, .34, C.gold], [.13, .56, 0xffe08a], [.17, .6, C.gold], [0, .78, C.gold]], C.iron, x3, H + .4, z3, 7); } }
    if (q.cloth) for (let i = 0; i < N; i++) { const u = a + len * (i + .5) / N, [x, z] = at(u, th / 2 + .03); K.drape(x, H * .24, z, ry, .56, 1.15, q.gold); const [x2, z2] = at(u, -(th / 2 + .0)); if (q.white) K.drape(x2, H * .3, z2, ry + Math.PI, .48, 1.0, q.gold); }
    if (!q.cut) for (let i = 0; i < len / 3; i++) { const sz = .16 + R() * R() * .4, [x, z] = at(a + R() * len, th / 2 + .35 + R() * R() * 1.6); K.rock(sz, ROCKB, x, .04, z, R() * 99 | 0, .8); }
    if (q.inlay) { pc(cx, th / 2 + .03, len, .2, .06, C.blue, H * .78, { b: 0 }); for (const d of [-.05, .2]) pc(cx, th / 2 + .03, len, .05, .09, C.gold, H * .78 + d, { b: 0 }); for (let i = 0, n = Math.round(len / 1.15); i < n; i++) { const [x, z] = at(a + len * (i + .5) / n, th / 2 + .07); K.ball(.075, 0xffe08a, x, H * .78 + .1, z, 1, 6); } }
    if (q.star) for (let i = 0; i < N; i++) { const [x, z] = at(a + len * (i + .5) / N, th / 2 - .2); gem(K, .34, x, H + .56, z); } else if (q.gems) for (let i = 0; i < N; i++) { const u = a + len * (i + .5) / N, [x, z] = at(u, th / 2 - .2); K.ball(.13, C.blueL, x, H + .62, z, 1.3, 6); K.lathe([[.16, 0], [.1, .12], [0, .12]], C.gold, x, H + .44, z, 7); }
  }
  // huit petites tours aux angles
  for (let s = 0; s < 4; s++) for (const e of [-1, 1]) { const [x, z] = sideXZ(s, e * sideHalf(s), 0), dg = Math.atan2(Math.sign(x), Math.sign(z)), sa = sideAng(s); let d = dg - sa; d = Math.atan2(Math.sin(d), Math.cos(d)); const ry = sa + d / 2; smallTower(g, B, K, x, z, 1.62, H + .4, q, R, ry); if (q.archer) { const a = makeUnit('archer', { static: true }); a.scale.setScalar(1.35); a.position.set(x, H + .56, z); a.rotation.y = ry; g.add(a); } }
  B.build(g, flatMat('wallblk')); K.done(g); bake(g, null, null, playAnims);
  for (const [side, a, b] of segs) { const [x, z] = sideXZ(side, (a + b) / 2, 0); addPick(g, b - a, H + .4, th + .8, x, 0, z, { kind: 'walls' }).rotation.y = sideAng(side); }
  W.scene.add(g); W.wallH = H; if (G.S && LIFE.guards) syncGuards(); return g;
};

W.gateK = 0; W.gateAuto = 0;
W.gateUpdate = function (dt) { // vantaux et herse
  W.gateAuto = Math.max(0, W.gateAuto - dt); const want = G.S.gateOpen || W.gateAuto > 0 ? 1 : 0;
  if (W.gateK !== want) W.gateK = clamp(W.gateK + Math.sign(want - W.gateK) * dt * 1.3, 0, 1);
  const k = smooth(0, 1, W.gateK); for (const [lf, s] of W.gateLeaves || []) lf.rotation.y = s * k * 1.5;
  if (W.gateGrid) { W.gateGrid.position.y = k * 1.55; W.gateGrid.scale.y = 1 - k * .75; }
};
/* échafaudage devant le tronçon de rempart en travaux */
W.wallWork = {};
W.setWallWork = function (kind, on) {
  let w = W.wallWork[kind]; if (!on) { if (w) w.visible = false; return; }
  if (!w) {
    w = W.wallWork[kind] = new THREE.Group(); w.userData.isRoot = true; const L = 4.4, k = new Kit();
    for (const x of [-L / 2, 0, L / 2]) for (const z of [0, .85]) k.beam([x, 0, z], [x, 2.6, z], .14, C.wood); for (const y of [.9, 1.75]) { for (let i = 0; i < 3; i++) k.box(L + .3, .08, .27, i % 2 ? C.woodL : 0xcf9450, 0, y, .14 + i * .28); k.box(L + .2, .08, .08, C.woodL, 0, y + .5, .92); }
    for (const s of [-1, 1]) { k.beam([s * L / 2, .05, .94], [0, 1.75, .94], .09, C.woodD); k.beam([1.4 + s * .18, 0, 1.4], [1.4 + s * .18, 2.2, .95], .07, C.woodD); } for (let y = .2; y < 2; y += .28) k.box(.36, .06, .08, C.woodL, 1.4, y, 1.36 - y * .2); for (let i = 0; i < 5; i++) k.box(.5, .3, .34, i % 2 ? C.stoneL : C.stone, -L / 2 - .7 + (i % 2) * .55, (i / 2 | 0) * .31, .7, { ry: i * .1 }); k.barrel(L / 2 + .5, 0, .5, 1.4); k.done(w);
    const wk = [[-1.2, .98], [.8, 1.83]].map(([x, y], i) => { const q = buildWorker(i); q.scale.setScalar(1.25); q.position.set(x, y, .5); q.rotation.y = Math.PI; w.add(q); return q; });
    w.userData.update = (t, dt) => { for (const q of wk) q.userData.update(t, dt); };
    bake(w, null, null, (r, check) => { for (let t = 0; t < 4; t += .1) { w.userData.update(t, .1); check(); } }); W.scene.add(w);
  }
  w.visible = true; if (kind === 'walls') { const [x, z] = sideXZ(6, 0, WALL_TH / 2 + .25); w.position.set(x, 0, z); w.rotation.y = sideAng(6); } else w.position.set(4.6, 0, WC + 1.75);
};
W.buildGate = function (level) {
  if (W.gateGroup) { dropPicks(W.gateGroup); W.scene.remove(W.gateGroup); }
  const g = new THREE.Group(); g.userData.isRoot = true; g.position.set(0, 0, WC); W.gateGroup = g; const q = WALL_LOOK(level), H = WALL_H, th = WALL_TH, R = rng(99), B = new Blocks(), K = new Kit(), gw = GATE_W, gh = 1.75, S = GATE_S, Ht = H + .85, cols = wallCols(q), ledge = q.white ? C.white : q.cut ? C.stoneL : C.stone;
  for (const s of [-1, 1]) smallTower(g, B, K, s * (gw / 2 + S / 2), .05, S, Ht, q, R, 0);
  // arche de pierre et passerelle
  K.box(gw + .1, .55, th - .1, cols[0], 0, gh, 0); for (let i = 0; i < 7; i++) { const u = (i - 3) / 3, y = gh - .3 + (1 - u * u) * .3; for (const z of [th / 2, -th / 2]) K.box(.4, .52, .3, i === 3 ? (q.gold ? C.gold : ledge) : i % 2 ? cols[2] : ledge, u * (gw / 2 - .12), y, z, { rz: -u * .42 }); }
  K.box(gw, .12, th, q.cut ? 0xd99a6c : 0xa58562, 0, gh + .52, 0); for (const z of [th / 2 - .1, -th / 2 + .1]) for (let i = 0; i < 4; i++) K.box(.42, .36, .24, ledge, -gw / 2 + .32 + i * (gw - .64) / 3, gh + .62, z);
  for (const s of [-1, 1]) K.box(.16, gh, th, cols[0], s * (gw / 2 - .02), 0, 0);
  if (q.roofs) K.roof(th + .1, gw - .5, .62, 0, gh + 1.0, 0, Math.PI / 2, { cols: wallRoof(q), trim: q.gold ? C.gold : C.woodL, ov: .2, sag: .08, wall: C.wood, cloth: q.shields ? C.blue : 0, clothW: .8, crown: q.gold });
  if (q.shields) K.shield(0, gh + .3, th / 2 + .2, 0, 1.25); for (const s of [-1, 1]) { const x = s * (gw / 2 + .12), z = th / 2 + .72; K.lathe([[.13, 0], [.08, .1], [.06, .85], [.18, .95, q.gold ? C.gold : C.iron], [.2, 1.1, q.gold ? C.gold : C.iron], [0, 1.08, C.hole]], C.woodD, x, 0, z, 8); flame(g, x, 1.05, z, 1.4); }
  if (q.inlay) { for (const [y, h, d, c] of [[gh + .06, .2, .1, C.blue], [gh, .06, .13, C.gold], [gh + .26, .06, .13, C.gold]]) for (const s of [-1, 1]) K.box(gw * .3, h, d, c, s * gw * .33, y, th / 2 + .02, { b: 0 }); }
  if (q.star) { const c = part(g, 0, gh + 2.12, 0, k => gem(k, .62, 0, 0, 0)); addAnim(g, t => { c.rotation.y = t * .8; c.position.y = gh + 2.12 + Math.sin(t * 1.4) * .05; }); }
  if (q.crown) { const c = K.at(0, gh + 1.95, 0); c.lathe([[.3, 0], [.34, .2], [.26, .2]], C.gold, 0, 0, 0, 10); for (let i = 0; i < 7; i++) { const a = i * .8976; c.cone(.08, .3, C.gold, Math.cos(a) * .31, .18, Math.sin(a) * .31, 5); c.ball(.05, i % 2 ? C.red : C.blueL, Math.cos(a) * .32, .5, Math.sin(a) * .32, 1, 5); } }
  B.build(g, flatMat('gateblk'));
  K.done(g);
  // vantaux : planches, puis ferrures, puis clous et liserés d'or
  W.gateLeaves = []; const iron = q.gold ? C.gold : C.iron;
  for (const s of [-1, 1]) {
    const lf = part(g, s * (gw / 2 - .1), 0, th / 2 - .2, k => { const w = gw / 2 - .12; for (let i = 0; i < 4; i++) k.box(w / 4 - .015, gh - .12 - (3 - i) * .02, .13, i % 2 ? C.wood : 0xa8643a, -s * (w * (i + .5) / 4), .02, 0, { b: .02 }); for (const y of [.3, gh - .5]) k.box(w, .13, .19, q.posts ? iron : C.woodD, -s * w / 2, y, 0); if (q.cut) for (const y of [.36, gh - .44]) for (let i = 0; i < 4; i++) for (const z of [-.11, .11]) k.ball(.045, q.gold ? C.cream : C.steel, -s * w * (i + .5) / 4, y, z, 1, 5); if (q.white) k.shield(-s * w / 2, gh * .5, .08, 0, .8); k.lathe([[.1, -.03], [.1, .03], [.06, .03], [.06, -.03]], iron, -s * (w - .16), gh * .42, .12, 9, { rx: Math.PI / 2 }); });
    lf.userData.dyn = true; W.gateLeaves.push([lf, s]); lf.rotation.y = s * W.gateK * 1.5;
  }
  if (q.cloth) banner(g, 'blue', 0, gh + .5, th / 2 + .32, .7, .85, 0); if (q.archer) for (const s of [-1, 1]) { const a = makeUnit('archer', { static: true }); a.scale.setScalar(1.35); a.position.set(s * (gw / 2 + S / 2), Ht + .16, .05); g.add(a); }
  W.gateGrid = null; if (q.white) { const hg = W.gateGrid = part(g, 0, 0, -th / 2 + .4, k => { for (let i = 0; i < 6; i++) k.box(.08, gh - .1, .08, iron, -gw / 2 + .32 + i * (gw - .64) / 5, 0, 0, { b: 0 }); for (const y of [.35, .85, 1.35]) k.box(gw - .3, .08, .09, iron, 0, y, 0, { b: 0 }); }); hg.userData.dyn = true; }
  bake(g, null, null, playAnims); addPick(g, gw + 2 * S, Ht, th + 1, 0, 0, 0, { kind: 'gate' }); W.scene.add(g); return g;
};

/* ============================================================
   BÂTIMENTS : construction des modèles
   ============================================================ */
function buildModel(type, level) {
  const d = B[type]; const t = tierOf(level);
  const m = new THREE.Group(); m.userData.isRoot = true;
  const make = q => { _lux = t > 3 && type !== 'townhall' && !d.decor; BUILD[type](q, level, t, d.size); _lux = false; }; make(m);
  const k = d.maxLevel === 1 ? type : type + level;
  bake(m, 'b:' + k, () => { const q = new THREE.Group(); q.userData.isRoot = true; make(q); return q; }, playAnims);
  return m;
}
function scaffold(S, h) {
  const g = new THREE.Group(); const r = S * .5 + .16;
  const lv = []; for (let y = 1.2; y < h - .3; y += 1.25) lv.push(y);
  if (!lv.length) lv.push(1.2);
  const top = lv[lv.length - 1] + 1.0;
  const k = new Kit(), n = Math.max(1, Math.round(S / 2)), e = r + .06; // gros poteaux, planchers épais, croix de contreventement
  for (let i = 0; i <= n; i++) { const x = -r + i * 2 * r / n; for (const s of [-1, 1]) { k.beam([x, 0, s * r], [x, top + .06 * (i % 2), s * r], .13, C.wood); if (i && i < n) k.beam([s * r, 0, x], [s * r, top, x], .13, C.wood); } }
  for (const y of lv) { for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) { k.box(2 * r + .3, .08, .2, i ? C.woodL : 0xcf9450, 0, y, s * (r - .1 - i * .21)); k.box(.2, .08, 2 * r - .5, i ? C.woodL : 0xcf9450, s * (r - .1 - i * .21), y, 0); } k.box(2 * r + .2, .08, .08, C.woodL, 0, y + .5, s * e); k.box(.08, .08, 2 * r + .2, C.woodL, s * e, y + .5, 0); } }
  lv.forEach((y1, i) => { const y0 = i ? lv[i - 1] : 0; k.beam([-r, y0 + .1, e], [r, y1, e], .08, C.woodD); k.beam([-e, y0 + .1, -r], [-e, y1, r], .08, C.woodD); });
  const lx = r * .45; for (const s of [-1, 1]) k.beam([lx + s * .17, 0, r + .42], [lx + s * .17, lv[0] + .7, r + .1], .07, C.woodD); for (let y = .2; y < lv[0] + .5; y += .26) k.box(.36, .06, .07, C.woodL, lx, y, r + .4 - y * .17);
  k.slab([-r * .95, lv[0] + .62, e + .06], [-r * .05, lv[0] + .62, e + .06], [-r * .1, lv[0] - .35, e + .14], [-r * .9, lv[0] - .28, e + .14], .05, C.blue, .8);
  for (let i = 0; i < 4; i++) k.box(1.0, .08, .22, i % 2 ? C.woodL : 0xf0c07e, -r + .6, .02 + i * .085, r + .62, { ry: (i % 2 - .5) * .16 }); for (let i = 0; i < 5; i++) k.box(.32, .22, .24, i % 2 ? C.stoneL : C.stone, r + .5 - (i > 2 ? .15 : 0), .02 + (i > 2 ? .23 : 0), r * .1 + (i % 3) * .3, { ry: .1 * (i % 3 - 1) }); k.barrel(r + .5, 0, r + .5, 1.2);
  k.beam([r, top - .1, r * .2], [r + .1, top + .3, r * .2 + .75], .1, C.woodD); k.done(g);
  const crane = group(g, r + .1, top + .28, r * .2), rope = part(crane, 0, 0, .68, q => q.box(.03, 1, .03, C.cream, 0, -.5, 0, { b: 0 })), bucket = part(crane, 0, -1, .68, q => { q.lathe([[.1, -.1], [.14, .1], [.1, .1, C.woodD], [0, .06, C.woodD]], C.wood, 0, 0, 0, 8); });
  g.userData.top = top; g.userData.r = r; g.userData.levels = lv;
  // ouvriers
  g.userData.workers = [];
  const nw = S >= 3 ? 2 : 1;
  const spots = [[0, r - .24, lv[0]], [-r + .24, -r * .2, lv[Math.min(1, lv.length - 1)]], [r - .24, -r * .35, lv[0]]];
  for (let k = 0; k < nw + (S >= 4 ? 1 : 0); k++) {
    const [x, z, y] = spots[k % 3]; const wk = buildWorker(k); wk.scale.setScalar(1.2); wk.position.set(x, y + .09, z);
    wk.rotation.y = Math.atan2(-x, -z);
    g.add(wk); g.userData.workers.push(wk);
    wk.userData.hit = () => { if (typeof G !== "undefined" && G.fx && g.parent) { wk.getWorldPosition(_wp); _wp.y += .5; G.fx.puff(_wp.x, _wp.y, _wp.z, 1); } };
  }
  g.userData.update = (t, dt) => {
    for (const w of g.userData.workers) w.userData.update(t, dt);
    bucket.position.y = -1.0 + Math.sin(t * .8) * .35; rope.scale.y = 1.0 - Math.sin(t * .8) * .35; rope.position.y = -rope.scale.y / 2;
  };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  bake(g, null, null, (r, check) => { for (let t = 0; t < 4; t += .1) { g.userData.update(t, .1); check(); } });
  return g;
}
const _wp = new THREE.Vector3();
W.makeBuilding = function (type, level, building) {
  const d = B[type];
  const holder = new THREE.Group();
  const model = buildModel(type, Math.max(1, level));
  holder.add(model); holder.userData.model = model;
  holder.userData.hMax = Math.min(type === 'townhall' ? 5.5 : 7, Math.max(2.2, new THREE.Box3().setFromObject(model).max.y + .5));
  holder.userData.smoke = model.userData.smoke; holder.userData.fx = model.userData.fx; holder.userData.muzzle = model.userData.muzzle;
  const PH = { townhall: HDV_TOP[Math.max(1, level)] * .8, chapel: 3.6, granary: 2.6, treasury: 2.4 };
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
  let c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const r = makeRenderer(c, { alpha: true, preserveDrawingBuffer: true }); c = r.domElement;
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
/* cadrage automatique : le modèle remplit la vignette quelle que soit sa forme */
W.fitCam = function (P, m, dir, fill) {
  const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()), v = new THREE.Vector3(), pts = []; dir.normalize(); m.updateMatrixWorld(true);
  m.traverse(o => { const g = o.isMesh && o.visible && o.geometry && o.geometry.attributes.position; if (g) for (let i = 0, st = Math.max(1, g.count / 900 | 0); i < g.count; i += st) pts.push(new THREE.Vector3().fromBufferAttribute(g, i).applyMatrix4(o.matrixWorld)); });
  let dist = 30, off = 0; P.cam.fov = 26; P.cam.updateProjectionMatrix();
  for (let it = 0; it < 6; it++) {
    P.cam.position.copy(c).addScaledVector(dir, dist); P.cam.position.y += off; P.cam.lookAt(c.x, c.y + off, c.z); P.cam.updateMatrixWorld(); let mx = 0, y0 = 9, y1 = -9;
    for (const q of pts) { v.copy(q).project(P.cam); mx = Math.max(mx, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    off += (y0 + y1) / 2 * dist * Math.tan(P.cam.fov * Math.PI / 360) * .9; dist *= Math.max(mx, (y1 - y0) / 2) / fill;
  }
};
W.shadowCatch = function (P) {
  if (!P.catch) { P.catch = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x1c3a08, opacity: .42 })); P.catch.rotation.x = -Math.PI / 2; P.catch.position.y = .005; P.catch.receiveShadow = true; P.sc.add(P.catch); }
  P.catch.visible = true; if (P.stage) P.stage.visible = false;
};
/* terrain d'entraînement derrière la troupe montrée dans « Armée » : herbe, sable, palissade et accessoires de son métier */
W.stageSet = function (type) {
  const P = W.previewInit(); if (P.stage) P.sc.remove(P.stage); if (!type) { P.stage = null; return; }
  const S = W._stages = W._stages || {}; if (!S[type]) {
    const g = S[type] = new THREE.Group(), k = new Kit(), R = rng(7), big = type === 'cavalry' || type === 'ballista', z = -1.9, x = 3.4; g.userData.isRoot = true;
    const tx = new THREE.TextureLoader().load(W.grassUrl()); tx.encoding = THREE.sRGBEncoding; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(9, 9); tx.anisotropy = 8;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ map: tx, color: lin(0xd2d8c8), roughness: 1 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; g.add(f);
    const r = 1.45; k.lathe([[r, 0], [r - .05, .035], [0, .035]], C.sand, 0, 0, 0, 26); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + R() * .2; k.rock(.07 + R() * .06, PAVE[i % 4], Math.cos(a) * r, .02, Math.sin(a) * r, i + 3, .7); }
    k.stakes(-x, z, -.55, z, .62, C.woodL, .1); k.stakes(.55, z, x, z, .62, C.woodL, .1); for (const s of [-1, 1]) k.lathe([[.13, 0], [.11, .95], [.16, 1, C.gold], [0, 1.2, C.gold]], C.woodD, s * .55, 0, z, 8);
    const e = 1.9; if (!big) g.scale.setScalar(.66);
    if (type === 'knight') { k.dummy(-e, -.55, .5); k.dummy(e, -.5, -.5); k.rack(1.15, z + .3, 0, 4); k.shield(-1.15, .4, z + .16, 0, .9); }
    else if (type === 'cavalry') { k.bales(e + .1, -.75, .2, 3); k.fence(-e - .5, -.8, -e + .5, -.8, .55, C.woodL); k.box(.9, .3, .45, C.wood, -e, 0, -.1, { t: 1.1 }); k.box(.8, .02, .36, C.water, -e, .29, -.1, { b: 0 }); k.barrel(e + .5, 0, .1, 1.1); }
    else if (type === 'archer') { k.target(-e, -.6, .35, .85); k.target(e, -.6, -.35, .85); k.barrel(1.2, 0, z + .3, 1); for (let i = 0; i < 6; i++) k.beam([1.2 + (i % 3 - 1) * .06, .25, z + .3], [1.2 + (i % 3 - 1) * .13, .72, z + (i > 2 ? .36 : .24)], .025, C.woodL); }
    else { for (let q = 0; q < 2; q++) for (let i = 0; i < 3 - q; i++) k.log(.13, 1.1, C.wood, -e - .3 + i * .28 + q * .14, .13 + q * .23, -.6, 'z'); k.crate(e, 0, -.8, 1.3, .2); k.crate(e + .5, 0, -.5, 1, -.3); k.barrel(e, 0, -.1, 1.1); k.wheel(1.3, .4, z + .2, .38, .1); }
    mast(g, k, -x + .5, 0, z + .05, 1.55, .8); mast(g, k, x - .5, 0, z + .05, 1.55, .8); k.done(g);
    for (const [a, b, s] of [[-x + .1, z + .5, .3], [x - .1, z + .4, .34], [-e + .5, z + .25, .2], [-x, .7, .26], [x, .6, .24]]) bush(g, a, b, s, R);
  }
  P.stage = S[type]; P.sc.add(P.stage);
};
W.previewDraw = function (yaw, w, h) {
  const P = W.preview; if (!P.holder) return;
  if (w && (P.c.width !== w || P.c.height !== h)) { P.r.setSize(w, h, false); P.cam.aspect = w / h; P.cam.updateProjectionMatrix(); }
  const d = P.radius * 2.55, st = P.stage; P.ground.visible = !st; if (st) { st.visible = true; for (const f of st.userData.anim || []) f(yaw * 2, .016); }
  P.cam.fov = 32; P.cam.position.set(0, d * .66, d); P.cam.lookAt(0, P.radius * .3, 0); P.cam.updateProjectionMatrix();
  P.holder.rotation.y = -yaw; // c'est la troupe qui tourne, pas le décor
  P.r.render(P.sc, P.cam);
};
const _thumbs = {};
/* herbe vue de haut, posée sous chaque bâtiment dans les menus */
W.grassUrl = function () {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = rng(31); x.fillStyle = '#84ad3f'; x.fillRect(0, 0, S, S);
  const wrap = (px, py, r, f) => { for (const a of [0, -S, S]) for (const b of [0, -S, S]) if (px + a > -r && px + a < S + r && py + b > -r && py + b < S + r) f(px + a, py + b); };
  for (let i = 0; i < 46; i++) { const r = 40 + R() * 80, col = ['120,160,52', '150,188,80', '104,146,46', '160,190,86'][i % 4]; wrap(R() * S, R() * S, r, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, 2 * r, 2 * r); }); }
  x.lineCap = 'round'; for (let i = 0; i < 520; i++) { const px = R() * S, py = R() * S, l = 5 + R() * 6, col = i % 3 ? 'rgba(74,116,30,.5)' : 'rgba(196,216,112,.6)', d = [-.5 - R() * .3, R() * .3 - .15, .5 + R() * .3]; wrap(px, py, 14, (a, b) => { x.strokeStyle = col; x.lineWidth = 1.8; x.beginPath(); for (const k of d) { x.moveTo(a, b); x.quadraticCurveTo(a + k * l * .3, b - l * .7, a + k * l, b - l); } x.stroke(); }); }
  for (let i = 0; i < 26; i++) wrap(R() * S, R() * S, 6, (a, b) => { x.fillStyle = i % 3 ? '#fffbe8' : '#ffe06a'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.257) * 2.6, b + Math.sin(k * 1.257) * 2.6, 1.7, 0, 7); x.fill(); } x.fillStyle = '#e39b22'; x.beginPath(); x.arc(a, b, 1.5, 0, 7); x.fill(); });
  return c.toDataURL('image/jpeg', .86);
};
/* portrait d'une troupe (fond transparent, cadré en pied) */
W.unitThumb = function (type, w, h) {
  w = w || 200; h = h || 240; const k = 'unit:' + type + w + 'x' + h; if (_thumbs[k]) return _thumbs[k];
  const P = W.previewInit(); const prevHolder = P.holder, prevGround = P.ground.visible;
  if (prevHolder) P.sc.remove(prevHolder);
  const u = makeUnit(type, { static: true }); const g = new THREE.Group(); g.add(u); P.sc.add(g);
  P.ground.visible = false; W.shadowCatch(P); g.rotation.y = -.45; P.r.setSize(w, h, false); P.cam.aspect = w / h; W.fitCam(P, g, new THREE.Vector3(0, .62, 1), .97);
  P.r.render(P.sc, P.cam); const url = P.c.toDataURL('image/png');
  P.catch.visible = false; P.cam.fov = 32; P.sc.remove(g); P.ground.visible = prevGround; if (prevHolder) P.sc.add(prevHolder);
  P.r.setSize(256, 256, false); P.cam.aspect = 1; P.cam.updateProjectionMatrix();
  return _thumbs[k] = url;
};
W.thumbCached = function (type, level) { return _thumbs[type + level] || null; };
W.thumb = function (type, level, size) {
  size = size || 320;
  const k = type + level + (size !== 320 ? '@' + size : ''); if (_thumbs[k]) return _thumbs[k];
  const P = W.previewInit(); P.r.setSize(size, size, false); P.cam.aspect = 1; P.cam.updateProjectionMatrix();
  const d = B[type]; const m = buildModel(type, level);
  const h = new THREE.Group(); h.add(m);
  W.previewSet(h, d.size * 1.05, false); W.shadowCatch(P); P.radius = 3;
  // cadrage automatique : le modèle remplit la vignette quelle que soit sa hauteur
  P.r.setSize(size, size, false); W.fitCam(P, m, new THREE.Vector3(Math.sin(-.76), 1.05, Math.cos(-.76)), .92);
  const L_ = P.sc.children.find(o => o.isDirectionalLight); L_.shadow.camera.top = 9; L_.shadow.camera.updateProjectionMatrix(); L_.position.set(3.5, 11, 5); P.r.render(P.sc, P.cam); P.catch.visible = false; L_.position.set(-6, 9, 7); P.cam.fov = 32; P.cam.updateProjectionMatrix();
  const url = P.c.toDataURL('image/png'); P.sc.remove(h); P.holder = null; _thumbs[k] = url;
  P.r.setSize(256, 256, false);
  return url;
};
