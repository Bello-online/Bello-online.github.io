import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Chapters, score sheet, scrolling ---------- */
const sections = $$('.ch');
const N = sections.length;
const movesEl = $('#moves');
const nowEl = $('#now');
sections.forEach((s, i) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${s.dataset.move}</b>${i === 0 || i === N - 1 ? '' : s.dataset.label}`;
  b.addEventListener('click', () => go(i));
  li.appendChild(b);
  movesEl.appendChild(li);
});
const moveBtns = $$('button', movesEl);

let centers = [];
const measure = () => { centers = sections.map((s) => s.offsetTop + s.offsetHeight / 2); };
const progress = () => {
  const y = scrollY + innerHeight / 2;
  if (y <= centers[0]) return 0;
  for (let i = 0; i < N - 1; i++) {
    if (y < centers[i + 1]) return i + (y - centers[i]) / (centers[i + 1] - centers[i]);
  }
  return N - 1;
};
function go(i) {
  i = clamp(i, 0, N - 1);
  const panel = sections[i].querySelector('.panel');
  const top = panel ? panel.getBoundingClientRect().top + scrollY - 96 : Infinity;
  scrollTo({ top: Math.min(centers[i] - innerHeight / 2, top), behavior: still ? 'auto' : 'smooth' });
}
let current = -1;
function mark(i) {
  if (i === current) return;
  current = i;
  moveBtns.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  const s = sections[i];
  nowEl.textContent = i === 0 || i === N - 1 ? s.dataset.move : `${s.dataset.move} · ${s.dataset.label}`;
  $('#prev').disabled = i === 0;
  $('#next').disabled = i === N - 1;
}
$('#prev').addEventListener('click', () => go(Math.round(progress()) - 1));
$('#next').addEventListener('click', () => go(Math.round(progress()) + 1));
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(Number(a.dataset.go)); }));
addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, summary, [role="tab"]') || document.body.classList.contains('explore')) return;
  if (e.key === 'ArrowRight') go(Math.round(progress()) + 1);
  if (e.key === 'ArrowLeft') go(Math.round(progress()) - 1);
});
measure();
mark(0);

/* ---------- Scene ---------- */
const canvas = $('#scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.classList.add('flat');
  addEventListener('scroll', () => mark(Math.round(progress())), { passive: true });
  throw err;
}
const small = () => innerWidth < 760;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const BG = 0x0d1013;
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 14, 34);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

const key = new THREE.SpotLight(0xffe0b0, 400, 40, 0.5, 0.75, 1.6);
key.position.set(-6, 12, 6);
key.target.position.set(0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(small() ? 1024 : 2048, small() ? 1024 : 2048);
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.03;
key.shadow.camera.near = 4;
key.shadow.camera.far = 30;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0x86b4d6, 1.5);
rim.position.set(7, 5, -8);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0x8fa3b3, 0x0d1013, 0.35));

/* Board: one drawn top with squares, inlay and coordinates */
const BOARD = 9.3;
function boardTexture() {
  const px = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  const u = px / BOARD;
  const o = (BOARD - 8) / 2 * u;
  g.fillStyle = '#12171b';
  g.fillRect(0, 0, px, px);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const dark = (f + (7 - r)) % 2 === 0;
    g.fillStyle = dark ? '#2b4252' : '#b3b1a8';
    g.fillRect(o + f * u, o + r * u, u + 1, u + 1);
  }
  // Fine grain so the top reads as stone, not flat colour.
  const img = g.getImageData(0, 0, px, px);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = '#c49a4c';
  g.lineWidth = u * 0.035;
  g.strokeRect(o - u * 0.09, o - u * 0.09, 8 * u + u * 0.18, 8 * u + u * 0.18);
  g.fillStyle = '#8f928c';
  g.font = `500 ${u * 0.24}px "Albert Sans", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    g.fillText('abcdefgh'[i], o + (i + 0.5) * u, px - o / 2 + u * 0.03);
    g.fillText(String(8 - i), o / 2 - u * 0.03, o + (i + 0.5) * u);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const topMat = new THREE.MeshPhysicalMaterial({ map: boardTexture(), roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4 });
const sideMat = new THREE.MeshStandardMaterial({ color: 0x12171b, roughness: 0.45 });
const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(BOARD, 0.34, BOARD), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
boardMesh.position.y = -0.17;
boardMesh.receiveShadow = true;
boardMesh.castShadow = true;
scene.add(boardMesh);
const table = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 0.62, metalness: 0.1 }));
table.rotation.x = -Math.PI / 2;
table.position.y = -0.34;
table.receiveShadow = true;
scene.add(table);

/* Pieces: turned on a lathe from hand-set profiles */
const SEG = 44;
const arc = (cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + (a1 - a0) * (i / n);
  return [Math.cos(a) * r, cy + Math.sin(a) * r];
});
const turn = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), SEG).toNonIndexed();
const foot = (r) => [[0, 0], [r, 0], [r + 0.02, 0.03], [r + 0.02, 0.09], [r - 0.04, 0.13], [r - 0.08, 0.17], [r - 0.05, 0.21], [r - 0.1, 0.26]];
const at = (geo, x, y, z, ry = 0) => { const g = geo.toNonIndexed(); g.rotateY(ry); g.translate(x, y, z); return g; };
const ring = (n, make) => Array.from({ length: n }, (_, i) => make((i / n) * Math.PI * 2));
const H = Math.PI / 2;

function merlon(a) {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.27, -0.4, 0.4, false);
  s.absarc(0, 0, 0.19, 0.4, -0.4, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.11, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.rotateY(a);
  g.translate(0, 0.97, 0);
  return g.toNonIndexed();
}

function knightHead() {
  const v = (x, y) => new THREE.Vector2(x, y);
  const s = new THREE.Shape();
  s.moveTo(-0.22, 0.34);
  s.splineThru([v(-0.28, 0.6), v(-0.25, 0.86), v(-0.15, 1.09), v(-0.08, 1.22), v(-0.03, 1.37)]);
  s.lineTo(0.04, 1.2);
  s.splineThru([v(0.11, 1.17), v(0.21, 1.08), v(0.32, 0.94), v(0.39, 0.84)]);
  s.splineThru([v(0.38, 0.76), v(0.31, 0.7)]);
  s.splineThru([v(0.21, 0.77), v(0.13, 0.84), v(0.07, 0.8)]);
  s.splineThru([v(0.09, 0.63), v(0.19, 0.48), v(0.24, 0.34)]);
  s.lineTo(-0.22, 0.34);
  let g = new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -0.13);
  // Thick at the neck, slim at the ears and muzzle, so it is a head and not a slab.
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    let w = 1.3 - 0.75 * clamp((y - 0.32) / 0.98);
    if (x > 0.1) w *= 1 - 1.1 * (x - 0.1);
    pos.setZ(i, pos.getZ(i) * w);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

const GEO = {
  p: mergeGeometries([turn([...foot(0.3), [0.11, 0.42], [0.09, 0.56], [0.18, 0.6], [0.19, 0.63], [0.1, 0.66], ...arc(0.82, 0.17, -1.1, H, 12)])]),
  r: mergeGeometries([
    turn([...foot(0.34), [0.19, 0.5], [0.18, 0.74], [0.25, 0.78], [0.27, 0.82], [0.27, 0.98], [0.19, 0.98], [0.19, 0.9], [0, 0.9]]),
    ...ring(5, (a) => merlon(a)),
  ]),
  n: mergeGeometries([turn([...foot(0.34), [0.27, 0.3], [0.27, 0.34], [0, 0.34]]), knightHead()]),
  b: mergeGeometries([turn([...foot(0.33), [0.12, 0.5], [0.09, 0.8], [0.19, 0.84], [0.2, 0.87], [0.11, 0.9], [0.1, 0.93], [0.17, 1.02], [0.19, 1.12], [0.16, 1.24], [0.09, 1.34], [0.04, 1.4], ...arc(1.45, 0.055, -1, H, 6)])]),
  q: mergeGeometries([
    turn([...foot(0.36), [0.14, 0.55], [0.1, 1.0], [0.21, 1.04], [0.22, 1.07], [0.12, 1.1], [0.11, 1.14], [0.14, 1.3], [0.23, 1.46], [0.24, 1.49], [0.17, 1.49], ...arc(1.47, 0.15, 0.1, H, 6)]),
    at(new THREE.SphereGeometry(0.055, 16, 12), 0, 1.66, 0),
    ...ring(8, (a) => at(new THREE.SphereGeometry(0.036, 10, 8), Math.sin(a) * 0.225, 1.51, Math.cos(a) * 0.225)),
  ]),
  k: mergeGeometries([
    turn([...foot(0.37), [0.15, 0.6], [0.11, 1.1], [0.22, 1.14], [0.23, 1.17], [0.13, 1.2], [0.12, 1.24], [0.15, 1.42], [0.24, 1.6], [0.25, 1.63], [0.18, 1.63], ...arc(1.61, 0.16, 0.1, H, 6)]),
    at(new THREE.BoxGeometry(0.07, 0.3, 0.07), 0, 1.9, 0),
    at(new THREE.BoxGeometry(0.21, 0.07, 0.07), 0, 1.93, 0),
  ]),
};

const MAT = {
  w: new THREE.MeshPhysicalMaterial({ color: 0xd8d2c2, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  b: new THREE.MeshPhysicalMaterial({ color: 0x1a2128, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.18, metalness: 0.15 }),
};
const SCALE = 0.9;
const xz = (sq) => ({ x: sq.charCodeAt(0) - 97 - 3.5, z: 3.5 - (Number(sq[1]) - 1) });
const pieces = [];
const bySquare = {};
const BACK = 'rnbqkbnr';
for (let f = 0; f < 8; f++) {
  const file = 'abcdefgh'[f];
  [[BACK[f], 'w', 1], ['p', 'w', 2], ['p', 'b', 7], [BACK[f], 'b', 8]].forEach(([type, side, rank]) => {
    const sq = file + rank;
    const mesh = new THREE.Mesh(GEO[type], MAT[side]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.setScalar(SCALE);
    if (type === 'n') mesh.rotation.y = side === 'w' ? H : -H;
    const { x, z } = xz(sq);
    mesh.position.set(x, 0, z);
    scene.add(mesh);
    const pc = { mesh, type, side, hx: x, hz: z, move: null, free: null, dead: false };
    mesh.userData.pc = pc;
    pieces.push(pc);
    bySquare[sq] = pc;
  });
}

/* The game: the Italian, up to White castling. One move per chapter. */
const GAME = [
  [['e2', 'e4', 0.1]],
  [['e7', 'e5', 0.1]],
  [['g1', 'f3', 0.9]],
  [['b8', 'c6', 0.9]],
  [['f1', 'c4', 0.1]],
  [['f8', 'c5', 0.1]],
  [['e1', 'g1', 0.1], ['h1', 'f1', 1.1]],
];
GAME.forEach((ply, k) => ply.forEach(([from, to, lift]) => { bySquare[from].move = { k, ...xz(to), lift }; }));

const brass = new THREE.MeshBasicMaterial({ color: 0xc49a4c, transparent: true, opacity: 0, depthWrite: false });
const marks = [0, 1].map(() => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), brass);
  m.rotation.x = -H;
  m.position.y = 0.004;
  scene.add(m);
  return m;
});

/* Dust in the light */
const DUST = 260;
const dustPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 16;
  dustPos[i * 3 + 1] = Math.random() * 7;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe6c2, size: 0.035, transparent: true, opacity: 0.4, depthWrite: false, sizeAttenuation: true }));
scene.add(dust);

/* Camera: one shot per chapter. s is the side the panel sits on (-1 left, 1 right). */
const SHOTS = [
  { p: [0.0, 1.5, 10.6], t: [0.0, 2.1, 0.0], s: 0 },
  { p: [4.2, 3.0, 7.2], t: [0.4, 0.4, 1.2], s: -1 },
  { p: [-4.2, 3.0, -7.2], t: [0.4, 0.4, -1.2], s: 1 },
  { p: [6.0, 2.3, 5.6], t: [1.4, 0.6, 2.0], s: -1 },
  { p: [-6.0, 2.3, -5.6], t: [-1.4, 0.6, -2.0], s: 1 },
  { p: [-6.4, 3.6, 4.6], t: [-0.9, 0.4, 1.0], s: -1 },
  { p: [6.0, 3.8, -5.0], t: [-0.7, 0.4, -0.8], s: 1 },
  { p: [7.2, 2.5, 7.6], t: [2.0, 0.6, 3.2], s: -1 },
  { p: [0.0, 9.2, -8.4], t: [0.0, 0.0, -0.4], s: 1 },
];
const want = { p: new THREE.Vector3(), t: new THREE.Vector3(), s: 0 };
const have = { p: new THREE.Vector3(), t: new THREE.Vector3(), s: 0 };
function shotAt(p) {
  const i = Math.min(Math.floor(p), N - 2);
  const f = ease(clamp(p - i));
  const a = SHOTS[i], b = SHOTS[i + 1];
  want.p.set(lerp(a.p[0], b.p[0], f), lerp(a.p[1], b.p[1], f), lerp(a.p[2], b.p[2], f));
  want.t.set(lerp(a.t[0], b.t[0], f), lerp(a.t[1], b.t[1], f), lerp(a.t[2], b.t[2], f));
  // Swing round the board rather than through it when a cut crosses the centre.
  const ra = Math.hypot(a.p[0], a.p[2]), rb = Math.hypot(b.p[0], b.p[2]);
  let aa = Math.atan2(a.p[0], a.p[2]), ab = Math.atan2(b.p[0], b.p[2]);
  if (ab - aa > Math.PI) ab -= Math.PI * 2;
  if (aa - ab > Math.PI) ab += Math.PI * 2;
  const ang = lerp(aa, ab, f), rad = lerp(ra, rb, f);
  want.p.x = Math.sin(ang) * rad;
  want.p.z = Math.cos(ang) * rad;
  want.s = lerp(a.s, b.s, f);
  if (small()) want.p.sub(want.t).multiplyScalar(1.5).add(want.t);
}

/* Explore mode: free camera, and the pieces can be moved */
const controls = new OrbitControls(camera, canvas);
controls.enabled = false;
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 17;
controls.maxPolarAngle = 1.46;
controls.target.set(0, 0.4, 0);
let exploring = false;
let picked = null;
let settle = 1;
const overview = new THREE.Vector3();
const centre = new THREE.Vector3(0, 0.3, 0);
const bar = $('.explore-bar');
function explore(on) {
  exploring = on;
  document.body.classList.toggle('explore', on);
  bar.hidden = !on;
  controls.enabled = on;
  if (on) {
    controls.target.copy(have.t);
    // Pull back to the whole board, from the side the reader was on.
    overview.set(camera.position.z < 0 ? -6.8 : 6.8, 8, camera.position.z < 0 ? -11 : 11);
    if (small()) overview.multiplyScalar(1.5);
    settle = still ? 1 : 0;
    $('#explore-exit').focus({ preventScroll: true });
  } else {
    picked = null;
    pieces.forEach((pc) => { pc.free = null; pc.dead = false; });
    have.p.copy(camera.position);
    have.t.copy(controls.target);
    $('#explore-toggle').focus({ preventScroll: true });
  }
}
$('#explore-toggle').addEventListener('click', () => explore(true));
$('#explore-exit').addEventListener('click', () => explore(false));
$$('[data-explore]').forEach((b) => b.addEventListener('click', () => explore(true)));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && exploring) explore(false); });

const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; settle = 1; });
canvas.addEventListener('wheel', () => { settle = 1; }, { passive: true });
canvas.addEventListener('pointerup', (e) => {
  if (!exploring || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(pieces.filter((p) => !p.dead).map((p) => p.mesh), false)[0];
  const target = hit ? hit.object.userData.pc : null;
  if (!picked) { picked = target; return; }
  if (target === picked) { picked = null; return; }
  let x, z;
  if (target) { x = target.mesh.position.x; z = target.mesh.position.z; target.dead = true; }
  else {
    const pt = ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (!pt || Math.abs(pt.x) > 4 || Math.abs(pt.z) > 4) { picked = null; return; }
    x = Math.floor(pt.x) + 0.5; z = Math.floor(pt.z) + 0.5;
  }
  picked.free = { x: Math.round(x - 0.5) + 0.5, z: Math.round(z - 0.5) + 0.5 };
  picked = null;
});

/* ---------- Frame loop ---------- */
const mouse = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = small() ? 44 : 36;
  camera.updateProjectionMatrix();
  measure();
}
addEventListener('resize', resize);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { topMat.map.dispose(); topMat.map = boardTexture(); measure(); });
new ResizeObserver(measure).observe($('main'));
resize();

const clock = new THREE.Clock();
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  const p = progress();
  mark(Math.round(p));
  document.body.classList.toggle('past', p > 0.45);

  // Pieces
  const k = 1 - Math.exp(-dt * 10);
  for (const pc of pieces) {
    let x = pc.hx, z = pc.hz, y = 0;
    if (pc.move) {
      const t = ease(clamp((p - (pc.move.k + 0.25)) / 0.5));
      x = lerp(pc.hx, pc.move.x, t);
      z = lerp(pc.hz, pc.move.z, t);
      y = Math.sin(Math.PI * t) * pc.move.lift;
    }
    const m = pc.mesh;
    if (exploring) {
      const gx = pc.free ? pc.free.x : x, gz = pc.free ? pc.free.z : z;
      const moving = Math.hypot(gx - m.position.x, gz - m.position.z);
      const gy = pc === picked ? 0.45 : Math.min(moving * 0.5, 0.5);
      m.position.x += (gx - m.position.x) * k * 0.6;
      m.position.z += (gz - m.position.z) * k * 0.6;
      m.position.y += (gy - m.position.y) * k;
      m.scale.setScalar(lerp(m.scale.x, pc.dead ? 0.0001 : SCALE, k));
      m.visible = m.scale.x > 0.01;
    } else {
      m.position.set(x, y, z);
      m.scale.setScalar(SCALE);
      m.visible = true;
    }
  }

  // The last move's squares
  const ply = Math.floor(p - 0.25);
  const showMarks = !exploring && p >= 0.25 && ply < GAME.length;
  brass.opacity += ((showMarks ? 0.42 : 0) - brass.opacity) * k;
  if (showMarks) {
    const [from, to] = GAME[ply][0];
    marks[0].position.set(xz(from).x, 0.004, xz(from).z);
    marks[1].position.set(xz(to).x, 0.004, xz(to).z);
  }

  // Camera
  if (exploring) {
    have.s += (0 - have.s) * k;
    if (settle < 1) {
      settle += dt / 1.6;
      camera.position.lerp(overview, 1 - Math.exp(-dt * 3));
      controls.target.lerp(centre, 1 - Math.exp(-dt * 3));
    }
    controls.update();
  } else {
    shotAt(p);
    const c = first || still ? 1 : 1 - Math.exp(-dt * 3.2);
    have.p.lerp(want.p, c);
    have.t.lerp(want.t, c);
    have.s += (want.s - have.s) * c;
    camera.position.copy(have.p);
    if (!still) {
      camera.position.x += mouse.x * 0.5 + Math.sin(time * 0.25) * 0.12;
      camera.position.y += -mouse.y * 0.3 + Math.sin(time * 0.31) * 0.05;
    }
    camera.lookAt(have.t);
  }
  const W = innerWidth, Hh = innerHeight;
  if (small()) camera.setViewOffset(W, Hh, 0, Hh * (0.27 * Math.min(1, Math.abs(have.s)) - 0.12), W, Hh);
  else camera.setViewOffset(W, Hh, W * 0.17 * have.s, 0, W, Hh);

  // Dust
  if (!still) {
    const a = dustGeo.attributes.position;
    for (let i = 0; i < DUST; i++) {
      let y = a.getY(i) + dt * 0.06;
      if (y > 7) y = 0;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(time * 0.3 + i) * dt * 0.02);
    }
    a.needsUpdate = true;
  }

  renderer.render(scene, camera);
  if (first) { first = false; document.body.classList.add('ready'); }
}
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : frame));
