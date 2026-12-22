'use strict';
/* ============================================================
   DÉCOR : plaine nue aux tons de sable et d'olive, pelouse unie
   dans l'enceinte octogonale. Rien d'autre autour des remparts.
   ============================================================ */
const GSZ = 220;
// itinéraire des patrouilles : de la porte jusqu'au bord de l'écran
const PATROL_WAY = [[0, 24], [4, 28.5], [14, 31.5], [28, 32.5], [46, 30], [66, 25]];
const hAt = () => 0;

const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const GC = { sand: [180, 154, 78], sandD: [156, 130, 68], olive: [134, 136, 60], lawn: [110, 126, 50], lawnD: [88, 110, 42], worn: [138, 128, 62], foot: [150, 126, 72] };
function paintNoise(S, n, fn) { return mkCanvas(n, n, c => { const im = c.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = fn((i + .5) / n * S - S / 2, (j + .5) / n * S - S / 2), o = (j * n + i) * 4; im.data[o] = k[0]; im.data[o + 1] = k[1]; im.data[o + 2] = k[2]; im.data[o + 3] = 255; } c.putImageData(im, 0, 0); }); }
const paintTex = cv => { const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
const softDot = col => mkCanvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(.55, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
// larges touches de pinceau très douces
function dabs(c, R, w, n, r0, r1, al, cols) {
  const sp = cols.map(softDot);
  for (let i = 0; i < n; i++) { const r = r0 + R() * (r1 - r0); c.save(); c.translate(R() * w, R() * w); c.rotate(R() * 3); c.scale(1, .4 + R() * .4); c.globalAlpha = al * (.4 + R()); c.drawImage(sp[R() * sp.length | 0], -r, -r, r * 2, r * 2); c.restore(); }
}
// distance au bord de l'enceinte (positive à l'extérieur)
const edgeAt = (x, z) => { x = Math.abs(x); z = Math.abs(z); return Math.max(x - WC, z - WC, (x + z - (2 * WC - WCUT)) * .7071); };

W.buildTerrain = function () {
  const n = 1024, k = n / GSZ, cv = mkCanvas(n, n, c => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(paintNoise(GSZ, 256, (x, z) => {
      let g = mixc(GC.sand, GC.sandD, smooth(.35, .7, fbm(x * .045 + 4, z * .045 + 9))); g = mixc(g, GC.olive, smooth(.46, .72, fbm(x * .028 + 21, z * .028 + 3)) * .85);
      const e = edgeAt(x, z); return mixc(g, GC.foot, (1 - smooth(.5, 4.5, e + (fbm(x * .3, z * .3) - .5) * 3)) * .55);
    }), 0, 0, n, n);
    dabs(c, rng(5), n, 900, 5, 30, .15, ['222,204,136', '136,132,66', '160,130,74']);
  });
  const t = new THREE.Mesh(new THREE.PlaneGeometry(GSZ, GSZ), new THREE.MeshStandardMaterial({ map: paintTex(cv), roughness: 1 })); t.rotation.x = -Math.PI / 2; t.position.y = -.01; t.receiveShadow = true; W.scene.add(t); W.terrain = t;
};
W.buildYard = function () {
  const S = 43, n = 1024, cv = mkCanvas(n, n, c => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(paintNoise(S, 220, (x, z) => { const g = mixc(GC.lawn, GC.lawnD, smooth(.4, .72, fbm(x * .16 + 8, z * .16 + 2)) * .75); return mixc(g, GC.worn, (1 - smooth(-2.6, -.7, -edgeAt(x, z) * -1 + (fbm(x * .7, z * .7) - .5) * 1.4) - 1) * -.55); }), 0, 0, n, n);
    dabs(c, rng(3), n, 420, 10, 46, .1, ['146,164,74', '78,108,36']);
    const R = rng(12), sp = softDot('124,104,54'), sq = softDot('74,104,34'); // plaques d'herbe usée et de mousse
    for (let i = 0; i < 26; i++) { const x = R() * n, y = R() * n, m = R() < .5 ? sp : sq; for (let j = 0; j < 4; j++) { const r = 12 + R() * 20; c.globalAlpha = .3 + R() * .25; c.drawImage(m, x + (R() - .5) * 34 - r, y + (R() - .5) * 26 - r * .7, r * 2, r * 1.4); } } c.globalAlpha = 1;
    for (let i = 0; i < 2600; i++) { const x = R() * n, y = R() * n; c.strokeStyle = R() < .5 ? 'rgba(168,184,92,.22)' : 'rgba(66,94,32,.2)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - .5) * 4, y - 3 - R() * 5); c.stroke(); }
  });
  const a = HALF + 1.6, b = HALF - 6.4, s = new THREE.Shape([[-b, -a], [b, -a], [a, -b], [a, b], [b, a], [-b, a], [-a, b], [-a, -b]].map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ShapeGeometry(s), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / S + .5, p.getY(i) / S + .5);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: paintTex(cv), roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.receiveShadow = true; W.scene.add(m);
};
